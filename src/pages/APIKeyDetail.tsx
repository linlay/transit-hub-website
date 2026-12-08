import { Select } from "../components/ThemedControls";
import { enterpriseRequest as request } from "../lib/enterprise";
import { QueryFeedback } from "../components/QueryFeedback";
import { useConfirm } from "../components/ConfirmProvider";
import { IconButton } from "../components/IconButton";
import { creditAmount as exactCreditAmount, creditsInputValue } from "../lib/format";
import { FormEvent, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Ban, FileText, Save, Trash2, X } from "lucide-react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { usePageActions } from "../components/Layout";
import { ResponsiveFilters } from "../components/ResponsiveFilters";
import { MetricCard } from "../components/MetricCard";
import { ModelWhitelistInput, publicModelsFromProviders } from "../components/ModelWhitelistInput";
import { QuotaInput, quotaValue, creditsQuotaValue } from "../components/QuotaInput";
import { RateLimitEditor, rateLimitValue } from "../components/RateLimitEditor";
import { RefreshButton } from "../components/RefreshButton";
import { StatusPill } from "../components/StatusPill";
import { TelemetryUnavailable } from "../components/TelemetryUnavailable";
import { TrafficChart } from "../components/TrafficChart";
import { SortHeader, sortRows, useTableSort } from "../components/TableSort";
import { TablePagination } from "../components/TablePagination";
import { api, isTelemetryError } from "../lib/api";
import { compactTokenCount, dateTime, integer, nullablePercent, quotaRatio } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { PAGE_REFETCH_INTERVAL_MS } from "../lib/query";
import type { RateLimitUsage } from "../lib/types";

const creditAmount = (value: number) => exactCreditAmount(value, 2);
type SessionSort = "request_count" | "token_count" | "last_seen_at";
type LogSort = "created_at" | "total_tokens" | "charged_microcredits";
type TrafficSort = "bucket" | "requests" | "total_tokens" | "charged_microcredits";

export function APIKeyDetail() {
  const { t } = useI18n();
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { hash, state, pathname } = useLocation();
  const isEmployee = pathname.startsWith("/employee-keys/");
  const confirm = useConfirm();
  const backTo = typeof state?.from === "string" && /^\/(?:grant-keys|api-keys|employee-keys)(?:\?|$)/.test(state.from) ? state.from : isEmployee ? "/employee-keys" : "/grant-keys";
  const queryClient = useQueryClient();
 const restoreDefaults=useMutation({mutationFn:()=>request(`/admin/api-keys/${id}/policy-mode`,"PATCH",{policy_mode:"default",dry_run:false,reason:t("Restore the current employee default policy")}),onSuccess:()=>queryClient.invalidateQueries()});
  const [logsOpen, setLogsOpen] = useState(false);
  const [bucket, setBucket] = useState("day");
  const [range, setRange] = useState("14d");
  const [modelError, setModelError] = useState("");
  const [savedMessage, setSavedMessage] = useState(false);
  const [trafficSort, sortTraffic] = useTableSort<TrafficSort>();
  const [sessionSort, toggleSessionSort] = useTableSort<SessionSort>();
  const [logSort, toggleLogSort] = useTableSort<LogSort>();
  const [sessionOffset, setSessionOffset] = useState(0);
  const [logOffset, setLogOffset] = useState(0);
  const detail = useQuery({ queryKey: ["api-key", id], queryFn: () => api.apiKey(id), enabled: Boolean(id), refetchInterval: PAGE_REFETCH_INTERVAL_MS });
  const providers = useQuery({ queryKey: ["providers"], queryFn: api.providers, refetchInterval: PAGE_REFETCH_INTERVAL_MS });
  const usage = useQuery({ queryKey: ["api-key-usage", id], queryFn: () => api.apiKeyUsage(id), enabled: Boolean(id), refetchInterval: PAGE_REFETCH_INTERVAL_MS });
  const timeline = useQuery({
    queryKey: ["api-key-traffic", id, bucket, range],
    queryFn: () => api.traffic(apiKeyTrafficQuery(id, bucket, range)),
    enabled: Boolean(id),
    refetchInterval: PAGE_REFETCH_INTERVAL_MS,
  });
  const sessionQuery = { include_stale: true, limit: 100, offset: sessionOffset, sort: sessionSort?.key, dir: sessionSort?.dir };
  const sessions = useQuery({
    queryKey: ["api-key-sessions", id, sessionQuery],
    queryFn: () => api.apiKeySessions(id, sessionQuery),
    enabled: Boolean(id),
    refetchInterval: PAGE_REFETCH_INTERVAL_MS,
  });
  const logQuery = { limit: 50, offset: logOffset, sort: logSort?.key, dir: logSort?.dir };
  const logs = useQuery({
    queryKey: ["api-key-logs", id, logQuery],
    queryFn: () => api.apiKeyLogs(id, logQuery),
    enabled: Boolean(id) && logsOpen,
    refetchInterval: PAGE_REFETCH_INTERVAL_MS,
  });
  const update = useMutation({
    mutationFn: (body: Record<string, unknown>) => api.updateAPIKey(id, body),
    onSuccess: () => {
      setModelError("");
      setSavedMessage(true);
      window.setTimeout(() => setSavedMessage(false), 1600);
      queryClient.invalidateQueries({ queryKey: ["api-key", id] });
      queryClient.invalidateQueries({ queryKey: ["api-keys"] });
      queryClient.invalidateQueries({ queryKey: ["employee-keys"] });
    },
  });
  const remove = useMutation({
    mutationFn: () => api.deleteAPIKey(id),
    onSuccess: () => navigate(backTo, { replace: true }),
  });
  const inactive = useMutation({
    mutationFn: () => api.batchAPIKeys({ action: "inactive", ids: [id] }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["api-key", id] });
      queryClient.invalidateQueries({ queryKey: ["api-keys"] });
      queryClient.invalidateQueries({ queryKey: ["employee-keys"] });
    },
  });

  const key = detail.data;
  const employeeIdentity = key?.employee_identity;
  const showEmployeeHeader = isEmployee || Boolean(employeeIdentity);
  useEffect(() => {
    if (key?.id && hash === "#api-key-settings") {
      const form = document.getElementById("api-key-settings");
      form?.scrollIntoView({ block: "start" });
      form?.querySelector<HTMLInputElement>('input[name="name"]')?.focus({ preventScroll: true });
    }
  }, [key?.id, hash]);
  const summary = usage.data?.summary;
  const telemetryUnavailable =
    Boolean(usage.data?.degraded_components?.includes("telemetry")) ||
    isTelemetryError(timeline.error) ||
    isTelemetryError(sessions.error);
  const providerModels = useMemo(() => publicModelsFromProviders(providers.data), [providers.data]);
  const isRefreshing = detail.isFetching || providers.isFetching || usage.isFetching || timeline.isFetching || sessions.isFetching || logs.isFetching;
  const trafficRows = sortRows(timeline.data?.items ?? [], trafficSort, (item, column) => item[column]);

  function sortSessions(column: SessionSort, firstDirection: "asc" | "desc") {
    toggleSessionSort(column, firstDirection);
    setSessionOffset(0);
  }

  function sortLogs(column: LogSort, firstDirection: "asc" | "desc") {
    toggleLogSort(column, firstDirection);
    setLogOffset(0);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const allowedModels = form.getAll("allowed_models").map(String);
    if (allowedModels.length === 0) {
      setModelError(t("Select at least one model."));
      return;
    }
    setModelError("");
    try {
    update.mutate({
      name: String(form.get("name") ?? ""),
      description: String(form.get("description") ?? ""),
      status: String(form.get("status") ?? "active"),
      request_quota: quotaValue(form, "request_quota"),
      token_quota: quotaValue(form, "token_quota"),
      quota_microcredits: creditsQuotaValue(form,"credits_quota"),
      rate_limits: rateLimitValue(form, "rate_limits"),
      allowed_models: allowedModels,
      forced_expired: form.get("forced_expired") === "on",
    });
    } catch (error) { setModelError(error instanceof Error ? error.message : String(error)); }
  }

  function refreshDetail() {
    return Promise.all([detail.refetch(), providers.refetch(), usage.refetch(), timeline.refetch(), sessions.refetch(), ...(logsOpen ? [logs.refetch()] : [])]);
  }

  usePageActions(<>
    {key && showEmployeeHeader ? (
      <div className="employee-auth-identity">
        {key.name !== employeeIdentity?.subject ? <strong>{key.name}</strong> : null}
        {employeeIdentity ? <>
          <span>{t("Unique identifier")}: <code>{employeeIdentity.subject}</code></span>
          <span>{t("Policy:")} {t(key.policy_mode === "default" ? key.policy_overrides ? "Employee defaults with overrides" : "Follow current employee defaults" : "Custom")}</span>
        </> : null}
      </div>
    ) : null}
    {key && employeeIdentity ? (
      <button type="button" disabled={restoreDefaults.isPending || (key.policy_mode === "default" && !key.policy_overrides)} onClick={() => restoreDefaults.mutate()}>
        {t("Restore defaults")}
      </button>
    ) : null}
    <IconButton label={t(isEmployee ? "Back to authentication keys" : "Back to API keys")} onClick={() => navigate(backTo)}><ArrowLeft size={16} /></IconButton>
    <RefreshButton disabled={!id} isRefreshing={isRefreshing} onClick={refreshDetail} />
    {employeeIdentity && restoreDefaults.error ? <span role="alert" className="employee-auth-policy-error error-text">{restoreDefaults.error.message}</span> : null}
  </>, [
    backTo, isEmployee, t,
    id,
    key,
    restoreDefaults.isPending,
    restoreDefaults.mutate,
    restoreDefaults.error,
    isRefreshing,
    logsOpen,
    detail.refetch,
    providers.refetch,
    usage.refetch,
    timeline.refetch,
    sessions.refetch,
    logs.refetch,
  ]);

  if (!key) return <section className="page"><section className="panel"><QueryFeedback query={detail} /></section></section>;

  return (
    <section className="page">
      <QueryFeedback query={detail} />
      <QueryFeedback query={usage} />
      {telemetryUnavailable ? <TelemetryUnavailable /> : null}
      <div className="credits-summary-grid">
        <MetricCard label={t("Total Credits")} value={key?.quota_microcredits ? creditAmount(key.quota_microcredits) : "∞"} detail={t("Lifetime")} />
        <MetricCard label={t("Credits used")} value={creditAmount(key?.used_microcredits ?? 0)} detail={t("Since Credits enabled")} />
        <MetricCard label={t("Credits remaining")} value={key?.quota_microcredits ? creditAmount(key.quota_microcredits - (key.used_microcredits ?? 0)) : "∞"} detail={t("Negative balance means overage")} />
      </div>
      {!telemetryUnavailable && usage.data ? <div className="usage-summary-grid">
        <MetricCard label={t("Requests")} value={integer(summary?.requests ?? 0)} detail={t("Recorded calls")} />
        <MetricCard label={t("Tokens")} value={<span title={integer(summary?.total_tokens ?? 0)}>{compactTokenCount(summary?.total_tokens ?? 0)}</span>} detail={t("Prompt + completion")} />
        <MetricCard label={t("Cache hit")} value={nullablePercent(summary?.cache_hit_rate)} detail={<span title={integer(summary?.cache_total_tokens ?? 0)}>{t("{count} cache tokens", { count: compactTokenCount(summary?.cache_total_tokens ?? 0) })}</span>} />
        <MetricCard label={t("Active devices")} value={integer(usage.data?.active_devices ?? 0)} detail={t("Current window")} />
      </div> : null}

      {usage.data ? <RateLimitUsagePanel items={usage.data.rate_limit_usage ?? []} /> : null}

      {!telemetryUnavailable ? <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>{t("Traffic")}</h2>
            <span>{t("Requests by model and tokens by {bucket}", { bucket: t(bucket) })}</span>
          </div>
          <div className="panel-actions">
            <ResponsiveFilters count={Number(range !== "14d") + Number(bucket !== "day")}
              summary={`${t(range === "all" ? "All time" : range === "7d" ? "7 days" : range === "30d" ? "30 days" : "14 days")} · ${t(bucket === "hour" ? "Hourly" : bucket === "month" ? "Monthly" : "Daily")}`}
              onReset={() => { setRange("14d"); setBucket("day"); }}>
            <Select aria-label={t("Time range")} value={range} onChange={(event) => setRange(event.target.value)}>
              <option value="7d">{t("7 days")}</option>
              <option value="14d">{t("14 days")}</option>
              <option value="30d">{t("30 days")}</option>
              <option value="all">{t("All time")}</option>
            </Select>
            <Select aria-label={t("Granularity")} value={bucket} onChange={(event) => setBucket(event.target.value)}>
              <option value="day">{t("Daily")}</option>
              <option value="hour">{t("Hourly")}</option>
              <option value="month">{t("Monthly")}</option>
            </Select>
            </ResponsiveFilters>
          </div>
        </div>
        <QueryFeedback query={timeline} />
        {timeline.data ? <TrafficChart items={timeline.data.items ?? []} /> : null}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <SortHeader sort={trafficSort} sortKey="bucket" onSort={sortTraffic}>{t("Bucket")}</SortHeader>
                <SortHeader sort={trafficSort} sortKey="requests" onSort={sortTraffic}>{t("Requests")}</SortHeader>
                <th>{t("Input")}</th>
                <th>{t("Output")}</th>
                <SortHeader sort={trafficSort} sortKey="total_tokens" onSort={sortTraffic}>{t("Total")}</SortHeader>
                <th>{t("Cache hit")}</th>
                <th>{t("Cache miss")}</th>
                <th>{t("Hit rate")}</th>
                <SortHeader sort={trafficSort} sortKey="charged_microcredits" onSort={sortTraffic}>{t("Cost")}</SortHeader>
              </tr>
            </thead>
            <tbody>
              {trafficRows.map((item) => (
                <tr key={item.bucket}>
                  <td>{item.bucket}</td>
                  <td>{integer(item.requests)}</td>
                  <td title={integer(item.request_tokens)}>{compactTokenCount(item.request_tokens)}</td>
                  <td title={integer(item.response_tokens)}>{compactTokenCount(item.response_tokens)}</td>
                  <td title={integer(item.total_tokens)}>{compactTokenCount(item.total_tokens)}</td>
                  <td title={integer(item.cache_hit_tokens)}>{compactTokenCount(item.cache_hit_tokens)}</td>
                  <td title={integer(item.cache_miss_tokens)}>{compactTokenCount(item.cache_miss_tokens)}</td>
                  <td>{nullablePercent(item.cache_hit_rate)}</td>
                  <td>{creditAmount(item.charged_microcredits)}</td>
                </tr>
              ))}
              {!timeline.data?.items?.length ? (
                <tr>
                  <td colSpan={9} className="muted-cell">
                    {timeline.isPending ? t("Loading...") : timeline.isError ? t("Unable to load data.") : t("No traffic in this range.")}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section> : null}

      {!telemetryUnavailable ? <section className="panel">
        <div className="panel-heading">
          <h2>{t("Sessions")}</h2>
          <span>{t("Device IDs and sources")}</span>
        </div>
        <QueryFeedback query={sessions} />
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t("Device")}</th>
                <th>{t("Source")}</th>
                <th className="status-cell">{t("Status")}</th>
                <SortHeader sort={sessionSort} sortKey="request_count" onSort={sortSessions}>{t("Requests")}</SortHeader>
                <SortHeader sort={sessionSort} sortKey="token_count" onSort={sortSessions}>{t("Tokens")}</SortHeader>
                <SortHeader sort={sessionSort} sortKey="last_seen_at" onSort={sortSessions}>{t("Last seen")}</SortHeader>
              </tr>
            </thead>
            <tbody>
              {(sessions.data?.items ?? []).map((session) => (
                <tr key={`${session.device_id}:${session.source}`}>
                  <td>{session.device_id}</td>
                  <td>{session.source}</td>
                  <td>
                    <StatusPill active={session.active} />
                  </td>
                  <td>{integer(session.request_count)}</td>
                  <td title={integer(session.token_count)}>{compactTokenCount(session.token_count)}</td>
                  <td>{dateTime(session.last_seen_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <TablePagination offset={sessionOffset} limit={sessionQuery.limit} count={sessions.data?.items.length ?? 0} total={sessions.data?.total} pending={sessions.isFetching} onPageChange={setSessionOffset} />
      </section> : null}

      {logsOpen ? (
        <APIKeyLogsDialog onClose={() => setLogsOpen(false)}>
          <div className="panel-actions">
            {!logSort && !logOffset ? <span>{t("Most recent requests")}</span> : null}
            <RefreshButton isRefreshing={logs.isFetching} onClick={() => logs.refetch()} />
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <SortHeader sort={logSort} sortKey="created_at" onSort={sortLogs}>{t("Time")}</SortHeader>
                  <th>{t("Model")}</th>
                  <th className="status-cell">{t("Status")}</th>
                  <th>{t("Device")}</th>
                  <th>{t("Provider")}</th>
                  <SortHeader sort={logSort} sortKey="total_tokens" onSort={sortLogs}>{t("Tokens")}</SortHeader>
                  <th>{t("Characters")}</th>
                  <th>{t("Audio seconds")}</th>
                  <th>{t("Cache")}</th>
                  <SortHeader sort={logSort} sortKey="charged_microcredits" onSort={sortLogs}>{t("Cost")}</SortHeader>
                </tr>
              </thead>
              <tbody>
                {logs.isPending || logs.error || !logs.data?.items?.length ? (
                  <tr><td colSpan={10} className={logs.error ? "error-text" : "muted-cell"}>
                    {logs.isPending ? t("Loading logs...") : logs.error ? t("Unable to load logs") : t("No requests yet.")}
                  </td></tr>
                ) : null}
                {(logs.data?.items ?? []).map((log) => (
                  <tr key={log.id}>
                    <td>{dateTime(log.created_at)}</td>
                    <td>{log.public_model}</td>
                    <td>{log.status_code}{log.error_type ? <small>{log.error_type}</small> : null}</td>
                    <td>{log.device_id || t("none")}</td>
                    <td>{log.provider || t("none")}</td>
                    <td title={integer(log.total_tokens)}>{compactTokenCount(log.total_tokens)}</td>
                    <td>{log.protocol.endsWith("_tts") ? integer(log.characters ?? 0) : "—"}</td>
                    <td>{log.audio_seconds == null ? "—" : integer(log.audio_seconds)}</td>
                    <td>{nullablePercent(log.cache_hit_rate)}</td>
                    <td title={JSON.stringify(log.price_snapshot ?? {})}>{creditAmount(log.charged_microcredits)}<small>{log.billing_status ?? "legacy"}</small></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <TablePagination offset={logOffset} limit={logQuery.limit} count={logs.data?.items.length ?? 0} total={logs.data?.total} pending={logs.isFetching} onPageChange={setLogOffset} />
        </APIKeyLogsDialog>
      ) : null}

      {key ? (
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>{showEmployeeHeader ? t("Settings") : key.name}</h2>
              {!showEmployeeHeader ? <span className="eyebrow">{t("Settings")}</span> : null}
            </div>
            <div className="panel-actions">
              <IconButton label={t("View logs")} className="icon-text" onClick={() => setLogsOpen(true)} type="button"><FileText size={16} /></IconButton>
              <StatusPill active={key.status === "active"} label={key.status === "active" ? "Active" : "Disabled"} />
              {key.status === "active" ? (
                <IconButton label={t("Inactive")} className="icon-text" disabled={inactive.isPending} onClick={() => confirm({ message: t("Inactive {name}?", { name: key.name }), action: () => inactive.mutateAsync() })} type="button"><Ban size={16} /></IconButton>
              ) : null}
              <IconButton label={t("Delete")} className="icon-text danger" disabled={remove.isPending} onClick={() => confirm({ message: t(isEmployee ? "Delete employee {name}? Their next authenticated request will register a new user with fresh usage and current defaults. Historical records will be kept." : "Delete {name}?", { name: key.name }), label: t("Delete"), action: () => remove.mutateAsync() })} type="button"><Trash2 size={16} /></IconButton>
              {savedMessage ? <span className="saved-text">{t("Saved")}</span> : null}
              <IconButton label={t("Save")} className="primary" disabled={update.isPending} form="api-key-settings" type="submit"><Save size={16} /></IconButton>
            </div>
          </div>
          <form id="api-key-settings" className="settings-form" onSubmit={submit}>
            <div className="settings-group">
              <h3>{t("Identity")}</h3>
              <div className="settings-grid two">
                <label>
                  {t("Name")}
                  <input name="name" defaultValue={key.name} />
                </label>
                <label>
                  {t("Description")}
                  <input name="description" defaultValue={key.description} />
                </label>
              </div>
            </div>
            <div className="settings-group">
              <h3>{t("Limits")}</h3>
              <div className="settings-grid three">
                <label>
                  {t("Status")}
                  <Select name="status" defaultValue={key.status}>
                    <option value="active">{t("Active")}</option>
                    <option value="disabled">{t("Disabled")}</option>
                  </Select>
                </label>
                <QuotaInput key={`credits-${key.id}-${key.quota_microcredits}`} label="Total Credits" name="credits_quota" step="0.000001" initialValue={creditsInputValue(key.quota_microcredits ?? 0)} />
                <QuotaInput key={`request-${key.id}-${key.request_quota}`} label="Request quota" name="request_quota" initialValue={key.request_quota} />
                <QuotaInput key={`token-${key.id}-${key.token_quota}`} label="Token quota" name="token_quota" initialValue={key.token_quota} />
              </div>
              <RateLimitEditor key={`rate-limits-${key.id}-${JSON.stringify(key.rate_limits)}`} name="rate_limits" initialValue={key.rate_limits} />
              <label className="check-row">
                <input name="forced_expired" defaultChecked={key.forced_expired} type="checkbox" />
                {t("Force expired")}
              </label>
            </div>
            <div className="settings-group">
              <h3>{t("Models")}</h3>
              <ModelWhitelistInput key={`models-${key.id}-${key.allowed_models.join(",")}`} models={providerModels} selected={key.allowed_models} />
              {key.allowed_models.length === 0 ? <span className="muted-cell full-row">{t("No models allowed")}</span> : null}
            </div>
            {modelError ? <span className="error-text">{modelError}</span> : null}
            {update.error ? <span className="error-text">{update.error.message}</span> : null}
            {inactive.error ? <span className="error-text">{inactive.error.message}</span> : null}
          </form>
        </section>
      ) : null}
    </section>
  );
}

function apiKeyTrafficQuery(id: string, bucket: string, range: string) {
  const query: Record<string, string> = { api_key_id: id, bucket };
  if (range !== "all") {
    const days = Number(range.replace("d", ""));
    const now = new Date();
    query.from = new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
    query.to = now.toISOString();
  }
  return query;
}

function RateLimitUsagePanel({ items }: { items: RateLimitUsage[] }) {
  const { t } = useI18n();
  if (!items.length) return null;

  return (
    <section className="panel">
      <div className="panel-heading">
        <h2>{t("Rate limits")}</h2>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>{t("Window")}</th>
              <th>{t("Credits")}</th>
              <th>{t("Requests")}</th>
              <th>{t("Tokens")}</th>
              <th>{t("Resets")}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.window}>
                <td>{t(windowLabel(item.window))}</td>
                <td>
                  <span>{item.quota_microcredits ? creditAmount(item.remaining_microcredits) : "∞"} {t("remaining")}</span><LimitProgress value={quotaRatio(item.charged_microcredits, item.quota_microcredits)} label={`${creditAmount(item.charged_microcredits)} / ${item.quota_microcredits ? creditAmount(item.quota_microcredits) : "∞"}`} />
                </td>
                <td>
                  <LimitProgress value={quotaRatio(item.requests, item.request_quota)} label={`${integer(item.requests)} / ${quotaLabel(item.request_quota)}`} />
                </td>
                <td>
                  <LimitProgress
                    value={quotaRatio(item.tokens, item.token_quota)}
                    label={`${compactTokenCount(item.tokens)} / ${item.token_quota ? compactTokenCount(item.token_quota) : "∞"}`}
                    title={`${integer(item.tokens)} / ${item.token_quota ? integer(item.token_quota) : "∞"}`}
                  />
                </td>
                <td>{item.state === "idle" ? t("Starts on first use") : item.state === "expired" ? t("Starts on next use") : dateTime(item.resets_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function LimitProgress({ value, label, title }: { value: number; label: string; title?: string }) {
  return (
    <div className="progress-cell">
      <div className="progress">
        <span style={{ width: `${Math.round(value * 100)}%` }} />
      </div>
      <small title={title}>{label}</small>
    </div>
  );
}

function quotaLabel(value: number) {
  return value ? integer(value) : "∞";
}

function windowLabel(window: string) {
  switch (window) {
    case "1h":
      return "1 hour";
    case "5h":
      return "5 hours";
    case "1d":
      return "1 day";
    case "7d":
      return "7 days";
    case "30d":
      return "30 days";
    default:
      return window;
  }
}

function APIKeyLogsDialog({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousOverflow = document.body.style.overflow;
    dialog?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      dialog?.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  return (
    <dialog ref={dialogRef} className="api-key-logs-dialog" aria-labelledby="api-key-logs-title" onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <div className="dialog-header">
        <h2 id="api-key-logs-title">{t("Logs")}</h2>
        <IconButton label={t("Close dialog")} autoFocus className="icon-button" onClick={onClose} type="button"><X size={16} /></IconButton>
      </div>
      {children}
    </dialog>
  );
}
