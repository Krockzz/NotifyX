import { Activity, ArrowUpRight, CircleAlert, RefreshCw } from "lucide-react";
import { Link } from "react-router";

const actionLabels = {
  EVENT_RECEIVED: "Event received",
  NOTIFICATION_CREATED: "Notification created",
  DELIVERY_ATTEMPT_STARTED: "Delivery attempt started",
  DELIVERY_ATTEMPT_SUCCEEDED: "Delivery attempt succeeded",
  DELIVERY_ATTEMPT_FAILED: "Delivery attempt failed",
  RETRY_SCHEDULED: "Retry scheduled",
  DELIVERY_DLQ: "Moved to dead letter queue",
  DLQ_REPLAY: "Dead letter replayed",
  CHANNEL_VALIDATION: "Channel validation",
};

const statusStyles = {
  SUCCESS: "border-emerald-300/15 bg-emerald-300/[0.06] text-emerald-300",
  FAILED: "border-rose-300/15 bg-rose-300/[0.06] text-rose-300",
  PROCESSING: "border-violet-300/15 bg-violet-300/[0.06] text-violet-200",
  QUEUED: "border-sky-300/15 bg-sky-300/[0.06] text-sky-200",
  PENDING: "border-amber-300/15 bg-amber-300/[0.06] text-amber-200",
};

function formatAction(action) {
  return actionLabels[action] || String(action || "Activity").replaceAll("_", " ");
}

function formatTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { relative: "—", exact: "Timestamp unavailable" };

  const elapsedSeconds = (date.getTime() - Date.now()) / 1000;
  const units = [
    [60, "second"],
    [60, "minute"],
    [24, "hour"],
    [7, "day"],
    [4.35, "week"],
    [12, "month"],
    [Number.POSITIVE_INFINITY, "year"],
  ];
  let remaining = elapsedSeconds;
  let unit = "second";

  for (const [limit, currentUnit] of units) {
    unit = currentUnit;
    if (Math.abs(remaining) < limit) break;
    remaining /= limit;
  }

  return {
    relative: new Intl.RelativeTimeFormat(undefined, { numeric: "auto" }).format(Math.round(remaining), unit),
    exact: date.toLocaleString(),
  };
}

function StatusBadge({ status }) {
  const normalizedStatus = String(status || "UNKNOWN").toUpperCase();
  const styles = statusStyles[normalizedStatus] || "border-border bg-surface-2/55 text-slate-400";

  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-1 text-[10px] font-medium ${styles}`}>
      {normalizedStatus}
    </span>
  );
}

function ActivityReferences({ activity, appId }) {
  const eventCode = activity.event?.eventType?.eventCode;
  const eventId = activity.eventId || activity.event?.id;
  const notificationId = activity.notificationId || activity.notification?.id;

  if (!eventId && !notificationId) {
    return <span className="text-xs text-slate-500">Application activity</span>;
  }

  return (
    <div className="flex min-w-0 flex-col items-start gap-1">
      {eventId && (
        <Link
          to={`/dashboard/${encodeURIComponent(appId)}/events/${encodeURIComponent(eventId)}`}
          title={eventId}
          className="max-w-full truncate text-xs text-slate-300 transition hover:text-violet-200
            focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300"
        >
          {eventCode || `Event ${eventId.slice(0, 8)}…`}
        </Link>
      )}
      {notificationId && (
        <Link
          to={`/dashboard/${encodeURIComponent(appId)}/notifications/${encodeURIComponent(notificationId)}`}
          title={notificationId}
          className="max-w-full truncate font-mono text-[10px] text-slate-500 transition hover:text-violet-200
            focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300"
        >
          {notificationId.slice(0, 8)}…
        </Link>
      )}
    </div>
  );
}

function ActivityRow({ activity, appId }) {
  const occurredAt = formatTime(activity.created_at);

  return (
    <tr className="border-t border-border/70">
      <td className="px-4 py-3.5 text-xs font-medium text-slate-200">{formatAction(activity.action)}</td>
      <td className="max-w-[210px] px-4 py-3.5"><ActivityReferences activity={activity} appId={appId} /></td>
      <td className="px-4 py-3.5 text-xs text-slate-400">{activity.notification?.channelType || "—"}</td>
      <td className="px-4 py-3.5"><StatusBadge status={activity.status} /></td>
      <td className="px-4 py-3.5 text-xs text-slate-400" title={occurredAt.exact}>{occurredAt.relative}</td>
    </tr>
  );
}

function ActivityCard({ activity, appId }) {
  const occurredAt = formatTime(activity.created_at);

  return (
    <article className="rounded-lg border border-border/80 bg-surface-2/25 p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-xs font-medium text-slate-200">{formatAction(activity.action)}</h3>
          <p className="mt-1 text-[10px] text-slate-500" title={occurredAt.exact}>{occurredAt.relative}</p>
        </div>
        <StatusBadge status={activity.status} />
      </div>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-1 text-[10px] uppercase tracking-wide text-slate-500">Related record</p>
          <ActivityReferences activity={activity} appId={appId} />
        </div>
        <span className="text-[10px] text-slate-400">{activity.notification?.channelType || "No channel"}</span>
      </div>
    </article>
  );
}

export default function RecentActivity({
  appId,
  activities,
  totalActivities,
  error,
  isRefreshing,
  onRetry,
}) {
  return (
    <section
      className="rounded-xl border border-border bg-surface-1 p-4 sm:p-5"
      aria-labelledby="recent-activity-title"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Activity size={16} className="text-teal-300" aria-hidden="true" />
            <h2 id="recent-activity-title" className="text-sm font-semibold text-slate-100">Recent Activity</h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Latest audit records
            {Number.isFinite(totalActivities)
              ? ` · ${new Intl.NumberFormat().format(totalActivities)} total`
              : ""}
          </p>
        </div>
        <Link
          to={`/dashboard/${encodeURIComponent(appId)}/activity`}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs
            font-medium text-slate-300 transition hover:border-violet-300/25 hover:bg-surface-2
            hover:text-violet-200 focus-visible:outline focus-visible:outline-2
            focus-visible:outline-violet-300 motion-reduce:transition-none"
        >
          View all <ArrowUpRight size={13} aria-hidden="true" />
        </Link>
      </div>

      {error ? (
        <div className="flex flex-col items-start gap-3 rounded-lg border border-rose-300/15 bg-rose-300/[0.04] p-4
          sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <CircleAlert size={16} className="mt-0.5 shrink-0 text-rose-300" aria-hidden="true" />
            <div>
              <p className="text-xs font-medium text-slate-200">Recent activity could not be loaded</p>
              <p className="mt-1 text-xs leading-5 text-slate-400">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetry}
            disabled={isRefreshing}
            className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border px-3 text-xs
              font-medium text-slate-300 transition hover:bg-surface-2 disabled:cursor-wait
              disabled:opacity-60 motion-reduce:transition-none"
          >
            <RefreshCw size={13} className={isRefreshing ? "animate-spin" : ""} aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : activities.length === 0 ? (
        <div className="grid min-h-36 place-items-center rounded-lg border border-dashed border-border
          bg-surface-2/20 px-4 text-center">
          <div>
            <p className="text-sm font-medium text-slate-300">No activity recorded yet</p>
            <p className="mt-1 text-xs text-slate-500">New event and delivery audit records will appear here.</p>
          </div>
        </div>
      ) : (
        <>
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[700px] text-left">
              <thead>
                <tr className="text-[10px] uppercase tracking-wide text-slate-500">
                  <th scope="col" className="px-4 pb-2 font-medium">Activity</th>
                  <th scope="col" className="px-4 pb-2 font-medium">Event / notification</th>
                  <th scope="col" className="px-4 pb-2 font-medium">Channel</th>
                  <th scope="col" className="px-4 pb-2 font-medium">Status</th>
                  <th scope="col" className="px-4 pb-2 font-medium">Time</th>
                </tr>
              </thead>
              <tbody>
                {activities.map((activity) => (
                  <ActivityRow key={activity.id} activity={activity} appId={appId} />
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid gap-2 sm:hidden">
            {activities.map((activity) => (
              <ActivityCard key={activity.id} activity={activity} appId={appId} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
