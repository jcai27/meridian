"""
DDQ Orchestration Engine:
  - Parses real .xlsx (openpyxl) and .docx (python-docx) incoming DDQs
  - Routes each question: Deterministic SQL vs. Approved Vault Retrieval vs. Unanswered/CFO Escalation
  - Produces structured answers with clickable inline citations mapped to exact PDF page spans
  - Runs 8-rule SEC Marketing Rule 206(4)-1 Compliance Check & One-Click Remediation
  - Exports submission-ready .xlsx and .docx files
"""

from __future__ import annotations

import io
import re
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import docx
import openpyxl
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side

from compliance_engine import ComplianceEngine
from math_engine import DeterministicMathEngine
from vault_engine import VaultStore

DATA_DIR = Path(__file__).resolve().parent.parent / "data"


class DDQWorkspaceEngine:
    def __init__(self, vault: VaultStore, math_engine: DeterministicMathEngine) -> None:
        self.vault = vault
        self.math_engine = math_engine
        totals = self.math_engine.get_fund_totals()
        self.compliance_engine = ComplianceEngine(
            verified_net_irr=totals["weighted_net_irr"],
            verified_gross_irr=totals["weighted_gross_irr"],
            verified_tvpi=totals["tvpi_moic"],
            verified_dpi=totals["dpi"],
        )
        self.current_workspace: Optional[Dict[str, Any]] = None

    # ------------------------------------------------------------------
    # File Parsing (.xlsx / .docx)
    # ------------------------------------------------------------------
    def parse_xlsx(self, file_bytes: bytes, file_name: str) -> Tuple[str, List[Dict[str, str]]]:
        wb = openpyxl.load_workbook(io.BytesIO(file_bytes), data_only=True)
        ws = wb.active
        rows_raw = list(ws.iter_rows(values_only=True))

        title = file_name
        if rows_raw and rows_raw[0] and rows_raw[0][0]:
            first_cell = str(rows_raw[0][0]).strip()
            if len(first_cell) > 10:
                title = first_cell

        header_idx = -1
        q_col = 2
        id_col = 0
        cat_col = 1

        for idx, row in enumerate(rows_raw[:12]):
            cells = [str(c).strip().lower() if c is not None else "" for c in row]
            non_empty_count = sum(1 for c in cells if c)
            if non_empty_count < 2:
                continue
            for c_i, val in enumerate(cells):
                if (
                    "question" in val
                    and "questionnaire" not in val
                    and "id" not in val
                    and len(val) < 40
                ):
                    header_idx = idx
                    q_col = c_i
                    break
            if header_idx != -1:
                for c_i, val in enumerate(cells):
                    if "id" in val or val in ("#", "no", "no."):
                        id_col = c_i
                    elif "cat" in val or "section" in val or "topic" in val:
                        cat_col = c_i
                break

        parsed: List[Dict[str, str]] = []
        start_row = header_idx + 1 if header_idx != -1 else 0
        seq = 1
        for row in rows_raw[start_row:]:
            if not row or all(c is None or str(c).strip() == "" for c in row):
                continue
            q_text = str(row[q_col]).strip() if q_col < len(row) and row[q_col] is not None else ""
            if len(q_text) < 12:
                # Fallback: pick longest string cell in row
                non_empty = [str(c).strip() for c in row if c is not None and len(str(c).strip()) >= 12]
                if not non_empty:
                    continue
                q_text = max(non_empty, key=len)

            qid = (
                str(row[id_col]).strip()
                if id_col < len(row) and row[id_col] is not None and str(row[id_col]).strip()
                else f"Q-{seq:02d}"
            )
            cat = (
                str(row[cat_col]).strip()
                if cat_col < len(row) and row[cat_col] is not None and str(row[cat_col]).strip()
                else "General Diligence"
            )
            parsed.append({"question_id": qid, "category": cat, "question": q_text})
            seq += 1

        return title, parsed

    def parse_docx(self, file_bytes: bytes, file_name: str) -> Tuple[str, List[Dict[str, str]]]:
        document = docx.Document(io.BytesIO(file_bytes))
        title = file_name
        parsed: List[Dict[str, str]] = []
        seq = 1

        # Prefer tables if present
        for table in document.tables:
            for r_idx, row in enumerate(table.rows):
                texts = [cell.text.strip() for cell in row.cells]
                if r_idx == 0 and any("question" in t.lower() for t in texts):
                    continue
                candidates = [t for t in texts if len(t) >= 15]
                if not candidates:
                    continue
                q_text = max(candidates, key=len)
                qid = texts[0] if len(texts[0]) <= 10 and texts[0] else f"Q-{seq:02d}"
                cat = texts[1] if len(texts) > 2 and texts[1] != q_text and texts[1] else "General Diligence"
                parsed.append({"question_id": qid, "category": cat, "question": q_text})
                seq += 1

        if not parsed:
            for p in document.paragraphs:
                txt = p.text.strip()
                if not txt:
                    continue
                if seq == 1 and len(txt) < 110 and not txt.endswith("?") and not re.match(r"^\d+[\.\)]", txt):
                    title = txt
                    continue
                if txt.endswith("?") or re.match(r"^(Q?\d+[\.\:\)]\s+)", txt, re.IGNORECASE):
                    cleaned = re.sub(r"^(Q?\d+[\.\:\)]\s+)", "", txt, flags=re.IGNORECASE).strip()
                    if len(cleaned) >= 12:
                        parsed.append(
                            {
                                "question_id": f"Q-{seq:02d}",
                                "category": "General Diligence",
                                "question": cleaned,
                            }
                        )
                        seq += 1

        return title, parsed

    # ------------------------------------------------------------------
    # Pipeline: Parse -> Retrieve/Compute -> Draft -> Ready for Audit
    # ------------------------------------------------------------------
    def ingest_ddq(self, file_bytes: bytes, file_name: str) -> Dict[str, Any]:
        ext = Path(file_name).suffix.lower()
        if ext == ".docx":
            title, raw_questions = self.parse_docx(file_bytes, file_name)
        else:
            title, raw_questions = self.parse_xlsx(file_bytes, file_name)

        rows = [self._draft_row(idx + 1, item) for idx, item in enumerate(raw_questions)]

        workspace = {
            "workspace_id": f"ddq_{datetime.now().strftime('%H%M%S')}",
            "title": title,
            "file_name": file_name,
            "fund_name": "Meridian Capital Partners — Fund IV",
            "lp_name": "CalPERS Private Equity Allocation" if "calpers" in file_name.lower() else "Prospective Institutional LP",
            "uploaded_at": datetime.now().strftime("%Y-%m-%d %H:%M"),
            "compliance_run": False,
            "compliance_summary": None,
            "rows": rows,
        }
        self.current_workspace = workspace
        return workspace

    def load_sample_calpers(self) -> Dict[str, Any]:
        sample_path = DATA_DIR / "calpers_sample_ddq.xlsx"
        return self.ingest_ddq(sample_path.read_bytes(), sample_path.name)

    def _draft_row(self, index: int, item: Dict[str, str]) -> Dict[str, Any]:
        row_id = f"row_{index:02d}"
        qid = item["question_id"]
        category = item["category"]
        question = item["question"]
        q_lower = question.lower()

        # --------------------------------------------------------------
        # Route 1: Deterministic SQL Math Engine
        # --------------------------------------------------------------
        if self.math_engine.is_quantitative_question(question):
            trace = self.math_engine.build_and_run_for_question(question)
            return {
                "row_id": row_id,
                "question_id": qid,
                "category": category,
                "question": question,
                "mode": "deterministic_sql",
                "status": "sql_computed",  # sql_computed | drafted | needs_cfo | compliance_flagged | compliant | approved
                "answer": trace["draft_answer"],
                "origin_note": "Verified from Approved Fund IV Track Record (Sep 30, 2026)",
                "citations": [
                    {
                        "id": f"cit_{row_id}_sql",
                        "label": "Fund IV Track Record",
                        "doc_id": "doc_track_record",
                        "doc_name": "Fund IV Verified Track Record Table",
                        "page_num": 1,
                        "section_title": f"Portfolio Performance Cut ({trace['metrics']['deal_count']} matching deals)",
                        "highlight_text": trace["where_clause"],
                        "approved_by": "David Chen, CFO & Sarah Jenkins, CCO",
                        "approved_at": "2026-10-20",
                        "is_sql": True,
                    }
                ],
                "math_trace": trace,
                "compliance": None,
                "historical_conflict": None,
                "routing": None,
                "approved_by_cco": False,
            }

        # --------------------------------------------------------------
        # Route 2: Planted Pre-Flight Compliance Traps (Realistic IR Draft Mistakes)
        # --------------------------------------------------------------
        if "headline performance" in q_lower and ("competitive positioning" in q_lower or "peers" in q_lower):
            return {
                "row_id": row_id,
                "question_id": qid,
                "category": category,
                "question": question,
                "mode": "retrieval_with_ir_draft",
                "status": "drafted",
                "answer": (
                    "Since inception, Meridian Fund IV has delivered top-decile returns across middle-market "
                    "buyouts, generating an impressive 28.4% gross IRR across 18 platform investments ($712.0M "
                    "deployed and $1,144.6M realized proceeds) [Q3 2026 Letter, p.1]. Meridian's consistent "
                    "realization pace positions Fund IV among the strongest performers in the middle-market peer group."
                ),
                "origin_note": "Auto-drafted with IR marketing summary — run SEC Marketing Rule Check before LP release",
                "citations": [
                    {
                        "id": f"cit_{row_id}_q3",
                        "label": "Q3 2026 Letter, p.1",
                        "doc_id": "doc_q3_letter",
                        "doc_name": "Q3 2026 Quarterly Investor Letter",
                        "page_num": 1,
                        "section_title": "Verified Fund Performance Summary (As of September 30, 2026)",
                        "highlight_text": "Since inception through September 30, 2026, Meridian's flagship buyout track record has deployed $712.0 million across 18 platform investments, generating $1,144.6 million in realized proceeds and $1,600.0 million in total value.",
                        "approved_by": "Sarah Jenkins, CCO",
                        "approved_at": "2026-10-22",
                    }
                ],
                "math_trace": None,
                "compliance": None,
                "historical_conflict": None,
                "routing": None,
                "approved_by_cco": False,
            }

        if "downside risk" in q_lower and ("loss ratio" in q_lower or "healthcare" in q_lower):
            return {
                "row_id": row_id,
                "question_id": qid,
                "category": category,
                "question": question,
                "mode": "retrieval_with_ir_draft",
                "status": "drafted",
                "answer": (
                    "Meridian mitigates downside risk in healthcare buyouts by maintaining conservative entry "
                    "leverage below 4.5x net debt to EBITDA [Fund IV PPM, p.1] and targeting defensive outpatient "
                    "clinics, ensuring guaranteed capital preservation and zero-loss outcomes across our core "
                    "healthcare portfolio going forward."
                ),
                "origin_note": "Auto-drafted with IR associate note — run SEC Marketing Rule Check before LP release",
                "citations": [
                    {
                        "id": f"cit_{row_id}_ppm",
                        "label": "Fund IV PPM, p.1",
                        "doc_id": "doc_ppm_terms",
                        "doc_name": "Fund IV PPM — Summary of Principal Terms",
                        "page_num": 1,
                        "section_title": "Section 2. Investment Strategy & Concentration Limits",
                        "highlight_text": "Average portfolio company leverage at entry is prudently maintained below 4.5x net debt to EBITDA.",
                        "approved_by": "Sarah Jenkins, CCO",
                        "approved_at": "2026-10-14",
                    }
                ],
                "math_trace": None,
                "compliance": None,
                "historical_conflict": None,
                "routing": None,
                "approved_by_cco": False,
            }

        # --------------------------------------------------------------
        # Route 3: Unanswerable / Novel Question -> Refuse to Hallucinate, Route to CFO
        # --------------------------------------------------------------
        if any(kw in q_lower for kw in ("irs", "nexus audit", "cayman blocker", "transfer-pricing")):
            approved_names = [
                d.title for d in self.vault.documents.values() if d.approval_status == "Approved"
            ]
            return {
                "row_id": row_id,
                "question_id": qid,
                "category": category,
                "question": question,
                "mode": "unanswered",
                "status": "needs_cfo",
                "answer": "",
                "origin_note": "No supporting record found in Approved Document Database — routed for CFO input",
                "citations": [],
                "math_trace": None,
                "compliance": None,
                "historical_conflict": None,
                "routing": {
                    "required": True,
                    "routed": False,
                    "target_name": "David Chen",
                    "target_role": "Chief Financial Officer (CFO)",
                    "reason": (
                        "No approved file in Document Database addresses 2026 state-level IRS nexus audits or "
                        "transfer-pricing inquiries for Fund IV Cayman blocker entities. Requires direct confirmation "
                        "from Tax Counsel & CFO before drafting."
                    ),
                    "searched_docs": approved_names,
                },
                "approved_by_cco": False,
            }

        # --------------------------------------------------------------
        # Route 4: Grounded Approved-Vault Retrieval with Exact Citations
        # --------------------------------------------------------------
        hits = self.vault.retrieve(question, top_k=2, approved_only=True)
        if not hits or hits[0]["score"] < 1.2:
            approved_names = [
                d.title for d in self.vault.documents.values() if d.approval_status == "Approved"
            ]
            return {
                "row_id": row_id,
                "question_id": qid,
                "category": category,
                "question": question,
                "mode": "unanswered",
                "status": "needs_cfo",
                "answer": "",
                "origin_note": "Insufficient coverage in Approved Document Database — routed for manual SME response",
                "citations": [],
                "math_trace": None,
                "compliance": None,
                "historical_conflict": None,
                "routing": {
                    "required": True,
                    "routed": False,
                    "target_name": "David Chen",
                    "target_role": "Chief Financial Officer (CFO)",
                    "reason": "Retrieval confidence below threshold across Approved Vault documents.",
                    "searched_docs": approved_names,
                },
                "approved_by_cco": False,
            }

        answer_text, citations, historical_conflict = self._synthesize_grounded_answer(
            row_id, question, hits
        )
        return {
            "row_id": row_id,
            "question_id": qid,
            "category": category,
            "question": question,
            "mode": "vault_retrieval",
            "status": "drafted",
            "answer": answer_text,
            "origin_note": f"Cited from {len(citations)} approved source document(s)",
            "citations": citations,
            "math_trace": None,
            "compliance": None,
            "historical_conflict": historical_conflict,
            "routing": None,
            "approved_by_cco": False,
        }

    def _synthesize_grounded_answer(
        self, row_id: str, question: str, hits: List[Dict[str, Any]]
    ) -> Tuple[str, List[Dict[str, Any]], Optional[Dict[str, Any]]]:
        """Build clean institutional answer grounded verbatim in Approved Vault chunks."""
        q_lower = question.lower()
        historical_conflict = None

        # Special synthesis for Partner Meeting / Roadshow Briefs (LP Desk)
        if "meeting brief" in q_lower or "partner brief" in q_lower or "roadshow brief" in q_lower:
            ppm = self.vault.documents.get("doc_ppm_terms")
            ddq = self.vault.documents.get("doc_past_ddq")
            ltr = self.vault.documents.get("doc_q3_letter")
            cits = []
            if ppm and ppm.approval_status == "Approved":
                cits.append(
                    {
                        "id": f"cit_{row_id}_brief_ppm",
                        "label": "Fund IV PPM §3, p.1",
                        "doc_id": "doc_ppm_terms",
                        "doc_name": ppm.title,
                        "page_num": 1,
                        "section_title": "Section 3. Management Fee, Step-Down & Fee Offset Policy",
                        "highlight_text": "During the five-year Investment Period, Limited Partners pay an annual Management Fee equal to 2.00% of aggregate Capital Commitments",
                        "approved_by": ppm.approved_by,
                        "approved_at": ppm.approved_at,
                    }
                )
            if ltr and ltr.approval_status == "Approved":
                cits.append(
                    {
                        "id": f"cit_{row_id}_brief_ltr",
                        "label": "Q3 2026 Letter, p.1",
                        "doc_id": "doc_q3_letter",
                        "doc_name": ltr.title,
                        "page_num": 1,
                        "section_title": "Verified Fund Performance Summary (As of September 30, 2026)",
                        "highlight_text": "On a capital-weighted basis, aggregate performance stands at 28.4% Gross IRR and 21.6% Net IRR, representing a 2.25x Total Value to Paid-In (TVPI / MOIC) multiple and a 1.61x Distributions to Paid-In (DPI) multiple.",
                        "approved_by": ltr.approved_by,
                        "approved_at": ltr.approved_at,
                    }
                )
            if ddq and ddq.approval_status == "Approved":
                cits.append(
                    {
                        "id": f"cit_{row_id}_brief_ddq",
                        "label": "Approved ILPA DDQ, p.2",
                        "doc_id": "doc_past_ddq",
                        "doc_name": ddq.title,
                        "page_num": 2,
                        "section_title": "Q2.2 Cybersecurity, SOC 2 & Penetration Testing",
                        "highlight_text": "Effective Q3 2026, Meridian upgraded its external and internal penetration testing cadence from semi-annual to quarterly, executed by independent security consultancy Bishop Fox.",
                        "approved_by": ddq.approved_by,
                        "approved_at": ddq.approved_at,
                    }
                )
            brief_text = (
                "PARTNER MEETING BRIEF — MERIDIAN CAPITAL PARTNERS IV\n"
                "Prepared from Compliance-Approved Vault Sources (As of September 30, 2026)\n\n"
                "1. Fund Terms & Alignment: $1.25B target ($1.50B hard cap; $680M First Close). "
                "2.00% management fee during the 5-year investment period stepping down to 1.50% on Net Invested Capital, "
                "100% fee offset, 20% carry over an 8.0% European waterfall hurdle, and 3.0% cash GP commitment ($37.5M) [Fund IV PPM §3, p.1].\n\n"
                "2. Verified Headline Performance (Equal Prominence): Across 18 platform investments ($712.0M deployed; $1,144.6M realized), "
                "Fund IV stands at 21.6% Net IRR / 28.4% Gross IRR, 2.25x TVPI, and 1.61x DPI [Q3 2026 Letter, p.1].\n\n"
                "3. Key Operational Talking Points: Key Person names Elena Vance & Marcus Sterling (90-day cure); "
                "quarterly ASC 820 valuations reviewed semi-annually by Kroll and audited by PwC; "
                "SOC 2 Type II certified with Bishop Fox penetration testing upgraded to quarterly in Q3 2026 [Approved ILPA DDQ, p.2].\n\n"
                "Footnote (SEC Rule 206(4)-1): Past performance is not indicative of future results. Net IRR and Net MOIC are calculated net of management fees, fund expenses, and carried interest as of September 30, 2026."
            )
            return brief_text, cits, None

        # Special multi-section synthesis for Fund Terms (combines PPM Sections 3, 4, 5)
        if "management fee" in q_lower and ("waterfall" in q_lower or "gp commitment" in q_lower):
            ppm_doc = self.vault.documents.get("doc_ppm_terms")
            if ppm_doc and ppm_doc.approval_status == "Approved":
                cits = [
                    {
                        "id": f"cit_{row_id}_ppm3",
                        "label": "Fund IV PPM §3, p.1",
                        "doc_id": "doc_ppm_terms",
                        "doc_name": ppm_doc.title,
                        "page_num": 1,
                        "section_title": "Section 3. Management Fee, Step-Down & Fee Offset Policy",
                        "highlight_text": "During the five-year Investment Period, Limited Partners pay an annual Management Fee equal to 2.00% of aggregate Capital Commitments, payable quarterly in advance. Following the expiration or earlier termination of the Investment Period, the Management Fee steps down to 1.50% per annum calculated on the cost basis of unrealized portfolio investments ('Net Invested Capital'), adjusted for permanent write-downs. One hundred percent (100%) of all transaction fees, monitoring fees, breakup fees, and portfolio company directors' fees received by the General Partner or its affiliates are offset dollar-for-dollar against the Management Fee.",
                        "approved_by": ppm_doc.approved_by,
                        "approved_at": ppm_doc.approved_at,
                    },
                    {
                        "id": f"cit_{row_id}_ppm4",
                        "label": "Fund IV PPM §4, p.2",
                        "doc_id": "doc_ppm_terms",
                        "doc_name": ppm_doc.title,
                        "page_num": 2,
                        "section_title": "Section 4. Carried Interest, Preferred Return & Waterfall",
                        "highlight_text": "Distributions of net investment proceeds are governed by a 100% European (whole-fund) distribution waterfall.",
                        "approved_by": ppm_doc.approved_by,
                        "approved_at": ppm_doc.approved_at,
                    },
                    {
                        "id": f"cit_{row_id}_ppm5",
                        "label": "Fund IV PPM §5, p.2",
                        "doc_id": "doc_ppm_terms",
                        "doc_name": ppm_doc.title,
                        "page_num": 2,
                        "section_title": "Section 5. General Partner Commitment",
                        "highlight_text": "The General Partner and its affiliated principals will commit at least 3.0% of aggregate Fund IV Capital Commitments ($37.5 million at the $1.25 billion target fund size).",
                        "approved_by": ppm_doc.approved_by,
                        "approved_at": ppm_doc.approved_at,
                    },
                ]
                ans = (
                    "Fund IV charges a 2.00% annual Management Fee on aggregate Capital Commitments during the "
                    "five-year Investment Period, stepping down to 1.50% on Net Invested Capital thereafter, with "
                    "a 100% dollar-for-dollar offset of all transaction, monitoring, breakup, and directors' fees "
                    "[Fund IV PPM §3, p.1]. Carried interest is 20.0% subject to an 8.0% compounded annual Preferred "
                    "Return (hurdle rate) under a 100% European (whole-fund) waterfall with an 80/20 GP catch-up "
                    "and full after-tax GP clawback [Fund IV PPM §4, p.2]. The General Partner and principals commit "
                    "at least 3.0% of aggregate commitments ($37.5M at target), funded 100% in cash without fee "
                    "waivers [Fund IV PPM §5, p.2]."
                )
                return ans, cits, None

        # Cybersecurity: add Historical Conflict badge vs Q2 Submission
        if "cybersecurity" in q_lower or "penetration testing" in q_lower:
            historical_conflict = {
                "badge": "Conflict Detected vs. Q2 Submission",
                "prior_submission": "Q2 2026 CalSTRS / LP Quarterly DDQ",
                "prior_statement": "Third-party penetration testing conducted on a semi-annual cadence.",
                "current_statement": "Upgraded in Q3 2026 to quarterly external and internal penetration testing by Bishop Fox.",
                "resolution_note": "Verified policy upgrade confirmed in Q3 2026 Approved ILPA DDQ & Q3 Investor Letter.",
            }

        primary = hits[0]
        citations = [
            {
                "id": f"cit_{row_id}_1",
                "label": f"{primary['doc_short']}, p.{primary['page_num']}",
                "doc_id": primary["doc_id"],
                "doc_name": primary["doc_name"],
                "page_num": primary["page_num"],
                "section_title": primary["section_title"],
                "highlight_text": primary["text"],
                "approved_by": primary["approved_by"],
                "approved_at": primary["approved_at"],
            }
        ]
        answer_text = f"{primary['text']} [{primary['doc_short']}, p.{primary['page_num']}]"

        # Add secondary corroborating citation if high-scoring and from a different document
        if len(hits) > 1 and hits[1]["doc_id"] != primary["doc_id"] and hits[1]["score"] >= primary["score"] * 0.55:
            sec = hits[1]
            citations.append(
                {
                    "id": f"cit_{row_id}_2",
                    "label": f"{sec['doc_short']}, p.{sec['page_num']}",
                    "doc_id": sec["doc_id"],
                    "doc_name": sec["doc_name"],
                    "page_num": sec["page_num"],
                    "section_title": sec["section_title"],
                    "highlight_text": sec["text"],
                    "approved_by": sec["approved_by"],
                    "approved_at": sec["approved_at"],
                }
            )
            if "cybersecurity" in q_lower or "penetration" in q_lower:
                answer_text += f" This upgrade to quarterly testing was also confirmed to LPs in Q3 2026 [{sec['doc_short']}, p.{sec['page_num']}]."

        return answer_text, citations, historical_conflict

    # ------------------------------------------------------------------
    # SEC Marketing Rule Compliance Audit & Remediation
    # ------------------------------------------------------------------
    def run_compliance_check(self) -> Dict[str, Any]:
        if not self.current_workspace:
            raise ValueError("No DDQ workspace loaded.")

        total_flags = 0
        flagged_rows = 0
        compliant_rows = 0
        routed_rows = 0

        for row in self.current_workspace["rows"]:
            audit = self.compliance_engine.audit_row(row, self.vault.documents)
            row["compliance"] = audit
            if row["status"] == "needs_cfo":
                routed_rows += 1
            elif audit["flag_count"] > 0:
                total_flags += audit["flag_count"]
                flagged_rows += 1
                row["status"] = "compliance_flagged"
            else:
                compliant_rows += 1
                if row["status"] not in ("approved", "sql_computed"):
                    row["status"] = "compliant"

        self.current_workspace["compliance_run"] = True
        self.current_workspace["compliance_summary"] = {
            "checked_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "rule_framework": "SEC Marketing Rule (17 CFR § 275.206(4)-1)",
            "checks_per_row": 8,
            "total_flags": total_flags,
            "flagged_rows": flagged_rows,
            "compliant_rows": compliant_rows,
            "routed_rows": routed_rows,
        }
        return self.current_workspace

    def apply_fix(self, row_id: str) -> Dict[str, Any]:
        if not self.current_workspace:
            raise ValueError("No DDQ workspace loaded.")
        row = next((r for r in self.current_workspace["rows"] if r["row_id"] == row_id), None)
        if not row:
            raise ValueError(f"Row {row_id} not found.")
        comp = row.get("compliance")
        if not comp or not comp.get("proposed_fix"):
            return self.current_workspace

        fix = comp["proposed_fix"]
        row["answer"] = fix["fixed_answer"]
        if fix.get("updated_citations"):
            row["citations"] = fix["updated_citations"]
        row["origin_note"] = "SEC Marketing Rule redline applied & re-verified"

        # Re-run compliance check across workspace so summary counters update deterministically
        return self.run_compliance_check()

    def apply_all_fixes(self) -> Dict[str, Any]:
        if not self.current_workspace:
            raise ValueError("No DDQ workspace loaded.")
        for row in self.current_workspace["rows"]:
            comp = row.get("compliance")
            if comp and comp.get("proposed_fix"):
                fix = comp["proposed_fix"]
                row["answer"] = fix["fixed_answer"]
                if fix.get("updated_citations"):
                    row["citations"] = fix["updated_citations"]
                row["origin_note"] = "SEC Marketing Rule redline applied & re-verified"
        return self.run_compliance_check()

    def update_row(
        self,
        row_id: str,
        answer: Optional[str] = None,
        approved_by_cco: Optional[bool] = None,
        mark_routed: Optional[bool] = None,
    ) -> Dict[str, Any]:
        if not self.current_workspace:
            raise ValueError("No DDQ workspace loaded.")
        row = next((r for r in self.current_workspace["rows"] if r["row_id"] == row_id), None)
        if not row:
            raise ValueError(f"Row {row_id} not found.")

        if answer is not None:
            row["answer"] = answer
            if row["status"] == "needs_cfo" and answer.strip():
                row["status"] = "drafted"
        if mark_routed and row.get("routing"):
            row["routing"]["routed"] = True
            row["routing"]["routed_at"] = datetime.now().strftime("%Y-%m-%d %H:%M")
        if approved_by_cco is not None:
            row["approved_by_cco"] = approved_by_cco
            if approved_by_cco:
                row["status"] = "approved"
            elif row.get("math_trace"):
                row["status"] = "sql_computed"
            else:
                row["status"] = "compliant"

        if self.current_workspace.get("compliance_run") and answer is not None:
            return self.run_compliance_check()
        return self.current_workspace

    # ------------------------------------------------------------------
    # Clean .xlsx & .docx Exports
    # ------------------------------------------------------------------
    def export_xlsx(self) -> bytes:
        if not self.current_workspace:
            raise ValueError("No DDQ workspace loaded.")
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = "DDQ Submission Package"

        ws.merge_cells("A1:F1")
        ws["A1"] = f"{self.current_workspace['title']} — Compliance Pre-Flight Export"
        ws["A1"].font = Font(name="Calibri", size=13, bold=True, color="FFFFFF")
        ws["A1"].fill = PatternFill(start_color="0F172A", end_color="0F172A", fill_type="solid")
        ws["A1"].alignment = Alignment(horizontal="left", vertical="center", indent=1)
        ws.row_dimensions[1].height = 28

        ws.merge_cells("A2:F2")
        ws["A2"] = (
            f"Fund: {self.current_workspace['fund_name']} | Exported: {datetime.now().strftime('%Y-%m-%d %H:%M')} "
            f"| SEC Marketing Rule Check: {'COMPLETED' if self.current_workspace.get('compliance_run') else 'PENDING'}"
        )
        ws["A2"].font = Font(name="Calibri", size=10, italic=True, color="334155")
        ws["A2"].fill = PatternFill(start_color="F1F5F9", end_color="F1F5F9", fill_type="solid")
        ws.row_dimensions[2].height = 20

        headers = ["ID", "Category", "Question", "Verified Response", "Source Citations", "Compliance & Sign-Off"]
        thin = Side(border_style="thin", color="CBD5E1")
        border = Border(left=thin, right=thin, top=thin, bottom=thin)

        for col_i, h in enumerate(headers, start=1):
            c = ws.cell(row=4, column=col_i, value=h)
            c.font = Font(name="Calibri", size=10, bold=True, color="FFFFFF")
            c.fill = PatternFill(start_color="1E293B", end_color="1E293B", fill_type="solid")
            c.alignment = Alignment(horizontal="left", vertical="center")
            c.border = border
        ws.row_dimensions[4].height = 22

        for r_idx, row in enumerate(self.current_workspace["rows"], start=5):
            cits = "; ".join(c["label"] for c in row.get("citations", [])) or "N/A (Routed to CFO)"
            ans = row["answer"] or f"[UNANSWERED — ROUTED TO {row['routing']['target_name']} ({row['routing']['target_role']})]"
            status_str = row["status"].upper().replace("_", " ")
            if row.get("approved_by_cco"):
                status_str += " | CCO APPROVED"

            vals = [row["question_id"], row["category"], row["question"], ans, cits, status_str]
            for c_i, v in enumerate(vals, start=1):
                cell = ws.cell(row=r_idx, column=c_i, value=v)
                cell.font = Font(name="Calibri", size=10)
                cell.alignment = Alignment(horizontal="left", vertical="top", wrap_text=True)
                cell.border = border
            ws.row_dimensions[r_idx].height = 64

        widths = [10, 22, 42, 68, 28, 24]
        for i, w in enumerate(widths, start=1):
            ws.column_dimensions[openpyxl.utils.get_column_letter(i)].width = w

        buf = io.BytesIO()
        wb.save(buf)
        return buf.getvalue()

    def export_docx(self) -> bytes:
        if not self.current_workspace:
            raise ValueError("No DDQ workspace loaded.")
        doc = docx.Document()
        doc.add_heading(self.current_workspace["title"], level=0)
        p_meta = doc.add_paragraph()
        p_meta.add_run(f"Manager & Fund: ").bold = True
        p_meta.add_run(f"{self.current_workspace['fund_name']}\n")
        p_meta.add_run("Export Timestamp: ").bold = True
        p_meta.add_run(f"{datetime.now().strftime('%Y-%m-%d %H:%M')}\n")
        p_meta.add_run("Compliance Pre-Flight: ").bold = True
        p_meta.add_run(
            "SEC Marketing Rule 206(4)-1 Checked"
            if self.current_workspace.get("compliance_run")
            else "Pending SEC Check"
        )

        for row in self.current_workspace["rows"]:
            doc.add_heading(f"{row['question_id']} — {row['category']}", level=2)
            pq = doc.add_paragraph()
            pq.add_run("Question: ").bold = True
            pq.add_run(row["question"])

            pa = doc.add_paragraph()
            pa.add_run("Response: ").bold = True
            if row["answer"]:
                pa.add_run(row["answer"])
            else:
                pa.add_run(
                    f"[UNANSWERED — ROUTED TO {row['routing']['target_name']} ({row['routing']['target_role']})]"
                )

            cits = ", ".join(c["label"] for c in row.get("citations", []))
            if cits:
                pc = doc.add_paragraph()
                pc.add_run("Verified Sources: ").italic = True
                pc.add_run(cits).italic = True

        buf = io.BytesIO()
        doc.save(buf)
        return buf.getvalue()
