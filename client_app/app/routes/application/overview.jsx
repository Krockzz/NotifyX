import { useMemo } from "react";
import {
  data,
  redirect,
  useLoaderData,
  useNavigation,
  useOutletContext,
  useRevalidator,
  useSearchParams,
} from "react-router";
import { Activity, CircleAlert, RefreshCw } from "lucide-react";
import ActivityTrend from "../../components/application/overview/ActivityTrend.jsx";
import ChannelPerformance from "../../components/application/overview/ChannelPerformance.jsx";
import NotificationStatusDistribution from "../../components/application/overview/NotificationStatusDistribution.jsx";
import OverviewHeader from "../../components/application/overview/OverviewHeader.jsx";
import OverviewKpiGrid from "../../components/application/overview/OverviewKpiGrid.jsx";
import RecentActivity from "../../components/application/overview/RecentActivity.jsx";
import {
  DEFAULT_OVERVIEW_DATE_RANGE,
  getOverviewDateRange,
  getOverviewDateRangeParameters,
  OVERVIEW_DATE_RANGES,
} from "../../data/overviewDateRanges.js";
import { API_URI, fetchJson } from "./shared.js";

const RECENT_ACTIVITY_LIMIT = 8;
const OVERVIEW_METRICS = [
  {
    id: "total-events",
    label: "Total Events",
    valueField: "totalEvents",
    description: "Events received during the selected period.",
    icon: "events",
    tone: "violet",
  },
  {
    id: "notifications-created",
    label: "Notifications Created",
    valueField: "notificationsCreated",
    description: "Notifications created during the selected period.",
    icon: "notifications",
    tone: "cyan",
  },
  {
    id: "successful-deliveries",
    label: "Successful Deliveries",
    valueField: "successfulDeliveries",
    description: "Notifications with a successful delivery outcome in this period.",
    icon: "success",
    tone: "green",
  },
  {
    id: "failed-deliveries",
    label: "Failed Deliveries",
    valueField: "failedDeliveries",
    description: "Notifications with a failed delivery outcome in this period.",
    icon: "failure",
    tone: "rose",
  },
  {
    id: "pending-notifications",
    label: "Pending Notifications",
    valueField: "pendingNotifications",
    description: "Notifications currently pending or queued.",
    icon: "pending",
    tone: "cyan",
    snapshot: true,
  },
  {
    id: "dlq-notifications",
    label: "DLQ Notifications",
    valueField: "dlqNotifications",
    description: "Notifications currently in the dead letter queue.",
    icon: "dlq",
    tone: "amber",
    snapshot: true,
  },
];
const REQUIRED_CHANNEL_TYPES = ["EMAIL", "SMS", "PUSH", "WEBHOOK"];
const REQUIRED_NOTIFICATION_STATUSES = [
  "PENDING",
  "QUEUED",
  "PROCESSING",
  "SENT",
  "FAILED",
  "CANCELLED",
];

function getRequestedRange(searchParams) {
  const requestedRange = searchParams.get("range");
  return OVERVIEW_DATE_RANGES.some((range) => range.id === requestedRange)
    ? requestedRange
    : DEFAULT_OVERVIEW_DATE_RANGE;
}

function getAnalyticsError(response, payload) {
  if (!response.ok || payload?.success === false) {
    return payload?.message || `Could not load overview analytics (HTTP ${response.status}).`;
  }

  return "The overview analytics service returned an invalid response.";
}

function isValidOverviewResponse(analytics) {
  const periodMetrics = [
    "totalEvents",
    "notificationsCreated",
    "successfulDeliveries",
    "failedDeliveries",
  ];
  const snapshotMetrics = ["pendingNotifications", "dlqNotifications"];

  if (
    !analytics?.filters
    || !["hourly", "daily"].includes(analytics.filters.interval)
    || typeof analytics.filters.timezone !== "string"
    || !analytics.kpis
  ) {
    return false;
  }

  const hasValidPeriodMetrics = periodMetrics.every((field) => (
    Number.isFinite(analytics.kpis[field]?.current)
    && Number.isFinite(analytics.kpis[field]?.previous)
  ));
  if (!hasValidPeriodMetrics) return false;
  if (!snapshotMetrics.every((field) => Number.isFinite(analytics.kpis[field]?.current))) return false;
  if (!Array.isArray(analytics.activityTrend) || !Array.isArray(analytics.channelPerformance)) return false;
  if (!Array.isArray(analytics.notificationStatusDistribution)) return false;

  const channelTypes = new Set(analytics.channelPerformance.map((item) => item.channelType));
  const notificationStatuses = new Set(
    analytics.notificationStatusDistribution.map((item) => item.status),
  );

  return REQUIRED_CHANNEL_TYPES.every((channelType) => channelTypes.has(channelType))
    && REQUIRED_NOTIFICATION_STATUSES.every((status) => notificationStatuses.has(status))
    && analytics.activityTrend.every((item) => (
      typeof item.bucket === "string"
      && Number.isFinite(Date.parse(item.bucket))
      && Number.isFinite(item.events)
      && Number.isFinite(item.notificationsCreated)
      && Number.isFinite(item.successfulDeliveries)
    ))
    && analytics.channelPerformance.every((item) => (
      typeof item.channelType === "string"
      && Number.isFinite(item.totalNotifications)
      && Number.isFinite(item.successfulNotifications)
      && Number.isFinite(item.failedNotifications)
      && (item.successRate === null || Number.isFinite(item.successRate))
    ))
    && analytics.notificationStatusDistribution.every((item) => (
      typeof item.status === "string" && Number.isFinite(item.count)
    ));
}

async function fetchRouteData(url, request) {
  try {
    return { result: await fetchJson(url, request) };
  } catch (error) {
    if (request.signal.aborted) throw error;
    return { error: true };
  }
}

export async function loader({ request, params }) {
  const { appId } = params;
  const requestUrl = new URL(request.url);
  const rangeId = getRequestedRange(requestUrl.searchParams);

  if (!appId) {
    return data({
      rangeId,
      analytics: null,
      analyticsError: "An application ID is required to load overview analytics.",
      activities: [],
      activityError: "An application ID is required to load recent activity.",
    });
  }

  if (!API_URI) {
    return data({
      rangeId,
      analytics: null,
      analyticsError: "The overview analytics service is not configured.",
      activities: [],
      activityError: "The audit service is not configured.",
    });
  }

  const apiBaseUrl = API_URI.replace(/\/+$/, "");
  const encodedAppId = encodeURIComponent(appId);
  const rangeParameters = getOverviewDateRangeParameters(rangeId);
  const range = getOverviewDateRange(rangeId);
  const analyticsQuery = new URLSearchParams({
    from: rangeParameters.from,
    to: rangeParameters.to,
    timezone: rangeParameters.timezone,
    interval: range.aggregation,
  });
  const activityQuery = new URLSearchParams({ page: "1", limit: String(RECENT_ACTIVITY_LIMIT) });
  const requests = await Promise.all([
    fetchRouteData(
      `${apiBaseUrl}/api/v1/analytics/${encodedAppId}/overview?${analyticsQuery}`,
      request,
    ),
    fetchRouteData(
      `${apiBaseUrl}/api/v1/audit-logs/${encodedAppId}?${activityQuery}`,
      request,
    ),
  ]);

  const [analyticsRequest, activityRequest] = requests;
  const apiResults = [analyticsRequest.result, activityRequest.result].filter(Boolean);

  if (apiResults.some(({ response }) => [401, 403].includes(response.status))) {
    return redirect("/login");
  }

  const analyticsPayload = analyticsRequest.result?.payload?.data;
  const analyticsError = analyticsRequest.error
    ? "Unable to load overview analytics. Check your connection and try again."
    : !analyticsRequest.result?.response.ok
    || analyticsRequest.result.payload?.success === false
    || !isValidOverviewResponse(analyticsPayload)
    ? getAnalyticsError(analyticsRequest.result.response, analyticsRequest.result.payload)
    : "";

  const activityPayload = activityRequest.result?.payload;
  const hasValidActivities = Array.isArray(activityPayload?.data?.auditLogs);
  const activityError = activityRequest.error
    ? "Unable to load recent activity. Check your connection and try again."
    : !activityRequest.result?.response.ok || activityPayload?.success === false
      ? activityPayload?.message
        || `Could not load recent activity (HTTP ${activityRequest.result.response.status}).`
      : hasValidActivities
        ? ""
        : "The audit service returned an invalid activity response.";

  return data({
    rangeId,
    analytics: analyticsError ? null : analyticsPayload,
    analyticsError,
    activities: hasValidActivities ? activityPayload.data.auditLogs : [],
    activityPagination: activityPayload?.data?.pagination || null,
    activityError,
  });
}

export function HydrateFallback() {
  return (
    <div className="grid gap-4" aria-label="Loading application overview" aria-busy="true">
      <div className="h-24 animate-pulse rounded-xl border border-border bg-surface-1 motion-reduce:animate-none" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <div
            key={index}
            className="h-44 animate-pulse rounded-xl border border-border bg-surface-1 motion-reduce:animate-none"
          />
        ))}
      </div>
      <div className="h-80 animate-pulse rounded-xl border border-border bg-surface-1 motion-reduce:animate-none" />
    </div>
  );
}

function getOverviewMetrics(analytics, rangeLabel) {
  return {
    periodLabel: rangeLabel,
    items: OVERVIEW_METRICS.map((metric) => {
      const value = analytics.kpis[metric.valueField].current;
      const previous = metric.snapshot ? null : analytics.kpis[metric.valueField].previous;
      const difference = previous === null ? 0 : value - previous;
      const isFailureMetric = metric.id === "failed-deliveries";
      let sentiment = "neutral";

      if (difference !== 0 && isFailureMetric) {
        sentiment = difference > 0 ? "negative" : "positive";
      } else if (difference !== 0) {
        sentiment = difference > 0 ? "positive" : "negative";
      }
      const percentage = previous > 0 ? Math.round((difference / previous) * 100) : null;
      const comparisonLabel = previous === 0
        ? `${difference > 0 ? "+" : ""}${difference} vs previous period`
        : `${difference > 0 ? "+" : ""}${percentage}% vs previous period`;

      return {
        ...metric,
        value,
        snapshotLabel: "Current snapshot",
        comparison: previous === null ? null : {
          label: comparisonLabel,
          direction: difference < 0 ? "down" : "up",
          sentiment,
        },
      };
    }),
  };
}

function getActivityTrend(analytics, rangeLabel) {
  return {
    aggregation: analytics.filters.interval,
    periodLabel: rangeLabel,
    timezone: analytics.filters.timezone,
    data: analytics.activityTrend.map((item) => ({
      timestamp: new Date(item.bucket).getTime(),
      events: item.events,
      notificationsCreated: item.notificationsCreated,
      successfulDeliveries: item.successfulDeliveries,
    })),
  };
}

function AnalyticsErrorState({ message, onRetry, isRefreshing }) {
  return (
    <section className="rounded-xl border border-amber-300/15 bg-amber-300/[0.04] p-5" role="alert">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <CircleAlert size={18} className="mt-0.5 shrink-0 text-amber-300" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Overview analytics unavailable</h2>
            <p className="mt-1 text-sm leading-6 text-slate-400">{message}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onRetry}
          disabled={isRefreshing}
          className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-border px-3 text-xs font-medium text-slate-300 transition hover:bg-surface-2 disabled:cursor-wait disabled:opacity-60 motion-reduce:transition-none"
        >
          <RefreshCw size={14} className={isRefreshing ? "animate-spin" : ""} aria-hidden="true" />
          Retry
        </button>
      </div>
    </section>
  );
}

export default function ApplicationOverviewRoute() {
  const { application, appId } = useOutletContext();
  const {
    rangeId: loadedRangeId,
    analytics,
    analyticsError,
    activities,
    activityPagination,
    activityError,
  } = useLoaderData();
  const revalidator = useRevalidator();
  const navigation = useNavigation();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedRange = getRequestedRange(searchParams);
  const range = getOverviewDateRange(loadedRangeId);
  const rangeLabel = range.label;
  const selectedDataRange = useMemo(
    () => (analytics ? getOverviewMetrics(analytics, rangeLabel) : null),
    [analytics, rangeLabel],
  );
  const activityTrend = useMemo(
    () => (analytics ? getActivityTrend(analytics, rangeLabel) : null),
    [analytics, rangeLabel],
  );
  const isRangeLoading = navigation.state === "loading";

  function updateDateRange(nextRangeId) {
    setSearchParams((currentParams) => {
      const nextParams = new URLSearchParams(currentParams);

      if (nextRangeId === DEFAULT_OVERVIEW_DATE_RANGE) {
        nextParams.delete("range");
      } else {
        nextParams.set("range", nextRangeId);
      }

      return nextParams;
    });
  }

  return (
    <div className="application-detail-enter">
      <OverviewHeader
        application={application}
        isLiveData={Boolean(analytics)}
        selectedRange={selectedRange || loadedRangeId}
        onRangeChange={updateDateRange}
        isRangeLoading={isRangeLoading}
        onRefresh={() => revalidator.revalidate()}
        isRefreshing={revalidator.state === "loading"}
      />

      {analyticsError ? (
        <AnalyticsErrorState
          message={analyticsError}
          onRetry={() => revalidator.revalidate()}
          isRefreshing={revalidator.state === "loading"}
        />
      ) : (
        <>
          <OverviewKpiGrid metrics={selectedDataRange} />
          <ActivityTrend trend={activityTrend} />
          <div className="mt-5">
            <ChannelPerformance channels={analytics.channelPerformance} />
          </div>
          <div className="mt-5">
            <NotificationStatusDistribution statuses={analytics.notificationStatusDistribution} />
          </div>
        </>
      )}

      <div className="mt-5">
        <RecentActivity
          appId={appId}
          activities={activities}
          totalActivities={activityPagination?.totalAuditLogs}
          error={activityError}
          isRefreshing={revalidator.state === "loading"}
          onRetry={() => revalidator.revalidate()}
        />
      </div>
    </div>
  );
}
