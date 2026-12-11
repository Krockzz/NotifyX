import {
  AlertCircle,
  Archive,
  ArrowLeft,
  Bell,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  Mail,
  MessageSquare,
  Play,
  Radio,
  RefreshCw,
  Webhook,
  XCircle,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import DeadLetterAuditHistory from "./DeadLetterAuditHistory.jsx";
import { API_URI } from "../../routes/application/shared.js";

const deadLetterStatusStyles = {
  PENDING: "border-amber-300/20 bg-amber-300/[0.07] text-amber-200",
  REPLAYED: "border-violet-300/20 bg-violet-300/[0.07] text-violet-200",
  RESOLVED: "border-border bg-surface-2/60 text-slate-400",
};

const notificationStatusStyles = {
  SENT: "border-emerald-300/20 bg-emerald-300/[0.07] text-emerald-200",
  SUCCESS: "border-emerald-300/20 bg-emerald-300/[0.07] text-emerald-200",
  DELIVERED: "border-emerald-300/20 bg-emerald-300/[0.07] text-emerald-200",
  FAILED: "border-rose-300/20 bg-rose-300/[0.07] text-rose-200",
  PROCESSING: "border-sky-300/20 bg-sky-300/[0.07] text-sky-200",
  QUEUED: "border-violet-300/20 bg-violet-300/[0.07] text-violet-200",
  PENDING: "border-amber-300/20 bg-amber-300/[0.07] text-amber-200",
  CANCELLED: "border-border bg-surface-2/60 text-slate-400",
};

const attemptStatusStyles = {
  SUCCESS: {
    badge: "border-emerald-300/20 bg-emerald-300/[0.07] text-emerald-200",
    marker: "border-emerald-300/30 bg-emerald-300/[0.08] text-emerald-200",
    icon: CheckCircle2,
  },
  FAILED: {
    badge: "border-rose-300/20 bg-rose-300/[0.07] text-rose-200",
    marker: "border-rose-300/30 bg-rose-300/[0.08] text-rose-200",
    icon: XCircle,
  },
  PROCESSING: {
    badge: "border-sky-300/20 bg-sky-300/[0.07] text-sky-200",
    marker: "border-sky-300/30 bg-sky-300/[0.08] text-sky-200",
    icon: RefreshCw,
  },
  PENDING: {
    badge: "border-amber-300/20 bg-amber-300/[0.07] text-amber-200",
    marker: "border-amber-300/30 bg-amber-300/[0.08] text-amber-200",
    icon: Clock3,
  },
};

const channelIcons = {
  EMAIL: Mail,
  SMS: MessageSquare,
  PUSH: Bell,
  WEBHOOK: Webhook,
};

function formatDateTime(value) {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function StatusBadge({ status, styles = deadLetterStatusStyles }) {
  const normalizedStatus = typeof status === "string" ? status.toUpperCase() : "UNKNOWN";
  const className = styles[normalizedStatus]?.badge || styles[normalizedStatus]
    || "border-border bg-surface-2/60 text-slate-300";

  return (
    <span className={`inline-flex min-h-6 items-center rounded-full border px-2.5 py-1 text-[10px] font-semibold ${className}`}>
      {status || "Unknown"}
    </span>
  );
}

function DetailField({ label, value, technical = false }) {
  if (value === null || value === undefined || value === "") return null;

  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className={`mt-1.5 break-words text-sm text-slate-100 ${technical ? "font-mono text-xs" : ""}`}>
        {value}
      </dd>
    </div>
  );
}

function SectionCard({ title, description, action, children, labelledBy }) {
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-surface-1 shadow-sm shadow-black/10" aria-labelledby={labelledBy}>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5">
        <div>
          <h2 id={labelledBy} className="text-sm font-semibold text-slate-100">{title}</h2>
          {description && <p className="mt-1 text-xs text-slate-500">{description}</p>}
        </div>
        {action}
      </header>
      <div className="space-y-5 p-4 sm:p-5">{children}</div>
    </section>
  );
}

function DeadLetterOverview({ deadLetter }) {
  const fields = [
    { label: "Channel", value: deadLetter.channelType },
    { label: "Attempts before DLQ", value: deadLetter.attemptCount },
    { label: "Created", value: formatDateTime(deadLetter.created_at) },
  ];

  if (deadLetter.status === "REPLAYED") {
    fields.push({
      label: "Replay initiated at",
      value: deadLetter.resolved_at ? formatDateTime(deadLetter.resolved_at) : null,
    });
  }

  const statusDescription = deadLetter.status === "PENDING"
    ? "Awaiting replay or resolution."
    : deadLetter.status === "REPLAYED"
      ? "Replay was accepted and queued; this does not indicate delivery success."
      : "";

  return (
    <SectionCard title="Dead letter overview" description="Failure information recorded for this queue entry." labelledBy="dead-letter-overview-title">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-violet-300/20 bg-violet-300/[0.07] text-violet-200" aria-hidden="true">
            <Archive size={18} />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Dead Letter ID</p>
            <h1 className="mt-1 break-all font-mono text-sm font-semibold text-slate-100 sm:text-base">{deadLetter.id}</h1>
          </div>
        </div>
        <StatusBadge status={deadLetter.status} />
      </div>

      {statusDescription && <p className="text-xs leading-5 text-slate-400">{statusDescription}</p>}

      <dl className="grid gap-x-5 gap-y-4 border-t border-border pt-4 sm:grid-cols-2 xl:grid-cols-4">
        {fields.map((field) => <DetailField key={field.label} {...field} />)}
      </dl>

      <div className="rounded-lg border border-rose-300/15 bg-rose-300/[0.04] p-3.5">
        <p className="text-[11px] font-medium uppercase tracking-wide text-rose-200/80">Failure reason</p>
        <p className="mt-1.5 break-words text-sm font-medium text-slate-100">{deadLetter.reason || "No reason was recorded."}</p>
        {deadLetter.lastError && (
          <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-5 text-slate-400">{deadLetter.lastError}</p>
        )}
      </div>
    </SectionCard>
  );
}

function RelatedNotification({ appId, notification }) {
  if (!notification) return null;

  const channelType = notification.channelType || "Unknown channel";
  const ChannelIcon = channelIcons[channelType.toUpperCase()] || Radio;
  const notificationUrl = `/dashboard/${encodeURIComponent(appId)}/notifications/${encodeURIComponent(notification.id)}`;
  const fields = [
    { label: "Recipient", value: notification.recipientTarget, technical: true },
    { label: "Created", value: formatDateTime(notification.created_at) },
    { label: "Scheduled", value: notification.scheduledAt ? formatDateTime(notification.scheduledAt) : null },
    { label: "Last updated", value: formatDateTime(notification.updated_at) },
  ];

  return (
    <SectionCard
      title="Related notification"
      description="Notification associated with this dead letter."
      labelledBy="related-notification-title"
      action={(
        <Link to={notificationUrl} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium text-slate-300 transition-colors hover:bg-surface-2 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 motion-reduce:transition-none">
          View notification
        </Link>
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-teal-300/20 bg-teal-300/[0.06] text-teal-200" aria-hidden="true">
            <ChannelIcon size={16} />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{channelType} notification</p>
            <p className="mt-1 break-all font-mono text-xs font-medium text-slate-200">{notification.id}</p>
          </div>
        </div>
        <StatusBadge status={notification.status} styles={notificationStatusStyles} />
      </div>

      {notification.subject && (
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Subject</p>
          <p className="mt-1.5 break-words text-sm text-slate-100">{notification.subject}</p>
        </div>
      )}

      <dl className="grid gap-x-5 gap-y-4 border-t border-border pt-4 sm:grid-cols-2 xl:grid-cols-4">
        {fields.map((field) => <DetailField key={field.label} {...field} />)}
      </dl>
    </SectionCard>
  );
}

function RelatedEvent({ appId, event, eventId }) {
  if (!event) {
    return (
      <SectionCard title="Related event" description="Event record linked from this dead letter." labelledBy="related-event-title">
        {eventId && (
          <dl>
            <DetailField label="Event ID" value={eventId} technical />
          </dl>
        )}
        <p className="text-xs text-slate-500">The event details were not included in the service response.</p>
      </SectionCard>
    );
  }

  const eventUrl = `/dashboard/${encodeURIComponent(appId)}/events/${encodeURIComponent(event.id)}`;
  const payloadText = JSON.stringify(event.payload === undefined ? null : event.payload, null, 2) ?? "null";

  return (
    <SectionCard
      title="Related event"
      description="Original event that produced this notification."
      labelledBy="related-event-title"
      action={(
        <Link to={eventUrl} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium text-slate-300 transition-colors hover:bg-surface-2 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 motion-reduce:transition-none">
          View event
        </Link>
      )}
    >
      <dl className="grid gap-x-5 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">
        <DetailField label="Event code" value={event.eventType?.eventCode} />
        <DetailField label="Event ID" value={event.id} technical />
        <DetailField label="Routing key" value={event.routingKey} technical />
        <DetailField label="Created" value={formatDateTime(event.created_at)} />
      </dl>
      <div className="overflow-hidden rounded-lg border border-border">
        <div className="border-b border-border bg-surface-2/50 px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Original payload · JSON</div>
        <div className="max-h-[min(48vh,440px)] overflow-auto bg-bg-base/55 p-3 sm:p-4">
          <pre tabIndex={0} aria-label="Formatted event payload JSON" className="min-w-max whitespace-pre font-mono text-xs leading-5 text-slate-300 outline-none focus-visible:ring-2 focus-visible:ring-violet-300">
            {payloadText}
          </pre>
        </div>
      </div>
    </SectionCard>
  );
}

function AttemptField({ label, value }) {
  if (value === null || value === undefined || value === "") return null;

  return (
    <div className="min-w-0">
      <dt className="text-[10px] font-medium uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 break-words text-xs leading-5 text-slate-300">{value}</dd>
    </div>
  );
}

function DeliveryAttemptCard({ attempt, isLast }) {
  const status = typeof attempt.status === "string" ? attempt.status.toUpperCase() : "UNKNOWN";
  const statusStyle = attemptStatusStyles[status];
  const AttemptIcon = statusStyle?.icon || AlertCircle;
  const markerStyle = statusStyle?.marker || "border-border bg-surface-2 text-slate-400";

  return (
    <li id={`delivery-attempt-${attempt.attemptNumber}`} className="relative flex gap-3 sm:gap-4">
      {!isLast && <span className="absolute bottom-[-18px] left-[17px] top-10 w-px bg-border sm:left-[19px]" aria-hidden="true" />}
      <span className={`relative z-10 grid size-9 shrink-0 place-items-center rounded-full border ${markerStyle}`} aria-hidden="true">
        <AttemptIcon size={15} />
      </span>
      <article className={`min-w-0 flex-1 rounded-xl border bg-surface-1 p-4 sm:p-5 ${status === "FAILED" ? "border-rose-300/20" : "border-border"}`}>
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">Attempt {attempt.attemptNumber ?? "—"}</h3>
            <p className="mt-1 text-xs text-slate-400">{attempt.provider || "Provider unavailable"}</p>
          </div>
          <StatusBadge status={attempt.status} styles={attemptStatusStyles} />
        </header>
        <dl className="mt-4 grid gap-x-5 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
          <AttemptField label="Created" value={formatDateTime(attempt.created_at)} />
          <AttemptField label="Error reason" value={attempt.errorReason} />
          <AttemptField label="Next retry" value={attempt.nextRetryAt ? formatDateTime(attempt.nextRetryAt) : null} />
        </dl>
      </article>
    </li>
  );
}

function DeliveryAttempts({ attempts = [] }) {
  const orderedAttempts = [...attempts].sort((first, second) => (
    Number(first.attemptNumber || 0) - Number(second.attemptNumber || 0)
  ));

  return (
    <section className="space-y-3" aria-labelledby="delivery-attempts-title">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="delivery-attempts-title" className="text-base font-semibold text-slate-100">Delivery attempt history</h2>
          <p className="mt-1 text-xs text-slate-500">Provider results associated with this notification.</p>
        </div>
        <span className="rounded-full border border-border bg-surface-1 px-2.5 py-1 text-[11px] tabular-nums text-slate-400">
          {attempts.length} {attempts.length === 1 ? "attempt" : "attempts"}
        </span>
      </header>

      {orderedAttempts.length > 0 ? (
        <ol className="space-y-5" aria-label="Delivery attempts in attempt-number order">
          {orderedAttempts.map((attempt, index) => (
            <DeliveryAttemptCard
              key={attempt.id || `${attempt.attemptNumber}-${index}`}
              attempt={attempt}
              isLast={index === orderedAttempts.length - 1}
            />
          ))}
        </ol>
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-surface-1/70 px-5 py-8 text-center">
          <span className="mx-auto grid size-10 place-items-center rounded-xl border border-border bg-surface-2 text-slate-400" aria-hidden="true">
            <Clock3 size={17} />
          </span>
          <h3 className="mt-3 text-sm font-medium text-slate-200">No delivery attempts found</h3>
          <p className="mt-1.5 text-xs leading-5 text-slate-500">There is no attempt history available for this notification.</p>
        </div>
      )}
    </section>
  );
}

function DeadLetterErrorState({ appId, error, notFound, isRetrying, onRetry }) {
  const deadLettersUrl = `/dashboard/${encodeURIComponent(appId)}/dlq`;

  return (
    <main className="grid min-h-[55vh] place-items-center px-4 text-center">
      <div className="max-w-md">
        <span className="mx-auto grid size-11 place-items-center rounded-xl border border-rose-300/15 bg-rose-300/[0.06] text-rose-200" aria-hidden="true">
          <AlertCircle size={19} />
        </span>
        <h1 className="mt-4 text-lg font-semibold text-slate-100">
          {notFound ? "Dead letter not found" : "Dead letter details unavailable"}
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-400">
          {error || "This dead letter could not be loaded."}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link to={deadLettersUrl} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-4 text-sm text-slate-200 transition hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 motion-reduce:transition-none">
            <ArrowLeft size={15} aria-hidden="true" />Back to DLQ
          </Link>
          {!notFound && (
            <button type="button" onClick={onRetry} disabled={isRetrying} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-violet-600 px-4 text-sm font-medium text-white transition hover:bg-violet-500 disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 motion-reduce:transition-none">
              <RefreshCw size={14} className={isRetrying ? "animate-spin motion-reduce:animate-none" : ""} aria-hidden="true" />
              {isRetrying ? "Retrying..." : "Try again"}
            </button>
          )}
        </div>
      </div>
    </main>
  );
}

export default function DeadLetterDetailsPanel({ appId, application, deadLetter, auditHistory, error, notFound, isRetrying, onRetry }) {
  const [isReplayDialogOpen, setIsReplayDialogOpen] = useState(false);
  const [isReplaying, setIsReplaying] = useState(false);
  const [replayError, setReplayError] = useState("");
  const [replayNotice, setReplayNotice] = useState("");
  const dialogRef = useRef(null);
  const replayLockRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isReplayDialogOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isReplayDialogOpen && dialog.open) {
      dialog.close();
    }
  }, [isReplayDialogOpen]);

  function closeReplayDialog() {
    if (replayLockRef.current) return;
    setIsReplayDialogOpen(false);
    setReplayError("");
  }

  async function confirmReplay() {
    if (!appId || !deadLetter?.id || deadLetter.status !== "PENDING" || replayLockRef.current) return;

    replayLockRef.current = true;
    setIsReplaying(true);
    setReplayError("");

    try {
      if (!API_URI) {
        throw new Error("The application service is not configured.");
      }

      const replayUrl = `${API_URI.replace(/\/+$/, "")}/api/v1/DLQ/application/${encodeURIComponent(appId)}/${encodeURIComponent(deadLetter.id)}/replay`;
      const response = await fetch(replayUrl, {
        method: "POST",
        credentials: "include",
        headers: { Accept: "application/json" },
      });
      const payload = await response.json().catch(() => null);

      if (!response.ok || payload?.success === false) {
        const requestError = new Error(payload?.message || `Replay failed (HTTP ${response.status}).`);
        requestError.status = response.status;
        throw requestError;
      }

      setIsReplayDialogOpen(false);
      setReplayNotice("Replay queued successfully. The latest DLQ and notification status is being loaded.");
      onRetry();
    } catch (requestError) {
      if (requestError.status === 409) {
        setIsReplayDialogOpen(false);
        setReplayNotice("This dead letter was updated elsewhere. Its latest status is being loaded.");
        onRetry();
      } else {
        setReplayError(requestError instanceof Error ? requestError.message : "Could not replay this notification. Try again.");
      }
    } finally {
      replayLockRef.current = false;
      setIsReplaying(false);
    }
  }

  if (!deadLetter) {
    return (
      <DeadLetterErrorState
        appId={appId}
        error={error}
        notFound={notFound}
        isRetrying={isRetrying}
        onRetry={onRetry}
      />
    );
  }

  const notification = deadLetter.notification;
  const event = notification?.event;
  const deadLettersUrl = `/dashboard/${encodeURIComponent(appId)}/dlq`;
  const canReplay = deadLetter.status === "PENDING";

  return (
    <section className="min-w-0 space-y-5" aria-labelledby="dead-letter-page-title">
      <header className="flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link to={deadLettersUrl} className="inline-flex min-h-8 items-center gap-1.5 rounded-md text-xs font-medium text-slate-400 transition hover:text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 motion-reduce:transition-none">
            <ArrowLeft size={14} aria-hidden="true" />Back to Dead Letter Queue
          </Link>
          <p className="mt-3 flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.12em] text-violet-200/80">
            <Archive size={14} aria-hidden="true" />Application observability
          </p>
          <h1 id="dead-letter-page-title" className="mt-1 text-2xl font-semibold tracking-tight text-slate-100 sm:text-[28px]">Dead Letter Details</h1>
          <p className="mt-1 text-sm text-slate-400">{application?.appName || "Application"}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setReplayError("");
            setIsReplayDialogOpen(true);
          }}
          disabled={!canReplay || isReplaying}
          className="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-lg bg-violet-600 px-4 text-sm font-medium text-white transition-colors hover:bg-violet-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none sm:self-end"
          aria-describedby="replay-eligibility"
        >
          <Play size={15} aria-hidden="true" />
          Replay notification
        </button>
      </header>

      <p id="replay-eligibility" className="sr-only">
        {canReplay ? "This pending dead letter can be replayed." : `Replay is unavailable because this dead letter is ${deadLetter.status?.toLowerCase() || "not pending"}.`}
      </p>

      {replayNotice && (
        <div role="status" aria-live="polite" className="rounded-lg border border-emerald-300/20 bg-emerald-300/[0.06] px-4 py-3 text-sm text-emerald-200">
          {replayNotice}
        </div>
      )}

      <DeadLetterOverview deadLetter={deadLetter} />
      <RelatedNotification appId={appId} notification={notification} />
      <RelatedEvent appId={appId} event={event} eventId={deadLetter.eventId} />
      <DeadLetterAuditHistory
        history={auditHistory || { events: [], totalRecords: 0, loadedRecords: 0, error: "", warning: "" }}
        attempts={notification?.deliveryAttempts}
        isRetrying={isRetrying}
        onRetry={onRetry}
      />
      <DeliveryAttempts attempts={notification?.deliveryAttempts} />

      <dialog
        ref={dialogRef}
        onClose={() => setIsReplayDialogOpen(false)}
        onCancel={(event) => {
          if (isReplaying) event.preventDefault();
        }}
        aria-labelledby="replay-dialog-title"
        aria-describedby="replay-dialog-description"
        className="m-auto max-h-[min(90vh,620px)] w-[min(calc(100vw-2rem),520px)] rounded-2xl border border-border bg-surface-1 p-0 text-slate-100 shadow-2xl shadow-black/60 backdrop:bg-slate-950/75 backdrop:backdrop-blur-sm"
      >
        <div className="p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-violet-300/20 bg-violet-300/[0.08] text-violet-200" aria-hidden="true">
              <RefreshCw size={18} />
            </span>
            <div className="min-w-0">
              <h2 id="replay-dialog-title" className="text-base font-semibold">Replay this notification?</h2>
              <p id="replay-dialog-description" className="mt-1 text-sm leading-6 text-slate-400">
                NotifyX will create another delivery attempt. A new delivery may reach the original recipient.
              </p>
            </div>
          </div>

          <dl className="mt-5 grid gap-4 rounded-xl border border-border bg-surface-2/50 p-4 sm:grid-cols-2">
            <DetailField label="Notification ID" value={notification?.id || deadLetter.notificationId} technical />
            <DetailField label="Channel" value={notification?.channelType || deadLetter.channelType} />
            <DetailField label="Current DLQ status" value={deadLetter.status} />
          </dl>

          {replayError && (
            <p role="alert" className="mt-4 rounded-lg border border-rose-300/20 bg-rose-300/[0.06] px-3 py-2.5 text-sm text-rose-200">
              {replayError}
            </p>
          )}

          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={closeReplayDialog}
              disabled={isReplaying}
              className="min-h-10 rounded-lg border border-border px-4 text-sm font-medium text-slate-300 transition-colors hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 disabled:opacity-50 motion-reduce:transition-none"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={confirmReplay}
              disabled={isReplaying || !canReplay}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-violet-600 px-4 text-sm font-medium text-white transition-colors hover:bg-violet-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 disabled:cursor-wait disabled:opacity-60 motion-reduce:transition-none"
            >
              {isReplaying && <LoaderCircle size={15} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
              {isReplaying ? "Replaying…" : "Confirm Replay"}
            </button>
          </div>
        </div>
      </dialog>
    </section>
  );
}
