export type RateLimitWindow = "1h" | "5h" | "1d" | "7d" | "30d";
export type TrafficBucketName = "hour" | "day" | "month";

export type RateLimit = {
  window: RateLimitWindow;
  request_quota: number;
  token_quota: number;
  quota_microcredits: number;
};

export type EmployeePolicy = {
  allowed_models: string[];
  request_quota: number;
  token_quota: number;
  quota_microcredits: number;
  rate_limits: RateLimit[];
};

export type EmployeeAuthSettings = EmployeePolicy & {
  enabled: boolean;
  subject_claim: string;
  name_claim?: string;
  issuer?: string;
  audience?: string;
};

export type RateLimitUsage = {
  window: RateLimitWindow;
  state?: "idle" | "active" | "expired";
  starts_at: string;
  resets_at: string;
  requests: number;
  request_quota: number;
  request_remaining: number;
  tokens: number;
  token_quota: number;
  token_remaining: number;
  charged_microcredits: number;
  quota_microcredits: number;
  remaining_microcredits: number;
};

export type APIKey = {
 policy_mode?:"default"|"custom";
  policy_overrides?: boolean;
  used_microcredits: number;
  remaining_microcredits?: number;
  credits_unlimited?: boolean;
  quota_microcredits: number;
  id: string;
  name: string;
  description: string;
  key_prefix: string;
  source: "admin" | "jwt" | "access_token" | "employee";
  employee_identity?: { issuer: string; claim: string; subject: string };
  device_binding?: { issuer: string; subject: string; device_id: string };
  issuer_jti?: string;
  issuer_name?: string;
  status: "active" | "disabled";
  expires_at?: string;
  forced_expired: boolean;
  request_quota: number;
  token_quota: number;
  allowed_models: string[];
  rate_limits: RateLimit[];
  rate_limit_usage?: RateLimitUsage[];
  rate_limit_usage_unavailable?: boolean;
  used_requests: number;
  used_tokens: number;
  last_used_at?: string;
  deleted_at?: string;
  created_at: string;
  updated_at: string;
};

export type BatchRateLimit = { window: RateLimitWindow } & Partial<Omit<RateLimit, "window">>;

export type BatchKeyPolicyInput = { ids: string[]; expected_preview?: string } & (
  { models: { mode: "append" | "replace"; models: string[] } } |
  { rate_limits: BatchRateLimit[] }
);

export type BatchKeyPolicyResult = {
  preview: string;
  applied: boolean;
  updated: number;
  potentially_limited?: string[];
  window_usage_unavailable?: boolean;
  items: Array<{
    id: string;
    name: string;
    source: APIKey["source"];
    models?: { before: string[]; after: string[] };
    rate_limits?: Array<{ before: RateLimit; after: RateLimit }>;
  }>;
};

export type JWTGrant = {
  quota_microcredits: number;
  jti: string;
  name: string;
  description: string;
  status: "active" | "disabled";
  issue_quota: number;
  issued_count: number;
  issue_remaining: number;
  issue_unlimited: boolean;
  request_quota: number;
  token_quota: number;
  allowed_models: string[];
  rate_limits: RateLimit[];
  jwt?: string;
  expires_at?: string;
  last_issued_at?: string;
  created_at: string;
  updated_at: string;
};

export type AdminUser = {
  managed_orgs?: string[];
  managed_principals?: string[];
  managed_people?: Array<{ id: string; name: string }>;
  role?: "super_admin" | "platform_admin" | "user";
  employee_identity?: { issuer: string; claim: string; subject: string };
  id: string;
  username: string;
  status: "active" | "disabled";
  created_at: string;
  updated_at: string;
  last_login_at?: string;
};

export type TrafficBucket = {
  bucket: string;
  requests: number;
  unique_api_keys?: number;
  request_tokens: number;
  response_tokens: number;
  total_tokens: number;
  cache_hit_tokens: number;
  cache_miss_tokens: number;
  cache_total_tokens: number;
  cache_hit_rate: number | null;
  charged_microcredits: number;
  error_requests: number;
  average_latency_ms: number;
  models?: TrafficModelUsage[];
};

export type TrafficModelUsage = {
  model: string;
  requests: number;
  total_tokens: number;
};

export type ModelTrafficBucket = Pick<TrafficBucket, "bucket" | "requests" | "models"> & {
  total_tokens: number | null;
};

export type Overview = {
  total_requests: number;
  total_tokens: number;
  request_tokens: number;
  response_tokens: number;
  total_microcredits: number;
  error_requests: number;
  average_latency_ms: number;
  active_devices: number;
  api_keys: {
    total: number;
    active: number;
    disabled: number;
    deleted: number;
  };
  recent_traffic: TrafficBucket[];
  successful_traffic?: ModelTrafficBucket[] | null;
  risk_keys: Array<{
    id: string;
    name: string;
    key_prefix: string;
    request_remaining: number;
    token_remaining: number;
    request_used_ratio: number;
    token_used_ratio: number;
 cost_used_ratio?: number;
 remaining_microcredits?: number;
  }>;
  degraded_components?: string[];
};

export type RequestTraceDetail = {
  request_id: string;
  request: Record<string, unknown> | null;
  decision: Record<string, unknown> | null;
  attempts: Record<string, unknown>[];
  user_prompts?: (string | null)[];
};

export type RequestLog = {
 attempt_count?: number;
 fallback_used?: boolean;
 ttft_ms?: number;
 final_region?: string;
 price_version_id?: string;
 budget_owner?: {type:string;id:string};
  gateway_request_id?: string;
  characters?: number;
  audio_seconds?: number | null;
  upstream_request_id?: string;
  usage_source?: UsageSource | "";
 billing_status?: string;
 price_snapshot?: ModelPrice | null;
 started_at?: string;
 cache_write_tokens?: number;
 image_count?: number;
  id: number;
  api_key_id: string;
  api_key_name: string;
  protocol: string;
  endpoint_key?: string;
  public_model: string;
  upstream_model: string;
  provider: string;
  pool: string;
  account: string;
  device_id: string;
  source: string;
  status_code: number;
  latency_ms: number;
  request_tokens: number;
  response_tokens: number;
  total_tokens: number;
  cache_hit_tokens: number;
  cache_miss_tokens: number;
  cache_total_tokens: number;
  cache_hit_rate: number | null;
  charged_microcredits: number;
  estimated: boolean;
  error_type: string;
  created_at: string;
};

export type TraceGroup = {
  group_id: number;
  api_key_id: string;
  api_key_name: string;
  last_called_at: string;
  call_count: number;
  failure_count: number;
  prompt_preview: string | null;
  protocol_label: string;
  public_model?: string | null; // null indicates multiple models in the group
};

export type TraceGroupCall = Pick<RequestLog, "id" | "gateway_request_id" | "upstream_request_id" |
  "public_model" | "protocol" | "endpoint_key" | "provider" | "status_code" | "error_type" |
  "latency_ms" | "attempt_count" | "started_at">;

export type TracePage<T> = { items: T[]; has_more: boolean };

export type ClientReport = {
  id: number;
  type: "feedback";
  name: string;
  subject: string;
  reported_at: string;
  message: string;
};

export type ClientDevice = {
  api_key_id: string;
  name: string;
  subject: string;
  device_id: string;
  client_type: string;
  client_version: string;
  os: string;
  arch: string;
  first_reported_at: string;
  last_reported_at: string;
  version_changed_at: string;
};

export type APISession = {
  api_key_id: string;
  api_key_name: string;
  key_prefix: string;
  device_id: string;
  source: string;
  first_seen_at: string;
  last_seen_at: string;
  active: boolean;
  last_status_code: number;
  request_count: number;
  token_count: number;
};

export type PriceBilling = {
 token_tiers?: Array<{above_input_tokens: number; input_microcredits_per_1m_tokens: number; output_microcredits_per_1m_tokens: number; input_cache_hit_microcredits_per_1m_tokens?: number | null}>;
 mode: "tokens" | "image" | "characters" | "audio_seconds" | "free";
 microcredits_per_10k_characters?: number | null;
 microcredits_per_audio_second?: string | null;
 cache_write_microcredits_per_1m_tokens?: number | null;
 image_prices?: Array<{size: string; quality: string; charged_microcredits: number}>;
};
export type ModelPrice = {
 billing?: PriceBilling;
  id: string;
  protocol: string;
  public_model: string;
  input_microcredits_per_1m_tokens: number;
  input_cache_hit_microcredits_per_1m_tokens: number | null;
  output_microcredits_per_1m_tokens: number;
  unit: "CREDITS";
  created_at: string;
  updated_at: string;
};

export type ProviderUsage = {
  provider: string;
  requests: number;
  request_tokens: number;
  response_tokens: number;
  total_tokens: number;
  cache_hit_tokens: number;
  cache_miss_tokens: number;
  cache_total_tokens: number;
  cache_hit_rate: number | null;
  charged_microcredits: number;
  error_requests: number;
  average_latency_ms: number;
  average_ttft_ms?: number | null;
};

export type ProviderAccountUsage = {
  provider: string;
  pool: string;
  account: string;
  requests: number;
  request_tokens: number;
  response_tokens: number;
  total_tokens: number;
  error_requests: number;
};

export type ProviderQuotaEntry = {
  title: string;
  lines: string[];
};

export type ProviderQuotaAccount = {
  provider: string;
  pool: string;
  account: string;
  interval_seconds: number;
  state: "pending" | "ok" | "error";
  last_attempt_at?: string;
  last_success_at?: string;
  last_error?: string;
  entries: ProviderQuotaEntry[];
};

export type ProviderSnapshot = {
  providers: Array<{
    chat_completions_max_tokens_field?: "max_tokens" | "max_completion_tokens";
    request_id_header?: string;
    name: string;
    protocol: string;
    base_url: string;
    default_pool: string;
    models: Array<{
      protocol?: string;
      public: string;
      upstream: string;
      type?: "chat" | "embedding" | "image-generation" | "tts";
      pool: string;
      override_pool?: string;
      override_valid?: boolean;
    }>;
    pools: Array<{
      name: string;
      accounts: Array<{
        name: string;
        weight: number;
        enabled?: boolean;
        disabled_reason?: "manual" | "billing_error" | "authentication_error";
        next_recovery_check_at?: string;
        failure_count?: number;
        circuit: Record<string, unknown>;
      }>;
    }>;
  }>;
};

export type ProviderConnectivityTestRequest = {
  provider: string;
  public_model?: string;
  pool?: string;
  account?: string;
};

export type ProviderConnectivityTestResult = {
  upstream_request_id?: string;
  ok: boolean;
  provider: string;
  protocol: string;
  public_model: string;
  upstream_model: string;
  pool: string;
  account: string;
  endpoint: string;
  status_code: number;
  latency_ms: number;
  error?: string;
  tested_at: string;
};

export type AdminModel = {
  candidates?: Array<{
    provider: string;
    pool: string;
    upstream_model: string;
    priority: number;
    weight: number;
    data_region: string;
    enabled_accounts: number;
    enabled?: boolean;
  }>;
  pin?: { provider: string; pool: string; expires_at?: string };
  enabled?: boolean;
  protocol: string;
  type: string;
  public_model: string;
  upstream_model: string;
  display_name: string;
  owned_by: string;
  created_at: string;
  provider: string;
  provider_base_url: string;
  default_pool: string;
  configured_pool: string;
  override_pool?: string;
  override_valid: boolean;
  effective_pool: string;
  endpoint_key?: string;
  endpoint_templates?: Record<string, string>;
  gateway_path?: string;
  upstream_path?: string;
  upstream_url?: string;
};

export type PlaygroundChatRole = "system" | "user" | "assistant";

export type PlaygroundChatMessage = {
  role: PlaygroundChatRole;
  content: string;
};

export type PlaygroundChatRequest = {
  provider: string;
  public_model: string;
  pool?: string;
  account?: string;
  messages: PlaygroundChatMessage[];
  temperature?: number;
  max_tokens?: number;
};

export type PlaygroundChatMeta = {
  provider: string;
  protocol: string;
  public_model: string;
  upstream_model: string;
  pool: string;
  account: string;
  endpoint: string;
};

export type PlaygroundChatDone = {
  status_code: number;
  latency_ms: number;
};

export type ListResponse<T> = {
  items: T[];
  total?: number;
  limit?: number;
  offset?: number;
};

export type ProviderUsageResponse = ListResponse<ProviderUsage> & {
  account_items: ProviderAccountUsage[];
};

export type ProviderQuotaResponse = ListResponse<ProviderQuotaAccount>;

export type APIKeyBatchResult = {
  action: "delete" | "inactive";
  matched: number;
  updated: number;
};

export type TrafficRanking = {
  id: string;
  name: string;
  requests: number;
  total_tokens: number;
  charged_microcredits: number;
};

export type TrafficOption = { id: string; name: string; key_prefix?: string };
export type TrafficOptions = { protocols?: TrafficOption[]; keys: TrafficOption[]; models: TrafficOption[]; providers: TrafficOption[] };
export type TrafficAnalytics = {
  items: TrafficBucket[];
  summary: TrafficBucket;
  models: TrafficRanking[];
  keys: TrafficRanking[];
  options?: TrafficOptions;
};

export type UsageSource = "reported" | "missing" | "interrupted" | "undecodable" | "none";

export type UsageSourceSummary = {
  provider: string;
  public_model: string;
  usage_source: UsageSource;
  requests: number;
  success_requests: number;
  charged_microcredits: number;
  alerting: boolean;
  last_seen_at: string;
  last_status_code: number;
  last_error_type: string;
  last_upstream_request_id: string;
};

export type UsageCalibration = {
  provider: string;
  public_model: string;
  samples: number;
  reported_input_tokens: number;
  estimated_input_tokens: number;
  input_ratio: number | null;
  output_samples: number;
  reported_output_tokens: number;
  estimated_output_tokens: number;
  output_ratio: number | null;
};

export type WebBilling = { mode: "requests" | "free"; microcredits_per_request: string };
export type WebSettings = {
  revision: number;
  disabled: boolean;
  pin: string;
  disabled_providers: string[] | null;
  billing?: WebBilling;
  micros_per_request?: Record<string, string>;
};
export type WebItem = {
  service: { protocol: "web_search" | "web_fetch"; public_model: string; billing: WebBilling };
  settings: WebSettings;
  routes: {
    provider: string;
    pool: string;
    upstream: string;
    adapter: string;
    currency: string;
    micros_per_request: string;
    data_region: string;
    accounts: { name: string }[];
  }[];
};
export type WebCatalog = {
  items: WebItem[];
  accounts: { ref: string; disabled: number; failures: number }[];
  grants: { id: string; budget: string; allowed_models: string[]; quota_microcredits: string; request_quota: number }[];
};
export type WebDaily = {
  day: string;
  budget: string;
  model: string;
  requests: number;
  billable_requests: number;
  charged_microcredits: string;
};
export type WebCost = {
  day: string;
  provider: string;
  upstream: string;
  currency: string;
  attempts: number;
  units: number;
  upstream_cost_micros: string;
  unknown: number;
};
export type WebTrace = {
  request_id: string;
  at: string;
  principal: string;
  model: string;
  protocol: string;
  status: number;
  code?: string;
  duration_ms: number;
  charged_microcredits: string;
  attempts:
    | {
        provider: string;
        pool: string;
        account: string;
        status: number;
        code?: string;
        duration_ms: number;
        upstream_cost_micros: string | null;
        currency: string;
      }[]
    | null;
};
