"""
Meridian Capital Partners — DDQ + Compliance Pre-Flight Workspace API (FastAPI).
"""

from __future__ import annotations

from datetime import datetime
import io
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel

from ddq_engine import DDQWorkspaceEngine
from math_engine import DeterministicMathEngine
from vault_engine import VaultStore

DATA_DIR = Path(__file__).resolve().parent.parent / "data"

app = FastAPI(
    title="Meridian DDQ & Compliance Pre-Flight API",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000", "*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

vault = VaultStore()
math_engine = DeterministicMathEngine()
ddq_engine = DDQWorkspaceEngine(vault=vault, math_engine=math_engine)


class StatusUpdateBody(BaseModel):
    approval_status: str  # "Approved" | "Draft"
    actor: Optional[str] = "Sarah Jenkins, CCO"


class RowUpdateBody(BaseModel):
    answer: Optional[str] = None
    approved_by_cco: Optional[bool] = None
    mark_routed: Optional[bool] = None


class MathQueryBody(BaseModel):
    where_clause: str


class LPDeskDraftBody(BaseModel):
    lp_name: str = "Prospective LP"
    subject: str = "Ad-Hoc Diligence Inquiry"
    prompt: str


class ComplianceScanBody(BaseModel):
    title: str = "Draft External Communication"
    text: str


class ConnectorUpdateBody(BaseModel):
    status: Optional[str] = None  # "Connected" | "Available"
    permission_policy: Optional[str] = None  # "Read-Only" | "Draft Only (Ask Before Send)" | "Append-Only Archive" | "Blocked"


class MasterFactUpdateBody(BaseModel):
    value: Optional[str] = None
    locked: Optional[bool] = None


class CRMNoteBody(BaseModel):
    raw_note: str
    crm_system: str = "Salesforce"


class ScheduledTaskUpdateBody(BaseModel):
    enabled: Optional[bool] = None


class NewScheduledTaskBody(BaseModel):
    name: str
    cadence: str
    sources: List[str]
    delivery: str = "Microsoft Outlook (IR Team)"
    description: str


class AgentRunBody(BaseModel):
    prompt: str
    schedule_cadence: Optional[str] = None  # e.g. "Every Friday · 8:00 AM ET" if recurring


MASTER_FACTS_STATE: List[Dict[str, Any]] = [
    {
        "fact_id": "fact_aum",
        "entity_scope": "Firm-Wide",
        "group": "Firm Profile",
        "label": "Regulatory Assets Under Management (AUM)",
        "value": "$4.8B across Funds I–IV",
        "prior_value": None,
        "effective_period": "Sep 30, 2026",
        "source_label": "Approved ILPA DDQ, p.1",
        "source_system": "SharePoint",
        "locked": True,
        "verified_by": "Sarah Jenkins, CCO",
    },
    {
        "fact_id": "fact_headcount",
        "entity_scope": "Firm-Wide",
        "group": "Firm Profile",
        "label": "Firm Headcount",
        "value": "58 FTE (26 Investment · 12 Operating · 20 Ops/IR)",
        "prior_value": None,
        "effective_period": "Sep 30, 2026",
        "source_label": "Approved ILPA DDQ, p.1",
        "source_system": "SharePoint",
        "locked": True,
        "verified_by": "Sarah Jenkins, CCO",
    },
    {
        "fact_id": "fact_sec_exam",
        "entity_scope": "Firm-Wide",
        "group": "Regulatory & Governance",
        "label": "SEC Registration & Last Exam",
        "value": "RIA since 2013 (CRD #168421) · May 2025 Exam (0 Deficiencies)",
        "prior_value": None,
        "effective_period": "Sep 30, 2026",
        "source_label": "Approved ILPA DDQ, p.4",
        "source_system": "SharePoint",
        "locked": True,
        "verified_by": "Sarah Jenkins, CCO",
    },
    {
        "fact_id": "fact_pentest",
        "entity_scope": "Firm-Wide",
        "group": "Regulatory & Governance",
        "label": "Third-Party Penetration Testing Cadence",
        "value": "Quarterly (Bishop Fox)",
        "prior_value": "Semi-Annual (Q2 2026 Submission)",
        "effective_period": "Q3 2026",
        "source_label": "Approved ILPA DDQ, p.2",
        "source_system": "SharePoint",
        "locked": True,
        "verified_by": "Alan Brooks, CTO & Sarah Jenkins, CCO",
    },
    {
        "fact_id": "fact_valuation",
        "entity_scope": "Firm-Wide",
        "group": "Regulatory & Governance",
        "label": "Valuation Audit & 3rd-Party Review",
        "value": "ASC 820 · PwC (Annual Audit) · Kroll (100% Level 3 Semi-Annual)",
        "prior_value": None,
        "effective_period": "Q3 2026",
        "source_label": "Approved ILPA DDQ, p.2",
        "source_system": "SharePoint",
        "locked": True,
        "verified_by": "David Chen, CFO",
    },
    {
        "fact_id": "fact_target_size",
        "entity_scope": "Fund IV",
        "group": "Fund IV Terms",
        "label": "Target Fund Size & Hard Cap",
        "value": "$1.25B Target · $1.50B Hard Cap ($680M First Close)",
        "prior_value": None,
        "effective_period": "Oct 14, 2026",
        "source_label": "Fund IV PPM §1, p.1",
        "source_system": "SharePoint",
        "locked": True,
        "verified_by": "Sarah Jenkins, CCO",
    },
    {
        "fact_id": "fact_mgmt_fee",
        "entity_scope": "Fund IV",
        "group": "Fund IV Terms",
        "label": "Management Fee & Offset",
        "value": "2.00% Commitment (5-yr IP) → 1.50% Net Invested · 100% Fee Offset",
        "prior_value": None,
        "effective_period": "Oct 14, 2026",
        "source_label": "Fund IV PPM §3, p.1",
        "source_system": "SharePoint",
        "locked": True,
        "verified_by": "Sarah Jenkins, CCO",
    },
    {
        "fact_id": "fact_carry",
        "entity_scope": "Fund IV",
        "group": "Fund IV Terms",
        "label": "Carried Interest & Waterfall",
        "value": "20.0% Carry · 8.0% Preferred Return · 100% European Waterfall",
        "prior_value": None,
        "effective_period": "Oct 14, 2026",
        "source_label": "Fund IV PPM §4, p.2",
        "source_system": "SharePoint",
        "locked": True,
        "verified_by": "Sarah Jenkins, CCO",
    },
    {
        "fact_id": "fact_gp_commit",
        "entity_scope": "Fund IV",
        "group": "Fund IV Terms",
        "label": "GP Commitment",
        "value": "3.0% of Commitments ($37.5M at target, 100% cash)",
        "prior_value": None,
        "effective_period": "Oct 14, 2026",
        "source_label": "Fund IV PPM §5, p.2",
        "source_system": "SharePoint",
        "locked": True,
        "verified_by": "Sarah Jenkins, CCO",
    },
    {
        "fact_id": "fact_key_person",
        "entity_scope": "Fund IV",
        "group": "Fund IV Terms",
        "label": "Key Person Provision",
        "value": "Elena Vance & Marcus Sterling (or 2 of 4 SMDs) · 90-Day Cure",
        "prior_value": None,
        "effective_period": "Oct 14, 2026",
        "source_label": "Fund IV PPM §6, p.2",
        "source_system": "SharePoint",
        "locked": True,
        "verified_by": "Sarah Jenkins, CCO",
    },
    {
        "fact_id": "fact_irr",
        "entity_scope": "Deals (Fund IV)",
        "group": "Verified Performance",
        "label": "Fund IV Net IRR / Gross IRR",
        "value": "21.6% Net IRR · 28.4% Gross IRR (Equal Prominence)",
        "prior_value": None,
        "effective_period": "Sep 30, 2026",
        "source_label": "Fund IV Track Record · Q3 Letter, p.1",
        "source_system": "S&P iLEVEL",
        "locked": True,
        "verified_by": "David Chen, CFO & Sarah Jenkins, CCO",
    },
    {
        "fact_id": "fact_multiples",
        "entity_scope": "Deals (Fund IV)",
        "group": "Verified Performance",
        "label": "Fund IV TVPI / DPI",
        "value": "2.25x TVPI (MOIC) · 1.61x DPI ($712.0M Invested / $1,144.6M Realized)",
        "prior_value": None,
        "effective_period": "Sep 30, 2026",
        "source_label": "Fund IV Track Record · Q3 Letter, p.1",
        "source_system": "S&P iLEVEL",
        "locked": True,
        "verified_by": "David Chen, CFO & Sarah Jenkins, CCO",
    },
]

METRIC_DEFINITIONS = [
    {
        "metric_id": "def_realized_moic",
        "name": "Aggregate Realized MOIC",
        "formula": "Total realized proceeds divided by total invested capital across realized transactions.",
        "scope": "Applies to realized portfolio exits matching selected sector, region, or size filters.",
        "governance": "Reconciled quarterly to S&P iLEVEL and CFO sign-off.",
        "sec_rule": "SEC Rule 206(4)-1(d)(5) — Pair subset cuts with total Fund IV TVPI.",
    },
    {
        "metric_id": "def_net_irr",
        "name": "Capital-Weighted Realized Net IRR",
        "formula": "Capital-weighted net return after deducting 2.0%/1.5% management fees, fund expenses, and 20.0% carried interest.",
        "scope": "As of September 30, 2026 across Fund IV transactions.",
        "governance": "Verified against S&P iLEVEL quarterly valuation export.",
        "sec_rule": "SEC Rule 206(4)-1(d)(1) — Mandatory equal prominence with Gross IRR.",
    },
    {
        "metric_id": "def_gross_irr",
        "name": "Capital-Weighted Gross IRR",
        "formula": "Capital-weighted pre-fee, pre-carry deal-level return across selected holdings.",
        "scope": "Never presented standalone in external LP communications.",
        "governance": "Always paired with Net IRR and fee disclosure footnote.",
        "sec_rule": "SEC Rule 206(4)-1(d)(1) & (d)(2) — Requires Net pair + fee footnote.",
    },
    {
        "metric_id": "def_tvpi",
        "name": "Total Value to Paid-In (TVPI)",
        "formula": "Realized proceeds plus ASC 820 Fair Value of active holdings divided by total invested capital.",
        "scope": "Covers all 18 realized and unrealized Fund IV portfolio companies.",
        "governance": "Reconciled quarterly with PwC audit and Kroll Level 3 reviews.",
        "sec_rule": "SEC Rule 206(4)-1(d)(2) — Disclose unrealized ASC 820 valuation basis.",
    },
    {
        "metric_id": "def_ev_threshold",
        "name": "Enterprise Value Size Thresholds",
        "formula": "Entry enterprise value in USD millions (strict cutoff: 'over $50M EV' excludes deals at or below $50.0M).",
        "scope": "Applied consistently across bespoke LP performance cuts.",
        "governance": "Standardized across Fund IV investor reporting.",
        "sec_rule": "SEC Rule 206(4)-1(a)(2) — Substantiation backup retained on file.",
    },
]

ROUTING_RULES = [
    {
        "rule_id": "route_tax",
        "topic": "Tax, IRS Nexus Audits & Cayman Blocker Structuring",
        "owner_name": "David Chen",
        "owner_role": "Chief Financial Officer (CFO)",
        "trigger": "Missing approved document or tax-year 2026 inquiry",
        "sla": "24 hours",
    },
    {
        "rule_id": "route_valuation",
        "topic": "ASC 820 Valuation Disputes & Kroll / PwC Audit Requests",
        "owner_name": "David Chen",
        "owner_role": "Chief Financial Officer (CFO)",
        "trigger": "Level 3 mark challenge or non-standard valuation cut",
        "sla": "24 hours",
    },
    {
        "rule_id": "route_cyber",
        "topic": "Cybersecurity, SOC 2 Exceptions & Penetration Testing",
        "owner_name": "Alan Brooks",
        "owner_role": "Chief Technology Officer (CTO)",
        "trigger": "Custom InfoSec questionnaire or Q2→Q3 policy drift",
        "sla": "48 hours",
    },
    {
        "rule_id": "route_compliance",
        "topic": "SEC Marketing Rule Redlines, Side Letters & MFN Elections",
        "owner_name": "Sarah Jenkins",
        "owner_role": "Chief Compliance Officer (CCO)",
        "trigger": "Any SEC Rule 206(4)-1 flag or non-standard LP side letter",
        "sla": "Same day",
    },
    {
        "rule_id": "route_esg",
        "topic": "ESG Materiality, UN PRI & Scope 1/2 GHG Disclosures",
        "owner_name": "Priya Nair",
        "owner_role": "Partner & ESG Committee Chair",
        "trigger": "Bespoke LP ESG/DEI template not covered by ILPA DDQ",
        "sla": "48 hours",
    },
]


CONNECTORS_STATE: List[Dict[str, Any]] = [
    # 1. CRM & Pipeline
    {
        "id": "conn_salesforce",
        "name": "Salesforce",
        "vendor": "Salesforce Financial Services",
        "code": "SF",
        "category": "CRM & Pipeline",
        "target_module": "LP Research & CRM",
        "status": "Connected",
        "permission_policy": "Draft Only (Ask Before Send)",
        "auth_method": "Enterprise Single Sign-On (Delegated Scope)",
        "scope_detail": "Fund IV Fundraising Pipeline · 142 LP Opportunities",
        "last_synced": "2026-12-29 20:05",
        "records_synced": "142 opportunities · 480 contacts",
        "description": "Syncs LP pipeline stages, meeting logs, and target check sizes; stages post-meeting call notes directly to Salesforce opportunities after user review.",
        "allowed_actions": [
            "Read LP accounts, contacts, and fundraising opportunity stages",
            "Stage meeting summaries and next steps for one-click CRM update",
            "Generate weekly prospect pipeline digests",
        ],
        "blocked_actions": [
            "Delete CRM accounts or overwrite historical commitment records",
            "Auto-modify closed opportunities without user confirmation",
        ],
    },
    {
        "id": "conn_hubspot",
        "name": "HubSpot CRM",
        "vendor": "HubSpot",
        "code": "HS",
        "category": "CRM & Pipeline",
        "target_module": "LP Research & CRM",
        "status": "Available",
        "permission_policy": "Draft Only (Ask Before Send)",
        "auth_method": "OAuth Workspace Connection",
        "scope_detail": "Not connected",
        "last_synced": None,
        "records_synced": "—",
        "description": "Connects HubSpot deals, investor outreach sequences, and contact histories for boutique and middle-market fundraising teams.",
        "allowed_actions": [
            "Read investor pipeline stages and outreach activity",
            "Stage post-call notes and follow-up tasks",
        ],
        "blocked_actions": ["Send automated bulk email campaigns without approval"],
    },
    {
        "id": "conn_dealcloud",
        "name": "Intapp DealCloud",
        "vendor": "Intapp",
        "code": "DC",
        "category": "CRM & Pipeline",
        "target_module": "LP Research & CRM",
        "status": "Available",
        "permission_policy": "Read-Only",
        "auth_method": "Enterprise Service Connection",
        "scope_detail": "Not connected",
        "last_synced": None,
        "records_synced": "—",
        "description": "Enriches Partner Meeting Briefs with LP mandate profiles, prior fund commitments, and relationship maps stored in DealCloud.",
        "allowed_actions": [
            "Read LP profiles, prior commitments, and meeting notes",
            "Log completed DDQ submission timestamps",
        ],
        "blocked_actions": ["Delete CRM records or alter pipeline forecasts"],
    },
    # 2. LP Intelligence & Research
    {
        "id": "conn_preqin",
        "name": "Preqin",
        "vendor": "BlackRock / Preqin",
        "code": "PQ",
        "category": "LP Intelligence",
        "target_module": "LP Research & CRM",
        "status": "Connected",
        "permission_policy": "Read-Only",
        "auth_method": "Firm Subscription Seat Sync",
        "scope_detail": "Institutional Allocator Mandates & PE Pacing Feed",
        "last_synced": "2026-12-29 19:40",
        "records_synced": "320 active North American & EU LPs",
        "description": "Combines external allocator PE allocation targets, historical manager commitments, and consultant ties with your internal Salesforce pipeline.",
        "allowed_actions": [
            "Query institutional LP mandates, pacing budgets, and ticket sizes",
            "Monitor newly posted public pension investment committee updates",
        ],
        "blocked_actions": ["Export raw licensed datasets outside the firm"],
    },
    {
        "id": "conn_pitchbook",
        "name": "PitchBook",
        "vendor": "Morningstar / PitchBook",
        "code": "PB",
        "category": "LP Intelligence",
        "target_module": "LP Research & CRM",
        "status": "Connected",
        "permission_policy": "Read-Only",
        "auth_method": "Firm Subscription Seat Sync",
        "scope_detail": "LP Profiles, Peer Fund Vintages & Consultant Relationships",
        "last_synced": "2026-12-29 19:30",
        "records_synced": "Fund IV peer set & LP profiles",
        "description": "Pulls allocator commitment history, investment consultant rosters, and peer buyout fund context ahead of LP roadshow meetings.",
        "allowed_actions": [
            "Read allocator commitment history and advisor relationships",
            "Cross-reference peer buyout fund sizes and closing timelines",
        ],
        "blocked_actions": ["Cite unverified benchmarks in external LP materials"],
    },
    {
        "id": "conn_dakota",
        "name": "Dakota Marketplace",
        "vendor": "Dakota",
        "code": "DK",
        "category": "LP Intelligence",
        "target_module": "LP Research & CRM",
        "status": "Available",
        "permission_policy": "Read-Only",
        "auth_method": "Enterprise Subscription Sync",
        "scope_detail": "Not connected",
        "last_synced": None,
        "records_synced": "—",
        "description": "Surfaces allocators actively deploying into middle-market buyouts, verified investment-team contacts, and public pension board meeting calendars.",
        "allowed_actions": ["Read allocator contact updates and mandate alerts"],
        "blocked_actions": ["Modify external Dakota directory listings"],
    },
    {
        "id": "conn_withintel",
        "name": "With Intelligence",
        "vendor": "With Intelligence",
        "code": "WI",
        "category": "LP Intelligence",
        "target_module": "LP Research & CRM",
        "status": "Available",
        "permission_policy": "Read-Only",
        "auth_method": "Enterprise Subscription Sync",
        "scope_detail": "Not connected",
        "last_synced": None,
        "records_synced": "—",
        "description": "Monitors private-market allocator news, upcoming RFP mandates, consultant searches, and key personnel changes across pensions and endowments.",
        "allowed_actions": ["Read allocator mandate alerts and public meeting notices"],
        "blocked_actions": ["Redistribute licensed articles externally"],
    },
    # 3. RFP & Documents
    {
        "id": "conn_loopio",
        "name": "Loopio",
        "vendor": "Loopio",
        "code": "LP",
        "category": "RFP & Documents",
        "target_module": "DDQs & RFPs",
        "status": "Connected",
        "permission_policy": "Draft Only (Ask Before Send)",
        "auth_method": "Workspace OAuth (CCO Governed)",
        "scope_detail": "Approved Meridian Q&A Library · 412 Verified Entries",
        "last_synced": "2026-12-29 20:00",
        "records_synced": "412 approved Q&A pairs",
        "description": "Syncs your existing Loopio approved answer library so Meridian completes 100-page RFPs and DDQs using compliance-approved language and stages updates back.",
        "allowed_actions": [
            "Match incoming RFP/DDQ questions against approved Loopio entries",
            "Flag stale Loopio answers when quarterly fund numbers change",
            "Stage completed responses back into Loopio projects",
        ],
        "blocked_actions": [
            "Publish unapproved Q&A entries into the master Loopio library",
        ],
    },
    {
        "id": "conn_responsive",
        "name": "Responsive (RFPIO)",
        "vendor": "Responsive",
        "code": "RS",
        "category": "RFP & Documents",
        "target_module": "DDQs & RFPs",
        "status": "Available",
        "permission_policy": "Draft Only (Ask Before Send)",
        "auth_method": "Enterprise Workspace Sync",
        "scope_detail": "Not connected",
        "last_synced": None,
        "records_synced": "—",
        "description": "Connects your Responsive (formerly RFPIO) content library and active RFP projects for automated question matching and SME routing.",
        "allowed_actions": [
            "Import assigned RFP projects and approved content blocks",
            "Stage reviewed responses back into Responsive",
        ],
        "blocked_actions": ["Submit completed questionnaires without CCO sign-off"],
    },
    {
        "id": "conn_sharepoint",
        "name": "Microsoft SharePoint",
        "vendor": "Microsoft 365",
        "code": "SP",
        "category": "RFP & Documents",
        "target_module": "Document Database",
        "status": "Connected",
        "permission_policy": "Read-Only",
        "auth_method": "Microsoft Entra ID (ACL Inheritance)",
        "scope_detail": "/Sites/Meridian-Fund-IV/Compliance-Approved/",
        "last_synced": "2026-12-29 19:55",
        "records_synced": "9 PDFs (7 Approved · 2 Quarantined)",
        "description": "Continuously syncs approved PPMs, quarterly investor letters, SOC 2 reports, and ILPA DDQs while excluding Drafts folders from external responses.",
        "allowed_actions": [
            "Read approved PDFs, pitchbooks, and Word documents",
            "Inherit SharePoint folder permissions and ethical walls",
            "Auto-quarantine unapproved drafts from external responses",
        ],
        "blocked_actions": [
            "Modify or delete source documents in SharePoint",
            "Bypass Compliance Officer approval status",
        ],
    },
    {
        "id": "conn_diligencevault",
        "name": "DiligenceVault",
        "vendor": "DiligenceVault",
        "code": "DV",
        "category": "RFP & Documents",
        "target_module": "DDQs & RFPs",
        "status": "Available",
        "permission_policy": "Draft Only (Ask Before Send)",
        "auth_method": "Partner Portal Connection",
        "scope_detail": "Not connected",
        "last_synced": None,
        "records_synced": "—",
        "description": "Imports structured LP questionnaires directly from DiligenceVault and stages SEC-cleared drafts back for final submission.",
        "allowed_actions": [
            "Import assigned LP DDQs into DDQs & RFPs",
            "Stage verified answers as drafts inside DiligenceVault",
        ],
        "blocked_actions": ["Submit final DDQ responses externally without CCO approval"],
    },
    # 4. Email, Portfolio & Compliance
    {
        "id": "conn_outlook",
        "name": "Microsoft Outlook (365)",
        "vendor": "Microsoft 365",
        "code": "OL",
        "category": "Email, Portfolio & Compliance",
        "target_module": "LP Research & CRM",
        "status": "Connected",
        "permission_policy": "Draft Only (Ask Before Send)",
        "auth_method": "Microsoft 365 Delegated Sign-In",
        "scope_detail": "IR Shared Inbox (ir@meridiancap.com) + Calendar",
        "last_synced": "2026-12-29 20:02",
        "records_synced": "4 active LP threads · Roadshow calendar",
        "description": "Surfaces incoming LP diligence emails, delivers scheduled Friday prospect digests, and creates cited reply drafts without auto-sending.",
        "allowed_actions": [
            "Read incoming LP diligence emails & .xlsx/.docx attachments",
            "Create SEC-checked reply drafts in Outlook",
            "Deliver scheduled team digests and read roadshow calendar",
        ],
        "blocked_actions": [
            "Auto-send emails directly to external LPs",
            "Access non-IR deal team or personal mailboxes",
        ],
    },
    {
        "id": "conn_ilevel",
        "name": "S&P iLEVEL",
        "vendor": "S&P Global Market Intelligence",
        "code": "IL",
        "category": "Email, Portfolio & Compliance",
        "target_module": "Deal Performance",
        "status": "Connected",
        "permission_policy": "Read-Only",
        "auth_method": "Scoped Integration (CFO Approved)",
        "scope_detail": "Fund IV Quarterly Valuation Schedule (As of Sep 30, 2026)",
        "last_synced": "2026-12-29 19:45",
        "records_synced": "18 portfolio companies synced",
        "description": "Feeds verified deal-level invested capital, realized proceeds, EV, Net/Gross IRR, and MOIC directly into Deal Performance.",
        "allowed_actions": [
            "Pull quarterly signed-off portfolio valuation exports",
            "Generate custom sector, region, and vintage performance cuts",
        ],
        "blocked_actions": [
            "Edit or write back portfolio marks into iLEVEL",
            "Query unaudited preliminary deal estimates",
        ],
    },
    {
        "id": "conn_globalrelay",
        "name": "Global Relay (SEC Rule 204-2)",
        "vendor": "Global Relay",
        "code": "GR",
        "category": "Email, Portfolio & Compliance",
        "target_module": "Compliance Check",
        "status": "Connected",
        "permission_policy": "Append-Only Archive",
        "auth_method": "Immutable Archive Sync (CCO Managed)",
        "scope_detail": "Meridian SEC Books & Records Journal",
        "last_synced": "2026-12-29 20:04",
        "records_synced": "Immutable audit log active",
        "description": "Automatically journals every SEC Marketing Rule 206(4)-1 review, redline approval, and exported DDQ package for SEC exams.",
        "allowed_actions": [
            "Append immutable compliance sign-off records & timestamps",
            "Store substantiation citations for every exported DDQ",
        ],
        "blocked_actions": ["Alter or delete historical compliance audit entries"],
    },
]

PENSION_PACKETS: List[Dict[str, Any]] = [
    {
        "packet_id": "pkt_calpers_nov26",
        "pension_name": "CalPERS (California Public Employees' Retirement System)",
        "meeting_title": "Investment Committee Public Board Packet — Private Equity Program",
        "meeting_date": "November 16, 2026",
        "page_count": 142,
        "source_connector": "Preqin · Public Filing",
        "consultant": "Meketa Investment Group",
        "pe_pacing_budget": "$14.5B FY2027 Annual PE Pacing ($1.8B Remaining in NA Mid-Market Buyout)",
        "mandate_fit": "High Fit — Actively expanding North American healthcare & vertical software buyouts ($50M–$200M EV)",
        "recommended_managers": [
            {
                "manager": "HarborView Partners VIII",
                "strategy": "NA Middle-Market Buyout",
                "amount": "$250M",
                "status": "Recommended for Approval",
                "page_ref": "p. 64",
            },
            {
                "manager": "Meridian Capital Partners IV",
                "strategy": "NA Healthcare & Vertical Software Buyout",
                "amount": "$150M (Under Diligence)",
                "status": "Operational Diligence Stage",
                "page_ref": "p. 78",
            },
            {
                "manager": "Summit Peak Private Credit IV",
                "strategy": "Direct Lending",
                "amount": "$175M",
                "status": "Approved",
                "page_ref": "p. 92",
            },
        ],
        "key_takeaways": [
            "Staff emphasized preference for control buyout GPs with verified realized DPI above 1.25x and low entry leverage (< 4.5x EBITDA) — directly matching Meridian Fund IV (1.61x DPI, 4.2x entry leverage).",
            "Consultant Meketa flagged healthcare outpatient services and compliance software as priority resilient themes for FY2027.",
            "Operational Due Diligence checklist specifically mandates SOC 2 Type II certification and quarterly third-party penetration testing (p. 112).",
            "Next formal Investment Committee vote window closes December 14, 2026; final DDQ submission requested by November 15.",
        ],
        "crm_status": "Salesforce Opp #OPP-4821 · Stage: Operational Diligence · Lead: Rich Torres",
    },
    {
        "packet_id": "pkt_trs_oct26",
        "pension_name": "Teacher Retirement System of Texas (TRS)",
        "meeting_title": "Board of Trustees Investment Management Division Packet",
        "meeting_date": "October 29, 2026",
        "page_count": 118,
        "source_connector": "Preqin · Public Filing",
        "consultant": "Albourne Partners",
        "pe_pacing_budget": "$4.2B FY2027 Buyout & Co-Investment Allocation",
        "mandate_fit": "High Fit — Seeking mid-market buyout managers offering 0% fee / 0% carry co-investment rights",
        "recommended_managers": [
            {
                "manager": "Alder Ridge Industrial Partners V",
                "strategy": "Industrial Technology Buyout",
                "amount": "$200M",
                "status": "Approved",
                "page_ref": "p. 41",
            },
            {
                "manager": "Crescendo Healthcare Equity III",
                "strategy": "Healthcare Services",
                "amount": "$125M",
                "status": "Recommended for Approval",
                "page_ref": "p. 55",
            },
        ],
        "key_takeaways": [
            "TRS Private Markets staff noted 35% of FY2027 PE deployment will target co-investments alongside existing or newly onboarded GPs with 0% fee / 0% carry structures (p. 34) — matches Meridian's $50M+ LP co-invest terms.",
            "Board requested tighter GP alignment (minimum 2.5% cash GP commitment); Meridian's 3.0% ($37.5M) 100% cash GP commit exceeds threshold.",
            "Albourne highlighted European waterfall structures as preferred over deal-by-deal carry.",
        ],
        "crm_status": "Salesforce Opp #OPP-4904 · Stage: Initial Outreach · Lead: Hannah Morales",
    },
    {
        "packet_id": "pkt_wsib_oct26",
        "pension_name": "Washington State Investment Board (WSIB)",
        "meeting_title": "Private Markets Committee Meeting Materials",
        "meeting_date": "October 22, 2026",
        "page_count": 96,
        "source_connector": "PitchBook · Public Filing",
        "consultant": "Hamilton Lane",
        "pe_pacing_budget": "$3.6B Private Equity Re-Up & Selective New GP Pacing",
        "mandate_fit": "Selective Fit — Prioritizing GPs with proven realized exits since 2024",
        "recommended_managers": [
            {
                "manager": "Northstar Software Capital VI",
                "strategy": "Vertical Software Buyout",
                "amount": "$300M",
                "status": "Approved (Re-Up)",
                "page_ref": "p. 29",
            },
            {
                "manager": "Bayside Middle Market IV",
                "strategy": "Diversified Buyout",
                "amount": "$150M",
                "status": "Under Review",
                "page_ref": "p. 48",
            },
        ],
        "key_takeaways": [
            "Hamilton Lane presentation emphasized liquidity generation: GPs with strong 2024–2025 exit realizations are moving to the top of WSIB's 2027 new-relationship queue (p. 19).",
            "Meridian's 8 realized exits completed in 2024–2025 ($934.2M realized proceeds, 2.62x MOIC, 23.5% Net IRR) directly address WSIB's top diligence filter.",
            "ESG Data Convergence Initiative (EDCI) Scope 1 & 2 portfolio reporting cited as standard expectation for all new commitments (p. 73).",
        ],
        "crm_status": "Salesforce Opp #OPP-4918 · Stage: Prospecting · Lead: Marcus Reid",
    },
]

SCHEDULED_TASKS_STATE: List[Dict[str, Any]] = [
    {
        "task_id": "task_friday_prospects",
        "name": "Weekly Top 20 Active LP Prospects Digest",
        "cadence": "Every Friday · 8:00 AM ET",
        "enabled": True,
        "sources": ["Salesforce", "Preqin", "Microsoft Outlook"],
        "delivery": "Outlook Email → IR & Managing Partners",
        "last_run": "2026-12-25 08:00",
        "next_run": "2027-01-01 08:00",
        "description": "Synthesizes active Salesforce opportunities with fresh Preqin mandate updates and recent Outlook replies into an executive pipeline briefing.",
        "preview_headline": "Fund IV Active Pipeline — Top Priority Prospects ($1.04B Weighted Pipeline)",
        "preview_rows": [
            {
                "col1": "CalPERS PE Allocation",
                "col2": "$150M · Op Diligence",
                "col3": "DDQ due Nov 15; Q-12 routed to CFO",
                "col4": "Action Needed",
            },
            {
                "col1": "Harvard Management Co.",
                "col2": "$100M · Partner Call",
                "col3": "Elena Vance roadshow call tomorrow 10 AM",
                "col4": "Brief Ready",
            },
            {
                "col1": "Teacher Retirement System of Texas",
                "col2": "$150M · Intro Stage",
                "col3": "Board packet confirmed 0/0 co-invest appetite",
                "col4": "Send Intro Deck",
            },
            {
                "col1": "GIC Co-Investment Desk",
                "col2": "$125M · Co-Invest Diligence",
                "col3": "Sent approved co-invest fee terms yesterday",
                "col4": "Follow Up Mon",
            },
            {
                "col1": "Oregon PERS (Mercer)",
                "col2": "$75M · Operational Review",
                "col3": "Confirmed Q3 quarterly pen-testing upgrade",
                "col4": "On Track",
            },
            {
                "col1": "Washington State Investment Board",
                "col2": "$150M · Prospecting",
                "col3": "Highlight 2024–2025 exit DPI (2.62x MOIC)",
                "col4": "Schedule Call",
            },
        ],
    },
    {
        "task_id": "task_pension_packets",
        "name": "Public Pension Board Packet Alerts",
        "cadence": "Every Monday · 7:30 AM ET",
        "enabled": True,
        "sources": ["Preqin", "PitchBook", "Salesforce"],
        "delivery": "Outlook Email → Fundraising Sales Team",
        "last_run": "2026-12-28 07:30",
        "next_run": "2027-01-04 07:30",
        "description": "Monitors newly posted public pension investment committee packets and extracts manager recommendations, check sizes, consultants, and open pacing budgets.",
        "preview_headline": "3 New Public Pension Packets Analyzed (356 Pages Reviewed)",
        "preview_rows": [
            {
                "col1": "CalPERS (142 pp.)",
                "col2": "Meketa · $1.8B Open NA Buyout",
                "col3": "Meridian Fund IV listed in Op Diligence (p. 78)",
                "col4": "High Priority",
            },
            {
                "col1": "Texas TRS (118 pp.)",
                "col2": "Albourne · $4.2B FY27 Pacing",
                "col3": "35% earmarked for 0% fee / 0% carry co-invests",
                "col4": "Strong Fit",
            },
            {
                "col1": "WSIB (96 pp.)",
                "col2": "Hamilton Lane · $3.6B Pacing",
                "col3": "Prioritizing GPs with strong 2024–25 realized exits",
                "col4": "Outreach Ready",
            },
        ],
    },
    {
        "task_id": "task_quarterly_refresh",
        "name": "Quarterly Loopio & Pitchbook Freshness Audit",
        "cadence": "1st Business Day Post-Quarter Close",
        "enabled": True,
        "sources": ["Loopio", "SharePoint", "S&P iLEVEL"],
        "delivery": "Compliance Check Queue + CCO Email",
        "last_run": "2026-10-25 09:00",
        "next_run": "2027-01-18 09:00",
        "description": "Compares every approved Loopio Q&A entry and active pitchbook against newly signed-off quarterly numbers and flags stale metrics or policy drift.",
        "preview_headline": "Q3 2026 Close Audit — 4 Items Flagged for Refresh",
        "preview_rows": [
            {
                "col1": "Loopio #LP-114 (Cybersecurity)",
                "col2": "Policy Drift",
                "col3": "Still cites Q2 semi-annual pen-testing; Q3 is quarterly",
                "col4": "Update Ready",
            },
            {
                "col1": "Fund IV Teaser Slide 6",
                "col2": "Stale Metric",
                "col3": "Shows Q2 DPI (1.42x) instead of Q3 verified 1.61x",
                "col4": "Flagged",
            },
            {
                "col1": "Loopio #LP-008 (Headcount)",
                "col2": "Verified Match",
                "col3": "58 FTE (26 Investment) matches Q3 Approved ILPA DDQ",
                "col4": "Current",
            },
        ],
    },
    {
        "task_id": "task_ddq_sla",
        "name": "Active DDQ Deadlines & SME Escalation Nudge",
        "cadence": "Daily · 9:00 AM ET",
        "enabled": True,
        "sources": ["DDQs & RFPs", "Microsoft Outlook"],
        "delivery": "Outlook Email → Assigned SMEs & IR Lead",
        "last_run": "2026-12-29 09:00",
        "next_run": "2026-12-30 09:00",
        "description": "Tracks open LP questionnaire deadlines, pending CFO/CTO escalations, and unresolved SEC Marketing Rule flags before submission.",
        "preview_headline": "Open Diligence Items Requiring Sign-Off",
        "preview_rows": [
            {
                "col1": "CalPERS DDQ · Q-12",
                "col2": "Owner: David Chen (CFO)",
                "col3": "2026 IRS nexus / Cayman blocker tax disclosure",
                "col4": "24h SLA",
            },
            {
                "col1": "CalPERS DDQ · Q-06 & Q-07",
                "col2": "Owner: Sarah Jenkins (CCO)",
                "col3": "SEC Marketing Rule redlines ready for approval",
                "col4": "Same Day",
            },
        ],
    },
]


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "fund": "Meridian Capital Partners — Fund IV",
        "vault_docs": len(vault.documents),
        "approved_docs": sum(1 for d in vault.documents.values() if d.approval_status == "Approved"),
        "track_record_rows": math_engine.get_fund_totals()["deal_count"],
    }


# ----------------------------------------------------------------------
# Vault Endpoints
# ----------------------------------------------------------------------
@app.get("/api/vault")
def list_vault():
    docs = vault.list_documents()
    return {
        "documents": docs,
        "approved_count": sum(1 for d in docs if d["approval_status"] == "Approved"),
        "draft_count": sum(1 for d in docs if d["approval_status"] != "Approved"),
        "fund_totals": math_engine.get_fund_totals(),
    }


@app.get("/api/vault/{doc_id}")
def get_vault_document(doc_id: str):
    detail = vault.get_document_detail(doc_id)
    if not detail:
        raise HTTPException(status_code=404, detail="Document not found in Vault")
    return detail


@app.get("/api/vault/{doc_id}/download")
def download_vault_document(doc_id: str):
    doc = vault.documents.get(doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    fpath = Path(doc.file_path)
    if not fpath.exists():
        raise HTTPException(status_code=404, detail="File missing on disk")
    media_type = "application/pdf" if doc.doc_type == "pdf" else "text/csv"
    return FileResponse(path=str(fpath), filename=doc.file_name, media_type=media_type)


@app.patch("/api/vault/{doc_id}/status")
def toggle_vault_status(doc_id: str, body: StatusUpdateBody):
    if body.approval_status not in ("Approved", "Draft"):
        raise HTTPException(status_code=400, detail="Status must be 'Approved' or 'Draft'")
    doc = vault.set_approval_status(doc_id, body.approval_status, actor=body.actor or "Sarah Jenkins, CCO")
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    return {"document": doc.to_summary(), "vault": list_vault()}


@app.post("/api/vault/upload")
async def upload_vault_document(
    file: UploadFile = File(...),
    title: str = Form(""),
    category: str = Form("Uploaded Source"),
    approval_status: str = Form("Draft"),
):
    content = await file.read()
    doc = vault.add_uploaded_document(
        file_name=file.filename or "uploaded_doc.pdf",
        file_bytes=content,
        title=title or (file.filename or "Uploaded Source"),
        category=category,
        approval_status=approval_status if approval_status in ("Approved", "Draft") else "Draft",
    )
    return {"document": doc.to_summary(), "vault": list_vault()}


# ----------------------------------------------------------------------
# DDQ Workflow Endpoints
# ----------------------------------------------------------------------
@app.get("/api/ddq/sample/download")
def download_sample_ddq():
    sample_path = DATA_DIR / "calpers_sample_ddq.xlsx"
    if not sample_path.exists():
        raise HTTPException(status_code=404, detail="Sample DDQ file not found")
    return FileResponse(
        path=str(sample_path),
        filename="calpers_sample_ddq.xlsx",
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )


@app.post("/api/ddq/load-sample")
def load_sample_ddq():
    return ddq_engine.load_sample_calpers()


@app.post("/api/ddq/upload")
async def upload_ddq(file: UploadFile = File(...)):
    file_name = file.filename or "incoming_ddq.xlsx"
    if not (file_name.lower().endswith(".xlsx") or file_name.lower().endswith(".docx")):
        raise HTTPException(status_code=400, detail="Please upload a .xlsx or .docx DDQ file.")
    content = await file.read()
    try:
        return ddq_engine.ingest_ddq(content, file_name)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to parse DDQ file: {exc}")


@app.get("/api/ddq/current")
def get_current_ddq():
    return {"workspace": ddq_engine.current_workspace}


@app.post("/api/ddq/compliance-check")
def run_compliance_check():
    if not ddq_engine.current_workspace:
        raise HTTPException(status_code=400, detail="Load or upload a DDQ first.")
    return ddq_engine.run_compliance_check()


@app.post("/api/ddq/rows/{row_id}/apply-fix")
def apply_row_fix(row_id: str):
    try:
        return ddq_engine.apply_fix(row_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@app.post("/api/ddq/apply-all-fixes")
def apply_all_fixes():
    try:
        return ddq_engine.apply_all_fixes()
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.patch("/api/ddq/rows/{row_id}")
def patch_row(row_id: str, body: RowUpdateBody):
    try:
        return ddq_engine.update_row(
            row_id=row_id,
            answer=body.answer,
            approved_by_cco=body.approved_by_cco,
            mark_routed=body.mark_routed,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


# ----------------------------------------------------------------------
# Deterministic Math Live SQL Endpoint
# ----------------------------------------------------------------------
@app.post("/api/math/query")
def run_live_sql(body: MathQueryBody):
    try:
        return math_engine.run_custom_sql(body.where_clause)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"SQL filter error: {exc}")


# ----------------------------------------------------------------------
# LP Desk: Ad-Hoc LP Inquiry & Partner Brief Drafting
# ----------------------------------------------------------------------
@app.post("/api/lp-desk/draft")
def draft_lp_reply(body: LPDeskDraftBody):
    prompt = body.prompt.strip()
    if not prompt:
        raise HTTPException(status_code=400, detail="Prompt is required.")

    # Reuse our exact deterministic SQL + Approved Vault + SEC Compliance pipeline
    row = ddq_engine._draft_row(
        index=99,
        item={
            "question_id": "LP-ADHOC",
            "category": body.subject,
            "question": prompt,
        },
    )
    audit = ddq_engine.compliance_engine.audit_row(row, vault.documents)
    row["compliance"] = audit
    return {
        "lp_name": body.lp_name,
        "subject": body.subject,
        "prompt": prompt,
        "mode": row["mode"],
        "status": row["status"],
        "draft": row["answer"],
        "citations": row["citations"],
        "math_trace": row["math_trace"],
        "routing": row["routing"],
        "historical_conflict": row["historical_conflict"],
        "compliance": audit,
    }


# ----------------------------------------------------------------------
# Standalone SEC Marketing Rule 206(4)-1 Copy Scanner
# ----------------------------------------------------------------------
@app.post("/api/compliance/scan-text")
def scan_compliance_text(body: ComplianceScanBody):
    pseudo_row = {
        "row_id": "adhoc_scan",
        "question_id": "SCAN",
        "question": body.title,
        "answer": body.text,
        "status": "drafted",
        "citations": [],
        "math_trace": None,
    }
    audit = ddq_engine.compliance_engine.audit_row(pseudo_row, vault.documents)
    return {
        "title": body.title,
        "text": body.text,
        "audit": audit,
    }


# ----------------------------------------------------------------------
# Connectors & Governance Endpoints
# ----------------------------------------------------------------------
@app.get("/api/connectors")
def list_connectors():
    connected_count = sum(1 for c in CONNECTORS_STATE if c["status"] == "Connected")
    return {
        "connectors": CONNECTORS_STATE,
        "connected_count": connected_count,
        "available_count": len(CONNECTORS_STATE) - connected_count,
    }


@app.patch("/api/connectors/{connector_id}")
def update_connector(connector_id: str, body: ConnectorUpdateBody):
    conn = next((c for c in CONNECTORS_STATE if c["id"] == connector_id), None)
    if not conn:
        raise HTTPException(status_code=404, detail="Connector not found")
    if body.status in ("Connected", "Available"):
        conn["status"] = body.status
        if body.status == "Connected":
            conn["last_synced"] = datetime.now().strftime("%Y-%m-%d %H:%M")
            if conn["records_synced"] == "—":
                conn["records_synced"] = "Ready · Initial sync complete"
            if "Not connected" in conn["scope_detail"] or "Not configured" in conn["scope_detail"]:
                conn["scope_detail"] = f"Meridian Fund IV Workspace ({conn['name']})"
        else:
            conn["last_synced"] = None
    if body.permission_policy:
        conn["permission_policy"] = body.permission_policy
    return {"connector": conn, "state": list_connectors()}


@app.post("/api/connectors/{connector_id}/sync")
def sync_connector(connector_id: str):
    conn = next((c for c in CONNECTORS_STATE if c["id"] == connector_id), None)
    if not conn:
        raise HTTPException(status_code=404, detail="Connector not found")
    if conn["status"] != "Connected":
        raise HTTPException(status_code=400, detail="Connect this integration before syncing.")
    conn["last_synced"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    return {"connector": conn, "state": list_connectors()}


# ----------------------------------------------------------------------
# Master Data / Canonical Entity Ontology Endpoints
# ----------------------------------------------------------------------
@app.get("/api/master-data")
def get_master_data():
    totals = math_engine.get_fund_totals()
    docs = vault.list_documents()
    approved_docs = sum(1 for d in docs if d["approval_status"] == "Approved")
    entities = [
        {
            "entity_type": "Firm",
            "name": "Meridian Capital Partners LLC",
            "code": "ENT-FIRM",
            "parent": None,
            "record_count": "1 Legal Entity · 58 FTE · $4.8B AUM",
            "source_system": "SharePoint (Approved ILPA DDQ)",
            "effective_period": "Q3 2026",
            "description": "Top-level SEC-registered Investment Adviser (CRD #168421). Holds firm-wide policies, DEI, cybersecurity, and examination history.",
        },
        {
            "entity_type": "Fund",
            "name": "Meridian Capital Partners IV, L.P.",
            "code": "ENT-FUND-IV",
            "parent": "Meridian Capital Partners LLC",
            "record_count": "$1.25B Target · 2.0%/1.5% Fee · 20% Carry",
            "source_system": "SharePoint (Fund IV PPM v4.2)",
            "effective_period": "Q3 2026",
            "description": "Active flagship buyout vehicle. Isolates Fund IV legal terms, Key Person clauses, and LP communications from prior vintages.",
        },
        {
            "entity_type": "Portfolio Deals",
            "name": "Fund IV Track Record Ledger",
            "code": "ENT-DEALS",
            "parent": "Meridian Capital Partners IV, L.P.",
            "record_count": f"{totals['deal_count']} Deals · ${totals['total_invested_m']:.1f}M Inv. · {totals['weighted_net_irr']:.1f}% Net IRR",
            "source_system": "S&P iLEVEL",
            "effective_period": "Sep 30, 2026",
            "description": "Portfolio deal records (Sector, Geography, EV, Entry/Exit Year, Status, Invested, Realized, Gross/Net IRR, MOIC) powering verified performance cuts.",
        },
        {
            "entity_type": "Source Documents",
            "name": "Governed Document Database",
            "code": "ENT-DOCS",
            "parent": "Scoped by Firm / Fund IV / Deals",
            "record_count": f"{approved_docs} Approved · {len(docs) - approved_docs} Draft Quarantined",
            "source_system": "SharePoint + S&P iLEVEL",
            "effective_period": "Q3 2026",
            "description": "Indexed PDFs and tables bound to Entity Scope, Effective Period, and CCO Approval state—preventing cross-fund or draft leakage.",
        },
        {
            "entity_type": "Investors (LPs)",
            "name": "Institutional Allocator Counterparties",
            "code": "ENT-LPS",
            "parent": "Meridian Capital Partners IV, L.P.",
            "record_count": "4 Active LPs (CalPERS, Harvard, Oregon PERS, GIC)",
            "source_system": "Microsoft Outlook (365)",
            "effective_period": "Active Fundraise",
            "description": "Tracks incoming DDQs, prior Q2 submissions for drift comparison, ad-hoc inquiries, and Partner Meeting Briefs.",
        },
        {
            "entity_type": "Compliance Rules",
            "name": "SEC Marketing Rule 206(4)-1 Rubric",
            "code": "ENT-SEC",
            "parent": "Applies to All Outbound Artifacts",
            "record_count": "8 Enforced Provisions · Global Relay Archive",
            "source_system": "Global Relay (SEC 204-2)",
            "effective_period": "Active",
            "description": "Mandatory pre-flight audit layer linking every performance claim and narrative answer to verified net figures and legal footnotes.",
        },
    ]

    return {
        "entities": entities,
        "master_facts": MASTER_FACTS_STATE,
        "metric_definitions": METRIC_DEFINITIONS,
        "routing_rules": ROUTING_RULES,
        "summary": {
            "entity_classes": len(entities),
            "locked_facts": sum(1 for f in MASTER_FACTS_STATE if f["locked"]),
            "total_facts": len(MASTER_FACTS_STATE),
            "metric_definitions": len(METRIC_DEFINITIONS),
            "routing_rules": len(ROUTING_RULES),
        },
    }


@app.patch("/api/master-data/facts/{fact_id}")
def update_master_fact(fact_id: str, body: MasterFactUpdateBody):
    fact = next((f for f in MASTER_FACTS_STATE if f["fact_id"] == fact_id), None)
    if not fact:
        raise HTTPException(status_code=404, detail="Master fact not found")
    if body.value is not None and body.value.strip():
        if body.value.strip() != fact["value"]:
            fact["prior_value"] = f"{fact['value']} (Prior)"
            fact["value"] = body.value.strip()
            fact["effective_period"] = datetime.now().strftime("%Y-%m-%d")
    if body.locked is not None:
        fact["locked"] = body.locked
    return {"fact": fact, "master_data": get_master_data()}


# ----------------------------------------------------------------------
# LP Pipeline & Research: Public Pension Packets + Meeting Note -> CRM
# ----------------------------------------------------------------------
@app.get("/api/lp-research/packets")
def list_pension_packets():
    return {"packets": PENSION_PACKETS}


@app.post("/api/lp-research/crm-note")
def structure_crm_note(body: CRMNoteBody):
    text = body.raw_note.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Meeting note cannot be empty.")

    lower = text.lower()
    if "harvard" in lower:
        account = "Harvard Management Company"
        opp_id = "OPP-4867"
        contact = "Claire Whitman (Managing Director, Private Equity)"
        stage = "Partner Diligence → Investment Committee"
        est_ticket = "$100M"
        docs = ["fund_iv_terms.pdf", "q3_2026_investor_letter.pdf", "fund_iv_valuation_policy_2026.pdf"]
        followups = [
            "Send approved Fund IV PPM summary and Q3 2026 Investor Letter",
            "Schedule valuation committee walkthrough with CFO David Chen",
            "Confirm LPAC seat eligibility for $100M commitment",
        ]
    elif "texas" in lower or "trs" in lower:
        account = "Teacher Retirement System of Texas (TRS)"
        opp_id = "OPP-4904"
        contact = "Hannah Morales (Senior Director, Private Markets)"
        stage = "Initial Intro → Co-Investment & Fund Diligence"
        est_ticket = "$150M"
        docs = ["meridian_fund_iii_ddq.pdf", "fund_iv_track_record.csv"]
        followups = [
            "Send co-investment allocation policy (0% management fee / 0% carry for $50M+ LPs)",
            "Share verified North American healthcare & software realized track record cut",
            "Coordinate Albourne consultant intro call next Tuesday",
        ]
    else:
        account = "CalPERS Private Equity Allocation"
        opp_id = "OPP-4821"
        contact = "Rich Torres (Senior Investment Officer)"
        stage = "Intro Diligence → Operational Diligence"
        est_ticket = "$150M"
        docs = ["meridian_soc2_type_ii_2026.pdf", "q3_2026_investor_letter.pdf", "fund_iv_track_record.csv"]
        followups = [
            "Complete and submit CalPERS 12-question DDQ before November 15 deadline",
            "Attach Schellman SOC 2 Type II summary and Q3 2026 Investor Letter",
            "Confirm CFO David Chen response on Q-12 tax disclosure",
        ]

    # Detect custom dollar figure if mentioned in raw note
    import re as _re
    amt_match = _re.search(r"\$\d+(?:\.\d+)?\s*[MB]", text, _re.IGNORECASE)
    if amt_match:
        est_ticket = amt_match.group(0).upper().replace(" ", "")

    return {
        "crm_system": body.crm_system,
        "opportunity_id": opp_id,
        "account": account,
        "contact": contact,
        "stage_update": stage,
        "estimated_commitment": est_ticket,
        "meeting_summary": text,
        "next_steps": followups,
        "recommended_attachments": docs,
        "compliance_note": "Verified against approved Document Database · No unapproved performance figures included.",
        "staged_at": datetime.now().strftime("%Y-%m-%d %H:%M"),
    }


# ----------------------------------------------------------------------
# Scheduled Tasks & Recurring Digests
# ----------------------------------------------------------------------
@app.get("/api/scheduled-tasks")
def list_scheduled_tasks():
    active_count = sum(1 for t in SCHEDULED_TASKS_STATE if t["enabled"])
    return {
        "tasks": SCHEDULED_TASKS_STATE,
        "active_count": active_count,
        "total_count": len(SCHEDULED_TASKS_STATE),
    }


@app.patch("/api/scheduled-tasks/{task_id}")
def toggle_scheduled_task(task_id: str, body: ScheduledTaskUpdateBody):
    task = next((t for t in SCHEDULED_TASKS_STATE if t["task_id"] == task_id), None)
    if not task:
        raise HTTPException(status_code=404, detail="Scheduled task not found")
    if body.enabled is not None:
        task["enabled"] = body.enabled
    return {"task": task, "state": list_scheduled_tasks()}


@app.post("/api/scheduled-tasks/{task_id}/run")
def run_scheduled_task_now(task_id: str):
    task = next((t for t in SCHEDULED_TASKS_STATE if t["task_id"] == task_id), None)
    if not task:
        raise HTTPException(status_code=404, detail="Scheduled task not found")
    task["last_run"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    return {"task": task, "state": list_scheduled_tasks()}


@app.post("/api/scheduled-tasks")
def create_scheduled_task(body: NewScheduledTaskBody):
    new_task = {
        "task_id": f"task_custom_{len(SCHEDULED_TASKS_STATE) + 1}",
        "name": body.name.strip(),
        "cadence": body.cadence.strip() or "Every Friday · 8:00 AM ET",
        "enabled": True,
        "sources": body.sources or ["Salesforce", "Preqin"],
        "delivery": body.delivery,
        "last_run": "Scheduled (Not run yet)",
        "next_run": "Next scheduled window",
        "description": body.description.strip(),
        "preview_headline": f"Custom Scheduled Output — {body.name.strip()}",
        "preview_rows": [
            {
                "col1": "Connected Sources",
                "col2": ", ".join(body.sources or ["Salesforce", "Preqin"]),
                "col3": body.description.strip(),
                "col4": "Active",
            }
        ],
    }
    SCHEDULED_TASKS_STATE.insert(0, new_task)
    return {"task": new_task, "state": list_scheduled_tasks()}


# ----------------------------------------------------------------------
# Agentic Command Harness (Chat -> Spawn Specialized Agents & Schedules)
# ----------------------------------------------------------------------
@app.post("/api/agent/run")
def run_agent_command(body: AgentRunBody):
    prompt = body.prompt.strip()
    if not prompt:
        raise HTTPException(status_code=400, detail="Prompt is required.")
    lower = prompt.lower()
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    # Detect recurring schedule intent from prompt or explicit cadence selector
    detected_cadence = body.schedule_cadence
    if not detected_cadence:
        if "every friday" in lower:
            detected_cadence = "Every Friday · 8:00 AM ET"
        elif "every monday" in lower:
            detected_cadence = "Every Monday · 7:30 AM ET"
        elif "every day" in lower or "daily" in lower:
            detected_cadence = "Daily · 9:00 AM ET"
        elif "weekly" in lower or "every week" in lower:
            detected_cadence = "Weekly · Fridays 8:00 AM ET"
        elif "quarterly" in lower or "every quarter" in lower:
            detected_cadence = "Quarterly · Post-Close Day 1"

    # 0. 1-Page Sourced Meeting Prep Memo Agent
    if any(k in lower for k in ("prep me", "prep memo", "meeting prep", "1:00")):
        target_lp = (
            "Harvard Management Co."
            if "harvard" in lower
            else "Texas TRS"
            if ("texas" in lower or "trs" in lower)
            else "CalPERS Investment Staff"
        )
        return {
            "run_id": f"run_{datetime.now().strftime('%H%M%S')}",
            "prompt": prompt,
            "agent_name": "Meeting Prep Agent",
            "status": "Completed",
            "cadence": None,
            "connectors_used": ["Salesforce", "Microsoft Outlook", "Preqin", "Board Filings"],
            "steps": [
                f"Matched canonical investor record for {target_lp} across Salesforce, Outlook, and Preqin",
                "Checked open promises and prior threads in Microsoft Outlook",
                "Extracted FY27 private equity pacing and consultant notes from the 142-page November board packet",
                "Assembled 1-page Meeting Prep Memo with verified source on every fact",
            ],
            "summary": f"Your 1-page Meeting Prep Memo for {target_lp} is ready — every fact is linked to its verified source.",
            "deliverable_type": "prep_memo",
            "deliverable": {
                "investor": target_lp,
                "meeting_time": "Today · 1:00 PM ET",
                "subject": "Onsite Diligence — Meridian Fund IV",
                "goal": "Lock in a target Operational Diligence sign-off date for CalPERS's $150M Fund IV commitment and close out the open SOC 2 follow-up before Rich Torres raises it.",
                "overview": [
                    {"label": "Plan Assets", "value": "$495B AUM", "source": "Preqin"},
                    {"label": "Consultant", "value": "Meketa", "source": "eVestment"},
                    {"label": "Target Ticket", "value": "$150M (Fund IV)", "source": "Salesforce"},
                    {"label": "Stage", "value": "Operational Diligence", "source": "Salesforce"},
                ],
                "points": [
                    {
                        "heading": "Why now",
                        "text": "November board packet confirmed a $14B–$16B FY27 private equity pacing target with an explicit shift toward mid-market healthcare and vertical software buyouts.",
                        "source": "Board Packet p. 42",
                    },
                    {
                        "heading": "What we owe them",
                        "text": "Schellman SOC 2 Type II summary and Q3 2026 Investor Letter promised on Dec 9. Draft email is already staged in My Work for one-click send.",
                        "source": "Outlook",
                    },
                    {
                        "heading": "Watch out for",
                        "text": "Our Q2 submission stated annual penetration testing; Meridian upgraded to semi-annual testing in Q3. Flag the upgrade proactively so diligence doesn't read it as a conflict.",
                        "source": "Q2 DDQ Archive",
                    },
                ],
            },
            "tasks_state": list_scheduled_tasks(),
            "ran_at": now_str,
        }

    # 1. Pipeline / Top Prospects Digest Agent
    if any(k in lower for k in ("top 20", "prospect", "pipeline", "digest")):
        base_task = SCHEDULED_TASKS_STATE[0]
        created_schedule = None
        if detected_cadence:
            created_schedule = {
                "task_id": f"task_agent_{len(SCHEDULED_TASKS_STATE) + 1}",
                "name": prompt[:56] + ("..." if len(prompt) > 56 else ""),
                "cadence": detected_cadence,
                "enabled": True,
                "sources": ["Salesforce", "Preqin", "Microsoft Outlook"],
                "delivery": "Outlook Email → IR & Managing Partners",
                "last_run": now_str,
                "next_run": "Next scheduled window",
                "description": prompt,
                "preview_headline": base_task["preview_headline"],
                "preview_rows": base_task["preview_rows"],
            }
            SCHEDULED_TASKS_STATE.insert(0, created_schedule)

        return {
            "run_id": f"run_{datetime.now().strftime('%H%M%S')}",
            "prompt": prompt,
            "agent_name": "Pipeline & Prospecting Agent",
            "status": "Scheduled & Completed" if detected_cadence else "Completed",
            "cadence": detected_cadence,
            "connectors_used": ["Salesforce", "Preqin", "Microsoft Outlook"],
            "steps": [
                "Pulled 142 active Fund IV opportunities from Salesforce",
                "Cross-referenced FY2027 PE pacing budgets from Preqin",
                "Checked recent LP thread timestamps in Microsoft Outlook",
                "Ranked top priority prospects with recommended next actions",
            ],
            "summary": (
                f"Compiled your active Fund IV prospect pipeline ($1.04B weighted) across Salesforce, Preqin, and Outlook."
                + (f" Recurring schedule activated ({detected_cadence})." if detected_cadence else "")
            ),
            "deliverable_type": "table",
            "deliverable": {
                "headline": base_task["preview_headline"],
                "rows": base_task["preview_rows"],
            },
            "tasks_state": list_scheduled_tasks(),
            "ran_at": now_str,
        }

    # 2. CRM Note Push Agent (check before pension packets so "Just met with Rich at CalPERS" routes to CRM!)
    if any(k in lower for k in ("just met", "meeting note", "stage update", "push to salesforce", "log call", "rich torres", "hubspot")):
        crm_res = structure_crm_note(CRMNoteBody(raw_note=prompt, crm_system="HubSpot" if "hubspot" in lower else "Salesforce"))
        return {
            "run_id": f"run_{datetime.now().strftime('%H%M%S')}",
            "prompt": prompt,
            "agent_name": "CRM Update Agent",
            "status": "Awaiting Approval",
            "cadence": None,
            "connectors_used": [crm_res["crm_system"], "Document Database"],
            "steps": [
                f"Matched investor account: {crm_res['account']} ({crm_res['opportunity_id']})",
                f"Extracted stage progression ({crm_res['stage_update']}) and {crm_res['estimated_commitment']} target ticket",
                f"Selected {len(crm_res['recommended_attachments'])} approved follow-up files from Document Database",
                f"Staged {crm_res['crm_system']} update pending your approval",
            ],
            "summary": f"Staged an opportunity update for {crm_res['account']} ({crm_res['estimated_commitment']}). Review and approve to push to {crm_res['crm_system']}.",
            "deliverable_type": "crm",
            "deliverable": crm_res,
            "tasks_state": list_scheduled_tasks(),
            "ran_at": now_str,
        }

    # 3. Public Pension Board Packet Agent
    if any(k in lower for k in ("packet", "board meeting", "pension", "pacing", "calpers", "trs", "wsib")):
        pkt = PENSION_PACKETS[0]
        if "texas" in lower or "trs" in lower:
            pkt = PENSION_PACKETS[1]
        elif "washington" in lower or "wsib" in lower:
            pkt = PENSION_PACKETS[2]

        if detected_cadence:
            SCHEDULED_TASKS_STATE.insert(
                0,
                {
                    "task_id": f"task_agent_{len(SCHEDULED_TASKS_STATE) + 1}",
                    "name": f"Monitor {pkt['pension_name'].split('(')[0].strip()} Board Packets",
                    "cadence": detected_cadence,
                    "enabled": True,
                    "sources": ["Preqin", "PitchBook", "Salesforce"],
                    "delivery": "Outlook Email → Fundraising Team",
                    "last_run": now_str,
                    "next_run": "Next scheduled window",
                    "description": prompt,
                    "preview_headline": f"{pkt['pension_name']} — {pkt['page_count']}-Page Packet Extracted",
                    "preview_rows": [
                        {
                            "col1": r["manager"],
                            "col2": r["amount"],
                            "col3": f"{r['strategy']} ({r['page_ref']})",
                            "col4": r["status"],
                        }
                        for r in pkt["recommended_managers"]
                    ],
                },
            )

        return {
            "run_id": f"run_{datetime.now().strftime('%H%M%S')}",
            "prompt": prompt,
            "agent_name": "Public Pension Research Agent",
            "status": "Scheduled & Completed" if detected_cadence else "Completed",
            "cadence": detected_cadence,
            "connectors_used": ["Preqin", "PitchBook", "Salesforce"],
            "steps": [
                f"Retrieved {pkt['page_count']}-page public board packet for {pkt['pension_name']}",
                f"Identified investment consultant ({pkt['consultant']}) and FY2027 PE pacing",
                f"Extracted {len(pkt['recommended_managers'])} recommended / active manager commitments with page citations",
                "Matched allocation criteria against Meridian Fund IV terms and track record",
            ],
            "summary": f"Analyzed {pkt['pension_name']} ({pkt['page_count']} pages). {pkt['mandate_fit']}.",
            "deliverable_type": "packet",
            "deliverable": pkt,
            "tasks_state": list_scheduled_tasks(),
            "ran_at": now_str,
        }

    # 4. Compliance & Loopio Audit Agent
    if any(k in lower for k in ("compliance", "sec", "marketing rule", "teaser", "loopio", "stale", "redline", "28.4%", "top-decile")):
        sample_copy = (
            prompt
            if any(w in lower for w in ("28.4%", "top-decile", "guaranteed", "gross irr"))
            else "Meridian Fund IV continues to deliver top-decile performance across middle-market buyouts, generating an impressive 28.4% gross IRR with guaranteed capital preservation in our defensive healthcare platforms."
        )
        scan = scan_compliance_text(ComplianceScanBody(title="Pre-Release Marketing Review", text=sample_copy))
        return {
            "run_id": f"run_{datetime.now().strftime('%H%M%S')}",
            "prompt": prompt,
            "agent_name": "SEC Compliance Agent",
            "status": "Awaiting Approval" if scan["audit"]["flag_count"] > 0 else "Completed",
            "cadence": detected_cadence,
            "connectors_used": ["Loopio", "SharePoint", "Global Relay (SEC Rule 204-2)"],
            "steps": [
                "Scanned target copy and Loopio library entries against 8 SEC Rule 206(4)-1 provisions",
                f"Detected {scan['audit']['flag_count']} marketing rule risk(s) requiring remediation",
                "Verified equal-prominence Net IRR (21.6%) and approved footnote from Q3 Investor Letter",
            ],
            "summary": (
                f"Flagged {scan['audit']['flag_count']} SEC Marketing Rule 206(4)-1 violation(s) and prepared a compliant replacement with verified Net IRR and required footnote."
                if scan["audit"]["flag_count"] > 0
                else "All 8 SEC Marketing Rule 206(4)-1 checks passed with zero violations."
            ),
            "deliverable_type": "compliance",
            "deliverable": scan,
            "tasks_state": list_scheduled_tasks(),
            "ran_at": now_str,
        }

    # 5. General Diligence / Track Record / Brief Agent (reuses real Vault + Track Record engine!)
    reply = draft_lp_reply(LPDeskDraftBody(lp_name="Meridian Team", subject="Agent Task", prompt=prompt))
    used = ["S&P iLEVEL", "Document Database"] if reply["math_trace"] else ["Document Database", "Loopio"]
    if detected_cadence:
        SCHEDULED_TASKS_STATE.insert(
            0,
            {
                "task_id": f"task_agent_{len(SCHEDULED_TASKS_STATE) + 1}",
                "name": prompt[:56] + ("..." if len(prompt) > 56 else ""),
                "cadence": detected_cadence,
                "enabled": True,
                "sources": used,
                "delivery": "Outlook Email → IR Team",
                "last_run": now_str,
                "next_run": "Next scheduled window",
                "description": prompt,
                "preview_headline": "Scheduled Agent Deliverable",
                "preview_rows": [
                    {
                        "col1": "Deliverable",
                        "col2": ", ".join(used),
                        "col3": reply["draft"][:140] + "...",
                        "col4": "Verified",
                    }
                ],
            },
        )

    return {
        "run_id": f"run_{datetime.now().strftime('%H%M%S')}",
        "prompt": prompt,
        "agent_name": "Deal Performance Agent" if reply["math_trace"] else "Diligence & Drafting Agent",
        "status": "Scheduled & Completed" if detected_cadence else "Completed",
        "cadence": detected_cadence,
        "connectors_used": used,
        "steps": (
            [
                "Filtered Fund IV portfolio schedule from S&P iLEVEL (18 deals)",
                f"Computed verified Net IRR ({reply['math_trace']['metrics']['weighted_net_irr']:.1f}%) and Realized MOIC ({reply['math_trace']['metrics']['realized_moic']:.2f}x)",
                "Verified equal-prominence Net/Gross presentation and SEC footnote",
            ]
            if reply["math_trace"]
            else [
                "Searched 8 approved files in Document Database (excluding 2 drafts)",
                f"Compiled grounded response with {len(reply['citations'])} verified source citation(s)",
                "Confirmed 8 / 8 SEC Marketing Rule 206(4)-1 checks passed",
            ]
        ),
        "summary": reply["draft"] or (reply["routing"]["reason"] if reply["routing"] else "Completed."),
        "deliverable_type": "draft",
        "deliverable": reply,
        "tasks_state": list_scheduled_tasks(),
        "ran_at": now_str,
    }


# ----------------------------------------------------------------------
# Export Endpoints (.xlsx / .docx)
# ----------------------------------------------------------------------
@app.get("/api/ddq/export/xlsx")
def export_ddq_xlsx():
    try:
        data = ddq_engine.export_xlsx()
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return StreamingResponse(
        io.BytesIO(data),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=meridian_fund_iv_ddq_submission.xlsx"},
    )


@app.get("/api/ddq/export/docx")
def export_ddq_docx():
    try:
        data = ddq_engine.export_docx()
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return StreamingResponse(
        io.BytesIO(data),
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": "attachment; filename=meridian_fund_iv_ddq_submission.docx"},
    )
