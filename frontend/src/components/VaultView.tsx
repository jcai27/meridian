"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpDown,
  ArrowUpRight,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderLock,
  Lock,
  Search,
  Upload,
} from "lucide-react";
import { api, getFileDownloadUrl } from "@/lib/api";
import type {
  UserRole,
  VaultDocDetail,
  VaultDocSummary,
  VaultResponse,
} from "@/lib/types";

interface VaultViewProps {
  vault: VaultResponse | null;
  role: UserRole;
  onVaultUpdated: (v: VaultResponse) => void;
  onProceedToDDQ: () => void;
}

interface FolderDef {
  id: string;
  name: string;
  source: string;
  restricted?: boolean;
  match: (doc: VaultDocSummary) => boolean;
}

const FOLDERS: FolderDef[] = [
  {
    id: "fund_iv",
    name: "Fund IV — Terms & Reporting",
    source: "SharePoint · Synced",
    match: (d) =>
      d.entity_scope === "Fund IV" && d.approval_status === "Approved",
  },
  {
    id: "firm_wide",
    name: "Firm-Wide — Policies & Audits",
    source: "SharePoint · Synced",
    match: (d) => d.entity_scope === "Firm-Wide",
  },
  {
    id: "portfolio_data",
    name: "Portfolio Data — Track Record",
    source: "S&P iLEVEL · Synced",
    match: (d) =>
      d.entity_scope === "Deals (Fund IV)" || d.doc_type === "csv",
  },
  {
    id: "drafts",
    name: "Drafts & Superseded Archive",
    source: "Excluded from External Use",
    restricted: true,
    match: (d) => d.approval_status !== "Approved",
  },
];

type QuickFilter = "all" | "pdf" | "csv" | "approved" | "draft";
type SortField = "name" | "updated";

function formatBytes(bytes?: number) {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function VaultView({
  vault,
  role,
  onVaultUpdated,
  onProceedToDDQ,
}: VaultViewProps) {
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("all");
  const [sortBy, setSortBy] = useState<SortField>("updated");
  const [sortAsc, setSortAsc] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDocId, setSelectedDocId] = useState<string>("doc_ppm_terms");
  const [docDetail, setDocDetail] = useState<VaultDocDetail | null>(null);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!selectedDocId) return;
    let active = true;
    setLoadingDoc(true);
    api
      .getVaultDoc(selectedDocId)
      .then((d) => {
        if (active) setDocDetail(d);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingDoc(false);
      });
    return () => {
      active = false;
    };
  }, [selectedDocId, vault]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const handleToggleStatus = async (doc: VaultDocSummary) => {
    if (role !== "Compliance Officer") {
      showToast(
        "Maker-checker lock: switch to CCO role to approve or quarantine files."
      );
      return;
    }
    const nextStatus = doc.approval_status === "Approved" ? "Draft" : "Approved";
    setTogglingId(doc.doc_id);
    try {
      const res = await api.toggleVaultStatus(doc.doc_id, nextStatus);
      onVaultUpdated(res.vault);
      showToast(
        nextStatus === "Approved"
          ? `${doc.file_name} moved to Approved.`
          : `${doc.file_name} moved to Drafts (excluded from external use).`
      );
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Failed to update status");
    } finally {
      setTogglingId(null);
    }
  };

  const handleUploadSource = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const defaultStatus = role === "Compliance Officer" ? "Approved" : "Draft";
      const res = await api.uploadVaultDoc(
        file,
        file.name.replace(/\.[^/.]+$/, ""),
        "Uploaded Source",
        defaultStatus
      );
      onVaultUpdated(res.vault);
      showToast(`Uploaded ${file.name} (${defaultStatus}).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const toggleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortBy(field);
      setSortAsc(field === "name");
    }
  };

  const activeFolder = useMemo(
    () => FOLDERS.find((f) => f.id === activeFolderId) || null,
    [activeFolderId]
  );

  const visibleFiles = useMemo(() => {
    if (!vault) return [];
    const q = searchQuery.trim().toLowerCase();
    const list = vault.documents.filter((doc) => {
      if (activeFolder && !activeFolder.match(doc)) return false;
      if (quickFilter === "pdf" && doc.doc_type !== "pdf") return false;
      if (quickFilter === "csv" && doc.doc_type !== "csv") return false;
      if (quickFilter === "approved" && doc.approval_status !== "Approved")
        return false;
      if (quickFilter === "draft" && doc.approval_status === "Approved")
        return false;
      if (!q) return true;
      return (
        doc.file_name.toLowerCase().includes(q) ||
        doc.title.toLowerCase().includes(q) ||
        (doc.source_system || "").toLowerCase().includes(q) ||
        (doc.entity_scope || "").toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      const av =
        sortBy === "name"
          ? a.file_name.toLowerCase()
          : a.approved_at || "0000-00-00";
      const bv =
        sortBy === "name"
          ? b.file_name.toLowerCase()
          : b.approved_at || "0000-00-00";
      return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
    });
  }, [vault, activeFolder, quickFilter, searchQuery, sortBy, sortAsc]);

  if (!vault) {
    return (
      <div className="flex-1 flex items-center justify-center text-xs text-[#8A877E]">
        Loading document database...
      </div>
    );
  }

  const totalPages = vault.documents.reduce(
    (acc, d) => acc + (d.doc_type === "pdf" ? d.page_count : 0),
    0
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden bg-white">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#141413] text-[#FAF9F6] text-xs px-4 py-2.5 rounded-md shadow-lg border border-[#2F2E2B] max-w-md">
          {toast}
        </div>
      )}

      {/* Left Pane: Rich, Lean Google Drive–Style File Directory */}
      <div className="w-full lg:w-[57%] flex flex-col min-h-0 border-r border-[#E6E4DD] bg-white">
        {/* Top Directory Bar: Breadcrumb + Upload + DDQ CTA */}
        <div className="px-6 py-3.5 border-b border-[#ECEAE4] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              onClick={() => {
                setActiveFolderId(null);
                setQuickFilter("all");
              }}
              className={`font-serif text-[19px] transition cursor-pointer ${
                activeFolder
                  ? "text-[#78746C] hover:text-[#141413]"
                  : "text-[#141413]"
              }`}
            >
              Document Database
            </button>
            {activeFolder && (
              <>
                <ChevronRight className="w-4 h-4 text-[#B7B3A9] shrink-0" />
                <span className="font-medium text-[14px] text-[#141413] truncate">
                  {activeFolder.name}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.csv,.txt"
              className="hidden"
              onChange={handleUploadSource}
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-[#DFDCD4] bg-white text-[#2D2C29] hover:bg-[#F5F4F0] transition cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#78746C]" />
              {uploading ? "Uploading..." : "Upload File"}
            </button>
            <button
              onClick={onProceedToDDQ}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-[#141413] text-[#FAF9F6] hover:bg-[#2B2A27] transition cursor-pointer"
            >
              DDQs &amp; RFPs
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Search + Segmented Quick Filter Strip */}
        <div className="px-6 py-3 border-b border-[#DCD8CF] bg-[#F5F4EF] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-[#66635B] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search files, sources, or scope..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#D4D0C7] bg-white text-xs font-medium text-[#141413] placeholder:text-[#8A877E] focus:outline-none focus:border-[#141413]"
            />
          </div>

          <div className="flex items-center gap-1 bg-[#EAE7DF] p-1 rounded-lg border border-[#DCD8CF] text-[11px]">
            {(
              [
                ["all", "All"],
                ["approved", `Approved (${vault.approved_count})`],
                ["draft", `Drafts (${vault.draft_count})`],
                ["pdf", "PDFs"],
                ["csv", "Data Tables"],
              ] as [QuickFilter, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setQuickFilter(id)}
                className={`px-2.5 py-1 rounded-md transition cursor-pointer whitespace-nowrap ${
                  quickFilter === id
                    ? "bg-white text-[#141413] font-semibold shadow-sm"
                    : "text-[#57554F] font-medium hover:text-[#141413]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Directory Body */}
        <div className="flex-1 overflow-y-auto">
          {/* Folders Grid (Visible at Root) */}
          {!activeFolder && !searchQuery.trim() && quickFilter === "all" && (
            <div className="px-6 pt-4 pb-3.5 border-b border-[#EFECE6] bg-[#FCFCFA]">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-mono uppercase tracking-[0.06em] text-[#8A877E]">
                  Folders · Meridian Capital IV
                </span>
                <span className="text-[10.5px] font-mono text-[#8A877E]">
                  Synced via SharePoint &amp; S&amp;P iLEVEL
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {FOLDERS.map((folder) => {
                  const count = vault.documents.filter(folder.match).length;
                  return (
                    <button
                      key={folder.id}
                      onClick={() => setActiveFolderId(folder.id)}
                      className="group flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-md border border-[#E6E4DD] bg-white hover:bg-[#F5F4F0] hover:border-[#CFCBC2] shadow-[0_1px_2px_rgba(20,20,19,0.03)] transition text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-8 h-8 rounded flex items-center justify-center shrink-0 border ${
                            folder.restricted
                              ? "bg-[#FAF6EC] border-[#E6DFC8] text-[#92400E]"
                              : "bg-[#F5F4F0] border-[#E6E4DD] text-[#3B3A36] group-hover:bg-white"
                          }`}
                        >
                          {folder.restricted ? (
                            <FolderLock className="w-4 h-4" />
                          ) : (
                            <Folder className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-medium text-[#141413] truncate">
                            {folder.name}
                          </div>
                          <div className="text-[10.5px] text-[#8A877E] truncate">
                            {folder.source}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono text-[11px] font-medium text-[#57554F] bg-[#F5F4F0] px-2 py-0.5 rounded shrink-0 tabular-nums">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Lean Single-Line Google Drive File Table */}
          <div className="px-6 pt-3 pb-1.5 flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-[0.06em] text-[#8A877E]">
              {activeFolder ? `Files in ${activeFolder.name}` : "All Files"} (
              {visibleFiles.length})
            </span>
            {activeFolder && (
              <button
                onClick={() => setActiveFolderId(null)}
                className="text-[11px] text-[#57554F] hover:text-[#141413] underline underline-offset-2 cursor-pointer"
              >
                All folders
              </button>
            )}
          </div>

          <table className="w-full table-fixed text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-[#F3F2EC] border-y border-[#DCD8CF] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#57554F]">
              <tr>
                <th className="py-2.5 pl-5 pr-2 w-[38%]">
                  <button
                    onClick={() => toggleSort("name")}
                    className="inline-flex items-center gap-1 hover:text-[#141413] cursor-pointer"
                  >
                    Name
                    <ArrowUpDown className="w-2.5 h-2.5" />
                  </button>
                </th>
                <th className="py-2.5 px-1.5 w-[15%]">Source</th>
                <th className="py-2.5 px-1.5 hidden sm:table-cell w-[7%] text-center">
                  Owner
                </th>
                <th className="py-2.5 px-1.5 hidden sm:table-cell w-[13%]">
                  <button
                    onClick={() => toggleSort("updated")}
                    className="inline-flex items-center gap-1 hover:text-[#141413] cursor-pointer"
                  >
                    Updated
                    <ArrowUpDown className="w-2.5 h-2.5" />
                  </button>
                </th>
                <th className="py-2 px-1.5 font-medium w-[12%]">Status</th>
                <th className="py-2 pl-1 pr-5 font-medium text-right w-[15%]" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1EFEA] text-[12.5px]">
              {visibleFiles.map((doc) => {
                const isApproved = doc.approval_status === "Approved";
                const isSelected = selectedDocId === doc.doc_id;
                return (
                  <tr
                    key={doc.doc_id}
                    onClick={() => setSelectedDocId(doc.doc_id)}
                    className={`group transition cursor-pointer ${
                      isSelected
                        ? "bg-[#F2F0EB]"
                        : "bg-white hover:bg-[#FAF9F6]"
                    }`}
                  >
                    <td
                      className={`py-2.5 pl-5 pr-2 border-l-2 ${
                        isSelected
                          ? "border-l-[#141413]"
                          : "border-l-transparent"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-6 h-6 rounded flex items-center justify-center shrink-0 ${
                            doc.doc_type === "csv"
                              ? "bg-[#EEF6F0] text-[#166534]"
                              : isApproved
                              ? "bg-[#FBF3F2] text-[#991B1B]"
                              : "bg-[#FAF6EC] text-[#92400E]"
                          }`}
                        >
                          {doc.doc_type === "csv" ? (
                            <FileSpreadsheet className="w-3.5 h-3.5" />
                          ) : (
                            <FileText className="w-3.5 h-3.5" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div
                            className="font-medium text-[#141413] truncate leading-tight"
                            title={doc.title}
                          >
                            {doc.file_name}
                          </div>
                          <div className="text-[10.5px] text-[#8A877E] truncate">
                            {doc.short_label} · {formatBytes(doc.file_size_bytes)}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-2.5 px-1.5 text-[11px] text-[#66635B] truncate">
                      {doc.source_system || "Local"}
                    </td>

                    <td className="py-2.5 px-1.5 hidden sm:table-cell text-center">
                      <span
                        className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#EFECE6] border border-[#E2DFD7] font-mono text-[10px] font-semibold text-[#3B3A36]"
                        title={doc.approved_by || "Unapproved Draft"}
                      >
                        {doc.owner_initials || "SJ"}
                      </span>
                    </td>

                    <td className="py-2.5 px-1.5 font-mono text-[10.5px] text-[#8A877E] hidden sm:table-cell truncate tabular-nums">
                      {doc.approved_at || "Draft"}
                    </td>

                    <td className="py-2.5 px-1.5 whitespace-nowrap">
                      {isApproved ? (
                        <span className="inline-flex items-center gap-1.5 text-[11px] text-[#166534] font-medium">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#15803D]" />
                          Approved
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#92400E] font-medium">
                          <Lock className="w-3 h-3" />
                          Draft
                        </span>
                      )}
                    </td>

                    <td
                      className="py-2.5 pl-1 pr-5 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center justify-end gap-1">
                        <a
                          href={getFileDownloadUrl(doc.doc_id, doc.file_name)}
                          download={doc.file_name}
                          className="p-1 rounded text-[#8A877E] hover:text-[#141413] hover:bg-[#E6E4DD] transition"
                          title={`Download ${doc.file_name}`}
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>
                        <button
                          onClick={() => handleToggleStatus(doc)}
                          disabled={togglingId === doc.doc_id}
                          className={`px-2 py-0.5 rounded text-[10.5px] font-medium border transition cursor-pointer ${
                            role === "Compliance Officer"
                              ? isApproved
                                ? "border-[#DFDCD4] text-[#57554F] bg-white hover:border-[#9E9A90] hover:text-[#141413]"
                                : "border-[#141413] bg-[#141413] text-white hover:bg-[#2B2A27]"
                              : "border-[#ECEAE4] text-[#A8A49B] bg-[#FAF9F6]"
                          }`}
                        >
                          {togglingId === doc.doc_id
                            ? "..."
                            : isApproved
                            ? "Draft"
                            : "Approve"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {visibleFiles.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="py-10 text-center text-xs text-[#8A877E]"
                  >
                    No files match this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Bottom Sync & Governance Status Footer */}
        <div className="px-6 py-2.5 border-t border-[#E6E4DD] bg-[#FAF9F6] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#78746C] shrink-0 tabular-nums">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-[#166534] font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-[#15803D]" />
              Synced
            </span>
            <span>·</span>
            <span>
              {vault.approved_count} Approved ({totalPages} pages · 18 deals)
            </span>
          </div>
          <div>{vault.draft_count} Excluded Drafts</div>
        </div>
      </div>

      {/* Right Pane: Paper-Sheet Document Preview & Provenance Drawer */}
      <div className="w-full lg:w-[43%] flex flex-col min-h-0 bg-[#FAF9F6]">
        {loadingDoc || !docDetail ? (
          <div className="flex-1 flex items-center justify-center text-xs text-[#8A877E]">
            Select a file to preview...
          </div>
        ) : (
          <>
            <div className="px-6 py-4 bg-[#FAF9F6] border-b border-[#E6E4DD] space-y-1.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-mono text-[#78746C]">
                    <span>{docDetail.entity_scope || "Fund IV"}</span>
                    <span>·</span>
                    <span>{docDetail.source_system || "Local"}</span>
                    <span>·</span>
                    <span
                      className={
                        docDetail.approval_status === "Approved"
                          ? "text-[#166534] font-medium"
                          : "text-[#92400E] font-medium"
                      }
                    >
                      {docDetail.approval_status === "Approved"
                        ? "APPROVED"
                        : "DRAFT (EXCLUDED)"}
                    </span>
                  </div>
                  <h2 className="mt-0.5 font-serif text-[17px] text-[#141413] truncate">
                    {docDetail.title}
                  </h2>
                </div>
                <a
                  href={getFileDownloadUrl(docDetail.doc_id, docDetail.file_name)}
                  download={docDetail.file_name}
                  className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-medium border border-[#D8D5CE] bg-white text-[#2D2C29] hover:bg-[#F5F4F0] transition"
                >
                  <Download className="w-3 h-3" />
                  {docDetail.doc_type.toUpperCase()}
                </a>
              </div>
              <p className="text-[12px] text-[#66635B] leading-relaxed">
                {docDetail.description}
              </p>
              {docDetail.approved_by && (
                <div className="text-[11px] text-[#78746C]">
                  Signed off by{" "}
                  <span className="text-[#2D2C29] font-medium">
                    {docDetail.approved_by}
                  </span>{" "}
                  · {docDetail.approved_at} ·{" "}
                  <span className="font-mono text-[10.5px]">
                    {docDetail.doc_code}
                  </span>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {docDetail.doc_type === "csv" ? (
                <div className="bg-white border border-[#E6E4DD] rounded-md overflow-hidden shadow-[0_1px_2px_rgba(20,20,19,0.03)]">
                  <div className="px-4 py-2 border-b border-[#ECEAE4] bg-[#FAF9F6] flex items-center justify-between text-[11px] text-[#57554F]">
                    <span className="font-medium text-[#141413]">
                      Fund IV Portfolio Schedule
                    </span>
                    <span className="font-mono text-[#8A877E]">
                      {docDetail.csv_rows.length} deals
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-[10.5px] text-left border-collapse tabular-nums">
                      <thead className="bg-white text-[#8A877E] border-b border-[#E6E4DD] text-[9.5px] uppercase tracking-[0.03em]">
                        <tr>
                          <th className="py-2 pl-3 pr-1 font-medium">Deal</th>
                          <th className="py-2 px-1 font-medium">Sector</th>
                          <th className="py-2 px-1 font-medium">Geo</th>
                          <th className="py-2 px-1 font-medium text-right">
                            EV
                          </th>
                          <th className="py-2 px-1 font-medium">Status</th>
                          <th className="py-2 px-1 font-medium text-right">
                            Inv.
                          </th>
                          <th className="py-2 px-1 font-medium text-right">
                            Net IRR
                          </th>
                          <th className="py-2 pl-1 pr-3 font-medium text-right">
                            MOIC
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1EFEA]">
                        {docDetail.csv_rows.map((row, idx) => (
                          <tr key={idx} className="hover:bg-[#FAF9F6]">
                            <td className="py-2 pl-3 pr-1 font-medium text-[#141413]">
                              {row["Deal Name"]}
                            </td>
                            <td className="py-2 px-1 text-[#57554F]">
                              {row["Sector"]}
                            </td>
                            <td className="py-2 px-1 text-[#57554F]">
                              {row["Geography"] === "North America"
                                ? "N.A."
                                : row["Geography"]}
                            </td>
                            <td className="py-2 px-1 text-right text-[#57554F] whitespace-nowrap">
                              ${Number(row["Enterprise Value ($M)"]).toFixed(0)}M
                            </td>
                            <td className="py-2 px-1 text-[#57554F]">
                              <span className="inline-flex items-center gap-1">
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    row["Status"] === "Realized"
                                      ? "bg-[#15803D]"
                                      : "bg-[#B7B3A9]"
                                  }`}
                                />
                                {row["Status"] === "Realized" ? "Real." : "Active"}
                              </span>
                            </td>
                            <td className="py-2 px-1 text-right text-[#57554F] whitespace-nowrap">
                              ${Number(row["Invested Capital ($M)"]).toFixed(1)}M
                            </td>
                            <td className="py-2 px-1 text-right font-medium text-[#141413] whitespace-nowrap">
                              {Number(row["Net IRR (%)"]).toFixed(1)}%
                            </td>
                            <td className="py-2 pl-1 pr-3 text-right font-medium text-[#141413] whitespace-nowrap">
                              {Number(row["MOIC"]).toFixed(2)}x
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {docDetail.approval_status === "Draft" && (
                    <div className="px-4 py-3 rounded-md bg-[#FEF9EE] border border-[#EBD5A7] text-xs text-[#78350F] leading-relaxed">
                      <span className="font-semibold">
                        Excluded from External Use —
                      </span>{" "}
                      This record is marked as a draft or archived version and
                      will not be cited in external investor responses.
                    </div>
                  )}
                  {docDetail.pages.map((page) => (
                    <div
                      key={page.page_num}
                      className="bg-white border border-[#E6E4DD] rounded-md px-6 py-5 shadow-[0_1px_2px_rgba(20,20,19,0.03)] space-y-4"
                    >
                      <div className="flex items-center justify-between pb-2.5 border-b border-[#EFECE6] text-[10.5px] font-mono text-[#8A877E]">
                        <span>
                          PAGE {page.page_num} OF {docDetail.page_count}
                        </span>
                        <span>{docDetail.file_name}</span>
                      </div>
                      {page.blocks.map((block) => (
                        <div key={block.chunk_id} className="space-y-1.5">
                          <h3 className="font-serif text-[13.5px] font-semibold text-[#141413]">
                            {block.section_title}
                          </h3>
                          <p className="text-[12.5px] text-[#3B3A36] leading-[1.68]">
                            {block.text}
                          </p>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
