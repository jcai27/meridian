"use client";

import React from "react";
import { Check } from "lucide-react";
import type { ComplianceSummary, DDQRow } from "@/lib/types";

interface CompliancePanelProps {
  selectedRow: DDQRow | null;
  complianceRun: boolean;
  complianceSummary: ComplianceSummary | null;
  runningCheck: boolean;
  applyingFixRowId: string | null;
  onRunComplianceCheck: () => void;
  onApplyFix: (rowId: string) => void;
  onApplyAllFixes: () => void;
  onSelectRow: (rowId: string) => void;
  flaggedRows: DDQRow[];
}

export function CompliancePanel({
  selectedRow,
  complianceRun,
  complianceSummary,
  runningCheck,
  applyingFixRowId,
  onRunComplianceCheck,
  onApplyFix,
  onApplyAllFixes,
  onSelectRow,
  flaggedRows,
}: CompliancePanelProps) {
  if (!complianceRun) {
    return (
      <div className="h-full overflow-y-auto bg-[#FAF9F6] p-6 space-y-6">
        <div className="bg-white border border-[#E6E4DD] rounded-md p-5 space-y-3">
          <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#78746C]">
            17 CFR § 275.206(4)-1 Pre-Flight
          </div>
          <h3 className="font-serif text-[17px] text-[#141413]">
            SEC Marketing Rule Review
          </h3>
          <p className="text-[12.5px] text-[#57554F] leading-relaxed">
            Audit all drafted DDQ responses against Meridian&apos;s 8-point SEC
            Marketing Rule rubric prior to external LP release. Flags gross-only
            performance, unsubstantiated superlatives, promissory language, and
            omitted fee disclosures.
          </p>
          <div className="pt-1">
            <button
              onClick={onRunComplianceCheck}
              disabled={runningCheck}
              className="w-full py-2 px-4 rounded-md bg-[#141413] hover:bg-[#2B2A27] text-[#FAF9F6] text-xs font-medium transition cursor-pointer"
            >
              {runningCheck
                ? "Running SEC Rule 206(4)-1 Audit..."
                : "Run SEC Marketing Rule Check"}
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#78746C] font-medium">
            Active Audit Rubric (8 Provisions)
          </div>
          <div className="bg-white border border-[#E6E4DD] rounded-md divide-y divide-[#F1EFEA]">
            {[
              ["206(4)-1(d)(1)", "Gross IRR/MOIC without equal-prominence Net"],
              ["206(4)-1(a)(2)", "Unsubstantiated superlative or peer ranking"],
              ["206(4)-1(a)(1)", "Promissory guarantee or zero-loss assurance"],
              ["206(4)-1(d)(2)", "Missing performance methodology footnote"],
              ["206(4)-1(d)(5)", "Extracted cut missing total portfolio context"],
              ["206(4)-1(a)(3)", "Unbalanced risk and benefit presentation"],
              ["206(4)-1(d)(6)", "Unsubstantiated forward return projection"],
              ["206(4)-1(a)(4)", "Citation of unapproved or draft database file"],
            ].map(([cite, desc]) => (
              <div
                key={cite}
                className="px-3.5 py-2.5 flex items-baseline gap-3 text-xs"
              >
                <span className="font-mono text-[10.5px] text-[#57554F] shrink-0 w-24">
                  {cite}
                </span>
                <span className="text-[#3B3A36]">{desc}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const rowComp = selectedRow?.compliance;
  const hasFlagsOnRow = Boolean(rowComp && rowComp.flag_count > 0);

  return (
    <div className="flex flex-col h-full overflow-y-auto bg-[#FAF9F6] divide-y divide-[#E6E4DD]">
      {/* Workspace Audit Status Bar */}
      {complianceSummary && (
        <div
          className={`px-5 py-4 space-y-3 ${
            complianceSummary.total_flags > 0
              ? "bg-[#FDF6F6]"
              : "bg-[#F4F9F5]"
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-0.5">
              <div
                className={`flex items-center gap-1.5 text-[12px] font-semibold ${
                  complianceSummary.total_flags > 0
                    ? "text-[#991B1B]"
                    : "text-[#166534]"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    complianceSummary.total_flags > 0
                      ? "bg-[#DC2626]"
                      : "bg-[#15803D]"
                  }`}
                />
                {complianceSummary.total_flags > 0
                  ? `${complianceSummary.total_flags} SEC Rule Violation${
                      complianceSummary.total_flags > 1 ? "s" : ""
                    } (${complianceSummary.flagged_rows} Row${
                      complianceSummary.flagged_rows > 1 ? "s" : ""
                    })`
                  : "SEC Marketing Rule Pre-Flight Passed · 0 Violations"}
              </div>
              <div className="text-[11px] font-mono text-[#78746C]">
                17 CFR § 275.206(4)-1 · {complianceSummary.checked_at}
              </div>
            </div>

            {complianceSummary.total_flags > 0 && (
              <button
                onClick={onApplyAllFixes}
                disabled={applyingFixRowId === "all"}
                className="shrink-0 px-3 py-1.5 rounded-md bg-[#141413] hover:bg-[#2B2A27] text-[#FAF9F6] text-[11px] font-medium transition cursor-pointer"
              >
                {applyingFixRowId === "all" ? "Applying..." : "Fix All Rows"}
              </button>
            )}
          </div>

          {flaggedRows.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10.5px] font-mono uppercase tracking-[0.04em] text-[#991B1B]/80 mr-1">
                Flagged:
              </span>
              {flaggedRows.map((fr) => (
                <button
                  key={fr.row_id}
                  onClick={() => onSelectRow(fr.row_id)}
                  className={`text-[11px] font-mono px-2 py-0.5 rounded border transition cursor-pointer ${
                    selectedRow?.row_id === fr.row_id
                      ? "bg-[#991B1B] text-white border-[#991B1B]"
                      : "bg-white text-[#991B1B] border-[#E7C2C2] hover:bg-[#FEE2E2]/50"
                  }`}
                >
                  {fr.question_id} ({fr.compliance?.flag_count})
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Selected Row Audit Findings & Redline */}
      {selectedRow && rowComp && (
        <div className="p-5 space-y-5">
          <div className="flex items-center justify-between">
            <div className="text-xs font-medium text-[#141413]">
              Row Audit ·{" "}
              <span className="font-mono text-[#57554F]">
                {selectedRow.question_id}
              </span>
            </div>
            {hasFlagsOnRow ? (
              <span className="text-[11px] font-mono font-medium text-[#991B1B]">
                {rowComp.flag_count} FLAG{rowComp.flag_count > 1 ? "S" : ""}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-mono font-medium text-[#166534]">
                <Check className="w-3 h-3" />
                8 / 8 PASSED
              </span>
            )}
          </div>

          {hasFlagsOnRow && (
            <div className="space-y-3.5">
              {rowComp.flags.map((flag) => (
                <div
                  key={flag.flag_id}
                  className="bg-white border border-[#E7C2C2] border-l-2 border-l-[#B91C1C] rounded-md p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-[#991B1B]">
                      {flag.citation}
                    </span>
                    <span className="text-[10px] font-mono uppercase tracking-[0.05em] text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-1.5 py-0.5 rounded">
                      {flag.severity}
                    </span>
                  </div>

                  <div className="text-[12.5px] font-semibold text-[#141413]">
                    {flag.rule_name}
                  </div>

                  <div className="text-[11.5px] bg-[#FDF6F6] border border-[#F4DADA] rounded px-2.5 py-1.5">
                    <span className="text-[#8A877E] mr-1.5">Matched:</span>
                    <span className="font-mono text-[#991B1B] line-through decoration-[#DC2626]">
                      &ldquo;{flag.matched_text}&rdquo;
                    </span>
                  </div>

                  <p className="text-[12px] text-[#57554F] leading-relaxed">
                    {flag.explanation}
                  </p>

                  <div className="text-[11.5px] text-[#166534] pt-1 border-t border-[#F3F1EC]">
                    <span className="font-medium">Remediation: </span>
                    {flag.remediation}
                  </div>
                </div>
              ))}

              {/* Proposed Redline Replacement */}
              {rowComp.proposed_fix && (
                <div className="bg-white border border-[#C6DFCB] rounded-md overflow-hidden">
                  <div className="px-4 py-2.5 bg-[#F4F9F5] border-b border-[#DCECE0] flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase tracking-[0.05em] font-semibold text-[#166534]">
                      Proposed Compliant Redline
                    </span>
                  </div>
                  <div className="p-4 space-y-3">
                    <p className="text-[12px] text-[#2D2C29] font-medium">
                      {rowComp.proposed_fix.summary}
                    </p>
                    <div className="bg-[#FAF9F6] border border-[#E6E4DD] rounded p-3 text-[12px] text-[#2D2C29] leading-[1.65] whitespace-pre-line">
                      {rowComp.proposed_fix.fixed_answer}
                    </div>
                    <button
                      onClick={() => onApplyFix(selectedRow.row_id)}
                      disabled={applyingFixRowId === selectedRow.row_id}
                      className="w-full py-2 px-4 rounded-md bg-[#141413] hover:bg-[#2B2A27] text-[#FAF9F6] text-xs font-medium transition cursor-pointer"
                    >
                      {applyingFixRowId === selectedRow.row_id
                        ? "Applying Redline & Re-Auditing..."
                        : "Apply One-Click SEC Fix & Insert Footnote"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Complete 8-Rule Rubric Table */}
          <div className="space-y-2">
            <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#78746C] font-medium">
              SEC Rule 206(4)-1 Checklist ({selectedRow.question_id})
            </div>
            <div className="bg-white border border-[#E6E4DD] rounded-md divide-y divide-[#F1EFEA]">
              {rowComp.rubric_results.map((item) => (
                <div
                  key={item.rule_id}
                  className="px-3.5 py-2 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0 flex items-baseline gap-2.5">
                    <span className="font-mono text-[10.5px] text-[#78746C] shrink-0">
                      {item.citation.replace("SEC Rule ", "")}
                    </span>
                    <span className="text-[#2D2C29] truncate">{item.name}</span>
                  </div>
                  <span
                    className={`shrink-0 font-mono text-[10px] font-semibold uppercase ${
                      item.status === "pass"
                        ? "text-[#166534]"
                        : "text-[#991B1B]"
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
