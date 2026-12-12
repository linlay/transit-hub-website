import { useId } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { api } from "../lib/api";
import { dateTime } from "../lib/format";
import { useI18n } from "../lib/i18n";
import type { ProviderSnapshot } from "../lib/types";

type Props = {
  provider: string;
  pool: string;
  account: string;
  enabled: boolean;
  reason?: string;
  failureCount?: number;
  nextCheck?: string;
};

export function ProviderAccountStatusControl({ provider, pool, account, enabled, reason, failureCount = 0, nextCheck }: Props) {
  const { t } = useI18n();
  const client = useQueryClient();
  const descriptionId = useId();
  const update = useMutation({
    mutationFn: (value: boolean) => api.setProviderAccountEnabled(provider, pool, account, value),
    onSuccess: async (result) => {
      client.setQueryData<ProviderSnapshot>(["providers"], (current) => current && ({
        ...current,
        providers: current.providers.map((item) => item.name !== provider ? item : {
          ...item,
          pools: item.pools.map((entry) => entry.name !== pool ? entry : {
            ...entry,
            accounts: entry.accounts.map((entryAccount) => entryAccount.name !== account ? entryAccount : {
              ...entryAccount,
              enabled: result.enabled,
              disabled_reason: result.enabled ? undefined : "manual",
              next_recovery_check_at: undefined,
              failure_count: 0,
            }),
          }),
        }),
      }));
      await client.invalidateQueries({ queryKey: ["providers"] });
    },
  });
  const detail = enabled
    ? failureCount > 0 ? t("Account failures: {count}/3", { count: failureCount }) : ""
    : reason === "billing_error" ? t("Auto-disabled: billing issue (3 failures)")
      : reason === "authentication_error" ? t("Auto-disabled: invalid credentials (3 failures)")
        : t("Manually disabled");

  return (
    <div className="provider-account-status">
      <div className="provider-account-status-main">
        <button
          type="button"
          role="switch"
          className="provider-account-switch"
          aria-checked={enabled}
          aria-busy={update.isPending}
          aria-label={`${t("Account availability")}: ${provider} / ${pool} / ${account}`}
          aria-describedby={detail ? descriptionId : undefined}
          title={t(enabled ? "Disable account" : "Enable account")}
          disabled={update.isPending}
          onClick={() => update.mutate(!enabled)}
        >
          <span className="provider-account-track">
            <span className="provider-account-thumb">{update.isPending ? <Loader2 size={8} className="spin" aria-hidden /> : null}</span>
          </span>
        </button>
      </div>
      {detail ? <small id={descriptionId} className="provider-account-status-detail">{detail}</small> : null}
      {!enabled && nextCheck && reason !== "manual" ? <>
        <small className="provider-account-status-detail">{t("Next check {time}. A successful probe re-enables this account.", { time: dateTime(nextCheck) })}</small>
        <button type="button" disabled={update.isPending} onClick={() => update.mutate(false)}>{t("Keep disabled")}</button>
      </> : null}
      {update.isError ? <small role="alert" className="error-text">{update.error.message}</small> : null}
    </div>
  );
}
