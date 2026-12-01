import {
  Activity,
  ArrowDownToLine,
  ArrowRight,
  Bell,
  Code2,
  Layers3,
  ListChecks,
  Radio,
  Settings2,
  ShieldAlert,
} from "lucide-react";
import { Link } from "react-router";

function formatDate(value, includeTime = false) {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  const options = includeTime
    ? { dateStyle: "medium", timeStyle: "short" }
    : { dateStyle: "medium" };

  return new Intl.DateTimeFormat(undefined, options).format(date);
}

function SummaryMetric({ icon: Icon, label, value, detail }) {
  return (
    <article className="rounded-xl border border-border bg-surface-1 p-4 sm:p-5">
      <div className="flex items-center gap-2.5 text-slate-400">
        <Icon size={15} aria-hidden="true" />
        <h2 className="text-xs font-medium">{label}</h2>
      </div>
      <p className="mt-4 text-2xl font-semibold tracking-tight text-slate-100 tabular-nums">
        {new Intl.NumberFormat().format(value)}
      </p>
      <p className="mt-1 text-[11px] text-slate-500">{detail}</p>
    </article>
  );
}

function ConfigurationCard({ appId, icon: Icon, title, description, to, count, countDetail }) {
  return (
    <Link
      to={`/dashboard/${encodeURIComponent(appId)}/${to}`}
      className="group flex min-h-[86px] items-center gap-3 rounded-xl border border-border bg-surface-2/25 p-3.5 transition-colors hover:border-violet-300/25 hover:bg-surface-2/55 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 motion-reduce:transition-none"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-surface-2/65 text-slate-400 transition-colors group-hover:text-violet-200" aria-hidden="true">
        <Icon size={16} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-slate-200">{title}</span>
        <span className="mt-1 block truncate text-[11px] text-slate-500">{description}</span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block text-sm font-semibold tabular-nums text-slate-200">{count ?? "—"}</span>
        <span className="mt-1 block text-[10px] text-slate-500">{countDetail}</span>
      </span>
    </Link>
  );
}

function createActivityItems(recentEvents, recentNotifications, appId) {
  const eventItems = recentEvents.map((event) => ({
    id: `event-${event.id}`,
    title: event.eventType?.eventCode || "Event received",
    detail: "Event ingested",
    type: "Event",
    icon: Activity,
    timestamp: event.created_at,
    to: `/dashboard/${encodeURIComponent(appId)}/events/${encodeURIComponent(event.id)}`,
  }));

  const notificationItems = recentNotifications.map((notification) => ({
    id: `notification-${notification.id}`,
    title: `${notification.channelType || "Notification"} notification`,
    detail: notification.event?.eventType?.eventCode || notification.status || "Notification generated",
    type: notification.status || "Notification",
    icon: Bell,
    timestamp: notification.created_at,
    to: `/dashboard/${encodeURIComponent(appId)}/notifications/${encodeURIComponent(notification.id)}`,
  }));

  return [...eventItems, ...notificationItems]
    .filter((item) => item.timestamp && !Number.isNaN(new Date(item.timestamp).getTime()))
    .sort((left, right) => new Date(right.timestamp) - new Date(left.timestamp))
    .slice(0, 6);
}

function ActivityStatus({ status }) {
  const normalizedStatus = status.toUpperCase();
  const isSuccess = ["SENT", "SUCCESS", "DELIVERED"].includes(normalizedStatus);
  const isError = ["FAILED", "ERROR"].includes(normalizedStatus);
  const className = isSuccess
    ? "border-emerald-300/15 bg-emerald-300/[0.06] text-emerald-200"
    : isError
      ? "border-rose-300/15 bg-rose-300/[0.06] text-rose-200"
      : "border-border bg-surface-2/60 text-slate-400";

  return (
    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${className}`}>
      {status}
    </span>
  );
}

function RecentActivity({ appId, items, available }) {
  return (
    <section className="rounded-xl border border-border bg-surface-1 p-4 sm:p-5" aria-labelledby="recent-activity-title">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="recent-activity-title" className="text-sm font-semibold text-slate-100">Recent activity</h2>
          <p className="mt-1 text-xs text-slate-500">Latest events and generated notifications.</p>
        </div>
        <Link to={`/dashboard/${encodeURIComponent(appId)}/activity`} className="shrink-0 text-xs font-medium text-violet-200 transition hover:text-violet-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300">
          Activity / Logs
        </Link>
      </div>

      {items.length > 0 ? (
        <ul className="mt-4 divide-y divide-border/80">
          {items.map(({ id, title, detail, type, icon: Icon, timestamp, to }) => (
            <li key={id} className="py-3 first:pt-0 last:pb-0">
              <Link to={to} className="flex min-w-0 items-center gap-3 rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-border bg-surface-2/50 text-slate-400" aria-hidden="true">
                  <Icon size={14} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium text-slate-200">{title}</span>
                  <span className="mt-1 block truncate text-[11px] text-slate-500">{detail}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1.5">
                  <ActivityStatus status={type} />
                  <time dateTime={timestamp} className="text-[10px] text-slate-500">{formatDate(timestamp, true)}</time>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-5 rounded-lg border border-dashed border-border px-4 py-7 text-center">
          <p className="text-xs font-medium text-slate-300">
            {available ? "No recent activity" : "Recent activity is unavailable"}
          </p>
          <p className="mt-1 text-[11px] leading-5 text-slate-500">
            {available
              ? "New events and notifications will appear here."
              : "The activity services could not be reached right now."}
          </p>
        </div>
      )}
    </section>
  );
}

function NotificationFlow() {
  const steps = [
    { icon: ArrowDownToLine, title: "Event ingestion", detail: "Receive an application event." },
    { icon: Layers3, title: "Event processing", detail: "Match the event type and rules." },
    { icon: Radio, title: "Channel delivery", detail: "Generate configured notifications." },
    { icon: ShieldAlert, title: "Retry or DLQ", detail: "Retain delivery failures for review." },
  ];

  return (
    <section className="rounded-xl border border-border bg-surface-1 p-4 sm:p-5" aria-labelledby="notification-flow-title">
      <div>
        <h2 id="notification-flow-title" className="text-sm font-semibold text-slate-100">Notification flow</h2>
        <p className="mt-1 text-xs text-slate-500">A high-level view of how work moves through NotifyX.</p>
      </div>
      <ol className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {steps.map(({ icon: Icon, title, detail }, index) => (
          <li key={title} className="relative flex min-w-0 items-start gap-3 rounded-lg border border-border/80 bg-surface-2/25 p-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-border bg-surface-2/65 text-violet-200" aria-hidden="true">
              <Icon size={15} />
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-medium text-slate-200">{title}</span>
              <span className="mt-1 block text-[11px] leading-4 text-slate-500">{detail}</span>
            </span>
            {index < steps.length - 1 && (
              <ArrowRight className="absolute -right-[13px] top-1/2 z-10 hidden -translate-y-1/2 text-slate-600 xl:block" size={14} aria-hidden="true" />
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

function OverviewSkeleton() {
  return (
    <div className="space-y-5" role="status" aria-label="Loading application overview">
      <span className="sr-only">Loading application overview</span>
      <div className="h-24 animate-pulse rounded-xl border border-border bg-surface-1" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => <div key={index} className="h-28 animate-pulse rounded-xl border border-border bg-surface-1" />)}
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.1fr_.9fr]">
        <div className="h-72 animate-pulse rounded-xl border border-border bg-surface-1" />
        <div className="h-72 animate-pulse rounded-xl border border-border bg-surface-1" />
      </div>
    </div>
  );
}

export function ApplicationOverviewSkeleton() {
  return <OverviewSkeleton />;
}

export default function ApplicationOverviewPanel({ appId, application, overviewData }) {
  const { metrics, configuration, recentEvents, recentNotifications, activityAvailable } = overviewData;
  const isActive = application?.isActive !== false;
  const activityItems = createActivityItems(recentEvents, recentNotifications, appId);

  const availableMetrics = [
    metrics.eventTypes !== null && {
      label: "Event types",
      value: metrics.eventTypes,
      detail: "Configured for this application",
      icon: ListChecks,
    },
    metrics.enabledChannels !== null && {
      label: "Enabled channels",
      value: metrics.enabledChannels,
      detail: "Active event-channel configurations",
      icon: Radio,
    },
    metrics.totalEvents !== null && {
      label: "Total events",
      value: metrics.totalEvents,
      detail: "Events received by this application",
      icon: Activity,
    },
    metrics.totalNotifications !== null && {
      label: "Total notifications",
      value: metrics.totalNotifications,
      detail: "Notifications generated for this app",
      icon: Bell,
    },
  ].filter(Boolean);

  const apiKeyCount = configuration.apiKeys;
  const configurationCards = [
    {
      icon: Code2,
      title: "API keys",
      description: "Credentials for this application",
      to: "keys",
      count: apiKeyCount ? apiKeyCount.active : null,
      countDetail: apiKeyCount ? `active · ${apiKeyCount.total} total` : "count unavailable",
    },
    {
      icon: Layers3,
      title: "Entity groups",
      description: "Entity identity and routing setup",
      to: "entities",
      count: configuration.entityGroups,
      countDetail: configuration.entityGroups === null ? "count unavailable" : "configured",
    },
    {
      icon: ListChecks,
      title: "Event types",
      description: "Named events your app can send",
      to: "event-types",
      count: metrics.eventTypes,
      countDetail: metrics.eventTypes === null ? "count unavailable" : "configured",
    },
    {
      icon: Bell,
      title: "Templates",
      description: "Message content by event and channel",
      to: "templates",
      count: configuration.templates,
      countDetail: configuration.templates === null ? "count unavailable" : "saved",
    },
    {
      icon: Radio,
      title: "Delivery channels",
      description: "Enabled channel configurations",
      to: "channels",
      count: metrics.enabledChannels,
      countDetail: metrics.enabledChannels === null ? "count unavailable" : "enabled",
    },
  ];

  return (
    <div className="space-y-5">
      <header className="rounded-xl border border-border bg-surface-1 p-4 sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-border bg-surface-2 text-slate-300" aria-hidden="true">
              <Code2 size={18} />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="max-w-full truncate text-xl font-semibold tracking-tight text-slate-100 sm:text-2xl">{application?.appName || "Application"}</h1>
                <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium ${isActive ? "border-emerald-300/15 bg-emerald-300/[0.06] text-emerald-200" : "border-slate-400/15 bg-slate-400/[0.06] text-slate-400"}`}>
                  <span className={`size-1.5 rounded-full ${isActive ? "bg-emerald-300" : "bg-slate-500"}`} aria-hidden="true" />
                  {isActive ? "Active" : "Inactive"}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">Created {formatDate(application?.created_at)}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 sm:shrink-0">
            <Link to={`/dashboard/${encodeURIComponent(appId)}/keys`} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border bg-surface-2/55 px-3 text-xs font-medium text-slate-300 transition hover:border-violet-300/25 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 motion-reduce:transition-none">
              <Code2 size={14} aria-hidden="true" />API Keys
            </Link>
            <Link to={`/dashboard/${encodeURIComponent(appId)}/settings`} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border bg-surface-2/55 px-3 text-xs font-medium text-slate-300 transition hover:border-violet-300/25 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 motion-reduce:transition-none">
              <Settings2 size={14} aria-hidden="true" />Settings
            </Link>
          </div>
        </div>
      </header>

      {availableMetrics.length > 0 ? (
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Application metrics">
          {availableMetrics.map((metric) => <SummaryMetric key={metric.label} {...metric} />)}
        </section>
      ) : (
        <p className="rounded-xl border border-border bg-surface-1 px-4 py-3 text-xs text-slate-500">
          Application metrics are currently unavailable.
        </p>
      )}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(340px,.9fr)]">
        <section className="rounded-xl border border-border bg-surface-1 p-4 sm:p-5" aria-labelledby="configuration-title">
          <div className="mb-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.13em] text-violet-200/75">Workspace</p>
            <h2 id="configuration-title" className="mt-1 text-sm font-semibold text-slate-100">Application configuration</h2>
            <p className="mt-1 text-xs leading-5 text-slate-500">Manage the building blocks connected to this application.</p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {configurationCards.map((card) => <ConfigurationCard key={card.to} appId={appId} {...card} />)}
          </div>
        </section>

        <RecentActivity appId={appId} items={activityItems} available={activityAvailable} />
      </div>

      <NotificationFlow />
    </div>
  );
}
