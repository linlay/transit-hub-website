import { Select } from "../components/ThemedControls";
import { useEffect, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { Ban, Check, ListChecks, Pencil, Search, Settings } from "lucide-react";
import { usePageActions } from "../components/Layout";
import { QueryFeedback } from "../components/QueryFeedback";
import { IconButton } from "../components/IconButton";
import { RefreshButton } from "../components/RefreshButton";
import { StatusPill } from "../components/StatusPill";
import { CredentialModels } from "../components/CredentialModels";
import { CredentialTime } from "../components/CredentialTime";
import { RowActions } from "../components/RowActions";
import { useConfirm } from "../components/ConfirmProvider";
import { nextTableSort, readTableSort, SortHeader } from "../components/TableSort";
import { TablePagination } from "../components/TablePagination";
import { KeyUsageCells, keyHasWindowLimit } from "../components/KeyUsageCells";
import { EmployeeDefaultPolicyForm } from "../components/EmployeeDefaultPolicyForm";
import { BatchKeyPolicyAction } from "../components/BatchKeyPolicy";
import type { APIKey, EmployeePolicy } from "../lib/types";
import { api } from "../lib/api";
import { useI18n } from "../lib/i18n";
import { useDebouncedValue } from "../lib/useListFilters";
import { useCredentialPagination } from "../lib/useCredentialPagination";
import { useKeySelection } from "../lib/useKeySelection";
import { PAGE_REFETCH_INTERVAL_MS } from "../lib/query";

const keySorts = ["used_requests", "used_tokens", "used_microcredits", "last_used_at"] as const;

export function EmployeeKeys() {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [editingPolicy, setEditingPolicy] = useState<EmployeePolicy | null>(null);
  const [policySaved, setPolicySaved] = useState(false);
  const { params, setFilters, pagination } = useCredentialPagination();
  const from = `/employee-keys${params.size ? `?${params}` : ""}`;
  const search = params.get("search") ?? "";
  const status = params.get("status") ?? "all";
  const sort = readTableSort(params, keySorts);
  const debouncedSearch = useDebouncedValue(search);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  const settings = useQuery({ queryKey: ["employee-auth"], queryFn: api.employeeAuth, refetchInterval: PAGE_REFETCH_INTERVAL_MS });
  const query = { search: debouncedSearch, status, offset: pagination.offset, limit: pagination.limit || "all", sort: sort?.key, dir: sort?.dir };
  const keys = useQuery({
    queryKey: ["employee-keys", query],
    queryFn: ({ signal }) => api.employeeKeys(query, signal),
    placeholderData: pagination.limit ? keepPreviousData : undefined,
    refetchInterval: PAGE_REFETCH_INTERVAL_MS,
  });
  const visibleKeys = keys.data?.items ?? [];
  const selectionPending = keys.isPlaceholderData || search !== debouncedSearch;
  const { selecting, selectedKeys, allVisibleSelected, toggleSelectionMode, toggleSelection, toggleAllVisible } = useKeySelection(visibleKeys);
  const refreshing = settings.isFetching || keys.isFetching;
  usePageActions(<>
    {policySaved ? <span className="saved-text" role="status">{t("Saved")}</span> : null}
    <IconButton label={t("Authentication key defaults")} disabled={!settings.data || editingPolicy !== null} onClick={() => { if (settings.data) { setPolicySaved(false); setEditingPolicy(settings.data); } }}><Settings size={16} /></IconButton>
    {settings.data?.enabled === false
      ? <StatusPill active={false} label="Disabled" />
      : <RefreshButton disabled={!settings.data} isRefreshing={refreshing} onClick={() => Promise.all([settings.refetch(), keys.refetch()])} />}
  </>, [settings.data, editingPolicy, policySaved, refreshing, settings.refetch, keys.refetch, t]);

  function toggleSort(key: typeof keySorts[number], firstDirection: "asc" | "desc") {
    const next = nextTableSort(sort, key, firstDirection);
    setFilters({ sort: next?.key ?? null, dir: next?.dir ?? null, offset: null });
  }

  function changeStatus(key: APIKey, identifier: string, status: APIKey["status"]) {
    const disable = status === "disabled";
    confirm({
      message: t(disable ? "Disable access for {name}?" : "Enable access for {name}?", { name: identifier }),
      label: t(disable ? "Disable" : "Enable"),
      action: async () => {
        await api.updateAPIKey(key.id, { status });
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["employee-keys"] }),
          queryClient.invalidateQueries({ queryKey: ["api-key", key.id] }),
        ]);
      },
    });
  }

  return <section className="page list-page">
    <QueryFeedback query={settings} />
    {editingPolicy ? <EmployeeDefaultPolicyForm initialPolicy={editingPolicy} onCancel={() => setEditingPolicy(null)} onSaved={() => { setEditingPolicy(null); setPolicySaved(true); void settings.refetch(); }} /> : null}
    <section className="panel credential-panel">
      <div className="toolbar filters key-list-filters">
        <IconButton label={t(selecting ? "Cancel selection" : "Select keys")} aria-pressed={selecting} onClick={toggleSelectionMode}><ListChecks size={16} /></IconButton>
        <label className="search"><Search size={16} /><input aria-label={t("Search identifiers or usernames")} placeholder={t("Search identifiers or usernames")} value={search} onChange={event => setFilters({ search: event.target.value, offset: null })} /></label>
        <Select aria-label={t("Status")} value={status} onChange={event => setFilters({ status: event.target.value, offset: null })}>
          <option value="all">{t("All statuses")}</option><option value="active">{t("Active")}</option><option value="disabled">{t("Disabled")}</option>
        </Select>
      </div>
      {selecting ? <div className="bulk-bar">
        <span>{t("Selected {count}", { count: selectedKeys.size })}</span>
        <BatchKeyPolicyAction selectedKeys={selectedKeys} />
      </div> : null}
      <QueryFeedback query={keys} />
      <div className="table-wrap credential-table-wrap data-table-scroll">
        <table className={`credential-table key-table employee-keys-table pinned-table${selecting ? " has-selection" : ""}`}>
          <thead><tr>
            {selecting ? <th className="select-cell"><input aria-label={t(pagination.limit ? "Select all keys on this page" : "Select all matching keys")} checked={allVisibleSelected} disabled={selectionPending || !visibleKeys.length} onChange={toggleAllVisible} type="checkbox" /></th> : null}
            <th className="credential-name-col">{t("Unique identifier")}</th><th className="credential-status-col">{t("Status")}</th><th className="key-models-col">{t("Models")}</th>
            <th className="key-period-col">{t("Period")}</th>
            <SortHeader className="numeric key-spend-col" sort={sort} sortKey="used_microcredits" onSort={toggleSort} title={t("Sort by cumulative usage")} hint={<span className="key-column-hint">Credits</span>}>{t("Spent")}</SortHeader>
            <th className="numeric key-limit-col">{t("Limit")}<span className="key-column-hint">Credits</span></th>
            <SortHeader className="numeric credential-usage-col" sort={sort} sortKey="used_requests" onSort={toggleSort} title={t("Sort by cumulative usage")}>{t("Requests")}</SortHeader>
            <SortHeader className="numeric key-token-col" sort={sort} sortKey="used_tokens" onSort={toggleSort} title={t("Sort by cumulative usage")}>{t("Tokens")}</SortHeader>
            <th className="key-reset-col">{t("Reset")}</th>
            <SortHeader className="credential-date-col" sort={sort} sortKey="last_used_at" onSort={toggleSort}>{t("Last used")}</SortHeader>
            <th className="row-actions-cell" aria-label={t("Actions")} />
          </tr></thead>
          <tbody>
            {visibleKeys.map(key => {
              const identifier = key.employee_identity?.subject ?? key.name;
              const detail = `/employee-keys/${key.id}`;
              const active = key.status === "active" && !key.forced_expired;
              return <tr key={key.id}>
                {selecting ? <td className="select-cell"><input aria-label={t("Select {name}", { name: identifier })} checked={selectedKeys.has(key.id)} disabled={selectionPending} onChange={() => toggleSelection(key)} type="checkbox" /></td> : null}
                <td><Link className="table-link cell-ellipsis" title={identifier} to={detail} state={{ from }}>{identifier}</Link>{key.name !== key.employee_identity?.subject ? <small title={key.name}>{key.name}</small> : null}</td>
                <td><StatusPill active={active} label={active ? "Active" : "Disabled"} />{keyHasWindowLimit(key, now) ? <span className="key-window-limited">{t("Window limited")}</span> : null}</td>
                <td><CredentialModels models={key.allowed_models} /></td>
                <KeyUsageCells apiKey={key} now={now} />
                <td><CredentialTime value={key.last_used_at} /></td>
                <td className="row-actions-cell">
                  <RowActions label={t("Actions for {name}", { name: identifier })} items={[
                    { label: t("Edit"), icon: <Pencil size={15} />, onSelect: () => navigate(`${detail}#api-key-settings`, { state: { from } }) },
                    ...(!key.forced_expired ? [{
                      label: t(active ? "Disable" : "Enable"),
                      icon: active ? <Ban size={15} /> : <Check size={15} />,
                      danger: active,
                      onSelect: () => changeStatus(key, identifier, active ? "disabled" : "active"),
                    }] : []),
                  ]} />
                </td>
              </tr>;
            })}
            {!keys.isPending && !keys.isError && !visibleKeys.length ? <tr><td colSpan={selecting ? 12 : 11} className="muted-cell">{t("Records appear after the first authenticated request.")}</td></tr> : null}
          </tbody>
        </table>
      </div>
      <TablePagination {...pagination} count={visibleKeys.length} total={keys.data?.total} pending={keys.isFetching || selectionPending} />
    </section>
  </section>;
}
