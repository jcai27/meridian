# Meridian — AI Operating System for Investment Sales & Fundraising

**Live Interactive Demo:** https://jcai27.github.io/meridian/

Meridian connects a firm's CRM, LP intelligence databases, RFP/DDQ library, compliance rules, and approved fund documents into one workspace where specialized agents complete fundraising work end to end — pre-populated for a fictional buyout fund (**Meridian Capital Partners — Fund IV**).

---

## What's Inside the Demo

- **Home (Agent Harness):** Give Meridian a fundraising task in plain English — or schedule it to run weekly — and watch it spin up the right workflow across your connected systems (`CRM Update`, `Public Pension Research`, `DDQ & RFP`, `LP Follow-Up`, `Pipeline Digest`).
- **Document Database:** Clean, Drive-style repository of 10 Fund IV documents (`8 Approved`, `2 Draft / Archived`) organized by folder (`Fund Terms & Governance`, `Track Record & Reporting`, `Past DDQs & Language Library`, `Working Drafts`), with inline PDF and spreadsheet previews. Only `Approved` documents are used to draft LP responses.
- **DDQs & RFPs:** Upload or load the 12-question **CalPERS** sample DDQ. Every drafted response includes clickable citations that open the exact highlighted passage in the source document, verified deal-level performance breakdowns, Q2 drift detection, and CFO routing for unanswered items.
- **Deal Performance:** Interactive track-record explorer across 18 Fund IV portfolio companies (`28.4%` Gross IRR, `21.6%` Net IRR, `2.25x` TVPI, `1.61x` DPI) with saved institutional cuts (e.g., *Realized NA Healthcare > $50M EV*), custom filters, sector summaries, and ready-to-paste LP narrative.
- **LP Research & CRM:** Three connected workflows in one view:
  - **Public Pension Packets** — Instant synthesis of dense public investment board packets (CalPERS 142 pp., Texas TRS 118 pp., WSIB 96 pp.).
  - **Meeting Note → CRM** — Turn rough post-meeting notes into structured opportunity updates staged for Salesforce, HubSpot, or DealCloud.
  - **LP Emails & Briefs** — Draft follow-up emails, pre-meeting briefs, and quarterly LP commentary grounded in approved fund data.
- **Compliance Check:** Automated 8-rule **SEC Marketing Rule (17 CFR § 275.206(4)-1)** review that flags gross-without-net performance, unsubstantiated superlatives, promissory language, and missing footnotes — with one-click verified fixes, plus a live Copy Scanner for ad-hoc emails and pitch text.
- **Connectors:** 14 institutional integrations across **CRM & Pipeline** (`Salesforce`, `HubSpot`, `DealCloud`), **LP Intelligence** (`Preqin`, `PitchBook`, `Dakota`, `With Intelligence`), **RFP & Documents** (`Loopio`, `Responsive`, `SharePoint`, `Datasite`), and **Email, Portfolio & Compliance** (`Outlook`, `S&P iLEVEL`, `Global Relay`).
- **Master Data:** Canonical fund entity hierarchy, locked master facts (fees, carry, hurdle, verified performance), reporting standards, and review routing rules.

---

## Running Locally

### Frontend Only (Static Demo Mode — matches GitHub Pages)

```bash
cd frontend
npm install
NEXT_PUBLIC_STATIC_DEMO=true npm run dev
```

### Full Stack (FastAPI Backend + Next.js Frontend)

```bash
# Terminal 1 — Backend (port 8000)
cd backend
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn main:app --host 127.0.0.1 --port 8000 --reload

# Terminal 2 — Frontend (port 3000)
cd frontend
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).
