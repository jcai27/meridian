"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  Copy,
  FileText,
  Plus,
  Send,
  Upload,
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

const SAMPLE_CRM_NOTES = [
  {
    label: "CalPERS (Rich Torres)",
    note: "Just met with Rich Torres at CalPERS in Sacramento. He loved our North American healthcare realized track record (2.55x MOIC, 23.0% Net IRR) and wants to move Meridian Fund IV into formal Operational Diligence next week. He asked us to send the Schellman SOC 2 Type II summary and Q3 2026 Investor Letter, and indicated a $150M potential commitment for Q1 close.",
  },
  {
    label: "Harvard Mgmt Co.",
    note: "Had a 45-minute roadshow call with Claire Whitman at Harvard Management Company alongside Elena Vance. Strong alignment on our 8% European waterfall and 3% cash GP commit. They want a quick valuation walkthrough with CFO David Chen and are targeting a $100M ticket pending IC.",
  },
  {
    label: "Texas TRS",
    note: "Intro call with Hannah Morales at Texas TRS following their October board meeting. They are allocating heavily into mid-market buyouts with 0% fee / 0% carry co-investment rights and want to review a $150M Fund IV + co-invest commitment with their consultant Albourne next week.",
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

  // 1. Public Pension Packets State
  const [packets, setPackets] = useState<PensionPacket[]>([]);
  const [selectedPacketId, setSelectedPacketId] =
    useState<string>("pkt_calpers_nov26");
  const [packetPushed, setPacketPushed] = useState<Record<string, boolean>>({});

  // 2. Meeting Note -> Salesforce CRM State
  const [crmSystem, setCrmSystem] = useState<string>("Salesforce");
  const [rawNote, setRawNote] = useState<string>(SAMPLE_CRM_NOTES[0].note);
  const [crmDraft, setCrmDraft] = useState<CRMNoteStructured | null>(null);
  const [structuringNote, setStructuringNote] = useState(false);
  const [pushedCrm, setPushedCrm] = useState(false);

  // 3. LP Emails & Partner Briefs State
  const [tickets, setTickets] = useState<LPInquiryTicket[]>(PRESET_INQUIRIES);
  const [selectedId, setSelectedId] = useState<string>(PRESET_INQUIRIES[0].id);
  const [draftCache, setDraftCache] = useState<Record<string, DraftResult>>({});
  const [loading, setLoading] = useState(false);
  const [activeCitation, setActiveCitation] = useState<Citation | null>(null);
  const [copied, setCopied] = useState(false);

  const [composingNew, setComposingNew] = useState(false);
  const [newLp, setNewLp] = useState("");
  const [newSubject, setNewSubject] = useState("");
  const [newPrompt, setNewPrompt] = useState("");

  useEffect(() => {
    api
      .getPensionPackets()
      .then((res) => {
        setPackets(res.packets);
        if (res.packets[0]) setSelectedPacketId(res.packets[0].packet_id);
      })
      .catch(() => {});
  }, []);

  const activeTicket =
    tickets.find((t) => t.id === selectedId) || tickets[0];
  const activeDraft = draftCache[activeTicket.id] || null;

  const generateDraft = async (ticket: LPInquiryTicket) => {
    setLoading(true);
    try {
      const res = await api.draftLpReply({
        lp_name: ticket.lp_name,
        subject: ticket.subject,
        prompt: ticket.prompt,
      });
      setDraftCache((prev) => ({ ...prev, [ticket.id]: res }));
      setActiveCitation(res.citations[0] || null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (mode !== "inquiries" || !activeTicket) return;
    if (draftCache[activeTicket.id]) {
      setActiveCitation(draftCache[activeTicket.id].citations[0] || null);
    } else {
      generateDraft(activeTicket);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, mode]);

  const handleStructureNote = async (noteText?: string, targetCrm?: string) => {
    const text = (noteText ?? rawNote).trim();
    if (!text) return;
    setStructuringNote(true);
    setPushedCrm(false);
    try {
      const res = await api.structureCrmNote({
        raw_note: text,
        crm_system: targetCrm ?? crmSystem,
      });
      setCrmDraft(res);
    } finally {
      setStructuringNote(false);
    }
  };

  useEffect(() => {
    if (mode === "crm_note" && !crmDraft) {
      handleStructureNote();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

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
    setSelectedId(created.id);
    setComposingNew(false);
    setNewLp("");
    setNewSubject("");
    setNewPrompt("");
  };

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
      <div className="text-[13px] text-[#2D2C29] leading-[1.72] whitespace-pre-line">
        {parts.map((part, idx) => {
          const m = part.match(/^\[([^\]]+)\]$/);
          if (m) {
            const cit =
              citByLabel.get(m[1]) ||
              draft.citations.find((c) =>
                c.label.toLowerCase().includes(m[1].toLowerCase())
              );
            if (cit) {
              const isSelected = activeCitation?.id === cit.id;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveCitation(cit)}
                  className={`inline-flex items-center mx-0.5 px-1.5 py-[1px] rounded-[3px] text-[10.5px] font-mono border transition cursor-pointer ${
                    isSelected
                      ? "bg-[#141413] text-white border-[#141413]"
                      : "bg-[#F3F2ED] text-[#3B3A36] border-[#DCD9D0] hover:bg-[#141413] hover:text-white"
                  }`}
                >
                  {cit.label}
                </button>
              );
            }
          }
          return <React.Fragment key={idx}>{part}</React.Fragment>;
        })}
      </div>
    );
  };

  const activePacket =
    packets.find((p) => p.packet_id === selectedPacketId) || packets[0] || null;

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-white">
      {/* Unified Sub-Navigation Header for LP Research & CRM */}
      <div className="px-6 pt-4 border-b border-[#E6E4DD] bg-white shrink-0">
        <div className="flex flex-wrap items-end justify-between gap-3 pb-3">
          <div>
            <h1 className="font-serif text-[22px] leading-tight text-[#141413]">
              LP Research &amp; CRM
            </h1>
            <p className="text-[12.5px] text-[#66635B] mt-0.5">
              Analyze public pension board packets, push post-meeting notes to
              Salesforce or HubSpot, and draft cited LP replies.
            </p>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-mono text-[#78746C]">
            <span className="text-[#166534]">● Salesforce</span>
            <span>·</span>
            <span className="text-[#166534]">● Preqin</span>
            <span>·</span>
            <span className="text-[#166534]">● PitchBook</span>
            <span>·</span>
            <span className="text-[#166534]">● Outlook</span>
          </div>
        </div>

        <div className="flex items-center gap-6 text-xs">
          {(
            [
              ["packets", `Public Pension Packets (${packets.length || 3})`],
              ["crm_note", "Meeting Note → CRM"],
              ["inquiries", `LP Emails & Briefs (${tickets.length})`],
            ] as [ResearchMode, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setMode(id)}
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

      {/* MODE 1: Public Pension Board Packet Analyzer */}
      {mode === "packets" && (
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Left List of Public Pension Packets */}
          <div className="w-[310px] shrink-0 border-r border-[#E6E4DD] bg-[#FAF9F6] flex flex-col min-h-0">
            <div className="px-4 py-3 border-b border-[#E6E4DD] text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#8A877E]">
              Recent Public Board Filings
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[#ECEAE4]">
              {packets.map((pkt) => {
                const selected = activePacket?.packet_id === pkt.packet_id;
                return (
                  <button
                    key={pkt.packet_id}
                    onClick={() => setSelectedPacketId(pkt.packet_id)}
                    className={`w-full text-left px-4 py-3.5 transition cursor-pointer border-l-2 ${
                      selected
                        ? "bg-white border-l-[#141413]"
                        : "bg-transparent border-l-transparent hover:bg-[#F3F2ED]"
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10.5px] font-mono text-[#78746C]">
                      <span>{pkt.page_count} PAGES</span>
                      <span>{pkt.meeting_date}</span>
                    </div>
                    <div className="mt-1 text-[13px] font-medium text-[#141413] leading-snug">
                      {pkt.pension_name}
                    </div>
                    <div className="mt-1 text-[11px] text-[#66635B] truncate">
                      Consultant: {pkt.consultant}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Extracted Intelligence Brief */}
          <div className="flex-1 min-w-0 overflow-y-auto bg-white p-7">
            {activePacket && (
              <div className="max-w-4xl space-y-6">
                <div className="pb-5 border-b border-[#ECEAE4] flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#78746C]">
                      <FileText className="w-3.5 h-3.5" />
                      <span>{activePacket.page_count}-PAGE PUBLIC PACKET</span>
                      <span>·</span>
                      <span>{activePacket.source_connector}</span>
                      <span>·</span>
                      <span>{activePacket.meeting_date}</span>
                    </div>
                    <h2 className="font-serif text-[22px] text-[#141413]">
                      {activePacket.pension_name}
                    </h2>
                    <div className="text-[12.5px] text-[#57554F]">
                      {activePacket.meeting_title}
                    </div>
                  </div>

                  {packetPushed[activePacket.packet_id] ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#F4F9F5] border border-[#C6DFCB] text-[#166534] text-xs font-medium">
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
                      Log Intelligence to Salesforce
                    </button>
                  )}
                </div>

                {/* Extracted Pacing, Consultant & Mandate Fit */}
                <div className="grid grid-cols-1 md:grid-cols-3 border border-[#E6E4DD] rounded-md bg-[#FAF9F6] divide-y md:divide-y-0 md:divide-x divide-[#E6E4DD] text-xs">
                  <div className="p-4 space-y-1">
                    <div className="text-[10px] font-mono uppercase text-[#8A877E]">
                      PE Pacing Budget
                    </div>
                    <div className="font-medium text-[#141413] leading-snug">
                      {activePacket.pe_pacing_budget}
                    </div>
                  </div>
                  <div className="p-4 space-y-1">
                    <div className="text-[10px] font-mono uppercase text-[#8A877E]">
                      Investment Consultant
                    </div>
                    <div className="font-medium text-[#141413]">
                      {activePacket.consultant}
                    </div>
                    <div className="text-[11px] text-[#78746C]">
                      {activePacket.crm_status}
                    </div>
                  </div>
                  <div className="p-4 space-y-1">
                    <div className="text-[10px] font-mono uppercase text-[#8A877E]">
                      Meridian Fund IV Fit
                    </div>
                    <div className="font-medium text-[#166534] leading-snug">
                      {activePacket.mandate_fit}
                    </div>
                  </div>
                </div>

                {/* Recommended Managers Table */}
                <div className="space-y-2">
                  <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#78746C] font-medium">
                    Managers Recommended / Under Review in Packet
                  </div>
                  <div className="border border-[#E6E4DD] rounded-md overflow-hidden">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead className="bg-[#FAF9F6] border-b border-[#E6E4DD] text-[10px] uppercase text-[#8A877E]">
                        <tr>
                          <th className="py-2.5 pl-4 pr-2 font-medium">
                            Manager / Fund
                          </th>
                          <th className="py-2.5 px-2 font-medium">Strategy</th>
                          <th className="py-2.5 px-2 font-medium">
                            Commitment
                          </th>
                          <th className="py-2.5 px-2 font-medium">Status</th>
                          <th className="py-2.5 pl-2 pr-4 font-medium text-right">
                            Packet Ref
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFECE6]">
                        {activePacket.recommended_managers.map((rec, i) => (
                          <tr key={i} className="hover:bg-[#FAF9F6]">
                            <td className="py-2.5 pl-4 pr-2 font-medium text-[#141413]">
                              {rec.manager}
                            </td>
                            <td className="py-2.5 px-2 text-[#57554F]">
                              {rec.strategy}
                            </td>
                            <td className="py-2.5 px-2 font-mono font-medium text-[#141413]">
                              {rec.amount}
                            </td>
                            <td className="py-2.5 px-2 text-[#3B3A36]">
                              {rec.status}
                            </td>
                            <td className="py-2.5 pl-2 pr-4 text-right font-mono text-[11px] text-[#78746C]">
                              {rec.page_ref}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Extracted Actionable Takeaways */}
                <div className="space-y-2.5">
                  <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#78746C] font-medium">
                    Key Fundraising Takeaways Extracted
                  </div>
                  <div className="rounded-md border border-[#E6E4DD] bg-[#FAF9F6] divide-y divide-[#ECEAE4]">
                    {activePacket.key_takeaways.map((item, idx) => (
                      <div
                        key={idx}
                        className="px-4 py-3 text-[12.5px] text-[#2D2C29] leading-relaxed"
                      >
                        {item}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODE 2: Meeting Note -> Salesforce / HubSpot Push */}
      {mode === "crm_note" && (
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Left: Quick Post-Meeting Note Input */}
          <div className="w-1/2 border-r border-[#E6E4DD] bg-white p-7 overflow-y-auto space-y-5">
            <div className="space-y-1">
              <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#8A877E]">
                Post-Meeting Capture
              </div>
              <h2 className="font-serif text-[21px] text-[#141413]">
                Turn Quick Meeting Notes into a CRM Update
              </h2>
              <p className="text-xs text-[#66635B] leading-relaxed">
                Drop rough notes right after leaving an investor call. Meridian
                matches the account, structures stage movement and follow-ups,
                and stages the update for one-click push to Salesforce or
                HubSpot.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[#8A877E] mr-1">
                Sample Notes:
              </span>
              {SAMPLE_CRM_NOTES.map((sample) => (
                <button
                  key={sample.label}
                  onClick={() => {
                    setRawNote(sample.note);
                    handleStructureNote(sample.note, crmSystem);
                  }}
                  className="px-2.5 py-1 rounded border border-[#DFDCD4] bg-[#FAF9F6] hover:border-[#141413] text-[11px] text-[#3B3A36] cursor-pointer"
                >
                  {sample.label}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-medium text-[#57554F]">
                  Raw Meeting Notes / Dictation
                </label>
                <select
                  value={crmSystem}
                  onChange={(e) => {
                    setCrmSystem(e.target.value);
                    handleStructureNote(rawNote, e.target.value);
                  }}
                  className="rounded border border-[#D8D5CE] bg-white px-2 py-1 text-[11px] text-[#141413]"
                >
                  <option value="Salesforce">Target: Salesforce</option>
                  <option value="HubSpot">Target: HubSpot</option>
                  <option value="Intapp DealCloud">Target: DealCloud</option>
                </select>
              </div>
              <textarea
                rows={7}
                value={rawNote}
                onChange={(e) => setRawNote(e.target.value)}
                className="w-full rounded-md border border-[#D8D5CE] p-3.5 text-[13px] text-[#141413] leading-relaxed focus:outline-none focus:border-[#141413]"
              />
            </div>

            <button
              onClick={() => handleStructureNote()}
              disabled={structuringNote}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#141413] hover:bg-[#2B2A27] text-[#FAF9F6] text-xs font-medium cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              {structuringNote
                ? "Structuring CRM Update..."
                : `Stage ${crmSystem} Opportunity Update`}
            </button>
          </div>

          {/* Right: Structured Staged CRM Update */}
          <div className="w-1/2 bg-[#FAF9F6] p-7 overflow-y-auto">
            {crmDraft ? (
              <div className="space-y-5 max-w-xl">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#78746C]">
                      Staged {crmDraft.crm_system} Update ·{" "}
                      {crmDraft.opportunity_id}
                    </div>
                    <h3 className="font-serif text-[19px] text-[#141413] mt-0.5">
                      {crmDraft.account}
                    </h3>
                  </div>
                  {pushedCrm ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#F4F9F5] border border-[#C6DFCB] text-[#166534] text-xs font-medium">
                      <Check className="w-3.5 h-3.5" />
                      Synced to {crmDraft.crm_system}
                    </span>
                  ) : (
                    <button
                      onClick={() => setPushedCrm(true)}
                      className="px-3.5 py-1.5 rounded-md bg-[#141413] hover:bg-[#2B2A27] text-[#FAF9F6] text-xs font-medium cursor-pointer"
                    >
                      Approve &amp; Push to {crmDraft.crm_system}
                    </button>
                  )}
                </div>

                <div className="bg-white border border-[#E6E4DD] rounded-md divide-y divide-[#F1EFEA] text-xs">
                  <div className="px-4 py-2.5 flex justify-between gap-3">
                    <span className="text-[#78746C]">Primary Contact</span>
                    <span className="font-medium text-[#141413]">
                      {crmDraft.contact}
                    </span>
                  </div>
                  <div className="px-4 py-2.5 flex justify-between gap-3">
                    <span className="text-[#78746C]">Stage Transition</span>
                    <span className="font-medium text-[#166534]">
                      {crmDraft.stage_update}
                    </span>
                  </div>
                  <div className="px-4 py-2.5 flex justify-between gap-3">
                    <span className="text-[#78746C]">Est. Commitment</span>
                    <span className="font-mono font-semibold text-[#141413]">
                      {crmDraft.estimated_commitment}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#78746C]">
                    Follow-Up Tasks Created
                  </div>
                  <div className="bg-white border border-[#E6E4DD] rounded-md divide-y divide-[#F1EFEA]">
                    {crmDraft.next_steps.map((step, i) => (
                      <div
                        key={i}
                        className="px-4 py-2.5 flex items-start gap-2.5 text-xs text-[#2D2C29]"
                      >
                        <Check className="w-3.5 h-3.5 text-[#166534] shrink-0 mt-0.5" />
                        <span>{step}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#78746C]">
                    Suggested Approved Files to Attach
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {crmDraft.recommended_attachments.map((doc) => (
                      <span
                        key={doc}
                        className="font-mono text-[11px] px-2.5 py-1 rounded bg-white border border-[#DFDCD4] text-[#141413]"
                      >
                        {doc}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="text-[11px] text-[#78746C]">
                  {crmDraft.compliance_note}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* MODE 3: Inbound LP Emails & Partner Meeting Briefs */}
      {mode === "inquiries" && (
        <div className="flex-1 min-h-0 flex overflow-hidden bg-white">
          {/* Left Column: Active LP Inquiry Queue */}
          <div className="w-[280px] shrink-0 border-r border-[#E6E4DD] bg-[#FAF9F6] flex flex-col min-h-0">
            <div className="px-4 py-3 border-b border-[#E6E4DD] flex items-center justify-between">
              <span className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#8A877E]">
                Active Threads
              </span>
              <button
                onClick={() => setComposingNew(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#141413] hover:bg-[#2B2A27] text-[#FAF9F6] text-[11px] font-medium transition cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                New
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#ECEAE4]">
              {tickets.map((t) => {
                const selected = t.id === activeTicket.id && !composingNew;
                return (
                  <button
                    key={t.id}
                    onClick={() => {
                      setComposingNew(false);
                      setSelectedId(t.id);
                    }}
                    className={`w-full text-left px-4 py-3.5 transition cursor-pointer border-l-2 ${
                      selected
                        ? "bg-white border-l-[#141413]"
                        : "bg-transparent border-l-transparent hover:bg-[#F3F2ED]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10.5px]">
                      <span className="font-mono uppercase text-[#78746C]">
                        {t.channel}
                      </span>
                      <span className="text-[#8A877E]">{t.received}</span>
                    </div>
                    <div className="mt-1 text-[13px] font-medium text-[#141413] leading-snug">
                      {t.lp_name}
                    </div>
                    <div className="mt-0.5 text-[11.5px] text-[#66635B] truncate">
                      {t.subject}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Center Column: Focused Reply / Brief Composer */}
          <div className="flex-1 min-w-0 flex flex-col min-h-0 bg-white overflow-y-auto">
            {composingNew ? (
              <form
                onSubmit={handleCreateInquiry}
                className="p-7 max-w-xl space-y-4"
              >
                <div className="space-y-1">
                  <h2 className="font-serif text-[21px] text-[#141413]">
                    New Investor Inquiry
                  </h2>
                  <p className="text-xs text-[#66635B]">
                    Ask any investor question. Meridian pulls verified deal
                    metrics from your Fund IV Track Record, cites strictly from
                    approved files in your Document Database, and runs SEC
                    compliance checks.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[#57554F] mb-1">
                      Investor / LP
                    </label>
                    <input
                      type="text"
                      value={newLp}
                      onChange={(e) => setNewLp(e.target.value)}
                      placeholder="e.g., Yale Investments Office"
                      className="w-full rounded border border-[#D8D5CE] px-3 py-2 text-xs text-[#141413] focus:outline-none focus:border-[#141413]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#57554F] mb-1">
                      Subject
                    </label>
                    <input
                      type="text"
                      value={newSubject}
                      onChange={(e) => setNewSubject(e.target.value)}
                      placeholder="e.g., European Track Record Cut"
                      className="w-full rounded border border-[#D8D5CE] px-3 py-2 text-xs text-[#141413] focus:outline-none focus:border-[#141413]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#57554F] mb-1">
                    LP Question or Brief Request
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={newPrompt}
                    onChange={(e) => setNewPrompt(e.target.value)}
                    placeholder="e.g., What is our realized net IRR and MOIC for European deals, or describe our Key Person clause..."
                    className="w-full rounded border border-[#D8D5CE] p-3 text-xs text-[#141413] focus:outline-none focus:border-[#141413]"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#141413] hover:bg-[#2B2A27] text-[#FAF9F6] text-xs font-medium cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Draft Cited Response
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
            ) : (
              <div className="p-7 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#ECEAE4]">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-[11px] font-mono text-[#78746C]">
                      <span>{activeTicket.channel.toUpperCase()}</span>
                      <span>·</span>
                      <span>{activeTicket.lp_name}</span>
                      <span>·</span>
                      <span>{activeTicket.received}</span>
                    </div>
                    <h2 className="font-serif text-[20px] text-[#141413]">
                      {activeTicket.subject}
                    </h2>
                  </div>

                  <button
                    onClick={handleCopy}
                    disabled={!activeDraft?.draft}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#141413] hover:bg-[#2B2A27] text-[#FAF9F6] text-xs font-medium transition cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy Approved Reply
                      </>
                    )}
                  </button>
                </div>

                <div className="rounded-md bg-[#FAF9F6] border border-[#E6E4DD] p-4 space-y-1">
                  <div className="text-[10px] font-mono uppercase tracking-[0.06em] text-[#8A877E]">
                    Incoming Request
                  </div>
                  <p className="text-[13px] font-medium text-[#141413] leading-relaxed">
                    &ldquo;{activeTicket.prompt}&rdquo;
                  </p>
                </div>

                {loading || !activeDraft ? (
                  <div className="py-10 text-xs text-[#8A877E]">
                    Searching approved database &amp; checking SEC compliance...
                  </div>
                ) : activeDraft.routing ? (
                  <div className="rounded-md bg-[#FAF8F2] border border-[#E6DFC8] p-4 space-y-2">
                    <div className="text-xs font-semibold text-[#78350F]">
                      Not Found in Approved Database — Route to{" "}
                      {activeDraft.routing.target_name}
                    </div>
                    <p className="text-xs text-[#57554F]">
                      {activeDraft.routing.reason}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#78746C]">
                        Grounded Draft Reply
                      </div>
                      <div className="flex items-center gap-3 text-[11px] font-mono">
                        {activeDraft.math_trace && (
                          <span className="text-[#166534] font-medium">
                            ● TRACK RECORD VERIFIED
                          </span>
                        )}
                        <span
                          className={
                            activeDraft.compliance.compliant
                              ? "text-[#166534] font-medium"
                              : "text-[#991B1B] font-medium"
                          }
                        >
                          {activeDraft.compliance.compliant
                            ? "● SEC 206(4)-1 CLEAN (8/8)"
                            : `● ${activeDraft.compliance.flag_count} SEC FLAG(S)`}
                        </span>
                      </div>
                    </div>

                    {activeDraft.historical_conflict && (
                      <div className="pl-3 border-l-2 border-[#C27803] text-[12px] text-[#66635B] space-y-0.5">
                        <div className="font-medium text-[#78350F]">
                          Policy Change Note (
                          {activeDraft.historical_conflict.prior_submission})
                        </div>
                        <div>
                          {activeDraft.historical_conflict.prior_statement} →{" "}
                          {activeDraft.historical_conflict.current_statement}
                        </div>
                      </div>
                    )}

                    <div className="rounded-md border border-[#E6E4DD] bg-white p-5">
                      {renderCitedDraft(activeDraft)}
                    </div>

                    {activeDraft.citations.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#78746C]">
                        <span>Verified Sources:</span>
                        {activeDraft.citations.map((c) => (
                          <button
                            key={c.id}
                            onClick={() => setActiveCitation(c)}
                            className="font-mono text-[10.5px] text-[#141413] underline decoration-[#C8C4BA] underline-offset-2 cursor-pointer"
                          >
                            {c.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Column: Auto-Context Evidence */}
          <div className="hidden xl:flex w-[39%] shrink-0 border-l border-[#E6E4DD] bg-[#FAF9F6] flex-col min-h-0 overflow-hidden">
            {activeDraft?.math_trace ? (
              <MathTracePanel trace={activeDraft.math_trace} />
            ) : (
              <SourceViewerPanel citation={activeCitation} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
