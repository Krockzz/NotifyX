import { useEffect, useRef, useState } from "react";
import {
  Activity,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clipboard,
  Clock3,
  Eye,
  Fingerprint,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { Form, Link, useLocation, useNavigate, useNavigation, useRevalidator } from "react-router";
import { API_URI } from "../../routes/application/shared.js";

const STATUS_STYLES = {
  SUCCESS: "border-emerald-400/20 bg-emerald-400/10 text-emerald-300",
  FAILED: "border-rose-400/20 bg-rose-400/10 text-rose-300",
  PROCESSING: "border-cyan-400/20 bg-cyan-400/10 text-cyan-300",
  QUEUED: "border-sky-400/20 bg-sky-400/10 text-sky-300",
};

const SAFE_METADATA_FIELDS = [
  ["channelType", "Channel"],
  ["attemptNumber", "Attempt number"],
  ["provider", "Provider"],
  ["retryAt", "Retry scheduled for"],
  ["eventCode", "Event code"],
  ["deadLetterId", "Dead letter ID"],
  ["errorReason", "Failure reason"],
];

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function formatCount(value) {
  return new Intl.NumberFormat().format(Number(value) || 0);
}

function StatusBadge({ status }) {
  const normalizedStatus = typeof status === "string" ? status.toUpperCase() : "";
  const styles = STATUS_STYLES[normalizedStatus] || "border-border bg-surface-2 text-slate-400";

  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-1 text-[10px] font-semibold tracking-wide ${styles}`}>
      {normalizedStatus || "UNKNOWN"}
    </span>
  );
}

function CopyId({ value, label }) {
  const [copyState, setCopyState] = useState("idle");

  if (!value) return <span className="text-slate-600">—</span>;

  async function copyValue(event) {
    event.stopPropagation();
    try {
      await navigator.clipboard.writeText(value);
      setCopyState("copied");
      window.setTimeout(() => setCopyState("idle"), 1600);
    } catch {
      setCopyState("failed");
      window.setTimeout(() => setCopyState("idle"), 2000);
    }
  }

  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <code title={value} className="max-w-36 truncate font-mono text-[11px] text-slate-400">{value}</code>
      <button
        type="button"
        onClick={copyValue}
        aria-label={`Copy ${label}`}
        className="grid size-7 shrink-0 place-items-center rounded-md text-slate-500 transition hover:bg-surface-2 hover:text-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 motion-reduce:transition-none"
      >
        {copyState === "copied" ? <Check size={13} aria-hidden="true" /> : <Clipboard size={13} aria-hidden="true" />}
      </button>
      {copyState !== "idle" && <span className="sr-only" role="status">{copyState === "copied" ? `${label} copied` : `Could not copy ${label}`}</span>}
    </div>
  );
}

function AuditTableSkeleton() {
  return (
    <div className="divide-y divide-border" role="status" aria-label="Loading audit records">
      <span className="sr-only">Loading audit records</span>
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="grid min-h-[66px] grid-cols-4 items-center gap-4 px-5 lg:grid-cols-7">
          <span className="h-3 w-28 animate-pulse rounded bg-surface-2" />
          <span className="h-6 w-36 animate-pulse rounded-full bg-surface-2" />
          <span className="h-6 w-20 animate-pulse rounded-full bg-surface-2" />
          <span className="hidden h-3 w-32 animate-pulse rounded bg-surface-2 lg:block" />
          <span className="hidden h-3 w-32 animate-pulse rounded bg-surface-2 lg:block" />
          <span className="hidden h-3 w-20 animate-pulse rounded bg-surface-2 lg:block" />
          <span className="h-7 w-16 animate-pulse rounded bg-surface-2" />
        </div>
      ))}
    </div>
  );
}

function getSafeMetadata(metadata) {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return [];

  return SAFE_METADATA_FIELDS
    .filter(([field]) => {
      const value = metadata[field];
      return ["string", "number", "boolean"].includes(typeof value) && String(value).trim() !== "";
    })
    .map(([field, label]) => [label, metadata[field]]);
}

function DetailField({ label, children, mono = false }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-medium uppercase tracking-[0.08em] text-slate-500">{label}</dt>
      <dd className={`mt-1 break-words text-sm text-slate-200 ${mono ? "font-mono text-xs" : ""}`}>{children || "—"}</dd>
    </div>
  );
}

function AuditDetailsDrawer({ appId, auditLogId, onClose }) {
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);
  const navigate = useNavigate();
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    if (!dialog.open) dialog.showModal();
    closeButtonRef.current?.focus();

    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setRecord(null);
    setError("");
    setLoading(true);

    async function loadAuditDetails() {
      if (!API_URI) {
        setError("The application service is not configured.");
        setLoading(false);
        return;
      }

      const apiUrl = `${API_URI.replace(/\/+$/, "")}/api/v1/audit-logs/${encodeURIComponent(appId)}/${encodeURIComponent(auditLogId)}`;

      try {
        const response = await fetch(apiUrl, {
          method: "GET",
          headers: { Accept: "application/json" },
          credentials: "include",
          signal: controller.signal,
        });
        const payload = await response.json().catch(() => null);

        if ([401, 403].includes(response.status)) {
          navigate("/login");
          return;
        }
        if (response.status === 404) {
          setError("This audit record could not be found for the selected application.");
          return;
        }
        if (!response.ok || payload?.success === false || !payload?.data || typeof payload.data !== "object") {
          setError(payload?.message || `Could not load audit details (HTTP ${response.status}).`);
          return;
        }

        setRecord(payload.data);
      } catch {
        if (!controller.signal.aborted) {
          setError("Unable to connect to the application service. Try again.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadAuditDetails();
    return () => controller.abort();
  }, [appId, auditLogId, navigate, retryCount]);

  function closeDrawer() {
    if (dialogRef.current?.open) dialogRef.current.close();
    onClose();
  }

  const safeMetadata = getSafeMetadata(record?.metadata);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="audit-details-title"
      onCancel={(event) => { event.preventDefault(); closeDrawer(); }}
      onClick={(event) => { if (event.target === dialogRef.current) closeDrawer(); }}
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full max-w-[min(100vw,34rem)] overflow-hidden border-0 bg-transparent p-0 text-inherit backdrop:bg-black/65 backdrop:backdrop-blur-sm"
    >
      <section className="flex h-full flex-col border-l border-border bg-surface-1 shadow-2xl shadow-black/40">
        <header className="flex items-start justify-between gap-4 border-b border-border px-5 py-5 sm:px-6">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-violet-300">Audit record</p>
            <h2 id="audit-details-title" className="mt-1 text-lg font-semibold text-slate-100">Record details</h2>
            <p className="mt-1 truncate font-mono text-[11px] text-slate-500" title={auditLogId}>{auditLogId}</p>
          </div>
          <button ref={closeButtonRef} type="button" onClick={closeDrawer} aria-label="Close audit details" className="grid size-9 shrink-0 place-items-center rounded-lg border border-border text-slate-400 transition hover:bg-surface-2 hover:text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 motion-reduce:transition-none">
            <X size={16} aria-hidden="true" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {loading ? (
            <div className="space-y-4" role="status" aria-label="Loading audit details">
              <span className="block h-20 animate-pulse rounded-xl bg-surface-2" />
              <span className="block h-40 animate-pulse rounded-xl bg-surface-2" />
              <span className="block h-28 animate-pulse rounded-xl bg-surface-2" />
            </div>
          ) : error ? (
            <div className="rounded-xl border border-rose-400/15 bg-rose-400/[0.04] p-4" role="alert">
              <p className="text-sm font-medium text-rose-200">Audit details unavailable</p>
              <p className="mt-1 text-sm leading-6 text-slate-400">{error}</p>
              <button type="button" onClick={() => setRetryCount((count) => count + 1)} className="mt-4 inline-flex min-h-9 items-center gap-2 rounded-lg border border-border px-3 text-xs font-medium text-slate-200 transition hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 motion-reduce:transition-none">
                <RefreshCw size={13} aria-hidden="true" /> Try again
              </button>
            </div>
          ) : record ? (
            <div className="space-y-5">
              <section className="rounded-xl border border-border bg-bg-base/40 p-4" aria-label="Audit information">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="rounded-md border border-violet-300/15 bg-violet-300/[0.07] px-2.5 py-1.5 text-xs font-semibold text-violet-200">{record.action || "Unknown action"}</span>
                  <StatusBadge status={record.status} />
                </div>
                <dl className="mt-5 grid gap-x-5 gap-y-4 sm:grid-cols-2">
                  <DetailField label="Timestamp">{formatDate(record.created_at)}</DetailField>
                  <DetailField label="Audit ID" mono>{record.id}</DetailField>
                  <DetailField label="Event ID" mono>{record.eventId}</DetailField>
                  <DetailField label="Notification ID" mono>{record.notificationId}</DetailField>
                </dl>
              </section>

              {record.event && (
                <section className="rounded-xl border border-border bg-bg-base/40 p-4" aria-labelledby="audit-related-event-title">
                  <h3 id="audit-related-event-title" className="text-sm font-semibold text-slate-200">Related event</h3>
                  <dl className="mt-4 grid gap-y-4 sm:grid-cols-2">
                    <DetailField label="Event code">{record.event.eventType?.eventCode}</DetailField>
                    <DetailField label="Created">{formatDate(record.event.created_at)}</DetailField>
                  </dl>
                </section>
              )}

              {record.notification && (
                <section className="rounded-xl border border-border bg-bg-base/40 p-4" aria-labelledby="audit-related-notification-title">
                  <h3 id="audit-related-notification-title" className="text-sm font-semibold text-slate-200">Related notification</h3>
                  <dl className="mt-4 grid gap-y-4 sm:grid-cols-2">
                    <DetailField label="Channel">{record.notification.channelType}</DetailField>
                    <DetailField label="Status"><StatusBadge status={record.notification.status} /></DetailField>
                    <DetailField label="Created">{formatDate(record.notification.created_at)}</DetailField>
                    <DetailField label="Last updated">{formatDate(record.notification.updated_at)}</DetailField>
                  </dl>
                </section>
              )}

              {safeMetadata.length > 0 && (
                <section className="rounded-xl border border-border bg-bg-base/40 p-4" aria-labelledby="audit-metadata-title">
                  <h3 id="audit-metadata-title" className="text-sm font-semibold text-slate-200">Safe metadata</h3>
                  <dl className="mt-4 grid gap-y-4 sm:grid-cols-2">
                    {safeMetadata.map(([label, value]) => (
                      <DetailField key={label} label={label} mono={typeof value === "string" && String(value).length > 32}>{String(value)}</DetailField>
                    ))}
                  </dl>
                </section>
              )}

              {!record.event && !record.notification && safeMetadata.length === 0 && (
                <p className="rounded-xl border border-border bg-bg-base/40 p-4 text-sm text-slate-500">No additional related details are available for this record.</p>
              )}
            </div>
          ) : null}
        </div>
      </section>
    </dialog>
  );
}

export default function AuditExplorerPanel({ appId, application, auditLogs, pagination, filters, error }) {
  const location = useLocation();
  const navigate = useNavigate();
  const navigation = useNavigation();
  const revalidator = useRevalidator();
  const [searchValue, setSearchValue] = useState(filters.search);
  const [selectedAuditId, setSelectedAuditId] = useState("");
  const isLoading = navigation.state !== "idle" || revalidator.state !== "idle";
  const listPath = `/dashboard/${encodeURIComponent(appId)}/activity`;
  const hasFilters = Boolean(filters.search || filters.action || filters.status || filters.eventId || filters.notificationId || filters.from || filters.to);
  const clearEventScopeQuery = new URLSearchParams(location.search);
  clearEventScopeQuery.delete("eventId");
  clearEventScopeQuery.delete("notificationId");
  clearEventScopeQuery.set("page", "1");

  useEffect(() => {
    setSearchValue(filters.search);
  }, [filters.search]);

  useEffect(() => {
    setSelectedAuditId("");
  }, [appId]);

  useEffect(() => {
    const requestedAuditId = new URLSearchParams(location.search).get("auditLogId");
    if (requestedAuditId && auditLogs.some((auditLog) => auditLog.id === requestedAuditId)) {
      setSelectedAuditId(requestedAuditId);
    }
  }, [auditLogs, location.search]);

  useEffect(() => {
    if (searchValue === filters.search || searchValue.length > 255) return undefined;

    const timeout = window.setTimeout(() => {
      const query = new URLSearchParams(location.search);
      if (searchValue.trim()) query.set("search", searchValue.trim());
      else query.delete("search");
      query.set("page", "1");
      if (!query.has("limit")) query.set("limit", String(filters.pageSize));
      navigate(`${location.pathname}?${query.toString()}`, { replace: true });
    }, 350);

    return () => window.clearTimeout(timeout);
  }, [filters.pageSize, filters.search, location.pathname, location.search, navigate, searchValue]);

  function getPageUrl(page) {
    const query = new URLSearchParams(location.search);
    query.set("page", String(page));
    query.set("limit", String(filters.pageSize));
    return `${listPath}?${query.toString()}`;
  }

  return (
    <section className="min-w-0 space-y-6" aria-labelledby="audit-explorer-title">
      <header className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.12em] text-violet-200/80">
            <Activity size={14} aria-hidden="true" /> Application observability
          </div>
          <h1 id="audit-explorer-title" className="mt-2 text-2xl font-semibold tracking-tight text-slate-100 sm:text-[28px]">Audit Explorer</h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-400">Inspect lifecycle activity and delivery outcomes for {application?.appName || "this application"}.</p>
        </div>
        <button type="button" onClick={() => revalidator.revalidate()} disabled={isLoading} className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 self-start rounded-lg border border-border bg-surface-1 px-3.5 text-sm font-medium text-slate-300 transition hover:border-violet-300/30 hover:bg-surface-2 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 disabled:cursor-wait disabled:opacity-60 motion-reduce:transition-none sm:self-center">
          <RefreshCw size={15} className={isLoading ? "animate-spin" : ""} aria-hidden="true" /> {isLoading ? "Refreshing..." : "Refresh"}
        </button>
      </header>

      <section className="overflow-hidden rounded-xl border border-border bg-surface-1 shadow-sm shadow-black/10" aria-label="Audit filters and records">
        <div className="space-y-4 border-b border-border px-4 py-4 sm:px-5">
          <div className="grid gap-1.5">
            <label htmlFor="audit-search" className="text-xs font-medium text-slate-400">Search audit, event, or notification ID</label>
            <div className="relative max-w-2xl">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" aria-hidden="true" />
              <input
                id="audit-search"
                type="search"
                maxLength={255}
                value={searchValue}
                onChange={(event) => setSearchValue(event.target.value)}
                placeholder="Search by record ID..."
                className="h-10 w-full rounded-lg border border-border bg-surface-2 pl-9 pr-3 text-sm text-slate-200 outline-none transition placeholder:text-slate-600 focus:border-violet-300/60 focus:ring-2 focus:ring-violet-300/15"
              />
            </div>
            <p className="text-[11px] text-slate-600">Search matches Audit ID, Event ID, and Notification ID.</p>
          </div>

          {(filters.eventId || filters.notificationId) && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-teal-300/15 bg-teal-300/[0.035] px-3 py-2 text-xs text-teal-100/80">
              <span>Exact {filters.eventId ? "event" : "notification"} filter:</span>
              <code className="max-w-full break-all font-mono text-[11px]">{filters.eventId || filters.notificationId}</code>
              <Link to={`${location.pathname}?${clearEventScopeQuery.toString()}`} className="ml-auto shrink-0 font-medium text-teal-200 underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-300">Remove filter</Link>
            </div>
          )}

          <Form key={location.search} method="get" action={listPath} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(170px,1.2fr)_minmax(140px,.8fr)_minmax(145px,1fr)_minmax(145px,1fr)_minmax(110px,.65fr)_auto_auto] xl:items-end">
            <input type="hidden" name="page" value="1" />
            <input type="hidden" name="search" value={searchValue} />
            {filters.eventId && <input type="hidden" name="eventId" value={filters.eventId} />}
            {filters.notificationId && <input type="hidden" name="notificationId" value={filters.notificationId} />}
            <div className="grid gap-1.5">
              <label htmlFor="audit-action-filter" className="text-xs font-medium text-slate-400">Action</label>
              <select id="audit-action-filter" name="action" defaultValue={filters.action} className="h-10 min-w-0 rounded-lg border border-border bg-surface-2 px-3 text-sm text-slate-200 outline-none transition focus:border-violet-300/60 focus:ring-2 focus:ring-violet-300/15">
                <option value="">All actions</option>
                {["EVENT_RECEIVED", "NOTIFICATION_CREATED", "CHANNEL_VALIDATION", "DELIVERY_ATTEMPT_STARTED", "DELIVERY_ATTEMPT_SUCCEEDED", "DELIVERY_ATTEMPT_FAILED", "RETRY_SCHEDULED", "DELIVERY_DLQ", "DLQ_REPLAY"].map((action) => <option key={action} value={action}>{action.replaceAll("_", " ")}</option>)}
              </select>
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="audit-status-filter" className="text-xs font-medium text-slate-400">Status</label>
              <select id="audit-status-filter" name="status" defaultValue={filters.status} className="h-10 rounded-lg border border-border bg-surface-2 px-3 text-sm text-slate-200 outline-none transition focus:border-violet-300/60 focus:ring-2 focus:ring-violet-300/15">
                <option value="">All statuses</option>
                {["SUCCESS", "FAILED", "PROCESSING", "QUEUED"].map((status) => <option key={status} value={status}>{status}</option>)}
              </select>
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="audit-from-date" className="text-xs font-medium text-slate-400">From</label>
              <div className="relative">
                <CalendarDays size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" aria-hidden="true" />
                <input id="audit-from-date" type="date" name="from" defaultValue={filters.from} className="h-10 w-full rounded-lg border border-border bg-surface-2 pl-9 pr-2 text-sm text-slate-200 outline-none transition focus:border-violet-300/60 focus:ring-2 focus:ring-violet-300/15" />
              </div>
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="audit-to-date" className="text-xs font-medium text-slate-400">To</label>
              <div className="relative">
                <CalendarDays size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" aria-hidden="true" />
                <input id="audit-to-date" type="date" name="to" defaultValue={filters.to} className="h-10 w-full rounded-lg border border-border bg-surface-2 pl-9 pr-2 text-sm text-slate-200 outline-none transition focus:border-violet-300/60 focus:ring-2 focus:ring-violet-300/15" />
              </div>
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="audit-page-size" className="text-xs font-medium text-slate-400">Rows per page</label>
              <select id="audit-page-size" name="limit" defaultValue={filters.pageSize} className="h-10 rounded-lg border border-border bg-surface-2 px-3 text-sm text-slate-200 outline-none transition focus:border-violet-300/60 focus:ring-2 focus:ring-violet-300/15">
                {[10, 25, 50].map((size) => <option key={size} value={size}>{size} rows</option>)}
              </select>
            </div>
            <button type="submit" className="inline-flex min-h-10 items-center justify-center rounded-lg bg-violet-600 px-4 text-sm font-medium text-white transition hover:bg-violet-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 motion-reduce:transition-none">Apply</button>
            <Link to={`${listPath}?limit=${filters.pageSize}`} className="inline-flex min-h-10 items-center justify-center rounded-lg border border-border px-3.5 text-sm font-medium text-slate-400 transition hover:bg-surface-2 hover:text-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 motion-reduce:transition-none">Clear</Link>
          </Form>
        </div>

        {error ? (
          <div className="flex flex-col gap-3 px-5 py-8 sm:flex-row sm:items-center sm:justify-between" role="alert">
            <div>
              <p className="text-sm font-medium text-rose-200">Audit records could not be loaded</p>
              <p className="mt-1 text-xs leading-5 text-slate-400">{error}</p>
            </div>
            <button type="button" onClick={() => revalidator.revalidate()} disabled={isLoading} className="inline-flex min-h-9 shrink-0 items-center justify-center gap-2 rounded-lg border border-border px-3 text-xs font-medium text-slate-300 transition hover:bg-surface-2 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 motion-reduce:transition-none">
              <RefreshCw size={13} aria-hidden="true" /> Try again
            </button>
          </div>
        ) : isLoading ? (
          <AuditTableSkeleton />
        ) : auditLogs.length === 0 ? (
          <div className="grid min-h-64 place-items-center px-5 py-10 text-center">
            <div className="max-w-sm">
              <span className="mx-auto grid size-12 place-items-center rounded-2xl border border-border bg-surface-2/70 text-slate-400" aria-hidden="true"><Fingerprint size={20} /></span>
              <h2 className="mt-4 text-sm font-semibold text-slate-100">{hasFilters ? "No audit records match these filters" : "No audit activity yet"}</h2>
              <p className="mt-2 text-xs leading-5 text-slate-500">{hasFilters ? "Try different criteria or clear the filters to see more records." : "Lifecycle events recorded for this application will appear here."}</p>
              {hasFilters && <Link to={`${listPath}?limit=${filters.pageSize}`} className="mt-4 inline-flex min-h-9 items-center rounded-lg border border-border px-3 text-xs font-medium text-slate-300 transition hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 motion-reduce:transition-none">Clear filters</Link>}
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
              <p className="text-xs text-slate-500">{formatCount(pagination.totalAuditLogs)} records</p>
              <p className="inline-flex items-center gap-1.5 text-[11px] text-slate-600"><Clock3 size={13} aria-hidden="true" /> Newest first</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] border-collapse text-left">
                <thead className="border-y border-border bg-bg-base/35">
                  <tr className="text-[10px] font-semibold uppercase tracking-[0.1em] text-slate-500">
                    <th scope="col" className="px-5 py-3">Timestamp</th>
                    <th scope="col" className="px-4 py-3">Action</th>
                    <th scope="col" className="px-4 py-3">Status</th>
                    <th scope="col" className="px-4 py-3">Event ID</th>
                    <th scope="col" className="px-4 py-3">Notification ID</th>
                    <th scope="col" className="px-4 py-3">Channel</th>
                    <th scope="col" className="px-4 py-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/80">
                  {auditLogs.map((auditLog) => (
                    <tr key={auditLog.id} className="transition-colors hover:bg-surface-2/35">
                      <td className="whitespace-nowrap px-5 py-3.5 text-xs text-slate-400">{formatDate(auditLog.created_at)}</td>
                      <td className="px-4 py-3.5"><span className="inline-flex max-w-[210px] rounded-md border border-violet-300/15 bg-violet-300/[0.06] px-2 py-1 text-[10px] font-medium text-violet-200">{String(auditLog.action || "Unknown").replaceAll("_", " ")}</span></td>
                      <td className="px-4 py-3.5"><StatusBadge status={auditLog.status} /></td>
                      <td className="px-4 py-3.5"><CopyId value={auditLog.eventId} label="event ID" /></td>
                      <td className="px-4 py-3.5"><CopyId value={auditLog.notificationId} label="notification ID" /></td>
                      <td className="px-4 py-3.5 text-xs text-slate-400">{auditLog.notification?.channelType || "—"}</td>
                      <td className="px-4 py-3.5">
                        <button type="button" onClick={() => setSelectedAuditId(auditLog.id)} className="inline-flex min-h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-violet-200 transition hover:bg-violet-300/10 hover:text-violet-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 motion-reduce:transition-none">
                          <Eye size={14} aria-hidden="true" /> View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <footer className="flex flex-col gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <p className="text-xs text-slate-500">Page {pagination.currentPage} of {pagination.totalPages || 1}</p>
              <div className="flex items-center gap-2 self-end sm:self-auto">
                <button
                  type="button"
                  onClick={() => navigate(getPageUrl(Math.max(1, pagination.currentPage - 1)))}
                  disabled={pagination.currentPage <= 1 || isLoading}
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border px-3 text-xs font-medium text-slate-300 transition hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 disabled:cursor-not-allowed disabled:text-slate-600 motion-reduce:transition-none"
                ><ChevronLeft size={14} aria-hidden="true" /> Previous</button>
                <button
                  type="button"
                  onClick={() => navigate(getPageUrl(pagination.currentPage + 1))}
                  disabled={pagination.currentPage >= pagination.totalPages || isLoading}
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border px-3 text-xs font-medium text-slate-300 transition hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 disabled:cursor-not-allowed disabled:text-slate-600 motion-reduce:transition-none"
                >Next <ChevronRight size={14} aria-hidden="true" /></button>
              </div>
            </footer>
          </>
        )}
      </section>

      {selectedAuditId && <AuditDetailsDrawer appId={appId} auditLogId={selectedAuditId} onClose={() => setSelectedAuditId("")} />}
    </section>
  );
}
