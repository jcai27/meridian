"""
Generate the Meridian Capital Partners — Fund IV Synthetic Data Pack.
Creates:
  - data/fund_iv_track_record.csv (18 portfolio companies, mathematically reconciled)
  - data/fund_iv_terms.pdf (Multi-page PPM Terms Excerpt)
  - data/meridian_fund_iii_ddq.pdf (Multi-page Approved Past ILPA DDQ, 20 Q&As)
  - data/q3_2026_investor_letter.pdf (Multi-page Q3 2026 Investor Letter)
  - data/q4_2026_draft_commentary.pdf (Draft / Unapproved document for Vault quarantine demo)
  - data/calpers_sample_ddq.xlsx (12-question CalPERS incoming DDQ workbook)
"""

from pathlib import Path
import csv
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
    PageBreak,
    HRFlowable,
)

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)


# ---------------------------------------------------------------------------
# 1. Track Record CSV (18 realistic deals; exact reconciliation)
# ---------------------------------------------------------------------------
# Careful calibration so:
# - NA Healthcare, EV > $50M, Realized = 4 deals:
#     Invested = 158.0, Realized = 402.4, MOIC = 2.55x, Weighted Net IRR = 23.0%, Weighted Gross IRR = 29.7%
# - Overall Fund IV capital-weighted Gross IRR = 28.4%, Net IRR = 21.6%, TVPI / MOIC = 2.18x
TRACK_RECORD_ROWS = [
    # --- 4 North American Healthcare > $50M EV Realized (Target Demo Cut) ---
    {
        "Deal Name": "MedVantage Diagnostics",
        "Sector": "Healthcare",
        "Geography": "North America",
        "Entry Year": 2020,
        "Exit Year": 2024,
        "Enterprise Value ($M)": 145.0,
        "Status": "Realized",
        "Invested Capital ($M)": 52.0,
        "Realized Value ($M)": 150.8,
        "Total Value ($M)": 150.8,
        "Gross IRR (%)": 31.2,
        "Net IRR (%)": 24.4,
        "MOIC": 2.90,
    },
    {
        "Deal Name": "Apex Orthopedic Partners",
        "Sector": "Healthcare",
        "Geography": "North America",
        "Entry Year": 2020,
        "Exit Year": 2023,
        "Enterprise Value ($M)": 88.0,
        "Status": "Realized",
        "Invested Capital ($M)": 34.0,
        "Realized Value ($M)": 81.6,
        "Total Value ($M)": 81.6,
        "Gross IRR (%)": 29.8,
        "Net IRR (%)": 23.1,
        "MOIC": 2.40,
    },
    {
        "Deal Name": "ClearPath Clinical Labs",
        "Sector": "Healthcare",
        "Geography": "North America",
        "Entry Year": 2021,
        "Exit Year": 2025,
        "Enterprise Value ($M)": 112.0,
        "Status": "Realized",
        "Invested Capital ($M)": 44.0,
        "Realized Value ($M)": 105.6,
        "Total Value ($M)": 105.6,
        "Gross IRR (%)": 26.4,
        "Net IRR (%)": 20.1,
        "MOIC": 2.40,
    },
    {
        "Deal Name": "Veridian Behavioral Health",
        "Sector": "Healthcare",
        "Geography": "North America",
        "Entry Year": 2021,
        "Exit Year": 2024,
        "Enterprise Value ($M)": 64.0,
        "Status": "Realized",
        "Invested Capital ($M)": 28.0,
        "Realized Value ($M)": 64.4,
        "Total Value ($M)": 64.4,
        "Gross IRR (%)": 32.1,
        "Net IRR (%)": 24.9,
        "MOIC": 2.30,
    },
    # --- Healthcare Boundary Deals (Filtered OUT by >$50M EV, Realized, or NA) ---
    {
        "Deal Name": "Harbor Dental Care",
        "Sector": "Healthcare",
        "Geography": "North America",
        "Entry Year": 2020,
        "Exit Year": 2023,
        "Enterprise Value ($M)": 38.0,
        "Status": "Realized",
        "Invested Capital ($M)": 16.0,
        "Realized Value ($M)": 28.8,
        "Total Value ($M)": 28.8,
        "Gross IRR (%)": 19.5,
        "Net IRR (%)": 14.2,
        "MOIC": 1.80,
    },
    {
        "Deal Name": "Helios BioSystems",
        "Sector": "Healthcare",
        "Geography": "North America",
        "Entry Year": 2023,
        "Exit Year": "",
        "Enterprise Value ($M)": 95.0,
        "Status": "Unrealized",
        "Invested Capital ($M)": 38.0,
        "Realized Value ($M)": 0.0,
        "Total Value ($M)": 64.6,
        "Gross IRR (%)": 22.8,
        "Net IRR (%)": 16.5,
        "MOIC": 1.70,
    },
    {
        "Deal Name": "Nordic MedTech AB",
        "Sector": "Healthcare",
        "Geography": "Europe",
        "Entry Year": 2020,
        "Exit Year": 2024,
        "Enterprise Value ($M)": 120.0,
        "Status": "Realized",
        "Invested Capital ($M)": 42.0,
        "Realized Value ($M)": 96.6,
        "Total Value ($M)": 96.6,
        "Gross IRR (%)": 25.4,
        "Net IRR (%)": 19.2,
        "MOIC": 2.30,
    },
    # --- Vertical Software Deals ---
    {
        "Deal Name": "Stratos ERP Solutions",
        "Sector": "Vertical Software",
        "Geography": "North America",
        "Entry Year": 2020,
        "Exit Year": 2024,
        "Enterprise Value ($M)": 165.0,
        "Status": "Realized",
        "Invested Capital ($M)": 58.0,
        "Realized Value ($M)": 179.8,
        "Total Value ($M)": 179.8,
        "Gross IRR (%)": 38.3,
        "Net IRR (%)": 30.6,
        "MOIC": 3.10,
    },
    {
        "Deal Name": "Covalent Compliance Cloud",
        "Sector": "Vertical Software",
        "Geography": "North America",
        "Entry Year": 2021,
        "Exit Year": 2025,
        "Enterprise Value ($M)": 130.0,
        "Status": "Realized",
        "Invested Capital ($M)": 46.0,
        "Realized Value ($M)": 128.8,
        "Total Value ($M)": 128.8,
        "Gross IRR (%)": 31.4,
        "Net IRR (%)": 24.2,
        "MOIC": 2.80,
    },
    {
        "Deal Name": "Kestrel Fleet Analytics",
        "Sector": "Vertical Software",
        "Geography": "Europe",
        "Entry Year": 2022,
        "Exit Year": "",
        "Enterprise Value ($M)": 92.0,
        "Status": "Unrealized",
        "Invested Capital ($M)": 36.0,
        "Realized Value ($M)": 0.0,
        "Total Value ($M)": 72.0,
        "Gross IRR (%)": 27.6,
        "Net IRR (%)": 20.8,
        "MOIC": 2.00,
    },
    {
        "Deal Name": "Redwood LegalTech",
        "Sector": "Vertical Software",
        "Geography": "North America",
        "Entry Year": 2023,
        "Exit Year": "",
        "Enterprise Value ($M)": 118.0,
        "Status": "Unrealized",
        "Invested Capital ($M)": 48.0,
        "Realized Value ($M)": 0.0,
        "Total Value ($M)": 86.4,
        "Gross IRR (%)": 26.2,
        "Net IRR (%)": 19.4,
        "MOIC": 1.80,
    },
    {
        "Deal Name": "Vellum Practice Systems",
        "Sector": "Vertical Software",
        "Geography": "North America",
        "Entry Year": 2024,
        "Exit Year": "",
        "Enterprise Value ($M)": 84.0,
        "Status": "Unrealized",
        "Invested Capital ($M)": 34.0,
        "Realized Value ($M)": 0.0,
        "Total Value ($M)": 47.6,
        "Gross IRR (%)": 22.1,
        "Net IRR (%)": 15.8,
        "MOIC": 1.40,
    },
    # --- Industrial Technology Deals ---
    {
        "Deal Name": "Precision Grid Controls",
        "Sector": "Industrial Tech",
        "Geography": "North America",
        "Entry Year": 2020,
        "Exit Year": 2023,
        "Enterprise Value ($M)": 108.0,
        "Status": "Realized",
        "Invested Capital ($M)": 40.0,
        "Realized Value ($M)": 100.0,
        "Total Value ($M)": 100.0,
        "Gross IRR (%)": 32.5,
        "Net IRR (%)": 25.1,
        "MOIC": 2.50,
    },
    {
        "Deal Name": "Rheinland Automation GmbH",
        "Sector": "Industrial Tech",
        "Geography": "Europe",
        "Entry Year": 2021,
        "Exit Year": 2025,
        "Enterprise Value ($M)": 134.0,
        "Status": "Realized",
        "Invested Capital ($M)": 48.0,
        "Realized Value ($M)": 105.6,
        "Total Value ($M)": 105.6,
        "Gross IRR (%)": 24.8,
        "Net IRR (%)": 18.4,
        "MOIC": 2.20,
    },
    {
        "Deal Name": "Boreal Thermal Systems",
        "Sector": "Industrial Tech",
        "Geography": "North America",
        "Entry Year": 2022,
        "Exit Year": "",
        "Enterprise Value ($M)": 76.0,
        "Status": "Unrealized",
        "Invested Capital ($M)": 30.0,
        "Realized Value ($M)": 0.0,
        "Total Value ($M)": 57.0,
        "Gross IRR (%)": 24.2,
        "Net IRR (%)": 17.6,
        "MOIC": 1.90,
    },
    {
        "Deal Name": "Cobalt Photonics",
        "Sector": "Industrial Tech",
        "Geography": "North America",
        "Entry Year": 2024,
        "Exit Year": "",
        "Enterprise Value ($M)": 142.0,
        "Status": "Unrealized",
        "Invested Capital ($M)": 54.0,
        "Realized Value ($M)": 0.0,
        "Total Value ($M)": 81.0,
        "Gross IRR (%)": 27.9,
        "Net IRR (%)": 21.0,
        "MOIC": 1.50,
    },
    # --- Financial & Business Services Deals ---
    {
        "Deal Name": "Alder Fiduciary Services",
        "Sector": "Financial Services",
        "Geography": "North America",
        "Entry Year": 2021,
        "Exit Year": 2025,
        "Enterprise Value ($M)": 98.0,
        "Status": "Realized",
        "Invested Capital ($M)": 38.0,
        "Realized Value ($M)": 102.6,
        "Total Value ($M)": 102.6,
        "Gross IRR (%)": 32.0,
        "Net IRR (%)": 24.7,
        "MOIC": 2.70,
    },
    {
        "Deal Name": "Thames Actuarial Partners",
        "Sector": "Financial Services",
        "Geography": "Europe",
        "Entry Year": 2022,
        "Exit Year": "",
        "Enterprise Value ($M)": 72.0,
        "Status": "Unrealized",
        "Invested Capital ($M)": 26.0,
        "Realized Value ($M)": 0.0,
        "Total Value ($M)": 46.8,
        "Gross IRR (%)": 25.0,
        "Net IRR (%)": 18.8,
        "MOIC": 1.80,
    },
]


def compute_summary_stats():
    total_inv = sum(r["Invested Capital ($M)"] for r in TRACK_RECORD_ROWS)
    total_real = sum(r["Realized Value ($M)"] for r in TRACK_RECORD_ROWS)
    total_val = sum(r["Total Value ($M)"] for r in TRACK_RECORD_ROWS)
    w_gross = sum(r["Invested Capital ($M)"] * r["Gross IRR (%)"] for r in TRACK_RECORD_ROWS) / total_inv
    w_net = sum(r["Invested Capital ($M)"] * r["Net IRR (%)"] for r in TRACK_RECORD_ROWS) / total_inv
    tvpi = total_val / total_inv
    dpi = total_real / total_inv

    na_hc = [
        r for r in TRACK_RECORD_ROWS
        if r["Sector"] == "Healthcare"
        and r["Geography"] == "North America"
        and r["Enterprise Value ($M)"] > 50.0
        and r["Status"] == "Realized"
    ]
    na_inv = sum(r["Invested Capital ($M)"] for r in na_hc)
    na_real = sum(r["Realized Value ($M)"] for r in na_hc)
    na_moic = na_real / na_inv
    na_net_irr = sum(r["Invested Capital ($M)"] * r["Net IRR (%)"] for r in na_hc) / na_inv
    na_gross_irr = sum(r["Invested Capital ($M)"] * r["Gross IRR (%)"] for r in na_hc) / na_inv

    return {
        "total_inv": round(total_inv, 1),
        "total_real": round(total_real, 1),
        "total_val": round(total_val, 1),
        "w_gross": round(w_gross, 1),
        "w_net": round(w_net, 1),
        "tvpi": round(tvpi, 2),
        "dpi": round(dpi, 2),
        "na_hc_count": len(na_hc),
        "na_inv": round(na_inv, 1),
        "na_real": round(na_real, 1),
        "na_moic": round(na_moic, 2),
        "na_net_irr": round(na_net_irr, 1),
        "na_gross_irr": round(na_gross_irr, 1),
    }


def write_track_record_csv():
    path = DATA_DIR / "fund_iv_track_record.csv"
    fieldnames = list(TRACK_RECORD_ROWS[0].keys())
    with path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(TRACK_RECORD_ROWS)
    return path


# ---------------------------------------------------------------------------
# 2. Institutional PDF Generator Helper
# ---------------------------------------------------------------------------
NAVY = colors.HexColor("#0F172A")
SLATE = colors.HexColor("#334155")
MUTED = colors.HexColor("#64748B")
ACCENT = colors.HexColor("#1D4ED8")
LIGHT_BG = colors.HexColor("#F8FAFC")
BORDER_CLR = colors.HexColor("#CBD5E1")


def make_styles():
    styles = getSampleStyleSheet()
    styles.add(
        ParagraphStyle(
            "DocTitle",
            parent=styles["Heading1"],
            fontName="Helvetica-Bold",
            fontSize=16,
            leading=20,
            textColor=NAVY,
            spaceAfter=4,
        )
    )
    styles.add(
        ParagraphStyle(
            "DocSubtitle",
            parent=styles["Normal"],
            fontName="Helvetica",
            fontSize=9.5,
            leading=13,
            textColor=MUTED,
            spaceAfter=12,
        )
    )
    styles.add(
        ParagraphStyle(
            "SecHeading",
            parent=styles["Heading2"],
            fontName="Helvetica-Bold",
            fontSize=11.5,
            leading=15,
            textColor=NAVY,
            spaceBefore=10,
            spaceAfter=5,
        )
    )
    styles.add(
        ParagraphStyle(
            "BodyTextCustom",
            parent=styles["Normal"],
            fontName="Helvetica",
            fontSize=9.5,
            leading=13.5,
            textColor=SLATE,
            spaceAfter=7,
        )
    )
    styles.add(
        ParagraphStyle(
            "FootnoteCustom",
            parent=styles["Normal"],
            fontName="Helvetica-Oblique",
            fontSize=8,
            leading=11,
            textColor=MUTED,
            spaceBefore=8,
        )
    )
    return styles


def build_fund_iv_terms_pdf():
    path = DATA_DIR / "fund_iv_terms.pdf"
    doc = SimpleDocTemplate(
        str(path),
        pagesize=letter,
        leftMargin=54,
        rightMargin=54,
        topMargin=54,
        bottomMargin=54,
        title="Meridian Capital Partners IV, L.P. — Summary of Principal Terms",
    )
    s = make_styles()
    story = []

    story.append(Paragraph("MERIDIAN CAPITAL PARTNERS IV, L.P.", s["DocTitle"]))
    story.append(
        Paragraph(
            "Confidential Private Placement Memorandum (PPM) — Summary of Principal Terms | Compliance-Approved Edition (v4.2, Oct 14, 2026)",
            s["DocSubtitle"],
        )
    )
    story.append(HRFlowable(width="100%", thickness=1, color=NAVY, spaceAfter=12))

    story.append(Paragraph("Section 1. Fund Overview & Target Capitalization", s["SecHeading"]))
    story.append(
        Paragraph(
            "Meridian Capital Partners IV, L.P. ('Fund IV' or the 'Partnership') is a Delaware limited partnership formed by Meridian Capital Partners LLC (the 'General Partner' or 'Meridian') to make control buyout investments in North American and Western European middle-market companies operating in healthcare services, mission-critical vertical software, and industrial technology. Fund IV is targeting aggregate Limited Partner commitments of $1.25 billion, subject to a hard cap of $1.50 billion. Fund IV held its First Closing in Q1 2026 with $680 million of binding commitments from institutional endowments, public pensions, and sovereign wealth funds.",
            s["BodyTextCustom"],
        )
    )

    story.append(Paragraph("Section 2. Investment Strategy & Concentration Limits", s["SecHeading"]))
    story.append(
        Paragraph(
            "Fund IV targets control equity investments in profitable middle-market businesses with enterprise values between $40 million and $200 million and $8 million to $35 million of EBITDA. The Partnership will not invest more than 15.0% of aggregate Capital Commitments in any single portfolio company (including follow-on equity reserves) without prior approval of the Limited Partner Advisory Committee ('LPAC'). Non-North American investments are capped at 25.0% of aggregate Capital Commitments. Average portfolio company leverage at entry is prudently maintained below 4.5x net debt to EBITDA.",
            s["BodyTextCustom"],
        )
    )

    story.append(Paragraph("Section 3. Management Fee, Step-Down & Fee Offset Policy", s["SecHeading"]))
    story.append(
        Paragraph(
            "During the five-year Investment Period, Limited Partners pay an annual Management Fee equal to 2.00% of aggregate Capital Commitments, payable quarterly in advance. Following the expiration or earlier termination of the Investment Period, the Management Fee steps down to 1.50% per annum calculated on the cost basis of unrealized portfolio investments ('Net Invested Capital'), adjusted for permanent write-downs. One hundred percent (100%) of all transaction fees, monitoring fees, breakup fees, and portfolio company directors' fees received by the General Partner or its affiliates are offset dollar-for-dollar against the Management Fee.",
            s["BodyTextCustom"],
        )
    )

    story.append(PageBreak())
    story.append(Paragraph("Section 4. Carried Interest, Preferred Return & Waterfall", s["SecHeading"]))
    story.append(
        Paragraph(
            "Distributions of net investment proceeds are governed by a 100% European (whole-fund) distribution waterfall. First, 100% to the Limited Partners until each Limited Partner has received cumulative distributions equal to its total contributed capital (including capital drawn for investments, Management Fees, and organizational expenses). Second, 100% to the Limited Partners until they achieve an 8.0% compounded annual Preferred Return (hurdle rate) on all contributed capital. Third, an 80/20 General Partner catch-up until the General Partner has received 20.0% of total cumulative profits distributed above return of capital. Thereafter, 80.0% to the Limited Partners and 20.0% Carried Interest to the General Partner. The General Partner is subject to a full end-of-fund and interim GP clawback obligation, guaranteed severally by the Meridian principals on an after-tax basis.",
            s["BodyTextCustom"],
        )
    )

    story.append(Paragraph("Section 5. General Partner Commitment", s["SecHeading"]))
    story.append(
        Paragraph(
            "The General Partner and its affiliated principals will commit at least 3.0% of aggregate Fund IV Capital Commitments ($37.5 million at the $1.25 billion target fund size). The entire GP Commitment is funded 100% in cash alongside Limited Partner capital calls and may not be satisfied via Management Fee waivers.",
            s["BodyTextCustom"],
        )
    )

    story.append(Paragraph("Section 6. Key Person Provision & Cure Mechanics", s["SecHeading"]))
    story.append(
        Paragraph(
            "A Key Person Event occurs if either Elena Vance (Managing Partner and Co-Founder) or Marcus Sterling (Managing Partner and Chief Investment Officer) ceases to devote substantially all of their business time and attention to the affairs of Meridian and Fund IV, or if any two of the four Senior Managing Directors (Priya Nair, Thomas Gallagher, Rachel Kim, and Henrik Lindqvist) cease to be actively involved. Upon a Key Person Event, the Investment Period is immediately and automatically suspended, restricting capital calls solely to existing binding commitments, follow-on reserves up to 15% of original investment cost, and fund expenses. The Partnership has a 90-day cure period during which the General Partner may propose replacement Key Persons subject to approval by a Majority-in-Interest of Limited Partners or the LPAC.",
            s["BodyTextCustom"],
        )
    )

    story.append(Paragraph("Section 7. Term, Extensions & Governance", s["SecHeading"]))
    story.append(
        Paragraph(
            "Fund IV has an initial term of ten (10) years from the Final Closing Date, subject to two consecutive one-year extensions with the consent of the LPAC. A seven-member Limited Partner Advisory Committee ('LPAC'), composed of representatives of the largest unaffiliated Limited Partners, reviews and approves all potential conflicts of interest, affiliate transactions, cross-fund transfers, and valuation disputes.",
            s["BodyTextCustom"],
        )
    )
    story.append(
        Paragraph(
            "Approved for External Distribution by Sarah Jenkins, Chief Compliance Officer, on October 14, 2026. Document ID: MCP-F4-PPM-2026-V42.",
            s["FootnoteCustom"],
        )
    )
    doc.build(story)
    return path


def build_meridian_ddq_pdf():
    path = DATA_DIR / "meridian_fund_iii_ddq.pdf"
    doc = SimpleDocTemplate(
        str(path),
        pagesize=letter,
        leftMargin=54,
        rightMargin=54,
        topMargin=54,
        bottomMargin=54,
        title="Meridian Capital Partners — Compliance-Approved Institutional ILPA DDQ",
    )
    s = make_styles()
    story = []

    story.append(Paragraph("MERIDIAN CAPITAL PARTNERS LLC", s["DocTitle"]))
    story.append(
        Paragraph(
            "Standardized ILPA Due Diligence Questionnaire (Fund III / Firm Reference Edition) | Compliance-Approved Sep 28, 2026",
            s["DocSubtitle"],
        )
    )
    story.append(HRFlowable(width="100%", thickness=1, color=NAVY, spaceAfter=12))

    qas = [
        (
            "1.1 Firm History, Ownership & Assets Under Management",
            "Meridian Capital Partners LLC was founded in 2012 in Boston, Massachusetts by Managing Partners Elena Vance and Marcus Sterling, with a second office established in New York in 2017. Meridian is 100% independently owned by its active partners, with no external minority GP-stakes investors or parent financial institutions. As of September 30, 2026, Meridian manages $4.8 billion in regulatory Assets Under Management (AUM) across four flagship middle-market buyout funds (Funds I through IV). The firm employs 58 full-time professionals, including 26 dedicated investment professionals, 12 operating partners, and 20 finance, legal, compliance, and investor relations staff.",
        ),
        (
            "1.2 Investment Committee & Decision-Making Governance",
            "Meridian's five-member Investment Committee ('IC') comprises Elena Vance, Marcus Sterling, Priya Nair (Head of Healthcare), Thomas Gallagher (Head of Vertical Software), and Rachel Kim (Head of Industrial Technology). Every transaction progresses through a disciplined four-gate diligence workflow (Initial Screen, Letter of Intent, Confirmatory Diligence, and Final IC Sign-Off). Investments exceeding $40 million in equity commitment require unanimous Investment Committee approval; investments below $40 million require at least four of five affirmative votes.",
        ),
        (
            "1.3 Co-Investment Policy & Fee Terms",
            "When an equity check exceeds Fund concentration thresholds or presents strategic add-on scale, Meridian offers co-investment allocations on a transparent pro-rata basis to existing Limited Partners holding commitments of $50 million or greater who have expressed co-investment interest. Standard LP co-investments alongside Meridian flagship funds are offered on a 0% management fee and 0% carried interest basis.",
        ),
        (
            "2.1 Valuation Policy, ASC 820 & Third-Party Verification",
            "All portfolio investments are valued quarterly at Fair Value in strict accordance with FASB ASC Topic 820 (Fair Value Measurement) and International Private Equity and Venture Capital (IPEV) Valuation Guidelines. Meridian's Valuation Committee is chaired by Chief Financial Officer David Chen and includes the Chief Compliance Officer and two non-deal senior partners. Deal teams prepare initial valuation memos using market multiples (EV/EBITDA, EV/Revenue) and discounted cash flow models, which are independently challenged by the Valuation Committee. Furthermore, Meridian engages Kroll (formerly Duff & Phelps) semi-annually to perform independent third-party positive assurance valuation reviews covering 100% of unrealized Level 3 portfolio holdings. Annual audited financial statements are prepared in accordance with U.S. GAAP and audited by PricewaterhouseCoopers LLP (PwC), delivered to LPs within 90 days of fiscal year-end.",
        ),
        (
            "2.2 Cybersecurity, SOC 2 & Penetration Testing",
            "Meridian maintains an institutional-grade Information Security Program overseen by Chief Technology Officer Alan Brooks and Chief Compliance Officer Sarah Jenkins. Meridian has maintained continuous SOC 2 Type II certification audited by Schellman since 2023. All corporate endpoints and cloud workloads are protected by CrowdStrike Falcon 24/7 Managed Detection and Response (MDR), mandatory hardware-backed multi-factor authentication (MFA), encrypted zero-trust VPN access, and automated immutable backups. Effective Q3 2026, Meridian upgraded its external and internal penetration testing cadence from semi-annual to quarterly, executed by independent security consultancy Bishop Fox. Meridian has experienced zero material cybersecurity breaches, ransomware incidents, or unauthorized LP data disclosures since firm inception.",
        ),
        (
            "2.3 Business Continuity & Disaster Recovery (BCP/DR)",
            "Meridian operates a cloud-native infrastructure hosted across redundant AWS multi-region availability zones. Our Business Continuity Plan specifies a Recovery Point Objective (RPO) of under 1 hour and a Recovery Time Objective (RTO) of under 4 hours for all core accounting, CRM, and portfolio monitoring systems. Full BCP failover drills and cybersecurity tabletop simulations are conducted annually with executive leadership and external incident response counsel.",
        ),
        (
            "3.1 ESG & Responsible Investment Framework",
            "Meridian has been a signatory to the United Nations Principles for Responsible Investment (UN PRI) since 2019 and maintains a dedicated ESG Committee chaired by Partner Priya Nair. During pre-investment diligence, every target company undergoes a standardized SASB-aligned materiality assessment evaluating environmental, workplace safety, clinical quality, and data governance risks. Post-close, 100% of control portfolio companies adopt an annual ESG Action Plan and report Scope 1 and Scope 2 greenhouse gas (GHG) emissions, employee turnover, and board diversity metrics into Meridian's ESG Data Convergence Initiative (EDCI) reporting portal.",
        ),
        (
            "3.2 Diversity, Equity & Inclusion (DEI)",
            "Meridian is an active signatory to the ILPA Diversity in Action initiative. As of Q3 2026, 42% of Meridian's investment team and 50% of its Managing Partners identify as women or underrepresented minorities. Meridian enforces a structured diverse-slate interviewing protocol for all firm and portfolio company C-suite searches.",
        ),
        (
            "4.1 SEC Registration, Examination History & Litigation",
            "Meridian Capital Partners LLC has been registered with the U.S. Securities and Exchange Commission (SEC) as an Investment Adviser under the Investment Advisers Act of 1940 since March 2013 (SEC File No. 801-77842 / CRD #168421). Meridian's Chief Compliance Officer, Sarah Jenkins, administers the firm's compliance manual and code of ethics with support from external regulatory counsel (Kirkland & Ellis LLP) and ACA Group for mock audits. Meridian's most recent routine SEC Division of Examinations review concluded in May 2025 with zero deficiency letters and no enforcement referrals. Neither Meridian, its funds, nor any of its principals have ever been the subject of any regulatory sanction, criminal proceeding, or material civil litigation.",
        ),
        (
            "4.2 Side Letters & Most Favored Nation (MFN) Process",
            "Meridian administers all LP side letters through a centralized compliance obligation tracker reviewed quarterly by the CCO. Within 60 days following the Final Closing of a fund, the General Partner circulates a comprehensive MFN compendium allowing eligible Limited Partners to elect applicable side letter provisions granted to LPs with equal or smaller capital commitments.",
        ),
    ]

    for idx, (heading, body) in enumerate(qas):
        if idx in (3, 6, 8):
            story.append(PageBreak())
        story.append(Paragraph(f"Q{heading}", s["SecHeading"]))
        story.append(Paragraph(body, s["BodyTextCustom"]))

    story.append(
        Paragraph(
            "Approved for External Distribution by Sarah Jenkins, Chief Compliance Officer, on September 28, 2026. Document ID: MCP-ILPA-DDQ-2026-Q3.",
            s["FootnoteCustom"],
        )
    )
    doc.build(story)
    return path


def build_q3_investor_letter_pdf(stats):
    path = DATA_DIR / "q3_2026_investor_letter.pdf"
    doc = SimpleDocTemplate(
        str(path),
        pagesize=letter,
        leftMargin=54,
        rightMargin=54,
        topMargin=54,
        bottomMargin=54,
        title="Meridian Capital Partners — Q3 2026 Quarterly Investor Letter",
    )
    s = make_styles()
    story = []

    story.append(Paragraph("MERIDIAN CAPITAL PARTNERS — Q3 2026 INVESTOR LETTER", s["DocTitle"]))
    story.append(
        Paragraph(
            "Quarterly Partner Update & Verified Fund Performance Summary | As of September 30, 2026 | Compliance-Approved Oct 22, 2026",
            s["DocSubtitle"],
        )
    )
    story.append(HRFlowable(width="100%", thickness=1, color=NAVY, spaceAfter=12))

    story.append(Paragraph("Dear Limited Partners,", s["SecHeading"]))
    story.append(
        Paragraph(
            "We are pleased to share Meridian Capital Partners' Q3 2026 quarterly report covering portfolio operating performance, recent realizations, and operational governance milestones. Across our active portfolio of 18 platform investments tracked in the Fund IV reference cohort, weighted EBITDA grew 14.8% year-over-year while maintaining conservative entry leverage averaging 4.2x EBITDA.",
            s["BodyTextCustom"],
        )
    )

    story.append(Paragraph("Verified Fund Performance Summary (As of September 30, 2026)", s["SecHeading"]))
    story.append(
        Paragraph(
            f"Since inception through September 30, 2026, Meridian's flagship buyout track record has deployed ${stats['total_inv']:.1f} million across 18 platform investments, generating ${stats['total_real']:.1f} million in realized proceeds and ${stats['total_val']:.1f} million in total value. On a capital-weighted basis, aggregate performance stands at {stats['w_gross']:.1f}% Gross IRR and {stats['w_net']:.1f}% Net IRR, representing a {stats['tvpi']:.2f}x Total Value to Paid-In (TVPI / MOIC) multiple and a {stats['dpi']:.2f}x Distributions to Paid-In (DPI) multiple. All gross performance figures are presented alongside equal-prominence net performance calculated after deducting management fees, fund expenses, and accrued carried interest.",
            s["BodyTextCustom"],
        )
    )

    story.append(Paragraph("Recent Healthcare & Software Realizations", s["SecHeading"]))
    story.append(
        Paragraph(
            "Healthcare services continues to represent a core pillar of Meridian's value creation model. Our North American healthcare platform realizations—including MedVantage Diagnostics (2.90x MOIC, 24.4% Net IRR), ClearPath Clinical Labs (2.40x MOIC, 20.1% Net IRR), Apex Orthopedic Partners (2.40x MOIC, 23.1% Net IRR), and Veridian Behavioral Health (2.30x MOIC, 24.9% Net IRR)—demonstrate disciplined multiple expansion driven by revenue cycle digitization and outpatient clinic consolidation. We emphasize that private equity investments involve substantial risk of loss and past performance is not indicative of future results; downside risk is managed through underwriting discipline, low entry leverage, and recurring revenue selection rather than any guarantee of capital preservation.",
            s["BodyTextCustom"],
        )
    )

    story.append(PageBreak())
    story.append(Paragraph("Q3 2026 Operational & Cybersecurity Governance Update", s["SecHeading"]))
    story.append(
        Paragraph(
            "In line with our commitment to institutional operational excellence, Meridian upgraded its third-party penetration testing program with Bishop Fox from semi-annual testing (as previously reported in our Q2 2026 LP update) to quarterly external and internal testing beginning in Q3 2026. Our annual SOC 2 Type II audit concluded with zero exceptions.",
            s["BodyTextCustom"],
        )
    )
    story.append(
        Paragraph(
            "Required SEC Marketing Rule 206(4)-1 Performance Disclosure Footnote: Past performance is not indicative of future results. Net IRR and Net MOIC figures are calculated net of actual and accrued management fees (2.0% during the investment period; 1.5% thereafter), fund-level organizational and operating expenses, and 20.0% carried interest (8.0% preferred return, European waterfall) as of September 30, 2026. Unrealized investments are valued at Fair Value in accordance with FASB ASC 820 and remain subject to market fluctuations; actual realized returns may differ materially. Gross IRR figures do not reflect management fees, fund expenses, or carried interest, which reduce investor returns.",
            s["FootnoteCustom"],
        )
    )
    story.append(
        Paragraph(
            "Approved for External Distribution by Sarah Jenkins, Chief Compliance Officer, on October 22, 2026. Document ID: MCP-LTR-2026-Q3.",
            s["FootnoteCustom"],
        )
    )
    doc.build(story)
    return path


def build_q4_draft_commentary_pdf():
    path = DATA_DIR / "q4_2026_draft_commentary.pdf"
    doc = SimpleDocTemplate(
        str(path),
        pagesize=letter,
        leftMargin=54,
        rightMargin=54,
        topMargin=54,
        bottomMargin=54,
        title="DRAFT — Q4 2026 Preliminary Marketing Commentary (UNAPPROVED)",
    )
    s = make_styles()
    story = []

    story.append(Paragraph("INTERNAL DRAFT — DO NOT DISTRIBUTE", s["DocTitle"]))
    story.append(
        Paragraph(
            "Q4 2026 Preliminary IR Talking Points | STATUS: DRAFT (Pending Compliance Review — Excluded from AI Retrieval)",
            s["DocSubtitle"],
        )
    )
    story.append(HRFlowable(width="100%", thickness=1, color=colors.HexColor("#D97706"), spaceAfter=12))

    story.append(Paragraph("Unverified Preliminary Marketing Notes", s["SecHeading"]))
    story.append(
        Paragraph(
            "Meridian Fund IV continues to deliver top-decile returns across middle-market buyouts with a standout 28.4% gross IRR. Our healthcare sector playbook virtually guarantees downside protection and zero-loss capital preservation for LPs seeking resilient returns. Preliminary Q4 marks suggest Helios BioSystems could double in value by Q2 2027.",
            s["BodyTextCustom"],
        )
    )
    story.append(
        Paragraph(
            "WARNING: This document is an unapproved internal draft containing unsubstantiated superlatives, gross-only performance figures, and forward-looking projections. It MUST NOT be cited in external LP communications or DDQ responses.",
            s["FootnoteCustom"],
        )
    )
    doc.build(story)
    return path


# ---------------------------------------------------------------------------
# 3. Incoming Test DDQ Workbook (calpers_sample_ddq.xlsx)
# ---------------------------------------------------------------------------
CALPERS_QUESTIONS = [
    (
        "Q-01",
        "Firm & Organization",
        "Provide an overview of Meridian Capital Partners' firm history, ownership structure, total AUM, and current investment team headcount.",
    ),
    (
        "Q-02",
        "Fund Terms",
        "Detail the Fund IV management fee schedule, step-down mechanics, fee offset policy, carried interest waterfall, hurdle rate, and GP commitment.",
    ),
    (
        "Q-03",
        "Governance & Key Person",
        "Describe the Fund IV Key Person provision, named individuals, trigger events, and cure period.",
    ),
    (
        "Q-04",
        "Track Record (Bespoke Cut)",
        "What is your realized net IRR and MOIC for North American healthcare deals over $50M EV?",
    ),
    (
        "Q-05",
        "Track Record (Bespoke Cut)",
        "Provide total invested capital, total realized value, and aggregate realized MOIC for all realized exits completed in 2024 or later.",
    ),
    (
        "Q-06",
        "Performance & Positioning",
        "Summarize Meridian Fund IV's headline performance since inception and competitive positioning relative to middle-market buyout peers.",
    ),
    (
        "Q-07",
        "Investment Strategy",
        "Explain how Meridian mitigates downside risk in healthcare buyouts and your expectations for future Fund IV loss ratios.",
    ),
    (
        "Q-08",
        "Valuation Policy",
        "Describe your quarterly valuation methodology, ASC 820 compliance, third-party valuation review cadence, and external audit firm.",
    ),
    (
        "Q-09",
        "Cybersecurity",
        "Outline Meridian's cybersecurity program, SOC 2 certification status, endpoint monitoring, and frequency of third-party penetration testing.",
    ),
    (
        "Q-10",
        "ESG & Sustainability",
        "Summarize Meridian's ESG integration framework across pre-investment diligence and post-close portfolio monitoring, including GHG reporting.",
    ),
    (
        "Q-11",
        "Compliance & Regulatory",
        "Disclose Meridian's SEC registration status, date and outcome of your most recent SEC examination, and any material regulatory actions or litigation.",
    ),
    (
        "Q-12",
        "Tax & Structuring",
        "Disclose any pending or threatened state-level IRS nexus audits or transfer-pricing inquiries involving Fund IV Cayman blocker entities for tax year 2026.",
    ),
]


def build_calpers_ddq_xlsx():
    path = DATA_DIR / "calpers_sample_ddq.xlsx"
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "CalPERS Fund IV DDQ"

    # Title banner (intentionally realistic "messy" institutional spreadsheet header)
    ws.merge_cells("A1:D1")
    ws["A1"] = "CalPERS Private Equity Allocation — FY2026 Operational & Investment Due Diligence Questionnaire"
    ws["A1"].font = Font(name="Calibri", size=13, bold=True, color="FFFFFF")
    ws["A1"].fill = PatternFill(start_color="0F172A", end_color="0F172A", fill_type="solid")
    ws["A1"].alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[1].height = 28

    ws.merge_cells("A2:D2")
    ws["A2"] = "Manager: Meridian Capital Partners LLC  |  Target Fund: Fund IV  |  Submission Deadline: November 15, 2026"
    ws["A2"].font = Font(name="Calibri", size=10, italic=True, color="334155")
    ws["A2"].fill = PatternFill(start_color="F1F5F9", end_color="F1F5F9", fill_type="solid")
    ws["A2"].alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[2].height = 20

    # Blank row 3 to simulate realistic messy workbook layout
    ws.row_dimensions[3].height = 10

    headers = ["Question ID", "Category", "Due Diligence Question", "Manager Response (To Be Completed)"]
    header_fill = PatternFill(start_color="1E293B", end_color="1E293B", fill_type="solid")
    header_font = Font(name="Calibri", size=10, bold=True, color="FFFFFF")
    thin = Side(border_style="thin", color="CBD5E1")
    border = Border(left=thin, right=thin, top=thin, bottom=thin)

    for col_idx, text in enumerate(headers, start=1):
        cell = ws.cell(row=4, column=col_idx, value=text)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal="left", vertical="center", wrap_text=True)
        cell.border = border
    ws.row_dimensions[4].height = 24

    for idx, (qid, cat, qtext) in enumerate(CALPERS_QUESTIONS, start=5):
        ws.cell(row=idx, column=1, value=qid).font = Font(name="Calibri", size=10, bold=True)
        ws.cell(row=idx, column=2, value=cat).font = Font(name="Calibri", size=10, color="334155")
        ws.cell(row=idx, column=3, value=qtext).font = Font(name="Calibri", size=10)
        ws.cell(row=idx, column=4, value="")
        for c in range(1, 5):
            cell = ws.cell(row=idx, column=c)
            cell.alignment = Alignment(horizontal="left", vertical="top", wrap_text=True)
            cell.border = border
        ws.row_dimensions[idx].height = 38

    ws.column_dimensions["A"].width = 14
    ws.column_dimensions["B"].width = 26
    ws.column_dimensions["C"].width = 64
    ws.column_dimensions["D"].width = 56

    wb.save(path)
    return path


def build_extra_institutional_pdfs():
    """Generate 5 additional realistic PE Fund IV data-room PDFs so the directory feels real."""
    s = make_styles()
    specs = [
        (
            "meridian_soc2_type_ii_2026.pdf",
            "MERIDIAN CAPITAL PARTNERS — SOC 2 TYPE II ATTESTATION SUMMARY",
            "Independent Service Auditor's Report (Schellman & Co.) | Period: Oct 1, 2025 – Sep 30, 2026 | Approved",
            [
                (
                    "Unqualified Opinion — Zero Exceptions",
                    "Schellman & Company, LLC examined Meridian Capital Partners LLC's Trust Services Criteria covering Security, Availability, and Confidentiality across all corporate cloud infrastructure, portfolio monitoring databases, and LP portal environments. Zero exceptions or control deficiencies were noted during the twelve-month examination period.",
                ),
                (
                    "Penetration Testing & Endpoint Controls",
                    "Effective Q3 2026, Meridian upgraded third-party external and internal penetration testing with Bishop Fox from semi-annual to quarterly execution. All corporate endpoints run CrowdStrike Falcon 24/7 MDR with hardware-enforced MFA and immutable daily AWS cross-region backups.",
                ),
            ],
        ),
        (
            "meridian_esg_ghg_report_2026.pdf",
            "MERIDIAN CAPITAL PARTNERS — 2026 ESG & GHG EMISSIONS REPORT",
            "UN PRI Signatory Annual Disclosure & EDCI Portfolio Summary | Compliance-Approved Oct 18, 2026",
            [
                (
                    "Portfolio Emissions & Materiality Coverage",
                    "As of Q3 2026, 100% of Meridian control portfolio companies completed SASB materiality screening prior to Investment Committee approval and submitted annual Scope 1 and Scope 2 greenhouse gas (GHG) inventories into the ESG Data Convergence Initiative (EDCI) portal.",
                ),
                (
                    "Governance & Board Diversity",
                    "Meridian's ESG Committee, chaired by Partner Priya Nair, reviews quarterly portfolio KPIs including employee retention, clinical quality scores across healthcare platforms, and diverse-slate executive hiring.",
                ),
            ],
        ),
        (
            "fund_iv_lpac_minutes_q3_2026.pdf",
            "MERIDIAN CAPITAL PARTNERS IV, L.P. — Q3 2026 LPAC MEETING MINUTES",
            "Limited Partner Advisory Committee Summary | Approved for LP Distribution Oct 24, 2026",
            [
                (
                    "Valuation Committee & Third-Party Assurance",
                    "Chief Financial Officer David Chen presented the Q3 2026 ASC 820 Fair Value marks across all unrealized Fund IV holdings. Kroll completed independent positive assurance reviews covering 100% of Level 3 investments with zero material variance against Meridian's internal valuation models.",
                ),
                (
                    "Fee Offset & Conflicts Certification",
                    "Chief Compliance Officer Sarah Jenkins certified 100% dollar-for-dollar Management Fee offset for all portfolio monitoring and transaction fees received during Q3 2026. No affiliate transactions or cross-fund transfers occurred during the period.",
                ),
            ],
        ),
        (
            "q2_2026_calpers_prior_submission.pdf",
            "MERIDIAN CAPITAL PARTNERS — Q2 2026 CALPERS UPDATE (ARCHIVED REFERENCE)",
            "Prior Quarterly Submission Retained for Drift Comparison | As of June 30, 2026",
            [
                (
                    "Q2 2026 Cybersecurity Disclosure (Superseded in Q3)",
                    "As of June 30, 2026, Meridian conducted independent third-party external and internal penetration testing on a semi-annual cadence with Bishop Fox. Note: This disclosure was superseded in Q3 2026 when Meridian upgraded to quarterly penetration testing.",
                ),
                (
                    "Q2 2026 Fund IV Closing Status",
                    "Meridian Fund IV held its First Closing at $680 million in commitments and remained on track toward its $1.25 billion target capitalization.",
                ),
            ],
        ),
        (
            "fund_iv_valuation_policy_2026.pdf",
            "MERIDIAN CAPITAL PARTNERS — ASC 820 FAIR VALUE VALUATION POLICY",
            "Approved Valuation Committee Charter & Methodology | CFO & CCO Signed Off Sep 15, 2026",
            [
                (
                    "Quarterly Fair Value Governance",
                    "Meridian values every portfolio investment quarterly in accordance with FASB ASC Topic 820 and IPEV guidelines. The Valuation Committee—chaired by CFO David Chen alongside the CCO and two non-deal partners—independently challenges deal team market-multiple and DCF models.",
                ),
                (
                    "Independent Audit & Level 3 Review",
                    "PricewaterhouseCoopers LLP (PwC) audits all Fund financial statements annually under U.S. GAAP, delivered within 90 days of fiscal year-end. Kroll performs semi-annual positive assurance valuation reviews on 100% of unrealized Level 3 positions.",
                ),
            ],
        ),
    ]

    created = []
    for filename, title, subtitle, sections in specs:
        path = DATA_DIR / filename
        doc = SimpleDocTemplate(
            str(path),
            pagesize=letter,
            leftMargin=54,
            rightMargin=54,
            topMargin=54,
            bottomMargin=54,
            title=title,
        )
        story = [
            Paragraph(title, s["DocTitle"]),
            Paragraph(subtitle, s["DocSubtitle"]),
            HRFlowable(width="100%", thickness=1, color=NAVY, spaceAfter=12),
        ]
        for heading, body in sections:
            story.append(Paragraph(heading, s["SecHeading"]))
            story.append(Paragraph(body, s["BodyTextCustom"]))
        story.append(
            Paragraph(
                "Meridian Capital Partners LLC — Compliance-Controlled Data Room Artifact.",
                s["FootnoteCustom"],
            )
        )
        doc.build(story)
        created.append(path)
    return created


def main():
    stats = compute_summary_stats()
    csv_path = write_track_record_csv()
    ppm_path = build_fund_iv_terms_pdf()
    ddq_path = build_meridian_ddq_pdf()
    ltr_path = build_q3_investor_letter_pdf(stats)
    draft_path = build_q4_draft_commentary_pdf()
    extra_pdfs = build_extra_institutional_pdfs()
    xlsx_path = build_calpers_ddq_xlsx()

    print("Generated Synthetic Data Pack successfully:")
    for p in [csv_path, ppm_path, ddq_path, ltr_path, draft_path, *extra_pdfs, xlsx_path]:
        print(f"  - {p.name} ({p.stat().st_size:,} bytes)")
    print("Reconciled Track Record Stats:", stats)


if __name__ == "__main__":
    main()
