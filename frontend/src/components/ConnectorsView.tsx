"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  Check,
  Lock,
  RefreshCw,
  Shield,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import type {
  ConnectorItem,
  ConnectorsResponse,
  UserRole,
} from "@/lib/types";

interface ConnectorsViewProps {
  connectorsState: ConnectorsResponse | null;
  role: UserRole;
  onConnectorsUpdated: (next: ConnectorsResponse) => void;
  onOpenModule: (targetModule: string) => void;
}

const CATEGORIES = [
  "All",
  "Connected",
  "CRM & Pipeline",
  "LP Intelligence",
  "RFP & Documents",
  "Email, Portfolio & Compliance",
] as const;

const POLICY_OPTIONS = [
  "Read-Only",
  "Draft Only (Ask Before Send)",
  "Append-Only Archive",
  "Blocked",
];

export function ConnectorsView({
  connectorsState,
  role,
  onConnectorsUpdated,
  onOpenModule,
}: ConnectorsViewProps) {
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("All");
  const [selectedId, setSelectedId] = useState<string>("conn_salesforce");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const connectors = connectorsState?.connectors || [];

  const filtered = useMemo(() => {
    return connectors.filter((c) => {
      if (category === "All") return true;
      if (category === "Connected") return c.status === "Connected";
      return c.category === category;
    });
  }, [connectors, category]);

  const selected: ConnectorItem | null =
    connectors.find((c) => c.id === selectedId) || filtered[0] || null;

  const isCCO = role === "Compliance Officer";

  const handleToggleConnection = async (item: ConnectorItem) => {
    if (!isCCO) {
      showToast(
        "Admin / Compliance Gate: Switch to CCO role in the sidebar to enable or disable workspace connectors."
      );
      return;
    }
    const nextStatus = item.status === "Connected" ? "Available" : "Connected";
    setSavingId(item.id);
    try {
      const res = await api.updateConnector(item.id, { status: nextStatus });
      onConnectorsUpdated(res.state);
      showToast(
        nextStatus === "Connected"
          ? `${item.name} connected to ${item.target_module}.`
          : `${item.name} disconnected.`
      );
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Failed to update connector");
    } finally {
      setSavingId(null);
    }
  };

  const handleChangePolicy = async (item: ConnectorItem, policy: string) => {
    if (!isCCO) {
      showToast(
        "Admin / Compliance Gate: Switch to CCO role to modify connector action guardrails."
      );
      return;
    }
    setSavingId(item.id);
    try {
      const res = await api.updateConnector(item.id, {
        permission_policy: policy,
      });
      onConnectorsUpdated(res.state);
      showToast(`${item.name} policy updated to "${policy}".`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Failed to update policy");
    } finally {
      setSavingId(null);
    }
  };

  const handleSyncNow = async (item: ConnectorItem) => {
    setSyncingId(item.id);
    try {
      const res = await api.syncConnector(item.id);
      onConnectorsUpdated(res.state);
      showToast(`Synced ${item.name} (${res.connector.last_synced}).`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Sync failed");
    } finally {
      setSyncingId(null);
    }
  };

  if (!connectorsState) {
    return (
      <div className="flex-1 flex items-center justify-center text-xs text-[#8A877E]">
        Loading connectors...
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden bg-white">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#141413] text-[#FAF9F6] text-xs px-4 py-2.5 rounded-md shadow-lg border border-[#2F2E2B] max-w-md">
          {toast}
        </div>
      )}

      {/* Left Pane: Connectors Directory & Governance Table */}
      <div className="w-full lg:w-[60%] flex flex-col min-h-0 border-r border-[#E6E4DD] bg-white">
        {/* Header */}
        <div className="px-7 pt-6 pb-5 border-b border-[#ECEAE4] flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-serif text-[24px] leading-tight text-[#141413]">
              Connectors
            </h1>
            <p className="text-[13px] text-[#66635B]">
              Connect Meridian to your existing document storage, portfolio
              accounting, email, CRM, and SEC archiving systems. Every connector
              inherits user permissions and enforces explicit action guardrails.
            </p>
          </div>
        </div>

        {/* Hairline Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-[#ECEAE4] bg-[#FAF9F6] divide-x divide-[#ECEAE4] tabular-nums">
          <div className="px-5 py-3">
            <div className="text-[10px] uppercase tracking-[0.06em] text-[#8A877E] font-medium">
              Connected
            </div>
            <div className="mt-1 text-[15px] font-semibold text-[#166534]">
              {connectorsState.connected_count}{" "}
              <span className="text-[11px] font-normal text-[#78746C]">
                active
              </span>
            </div>
          </div>
          <div className="px-5 py-3">
            <div className="text-[10px] uppercase tracking-[0.06em] text-[#8A877E] font-medium">
              Available
            </div>
            <div className="mt-1 text-[15px] font-semibold text-[#141413]">
              {connectorsState.available_count}{" "}
              <span className="text-[11px] font-normal text-[#78746C]">
                ready
              </span>
            </div>
          </div>
          <div className="px-5 py-3">
            <div className="text-[10px] uppercase tracking-[0.06em] text-[#8A877E] font-medium">
              Auto-Send Allowed
            </div>
            <div className="mt-1 text-[15px] font-semibold text-[#141413]">
              0{" "}
              <span className="text-[11px] font-normal text-[#78746C]">
                (CCO gated)
              </span>
            </div>
          </div>
          <div className="px-5 py-3">
            <div className="text-[10px] uppercase tracking-[0.06em] text-[#8A877E] font-medium">
              Governance Gate
            </div>
            <div className="mt-1 text-[13px] font-medium text-[#141413]">
              {isCCO ? "CCO Admin" : "IR Read-Only"}
            </div>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="px-7 border-b border-[#ECEAE4] bg-white flex items-center gap-5 overflow-x-auto shrink-0">
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={`py-2.5 text-xs border-b-2 transition whitespace-nowrap cursor-pointer ${
                  active
                    ? "border-[#141413] text-[#141413] font-medium"
                    : "border-transparent text-[#78746C] hover:text-[#141413]"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Connectors Table */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden">
          <table className="w-full table-fixed text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-white border-b border-[#E6E4DD] text-[10px] uppercase tracking-[0.06em] text-[#8A877E] font-medium">
              <tr>
                <th className="py-2.5 pl-7 pr-2 font-medium w-[40%]">System</th>
                <th className="py-2.5 px-2 font-medium w-[20%]">Feeds Into</th>
                <th className="py-2.5 px-2 font-medium w-[22%]">Guardrail</th>
                <th className="py-2.5 pl-2 pr-7 font-medium text-right w-[18%]">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6]">
              {filtered.map((conn) => {
                const isSelected = selected?.id === conn.id;
                const isConnected = conn.status === "Connected";
                return (
                  <tr
                    key={conn.id}
                    onClick={() => setSelectedId(conn.id)}
                    className={`transition cursor-pointer ${
                      isSelected
                        ? "bg-[#F5F4F0]"
                        : "bg-white hover:bg-[#FAF9F6]"
                    }`}
                  >
                    <td
                      className={`py-3.5 pl-7 pr-2 align-top border-l-2 ${
                        isSelected
                          ? "border-l-[#141413]"
                          : "border-l-transparent"
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div
                          className={`mt-0.5 w-7 h-7 rounded border flex items-center justify-center font-mono text-[10.5px] font-semibold shrink-0 ${
                            isConnected
                              ? "bg-[#141413] text-[#FAF9F6] border-[#141413]"
                              : "bg-[#FAF9F6] text-[#57554F] border-[#DFDCD4]"
                          }`}
                        >
                          {conn.code}
                        </div>
                        <div className="min-w-0">
                          <div className="text-[13px] font-medium text-[#141413] truncate">
                            {conn.name}
                          </div>
                          <div className="text-[11px] text-[#8A877E] truncate">
                            {conn.vendor} · {conn.category}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-2 align-top text-[12px] text-[#3B3A36]">
                      <div className="truncate">{conn.target_module}</div>
                      <div className="text-[10.5px] text-[#8A877E] truncate mt-0.5">
                        {conn.records_synced}
                      </div>
                    </td>

                    <td className="py-3.5 px-2 align-top">
                      <span
                        className={`inline-block font-mono text-[10.5px] px-1.5 py-0.5 rounded border truncate max-w-full ${
                          conn.permission_policy === "Blocked"
                            ? "bg-[#FDF2F2] text-[#991B1B] border-[#E7C2C2]"
                            : conn.permission_policy.startsWith("Draft")
                            ? "bg-[#FAF8F2] text-[#78350F] border-[#E6DFC8]"
                            : "bg-[#FAF9F6] text-[#3B3A36] border-[#DFDCD4]"
                        }`}
                      >
                        {conn.permission_policy}
                      </span>
                    </td>

                    <td className="py-3.5 pl-2 pr-7 align-top text-right whitespace-nowrap">
                      {isConnected ? (
                        <div>
                          <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#166534]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#15803D]" />
                            Connected
                          </span>
                          <div className="text-[10px] font-mono text-[#8A877E] mt-0.5">
                            {conn.last_synced?.split(" ")[1] || "Synced"}
                          </div>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[#78746C]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#C8C4BA]" />
                          Available
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Right Pane: Connector Governance & Action Guardrail Inspector */}
      <div className="w-full lg:w-[40%] flex flex-col min-h-0 bg-[#FAF9F6] overflow-y-auto">
        {selected ? (
          <div className="divide-y divide-[#E6E4DD]">
            {/* Detail Header */}
            <div className="p-6 space-y-3 bg-[#FAF9F6]">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-9 h-9 rounded border flex items-center justify-center font-mono text-xs font-semibold ${
                      selected.status === "Connected"
                        ? "bg-[#141413] text-[#FAF9F6] border-[#141413]"
                        : "bg-white text-[#57554F] border-[#DFDCD4]"
                    }`}
                  >
                    {selected.code}
                  </div>
                  <div>
                    <h2 className="font-serif text-[18px] text-[#141413] leading-tight">
                      {selected.name}
                    </h2>
                    <div className="text-[11px] text-[#78746C]">
                      {selected.vendor} · {selected.category}
                    </div>
                  </div>
                </div>

                <span
                  className={`font-mono text-[10.5px] font-medium px-2 py-0.5 rounded border ${
                    selected.status === "Connected"
                      ? "bg-[#F4F9F5] text-[#166534] border-[#C6DFCB]"
                      : "bg-white text-[#78746C] border-[#DFDCD4]"
                  }`}
                >
                  {selected.status.toUpperCase()}
                </span>
              </div>

              <p className="text-[12.5px] text-[#57554F] leading-relaxed">
                {selected.description}
              </p>

              {/* Primary Connector Actions */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  onClick={() => handleToggleConnection(selected)}
                  disabled={savingId === selected.id}
                  className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition cursor-pointer ${
                    selected.status === "Connected"
                      ? "border border-[#DFDCD4] bg-white text-[#3B3A36] hover:border-[#991B1B] hover:text-[#991B1B]"
                      : "bg-[#141413] text-[#FAF9F6] hover:bg-[#2B2A27]"
                  }`}
                >
                  {savingId === selected.id
                    ? "Saving..."
                    : selected.status === "Connected"
                    ? "Disconnect"
                    : "Enable Connector"}
                </button>

                {selected.status === "Connected" && (
                  <button
                    onClick={() => handleSyncNow(selected)}
                    disabled={syncingId === selected.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#DFDCD4] bg-white hover:bg-[#F5F4F0] text-xs font-medium text-[#2D2C29] transition cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 text-[#78746C] ${
                        syncingId === selected.id ? "animate-spin" : ""
                      }`}
                    />
                    {syncingId === selected.id ? "Syncing..." : "Sync Now"}
                  </button>
                )}

                <button
                  onClick={() => onOpenModule(selected.target_module)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#57554F] hover:text-[#141413] cursor-pointer ml-auto"
                >
                  Open {selected.target_module}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Connection Details */}
            <div className="p-6 space-y-3">
              <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#78746C] font-medium">
                Connection Metadata
              </div>
              <div className="bg-white border border-[#E6E4DD] rounded-md divide-y divide-[#F1EFEA] text-xs">
                <div className="px-3.5 py-2.5 flex justify-between gap-3">
                  <span className="text-[#78746C]">Destination</span>
                  <span className="font-medium text-[#141413]">
                    {selected.target_module}
                  </span>
                </div>
                <div className="px-3.5 py-2.5 flex justify-between gap-3">
                  <span className="text-[#78746C] shrink-0">Scope</span>
                  <span className="font-mono text-[11px] text-[#2D2C29] text-right truncate">
                    {selected.scope_detail}
                  </span>
                </div>
                <div className="px-3.5 py-2.5 flex justify-between gap-3">
                  <span className="text-[#78746C] shrink-0">Auth &amp; ACLs</span>
                  <span className="text-[#2D2C29] text-right">
                    {selected.auth_method}
                  </span>
                </div>
                <div className="px-3.5 py-2.5 flex justify-between gap-3">
                  <span className="text-[#78746C]">Last Synced</span>
                  <span className="font-mono text-[11px] text-[#2D2C29]">
                    {selected.last_synced || "Not synced yet"}
                  </span>
                </div>
              </div>
            </div>

            {/* Action Guardrail Policy (Claude Enterprise / Harvey Admin Gate) */}
            <div className="p-6 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#78746C] font-medium">
                  <Shield className="w-3.5 h-3.5" />
                  Action Guardrail Policy
                </div>
                {!isCCO && (
                  <span className="inline-flex items-center gap-1 text-[10.5px] text-[#92400E]">
                    <Lock className="w-3 h-3" />
                    CCO Only
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-1.5">
                {POLICY_OPTIONS.map((policy) => {
                  const active = selected.permission_policy === policy;
                  return (
                    <button
                      key={policy}
                      onClick={() => handleChangePolicy(selected, policy)}
                      className={`w-full text-left px-3.5 py-2 rounded-md border text-xs flex items-center justify-between transition cursor-pointer ${
                        active
                          ? "bg-[#141413] text-[#FAF9F6] border-[#141413] font-medium"
                          : isCCO
                          ? "bg-white text-[#3B3A36] border-[#E6E4DD] hover:border-[#9E9A90]"
                          : "bg-[#F5F4F0] text-[#8A877E] border-[#E6E4DD]"
                      }`}
                    >
                      <span>{policy}</span>
                      {active && <Check className="w-3.5 h-3.5" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Explicit Security Boundaries */}
            <div className="p-6 space-y-3">
              <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#78746C] font-medium">
                Enforced Permissions
              </div>
              <div className="bg-white border border-[#E6E4DD] rounded-md p-4 space-y-3 text-xs">
                <div className="space-y-1.5">
                  {selected.allowed_actions.map((a, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-2 text-[#2D2C29]"
                    >
                      <Check className="w-3.5 h-3.5 text-[#166534] shrink-0 mt-0.5" />
                      <span>{a}</span>
                    </div>
                  ))}
                </div>
                <div className="pt-2.5 border-t border-[#F1EFEA] space-y-1.5">
                  {selected.blocked_actions.map((b, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-2 text-[#78746C]"
                    >
                      <X className="w-3.5 h-3.5 text-[#991B1B] shrink-0 mt-0.5" />
                      <span>{b}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
