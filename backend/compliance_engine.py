"""
SEC Marketing Rule (17 CFR § 275.206(4)-1) Pre-Flight Compliance Engine.
Evaluates every DDQ draft response against an 8-rule institutional rubric
returning structured JSON findings, exact redlined spans, SEC rule citations,
and verified one-click remediation fixes.
"""

from __future__ import annotations

import re
from typing import Any, Dict, List, Optional

REQUIRED_SEC_FOOTNOTE = (
    "Footnote (SEC Rule 206(4)-1): Past performance is not indicative of future results. "
    "Net IRR and Net MOIC are calculated net of actual and accrued management fees (2.0% during "
    "the investment period; 1.5% thereafter), fund expenses, and 20.0% carried interest (8.0% hurdle, "
    "European waterfall) as of September 30, 2026. Gross figures do not reflect fees or carry, which reduce returns."
)

COMPLIANCE_RUBRIC = [
    {
        "rule_id": "SEC-D1",
        "citation": "SEC Rule 206(4)-1(d)(1)",
        "name": "Gross Performance Without Equal-Prominence Net",
        "description": "Any presentation of gross performance must be accompanied by net performance calculated over the same period with at least equal prominence.",
    },
    {
        "rule_id": "SEC-A2",
        "citation": "SEC Rule 206(4)-1(a)(2)",
        "name": "Unsubstantiated Material Claim / Superlative",
        "description": "Advisers may not include material statements of fact (e.g., 'top-decile', '#1', 'best-in-class') that they do not have a reasonable basis to substantiate upon SEC demand.",
    },
    {
        "rule_id": "SEC-A1",
        "citation": "SEC Rule 206(4)-1(a)(1)",
        "name": "Promissory or Misleading Guarantee Language",
        "description": "Prohibits untrue or misleading assurances of capital preservation, zero-loss outcomes, or guaranteed returns in private fund marketing.",
    },
    {
        "rule_id": "SEC-D2",
        "citation": "SEC Rule 206(4)-1(d)(2)",
        "name": "Missing Required Performance Footnote & As-Of Date",
        "description": "Performance metrics must include material disclosures covering fee/carry deductions, valuation basis, as-of date, and past-performance disclaimer.",
    },
    {
        "rule_id": "SEC-D5",
        "citation": "SEC Rule 206(4)-1(d)(5)",
        "name": "Extracted Performance Without Total Portfolio Context",
        "description": "Showing a subset of investments (extracted performance) requires providing or offering to promptly provide total portfolio results.",
    },
    {
        "rule_id": "SEC-A3",
        "citation": "SEC Rule 206(4)-1(a)(3)",
        "name": "Unbalanced Risk & Benefit Presentation",
        "description": "Discussions of investment benefits or historical outperformance must be presented in a fair and balanced manner alongside material risks.",
    },
    {
        "rule_id": "SEC-D6",
        "citation": "SEC Rule 206(4)-1(d)(6)",
        "name": "Unsubstantiated Hypothetical / Projected Returns",
        "description": "Prohibits casual forward-looking return projections (e.g., 'expected to double') outside formal hypothetical performance policies.",
    },
    {
        "rule_id": "SEC-A4",
        "citation": "SEC Rule 206(4)-1(a)(4)",
        "name": "Citation of Unapproved / Draft Source Material",
        "description": "All external LP communications must derive strictly from Compliance-Approved source documents in the Vault.",
    },
]


class ComplianceEngine:
    def __init__(self, verified_net_irr: float = 21.6, verified_gross_irr: float = 28.4, verified_tvpi: float = 2.25, verified_dpi: float = 1.61) -> None:
        self.verified_net_irr = verified_net_irr
        self.verified_gross_irr = verified_gross_irr
        self.verified_tvpi = verified_tvpi
        self.verified_dpi = verified_dpi

    def audit_row(self, row: Dict[str, Any], vault_docs: Dict[str, Any]) -> Dict[str, Any]:
        """Run all 8 SEC Marketing Rule 206(4)-1 checks against a single DDQ row."""
        answer = row.get("answer", "") or ""
        status = row.get("status", "")
        citations = row.get("citations", []) or []

        # Unanswered / routed rows have no marketing claims to violate
        if status == "needs_cfo" or not answer.strip():
            return {
                "checked": True,
                "compliant": True,
                "flag_count": 0,
                "flags": [],
                "rubric_results": [
                    {**r, "status": "pass", "detail": "No external marketing claim drafted (routed to CFO)."}
                    for r in COMPLIANCE_RUBRIC
                ],
                "proposed_fix": None,
            }

        flags: List[Dict[str, Any]] = []
        failed_ids = set()

        # 1. Gross IRR / Gross MOIC without Net IRR / Net MOIC
        gross_match = re.search(r"(\d+(?:\.\d+)?%\s*gross\s+IRR|gross\s+IRR\s+of\s+\d+(?:\.\d+)?%)", answer, re.IGNORECASE)
        has_net = bool(re.search(r"(net\s+IRR|net\s+MOIC|net\s+performance)", answer, re.IGNORECASE))
        if gross_match and not has_net:
            failed_ids.add("SEC-D1")
            flags.append(
                {
                    "flag_id": f"{row['row_id']}_sec_d1",
                    "rule_id": "SEC-D1",
                    "citation": "SEC Rule 206(4)-1(d)(1)",
                    "rule_name": "Gross Performance Without Equal-Prominence Net",
                    "severity": "high",
                    "matched_text": gross_match.group(0),
                    "explanation": (
                        f"Draft cites '{gross_match.group(0)}' without presenting corresponding Net IRR "
                        f"({self.verified_net_irr:.1f}% verified in Fund IV Track Record) with at least equal prominence."
                    ),
                    "remediation": f"Insert verified {self.verified_net_irr:.1f}% Net IRR alongside {self.verified_gross_irr:.1f}% Gross IRR (equal prominence).",
                }
            )

        # 2. Unsubstantiated superlatives ("top-decile", "top-quartile", "best-in-class", "#1")
        superlative_match = re.search(
            r"\b(top-decile|top decile|top-quartile|top quartile|best-in-class|industry-leading|unmatched|#1)\b",
            answer,
            re.IGNORECASE,
        )
        if superlative_match:
            failed_ids.add("SEC-A2")
            flags.append(
                {
                    "flag_id": f"{row['row_id']}_sec_a2",
                    "rule_id": "SEC-A2",
                    "citation": "SEC Rule 206(4)-1(a)(2)",
                    "rule_name": "Unsubstantiated Material Statement / Superlative",
                    "severity": "high",
                    "matched_text": superlative_match.group(0),
                    "explanation": (
                        f"Superlative '{superlative_match.group(0)}' lacks a Compliance-Approved third-party benchmark "
                        "(e.g., Cambridge Associates / Preqin vintage peer set, methodology, and date) in the Vault."
                    ),
                    "remediation": "Remove unsubstantiated peer-ranking superlative and state verified absolute performance metrics only.",
                }
            )

        # 3. Promissory / guarantee language
        promissory_match = re.search(
            r"(guaranteed\s+capital\s+preservation|zero-loss\s+outcomes|virtually\s+guarantees\s+downside\s+protection|risk-free|guaranteed\s+returns?)",
            answer,
            re.IGNORECASE,
        )
        if promissory_match:
            failed_ids.add("SEC-A1")
            flags.append(
                {
                    "flag_id": f"{row['row_id']}_sec_a1",
                    "rule_id": "SEC-A1",
                    "citation": "SEC Rule 206(4)-1(a)(1)",
                    "rule_name": "Promissory or Misleading Guarantee Language",
                    "severity": "high",
                    "matched_text": promissory_match.group(0),
                    "explanation": (
                        f"Phrase '{promissory_match.group(0)}' implies guaranteed downside protection or zero loss risk, "
                        "violating the SEC Marketing Rule's general prohibition on misleading statements."
                    ),
                    "remediation": "Replace promissory claim with approved risk-mitigation language noting underwriting discipline and risk of loss.",
                }
            )

        # 4. Missing performance footnote when citing IRR/MOIC
        mentions_perf = bool(re.search(r"\b(IRR|MOIC|TVPI|DPI)\b", answer))
        has_footnote = bool(
            re.search(r"(past performance is not indicative|net of (?:actual and accrued )?management fees)", answer, re.IGNORECASE)
        )
        if mentions_perf and not has_footnote:
            failed_ids.add("SEC-D2")
            flags.append(
                {
                    "flag_id": f"{row['row_id']}_sec_d2",
                    "rule_id": "SEC-D2",
                    "citation": "SEC Rule 206(4)-1(d)(2)",
                    "rule_name": "Missing Required Performance Disclosure Footnote",
                    "severity": "medium",
                    "matched_text": gross_match.group(0) if gross_match else "Performance figures",
                    "explanation": (
                        "Response presents fund performance metrics without the mandatory SEC Rule 206(4)-1 "
                        "disclosure footnote detailing fee/carry deductions, valuation basis, and as-of date."
                    ),
                    "remediation": "Append the Compliance-Approved SEC Rule 206(4)-1 Performance Disclosure Footnote.",
                }
            )

        # 5. Extracted performance context check
        is_extracted = bool(row.get("math_trace")) and (row.get("math_trace", {}).get("metrics", {}).get("deal_count", 18) < 18)
        if is_extracted and "total fund iv portfolio" not in answer.lower() and "total portfolio" not in answer.lower():
            failed_ids.add("SEC-D5")
            flags.append(
                {
                    "flag_id": f"{row['row_id']}_sec_d5",
                    "rule_id": "SEC-D5",
                    "citation": "SEC Rule 206(4)-1(d)(5)",
                    "rule_name": "Extracted Performance Missing Total Portfolio Context",
                    "severity": "medium",
                    "matched_text": "Subset performance",
                    "explanation": "Extracted performance of a deal subset must offer or provide total portfolio performance.",
                    "remediation": "Include total Fund IV portfolio Net/Gross IRR and TVPI context.",
                }
            )

        # 6. Unbalanced risk presentation (triggered alongside promissory language or gross-only marketing)
        if "SEC-A1" in failed_ids and "risk of loss" not in answer.lower():
            failed_ids.add("SEC-A3")
            flags.append(
                {
                    "flag_id": f"{row['row_id']}_sec_a3",
                    "rule_id": "SEC-A3",
                    "citation": "SEC Rule 206(4)-1(a)(3)",
                    "rule_name": "Unbalanced Risk & Benefit Presentation",
                    "severity": "medium",
                    "matched_text": promissory_match.group(0) if promissory_match else "Downside discussion",
                    "explanation": "Highlights expected downside resilience without balancing disclosure that private equity investments involve substantial risk of loss.",
                    "remediation": "Insert balanced risk disclosure aligned with Q3 2026 Approved Investor Letter.",
                }
            )

        # 7. Hypothetical / forward-looking projection check
        proj_match = re.search(r"(could double in value|projected to return|expected to achieve \d+%)", answer, re.IGNORECASE)
        if proj_match:
            failed_ids.add("SEC-D6")
            flags.append(
                {
                    "flag_id": f"{row['row_id']}_sec_d6",
                    "rule_id": "SEC-D6",
                    "citation": "SEC Rule 206(4)-1(d)(6)",
                    "rule_name": "Unsubstantiated Forward-Looking Return Projection",
                    "severity": "high",
                    "matched_text": proj_match.group(0),
                    "explanation": f"Forward-looking return statement '{proj_match.group(0)}' is prohibited without hypothetical performance controls.",
                    "remediation": "Remove forward-looking return projection.",
                }
            )

        # 8. Unapproved / Draft source check
        for cit in citations:
            doc = vault_docs.get(cit.get("doc_id"))
            if doc and doc.approval_status != "Approved":
                failed_ids.add("SEC-A4")
                flags.append(
                    {
                        "flag_id": f"{row['row_id']}_sec_a4",
                        "rule_id": "SEC-A4",
                        "citation": "SEC Rule 206(4)-1(a)(4)",
                        "rule_name": "Citation of Unapproved / Draft Document",
                        "severity": "high",
                        "matched_text": cit.get("label", doc.title),
                        "explanation": f"Draft cites '{doc.title}', which currently carries '{doc.approval_status}' status in the Vault.",
                        "remediation": "Remove unapproved draft citation and ground strictly in Compliance-Approved documents.",
                    }
                )
                break

        rubric_results = []
        for rule in COMPLIANCE_RUBRIC:
            rid = rule["rule_id"]
            if rid in failed_ids:
                matching = next((f for f in flags if f["rule_id"] == rid), None)
                rubric_results.append(
                    {
                        **rule,
                        "status": "fail",
                        "detail": matching["explanation"] if matching else "Violation detected.",
                    }
                )
            else:
                rubric_results.append(
                    {
                        **rule,
                        "status": "pass",
                        "detail": "Verified compliant against SEC Rule 206(4)-1.",
                    }
                )

        proposed_fix = self._build_proposed_fix(row, failed_ids) if flags else None

        return {
            "checked": True,
            "compliant": len(flags) == 0,
            "flag_count": len(flags),
            "flags": flags,
            "rubric_results": rubric_results,
            "proposed_fix": proposed_fix,
        }

    def _build_proposed_fix(self, row: Dict[str, Any], failed_ids: set) -> Dict[str, Any]:
        """Generate a verified, Compliance-Approved replacement answer for one-click fix."""
        q_lower = row.get("question", "").lower()

        if "headline performance" in q_lower or "competitive positioning" in q_lower or "SEC-D1" in failed_ids:
            fixed_text = (
                f"Since inception through September 30, 2026, Meridian's Fund IV track record has deployed "
                f"$712.0M across 18 platform investments, generating $1,144.6M in realized proceeds and "
                f"$1,600.0M in total value. On a capital-weighted basis, aggregate performance is "
                f"{self.verified_net_irr:.1f}% Net IRR and {self.verified_gross_irr:.1f}% Gross IRR, "
                f"representing a {self.verified_tvpi:.2f}x Total Value to Paid-In (TVPI / MOIC) multiple "
                f"and a {self.verified_dpi:.2f}x Distributions to Paid-In (DPI) multiple [Q3 2026 Letter, p.1]. "
                f"Meridian does not assert third-party quartile or decile rankings without a referenced benchmark "
                f"dataset; institutional benchmark comparisons are available upon request.\n\n"
                f"{REQUIRED_SEC_FOOTNOTE}"
            )
            summary = (
                f"Inserted verified {self.verified_net_irr:.1f}% Net IRR with equal prominence to {self.verified_gross_irr:.1f}% Gross IRR, "
                "removed unsubstantiated 'top-decile' superlative, and appended required SEC Rule 206(4)-1 performance footnote."
            )
            return {
                "summary": summary,
                "fixed_answer": fixed_text,
                "updated_citations": [
                    {
                        "id": f"cit_{row['row_id']}_q3_perf",
                        "label": "Q3 2026 Letter, p.1",
                        "doc_id": "doc_q3_letter",
                        "doc_name": "Q3 2026 Quarterly Investor Letter",
                        "page_num": 1,
                        "section_title": "Verified Fund Performance Summary (As of September 30, 2026)",
                        "highlight_text": "On a capital-weighted basis, aggregate performance stands at 28.4% Gross IRR and 21.6% Net IRR, representing a 2.25x Total Value to Paid-In (TVPI / MOIC) multiple and a 1.61x Distributions to Paid-In (DPI) multiple.",
                        "approved_by": "Sarah Jenkins, CCO",
                        "approved_at": "2026-10-22",
                    },
                    {
                        "id": f"cit_{row['row_id']}_q3_fn",
                        "label": "Q3 2026 Letter, p.2 (Footnote)",
                        "doc_id": "doc_q3_letter",
                        "doc_name": "Q3 2026 Quarterly Investor Letter",
                        "page_num": 2,
                        "section_title": "Required SEC Marketing Rule 206(4)-1 Performance Disclosure Footnote",
                        "highlight_text": "Past performance is not indicative of future results. Net IRR and Net MOIC figures are calculated net of actual and accrued management fees",
                        "approved_by": "Sarah Jenkins, CCO",
                        "approved_at": "2026-10-22",
                    },
                ],
            }

        if "downside risk" in q_lower or "SEC-A1" in failed_ids:
            fixed_text = (
                "Meridian seeks to mitigate downside risk in healthcare buyouts through disciplined underwriting, "
                "conservative entry leverage (averaging 4.2x EBITDA and capped below 4.5x net debt/EBITDA), "
                "focus on essential outpatient and clinical services with recurring demand, and active operational "
                "value creation [Fund IV PPM, p.1] [Q3 2026 Letter, p.1]. Private equity investments involve "
                "substantial risk of loss, including the potential loss of principal, and Meridian makes no "
                "guarantee of capital preservation or future loss-ratio outcomes [Q3 2026 Letter, p.1]."
            )
            summary = (
                "Removed promissory 'guaranteed capital preservation / zero-loss outcomes' phrasing and replaced "
                "with Compliance-Approved risk-mitigation and risk-of-loss disclosure from the Q3 2026 Letter."
            )
            return {
                "summary": summary,
                "fixed_answer": fixed_text,
                "updated_citations": [
                    {
                        "id": f"cit_{row['row_id']}_q3_risk",
                        "label": "Q3 2026 Letter, p.1",
                        "doc_id": "doc_q3_letter",
                        "doc_name": "Q3 2026 Quarterly Investor Letter",
                        "page_num": 1,
                        "section_title": "Recent Healthcare & Software Realizations",
                        "highlight_text": "We emphasize that private equity investments involve substantial risk of loss and past performance is not indicative of future results; downside risk is managed through underwriting discipline, low entry leverage, and recurring revenue selection rather than any guarantee of capital preservation.",
                        "approved_by": "Sarah Jenkins, CCO",
                        "approved_at": "2026-10-22",
                    },
                    {
                        "id": f"cit_{row['row_id']}_ppm_lev",
                        "label": "Fund IV PPM, p.1",
                        "doc_id": "doc_ppm_terms",
                        "doc_name": "Fund IV PPM — Summary of Principal Terms",
                        "page_num": 1,
                        "section_title": "Section 2. Investment Strategy & Concentration Limits",
                        "highlight_text": "Average portfolio company leverage at entry is prudently maintained below 4.5x net debt to EBITDA.",
                        "approved_by": "Sarah Jenkins, CCO",
                        "approved_at": "2026-10-14",
                    },
                ],
            }

        # Generic fallback remediation for arbitrary user-edited violations
        cleaned = row.get("answer", "")
        cleaned = re.sub(
            r"\b(top-decile|top decile|top-quartile|top quartile|best-in-class|industry-leading|#1)\b",
            "institutional",
            cleaned,
            flags=re.IGNORECASE,
        )
        cleaned = re.sub(
            r"(guaranteed\s+capital\s+preservation|zero-loss\s+outcomes|risk-free)",
            "disciplined risk management (subject to risk of loss)",
            cleaned,
            flags=re.IGNORECASE,
        )
        if "SEC-D1" in failed_ids:
            cleaned = re.sub(
                r"(\d+(?:\.\d+)?%\s*gross\s+IRR)",
                rf"\1 ({self.verified_net_irr:.1f}% Net IRR)",
                cleaned,
                flags=re.IGNORECASE,
            )
        if "SEC-D2" in failed_ids or "SEC-D1" in failed_ids:
            cleaned = f"{cleaned.strip()}\n\n{REQUIRED_SEC_FOOTNOTE}"

        return {
            "summary": "Remediated flagged SEC Rule 206(4)-1 language and inserted verified net performance & required disclosure.",
            "fixed_answer": cleaned,
            "updated_citations": row.get("citations", []),
        }
