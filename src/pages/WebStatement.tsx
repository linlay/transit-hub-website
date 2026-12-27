import { useRef, useState } from "react";
import { credits } from "../lib/enterprise";
import { useI18n } from "../lib/i18n";

const fields = [
  "model_microcredits",
  "gap_microcredits",
  "web_microcredits",
  "charged_microcredits",
  "adjustment_microcredits",
  "backfill_microcredits",
  "web_billable_requests",
] as const;
type Item = Record<(typeof fields)[number], string> & {
  owner_type: "personal" | "virtual_org" | "web";
  owner_id: string;
};
type Statement = {
  format: string;
  statement_id: string;
  from: string;
  to_exclusive: string;
  timezone: string;
  charged_microcredits: string;
  items: Item[];
};

const decimal = (s: unknown) => typeof s === "string" && /^(0|[1-9][0-9]{0,39})$/.test(s);
const date = (s: string) =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(s).toISOString().slice(0, 10) === s;

// Read an offline statement locally. Never send data or filenames to a server.
// The digest checks accidental changes, not the provenance of a local file.
async function readStatement(file: File): Promise<Statement> {
  if (file.size > 8 * 1024 * 1024) throw new Error();
  const data: Statement = JSON.parse(await file.text());
  if (
    data.format !== "transit-hub-credits-v1" ||
    !date(data.from) ||
    !date(data.to_exclusive) ||
    data.from >= data.to_exclusive ||
    typeof data.timezone !== "string" ||
    !data.timezone ||
    !Array.isArray(data.items) ||
    !decimal(data.charged_microcredits)
  )
    throw new Error();
  const owners = new Set<string>();
  let total = 0n;
  for (const row of data.items) {
    const key = JSON.stringify([row.owner_type, row.owner_id]);
    if (
      !["personal", "virtual_org", "web"].includes(row.owner_type) ||
      typeof row.owner_id !== "string" ||
      !row.owner_id.trim() ||
      owners.has(key)
    )
      throw new Error();
    owners.add(key);
    for (const field of fields) {
      const n = row[field];
      if (
        !decimal(n) &&
        !(field === "adjustment_microcredits" && typeof n === "string" && /^-[1-9][0-9]{0,39}$/.test(n))
      )
        throw new Error();
    }
    const charged = BigInt(row.model_microcredits) + BigInt(row.gap_microcredits) + BigInt(row.web_microcredits);
    if (charged !== BigInt(row.charged_microcredits)) throw new Error();
    total += charged;
  }
  if (total !== BigInt(data.charged_microcredits)) throw new Error();
  const { statement_id, ...payload } = data;
  const canonical = JSON.stringify(payload, (_, value) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : value,
  );
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical));
  if (Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("") !== statement_id)
    throw new Error();
  return data;
}

export function WebStatement() {
  const { t } = useI18n();
  const [report, setReport] = useState<Statement>();
  const [error, setError] = useState(false);
  const [page, setPage] = useState(0);
  const sequence = useRef(0);
  const secure = !!globalThis.crypto?.subtle;
  const size = 50;
  async function load(file?: File) {
    const id = ++sequence.current;
    setPage(0);
    setError(false);
    setReport(undefined);
    if (!file) return;
    try {
      const next = await readStatement(file);
      if (sequence.current === id) setReport(next);
    } catch {
      if (sequence.current === id) setError(true);
    }
  }
  const names = { personal: "Personal", virtual_org: "Virtual organization", web: "Web budget" };
  return (
    <>
      <p className="finance-note">
        {t("Open an offline statement locally. Files stay in this browser. No balances change.")}
      </p>
      {secure ? (
        <label>
          {t("Open Credits statement")}{" "}
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              void load(file);
            }}
          />
        </label>
      ) : (
        <p role="alert">{t("Open this page over HTTPS or localhost to verify statements.")}</p>
      )}
      {error && (
        <p className="error-text" role="alert">
          {t("Invalid statement, inconsistent totals or file larger than 8 MiB.")}
        </p>
      )}
      {report && (
        <>
          <p>
            {report.from} ≤ {t("Date")} &lt; {report.to_exclusive} · {report.timezone} ·{" "}
            <strong>{credits(report.charged_microcredits)} Credits</strong>
          </p>
          <p className="finance-note">
            {t("Totals include model usage, gaps and Web charges. Adjustments and backfills are shown separately.")}
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {[
                    "Budget",
                    "Model usage",
                    "Untracked usage",
                    "Web usage",
                    "Billable requests",
                    "Combined Credits",
                    "Report adjustment",
                    "Historical backfill",
                  ].map((s) => (
                    <th key={s}>{t(s)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {report.items.slice(page * size, (page + 1) * size).map((r) => (
                  <tr key={r.owner_type + ":" + r.owner_id}>
                    <td>
                      {r.owner_id}
                      <small>{t(names[r.owner_type])}</small>
                    </td>
                    <td>{credits(r.model_microcredits)}</td>
                    <td>{credits(r.gap_microcredits)}</td>
                    <td>{credits(r.web_microcredits)}</td>
                    <td>{r.web_billable_requests}</td>
                    <td>{credits(r.charged_microcredits)}</td>
                    <td>{credits(r.adjustment_microcredits)}</td>
                    <td>{credits(r.backfill_microcredits)}</td>
                  </tr>
                ))}
                {report.items.length === 0 && (
                  <tr>
                    <td colSpan={8}>{t("No records yet")}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {report.items.length > size && (
            <div className="table-actions">
              <button disabled={!page} onClick={() => setPage(page - 1)}>
                {t("Previous")}
              </button>
              {page + 1} / {Math.ceil(report.items.length / size)}
              <button disabled={(page + 1) * size >= report.items.length} onClick={() => setPage(page + 1)}>
                {t("Next")}
              </button>
            </div>
          )}
          <p style={{ overflowWrap: "anywhere" }}>SHA-256 · {report.statement_id}</p>
        </>
      )}
    </>
  );
}
