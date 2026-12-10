import { memo } from "react";
import { useI18n } from "../lib/i18n";
import type { ModelTrafficBucket, TrafficBucket, TrafficBucketName } from "../lib/types";
import { Select } from "./ThemedControls";
import { TrafficChart } from "./TrafficChart";
import { CREDITS_AXIS_WIDTH, UsageChart } from "./UsageChart";

type Props = {
  items?: TrafficBucket[];
  successfulTraffic: ModelTrafficBucket[];
  bucket: TrafficBucketName;
  onBucketChange: (bucket: TrafficBucketName) => void;
};

export default memo(function DashboardCharts({ items, successfulTraffic, bucket, onBucketChange }: Props) {
  const { t } = useI18n();
  if (!items) return null;

  return (
    <>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>{t("Recent traffic")}</h2>
            <span>{t("Successful requests by model and tokens by {bucket}", { bucket: t(bucket) })}</span>
          </div>
          <div className="panel-actions">
            <Select value={bucket} onChange={(event) => onBucketChange(event.target.value as TrafficBucketName)}>
              <option value="hour">{t("Hourly")}</option>
              <option value="day">{t("Daily")}</option>
              <option value="month">{t("Monthly")}</option>
            </Select>
          </div>
        </div>
        <TrafficChart items={successfulTraffic} animate={false} rightAxisWidth={CREDITS_AXIS_WIDTH} />
      </section>

      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>{t("Activity and spend")}</h2>
            <span>{t("Active API keys and total Credits by {bucket}", { bucket: t(bucket) })}</span>
          </div>
        </div>
        <UsageChart items={items} animate={false} metric="credits" />
      </section>
    </>
  );
});
