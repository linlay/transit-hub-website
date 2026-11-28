import { useSearchParams } from "react-router-dom";
import { useCallback } from "react";
import { useI18n } from "../lib/i18n";
import { ManagementDialog } from "../components/ManagementDialog";
import { ProviderConfiguration } from "./Enterprise";
import { Providers } from "./Providers";

export function Channels() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const configuration = params.get("tab") === "configuration";
  const onConfigure = useCallback(() => setParams({ tab: "configuration" }), [setParams]);
  return <section className="page enterprise-page channels-page">
    <Providers onConfigure={onConfigure} />
    {configuration && <ManagementDialog title={t("Channel configuration")} onClose={() => setParams({})}>
      <ProviderConfiguration />
    </ManagementDialog>}
  </section>;
}
