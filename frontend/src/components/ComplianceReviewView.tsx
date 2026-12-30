"use client";

import React, { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { api } from "@/lib/api";
import type { DDQRow, DDQWorkspace, RowCompliance } from "@/lib/types";
import { CompliancePanel } from "./CompliancePanel";

interface ComplianceReviewViewProps {
  workspace: DDQWorkspace | null;
  runningCheck: boolean;
  applyingFixRowId: string | null;
  onEnsureLoadedAndChecked: () => Promise<void>;
  onRunComplianceCheck: () => void;
  onApplyFix: (rowId: string) => void;
  onApplyAllFixes: () => void;
}

const DEFAULT_AD_HOC_COPY =
  "Meridian Fund IV continues to deliver top-decile performance across middle-market buyouts, generating an impressive 28.4% gross IRR with guaranteed capital preservation in our defensive healthcare platforms.";

export function ComplianceReviewView({
  workspace,
  runningCheck,
  applyingFixRowId,
  onEnsureLoadedAndChecked,
  onRunComplianceCheck,
  onApplyFix,
  onApplyAllFixes,
}: ComplianceReviewViewProps) {
  const [mode, setMode] = useState<"ddq_queue" | "copy_scanner">("ddq_queue");
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);

  // Ad-hoc copy scanner state
  const [scanTitle, setScanTitle] = useState("Q4 Investor Teaser Excerpt");
  const [scanText, setScanText] = useState(DEFAULT_AD_HOC_COPY);
  const [scanResult, setScanResult] = useState<RowCompliance | null>(null);
  const [scanning, setScanning] = useState(false);

  useEffect(() => {
    if (!workspace || !workspace.compliance_run) {
      onEnsureLoadedAndChecked();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!workspace) return;
    if (selectedRowId && workspace.rows.some((r) => r.row_id === selectedRowId)) {
      return;
    }
    const firstFlagged = workspace.rows.find(
      (r) => r.compliance && r.compliance.flag_count > 0
    );
    setSelectedRowId(firstFlagged?.row_id || workspace.rows[0]?.row_id || null);
  }, [workspace, selectedRowId]);

  const handleScanCopy = async () => {
    setScanning(true);
    try {
      const res = await api.scanComplianceText({
        title: scanTitle,
        text: scanText,
      });
      setScanResult(res.audit);
    } finally {
      setScanning(false);
    }
  };

  const handleApplyAdHocFix = () => {
    if (!scanResult?.proposed_fix) return;
    setScanText(scanResult.proposed_fix.fixed_answer);
    api
      .scanComplianceText({
        title: scanTitle,
        text: scanResult.proposed_fix.fixed_answer,
      })
      .then((res) => setScanResult(res.audit));
  };

  const flaggedRows: DDQRow[] =
    workspace?.rows.filter((r) => r.compliance && r.compliance.flag_count > 0) ||
    [];

  const selectedRow =
    workspace?.rows.find((r) => r.row_id === selectedRowId) || null;

  const totalFlags = workspace?.compliance_summary?.total_flags ?? 0;

  return (
    <div className="flex-1 min-h-0 flex overflow-hidden bg-white">
      {/* Left Queue: Items Requiring SEC Rule 206(4)-1 Review */}
      <div className="w-[300px] shrink-0 border-r border-[#E6E4DD] bg-[#FAF9F6] flex flex-col min-h-0">
        <div className="px-4 py-3.5 border-b border-[#E6E4DD] space-y-2">
          <div>
            <div className="font-serif text-[16px] text-[#141413]">
              Compliance Check
            </div>
            <div className="text-[11px] text-[#78746C]">
              SEC Marketing Rule 206(4)-1
            </div>
          </div>

          <div className="grid grid-cols-2 bg-[#E6E4DD] p-0.5 rounded text-[11px]">
            <button
              onClick={() => setMode("ddq_queue")}
              className={`py-1 px-2 rounded-[3px] font-medium transition cursor-pointer ${
                mode === "ddq_queue"
                  ? "bg-white text-[#141413]"
                  : "text-[#66635B] hover:text-[#141413]"
              }`}
            >
              DDQ Queue {totalFlags > 0 ? `(${totalFlags})` : ""}
            </button>
            <button
              onClick={() => {
                setMode("copy_scanner");
                if (!scanResult) handleScanCopy();
              }}
              className={`py-1 px-2 rounded-[3px] font-medium transition cursor-pointer ${
                mode === "copy_scanner"
                  ? "bg-white text-[#141413]"
                  : "text-[#66635B] hover:text-[#141413]"
              }`}
            >
              Copy Scanner
            </button>
          </div>
        </div>

        {mode === "ddq_queue" ? (
          <div className="flex-1 overflow-y-auto divide-y divide-[#ECEAE4]">
            {workspace?.rows.map((row) => {
              const fc = row.compliance?.flag_count ?? 0;
              const isSelected = selectedRow?.row_id === row.row_id;
              return (
                <button
                  key={row.row_id}
                  onClick={() => setSelectedRowId(row.row_id)}
                  className={`w-full text-left px-4 py-3 transition cursor-pointer border-l-2 ${
                    isSelected
                      ? fc > 0
                        ? "bg-white border-l-[#991B1B]"
                        : "bg-white border-l-[#141413]"
                      : "bg-transparent border-l-transparent hover:bg-[#F3F2ED]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono font-semibold text-[#141413]">
                      {row.question_id}
                    </span>
                    {fc > 0 ? (
                      <span className="font-mono text-[10px] font-semibold text-[#991B1B]">
                        ● {fc} FLAG{fc > 1 ? "S" : ""}
                      </span>
                    ) : row.status === "needs_cfo" ? (
                      <span className="font-mono text-[10px] text-[#92400E]">
                        CFO
                      </span>
                    ) : (
                      <span className="font-mono text-[10px] text-[#166534]">
                        8/8 PASS
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-[12px] text-[#3B3A36] line-clamp-2 leading-snug">
                    {row.question}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="p-4 text-xs text-[#66635B] space-y-2 leading-relaxed">
            <div className="font-medium text-[#141413]">
              Ad-Hoc Marketing Copy Check
            </div>
            <p>
              Paste any draft pitchbook slide, investor letter paragraph, or
              outbound LP email to test against all 8 SEC Rule 206(4)-1
              provisions before release.
            </p>
          </div>
        )}
      </div>

      {/* Main Compliance Workbench */}
      {mode === "ddq_queue" ? (
        <div className="flex-1 min-w-0 flex overflow-hidden">
          {/* Center: Draft Text Preview with Inline Redlines */}
          <div className="w-1/2 border-r border-[#E6E4DD] bg-white overflow-y-auto p-7 space-y-5">
            {selectedRow ? (
              <>
                <div className="space-y-1 pb-4 border-b border-[#ECEAE4]">
                  <div className="flex items-center justify-between text-[11px] font-mono text-[#78746C]">
                    <span>
                      CALPERS DDQ · {selectedRow.question_id} ·{" "}
                      {selectedRow.category.toUpperCase()}
                    </span>
                    <span
                      className={
                        (selectedRow.compliance?.flag_count ?? 0) > 0
                          ? "text-[#991B1B] font-semibold"
                          : "text-[#166534] font-semibold"
                      }
                    >
                      {(selectedRow.compliance?.flag_count ?? 0) > 0
                        ? `${selectedRow.compliance?.flag_count} VIOLATIONS`
                        : "COMPLIANT"}
                    </span>
                  </div>
                  <h2 className="font-serif text-[19px] text-[#141413] leading-snug">
                    {selectedRow.question}
                  </h2>
                </div>

                <div className="space-y-2">
                  <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#8A877E]">
                    Current Draft Under Review
                  </div>
                  {selectedRow.answer ? (
                    <div className="rounded-md border border-[#E6E4DD] bg-[#FAF9F6] p-5 text-[13px] text-[#2D2C29] leading-[1.72] whitespace-pre-line">
                      {selectedRow.answer}
                    </div>
                  ) : (
                    <div className="rounded-md border border-[#E6DFC8] bg-[#FAF8F2] p-4 text-xs text-[#78350F]">
                      No draft text — question routed to CFO (David Chen).
                    </div>
                  )}
                </div>

                <div className="text-[11.5px] text-[#78746C]">
                  Provenance: {selectedRow.origin_note}
                </div>
              </>
            ) : (
              <div className="text-xs text-[#8A877E]">
                Loading CalPERS DDQ compliance queue...
              </div>
            )}
          </div>

          {/* Right: SEC Rule 206(4)-1 Redline & One-Click Fix Drawer */}
          <div className="w-1/2 min-h-0 overflow-hidden">
            <CompliancePanel
              selectedRow={selectedRow}
              complianceRun={Boolean(workspace?.compliance_run)}
              complianceSummary={workspace?.compliance_summary || null}
              runningCheck={runningCheck}
              applyingFixRowId={applyingFixRowId}
              onRunComplianceCheck={onRunComplianceCheck}
              onApplyFix={onApplyFix}
              onApplyAllFixes={onApplyAllFixes}
              onSelectRow={setSelectedRowId}
              flaggedRows={flaggedRows}
            />
          </div>
        </div>
      ) : (
        /* Live Ad-Hoc Marketing Copy Scanner */
        <div className="flex-1 min-w-0 flex overflow-hidden">
          <div className="w-1/2 border-r border-[#E6E4DD] bg-white p-7 space-y-4 overflow-y-auto">
            <div className="space-y-1">
              <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#8A877E]">
                Pre-Release Copy Check
              </div>
              <h2 className="font-serif text-[21px] text-[#141413]">
                Scan Any Pitchbook, Letter, or LP Email
              </h2>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57554F] mb-1">
                Material Title
              </label>
              <input
                type="text"
                value={scanTitle}
                onChange={(e) => setScanTitle(e.target.value)}
                className="w-full rounded border border-[#D8D5CE] px-3 py-2 text-xs text-[#141413] focus:outline-none focus:border-[#141413]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57554F] mb-1">
                Draft Text
              </label>
              <textarea
                rows={8}
                value={scanText}
                onChange={(e) => setScanText(e.target.value)}
                className="w-full rounded border border-[#D8D5CE] p-3.5 text-[13px] text-[#141413] leading-relaxed focus:outline-none focus:border-[#141413]"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleScanCopy}
                disabled={scanning}
                className="px-4 py-2 rounded-md bg-[#141413] hover:bg-[#2B2A27] text-[#FAF9F6] text-xs font-medium cursor-pointer"
              >
                {scanning ? "Auditing..." : "Run SEC Rule 206(4)-1 Scan"}
              </button>
              <button
                onClick={() => {
                  setScanText(DEFAULT_AD_HOC_COPY);
                  setScanResult(null);
                }}
                className="px-3 py-2 rounded-md border border-[#DFDCD4] text-xs text-[#57554F] hover:bg-[#F5F4F0] cursor-pointer"
              >
                Reset Trap Example
              </button>
            </div>
          </div>

          <div className="w-1/2 bg-[#FAF9F6] overflow-y-auto p-6 space-y-4">
            {scanResult ? (
              <>
                <div
                  className={`p-4 rounded-md border ${
                    scanResult.flag_count > 0
                      ? "bg-[#FDF6F6] border-[#E7C2C2]"
                      : "bg-[#F4F9F5] border-[#C6DFCB]"
                  }`}
                >
                  <div
                    className={`text-xs font-semibold ${
                      scanResult.flag_count > 0
                        ? "text-[#991B1B]"
                        : "text-[#166534]"
                    }`}
                  >
                    {scanResult.flag_count > 0
                      ? `${scanResult.flag_count} SEC Marketing Rule Violations Flagged`
                      : "8 / 8 SEC Rule 206(4)-1 Checks Passed"}
                  </div>
                </div>

                {scanResult.flags.map((flag) => (
                  <div
                    key={flag.flag_id}
                    className="bg-white border border-[#E7C2C2] border-l-2 border-l-[#B91C1C] rounded-md p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="font-semibold text-[#991B1B]">
                        {flag.citation}
                      </span>
                      <span className="uppercase text-[#991B1B]">
                        {flag.severity}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-[#141413]">
                      {flag.rule_name}
                    </div>
                    <div className="text-xs font-mono text-[#991B1B] line-through">
                      &ldquo;{flag.matched_text}&rdquo;
                    </div>
                    <p className="text-xs text-[#57554F]">{flag.explanation}</p>
                  </div>
                ))}

                {scanResult.proposed_fix && (
                  <div className="bg-white border border-[#C6DFCB] rounded-md p-4 space-y-3">
                    <div className="text-[11px] font-mono uppercase font-semibold text-[#166534]">
                      Compliant Replacement
                    </div>
                    <p className="text-xs text-[#3B3A36] whitespace-pre-line leading-relaxed">
                      {scanResult.proposed_fix.fixed_answer}
                    </p>
                    <button
                      onClick={handleApplyAdHocFix}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-md bg-[#141413] hover:bg-[#2B2A27] text-[#FAF9F6] text-xs font-medium cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Apply Compliant Copy &amp; Re-Scan
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="text-xs text-[#8A877E]">
                Click &ldquo;Run SEC Rule 206(4)-1 Scan&rdquo; to inspect findings.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
