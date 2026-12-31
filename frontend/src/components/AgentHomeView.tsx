"use client";

import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowUp,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronRight,
  Play,
} from "lucide-react";
import { api } from "@/lib/api";
import type {
  AgentRunResult,
  ScheduledTask,
  ScheduledTasksResponse,
} from "@/lib/types";

interface AgentHomeViewProps {
  tasksState: ScheduledTasksResponse | null;
  onTasksUpdated: (next: ScheduledTasksResponse) => void;
  onOpenModule: (moduleId: string) => void;
}

const QUICK_PROMPTS = [
  {
    label: "Prep me for CalPERS at 1:00 PM",
    prompt: "Prep me for CalPERS at 1:00 PM",
    cadence: null,
  },
  {
    label: "Friday top 20 prospects",
    prompt:
      "Every Friday at 8 AM, pull our top 20 active Salesforce prospects and send a pipeline digest",
    cadence: "Every Friday · 8:00 AM ET",
  },
  {
    label: "Push call notes to Salesforce",
    prompt:
      "Just met with Rich Torres at CalPERS — loved NA healthcare track record, $150M ticket moving to Operational Diligence next week. Stage update in Salesforce.",
    cadence: null,
  },
  {
    label: "NA healthcare > $50M EV cut",
    prompt:
      "What is our realized net IRR and MOIC for North American healthcare deals over $50M EV?",
    cadence: null,
  },
];

const CADENCE_OPTIONS = [
  { label: "One-time", value: "" },
  { label: "Every Friday · 8 AM", value: "Every Friday · 8:00 AM ET" },
  { label: "Every Monday · 7:30 AM", value: "Every Monday · 7:30 AM ET" },
  { label: "Daily · 9 AM", value: "Daily · 9:00 AM ET" },
  { label: "Quarterly", value: "Quarterly · Post-Close Day 1" },
];

export function AgentHomeView({
  tasksState,
  onTasksUpdated,
  onOpenModule,
}: AgentHomeViewProps) {
  const [promptInput, setPromptInput] = useState("");
  const [cadence, setCadence] = useState("");
  const [runs, setRuns] = useState<AgentRunResult[]>([]);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [selectedScheduleId, setSelectedScheduleId] = useState<string | null>(
    null
  );
  const [stepsExpanded, setStepsExpanded] = useState(false);
  const [spawning, setSpawning] = useState(false);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [approvedRuns, setApprovedRuns] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const handleSubmit = async (
    customPrompt?: string,
    customCadence?: string | null
  ) => {
    const text = (customPrompt ?? promptInput).trim();
    if (!text || spawning) return;
    const chosenCadence =
      customCadence !== undefined ? customCadence : cadence || null;

    setSpawning(true);
    setPendingPrompt(text);
    setSelectedScheduleId(null);
    setStepsExpanded(false);
    setPromptInput("");

    try {
      const res = await api.runAgentCommand({
        prompt: text,
        schedule_cadence: chosenCadence,
      });
      setRuns((prev) => [res, ...prev]);
      setActiveRunId(res.run_id);
      if (res.tasks_state) {
        onTasksUpdated(res.tasks_state);
      }
      if (res.cadence) {
        showToast(`Scheduled (${res.cadence}).`);
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Could not run agent");
    } finally {
      setSpawning(false);
      setPendingPrompt(null);
      setCadence("");
    }
  };

  const handleToggleSchedule = async (task: ScheduledTask) => {
    const res = await api.toggleScheduledTask(task.task_id, !task.enabled);
    onTasksUpdated(res.state);
    showToast(!task.enabled ? `Resumed "${task.name}".` : `Paused "${task.name}".`);
  };

  const handleRunScheduleNow = async (task: ScheduledTask) => {
    const res = await api.runScheduledTask(task.task_id);
    onTasksUpdated(res.state);
    setActiveRunId(null);
    setSelectedScheduleId(task.task_id);
    showToast(`Ran "${task.name}".`);
  };

  const activeRun = runs.find((r) => r.run_id === activeRunId) || null;
  const activeSchedule =
    tasksState?.tasks.find((t) => t.task_id === selectedScheduleId) || null;

  const isHomeCanvas = !spawning && !activeRun && !activeSchedule;

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F2F1EC]">
      {toast && (
        <div className="fixed top-16 right-6 z-50 bg-[#141413] text-[#FAF9F6] text-xs font-semibold px-4 py-2 rounded-lg shadow-lg">
          {toast}
        </div>
      )}

      {/* Clear Back Header (only inside an active thread or schedule) */}
      {!isHomeCanvas && (
        <div className="px-7 py-3.5 border-b border-[#DCD8CF] bg-white flex items-center justify-between gap-3 shrink-0">
          <button
            onClick={() => {
              setActiveRunId(null);
              setSelectedScheduleId(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D4D0C7] bg-[#FAF9F6] hover:bg-[#EFECE6] text-xs font-semibold text-[#141413] cursor-pointer transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Home
          </button>

          {activeSchedule && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleToggleSchedule(activeSchedule)}
                className="px-3 py-1.5 rounded-lg border border-[#D4D0C7] bg-[#FAF9F6] text-xs font-semibold text-[#44423D] hover:text-[#141413] cursor-pointer"
              >
                {activeSchedule.enabled ? "Pause" : "Resume"}
              </button>
              <button
                onClick={() => handleRunScheduleNow(activeSchedule)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#141413] hover:bg-[#2B2A27] text-white text-xs font-semibold cursor-pointer shadow-sm"
              >
                <Play className="w-3 h-3 fill-current" />
                Run Now
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Single-Column Stage */}
      <div className="flex-1 overflow-y-auto">
        {isHomeCanvas ? (
          <div className="max-w-2xl mx-auto px-6 pt-16 pb-14 space-y-8">
            {/* Editorial Prompt + Elevated Command Card */}
            <div className="space-y-5">
              <h1 className="font-serif text-[32px] font-semibold leading-tight text-[#141413] tracking-[-0.02em] text-center">
                What should Meridian work on?
              </h1>

              <div className="rounded-xl border border-[#CFCBC2] bg-white shadow-[0_3px_14px_rgba(20,20,19,0.07)] overflow-hidden focus-within:border-[#141413] focus-within:ring-2 focus-within:ring-[#141413]/10 transition">
                <textarea
                  rows={3}
                  value={promptInput}
                  onChange={(e) => setPromptInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSubmit();
                    }
                  }}
                  placeholder="Assign a task or schedule a recurring job..."
                  className="w-full px-4 pt-4 pb-2 text-[14.5px] text-[#141413] placeholder:text-[#8A877E] focus:outline-none resize-none leading-relaxed"
                />
                <div className="px-4 py-2.5 bg-[#FAF9F6] border-t border-[#ECEAE4] flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#57554F]">
                    <CalendarClock className="w-3.5 h-3.5" />
                    <select
                      value={cadence}
                      onChange={(e) => setCadence(e.target.value)}
                      className="bg-transparent text-xs font-semibold text-[#44423D] hover:text-[#141413] focus:outline-none cursor-pointer"
                    >
                      {CADENCE_OPTIONS.map((opt) => (
                        <option key={opt.label} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    onClick={() => handleSubmit()}
                    disabled={!promptInput.trim() || spawning}
                    className="w-8 h-8 rounded-lg bg-[#141413] hover:bg-[#2B2A27] disabled:opacity-30 text-white flex items-center justify-center transition cursor-pointer shadow-sm"
                    title="Run agent"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* High-Contrast Prompt Chips */}
              <div className="flex flex-wrap items-center justify-center gap-2">
                {QUICK_PROMPTS.map((item) => (
                  <button
                    key={item.label}
                    onClick={() => handleSubmit(item.prompt, item.cadence)}
                    className="px-3.5 py-1.5 rounded-full border border-[#D4D0C7] bg-white hover:bg-[#141413] hover:text-white hover:border-[#141413] text-xs font-semibold text-[#2D2C29] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition cursor-pointer"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Recent Runs Card */}
            {runs.length > 0 && (
              <div className="bg-white border border-[#D8D4CA] rounded-xl shadow-[0_1px_3px_rgba(20,20,19,0.05)] overflow-hidden">
                <div className="px-5 py-2.5 bg-[#F3F2EC] border-b border-[#DCD8CF] text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#57554F]">
                  Recent Runs
                </div>
                <div className="divide-y divide-[#ECEAE4]">
                  {runs.map((run) => (
                    <button
                      key={run.run_id}
                      onClick={() => setActiveRunId(run.run_id)}
                      className="w-full px-5 py-3 flex items-center justify-between gap-4 text-left hover:bg-[#FAF9F5] transition cursor-pointer"
                    >
                      <div className="min-w-0 flex items-center gap-2.5">
                        <span className="w-2 h-2 rounded-full bg-[#15803D] shrink-0" />
                        <span className="text-[13px] font-semibold text-[#141413] truncate">
                          {run.prompt}
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-[#F3F2EC] border border-[#DCD8CF] text-[10.5px] font-mono font-semibold text-[#44423D] shrink-0">
                        {run.agent_name}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Scheduled Agents Card */}
            {tasksState && tasksState.tasks.length > 0 && (
              <div className="bg-white border border-[#D8D4CA] rounded-xl shadow-[0_1px_3px_rgba(20,20,19,0.05)] overflow-hidden">
                <div className="px-5 py-2.5 bg-[#F3F2EC] border-b border-[#DCD8CF] flex items-center justify-between text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#57554F]">
                  <span>Scheduled Agents</span>
                  <span className="font-mono text-[#15803D]">
                    {tasksState.active_count} Active
                  </span>
                </div>
                <div className="divide-y divide-[#ECEAE4]">
                  {tasksState.tasks.map((task) => (
                    <div
                      key={task.task_id}
                      onClick={() => setSelectedScheduleId(task.task_id)}
                      className="group px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[#FAF9F5] transition cursor-pointer"
                    >
                      <div className="min-w-0 flex items-center gap-2.5">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            task.enabled ? "bg-[#15803D]" : "bg-[#B8B4AA]"
                          }`}
                        />
                        <span className="text-[13px] font-semibold text-[#141413] truncate">
                          {task.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="px-2 py-0.5 rounded bg-[#F5F4F0] border border-[#E2DFD7] text-[11px] font-mono font-medium text-[#57554F] hidden sm:inline">
                          {task.cadence}
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRunScheduleNow(task);
                          }}
                          className="px-2.5 py-1 rounded-md border border-[#D4D0C7] bg-white hover:bg-[#141413] hover:text-white hover:border-[#141413] text-[11px] font-semibold text-[#141413] cursor-pointer transition"
                        >
                          Run
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Single-Column Thread View in Elevated White Sheet */
          <div className="max-w-2xl mx-auto px-6 py-8">
            <div className="bg-white border border-[#D8D4CA] rounded-xl shadow-[0_1px_4px_rgba(20,20,19,0.05)] p-7 space-y-6">
            {spawning && pendingPrompt && (
              <div className="space-y-4">
                <div className="text-[15px] font-medium text-[#141413]">
                  {pendingPrompt}
                </div>
                <div className="flex items-center gap-2 text-xs text-[#78746C]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#15803D] animate-pulse" />
                  Working across connected tools...
                </div>
              </div>
            )}

            {activeRun && !spawning && (
              <div className="space-y-5">
                <div className="text-[15px] font-medium text-[#141413] leading-relaxed">
                  {activeRun.prompt}
                </div>

                <div className="space-y-4 pt-3 border-t border-[#EFECE6]">
                  {/* Quiet Agent Header + Collapsible Steps */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#15803D]" />
                      <span className="font-medium text-[#141413]">
                        {activeRun.agent_name}
                      </span>
                      {activeRun.cadence && (
                        <span className="font-mono text-[10.5px] text-[#166534]">
                          · {activeRun.cadence}
                        </span>
                      )}
                    </div>
                    <button
                      onClick={() => setStepsExpanded((v) => !v)}
                      className="inline-flex items-center gap-1 text-[11.5px] text-[#78746C] hover:text-[#141413] cursor-pointer"
                    >
                      {stepsExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                      {activeRun.steps.length} actions completed
                    </button>
                  </div>

                  {stepsExpanded && (
                    <div className="pl-3.5 border-l border-[#E6E4DD] space-y-1.5 text-xs text-[#57554F]">
                      {activeRun.steps.map((s, i) => (
                        <div key={i} className="flex items-start gap-2">
                          <Check className="w-3.5 h-3.5 text-[#166534] shrink-0 mt-0.5" />
                          <span>{s}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <p className="text-[13.5px] text-[#2D2C29] leading-relaxed">
                    {activeRun.summary}
                  </p>

                  {/* Table Deliverable */}
                  {activeRun.deliverable_type === "table" &&
                    activeRun.deliverable?.rows && (
                      <div className="border border-[#E6E4DD] rounded-lg overflow-hidden">
                        <div className="px-4 py-2.5 bg-[#FAF9F6] border-b border-[#E6E4DD] text-xs font-medium text-[#141413]">
                          {activeRun.deliverable.headline}
                        </div>
                        <div className="divide-y divide-[#F1EFEA] text-xs">
                          {activeRun.deliverable.rows.map(
                            // eslint-disable-next-line @typescript-eslint/no-explicit-any
                            (row: any, idx: number) => (
                              <div
                                key={idx}
                                className="px-4 py-2.5 flex items-center justify-between gap-4"
                              >
                                <div className="min-w-0">
                                  <div className="font-medium text-[#141413]">
                                    {row.col1}
                                  </div>
                                  <div className="text-[11.5px] text-[#66635B]">
                                    {row.col3}
                                  </div>
                                </div>
                                <div className="text-right shrink-0">
                                  <div className="font-mono text-[11px] text-[#3B3A36]">
                                    {row.col2}
                                  </div>
                                  <div className="text-[10.5px] text-[#78746C]">
                                    {row.col4}
                                  </div>
                                </div>
                              </div>
                            )
                          )}
                        </div>
                      </div>
                    )}

                  {/* 1-Page Sourced Meeting Prep Memo Deliverable */}
                  {activeRun.deliverable_type === "prep_memo" &&
                    activeRun.deliverable && (
                      <div className="space-y-4">
                        <div className="rounded-xl bg-[#141413] text-white p-5 space-y-1.5">
                          <div className="flex items-center justify-between text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#B8B4AA]">
                            <span>The Goal for This Meeting</span>
                            <span>{activeRun.deliverable.meeting_time}</span>
                          </div>
                          <div className="text-[14.5px] font-medium leading-relaxed">
                            {activeRun.deliverable.goal}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          {activeRun.deliverable.overview.map(
                            // eslint-disable-next-line @typescript-eslint/no-explicit-any
                            (ov: any) => (
                              <div
                                key={ov.label}
                                className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E6E4DD]"
                              >
                                <div className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#78746C]">
                                  {ov.label}
                                </div>
                                <div className="mt-1 text-xs font-bold text-[#141413]">
                                  {ov.value}
                                </div>
                                <div className="mt-0.5 text-[10px] font-mono text-[#78746C]">
                                  {ov.source}
                                </div>
                              </div>
                            )
                          )}
                        </div>

                        <div className="space-y-3 pt-1">
                          {activeRun.deliverable.points.map(
                            // eslint-disable-next-line @typescript-eslint/no-explicit-any
                            (pt: any) => (
                              <div key={pt.heading} className="space-y-1">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-bold uppercase tracking-[0.06em] text-[#141413]">
                                    {pt.heading}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded bg-[#F3F2EC] border border-[#DCD8CF] font-mono text-[10px] font-semibold text-[#57554F]">
                                    {pt.source}
                                  </span>
                                </div>
                                <p className="text-[13.5px] text-[#2D2C29] leading-[1.7]">
                                  {pt.text}
                                </p>
                              </div>
                            )
                          )}
                        </div>

                        <div className="flex items-center gap-2 pt-2">
                          <button
                            onClick={() => onOpenModule("my_work")}
                            className="px-3.5 py-1.5 rounded-lg bg-[#141413] hover:bg-[#2B2A27] text-white text-xs font-semibold cursor-pointer"
                          >
                            Open Follow-Up Draft in My Work
                          </button>
                          <button
                            onClick={() => onOpenModule("pipeline")}
                            className="px-3 py-1.5 rounded-lg border border-[#D4D0C7] text-xs font-semibold text-[#3B3A36] hover:bg-[#F5F4F0] cursor-pointer"
                          >
                            View Canonical Investor Record
                          </button>
                        </div>
                      </div>
                    )}

                  {/* Pension Packet Deliverable */}
                  {activeRun.deliverable_type === "packet" &&
                    activeRun.deliverable && (
                      <div className="space-y-3">
                        <div className="border border-[#E6E4DD] rounded-lg divide-y divide-[#F1EFEA] text-xs">
                          {activeRun.deliverable.recommended_managers.map(
                            // eslint-disable-next-line @typescript-eslint/no-explicit-any
                            (m: any, i: number) => (
                              <div
                                key={i}
                                className="px-4 py-2.5 flex items-center justify-between gap-3"
                              >
                                <div>
                                  <div className="font-medium text-[#141413]">
                                    {m.manager}
                                  </div>
                                  <div className="text-[11px] text-[#78746C]">
                                    {m.strategy} · {m.status}
                                  </div>
                                </div>
                                <div className="font-mono text-[11.5px] text-[#141413] shrink-0">
                                  {m.amount} ({m.page_ref})
                                </div>
                              </div>
                            )
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {approvedRuns[activeRun.run_id] ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#166534]">
                              <Check className="w-3.5 h-3.5" />
                              Logged to Salesforce
                            </span>
                          ) : (
                            <button
                              onClick={() => {
                                setApprovedRuns((p) => ({
                                  ...p,
                                  [activeRun.run_id]: true,
                                }));
                                showToast("Logged to Salesforce.");
                              }}
                              className="px-3.5 py-1.5 rounded-md bg-[#141413] hover:bg-[#2B2A27] text-[#FAF9F6] text-xs font-medium cursor-pointer"
                            >
                              Log to Salesforce
                            </button>
                          )}
                          <button
                            onClick={() => onOpenModule("lp_desk")}
                            className="px-3 py-1.5 rounded-md border border-[#DFDCD4] text-xs text-[#3B3A36] hover:bg-[#F5F4F0] cursor-pointer"
                          >
                            Open Full Packet
                          </button>
                        </div>
                      </div>
                    )}

                  {/* CRM Update Deliverable */}
                  {activeRun.deliverable_type === "crm" &&
                    activeRun.deliverable && (
                      <div className="space-y-3">
                        <div className="border border-[#E6E4DD] rounded-lg divide-y divide-[#F1EFEA] text-xs">
                          <div className="px-4 py-2.5 flex justify-between">
                            <span className="text-[#78746C]">Account</span>
                            <span className="font-medium text-[#141413]">
                              {activeRun.deliverable.account} (
                              {activeRun.deliverable.opportunity_id})
                            </span>
                          </div>
                          <div className="px-4 py-2.5 flex justify-between">
                            <span className="text-[#78746C]">Stage</span>
                            <span className="font-medium text-[#166534]">
                              {activeRun.deliverable.stage_update}
                            </span>
                          </div>
                          <div className="px-4 py-2.5 flex justify-between">
                            <span className="text-[#78746C]">
                              Est. Commitment
                            </span>
                            <span className="font-mono font-semibold text-[#141413]">
                              {activeRun.deliverable.estimated_commitment}
                            </span>
                          </div>
                        </div>
                        {approvedRuns[activeRun.run_id] ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#166534]">
                            <Check className="w-4 h-4" />
                            Pushed to {activeRun.deliverable.crm_system}
                          </span>
                        ) : (
                          <button
                            onClick={() => {
                              setApprovedRuns((p) => ({
                                ...p,
                                [activeRun.run_id]: true,
                              }));
                              showToast(
                                `Pushed to ${activeRun.deliverable.crm_system}.`
                              );
                            }}
                            className="px-4 py-1.5 rounded-md bg-[#141413] hover:bg-[#2B2A27] text-[#FAF9F6] text-xs font-medium cursor-pointer"
                          >
                            Approve &amp; Push to{" "}
                            {activeRun.deliverable.crm_system}
                          </button>
                        )}
                      </div>
                    )}

                  {/* Compliance Deliverable */}
                  {activeRun.deliverable_type === "compliance" &&
                    activeRun.deliverable?.audit && (
                      <div className="space-y-2.5">
                        {activeRun.deliverable.audit.flags.map(
                          // eslint-disable-next-line @typescript-eslint/no-explicit-any
                          (f: any) => (
                            <div
                              key={f.flag_id}
                              className="p-3 rounded-md border border-[#E7C2C2] bg-[#FDF9F9] text-xs space-y-0.5"
                            >
                              <div className="font-mono font-semibold text-[#991B1B]">
                                {f.citation} · {f.rule_name}
                              </div>
                              <div className="text-[#57554F]">
                                {f.explanation}
                              </div>
                            </div>
                          )
                        )}
                        <button
                          onClick={() => onOpenModule("compliance_review")}
                          className="px-3.5 py-1.5 rounded-md bg-[#141413] text-[#FAF9F6] text-xs font-medium cursor-pointer"
                        >
                          Open Compliance Check
                        </button>
                      </div>
                    )}

                  {/* Deal Performance Summary */}
                  {activeRun.deliverable_type === "draft" &&
                    activeRun.deliverable?.math_trace && (
                      <div className="grid grid-cols-3 border border-[#E6E4DD] rounded-lg bg-[#FAF9F6] divide-x divide-[#E6E4DD] tabular-nums">
                        <div className="px-4 py-2.5">
                          <div className="text-[10px] uppercase text-[#8A877E]">
                            Realized Net IRR
                          </div>
                          <div className="text-[18px] font-semibold text-[#166534]">
                            {activeRun.deliverable.math_trace.metrics.weighted_net_irr.toFixed(
                              1
                            )}
                            %
                          </div>
                        </div>
                        <div className="px-4 py-2.5">
                          <div className="text-[10px] uppercase text-[#8A877E]">
                            Realized MOIC
                          </div>
                          <div className="text-[18px] font-semibold text-[#141413]">
                            {activeRun.deliverable.math_trace.metrics.realized_moic.toFixed(
                              2
                            )}
                            x
                          </div>
                        </div>
                        <div className="px-4 py-2.5">
                          <div className="text-[10px] uppercase text-[#8A877E]">
                            Gross IRR
                          </div>
                          <div className="text-[18px] font-semibold text-[#3B3A36]">
                            {activeRun.deliverable.math_trace.metrics.weighted_gross_irr.toFixed(
                              1
                            )}
                            %
                          </div>
                        </div>
                      </div>
                    )}
                </div>
              </div>
            )}

            {/* Scheduled Task Detail */}
            {activeSchedule && !activeRun && !spawning && (
              <div className="space-y-5">
                <div className="space-y-1">
                  <div className="text-[11px] font-mono text-[#78746C]">
                    {activeSchedule.cadence} ·{" "}
                    {activeSchedule.enabled ? "Active" : "Paused"} · Last run{" "}
                    {activeSchedule.last_run}
                  </div>
                  <h2 className="font-serif text-[22px] text-[#141413]">
                    {activeSchedule.name}
                  </h2>
                  <p className="text-[13px] text-[#57554F]">
                    {activeSchedule.description}
                  </p>
                </div>

                <div className="border border-[#E6E4DD] rounded-lg overflow-hidden">
                  <div className="px-4 py-2.5 bg-[#FAF9F6] border-b border-[#E6E4DD] text-xs font-medium text-[#141413]">
                    {activeSchedule.preview_headline}
                  </div>
                  <div className="divide-y divide-[#F1EFEA] text-xs">
                    {activeSchedule.preview_rows.map((row, idx) => (
                      <div
                        key={idx}
                        className="px-4 py-2.5 flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-[#141413]">
                            {row.col1}
                          </div>
                          <div className="text-[11.5px] text-[#66635B]">
                            {row.col3}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono text-[11px] text-[#3B3A36]">
                            {row.col2}
                          </div>
                          <div className="text-[10.5px] text-[#78746C]">
                            {row.col4}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Composer (only when viewing a thread/schedule) */}
      {!isHomeCanvas && (
        <div className="px-6 py-3.5 border-t border-[#DCD8CF] bg-white shrink-0">
          <div className="max-w-2xl mx-auto flex items-center gap-2 border border-[#DFDCD4] rounded-lg px-3 py-1.5 focus-within:border-[#141413]">
            <input
              type="text"
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
              placeholder="Ask a follow-up or spin up another agent..."
              className="flex-1 text-xs text-[#141413] placeholder:text-[#9E9A90] focus:outline-none py-1"
            />
            <button
              onClick={() => handleSubmit()}
              disabled={!promptInput.trim() || spawning}
              className="w-7 h-7 rounded-md bg-[#141413] hover:bg-[#2B2A27] disabled:opacity-30 text-[#FAF9F6] flex items-center justify-center cursor-pointer shrink-0"
              title="Run agent"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
