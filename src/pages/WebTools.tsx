import { useState, type FormEvent } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { usePageActions } from "../components/Layout";
import { ManagementDialog, ManagementField as Field } from "../components/ManagementDialog";
import { RefreshButton } from "../components/RefreshButton";
import { QueryFeedback } from "../components/QueryFeedback";
import { Select } from "../components/ThemedControls";
import { credits, microcredits, enterpriseRequest as request } from "../lib/enterprise";
import { dateTime } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { WebStatement } from "./WebStatement";
import type { WebBilling, WebCatalog, WebItem, WebTrace, WebCost, WebDaily, WebSettings } from "../lib/types";

const root = "/admin/web-tools/";
const sections = [
  "Services",
  "Web permissions",
  "Web usage",
  "Upstream costs",
  "Recent requests",
  "Change history",
  "Unified Credits",
] as const;
type Edit =
  | { kind: "settings"; item: WebItem }
  | { kind: "account"; ref: string; enabled: boolean }
  | { kind: "reload" };
type Audit = { at: string; actor: string; action: string; target: string; reason: string };

export default function WebTools() {
  const { t } = useI18n();
  const client = useQueryClient();
  const [tab, select] = useState<(typeof sections)[number]>("Services");
  const [edit, setEdit] = useState<Edit>();
  const [trace, setTrace] = useState<WebTrace>();
  const [search, setSearch] = useState("");
  const catalog = useQuery({
    queryKey: ["web-tools", "catalog"],
    queryFn: () => request<WebCatalog>(root + "catalog"),
    enabled: tab !== "Unified Credits",
  });
  const daily = useQuery({
    queryKey: ["web-tools", "daily"],
    queryFn: () => request<WebDaily[]>(root + "daily"),
    enabled: tab === "Web usage",
  });
  const costs = useQuery({
    queryKey: ["web-tools", "costs"],
    queryFn: () => request<WebCost[]>(root + "costs"),
    enabled: tab === "Upstream costs",
  });
  const traces = useQuery({
    queryKey: ["web-tools", "traces", search],
    queryFn: () => request<{ document: WebTrace }[]>(root + "traces?request_id=" + encodeURIComponent(search)),
    enabled: tab === "Recent requests",
  });
  const audit = useQuery({
    queryKey: ["web-tools", "audit"],
    queryFn: () => request<Audit[]>(root + "audit"),
    enabled: tab === "Change history",
  });
  const current = [catalog, catalog, daily, costs, traces, audit, catalog][sections.indexOf(tab)];
  const refresh = () => client.invalidateQueries({ queryKey: ["web-tools"] });
  usePageActions(
    tab === "Unified Credits" ? null : (
      <>
        <RefreshButton onClick={refresh} isRefreshing={current.isFetching} />
        <button onClick={() => setEdit({ kind: "reload" })}>{t("Reload Web configuration")}</button>
      </>
    ),
    [t, client, current.isFetching, tab],
  );
  const accounts = new Map<string, string>();
  for (const item of catalog.data?.items ?? [])
    for (const route of item.routes)
      for (const a of route.accounts) {
        accounts.set([route.provider, route.pool, a.name].join("/"), route.data_region);
      }
  const columns = {
    Services: ["Service", "Channels", "Credits per request", "Status", "Actions"],
    "Web permissions": ["Principal", "Budget", "Allowed models", "Request quota", "Credits quota"],
    "Web usage": ["Date", "Budget", "Model", "Requests", "Billable requests", "Charged"],
    "Upstream costs": ["Date", "Provider", "Upstream", "Attempts", "Billable requests", "Unknown", "Upstream costs"],
    "Recent requests": ["Time", "Request ID", "Principal", "Model", "Status", "Attempts", "Charged"],
    "Change history": ["Time", "Actor", "Action", "Target", "Reason"],
    "Unified Credits": [],
  }[tab];
  const empty =
    tab === "Web permissions"
      ? !catalog.data?.grants.length
      : !current.data || (Array.isArray(current.data) && !current.data.length);
  return (
    <section className="page list-page enterprise-page finance-page">
      <section className="panel">
        <div className="finance-toolbar">
          <Field label={t("Web tools")}>
            <Select value={tab} onChange={(e) => select(e.target.value as typeof tab)}>
              {sections.map((name) => (
                <option key={name} value={name}>
                  {t(name)}
                </option>
              ))}
            </Select>
          </Field>
          {tab === "Recent requests" && (
            <form
              className="table-actions"
              onSubmit={(e) => {
                e.preventDefault();
                setSearch(String(new FormData(e.currentTarget).get("id")).trim());
              }}
            >
              <input
                name="id"
                aria-label={t("Request ID")}
                placeholder={t("Request ID")}
                type="search"
                onChange={(e) => {
                  if (!e.target.value) setSearch("");
                }}
              />
              <button>{t("Search")}</button>
            </form>
          )}
        </div>
        {tab === "Unified Credits" ? (
          <WebStatement />
        ) : (
          <>
            <QueryFeedback query={current} />
            {tab === "Services" && (
              <p className="finance-note">
                {t("Prices apply to usable Web results. Model concurrency and budgets are separate.")}
              </p>
            )}
            {tab === "Web permissions" && (
              <p className="finance-note">{t("Edit grants in the Web Tools configuration, then reload.")}</p>
            )}
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    {columns.map((c) => (
                      <th key={c}>{t(c)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tab === "Services" &&
                    catalog.data?.items.map((item) => {
                      const { service, settings, routes } = item;
                      const price = settings.billing ?? service.billing;
                      return (
                        <tr key={service.public_model}>
                          <td>
                            {service.public_model}
                            <small>POST /v1/tools/{service.protocol.replace("_", "-")}</small>
                          </td>
                          <td>
                            {routes.map((r) => (
                              <div key={r.provider}>
                                {r.provider} / {r.pool} {settings.pin === r.provider && t("Pinned")}{" "}
                                {settings.disabled_providers?.includes(r.provider) && t("Disabled")}
                                <small>
                                  {r.adapter} · {r.upstream} · {r.data_region} ·{" "}
                                  {credits(settings.micros_per_request?.[r.provider] ?? r.micros_per_request)}{" "}
                                  {r.currency}
                                </small>
                              </div>
                            ))}
                          </td>
                          <td>{price.mode === "free" ? t("Free") : credits(price.microcredits_per_request)}</td>
                          <td>{t(settings.disabled ? "Disabled" : "Enabled")}</td>
                          <td>
                            <button onClick={() => setEdit({ kind: "settings", item })}>{t("Configure")}</button>
                          </td>
                        </tr>
                      );
                    })}
                  {tab === "Web permissions" &&
                    catalog.data?.grants.map((g) => (
                      <tr key={g.id}>
                        <td>{g.id}</td>
                        <td>{g.budget}</td>
                        <td>{g.allowed_models.join(", ")}</td>
                        <td>{g.request_quota || "∞"}</td>
                        <td>{g.quota_microcredits === "0" ? "∞" : credits(g.quota_microcredits)}</td>
                      </tr>
                    ))}
                  {tab === "Web usage" &&
                    daily.data?.map((r, i) => (
                      <tr key={i}>
                        <td>{r.day}</td>
                        <td>{r.budget}</td>
                        <td>{r.model}</td>
                        <td>{r.requests}</td>
                        <td>{r.billable_requests}</td>
                        <td>{credits(r.charged_microcredits)} Credits</td>
                      </tr>
                    ))}
                  {tab === "Upstream costs" &&
                    costs.data?.map((r, i) => (
                      <tr key={i}>
                        <td>{r.day}</td>
                        <td>{r.provider}</td>
                        <td>{r.upstream}</td>
                        <td>{r.attempts}</td>
                        <td>{r.units}</td>
                        <td>{r.unknown}</td>
                        <td>
                          {credits(r.upstream_cost_micros)} {r.currency}
                        </td>
                      </tr>
                    ))}
                  {tab === "Recent requests" &&
                    traces.data?.map(({ document: r }) => (
                      <tr key={r.request_id}>
                        <td>{dateTime(r.at)}</td>
                        <td>
                          <button className="table-link" onClick={() => setTrace(r)}>
                            {r.request_id}
                          </button>
                        </td>
                        <td>{r.principal || "—"}</td>
                        <td>{r.model || r.protocol}</td>
                        <td>
                          {r.status} {r.code}
                          <small>{r.duration_ms} ms</small>
                        </td>
                        <td>{r.attempts?.length ?? 0}</td>
                        <td>{credits(r.charged_microcredits)} Credits</td>
                      </tr>
                    ))}
                  {tab === "Change history" &&
                    audit.data?.map((r, i) => (
                      <tr key={i}>
                        <td>{dateTime(r.at)}</td>
                        <td>{r.actor}</td>
                        <td>{r.action}</td>
                        <td>{r.target}</td>
                        <td>{r.reason}</td>
                      </tr>
                    ))}
                  {empty && !current.isLoading && !current.error && (
                    <tr>
                      <td colSpan={columns.length} className="muted-cell">
                        {t("No records yet")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
      {tab === "Services" && accounts.size > 0 && (
        <section className="panel">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("Web accounts")}</th>
                  <th>{t("Data region")}</th>
                  <th>{t("Status")}</th>
                  <th>{t("Actions")}</th>
                </tr>
              </thead>
              <tbody>
                {Array.from(accounts, ([ref, region]) => {
                  const state = catalog.data?.accounts.find((a) => a.ref === ref);
                  const disabled = !!state?.disabled;
                  return (
                    <tr key={ref}>
                      <td>{ref}</td>
                      <td>{region}</td>
                      <td>{t(disabled ? "Disabled" : "Enabled")}</td>
                      <td>
                        <button onClick={() => setEdit({ kind: "account", ref, enabled: disabled })}>
                          {t(disabled ? "Enable" : "Disable")}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {edit && (
        <Editor
          edit={edit}
          close={() => setEdit(undefined)}
          onSuccess={() => {
            setEdit(undefined);
            void refresh();
          }}
        />
      )}
      {trace && (
        <ManagementDialog title={t("Request ID") + " · " + trace.request_id} onClose={() => setTrace(undefined)}>
          <p>
            {trace.model} · {trace.status} {trace.code} · {trace.duration_ms} ms · {credits(trace.charged_microcredits)}{" "}
            Credits
          </p>
          {trace.attempts?.map((a, i) => (
            <section key={i} className="panel">
              <strong>
                {i + 1}. {a.provider} / {a.pool} / {a.account}
              </strong>
              <p>
                {a.status || "—"} {a.code} · {a.duration_ms} ms ·{" "}
                {a.upstream_cost_micros == null ? t("Unknown") : credits(a.upstream_cost_micros) + " " + a.currency}
              </p>
            </section>
          ))}
        </ManagementDialog>
      )}
    </section>
  );
}

function Editor({ edit, close, onSuccess }: { edit: Edit; close: () => void; onSuccess: () => void }) {
  const { t } = useI18n();
  const item = edit.kind === "settings" ? edit.item : undefined;
  const initial = item?.settings.billing ?? item?.service.billing;
  const [mode, setMode] = useState<WebBilling["mode"]>(initial?.mode ?? "free");
  const save = useMutation({
    mutationFn: async (data: FormData) => {
      const reason = String(data.get("reason")).trim();
      if (reason.length < 4) throw new Error(t("Change reason"));
      const payload: Record<string, unknown> = { reason };
      if (item) {
        const settings: WebSettings = {
          revision: item.settings.revision,
          disabled: !data.has("enabled"),
          pin: String(data.get("pin")),
          disabled_providers: item.routes.filter((r) => !data.has("route." + r.provider)).map((r) => r.provider),
          billing: { mode, microcredits_per_request: mode === "free" ? "0" : microcredits(String(data.get("price"))) },
        };
        if (settings.pin && settings.disabled_providers?.includes(settings.pin))
          throw new Error(t("Enable the pinned provider first."));
        const costs: Record<string, string> = {};
        for (const r of item.routes) {
          const n = microcredits(String(data.get("cost." + r.provider)));
          if (BigInt(n) <= 0n) throw new Error(t("Enter a positive price."));
          if (n !== r.micros_per_request) costs[r.provider] = n;
        }
        if (mode === "requests" && BigInt(settings.billing!.microcredits_per_request) <= 0n)
          throw new Error(t("Enter a positive price."));
        if (JSON.stringify(settings.billing) === JSON.stringify(item.service.billing)) delete settings.billing;
        settings.micros_per_request = costs;
        Object.assign(payload, { settings, target: item.service.public_model });
      } else if (edit.kind === "account") Object.assign(payload, { target: edit.ref, enabled: edit.enabled });
      return request(root + edit.kind, "POST", payload);
    },
    onSuccess,
  });
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    save.mutate(new FormData(e.currentTarget));
  }
  const title =
    item?.service.public_model ??
    (edit.kind === "account"
      ? t(edit.enabled ? "Enable" : "Disable") + " · " + edit.ref
      : t("Reload Web configuration"));
  return (
    <ManagementDialog title={title} busy={save.isPending} onClose={close} showCloseAction={false}>
      <form className="management-form" onSubmit={submit}>
        {item && (
          <>
            <label>
              <input type="checkbox" name="enabled" defaultChecked={!item.settings.disabled} /> {t("Enabled")}
            </label>
            <Field label={t("Pinned provider")}>
              <Select name="pin" defaultValue={item.settings.pin}>
                <option value="">{t("Automatic routing")}</option>
                {item.routes.map((r) => (
                  <option key={r.provider}>{r.provider}</option>
                ))}
              </Select>
            </Field>
            <Field label={t("Billing mode")}>
              <Select value={mode} onChange={(e) => setMode(e.target.value as WebBilling["mode"])}>
                <option value="free">{t("Free")}</option>
                <option value="requests">{t("Per usable request")}</option>
              </Select>
            </Field>
            {mode === "requests" && (
              <Field label={t("Credits per request")}>
                <input
                  name="price"
                  required
                  inputMode="decimal"
                  defaultValue={initial?.mode === "requests" ? credits(initial.microcredits_per_request) : ""}
                />
              </Field>
            )}
            {item.routes.map((r) => (
              <div key={r.provider}>
                <label>
                  <input
                    type="checkbox"
                    name={"route." + r.provider}
                    defaultChecked={!item.settings.disabled_providers?.includes(r.provider)}
                  />{" "}
                  {r.provider} / {r.pool}
                </label>
                <Field label={t("Purchase price per request") + " · " + r.provider + " (" + r.currency + ")"}>
                  <input
                    name={"cost." + r.provider}
                    required
                    inputMode="decimal"
                    defaultValue={credits(item.settings.micros_per_request?.[r.provider] ?? r.micros_per_request)}
                  />
                </Field>
              </div>
            ))}
          </>
        )}
        <Field label={t("Change reason")}>
          <input name="reason" required minLength={4} maxLength={500} />
        </Field>
        {save.error && (
          <p className="error-text" role="alert">
            {save.error.message}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" onClick={close}>
            {t("Cancel")}
          </button>
          <button className="primary" disabled={save.isPending}>
            {t("Apply changes")}
          </button>
        </div>
      </form>
    </ManagementDialog>
  );
}
