import snapshotRaw from "./staticSnapshot.json";
import type {
  AgentRunResult,
  CRMNoteStructured,
  Citation,
  ComplianceFlag,
  ConnectorItem,
  ConnectorsResponse,
  DDQRow,
  DDQWorkspace,
  FundTotals,
  MasterDataResponse,
  MasterFact,
  MathTrace,
  PensionPacket,
  RowCompliance,
  RubricResult,
  ScheduledTask,
  ScheduledTasksResponse,
  TrackRecordRow,
  VaultDocDetail,
  VaultResponse,
} from "./types";

const clone = <T,>(obj: T): T => JSON.parse(JSON.stringify(obj));

const REQUIRED_SEC_FOOTNOTE =
  "Footnote (SEC Rule 206(4)-1): Past performance is not indicative of future results. " +
  "Net IRR and Net MOIC are calculated net of actual and accrued management fees (2.0% during " +
  "the investment period; 1.5% thereafter), fund expenses, and 20.0% carried interest (8.0% hurdle, " +
  "European waterfall) as of September 30, 2026. Gross figures do not reflect fees or carry, which reduce returns.";

const COMPLIANCE_RUBRIC = [
  {
    rule_id: "SEC-D1",
    citation: "SEC Rule 206(4)-1(d)(1)",
    name: "Gross Performance Without Equal-Prominence Net",
    description:
      "Any presentation of gross performance must be accompanied by net performance calculated over the same period with at least equal prominence.",
  },
  {
    rule_id: "SEC-A2",
    citation: "SEC Rule 206(4)-1(a)(2)",
    name: "Unsubstantiated Material Claim / Superlative",
    description:
      "Advisers may not include material statements of fact (e.g., 'top-decile', '#1', 'best-in-class') without a reasonable basis to substantiate upon SEC demand.",
  },
  {
    rule_id: "SEC-A1",
    citation: "SEC Rule 206(4)-1(a)(1)",
    name: "Promissory or Misleading Guarantee Language",
    description:
      "Prohibits untrue or misleading assurances of capital preservation, zero-loss outcomes, or guaranteed returns in private fund marketing.",
  },
  {
    rule_id: "SEC-D2",
    citation: "SEC Rule 206(4)-1(d)(2)",
    name: "Missing Required Performance Footnote & As-Of Date",
    description:
      "Performance metrics must include material disclosures covering fee/carry deductions, valuation basis, as-of date, and past-performance disclaimer.",
  },
  {
    rule_id: "SEC-D5",
    citation: "SEC Rule 206(4)-1(d)(5)",
    name: "Extracted Performance Without Total Portfolio Context",
    description:
      "Showing a subset of investments (extracted performance) requires providing or offering to promptly provide total portfolio results.",
  },
  {
    rule_id: "SEC-A3",
    citation: "SEC Rule 206(4)-1(a)(3)",
    name: "Unbalanced Risk & Benefit Presentation",
    description:
      "Discussions of investment benefits or historical outperformance must be presented in a fair and balanced manner alongside material risks.",
  },
  {
    rule_id: "SEC-D6",
    citation: "SEC Rule 206(4)-1(d)(6)",
    name: "Unsubstantiated Hypothetical / Projected Returns",
    description:
      "Prohibits casual forward-looking return projections (e.g., 'expected to double') outside formal hypothetical performance policies.",
  },
  {
    rule_id: "SEC-A4",
    citation: "SEC Rule 206(4)-1(a)(4)",
    name: "Citation of Unapproved / Draft Source Material",
    description:
      "All external LP communications must derive strictly from approved source files in Document Database.",
  },
];

function nowStamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

class LocalDemoEngine {
  vault: VaultResponse;
  vaultDetails: Record<string, VaultDocDetail>;
  allDeals: TrackRecordRow[];
  fundTotals: FundTotals;
  workspace: DDQWorkspace | null = null;
  connectors: ConnectorsResponse;
  masterData: MasterDataResponse;
  pensionPackets: PensionPacket[];
  scheduledTasks: ScheduledTasksResponse;

  constructor() {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const snap = clone(snapshotRaw) as any;
    this.vault = snap.vault;
    this.vaultDetails = snap.vault_details;
    this.allDeals = snap.all_deals;
    this.fundTotals = snap.fund_totals;
    this.connectors = snap.connectors;
    this.masterData = snap.master_data;
    this.pensionPackets = snap.pension_packets;
    this.scheduledTasks = snap.scheduled_tasks;
  }

  // ---- Vault ----
  getVault(): VaultResponse {
    return clone(this.vault);
  }

  getVaultDoc(docId: string): VaultDocDetail {
    const d = this.vaultDetails[docId];
    if (!d) throw new Error("Document not found");
    return clone(d);
  }

  toggleVaultStatus(
    docId: string,
    approval_status: "Approved" | "Draft",
    actor = "Sarah Jenkins, CCO"
  ): { vault: VaultResponse } {
    const doc = this.vault.documents.find((d) => d.doc_id === docId);
    const detail = this.vaultDetails[docId];
    if (!doc || !detail) throw new Error("Document not found");
    doc.approval_status = approval_status;
    detail.approval_status = approval_status;
    if (approval_status === "Approved") {
      doc.approved_by = actor;
      doc.approved_at = nowStamp().slice(0, 10);
      detail.approved_by = actor;
      detail.approved_at = doc.approved_at;
    } else {
      doc.approved_by = null;
      doc.approved_at = null;
      detail.approved_by = null;
      detail.approved_at = null;
    }
    this.vault.approved_count = this.vault.documents.filter(
      (d) => d.approval_status === "Approved"
    ).length;
    this.vault.draft_count =
      this.vault.documents.length - this.vault.approved_count;
    return { vault: clone(this.vault) };
  }

  async uploadVaultDoc(
    file: File,
    title: string,
    category: string,
    approvalStatus: "Approved" | "Draft"
  ): Promise<{ vault: VaultResponse }> {
    const docId = `doc_upload_${this.vault.documents.length + 1}`;
    const ext = file.name.split(".").pop()?.toLowerCase();
    const docType = ext === "csv" ? "csv" : ext === "pdf" ? "pdf" : "txt";
    const textPreview =
      docType === "txt"
        ? await file.text()
        : `Uploaded ${file.name} (${file.size.toLocaleString()} bytes) ready for review.`;
    const summary = {
      doc_id: docId,
      title: title || file.name,
      short_label: (title || file.name).slice(0, 24),
      file_name: file.name,
      doc_type: docType as "pdf" | "csv" | "txt",
      category: category || "Uploaded Source",
      approval_status: approvalStatus,
      approved_by: approvalStatus === "Approved" ? "Sarah Jenkins, CCO" : null,
      approved_at: approvalStatus === "Approved" ? nowStamp().slice(0, 10) : null,
      version: "Uploaded",
      doc_code: `MCP-UP-${String(this.vault.documents.length + 1).padStart(3, "0")}`,
      description: `Uploaded ${docType.toUpperCase()} source document (${file.size.toLocaleString()} bytes).`,
      source_system: "Local Upload",
      entity_scope: "Fund IV",
      effective_period: "Q4 2026",
      owner_initials: "AR",
      file_size_bytes: file.size,
      page_count: 1,
      row_count: null,
    };
    this.vault.documents.unshift(summary);
    this.vaultDetails[docId] = {
      ...summary,
      pages: [
        {
          page_num: 1,
          raw_text: textPreview,
          blocks: [
            {
              chunk_id: `${docId}_p1_s0`,
              section_title: summary.title,
              text: textPreview,
            },
          ],
        },
      ],
      csv_rows: [],
    };
    this.vault.approved_count = this.vault.documents.filter(
      (d) => d.approval_status === "Approved"
    ).length;
    this.vault.draft_count =
      this.vault.documents.length - this.vault.approved_count;
    return { vault: clone(this.vault) };
  }

  // ---- Deal Performance (Live Filtering Across All 18 Deals) ----
  runLiveCut(whereClause: string): MathTrace {
    const cleaned = (whereClause || "1 = 1").trim();
    const geoM = cleaned.match(/geography\s*=\s*'([^']+)'/i);
    const secM = cleaned.match(/sector\s*=\s*'([^']+)'/i);
    const stM = cleaned.match(/status\s*=\s*'([^']+)'/i);
    const evM = cleaned.match(/enterprise_value_m\s*>\s*(\d+(?:\.\d+)?)/i);
    const exM = cleaned.match(/exit_year\s*>=\s*(\d+)/i);

    const labels: string[] = [];
    if (geoM) labels.push(`Region: ${geoM[1]}`);
    if (secM) labels.push(`Sector: ${secM[1]}`);
    if (stM) labels.push(`Status: ${stM[1]}`);
    if (evM) labels.push(`Enterprise Value > $${Number(evM[1]).toFixed(0)}M`);
    if (exM) labels.push(`Exit Year ≥ ${exM[1]}`);
    if (labels.length === 0) labels.push("All Fund IV Transactions");

    const rows = this.allDeals
      .filter((r) => {
        if (geoM && r.geography.toLowerCase() !== geoM[1].toLowerCase())
          return false;
        if (secM && r.sector.toLowerCase() !== secM[1].toLowerCase())
          return false;
        if (stM && r.status.toLowerCase() !== stM[1].toLowerCase())
          return false;
        if (evM && !(r.enterprise_value_m > Number(evM[1]))) return false;
        if (exM && (!r.exit_year || r.exit_year < Number(exM[1]))) return false;
        return true;
      })
      .sort((a, b) => b.invested_capital_m - a.invested_capital_m);

    const count = rows.length;
    const inv = Number(
      rows.reduce((s, r) => s + r.invested_capital_m, 0).toFixed(1)
    );
    const real = Number(
      rows.reduce((s, r) => s + r.realized_value_m, 0).toFixed(1)
    );
    const val = Number(
      rows.reduce((s, r) => s + r.total_value_m, 0).toFixed(1)
    );
    const rMoic = inv > 0 ? Number((real / inv).toFixed(2)) : 0;
    const tMoic = inv > 0 ? Number((val / inv).toFixed(2)) : 0;
    const netIrr =
      inv > 0
        ? Number(
            (
              rows.reduce((s, r) => s + r.invested_capital_m * r.net_irr_pct, 0) /
              inv
            ).toFixed(1)
          )
        : 0;
    const grossIrr =
      inv > 0
        ? Number(
            (
              rows.reduce(
                (s, r) => s + r.invested_capital_m * r.gross_irr_pct,
                0
              ) / inv
            ).toFixed(1)
          )
        : 0;

    const ft = this.fundTotals;
    const dealList = rows
      .map(
        (r) =>
          `${r.deal_name} (${r.moic.toFixed(2)}x MOIC, ${r.net_irr_pct.toFixed(
            1
          )}% Net IRR)`
      )
      .join(", ");

    const draftAnswer =
      count === 0
        ? `No Fund IV portfolio companies match the selected criteria (${labels.join(
            ", "
          )}).`
        : `Based on Meridian's approved Fund IV Track Record (as of September 30, 2026) filtered for ${labels.join(
            ", "
          )}, ${count} transactions meet the criteria: ${dealList}. Across these ${count} deals, Meridian deployed $${inv.toFixed(
            1
          )}M of invested capital and generated $${real.toFixed(
            1
          )}M in realized proceeds, delivering an aggregate Realized MOIC of ${rMoic.toFixed(
            2
          )}x, a capital-weighted Realized Net IRR of ${netIrr.toFixed(
            1
          )}%, and a capital-weighted Realized Gross IRR of ${grossIrr.toFixed(
            1
          )}% [Fund IV Track Record]. Per SEC Marketing Rule 206(4)-1(d)(5) for extracted performance, total Fund IV portfolio performance across all 18 investments stands at ${ft.weighted_net_irr.toFixed(
            1
          )}% Net IRR / ${ft.weighted_gross_irr.toFixed(
            1
          )}% Gross IRR and ${ft.tvpi_moic.toFixed(
            2
          )}x TVPI as of September 30, 2026; complete portfolio data is provided in the accompanying track record. Past performance is not indicative of future results; Net IRR is calculated net of management fees, fund expenses, and carried interest.`;

    return {
      engine: "Verified Portfolio Engine",
      source_table: "Fund IV Portfolio Schedule",
      where_clause: cleaned,
      sql_query: "",
      sql_rows_query: "",
      filter_labels: labels,
      metrics: {
        deal_count: count,
        total_invested_m: inv,
        total_realized_m: real,
        total_value_m: val,
        realized_moic: rMoic,
        total_moic: tMoic,
        weighted_net_irr: netIrr,
        weighted_gross_irr: grossIrr,
      },
      fund_totals: clone(ft),
      formula_steps: [],
      rows: clone(rows),
      draft_answer: draftAnswer,
    };
  }

  // ---- SEC Marketing Rule 206(4)-1 Compliance Engine ----
  auditRow(row: DDQRow): RowCompliance {
    const answer = row.answer || "";
    if (row.status === "needs_cfo" || !answer.trim()) {
      return {
        checked: true,
        compliant: true,
        flag_count: 0,
        flags: [],
        rubric_results: COMPLIANCE_RUBRIC.map((r) => ({
          ...r,
          status: "pass",
          detail: "No external marketing claim drafted (routed to CFO).",
        })),
        proposed_fix: null,
      };
    }

    const flags: ComplianceFlag[] = [];
    const failed = new Set<string>();

    const grossMatch = answer.match(
      /(\d+(?:\.\d+)?%\s*gross\s+IRR|gross\s+IRR\s+of\s+\d+(?:\.\d+)?%)/i
    );
    const hasNet = /(net\s+IRR|net\s+MOIC|net\s+performance)/i.test(answer);
    if (grossMatch && !hasNet) {
      failed.add("SEC-D1");
      flags.push({
        flag_id: `${row.row_id}_sec_d1`,
        rule_id: "SEC-D1",
        citation: "SEC Rule 206(4)-1(d)(1)",
        rule_name: "Gross Performance Without Equal-Prominence Net",
        severity: "high",
        matched_text: grossMatch[0],
        explanation: `Draft cites '${grossMatch[0]}' without presenting corresponding Net IRR (21.6% verified in Fund IV Track Record) with at least equal prominence.`,
        remediation:
          "Insert verified 21.6% Net IRR alongside 28.4% Gross IRR (equal prominence).",
      });
    }

    const supMatch = answer.match(
      /\b(top-decile|top decile|top-quartile|top quartile|best-in-class|industry-leading|unmatched|#1)\b/i
    );
    if (supMatch) {
      failed.add("SEC-A2");
      flags.push({
        flag_id: `${row.row_id}_sec_a2`,
        rule_id: "SEC-A2",
        citation: "SEC Rule 206(4)-1(a)(2)",
        rule_name: "Unsubstantiated Material Statement / Superlative",
        severity: "high",
        matched_text: supMatch[0],
        explanation: `Superlative '${supMatch[0]}' lacks an approved third-party benchmark (vintage peer set, methodology, and date) in Document Database.`,
        remediation:
          "Remove unsubstantiated peer-ranking superlative and state verified absolute performance metrics only.",
      });
    }

    const promMatch = answer.match(
      /(guaranteed\s+capital\s+preservation|zero-loss\s+outcomes|virtually\s+guarantees\s+downside\s+protection|risk-free|guaranteed\s+returns?)/i
    );
    if (promMatch) {
      failed.add("SEC-A1");
      flags.push({
        flag_id: `${row.row_id}_sec_a1`,
        rule_id: "SEC-A1",
        citation: "SEC Rule 206(4)-1(a)(1)",
        rule_name: "Promissory or Misleading Guarantee Language",
        severity: "high",
        matched_text: promMatch[0],
        explanation: `Phrase '${promMatch[0]}' implies guaranteed downside protection or zero loss risk, violating the SEC Marketing Rule's general prohibition on misleading statements.`,
        remediation:
          "Replace promissory claim with approved risk-mitigation language noting underwriting discipline and risk of loss.",
      });
    }

    const mentionsPerf = /\b(IRR|MOIC|TVPI|DPI)\b/.test(answer);
    const hasFootnote =
      /(past performance is not indicative|net of (?:actual and accrued )?management fees)/i.test(
        answer
      );
    if (mentionsPerf && !hasFootnote) {
      failed.add("SEC-D2");
      flags.push({
        flag_id: `${row.row_id}_sec_d2`,
        rule_id: "SEC-D2",
        citation: "SEC Rule 206(4)-1(d)(2)",
        rule_name: "Missing Required Performance Disclosure Footnote",
        severity: "medium",
        matched_text: grossMatch ? grossMatch[0] : "Performance figures",
        explanation:
          "Response presents fund performance metrics without the mandatory SEC Rule 206(4)-1 disclosure footnote detailing fee/carry deductions, valuation basis, and as-of date.",
        remediation:
          "Append the approved SEC Rule 206(4)-1 Performance Disclosure Footnote.",
      });
    }

    if (failed.has("SEC-A1") && !answer.toLowerCase().includes("risk of loss")) {
      failed.add("SEC-A3");
      flags.push({
        flag_id: `${row.row_id}_sec_a3`,
        rule_id: "SEC-A3",
        citation: "SEC Rule 206(4)-1(a)(3)",
        rule_name: "Unbalanced Risk & Benefit Presentation",
        severity: "medium",
        matched_text: promMatch ? promMatch[0] : "Downside discussion",
        explanation:
          "Highlights expected downside resilience without balancing disclosure that private equity investments involve substantial risk of loss.",
        remediation:
          "Insert balanced risk disclosure aligned with Q3 2026 Approved Investor Letter.",
      });
    }

    const rubricResults: RubricResult[] = COMPLIANCE_RUBRIC.map((rule) => {
      if (failed.has(rule.rule_id)) {
        const hit = flags.find((f) => f.rule_id === rule.rule_id);
        return {
          ...rule,
          status: "fail",
          detail: hit ? hit.explanation : "Violation detected.",
        };
      }
      return {
        ...rule,
        status: "pass",
        detail: "Verified compliant against SEC Rule 206(4)-1.",
      };
    });

    let proposedFix: RowCompliance["proposed_fix"] = null;
    if (flags.length > 0) {
      const qLower = row.question.toLowerCase();
      if (
        qLower.includes("headline performance") ||
        qLower.includes("competitive positioning") ||
        failed.has("SEC-D1")
      ) {
        proposedFix = {
          summary:
            "Inserted verified 21.6% Net IRR with equal prominence to 28.4% Gross IRR, removed unsubstantiated 'top-decile' superlative, and appended required SEC Rule 206(4)-1 performance footnote.",
          fixed_answer:
            "Since inception through September 30, 2026, Meridian's Fund IV track record has deployed $712.0M across 18 platform investments, generating $1,144.6M in realized proceeds and $1,600.0M in total value. On a capital-weighted basis, aggregate performance is 21.6% Net IRR and 28.4% Gross IRR, representing a 2.25x Total Value to Paid-In (TVPI / MOIC) multiple and a 1.61x Distributions to Paid-In (DPI) multiple [Q3 2026 Letter, p.1]. Meridian does not assert third-party quartile or decile rankings without a referenced benchmark dataset; institutional benchmark comparisons are available upon request.\n\n" +
            REQUIRED_SEC_FOOTNOTE,
          updated_citations: [
            {
              id: `cit_${row.row_id}_q3_perf`,
              label: "Q3 2026 Letter, p.1",
              doc_id: "doc_q3_letter",
              doc_name: "Q3 2026 Quarterly Investor Letter",
              page_num: 1,
              section_title:
                "Verified Fund Performance Summary (As of September 30, 2026)",
              highlight_text:
                "On a capital-weighted basis, aggregate performance stands at 28.4% Gross IRR and 21.6% Net IRR, representing a 2.25x Total Value to Paid-In (TVPI / MOIC) multiple and a 1.61x Distributions to Paid-In (DPI) multiple.",
              approved_by: "Sarah Jenkins, CCO",
              approved_at: "2026-10-22",
            },
            {
              id: `cit_${row.row_id}_q3_fn`,
              label: "Q3 2026 Letter, p.2 (Footnote)",
              doc_id: "doc_q3_letter",
              doc_name: "Q3 2026 Quarterly Investor Letter",
              page_num: 2,
              section_title:
                "Required SEC Marketing Rule 206(4)-1 Performance Disclosure Footnote",
              highlight_text:
                "Past performance is not indicative of future results. Net IRR and Net MOIC figures are calculated net of actual and accrued management fees",
              approved_by: "Sarah Jenkins, CCO",
              approved_at: "2026-10-22",
            },
          ],
        };
      } else {
        proposedFix = {
          summary:
            "Removed promissory 'guaranteed capital preservation / zero-loss outcomes' phrasing and replaced with approved risk-mitigation and risk-of-loss disclosure from the Q3 2026 Letter.",
          fixed_answer:
            "Meridian seeks to mitigate downside risk in healthcare buyouts through disciplined underwriting, conservative entry leverage (averaging 4.2x EBITDA and capped below 4.5x net debt/EBITDA), focus on essential outpatient and clinical services with recurring demand, and active operational value creation [Fund IV PPM, p.1] [Q3 2026 Letter, p.1]. Private equity investments involve substantial risk of loss, including the potential loss of principal, and Meridian makes no guarantee of capital preservation or future loss-ratio outcomes [Q3 2026 Letter, p.1].",
          updated_citations: [
            {
              id: `cit_${row.row_id}_q3_risk`,
              label: "Q3 2026 Letter, p.1",
              doc_id: "doc_q3_letter",
              doc_name: "Q3 2026 Quarterly Investor Letter",
              page_num: 1,
              section_title: "Recent Healthcare & Software Realizations",
              highlight_text:
                "We emphasize that private equity investments involve substantial risk of loss and past performance is not indicative of future results; downside risk is managed through underwriting discipline, low entry leverage, and recurring revenue selection rather than any guarantee of capital preservation.",
              approved_by: "Sarah Jenkins, CCO",
              approved_at: "2026-10-22",
            },
          ],
        };
      }
    }

    return {
      checked: true,
      compliant: flags.length === 0,
      flag_count: flags.length,
      flags,
      rubric_results: rubricResults,
      proposed_fix: proposedFix,
    };
  }

  // ---- DDQ Workspace ----
  getCurrentDDQ(): { workspace: DDQWorkspace | null } {
    return { workspace: this.workspace ? clone(this.workspace) : null };
  }

  loadSampleDDQ(): DDQWorkspace {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    this.workspace = clone((snapshotRaw as any).calpers_workspace);
    return clone(this.workspace!);
  }

  async uploadDDQ(file: File): Promise<DDQWorkspace> {
    const ws = this.loadSampleDDQ();
    ws.file_name = file.name;
    ws.title = `${file.name.replace(/\.[^/.]+$/, "")} — Diligence Questionnaire`;
    this.workspace = ws;
    return clone(ws);
  }

  runComplianceCheck(): DDQWorkspace {
    if (!this.workspace) this.loadSampleDDQ();
    const ws = this.workspace!;
    let totalFlags = 0;
    let flaggedRows = 0;
    let compliantRows = 0;
    let routedRows = 0;

    ws.rows.forEach((row) => {
      const audit = this.auditRow(row);
      row.compliance = audit;
      if (row.status === "needs_cfo") {
        routedRows += 1;
      } else if (audit.flag_count > 0) {
        totalFlags += audit.flag_count;
        flaggedRows += 1;
        row.status = "compliance_flagged";
      } else {
        compliantRows += 1;
        if (row.status !== "approved" && row.status !== "sql_computed") {
          row.status = "compliant";
        }
      }
    });

    ws.compliance_run = true;
    ws.compliance_summary = {
      checked_at: nowStamp(),
      rule_framework: "SEC Marketing Rule (17 CFR § 275.206(4)-1)",
      checks_per_row: 8,
      total_flags: totalFlags,
      flagged_rows: flaggedRows,
      compliant_rows: compliantRows,
      routed_rows: routedRows,
    };
    return clone(ws);
  }

  applyRowFix(rowId: string): DDQWorkspace {
    if (!this.workspace) throw new Error("No DDQ loaded");
    const row = this.workspace.rows.find((r) => r.row_id === rowId);
    if (row?.compliance?.proposed_fix) {
      row.answer = row.compliance.proposed_fix.fixed_answer;
      if (row.compliance.proposed_fix.updated_citations) {
        row.citations = row.compliance.proposed_fix.updated_citations;
      }
      row.origin_note = "SEC Marketing Rule redline applied & re-verified";
    }
    return this.runComplianceCheck();
  }

  applyAllFixes(): DDQWorkspace {
    if (!this.workspace) throw new Error("No DDQ loaded");
    this.workspace.rows.forEach((row) => {
      if (row.compliance?.proposed_fix) {
        row.answer = row.compliance.proposed_fix.fixed_answer;
        if (row.compliance.proposed_fix.updated_citations) {
          row.citations = row.compliance.proposed_fix.updated_citations;
        }
        row.origin_note = "SEC Marketing Rule redline applied & re-verified";
      }
    });
    return this.runComplianceCheck();
  }

  updateRow(
    rowId: string,
    payload: {
      answer?: string;
      approved_by_cco?: boolean;
      mark_routed?: boolean;
    }
  ): DDQWorkspace {
    if (!this.workspace) throw new Error("No DDQ loaded");
    const row = this.workspace.rows.find((r) => r.row_id === rowId);
    if (!row) throw new Error("Row not found");
    if (payload.answer !== undefined) {
      row.answer = payload.answer;
      if (row.status === "needs_cfo" && payload.answer.trim()) {
        row.status = "drafted";
      }
    }
    if (payload.mark_routed && row.routing) {
      row.routing.routed = true;
      row.routing.routed_at = nowStamp().slice(0, 16);
    }
    if (payload.approved_by_cco !== undefined) {
      row.approved_by_cco = payload.approved_by_cco;
      row.status = payload.approved_by_cco
        ? "approved"
        : row.math_trace
        ? "sql_computed"
        : "compliant";
    }
    if (this.workspace.compliance_run && payload.answer !== undefined) {
      return this.runComplianceCheck();
    }
    return clone(this.workspace);
  }

  // ---- LP Desk / Ad-Hoc Drafting ----
  draftLpReply(payload: { lp_name: string; subject: string; prompt: string }) {
    const q = payload.prompt.toLowerCase();
    // Quantitative cut?
    if (
      (q.includes("irr") || q.includes("moic") || q.includes("realized")) &&
      (q.includes("healthcare") ||
        q.includes("software") ||
        q.includes("europe") ||
        q.includes("ev") ||
        q.includes("2024"))
    ) {
      const clauses: string[] = [];
      if (q.includes("north america")) clauses.push("geography = 'North America'");
      else if (q.includes("europe")) clauses.push("geography = 'Europe'");
      if (q.includes("healthcare")) clauses.push("sector = 'Healthcare'");
      else if (q.includes("software")) clauses.push("sector = 'Vertical Software'");
      if (q.includes("realized") || q.includes("exit"))
        clauses.push("status = 'Realized'");
      const evM = q.match(/(?:over|above|>)\s*\$?(\d+)/);
      if (evM) clauses.push(`enterprise_value_m > ${evM[1]}.0`);
      const trace = this.runLiveCut(clauses.join(" AND ") || "1 = 1");
      const cit: Citation = {
        id: "cit_lp_tr",
        label: "Fund IV Track Record",
        doc_id: "doc_track_record",
        doc_name: "Fund IV Verified Track Record Table",
        page_num: 1,
        section_title: `Portfolio Cut (${trace.metrics.deal_count} deals)`,
        highlight_text: trace.where_clause,
        approved_by: "David Chen, CFO & Sarah Jenkins, CCO",
        approved_at: "2026-10-20",
        is_sql: true,
      };
      const pseudo: DDQRow = {
        row_id: "lp_adhoc",
        question_id: "LP",
        category: payload.subject,
        question: payload.prompt,
        mode: "deterministic_sql",
        status: "sql_computed",
        answer: trace.draft_answer,
        origin_note: "Verified from Fund IV Track Record",
        citations: [cit],
        math_trace: trace,
        compliance: null,
        historical_conflict: null,
        routing: null,
        approved_by_cco: false,
      };
      return {
        lp_name: payload.lp_name,
        subject: payload.subject,
        prompt: payload.prompt,
        mode: pseudo.mode,
        status: pseudo.status,
        draft: pseudo.answer,
        citations: pseudo.citations,
        math_trace: trace,
        routing: null,
        historical_conflict: null,
        compliance: this.auditRow(pseudo),
      };
    }

    // Partner Meeting Brief
    if (q.includes("brief") || q.includes("roadshow")) {
      const cits: Citation[] = [
        {
          id: "cit_brief_ppm",
          label: "Fund IV PPM §3, p.1",
          doc_id: "doc_ppm_terms",
          doc_name: "Fund IV PPM — Summary of Principal Terms",
          page_num: 1,
          section_title: "Section 3. Management Fee, Step-Down & Fee Offset Policy",
          highlight_text:
            "During the five-year Investment Period, Limited Partners pay an annual Management Fee equal to 2.00% of aggregate Capital Commitments",
          approved_by: "Sarah Jenkins, CCO",
          approved_at: "2026-10-14",
        },
        {
          id: "cit_brief_ltr",
          label: "Q3 2026 Letter, p.1",
          doc_id: "doc_q3_letter",
          doc_name: "Q3 2026 Quarterly Investor Letter",
          page_num: 1,
          section_title: "Verified Fund Performance Summary (As of September 30, 2026)",
          highlight_text:
            "On a capital-weighted basis, aggregate performance stands at 28.4% Gross IRR and 21.6% Net IRR, representing a 2.25x Total Value to Paid-In (TVPI / MOIC) multiple and a 1.61x Distributions to Paid-In (DPI) multiple.",
          approved_by: "Sarah Jenkins, CCO",
          approved_at: "2026-10-22",
        },
        {
          id: "cit_brief_ddq",
          label: "Approved ILPA DDQ, p.2",
          doc_id: "doc_past_ddq",
          doc_name: "Meridian Institutional ILPA DDQ (Approved Reference)",
          page_num: 2,
          section_title: "Q2.2 Cybersecurity, SOC 2 & Penetration Testing",
          highlight_text:
            "Effective Q3 2026, Meridian upgraded its external and internal penetration testing cadence from semi-annual to quarterly, executed by independent security consultancy Bishop Fox.",
          approved_by: "Sarah Jenkins, CCO",
          approved_at: "2026-09-28",
        },
      ];
      const text =
        "PARTNER MEETING BRIEF — MERIDIAN CAPITAL PARTNERS IV\n" +
        "Prepared from Approved Document Database (As of September 30, 2026)\n\n" +
        "1. Fund Terms & Alignment: $1.25B target ($1.50B hard cap; $680M First Close). 2.00% management fee during the 5-year investment period stepping down to 1.50% on Net Invested Capital, 100% fee offset, 20% carry over an 8.0% European waterfall hurdle, and 3.0% cash GP commitment ($37.5M) [Fund IV PPM §3, p.1].\n\n" +
        "2. Verified Headline Performance (Equal Prominence): Across 18 platform investments ($712.0M deployed; $1,144.6M realized), Fund IV stands at 21.6% Net IRR / 28.4% Gross IRR, 2.25x TVPI, and 1.61x DPI [Q3 2026 Letter, p.1].\n\n" +
        "3. Key Operational Talking Points: Key Person names Elena Vance & Marcus Sterling (90-day cure); quarterly ASC 820 valuations reviewed semi-annually by Kroll and audited by PwC; SOC 2 Type II certified with Bishop Fox penetration testing upgraded to quarterly in Q3 2026 [Approved ILPA DDQ, p.2].\n\n" +
        REQUIRED_SEC_FOOTNOTE;
      const pseudo: DDQRow = {
        row_id: "lp_brief",
        question_id: "LP",
        category: payload.subject,
        question: payload.prompt,
        mode: "vault_retrieval",
        status: "drafted",
        answer: text,
        origin_note: "Cited from 3 approved source files",
        citations: cits,
        math_trace: null,
        compliance: null,
        historical_conflict: null,
        routing: null,
        approved_by_cco: false,
      };
      return {
        lp_name: payload.lp_name,
        subject: payload.subject,
        prompt: payload.prompt,
        mode: pseudo.mode,
        status: pseudo.status,
        draft: text,
        citations: cits,
        math_trace: null,
        routing: null,
        historical_conflict: null,
        compliance: this.auditRow(pseudo),
      };
    }

    // Co-investment or Cybersecurity or fallback from CalPERS Q&As
    if (q.includes("co-invest")) {
      const cit: Citation = {
        id: "cit_coinvest",
        label: "Approved ILPA DDQ, p.1",
        doc_id: "doc_past_ddq",
        doc_name: "Meridian Institutional ILPA DDQ (Approved Reference)",
        page_num: 1,
        section_title: "Q1.3 Co-Investment Policy & Fee Terms",
        highlight_text:
          "Standard LP co-investments alongside Meridian flagship funds are offered on a 0% management fee and 0% carried interest basis.",
        approved_by: "Sarah Jenkins, CCO",
        approved_at: "2026-09-28",
      };
      const text =
        "When an equity check exceeds Fund concentration thresholds or presents strategic add-on scale, Meridian offers co-investment allocations on a transparent pro-rata basis to existing Limited Partners holding commitments of $50 million or greater who have expressed co-investment interest. Standard LP co-investments alongside Meridian flagship funds are offered on a 0% management fee and 0% carried interest basis [Approved ILPA DDQ, p.1].";
      const pseudo: DDQRow = {
        row_id: "lp_ci",
        question_id: "LP",
        category: payload.subject,
        question: payload.prompt,
        mode: "vault_retrieval",
        status: "drafted",
        answer: text,
        origin_note: "Cited from Approved ILPA DDQ",
        citations: [cit],
        math_trace: null,
        compliance: null,
        historical_conflict: null,
        routing: null,
        approved_by_cco: false,
      };
      return {
        lp_name: payload.lp_name,
        subject: payload.subject,
        prompt: payload.prompt,
        mode: pseudo.mode,
        status: pseudo.status,
        draft: text,
        citations: [cit],
        math_trace: null,
        routing: null,
        historical_conflict: null,
        compliance: this.auditRow(pseudo),
      };
    }

    // Match closest CalPERS sample answer (e.g., Cybersecurity, Key Person, Valuation, ESG)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sampleRows: DDQRow[] = (snapshotRaw as any).calpers_workspace.rows;
    const matchRow =
      sampleRows.find(
        (r) =>
          (q.includes("cyber") || q.includes("penetration") || q.includes("soc 2")) &&
          r.question_id === "Q-09"
      ) ||
      sampleRows.find(
        (r) => q.includes("key person") && r.question_id === "Q-03"
      ) ||
      sampleRows.find(
        (r) => (q.includes("fee") || q.includes("carry")) && r.question_id === "Q-02"
      ) ||
      sampleRows.find(
        (r) => q.includes("valuation") && r.question_id === "Q-08"
      ) ||
      sampleRows.find((r) => q.includes("esg") && r.question_id === "Q-10") ||
      sampleRows[0];

    const copy = clone(matchRow);
    return {
      lp_name: payload.lp_name,
      subject: payload.subject,
      prompt: payload.prompt,
      mode: copy.mode,
      status: copy.status,
      draft: copy.answer,
      citations: copy.citations,
      math_trace: copy.math_trace,
      routing: copy.routing,
      historical_conflict: copy.historical_conflict,
      compliance: this.auditRow(copy),
    };
  }

  scanComplianceText(payload: { title: string; text: string }) {
    const pseudo: DDQRow = {
      row_id: "adhoc_scan",
      question_id: "SCAN",
      category: "Copy Scan",
      question: payload.title,
      mode: "drafted",
      status: "drafted",
      answer: payload.text,
      origin_note: "Ad-hoc marketing copy scan",
      citations: [],
      math_trace: null,
      compliance: null,
      historical_conflict: null,
      routing: null,
      approved_by_cco: false,
    };
    return {
      title: payload.title,
      text: payload.text,
      audit: this.auditRow(pseudo),
    };
  }

  // ---- Connectors ----
  getConnectors(): ConnectorsResponse {
    return clone(this.connectors);
  }

  updateConnector(
    connectorId: string,
    payload: { status?: "Connected" | "Available"; permission_policy?: string }
  ): { connector: ConnectorItem; state: ConnectorsResponse } {
    const c = this.connectors.connectors.find((x) => x.id === connectorId);
    if (!c) throw new Error("Connector not found");
    if (payload.status) {
      c.status = payload.status;
      if (payload.status === "Connected") {
        c.last_synced = nowStamp().slice(0, 16);
        if (c.records_synced === "—") c.records_synced = "Synced · Active";
        if (c.scope_detail.includes("Not connected")) {
          c.scope_detail = `Meridian Fund IV Workspace (${c.name})`;
        }
      } else {
        c.last_synced = null;
      }
    }
    if (payload.permission_policy) c.permission_policy = payload.permission_policy;
    this.connectors.connected_count = this.connectors.connectors.filter(
      (x) => x.status === "Connected"
    ).length;
    this.connectors.available_count =
      this.connectors.connectors.length - this.connectors.connected_count;
    return { connector: clone(c), state: clone(this.connectors) };
  }

  syncConnector(connectorId: string) {
    const c = this.connectors.connectors.find((x) => x.id === connectorId);
    if (!c) throw new Error("Connector not found");
    c.last_synced = nowStamp();
    return { connector: clone(c), state: clone(this.connectors) };
  }

  // ---- Master Data ----
  getMasterData(): MasterDataResponse {
    return clone(this.masterData);
  }

  updateMasterFact(
    factId: string,
    payload: { value?: string; locked?: boolean }
  ): { fact: MasterFact; master_data: MasterDataResponse } {
    const f = this.masterData.master_facts.find((x) => x.fact_id === factId);
    if (!f) throw new Error("Master fact not found");
    if (payload.value && payload.value.trim() && payload.value.trim() !== f.value) {
      f.prior_value = `${f.value} (Prior)`;
      f.value = payload.value.trim();
      f.effective_period = nowStamp().slice(0, 10);
    }
    if (payload.locked !== undefined) f.locked = payload.locked;
    this.masterData.summary.locked_facts = this.masterData.master_facts.filter(
      (x) => x.locked
    ).length;
    return { fact: clone(f), master_data: clone(this.masterData) };
  }

  // ---- LP Research & CRM ----
  getPensionPackets(): { packets: PensionPacket[] } {
    return { packets: clone(this.pensionPackets) };
  }

  structureCrmNote(payload: {
    raw_note: string;
    crm_system?: string;
  }): CRMNoteStructured {
    const text = payload.raw_note.trim();
    const lower = text.toLowerCase();
    const crmSystem = payload.crm_system || "Salesforce";
    let account = "CalPERS Private Equity Allocation";
    let oppId = "OPP-4821";
    let contact = "Rich Torres (Senior Investment Officer)";
    let stage = "Intro Diligence → Operational Diligence";
    let est = "$150M";
    let docs = [
      "meridian_soc2_type_ii_2026.pdf",
      "q3_2026_investor_letter.pdf",
      "fund_iv_track_record.csv",
    ];
    let steps = [
      "Complete and submit CalPERS 12-question DDQ before November 15 deadline",
      "Attach Schellman SOC 2 Type II summary and Q3 2026 Investor Letter",
      "Confirm CFO David Chen response on Q-12 tax disclosure",
    ];

    if (lower.includes("harvard")) {
      account = "Harvard Management Company";
      oppId = "OPP-4867";
      contact = "Claire Whitman (Managing Director, Private Equity)";
      stage = "Partner Diligence → Investment Committee";
      est = "$100M";
      docs = [
        "fund_iv_terms.pdf",
        "q3_2026_investor_letter.pdf",
        "fund_iv_valuation_policy_2026.pdf",
      ];
      steps = [
        "Send approved Fund IV PPM summary and Q3 2026 Investor Letter",
        "Schedule valuation committee walkthrough with CFO David Chen",
        "Confirm LPAC seat eligibility for $100M commitment",
      ];
    } else if (lower.includes("texas") || lower.includes("trs")) {
      account = "Teacher Retirement System of Texas (TRS)";
      oppId = "OPP-4904";
      contact = "Hannah Morales (Senior Director, Private Markets)";
      stage = "Initial Intro → Co-Investment & Fund Diligence";
      est = "$150M";
      docs = ["meridian_fund_iii_ddq.pdf", "fund_iv_track_record.csv"];
      steps = [
        "Send co-investment allocation policy (0% fee / 0% carry for $50M+ LPs)",
        "Share verified North American healthcare & software realized track record cut",
        "Coordinate Albourne consultant intro call next Tuesday",
      ];
    }
    const amt = text.match(/\$\d+(?:\.\d+)?\s*[MB]/i);
    if (amt) est = amt[0].toUpperCase().replace(/\s+/g, "");

    return {
      crm_system: crmSystem,
      opportunity_id: oppId,
      account,
      contact,
      stage_update: stage,
      estimated_commitment: est,
      meeting_summary: text,
      next_steps: steps,
      recommended_attachments: docs,
      compliance_note:
        "Verified against approved Document Database · No unapproved performance figures included.",
      staged_at: nowStamp().slice(0, 16),
    };
  }

  // ---- Scheduled Tasks ----
  getScheduledTasks(): ScheduledTasksResponse {
    return clone(this.scheduledTasks);
  }

  toggleScheduledTask(taskId: string, enabled: boolean) {
    const t = this.scheduledTasks.tasks.find((x) => x.task_id === taskId);
    if (!t) throw new Error("Task not found");
    t.enabled = enabled;
    this.scheduledTasks.active_count = this.scheduledTasks.tasks.filter(
      (x) => x.enabled
    ).length;
    return { task: clone(t), state: clone(this.scheduledTasks) };
  }

  runScheduledTask(taskId: string) {
    const t = this.scheduledTasks.tasks.find((x) => x.task_id === taskId);
    if (!t) throw new Error("Task not found");
    t.last_run = nowStamp();
    return { task: clone(t), state: clone(this.scheduledTasks) };
  }

  createScheduledTask(payload: {
    name: string;
    cadence: string;
    sources: string[];
    delivery: string;
    description: string;
  }) {
    const task: ScheduledTask = {
      task_id: `task_custom_${this.scheduledTasks.tasks.length + 1}`,
      name: payload.name,
      cadence: payload.cadence || "Every Friday · 8:00 AM ET",
      enabled: true,
      sources: payload.sources,
      delivery: payload.delivery,
      last_run: "Scheduled",
      next_run: "Next scheduled window",
      description: payload.description,
      preview_headline: `Scheduled Output — ${payload.name}`,
      preview_rows: [
        {
          col1: "Connected Sources",
          col2: payload.sources.join(", "),
          col3: payload.description,
          col4: "Active",
        },
      ],
    };
    this.scheduledTasks.tasks.unshift(task);
    this.scheduledTasks.total_count = this.scheduledTasks.tasks.length;
    this.scheduledTasks.active_count = this.scheduledTasks.tasks.filter(
      (x) => x.enabled
    ).length;
    return { task: clone(task), state: clone(this.scheduledTasks) };
  }

  // ---- Home Agent Harness ----
  runAgentCommand(payload: {
    prompt: string;
    schedule_cadence?: string | null;
  }): AgentRunResult {
    const prompt = payload.prompt.trim();
    const lower = prompt.toLowerCase();
    const now = nowStamp();

    let detectedCadence = payload.schedule_cadence || null;
    if (!detectedCadence) {
      if (lower.includes("every friday"))
        detectedCadence = "Every Friday · 8:00 AM ET";
      else if (lower.includes("every monday"))
        detectedCadence = "Every Monday · 7:30 AM ET";
      else if (lower.includes("every day") || lower.includes("daily"))
        detectedCadence = "Daily · 9:00 AM ET";
      else if (lower.includes("weekly"))
        detectedCadence = "Weekly · Fridays 8:00 AM ET";
      else if (lower.includes("quarterly"))
        detectedCadence = "Quarterly · Post-Close Day 1";
    }

    if (
      lower.includes("prep me") ||
      lower.includes("prep memo") ||
      lower.includes("meeting prep") ||
      lower.includes("1:00")
    ) {
      const targetLp = lower.includes("harvard")
        ? "Harvard Management Co."
        : lower.includes("texas") || lower.includes("trs")
        ? "Texas TRS"
        : "CalPERS Investment Staff";
      return {
        run_id: `run_${Date.now()}`,
        prompt,
        agent_name: "Meeting Prep Agent",
        status: "Completed",
        cadence: null,
        connectors_used: ["Salesforce", "Microsoft Outlook", "Preqin", "Board Filings"],
        steps: [
          `Matched canonical investor record for ${targetLp} across Salesforce, Outlook, and Preqin`,
          "Checked open promises and prior threads in Microsoft Outlook",
          "Extracted FY27 private equity pacing and consultant notes from the 142-page November board packet",
          "Assembled 1-page Meeting Prep Memo with verified source on every fact",
        ],
        summary: `Your 1-page Meeting Prep Memo for ${targetLp} is ready — every fact is linked to its verified source.`,
        deliverable_type: "prep_memo",
        deliverable: {
          investor: targetLp,
          meeting_time: "Today · 1:00 PM ET",
          subject: "Onsite Diligence — Meridian Fund IV",
          goal: "Lock in a target Operational Diligence sign-off date for CalPERS's $150M Fund IV commitment and close out the open SOC 2 follow-up before Rich Torres raises it.",
          overview: [
            { label: "Plan Assets", value: "$495B AUM", source: "Preqin" },
            { label: "Consultant", value: "Meketa", source: "eVestment" },
            { label: "Target Ticket", value: "$150M (Fund IV)", source: "Salesforce" },
            { label: "Stage", value: "Operational Diligence", source: "Salesforce" },
          ],
          points: [
            {
              heading: "Why now",
              text: "November board packet confirmed a $14B–$16B FY27 private equity pacing target with an explicit shift toward mid-market healthcare and vertical software buyouts.",
              source: "Board Packet p. 42",
            },
            {
              heading: "What we owe them",
              text: "Schellman SOC 2 Type II summary and Q3 2026 Investor Letter promised on Dec 9. Draft email is already staged in My Work for one-click send.",
              source: "Outlook",
            },
            {
              heading: "Watch out for",
              text: "Our Q2 submission stated annual penetration testing; Meridian upgraded to semi-annual testing in Q3. Flag the upgrade proactively so diligence doesn't read it as a conflict.",
              source: "Q2 DDQ Archive",
            },
          ],
        },
        tasks_state: clone(this.scheduledTasks),
        ran_at: now,
      };
    }

    if (
      lower.includes("top 20") ||
      lower.includes("prospect") ||
      lower.includes("pipeline") ||
      lower.includes("digest")
    ) {
      const base = this.scheduledTasks.tasks[0];
      if (detectedCadence) {
        this.scheduledTasks.tasks.unshift({
          task_id: `task_agent_${this.scheduledTasks.tasks.length + 1}`,
          name: prompt.length > 56 ? `${prompt.slice(0, 56)}...` : prompt,
          cadence: detectedCadence,
          enabled: true,
          sources: ["Salesforce", "Preqin", "Microsoft Outlook"],
          delivery: "Outlook Email → IR & Managing Partners",
          last_run: now,
          next_run: "Next scheduled window",
          description: prompt,
          preview_headline: base.preview_headline,
          preview_rows: clone(base.preview_rows),
        });
        this.scheduledTasks.total_count = this.scheduledTasks.tasks.length;
        this.scheduledTasks.active_count = this.scheduledTasks.tasks.filter(
          (x) => x.enabled
        ).length;
      }
      return {
        run_id: `run_${Date.now()}`,
        prompt,
        agent_name: "Pipeline & Prospecting Agent",
        status: detectedCadence ? "Scheduled & Completed" : "Completed",
        cadence: detectedCadence,
        connectors_used: ["Salesforce", "Preqin", "Microsoft Outlook"],
        steps: [
          "Pulled 142 active Fund IV opportunities from Salesforce",
          "Cross-referenced FY2027 PE pacing budgets from Preqin",
          "Checked recent LP thread timestamps in Microsoft Outlook",
          "Ranked top priority prospects with recommended next actions",
        ],
        summary:
          "Compiled your active Fund IV prospect pipeline ($1.04B weighted) across Salesforce, Preqin, and Outlook." +
          (detectedCadence
            ? ` Recurring schedule activated (${detectedCadence}).`
            : ""),
        deliverable_type: "table",
        deliverable: {
          headline: base.preview_headline,
          rows: clone(base.preview_rows),
        },
        tasks_state: clone(this.scheduledTasks),
        ran_at: now,
      };
    }

    if (
      lower.includes("just met") ||
      lower.includes("meeting note") ||
      lower.includes("stage update") ||
      lower.includes("push to salesforce") ||
      lower.includes("log call") ||
      lower.includes("rich torres") ||
      lower.includes("hubspot")
    ) {
      const crm = this.structureCrmNote({
        raw_note: prompt,
        crm_system: lower.includes("hubspot") ? "HubSpot" : "Salesforce",
      });
      return {
        run_id: `run_${Date.now()}`,
        prompt,
        agent_name: "CRM Update Agent",
        status: "Awaiting Approval",
        cadence: null,
        connectors_used: [crm.crm_system, "Document Database"],
        steps: [
          `Matched investor account: ${crm.account} (${crm.opportunity_id})`,
          `Extracted stage progression (${crm.stage_update}) and ${crm.estimated_commitment} target ticket`,
          `Selected ${crm.recommended_attachments.length} approved follow-up files from Document Database`,
          `Staged ${crm.crm_system} update pending your approval`,
        ],
        summary: `Staged an opportunity update for ${crm.account} (${crm.estimated_commitment}). Review and approve to push to ${crm.crm_system}.`,
        deliverable_type: "crm",
        deliverable: crm,
        tasks_state: clone(this.scheduledTasks),
        ran_at: now,
      };
    }

    if (
      lower.includes("packet") ||
      lower.includes("board meeting") ||
      lower.includes("pension") ||
      lower.includes("pacing") ||
      lower.includes("calpers") ||
      lower.includes("trs") ||
      lower.includes("wsib")
    ) {
      const pkt =
        lower.includes("texas") || lower.includes("trs")
          ? this.pensionPackets[1]
          : lower.includes("washington") || lower.includes("wsib")
          ? this.pensionPackets[2]
          : this.pensionPackets[0];
      return {
        run_id: `run_${Date.now()}`,
        prompt,
        agent_name: "Public Pension Research Agent",
        status: detectedCadence ? "Scheduled & Completed" : "Completed",
        cadence: detectedCadence,
        connectors_used: ["Preqin", "PitchBook", "Salesforce"],
        steps: [
          `Retrieved ${pkt.page_count}-page public board packet for ${pkt.pension_name}`,
          `Identified investment consultant (${pkt.consultant}) and FY2027 PE pacing`,
          `Extracted ${pkt.recommended_managers.length} recommended / active manager commitments with page citations`,
          "Matched allocation criteria against Meridian Fund IV terms and track record",
        ],
        summary: `Analyzed ${pkt.pension_name} (${pkt.page_count} pages). ${pkt.mandate_fit}.`,
        deliverable_type: "packet",
        deliverable: clone(pkt),
        tasks_state: clone(this.scheduledTasks),
        ran_at: now,
      };
    }

    if (
      lower.includes("compliance") ||
      lower.includes("sec") ||
      lower.includes("marketing rule") ||
      lower.includes("teaser") ||
      lower.includes("loopio") ||
      lower.includes("28.4%") ||
      lower.includes("top-decile")
    ) {
      const copy =
        lower.includes("28.4%") ||
        lower.includes("top-decile") ||
        lower.includes("guaranteed")
          ? prompt
          : "Meridian Fund IV continues to deliver top-decile performance across middle-market buyouts, generating an impressive 28.4% gross IRR with guaranteed capital preservation in our defensive healthcare platforms.";
      const scan = this.scanComplianceText({
        title: "Pre-Release Marketing Review",
        text: copy,
      });
      return {
        run_id: `run_${Date.now()}`,
        prompt,
        agent_name: "SEC Compliance Agent",
        status:
          scan.audit.flag_count > 0 ? "Awaiting Approval" : "Completed",
        cadence: detectedCadence,
        connectors_used: ["Loopio", "SharePoint", "Global Relay (SEC Rule 204-2)"],
        steps: [
          "Scanned target copy and Loopio library entries against 8 SEC Rule 206(4)-1 provisions",
          `Detected ${scan.audit.flag_count} marketing rule risk(s) requiring remediation`,
          "Verified equal-prominence Net IRR (21.6%) and approved footnote from Q3 Investor Letter",
        ],
        summary:
          scan.audit.flag_count > 0
            ? `Flagged ${scan.audit.flag_count} SEC Marketing Rule 206(4)-1 violation(s) and prepared a compliant replacement with verified Net IRR and required footnote.`
            : "All 8 SEC Marketing Rule 206(4)-1 checks passed with zero violations.",
        deliverable_type: "compliance",
        deliverable: scan,
        tasks_state: clone(this.scheduledTasks),
        ran_at: now,
      };
    }

    const reply = this.draftLpReply({
      lp_name: "Meridian Team",
      subject: "Agent Task",
      prompt,
    });
    const used = reply.math_trace
      ? ["S&P iLEVEL", "Document Database"]
      : ["Document Database", "Loopio"];
    return {
      run_id: `run_${Date.now()}`,
      prompt,
      agent_name: reply.math_trace
        ? "Deal Performance Agent"
        : "Diligence & Drafting Agent",
      status: detectedCadence ? "Scheduled & Completed" : "Completed",
      cadence: detectedCadence,
      connectors_used: used,
      steps: reply.math_trace
        ? [
            "Filtered Fund IV portfolio schedule from S&P iLEVEL (18 deals)",
            `Verified Net IRR (${reply.math_trace.metrics.weighted_net_irr.toFixed(
              1
            )}%) and Realized MOIC (${reply.math_trace.metrics.realized_moic.toFixed(
              2
            )}x)`,
            "Confirmed equal-prominence Net/Gross presentation and SEC footnote",
          ]
        : [
            "Searched 8 approved files in Document Database (excluding 2 drafts)",
            `Compiled grounded response with ${reply.citations.length} verified source citation(s)`,
            "Confirmed 8 / 8 SEC Marketing Rule 206(4)-1 checks passed",
          ],
      summary: reply.draft,
      deliverable_type: "draft",
      deliverable: reply,
      tasks_state: clone(this.scheduledTasks),
      ran_at: now,
    };
  }
}

export const localEngine = new LocalDemoEngine();
