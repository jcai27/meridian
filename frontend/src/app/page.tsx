"use client";

import React, { useEffect, useState } from "react";
import {
  BarChart3,
  CheckSquare,
  Database,
  FileSpreadsheet,
  FolderLock,
  Home,
  LayoutDashboard,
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
import { MyWorkView } from "@/components/MyWorkView";
import { PipelineDashboardView } from "@/components/PipelineDashboardView";

type TaskModule =
  | "home"
  | "my_work"
  | "pipeline"
  | "vault"
  | "ddqs"
  | "track_record"
  | "lp_desk"
  | "compliance_review"
  | "connectors"
  | "master_data";

export default function MeridianApp() {
  const [activeModule, setActiveModule] = useState<TaskModule>("home");
  const [myWorkPendingCount, setMyWorkPendingCount] = useState<number>(5);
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
      id: "my_work",
      label: "My Work",
      subtitle: "Approvals & today's briefs",
      icon: <CheckSquare className="w-4 h-4" />,
      meta: `${myWorkPendingCount}`,
    },
    {
      id: "pipeline",
      label: "Pipeline",
      subtitle: "LP health & unified records",
      icon: <LayoutDashboard className="w-4 h-4" />,
      meta: "6",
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
    <div className="h-screen w-screen overflow-hidden flex bg-[#F2F1EC] text-[#141413]">
      {/* Left Navigation Rail — High-Contrast Matte Obsidian Shell */}
      <aside className="hidden md:flex w-[252px] shrink-0 flex-col bg-[#141413] text-[#FAF9F6] border-r border-[#262523] select-none">
        {/* Editorial Wordmark */}
        <div className="h-[56px] px-5 flex items-center justify-between border-b border-[#262523]">
          <div className="flex items-center gap-2.5">
            <svg
              width="20"
              height="20"
              viewBox="0 0 20 20"
              fill="none"
              className="text-white shrink-0"
              aria-hidden="true"
            >
              <rect
                x="1.5"
                y="1.5"
                width="17"
                height="17"
                rx="3"
                stroke="currentColor"
                strokeWidth="1.6"
              />
              <path
                d="M5.5 14V6L10 11L14.5 6V14"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="square"
                strokeLinejoin="miter"
              />
            </svg>
            <span className="font-serif text-[19px] font-semibold tracking-[-0.01em] text-white">
              Meridian
            </span>
          </div>
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] px-1.5 py-0.5 rounded bg-[#262523] text-[#B8B4AA] border border-[#353330]">
            Fund IV
          </span>
        </div>

        {/* Task-Specific Navigation */}
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
          <div className="space-y-0.5">
            <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-[0.11em] text-[#7D7A72]">
              Workflows
            </div>
            {navItems.map((item) => {
              const active = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveModule(item.id)}
                  className={`w-full relative flex items-center justify-between px-3 py-2 rounded-lg text-left transition cursor-pointer ${
                    active
                      ? "bg-[#2A2926] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] ring-1 ring-[#3D3B37]"
                      : "text-[#B5B1A7] hover:bg-[#1F1E1C] hover:text-white"
                  }`}
                >
                  {active && (
                    <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-[#FAF9F6]" />
                  )}
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      className={`mt-0.5 shrink-0 ${
                        active ? "text-white" : "text-[#8A867E]"
                      }`}
                    >
                      {item.icon}
                    </span>
                    <div className="min-w-0">
                      <div
                        className={`text-[13px] leading-tight ${
                          active ? "font-semibold text-white" : "font-medium"
                        }`}
                      >
                        {item.label}
                      </div>
                      <div
                        className={`text-[10.5px] truncate mt-0.5 ${
                          active ? "text-[#C5C1B8]" : "text-[#78746D]"
                        }`}
                      >
                        {item.subtitle}
                      </div>
                    </div>
                  </div>
                  {item.meta !== undefined && (
                    <span
                      className={`font-mono text-[10.5px] tabular-nums shrink-0 ml-2 px-1.5 py-0.5 rounded font-semibold ${
                        item.alert
                          ? "bg-[#991B1B] text-[#FEE2E2]"
                          : active
                          ? "bg-[#FAF9F6] text-[#141413]"
                          : "bg-[#22211F] text-[#9C988F]"
                      }`}
                    >
                      {item.meta}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* System Section (Connectors & Master Data) */}
          <div className="pt-3 border-t border-[#262523] space-y-0.5">
            <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-[0.11em] text-[#7D7A72]">
              System
            </div>
            <button
              onClick={() => setActiveModule("connectors")}
              className={`w-full relative flex items-center justify-between px-3 py-2 rounded-lg text-left transition cursor-pointer ${
                activeModule === "connectors"
                  ? "bg-[#2A2926] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] ring-1 ring-[#3D3B37]"
                  : "text-[#B5B1A7] hover:bg-[#1F1E1C] hover:text-white"
              }`}
            >
              {activeModule === "connectors" && (
                <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-[#FAF9F6]" />
              )}
              <div className="flex items-start gap-2.5 min-w-0">
                <span
                  className={`mt-0.5 shrink-0 ${
                    activeModule === "connectors"
                      ? "text-white"
                      : "text-[#8A867E]"
                  }`}
                >
                  <Plug className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div
                    className={`text-[13px] leading-tight ${
                      activeModule === "connectors"
                        ? "font-semibold text-white"
                        : "font-medium"
                    }`}
                  >
                    Connectors
                  </div>
                  <div
                    className={`text-[10.5px] truncate mt-0.5 ${
                      activeModule === "connectors"
                        ? "text-[#C5C1B8]"
                        : "text-[#78746D]"
                    }`}
                  >
                    Integrations &amp; sync
                  </div>
                </div>
              </div>
              {connectorsState && (
                <span className="font-mono text-[10.5px] tabular-nums shrink-0 ml-2 px-1.5 py-0.5 rounded font-semibold bg-[#14532D] text-[#BBF7D0]">
                  {connectorsState.connected_count}
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveModule("master_data")}
              className={`w-full relative flex items-center justify-between px-3 py-2 rounded-lg text-left transition cursor-pointer ${
                activeModule === "master_data"
                  ? "bg-[#2A2926] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] ring-1 ring-[#3D3B37]"
                  : "text-[#B5B1A7] hover:bg-[#1F1E1C] hover:text-white"
              }`}
            >
              {activeModule === "master_data" && (
                <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-[#FAF9F6]" />
              )}
              <div className="flex items-start gap-2.5 min-w-0">
                <span
                  className={`mt-0.5 shrink-0 ${
                    activeModule === "master_data"
                      ? "text-white"
                      : "text-[#8A867E]"
                  }`}
                >
                  <Database className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div
                    className={`text-[13px] leading-tight ${
                      activeModule === "master_data"
                        ? "font-semibold text-white"
                        : "font-medium"
                    }`}
                  >
                    Master Data
                  </div>
                  <div
                    className={`text-[10.5px] truncate mt-0.5 ${
                      activeModule === "master_data"
                        ? "text-[#C5C1B8]"
                        : "text-[#78746D]"
                    }`}
                  >
                    Entities, facts &amp; rules
                  </div>
                </div>
              </div>
              {masterData && (
                <span
                  className={`font-mono text-[10.5px] tabular-nums shrink-0 ml-2 px-1.5 py-0.5 rounded font-semibold ${
                    activeModule === "master_data"
                      ? "bg-[#FAF9F6] text-[#141413]"
                      : "bg-[#22211F] text-[#9C988F]"
                  }`}
                >
                  {masterData.summary.locked_facts}
                </span>
              )}
            </button>
          </div>

          {/* Active Fund Context */}
          <div className="mx-1 p-3 rounded-lg bg-[#1D1C1A] border border-[#2C2B28] space-y-1 text-[12px]">
            <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#7D7A72]">
              Active Fund
            </div>
            <div className="font-semibold text-[#FAF9F6]">
              Meridian Capital IV
            </div>
            <div className="text-[11px] text-[#9A968E]">
              Target $1.25B · As of Sep 30, 2026
            </div>
          </div>
        </div>

        {/* Maker-Checker Persona Footer */}
        <div className="p-3.5 border-t border-[#262523] space-y-2.5 bg-[#10100F]">
          <div className="px-1">
            <div className="text-[12.5px] font-semibold text-white">
              {role === "Compliance Officer" ? "Sarah Jenkins" : "Alex Rivera"}
            </div>
            <div className="text-[11px] text-[#8E8A81]">
              {role === "Compliance Officer"
                ? "Chief Compliance Officer"
                : "Investor Relations Associate"}
            </div>
          </div>
          <div className="grid grid-cols-2 bg-[#22211F] p-0.5 rounded-md text-[11px] border border-[#32302C]">
            {(["IR Associate", "Compliance Officer"] as UserRole[]).map((r) => {
              const selected = role === r;
              return (
                <button
                  key={r}
                  onClick={() => setRole(r)}
                  className={`py-1.5 px-2 rounded-[4px] font-semibold transition cursor-pointer ${
                    selected
                      ? "bg-[#FAF9F6] text-[#141413] shadow-sm"
                      : "text-[#9A968E] hover:text-white"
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
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden bg-[#F2F1EC]">
        {/* High-Contrast Top Breadcrumb Bar */}
        <header className="h-[56px] shrink-0 px-7 bg-white border-b border-[#DCD8CF] flex items-center justify-between gap-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] z-20">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="md:hidden font-serif font-semibold text-base text-[#141413] mr-1">
              Meridian
            </span>
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded bg-[#F1EFEA] border border-[#DFDCD4] text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#57554F]">
              Meridian Fund IV
            </span>
            <span className="text-[#C2BEB5] hidden sm:inline font-medium">/</span>
            <span className="text-[14px] font-bold tracking-[-0.01em] text-[#141413] truncate">
              {currentLabel}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="flex md:hidden items-center gap-1 overflow-x-auto">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setActiveModule(item.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap ${
                    activeModule === item.id
                      ? "bg-[#141413] text-white"
                      : "text-[#57554F]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div
              className={`hidden sm:inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                role === "Compliance Officer"
                  ? "bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]"
                  : "bg-[#F5F4F0] border-[#D8D4CA] text-[#44423D]"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  role === "Compliance Officer"
                    ? "bg-[#15803D]"
                    : "bg-[#78746C]"
                }`}
              />
              <span>
                {role === "Compliance Officer"
                  ? "CCO · Approval Authority"
                  : "IR · Drafting Mode"}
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

          {activeModule === "my_work" && (
            <MyWorkView
              onOpenModule={(id) => setActiveModule(id as TaskModule)}
              onPendingCountChange={setMyWorkPendingCount}
            />
          )}

          {activeModule === "pipeline" && (
            <PipelineDashboardView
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
