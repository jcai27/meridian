"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Copy,
  FileText,
  Plus,
  Send,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import type {
  CRMNoteStructured,
  Citation,
  HistoricalConflict,
  MathTrace,
  PensionPacket,
  RoutingInfo,
  RowCompliance,
} from "@/lib/types";
import { SourceViewerPanel } from "./SourceViewerPanel";
import { MathTracePanel } from "./MathTracePanel";

interface LPInquiryTicket {
  id: string;
  lp_name: string;
  channel: "Email" | "Partner Brief" | "Consultant";
  subject: string;
  received: string;
  prompt: string;
}

const PRESET_INQUIRIES: LPInquiryTicket[] = [
  {
    id: "inq_calpers_hc",
    lp_name: "CalPERS Investment Staff",
    channel: "Email",
    subject: "NA Healthcare > $50M EV Realized Cut",
    received: "Today · 10:14 AM",
    prompt:
      "What is your realized net IRR and MOIC for North American healthcare deals over $50M EV?",
  },
  {
    id: "inq_hmc_brief",
    lp_name: "Harvard Management Co.",
    channel: "Partner Brief",
    subject: "Roadshow Call Brief — Elena Vance",
    received: "Today · 9:40 AM",
    prompt:
      "Generate a 1-page Partner Meeting Brief covering Fund IV terms, verified performance, and operational talking points.",
  },
  {
    id: "inq_oregon_cyber",
    lp_name: "Oregon PERS (Mercer)",
    channel: "Consultant",
    subject: "Pen-Testing Cadence & SOC 2 Confirmation",
    received: "Yesterday · 4:22 PM",
    prompt:
      "Outline Meridian's cybersecurity program, SOC 2 certification status, endpoint monitoring, and frequency of third-party penetration testing.",
  },
  {
    id: "inq_swf_coinvest",
    lp_name: "GIC Co-Investment Desk",
    channel: "Email",
    subject: "LP Co-Investment Fee & Allocation Policy",
    received: "Yesterday · 2:05 PM",
    prompt:
      "Explain Meridian's co-investment policy, eligibility thresholds, and management fee or carried interest terms for LP co-investments.",
  },
];

interface CRMNoteEntry {
  id: string;
  account: string;
  contact: string;
  crm_system: string;
  commitment: string;
  stage: string;
  date: string;
  note: string;
  pushed: boolean;
}

const INITIAL_CRM_NOTES: CRMNoteEntry[] = [
  {
    id: "crm_calpers",
    account: "CalPERS",
    contact: "Rich Torres",
    crm_system: "Salesforce",
    commitment: "$150M",
    stage: "Operational Diligence",
    date: "Today",
    note: "Just met with Rich Torres at CalPERS in Sacramento. He loved our North American healthcare realized track record (2.55x MOIC, 23.0% Net IRR) and wants to move Meridian Fund IV into formal Operational Diligence next week. He asked us to send the Schellman SOC 2 Type II summary and Q3 2026 Investor Letter, and indicated a $150M potential commitment for Q1 close.",
    pushed: false,
  },
  {
    id: "crm_hmc",
    account: "Harvard Management Co.",
    contact: "Claire Whitman",
    crm_system: "Salesforce",
    commitment: "$100M",
    stage: "IC Review",
    date: "Yesterday",
    note: "Had a 45-minute roadshow call with Claire Whitman at Harvard Management Company alongside Elena Vance. Strong alignment on our 8% European waterfall and 3% cash GP commit. They want a quick valuation walkthrough with CFO David Chen and are targeting a $100M ticket pending IC.",
    pushed: false,
  },
  {
    id: "crm_trs",
    account: "Texas TRS",
    contact: "Hannah Morales",
    crm_system: "HubSpot",
    commitment: "$150M",
    stage: "Consultant Diligence",
    date: "2 days ago",
    note: "Intro call with Hannah Morales at Texas TRS following their October board meeting. They are allocating heavily into mid-market buyouts with 0% fee / 0% carry co-investment rights and want to review a $150M Fund IV + co-invest commitment with their consultant Albourne next week.",
    pushed: false,
  },
];

interface DraftResult {
  lp_name: string;
  subject: string;
  prompt: string;
  mode: string;
  status: string;
  draft: string;
  citations: Citation[];
  math_trace: MathTrace | null;
  routing: RoutingInfo | null;
  historical_conflict: HistoricalConflict | null;
  compliance: RowCompliance;
}

type ResearchMode = "packets" | "crm_note" | "inquiries";

export function LPDeskView() {
  const [mode, setMode] = useState<ResearchMode>("packets");

  // 1. Public Pension Packets State (List -> Full Page)
  const [packets, setPackets] = useState<PensionPacket[]>([]);
  const [openPacketId, setOpenPacketId] = useState<string | null>(null);
  const [packetPushed, setPacketPushed] = useState<Record<string, boolean>>({});

  // 2. Meeting Notes -> CRM State (List -> Full Page)
  const [crmNotes, setCrmNotes] = useState<CRMNoteEntry[]>(INITIAL_CRM_NOTES);
  const [openCrmId, setOpenCrmId] = useState<string | null>(null);
  const [creatingCrm, setCreatingCrm] = useState(false);
  const [crmSystem, setCrmSystem] = useState<string>("Salesforce");
  const [rawNote, setRawNote] = useState<string>("");
  const [crmDraft, setCrmDraft] = useState<CRMNoteStructured | null>(null);
  const [structuringNote, setStructuringNote] = useState(false);

  // 3. LP Emails & Briefs State (List -> Full Page)
  const [tickets, setTickets] = useState<LPInquiryTicket[]>(PRESET_INQUIRIES);
  const [openTicketId, setOpenTicketId] = useState<string | null>(null);
  const [draftCache, setDraftCache] = useState<Record<string, DraftResult>>({});
  const [loadingDraft, setLoadingDraft] = useState(false);
  const [activeCitation, setActiveCitation] = useState<Citation | null>(null);
  const [showSourceDrawer, setShowSourceDrawer] = useState(false);
  const [copied, setCopied] = useState(false);

  const [composingNew, setComposingNew] = useState(false);
  const [newLp, setNewLp] = useState("");
  const [newSubject, setNewSubject] = useState("");
  const [newPrompt, setNewPrompt] = useState("");

  useEffect(() => {
    api
      .getPensionPackets()
      .then((res) => setPackets(res.packets))
      .catch(() => {});
  }, []);

  const switchMode = (next: ResearchMode) => {
    setMode(next);
    setOpenPacketId(null);
    setOpenCrmId(null);
    setCreatingCrm(false);
    setOpenTicketId(null);
    setComposingNew(false);
    setShowSourceDrawer(false);
  };

  // --- CRM Helpers ---
  const openCrmEntry = async (entry: CRMNoteEntry) => {
    setOpenCrmId(entry.id);
    setCreatingCrm(false);
    setCrmSystem(entry.crm_system);
    setRawNote(entry.note);
    setStructuringNote(true);
    try {
      const res = await api.structureCrmNote({
        raw_note: entry.note,
        crm_system: entry.crm_system,
      });
      setCrmDraft(res);
    } finally {
      setStructuringNote(false);
    }
  };

  const handleStructureNote = async (noteText?: string, targetCrm?: string) => {
    const text = (noteText ?? rawNote).trim();
    if (!text) return;
    const target = targetCrm ?? crmSystem;
    setStructuringNote(true);
    try {
      const res = await api.structureCrmNote({
        raw_note: text,
        crm_system: target,
      });
      setCrmDraft(res);
      if (creatingCrm) {
        const created: CRMNoteEntry = {
          id: `crm_${Date.now()}`,
          account: res.account,
          contact: res.contact,
          crm_system: res.crm_system,
          commitment: res.estimated_commitment,
          stage: res.stage_update,
          date: "Just now",
          note: text,
          pushed: false,
        };
        setCrmNotes((prev) => [created, ...prev]);
        setOpenCrmId(created.id);
        setCreatingCrm(false);
      } else if (openCrmId) {
        setCrmNotes((prev) =>
          prev.map((n) =>
            n.id === openCrmId
              ? {
                  ...n,
                  note: text,
                  crm_system: res.crm_system,
                  account: res.account,
                  contact: res.contact,
                  commitment: res.estimated_commitment,
                  stage: res.stage_update,
                }
              : n
          )
        );
      }
    } finally {
      setStructuringNote(false);
    }
  };

  const markCrmPushed = (id: string, pushed = true) => {
    setCrmNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, pushed } : n))
    );
  };

  // --- LP Email / Brief Helpers ---
  const openTicket = async (ticket: LPInquiryTicket) => {
    setOpenTicketId(ticket.id);
    setComposingNew(false);
    setShowSourceDrawer(false);
    if (draftCache[ticket.id]) {
      setActiveCitation(draftCache[ticket.id].citations[0] || null);
      return;
    }
    setLoadingDraft(true);
    try {
      const res = await api.draftLpReply({
        lp_name: ticket.lp_name,
        subject: ticket.subject,
        prompt: ticket.prompt,
      });
      setDraftCache((prev) => ({ ...prev, [ticket.id]: res }));
      setActiveCitation(res.citations[0] || null);
    } finally {
      setLoadingDraft(false);
    }
  };

  const handleCreateInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPrompt.trim()) return;
    const created: LPInquiryTicket = {
      id: `inq_custom_${Date.now()}`,
      lp_name: newLp.trim() || "Prospective Institutional LP",
      channel: "Email",
      subject: newSubject.trim() || "Ad-Hoc LP Diligence Inquiry",
      received: "Just now",
      prompt: newPrompt.trim(),
    };
    setTickets((prev) => [created, ...prev]);
    setNewLp("");
    setNewSubject("");
    setNewPrompt("");
    await openTicket(created);
  };

  const activePacket = openPacketId
    ? packets.find((p) => p.packet_id === openPacketId) || null
    : null;
  const activeCrmEntry = openCrmId
    ? crmNotes.find((n) => n.id === openCrmId) || null
    : null;
  const activeTicket = openTicketId
    ? tickets.find((t) => t.id === openTicketId) || null
    : null;
  const activeDraft = activeTicket ? draftCache[activeTicket.id] || null : null;

  const handleCopy = () => {
    if (!activeDraft?.draft) return;
    navigator.clipboard?.writeText(activeDraft.draft);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const renderCitedDraft = (draft: DraftResult) => {
    const citByLabel = new Map<string, Citation>();
    draft.citations.forEach((c) => citByLabel.set(c.label, c));
    const parts = draft.draft.split(/(\[[^\]]+\])/g);
    return (
      <div className="text-[14.5px] text-[#2D2C29] leading-[1.85] whitespace-pre-line">
        {parts.map((part, idx) => {
          const m = part.match(/^\[([^\]]+)\]$/);
          if (m) {
            const cit =
              citByLabel.get(m[1]) ||
              draft.citations.find((c) =>
                c.label.toLowerCase().includes(m[1].toLowerCase())
              );
            if (cit) {
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setActiveCitation(cit);
                    setShowSourceDrawer(true);
                  }}
                  className="inline mx-0.5 text-[11.5px] font-mono text-[#57554F] underline decoration-[#C8C4BA] underline-offset-2 hover:text-[#141413] cursor-pointer"
                >
                  [{cit.label}]
                </button>
              );
            }
          }
          return <React.Fragment key={idx}>{part}</React.Fragment>;
        })}
      </div>
    );
  };

  // =========================================================================
  // FULL-PAGE DETAIL VIEW: PUBLIC PENSION PACKET
  // =========================================================================
  if (mode === "packets" && activePacket) {
    return (
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F2F1EC]">
        <div className="px-7 py-3.5 border-b border-[#DCD8CF] bg-white flex items-center justify-between gap-4 shrink-0">
          <button
            onClick={() => setOpenPacketId(null)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D4D0C7] bg-[#FAF9F6] hover:bg-[#EFECE6] text-xs font-semibold text-[#141413] transition cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Public Pension Packets
          </button>

          {packetPushed[activePacket.packet_id] ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#ECFDF5] border border-[#BBF7D0] text-xs font-semibold text-[#166534]">
              <Check className="w-3.5 h-3.5" />
              Logged to Salesforce
            </span>
          ) : (
            <button
              onClick={() =>
                setPacketPushed((p) => ({
                  ...p,
                  [activePacket.packet_id]: true,
                }))
              }
              className="px-4 py-1.5 rounded-lg bg-[#141413] hover:bg-[#2B2A27] text-white text-xs font-semibold cursor-pointer shadow-sm"
            >
              Log to Salesforce
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-7 py-8">
          <div className="max-w-3xl mx-auto bg-white border border-[#D8D4CA] rounded-xl shadow-[0_1px_4px_rgba(20,20,19,0.05)] p-8 sm:p-10 space-y-8">
            {/* Title & Clean Meta */}
            <div className="space-y-2.5 pb-6 border-b border-[#E6E4DD]">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="px-2 py-0.5 rounded bg-[#F3F2EC] border border-[#DCD8CF] font-mono font-bold text-[#44423D] uppercase">
                  {activePacket.page_count} Pages
                </span>
                <span className="px-2 py-0.5 rounded bg-[#F3F2EC] border border-[#DCD8CF] font-semibold text-[#57554F]">
                  {activePacket.source_connector}
                </span>
                <span className="font-mono font-medium text-[#78746C]">
                  {activePacket.meeting_date}
                </span>
              </div>
              <h1 className="font-serif text-[28px] font-semibold tracking-[-0.02em] leading-tight text-[#141413]">
                {activePacket.pension_name}
              </h1>
              <p className="text-[14px] font-medium text-[#66635B]">
                {activePacket.meeting_title}
              </p>
            </div>

            {/* Structured Key Facts Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[13px] bg-[#FAF9F6] border border-[#E6E4DD] rounded-lg p-4">
              <div>
                <div className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#66635B]">
                  PE Pacing Budget
                </div>
                <div className="mt-1 text-[#141413] font-semibold leading-snug">
                  {activePacket.pe_pacing_budget}
                </div>
              </div>
              <div>
                <div className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#66635B]">
                  Consultant
                </div>
                <div className="mt-1 text-[#141413] font-semibold">
                  {activePacket.consultant}
                </div>
                <div className="text-xs text-[#78746C] mt-0.5">
                  {activePacket.crm_status}
                </div>
              </div>
              <div>
                <div className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#66635B]">
                  Fund IV Fit
                </div>
                <div className="mt-1 text-[#15803D] font-semibold leading-snug">
                  {activePacket.mandate_fit}
                </div>
              </div>
            </div>

            {/* Plain-Text Takeaways */}
            <div className="space-y-3.5">
              <h2 className="text-[11px] font-bold uppercase tracking-[0.09em] text-[#57554F] pb-2 border-b border-[#ECEAE4]">
                Key Takeaways
              </h2>
              <div className="space-y-3.5">
                {activePacket.key_takeaways.map((item, idx) => (
                  <p
                    key={idx}
                    className="text-[14.5px] text-[#2D2C29] leading-[1.8]"
                  >
                    {item}
                  </p>
                ))}
              </div>
            </div>

            {/* Structured Managers Table */}
            <div className="space-y-3">
              <h2 className="text-[11px] font-bold uppercase tracking-[0.09em] text-[#57554F]">
                Managers Under Review
              </h2>
              <div className="border border-[#DCD8CF] rounded-lg overflow-hidden">
                <table className="w-full text-[13px] text-left border-collapse">
                  <thead className="bg-[#F3F2EC] border-b border-[#DCD8CF] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#57554F]">
                    <tr>
                      <th className="py-2.5 pl-4 pr-3">Manager / Fund</th>
                      <th className="py-2.5 px-3">Strategy</th>
                      <th className="py-2.5 px-3">Commitment</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 pl-3 pr-4 text-right">Page</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEAE4]">
                    {activePacket.recommended_managers.map((rec, i) => (
                      <tr key={i} className="hover:bg-[#FAF9F5]">
                        <td className="py-3 pl-4 pr-3 font-semibold text-[#141413]">
                          {rec.manager}
                        </td>
                        <td className="py-3 px-3 text-[#57554F]">
                          {rec.strategy}
                        </td>
                        <td className="py-3 px-3 font-mono font-semibold text-[#141413]">
                          {rec.amount}
                        </td>
                        <td className="py-3 px-3 text-[#44423D] font-medium">
                          {rec.status}
                        </td>
                        <td className="py-3 pl-3 pr-4 text-right font-mono text-xs text-[#78746C]">
                          {rec.page_ref}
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

  // =========================================================================
  // FULL-PAGE DETAIL / COMPOSER VIEW: MEETING NOTE -> CRM
  // =========================================================================
  if (mode === "crm_note" && (activeCrmEntry || creatingCrm)) {
    return (
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F2F1EC]">
        <div className="px-7 py-3.5 border-b border-[#DCD8CF] bg-white flex items-center justify-between gap-4 shrink-0">
          <button
            onClick={() => {
              setOpenCrmId(null);
              setCreatingCrm(false);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D4D0C7] bg-[#FAF9F6] hover:bg-[#EFECE6] text-xs font-semibold text-[#141413] transition cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Meeting Notes → CRM
          </button>

          {activeCrmEntry && crmDraft && (
            activeCrmEntry.pushed ? (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#ECFDF5] border border-[#BBF7D0] text-xs font-semibold text-[#166534]">
                  <Check className="w-3.5 h-3.5" />
                  Verified in {crmDraft.crm_system}
                </span>
                <button
                  onClick={() => markCrmPushed(activeCrmEntry.id, false)}
                  className="px-3 py-1.5 rounded-lg border border-[#D4D0C7] bg-white hover:bg-[#EFECE6] text-xs font-semibold text-[#141413] cursor-pointer"
                >
                  Undo
                </button>
              </div>
            ) : (
              <button
                onClick={() => markCrmPushed(activeCrmEntry.id, true)}
                className="px-4 py-1.5 rounded-lg bg-[#141413] hover:bg-[#2B2A27] text-white text-xs font-semibold cursor-pointer shadow-sm"
              >
                Approve &amp; Push to {crmDraft.crm_system}
              </button>
            )
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-7 py-8">
          <div className="max-w-3xl mx-auto bg-white border border-[#D8D4CA] rounded-xl shadow-[0_1px_4px_rgba(20,20,19,0.05)] p-8 sm:p-10 space-y-7">
            <div className="flex flex-wrap items-end justify-between gap-3 pb-5 border-b border-[#E6E4DD]">
              <div>
                <div className="inline-flex items-center gap-2 text-[11px] font-mono font-bold uppercase tracking-[0.06em] text-[#57554F]">
                  <span className="px-2 py-0.5 rounded bg-[#F3F2EC] border border-[#DCD8CF]">
                    {creatingCrm
                      ? "New CRM Entry"
                      : `${crmDraft?.crm_system || activeCrmEntry?.crm_system} · ${crmDraft?.opportunity_id || "Staged"}`}
                  </span>
                </div>
                <h1 className="font-serif text-[26px] font-semibold tracking-[-0.02em] text-[#141413] mt-2">
                  {creatingCrm
                    ? "New Meeting Note"
                    : crmDraft?.account || activeCrmEntry?.account}
                </h1>
              </div>

              <select
                value={crmSystem}
                onChange={(e) => {
                  setCrmSystem(e.target.value);
                  if (!creatingCrm && rawNote.trim()) {
                    handleStructureNote(rawNote, e.target.value);
                  }
                }}
                className="rounded-lg border border-[#D4D0C7] bg-[#FAF9F6] px-3 py-1.5 text-xs font-semibold text-[#141413]"
              >
                <option value="Salesforce">Target: Salesforce</option>
                <option value="HubSpot">Target: HubSpot</option>
                <option value="Intapp DealCloud">Target: DealCloud</option>
              </select>
            </div>

            {/* Before / After Diff Approval Table */}
            {!creatingCrm && crmDraft && (
              <div className="space-y-2.5">
                <div className="text-[11px] font-bold uppercase tracking-[0.09em] text-[#57554F]">
                  Proposed {crmDraft.crm_system} Changes (Before → After)
                </div>
                <div className="border border-[#DCD8CF] rounded-lg overflow-hidden">
                  <table className="w-full text-[13px] text-left border-collapse">
                    <thead className="bg-[#F3F2EC] border-b border-[#DCD8CF] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#57554F]">
                      <tr>
                        <th className="py-2.5 pl-4 pr-3">Field</th>
                        <th className="py-2.5 px-3">Before</th>
                        <th className="py-2.5 pl-3 pr-4">After Approval</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEAE4]">
                      <tr>
                        <td className="py-3 pl-4 pr-3 font-semibold text-[#141413]">
                          Primary Contact
                        </td>
                        <td className="py-3 px-3 text-[#78746C]">
                          {crmDraft.contact}
                        </td>
                        <td className="py-3 pl-3 pr-4 font-semibold text-[#141413]">
                          {crmDraft.contact} (Logged)
                        </td>
                      </tr>
                      <tr>
                        <td className="py-3 pl-4 pr-3 font-semibold text-[#141413]">
                          Pipeline Stage
                        </td>
                        <td className="py-3 px-3 text-[#8A877E] line-through">
                          {crmDraft.stage_update.includes("→")
                            ? crmDraft.stage_update.split("→")[0].trim()
                            : "Intro Diligence"}
                        </td>
                        <td className="py-3 pl-3 pr-4 font-semibold text-[#15803D]">
                          {crmDraft.stage_update.includes("→")
                            ? crmDraft.stage_update.split("→")[1].trim()
                            : crmDraft.stage_update}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-3 pl-4 pr-3 font-semibold text-[#141413]">
                          Est. Commitment
                        </td>
                        <td className="py-3 px-3 font-mono text-[#8A877E] line-through">
                          $100M
                        </td>
                        <td className="py-3 pl-3 pr-4 font-mono font-bold text-[#15803D]">
                          {crmDraft.estimated_commitment}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Plain Meeting Note Editor */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold uppercase tracking-[0.09em] text-[#57554F]">
                  Meeting Notes
                </label>
                <button
                  onClick={() => handleStructureNote()}
                  disabled={structuringNote || !rawNote.trim()}
                  className="text-xs font-semibold text-[#141413] underline decoration-[#C8C4BA] underline-offset-4 hover:decoration-[#141413] cursor-pointer disabled:opacity-40"
                >
                  {structuringNote
                    ? "Structuring..."
                    : creatingCrm
                    ? `Structure for ${crmSystem}`
                    : "Re-extract fields"}
                </button>
              </div>
              <textarea
                rows={5}
                value={rawNote}
                onChange={(e) => setRawNote(e.target.value)}
                placeholder="Paste or dictate rough post-meeting notes..."
                className="w-full rounded-lg border border-[#D4D0C7] bg-[#FAF9F6] focus:bg-white p-4 text-[14px] text-[#141413] leading-[1.7] focus:outline-none focus:border-[#141413] transition"
              />
            </div>

            {/* Clean Follow-Up Tasks & Attachments */}
            {!creatingCrm && crmDraft && (
              <>
                <div className="space-y-3 pt-2 border-t border-[#ECEAE4]">
                  <h2 className="text-[11px] font-bold uppercase tracking-[0.09em] text-[#57554F]">
                    Follow-Up Tasks
                  </h2>
                  <ul className="space-y-2 text-[14px] text-[#2D2C29] leading-relaxed">
                    {crmDraft.next_steps.map((step, i) => (
                      <li key={i} className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#15803D] shrink-0 mt-1" />
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-[#ECEAE4]">
                  <h2 className="text-[11px] font-bold uppercase tracking-[0.09em] text-[#57554F]">
                    Recommended Approved Attachments
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    {crmDraft.recommended_attachments.map((doc) => (
                      <span
                        key={doc}
                        className="font-mono text-xs font-medium text-[#141413] bg-[#F3F2EC] border border-[#DCD8CF] px-2.5 py-1 rounded-md"
                      >
                        {doc}
                      </span>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // FULL-PAGE DETAIL / COMPOSER VIEW: LP EMAILS & BRIEFS
  // =========================================================================
  if (mode === "inquiries" && (activeTicket || composingNew)) {
    return (
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F2F1EC] relative">
        <div className="px-7 py-3.5 border-b border-[#DCD8CF] bg-white flex items-center justify-between gap-4 shrink-0">
          <button
            onClick={() => {
              setOpenTicketId(null);
              setComposingNew(false);
              setShowSourceDrawer(false);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D4D0C7] bg-[#FAF9F6] hover:bg-[#EFECE6] text-xs font-semibold text-[#141413] transition cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to LP Emails &amp; Briefs
          </button>

          {activeTicket && (
            <div className="flex items-center gap-2">
              {(activeDraft?.citations.length || activeDraft?.math_trace) ? (
                <button
                  onClick={() => setShowSourceDrawer((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[#D4D0C7] bg-[#FAF9F6] hover:bg-[#EFECE6] text-xs font-semibold text-[#141413] cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-[#57554F]" />
                  {showSourceDrawer ? "Hide Sources" : "View Sources"}
                </button>
              ) : null}
              <button
                onClick={handleCopy}
                disabled={!activeDraft?.draft}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#141413] hover:bg-[#2B2A27] text-white text-xs font-semibold transition cursor-pointer disabled:opacity-40 shadow-sm"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy Reply
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 min-h-0 flex overflow-hidden">
          <div className="flex-1 overflow-y-auto px-7 py-8">
            {composingNew ? (
              <form
                onSubmit={handleCreateInquiry}
                className="max-w-2xl mx-auto bg-white border border-[#D8D4CA] rounded-xl shadow-[0_1px_4px_rgba(20,20,19,0.05)] p-8 space-y-5"
              >
                <div className="space-y-1 pb-4 border-b border-[#E6E4DD]">
                  <h1 className="font-serif text-[25px] font-semibold text-[#141413]">
                    New Investor Inquiry
                  </h1>
                  <p className="text-xs font-medium text-[#66635B]">
                    Meridian drafts a cited response from approved documents and
                    verified Fund IV track record data.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#44423D] mb-1">
                      Investor / LP
                    </label>
                    <input
                      type="text"
                      value={newLp}
                      onChange={(e) => setNewLp(e.target.value)}
                      placeholder="e.g., Yale Investments Office"
                      className="w-full rounded-lg border border-[#D4D0C7] px-3 py-2 text-xs text-[#141413] focus:outline-none focus:border-[#141413]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#44423D] mb-1">
                      Subject
                    </label>
                    <input
                      type="text"
                      value={newSubject}
                      onChange={(e) => setNewSubject(e.target.value)}
                      placeholder="e.g., European Track Record Cut"
                      className="w-full rounded-lg border border-[#D4D0C7] px-3 py-2 text-xs text-[#141413] focus:outline-none focus:border-[#141413]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#44423D] mb-1">
                    Question or Brief Request
                  </label>
                  <textarea
                    rows={5}
                    required
                    value={newPrompt}
                    onChange={(e) => setNewPrompt(e.target.value)}
                    placeholder="Ask any investor question..."
                    className="w-full rounded-lg border border-[#D4D0C7] p-3.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#141413] hover:bg-[#2B2A27] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Draft Reply
                  </button>
                  <button
                    type="button"
                    onClick={() => setComposingNew(false)}
                    className="px-3.5 py-2 rounded-lg border border-[#D4D0C7] text-xs font-semibold text-[#57554F] hover:bg-[#F5F4F0] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : activeTicket ? (
              <div className="max-w-3xl mx-auto bg-white border border-[#D8D4CA] rounded-xl shadow-[0_1px_4px_rgba(20,20,19,0.05)] p-8 sm:p-10 space-y-8">
                {/* Structured Title + Question Header */}
                <div className="space-y-3 pb-6 border-b border-[#E6E4DD]">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="px-2 py-0.5 rounded bg-[#F3F2EC] border border-[#DCD8CF] font-bold uppercase text-[#44423D]">
                      {activeTicket.channel}
                    </span>
                    <span className="font-semibold text-[#2D2C29]">
                      {activeTicket.lp_name}
                    </span>
                    <span className="text-[#9E9A90]">·</span>
                    <span className="text-[#78746C]">
                      {activeTicket.received}
                    </span>
                  </div>
                  <h1 className="font-serif text-[26px] font-semibold tracking-[-0.02em] leading-tight text-[#141413]">
                    {activeTicket.subject}
                  </h1>
                  <p className="text-[14px] text-[#57554F] leading-relaxed">
                    &ldquo;{activeTicket.prompt}&rdquo;
                  </p>
                </div>

                {/* Unboxed Clean Reading Draft */}
                {loadingDraft || !activeDraft ? (
                  <div className="py-10 text-xs font-medium text-[#8A877E]">
                    Drafting response from approved documents...
                  </div>
                ) : activeDraft.routing ? (
                  <div className="space-y-2 text-[14px]">
                    <div className="font-semibold text-[#78350F]">
                      Route to {activeDraft.routing.target_name}
                    </div>
                    <p className="text-[#57554F] leading-relaxed">
                      {activeDraft.routing.reason}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {renderCitedDraft(activeDraft)}

                    {activeDraft.historical_conflict && (
                      <div className="pt-4 border-t border-[#ECEAE4] text-xs font-medium text-[#78350F]">
                        Note vs. {activeDraft.historical_conflict.prior_submission}:{" "}
                        {activeDraft.historical_conflict.prior_statement} →{" "}
                        {activeDraft.historical_conflict.current_statement}
                      </div>
                    )}

                    <div className="pt-5 border-t border-[#ECEAE4] flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-semibold border ${
                          activeDraft.compliance.compliant
                            ? "bg-[#ECFDF5] text-[#166534] border-[#BBF7D0]"
                            : "bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]"
                        }`}
                      >
                        {activeDraft.compliance.compliant
                          ? "SEC Marketing Rule Passed"
                          : `${activeDraft.compliance.flag_count} Compliance Flag(s)`}
                      </span>
                      {activeDraft.citations.length > 0 && (
                        <span className="text-[#78746C] font-medium">
                          Click any citation above to open the verified source
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </div>

          {/* On-Demand Source Drawer */}
          {showSourceDrawer && activeDraft && (
            <div className="w-full max-w-md border-l border-[#DCD8CF] bg-[#FAF9F6] flex flex-col min-h-0 shrink-0 shadow-lg">
              <div className="px-4 py-3 border-b border-[#DCD8CF] bg-white flex items-center justify-between text-xs">
                <span className="font-bold uppercase tracking-[0.07em] text-[#44423D] text-[11px]">
                  Verified Source
                </span>
                <button
                  onClick={() => setShowSourceDrawer(false)}
                  className="p-1 rounded hover:bg-[#F3F2ED] text-[#57554F] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
                {activeDraft.math_trace ? (
                  <MathTracePanel trace={activeDraft.math_trace} />
                ) : (
                  <SourceViewerPanel citation={activeCitation} />
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // INDEX LIST VIEWS (HIGH-CONTRAST SEGMENTED TABS + ELEVATED WHITE TABLES)
  // =========================================================================
  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F2F1EC]">
      {/* Distinct White Header Band + Segmented Pill Navigation */}
      <div className="px-7 py-5 border-b border-[#DCD8CF] bg-white shrink-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-serif text-[25px] font-semibold tracking-[-0.02em] leading-tight text-[#141413]">
              LP Research &amp; CRM
            </h1>
            <p className="text-[12.5px] font-medium text-[#66635B] mt-1">
              Click any row to open its full brief, CRM update, or draft reply.
            </p>
          </div>

          {mode === "crm_note" && (
            <button
              onClick={() => {
                setCreatingCrm(true);
                setOpenCrmId(null);
                setRawNote("");
                setCrmDraft(null);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#141413] hover:bg-[#2B2A27] text-white text-xs font-semibold cursor-pointer shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              New Meeting Note
            </button>
          )}
          {mode === "inquiries" && (
            <button
              onClick={() => {
                setComposingNew(true);
                setOpenTicketId(null);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#141413] hover:bg-[#2B2A27] text-white text-xs font-semibold cursor-pointer shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              New Inquiry
            </button>
          )}
        </div>

        {/* Unmistakable Segmented Sub-Navigation Pills */}
        <div className="inline-flex items-center gap-1 bg-[#EAE7DF] p-1 rounded-lg border border-[#DCD8CF]">
          {(
            [
              ["packets", "Public Pension Packets", packets.length || 3],
              ["crm_note", "Meeting Notes → CRM", crmNotes.length],
              ["inquiries", "LP Emails & Briefs", tickets.length],
            ] as [ResearchMode, string, number][]
          ).map(([id, label, count]) => {
            const active = mode === id;
            return (
              <button
                key={id}
                onClick={() => switchMode(id)}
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

      {/* Elevated Table Container on Tinted Workspace Canvas */}
      <div className="flex-1 min-h-0 overflow-y-auto px-7 py-6">
        <div className="bg-white border border-[#D8D4CA] rounded-xl shadow-[0_1px_3px_rgba(20,20,19,0.05)] overflow-hidden">
          {/* TAB 1 INDEX: Public Pension Packets */}
          {mode === "packets" && (
            <table className="w-full text-[13px] text-left border-collapse">
              <thead className="bg-[#F3F2EC] border-b border-[#DCD8CF] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#57554F]">
                <tr>
                  <th className="py-3 pl-6 pr-3">Pension Plan</th>
                  <th className="py-3 px-3">Consultant</th>
                  <th className="py-3 px-3">PE Pacing Budget</th>
                  <th className="py-3 px-3 text-right">Length</th>
                  <th className="py-3 px-3 text-right">Date</th>
                  <th className="py-3 pl-3 pr-6 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEAE4]">
                {packets.map((pkt) => (
                  <tr
                    key={pkt.packet_id}
                    onClick={() => setOpenPacketId(pkt.packet_id)}
                    className="hover:bg-[#FAF9F5] cursor-pointer transition group"
                  >
                    <td className="py-4 pl-6 pr-3">
                      <div className="font-semibold text-[#141413]">
                        {pkt.pension_name}
                      </div>
                      <div className="text-xs text-[#78746C] mt-0.5 truncate max-w-md">
                        {pkt.meeting_title}
                      </div>
                    </td>
                    <td className="py-4 px-3 whitespace-nowrap">
                      <span className="inline-flex px-2 py-0.5 rounded bg-[#F5F4F0] border border-[#E2DFD7] text-xs font-medium text-[#3B3A36]">
                        {pkt.consultant}
                      </span>
                    </td>
                    <td className="py-4 px-3 font-medium text-[#141413]">
                      {pkt.pe_pacing_budget}
                    </td>
                    <td className="py-4 px-3 text-right font-mono text-xs font-semibold text-[#57554F] whitespace-nowrap">
                      {pkt.page_count} pp.
                    </td>
                    <td className="py-4 px-3 text-right font-mono text-xs text-[#78746C] whitespace-nowrap">
                      {pkt.meeting_date}
                    </td>
                    <td className="py-4 pl-3 pr-6 text-right text-[#9E9A90] group-hover:text-[#141413]">
                      <ChevronRight className="w-4 h-4 inline" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {/* TAB 2 INDEX: Meeting Notes -> CRM */}
          {mode === "crm_note" && (
            <table className="w-full text-[13px] text-left border-collapse">
              <thead className="bg-[#F3F2EC] border-b border-[#DCD8CF] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#57554F]">
                <tr>
                  <th className="py-3 pl-6 pr-3">Investor &amp; Contact</th>
                  <th className="py-3 px-3">Stage Update</th>
                  <th className="py-3 px-3">Target CRM</th>
                  <th className="py-3 px-3 text-right">Commitment</th>
                  <th className="py-3 px-3 text-right">Status</th>
                  <th className="py-3 pl-3 pr-6 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEAE4]">
                {crmNotes.map((entry) => (
                  <tr
                    key={entry.id}
                    onClick={() => openCrmEntry(entry)}
                    className="hover:bg-[#FAF9F5] cursor-pointer transition group"
                  >
                    <td className="py-4 pl-6 pr-3">
                      <div className="font-semibold text-[#141413]">
                        {entry.account}
                      </div>
                      <div className="text-xs text-[#78746C] mt-0.5">
                        {entry.contact} · {entry.date}
                      </div>
                    </td>
                    <td className="py-4 px-3 font-medium text-[#141413]">
                      {entry.stage}
                    </td>
                    <td className="py-4 px-3">
                      <span className="inline-flex px-2 py-0.5 rounded bg-[#F5F4F0] border border-[#E2DFD7] text-xs font-semibold text-[#3B3A36]">
                        {entry.crm_system}
                      </span>
                    </td>
                    <td className="py-4 px-3 text-right font-mono font-bold text-[#141413]">
                      {entry.commitment}
                    </td>
                    <td className="py-4 px-3 text-right whitespace-nowrap">
                      {entry.pushed ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#ECFDF5] border border-[#BBF7D0] text-[11px] font-semibold text-[#166534]">
                          Synced
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#FEF9C3] border border-[#FDE047] text-[11px] font-semibold text-[#854D0E]">
                          Staged
                        </span>
                      )}
                    </td>
                    <td className="py-4 pl-3 pr-6 text-right text-[#9E9A90] group-hover:text-[#141413]">
                      <ChevronRight className="w-4 h-4 inline" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {/* TAB 3 INDEX: LP Emails & Briefs */}
          {mode === "inquiries" && (
            <table className="w-full text-[13px] text-left border-collapse">
              <thead className="bg-[#F3F2EC] border-b border-[#DCD8CF] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#57554F]">
                <tr>
                  <th className="py-3 pl-6 pr-3">Investor</th>
                  <th className="py-3 px-3">Subject</th>
                  <th className="py-3 px-3">Type</th>
                  <th className="py-3 px-3 text-right">Received</th>
                  <th className="py-3 pl-3 pr-6 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEAE4]">
                {tickets.map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => openTicket(t)}
                    className="hover:bg-[#FAF9F5] cursor-pointer transition group"
                  >
                    <td className="py-4 pl-6 pr-3 font-semibold text-[#141413] whitespace-nowrap">
                      {t.lp_name}
                    </td>
                    <td className="py-4 px-3 font-medium text-[#2D2C29]">
                      {t.subject}
                    </td>
                    <td className="py-4 px-3 whitespace-nowrap">
                      <span className="inline-flex px-2 py-0.5 rounded bg-[#F5F4F0] border border-[#E2DFD7] text-[11px] font-semibold text-[#44423D]">
                        {t.channel}
                      </span>
                    </td>
                    <td className="py-4 px-3 text-right font-mono text-xs text-[#78746C] whitespace-nowrap">
                      {t.received}
                    </td>
                    <td className="py-4 pl-3 pr-6 text-right text-[#9E9A90] group-hover:text-[#141413]">
                      <ChevronRight className="w-4 h-4 inline" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
