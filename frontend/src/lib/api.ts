import { localEngine } from "./localDemoEngine";
import type {
  AgentRunResult,
  CRMNoteStructured,
  ConnectorItem,
  ConnectorsResponse,
  DDQWorkspace,
  MasterDataResponse,
  MasterFact,
  MathTrace,
  PensionPacket,
  ScheduledTask,
  ScheduledTasksResponse,
  VaultDocDetail,
  VaultResponse,
} from "./types";

export const IS_STATIC_DEMO = process.env.NEXT_PUBLIC_STATIC_DEMO === "true";
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";
export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE || "http://127.0.0.1:8000";

export function getFileDownloadUrl(docId: string, fileName?: string): string {
  if (IS_STATIC_DEMO && fileName) {
    return `${BASE_PATH}/data/${encodeURIComponent(fileName)}`;
  }
  return `${API_BASE}/api/vault/${docId}/download`;
}

export function getSampleDDQUrl(): string {
  if (IS_STATIC_DEMO) {
    return `${BASE_PATH}/data/calpers_sample_ddq.xlsx`;
  }
  return `${API_BASE}/api/ddq/sample/download`;
}

export function triggerStaticDDQExport(
  workspace: DDQWorkspace | null,
  format: "xlsx" | "docx"
) {
  if (!workspace) return;
  if (format === "xlsx") {
    const header = [
      "ID",
      "Category",
      "Question",
      "Verified Response",
      "Citations",
      "Status",
    ];
    const esc = (v: string) => `"${(v || "").replace(/"/g, '""')}"`;
    const lines = [
      header.map(esc).join(","),
      ...workspace.rows.map((r) =>
        [
          r.question_id,
          r.category,
          r.question,
          r.answer || "[UNANSWERED — ROUTED TO CFO]",
          r.citations.map((c) => c.label).join("; "),
          r.status.toUpperCase(),
        ]
          .map(esc)
          .join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "meridian_fund_iv_ddq_submission.csv";
    a.click();
    URL.revokeObjectURL(url);
  } else {
    const docText = [
      workspace.title,
      `Fund: ${workspace.fund_name}`,
      `Exported: ${new Date().toISOString().slice(0, 16)}`,
      "",
      ...workspace.rows.flatMap((r) => [
        `${r.question_id} — ${r.category}`,
        `Question: ${r.question}`,
        `Response: ${r.answer || "[UNANSWERED — ROUTED TO CFO (David Chen)]"}`,
        r.citations.length
          ? `Sources: ${r.citations.map((c) => c.label).join(", ")}`
          : "",
        "------------------------------------------------------------",
        "",
      ]),
    ].join("\n");
    const blob = new Blob([docText], { type: "application/msword" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "meridian_fund_iv_ddq_submission.doc";
    a.click();
    URL.revokeObjectURL(url);
  }
}

async function withFallback<T>(
  remoteFn: () => Promise<T>,
  localFn: () => T | Promise<T>
): Promise<T> {
  if (IS_STATIC_DEMO) {
    return localFn();
  }
  try {
    return await remoteFn();
  } catch {
    return localFn();
  }
}

async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, init);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getVault: () =>
    withFallback(
      () => jsonFetch<VaultResponse>("/api/vault"),
      () => localEngine.getVault()
    ),

  getVaultDoc: (docId: string) =>
    withFallback(
      () => jsonFetch<VaultDocDetail>(`/api/vault/${docId}`),
      () => localEngine.getVaultDoc(docId)
    ),

  toggleVaultStatus: (
    docId: string,
    approval_status: "Approved" | "Draft",
    actor = "Sarah Jenkins, CCO"
  ) =>
    withFallback(
      () =>
        jsonFetch<{ vault: VaultResponse }>(`/api/vault/${docId}/status`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ approval_status, actor }),
        }),
      () => localEngine.toggleVaultStatus(docId, approval_status, actor)
    ),

  uploadVaultDoc: (
    file: File,
    title: string,
    category: string,
    approvalStatus: "Approved" | "Draft"
  ) =>
    withFallback(
      async () => {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("title", title);
        fd.append("category", category);
        fd.append("approval_status", approvalStatus);
        return jsonFetch<{ vault: VaultResponse }>("/api/vault/upload", {
          method: "POST",
          body: fd,
        });
      },
      () => localEngine.uploadVaultDoc(file, title, category, approvalStatus)
    ),

  getCurrentDDQ: () =>
    withFallback(
      () => jsonFetch<{ workspace: DDQWorkspace | null }>("/api/ddq/current"),
      () => localEngine.getCurrentDDQ()
    ),

  loadSampleDDQ: () =>
    withFallback(
      () => jsonFetch<DDQWorkspace>("/api/ddq/load-sample", { method: "POST" }),
      () => localEngine.loadSampleDDQ()
    ),

  uploadDDQ: (file: File) =>
    withFallback(
      async () => {
        const fd = new FormData();
        fd.append("file", file);
        return jsonFetch<DDQWorkspace>("/api/ddq/upload", {
          method: "POST",
          body: fd,
        });
      },
      () => localEngine.uploadDDQ(file)
    ),

  runComplianceCheck: () =>
    withFallback(
      () =>
        jsonFetch<DDQWorkspace>("/api/ddq/compliance-check", {
          method: "POST",
        }),
      () => localEngine.runComplianceCheck()
    ),

  applyRowFix: (rowId: string) =>
    withFallback(
      () =>
        jsonFetch<DDQWorkspace>(`/api/ddq/rows/${rowId}/apply-fix`, {
          method: "POST",
        }),
      () => localEngine.applyRowFix(rowId)
    ),

  applyAllFixes: () =>
    withFallback(
      () =>
        jsonFetch<DDQWorkspace>("/api/ddq/apply-all-fixes", { method: "POST" }),
      () => localEngine.applyAllFixes()
    ),

  updateRow: (
    rowId: string,
    payload: {
      answer?: string;
      approved_by_cco?: boolean;
      mark_routed?: boolean;
    }
  ) =>
    withFallback(
      () =>
        jsonFetch<DDQWorkspace>(`/api/ddq/rows/${rowId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }),
      () => localEngine.updateRow(rowId, payload)
    ),

  runLiveSql: (where_clause: string) =>
    withFallback(
      () =>
        jsonFetch<MathTrace>("/api/math/query", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ where_clause }),
        }),
      () => localEngine.runLiveCut(where_clause)
    ),

  draftLpReply: (payload: { lp_name: string; subject: string; prompt: string }) =>
    withFallback(
      () =>
        jsonFetch<{
          lp_name: string;
          subject: string;
          prompt: string;
          mode: string;
          status: string;
          draft: string;
          citations: import("./types").Citation[];
          math_trace: MathTrace | null;
          routing: import("./types").RoutingInfo | null;
          historical_conflict: import("./types").HistoricalConflict | null;
          compliance: import("./types").RowCompliance;
        }>("/api/lp-desk/draft", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }),
      () => localEngine.draftLpReply(payload)
    ),

  scanComplianceText: (payload: { title: string; text: string }) =>
    withFallback(
      () =>
        jsonFetch<{
          title: string;
          text: string;
          audit: import("./types").RowCompliance;
        }>("/api/compliance/scan-text", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }),
      () => localEngine.scanComplianceText(payload)
    ),

  getConnectors: () =>
    withFallback(
      () => jsonFetch<ConnectorsResponse>("/api/connectors"),
      () => localEngine.getConnectors()
    ),

  updateConnector: (
    connectorId: string,
    payload: { status?: "Connected" | "Available"; permission_policy?: string }
  ) =>
    withFallback(
      () =>
        jsonFetch<{ connector: ConnectorItem; state: ConnectorsResponse }>(
          `/api/connectors/${connectorId}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          }
        ),
      () => localEngine.updateConnector(connectorId, payload)
    ),

  syncConnector: (connectorId: string) =>
    withFallback(
      () =>
        jsonFetch<{ connector: ConnectorItem; state: ConnectorsResponse }>(
          `/api/connectors/${connectorId}/sync`,
          { method: "POST" }
        ),
      () => localEngine.syncConnector(connectorId)
    ),

  getMasterData: () =>
    withFallback(
      () => jsonFetch<MasterDataResponse>("/api/master-data"),
      () => localEngine.getMasterData()
    ),

  updateMasterFact: (
    factId: string,
    payload: { value?: string; locked?: boolean }
  ) =>
    withFallback(
      () =>
        jsonFetch<{ fact: MasterFact; master_data: MasterDataResponse }>(
          `/api/master-data/facts/${factId}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          }
        ),
      () => localEngine.updateMasterFact(factId, payload)
    ),

  getPensionPackets: () =>
    withFallback(
      () => jsonFetch<{ packets: PensionPacket[] }>("/api/lp-research/packets"),
      () => localEngine.getPensionPackets()
    ),

  structureCrmNote: (payload: { raw_note: string; crm_system?: string }) =>
    withFallback(
      () =>
        jsonFetch<CRMNoteStructured>("/api/lp-research/crm-note", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }),
      () => localEngine.structureCrmNote(payload)
    ),

  getScheduledTasks: () =>
    withFallback(
      () => jsonFetch<ScheduledTasksResponse>("/api/scheduled-tasks"),
      () => localEngine.getScheduledTasks()
    ),

  toggleScheduledTask: (taskId: string, enabled: boolean) =>
    withFallback(
      () =>
        jsonFetch<{ task: ScheduledTask; state: ScheduledTasksResponse }>(
          `/api/scheduled-tasks/${taskId}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ enabled }),
          }
        ),
      () => localEngine.toggleScheduledTask(taskId, enabled)
    ),

  runScheduledTask: (taskId: string) =>
    withFallback(
      () =>
        jsonFetch<{ task: ScheduledTask; state: ScheduledTasksResponse }>(
          `/api/scheduled-tasks/${taskId}/run`,
          { method: "POST" }
        ),
      () => localEngine.runScheduledTask(taskId)
    ),

  createScheduledTask: (payload: {
    name: string;
    cadence: string;
    sources: string[];
    delivery: string;
    description: string;
  }) =>
    withFallback(
      () =>
        jsonFetch<{ task: ScheduledTask; state: ScheduledTasksResponse }>(
          "/api/scheduled-tasks",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          }
        ),
      () => localEngine.createScheduledTask(payload)
    ),

  runAgentCommand: (payload: {
    prompt: string;
    schedule_cadence?: string | null;
  }) =>
    withFallback(
      () =>
        jsonFetch<AgentRunResult>("/api/agent/run", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }),
      () => localEngine.runAgentCommand(payload)
    ),
};
