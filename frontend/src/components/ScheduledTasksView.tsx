"use client";

import React, { useState } from "react";
import { CalendarClock, Check, Play, Plus } from "lucide-react";
import { api } from "@/lib/api";
import type { ScheduledTask, ScheduledTasksResponse } from "@/lib/types";

interface ScheduledTasksViewProps {
  tasksState: ScheduledTasksResponse | null;
  onTasksUpdated: (next: ScheduledTasksResponse) => void;
}

export function ScheduledTasksView({
  tasksState,
  onTasksUpdated,
}: ScheduledTasksViewProps) {
  const [selectedId, setSelectedId] = useState<string>("task_friday_prospects");
  const [runningId, setRunningId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // New task form
  const [newName, setNewName] = useState("");
  const [newCadence, setNewCadence] = useState("Every Friday · 8:00 AM ET");
  const [newSources, setNewSources] = useState("Salesforce, Preqin, Outlook");
  const [newDesc, setNewDesc] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  if (!tasksState) {
    return (
      <div className="flex-1 flex items-center justify-center text-xs text-[#8A877E]">
        Loading scheduled tasks...
      </div>
    );
  }

  const tasks = tasksState.tasks;
  const selected: ScheduledTask | null =
    tasks.find((t) => t.task_id === selectedId) || tasks[0] || null;

  const handleToggle = async (task: ScheduledTask) => {
    setTogglingId(task.task_id);
    try {
      const res = await api.toggleScheduledTask(task.task_id, !task.enabled);
      onTasksUpdated(res.state);
      showToast(
        !task.enabled ? `Resumed "${task.name}".` : `Paused "${task.name}".`
      );
    } finally {
      setTogglingId(null);
    }
  };

  const handleRunNow = async (task: ScheduledTask) => {
    setRunningId(task.task_id);
    try {
      const res = await api.runScheduledTask(task.task_id);
      onTasksUpdated(res.state);
      showToast(`Ran "${task.name}" — preview refreshed & ready for Outlook.`);
    } finally {
      setRunningId(null);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newDesc.trim()) return;
    const sourcesList = newSources
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await api.createScheduledTask({
      name: newName.trim(),
      cadence: newCadence.trim(),
      sources: sourcesList.length ? sourcesList : ["Salesforce", "Preqin"],
      delivery: "Outlook Email → IR Team",
      description: newDesc.trim(),
    });
    onTasksUpdated(res.state);
    setSelectedId(res.task.task_id);
    setCreating(false);
    setNewName("");
    setNewDesc("");
    showToast(`Created scheduled task "${res.task.name}".`);
  };

  return (
    <div className="flex-1 min-h-0 flex overflow-hidden bg-white">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#141413] text-[#FAF9F6] text-xs px-4 py-2.5 rounded-md shadow-lg border border-[#2F2E2B] max-w-md">
          {toast}
        </div>
      )}

      {/* Left Column: Scheduled Tasks List */}
      <div className="w-[330px] shrink-0 border-r border-[#E6E4DD] bg-[#FAF9F6] flex flex-col min-h-0">
        <div className="px-5 py-4 border-b border-[#E6E4DD] flex items-center justify-between">
          <div>
            <h1 className="font-serif text-[18px] text-[#141413]">
              Scheduled Tasks
            </h1>
            <div className="text-[11px] text-[#78746C]">
              {tasksState.active_count} of {tasksState.total_count} automations
              active
            </div>
          </div>
          <button
            onClick={() => setCreating(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#141413] hover:bg-[#2B2A27] text-[#FAF9F6] text-[11px] font-medium cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            New Task
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#ECEAE4]">
          {tasks.map((task) => {
            const active = selected?.task_id === task.task_id && !creating;
            return (
              <button
                key={task.task_id}
                onClick={() => {
                  setCreating(false);
                  setSelectedId(task.task_id);
                }}
                className={`w-full text-left px-5 py-3.5 transition cursor-pointer border-l-2 ${
                  active
                    ? "bg-white border-l-[#141413]"
                    : "bg-transparent border-l-transparent hover:bg-[#F3F2ED]"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono">
                  <span className="text-[#78746C] truncate">{task.cadence}</span>
                  <span
                    className={`shrink-0 ${
                      task.enabled
                        ? "text-[#166534] font-medium"
                        : "text-[#8A877E]"
                    }`}
                  >
                    {task.enabled ? "● Active" : "○ Paused"}
                  </span>
                </div>
                <div className="mt-1 text-[13px] font-medium text-[#141413] leading-snug">
                  {task.name}
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {task.sources.map((src) => (
                    <span
                      key={src}
                      className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-[#EFECE6] text-[#57554F]"
                    >
                      {src}
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right Column: Task Detail & Live Output Preview */}
      <div className="flex-1 min-w-0 bg-white overflow-y-auto">
        {creating ? (
          <form onSubmit={handleCreate} className="p-8 max-w-xl space-y-4">
            <div className="space-y-1">
              <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#8A877E]">
                New Recurring Workflow
              </div>
              <h2 className="font-serif text-[22px] text-[#141413]">
                Create Scheduled Fundraising Task
              </h2>
              <p className="text-xs text-[#66635B]">
                Schedule Meridian to automatically pull across your connected
                CRM, LP research databases, and approved files on a set cadence.
              </p>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57554F] mb-1">
                Task Name
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g., Weekly European Sovereign Wealth Outreach Summary"
                className="w-full rounded border border-[#D8D5CE] px-3 py-2 text-xs text-[#141413] focus:outline-none focus:border-[#141413]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#57554F] mb-1">
                  Schedule Cadence
                </label>
                <input
                  type="text"
                  value={newCadence}
                  onChange={(e) => setNewCadence(e.target.value)}
                  className="w-full rounded border border-[#D8D5CE] px-3 py-2 text-xs text-[#141413] focus:outline-none focus:border-[#141413]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#57554F] mb-1">
                  Connected Sources
                </label>
                <input
                  type="text"
                  value={newSources}
                  onChange={(e) => setNewSources(e.target.value)}
                  className="w-full rounded border border-[#D8D5CE] px-3 py-2 text-xs text-[#141413] focus:outline-none focus:border-[#141413]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#57554F] mb-1">
                Instructions / Deliverable
              </label>
              <textarea
                rows={4}
                required
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="e.g., Every Friday at 8 AM, compile our top 20 active Salesforce opportunities, recent Outlook replies, and open Preqin mandates into a 1-page digest."
                className="w-full rounded border border-[#D8D5CE] p-3 text-xs text-[#141413] focus:outline-none focus:border-[#141413]"
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#141413] hover:bg-[#2B2A27] text-[#FAF9F6] text-xs font-medium cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Save Scheduled Task
              </button>
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="px-3.5 py-2 rounded-md border border-[#DFDCD4] text-xs text-[#57554F] hover:bg-[#F5F4F0] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : selected ? (
          <div className="p-8 space-y-6 max-w-4xl">
            {/* Header */}
            <div className="pb-5 border-b border-[#ECEAE4] flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5 max-w-2xl">
                <div className="flex items-center gap-2 text-[11px] font-mono text-[#78746C]">
                  <CalendarClock className="w-3.5 h-3.5" />
                  <span>{selected.cadence}</span>
                  <span>·</span>
                  <span
                    className={
                      selected.enabled
                        ? "text-[#166534] font-semibold"
                        : "text-[#8A877E]"
                    }
                  >
                    {selected.enabled ? "ACTIVE" : "PAUSED"}
                  </span>
                </div>
                <h2 className="font-serif text-[23px] text-[#141413] leading-tight">
                  {selected.name}
                </h2>
                <p className="text-[13px] text-[#57554F] leading-relaxed">
                  {selected.description}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => handleToggle(selected)}
                  disabled={togglingId === selected.task_id}
                  className="px-3 py-1.5 rounded-md border border-[#DFDCD4] bg-white hover:bg-[#F5F4F0] text-xs font-medium text-[#3B3A36] cursor-pointer"
                >
                  {selected.enabled ? "Pause" : "Resume"}
                </button>
                <button
                  onClick={() => handleRunNow(selected)}
                  disabled={runningId === selected.task_id}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#141413] hover:bg-[#2B2A27] text-[#FAF9F6] text-xs font-medium cursor-pointer"
                >
                  <Play className="w-3 h-3 fill-current" />
                  {runningId === selected.task_id ? "Running..." : "Run Now"}
                </button>
              </div>
            </div>

            {/* Schedule & Delivery Metadata */}
            <div className="grid grid-cols-1 sm:grid-cols-3 border border-[#E6E4DD] rounded-md bg-[#FAF9F6] divide-y sm:divide-y-0 sm:divide-x divide-[#E6E4DD] text-xs">
              <div className="px-4 py-3">
                <div className="text-[10px] font-mono uppercase text-[#8A877E]">
                  Delivery Channel
                </div>
                <div className="mt-1 font-medium text-[#141413]">
                  {selected.delivery}
                </div>
              </div>
              <div className="px-4 py-3">
                <div className="text-[10px] font-mono uppercase text-[#8A877E]">
                  Last Run
                </div>
                <div className="mt-1 font-mono text-[11.5px] text-[#141413]">
                  {selected.last_run}
                </div>
              </div>
              <div className="px-4 py-3">
                <div className="text-[10px] font-mono uppercase text-[#8A877E]">
                  Next Scheduled Run
                </div>
                <div className="mt-1 font-mono text-[11.5px] text-[#141413]">
                  {selected.next_run}
                </div>
              </div>
            </div>

            {/* Live Digest Output Preview */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#78746C] font-medium">
                  Latest Output Digest Preview
                </span>
                <div className="flex items-center gap-1.5">
                  {selected.sources.map((s) => (
                    <span
                      key={s}
                      className="text-[10.5px] font-mono px-2 py-0.5 rounded bg-[#F5F4F0] border border-[#E6E4DD] text-[#3B3A36]"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>

              <div className="rounded-md border border-[#E6E4DD] overflow-hidden bg-white">
                <div className="px-5 py-3 bg-[#FAF9F6] border-b border-[#E6E4DD] text-[13px] font-semibold text-[#141413]">
                  {selected.preview_headline}
                </div>
                <div className="divide-y divide-[#EFECE6]">
                  {selected.preview_rows.map((row, idx) => (
                    <div
                      key={idx}
                      className="px-5 py-3 grid grid-cols-12 gap-3 items-center text-xs hover:bg-[#FAF9F6]"
                    >
                      <div className="col-span-3 font-medium text-[#141413]">
                        {row.col1}
                      </div>
                      <div className="col-span-3 font-mono text-[11px] text-[#57554F]">
                        {row.col2}
                      </div>
                      <div className="col-span-4 text-[#3B3A36]">
                        {row.col3}
                      </div>
                      <div className="col-span-2 text-right">
                        <span className="inline-block font-mono text-[10.5px] px-2 py-0.5 rounded bg-[#F5F4F0] border border-[#DFDCD4] text-[#2D2C29]">
                          {row.col4}
                        </span>
                      </div>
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
