import {
  Activity,
  AlertCircle,
  Archive,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  RefreshCw,
  RotateCcw,
} from "lucide-react";

const AUDIT_STATUS_STYLES = {
  SUCCESS: "border-emerald-300/20 bg-emerald-300/[0.07] text-emerald-200",
  FAILED: "border-rose-300/20 bg-rose-300/[0.07] text-rose-200",
  PROCESSING: "border-sky-300/20 bg-sky-300/[0.07] text-sky-200",
  QUEUED: "border-violet-300/20 bg-violet-300/[0.07] text-violet-200",
};

const ACTION_LABELS = {
  DELIVERY_DLQ: "Moved to dead letter queue",
  DLQ_REPLAY: "Replay initiated",
  DELIVERY_ATTEMPT_STARTED: "Delivery attempt started",
  DELIVERY_ATTEMPT_SUCCEEDED: "Delivery attempt succeeded",
  DELIVERY_ATTEMPT_FAILED: "Delivery attempt failed",
  RETRY_SCHEDULED: "Retry scheduled",
};

function formatDateTime(value) {
  if (!value) return "Timestamp unavailable";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Timestamp unavailable";

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "medium",
  }).format(date);
}

function getActionIcon(action) {
  if (action === "DELIVERY_DLQ") return Archive;
  if (action === "DLQ_REPLAY" || action === "RETRY_SCHEDULED") return RotateCcw;
  if (action === "DELIVERY_ATTEMPT_SUCCEEDED") return CheckCircle2;
  if (action === "DELIVERY_ATTEMPT_FAILED") return AlertCircle;
  if (action === "DELIVERY_ATTEMPT_STARTED") return Clock3;
  return Activity;
}

function StatusBadge({ status }) {
  const normalizedStatus = typeof status === "string" ? status.toUpperCase() : "UNKNOWN";
  const statusClass = AUDIT_STATUS_STYLES[normalizedStatus]
    || "border-border bg-surface-2/60 text-slate-400";

  return (
    <span className={`inline-flex min-h-6 items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-[10px] font-semibold ${statusClass}`}>
      {status || "Unknown"}
    </span>
  );
}

function getEventDescription(event) {
  switch (event.action) {
    case "DELIVERY_DLQ":
      return "The notification was moved to the dead letter queue after its delivery failure policy.";
    case "DLQ_REPLAY":
      return "Replay was accepted and queued. This record does not confirm delivery success.";
    case "DELIVERY_ATTEMPT_STARTED":
      return "The provider delivery attempt started processing.";
    case "DELIVERY_ATTEMPT_SUCCEEDED":
      return "The provider reported that this delivery attempt succeeded.";
    case "DELIVERY_ATTEMPT_FAILED":
      return "This delivery attempt failed. A later attempt may still succeed.";
    case "RETRY_SCHEDULED":
      return "A later delivery attempt was scheduled.";
    default:
      return "A lifecycle audit entry was recorded.";
  }
}

function HistoryEntry({ event, isLast, attempt }) {
  const Icon = getActionIcon(event.action);
  const attemptNumber = Number(event.metadata?.attemptNumber);
  const hasAttemptNumber = Number.isInteger(attemptNumber) && attemptNumber > 0;
  const attemptAnchor = `#delivery-attempt-${attemptNumber}`;
  const provider = event.metadata?.provider || attempt?.provider;

  return (
    <li className="relative flex gap-3 sm:gap-4">
      {!isLast && <span className="absolute bottom-[-18px] left-[17px] top-10 w-px bg-border sm:left-[19px]" aria-hidden="true" />}
      <span className="relative z-10 grid size-9 shrink-0 place-items-center rounded-full border border-violet-300/20 bg-violet-300/[0.06] text-violet-200" aria-hidden="true">
        <Icon size={15} strokeWidth={1.8} />
      </span>
      <article className={`min-w-0 flex-1 rounded-xl border bg-surface-1 p-4 sm:p-5 ${event.status === "FAILED" ? "border-rose-300/20" : "border-border"}`}>
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-100">{ACTION_LABELS[event.action] || event.action}</h3>
            {hasAttemptNumber && (
              <p className="mt-1 text-xs text-slate-400">Delivery attempt {attemptNumber}</p>
            )}
          </div>
          <StatusBadge status={event.status} />
        </header>

        <p className="mt-3 text-xs leading-5 text-slate-300">{getEventDescription(event)}</p>

        {event.action === "DLQ_REPLAY" && (
          <p className="mt-2 rounded-md border border-violet-300/15 bg-violet-300/[0.04] px-3 py-2 text-xs text-violet-100/80">
            Replay queued; delivery outcome is recorded by the linked attempt below.
          </p>
        )}

        <dl className="mt-3 grid gap-x-5 gap-y-3 border-t border-border/80 pt-3 sm:grid-cols-2">
          <div>
            <dt className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Recorded</dt>
            <dd className="mt-1 text-xs text-slate-300">
              <time dateTime={event.created_at || undefined}>{formatDateTime(event.created_at)}</time>
            </dd>
          </div>
          {provider && (
            <div>
              <dt className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Provider</dt>
              <dd className="mt-1 break-words text-xs text-slate-300">{provider}</dd>
            </div>
          )}
          {event.metadata?.retryAt && (
            <div>
              <dt className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Retry scheduled for</dt>
              <dd className="mt-1 text-xs text-slate-300">{formatDateTime(event.metadata.retryAt)}</dd>
            </div>
          )}
          {event.metadata?.errorReason && (
            <div className="sm:col-span-2">
              <dt className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Failure detail</dt>
              <dd className="mt-1 break-words text-xs leading-5 text-slate-300">{event.metadata.errorReason}</dd>
            </div>
          )}
        </dl>

        {hasAttemptNumber && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/80 pt-3">
            {attempt ? (
              <>
                <span className="text-[11px] text-slate-500">
                  Linked attempt status: <span className="font-medium text-slate-300">{attempt.status}</span>
                </span>
                <a
                  href={attemptAnchor}
                  className="ml-auto text-xs font-medium text-violet-200 transition hover:text-violet-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300"
                >
                  View attempt #{attemptNumber}
                </a>
              </>
            ) : (
              <span className="text-[11px] text-slate-500">No matching delivery-attempt record was returned.</span>
            )}
          </div>
        )}
      </article>
    </li>
  );
}

export default function DeadLetterAuditHistory({ history, attempts = [], isRetrying, onRetry }) {
  const attemptByNumber = new Map(attempts.map((attempt) => [Number(attempt.attemptNumber), attempt]));

  return (
    <section className="space-y-4" aria-labelledby="dead-letter-history-title" aria-busy={isRetrying}>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="dead-letter-history-title" className="text-base font-semibold text-slate-100">Replay &amp; audit history</h2>
          <p className="mt-1 text-xs text-slate-500">Notification lifecycle records correlated to this dead letter.</p>
        </div>
        {isRetrying && (
          <span role="status" className="inline-flex items-center gap-2 text-xs text-slate-500">
            <LoaderCircle size={13} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
            Refreshing history…
          </span>
        )}
      </header>

      {history.warning && (
        <p className="rounded-lg border border-amber-300/15 bg-amber-300/[0.035] px-3.5 py-3 text-xs leading-5 text-amber-100/75" role="status">
          {history.warning}
        </p>
      )}

      {history.error && (
        <div className="flex flex-col gap-3 rounded-lg border border-rose-300/15 bg-rose-300/[0.035] px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between" role="alert">
          <p className="text-xs leading-5 text-rose-200">{history.error}</p>
          <button
            type="button"
            onClick={onRetry}
            disabled={isRetrying}
            className="inline-flex min-h-8 shrink-0 items-center justify-center gap-1.5 rounded-md border border-border px-2.5 text-xs font-medium text-slate-300 transition hover:bg-surface-2 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 motion-reduce:transition-none"
          >
            <RefreshCw size={13} className={isRetrying ? "animate-spin motion-reduce:animate-none" : ""} aria-hidden="true" />
            {isRetrying ? "Retrying…" : "Retry history"}
          </button>
        </div>
      )}

      {history.events.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface-1/70 px-5 py-8 text-center">
          <span className="mx-auto grid size-10 place-items-center rounded-xl border border-border bg-surface-2 text-slate-400" aria-hidden="true">
            <Activity size={17} />
          </span>
          <h3 className="mt-3 text-sm font-medium text-slate-200">No correlated audit events found</h3>
          <p className="mt-1.5 text-xs leading-5 text-slate-500">
            The audit API returned no verifiable lifecycle entries for this dead letter. Missing entries are not inferred from current statuses.
          </p>
        </div>
      ) : (
        <ol className="space-y-5" aria-label="DLQ lifecycle events in chronological order">
          {history.events.map((event, index) => {
            const attemptNumber = Number(event.metadata?.attemptNumber);
            const attempt = Number.isInteger(attemptNumber) ? attemptByNumber.get(attemptNumber) : null;

            return (
              <HistoryEntry
                key={event.id}
                event={event}
                attempt={attempt}
                isLast={index === history.events.length - 1}
              />
            );
          })}
        </ol>
      )}
    </section>
  );
}
