import { Select } from "../components/ThemedControls";
import { ChannelHealth, BudgetVacancies } from "../components/ChannelHealth";
import { QueryFeedback } from "../components/QueryFeedback";
import { lazy, Suspense, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { usePageActions } from "../components/Layout";
import { MetricCard } from "../components/MetricCard";
import { RefreshButton } from "../components/RefreshButton";
import { TelemetryUnavailable } from "../components/TelemetryUnavailable";
import { APIError, api, isTelemetryError } from "../lib/api";
import { compactNumber, compactTokenCount, creditAmount, integer, percent, percentValue } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { PAGE_REFETCH_INTERVAL_MS } from "../lib/query";
import type { Overview, TrafficBucketName } from "../lib/types";

const DashboardCharts = lazy(() => import("../components/DashboardCharts"));

type DashboardRange = "all" | "today" | "7d" | "30d";

export function Dashboard() {
  const { t } = useI18n();
  const [bucket, setBucket] = useState<TrafficBucketName>("day");
  const [range, setRange] = useState<DashboardRange>("all");
  const overview = useQuery({
    queryKey: ["dashboard", range, bucket],
    queryFn: ({ signal }) => loadDashboard(range, bucket, signal),
    refetchInterval: PAGE_REFETCH_INTERVAL_MS,
  });
  const data = overview.data;
  const telemetryUnavailable = Boolean(data?.degraded_components?.includes("telemetry"));
  const isRefreshing = overview.isFetching;

  usePageActions(
    <>
      <Select aria-label={t("Time range")} value={range} onChange={(event) => setRange(event.target.value as DashboardRange)}>
        <option value="all">{t("All time")}</option>
        <option value="today">{t("Today")}</option>
        <option value="7d">{t("Last 7 days")}</option>
        <option value="30d">{t("Last 30 days")}</option>
      </Select>
      <RefreshButton isRefreshing={isRefreshing} onClick={() => overview.refetch()} />
    </>,
    [range, isRefreshing, overview.refetch, t],
  );

  return (
    <section className="page">
      {data ? <QueryFeedback query={overview} /> : <section className="panel"><QueryFeedback query={overview} /></section>}
      {telemetryUnavailable ? <TelemetryUnavailable /> : null}
      {data ? <div className="metrics-grid">
        {!telemetryUnavailable ? (
          <>
            <MetricCard label={t("Requests")} value={compactNumber(data?.total_requests ?? 0)} detail={t(dashboardRangeLabel(range))} />
            <MetricCard label={t("Tokens")} value={<span title={integer(data?.total_tokens ?? 0)}>{compactTokenCount(data?.total_tokens ?? 0)}</span>} detail={t("Prompt + completion")} />
            <MetricCard label={t("Spend (Credits)")} value={creditAmount(data?.total_microcredits ?? 0, 0)} detail={t("Recorded consumption")} />
            <MetricCard label={t("Active devices")} value={integer(data?.active_devices ?? 0)} detail={t("Last 5 minutes")} />
            <MetricCard
              label={t("Error rate (%)")}
              value={percentValue(data?.total_requests ? (data.error_requests || 0) / data.total_requests : 0)}
              detail={t("{count} failed", { count: integer(data?.error_requests ?? 0) })}
            />
          </>
        ) : null}
        <MetricCard
          label={t("API keys")}
          value={integer(data?.api_keys.active ?? 0)}
          detail={t("{count} disabled", { count: integer(data?.api_keys.disabled ?? 0) })}
        />
      </div> : null}

      {/* Load the chart library alongside the data, without blocking the cards. */}
      {!telemetryUnavailable ? <Suspense fallback={data ? <section className="panel" role="status">{t("Loading...")}</section> : null}>
        <DashboardCharts items={data?.recent_traffic} successfulTraffic={data?.successful_traffic ?? []}
          bucket={bucket} onBucketChange={setBucket} />
      </Suspense> : null}

      <ChannelHealth ready={Boolean(data)} />
      <BudgetVacancies ready={Boolean(data)} />
      {data ? <section className="panel">
        <div className="panel-heading">
          <h2>{t("Quota watch")}</h2>
          <span>{t("Keys above 80% of request, token or Credits quota")}</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t("Name")}</th>
                <th>{t("Prefix")}</th>
                <th>{t("Credits")}</th>
                <th>{t("Request use")}</th>
                <th>{t("Token use")}</th>
              </tr>
            </thead>
            <tbody>
              {(data?.risk_keys ?? []).map((key) => (
                <tr key={key.id}>
                  <td>{key.name}</td>
                  <td>{key.key_prefix}</td>
                  <td>{percent(key.cost_used_ratio ?? 0)}</td>
                  <td>{percent(key.request_used_ratio)}</td>
                  <td>{percent(key.token_used_ratio)}</td>
                </tr>
              ))}
              {!data?.risk_keys?.length ? (
                <tr>
                  <td colSpan={5} className="muted-cell">
                    {t("No risky keys right now.")}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section> : null}
    </section>
  );
}

async function loadDashboard(range: DashboardRange, bucket: TrafficBucketName, signal: AbortSignal) {
  let dashboard: Overview | undefined;
  try {
    dashboard = await api.dashboard({ range, bucket }, signal);
  } catch (error) {
    if (!(error instanceof APIError) || error.status !== 404) throw error;
  }
  if (dashboard && (dashboard.successful_traffic != null || dashboard.degraded_components?.includes("telemetry"))) {
    return dashboard;
  }
  const dates = dashboardRangeQuery(range);
  const success = api.traffic({ bucket, ...dates, status: "success", timezone_offset: 480 }, signal).catch((error) => {
    if (!isTelemetryError(error)) throw error;
    return null;
  });
  if (dashboard) {
    const traffic = await success;
    return {
      ...dashboard,
      successful_traffic: traffic?.items ?? [],
      degraded_components: traffic ? dashboard.degraded_components : [...(dashboard.degraded_components ?? []), "telemetry"],
    };
  }
  const [overview, traffic, successful] = await Promise.all([
    api.overview(dates),
    api.traffic({ bucket, ...dates, timezone_offset: 480 }, signal).catch((error) => {
      if (!isTelemetryError(error)) throw error;
      return null;
    }),
    success,
  ]);
  return {
    ...overview,
    recent_traffic: traffic?.items ?? [],
    successful_traffic: successful?.items ?? [],
    degraded_components: traffic && successful ? overview.degraded_components : [...(overview.degraded_components ?? []), "telemetry"],
  };
}

function dashboardRangeQuery(range: DashboardRange) {
  if (range === "all") return {};

  const now = new Date();
  let from: Date;
  if (range === "today") {
    const offset = 8 * 60 * 60 * 1000;
    const localDate = new Date(now.getTime() + offset).toISOString().slice(0, 10);
    from = new Date(`${localDate}T00:00:00+08:00`);
  } else {
    const days = range === "7d" ? 7 : 30;
    from = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  }
  return { from: from.toISOString(), to: now.toISOString() };
}

function dashboardRangeLabel(range: DashboardRange) {
  switch (range) {
    case "today":
      return "Today";
    case "7d":
      return "Last 7 days";
    case "30d":
      return "Last 30 days";
    default:
      return "All time";
  }
}
