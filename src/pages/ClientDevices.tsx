import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { usePageActions } from "../components/Layout";
import { QueryFeedback } from "../components/QueryFeedback";
import { RefreshButton } from "../components/RefreshButton";
import { TablePagination } from "../components/TablePagination";
import { api } from "../lib/api";
import type { ClientDevice, ClientReport, ListResponse } from "../lib/types";
import { dateTime } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { useDebouncedValue, useListFilters } from "../lib/useListFilters";
import { useListScroll } from "../lib/useListScroll";

const pageSize = 100;
const categories = [
  ["device", "Device info"], ["error", "Runtime errors"],
  ["behavior", "Unusual behavior"], ["feedback", "User feedback"],
] as const;
const reportLabels: Record<string, string> = {
  service_start_failed: "Service failed to start",
  service_restart_loop: "Three restarts in five minutes",
  renderer_crash: "Renderer crashed",
  update_failed: "Update failed",
  network_timeout: "Network timeout",
};

export function ClientDevices() {
  const { params } = useListFilters();
  const type = categories.find(([key]) => key === params.get("type"))?.[0] ?? "device";
  return <ReportList key={type} type={type} />;
}

function ReportList({ type }: { type: "device" | ClientReport["type"] }) {
  const { t } = useI18n();
  const { params, setFilters } = useListFilters();
  const search = params.get("search") ?? "";
  const offset = Math.max(0, Number.parseInt(params.get("offset") ?? "", 10) || 0);
  const query = { search: useDebouncedValue(search.trim()), limit: pageSize, offset };
  const reports = useQuery<ListResponse<ClientDevice | ClientReport>>({
    queryKey: ["client-reports", type, query],
    queryFn: () => type === "device" ? api.clientDevices(query) : api.clientReports({ ...query, type }),
    placeholderData: keepPreviousData,
  });
  useListScroll(Boolean(reports.data));
  usePageActions(<RefreshButton isRefreshing={reports.isFetching} onClick={() => reports.refetch()} />, [reports.isFetching, reports.refetch]);
  const items = reports.data?.items ?? [];
  const feedback = type === "feedback";
  const searchLabel = t(type === "device" ? "Search user, device ID or version" : feedback ? "Search user" : "Search user or version");

  return (
    <section className="page list-page enterprise-page">
      <section className="panel">
        <div className="toolbar report-toolbar">
          <div role="group" aria-label={t("Client reports")} className="report-types">
            {categories.map(([key, title]) => <button type="button" key={key} aria-pressed={key === type} className={key === type ? "primary" : undefined}
              onClick={() => setFilters({ type: key === "device" ? null : key, offset: null, search: null })}>
              {t(title)}
            </button>)}
          </div>
          <label className="search">
            <Search size={16} />
            <input type="search" value={search} aria-label={searchLabel} placeholder={searchLabel}
              onChange={event => setFilters({ search: event.target.value, offset: null })} />
          </label>
        </div>
        <QueryFeedback query={reports} />
        <div className="table-wrap data-table-scroll">
          <table>
            <thead>
              {type === "device" ? <tr>
                <th>{t("User")}</th>
                <th>{t("Client version")}</th>
                <th>{t("System / architecture")}</th>
                <th>{t("Last reported")}</th>
                <th>{t("Device")}</th>
                <th>{t("First reported")}</th>
                <th>{t("Version changed")}</th>
              </tr> : <tr>
                <th>{t("User")}</th>
                {!feedback && <><th>{t("Client version")}</th><th>{t("Module")}</th></>}
                <th>{t(feedback ? "User feedback" : "Details")}</th>
                <th>{t("Received at")}</th>
              </tr>}
            </thead>
            <tbody>
              {items.map(item => "reported_at" in item ? (
                <tr key={item.id}>
                  <td>{item.name || item.subject}{item.name && item.name !== item.subject && <small>{item.subject}</small>}</td>
                  {!feedback && <><td>{item.client_version}</td><td>{item.module}</td></>}
                  <td className="report-content">{feedback ? item.message : item.code ? t(reportLabels[item.code] ?? item.code) : "—"}</td>
                  <td>{dateTime(item.reported_at)}</td>
                </tr>
              ) : (
                <tr key={item.api_key_id + "/" + item.device_id}>
                  <td>{item.name || item.subject}{item.name && item.name !== item.subject && <small>{item.subject}</small>}</td>
                  <td>{item.client_type === "desktop" ? "Desktop" : item.client_type} {item.client_version}</td>
                  <td>{item.os === "darwin" ? "macOS" : item.os === "win32" ? "Windows" : item.os} · {item.arch}</td>
                  <td>{dateTime(item.last_reported_at)}</td>
                  <td>{item.device_id}</td>
                  <td>{dateTime(item.first_reported_at)}</td>
                  <td>{dateTime(item.version_changed_at)}</td>
                </tr>
              ))}
              {!items.length && (
                <tr><td colSpan={type === "device" ? 7 : feedback ? 3 : 5} className="muted-cell">
                  {reports.isPending ? t("Loading...") : reports.isError ? t("Unable to load data.") : t(type === "device" ? "No devices match the current filters." : "No reports match the current filters.")}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
        <TablePagination offset={offset} limit={pageSize} count={items.length} total={reports.data?.total}
          pending={reports.isFetching} onPageChange={next => setFilters({ offset: next ? String(next) : null })} />
      </section>
    </section>
  );
}
