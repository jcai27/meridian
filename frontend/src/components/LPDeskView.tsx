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

  const markCrmPushed = (id: string) => {
    setCrmNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, pushed: true } : n))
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
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-white">
        <div className="px-7 py-3.5 border-b border-[#ECEAE4] flex items-center justify-between gap-4 shrink-0">
          <button
            onClick={() => setOpenPacketId(null)}
            className="inline-flex items-center gap-1.5 text-xs text-[#66635B] hover:text-[#141413] transition cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Public Pension Packets
          </button>

          {packetPushed[activePacket.packet_id] ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#166534]">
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
              className="px-3.5 py-1.5 rounded-md bg-[#141413] hover:bg-[#2B2A27] text-[#FAF9F6] text-xs font-medium cursor-pointer"
            >
              Log to Salesforce
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-7 py-10">
          <div className="max-w-3xl mx-auto space-y-9">
            {/* Title & Clean Meta */}
            <div className="space-y-2 pb-6 border-b border-[#ECEAE4]">
              <div className="text-xs text-[#8A877E]">
                {activePacket.meeting_date} · {activePacket.page_count} pages ·{" "}
                {activePacket.source_connector}
              </div>
              <h1 className="font-serif text-[28px] leading-tight text-[#141413]">
                {activePacket.pension_name}
              </h1>
              <p className="text-[14px] text-[#66635B]">
                {activePacket.meeting_title}
              </p>
            </div>

            {/* Clean Unboxed Key Facts */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-[13px]">
              <div>
                <div className="text-[11px] uppercase tracking-[0.05em] text-[#8A877E]">
                  PE Pacing Budget
                </div>
                <div className="mt-1 text-[#141413] font-medium leading-snug">
                  {activePacket.pe_pacing_budget}
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-[0.05em] text-[#8A877E]">
                  Consultant
                </div>
                <div className="mt-1 text-[#141413] font-medium">
                  {activePacket.consultant}
                </div>
                <div className="text-xs text-[#8A877E] mt-0.5">
                  {activePacket.crm_status}
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-[0.05em] text-[#8A877E]">
                  Fund IV Fit
                </div>
                <div className="mt-1 text-[#166534] font-medium leading-snug">
                  {activePacket.mandate_fit}
                </div>
              </div>
            </div>

            {/* Plain-Text Takeaways */}
            <div className="space-y-3 pt-2 border-t border-[#F1EFEA]">
              <h2 className="text-xs font-medium uppercase tracking-[0.06em] text-[#8A877E]">
                Key Takeaways
              </h2>
              <div className="space-y-3.5">
                {activePacket.key_takeaways.map((item, idx) => (
                  <p
                    key={idx}
                    className="text-[14.5px] text-[#2D2C29] leading-[1.78]"
                  >
                    {item}
                  </p>
                ))}
              </div>
            </div>

            {/* Clean Borderless Managers Table */}
            <div className="space-y-3 pt-2 border-t border-[#F1EFEA]">
              <h2 className="text-xs font-medium uppercase tracking-[0.06em] text-[#8A877E]">
                Managers Under Review
              </h2>
              <table className="w-full text-[13px] text-left border-collapse">
                <thead className="border-b border-[#E6E4DD] text-[11px] text-[#8A877E]">
                  <tr>
                    <th className="py-2.5 pr-3 font-medium">Manager / Fund</th>
                    <th className="py-2.5 px-3 font-medium">Strategy</th>
                    <th className="py-2.5 px-3 font-medium">Commitment</th>
                    <th className="py-2.5 px-3 font-medium">Status</th>
                    <th className="py-2.5 pl-3 font-medium text-right">Page</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1EFEA]">
                  {activePacket.recommended_managers.map((rec, i) => (
                    <tr key={i}>
                      <td className="py-3 pr-3 font-medium text-[#141413]">
                        {rec.manager}
                      </td>
                      <td className="py-3 px-3 text-[#57554F]">
                        {rec.strategy}
                      </td>
                      <td className="py-3 px-3 font-mono text-[#141413]">
                        {rec.amount}
                      </td>
                      <td className="py-3 px-3 text-[#57554F]">{rec.status}</td>
                      <td className="py-3 pl-3 text-right font-mono text-xs text-[#8A877E]">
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
    );
  }

  // =========================================================================
  // FULL-PAGE DETAIL / COMPOSER VIEW: MEETING NOTE -> CRM
  // =========================================================================
  if (mode === "crm_note" && (activeCrmEntry || creatingCrm)) {
    return (
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-white">
        <div className="px-7 py-3.5 border-b border-[#ECEAE4] flex items-center justify-between gap-4 shrink-0">
          <button
            onClick={() => {
              setOpenCrmId(null);
              setCreatingCrm(false);
            }}
            className="inline-flex items-center gap-1.5 text-xs text-[#66635B] hover:text-[#141413] transition cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Meeting Notes → CRM
          </button>

          {activeCrmEntry && crmDraft && (
            activeCrmEntry.pushed ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#166534]">
                <Check className="w-3.5 h-3.5" />
                Synced to {crmDraft.crm_system}
              </span>
            ) : (
              <button
                onClick={() => markCrmPushed(activeCrmEntry.id)}
                className="px-3.5 py-1.5 rounded-md bg-[#141413] hover:bg-[#2B2A27] text-[#FAF9F6] text-xs font-medium cursor-pointer"
              >
                Push to {crmDraft.crm_system}
              </button>
            )
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-7 py-10">
          <div className="max-w-3xl mx-auto space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-3 pb-5 border-b border-[#ECEAE4]">
              <div>
                <div className="text-xs text-[#8A877E]">
                  {creatingCrm
                    ? "New CRM Entry"
                    : `${crmDraft?.crm_system || activeCrmEntry?.crm_system} · ${crmDraft?.opportunity_id || "Staged"}`}
                </div>
                <h1 className="font-serif text-[26px] text-[#141413] mt-0.5">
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
                className="rounded-md border border-[#DFDCD4] bg-white px-2.5 py-1.5 text-xs text-[#141413]"
              >
                <option value="Salesforce">Salesforce</option>
                <option value="HubSpot">HubSpot</option>
                <option value="Intapp DealCloud">DealCloud</option>
              </select>
            </div>

            {/* Structured Key Fields (Clean Horizontal Row) */}
            {!creatingCrm && crmDraft && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-[13px] pb-6 border-b border-[#F1EFEA]">
                <div>
                  <div className="text-[11px] uppercase tracking-[0.05em] text-[#8A877E]">
                    Primary Contact
                  </div>
                  <div className="mt-1 font-medium text-[#141413]">
                    {crmDraft.contact}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] uppercase tracking-[0.05em] text-[#8A877E]">
                    Stage Update
                  </div>
                  <div className="mt-1 font-medium text-[#166534]">
                    {crmDraft.stage_update}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] uppercase tracking-[0.05em] text-[#8A877E]">
                    Est. Commitment
                  </div>
                  <div className="mt-1 font-mono font-semibold text-[#141413]">
                    {crmDraft.estimated_commitment}
                  </div>
                </div>
              </div>
            )}

            {/* Plain Meeting Note Editor */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium uppercase tracking-[0.06em] text-[#8A877E]">
                  Meeting Notes
                </label>
                <button
                  onClick={() => handleStructureNote()}
                  disabled={structuringNote || !rawNote.trim()}
                  className="text-xs font-medium text-[#141413] underline decoration-[#C8C4BA] underline-offset-4 hover:decoration-[#141413] cursor-pointer disabled:opacity-40"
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
                className="w-full rounded-md border border-[#E6E4DD] bg-[#FAF9F6] focus:bg-white p-4 text-[14px] text-[#141413] leading-[1.7] focus:outline-none focus:border-[#141413] transition"
              />
            </div>

            {/* Clean Follow-Up Tasks & Attachments */}
            {!creatingCrm && crmDraft && (
              <>
                <div className="space-y-3 pt-2 border-t border-[#F1EFEA]">
                  <h2 className="text-xs font-medium uppercase tracking-[0.06em] text-[#8A877E]">
                    Follow-Up Tasks
                  </h2>
                  <ul className="space-y-2 text-[14px] text-[#2D2C29] leading-relaxed">
                    {crmDraft.next_steps.map((step, i) => (
                      <li key={i} className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#166534] shrink-0 mt-1" />
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#F1EFEA]">
                  <h2 className="text-xs font-medium uppercase tracking-[0.06em] text-[#8A877E]">
                    Recommended Approved Attachments
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    {crmDraft.recommended_attachments.map((doc) => (
                      <span
                        key={doc}
                        className="font-mono text-xs text-[#3B3A36] bg-[#F5F4F0] px-2.5 py-1 rounded"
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
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-white relative">
        <div className="px-7 py-3.5 border-b border-[#ECEAE4] flex items-center justify-between gap-4 shrink-0">
          <button
            onClick={() => {
              setOpenTicketId(null);
              setComposingNew(false);
              setShowSourceDrawer(false);
            }}
            className="inline-flex items-center gap-1.5 text-xs text-[#66635B] hover:text-[#141413] transition cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            LP Emails &amp; Briefs
          </button>

          {activeTicket && (
            <div className="flex items-center gap-2">
              {(activeDraft?.citations.length || activeDraft?.math_trace) ? (
                <button
                  onClick={() => setShowSourceDrawer((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#DFDCD4] bg-white hover:bg-[#F5F4F0] text-xs font-medium text-[#2D2C29] cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-[#78746C]" />
                  {showSourceDrawer ? "Hide Sources" : "View Sources"}
                </button>
              ) : null}
              <button
                onClick={handleCopy}
                disabled={!activeDraft?.draft}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#141413] hover:bg-[#2B2A27] text-[#FAF9F6] text-xs font-medium transition cursor-pointer disabled:opacity-40"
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
          <div className="flex-1 overflow-y-auto px-7 py-10">
            {composingNew ? (
              <form
                onSubmit={handleCreateInquiry}
                className="max-w-2xl mx-auto space-y-5"
              >
                <div className="space-y-1">
                  <h1 className="font-serif text-[25px] text-[#141413]">
                    New Investor Inquiry
                  </h1>
                  <p className="text-xs text-[#78746C]">
                    Meridian drafts a cited response from approved documents and
                    verified Fund IV track record data.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#57554F] mb-1">
                      Investor / LP
                    </label>
                    <input
                      type="text"
                      value={newLp}
                      onChange={(e) => setNewLp(e.target.value)}
                      placeholder="e.g., Yale Investments Office"
                      className="w-full rounded-md border border-[#DFDCD4] px-3 py-2 text-xs text-[#141413] focus:outline-none focus:border-[#141413]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#57554F] mb-1">
                      Subject
                    </label>
                    <input
                      type="text"
                      value={newSubject}
                      onChange={(e) => setNewSubject(e.target.value)}
                      placeholder="e.g., European Track Record Cut"
                      className="w-full rounded-md border border-[#DFDCD4] px-3 py-2 text-xs text-[#141413] focus:outline-none focus:border-[#141413]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-[#57554F] mb-1">
                    Question or Brief Request
                  </label>
                  <textarea
                    rows={5}
                    required
                    value={newPrompt}
                    onChange={(e) => setNewPrompt(e.target.value)}
                    placeholder="Ask any investor question..."
                    className="w-full rounded-md border border-[#DFDCD4] p-3.5 text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#141413] hover:bg-[#2B2A27] text-[#FAF9F6] text-xs font-medium cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Draft Reply
                  </button>
                  <button
                    type="button"
                    onClick={() => setComposingNew(false)}
                    className="px-3.5 py-2 rounded-md border border-[#DFDCD4] text-xs text-[#57554F] hover:bg-[#F5F4F0] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : activeTicket ? (
              <div className="max-w-3xl mx-auto space-y-8">
                {/* Clean Title + Incoming Question (Plain Typography, No Heavy Boxes) */}
                <div className="space-y-3 pb-6 border-b border-[#ECEAE4]">
                  <div className="text-xs text-[#8A877E]">
                    {activeTicket.lp_name} · {activeTicket.channel} ·{" "}
                    {activeTicket.received}
                  </div>
                  <h1 className="font-serif text-[26px] leading-tight text-[#141413]">
                    {activeTicket.subject}
                  </h1>
                  <p className="text-[14px] text-[#66635B] leading-relaxed">
                    &ldquo;{activeTicket.prompt}&rdquo;
                  </p>
                </div>

                {/* Unboxed Plain-Text Draft */}
                {loadingDraft || !activeDraft ? (
                  <div className="py-10 text-xs text-[#8A877E]">
                    Drafting response from approved documents...
                  </div>
                ) : activeDraft.routing ? (
                  <div className="space-y-2 text-[14px]">
                    <div className="font-medium text-[#78350F]">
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
                      <div className="pt-4 border-t border-[#F1EFEA] text-xs text-[#78350F]">
                        Note vs. {activeDraft.historical_conflict.prior_submission}:{" "}
                        {activeDraft.historical_conflict.prior_statement} →{" "}
                        {activeDraft.historical_conflict.current_statement}
                      </div>
                    )}

                    <div className="pt-4 border-t border-[#F1EFEA] flex flex-wrap items-center justify-between gap-2 text-xs text-[#8A877E]">
                      <span>
                        {activeDraft.compliance.compliant
                          ? "SEC Marketing Rule check passed"
                          : `${activeDraft.compliance.flag_count} compliance flag(s)`}
                      </span>
                      {activeDraft.citations.length > 0 && (
                        <span>
                          Click any citation above to inspect the source passage
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </div>

          {/* On-Demand Source Drawer (Hidden Unless User Clicks a Citation or View Sources) */}
          {showSourceDrawer && activeDraft && (
            <div className="w-full max-w-md border-l border-[#E6E4DD] bg-[#FAF9F6] flex flex-col min-h-0 shrink-0">
              <div className="px-4 py-2.5 border-b border-[#E6E4DD] bg-white flex items-center justify-between text-xs">
                <span className="font-medium text-[#141413]">
                  Verified Source
                </span>
                <button
                  onClick={() => setShowSourceDrawer(false)}
                  className="p-1 rounded hover:bg-[#F3F2ED] text-[#66635B] cursor-pointer"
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
  // INDEX LIST VIEWS (CLEAN, SCANNABLE TABLES — CLICK ANY ITEM TO OPEN)
  // =========================================================================
  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-white">
      {/* Clean Header + 3 Tabs */}
      <div className="px-7 pt-5 border-b border-[#ECEAE4] bg-white shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
          <div>
            <h1 className="font-serif text-[23px] leading-tight text-[#141413]">
              LP Research &amp; CRM
            </h1>
            <p className="text-[12.5px] text-[#78746C] mt-0.5">
              Select any item to open its full brief, CRM update, or draft
              reply.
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
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#141413] hover:bg-[#2B2A27] text-[#FAF9F6] text-xs font-medium cursor-pointer"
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
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#141413] hover:bg-[#2B2A27] text-[#FAF9F6] text-xs font-medium cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New Inquiry
            </button>
          )}
        </div>

        <div className="flex items-center gap-6 text-xs">
          {(
            [
              ["packets", `Public Pension Packets (${packets.length || 3})`],
              ["crm_note", `Meeting Notes → CRM (${crmNotes.length})`],
              ["inquiries", `LP Emails & Briefs (${tickets.length})`],
            ] as [ResearchMode, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => switchMode(id)}
              className={`py-2.5 border-b-2 transition cursor-pointer ${
                mode === id
                  ? "border-[#141413] text-[#141413] font-medium"
                  : "border-transparent text-[#78746C] hover:text-[#141413]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1 INDEX: Public Pension Packets */}
      {mode === "packets" && (
        <div className="flex-1 min-h-0 overflow-y-auto">
          <table className="w-full text-[13px] text-left border-collapse">
            <thead className="sticky top-0 bg-white border-b border-[#E6E4DD] text-[11px] text-[#8A877E]">
              <tr>
                <th className="py-3 pl-7 pr-3 font-medium">Pension Plan</th>
                <th className="py-3 px-3 font-medium">Consultant</th>
                <th className="py-3 px-3 font-medium">PE Pacing Budget</th>
                <th className="py-3 px-3 font-medium text-right">Length</th>
                <th className="py-3 px-3 font-medium text-right">Date</th>
                <th className="py-3 pl-3 pr-7 w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1EFEA]">
              {packets.map((pkt) => (
                <tr
                  key={pkt.packet_id}
                  onClick={() => setOpenPacketId(pkt.packet_id)}
                  className="hover:bg-[#FAF9F6] cursor-pointer transition group"
                >
                  <td className="py-4 pl-7 pr-3">
                    <div className="font-medium text-[#141413]">
                      {pkt.pension_name}
                    </div>
                    <div className="text-xs text-[#8A877E] mt-0.5 truncate max-w-md">
                      {pkt.meeting_title}
                    </div>
                  </td>
                  <td className="py-4 px-3 text-[#57554F] whitespace-nowrap">
                    {pkt.consultant}
                  </td>
                  <td className="py-4 px-3 text-[#2D2C29]">
                    {pkt.pe_pacing_budget}
                  </td>
                  <td className="py-4 px-3 text-right font-mono text-xs text-[#78746C] whitespace-nowrap">
                    {pkt.page_count} pp.
                  </td>
                  <td className="py-4 px-3 text-right text-xs text-[#78746C] whitespace-nowrap">
                    {pkt.meeting_date}
                  </td>
                  <td className="py-4 pl-3 pr-7 text-right text-[#B5B0A4] group-hover:text-[#141413]">
                    <ChevronRight className="w-4 h-4 inline" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 2 INDEX: Meeting Notes -> CRM */}
      {mode === "crm_note" && (
        <div className="flex-1 min-h-0 overflow-y-auto">
          <table className="w-full text-[13px] text-left border-collapse">
            <thead className="sticky top-0 bg-white border-b border-[#E6E4DD] text-[11px] text-[#8A877E]">
              <tr>
                <th className="py-3 pl-7 pr-3 font-medium">Investor &amp; Contact</th>
                <th className="py-3 px-3 font-medium">Stage Update</th>
                <th className="py-3 px-3 font-medium">Target CRM</th>
                <th className="py-3 px-3 font-medium text-right">Commitment</th>
                <th className="py-3 px-3 font-medium text-right">Status</th>
                <th className="py-3 pl-3 pr-7 w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1EFEA]">
              {crmNotes.map((entry) => (
                <tr
                  key={entry.id}
                  onClick={() => openCrmEntry(entry)}
                  className="hover:bg-[#FAF9F6] cursor-pointer transition group"
                >
                  <td className="py-4 pl-7 pr-3">
                    <div className="font-medium text-[#141413]">
                      {entry.account}
                    </div>
                    <div className="text-xs text-[#8A877E] mt-0.5">
                      {entry.contact} · {entry.date}
                    </div>
                  </td>
                  <td className="py-4 px-3 text-[#2D2C29]">{entry.stage}</td>
                  <td className="py-4 px-3 text-[#57554F]">
                    {entry.crm_system}
                  </td>
                  <td className="py-4 px-3 text-right font-mono font-medium text-[#141413]">
                    {entry.commitment}
                  </td>
                  <td className="py-4 px-3 text-right text-xs whitespace-nowrap">
                    {entry.pushed ? (
                      <span className="text-[#166534] font-medium">Synced</span>
                    ) : (
                      <span className="text-[#78746C]">Staged</span>
                    )}
                  </td>
                  <td className="py-4 pl-3 pr-7 text-right text-[#B5B0A4] group-hover:text-[#141413]">
                    <ChevronRight className="w-4 h-4 inline" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3 INDEX: LP Emails & Briefs */}
      {mode === "inquiries" && (
        <div className="flex-1 min-h-0 overflow-y-auto">
          <table className="w-full text-[13px] text-left border-collapse">
            <thead className="sticky top-0 bg-white border-b border-[#E6E4DD] text-[11px] text-[#8A877E]">
              <tr>
                <th className="py-3 pl-7 pr-3 font-medium">Investor</th>
                <th className="py-3 px-3 font-medium">Subject</th>
                <th className="py-3 px-3 font-medium">Type</th>
                <th className="py-3 px-3 font-medium text-right">Received</th>
                <th className="py-3 pl-3 pr-7 w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1EFEA]">
              {tickets.map((t) => (
                <tr
                  key={t.id}
                  onClick={() => openTicket(t)}
                  className="hover:bg-[#FAF9F6] cursor-pointer transition group"
                >
                  <td className="py-4 pl-7 pr-3 font-medium text-[#141413] whitespace-nowrap">
                    {t.lp_name}
                  </td>
                  <td className="py-4 px-3 text-[#2D2C29]">{t.subject}</td>
                  <td className="py-4 px-3 text-xs text-[#78746C] whitespace-nowrap">
                    {t.channel}
                  </td>
                  <td className="py-4 px-3 text-right text-xs text-[#78746C] whitespace-nowrap">
                    {t.received}
                  </td>
                  <td className="py-4 pl-3 pr-7 text-right text-[#B5B0A4] group-hover:text-[#141413]">
                    <ChevronRight className="w-4 h-4 inline" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
