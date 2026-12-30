"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Check, Copy, Download, RotateCcw } from "lucide-react";
import { api, getFileDownloadUrl } from "@/lib/api";
import type { MathTrace } from "@/lib/types";

interface CutPreset {
  id: string;
  label: string;
  sector: string;
  region: string;
  status: string;
  minEv: string;
  exitYear: string;
}

const SAVED_CUTS: CutPreset[] = [
  {
    id: "na_hc_50",
    label: "NA Healthcare > $50M EV (Realized)",
    sector: "Healthcare",
    region: "North America",
    status: "Realized",
    minEv: "50",
    exitYear: "All",
  },
  {
    id: "exits_2024",
    label: "Realized Exits ≥ 2024",
    sector: "All",
    region: "All",
    status: "Realized",
    minEv: "All",
    exitYear: "2024",
  },
  {
    id: "software",
    label: "Vertical Software",
    sector: "Vertical Software",
    region: "All",
    status: "All",
    minEv: "All",
    exitYear: "All",
  },
  {
    id: "industrial",
    label: "Industrial Tech",
    sector: "Industrial Tech",
    region: "All",
    status: "All",
    minEv: "All",
    exitYear: "All",
  },
  {
    id: "europe",
    label: "European Deals",
    sector: "All",
    region: "Europe",
    status: "All",
    minEv: "All",
    exitYear: "All",
  },
  {
    id: "unrealized",
    label: "Active / Unrealized",
    sector: "All",
    region: "All",
    status: "Unrealized",
    minEv: "All",
    exitYear: "All",
  },
  {
    id: "all",
    label: "Full Fund IV (All 18)",
    sector: "All",
    region: "All",
    status: "All",
    minEv: "All",
    exitYear: "All",
  },
];

function buildFilterExpression(
  sector: string,
  region: string,
  status: string,
  minEv: string,
  exitYear: string
) {
  const parts: string[] = [];
  if (region !== "All") parts.push(`geography = '${region}'`);
  if (sector !== "All") parts.push(`sector = '${sector}'`);
  if (status !== "All") parts.push(`status = '${status}'`);
  if (minEv !== "All") parts.push(`enterprise_value_m > ${Number(minEv).toFixed(1)}`);
  if (exitYear !== "All") parts.push(`exit_year >= ${Number(exitYear)}`);
  return parts.length > 0 ? parts.join(" AND ") : "1 = 1";
}

export function TrackRecordView() {
  const [activeCutId, setActiveCutId] = useState<string>("na_hc_50");
  const [sector, setSector] = useState<string>("Healthcare");
  const [region, setRegion] = useState<string>("North America");
  const [status, setStatus] = useState<string>("Realized");
  const [minEv, setMinEv] = useState<string>("50");
  const [exitYear, setExitYear] = useState<string>("All");

  const [trace, setTrace] = useState<MathTrace | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const runFilters = async (
    nextSector: string,
    nextRegion: string,
    nextStatus: string,
    nextMinEv: string,
    nextExitYear: string,
    presetId = "custom"
  ) => {
    setSector(nextSector);
    setRegion(nextRegion);
    setStatus(nextStatus);
    setMinEv(nextMinEv);
    setExitYear(nextExitYear);
    setActiveCutId(presetId);
    setLoading(true);
    try {
      const expr = buildFilterExpression(
        nextSector,
        nextRegion,
        nextStatus,
        nextMinEv,
        nextExitYear
      );
      const res = await api.runLiveSql(expr);
      setTrace(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const first = SAVED_CUTS[0];
    runFilters(
      first.sector,
      first.region,
      first.status,
      first.minEv,
      first.exitYear,
      first.id
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCopyNarrative = () => {
    if (!trace) return;
    navigator.clipboard?.writeText(trace.draft_answer);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const sectorBreakdown = useMemo(() => {
    if (!trace) return [];
    const map = new Map<
      string,
      { sector: string; deals: number; invested: number; realized: number; total: number }
    >();
    trace.rows.forEach((r) => {
      const cur = map.get(r.sector) || {
        sector: r.sector,
        deals: 0,
        invested: 0,
        realized: 0,
        total: 0,
      };
      cur.deals += 1;
      cur.invested += r.invested_capital_m;
      cur.realized += r.realized_value_m;
      cur.total += r.total_value_m;
      map.set(r.sector, cur);
    });
    return Array.from(map.values()).sort((a, b) => b.invested - a.invested);
  }, [trace]);

  const m = trace?.metrics;
  const ft = trace?.fund_totals;

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-white">
      {/* Header */}
      <div className="px-7 py-5 border-b border-[#E6E4DD] bg-white flex flex-wrap items-end justify-between gap-4 shrink-0">
        <div className="space-y-1">
          <h1 className="font-serif text-[23px] leading-tight text-[#141413]">
            Deal Performance
          </h1>
          <p className="text-[13px] text-[#66635B]">
            Filter Meridian Fund IV portfolio performance by sector, region,
            enterprise value, and realization status. Verified as of September
            30, 2026.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <a
            href={getFileDownloadUrl("doc_track_record", "fund_iv_track_record.csv")}
            download="fund_iv_track_record.csv"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#DFDCD4] bg-white hover:bg-[#F5F4F0] text-xs font-medium text-[#2D2C29] transition"
          >
            <Download className="w-3.5 h-3.5 text-[#78746C]" />
            Export CSV
          </a>
          <button
            onClick={handleCopyNarrative}
            disabled={!trace}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#141413] hover:bg-[#2B2A27] text-[#FAF9F6] text-xs font-medium transition cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5" />
                Copied Summary
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy LP Summary
              </>
            )}
          </button>
        </div>
      </div>

      {/* Saved Cut Presets + Clean Business Filter Controls */}
      <div className="px-7 py-3.5 border-b border-[#E6E4DD] bg-[#FAF9F6] space-y-3 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#8A877E] mr-1">
            Saved Cuts:
          </span>
          {SAVED_CUTS.map((cut) => {
            const active = activeCutId === cut.id;
            return (
              <button
                key={cut.id}
                onClick={() =>
                  runFilters(
                    cut.sector,
                    cut.region,
                    cut.status,
                    cut.minEv,
                    cut.exitYear,
                    cut.id
                  )
                }
                className={`px-2.5 py-1 rounded text-xs transition cursor-pointer border ${
                  active
                    ? "bg-[#141413] text-[#FAF9F6] border-[#141413] font-medium"
                    : "bg-white text-[#3B3A36] border-[#DFDCD4] hover:border-[#9E9A90]"
                }`}
              >
                {cut.label}
              </button>
            );
          })}
        </div>

        {/* Plain-English Interactive Filter Controls */}
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <label className="flex items-center gap-1.5 text-[#57554F]">
            <span className="text-[11px] font-medium">Sector</span>
            <select
              value={sector}
              onChange={(e) =>
                runFilters(e.target.value, region, status, minEv, exitYear)
              }
              className="rounded border border-[#D8D5CE] bg-white px-2.5 py-1 text-xs text-[#141413] focus:outline-none focus:border-[#141413]"
            >
              <option value="All">All Sectors</option>
              <option value="Healthcare">Healthcare</option>
              <option value="Vertical Software">Vertical Software</option>
              <option value="Industrial Tech">Industrial Tech</option>
              <option value="Financial Services">Financial Services</option>
            </select>
          </label>

          <label className="flex items-center gap-1.5 text-[#57554F]">
            <span className="text-[11px] font-medium">Region</span>
            <select
              value={region}
              onChange={(e) =>
                runFilters(sector, e.target.value, status, minEv, exitYear)
              }
              className="rounded border border-[#D8D5CE] bg-white px-2.5 py-1 text-xs text-[#141413] focus:outline-none focus:border-[#141413]"
            >
              <option value="All">All Regions</option>
              <option value="North America">North America</option>
              <option value="Europe">Europe</option>
            </select>
          </label>

          <label className="flex items-center gap-1.5 text-[#57554F]">
            <span className="text-[11px] font-medium">Status</span>
            <select
              value={status}
              onChange={(e) =>
                runFilters(sector, region, e.target.value, minEv, exitYear)
              }
              className="rounded border border-[#D8D5CE] bg-white px-2.5 py-1 text-xs text-[#141413] focus:outline-none focus:border-[#141413]"
            >
              <option value="All">Realized &amp; Active</option>
              <option value="Realized">Realized Only</option>
              <option value="Unrealized">Unrealized Only</option>
            </select>
          </label>

          <label className="flex items-center gap-1.5 text-[#57554F]">
            <span className="text-[11px] font-medium">Min EV</span>
            <select
              value={minEv}
              onChange={(e) =>
                runFilters(sector, region, status, e.target.value, exitYear)
              }
              className="rounded border border-[#D8D5CE] bg-white px-2.5 py-1 text-xs text-[#141413] focus:outline-none focus:border-[#141413]"
            >
              <option value="All">Any Size</option>
              <option value="50">Over $50M</option>
              <option value="100">Over $100M</option>
            </select>
          </label>

          <label className="flex items-center gap-1.5 text-[#57554F]">
            <span className="text-[11px] font-medium">Exit Year</span>
            <select
              value={exitYear}
              onChange={(e) =>
                runFilters(sector, region, status, minEv, e.target.value)
              }
              className="rounded border border-[#D8D5CE] bg-white px-2.5 py-1 text-xs text-[#141413] focus:outline-none focus:border-[#141413]"
            >
              <option value="All">Any Year</option>
              <option value="2023">2023 or later</option>
              <option value="2024">2024 or later</option>
              <option value="2025">2025 or later</option>
            </select>
          </label>

          {activeCutId !== "all" && (
            <button
              onClick={() =>
                runFilters("All", "All", "All", "All", "All", "all")
              }
              className="inline-flex items-center gap-1 text-[11px] text-[#78746C] hover:text-[#141413] cursor-pointer ml-1"
            >
              <RotateCcw className="w-3 h-3" />
              Clear filters
            </button>
          )}
          {loading && (
            <span className="text-[11px] text-[#8A877E] ml-auto">
              Updating...
            </span>
          )}
        </div>
      </div>

      {/* 6-Column Financial KPI Strip */}
      {m && (
        <div className="grid grid-cols-2 md:grid-cols-6 border-b border-[#E6E4DD] bg-white divide-x divide-[#ECEAE4] tabular-nums shrink-0">
          <div className="px-5 py-3.5">
            <div className="text-[10px] uppercase tracking-[0.06em] text-[#8A877E]">
              Realized Net IRR
            </div>
            <div className="mt-1 text-[20px] font-semibold text-[#166534]">
              {m.weighted_net_irr.toFixed(1)}%
            </div>
          </div>
          <div className="px-5 py-3.5">
            <div className="text-[10px] uppercase tracking-[0.06em] text-[#8A877E]">
              Realized MOIC
            </div>
            <div className="mt-1 text-[20px] font-semibold text-[#141413]">
              {m.realized_moic.toFixed(2)}x
            </div>
          </div>
          <div className="px-5 py-3.5">
            <div className="text-[10px] uppercase tracking-[0.06em] text-[#8A877E]">
              Gross IRR
            </div>
            <div className="mt-1 text-[20px] font-semibold text-[#3B3A36]">
              {m.weighted_gross_irr.toFixed(1)}%
            </div>
          </div>
          <div className="px-5 py-3.5">
            <div className="text-[10px] uppercase tracking-[0.06em] text-[#8A877E]">
              Invested Capital
            </div>
            <div className="mt-1 text-[20px] font-semibold text-[#141413]">
              ${m.total_invested_m.toFixed(1)}M
            </div>
          </div>
          <div className="px-5 py-3.5">
            <div className="text-[10px] uppercase tracking-[0.06em] text-[#8A877E]">
              Realized Value
            </div>
            <div className="mt-1 text-[20px] font-semibold text-[#141413]">
              ${m.total_realized_m.toFixed(1)}M
            </div>
          </div>
          <div className="px-5 py-3.5">
            <div className="text-[10px] uppercase tracking-[0.06em] text-[#8A877E]">
              Matching Deals
            </div>
            <div className="mt-1 text-[20px] font-semibold text-[#141413]">
              {m.deal_count}
              <span className="text-xs font-normal text-[#8A877E]"> / 18</span>
            </div>
          </div>
        </div>
      )}

      {/* Split Workspace: Matching Portfolio Table + Clean Attribution & LP Summary */}
      {trace && m && ft && (
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* Left: Matching Portfolio Companies */}
          <div className="w-full lg:w-[62%] flex flex-col min-h-0 border-r border-[#E6E4DD] overflow-y-auto">
            <div className="px-6 py-3 border-b border-[#ECEAE4] bg-[#FAF9F6] flex items-center justify-between text-[11px] shrink-0">
              <span className="font-mono uppercase tracking-[0.06em] text-[#78746C] font-medium">
                Portfolio Companies ({trace.rows.length})
              </span>
              <span className="text-[#8A877E]">
                As of September 30, 2026 · USD Millions
              </span>
            </div>

            <div className="overflow-x-auto flex-1">
              <table className="w-full text-[12px] text-left border-collapse tabular-nums">
                <thead className="sticky top-0 bg-white text-[#8A877E] border-b border-[#E6E4DD] text-[10px] uppercase tracking-[0.05em]">
                  <tr>
                    <th className="py-2.5 pl-6 pr-2 font-medium">Deal Name</th>
                    <th className="py-2.5 px-2 font-medium">Sector</th>
                    <th className="py-2.5 px-2 font-medium">Region</th>
                    <th className="py-2.5 px-2 font-medium text-right">EV</th>
                    <th className="py-2.5 px-2 font-medium text-right">Inv.</th>
                    <th className="py-2.5 px-2 font-medium text-right">Real.</th>
                    <th className="py-2.5 px-2 font-medium text-right">MOIC</th>
                    <th className="py-2.5 px-2 font-medium text-right">Net IRR</th>
                    <th className="py-2.5 pl-2 pr-6 font-medium text-right">
                      Gross
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE6]">
                  {trace.rows.map((r) => (
                    <tr key={r.deal_name} className="hover:bg-[#FAF9F6]">
                      <td className="py-2.5 pl-6 pr-2">
                        <div className="font-medium text-[#141413]">
                          {r.deal_name}
                        </div>
                        <div className="text-[10.5px] text-[#8A877E]">
                          {r.entry_year}–{r.exit_year ?? "Active"} · {r.status}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-[#57554F]">{r.sector}</td>
                      <td className="py-2.5 px-2 text-[#57554F]">
                        {r.geography === "North America" ? "N.A." : r.geography}
                      </td>
                      <td className="py-2.5 px-2 text-right text-[#57554F]">
                        ${r.enterprise_value_m.toFixed(0)}M
                      </td>
                      <td className="py-2.5 px-2 text-right text-[#57554F]">
                        ${r.invested_capital_m.toFixed(1)}M
                      </td>
                      <td className="py-2.5 px-2 text-right text-[#57554F]">
                        ${r.realized_value_m.toFixed(1)}M
                      </td>
                      <td className="py-2.5 px-2 text-right font-semibold text-[#141413]">
                        {r.moic.toFixed(2)}x
                      </td>
                      <td className="py-2.5 px-2 text-right font-semibold text-[#166534]">
                        {r.net_irr_pct.toFixed(1)}%
                      </td>
                      <td className="py-2.5 pl-2 pr-6 text-right text-[#66635B]">
                        {r.gross_irr_pct.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                  {trace.rows.length === 0 && (
                    <tr>
                      <td
                        colSpan={9}
                        className="py-10 text-center text-xs text-[#8A877E]"
                      >
                        No portfolio companies match the selected filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right: Cut vs. Full Fund Comparison, Sector Summary & LP-Ready Narrative */}
          <div className="w-full lg:w-[38%] bg-[#FAF9F6] overflow-y-auto p-6 space-y-5">
            {/* Selected Cut vs. Total Fund IV */}
            <div className="space-y-2">
              <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#78746C] font-medium">
                Selected Cut vs. Total Fund IV
              </div>
              <div className="bg-white border border-[#E6E4DD] rounded-md overflow-hidden">
                <table className="w-full text-xs text-left border-collapse tabular-nums">
                  <thead className="bg-[#FAF9F6] border-b border-[#E6E4DD] text-[10px] uppercase text-[#8A877E]">
                    <tr>
                      <th className="py-2 pl-4 pr-2 font-medium">Metric</th>
                      <th className="py-2 px-2 font-medium text-right">
                        Selected Cut
                      </th>
                      <th className="py-2 pl-2 pr-4 font-medium text-right">
                        Total Fund IV
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1EFEA]">
                    <tr>
                      <td className="py-2.5 pl-4 pr-2 text-[#57554F]">Net IRR</td>
                      <td className="py-2.5 px-2 text-right font-semibold text-[#166534]">
                        {m.weighted_net_irr.toFixed(1)}%
                      </td>
                      <td className="py-2.5 pl-2 pr-4 text-right text-[#3B3A36]">
                        {ft.weighted_net_irr.toFixed(1)}%
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pl-4 pr-2 text-[#57554F]">
                        Gross IRR
                      </td>
                      <td className="py-2.5 px-2 text-right font-medium text-[#141413]">
                        {m.weighted_gross_irr.toFixed(1)}%
                      </td>
                      <td className="py-2.5 pl-2 pr-4 text-right text-[#3B3A36]">
                        {ft.weighted_gross_irr.toFixed(1)}%
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pl-4 pr-2 text-[#57554F]">
                        Multiple (MOIC / TVPI)
                      </td>
                      <td className="py-2.5 px-2 text-right font-semibold text-[#141413]">
                        {m.realized_moic.toFixed(2)}x
                      </td>
                      <td className="py-2.5 pl-2 pr-4 text-right text-[#3B3A36]">
                        {ft.tvpi_moic.toFixed(2)}x
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pl-4 pr-2 text-[#57554F]">
                        Invested Capital
                      </td>
                      <td className="py-2.5 px-2 text-right text-[#141413]">
                        ${m.total_invested_m.toFixed(1)}M
                      </td>
                      <td className="py-2.5 pl-2 pr-4 text-right text-[#3B3A36]">
                        ${ft.total_invested_m.toFixed(1)}M
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Sector Allocation Summary */}
            {sectorBreakdown.length > 0 && (
              <div className="space-y-2">
                <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#78746C] font-medium">
                  Sector Summary
                </div>
                <div className="bg-white border border-[#E6E4DD] rounded-md divide-y divide-[#F1EFEA] text-xs tabular-nums">
                  {sectorBreakdown.map((sec) => (
                    <div
                      key={sec.sector}
                      className="px-4 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-medium text-[#141413]">
                          {sec.sector}
                        </div>
                        <div className="text-[10.5px] text-[#8A877E]">
                          {sec.deals} {sec.deals === 1 ? "deal" : "deals"}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-medium text-[#141413]">
                          ${sec.invested.toFixed(1)}M inv.
                        </div>
                        <div className="text-[10.5px] text-[#78746C]">
                          ${sec.total.toFixed(1)}M total val.
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Ready-to-Send SEC-Compliant LP Narrative */}
            <div className="space-y-2">
              <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#166534] font-medium">
                Compliance-Cleared LP Summary
              </div>
              <p className="text-[12.5px] text-[#3B3A36] leading-[1.68] bg-white border border-[#E6E4DD] rounded-md p-4">
                {trace.draft_answer}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
