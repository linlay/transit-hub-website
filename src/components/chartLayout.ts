import { useSyncExternalStore } from "react";

const mobileQuery = "(max-width: 760px)";
const axisStyle = { axisLine: false, tickLine: false };
const mobileAxisStyle = { ...axisStyle, tick: { fontSize: 12 }, tickSize: 0, tickMargin: 5 };

const desktopLayout = {
  mobile: false,
  margin: undefined,
  xAxis: axisStyle,
  yAxis: { ...axisStyle, width: undefined },
  percentAxisWidth: undefined,
};

const mobileLayout = {
  mobile: true,
  margin: { top: 8, right: 2, bottom: 5, left: 2 },
  xAxis: {
    ...mobileAxisStyle,
    height: 24,
    minTickGap: 8,
    interval: "preserveStartEnd" as const,
    tickFormatter: (bucket: string) => bucket.replace(/^\d{4}-(\d{2}-\d{2})T(\d{2})$/, "$1 $2:00"),
  },
  yAxis: { ...mobileAxisStyle, width: 48 },
  percentAxisWidth: 38,
};

function subscribe(onChange: () => void) {
  const query = window.matchMedia(mobileQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function isMobile() {
  return window.matchMedia(mobileQuery).matches;
}

export function useChartLayout() {
  return useSyncExternalStore(subscribe, isMobile) ? mobileLayout : desktopLayout;
}
