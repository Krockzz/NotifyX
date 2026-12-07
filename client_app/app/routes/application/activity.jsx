import { data, redirect, useLoaderData, useOutletContext } from "react-router";
import AuditExplorerPanel from "../../components/application/AuditExplorerPanel.jsx";
import { API_URI, fetchJson } from "./shared.js";

const DEFAULT_PAGE_SIZE = 25;
const PAGE_SIZES = new Set([10, 25, 50]);
const AUDIT_ACTIONS = new Set([
  "EVENT_RECEIVED",
  "NOTIFICATION_CREATED",
  "DELIVERY_ATTEMPT_STARTED",
  "DELIVERY_ATTEMPT_SUCCEEDED",
  "DELIVERY_ATTEMPT_FAILED",
  "RETRY_SCHEDULED",
  "DELIVERY_DLQ",
  "DLQ_REPLAY",
  "CHANNEL_VALIDATION",
]);
const AUDIT_STATUSES = new Set(["SUCCESS", "FAILED", "PROCESSING", "QUEUED"]);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function readPositiveInteger(value, fallback) {
  const parsedValue = Number(value);
  return Number.isSafeInteger(parsedValue) && parsedValue > 0 ? parsedValue : fallback;
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function createEmptyResult(filters, error = "") {
  return {
    auditLogs: [],
    pagination: { currentPage: filters.page, limit: filters.pageSize, totalAuditLogs: 0, totalPages: 0 },
    filters,
    error,
  };
}

export async function loader({ request, params }) {
  const { appId } = params;
  const searchParams = new URL(request.url).searchParams;
  const requestedAction = searchParams.get("action") || "";
  const requestedStatus = searchParams.get("status") || "";
  const filters = {
    page: readPositiveInteger(searchParams.get("page"), 1),
    pageSize: readPositiveInteger(searchParams.get("limit"), DEFAULT_PAGE_SIZE),
    action: AUDIT_ACTIONS.has(requestedAction) ? requestedAction : "",
    status: AUDIT_STATUSES.has(requestedStatus) ? requestedStatus : "",
    eventId: UUID_PATTERN.test(searchParams.get("eventId") || "") ? searchParams.get("eventId") : "",
    notificationId: UUID_PATTERN.test(searchParams.get("notificationId") || "") ? searchParams.get("notificationId") : "",
    from: searchParams.get("from") || "",
    to: searchParams.get("to") || "",
    search: (searchParams.get("search") || "").trim().slice(0, 255),
  };

  if (!PAGE_SIZES.has(filters.pageSize)) filters.pageSize = DEFAULT_PAGE_SIZE;
  const emptyResult = createEmptyResult(filters);

  if (!appId) {
    return data(createEmptyResult(filters, "An application ID is required to load audit records."));
  }
  if (!API_URI) {
    return data(createEmptyResult(filters, "The application service is not configured."));
  }

  if ((filters.from && !isValidDate(filters.from)) || (filters.to && !isValidDate(filters.to))) {
    return data(createEmptyResult(filters, "Choose valid start and end dates."));
  }
  if (filters.from && filters.to && filters.from > filters.to) {
    return data(createEmptyResult(filters, "The start date must be on or before the end date."));
  }

  const query = new URLSearchParams({ page: String(filters.page), limit: String(filters.pageSize) });
  if (filters.action) query.set("action", filters.action);
  if (filters.status) query.set("status", filters.status);
  if (filters.eventId) query.set("eventId", filters.eventId);
  if (filters.notificationId) query.set("notificationId", filters.notificationId);
  if (filters.from) query.set("from", filters.from);
  if (filters.to) query.set("to", filters.to);
  if (filters.search) query.set("search", filters.search);

  const apiUrl = `${API_URI.replace(/\/+$/, "")}/api/v1/audit-logs/${encodeURIComponent(appId)}?${query}`;

  try {
    const { response, payload } = await fetchJson(apiUrl, request);

    if ([401, 403].includes(response.status)) return redirect("/login");
    if (!response.ok || payload?.success === false) {
      return data(createEmptyResult(filters, payload?.message || `Could not load audit records (HTTP ${response.status}).`));
    }

    const responseData = payload?.data;
    if (!Array.isArray(responseData?.auditLogs) || !responseData?.pagination) {
      return data(createEmptyResult(filters, "The service returned an invalid audit log response."));
    }

    return data({
      auditLogs: responseData.auditLogs,
      pagination: responseData.pagination,
      filters,
      error: "",
    });
  } catch (error) {
    if (request.signal.aborted) throw error;
    return data(createEmptyResult(filters, "Unable to connect to the application service. Try again later."));
  }
}

export function HydrateFallback() {
  return <div className="h-72 animate-pulse rounded-xl border border-border bg-surface-1" aria-label="Loading audit records" role="status" />;
}

export default function ActivityRoute() {
  const { appId, application } = useOutletContext();
  const { auditLogs, pagination, filters, error } = useLoaderData();

  return (
    <AuditExplorerPanel
      appId={appId}
      application={application}
      auditLogs={auditLogs}
      pagination={pagination}
      filters={filters}
      error={error}
    />
  );
}
