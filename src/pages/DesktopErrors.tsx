import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CompactAction } from "../components/CompactAction";
import { CopyValueButton } from "../components/CopyValueButton";
import { EmptyState } from "../components/EmptyState";
import { usePageActions } from "../components/Layout";
import { ManagementDialog } from "../components/ManagementDialog";
import { MetricCard } from "../components/MetricCard";
import { QueryFeedback } from "../components/QueryFeedback";
import { RefreshButton } from "../components/RefreshButton";
import { ResponsiveFilters } from "../components/ResponsiveFilters";
import { StatusPill } from "../components/StatusPill";
import { TablePagination } from "../components/TablePagination";
import { Select } from "../components/ThemedControls";
import { api, APIError } from "../lib/api";
import { dateTime, integer } from "../lib/format";
import { useI18n } from "../lib/i18n";
import type { DesktopErrorEvent, DesktopErrorFilters, DesktopErrorPage, DesktopErrorStatus } from "../lib/types";
import { useDebouncedValue } from "../lib/useListFilters";
import "./DesktopErrors.css";

const brands = { zenmind: "ZenMind", cutej: "CuteJ" };
const platforms = { darwin: "macOS", win32: "Windows" };
const severities = { warning: "Warning", error: "Error", fatal: "Fatal" };
const statuses = { open: "Open issue", investigating: "Investigating", resolved: "Resolved", regressed: "Regressed" };
const modules = ["startup", "shell", "identity", "services", "agent-platform", "agent-webclient", "work-panel",
  "browser-use", "plugins", "marketplace", "kanban", "tunnel", "updates", "conversation-share", "pet", "unknown"];
const choices = [
  ["brand", "All brands", brands],
  ["module", "All modules", Object.fromEntries(modules.map(name => [name, name]))],
  ["platform", "All systems", platforms],
  ["severity", "All severities", severities],
  ["status", "All statuses", statuses],
] as const;
const editable = ["open", "investigating", "resolved"] as const;
const time = (ms: number) => dateTime(new Date(ms).toISOString());
const queryRoot = ["desktop-errors"];

function Trend({ trend }: Pick<DesktopErrorPage, "trend">) {
  const { t } = useI18n();
  return <section className="panel error-trend">
    <h3>{t("Error events by day (UTC)")}</h3>
    <ResponsiveContainer width="100%" height={108}>
      <BarChart data={trend} margin={{ right: 12, top: 4 }}>
        <XAxis dataKey="day" tickFormatter={day => day.slice(5)} tickLine={false} />
        <YAxis width={44} allowDecimals={false} axisLine={false} tickLine={false} />
        <Tooltip contentStyle={{ background: "var(--color-surface-raised)", borderColor: "var(--color-border)" }} />
        <Bar dataKey="events" name={t("Error events")} fill="var(--color-primary)" maxBarSize={32} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  </section>;
}

function EventDetails({ event, first }: { event: DesktopErrorEvent; first: boolean }) {
  const { t, locale } = useI18n();
  return <details className="error-event" open={first}>
    <summary>{new Date(event.occurredAt).toLocaleString(locale)} · {event.version} · {event.process} · {event.errorType}</summary>
    <dl className="finance-details">
      <div><dt>{t("Event ID")}</dt><dd><code>{event.eventId}</code> <CopyValueButton label={t("Copy")} value={event.eventId} /></dd></div>
      <div><dt>{t("System / architecture")}</dt><dd>{platforms[event.platform]} · {event.arch}</dd></div>
      <div><dt>{t("Desktop build")}</dt><dd>{event.buildId}</dd></div>
      {event.webclientBuildId && <div><dt>{t("WebClient build")}</dt><dd>{event.webclientBuildId}</dd></div>}
      <div><dt>{t("Action")}</dt><dd>{event.action}</dd></div>
      <div><dt>{t("Severity")}</dt><dd>{t(severities[event.severity])}</dd></div>
    </dl>
    <h4>{t("Call stack")}</h4>
    {event.frames.length ? <ol>{event.frames.map((frame, i) => {
      const mapped = typeof frame.sourceFile === "string" && frame.sourceFile &&
        [frame.sourceLine, frame.sourceColumn].every(n => n && Number.isSafeInteger(n) && n > 0);
      return <li key={i}>
        {mapped && <code>{t("Source location")} · {frame.sourceFile}:{frame.sourceLine}:{frame.sourceColumn}</code>}
        <code className={mapped ? "muted-cell" : ""}>{t("Bundle")} · {frame.file}:{frame.line}:{frame.column}</code>
      </li>;
    })}</ol> : <p>{t("No script locations available.")}</p>}
    <h4>{t("Recent actions")}</h4>
    <p>{event.breadcrumbs.join(" → ") || "—"}</p>
  </details>;
}

export function DesktopErrors() {
  const { t } = useI18n();
  const { data } = useQuery({ queryKey: ["me"], queryFn: api.me, refetchOnWindowFocus: "always" });
  if (!data?.user?.id || data.user.status !== "active" || (data.role !== "super_admin" && data.role !== "platform_admin")) {
    return <section className="page enterprise-page"><p role="alert">{t("Error report access denied.")}</p></section>;
  }
  return <IssueList key={data.user.id} userId={data.user.id} />;
}

function IssueList({ userId }: { userId: string }) {
  const { t } = useI18n();
  const client = useQueryClient();
  const [input, setInput] = useState<DesktopErrorFilters>({});
  const [page, setPage] = useState(1);
  const [id, setId] = useState("");
  const [allEvents, setAllEvents] = useState(false);
  const [denied, setDenied] = useState(false);
  const filters = useDebouncedValue(input);
  const invalidVersion = !!input.version && !/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(input.version);
  const invalidId = !!input.eventId && !/^[a-f0-9]{32}$/.test(input.eventId);
  const ready = !denied && !invalidVersion && !invalidId && filters === input;
  function filter(next: DesktopErrorFilters) {
    setInput(next);
    setPage(1);
    setId("");
  }

  const list = useQuery({
    queryKey: [...queryRoot, userId, "list", filters, page],
    queryFn: ({ signal }) => api.desktopErrors(filters, page, signal),
    enabled: ready, gcTime: 0, staleTime: 0,
  });
  const detailFilters = allEvents ? {} : filters;
  const detail = useQuery({
    queryKey: [...queryRoot, userId, "detail", id, detailFilters],
    queryFn: ({ signal }) => api.desktopError(id, detailFilters, signal),
    enabled: ready && !!id, gcTime: 0, staleTime: 0,
  });
  const update = useMutation({
    mutationFn: (status: Exclude<DesktopErrorStatus, "regressed">) => api.updateDesktopError(id, status),
    onSuccess: async ({ status }) => {
      if (filters.status && filters.status !== status) setId("");
      await client.invalidateQueries({ queryKey: queryRoot });
    },
  });

  const rejected = [list.error, detail.error, update.error].some(error =>
    error instanceof APIError && (error.status === 401 || error.status === 403));
  useEffect(() => {
    if (!rejected) return;
    setDenied(true);
    setId("");
    client.removeQueries({ queryKey: queryRoot });
    void client.invalidateQueries({ queryKey: ["me"] });
  }, [client, rejected]);

  const data = ready ? list.data : undefined;
  useEffect(() => {
    if (data && !data.items.length && page > 1) setPage(Math.max(1, Math.ceil(data.total / data.pageSize)));
  }, [data, page]);
  usePageActions(<RefreshButton isRefreshing={list.isFetching} disabled={!ready || rejected}
    onClick={() => client.invalidateQueries({ queryKey: queryRoot })} />, [client, ready, rejected, list.isFetching]);
  if (denied || rejected) return <section className="page enterprise-page"><p role="alert">{t("Error report access denied.")}</p></section>;

  const count = Object.values(input).filter(Boolean).length;
  const issue = detail.data?.issue;
  const reset = () => filter({});
  return <section className="page enterprise-page desktop-errors">
    <div className="panel error-filters">
      <ResponsiveFilters count={count} onReset={reset}>
        {choices.map(([field, label, values]) => <Select key={field} aria-label={t(label)} value={input[field] || ""}
          onChange={event => filter({ ...input, [field]: event.target.value })}>
          <option value="">{t(label)}</option>
          {Object.entries(values).map(([key, name]) => <option key={key} value={key}>{t(name)}</option>)}
        </Select>)}
        <input type="search" placeholder={t("Version")} aria-label={t("Version")} aria-invalid={invalidVersion}
          value={input.version || ""} onChange={event => filter({ ...input, version: event.target.value.trim() })} />
        <input type="search" placeholder={t("Event ID")} aria-label={t("Event ID")} aria-invalid={invalidId}
          value={input.eventId || ""} onChange={event => filter({ ...input, eventId: event.target.value.trim().toLowerCase() })} />
      </ResponsiveFilters>
      <button type="button" disabled={!count} onClick={reset}>{t("Reset")}</button>
      {(invalidVersion || invalidId) && <span role="alert" className="error-text">{t(invalidVersion ? "Enter a version such as 0.5.89." : "Enter a 32-digit hexadecimal event ID.")}</span>}
    </div>
    {ready && <QueryFeedback query={list} />}
    {data && <>
      <div className="metrics-grid">
        <MetricCard label={t("Error events")} value={integer(data.summary.events)} />
        <MetricCard label={t("Distinct issues")} value={integer(data.summary.issues)} />
        <MetricCard label={t("Affected installations")} value={integer(data.summary.devices)} />
        <MetricCard label={t("Fatal events")} value={integer(data.summary.fatal)} />
      </div>
      {data.trend.length > 0 && <Trend trend={data.trend} />}
      <section className="panel">
        {!data.total ? <EmptyState title="No errors match these filters." /> :
          <div className="table-wrap data-table-scroll"><table className="pinned-table">
            <thead><tr>{["Error type", "Module", "Brand", "Version", "Severity", "Status", "Error events", "Affected installations", "Last seen", "Details"]
              .map(label => <th key={label}>{t(label)}</th>)}</tr></thead>
            <tbody>{data.items.map(row => <tr key={row.id}>
              <td><strong>{row.code}</strong><div className="muted-cell">{row.errorType}</div></td>
              <td>{row.module}<div className="muted-cell">{row.action}</div></td>
              <td>{brands[row.brand]}</td><td>{row.version} · {platforms[row.platform]}</td>
              <td className={row.severity === "fatal" ? "error-text" : ""}>{t(severities[row.severity])}</td>
              <td><StatusPill active={row.status === "resolved"} label={statuses[row.status]} /></td>
              <td>{integer(row.events)}</td><td>{integer(row.devices)}</td><td>{time(row.lastSeen)}</td>
              <td><CompactAction kind="view" label={t("View details")} onClick={() => { update.reset(); setAllEvents(false); setId(row.id); }} /></td>
            </tr>)}</tbody>
          </table></div>}
        <TablePagination offset={(page - 1) * data.pageSize} limit={data.pageSize} total={data.total} count={data.items.length}
          pending={list.isFetching} onPageChange={offset => setPage(1 + offset / data.pageSize)} />
      </section>
    </>}
    {id && <ManagementDialog title="Error details" busy={update.isPending} onClose={() => setId("")}>
      {count > 0 && <label><input type="checkbox" checked={allEvents} disabled={update.isPending}
        onChange={event => setAllEvents(event.target.checked)} /> {t("Ignore filters for this issue")}</label>}
      <QueryFeedback query={detail} />
      {issue && detail.data && <>
        <strong>{brands[issue.brand]} · {issue.module} · {issue.code}</strong>
        <div>{t("First seen")} {time(issue.firstSeen)} · {t("Last seen")} {time(issue.lastSeen)}</div>
        <div className="error-status-actions">
          <StatusPill active={issue.status === "resolved"} label={statuses[issue.status]} />
          {editable.map(status => <button type="button" key={status} disabled={issue.status === status || update.isPending || detail.isFetching}
            onClick={() => update.mutate(status)}>{t(statuses[status])}</button>)}
        </div>
        {update.error && <p role="alert" className="error-text">{t("Could not update issue status.")}</p>}
        <span className="muted-cell">{t("Showing {count} of {total} matching events.", { count: detail.data.events.length, total: issue.events })}</span>
        {detail.data.events.map((event, index) => <EventDetails key={event.eventId} event={event} first={index === 0} />)}
      </>}
    </ManagementDialog>}
  </section>;
}
