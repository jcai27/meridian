"use client";

import React, { useState } from "react";
import { Check, Edit3, Lock, Unlock, X } from "lucide-react";
import { api } from "@/lib/api";
import type {
  MasterDataResponse,
  MasterFact,
  UserRole,
} from "@/lib/types";

interface MasterDataViewProps {
  masterData: MasterDataResponse | null;
  role: UserRole;
  onMasterDataUpdated: (next: MasterDataResponse) => void;
}

type SubTab = "entities" | "facts" | "metrics" | "routing";

export function MasterDataView({
  masterData,
  role,
  onMasterDataUpdated,
}: MasterDataViewProps) {
  const [tab, setTab] = useState<SubTab>("entities");
  const [editingFactId, setEditingFactId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const isCCO = role === "Compliance Officer";

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const handleSaveFact = async (fact: MasterFact) => {
    if (!isCCO) {
      showToast("Switch to CCO role to edit locked master facts.");
      return;
    }
    setSavingId(fact.fact_id);
    try {
      const res = await api.updateMasterFact(fact.fact_id, {
        value: editValue,
      });
      onMasterDataUpdated(res.master_data);
      setEditingFactId(null);
      showToast(`Updated "${fact.label}" and logged prior value for drift tracking.`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Failed to save fact");
    } finally {
      setSavingId(null);
    }
  };

  const handleToggleLock = async (fact: MasterFact) => {
    if (!isCCO) {
      showToast("Switch to CCO role to lock or unlock canonical facts.");
      return;
    }
    setSavingId(fact.fact_id);
    try {
      const res = await api.updateMasterFact(fact.fact_id, {
        locked: !fact.locked,
      });
      onMasterDataUpdated(res.master_data);
      showToast(
        !fact.locked
          ? `Locked "${fact.label}" as canonical truth.`
          : `Unlocked "${fact.label}" for IR edits.`
      );
    } finally {
      setSavingId(null);
    }
  };

  if (!masterData) {
    return (
      <div className="flex-1 flex items-center justify-center text-xs text-[#8A877E]">
        Loading master data...
      </div>
    );
  }

  const s = masterData.summary;

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-white">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#141413] text-[#FAF9F6] text-xs px-4 py-2.5 rounded-md shadow-lg border border-[#2F2E2B] max-w-md">
          {toast}
        </div>
      )}

      {/* Editorial Header */}
      <div className="px-7 pt-6 pb-5 border-b border-[#ECEAE4] bg-white shrink-0">
        <div className="space-y-1">
          <h1 className="font-serif text-[24px] leading-tight text-[#141413]">
            Master Data &amp; Definitions
          </h1>
          <p className="text-[13px] text-[#66635B] max-w-3xl">
            Structured entity hierarchy, locked canonical facts, official
            reporting standards, and escalation owners. Keeps every DDQ, email,
            and performance cut reconciled to the same source of truth.
          </p>
        </div>
      </div>

      {/* Hairline Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-[#ECEAE4] bg-[#FAF9F6] divide-x divide-[#ECEAE4] tabular-nums shrink-0">
        <div className="px-6 py-3">
          <div className="text-[10px] uppercase tracking-[0.06em] text-[#8A877E] font-medium">
            Structured Entities
          </div>
          <div className="mt-1 text-[15px] font-semibold text-[#141413]">
            {s.entity_classes}{" "}
            <span className="text-[11px] font-normal text-[#78746C]">
              linked layers
            </span>
          </div>
        </div>
        <div className="px-6 py-3">
          <div className="text-[10px] uppercase tracking-[0.06em] text-[#8A877E] font-medium">
            Locked Master Facts
          </div>
          <div className="mt-1 text-[15px] font-semibold text-[#166534]">
            {s.locked_facts}{" "}
            <span className="text-[11px] font-normal text-[#78746C]">
              / {s.total_facts} verified
            </span>
          </div>
        </div>
        <div className="px-6 py-3">
          <div className="text-[10px] uppercase tracking-[0.06em] text-[#8A877E] font-medium">
            Reporting Standards
          </div>
          <div className="mt-1 text-[15px] font-semibold text-[#141413]">
            {s.metric_definitions}{" "}
            <span className="text-[11px] font-normal text-[#78746C]">
              enforced
            </span>
          </div>
        </div>
        <div className="px-6 py-3">
          <div className="text-[10px] uppercase tracking-[0.06em] text-[#8A877E] font-medium">
            Escalation Routes
          </div>
          <div className="mt-1 text-[15px] font-semibold text-[#141413]">
            {s.routing_rules}{" "}
            <span className="text-[11px] font-normal text-[#78746C]">
              SME owners
            </span>
          </div>
        </div>
      </div>

      {/* Segmented Sub-Navigation Pills */}
      <div className="px-7 py-3 border-b border-[#DCD8CF] bg-white shrink-0">
        <div className="inline-flex items-center gap-1 bg-[#EAE7DF] p-1 rounded-lg border border-[#DCD8CF] overflow-x-auto max-w-full">
          {(
            [
              ["entities", "Entity Hierarchy", s.entity_classes],
              ["facts", "Locked Master Facts", s.total_facts],
              ["metrics", "Reporting Standards", s.metric_definitions],
              ["routing", "Routing Rules", s.routing_rules],
            ] as [SubTab, string, number][]
          ).map(([id, label, count]) => {
            const active = tab === id;
            return (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs transition whitespace-nowrap cursor-pointer ${
                  active
                    ? "bg-white text-[#141413] font-semibold shadow-sm"
                    : "text-[#57554F] font-medium hover:text-[#141413]"
                }`}
              >
                <span>{label}</span>
                <span
                  className={`font-mono text-[10.5px] px-1.5 py-[1px] rounded ${
                    active
                      ? "bg-[#141413] text-white font-bold"
                      : "bg-[#DCD8CF] text-[#57554F] font-semibold"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto bg-[#F2F1EC] p-7">
        {/* 1. Entity Hierarchy */}
        {tab === "entities" && (
          <div className="max-w-5xl space-y-5">
            {/* Compact Visual Hierarchy Chain */}
            <div className="bg-white border border-[#E6E4DD] rounded-md p-5 space-y-3">
              <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#8A877E]">
                Canonical Object Relationship Graph
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {[
                  ["Firm", "Meridian Capital LLC"],
                  ["Fund", "Fund IV ($1.25B)"],
                  ["Deals", "18 Portfolio Companies"],
                  ["Documents", "4 Approved · 1 Draft"],
                  ["LPs", "CalPERS · Harvard · GIC"],
                  ["SEC Rules", "8 Enforced Checks"],
                ].map(([type, val], idx, arr) => (
                  <React.Fragment key={type}>
                    <div className="px-3 py-2 rounded border border-[#DFDCD4] bg-[#FAF9F6]">
                      <div className="text-[10px] font-mono uppercase text-[#8A877E]">
                        {type}
                      </div>
                      <div className="font-medium text-[#141413]">{val}</div>
                    </div>
                    {idx < arr.length - 1 && (
                      <span className="text-[#B7B3A9] font-mono text-xs">→</span>
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>

            {/* Structured Entity Table */}
            <div className="bg-white border border-[#E6E4DD] rounded-md overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#FAF9F6] border-b border-[#E6E4DD] text-[10px] font-mono uppercase tracking-[0.06em] text-[#8A877E]">
                  <tr>
                    <th className="py-2.5 pl-5 pr-3 font-medium">Entity Layer</th>
                    <th className="py-2.5 px-3 font-medium">Parent Scope</th>
                    <th className="py-2.5 px-3 font-medium">Live Records</th>
                    <th className="py-2.5 pl-3 pr-5 font-medium">Backed By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE6] text-xs">
                  {masterData.entities.map((ent) => (
                    <tr key={ent.code} className="hover:bg-[#FAF9F6]">
                      <td className="py-3.5 pl-5 pr-3 align-top">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#F2F0EB] text-[#57554F] border border-[#E6E4DD]">
                            {ent.code}
                          </span>
                          <span className="font-medium text-[#141413]">
                            {ent.entity_type}
                          </span>
                        </div>
                        <div className="mt-1 text-[12px] font-medium text-[#2D2C29]">
                          {ent.name}
                        </div>
                        <p className="mt-0.5 text-[11.5px] text-[#66635B] leading-relaxed max-w-md">
                          {ent.description}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 align-top text-[#57554F]">
                        {ent.parent || "Root Entity"}
                      </td>
                      <td className="py-3.5 px-3 align-top font-mono text-[11px] text-[#141413]">
                        {ent.record_count}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 align-top">
                        <div className="text-[#2D2C29]">{ent.source_system}</div>
                        <div className="text-[10.5px] font-mono text-[#8A877E] mt-0.5">
                          {ent.effective_period}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 2. Locked Master Facts */}
        {tab === "facts" && (
          <div className="max-w-6xl bg-white border border-[#E6E4DD] rounded-md overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#FAF9F6] border-b border-[#E6E4DD] text-[10px] font-mono uppercase tracking-[0.06em] text-[#8A877E]">
                <tr>
                  <th className="py-2.5 pl-5 pr-3 font-medium">Canonical Field</th>
                  <th className="py-2.5 px-3 font-medium">Verified Value</th>
                  <th className="py-2.5 px-3 font-medium">Entity Scope</th>
                  <th className="py-2.5 px-3 font-medium">Source &amp; Period</th>
                  <th className="py-2.5 pl-3 pr-5 font-medium text-right">
                    Control
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6] text-xs">
                {masterData.master_facts.map((fact) => {
                  const isEditing = editingFactId === fact.fact_id;
                  return (
                    <tr key={fact.fact_id} className="hover:bg-[#FAF9F6]">
                      <td className="py-3 pl-5 pr-3 align-top">
                        <div className="font-medium text-[#141413]">
                          {fact.label}
                        </div>
                        <div className="text-[10.5px] text-[#8A877E] mt-0.5">
                          {fact.group}
                        </div>
                      </td>

                      <td className="py-3 px-3 align-top max-w-md">
                        {isEditing ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              className="flex-1 rounded border border-[#141413] px-2.5 py-1 text-xs text-[#141413] focus:outline-none"
                            />
                            <button
                              onClick={() => handleSaveFact(fact)}
                              disabled={savingId === fact.fact_id}
                              className="p-1.5 rounded bg-[#141413] text-white cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => setEditingFactId(null)}
                              className="p-1.5 rounded border border-[#DFDCD4] text-[#57554F] cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <div>
                            <div className="font-medium text-[#141413]">
                              {fact.value}
                            </div>
                            {fact.prior_value && (
                              <div className="mt-1 text-[11px] text-[#92400E]">
                                Drift tracked · Prior: {fact.prior_value}
                              </div>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 align-top whitespace-nowrap">
                        <span className="font-mono text-[10.5px] px-1.5 py-0.5 rounded bg-[#F2F0EB] text-[#3B3A36] border border-[#E6E4DD]">
                          {fact.entity_scope}
                        </span>
                      </td>

                      <td className="py-3 px-3 align-top">
                        <div className="text-[#2D2C29]">{fact.source_label}</div>
                        <div className="text-[10.5px] font-mono text-[#8A877E] mt-0.5">
                          {fact.source_system} · {fact.effective_period}
                        </div>
                      </td>

                      <td className="py-3 pl-3 pr-5 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {isCCO && !isEditing && (
                            <button
                              onClick={() => {
                                setEditingFactId(fact.fact_id);
                                setEditValue(fact.value);
                              }}
                              className="p-1.5 rounded text-[#78746C] hover:text-[#141413] hover:bg-[#EAE8E1] transition cursor-pointer"
                              title="Edit master fact"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            onClick={() => handleToggleLock(fact)}
                            disabled={savingId === fact.fact_id}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border transition cursor-pointer ${
                              fact.locked
                                ? "bg-[#F4F9F5] text-[#166534] border-[#C6DFCB]"
                                : "bg-[#FAF8F2] text-[#78350F] border-[#E6DFC8]"
                            }`}
                          >
                            {fact.locked ? (
                              <>
                                <Lock className="w-3 h-3" />
                                Locked
                              </>
                            ) : (
                              <>
                                <Unlock className="w-3 h-3" />
                                Open
                              </>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* 3. Metric Definitions (Semantic Layer) */}
        {tab === "metrics" && (
          <div className="max-w-5xl bg-white border border-[#E6E4DD] rounded-md divide-y divide-[#EFECE6]">
            {masterData.metric_definitions.map((def) => (
              <div key={def.metric_id} className="p-5 space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-[14px] font-semibold text-[#141413]">
                    {def.name}
                  </h3>
                  <span className="text-[11px] font-mono text-[#166534]">
                    {def.governance}
                  </span>
                </div>
                <div className="px-3.5 py-2.5 rounded bg-[#FAF9F6] border border-[#E6E4DD] text-[12.5px] text-[#141413] leading-relaxed">
                  {def.formula}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#57554F]">
                  <span>Scope: {def.scope}</span>
                  <span className="font-mono text-[11px] text-[#78746C]">
                    {def.sec_rule}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 4. Routing & Ownership Rules */}
        {tab === "routing" && (
          <div className="max-w-5xl bg-white border border-[#E6E4DD] rounded-md overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#FAF9F6] border-b border-[#E6E4DD] text-[10px] font-mono uppercase tracking-[0.06em] text-[#8A877E]">
                <tr>
                  <th className="py-2.5 pl-5 pr-3 font-medium">Topic / Domain</th>
                  <th className="py-2.5 px-3 font-medium">Assigned Owner</th>
                  <th className="py-2.5 px-3 font-medium">Escalation Trigger</th>
                  <th className="py-2.5 pl-3 pr-5 font-medium text-right">SLA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6] text-xs">
                {masterData.routing_rules.map((r) => (
                  <tr key={r.rule_id} className="hover:bg-[#FAF9F6]">
                    <td className="py-3.5 pl-5 pr-3 font-medium text-[#141413]">
                      {r.topic}
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="font-medium text-[#141413]">
                        {r.owner_name}
                      </div>
                      <div className="text-[11px] text-[#78746C]">
                        {r.owner_role}
                      </div>
                    </td>
                    <td className="py-3.5 px-3 text-[#57554F]">{r.trigger}</td>
                    <td className="py-3.5 pl-3 pr-5 text-right font-mono text-[11px] text-[#141413] whitespace-nowrap">
                      {r.sla}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
