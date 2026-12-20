import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { SlidersHorizontal } from "lucide-react";
import { api, APIError } from "../lib/api";
import { creditAmount, decimalToMicro, integer } from "../lib/format";
import { useI18n } from "../lib/i18n";
import type { APIKey, BatchKeyPolicyInput, BatchKeyPolicyResult, BatchRateLimit } from "../lib/types";
import { IconButton } from "./IconButton";
import { ModalDialog } from "./ModalDialog";
import { ModelWhitelistInput, publicModelsFromProviders } from "./ModelWhitelistInput";
import { QueryFeedback } from "./QueryFeedback";
import { RATE_LIMIT_WINDOWS } from "./RateLimitEditor";
import { Select } from "./ThemedControls";

const METRICS = [
  { key: "quota_microcredits", label: "Credits" },
  { key: "request_quota", label: "Requests" },
  { key: "token_quota", label: "Tokens" },
] as const;

type KeyTargets = ReadonlyMap<string, APIKey>;

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const shortIdentifier = (value: string) => value.length > 20 ? value.slice(0, 10) + "…" + value.slice(-5) : value;

function targetLabel(key: Pick<APIKey, "id" | "name" | "source" | "issuer_name" | "employee_identity"> & { key_prefix?: string }, t: ReturnType<typeof useI18n>["t"]) {
  const name = key.name.trim();
  const issuer = key.issuer_name?.trim();
  const subject = key.employee_identity?.subject;
  const named = name && name !== key.id && name !== key.key_prefix && name !== subject && !uuid.test(name);
  const fallback = { employee: "Authenticated user", access_token: "User-device binding", jwt: "JWT-issued key", admin: "API key" };
  const label = named ? name : issuer && !uuid.test(issuer) ? issuer : t(fallback[key.source]);
  const identifier = subject || key.key_prefix || (!named && name) || key.id;
  const detail = [issuer && !uuid.test(issuer) && issuer !== label ? issuer : "", shortIdentifier(identifier)].filter(Boolean).join(" · ");
  return { label, detail, identifier };
}

export function BatchKeyPolicyAction({ selectedKeys }: { selectedKeys: KeyTargets }) {
  const { t } = useI18n();
  const [targets, setTargets] = useState<KeyTargets | null>(null);
  return <>
    <IconButton label={t("Batch settings")} disabled={!selectedKeys.size} onClick={() => setTargets(selectedKeys)}>
      <SlidersHorizontal size={16} />
    </IconButton>
    {targets ? <BatchKeyPolicyDialog targets={targets} onClose={() => setTargets(null)} /> : null}
  </>;
}

function BatchKeyPolicyDialog({ targets, onClose }: { targets: KeyTargets; onClose: () => void }) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [operation, setOperation] = useState<"models" | "rate_limits">("models");
  const [selectedModelCount, setSelectedModelCount] = useState(0);
  const [enabledLimits, setEnabledLimits] = useState<Set<string>>(() => new Set());
  const [preview, setPreview] = useState<{ input: BatchKeyPolicyInput; result: BatchKeyPolicyResult }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const providers = useQuery({ queryKey: ["providers"], queryFn: api.providers, enabled: operation === "models" && !preview });

  function changeOperation(value: typeof operation) {
    if (value === operation) return;
    setOperation(value);
    setSelectedModelCount(0);
    setEnabledLimits(new Set());
    setError("");
  }

  async function run(input: BatchKeyPolicyInput) {
    setBusy(true);
    setError("");
    try {
      const result = await api.batchKeyPolicy(input);
      setPreview({ input, result });
      if (result.applied) {
        for (const key of ["employee-keys", "api-keys", "api-key", "api-key-usage"]) {
          void queryClient.invalidateQueries({ queryKey: [key] });
        }
      }
    } catch (failure) {
      if (failure instanceof APIError && failure.status === 409) {
        setPreview(undefined);
        setError(t("Settings changed since the preview. Preview again to continue."));
      } else {
        setError(failure instanceof Error ? failure.message : t("Unable to load data."));
      }
    } finally {
      setBusy(false);
    }
  }

  function requestPreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const ids = [...targets.keys()];
    if (!ids.length || busy) return;
    if (operation === "models") {
      const models = form.getAll("allowed_models").map(String);
      if (!models.length) {
        setError(t("Select at least one model."));
        return;
      }
      void run({ ids, models: { mode: form.get("model_mode") === "replace" ? "replace" : "append", models } });
    }
    if (operation === "rate_limits" && enabledLimits.size) {
      const rate_limits: BatchRateLimit[] = [];
      try {
        for (const { value: window } of RATE_LIMIT_WINDOWS) {
          const patch: BatchRateLimit = { window };
          for (const metric of METRICS) {
            const field = window + "_" + metric.key;
            if (!enabledLimits.has(field)) continue;
            const text = String(form.get(field) ?? "").trim();
            if (!text) throw new Error();
            if (metric.key === "quota_microcredits") {
              patch[metric.key] = decimalToMicro(text);
            } else {
              const parsed = Number(text);
              if (!/^\d+$/.test(text) || !Number.isSafeInteger(parsed)) throw new Error();
              patch[metric.key] = parsed;
            }
          }
          if (Object.keys(patch).length > 1) rate_limits.push(patch);
        }
      } catch {
        setError(t("Enter a valid amount for every selected limit. Use 0 for unlimited."));
        return;
      }
      void run({ ids, rate_limits });
    }
  }

  return <ModalDialog title="Batch settings" onClose={onClose} busy={busy}>
    <form className="dialog-form batch-key-policy" onSubmit={requestPreview} hidden={!!preview}>
      <details>
        <summary>{t("Selected {count}", { count: targets.size })}</summary>
        <ul className="batch-policy-targets">
          {[...targets.values()].map(key => {
            const { label, detail, identifier } = targetLabel(key, t);
            return <li key={key.id} className="batch-policy-target"><strong>{label}</strong><small title={identifier}>{detail}</small></li>;
          })}
        </ul>
      </details>
      <fieldset disabled={busy} className="batch-policy-section">
        <legend>{t("Setting to update")}</legend>
        <div className="batch-policy-toolbar">
          <label className="mini-check"><input type="radio" name="batch_operation" checked={operation === "models"} onChange={() => changeOperation("models")} />{t("Update model permissions")}</label>
          <label className="mini-check"><input type="radio" name="batch_operation" checked={operation === "rate_limits"} onChange={() => changeOperation("rate_limits")} />{t("Periodic limits")}</label>
        </div>
        {operation === "models" ? <>
          <Select aria-label={t("Model operation")} name="model_mode">
            <option value="append">{t("Append to existing models")}</option>
            <option value="replace">{t("Replace the model list")}</option>
          </Select>
          <QueryFeedback query={providers} />
          <ModelWhitelistInput models={publicModelsFromProviders(providers.data)} onSelectionCountChange={setSelectedModelCount} />
        </> : <>
          <p className="muted-cell">{t("Enable only the limits to change. Use 0 for unlimited.")}</p>
          {RATE_LIMIT_WINDOWS.map(({ value, label }) => <fieldset key={value} className="batch-policy-window">
            <legend>{t(label)}</legend>
            <div className="batch-policy-metrics">
              {METRICS.map((metric) => {
                const field = value + "_" + metric.key;
                const name = t(label) + " · " + t(metric.label);
                const enabled = enabledLimits.has(field);
                return <div key={field}>
                  <label className="mini-check"><input type="checkbox" checked={enabled} aria-label={t("Change {name}", { name })} onChange={(event) => {
                    const next = new Set(enabledLimits);
                    if (event.target.checked) next.add(field);
                    else next.delete(field);
                    setEnabledLimits(next);
                  }} />{t(metric.label)}</label>
                  <input aria-label={name} name={field} disabled={!enabled} required={enabled} type="text" inputMode={metric.key === "quota_microcredits" ? "decimal" : "numeric"} />
                </div>;
              })}
            </div>
          </fieldset>)}
        </>}
      </fieldset>
      {error && !preview ? <p role="alert" className="error">{error}</p> : null}
      <div className="dialog-actions">
        <button type="submit" className="primary" disabled={busy || !targets.size || (operation === "models" ? !selectedModelCount : !enabledLimits.size)}>{t("Preview changes")}</button>
      </div>
    </form>
    {preview ? <div className="dialog-form batch-key-policy">
      <BatchPolicyReview result={preview.result} targets={targets} />
      {error ? <p role="alert" className="error">{error}</p> : null}
      <div className="dialog-actions">
        {preview.result.applied ? <button type="button" className="primary" onClick={onClose}>{t("Done")}</button> : <>
          <button type="button" disabled={busy} onClick={() => { setPreview(undefined); setError(""); }}>{t("Back to editing")}</button>
          <button type="button" className="primary" disabled={busy || !preview.result.updated} onClick={() => void run({ ...preview.input, expected_preview: preview.result.preview })}>{t("Confirm and apply")}</button>
        </>}
      </div>
    </div> : null}
  </ModalDialog>;
}

function BatchPolicyReview({ result, targets }: { result: BatchKeyPolicyResult; targets: KeyTargets }) {
  const { t } = useI18n();
  const summary = useRef<HTMLHeadingElement>(null);
  useEffect(() => { summary.current?.focus(); }, [result]);
  return <>
    <h3 ref={summary} tabIndex={-1}>{t(result.applied ? "Updated {count} records" : "{count} records will change", { count: result.updated })} · {t("{count} already match", { count: result.items.length - result.updated })}</h3>
    {result.potentially_limited?.length ? <p role="status" className="batch-policy-warning">{t("{count} records are already at or above a new limit.", { count: result.potentially_limited.length })}</p> : null}
    {result.window_usage_unavailable ? <p className="batch-policy-warning">{t("Current window usage is unavailable for some records.")}</p> : null}
    {result.items.map((item) => {
      const target = targets.get(item.id);
      const { label, detail } = targetLabel({ ...target, id: item.id, name: item.name, source: item.source }, t);
      return <section key={item.id} className="batch-policy-diff">
        <strong>{label}</strong> <small>{detail}</small>
        {result.potentially_limited?.includes(item.id) ? <small className="batch-policy-warning">{t("New limit reached")}</small> : null}
        {item.models ? <p>{item.models.before?.join(", ") || t("No models allowed")} → {item.models.after.join(", ")}</p> : null}
        {item.rate_limits?.flatMap(({ before, after }) => METRICS.flatMap(({ key, label }) => {
          if (before[key] === after[key]) return [];
          const window = RATE_LIMIT_WINDOWS.find(({ value }) => value === after.window);
          const format = (value: number) => value ? (key === "quota_microcredits" ? creditAmount(value) : integer(value)) : t("Unlimited");
          return <p key={after.window + key}>{t(window?.label ?? after.window)} · {t(label)} · {format(before[key])} → {format(after[key])}</p>;
        }))}
        {!item.models && !item.rate_limits?.length ? <p className="muted-cell">{t("Already matches")}</p> : null}
      </section>;
    })}
  </>;
}
