"""
Vault Engine: Document ingestion, governance (Approved vs. Draft),
exact page/paragraph indexing, and hybrid BM25 + keyword retrieval.
Strictly enforces that AI retrieval ONLY queries Approved documents.
"""

from __future__ import annotations

import csv
import math
import re
from dataclasses import dataclass, field, asdict
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from pypdf import PdfReader

DATA_DIR = Path(__file__).resolve().parent.parent / "data"

STOPWORDS = {
    "the", "and", "for", "that", "with", "from", "this", "are", "was", "were",
    "have", "has", "had", "your", "our", "their", "its", "any", "all", "into",
    "over", "under", "about", "what", "how", "who", "when", "where", "which",
    "provide", "describe", "detail", "outline", "summarize", "explain", "disclose",
    "fund", "meridian", "capital", "partners", "please", "including", "such",
    "per", "not", "can", "will", "may", "been", "being", "than", "also", "other",
}


def tokenize(text: str) -> List[str]:
    tokens = re.findall(r"[a-z0-9]+", text.lower())
    return [t for t in tokens if len(t) > 1 and t not in STOPWORDS]


@dataclass
class DocChunk:
    chunk_id: str
    doc_id: str
    doc_name: str
    doc_short: str
    page_num: int
    section_title: str
    text: str
    tokens: List[str] = field(default_factory=list)


@dataclass
class VaultDocument:
    doc_id: str
    title: str
    short_label: str
    file_name: str
    file_path: str
    doc_type: str  # "pdf" | "csv" | "txt"
    category: str
    approval_status: str  # "Approved" | "Draft"
    approved_by: Optional[str]
    approved_at: Optional[str]
    version: str
    doc_code: str
    description: str
    source_system: str = "Local Upload"
    entity_scope: str = "Fund IV"
    effective_period: str = "Q3 2026"
    owner_initials: str = "SJ"
    file_size_bytes: int = 0
    page_count: int = 1
    row_count: Optional[int] = None
    pages: List[Dict[str, Any]] = field(default_factory=list)
    csv_rows: List[Dict[str, Any]] = field(default_factory=list)

    def to_summary(self) -> Dict[str, Any]:
        return {
            "doc_id": self.doc_id,
            "title": self.title,
            "short_label": self.short_label,
            "file_name": self.file_name,
            "doc_type": self.doc_type,
            "category": self.category,
            "approval_status": self.approval_status,
            "approved_by": self.approved_by,
            "approved_at": self.approved_at,
            "version": self.version,
            "doc_code": self.doc_code,
            "description": self.description,
            "source_system": self.source_system,
            "entity_scope": self.entity_scope,
            "effective_period": self.effective_period,
            "owner_initials": self.owner_initials,
            "file_size_bytes": self.file_size_bytes,
            "page_count": self.page_count,
            "row_count": self.row_count,
        }


def _split_pdf_page_into_sections(page_text: str, page_num: int) -> List[Tuple[str, str]]:
    """Split extracted PDF page text into coherent section/paragraph blocks."""
    # Normalize line breaks while keeping logical headings intact
    lines = [ln.strip() for ln in page_text.splitlines() if ln.strip()]
    if not lines:
        return []

    heading_re = re.compile(
        r"^(Section\s+\d+\.|Q\d+\.\d+|Dear Limited Partners|Verified Fund Performance|Recent Healthcare|Q3 2026 Operational|Unverified Preliminary|Required SEC Marketing)",
        re.IGNORECASE,
    )

    sections: List[Tuple[str, List[str]]] = []
    current_title = f"Page {page_num}"
    current_lines: List[str] = []

    for line in lines:
        # Skip repeated banner headers if very short uppercase title at top
        if heading_re.match(line):
            if current_lines:
                sections.append((current_title, current_lines))
            current_title = line
            current_lines = []
        else:
            current_lines.append(line)

    if current_lines:
        sections.append((current_title, current_lines))

    results: List[Tuple[str, str]] = []
    for title, body_lines in sections:
        joined = " ".join(body_lines)
        joined = re.sub(r"\s+", " ", joined).strip()
        if len(joined) > 25:
            results.append((title, joined))
    return results


class VaultStore:
    def __init__(self) -> None:
        self.documents: Dict[str, VaultDocument] = {}
        self.chunks: List[DocChunk] = []
        self._load_default_vault()

    def _load_default_vault(self) -> None:
        specs = [
            {
                "doc_id": "doc_ppm_terms",
                "title": "Fund IV PPM — Summary of Principal Terms",
                "short_label": "Fund IV PPM",
                "file_name": "fund_iv_terms.pdf",
                "doc_type": "pdf",
                "category": "Legal & Fund Terms",
                "approval_status": "Approved",
                "approved_by": "Sarah Jenkins, CCO",
                "approved_at": "2026-10-14",
                "version": "v4.2",
                "doc_code": "MCP-F4-PPM-2026-V42",
                "source_system": "SharePoint",
                "entity_scope": "Fund IV",
                "effective_period": "Q3 2026",
                "description": "Management fee (2.0% / 1.5%), 20% carry, 8% European waterfall hurdle, 3% GP commit, and Key Person clauses.",
            },
            {
                "doc_id": "doc_past_ddq",
                "title": "Meridian Institutional ILPA DDQ (Approved Reference)",
                "short_label": "Approved ILPA DDQ",
                "file_name": "meridian_fund_iii_ddq.pdf",
                "doc_type": "pdf",
                "category": "Standardized DDQ",
                "approval_status": "Approved",
                "approved_by": "Sarah Jenkins, CCO",
                "approved_at": "2026-09-28",
                "version": "Q3 2026",
                "doc_code": "MCP-ILPA-DDQ-2026-Q3",
                "source_system": "SharePoint",
                "entity_scope": "Firm-Wide",
                "effective_period": "Q3 2026",
                "description": "Approved firm Q&As covering history, AUM, IC governance, ASC 820 valuation, SOC 2 cybersecurity, ESG, and SEC exams.",
            },
            {
                "doc_id": "doc_q3_letter",
                "title": "Q3 2026 Quarterly Investor Letter",
                "short_label": "Q3 2026 Letter",
                "file_name": "q3_2026_investor_letter.pdf",
                "doc_type": "pdf",
                "category": "Investor Reporting",
                "approval_status": "Approved",
                "approved_by": "Sarah Jenkins, CCO",
                "approved_at": "2026-10-22",
                "version": "Q3 2026 Final",
                "doc_code": "MCP-LTR-2026-Q3",
                "source_system": "SharePoint",
                "entity_scope": "Fund IV",
                "effective_period": "Q3 2026",
                "description": "Verified fund performance summary (28.4% Gross / 21.6% Net IRR), recent healthcare exits, and SEC footnotes.",
            },
            {
                "doc_id": "doc_track_record",
                "title": "Fund IV Verified Track Record Table",
                "short_label": "Track Record CSV",
                "file_name": "fund_iv_track_record.csv",
                "doc_type": "csv",
                "category": "Structured Performance Data",
                "approval_status": "Approved",
                "approved_by": "David Chen, CFO & Sarah Jenkins, CCO",
                "approved_at": "2026-10-20",
                "version": "As of Sep 30, 2026",
                "doc_code": "MCP-TR-2026-Q3",
                "source_system": "S&P iLEVEL",
                "entity_scope": "Deals (Fund IV)",
                "effective_period": "Sep 30, 2026",
                "description": "18 portfolio companies covering sector, geography, enterprise value, realized proceeds, Net/Gross IRR, and MOIC.",
            },
            {
                "doc_id": "doc_q4_draft",
                "title": "Q4 2026 Preliminary Marketing Commentary",
                "short_label": "Q4 Draft Notes",
                "file_name": "q4_2026_draft_commentary.pdf",
                "doc_type": "pdf",
                "category": "Internal IR Draft",
                "approval_status": "Draft",
                "approved_by": None,
                "approved_at": None,
                "version": "Draft v0.3",
                "doc_code": "MCP-DRAFT-2026-Q4",
                "source_system": "SharePoint (Drafts)",
                "entity_scope": "Fund IV",
                "effective_period": "Q4 2026 Draft",
                "owner_initials": "AR",
                "description": "Unapproved internal draft containing preliminary marks and marketing copy. Excluded from approved answers.",
            },
            {
                "doc_id": "doc_lpac_minutes",
                "title": "Fund IV Q3 2026 LPAC Meeting Minutes",
                "short_label": "Q3 LPAC Minutes",
                "file_name": "fund_iv_lpac_minutes_q3_2026.pdf",
                "doc_type": "pdf",
                "category": "Governance & LPAC",
                "approval_status": "Approved",
                "approved_by": "Sarah Jenkins, CCO",
                "approved_at": "2026-10-24",
                "version": "Final",
                "doc_code": "MCP-LPAC-2026-Q3",
                "source_system": "SharePoint",
                "entity_scope": "Fund IV",
                "effective_period": "Q3 2026",
                "owner_initials": "SJ",
                "description": "LPAC certification of 100% Management Fee offsets and Kroll third-party ASC 820 valuation review results.",
            },
            {
                "doc_id": "doc_soc2_cert",
                "title": "SOC 2 Type II Attestation Summary (Schellman)",
                "short_label": "SOC 2 Type II",
                "file_name": "meridian_soc2_type_ii_2026.pdf",
                "doc_type": "pdf",
                "category": "Cybersecurity & InfoSec",
                "approval_status": "Approved",
                "approved_by": "Alan Brooks, CTO & Sarah Jenkins, CCO",
                "approved_at": "2026-10-08",
                "version": "FY2026",
                "doc_code": "MCP-SOC2-2026",
                "source_system": "SharePoint",
                "entity_scope": "Firm-Wide",
                "effective_period": "Q3 2026",
                "owner_initials": "AB",
                "description": "Unqualified SOC 2 Type II report with zero exceptions; confirms upgrade to quarterly Bishop Fox penetration testing.",
            },
            {
                "doc_id": "doc_esg_report",
                "title": "2026 Annual ESG & Scope 1/2 GHG Report",
                "short_label": "2026 ESG Report",
                "file_name": "meridian_esg_ghg_report_2026.pdf",
                "doc_type": "pdf",
                "category": "ESG & Sustainability",
                "approval_status": "Approved",
                "approved_by": "Priya Nair & Sarah Jenkins, CCO",
                "approved_at": "2026-10-18",
                "version": "2026 Final",
                "doc_code": "MCP-ESG-2026",
                "source_system": "SharePoint",
                "entity_scope": "Firm-Wide",
                "effective_period": "Q3 2026",
                "owner_initials": "PN",
                "description": "UN PRI & EDCI annual portfolio disclosure covering 100% SASB pre-investment screening and Scope 1/2 GHG metrics.",
            },
            {
                "doc_id": "doc_val_policy",
                "title": "ASC 820 Fair Value Valuation Policy",
                "short_label": "Valuation Policy",
                "file_name": "fund_iv_valuation_policy_2026.pdf",
                "doc_type": "pdf",
                "category": "Valuation & Audit",
                "approval_status": "Approved",
                "approved_by": "David Chen, CFO",
                "approved_at": "2026-09-15",
                "version": "v3.1",
                "doc_code": "MCP-VAL-2026",
                "source_system": "SharePoint",
                "entity_scope": "Firm-Wide",
                "effective_period": "Q3 2026",
                "owner_initials": "DC",
                "description": "Quarterly Fair Value methodology, Valuation Committee charter, PwC audit timeline, and Kroll semi-annual Level 3 reviews.",
            },
            {
                "doc_id": "doc_q2_prior",
                "title": "Q2 2026 CalPERS Submission (Prior Quarter Reference)",
                "short_label": "Q2 Prior DDQ",
                "file_name": "q2_2026_calpers_prior_submission.pdf",
                "doc_type": "pdf",
                "category": "Historical Archive",
                "approval_status": "Draft",
                "approved_by": None,
                "approved_at": None,
                "version": "Superseded (Q2)",
                "doc_code": "MCP-HIST-2026-Q2",
                "source_system": "SharePoint (Archive)",
                "entity_scope": "Fund IV",
                "effective_period": "Q2 2026 (Superseded)",
                "owner_initials": "SJ",
                "description": "Archived Q2 2026 LP update retained for quarterly comparison (superseded by Q3 quarterly pen-testing policy).",
            },
        ]

        for spec in specs:
            fpath = DATA_DIR / spec["file_name"]
            if not fpath.exists():
                continue
            self._ingest_file(spec, fpath)

    def _ingest_file(self, spec: Dict[str, Any], fpath: Path) -> VaultDocument:
        doc = VaultDocument(
            doc_id=spec["doc_id"],
            title=spec["title"],
            short_label=spec["short_label"],
            file_name=spec["file_name"],
            file_path=str(fpath),
            doc_type=spec["doc_type"],
            category=spec["category"],
            approval_status=spec["approval_status"],
            approved_by=spec.get("approved_by"),
            approved_at=spec.get("approved_at"),
            version=spec.get("version", "v1.0"),
            doc_code=spec.get("doc_code", "MCP-DOC"),
            description=spec.get("description", ""),
            source_system=spec.get("source_system", "Local Upload"),
            entity_scope=spec.get("entity_scope", "Fund IV"),
            effective_period=spec.get("effective_period", "Q4 2026"),
            owner_initials=spec.get("owner_initials", "DC" if spec.get("doc_type") == "csv" else "SJ"),
            file_size_bytes=fpath.stat().st_size if fpath.exists() else 0,
        )

        if doc.doc_type == "pdf":
            reader = PdfReader(str(fpath))
            doc.page_count = len(reader.pages)
            for p_idx, page in enumerate(reader.pages, start=1):
                raw_text = page.extract_text() or ""
                sections = _split_pdf_page_into_sections(raw_text, p_idx)
                page_blocks = []
                for s_idx, (sec_title, sec_body) in enumerate(sections):
                    chunk_id = f"{doc.doc_id}_p{p_idx}_s{s_idx}"
                    page_blocks.append(
                        {
                            "chunk_id": chunk_id,
                            "section_title": sec_title,
                            "text": sec_body,
                        }
                    )
                    self.chunks.append(
                        DocChunk(
                            chunk_id=chunk_id,
                            doc_id=doc.doc_id,
                            doc_name=doc.title,
                            doc_short=doc.short_label,
                            page_num=p_idx,
                            section_title=sec_title,
                            text=sec_body,
                            tokens=tokenize(f"{sec_title} {sec_body}"),
                        )
                    )
                doc.pages.append(
                    {
                        "page_num": p_idx,
                        "raw_text": raw_text,
                        "blocks": page_blocks,
                    }
                )
        elif doc.doc_type == "csv":
            with fpath.open("r", encoding="utf-8") as f:
                reader = csv.DictReader(f)
                rows = list(reader)
            doc.csv_rows = rows
            doc.row_count = len(rows)
            doc.page_count = 1
        else:
            raw_text = fpath.read_text(encoding="utf-8", errors="ignore")
            doc.page_count = 1
            chunk_id = f"{doc.doc_id}_p1_s0"
            doc.pages.append(
                {
                    "page_num": 1,
                    "raw_text": raw_text,
                    "blocks": [
                        {
                            "chunk_id": chunk_id,
                            "section_title": doc.title,
                            "text": raw_text.strip(),
                        }
                    ],
                }
            )
            self.chunks.append(
                DocChunk(
                    chunk_id=chunk_id,
                    doc_id=doc.doc_id,
                    doc_name=doc.title,
                    doc_short=doc.short_label,
                    page_num=1,
                    section_title=doc.title,
                    text=raw_text.strip(),
                    tokens=tokenize(raw_text),
                )
            )

        self.documents[doc.doc_id] = doc
        return doc

    def add_uploaded_document(
        self,
        file_name: str,
        file_bytes: bytes,
        title: str,
        category: str,
        approval_status: str = "Draft",
    ) -> VaultDocument:
        safe_name = re.sub(r"[^a-zA-Z0-9._-]", "_", file_name)
        dest = DATA_DIR / f"uploaded_{safe_name}"
        dest.write_bytes(file_bytes)
        ext = dest.suffix.lower().lstrip(".")
        doc_type = "pdf" if ext == "pdf" else ("csv" if ext == "csv" else "txt")
        doc_id = f"doc_upload_{len(self.documents) + 1}"
        spec = {
            "doc_id": doc_id,
            "title": title or file_name,
            "short_label": (title or file_name)[:24],
            "file_name": dest.name,
            "doc_type": doc_type,
            "category": category or "Uploaded Source",
            "approval_status": approval_status,
            "approved_by": "Sarah Jenkins, CCO" if approval_status == "Approved" else None,
            "approved_at": "2026-10-29" if approval_status == "Approved" else None,
            "version": "Uploaded",
            "doc_code": f"MCP-UP-{len(self.documents) + 1:03d}",
            "description": f"Uploaded {doc_type.upper()} document ({len(file_bytes):,} bytes).",
        }
        return self._ingest_file(spec, dest)

    def set_approval_status(self, doc_id: str, status: str, actor: str = "Sarah Jenkins, CCO") -> Optional[VaultDocument]:
        doc = self.documents.get(doc_id)
        if not doc:
            return None
        doc.approval_status = status
        if status == "Approved":
            doc.approved_by = actor
            doc.approved_at = "2026-10-29"
        else:
            doc.approved_by = None
            doc.approved_at = None
        return doc

    def list_documents(self) -> List[Dict[str, Any]]:
        return [d.to_summary() for d in self.documents.values()]

    def get_document_detail(self, doc_id: str) -> Optional[Dict[str, Any]]:
        doc = self.documents.get(doc_id)
        if not doc:
            return None
        return {
            **doc.to_summary(),
            "pages": doc.pages,
            "csv_rows": doc.csv_rows,
        }

    def retrieve(self, query: str, top_k: int = 3, approved_only: bool = True) -> List[Dict[str, Any]]:
        """BM25 + heading-boost retrieval strictly scoped to Approved documents by default."""
        q_tokens = tokenize(query)
        if not q_tokens:
            return []

        candidate_chunks = [
            c
            for c in self.chunks
            if (not approved_only) or (self.documents[c.doc_id].approval_status == "Approved")
        ]
        if not candidate_chunks:
            return []

        n_docs = len(candidate_chunks)
        avg_dl = sum(len(c.tokens) for c in candidate_chunks) / max(n_docs, 1)
        k1, b = 1.5, 0.75

        df: Dict[str, int] = {}
        for qt in set(q_tokens):
            df[qt] = sum(1 for c in candidate_chunks if qt in c.tokens)

        scored: List[Tuple[float, DocChunk]] = []
        for chunk in candidate_chunks:
            dl = len(chunk.tokens)
            score = 0.0
            title_tokens = set(tokenize(chunk.section_title))
            for qt in q_tokens:
                tf = chunk.tokens.count(qt)
                if tf == 0:
                    continue
                idf = math.log((n_docs - df[qt] + 0.5) / (df[qt] + 0.5) + 1.0)
                denom = tf + k1 * (1 - b + b * (dl / max(avg_dl, 1.0)))
                term_score = idf * (tf * (k1 + 1)) / max(denom, 1e-6)
                if qt in title_tokens:
                    term_score *= 1.65
                score += term_score

            if score > 0:
                scored.append((score, chunk))

        scored.sort(key=lambda x: x[0], reverse=True)
        results = []
        for score, chunk in scored[:top_k]:
            doc = self.documents[chunk.doc_id]
            results.append(
                {
                    "score": round(score, 3),
                    "chunk_id": chunk.chunk_id,
                    "doc_id": chunk.doc_id,
                    "doc_name": doc.title,
                    "doc_short": doc.short_label,
                    "doc_code": doc.doc_code,
                    "page_num": chunk.page_num,
                    "section_title": chunk.section_title,
                    "text": chunk.text,
                    "approval_status": doc.approval_status,
                    "approved_by": doc.approved_by,
                    "approved_at": doc.approved_at,
                }
            )
        return results
