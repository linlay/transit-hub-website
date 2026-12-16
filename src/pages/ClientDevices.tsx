import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { usePageActions } from "../components/Layout";
import { QueryFeedback } from "../components/QueryFeedback";
import { RefreshButton } from "../components/RefreshButton";
import { TablePagination } from "../components/TablePagination";
import { api } from "../lib/api";
import { dateTime } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { useDebouncedValue, useListFilters } from "../lib/useListFilters";
import { useListScroll } from "../lib/useListScroll";

const pageSize = 100;

export function ClientDevices() {
  const { t } = useI18n();
  const { params, setFilters } = useListFilters();
  const search = params.get("search") ?? "";
  const offset = Math.max(0, Number.parseInt(params.get("offset") ?? "", 10) || 0);
  const query = { search: useDebouncedValue(search.trim()), limit: pageSize, offset };
  const devices = useQuery({
    queryKey: ["client-devices", query],
    queryFn: () => api.clientDevices(query),
    placeholderData: keepPreviousData,
  });
  useListScroll(Boolean(devices.data));
  usePageActions(<RefreshButton isRefreshing={devices.isFetching} onClick={() => devices.refetch()} />, [devices.isFetching, devices.refetch]);
  const items = devices.data?.items ?? [];
  const searchLabel = t("Search user, device ID or version");

  return (
    <section className="page list-page enterprise-page">
      <section className="panel">
        <div className="toolbar">
          <label className="search">
            <Search size={16} />
            <input type="search" value={search} aria-label={searchLabel} placeholder={searchLabel}
              onChange={event => setFilters({ search: event.target.value, offset: null })} />
          </label>
        </div>
        <QueryFeedback query={devices} />
        <div className="table-wrap data-table-scroll">
          <table>
            <thead>
              <tr>
                <th>{t("User")}</th>
                <th>{t("Client version")}</th>
                <th>{t("System / architecture")}</th>
                <th>{t("Last reported")}</th>
                <th>{t("Device")}</th>
                <th>{t("First reported")}</th>
                <th>{t("Version changed")}</th>
              </tr>
            </thead>
            <tbody>
              {items.map(device => (
                <tr key={device.api_key_id + "/" + device.device_id}>
                  <td>{device.name || device.subject}{device.name && device.name !== device.subject && <small>{device.subject}</small>}</td>
                  <td>{device.client_type === "desktop" ? "Desktop" : device.client_type} {device.client_version}</td>
                  <td>{device.os === "darwin" ? "macOS" : device.os === "win32" ? "Windows" : device.os} · {device.arch}</td>
                  <td>{dateTime(device.last_reported_at)}</td>
                  <td>{device.device_id}</td>
                  <td>{dateTime(device.first_reported_at)}</td>
                  <td>{dateTime(device.version_changed_at)}</td>
                </tr>
              ))}
              {!items.length && (
                <tr><td colSpan={7} className="muted-cell">
                  {devices.isPending ? t("Loading...") : devices.isError ? t("Unable to load data.") : t("No devices match the current filters.")}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
        <TablePagination offset={offset} limit={pageSize} count={items.length} total={devices.data?.total}
          pending={devices.isFetching} onPageChange={next => setFilters({ offset: next ? String(next) : null })} />
      </section>
    </section>
  );
}
