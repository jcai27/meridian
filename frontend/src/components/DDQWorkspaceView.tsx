"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  FileSpreadsheet,
  Upload,
  X,
} from "lucide-react";
import {
  API_BASE,
  IS_STATIC_DEMO,
  getSampleDDQUrl,
  triggerStaticDDQExport,
} from "@/lib/api";
import type {
  Citation,
  DDQRow,
  DDQWorkspace,
  UserRole,
} from "@/lib/types";
import { SourceViewerPanel } from "./SourceViewerPanel";
import { MathTracePanel } from "./MathTracePanel";
import { CompliancePanel } from "./CompliancePanel";

export type InspectorTab = "source" | "math" | "compliance";

interface DDQWorkspaceViewProps {
  workspace: DDQWorkspace | null;
  role: UserRole;
  selectedRowId: string | null;
  activeCitation: Citation | null;
  inspectorTab: InspectorTab;
  loadingSample: boolean;
  uploadingFile: boolean;
  runningCheck: boolean;
  applyingFixRowId: string | null;
  onSelectRow: (row: DDQRow, preferredTab?: InspectorTab) => void;
  onSelectCitation: (row: DDQRow, citation: Citation) => void;
  onSetInspectorTab: (tab: InspectorTab) => void;
  onLoadSample: () => void;
  onUploadFile: (file: File) => void;
  onRunComplianceCheck: () => void;
  onApplyFix: (rowId: string) => void;
  onApplyAllFixes: () => void;
  onUpdateRow: (
    rowId: string,
    payload: {
      answer?: string;
      approved_by_cco?: boolean;
      mark_routed?: boolean;
    }
  ) => Promise<void>;
}

type FilterMode = "all" | "sql" | "flagged" | "cfo";

export function DDQWorkspaceView({
  workspace,
  role,
  selectedRowId,
  activeCitation,
  inspectorTab,
  loadingSample,
  uploadingFile,
  runningCheck,
  applyingFixRowId,
  onSelectRow,
  onSelectCitation,
  onSetInspectorTab,
  onLoadSample,
  onUploadFile,
  onRunComplianceCheck,
  onApplyFix,
  onApplyAllFixes,
  onUpdateRow,
}: DDQWorkspaceViewProps) {
  const [filter, setFilter] = useState<FilterMode>("all");
  const [dragOver, setDragOver] = useState(false);
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const flaggedRows = useMemo(
    () =>
      workspace?.rows.filter(
        (r) => r.compliance && r.compliance.flag_count > 0
      ) || [],
    [workspace]
  );

  const filteredRows = useMemo(() => {
    if (!workspace) return [];
    return workspace.rows.filter((r) => {
      if (filter === "sql") return Boolean(r.math_trace);
      if (filter === "flagged")
        return Boolean(r.compliance && r.compliance.flag_count > 0);
      if (filter === "cfo") return r.status === "needs_cfo";
      return true;
    });
  }, [workspace, filter]);

  const selectedRow = useMemo(() => {
    if (!workspace) return null;
    return (
      filteredRows.find((r) => r.row_id === selectedRowId) ||
      filteredRows[0] ||
      workspace.rows[0] ||
      null
    );
  }, [workspace, filteredRows, selectedRowId]);

  const currentIdx = selectedRow
    ? filteredRows.findIndex((r) => r.row_id === selectedRow.row_id)
    : -1;

  const jumpRelative = (delta: number) => {
    if (filteredRows.length === 0 || currentIdx < 0) return;
    const nextIdx = Math.min(
      Math.max(0, currentIdx + delta),
      filteredRows.length - 1
    );
    const target = filteredRows[nextIdx];
    if (!target) return;
    const isFlagged = (target.compliance?.flag_count ?? 0) > 0;
    const preferred: InspectorTab = isFlagged
      ? "compliance"
      : target.math_trace
      ? "math"
      : "source";
    setEditingRowId(null);
    onSelectRow(target, preferred);
  };

  const handleFilePick = (file?: File) => {
    if (!file) return;
    onUploadFile(file);
  };

  const renderRichAnswer = (row: DDQRow) => {
    const text = row.answer;
    if (!text) return null;

    const citByLabel = new Map<string, Citation>();
    row.citations.forEach((c) => citByLabel.set(c.label, c));

    const flaggedTerms =
      row.compliance?.flags
        .map((f) => f.matched_text)
        .filter(
          (t) =>
            t && t.length > 3 && text.toLowerCase().includes(t.toLowerCase())
        ) || [];

    const renderTextWithRedlines = (segment: string, keyPrefix: string) => {
      if (flaggedTerms.length === 0) {
        return <React.Fragment key={keyPrefix}>{segment}</React.Fragment>;
      }
      const escaped = flaggedTerms
        .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
        .join("|");
      const regex = new RegExp(`(${escaped})`, "gi");
      const parts = segment.split(regex);
      return parts.map((part, idx) => {
        const isHit = flaggedTerms.some(
          (t) => t.toLowerCase() === part.toLowerCase()
        );
        if (!isHit) {
          return (
            <React.Fragment key={`${keyPrefix}_${idx}`}>{part}</React.Fragment>
          );
        }
        return (
          <button
            key={`${keyPrefix}_${idx}`}
            type="button"
            onClick={() => onSelectRow(row, "compliance")}
            className="inline bg-[#FDF2F2] text-[#991B1B] font-medium px-1 rounded-[2px] border-b border-[#DC2626] line-through decoration-[#DC2626]/70 hover:bg-[#FEE2E2] transition cursor-pointer mx-0.5"
          >
            {part}
          </button>
        );
      });
    };

    const parts = text.split(/(\[[^\]]+\])/g);
    return (
      <div className="text-[13.5px] text-[#2D2C29] leading-[1.75] whitespace-pre-line">
        {parts.map((part, idx) => {
          const match = part.match(/^\[([^\]]+)\]$/);
          if (match) {
            const label = match[1];
            const cit =
              citByLabel.get(label) ||
              row.citations.find((c) =>
                c.label.toLowerCase().includes(label.toLowerCase())
              );
            if (cit) {
              const isActive =
                activeCitation?.id === cit.id &&
                (inspectorTab === "source" || inspectorTab === "math");
              return (
                <button
                  key={`cit_${idx}`}
                  type="button"
                  onClick={() => onSelectCitation(row, cit)}
                  className={`inline-flex items-center mx-0.5 px-1.5 py-[1px] rounded-[3px] text-[10.5px] font-mono align-baseline border transition cursor-pointer ${
                    isActive
                      ? "bg-[#141413] text-[#FAF9F6] border-[#141413]"
                      : cit.is_sql
                      ? "bg-[#F2F7F3] text-[#166534] border-[#C9DEC9] hover:bg-[#166534] hover:text-white"
                      : "bg-[#F3F2ED] text-[#3B3A36] border-[#DCD9D0] hover:bg-[#141413] hover:text-white"
                  }`}
                >
                  {cit.label}
                </button>
              );
            }
          }
          return renderTextWithRedlines(part, `seg_${idx}`);
        })}
      </div>
    );
  };

  // ------------------------------------------------------------------
  // Empty Intake Screen
  // ------------------------------------------------------------------
  if (!workspace) {
    return (
      <div className="flex-1 flex items-center justify-center bg-[#FAF9F6] p-8 overflow-y-auto">
        <div className="w-full max-w-xl space-y-6">
          <div className="space-y-1.5">
            <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#8A877E]">
              Meridian Capital Partners IV · DDQs &amp; RFPs
            </div>
            <h1 className="font-serif text-[26px] leading-tight text-[#141413]">
              Upload a DDQ or RFP
            </h1>
            <p className="text-[13px] text-[#66635B] leading-relaxed">
              Upload any institutional <code className="font-mono">.xlsx</code>{" "}
              or <code className="font-mono">.docx</code> DDQ or RFP. Meridian
              parses every question, cites strictly from approved files in your
              Document Database, verifies portfolio metrics from your track
              record, and flags missing items for the CFO.
            </p>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              handleFilePick(e.dataTransfer.files?.[0]);
            }}
            className={`rounded-lg border border-dashed p-10 text-center transition bg-white ${
              dragOver
                ? "border-[#141413] bg-[#F5F4F0]"
                : "border-[#D4D0C7] hover:border-[#9E9A90]"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.docx"
              className="hidden"
              onChange={(e) => handleFilePick(e.target.files?.[0])}
            />
            <FileSpreadsheet className="w-6 h-6 text-[#8A877E] mx-auto mb-3" />
            <p className="text-[13px] font-medium text-[#141413]">
              Drop a .xlsx or .docx questionnaire here
            </p>
            <p className="text-xs text-[#8A877E] mt-1">
              Parses multi-row headers, categories, and Word tables automatically
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <button
                onClick={onLoadSample}
                disabled={loadingSample}
                className="px-4 py-2 rounded-md bg-[#141413] hover:bg-[#2B2A27] text-[#FAF9F6] text-xs font-medium transition cursor-pointer"
              >
                {loadingSample
                  ? "Parsing & Drafting 12 Questions..."
                  : "Load CalPERS Sample DDQ (12 Questions)"}
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingFile}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-[#D8D5CE] bg-white hover:bg-[#F5F4F0] text-[#2D2C29] text-xs font-medium transition cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#66635B]" />
                {uploadingFile ? "Parsing..." : "Browse File"}
              </button>
            </div>

            <div className="mt-5 pt-4 border-t border-[#F1EFEA]">
              <a
                href={getSampleDDQUrl()}
                download="calpers_sample_ddq.xlsx"
                className="inline-flex items-center gap-1.5 text-[11.5px] text-[#57554F] hover:text-[#141413] underline underline-offset-4"
              >
                <Download className="w-3 h-3" />
                Download calpers_sample_ddq.xlsx
              </a>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ------------------------------------------------------------------
  // 3-Column Master-Detail DDQ Workspace (Zero Scrolling Walls of Text)
  // ------------------------------------------------------------------
  const totalFlags = workspace.compliance_summary?.total_flags ?? 0;
  const isSelectedFlagged = (selectedRow?.compliance?.flag_count ?? 0) > 0;
  const isEditing = selectedRow && editingRowId === selectedRow.row_id;

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-white">
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.docx"
        className="hidden"
        onChange={(e) => handleFilePick(e.target.files?.[0])}
      />

      {/* Top Questionnaire Bar */}
      <div className="px-6 py-3 border-b border-[#E6E4DD] bg-white flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[11px] font-mono text-[#78746C]">
            <span>{workspace.file_name}</span>
            <span>·</span>
            <span>{workspace.rows.length} questions</span>
            {workspace.compliance_run && (
              <>
                <span>·</span>
                <span
                  className={
                    totalFlags > 0
                      ? "text-[#991B1B] font-semibold"
                      : "text-[#166534] font-semibold"
                  }
                >
                  {totalFlags > 0
                    ? `${totalFlags} SEC FLAG${totalFlags > 1 ? "S" : ""}`
                    : "SEC 206(4)-1 CLEAN"}
                </span>
              </>
            )}
          </div>
          <h1 className="font-serif text-[17px] text-[#141413] truncate">
            {workspace.title}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#DFDCD4] bg-white hover:bg-[#F5F4F0] text-[#3B3A36] text-xs font-medium transition cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-[#78746C]" />
            Upload
          </button>
          {IS_STATIC_DEMO ? (
            <>
              <button
                onClick={() => triggerStaticDDQExport(workspace, "xlsx")}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#DFDCD4] bg-white hover:bg-[#F5F4F0] text-[#3B3A36] text-xs font-medium transition cursor-pointer"
              >
                <Download className="w-3 h-3 text-[#78746C]" />
                .xlsx
              </button>
              <button
                onClick={() => triggerStaticDDQExport(workspace, "docx")}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#DFDCD4] bg-white hover:bg-[#F5F4F0] text-[#3B3A36] text-xs font-medium transition cursor-pointer"
              >
                <Download className="w-3 h-3 text-[#78746C]" />
                .docx
              </button>
            </>
          ) : (
            <>
              <a
                href={`${API_BASE}/api/ddq/export/xlsx`}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#DFDCD4] bg-white hover:bg-[#F5F4F0] text-[#3B3A36] text-xs font-medium transition"
              >
                <Download className="w-3 h-3 text-[#78746C]" />
                .xlsx
              </a>
              <a
                href={`${API_BASE}/api/ddq/export/docx`}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#DFDCD4] bg-white hover:bg-[#F5F4F0] text-[#3B3A36] text-xs font-medium transition"
              >
                <Download className="w-3 h-3 text-[#78746C]" />
                .docx
              </a>
            </>
          )}

          <div className="w-px h-5 bg-[#E6E4DD] mx-0.5" />

          {!workspace.compliance_run ? (
            <button
              onClick={onRunComplianceCheck}
              disabled={runningCheck}
              className="px-3.5 py-1.5 rounded-md bg-[#141413] hover:bg-[#2B2A27] text-[#FAF9F6] text-xs font-medium transition cursor-pointer"
            >
              {runningCheck
                ? "Running SEC Check..."
                : "Run SEC Marketing Rule Check"}
            </button>
          ) : totalFlags > 0 ? (
            <button
              onClick={onApplyAllFixes}
              disabled={applyingFixRowId === "all"}
              className="px-3.5 py-1.5 rounded-md bg-[#991B1B] hover:bg-[#7F1D1D] text-white text-xs font-medium transition cursor-pointer"
            >
              {applyingFixRowId === "all"
                ? "Applying..."
                : `Apply All SEC Fixes (${flaggedRows.length})`}
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#C6DFCB] bg-[#F4F9F5] text-[#166534] text-xs font-medium">
              <Check className="w-3.5 h-3.5" />
              SEC Pre-Flight Passed
            </span>
          )}
        </div>
      </div>

      {/* 3-Column Master-Detail Body */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Column 1: Compact Question Index (All 12 Visible at a Glance) */}
        <div className="w-[260px] shrink-0 border-r border-[#E6E4DD] bg-[#FAF9F6] flex flex-col min-h-0">
          <div className="px-3 py-2 border-b border-[#E6E4DD] flex items-center gap-1 text-[11px]">
            {(
              [
                ["all", `All (${workspace.rows.length})`],
                ["sql", "Perf"],
                ["flagged", `SEC${flaggedRows.length ? ` (${flaggedRows.length})` : ""}`],
                ["cfo", "CFO"],
              ] as [FilterMode, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setFilter(id)}
                className={`px-2 py-1 rounded font-medium transition cursor-pointer ${
                  filter === id
                    ? "bg-[#141413] text-[#FAF9F6]"
                    : "text-[#66635B] hover:bg-[#ECEAE4]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#ECEAE4]">
            {filteredRows.map((row) => {
              const active = selectedRow?.row_id === row.row_id;
              const fc = row.compliance?.flag_count ?? 0;
              return (
                <button
                  key={row.row_id}
                  onClick={() => {
                    const preferred: InspectorTab =
                      fc > 0
                        ? "compliance"
                        : row.math_trace
                        ? "math"
                        : "source";
                    setEditingRowId(null);
                    onSelectRow(row, preferred);
                  }}
                  className={`w-full text-left px-3.5 py-2.5 transition cursor-pointer border-l-2 ${
                    active
                      ? fc > 0
                        ? "bg-white border-l-[#991B1B]"
                        : "bg-white border-l-[#141413]"
                      : "bg-transparent border-l-transparent hover:bg-[#F2F0EB]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono">
                    <span className="font-semibold text-[#141413]">
                      {row.question_id}
                    </span>
                    {fc > 0 ? (
                      <span className="text-[#991B1B] font-semibold">
                        ● SEC ({fc})
                      </span>
                    ) : row.status === "needs_cfo" ? (
                      <span className="text-[#92400E] font-medium">
                        ● {row.routing?.routed ? "ROUTED" : "CFO"}
                      </span>
                    ) : row.math_trace ? (
                      <span className="text-[#166534] font-medium">● PERF</span>
                    ) : row.historical_conflict ? (
                      <span className="text-[#92400E] font-medium">
                        ● DRIFT
                      </span>
                    ) : row.approved_by_cco ? (
                      <span className="text-[#141413] font-semibold">✓ CCO</span>
                    ) : (
                      <span className="text-[#8A877E]">CITED</span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[12px] text-[#3B3A36] truncate">
                    {row.category}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Column 2: Focused Single-Question Editor & Review Pane */}
        <div className="flex-1 min-w-0 flex flex-col min-h-0 bg-white">
          {selectedRow && (
            <>
              {/* Question Navigation Bar */}
              <div className="px-6 py-2.5 border-b border-[#ECEAE4] bg-[#FAF9F6] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 text-[11px] font-mono text-[#78746C]">
                  <span className="font-semibold text-[#141413]">
                    {selectedRow.question_id}
                  </span>
                  <span>·</span>
                  <span>{selectedRow.category}</span>
                  <span>·</span>
                  <span>
                    {currentIdx + 1} of {filteredRows.length}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => jumpRelative(-1)}
                    disabled={currentIdx <= 0}
                    className="inline-flex items-center gap-0.5 px-2 py-1 rounded border border-[#DFDCD4] bg-white text-[11px] text-[#3B3A36] disabled:opacity-40 hover:bg-[#F5F4F0] cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    Prev
                  </button>
                  <button
                    onClick={() => jumpRelative(1)}
                    disabled={currentIdx >= filteredRows.length - 1}
                    className="inline-flex items-center gap-0.5 px-2 py-1 rounded border border-[#DFDCD4] bg-white text-[11px] text-[#3B3A36] disabled:opacity-40 hover:bg-[#F5F4F0] cursor-pointer"
                  >
                    Next
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Focused Question & Draft Content */}
              <div className="flex-1 overflow-y-auto p-7 space-y-5">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[11px] font-mono">
                      {isSelectedFlagged ? (
                        <span className="text-[#991B1B] font-semibold">
                          ● SEC FLAGGED ({selectedRow.compliance?.flag_count})
                        </span>
                      ) : selectedRow.math_trace ? (
                        <span className="text-[#166534] font-semibold">
                          ● VERIFIED PERFORMANCE
                        </span>
                      ) : selectedRow.status === "needs_cfo" ? (
                        <span className="text-[#92400E] font-semibold">
                          ● UNANSWERED — CFO ESCALATION
                        </span>
                      ) : (
                        <span className="text-[#166534] font-medium">
                          ● CITED FROM APPROVED DATABASE
                        </span>
                      )}
                      {selectedRow.approved_by_cco && (
                        <span className="bg-[#EAE8E1] text-[#141413] px-1.5 py-0.5 rounded font-semibold">
                          ✓ CCO SIGNED OFF
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {selectedRow.status !== "needs_cfo" && !isEditing && (
                        <button
                          onClick={() => {
                            setEditingRowId(selectedRow.row_id);
                            setEditDraft(selectedRow.answer);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#DFDCD4] text-[11px] text-[#3B3A36] hover:bg-[#F5F4F0] cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          Edit
                        </button>
                      )}
                      {role === "Compliance Officer" &&
                        !isSelectedFlagged &&
                        selectedRow.status !== "needs_cfo" && (
                          <button
                            onClick={() =>
                              onUpdateRow(selectedRow.row_id, {
                                approved_by_cco: !selectedRow.approved_by_cco,
                              })
                            }
                            className={`px-2.5 py-1 rounded text-[11px] font-medium border transition cursor-pointer ${
                              selectedRow.approved_by_cco
                                ? "border-[#DFDCD4] text-[#57554F] bg-white hover:bg-[#F5F4F0]"
                                : "border-[#141413] bg-[#141413] text-white hover:bg-[#2B2A27]"
                            }`}
                          >
                            {selectedRow.approved_by_cco
                              ? "Revoke Sign-Off"
                              : "CCO Sign Off"}
                          </button>
                        )}
                    </div>
                  </div>

                  <h2 className="font-serif text-[20px] text-[#141413] leading-snug">
                    {selectedRow.question}
                  </h2>
                </div>

                {/* Historical Conflict Callout (Q-09) */}
                {selectedRow.historical_conflict && (
                  <div className="pl-3.5 py-1 border-l-2 border-[#C27803] text-[12px] text-[#66635B] space-y-1">
                    <div className="font-semibold text-[#78350F]">
                      Conflict Detected vs.{" "}
                      {selectedRow.historical_conflict.prior_submission}
                    </div>
                    <div>
                      <span className="font-medium text-[#141413]">Q2:</span>{" "}
                      {selectedRow.historical_conflict.prior_statement}
                    </div>
                    <div>
                      <span className="font-medium text-[#141413]">Q3:</span>{" "}
                      {selectedRow.historical_conflict.current_statement}
                    </div>
                  </div>
                )}

                {/* Answer / CFO Escalation / Editor */}
                {selectedRow.status === "needs_cfo" && selectedRow.routing ? (
                  <div className="rounded-md bg-[#FAF8F2] border border-[#E6DFC8] p-5 space-y-3">
                    <div className="text-[13px] font-semibold text-[#78350F]">
                      Not Found in Approved Database — Needs CFO Input
                    </div>
                    <p className="text-[12.5px] text-[#57554F] leading-relaxed">
                      {selectedRow.routing.reason}
                    </p>
                    <div className="text-[11.5px] text-[#78746C]">
                      Files searched:{" "}
                      {selectedRow.routing.searched_docs.join(" · ")}
                    </div>
                    <div className="pt-3 border-t border-[#EAE4D1] flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs text-[#57554F]">
                        Owner:{" "}
                        <strong className="text-[#141413]">
                          {selectedRow.routing.target_name}
                        </strong>{" "}
                        ({selectedRow.routing.target_role})
                      </span>
                      {selectedRow.routing.routed ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#166534]">
                          <Check className="w-4 h-4" />
                          Routed to {selectedRow.routing.target_name} (
                          {selectedRow.routing.routed_at})
                        </span>
                      ) : (
                        <button
                          onClick={() =>
                            onUpdateRow(selectedRow.row_id, {
                              mark_routed: true,
                            })
                          }
                          className="px-3.5 py-2 rounded-md bg-[#141413] hover:bg-[#2B2A27] text-[#FAF9F6] text-xs font-medium cursor-pointer"
                        >
                          Route to CFO ({selectedRow.routing.target_name})
                        </button>
                      )}
                    </div>
                  </div>
                ) : isEditing ? (
                  <div className="space-y-3">
                    <textarea
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      rows={8}
                      className="w-full rounded-md border border-[#141413] bg-white p-4 text-[13px] text-[#141413] leading-relaxed focus:outline-none"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => setEditingRowId(null)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-[#DFDCD4] text-xs text-[#57554F] hover:bg-[#F5F4F0] cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                        Cancel
                      </button>
                      <button
                        onClick={async () => {
                          await onUpdateRow(selectedRow.row_id, {
                            answer: editDraft,
                          });
                          setEditingRowId(null);
                        }}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-md bg-[#141413] text-[#FAF9F6] text-xs font-medium hover:bg-[#2B2A27] cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        Save &amp; Re-Audit
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="rounded-md border border-[#E6E4DD] bg-white p-5">
                      {renderRichAnswer(selectedRow)}
                    </div>

                    {selectedRow.math_trace && (
                      <div className="grid grid-cols-3 border border-[#E6E4DD] rounded-md bg-[#FAF9F6] divide-x divide-[#E6E4DD] tabular-nums">
                        <div className="px-4 py-3">
                          <div className="text-[10px] uppercase tracking-[0.05em] text-[#8A877E]">
                            Realized Net IRR
                          </div>
                          <div className="mt-0.5 text-[18px] font-semibold text-[#166534]">
                            {selectedRow.math_trace.metrics.weighted_net_irr.toFixed(
                              1
                            )}
                            %
                          </div>
                        </div>
                        <div className="px-4 py-3">
                          <div className="text-[10px] uppercase tracking-[0.05em] text-[#8A877E]">
                            Realized MOIC
                          </div>
                          <div className="mt-0.5 text-[18px] font-semibold text-[#141413]">
                            {selectedRow.math_trace.metrics.realized_moic.toFixed(
                              2
                            )}
                            x
                          </div>
                        </div>
                        <div className="px-4 py-3">
                          <div className="text-[10px] uppercase tracking-[0.05em] text-[#8A877E]">
                            Gross IRR · Deals
                          </div>
                          <div className="mt-0.5 text-[18px] font-semibold text-[#3B3A36]">
                            {selectedRow.math_trace.metrics.weighted_gross_irr.toFixed(
                              1
                            )}
                            %{" "}
                            <span className="text-xs font-normal text-[#8A877E]">
                              ({selectedRow.math_trace.metrics.deal_count})
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="pt-3 border-t border-[#F1EFEA] text-[11.5px] text-[#8A877E]">
                  {selectedRow.origin_note}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Column 3: Auto-Context Evidence Drawer */}
        <div className="hidden lg:flex w-[39%] shrink-0 flex-col min-h-0 border-l border-[#E6E4DD] bg-[#FAF9F6]">
          <div className="px-5 border-b border-[#E6E4DD] bg-[#FAF9F6] flex items-center gap-6 shrink-0">
            {[
              { id: "source", label: "Source" },
              { id: "math", label: "Deal Breakdown" },
              {
                id: "compliance",
                label: "SEC Audit",
                badge:
                  workspace.compliance_run && totalFlags > 0
                    ? totalFlags
                    : null,
              },
            ].map((t) => {
              const active = inspectorTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => onSetInspectorTab(t.id as InspectorTab)}
                  className={`py-3 text-xs border-b-2 transition cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? "border-[#141413] text-[#141413] font-medium"
                      : "border-transparent text-[#78746C] hover:text-[#141413]"
                  }`}
                >
                  <span>{t.label}</span>
                  {t.badge && (
                    <span className="font-mono text-[10px] font-semibold px-1.5 py-0.2 rounded bg-[#991B1B] text-white">
                      {t.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex-1 min-h-0 overflow-hidden">
            {inspectorTab === "source" && (
              <SourceViewerPanel
                citation={
                  activeCitation ||
                  selectedRow?.citations.find((c) => !c.is_sql) ||
                  null
                }
              />
            )}
            {inspectorTab === "math" && (
              <MathTracePanel
                trace={
                  selectedRow?.math_trace ||
                  workspace.rows.find((r) => Boolean(r.math_trace))
                    ?.math_trace ||
                  null
                }
              />
            )}
            {inspectorTab === "compliance" && (
              <CompliancePanel
                selectedRow={selectedRow}
                complianceRun={workspace.compliance_run}
                complianceSummary={workspace.compliance_summary}
                runningCheck={runningCheck}
                applyingFixRowId={applyingFixRowId}
                onRunComplianceCheck={onRunComplianceCheck}
                onApplyFix={onApplyFix}
                onApplyAllFixes={onApplyAllFixes}
                onSelectRow={(rowId) => {
                  const target = workspace.rows.find(
                    (r) => r.row_id === rowId
                  );
                  if (target) onSelectRow(target, "compliance");
                }}
                flaggedRows={flaggedRows}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
