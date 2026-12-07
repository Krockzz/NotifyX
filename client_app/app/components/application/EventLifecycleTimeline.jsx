import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  Archive,
  Bell,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { Link, useNavigate } from "react-router";
import { API_URI } from "../../routes/application/shared.js";

const AUDIT_PAGE_BATCH_SIZE = 3;

const STATUS_STYLES = {
  SUCCESS: "border-emerald-300/20 bg-emerald-300/[0.07] text-emerald-200",
  FAILED: "border-rose-300/20 bg-rose-300/[0.07] text-rose-200",
  PROCESSING: "border-sky-300/20 bg-sky-300/[0.07] text-sky-200",
  QUEUED: "border-violet-300/20 bg-violet-300/[0.07] text-violet-200",
};

const ACTION_LABELS = {
  EVENT_RECEIVED: "Event received",
  NOTIFICATION_CREATED: "Notification created",
  CHANNEL_VALIDATION: "Channel validation failed",
  DELIVERY_ATTEMPT_STARTED: "Delivery attempt started",
  DELIVERY_ATTEMPT_SUCCEEDED: "Delivery attempt succeeded",
  DELIVERY_ATTEMPT_FAILED: "Delivery attempt failed",
  RETRY_SCHEDULED: "Retry scheduled",
  DELIVERY_DLQ: "Moved to dead letter queue",
  DLQ_REPLAY: "Dead letter replay queued",
};

function formatDateTime(value) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return "Timestamp unavailable";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "medium" }).format(date);
}

function formatCount(value) {
  return new Intl.NumberFormat().format(Number(value) || 0);
}

function getExplanation(auditLog, channelType) {
  const channelName = channelType ? `${channelType} ` : "";

  switch (auditLog.action) {
    case "EVENT_RECEIVED":
      return "NotifyX stored this event for processing.";
    case "NOTIFICATION_CREATED":
      return `${channelType || "A channel"} notification was created from this event.`;
    case "CHANNEL_VALIDATION":
      return `${channelType || "A configured channel"} could not resolve a recipient, so no notification was created for it.`;
    case "DELIVERY_ATTEMPT_STARTED":
      return `A ${channelName}delivery attempt started. See the notification for its numbered attempt history.`;
    case "DELIVERY_ATTEMPT_SUCCEEDED":
      return `A ${channelName}delivery attempt succeeded.`;
    case "DELIVERY_ATTEMPT_FAILED":
      return `A ${channelName}delivery attempt failed. This does not by itself mean the notification has permanently failed.`;
    case "RETRY_SCHEDULED":
      return "NotifyX queued a later delivery attempt.";
    case "DELIVERY_DLQ":
      return "The notification was moved to the dead letter queue after its delivery failure policy.";
    case "DLQ_REPLAY":
      return "A replay was initiated and queued. This is not a delivery success.";
    default:
      return "A lifecycle audit record was written.";
  }
}

function AuditStatus({ status }) {
  const normalizedStatus = typeof status === "string" ? status.toUpperCase() : "UNKNOWN";
  const className = STATUS_STYLES[normalizedStatus] || "border-border bg-surface-2 text-slate-400";

  return (
    <span className={`inline-flex rounded-full border px-2 py-1 text-[10px] font-semibold tracking-wide ${className}`}>
      {normalizedStatus}
    </span>
  );
}

function getTimelineIcon(action) {
  if (action === "DELIVERY_DLQ" || action === "DLQ_REPLAY") return Archive;
  if (action === "DELIVERY_ATTEMPT_SUCCEEDED") return CheckCircle2;
  if (action === "DELIVERY_ATTEMPT_FAILED" || action === "CHANNEL_VALIDATION") return AlertCircle;
  if (action === "RETRY_SCHEDULED") return RotateCcw;
  if (action === "DELIVERY_ATTEMPT_STARTED") return Clock3;
  if (action === "NOTIFICATION_CREATED") return Bell;
  return Activity;
}

function getAuditDetailsUrl(appId, auditId) {
  const query = new URLSearchParams({ search: auditId, auditLogId: auditId });
  return `/dashboard/${encodeURIComponent(appId)}/activity?${query.toString()}`;
}

function TimelineEntry({ appId, auditLog, isLast, hasTimestampTie }) {
  const notificationId = auditLog.notificationId || "";
  const channelType = auditLog.notification?.channelType || "";
  const sourceLabel = notificationId
    ? `${channelType || "Notification"} notification`
    : "Event-level activity";
  const Icon = getTimelineIcon(auditLog.action);
  const notificationUrl = notificationId
    ? `/dashboard/${encodeURIComponent(appId)}/notifications/${encodeURIComponent(notificationId)}`
    : "";

  return (
    <li className="relative flex gap-3 sm:gap-4">
      {!isLast && <span className="absolute bottom-[-18px] left-[17px] top-10 w-px bg-border sm:left-[19px]" aria-hidden="true" />}
      <span className="relative z-10 grid size-9 shrink-0 place-items-center rounded-full border border-violet-300/20 bg-violet-300/[0.06] text-violet-200" aria-hidden="true">
        <Icon size={15} strokeWidth={1.8} />
      </span>
      <article className={`min-w-0 flex-1 rounded-xl border bg-surface-1 p-4 sm:p-5 ${auditLog.status === "FAILED" ? "border-rose-300/20" : "border-border"}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-100">{ACTION_LABELS[auditLog.action] || auditLog.action || "Audit activity"}</p>
            <p className="mt-1 text-xs text-slate-400">{sourceLabel}</p>
          </div>
          <AuditStatus status={auditLog.status} />
        </div>
        <p className="mt-3 text-xs leading-5 text-slate-300">{getExplanation(auditLog, channelType)}</p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border/80 pt-3">
          <time dateTime={auditLog.created_at || undefined} className="text-xs text-slate-400">{formatDateTime(auditLog.created_at)}</time>
          {notificationId && (
            <Link to={notificationUrl} className="max-w-full truncate font-mono text-[11px] text-violet-200 transition hover:text-violet-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300">
              Notification {notificationId}
            </Link>
          )}
          <Link to={getAuditDetailsUrl(appId, auditLog.id)} className="ml-auto text-xs font-medium text-slate-400 transition hover:text-violet-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300">
            Audit details
          </Link>
        </div>
        {hasTimestampTie && (
          <p className="mt-2 text-[11px] text-slate-600">Another transition has the same recorded timestamp; their relative order is unknown.</p>
        )}
      </article>
    </li>
  );
}

function TimelineSkeleton() {
  return (
    <ol className="space-y-5" role="status" aria-label="Loading event lifecycle">
      <span className="sr-only">Loading event lifecycle history</span>
      {Array.from({ length: 3 }, (_, index) => (
        <li key={index} className="flex gap-4">
          <span className="size-9 shrink-0 animate-pulse rounded-full bg-surface-2" />
          <span className="h-32 flex-1 animate-pulse rounded-xl bg-surface-2" />
        </li>
      ))}
    </ol>
  );
}

export default function EventLifecycleTimeline({
  appId,
  eventId,
  auditLogs,
  pagination,
  error,
  isLoading = false,
  onRetry,
}) {
  const navigate = useNavigate();
  const [loadedLogs, setLoadedLogs] = useState(auditLogs);
  const [loadedPages, setLoadedPages] = useState(pagination.loadedPages);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [retrying, setRetrying] = useState(false);
  const hasMorePages = loadedPages < pagination.totalPages;
  const hasUnresolvedAuditError = Boolean(error) && hasMorePages;

  useEffect(() => {
    setLoadedLogs(auditLogs);
    setLoadedPages(pagination.loadedPages);
    setLoadError("");
  }, [auditLogs, eventId, pagination.loadedPages]);

  const orderedLogs = useMemo(() => {
    const uniqueLogs = new Map();
    for (const auditLog of loadedLogs) uniqueLogs.set(auditLog.id, auditLog);

    return [...uniqueLogs.values()].sort((first, second) => {
      const firstTime = new Date(first.created_at).getTime();
      const secondTime = new Date(second.created_at).getTime();
      if (firstTime !== secondTime) return firstTime - secondTime;
      const actionOrder = String(first.action || "").localeCompare(String(second.action || ""));
      return actionOrder || String(first.id || "").localeCompare(String(second.id || ""));
    });
  }, [loadedLogs]);

  const timestampCounts = useMemo(() => {
    const counts = new Map();
    for (const auditLog of orderedLogs) {
      const time = new Date(auditLog.created_at).getTime();
      if (Number.isNaN(time)) continue;
      counts.set(time, (counts.get(time) || 0) + 1);
    }
    return counts;
  }, [orderedLogs]);

  async function loadOlderHistory() {
    if (loadingMore || !hasMorePages || !API_URI) return;
    setLoadingMore(true);
    setLoadError("");
    const newlyLoadedLogs = [];
    let mostRecentlyLoadedPage = loadedPages;

    try {
      const finalPage = Math.min(pagination.totalPages, loadedPages + AUDIT_PAGE_BATCH_SIZE);
      for (let page = loadedPages + 1; page <= finalPage; page += 1) {
        const query = new URLSearchParams({
          page: String(page),
          limit: String(pagination.limit),
          eventId,
        });
        const response = await fetch(`${API_URI.replace(/\/+$/, "")}/api/v1/audit-logs/${encodeURIComponent(appId)}?${query}`, {
          method: "GET",
          headers: { Accept: "application/json" },
          credentials: "include",
        });
        const payload = await response.json().catch(() => null);

        if ([401, 403].includes(response.status)) {
          navigate("/login");
          return;
        }
        if (!response.ok || payload?.success === false || !Array.isArray(payload?.data?.auditLogs)) {
          throw new Error(payload?.message || `Could not load audit history page ${page}.`);
        }

        newlyLoadedLogs.push(...payload.data.auditLogs);
        mostRecentlyLoadedPage = page;
      }

      setLoadedLogs((currentLogs) => [...currentLogs, ...newlyLoadedLogs]);
      setLoadedPages(mostRecentlyLoadedPage);
    } catch (requestError) {
      setLoadError(requestError instanceof Error ? requestError.message : "Could not load older audit history.");
    } finally {
      setLoadingMore(false);
    }
  }

  async function retryInitialHistory() {
    setRetrying(true);
    await onRetry?.();
    setRetrying(false);
  }

  if (isLoading) {
    return (
      <section className="space-y-4" aria-labelledby="event-lifecycle-title">
        <header>
          <h2 id="event-lifecycle-title" className="text-base font-semibold text-slate-100">Event lifecycle</h2>
          <p className="mt-1 text-xs text-slate-500">Audit transitions recorded for this event and its notifications.</p>
        </header>
        <TimelineSkeleton />
      </section>
    );
  }

  return (
    <section className="space-y-4" aria-labelledby="event-lifecycle-title">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="event-lifecycle-title" className="text-base font-semibold text-slate-100">Event lifecycle</h2>
          <p className="mt-1 text-xs text-slate-500">Recorded transitions across this event and its channel-specific notifications.</p>
        </div>
        <span className="rounded-full border border-border bg-surface-1 px-2.5 py-1 text-[11px] tabular-nums text-slate-400">
          {formatCount(loadedLogs.length)} loaded{pagination.totalAuditLogs ? ` · ${formatCount(pagination.totalAuditLogs)} total` : ""}
        </span>
      </header>

      <div className="rounded-lg border border-amber-300/15 bg-amber-300/[0.035] px-3.5 py-3 text-xs leading-5 text-amber-100/75">
        Audit coverage may be partial for events created before lifecycle logging was enabled. Missing records are not inferred from current statuses.
      </div>

      {error && orderedLogs.length === 0 ? (
        <div className="rounded-xl border border-rose-300/15 bg-surface-1 p-5" role="alert">
          <p className="text-sm font-medium text-rose-200">Lifecycle history unavailable</p>
          <p className="mt-1 text-xs leading-5 text-slate-400">{error}</p>
          <button type="button" onClick={retryInitialHistory} disabled={retrying} className="mt-3 inline-flex min-h-9 items-center gap-2 rounded-lg border border-border px-3 text-xs font-medium text-slate-300 transition hover:bg-surface-2 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 motion-reduce:transition-none">
            <RefreshCw size={13} className={retrying ? "animate-spin" : ""} aria-hidden="true" /> Try again
          </button>
        </div>
      ) : orderedLogs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface-1/70 px-5 py-8 text-center">
          <span className="mx-auto grid size-10 place-items-center rounded-xl border border-border bg-surface-2 text-slate-400" aria-hidden="true"><Activity size={17} /></span>
          <h3 className="mt-3 text-sm font-medium text-slate-200">No audit history recorded</h3>
          <p className="mt-1.5 text-xs leading-5 text-slate-500">No lifecycle audit entries were returned for this event. This does not establish that no processing occurred.</p>
          {error && <p className="mt-2 text-xs text-rose-200" role="alert">{error}</p>}
        </div>
      ) : (
        <>
          {hasMorePages && (
            <div className="flex flex-col gap-3 rounded-lg border border-sky-300/15 bg-sky-300/[0.035] px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs leading-5 text-sky-100/75">
                Showing {formatCount(loadedLogs.length)} of {formatCount(pagination.totalAuditLogs)} records; older pages have not loaded yet.
              </p>
              <button type="button" onClick={loadOlderHistory} disabled={loadingMore} className="inline-flex min-h-9 shrink-0 items-center justify-center gap-2 rounded-lg border border-sky-300/20 px-3 text-xs font-medium text-sky-100 transition hover:bg-sky-300/[0.08] disabled:cursor-wait disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 motion-reduce:transition-none">
                {loadingMore ? <LoaderCircle size={13} className="animate-spin" aria-hidden="true" /> : <RefreshCw size={13} aria-hidden="true" />}
                {loadingMore ? "Loading older history..." : "Load older history"}
              </button>
            </div>
          )}

          {loadError && (
            <div className="flex flex-col gap-2 rounded-lg border border-rose-300/15 bg-rose-300/[0.035] px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between" role="alert">
              <p className="text-xs text-rose-200">{loadError}</p>
              <button type="button" onClick={loadOlderHistory} disabled={loadingMore} className="min-h-8 shrink-0 rounded-md border border-border px-2.5 text-xs text-slate-300 hover:bg-surface-2 disabled:opacity-50">Retry</button>
            </div>
          )}

          {hasUnresolvedAuditError && orderedLogs.length > 0 && <p className="text-xs text-amber-200/80" role="status">Some audit pages could not be loaded: {error}</p>}

          <ol className="space-y-5" aria-label="Event lifecycle audit entries in chronological order">
            {orderedLogs.map((auditLog, index) => {
              const timestamp = new Date(auditLog.created_at).getTime();
              return (
                <TimelineEntry
                  key={auditLog.id}
                  appId={appId}
                  auditLog={auditLog}
                  isLast={index === orderedLogs.length - 1}
                  hasTimestampTie={!Number.isNaN(timestamp) && timestampCounts.get(timestamp) > 1}
                />
              );
            })}
          </ol>

          {!hasMorePages && !hasUnresolvedAuditError && (
            <p className="text-center text-[11px] text-slate-600">All pages currently reported by the audit API are loaded. Historical audit coverage may still be incomplete.</p>
          )}
        </>
      )}
    </section>
  );
}
