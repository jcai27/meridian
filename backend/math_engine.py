"""
Deterministic Math Engine: Loads fund_iv_track_record.csv into SQLite
and executes constrained, auditable SQL queries for quantitative DDQ questions.
Zero LLM number-guessing: every metric is computed directly from SQLite rows.
"""

from __future__ import annotations

import csv
import re
import sqlite3
from pathlib import Path
from typing import Any, Dict, List, Optional

DATA_DIR = Path(__file__).resolve().parent.parent / "data"
CSV_PATH = DATA_DIR / "fund_iv_track_record.csv"


class DeterministicMathEngine:
    def __init__(self, csv_path: Path = CSV_PATH) -> None:
        self.csv_path = csv_path
        self.conn = sqlite3.connect(":memory:", check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self._load_csv()

    def _load_csv(self) -> None:
        cur = self.conn.cursor()
        cur.execute("DROP TABLE IF EXISTS track_record")
        cur.execute(
            """
            CREATE TABLE track_record (
                deal_name TEXT NOT NULL,
                sector TEXT NOT NULL,
                geography TEXT NOT NULL,
                entry_year INTEGER NOT NULL,
                exit_year INTEGER,
                enterprise_value_m REAL NOT NULL,
                status TEXT NOT NULL,
                invested_capital_m REAL NOT NULL,
                realized_value_m REAL NOT NULL,
                total_value_m REAL NOT NULL,
                gross_irr_pct REAL NOT NULL,
                net_irr_pct REAL NOT NULL,
                moic REAL NOT NULL
            )
            """
        )
        with self.csv_path.open("r", encoding="utf-8") as f:
            reader = csv.DictReader(f)
            for row in reader:
                exit_yr = int(row["Exit Year"]) if str(row["Exit Year"]).strip() else None
                cur.execute(
                    """
                    INSERT INTO track_record VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        row["Deal Name"],
                        row["Sector"],
                        row["Geography"],
                        int(row["Entry Year"]),
                        exit_yr,
                        float(row["Enterprise Value ($M)"]),
                        row["Status"],
                        float(row["Invested Capital ($M)"]),
                        float(row["Realized Value ($M)"]),
                        float(row["Total Value ($M)"]),
                        float(row["Gross IRR (%)"]),
                        float(row["Net IRR (%)"]),
                        float(row["MOIC"]),
                    ),
                )
        self.conn.commit()

    def get_fund_totals(self) -> Dict[str, Any]:
        sql = """
        SELECT
            COUNT(*) AS deal_count,
            ROUND(SUM(invested_capital_m), 1) AS total_invested_m,
            ROUND(SUM(realized_value_m), 1) AS total_realized_m,
            ROUND(SUM(total_value_m), 1) AS total_value_m,
            ROUND(SUM(total_value_m) / SUM(invested_capital_m), 2) AS tvpi_moic,
            ROUND(SUM(realized_value_m) / SUM(invested_capital_m), 2) AS dpi,
            ROUND(SUM(invested_capital_m * gross_irr_pct) / SUM(invested_capital_m), 1) AS weighted_gross_irr,
            ROUND(SUM(invested_capital_m * net_irr_pct) / SUM(invested_capital_m), 1) AS weighted_net_irr
        FROM track_record;
        """
        row = self.conn.execute(sql).fetchone()
        return dict(row)

    def is_quantitative_question(self, question: str) -> bool:
        q = question.lower()
        quant_signals = [
            "net irr",
            "gross irr",
            "moic",
            "realized value",
            "invested capital",
            "ev",
            "enterprise value",
            "exits completed",
            "realized deals",
            "track record",
        ]
        # Exclude qualitative headline narrative questions that ask about "positioning relative to peers"
        if "competitive positioning" in q or "relative to" in q or "headline performance" in q:
            return False
        hits = sum(1 for sig in quant_signals if sig in q)
        return hits >= 2

    def build_and_run_for_question(self, question: str) -> Dict[str, Any]:
        """Parse constraints from a quantitative DDQ question into deterministic SQL."""
        q = question.lower()
        where_clauses: List[str] = []
        filter_labels: List[str] = []

        # Geography
        if "north america" in q or "north american" in q or "u.s." in q:
            where_clauses.append("geography = 'North America'")
            filter_labels.append("Geography = North America")
        elif "europe" in q or "european" in q:
            where_clauses.append("geography = 'Europe'")
            filter_labels.append("Geography = Europe")

        # Sector
        if "healthcare" in q:
            where_clauses.append("sector = 'Healthcare'")
            filter_labels.append("Sector = Healthcare")
        elif "software" in q:
            where_clauses.append("sector = 'Vertical Software'")
            filter_labels.append("Sector = Vertical Software")
        elif "industrial" in q:
            where_clauses.append("sector = 'Industrial Tech'")
            filter_labels.append("Sector = Industrial Tech")
        elif "financial" in q:
            where_clauses.append("sector = 'Financial Services'")
            filter_labels.append("Sector = Financial Services")

        # Status
        if "unrealized" in q:
            where_clauses.append("status = 'Unrealized'")
            filter_labels.append("Status = Unrealized")
        elif "realized" in q or "exit" in q or "exited" in q:
            where_clauses.append("status = 'Realized'")
            filter_labels.append("Status = Realized")

        # Enterprise Value threshold (e.g. "over $50M EV", "> $100M")
        ev_match = re.search(r"(?:over|above|greater than|>)\s*\$?(\d+(?:\.\d+)?)\s*m", q)
        if ev_match:
            ev_val = float(ev_match.group(1))
            where_clauses.append(f"enterprise_value_m > {ev_val:.1f}")
            filter_labels.append(f"Enterprise Value > ${ev_val:.0f}M")

        # Exit year threshold (e.g. "2024 or later", "since 2023")
        yr_later = re.search(r"(20\d\d)\s*(?:or later|\+)", q)
        yr_since = re.search(r"since\s*(20\d\d)", q)
        if yr_later:
            yr = int(yr_later.group(1))
            where_clauses.append(f"exit_year >= {yr}")
            filter_labels.append(f"Exit Year >= {yr}")
        elif yr_since:
            yr = int(yr_since.group(1))
            where_clauses.append(f"exit_year >= {yr}")
            filter_labels.append(f"Exit Year >= {yr}")

        where_sql = " AND ".join(where_clauses) if where_clauses else "1 = 1"

        sql_rows = (
            "SELECT deal_name, sector, geography, entry_year, exit_year,\n"
            "       enterprise_value_m, status, invested_capital_m,\n"
            "       realized_value_m, total_value_m, gross_irr_pct, net_irr_pct, moic\n"
            "FROM track_record\n"
            f"WHERE {where_sql}\n"
            "ORDER BY invested_capital_m DESC;"
        )

        sql_agg = (
            "SELECT\n"
            "    COUNT(*) AS deal_count,\n"
            "    ROUND(SUM(invested_capital_m), 1) AS total_invested_m,\n"
            "    ROUND(SUM(realized_value_m), 1) AS total_realized_m,\n"
            "    ROUND(SUM(total_value_m), 1) AS total_value_m,\n"
            "    ROUND(SUM(realized_value_m) / NULLIF(SUM(invested_capital_m), 0), 2) AS realized_moic,\n"
            "    ROUND(SUM(total_value_m) / NULLIF(SUM(invested_capital_m), 0), 2) AS total_moic,\n"
            "    ROUND(SUM(invested_capital_m * net_irr_pct) / NULLIF(SUM(invested_capital_m), 0), 1) AS weighted_net_irr,\n"
            "    ROUND(SUM(invested_capital_m * gross_irr_pct) / NULLIF(SUM(invested_capital_m), 0), 1) AS weighted_gross_irr\n"
            "FROM track_record\n"
            f"WHERE {where_sql};"
        )

        return self._execute_pair(sql_rows, sql_agg, filter_labels)

    def run_custom_sql(self, where_clause: str) -> Dict[str, Any]:
        """Safe read-only execution for interactive demo re-runs (WHERE clause only)."""
        # Strictly reject mutating SQL keywords
        forbidden = re.compile(
            r"\b(DROP|DELETE|INSERT|UPDATE|ALTER|CREATE|ATTACH|PRAGMA|UNION|;)\b",
            re.IGNORECASE,
        )
        cleaned = where_clause.strip() or "1 = 1"
        if forbidden.search(cleaned):
            raise ValueError("Only read-only WHERE filter expressions are permitted.")

        sql_rows = (
            "SELECT deal_name, sector, geography, entry_year, exit_year,\n"
            "       enterprise_value_m, status, invested_capital_m,\n"
            "       realized_value_m, total_value_m, gross_irr_pct, net_irr_pct, moic\n"
            "FROM track_record\n"
            f"WHERE {cleaned}\n"
            "ORDER BY invested_capital_m DESC;"
        )
        sql_agg = (
            "SELECT\n"
            "    COUNT(*) AS deal_count,\n"
            "    ROUND(SUM(invested_capital_m), 1) AS total_invested_m,\n"
            "    ROUND(SUM(realized_value_m), 1) AS total_realized_m,\n"
            "    ROUND(SUM(total_value_m), 1) AS total_value_m,\n"
            "    ROUND(SUM(realized_value_m) / NULLIF(SUM(invested_capital_m), 0), 2) AS realized_moic,\n"
            "    ROUND(SUM(total_value_m) / NULLIF(SUM(invested_capital_m), 0), 2) AS total_moic,\n"
            "    ROUND(SUM(invested_capital_m * net_irr_pct) / NULLIF(SUM(invested_capital_m), 0), 1) AS weighted_net_irr,\n"
            "    ROUND(SUM(invested_capital_m * gross_irr_pct) / NULLIF(SUM(invested_capital_m), 0), 1) AS weighted_gross_irr\n"
            "FROM track_record\n"
            f"WHERE {cleaned};"
        )
        # Convert filter criteria into clean human-readable business labels
        human_labels: List[str] = []
        geo_m = re.search(r"geography\s*=\s*'([^']+)'", cleaned, re.IGNORECASE)
        if geo_m:
            human_labels.append(f"Region: {geo_m.group(1)}")
        sec_m = re.search(r"sector\s*=\s*'([^']+)'", cleaned, re.IGNORECASE)
        if sec_m:
            human_labels.append(f"Sector: {sec_m.group(1)}")
        st_m = re.search(r"status\s*=\s*'([^']+)'", cleaned, re.IGNORECASE)
        if st_m:
            human_labels.append(f"Status: {st_m.group(1)}")
        ev_m = re.search(r"enterprise_value_m\s*>\s*(\d+(?:\.\d+)?)", cleaned, re.IGNORECASE)
        if ev_m:
            human_labels.append(f"Enterprise Value > ${float(ev_m.group(1)):.0f}M")
        ex_m = re.search(r"exit_year\s*>=\s*(\d+)", cleaned, re.IGNORECASE)
        if ex_m:
            human_labels.append(f"Exit Year ≥ {ex_m.group(1)}")
        if not human_labels:
            human_labels = ["All Fund IV Transactions"]

        return self._execute_pair(sql_rows, sql_agg, human_labels)

    def _execute_pair(
        self, sql_rows: str, sql_agg: str, filter_labels: List[str]
    ) -> Dict[str, Any]:
        rows = [dict(r) for r in self.conn.execute(sql_rows).fetchall()]
        agg = dict(self.conn.execute(sql_agg).fetchone())
        fund_totals = self.get_fund_totals()

        count = agg["deal_count"] or 0
        inv = agg["total_invested_m"] or 0.0
        real = agg["total_realized_m"] or 0.0
        val = agg["total_value_m"] or 0.0
        r_moic = agg["realized_moic"] or 0.0
        t_moic = agg["total_moic"] or 0.0
        net_irr = agg["weighted_net_irr"] or 0.0
        gross_irr = agg["weighted_gross_irr"] or 0.0

        # Build explicit formula trace for auditability
        net_terms = " + ".join(
            f"(${r['invested_capital_m']:.1f}M × {r['net_irr_pct']:.1f}%)" for r in rows
        )
        formula_steps = [
            {
                "label": "Filter Criteria Applied",
                "expression": " AND ".join(filter_labels) if filter_labels else "All Fund IV Portfolio Companies",
                "result": f"{count} of 18 portfolio companies matched",
            },
            {
                "label": "Total Invested Capital",
                "expression": " + ".join(f"${r['invested_capital_m']:.1f}M" for r in rows) or "$0.0M",
                "result": f"${inv:.1f}M",
            },
            {
                "label": "Total Realized Value",
                "expression": " + ".join(f"${r['realized_value_m']:.1f}M" for r in rows) or "$0.0M",
                "result": f"${real:.1f}M",
            },
            {
                "label": "Aggregate Realized MOIC",
                "expression": f"SUM(Realized Value) / SUM(Invested Capital) = ${real:.1f}M / ${inv:.1f}M",
                "result": f"{r_moic:.2f}x",
            },
            {
                "label": "Capital-Weighted Realized Net IRR",
                "expression": f"[{net_terms}] / ${inv:.1f}M" if rows else "N/A",
                "result": f"{net_irr:.1f}%",
            },
            {
                "label": "Capital-Weighted Realized Gross IRR (Equal Prominence)",
                "expression": f"SUM(Invested × Gross IRR) / ${inv:.1f}M",
                "result": f"{gross_irr:.1f}%",
            },
        ]

        # Construct SEC-compliant narrative answer with equal-prominence Net & Gross + total portfolio context
        deal_list_str = ", ".join(
            f"{r['deal_name']} ({r['moic']:.2f}x MOIC, {r['net_irr_pct']:.1f}% Net IRR)"
            for r in rows
        )
        scope_desc = ", ".join(filter_labels) if filter_labels else "all Fund IV transactions"
        draft_answer = (
            f"Based on Meridian's approved Fund IV Track Record (as of September 30, 2026) "
            f"filtered for {scope_desc}, {count} transactions meet the criteria: "
            f"{deal_list_str}. Across these {count} deals, Meridian deployed ${inv:.1f}M of invested capital "
            f"and generated ${real:.1f}M in realized proceeds, delivering an aggregate Realized MOIC of {r_moic:.2f}x, "
            f"a capital-weighted Realized Net IRR of {net_irr:.1f}%, and a capital-weighted Realized Gross IRR of {gross_irr:.1f}% "
            f"[Fund IV Track Record]. "
            f"Per SEC Marketing Rule 206(4)-1(d)(5) for extracted performance, total Fund IV portfolio performance across all 18 "
            f"investments stands at {fund_totals['weighted_net_irr']:.1f}% Net IRR / {fund_totals['weighted_gross_irr']:.1f}% Gross IRR "
            f"and {fund_totals['tvpi_moic']:.2f}x TVPI as of September 30, 2026; complete portfolio data is provided in the accompanying track record. "
            f"Past performance is not indicative of future results; Net IRR is calculated net of management fees, fund expenses, and carried interest."
        )

        # Extract the WHERE clause cleanly for UI interactive re-run box
        where_match = re.search(r"WHERE\s+(.+?)\s+ORDER BY", sql_rows, re.DOTALL)
        where_only = where_match.group(1).strip() if where_match else "1 = 1"

        return {
            "engine": "SQLite 3 (Deterministic)",
            "source_table": "fund_iv_track_record.csv → track_record",
            "where_clause": where_only,
            "sql_query": sql_agg,
            "sql_rows_query": sql_rows,
            "filter_labels": filter_labels,
            "metrics": {
                "deal_count": count,
                "total_invested_m": inv,
                "total_realized_m": real,
                "total_value_m": val,
                "realized_moic": r_moic,
                "total_moic": t_moic,
                "weighted_net_irr": net_irr,
                "weighted_gross_irr": gross_irr,
            },
            "fund_totals": fund_totals,
            "formula_steps": formula_steps,
            "rows": rows,
            "draft_answer": draft_answer,
        }
