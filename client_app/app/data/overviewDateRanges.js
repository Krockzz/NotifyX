export const OVERVIEW_DATE_RANGES = [
  {
    id: "24h",
    label: "Last 24 hours",
    aggregation: "hourly",
    bucketCount: 24,
    comparisonPeriodLabel: "previous 24-hour period",
  },
  {
    id: "7d",
    label: "Last 7 days",
    aggregation: "daily",
    bucketCount: 7,
    comparisonPeriodLabel: "previous 7-day period",
  },
  {
    id: "30d",
    label: "Last 30 days",
    aggregation: "daily",
    bucketCount: 30,
    comparisonPeriodLabel: "previous 30-day period",
  },
  {
    id: "90d",
    label: "Last 90 days",
    aggregation: "daily",
    bucketCount: 90,
    comparisonPeriodLabel: "previous 90-day period",
  },
];

export const DEFAULT_OVERVIEW_DATE_RANGE = "30d";

export function getOverviewDateRange(rangeId) {
  return OVERVIEW_DATE_RANGES.find((range) => range.id === rangeId)
    || OVERVIEW_DATE_RANGES.find((range) => range.id === DEFAULT_OVERVIEW_DATE_RANGE);
}

export function getOverviewDateRangeParameters(rangeId, endDate = new Date()) {
  const range = getOverviewDateRange(rangeId);
  const duration = range.aggregation === "hourly"
    ? 60 * 60 * 1000
    : 24 * 60 * 60 * 1000;
  const from = new Date(endDate.getTime() - range.bucketCount * duration);

  return {
    from: from.toISOString(),
    to: endDate.toISOString(),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  };
}
