"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  Check,
  Clock,
  FileText,
  Mail,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";

type WorkTab = "needs_you" | "working" | "handled";

interface DiffRow {
  field: string;
  before: string;
  after: string;
  evidence: string;
}

interface WorkItem {
  id: string;
  initials: string;
  title: string;
  subtitle: string;
  investor: string;
  tag: string;
  urgency?: "Today" | "Overdue" | "Before 1:00 PM";
  kind: "email_draft" | "crm_diff" | "prep_memo" | "compliance";
  why: string;
  sources: string[];
  // Email draft fields
  toLine?: string;
  channelNote?: string;
  draftBody?: string;
  // CRM diff fields
  crmSystem?: string;
  opportunityId?: string;
  diffs?: DiffRow[];
  // Prep memo fields
  meetingGoal?: string;
  memoPoints?: { heading: string; text: string; source: string }[];
  planOverview?: { label: string; value: string; source: string }[];
  // State
  tab: WorkTab;
  handledAt?: string;
  undoId?: string;
  linkedModule?: string;
}

const INITIAL_WORK_ITEMS: WorkItem[] = [
  {
    id: "mw_calpers_email",
    initials: "CP",
    title: "Send CalPERS the SOC 2 Type II & Q3 Letter before 1:00 PM",
    subtitle: "Draft ready in Outlook · Rich Torres",
    investor: "CalPERS",
    tag: "Outlook Draft",
    urgency: "Before 1:00 PM",
    kind: "email_draft",
    why: "You promised the Schellman SOC 2 summary and Q3 Investor Letter on Dec 9 and it never went out. Rich Torres is likely to raise it during today's 1:00 PM onsite.",
    sources: ["Outlook", "Salesforce", "Document Database"],
    toLine: "Rich Torres (CalPERS), copying Meketa Investment Group",
    channelNote: "Draft saved in Outlook",
    draftBody: `Rich,\n\nAhead of our 1:00 PM onsite today, attached are the two follow-up items we promised from our Sacramento call:\n\n1. Meridian Capital Partners SOC 2 Type II Executive Summary (Schellman, zero exceptions; semi-annual penetration testing by Bishop Fox).\n2. Q3 2026 Fund IV Investor Letter (reconciled 21.6% Net IRR, 28.4% Gross IRR, 2.25x TVPI, and 1.61x DPI as of September 30, 2026).\n\nLooking forward to walking through our North American healthcare realizations (23.0% Net IRR / 2.55x MOIC across 4 realized deals > $50M EV) later today.\n\nBest,\nAlex Rivera`,
    tab: "needs_you",
    linkedModule: "lp_desk",
  },
  {
    id: "mw_hmc_crm",
    initials: "HM",
    title: "Approve Salesforce debrief from 10:30 AM Harvard Mgmt Co. call",
    subtitle: "3 field changes staged · $75M → $100M",
    investor: "Harvard Management Co.",
    tag: "CRM Approval",
    urgency: "Today",
    kind: "crm_diff",
    why: "Three Salesforce fields need your approval based on your 10:30 AM call notes with Claire Whitman. Nothing writes until you click Approve.",
    sources: ["Salesforce", "Outlook Calendar", "Call Debrief"],
    crmSystem: "Salesforce",
    opportunityId: "OPP-4812",
    diffs: [
      {
        field: "Pipeline Stage",
        before: "Intro Diligence",
        after: "IC Review",
        evidence: "\"targeting a $100M ticket pending IC\"",
      },
      {
        field: "Est. Commitment",
        before: "$75M",
        after: "$100M",
        evidence: "\"targeting a $100M ticket pending IC\"",
      },
      {
        field: "Next Step",
        before: "Schedule roadshow call with Elena",
        after: "Valuation walkthrough with CFO David Chen",
        evidence: "\"want a quick valuation walkthrough with CFO David Chen\"",
      },
    ],
    tab: "needs_you",
    linkedModule: "lp_desk",
  },
  {
    id: "mw_calpers_prep",
    initials: "CP",
    title: "1:00 PM Onsite Prep Memo — CalPERS Investment Staff",
    subtitle: "1-page sourced brief · 4 sources verified",
    investor: "CalPERS",
    tag: "Meeting Prep",
    urgency: "Before 1:00 PM",
    kind: "prep_memo",
    why: "Built automatically ahead of your 1:00 PM onsite by pulling Salesforce notes, Outlook promises, Preqin profile data, and the 142-page November board packet.",
    sources: ["Preqin", "Salesforce", "Outlook", "Public Board Packet"],
    meetingGoal:
      "Lock in a target Operational Diligence sign-off date for CalPERS's $150M Fund IV commitment and close the open SOC 2 follow-up before Rich asks.",
    memoPoints: [
      {
        heading: "Why now",
        text: "CalPERS's November board packet confirmed a $14B–$16B FY27 private equity pacing budget with an explicit shift toward mid-market healthcare and software buyouts with lower fee drag.",
        source: "Board Packet p. 42",
      },
      {
        heading: "What we owe them",
        text: "Schellman SOC 2 Type II summary and Q3 2026 Investor Letter promised on Dec 9. Draft email is already queued in My Work for one-click send.",
        source: "Outlook",
      },
      {
        heading: "Watch out for",
        text: "Q2 submission stated annual penetration testing; Meridian upgraded to semi-annual testing in Q3. Flag the improvement proactively so diligence reviewers don't see it as a discrepancy.",
        source: "Q2 DDQ Archive",
      },
    ],
    planOverview: [
      { label: "Total Plan Assets", value: "$495B AUM", source: "Preqin" },
      { label: "Consultant", value: "Meketa Investment Group", source: "eVestment" },
      { label: "Target Ticket", value: "$150M (Fund IV)", source: "Salesforce" },
      { label: "Current Stage", value: "Operational Diligence", source: "Salesforce" },
    ],
    tab: "needs_you",
    linkedModule: "lp_desk",
  },
  {
    id: "mw_sec_flags",
    initials: "SC",
    title: "Resolve 2 SEC Marketing Rule flags in CalPERS DDQ",
    subtitle: "Q-06 gross-without-net · Q-07 promissory wording",
    investor: "CalPERS",
    tag: "Compliance",
    urgency: "Today",
    kind: "compliance",
    why: "Automated SEC Rule 206(4)-1 pre-flight scan caught 2 items in the CalPERS DDQ draft before export. Verified compliant replacements are ready.",
    sources: ["SEC Rule 206(4)-1", "Track Record CSV", "Q3 Investor Letter"],
    diffs: [
      {
        field: "Q-06 Performance",
        before: "\"28.4% gross IRR... top-decile returns\"",
        after: "\"21.6% Net IRR and 28.4% Gross IRR (2.25x TVPI, 1.61x DPI) with equal prominence + SEC footnote\"",
        evidence: "Rule 206(4)-1(d)(1) requires net equal to gross",
      },
      {
        field: "Q-07 Downside Risk",
        before: "\"guarantees capital preservation\"",
        after: "\"seeks to mitigate downside risk; past performance is not indicative of future results\"",
        evidence: "Rule 206(4)-1(a)(1) prohibits promissory guarantees",
      },
    ],
    tab: "needs_you",
    linkedModule: "ddqs",
  },
  {
    id: "mw_oregon_quiet",
    initials: "OR",
    title: "Check in with Oregon PERS (41 days since last touch)",
    subtitle: "Went quiet after Mercer cyber call · Draft ready",
    investor: "Oregon PERS",
    tag: "Quiet LP",
    urgency: "Overdue",
    kind: "email_draft",
    why: "No replies in Salesforce or Outlook for 41 days following the cybersecurity diligence call with Mercer. Short check-in email drafted.",
    sources: ["Salesforce", "Outlook"],
    toLine: "Oregon PERS Investment Staff, copying Mercer",
    channelNote: "Draft saved in Outlook",
    draftBody: `Hi team,\n\nChecking in following our cybersecurity diligence review with Mercer last month. We have since published our Q3 2026 Investor Letter showing 1.61x DPI and 21.6% Net IRR across Fund IV.\n\nHappy to share the updated portfolio pack or schedule 15 minutes next week ahead of your Q1 committee calendar.\n\nBest,\nAlex Rivera`,
    tab: "needs_you",
    linkedModule: "lp_desk",
  },
  {
    id: "mw_working_1",
    initials: "TX",
    title: "Waiting on CFO David Chen — Q-12 Fund V Bridge Facility",
    subtitle: "Routed via Teams · SLA 24h",
    investor: "CalPERS",
    tag: "Waiting on SME",
    kind: "email_draft",
    why: "Question Q-12 asks for Fund V subscription line terms not yet in approved documents. Routed automatically to CFO David Chen in Teams.",
    sources: ["Teams", "Master Data Routing Rules"],
    draftBody: "Pending CFO David Chen sign-off on Q-12 before inserting into CalPERS DDQ.",
    tab: "working",
    linkedModule: "ddqs",
  },
  {
    id: "mw_working_2",
    initials: "WS",
    title: "Monitoring WSIB Q4 board agenda upload",
    subtitle: "Scheduled check · Next run Fri 8:00 AM",
    investor: "WSIB",
    tag: "Scheduled Agent",
    kind: "email_draft",
    why: "Scheduled agent is watching Washington State Investment Board filings for updated private equity pacing.",
    sources: ["Public Filings", "Preqin"],
    draftBody: "Watching WSIB board portal; will brief you automatically when the next packet posts.",
    tab: "working",
    linkedModule: "home",
  },
  {
    id: "mw_handled_1",
    initials: "GI",
    title: "Sent GIC Co-Investment Fee & Allocation Policy reply",
    subtitle: "Approved by Alex Rivera · Logged to Salesforce",
    investor: "GIC Co-Investment Desk",
    tag: "Sent",
    kind: "email_draft",
    why: "Cited PPM p. 2 co-investment terms (0% fee / 0% carry for LPs ≥ $50M) and passed 8/8 SEC Marketing Rule checks.",
    sources: ["Fund IV PPM", "Outlook"],
    draftBody: "Approved and sent via Outlook with PPM Section 4.2 citation attached.",
    tab: "handled",
    handledAt: "Yesterday · 3:12 PM",
    undoId: "ACT-9041",
  },
];

const TODAY_MEETINGS = [
  {
    time: "10:30 AM",
    name: "Harvard Management Co.",
    status: "Done · Debrief ready to approve",
    itemId: "mw_hmc_crm",
    done: true,
  },
  {
    time: "1:00 PM",
    name: "CalPERS Investment Staff",
    status: "Onsite diligence · Prep memo ready",
    itemId: "mw_calpers_prep",
    done: false,
  },
  {
    time: "3:30 PM",
    name: "Texas TRS (Albourne)",
    status: "Co-invest intro · On track",
    itemId: "mw_calpers_email",
    done: false,
  },
];

interface MyWorkViewProps {
  onOpenModule: (moduleId: string) => void;
  onPendingCountChange?: (count: number) => void;
}

export function MyWorkView({
  onOpenModule,
  onPendingCountChange,
}: MyWorkViewProps) {
  const [items, setItems] = useState<WorkItem[]>(INITIAL_WORK_ITEMS);
  const [tab, setTab] = useState<WorkTab>("needs_you");
  const [selectedId, setSelectedId] = useState<string>(INITIAL_WORK_ITEMS[0].id);
  const [editingDraft, setEditingDraft] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const counts = useMemo(
    () => ({
      needs_you: items.filter((i) => i.tab === "needs_you").length,
      working: items.filter((i) => i.tab === "working").length,
      handled: items.filter((i) => i.tab === "handled").length,
    }),
    [items]
  );

  const visibleItems = useMemo(
    () => items.filter((i) => i.tab === tab),
    [items, tab]
  );

  const activeItem =
    visibleItems.find((i) => i.id === selectedId) || visibleItems[0] || null;

  const approveItem = (item: WorkItem) => {
    const undoCode = `ACT-${Math.floor(1000 + Math.random() * 9000)}`;
    setItems((prev) => {
      const next = prev.map((x) =>
        x.id === item.id
          ? {
              ...x,
              tab: "handled" as WorkTab,
              handledAt: "Just now",
              undoId: undoCode,
            }
          : x
      );
      onPendingCountChange?.(
        next.filter((i) => i.tab === "needs_you").length
      );
      return next;
    });
    setEditingDraft(false);
    showToast(`Approved & verified (${undoCode}). Moved to Handled.`);
  };

  const undoItem = (item: WorkItem) => {
    setItems((prev) => {
      const next = prev.map((x) =>
        x.id === item.id
          ? {
              ...x,
              tab: "needs_you" as WorkTab,
              handledAt: undefined,
              undoId: undefined,
            }
          : x
      );
      onPendingCountChange?.(
        next.filter((i) => i.tab === "needs_you").length
      );
      return next;
    });
    setTab("needs_you");
    setSelectedId(item.id);
    showToast(`Reverted ${item.undoId || "action"} back to Needs You.`);
  };

  const updateDraftBody = (id: string, body: string) => {
    setItems((prev) =>
      prev.map((x) => (x.id === id ? { ...x, draftBody: body } : x))
    );
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F2F1EC]">
      {toast && (
        <div className="fixed top-16 right-6 z-50 bg-[#141413] text-white text-xs font-semibold px-4 py-2.5 rounded-lg shadow-lg">
          {toast}
        </div>
      )}

      {/* Header Band */}
      <div className="px-7 py-5 border-b border-[#DCD8CF] bg-white shrink-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-serif text-[25px] font-semibold tracking-[-0.02em] leading-tight text-[#141413]">
              {counts.needs_you === 0
                ? "You're all caught up today"
                : `${counts.needs_you} things need you today`}
            </h1>
            <p className="text-[12.5px] font-medium text-[#66635B] mt-1">
              Meridian checked Outlook, Teams, Salesforce, and Preqin this
              morning. Drafts and CRM updates wait for your approval.
            </p>
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#FAF9F6] border border-[#DCD8CF] text-xs font-semibold text-[#44423D]">
            <span className="w-2 h-2 rounded-full bg-[#15803D]" />
            Watching 8 connected sources
          </div>
        </div>

        {/* Segmented Tabs */}
        <div className="inline-flex items-center gap-1 bg-[#EAE7DF] p-1 rounded-lg border border-[#DCD8CF]">
          {(
            [
              ["needs_you", "Needs you", counts.needs_you],
              ["working", "Working on it", counts.working],
              ["handled", "Handled", counts.handled],
            ] as [WorkTab, string, number][]
          ).map(([id, label, count]) => {
            const active = tab === id;
            return (
              <button
                key={id}
                onClick={() => {
                  setTab(id);
                  setEditingDraft(false);
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs transition cursor-pointer whitespace-nowrap ${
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

      {/* Main Split Workspace on Warm-Stone Canvas */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-5 p-6 overflow-hidden">
        {/* Left Rail: Today's Meetings + Action Queue */}
        <div className="w-full lg:w-[400px] shrink-0 flex flex-col gap-4 min-h-0 overflow-y-auto">
          {tab === "needs_you" && (
            <div className="bg-white border border-[#D8D4CA] rounded-xl shadow-[0_1px_3px_rgba(20,20,19,0.05)] overflow-hidden shrink-0">
              <div className="px-4 py-2.5 bg-[#F3F2EC] border-b border-[#DCD8CF] flex items-center justify-between text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#57554F]">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  Today&apos;s Meetings
                </span>
                <span className="font-mono">3</span>
              </div>
              <div className="divide-y divide-[#ECEAE4]">
                {TODAY_MEETINGS.map((m) => (
                  <button
                    key={m.time}
                    onClick={() => {
                      setTab("needs_you");
                      setSelectedId(m.itemId);
                    }}
                    className="w-full px-4 py-3 text-left hover:bg-[#FAF9F5] transition flex items-start gap-3 cursor-pointer"
                  >
                    <span className="font-mono text-[11px] font-bold text-[#57554F] w-16 shrink-0 pt-0.5">
                      {m.time}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-[#141413] truncate">
                        {m.name}
                      </div>
                      <div className="text-[11.5px] text-[#78746C] mt-0.5">
                        {m.status}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Action Queue Card */}
          <div className="bg-white border border-[#D8D4CA] rounded-xl shadow-[0_1px_3px_rgba(20,20,19,0.05)] overflow-hidden flex-1 min-h-0 flex flex-col">
            <div className="px-4 py-2.5 bg-[#F3F2EC] border-b border-[#DCD8CF] text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#57554F] shrink-0">
              {tab === "needs_you"
                ? "Ready for Your Approval"
                : tab === "working"
                ? "Agents Working in Background"
                : "Completed & Audited"}
            </div>
            <div className="divide-y divide-[#ECEAE4] overflow-y-auto flex-1">
              {visibleItems.map((item) => {
                const selected = activeItem?.id === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setSelectedId(item.id);
                      setEditingDraft(false);
                    }}
                    className={`w-full px-4 py-3.5 text-left transition flex items-start gap-3 cursor-pointer border-l-[3px] ${
                      selected
                        ? "bg-[#FAF9F5] border-l-[#141413]"
                        : "bg-white border-l-transparent hover:bg-[#FAF9F5]"
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-[#F3F2EC] border border-[#DCD8CF] text-[11px] font-mono font-bold text-[#2D2C29] flex items-center justify-center shrink-0 mt-0.5">
                      {item.initials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10.5px] font-bold uppercase tracking-[0.05em] text-[#66635B]">
                          {item.tag}
                        </span>
                        {item.urgency && item.tab === "needs_you" && (
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              item.urgency === "Overdue"
                                ? "bg-[#FEF2F2] text-[#991B1B]"
                                : "bg-[#ECFDF5] text-[#166534]"
                            }`}
                          >
                            {item.urgency}
                          </span>
                        )}
                      </div>
                      <div className="text-[13px] font-semibold text-[#141413] leading-snug mt-1">
                        {item.title}
                      </div>
                      <div className="text-[11.5px] text-[#78746C] truncate mt-0.5">
                        {item.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}
              {visibleItems.length === 0 && (
                <div className="py-12 text-center text-xs font-medium text-[#78746C]">
                  Nothing pending in this view.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Detail / Approval Sheet */}
        <div className="flex-1 min-w-0 bg-white border border-[#D8D4CA] rounded-xl shadow-[0_1px_4px_rgba(20,20,19,0.05)] flex flex-col min-h-0 overflow-hidden">
          {activeItem ? (
            <>
              <div className="px-7 py-5 border-b border-[#E6E4DD] bg-[#FAF9F6] flex flex-wrap items-start justify-between gap-3 shrink-0">
                <div className="space-y-1.5 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="px-2 py-0.5 rounded bg-[#141413] text-white font-bold uppercase tracking-[0.05em]">
                      {activeItem.tag}
                    </span>
                    <span className="font-semibold text-[#2D2C29]">
                      {activeItem.investor}
                    </span>
                    {activeItem.sources.map((src) => (
                      <span
                        key={src}
                        className="px-2 py-0.5 rounded bg-white border border-[#DCD8CF] text-[#57554F] font-medium"
                      >
                        {src}
                      </span>
                    ))}
                  </div>
                  <h2 className="font-serif text-[23px] font-semibold tracking-[-0.02em] text-[#141413] leading-snug">
                    {activeItem.title}
                  </h2>
                  <p className="text-[13px] text-[#57554F] leading-relaxed">
                    {activeItem.why}
                  </p>
                </div>

                {activeItem.linkedModule && (
                  <button
                    onClick={() => onOpenModule(activeItem.linkedModule!)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#D4D0C7] bg-white hover:bg-[#EFECE6] text-xs font-semibold text-[#141413] cursor-pointer shrink-0"
                  >
                    Open Workspace
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex-1 overflow-y-auto px-7 py-6 space-y-6">
                {/* KIND 1: PRE-WRITTEN EMAIL DRAFT */}
                {activeItem.kind === "email_draft" && activeItem.draftBody && (
                  <div className="space-y-3">
                    {activeItem.toLine && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#ECEAE4] text-xs">
                        <div>
                          <span className="font-bold uppercase tracking-[0.06em] text-[#78746C] mr-2">
                            To
                          </span>
                          <span className="font-semibold text-[#141413]">
                            {activeItem.toLine}
                          </span>
                        </div>
                        {activeItem.channelNote && (
                          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#166534]">
                            <Mail className="w-3.5 h-3.5" />
                            {activeItem.channelNote}
                          </span>
                        )}
                      </div>
                    )}

                    {editingDraft ? (
                      <textarea
                        rows={10}
                        value={activeItem.draftBody}
                        onChange={(e) =>
                          updateDraftBody(activeItem.id, e.target.value)
                        }
                        className="w-full rounded-lg border border-[#141413] p-4 text-[14px] text-[#141413] leading-[1.75] focus:outline-none"
                      />
                    ) : (
                      <div className="text-[14.5px] text-[#2D2C29] leading-[1.82] whitespace-pre-line">
                        {activeItem.draftBody}
                      </div>
                    )}
                  </div>
                )}

                {/* KIND 2: BEFORE / AFTER DIFF APPROVAL (CRM OR COMPLIANCE) */}
                {(activeItem.kind === "crm_diff" ||
                  activeItem.kind === "compliance") &&
                  activeItem.diffs && (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#57554F]">
                          Proposed Changes (Before → After)
                        </span>
                        {activeItem.opportunityId && (
                          <span className="font-mono text-xs font-semibold text-[#57554F]">
                            {activeItem.crmSystem} · {activeItem.opportunityId}
                          </span>
                        )}
                      </div>

                      <div className="border border-[#DCD8CF] rounded-xl overflow-hidden">
                        <table className="w-full text-[13px] text-left border-collapse">
                          <thead className="bg-[#F3F2EC] border-b border-[#DCD8CF] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#57554F]">
                            <tr>
                              <th className="py-2.5 pl-4 pr-3">Field</th>
                              <th className="py-2.5 px-3">Before</th>
                              <th className="py-2.5 px-3">After Approval</th>
                              <th className="py-2.5 pl-3 pr-4">Source Words</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#ECEAE4]">
                            {activeItem.diffs.map((d) => (
                              <tr key={d.field}>
                                <td className="py-3.5 pl-4 pr-3 font-semibold text-[#141413] whitespace-nowrap">
                                  {d.field}
                                </td>
                                <td className="py-3.5 px-3 text-[#8A877E] line-through">
                                  {d.before}
                                </td>
                                <td className="py-3.5 px-3 font-semibold text-[#15803D]">
                                  {d.after}
                                </td>
                                <td className="py-3.5 pl-3 pr-4 text-xs text-[#66635B] italic">
                                  {d.evidence}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="flex items-center gap-2 text-xs text-[#57554F] bg-[#FAF9F6] border border-[#E6E4DD] rounded-lg px-4 py-2.5">
                        <ShieldCheck className="w-4 h-4 text-[#15803D] shrink-0" />
                        <span>
                          Nothing writes to external systems until you approve.
                          Every write is read back to verify and logged with
                          one-click undo.
                        </span>
                      </div>
                    </div>
                  )}

                {/* KIND 3: 1-PAGE SOURCED MEETING PREP MEMO */}
                {activeItem.kind === "prep_memo" && (
                  <div className="space-y-6">
                    {activeItem.meetingGoal && (
                      <div className="rounded-xl bg-[#141413] text-white p-5 space-y-1.5">
                        <div className="text-[10.5px] font-bold uppercase tracking-[0.09em] text-[#B8B4AA]">
                          The Goal for This Meeting
                        </div>
                        <div className="text-[15px] font-medium leading-relaxed">
                          {activeItem.meetingGoal}
                        </div>
                      </div>
                    )}

                    {activeItem.planOverview && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {activeItem.planOverview.map((ov) => (
                          <div
                            key={ov.label}
                            className="p-3.5 rounded-lg bg-[#FAF9F6] border border-[#E6E4DD]"
                          >
                            <div className="text-[10px] font-bold uppercase tracking-[0.07em] text-[#78746C]">
                              {ov.label}
                            </div>
                            <div className="mt-1 text-[13.5px] font-bold text-[#141413]">
                              {ov.value}
                            </div>
                            <div className="mt-1 text-[10.5px] font-mono text-[#78746C]">
                              {ov.source}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {activeItem.memoPoints && (
                      <div className="space-y-4 pt-2 border-t border-[#ECEAE4]">
                        {activeItem.memoPoints.map((pt) => (
                          <div key={pt.heading} className="space-y-1">
                            <div className="flex items-center gap-2">
                              {pt.heading === "Watch out for" ? (
                                <AlertTriangle className="w-3.5 h-3.5 text-[#B45309]" />
                              ) : (
                                <FileText className="w-3.5 h-3.5 text-[#57554F]" />
                              )}
                              <span className="text-xs font-bold uppercase tracking-[0.07em] text-[#141413]">
                                {pt.heading}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-[#F3F2EC] border border-[#DCD8CF] font-mono text-[10px] font-semibold text-[#57554F]">
                                {pt.source}
                              </span>
                            </div>
                            <p className="text-[14px] text-[#2D2C29] leading-[1.75] pl-5">
                              {pt.text}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Sticky Approval Action Footer */}
              <div className="px-7 py-4 border-t border-[#E6E4DD] bg-[#FAF9F6] flex flex-wrap items-center justify-between gap-3 shrink-0">
                {activeItem.tab === "needs_you" ? (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      onClick={() => approveItem(activeItem)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#141413] hover:bg-[#2B2A27] text-white text-xs font-semibold cursor-pointer shadow-sm"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {activeItem.kind === "crm_diff"
                        ? `Approve & Write to ${activeItem.crmSystem}`
                        : activeItem.kind === "prep_memo"
                        ? "Mark Brief Reviewed"
                        : activeItem.kind === "compliance"
                        ? "Approve & Apply Compliant Fixes"
                        : "Approve Draft"}
                    </button>
                    {activeItem.kind === "email_draft" && (
                      <button
                        onClick={() => setEditingDraft((v) => !v)}
                        className="px-3.5 py-2 rounded-lg border border-[#D4D0C7] bg-white hover:bg-[#EFECE6] text-xs font-semibold text-[#141413] cursor-pointer"
                      >
                        {editingDraft ? "Done Editing" : "Edit Draft"}
                      </button>
                    )}
                    <button
                      onClick={() => approveItem(activeItem)}
                      className="px-3.5 py-2 rounded-lg border border-[#D4D0C7] bg-white hover:bg-[#EFECE6] text-xs font-semibold text-[#57554F] cursor-pointer"
                    >
                      Mark Done
                    </button>
                  </div>
                ) : activeItem.tab === "handled" ? (
                  <div className="flex items-center justify-between w-full gap-3">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D]">
                      <Check className="w-4 h-4" />
                      Verified &amp; logged ({activeItem.undoId || "Audited"}) ·{" "}
                      {activeItem.handledAt}
                    </span>
                    <button
                      onClick={() => undoItem(activeItem)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D4D0C7] bg-white hover:bg-[#EFECE6] text-xs font-semibold text-[#141413] cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Undo
                    </button>
                  </div>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#66635B]">
                    <Clock className="w-3.5 h-3.5" />
                    Running automatically in background — Meridian will surface
                    here when ready for approval.
                  </span>
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-xs font-medium text-[#78746C]">
              Select an item on the left to review and approve.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
