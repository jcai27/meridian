"use client";

import React, { useEffect, useState } from "react";
import {
  BarChart3,
  Database,
  FileSpreadsheet,
  FolderLock,
  Home,
  Mail,
  Plug,
  Scale,
} from "lucide-react";
import { api } from "@/lib/api";
import type {
  Citation,
  ConnectorsResponse,
  DDQRow,
  DDQWorkspace,
  MasterDataResponse,
  ScheduledTasksResponse,
  UserRole,
  VaultResponse,
} from "@/lib/types";
import { VaultView } from "@/components/VaultView";
import {
  DDQWorkspaceView,
  type InspectorTab,
} from "@/components/DDQWorkspaceView";
import { TrackRecordView } from "@/components/TrackRecordView";
import { LPDeskView } from "@/components/LPDeskView";
import { ComplianceReviewView } from "@/components/ComplianceReviewView";
import { ConnectorsView } from "@/components/ConnectorsView";
import { MasterDataView } from "@/components/MasterDataView";
import { AgentHomeView } from "@/components/AgentHomeView";

type TaskModule =
  | "home"
  | "vault"
  | "ddqs"
  | "track_record"
  | "lp_desk"
  | "compliance_review"
  | "connectors"
  | "master_data";

export default function MeridianApp() {
  const [activeModule, setActiveModule] = useState<TaskModule>("home");
  const [role, setRole] = useState<UserRole>("Compliance Officer");
  const [vault, setVault] = useState<VaultResponse | null>(null);
  const [connectorsState, setConnectorsState] =
    useState<ConnectorsResponse | null>(null);
  const [masterData, setMasterData] = useState<MasterDataResponse | null>(null);
  const [tasksState, setTasksState] = useState<ScheduledTasksResponse | null>(
    null
  );
  const [workspace, setWorkspace] = useState<DDQWorkspace | null>(null);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const [activeCitation, setActiveCitation] = useState<Citation | null>(null);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("source");

  const [loadingSample, setLoadingSample] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [runningCheck, setRunningCheck] = useState(false);
  const [applyingFixRowId, setApplyingFixRowId] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getVault()
      .then(setVault)
      .catch(() =>
        setBannerError("Unable to reach Meridian workspace service.")
      );
    api
      .getConnectors()
      .then(setConnectorsState)
      .catch(() => {});
    api
      .getMasterData()
      .then(setMasterData)
      .catch(() => {});
    api
      .getScheduledTasks()
      .then(setTasksState)
      .catch(() => {});
    api
      .getCurrentDDQ()
      .then((res) => {
        if (res.workspace) {
          setWorkspace(res.workspace);
          const def =
            res.workspace.rows.find((r) => r.question_id === "Q-02") ||
            res.workspace.rows[0];
          if (def) {
            setSelectedRowId(def.row_id);
            setActiveCitation(def.citations[0] || null);
          }
        }
      })
      .catch(() => {});
  }, []);

  const ensureWorkspaceLoaded = async (): Promise<DDQWorkspace | null> => {
    if (workspace) return workspace;
    setLoadingSample(true);
    setBannerError(null);
    try {
      const ws = await api.loadSampleDDQ();
      setWorkspace(ws);
      const def = ws.rows.find((r) => r.question_id === "Q-02") || ws.rows[0];
      if (def) {
        setSelectedRowId(def.row_id);
        setActiveCitation(def.citations[0] || null);
        setInspectorTab("source");
      }
      return ws;
    } catch (e) {
      setBannerError(
        e instanceof Error ? e.message : "Failed to load sample DDQ"
      );
      return null;
    } finally {
      setLoadingSample(false);
    }
  };

  const ensureLoadedAndChecked = async () => {
    let ws = await ensureWorkspaceLoaded();
    if (!ws) return;
    if (!ws.compliance_run) {
      setRunningCheck(true);
      try {
        ws = await api.runComplianceCheck();
        setWorkspace(ws);
      } finally {
        setRunningCheck(false);
      }
    }
  };

  const handleUploadFile = async (file: File) => {
    setUploadingFile(true);
    setBannerError(null);
    try {
      const ws = await api.uploadDDQ(file);
      setWorkspace(ws);
      const firstRow = ws.rows[0];
      if (firstRow) {
        setSelectedRowId(firstRow.row_id);
        setActiveCitation(firstRow.citations[0] || null);
        setInspectorTab(firstRow.math_trace ? "math" : "source");
      }
    } catch (e) {
      setBannerError(e instanceof Error ? e.message : "Failed to parse DDQ");
    } finally {
      setUploadingFile(false);
    }
  };

  const handleRunComplianceCheck = async () => {
    setRunningCheck(true);
    setBannerError(null);
    try {
      const ws = await api.runComplianceCheck();
      setWorkspace(ws);
      const firstFlagged = ws.rows.find(
        (r) => r.compliance && r.compliance.flag_count > 0
      );
      if (firstFlagged) {
        setSelectedRowId(firstFlagged.row_id);
      }
      setInspectorTab("compliance");
    } catch (e) {
      setBannerError(
        e instanceof Error ? e.message : "Compliance check failed"
      );
    } finally {
      setRunningCheck(false);
    }
  };

  const handleApplyFix = async (rowId: string) => {
    setApplyingFixRowId(rowId);
    try {
      const ws = await api.applyRowFix(rowId);
      setWorkspace(ws);
      const updated = ws.rows.find((r) => r.row_id === rowId);
      if (updated && updated.citations[0]) {
        setActiveCitation(updated.citations[0]);
      }
    } catch (e) {
      setBannerError(e instanceof Error ? e.message : "Failed to apply fix");
    } finally {
      setApplyingFixRowId(null);
    }
  };

  const handleApplyAllFixes = async () => {
    setApplyingFixRowId("all");
    try {
      const ws = await api.applyAllFixes();
      setWorkspace(ws);
    } catch (e) {
      setBannerError(
        e instanceof Error ? e.message : "Failed to apply all fixes"
      );
    } finally {
      setApplyingFixRowId(null);
    }
  };

  const handleUpdateRow = async (
    rowId: string,
    payload: {
      answer?: string;
      approved_by_cco?: boolean;
      mark_routed?: boolean;
    }
  ) => {
    const ws = await api.updateRow(rowId, payload);
    setWorkspace(ws);
  };

  const handleSelectRow = (row: DDQRow, preferredTab?: InspectorTab) => {
    setSelectedRowId(row.row_id);
    if (row.citations.length > 0 && !row.citations[0].is_sql) {
      setActiveCitation(row.citations[0]);
    }
    if (preferredTab) {
      setInspectorTab(preferredTab);
    }
  };

  const handleSelectCitation = (row: DDQRow, citation: Citation) => {
    setSelectedRowId(row.row_id);
    setActiveCitation(citation);
    if (citation.is_sql) {
      setInspectorTab("math");
    } else {
      setInspectorTab("source");
    }
  };

  const totalFlags = workspace?.compliance_summary?.total_flags ?? 0;

  // 5 Plain, Task-Specific Operational Modules
  const navItems: {
    id: TaskModule;
    label: string;
    subtitle: string;
    icon: React.ReactNode;
    meta?: string;
    alert?: boolean;
  }[] = [
    {
      id: "home",
      label: "Home",
      subtitle: "Agents & schedules",
      icon: <Home className="w-4 h-4" />,
      meta: tasksState ? `${tasksState.active_count}` : undefined,
    },
    {
      id: "vault",
      label: "Document Database",
      subtitle: "Approved source files",
      icon: <FolderLock className="w-4 h-4" />,
      meta: vault ? `${vault.documents.length}` : undefined,
    },
    {
      id: "ddqs",
      label: "DDQs & RFPs",
      subtitle: "Incoming LP diligence",
      icon: <FileSpreadsheet className="w-4 h-4" />,
      meta: workspace ? `${workspace.rows.length}` : undefined,
    },
    {
      id: "track_record",
      label: "Deal Performance",
      subtitle: "Portfolio cuts & returns",
      icon: <BarChart3 className="w-4 h-4" />,
      meta: "18",
    },
    {
      id: "lp_desk",
      label: "LP Research & CRM",
      subtitle: "Packets, notes & emails",
      icon: <Mail className="w-4 h-4" />,
      meta: "3",
    },
    {
      id: "compliance_review",
      label: "Compliance Check",
      subtitle: "SEC marketing rules",
      icon: <Scale className="w-4 h-4" />,
      meta: workspace?.compliance_run ? `${totalFlags}` : undefined,
      alert: totalFlags > 0,
    },
  ];

  const currentLabel =
    activeModule === "connectors"
      ? "Connectors"
      : activeModule === "master_data"
      ? "Master Data"
      : navItems.find((n) => n.id === activeModule)?.label ||
        "Document Database";

  const handleOpenModuleByName = (targetModule: string) => {
    if (targetModule === "Document Database") setActiveModule("vault");
    else if (targetModule === "DDQs & RFPs") setActiveModule("ddqs");
    else if (targetModule === "Deal Performance") setActiveModule("track_record");
    else if (
      targetModule === "Investor Inquiries" ||
      targetModule === "LP Research & CRM"
    )
      setActiveModule("lp_desk");
    else if (targetModule === "Compliance Check")
      setActiveModule("compliance_review");
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[#FAF9F6] text-[#141413]">
      {/* Left Navigation Rail — One Dedicated Tab Per Operational Task */}
      <aside className="hidden md:flex w-[240px] shrink-0 flex-col bg-[#F5F4F0] border-r border-[#E6E4DD] select-none">
        {/* Editorial Wordmark */}
        <div className="h-[52px] px-5 flex items-center gap-2.5 border-b border-[#E6E4DD]">
          <svg
            width="18"
            height="18"
            viewBox="0 0 20 20"
            fill="none"
            className="text-[#141413] shrink-0"
            aria-hidden="true"
          >
            <rect
              x="1.5"
              y="1.5"
              width="17"
              height="17"
              rx="2.5"
              stroke="currentColor"
              strokeWidth="1.4"
            />
            <path
              d="M5.5 14V6L10 11L14.5 6V14"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="square"
              strokeLinejoin="miter"
            />
          </svg>
          <span className="font-serif text-[18px] tracking-[-0.01em] text-[#141413]">
            Meridian
          </span>
        </div>

        {/* Task-Specific Navigation */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          <div className="space-y-1">
            <div className="px-2.5 pb-1 text-[10px] font-mono uppercase tracking-[0.07em] text-[#8A877E]">
              Workflows
            </div>
            {navItems.map((item) => {
              const active = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveModule(item.id)}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-md text-left transition cursor-pointer ${
                    active
                      ? "bg-[#EAE8E1] text-[#141413]"
                      : "text-[#57554F] hover:bg-[#EFECE6] hover:text-[#141413]"
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className={`mt-0.5 shrink-0 ${
                        active ? "text-[#141413]" : "text-[#78746C]"
                      }`}
                    >
                      {item.icon}
                    </span>
                    <div className="min-w-0">
                      <div
                        className={`text-[13px] leading-tight ${
                          active ? "font-medium" : "font-normal"
                        }`}
                      >
                        {item.label}
                      </div>
                      <div className="text-[10.5px] text-[#8A877E] truncate mt-0.5">
                        {item.subtitle}
                      </div>
                    </div>
                  </div>
                  {item.meta !== undefined && (
                    <span
                      className={`font-mono text-[10.5px] tabular-nums shrink-0 ml-2 ${
                        item.alert
                          ? "text-[#991B1B] font-semibold"
                          : "text-[#8A877E]"
                      }`}
                    >
                      {item.meta}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* System Section (Connectors) */}
          <div className="pt-4 border-t border-[#E6E4DD] space-y-1">
            <div className="px-2.5 pb-1 text-[10px] font-mono uppercase tracking-[0.07em] text-[#8A877E]">
              System
            </div>
            <button
              onClick={() => setActiveModule("connectors")}
              className={`w-full flex items-center justify-between px-2.5 py-2 rounded-md text-left transition cursor-pointer ${
                activeModule === "connectors"
                  ? "bg-[#EAE8E1] text-[#141413]"
                  : "text-[#57554F] hover:bg-[#EFECE6] hover:text-[#141413]"
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <span
                  className={`mt-0.5 shrink-0 ${
                    activeModule === "connectors"
                      ? "text-[#141413]"
                      : "text-[#78746C]"
                  }`}
                >
                  <Plug className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div
                    className={`text-[13px] leading-tight ${
                      activeModule === "connectors"
                        ? "font-medium"
                        : "font-normal"
                    }`}
                  >
                    Connectors
                  </div>
                  <div className="text-[10.5px] text-[#8A877E] truncate mt-0.5">
                    Integrations &amp; sync
                  </div>
                </div>
              </div>
              {connectorsState && (
                <span className="font-mono text-[10.5px] tabular-nums shrink-0 ml-2 text-[#166534] font-medium">
                  {connectorsState.connected_count}
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveModule("master_data")}
              className={`w-full flex items-center justify-between px-2.5 py-2 rounded-md text-left transition cursor-pointer ${
                activeModule === "master_data"
                  ? "bg-[#EAE8E1] text-[#141413]"
                  : "text-[#57554F] hover:bg-[#EFECE6] hover:text-[#141413]"
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <span
                  className={`mt-0.5 shrink-0 ${
                    activeModule === "master_data"
                      ? "text-[#141413]"
                      : "text-[#78746C]"
                  }`}
                >
                  <Database className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div
                    className={`text-[13px] leading-tight ${
                      activeModule === "master_data"
                        ? "font-medium"
                        : "font-normal"
                    }`}
                  >
                    Master Data
                  </div>
                  <div className="text-[10.5px] text-[#8A877E] truncate mt-0.5">
                    Entities, facts &amp; rules
                  </div>
                </div>
              </div>
              {masterData && (
                <span className="font-mono text-[10.5px] tabular-nums shrink-0 ml-2 text-[#8A877E]">
                  {masterData.summary.locked_facts}
                </span>
              )}
            </button>
          </div>

          {/* Active Fund Context */}
          <div className="px-2.5 pt-4 border-t border-[#E6E4DD] space-y-2 text-[12px]">
            <div className="text-[10px] font-mono uppercase tracking-[0.07em] text-[#8A877E]">
              Fund Scope
            </div>
            <div>
              <div className="font-medium text-[#141413]">
                Meridian Capital IV
              </div>
              <div className="text-[11px] text-[#78746C]">
                Target $1.25B · As of Sep 30, 2026
              </div>
            </div>
          </div>
        </div>

        {/* Maker-Checker Persona Footer */}
        <div className="p-3 border-t border-[#E6E4DD] space-y-2.5 bg-[#F2F0EB]">
          <div className="px-1">
            <div className="text-[12px] font-medium text-[#141413]">
              {role === "Compliance Officer" ? "Sarah Jenkins" : "Alex Rivera"}
            </div>
            <div className="text-[10.5px] text-[#78746C]">
              {role === "Compliance Officer"
                ? "Chief Compliance Officer"
                : "Investor Relations Associate"}
            </div>
          </div>
          <div className="grid grid-cols-2 bg-[#E6E4DD] p-0.5 rounded-md text-[11px]">
            {(["IR Associate", "Compliance Officer"] as UserRole[]).map((r) => {
              const selected = role === r;
              return (
                <button
                  key={r}
                  onClick={() => setRole(r)}
                  className={`py-1 px-2 rounded-[4px] font-medium transition cursor-pointer ${
                    selected
                      ? "bg-white text-[#141413] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                      : "text-[#66635B] hover:text-[#141413]"
                  }`}
                >
                  {r === "Compliance Officer" ? "CCO" : "IR"}
                </button>
              );
            })}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* Clean Top Breadcrumb Bar */}
        <header className="h-[52px] shrink-0 px-6 bg-white border-b border-[#E6E4DD] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs min-w-0">
            <span className="md:hidden font-serif text-base text-[#141413] mr-2">
              Meridian
            </span>
            <span className="text-[#8A877E] hidden sm:inline">
              Meridian Capital Partners — Fund IV
            </span>
            <span className="text-[#C8C4BA] hidden sm:inline">/</span>
            <span className="font-medium text-[#141413] truncate">
              {currentLabel}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="flex md:hidden items-center gap-1 overflow-x-auto">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setActiveModule(item.id)}
                  className={`px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap ${
                    activeModule === item.id
                      ? "bg-[#141413] text-white"
                      : "text-[#57554F]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="hidden sm:flex items-center gap-2 text-[11px] text-[#78746C]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#15803D]" />
              <span>
                {role === "Compliance Officer"
                  ? "Approval & Redline Authority"
                  : "Drafting Mode (Maker)"}
              </span>
            </div>
          </div>
        </header>

        {bannerError && (
          <div className="px-6 py-2 bg-[#FDF2F2] border-b border-[#E7C2C2] text-xs text-[#991B1B] flex items-center justify-between shrink-0">
            <span>{bannerError}</span>
            <button
              onClick={() => setBannerError(null)}
              className="underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Active Dedicated Task Module */}
        <main className="flex-1 min-h-0 flex overflow-hidden">
          {activeModule === "home" && (
            <AgentHomeView
              tasksState={tasksState}
              onTasksUpdated={setTasksState}
              onOpenModule={(id) => setActiveModule(id as TaskModule)}
            />
          )}

          {activeModule === "vault" && (
            <VaultView
              vault={vault}
              role={role}
              onVaultUpdated={setVault}
              onProceedToDDQ={() => setActiveModule("ddqs")}
            />
          )}

          {activeModule === "ddqs" && (
            <DDQWorkspaceView
              workspace={workspace}
              role={role}
              selectedRowId={selectedRowId}
              activeCitation={activeCitation}
              inspectorTab={inspectorTab}
              loadingSample={loadingSample}
              uploadingFile={uploadingFile}
              runningCheck={runningCheck}
              applyingFixRowId={applyingFixRowId}
              onSelectRow={handleSelectRow}
              onSelectCitation={handleSelectCitation}
              onSetInspectorTab={setInspectorTab}
              onLoadSample={ensureWorkspaceLoaded}
              onUploadFile={handleUploadFile}
              onRunComplianceCheck={handleRunComplianceCheck}
              onApplyFix={handleApplyFix}
              onApplyAllFixes={handleApplyAllFixes}
              onUpdateRow={handleUpdateRow}
            />
          )}

          {activeModule === "track_record" && <TrackRecordView />}

          {activeModule === "lp_desk" && <LPDeskView />}

          {activeModule === "compliance_review" && (
            <ComplianceReviewView
              workspace={workspace}
              runningCheck={runningCheck}
              applyingFixRowId={applyingFixRowId}
              onEnsureLoadedAndChecked={ensureLoadedAndChecked}
              onRunComplianceCheck={handleRunComplianceCheck}
              onApplyFix={handleApplyFix}
              onApplyAllFixes={handleApplyAllFixes}
            />
          )}

          {activeModule === "connectors" && (
            <ConnectorsView
              connectorsState={connectorsState}
              role={role}
              onConnectorsUpdated={setConnectorsState}
              onOpenModule={handleOpenModuleByName}
            />
          )}

          {activeModule === "master_data" && (
            <MasterDataView
              masterData={masterData}
              role={role}
              onMasterDataUpdated={setMasterData}
            />
          )}
        </main>
      </div>
    </div>
  );
}
