"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Copy,
  Download,
  FileText,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { api, getFileDownloadUrl } from "@/lib/api";
import type { FundTotals, TrackRecordRow } from "@/lib/types";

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
    id: "all",
    label: "All Deals",
    sector: "All",
    region: "All",
    status: "All",
    minEv: "All",
    exitYear: "All",
  },
  {
    id: "na_hc_50",
    label: "NA Healthcare > $50M",
    sector: "Healthcare",
    region: "North America",
    status: "Realized",
    minEv: "50",
    exitYear: "All",
  },
  {
    id: "realized",
    label: "Realized",
    sector: "All",
    region: "All",
    status: "Realized",
    minEv: "All",
    exitYear: "All",
  },
  {
    id: "unrealized",
    label: "Active",
    sector: "All",
    region: "All",
    status: "Unrealized",
    minEv: "All",
    exitYear: "All",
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
    id: "europe",
    label: "Europe",
    sector: "All",
    region: "Europe",
    status: "All",
    minEv: "All",
    exitYear: "All",
  },
];

type SortKey =
  | "deal_name"
  | "sector"
  | "geography"
  | "status"
  | "enterprise_value_m"
  | "invested_capital_m"
  | "realized_value_m"
  | "moic"
  | "net_irr_pct"
  | "gross_irr_pct";

export function TrackRecordView() {
  const [allDeals, setAllDeals] = useState<TrackRecordRow[]>([]);
  const [fundTotals, setFundTotals] = useState<FundTotals | null>(null);
  const [loading, setLoading] = useState(true);

  const [query, setQuery] = useState("");
  const [activeCutId, setActiveCutId] = useState<string>("all");
  const [sector, setSector] = useState<string>("All");
  const [region, setRegion] = useState<string>("All");
  const [status, setStatus] = useState<string>("All");
  const [minEv, setMinEv] = useState<string>("All");
  const [exitYear, setExitYear] = useState<string>("All");
  const [showFilters, setShowFilters] = useState(false);

  const [sortKey, setSortKey] = useState<SortKey>("invested_capital_m");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const [selectedDeal, setSelectedDeal] = useState<TrackRecordRow | null>(null);
  const [showSummarySheet, setShowSummarySheet] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setLoading(true);
    api
      .runLiveSql("1 = 1")
      .then((res) => {
        setAllDeals(res.rows);
        setFundTotals(res.fund_totals);
      })
      .finally(() => setLoading(false));
  }, []);

  const applyPreset = (cut: CutPreset) => {
    setActiveCutId(cut.id);
    setSector(cut.sector);
    setRegion(cut.region);
    setStatus(cut.status);
    setMinEv(cut.minEv);
    setExitYear(cut.exitYear);
  };

  const resetAll = () => {
    setQuery("");
    applyPreset(SAVED_CUTS[0]);
  };

  const activeFilterCount = [sector, region, status, minEv, exitYear].filter(
    (v) => v !== "All"
  ).length;

  const filteredDeals = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allDeals
      .filter((r) => {
        if (sector !== "All" && r.sector !== sector) return false;
        if (region !== "All" && r.geography !== region) return false;
        if (status !== "All" && r.status !== status) return false;
        if (minEv !== "All" && !(r.enterprise_value_m > Number(minEv)))
          return false;
        if (exitYear !== "All" && (!r.exit_year || r.exit_year < Number(exitYear)))
          return false;
        if (q) {
          const hay = `${r.deal_name} ${r.sector} ${r.geography} ${r.status} ${r.entry_year} ${r.exit_year ?? "active"}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const av = a[sortKey];
        const bv = b[sortKey];
        if (typeof av === "string" && typeof bv === "string") {
          return sortDir === "asc"
            ? av.localeCompare(bv)
            : bv.localeCompare(av);
        }
        return sortDir === "asc"
          ? Number(av) - Number(bv)
          : Number(bv) - Number(av);
      });
  }, [allDeals, query, sector, region, status, minEv, exitYear, sortKey, sortDir]);

  const metrics = useMemo(() => {
    const count = filteredDeals.length;
    const realizedCount = filteredDeals.filter(
      (r) => r.status === "Realized"
    ).length;
    const activeCount = count - realizedCount;
    const inv = filteredDeals.reduce((s, r) => s + r.invested_capital_m, 0);
    const real = filteredDeals.reduce((s, r) => s + r.realized_value_m, 0);
    const val = filteredDeals.reduce((s, r) => s + r.total_value_m, 0);
    const tvpi = inv > 0 ? val / inv : 0;
    const dpi = inv > 0 ? real / inv : 0;
    const netIrr =
      inv > 0
        ? filteredDeals.reduce(
            (s, r) => s + r.invested_capital_m * r.net_irr_pct,
            0
          ) / inv
        : 0;
    const grossIrr =
      inv > 0
        ? filteredDeals.reduce(
            (s, r) => s + r.invested_capital_m * r.gross_irr_pct,
            0
          ) / inv
        : 0;
    const allRealized = count > 0 && activeCount === 0;
    return {
      count,
      realizedCount,
      activeCount,
      inv,
      real,
      val,
      tvpi,
      dpi,
      netIrr,
      grossIrr,
      allRealized,
    };
  }, [filteredDeals]);

  const lpSummaryText = useMemo(() => {
    if (filteredDeals.length === 0) {
      return "No Meridian Fund IV portfolio companies match the active filters.";
    }
    const dealList = filteredDeals
      .slice(0, 6)
      .map(
        (r) =>
          `${r.deal_name} (${r.moic.toFixed(2)}x MOIC, ${r.net_irr_pct.toFixed(1)}% Net IRR)`
      )
      .join(", ");
    const suffix =
      filteredDeals.length > 6
        ? `, plus ${filteredDeals.length - 6} additional investments`
        : "";
    const multipleLabel = metrics.allRealized
      ? `${metrics.dpi.toFixed(2)}x Realized MOIC`
      : `${metrics.tvpi.toFixed(2)}x TVPI (${metrics.dpi.toFixed(2)}x DPI)`;
    const ft = fundTotals;
    const fundLine = ft
      ? ` For full fund context, total Meridian Fund IV net performance across all ${ft.deal_count} investments is ${ft.weighted_net_irr.toFixed(1)}% Net IRR, ${ft.weighted_gross_irr.toFixed(1)}% Gross IRR, ${ft.tvpi_moic.toFixed(2)}x TVPI, and ${ft.dpi.toFixed(2)}x DPI.`
      : "";
    return `Across the ${metrics.count} matching Meridian Fund IV ${metrics.count === 1 ? "investment" : "investments"} (${dealList}${suffix}), Meridian has deployed $${metrics.inv.toFixed(1)}M and generated $${metrics.val.toFixed(1)}M in total value ($${metrics.real.toFixed(1)}M realized), representing a ${metrics.netIrr.toFixed(1)}% capital-weighted Net IRR (${metrics.grossIrr.toFixed(1)}% Gross IRR) and ${multipleLabel} as of September 30, 2026.${fundLine} Net returns reflect the deduction of all management fees, fund expenses, and carried interest; past performance is not indicative of future results.`;
  }, [filteredDeals, metrics, fundTotals]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(
        key === "deal_name" || key === "sector" || key === "geography" || key === "status"
          ? "asc"
          : "desc"
      );
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) {
      return <ArrowUpDown className="w-3 h-3 text-[#C2BEB5] inline ml-1" />;
    }
    return sortDir === "asc" ? (
      <ArrowUp className="w-3 h-3 text-[#141413] inline ml-1" />
    ) : (
      <ArrowDown className="w-3 h-3 text-[#141413] inline ml-1" />
    );
  };

  const handleCopySummary = () => {
    navigator.clipboard?.writeText(lpSummaryText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const isFiltered = activeFilterCount > 0 || query.trim().length > 0;

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F2F1EC] relative">
      {/* Crisp Page Header Band */}
      <div className="px-7 py-5 border-b border-[#DCD8CF] bg-white flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div>
          <h1 className="font-serif text-[25px] font-semibold tracking-[-0.02em] leading-tight text-[#141413]">
            Deal Performance
          </h1>
          <p className="text-[12.5px] font-medium text-[#66635B] mt-1">
            Meridian Fund IV · Verified portfolio returns as of September 30, 2026
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setSelectedDeal(null);
              setShowSummarySheet(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D4D0C7] bg-[#FAF9F6] hover:bg-[#EFECE6] text-xs font-semibold text-[#141413] transition cursor-pointer shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
          >
            <FileText className="w-3.5 h-3.5 text-[#57554F]" />
            LP Summary
          </button>
          <a
            href={getFileDownloadUrl("doc_track_record", "fund_iv_track_record.csv")}
            download="fund_iv_track_record.csv"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#141413] hover:bg-[#2B2A27] text-xs font-semibold text-white transition shadow-sm"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </a>
        </div>
      </div>

      {/* Scrollable Elevated Workspace Canvas */}
      <div className="flex-1 min-h-0 overflow-y-auto px-7 py-6 space-y-5">
        {/* 4 Distinct Elevated Hero KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
          <div className="bg-white border border-[#D8D4CA] rounded-xl p-5 shadow-[0_1px_3px_rgba(20,20,19,0.05)] flex flex-col justify-between">
            <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#66635B]">
              {metrics.allRealized ? "Realized Net IRR" : "Net IRR"}
            </div>
            <div className="mt-2.5 text-[34px] leading-none font-bold tracking-[-0.03em] text-[#15803D]">
              {metrics.netIrr.toFixed(1)}%
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#F0EDE6] flex items-center justify-between text-[11.5px]">
              <span className="text-[#78746C] font-medium">Gross IRR</span>
              <span className="font-mono font-semibold text-[#2D2C29]">
                {metrics.grossIrr.toFixed(1)}%
              </span>
            </div>
          </div>

          <div className="bg-white border border-[#D8D4CA] rounded-xl p-5 shadow-[0_1px_3px_rgba(20,20,19,0.05)] flex flex-col justify-between">
            <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#66635B]">
              {metrics.allRealized ? "Realized MOIC" : "Total Multiple (TVPI)"}
            </div>
            <div className="mt-2.5 text-[34px] leading-none font-bold tracking-[-0.03em] text-[#141413]">
              {(metrics.allRealized ? metrics.dpi : metrics.tvpi).toFixed(2)}x
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#F0EDE6] flex items-center justify-between text-[11.5px]">
              <span className="text-[#78746C] font-medium">
                {metrics.allRealized ? "Cash Status" : "Realized (DPI)"}
              </span>
              <span className="font-mono font-semibold text-[#2D2C29]">
                {metrics.allRealized ? "100% Realized" : `${metrics.dpi.toFixed(2)}x`}
              </span>
            </div>
          </div>

          <div className="bg-white border border-[#D8D4CA] rounded-xl p-5 shadow-[0_1px_3px_rgba(20,20,19,0.05)] flex flex-col justify-between">
            <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#66635B]">
              Total Value
            </div>
            <div className="mt-2.5 text-[34px] leading-none font-bold tracking-[-0.03em] text-[#141413]">
              ${metrics.val.toFixed(1)}M
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#F0EDE6] flex items-center justify-between text-[11.5px]">
              <span className="text-[#78746C] font-medium">
                ${metrics.inv.toFixed(1)}M invested
              </span>
              <span className="font-mono font-semibold text-[#2D2C29]">
                ${metrics.real.toFixed(1)}M real.
              </span>
            </div>
          </div>

          <div className="bg-white border border-[#D8D4CA] rounded-xl p-5 shadow-[0_1px_3px_rgba(20,20,19,0.05)] flex flex-col justify-between">
            <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#66635B]">
              Portfolio Deals
            </div>
            <div className="mt-2.5 text-[34px] leading-none font-bold tracking-[-0.03em] text-[#141413]">
              {metrics.count}
              <span className="text-[16px] font-semibold text-[#9E9A90] ml-1.5">
                / {allDeals.length || 18}
              </span>
            </div>
            <div className="mt-3 pt-2.5 border-t border-[#F0EDE6] flex items-center justify-between text-[11.5px]">
              <span className="font-semibold text-[#15803D]">
                {metrics.realizedCount} realized
              </span>
              <span className="font-medium text-[#66635B]">
                {metrics.activeCount} active
              </span>
            </div>
          </div>
        </div>

        {/* Elevated Portfolio Directory Card (Search + Quick Cuts + Sortable Table) */}
        <div className="bg-white border border-[#D8D4CA] rounded-xl shadow-[0_1px_3px_rgba(20,20,19,0.05)] overflow-hidden">
          {/* Toolbar Header Band */}
          <div className="px-5 py-3.5 border-b border-[#E2DFD7] bg-[#FAF9F6] space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              {/* Instant Search */}
              <div className="relative w-full sm:w-[270px]">
                <Search className="w-3.5 h-3.5 text-[#66635B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search company, sector, region, year..."
                  className="w-full rounded-lg border border-[#D4D0C7] bg-white pl-8 pr-7 py-1.5 text-xs font-medium text-[#141413] placeholder:text-[#9E9A90] focus:outline-none focus:border-[#141413] focus:ring-1 focus:ring-[#141413]/15 transition"
                />
                {query && (
                  <button
                    onClick={() => setQuery("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#78746C] hover:text-[#141413] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Segmented Quick-Cut Navigation Strip */}
              <div className="flex items-center gap-1 bg-[#EAE7DF] p-1 rounded-lg border border-[#DCD8CF] overflow-x-auto">
                {SAVED_CUTS.map((cut) => {
                  const active = activeCutId === cut.id && !query.trim();
                  return (
                    <button
                      key={cut.id}
                      onClick={() => applyPreset(cut)}
                      className={`px-2.5 py-1 rounded-md text-xs whitespace-nowrap transition cursor-pointer ${
                        active
                          ? "bg-white text-[#141413] font-semibold shadow-sm"
                          : "text-[#57554F] font-medium hover:text-[#141413]"
                      }`}
                    >
                      {cut.label}
                    </button>
                  );
                })}
              </div>

              {/* Right-Aligned Filter Toggle & Reset */}
              <div className="ml-auto flex items-center gap-2">
                {isFiltered && (
                  <button
                    onClick={resetAll}
                    className="text-xs font-semibold text-[#66635B] hover:text-[#141413] underline underline-offset-2 cursor-pointer px-1.5"
                  >
                    Reset
                  </button>
                )}
                <button
                  onClick={() => setShowFilters((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                    showFilters || activeFilterCount > 0
                      ? "border-[#141413] bg-[#141413] text-white"
                      : "border-[#D4D0C7] bg-white text-[#2D2C29] hover:border-[#141413]"
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Filters
                  {activeFilterCount > 0 && (
                    <span className="ml-0.5 px-1.5 py-[1px] rounded-full bg-white text-[#141413] text-[10px] font-mono font-bold">
                      {activeFilterCount}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* Optional Expanded Filter Row */}
            {showFilters && (
              <div className="pt-3 border-t border-[#E6E4DD] flex flex-wrap items-center gap-3 text-xs">
                <label className="flex items-center gap-1.5 font-semibold text-[#44423D]">
                  <span>Sector</span>
                  <select
                    value={sector}
                    onChange={(e) => {
                      setSector(e.target.value);
                      setActiveCutId("custom");
                    }}
                    className="rounded-md border border-[#CFCBC2] bg-white px-2.5 py-1 text-xs font-medium text-[#141413] focus:outline-none focus:border-[#141413]"
                  >
                    <option value="All">All Sectors</option>
                    <option value="Healthcare">Healthcare</option>
                    <option value="Vertical Software">Vertical Software</option>
                    <option value="Industrial Tech">Industrial Tech</option>
                    <option value="Financial Services">Financial Services</option>
                  </select>
                </label>

                <label className="flex items-center gap-1.5 font-semibold text-[#44423D]">
                  <span>Region</span>
                  <select
                    value={region}
                    onChange={(e) => {
                      setRegion(e.target.value);
                      setActiveCutId("custom");
                    }}
                    className="rounded-md border border-[#CFCBC2] bg-white px-2.5 py-1 text-xs font-medium text-[#141413] focus:outline-none focus:border-[#141413]"
                  >
                    <option value="All">All Regions</option>
                    <option value="North America">North America</option>
                    <option value="Europe">Europe</option>
                  </select>
                </label>

                <label className="flex items-center gap-1.5 font-semibold text-[#44423D]">
                  <span>Status</span>
                  <select
                    value={status}
                    onChange={(e) => {
                      setStatus(e.target.value);
                      setActiveCutId("custom");
                    }}
                    className="rounded-md border border-[#CFCBC2] bg-white px-2.5 py-1 text-xs font-medium text-[#141413] focus:outline-none focus:border-[#141413]"
                  >
                    <option value="All">Realized &amp; Active</option>
                    <option value="Realized">Realized</option>
                    <option value="Unrealized">Active</option>
                  </select>
                </label>

                <label className="flex items-center gap-1.5 font-semibold text-[#44423D]">
                  <span>Min EV</span>
                  <select
                    value={minEv}
                    onChange={(e) => {
                      setMinEv(e.target.value);
                      setActiveCutId("custom");
                    }}
                    className="rounded-md border border-[#CFCBC2] bg-white px-2.5 py-1 text-xs font-medium text-[#141413] focus:outline-none focus:border-[#141413]"
                  >
                    <option value="All">Any Size</option>
                    <option value="50">Over $50M</option>
                    <option value="100">Over $100M</option>
                  </select>
                </label>

                <label className="flex items-center gap-1.5 font-semibold text-[#44423D]">
                  <span>Exit Year</span>
                  <select
                    value={exitYear}
                    onChange={(e) => {
                      setExitYear(e.target.value);
                      setActiveCutId("custom");
                    }}
                    className="rounded-md border border-[#CFCBC2] bg-white px-2.5 py-1 text-xs font-medium text-[#141413] focus:outline-none focus:border-[#141413]"
                  >
                    <option value="All">Any Year</option>
                    <option value="2023">2023 or later</option>
                    <option value="2024">2024 or later</option>
                    <option value="2025">2025 or later</option>
                  </select>
                </label>
              </div>
            )}
          </div>

          {/* Spacious Sortable Table with Distinct Tinted Uppercase Header */}
          {loading ? (
            <div className="py-16 text-center text-xs font-medium text-[#8A877E]">
              Loading Fund IV portfolio...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] text-left border-collapse tabular-nums">
                <thead className="bg-[#F3F2EC] border-b border-[#DCD8CF] text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#57554F] select-none">
                  <tr>
                    <th
                      onClick={() => toggleSort("deal_name")}
                      className="py-3 pl-5 pr-3 cursor-pointer hover:text-[#141413] whitespace-nowrap"
                    >
                      Company {renderSortIcon("deal_name")}
                    </th>
                    <th
                      onClick={() => toggleSort("sector")}
                      className="py-3 px-3 cursor-pointer hover:text-[#141413] whitespace-nowrap"
                    >
                      Sector {renderSortIcon("sector")}
                    </th>
                    <th
                      onClick={() => toggleSort("geography")}
                      className="py-3 px-3 cursor-pointer hover:text-[#141413] whitespace-nowrap"
                    >
                      Region {renderSortIcon("geography")}
                    </th>
                    <th
                      onClick={() => toggleSort("status")}
                      className="py-3 px-3 cursor-pointer hover:text-[#141413] whitespace-nowrap"
                    >
                      Status {renderSortIcon("status")}
                    </th>
                    <th
                      onClick={() => toggleSort("enterprise_value_m")}
                      className="py-3 px-3 text-right cursor-pointer hover:text-[#141413] whitespace-nowrap"
                    >
                      Enterprise Value {renderSortIcon("enterprise_value_m")}
                    </th>
                    <th
                      onClick={() => toggleSort("invested_capital_m")}
                      className="py-3 px-3 text-right cursor-pointer hover:text-[#141413] whitespace-nowrap"
                    >
                      Invested {renderSortIcon("invested_capital_m")}
                    </th>
                    <th
                      onClick={() => toggleSort("realized_value_m")}
                      className="py-3 px-3 text-right cursor-pointer hover:text-[#141413] whitespace-nowrap"
                    >
                      Realized {renderSortIcon("realized_value_m")}
                    </th>
                    <th
                      onClick={() => toggleSort("moic")}
                      className="py-3 px-3 text-right cursor-pointer hover:text-[#141413] whitespace-nowrap"
                    >
                      MOIC {renderSortIcon("moic")}
                    </th>
                    <th
                      onClick={() => toggleSort("net_irr_pct")}
                      className="py-3 px-3 text-right cursor-pointer hover:text-[#141413] whitespace-nowrap"
                    >
                      Net IRR {renderSortIcon("net_irr_pct")}
                    </th>
                    <th
                      onClick={() => toggleSort("gross_irr_pct")}
                      className="py-3 pl-3 pr-5 text-right cursor-pointer hover:text-[#141413] whitespace-nowrap"
                    >
                      Gross IRR {renderSortIcon("gross_irr_pct")}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEAE4]">
                  {filteredDeals.map((r) => {
                    const isSelected = selectedDeal?.deal_name === r.deal_name;
                    return (
                      <tr
                        key={r.deal_name}
                        onClick={() => {
                          setShowSummarySheet(false);
                          setSelectedDeal(r);
                        }}
                        className={`cursor-pointer transition ${
                          isSelected ? "bg-[#F3F2EC]" : "hover:bg-[#FAF9F5]"
                        }`}
                      >
                        <td className="py-3.5 pl-5 pr-3">
                          <div className="font-semibold text-[#141413]">
                            {r.deal_name}
                          </div>
                          <div className="text-[11px] font-mono text-[#78746C] mt-0.5">
                            {r.entry_year} – {r.exit_year ?? "Present"}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#F5F4F0] border border-[#E2DFD7] text-[11.5px] font-medium text-[#3B3A36]">
                            {r.sector}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-[#44423D] font-medium whitespace-nowrap">
                          {r.geography}
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                              r.status === "Realized"
                                ? "bg-[#ECFDF5] text-[#166534] border-[#BBF7D0]"
                                : "bg-[#F3F2EE] text-[#57554F] border-[#D8D4CA]"
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                r.status === "Realized"
                                  ? "bg-[#166534]"
                                  : "bg-[#8A877E]"
                              }`}
                            />
                            {r.status === "Unrealized" ? "Active" : r.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono text-[12.5px] text-[#57554F]">
                          ${r.enterprise_value_m.toFixed(0)}M
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono text-[12.5px] font-medium text-[#141413]">
                          ${r.invested_capital_m.toFixed(1)}M
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono text-[12.5px] text-[#57554F]">
                          {r.realized_value_m > 0
                            ? `$${r.realized_value_m.toFixed(1)}M`
                            : "—"}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono font-bold text-[#141413]">
                          {r.moic.toFixed(2)}x
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono font-bold text-[#15803D]">
                          {r.net_irr_pct.toFixed(1)}%
                        </td>
                        <td className="py-3.5 pl-3 pr-5 text-right font-mono text-[12.5px] text-[#78746C]">
                          {r.gross_irr_pct.toFixed(1)}%
                        </td>
                      </tr>
                    );
                  })}
                  {filteredDeals.length === 0 && (
                    <tr>
                      <td
                        colSpan={10}
                        className="py-16 text-center text-xs text-[#78746C]"
                      >
                        No deals match your search.{" "}
                        <button
                          onClick={resetAll}
                          className="font-semibold underline text-[#141413] cursor-pointer ml-1"
                        >
                          Reset filters
                        </button>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* On-Demand Slide-Over: Selected Deal Detail */}
      {selectedDeal && (
        <div className="fixed inset-y-0 right-0 w-full max-w-md bg-white border-l border-[#E6E4DD] shadow-xl z-40 flex flex-col">
          <div className="px-6 py-4 border-b border-[#ECEAE4] flex items-center justify-between">
            <div>
              <div className="text-[11px] text-[#8A877E]">
                {selectedDeal.sector} · {selectedDeal.geography}
              </div>
              <h2 className="font-serif text-[20px] text-[#141413]">
                {selectedDeal.deal_name}
              </h2>
            </div>
            <button
              onClick={() => setSelectedDeal(null)}
              className="p-1.5 rounded hover:bg-[#F3F2ED] text-[#66635B] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6 tabular-nums">
            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 rounded-md bg-[#FAF9F6]">
                <div className="text-[11px] text-[#8A877E]">Net IRR</div>
                <div className="mt-1 text-[26px] font-semibold text-[#166534]">
                  {selectedDeal.net_irr_pct.toFixed(1)}%
                </div>
                <div className="text-[11px] text-[#78746C] mt-0.5">
                  {selectedDeal.gross_irr_pct.toFixed(1)}% Gross IRR
                </div>
              </div>
              <div className="p-4 rounded-md bg-[#FAF9F6]">
                <div className="text-[11px] text-[#8A877E]">MOIC</div>
                <div className="mt-1 text-[26px] font-semibold text-[#141413]">
                  {selectedDeal.moic.toFixed(2)}x
                </div>
                <div className="text-[11px] text-[#78746C] mt-0.5">
                  {selectedDeal.status === "Unrealized" ? "Active" : "Realized"}
                </div>
              </div>
            </div>

            <div className="divide-y divide-[#F1EFEA] text-[13px]">
              <div className="py-3 flex justify-between">
                <span className="text-[#78746C]">Holding Period</span>
                <span className="text-[#141413] font-medium">
                  {selectedDeal.entry_year} – {selectedDeal.exit_year ?? "Active"}
                </span>
              </div>
              <div className="py-3 flex justify-between">
                <span className="text-[#78746C]">Enterprise Value</span>
                <span className="text-[#141413] font-medium">
                  ${selectedDeal.enterprise_value_m.toFixed(0)}M
                </span>
              </div>
              <div className="py-3 flex justify-between">
                <span className="text-[#78746C]">Invested Capital</span>
                <span className="text-[#141413] font-medium">
                  ${selectedDeal.invested_capital_m.toFixed(1)}M
                </span>
              </div>
              <div className="py-3 flex justify-between">
                <span className="text-[#78746C]">Realized Proceeds</span>
                <span className="text-[#141413] font-medium">
                  ${selectedDeal.realized_value_m.toFixed(1)}M
                </span>
              </div>
              <div className="py-3 flex justify-between">
                <span className="text-[#78746C]">Total Value</span>
                <span className="text-[#141413] font-medium">
                  ${selectedDeal.total_value_m.toFixed(1)}M
                </span>
              </div>
              {fundTotals && (
                <div className="py-3 flex justify-between">
                  <span className="text-[#78746C]">vs. Fund IV Net IRR</span>
                  <span
                    className={`font-medium ${
                      selectedDeal.net_irr_pct >= fundTotals.weighted_net_irr
                        ? "text-[#166534]"
                        : "text-[#57554F]"
                    }`}
                  >
                    {selectedDeal.net_irr_pct >= fundTotals.weighted_net_irr
                      ? "+"
                      : ""}
                    {(
                      selectedDeal.net_irr_pct - fundTotals.weighted_net_irr
                    ).toFixed(1)}
                    % ({fundTotals.weighted_net_irr.toFixed(1)}% fund avg)
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* On-Demand Slide-Over: Plain-Text LP Summary */}
      {showSummarySheet && (
        <div className="fixed inset-y-0 right-0 w-full max-w-md bg-white border-l border-[#E6E4DD] shadow-xl z-40 flex flex-col">
          <div className="px-6 py-4 border-b border-[#ECEAE4] flex items-center justify-between">
            <div>
              <div className="text-[11px] text-[#166534]">
                Compliance-Cleared Copy
              </div>
              <h2 className="font-serif text-[19px] text-[#141413]">
                LP Performance Summary
              </h2>
            </div>
            <button
              onClick={() => setShowSummarySheet(false)}
              className="p-1.5 rounded hover:bg-[#F3F2ED] text-[#66635B] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-6 space-y-5">
            <p className="text-[13.5px] text-[#2D2C29] leading-[1.78]">
              {lpSummaryText}
            </p>
            <button
              onClick={handleCopySummary}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#141413] hover:bg-[#2B2A27] text-[#FAF9F6] text-xs font-medium cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Copied to Clipboard
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy Summary
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
