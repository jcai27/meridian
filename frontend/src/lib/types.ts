export type UserRole = "IR Associate" | "Compliance Officer";

export interface VaultDocSummary {
  doc_id: string;
  title: string;
  short_label: string;
  file_name: string;
  doc_type: "pdf" | "csv" | "txt";
  category: string;
  approval_status: "Approved" | "Draft";
  approved_by: string | null;
  approved_at: string | null;
  version: string;
  doc_code: string;
  description: string;
  source_system?: string;
  entity_scope?: string;
  effective_period?: string;
  owner_initials?: string;
  file_size_bytes?: number;
  page_count: number;
  row_count: number | null;
}

export interface DocBlock {
  chunk_id: string;
  section_title: string;
  text: string;
}

export interface DocPage {
  page_num: number;
  raw_text: string;
  blocks: DocBlock[];
}

export interface VaultDocDetail extends VaultDocSummary {
  pages: DocPage[];
  csv_rows: Record<string, string>[];
}

export interface FundTotals {
  deal_count: number;
  total_invested_m: number;
  total_realized_m: number;
  total_value_m: number;
  tvpi_moic: number;
  dpi: number;
  weighted_gross_irr: number;
  weighted_net_irr: number;
}

export interface VaultResponse {
  documents: VaultDocSummary[];
  approved_count: number;
  draft_count: number;
  fund_totals: FundTotals;
}

export interface Citation {
  id: string;
  label: string;
  doc_id: string;
  doc_name: string;
  page_num: number;
  section_title: string;
  highlight_text: string;
  approved_by: string | null;
  approved_at: string | null;
  is_sql?: boolean;
}

export interface TrackRecordRow {
  deal_name: string;
  sector: string;
  geography: string;
  entry_year: number;
  exit_year: number | null;
  enterprise_value_m: number;
  status: string;
  invested_capital_m: number;
  realized_value_m: number;
  total_value_m: number;
  gross_irr_pct: number;
  net_irr_pct: number;
  moic: number;
}

export interface FormulaStep {
  label: string;
  expression: string;
  result: string;
}

export interface MathTrace {
  engine: string;
  source_table: string;
  where_clause: string;
  sql_query: string;
  sql_rows_query: string;
  filter_labels: string[];
  metrics: {
    deal_count: number;
    total_invested_m: number;
    total_realized_m: number;
    total_value_m: number;
    realized_moic: number;
    total_moic: number;
    weighted_net_irr: number;
    weighted_gross_irr: number;
  };
  fund_totals: FundTotals;
  formula_steps: FormulaStep[];
  rows: TrackRecordRow[];
  draft_answer: string;
}

export interface ComplianceFlag {
  flag_id: string;
  rule_id: string;
  citation: string;
  rule_name: string;
  severity: "high" | "medium";
  matched_text: string;
  explanation: string;
  remediation: string;
}

export interface RubricResult {
  rule_id: string;
  citation: string;
  name: string;
  description: string;
  status: "pass" | "fail";
  detail: string;
}

export interface ProposedFix {
  summary: string;
  fixed_answer: string;
  updated_citations?: Citation[];
}

export interface RowCompliance {
  checked: boolean;
  compliant: boolean;
  flag_count: number;
  flags: ComplianceFlag[];
  rubric_results: RubricResult[];
  proposed_fix: ProposedFix | null;
}

export interface HistoricalConflict {
  badge: string;
  prior_submission: string;
  prior_statement: string;
  current_statement: string;
  resolution_note: string;
}

export interface RoutingInfo {
  required: boolean;
  routed: boolean;
  routed_at?: string;
  target_name: string;
  target_role: string;
  reason: string;
  searched_docs: string[];
}

export interface DDQRow {
  row_id: string;
  question_id: string;
  category: string;
  question: string;
  mode: string;
  status:
    | "sql_computed"
    | "drafted"
    | "needs_cfo"
    | "compliance_flagged"
    | "compliant"
    | "approved";
  answer: string;
  origin_note: string;
  citations: Citation[];
  math_trace: MathTrace | null;
  compliance: RowCompliance | null;
  historical_conflict: HistoricalConflict | null;
  routing: RoutingInfo | null;
  approved_by_cco: boolean;
}

export interface ComplianceSummary {
  checked_at: string;
  rule_framework: string;
  checks_per_row: number;
  total_flags: number;
  flagged_rows: number;
  compliant_rows: number;
  routed_rows: number;
}

export interface DDQWorkspace {
  workspace_id: string;
  title: string;
  file_name: string;
  fund_name: string;
  lp_name: string;
  uploaded_at: string;
  compliance_run: boolean;
  compliance_summary: ComplianceSummary | null;
  rows: DDQRow[];
}

export interface ConnectorItem {
  id: string;
  name: string;
  vendor: string;
  code: string;
  category:
    | "CRM & Pipeline"
    | "LP Intelligence"
    | "RFP & Documents"
    | "Email, Portfolio & Compliance";
  target_module: string;
  status: "Connected" | "Available";
  permission_policy: string;
  auth_method: string;
  scope_detail: string;
  last_synced: string | null;
  records_synced: string;
  description: string;
  allowed_actions: string[];
  blocked_actions: string[];
}

export interface ConnectorsResponse {
  connectors: ConnectorItem[];
  connected_count: number;
  available_count: number;
}

export interface OntologyEntity {
  entity_type: string;
  name: string;
  code: string;
  parent: string | null;
  record_count: string;
  source_system: string;
  effective_period: string;
  description: string;
}

export interface MasterFact {
  fact_id: string;
  entity_scope: string;
  group: string;
  label: string;
  value: string;
  prior_value: string | null;
  effective_period: string;
  source_label: string;
  source_system: string;
  locked: boolean;
  verified_by: string;
}

export interface MetricDefinition {
  metric_id: string;
  name: string;
  formula: string;
  scope: string;
  governance: string;
  sec_rule: string;
}

export interface RoutingRule {
  rule_id: string;
  topic: string;
  owner_name: string;
  owner_role: string;
  trigger: string;
  sla: string;
}

export interface MasterDataResponse {
  entities: OntologyEntity[];
  master_facts: MasterFact[];
  metric_definitions: MetricDefinition[];
  routing_rules: RoutingRule[];
  summary: {
    entity_classes: number;
    locked_facts: number;
    total_facts: number;
    metric_definitions: number;
    routing_rules: number;
  };
}

export interface PensionRecommendation {
  manager: string;
  strategy: string;
  amount: string;
  status: string;
  page_ref: string;
}

export interface PensionPacket {
  packet_id: string;
  pension_name: string;
  meeting_title: string;
  meeting_date: string;
  page_count: number;
  source_connector: string;
  consultant: string;
  pe_pacing_budget: string;
  mandate_fit: string;
  recommended_managers: PensionRecommendation[];
  key_takeaways: string[];
  crm_status: string;
}

export interface CRMNoteStructured {
  crm_system: string;
  opportunity_id: string;
  account: string;
  contact: string;
  stage_update: string;
  estimated_commitment: string;
  meeting_summary: string;
  next_steps: string[];
  recommended_attachments: string[];
  compliance_note: string;
  staged_at: string;
}

export interface ScheduledTaskRow {
  col1: string;
  col2: string;
  col3: string;
  col4: string;
}

export interface ScheduledTask {
  task_id: string;
  name: string;
  cadence: string;
  enabled: boolean;
  sources: string[];
  delivery: string;
  last_run: string;
  next_run: string;
  description: string;
  preview_headline: string;
  preview_rows: ScheduledTaskRow[];
}

export interface ScheduledTasksResponse {
  tasks: ScheduledTask[];
  active_count: number;
  total_count: number;
}

export interface AgentRunResult {
  run_id: string;
  prompt: string;
  agent_name: string;
  status: string;
  cadence: string | null;
  connectors_used: string[];
  steps: string[];
  summary: string;
  deliverable_type: "table" | "packet" | "crm" | "compliance" | "draft" | "prep_memo";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  deliverable: any;
  tasks_state: ScheduledTasksResponse;
  ran_at: string;
}
