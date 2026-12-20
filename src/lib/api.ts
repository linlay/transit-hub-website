import { encodeCreditsJSON, decodeCreditsJSON } from "./credits-wire";
import type {
  AdminModel,
  EmployeePolicy,
  EmployeeAuthSettings,
  AdminUser,
  APIKeyBatchResult,
  BatchKeyPolicyInput,
  BatchKeyPolicyResult,
  APIKey,
  APISession,
  ClientDevice,
  ClientReport,
  DesktopErrorFilters,
  DesktopErrorPage,
  DesktopErrorStatus,
  DesktopIssue,
  DesktopErrorEvent,
  JWTGrant,
  ListResponse,
  ModelPrice,
  Overview,
  PlaygroundChatRequest,
  ProviderConnectivityTestRequest,
  ProviderConnectivityTestResult,
  ProviderQuotaResponse,
  ProviderSnapshot,
  ProviderUsageResponse,
  UsageCalibration,
  UsageSourceSummary,
  ProviderUsage,
  RateLimit,
  RateLimitUsage,
  RequestLog,
  TraceGroup,
  TraceGroupCall,
  TracePage,
  TrafficBucket,
  TrafficAnalytics,
  TrafficOptions,
} from "./types";
import { API_BASE_URL } from "./env";

const API_BASE = API_BASE_URL;

type RequestOptions = RequestInit & {
  query?: Record<string, string | number | boolean | undefined>;
};

export class APIError extends Error {
  readonly status: number;
  readonly component?: string;

  constructor(message: string, status: number, component?: string) {
    super(message);
    this.name = "APIError";
    this.status = status;
    this.component = component;
  }
}

export function isTelemetryError(error: unknown) {
  return error instanceof APIError && error.component === "telemetry";
}

function apiURL(path: string, query?: Record<string, string | number | boolean | undefined>) {
  const url = new URL(`${API_BASE}${path}`, window.location.origin);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== "") {
      url.searchParams.set(key, String(value));
    }
  }
  return url;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const url = apiURL(path, options.query);
  const response = await fetch(url, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { error?: string; component?: string };
    throw new APIError(payload.error ?? `Request failed: ${response.status}`, response.status, payload.component);
  }
  return decodeCreditsJSON(await response.text()) as T;
}

async function requestCredentialList<T>(path: string, query: RequestOptions["query"], signal?: AbortSignal) {
  const result = await request<ListResponse<T>>(path, { query, signal });
  if (query?.limit === "all" && result.total !== result.items.length) {
    throw new Error("The server did not return all matching records.");
  }
  return result;
}

async function requestStream(path: string, body: unknown, signal?: AbortSignal): Promise<Response> {
  const response = await fetch(apiURL(path), {
    method: "POST",
    credentials: "include",
    signal,
    headers: {
      Accept: "text/event-stream",
      "Content-Type": "application/json",
    },
    body: encodeCreditsJSON(body),
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { error?: string; component?: string };
    throw new APIError(payload.error ?? `Request failed: ${response.status}`, response.status, payload.component);
  }
  if (!response.body) {
    throw new Error("Streaming response is unavailable");
  }
  return response;
}

const errorsPath = "/admin/desktop-errors";

function errorRequest(signal?: AbortSignal): RequestOptions {
  if (window.isSecureContext === false) throw new Error("HTTPS required");
  const deadline = AbortSignal.timeout(10_000);
  return { signal: signal ? AbortSignal.any([signal, deadline]) : deadline, cache: "no-store", redirect: "error", mode: "same-origin" };
}

function issuePath(id: string) {
  if (!/^[a-f0-9]{32}$/.test(id)) throw new Error("Invalid issue ID");
  return errorsPath + "/" + id;
}

const validTime = (n: number) => Number.isSafeInteger(n) && n >= 0 && Number.isFinite(new Date(n).getTime());

function validFailure(issue: DesktopIssue | DesktopErrorEvent) {
  return issue && ["zenmind", "cutej"].includes(issue.brand) &&
    ["win32", "darwin"].includes(issue.platform) && ["warning", "error", "fatal"].includes(issue.severity) &&
    [issue.code, issue.action, issue.module, issue.version, issue.errorType].every(value => typeof value === "string" && value);
}

function validIssue(issue: DesktopIssue) {
  return validFailure(issue) && /^[a-f0-9]{32}$/.test(issue.id) && validTime(issue.firstSeen) && validTime(issue.lastSeen) &&
    ["open", "investigating", "resolved", "regressed"].includes(issue.status) &&
    [issue.devices, issue.events].every(n => Number.isSafeInteger(n) && n >= 0);
}

export const api = {
  login: (body: { username: string; password: string }) =>
    request<{ user: AdminUser }>("/admin/auth/login", { method: "POST", body: encodeCreditsJSON(body) }),
  me: () => request<{ user: AdminUser; role?: "super_admin" | "platform_admin" | "user"; managed_orgs?: string[]; managed_principals?: string[] }>("/admin/auth/me"),
  logout: () => request<{ status: string }>("/admin/auth/logout", { method: "POST" }),
  overview: (query?: Record<string, string | number | boolean | undefined>) =>
    request<Overview>("/admin/overview", { query }),
  dashboard: (query: { range: string; bucket: string }, signal?: AbortSignal) =>
    request<Overview>("/admin/dashboard", { query, signal }),
  apiKeys: (query?: RequestOptions["query"], signal?: AbortSignal) =>
    requestCredentialList<APIKey>("/admin/api-keys", query, signal),
  managedPeople: () => request<ListResponse<APIKey>>("/admin/managed-people"),
  updateManagedPerson: (id: string, body: Partial<APIKey>) => request<APIKey>(`/admin/managed-people/${encodeURIComponent(id)}`, { method: "PATCH", body: encodeCreditsJSON(body) }),
  employeeKeys: (query?: RequestOptions["query"], signal?: AbortSignal) =>
    requestCredentialList<APIKey>("/admin/employee-keys", query, signal),
  updateEmployeeDefaults: (body: EmployeePolicy) => request<EmployeeAuthSettings>("/admin/employee-auth", { method: "PUT", body: encodeCreditsJSON(body) }),
  employeeAuth: () => request<EmployeeAuthSettings>("/admin/employee-auth"),
  apiKey: (id: string) => request<APIKey>(`/admin/api-keys/${id}`),
  createAPIKey: (body: Partial<APIKey>) =>
    request<APIKey & { key: string }>("/admin/api-keys", { method: "POST", body: encodeCreditsJSON(body) }),
  updateAPIKey: (id: string, body: Partial<APIKey>) =>
    request<APIKey>(`/admin/api-keys/${id}`, { method: "PATCH", body: encodeCreditsJSON(body) }),
  deleteAPIKey: (id: string) => request<APIKey>(`/admin/api-keys/${id}`, { method: "DELETE" }),
  batchAPIKeys: (body: { action: "delete" | "inactive"; ids?: string[]; issuer_jti?: string }) =>
    request<APIKeyBatchResult>("/admin/api-keys/batch", { method: "POST", body: encodeCreditsJSON(body) }),
  batchKeyPolicy: (body: BatchKeyPolicyInput) =>
    request<BatchKeyPolicyResult>("/admin/api-keys/batch-policy", { method: "POST", body: encodeCreditsJSON(body) }),
  jwtGrants: (query?: RequestOptions["query"], signal?: AbortSignal) =>
    requestCredentialList<JWTGrant>("/admin/jwt-grants", query, signal),
  jwtGrant: (jti: string) => request<JWTGrant>(`/admin/jwt-grants/${jti}`),
  createJWTGrant: (body: { name: string; description?: string; issue_quota: number; request_quota: number; token_quota: number; quota_microcredits?: number; allowed_models: string[]; rate_limits?: RateLimit[] }) =>
    request<JWTGrant & { jwt: string }>("/admin/jwt-grants", { method: "POST", body: encodeCreditsJSON(body) }),
  updateJWTGrant: (jti: string, body: Record<string, unknown>) =>
    request<JWTGrant>(`/admin/jwt-grants/${jti}`, { method: "PATCH", body: encodeCreditsJSON(body) }),
  deleteJWTGrant: (jti: string, query?: { delete_api_keys?: boolean }) =>
    request<JWTGrant>(`/admin/jwt-grants/${jti}`, { method: "DELETE", query }),
  apiKeyUsage: (id: string) =>
    request<{
      key: APIKey;
      summary: TrafficBucket;
      recent_traffic: TrafficBucket[];
      active_devices: number;
      rate_limit_usage: RateLimitUsage[];
      degraded_components?: string[];
    }>(`/admin/api-keys/${id}/usage`),
  apiKeyLogs: (id: string, query?: Record<string, string | number | boolean | undefined>) =>
    request<ListResponse<RequestLog>>(`/admin/api-keys/${id}/logs`, { query }),
  apiKeySessions: (id: string, query?: Record<string, string | number | boolean | undefined>) =>
    request<ListResponse<APISession>>(`/admin/api-keys/${id}/sessions`, { query }),
  trafficAnalytics: (query?: RequestOptions["query"], signal?: AbortSignal) =>
    request<TrafficAnalytics>("/admin/traffic/analytics", { query: { ...query, include_options: false }, signal }),
  trafficOptions: (signal?: AbortSignal) =>
    request<TrafficOptions>("/admin/traffic/options", { signal }),
  traffic: (query?: Record<string, string | number | boolean | undefined>, signal?: AbortSignal) =>
    request<ListResponse<TrafficBucket>>("/admin/traffic", { query, signal }),
  logs: (query?: Record<string, string | number | boolean | undefined>) =>
    request<ListResponse<RequestLog>>("/admin/logs", { query }),
  unauthorizedRequests: (query: RequestOptions["query"], signal?: AbortSignal) =>
    request<ListResponse<RequestLog>>("/admin/unauthorized-requests", { query, signal }),
  requestGroups: (query: RequestOptions["query"]) =>
    request<TracePage<TraceGroup>>("/admin/request-groups", { query }),
  requestGroupCalls: (groupID: number, query: RequestOptions["query"]) =>
    request<TracePage<TraceGroupCall>>(`/admin/request-groups/${groupID}/calls`, { query }),
  clientDevices: (query: { search: string; limit: number; offset: number }) =>
    request<ListResponse<ClientDevice>>("/admin/devices", { query }),
  async desktopErrors(filters: DesktopErrorFilters, page: number, signal?: AbortSignal) {
    const result = await request<DesktopErrorPage>(errorsPath, { ...errorRequest(signal), query: { ...filters, page, pageSize: 20 } });
    const summary = result?.summary;
    if (!summary || ![summary.issues, summary.events, summary.fatal, summary.devices].every(n => Number.isSafeInteger(n) && n >= 0) ||
        result.page !== page || result.pageSize !== 20 || result.total !== summary.issues ||
        !Array.isArray(result.items) || !result.items.every(validIssue) || !Array.isArray(result.trend) ||
        !result.trend.every(day => /^\d{4}-\d{2}-\d{2}$/.test(day?.day) && Number.isSafeInteger(day.events) && day.events >= 0)) {
      throw new Error("Invalid error report list");
    }
    return result;
  },
  async desktopError(id: string, filters: DesktopErrorFilters, signal?: AbortSignal) {
    const result = await request<{ issue: DesktopIssue; events: DesktopErrorEvent[] }>(issuePath(id), {
      ...errorRequest(signal), query: filters,
    });
    if (!validIssue(result?.issue) || result.issue.id !== id || !Array.isArray(result.events) || result.events.length > 20 ||
        (filters.eventId && result.events.length !== 1) ||
        !result.events.every(event => validFailure(event) && event.schemaVersion === 1 && /^[a-f0-9]{32}$/.test(event.eventId) &&
          (!filters.eventId || event.eventId === filters.eventId) && validTime(event.occurredAt) &&
          [event.buildId, event.arch, event.process].every(value => typeof value === "string" && value) &&
          (event.webclientBuildId == null || typeof event.webclientBuildId === "string") &&
          Array.isArray(event.breadcrumbs) && event.breadcrumbs.length <= 20 && event.breadcrumbs.every(value => typeof value === "string") &&
          Array.isArray(event.frames) && event.frames.length <= 20 && event.frames.every(frame => typeof frame?.file === "string" &&
            Number.isSafeInteger(frame.line) && frame.line > 0 && Number.isSafeInteger(frame.column) && frame.column > 0))) {
      throw new Error("Invalid error details");
    }
    return result;
  },
  async updateDesktopError(id: string, status: Exclude<DesktopErrorStatus, "regressed">, signal?: AbortSignal) {
    const result = await request<{ status: string }>(issuePath(id), {
      ...errorRequest(signal), method: "PUT", body: JSON.stringify({ status }),
    });
    if (result?.status !== status) throw new Error("Unexpected issue status");
    return result;
  },
  clientReports: (query: { type: ClientReport["type"]; search: string; limit: number; offset: number }) =>
    request<ListResponse<ClientReport>>("/admin/reports", { query }),
  sessions: (query?: Record<string, string | number | boolean | undefined>) =>
    request<ListResponse<APISession>>("/admin/sessions", { query }),
  prices: () => request<ListResponse<ModelPrice>>("/admin/model-prices"),
  createPrice: (body: Partial<ModelPrice>) =>
    request<ModelPrice>("/admin/model-prices", { method: "POST", body: encodeCreditsJSON(body) }),
  updatePrice: (id: string, body: Partial<ModelPrice>) =>
    request<ModelPrice>(`/admin/model-prices/${id}`, { method: "PATCH", body: encodeCreditsJSON(body) }),
  deletePrice: (id: string) => request<{ status: string }>(`/admin/model-prices/${id}`, { method: "DELETE" }),
  models: () => request<ListResponse<AdminModel>>("/admin/models"),
  model: (protocol: string, publicModel: string) =>
    request<AdminModel>("/admin/models/detail", { query: { protocol, public_model: publicModel } }),
  setModelEnabled: (protocol: string, publicModel: string, enabled: boolean) =>
    request<AdminModel>("/admin/models/detail", { method: "PATCH", query: { protocol, public_model: publicModel }, body: JSON.stringify({ enabled }) }),
  providers: () => request<ProviderSnapshot>("/admin/providers"),
  setProviderAccountEnabled: (provider: string, pool: string, account: string, enabled: boolean) =>
    request<{ provider: string; pool: string; account: string; enabled: boolean }>(
      `/admin/providers/${encodeURIComponent(provider)}/pools/${encodeURIComponent(pool)}/accounts/${encodeURIComponent(account)}`,
      { method: "PATCH", body: JSON.stringify({ enabled }) },
    ),
  testProviderConnectivity: (body: ProviderConnectivityTestRequest) =>
    request<ProviderConnectivityTestResult>("/admin/providers/test", { method: "POST", body: encodeCreditsJSON(body) }),
  playgroundChat: (body: PlaygroundChatRequest, signal?: AbortSignal) =>
    requestStream("/admin/playground/chat", body, signal),
  providerUsage: (query?: Record<string, string | number | boolean | undefined>) =>
    request<ProviderUsageResponse>("/admin/providers/usage", { query }),
  usageSources: (query?: Record<string, string | number | boolean | undefined>) =>
    request<ListResponse<UsageSourceSummary>>("/admin/providers/usage-sources", { query }),
  usageCalibration: (query?: Record<string, string | number | boolean | undefined>) =>
    request<ListResponse<UsageCalibration>>("/admin/providers/usage-calibration", { query }),
  providerQuota: () => request<ProviderQuotaResponse>("/admin/providers/quota"),
  users: () => request<ListResponse<AdminUser>>("/admin/users"),
  createUser: (body: Partial<AdminUser> & { username: string; password: string }) =>
    request<AdminUser>("/admin/users", { method: "POST", body: encodeCreditsJSON(body) }),
  updateUser: (id: string, body: Partial<AdminUser> & { password?: string }) =>
    request<AdminUser>(`/admin/users/${id}`, { method: "PATCH", body: encodeCreditsJSON(body) }),
  deleteUser: (id: string) => request<AdminUser>(`/admin/users/${id}`, { method: "DELETE" }),
};
