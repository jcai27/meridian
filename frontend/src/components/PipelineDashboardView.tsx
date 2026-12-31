"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronRight,
  Link2,
  Search,
} from "lucide-react";

type HealthStatus = "Gone quiet" | "Slipping" | "On track" | "Committed";

interface InvestorAlias {
  system: string;
  externalName: string;
  externalId: string;
  linked: boolean;
}

interface InvestorRecord {
  id: string;
  canonicalName: string;
  type: string;
  region: string;
  aum: string;
  consultant: string;
  stage: "Intro" | "Diligence" | "IC Scheduled" | "Committed";
  ticketM: number;
  weightedM: number;
  health: HealthStatus;
  daysSinceContact: number;
  owner: string;
  primaryContact: string;
  openPromise: string;
  lastSignal: string;
  aliases: InvestorAlias[];
}

const INITIAL_INVESTORS: InvestorRecord[] = [
  {
    id: "inv_calpers",
    canonicalName: "CalPERS",
    type: "Public Pension",
    region: "West Coast",
    aum: "$495B",
    consultant: "Meketa Investment Group",
    stage: "Diligence",
    ticketM: 150,
    weightedM: 90,
    health: "On track",
    daysSinceContact: 3,
    owner: "Alex Rivera",
    primaryContact: "Rich Torres, Managing Investment Director",
    openPromise: "Send Schellman SOC 2 Type II summary & Q3 Investor Letter before 1:00 PM onsite",
    lastSignal: "Nov board packet confirmed $14B–$16B FY27 PE pacing; moving to Operational Diligence",
    aliases: [
      { system: "Salesforce", externalName: "CalPERS — Private Equity", externalId: "OPP-4821", linked: true },
      { system: "Outlook", externalName: "Rich Torres (@calpers.ca.gov)", externalId: "Thread #184", linked: true },
      { system: "Preqin", externalName: "California Public Employees' Ret. Sys.", externalId: "LP-10421", linked: true },
      { system: "Loopio", externalName: "CalPERS Fund IV ILPA DDQ", externalId: "PRJ-2026-14", linked: true },
    ],
  },
  {
    id: "inv_hmc",
    canonicalName: "Harvard Management Co.",
    type: "Endowment",
    region: "Northeast",
    aum: "$53B",
    consultant: "Direct / Internal",
    stage: "IC Scheduled",
    ticketM: 100,
    weightedM: 75,
    health: "On track",
    daysSinceContact: 0,
    owner: "Elena Vance",
    primaryContact: "Claire Whitman, Senior Director",
    openPromise: "Schedule ASC 820 valuation walkthrough with CFO David Chen",
    lastSignal: "10:30 AM roadshow call went well; aligned on 8% European hurdle and 3% GP commit",
    aliases: [
      { system: "Salesforce", externalName: "HMC — Endowment", externalId: "OPP-4812", linked: true },
      { system: "Outlook", externalName: "Claire Whitman (@hmc.harvard.edu)", externalId: "Thread #209", linked: true },
      { system: "PitchBook", externalName: "Harvard Management Company", externalId: "PB-88120", linked: true },
      { system: "SharePoint", externalName: "HMC Roadshow Brief v3.pdf", externalId: "SP-991", linked: true },
    ],
  },
  {
    id: "inv_trs",
    canonicalName: "Texas TRS",
    type: "Public Pension",
    region: "South",
    aum: "$211B",
    consultant: "Albourne Partners",
    stage: "Diligence",
    ticketM: 150,
    weightedM: 60,
    health: "Slipping",
    daysSinceContact: 18,
    owner: "Alex Rivera",
    primaryContact: "Hannah Morales, PE Principal",
    openPromise: "Confirm 0% fee / 0% carry co-investment allocation eligibility with Albourne",
    lastSignal: "October board packet highlighted co-investment priority; waiting on consultant slot",
    aliases: [
      { system: "Salesforce", externalName: "TRS Texas", externalId: "OPP-4790", linked: true },
      { system: "Outlook", externalName: "Hannah Morales (@trs.texas.gov)", externalId: "Thread #152", linked: true },
      { system: "Preqin", externalName: "Teacher Retirement System of Texas", externalId: "LP-11092", linked: true },
      { system: "eVestment", externalName: "Texas Teachers Ret.", externalId: "EV-4410", linked: true },
    ],
  },
  {
    id: "inv_oregon",
    canonicalName: "Oregon PERS",
    type: "Public Pension",
    region: "West Coast",
    aum: "$98B",
    consultant: "Mercer",
    stage: "Intro",
    ticketM: 75,
    weightedM: 20,
    health: "Gone quiet",
    daysSinceContact: 41,
    owner: "Alex Rivera",
    primaryContact: "David Kim, Senior Investment Officer",
    openPromise: "Follow up on Mercer cybersecurity & pen-testing confirmation",
    lastSignal: "No email activity for 41 days since cyber call; check-in email drafted in My Work",
    aliases: [
      { system: "Salesforce", externalName: "Oregon Treasury / OPERF", externalId: "OPP-4744", linked: true },
      { system: "Outlook", externalName: "David Kim (@ost.state.or.us)", externalId: "Thread #119", linked: true },
      { system: "Preqin", externalName: "Oregon Public Employees Ret. Fund", externalId: "LP-10884", linked: true },
    ],
  },
  {
    id: "inv_wsib",
    canonicalName: "Washington State Inv. Board",
    type: "Public Pension",
    region: "West Coast",
    aum: "$178B",
    consultant: "Hamilton Lane",
    stage: "Intro",
    ticketM: 100,
    weightedM: 25,
    health: "Gone quiet",
    daysSinceContact: 26,
    owner: "Elena Vance",
    primaryContact: "Marcus Reed, Private Equity Director",
    openPromise: "Share industrial tech & software buyout case studies from Q3 letter",
    lastSignal: "96-page board packet showed 28% PE target; no reply since initial intro deck",
    aliases: [
      { system: "Salesforce", externalName: "WSIB", externalId: "OPP-4761", linked: true },
      { system: "Preqin", externalName: "Washington State Investment Board", externalId: "LP-10319", linked: true },
      { system: "Dakota", externalName: "WSIB — Private Markets", externalId: "DK-552", linked: true },
    ],
  },
  {
    id: "inv_gic",
    canonicalName: "GIC Private Equity",
    type: "Sovereign Wealth",
    region: "Global",
    aum: "$770B",
    consultant: "Direct / Internal",
    stage: "Committed",
    ticketM: 250,
    weightedM: 250,
    health: "Committed",
    daysSinceContact: 2,
    owner: "Elena Vance",
    primaryContact: "Wei Lin Tan, SVP Direct & Funds",
    openPromise: "None — co-investment policy reply delivered yesterday",
    lastSignal: "Closed $250M anchor commitment in Fund IV First Close; active co-invest partner",
    aliases: [
      { system: "Salesforce", externalName: "GIC Singapore", externalId: "OPP-4601", linked: true },
      { system: "Outlook", externalName: "Wei Lin Tan (@gic.com.sg)", externalId: "Thread #215", linked: true },
      { system: "Datasite", externalName: "GIC Co-Invest Data Room", externalId: "VDR-009", linked: true },
    ],
  },
];

const QUICK_VIEWS = [
  { id: "all", label: "All 6 investors", prompt: "" },
  { id: "attention", label: "Investors needing attention", prompt: "quiet slipping" },
  { id: "pensions_100", label: "Public pensions ≥ $100M", prompt: "pension 100" },
  { id: "west", label: "West Coast prospects", prompt: "west coast" },
];

interface PipelineDashboardViewProps {
  onOpenModule: (moduleId: string) => void;
}

export function PipelineDashboardView({
  onOpenModule,
}: PipelineDashboardViewProps) {
  const [investors, setInvestors] = useState<InvestorRecord[]>(INITIAL_INVESTORS);
  const [promptQuery, setPromptQuery] = useState("");
  const [activeView, setActiveView] = useState("all");
  const [openInvestorId, setOpenInvestorId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  const filtered = useMemo(() => {
    const q = promptQuery.trim().toLowerCase();
    return investors.filter((inv) => {
      if (activeView === "attention") {
        if (inv.health !== "Gone quiet" && inv.health !== "Slipping")
          return false;
      } else if (activeView === "pensions_100") {
        if (inv.type !== "Public Pension" || inv.ticketM < 100) return false;
      } else if (activeView === "west") {
        if (inv.region !== "West Coast") return false;
      }
      if (!q || activeView !== "custom") return true;
      if (q.includes("quiet")) return inv.health === "Gone quiet";
      if (q.includes("slip")) return inv.health === "Slipping";
      if (q.includes("attention"))
        return inv.health === "Gone quiet" || inv.health === "Slipping";
      if (q.includes("pension")) return inv.type === "Public Pension";
      const hay = `${inv.canonicalName} ${inv.type} ${inv.region} ${inv.consultant} ${inv.stage} ${inv.health} ${inv.owner}`.toLowerCase();
      return hay.includes(q);
    });
  }, [investors, promptQuery, activeView]);

  const stats = useMemo(() => {
    const closed = filtered
      .filter((i) => i.stage === "Committed")
      .reduce((s, i) => s + i.ticketM, 0);
    const open = filtered
      .filter((i) => i.stage !== "Committed")
      .reduce((s, i) => s + i.ticketM, 0);
    const weighted = filtered
      .filter((i) => i.stage !== "Committed")
      .reduce((s, i) => s + i.weightedM, 0);
    const quiet = filtered.filter((i) => i.health === "Gone quiet").length;
    const slipping = filtered.filter((i) => i.health === "Slipping").length;
    const onTrack = filtered.filter((i) => i.health === "On track").length;
    const committed = filtered.filter((i) => i.health === "Committed").length;
    const stages = (["Intro", "Diligence", "IC Scheduled", "Committed"] as const).map(
      (st) => {
        const list = filtered.filter((i) => i.stage === st);
        return {
          stage: st,
          count: list.length,
          amount: list.reduce((s, i) => s + i.ticketM, 0),
        };
      }
    );
    return {
      closed,
      open,
      weighted,
      quiet,
      slipping,
      onTrack,
      committed,
      needAttention: quiet + slipping,
      stages,
    };
  }, [filtered]);

  const openInvestor = openInvestorId
    ? investors.find((i) => i.id === openInvestorId) || null
    : null;

  const toggleAliasLink = (invId: string, system: string) => {
    setInvestors((prev) =>
      prev.map((inv) =>
        inv.id === invId
          ? {
              ...inv,
              aliases: inv.aliases.map((a) =>
                a.system === system ? { ...a, linked: !a.linked } : a
              ),
            }
          : inv
      )
    );
    showToast(`Updated ${system} identity link (reversible).`);
  };

  // =========================================================================
  // FULL-PAGE CANONICAL INVESTOR RECORD (ONE RECORD PER INVESTOR)
  // =========================================================================
  if (openInvestor) {
    return (
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F2F1EC]">
        {toast && (
          <div className="fixed top-16 right-6 z-50 bg-[#141413] text-white text-xs font-semibold px-4 py-2 rounded-lg shadow-lg">
            {toast}
          </div>
        )}

        <div className="px-7 py-3.5 border-b border-[#DCD8CF] bg-white flex items-center justify-between gap-4 shrink-0">
          <button
            onClick={() => setOpenInvestorId(null)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D4D0C7] bg-[#FAF9F6] hover:bg-[#EFECE6] text-xs font-semibold text-[#141413] cursor-pointer transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Pipeline Dashboard
          </button>

          <button
            onClick={() => onOpenModule("my_work")}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#141413] hover:bg-[#2B2A27] text-white text-xs font-semibold cursor-pointer shadow-sm"
          >
            Open in My Work
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-7 py-8">
          <div className="max-w-4xl mx-auto bg-white border border-[#D8D4CA] rounded-xl shadow-[0_1px_4px_rgba(20,20,19,0.05)] p-8 sm:p-10 space-y-8">
            {/* Title & Health */}
            <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-[#E6E4DD]">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="px-2 py-0.5 rounded bg-[#F3F2EC] border border-[#DCD8CF] font-bold uppercase text-[#44423D]">
                    Canonical Investor Record
                  </span>
                  <span className="font-semibold text-[#57554F]">
                    {openInvestor.type} · {openInvestor.region}
                  </span>
                </div>
                <h1 className="font-serif text-[28px] font-semibold tracking-[-0.02em] text-[#141413]">
                  {openInvestor.canonicalName}
                </h1>
                <div className="text-[13px] font-medium text-[#57554F]">
                  {openInvestor.primaryContact} · Relationship Owner:{" "}
                  <span className="text-[#141413] font-semibold">
                    {openInvestor.owner}
                  </span>
                </div>
              </div>

              <div className="text-right tabular-nums">
                <div className="text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#78746C]">
                  Target Commitment
                </div>
                <div className="text-[28px] font-bold text-[#141413]">
                  ${openInvestor.ticketM}M
                </div>
                <div className="text-xs font-semibold text-[#15803D]">
                  {openInvestor.stage}
                </div>
              </div>
            </div>

            {/* Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-[#FAF9F6] border border-[#E6E4DD] rounded-lg p-4 text-[13px]">
              <div>
                <div className="text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#66635B]">
                  Plan Assets (Preqin)
                </div>
                <div className="mt-1 font-bold text-[#141413]">
                  {openInvestor.aum}
                </div>
              </div>
              <div>
                <div className="text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#66635B]">
                  Consultant
                </div>
                <div className="mt-1 font-semibold text-[#141413]">
                  {openInvestor.consultant}
                </div>
              </div>
              <div>
                <div className="text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#66635B]">
                  Last Contact
                </div>
                <div className="mt-1 font-semibold text-[#141413]">
                  {openInvestor.daysSinceContact === 0
                    ? "Today"
                    : `${openInvestor.daysSinceContact} days ago`}{" "}
                  · {openInvestor.health}
                </div>
              </div>
            </div>

            {/* Open Promise & Latest Signal */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#57554F]">
                  Open Promise
                </div>
                <p className="text-[14px] text-[#2D2C29] leading-relaxed">
                  {openInvestor.openPromise}
                </p>
              </div>
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#57554F]">
                  Latest Signal Across Tools
                </div>
                <p className="text-[14px] text-[#2D2C29] leading-relaxed">
                  {openInvestor.lastSignal}
                </p>
              </div>
            </div>

            {/* Resolved Cross-System Aliases Table (PJ's p. 16 & p. 39!) */}
            <div className="space-y-3 pt-2 border-t border-[#ECEAE4]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#57554F]">
                    Matched Records Across Connected Systems
                  </h2>
                  <p className="text-xs text-[#78746C] mt-0.5">
                    Every connected tool calls this investor something different.
                    Meridian links them into one reversible record.
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-[#15803D]">
                  {openInvestor.aliases.filter((a) => a.linked).length} /{" "}
                  {openInvestor.aliases.length} linked
                </span>
              </div>

              <div className="border border-[#DCD8CF] rounded-lg overflow-hidden">
                <table className="w-full text-[13px] text-left border-collapse">
                  <thead className="bg-[#F3F2EC] border-b border-[#DCD8CF] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#57554F]">
                    <tr>
                      <th className="py-2.5 pl-4 pr-3">System</th>
                      <th className="py-2.5 px-3">Name in Tool</th>
                      <th className="py-2.5 px-3">Record ID</th>
                      <th className="py-2.5 pl-3 pr-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEAE4]">
                    {openInvestor.aliases.map((al) => (
                      <tr key={al.system}>
                        <td className="py-3 pl-4 pr-3 font-semibold text-[#141413]">
                          {al.system}
                        </td>
                        <td className="py-3 px-3 text-[#2D2C29]">
                          {al.externalName}
                        </td>
                        <td className="py-3 px-3 font-mono text-xs text-[#66635B]">
                          {al.externalId}
                        </td>
                        <td className="py-3 pl-3 pr-4 text-right">
                          <button
                            onClick={() =>
                              toggleAliasLink(openInvestor.id, al.system)
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer transition ${
                              al.linked
                                ? "bg-[#ECFDF5] border-[#BBF7D0] text-[#166534] hover:bg-[#FEF2F2] hover:border-[#FECACA] hover:text-[#991B1B]"
                                : "bg-[#FAF9F6] border-[#D4D0C7] text-[#57554F] hover:bg-[#141413] hover:text-white"
                            }`}
                          >
                            {al.linked ? (
                              <>
                                <Check className="w-3 h-3" />
                                Linked
                              </>
                            ) : (
                              <>
                                <Link2 className="w-3 h-3" />
                                Relink
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const maxStageAmount = Math.max(...stats.stages.map((s) => s.amount), 1);

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F2F1EC]">
      {/* Header Band Leading With The Answer */}
      <div className="px-7 py-5 border-b border-[#DCD8CF] bg-white shrink-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-serif text-[25px] font-semibold tracking-[-0.02em] leading-tight text-[#141413]">
              {stats.needAttention} of your {filtered.length} active investors
              need attention
            </h1>
            <p className="text-[12.5px] font-medium text-[#66635B] mt-1">
              Fund IV live pipeline &amp; investor health across Salesforce,
              Outlook, Preqin, and public filings.
            </p>
          </div>
        </div>

        {/* Plain-English Dashboard Customizer + Quick Filter Chips */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-[320px]">
            <Search className="w-3.5 h-3.5 text-[#66635B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={promptQuery}
              onChange={(e) => {
                setPromptQuery(e.target.value);
                setActiveView(e.target.value.trim() ? "custom" : "all");
              }}
              placeholder="Ask to reshape view (e.g. quiet LPs, West Coast)..."
              className="w-full rounded-lg border border-[#D4D0C7] bg-[#FAF9F6] focus:bg-white pl-8 pr-3 py-1.5 text-xs font-medium text-[#141413] placeholder:text-[#8A877E] focus:outline-none focus:border-[#141413]"
            />
          </div>

          <div className="inline-flex items-center gap-1 bg-[#EAE7DF] p-1 rounded-lg border border-[#DCD8CF] overflow-x-auto">
            {QUICK_VIEWS.map((v) => {
              const active = activeView === v.id;
              return (
                <button
                  key={v.id}
                  onClick={() => {
                    setActiveView(v.id);
                    setPromptQuery("");
                  }}
                  className={`px-3 py-1 rounded-md text-xs whitespace-nowrap transition cursor-pointer ${
                    active
                      ? "bg-white text-[#141413] font-semibold shadow-sm"
                      : "text-[#57554F] font-medium hover:text-[#141413]"
                  }`}
                >
                  {v.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Scrollable Elevated Cards Canvas */}
      <div className="flex-1 min-h-0 overflow-y-auto px-7 py-6 space-y-5">
        {/* Top 2 Panels: Pipeline Stage Bars + Investor Health */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 tabular-nums">
          {/* Panel 1: Pipeline Stage Bars */}
          <div className="bg-white border border-[#D8D4CA] rounded-xl shadow-[0_1px_3px_rgba(20,20,19,0.05)] overflow-hidden">
            <div className="px-5 py-3 bg-[#F3F2EC] border-b border-[#DCD8CF] text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#57554F]">
              Fund IV Pipeline
            </div>
            <div className="p-5 space-y-5">
              <div className="grid grid-cols-3 gap-4 pb-4 border-b border-[#ECEAE4]">
                <div>
                  <div className="text-[26px] font-bold tracking-[-0.02em] text-[#15803D]">
                    ${stats.closed}M
                  </div>
                  <div className="text-xs font-semibold text-[#66635B]">
                    Closed
                  </div>
                </div>
                <div>
                  <div className="text-[26px] font-bold tracking-[-0.02em] text-[#141413]">
                    ${stats.open}M
                  </div>
                  <div className="text-xs font-semibold text-[#66635B]">
                    Open Pipeline
                  </div>
                </div>
                <div>
                  <div className="text-[26px] font-bold tracking-[-0.02em] text-[#3B3A36]">
                    ${stats.weighted}M
                  </div>
                  <div className="text-xs font-semibold text-[#66635B]">
                    Weighted
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-3 items-end h-[120px] pt-2">
                {stats.stages.map((st) => {
                  const pct = Math.max(
                    12,
                    Math.round((st.amount / maxStageAmount) * 100)
                  );
                  return (
                    <div
                      key={st.stage}
                      className="flex flex-col items-center justify-end h-full gap-1.5"
                    >
                      <div className="font-mono text-xs font-bold text-[#141413]">
                        {st.amount > 0 ? `$${st.amount}M` : "—"}
                      </div>
                      <div className="w-full flex-1 flex items-end">
                        <div
                          style={{ height: `${st.amount > 0 ? pct : 6}%` }}
                          className={`w-full rounded-t-md transition-all ${
                            st.stage === "Committed"
                              ? "bg-[#15803D]"
                              : st.amount > 0
                              ? "bg-[#141413]"
                              : "bg-[#E6E4DD]"
                          }`}
                        />
                      </div>
                      <div className="text-center">
                        <div className="text-[11px] font-semibold text-[#2D2C29] leading-tight">
                          {st.stage}
                        </div>
                        <div className="text-[10px] text-[#78746C]">
                          {st.count} {st.count === 1 ? "LP" : "LPs"}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Panel 2: How Investors Are Doing */}
          <div className="bg-white border border-[#D8D4CA] rounded-xl shadow-[0_1px_3px_rgba(20,20,19,0.05)] overflow-hidden">
            <div className="px-5 py-3 bg-[#F3F2EC] border-b border-[#DCD8CF] text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#57554F]">
              How Investors Are Doing
            </div>
            <div className="p-5 space-y-5">
              {/* Segmented Health Bar */}
              <div className="space-y-3">
                <div className="flex h-2.5 rounded-full overflow-hidden gap-1 bg-[#F3F2EC]">
                  {stats.quiet > 0 && (
                    <div
                      style={{ flex: stats.quiet }}
                      className="bg-[#B91C1C] rounded-full"
                    />
                  )}
                  {stats.slipping > 0 && (
                    <div
                      style={{ flex: stats.slipping }}
                      className="bg-[#D97706] rounded-full"
                    />
                  )}
                  {stats.onTrack > 0 && (
                    <div
                      style={{ flex: stats.onTrack }}
                      className="bg-[#15803D] rounded-full"
                    />
                  )}
                  {stats.committed > 0 && (
                    <div
                      style={{ flex: stats.committed }}
                      className="bg-[#141413] rounded-full"
                    />
                  )}
                </div>

                <div className="grid grid-cols-4 gap-2">
                  <div>
                    <div className="text-[22px] font-bold text-[#141413]">
                      {stats.quiet}
                    </div>
                    <div className="text-[11px] font-semibold text-[#B91C1C]">
                      ● Gone quiet
                    </div>
                  </div>
                  <div>
                    <div className="text-[22px] font-bold text-[#141413]">
                      {stats.slipping}
                    </div>
                    <div className="text-[11px] font-semibold text-[#B45309]">
                      ● Slipping
                    </div>
                  </div>
                  <div>
                    <div className="text-[22px] font-bold text-[#141413]">
                      {stats.onTrack}
                    </div>
                    <div className="text-[11px] font-semibold text-[#15803D]">
                      ● On track
                    </div>
                  </div>
                  <div>
                    <div className="text-[22px] font-bold text-[#141413]">
                      {stats.committed}
                    </div>
                    <div className="text-[11px] font-semibold text-[#44423D]">
                      ● Committed
                    </div>
                  </div>
                </div>
              </div>

              {/* Attention List */}
              <div className="border-t border-[#ECEAE4] pt-3 divide-y divide-[#F1EFEA]">
                {filtered
                  .filter(
                    (i) => i.health === "Gone quiet" || i.health === "Slipping"
                  )
                  .map((inv) => (
                    <button
                      key={inv.id}
                      onClick={() => setOpenInvestorId(inv.id)}
                      className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#FAF9F5] px-2 -mx-2 rounded-md cursor-pointer transition"
                    >
                      <span className="text-[13px] font-semibold text-[#141413]">
                        {inv.canonicalName}
                      </span>
                      <span className="text-xs font-medium text-[#78746C]">
                        {inv.health}, {inv.daysSinceContact} days since contact
                      </span>
                    </button>
                  ))}
              </div>
            </div>
          </div>
        </div>

        {/* Full Investor Table — Click Any Row for Canonical Investor Record */}
        <div className="bg-white border border-[#D8D4CA] rounded-xl shadow-[0_1px_3px_rgba(20,20,19,0.05)] overflow-hidden">
          <div className="px-5 py-3 bg-[#FAF9F6] border-b border-[#E2DFD7] flex items-center justify-between">
            <span className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#57554F]">
              Canonical Investor Records ({filtered.length})
            </span>
            <span className="text-xs font-medium text-[#78746C]">
              Click any investor to inspect matched records across tools
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] text-left border-collapse tabular-nums">
              <thead className="bg-[#F3F2EC] border-b border-[#DCD8CF] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#57554F]">
                <tr>
                  <th className="py-3 pl-5 pr-3">Investor</th>
                  <th className="py-3 px-3">Consultant</th>
                  <th className="py-3 px-3">Stage</th>
                  <th className="py-3 px-3">Health</th>
                  <th className="py-3 px-3">Matched Tools</th>
                  <th className="py-3 px-3 text-right">Target</th>
                  <th className="py-3 pl-3 pr-5 w-8" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEAE4]">
                {filtered.map((inv) => (
                  <tr
                    key={inv.id}
                    onClick={() => setOpenInvestorId(inv.id)}
                    className="hover:bg-[#FAF9F5] cursor-pointer transition group"
                  >
                    <td className="py-3.5 pl-5 pr-3">
                      <div className="font-semibold text-[#141413]">
                        {inv.canonicalName}
                      </div>
                      <div className="text-xs text-[#78746C]">
                        {inv.type} · {inv.aum} AUM
                      </div>
                    </td>
                    <td className="py-3.5 px-3 text-[#44423D] font-medium whitespace-nowrap">
                      {inv.consultant}
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <span className="inline-flex px-2 py-0.5 rounded bg-[#F5F4F0] border border-[#E2DFD7] text-xs font-semibold text-[#2D2C29]">
                        {inv.stage}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                          inv.health === "Gone quiet"
                            ? "bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]"
                            : inv.health === "Slipping"
                            ? "bg-[#FEF9C3] text-[#854D0E] border-[#FDE047]"
                            : "bg-[#ECFDF5] text-[#166534] border-[#BBF7D0]"
                        }`}
                      >
                        {inv.health}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-xs font-mono font-semibold text-[#57554F] whitespace-nowrap">
                      {inv.aliases.length} systems linked
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono font-bold text-[#141413]">
                      ${inv.ticketM}M
                    </td>
                    <td className="py-3.5 pl-3 pr-5 text-right text-[#9E9A90] group-hover:text-[#141413]">
                      <ChevronRight className="w-4 h-4 inline" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
