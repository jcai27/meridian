"use client";

import React, { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import { api } from "@/lib/api";
import type { MathTrace } from "@/lib/types";

interface MathTracePanelProps {
  trace: MathTrace | null;
}

const QUICK_CUTS = [
  {
    label: "NA Healthcare > $50M EV",
    where:
      "geography = 'North America' AND sector = 'Healthcare' AND status = 'Realized' AND enterprise_value_m > 50.0",
  },
  {
    label: "Exits ≥ 2024",
    where: "status = 'Realized' AND exit_year >= 2024",
  },
  {
    label: "Vertical Software",
    where: "sector = 'Vertical Software'",
  },
  {
    label: "All 18 Deals",
    where: "1 = 1",
  },
];

export function MathTracePanel({ trace }: MathTracePanelProps) {
  const [liveTrace, setLiveTrace] = useState<MathTrace | null>(trace);
  const [activeWhere, setActiveWhere] = useState<string>(
    trace?.where_clause || ""
  );
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLiveTrace(trace);
    setActiveWhere(trace?.where_clause || "");
  }, [trace]);

  const applyCut = async (whereClause: string) => {
    setLoading(true);
    try {
      const updated = await api.runLiveSql(whereClause);
      setLiveTrace(updated);
      setActiveWhere(whereClause);
    } finally {
      setLoading(false);
    }
  };

  if (!liveTrace) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-10 text-center space-y-2 bg-[#FAF9F6]">
        <p className="text-[13px] font-medium text-[#2D2C29]">
          No portfolio cut selected
        </p>
        <p className="text-xs text-[#8A877E] max-w-xs leading-relaxed">
          Select Q-04 or Q-05 to inspect the underlying Fund IV deals and
          verified performance summary.
        </p>
      </div>
    );
  }

  const m = liveTrace.metrics;
  const ft = liveTrace.fund_totals;

  return (
    <div className="flex flex-col h-full overflow-y-auto bg-[#FAF9F6] divide-y divide-[#E6E4DD]">
      {/* Provenance Bar */}
      <div className="px-5 py-3.5 bg-[#FAF9F6] flex items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 text-[10.5px] font-mono text-[#166534] font-medium uppercase tracking-[0.04em]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#15803D]" />
            Verified Fund IV Track Record
          </div>
          <div className="text-[11.5px] text-[#66635B] mt-0.5">
            Source: S&amp;P iLEVEL · As of September 30, 2026
          </div>
        </div>
        {trace && activeWhere !== trace.where_clause && (
          <button
            onClick={() => applyCut(trace.where_clause)}
            className="inline-flex items-center gap-1 text-[11px] text-[#57554F] hover:text-[#141413] cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        )}
      </div>

      {/* Crisp 4-Column Financial Metric Strip */}
      <div className="grid grid-cols-4 bg-white divide-x divide-[#ECEAE4] tabular-nums">
        <div className="px-4 py-3.5">
          <div className="text-[10px] uppercase tracking-[0.05em] text-[#8A877E]">
            Realized Net IRR
          </div>
          <div className="mt-1 text-[20px] font-semibold tracking-tight text-[#166534]">
            {m.weighted_net_irr.toFixed(1)}%
          </div>
          <div className="text-[10.5px] text-[#8A877E]">Net of fees</div>
        </div>
        <div className="px-4 py-3.5">
          <div className="text-[10px] uppercase tracking-[0.05em] text-[#8A877E]">
            Realized MOIC
          </div>
          <div className="mt-1 text-[20px] font-semibold tracking-tight text-[#141413]">
            {m.realized_moic.toFixed(2)}x
          </div>
          <div className="text-[10.5px] text-[#8A877E]">
            ${m.total_realized_m.toFixed(1)}M / ${m.total_invested_m.toFixed(1)}M
          </div>
        </div>
        <div className="px-4 py-3.5">
          <div className="text-[10px] uppercase tracking-[0.05em] text-[#8A877E]">
            Gross IRR
          </div>
          <div className="mt-1 text-[20px] font-semibold tracking-tight text-[#3B3A36]">
            {m.weighted_gross_irr.toFixed(1)}%
          </div>
          <div className="text-[10.5px] text-[#8A877E]">Pre-fee return</div>
        </div>
        <div className="px-4 py-3.5">
          <div className="text-[10px] uppercase tracking-[0.05em] text-[#8A877E]">
            Deals
          </div>
          <div className="mt-1 text-[20px] font-semibold tracking-tight text-[#141413]">
            {m.deal_count}
            <span className="text-xs font-normal text-[#8A877E]"> / 18</span>
          </div>
          <div className="text-[10.5px] text-[#8A877E]">
            ${m.total_invested_m.toFixed(1)}M inv.
          </div>
        </div>
      </div>

      {/* Applied Criteria & Quick Views */}
      <div className="p-5 space-y-3">
        <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#78746C] font-medium">
          Applied Criteria
        </div>
        <div className="flex flex-wrap gap-1.5">
          {liveTrace.filter_labels.map((lbl, idx) => (
            <span
              key={idx}
              className="text-[11px] px-2.5 py-1 rounded bg-white border border-[#DFDCD4] text-[#2D2C29] font-medium"
            >
              {lbl.replace("Custom Filter: ", "")}
            </span>
          ))}
        </div>

        <div className="pt-1 space-y-1.5">
          <div className="text-[10px] font-mono uppercase tracking-[0.06em] text-[#8A877E]">
            Compare Another Cut
          </div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_CUTS.map((cut) => (
              <button
                key={cut.label}
                disabled={loading}
                onClick={() => applyCut(cut.where)}
                className={`text-[11px] px-2.5 py-1 rounded border transition cursor-pointer ${
                  activeWhere === cut.where
                    ? "bg-[#141413] text-[#FAF9F6] border-[#141413]"
                    : "bg-white text-[#57554F] border-[#DFDCD4] hover:border-[#9E9A90]"
                }`}
              >
                {cut.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Capital Summary vs. Full Fund IV */}
      <div className="p-5 space-y-2.5">
        <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#78746C] font-medium">
          Capital Summary &amp; Total Fund Context
        </div>
        <div className="bg-white border border-[#E6E4DD] rounded-md divide-y divide-[#F1EFEA] text-xs tabular-nums">
          <div className="px-3.5 py-2.5 flex items-center justify-between">
            <span className="text-[#57554F]">Total Invested Capital (Cut)</span>
            <span className="font-semibold text-[#141413]">
              ${m.total_invested_m.toFixed(1)}M
            </span>
          </div>
          <div className="px-3.5 py-2.5 flex items-center justify-between">
            <span className="text-[#57554F]">Total Realized Proceeds (Cut)</span>
            <span className="font-semibold text-[#141413]">
              ${m.total_realized_m.toFixed(1)}M
            </span>
          </div>
          <div className="px-3.5 py-2.5 flex items-center justify-between">
            <span className="text-[#57554F]">Total Fund IV (All 18 Deals)</span>
            <span className="font-medium text-[#3B3A36]">
              {ft.weighted_net_irr.toFixed(1)}% Net · {ft.weighted_gross_irr.toFixed(1)}% Gross · {ft.tvpi_moic.toFixed(2)}x TVPI
            </span>
          </div>
        </div>
      </div>

      {/* Underlying Filtered Portfolio Companies */}
      <div className="p-5 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#78746C] font-medium">
            Included Portfolio Companies ({liveTrace.rows.length})
          </span>
          <span className="text-[11px] text-[#8A877E]">USD Millions</span>
        </div>

        <div className="bg-white border border-[#E6E4DD] rounded-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] text-left border-collapse tabular-nums">
              <thead className="bg-[#FAF9F6] text-[#8A877E] border-b border-[#E6E4DD] text-[10px] uppercase tracking-[0.04em]">
                <tr>
                  <th className="py-2 pl-3.5 pr-2 font-medium">Deal</th>
                  <th className="py-2 px-1.5 font-medium text-right">EV</th>
                  <th className="py-2 px-1.5 font-medium text-right">Inv.</th>
                  <th className="py-2 px-1.5 font-medium text-right">Real.</th>
                  <th className="py-2 px-1.5 font-medium text-right">MOIC</th>
                  <th className="py-2 px-1.5 font-medium text-right">Net</th>
                  <th className="py-2 pl-1.5 pr-3.5 font-medium text-right">
                    Gross
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1EFEA]">
                {liveTrace.rows.map((r) => (
                  <tr key={r.deal_name} className="hover:bg-[#FAF9F6]">
                    <td className="py-2 pl-3.5 pr-2">
                      <div className="font-medium text-[#141413]">
                        {r.deal_name}
                      </div>
                      <div className="text-[10px] text-[#8A877E]">
                        {r.entry_year}–{r.exit_year ?? "Active"} · {r.sector}
                      </div>
                    </td>
                    <td className="py-2 px-1.5 text-right text-[#57554F]">
                      ${r.enterprise_value_m.toFixed(0)}M
                    </td>
                    <td className="py-2 px-1.5 text-right text-[#57554F]">
                      ${r.invested_capital_m.toFixed(1)}M
                    </td>
                    <td className="py-2 px-1.5 text-right text-[#57554F]">
                      ${r.realized_value_m.toFixed(1)}M
                    </td>
                    <td className="py-2 px-1.5 text-right font-semibold text-[#141413]">
                      {r.moic.toFixed(2)}x
                    </td>
                    <td className="py-2 px-1.5 text-right font-semibold text-[#166534]">
                      {r.net_irr_pct.toFixed(1)}%
                    </td>
                    <td className="py-2 pl-1.5 pr-3.5 text-right text-[#66635B]">
                      {r.gross_irr_pct.toFixed(1)}%
                    </td>
                  </tr>
                ))}
                {liveTrace.rows.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-6 text-center text-xs text-[#8A877E]"
                    >
                      No deals match these criteria.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
