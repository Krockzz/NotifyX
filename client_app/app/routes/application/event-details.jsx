import { data, redirect, useLoaderData, useOutletContext, useRevalidator } from "react-router";
import EventDetailsPanel from "../../components/application/EventDetailsPanel.jsx";
import EventDetailsSkeleton from "../../components/application/EventDetailsSkeleton.jsx";
import { API_URI, fetchJson } from "./shared.js";

const AUDIT_PAGE_SIZE = 100;
const INITIAL_AUDIT_PAGE_COUNT = 3;

function getEmptyResult(message = "") {
  return {
    event: null,
    eventError: message,
    eventNotFound: false,
    auditLogs: [],
    auditPagination: { loadedPages: 0, totalPages: 0, totalAuditLogs: 0, limit: AUDIT_PAGE_SIZE },
    auditError: "",
  };
}

function getAuditApiUrl(appId, eventId, page) {
  const query = new URLSearchParams({
    page: String(page),
    limit: String(AUDIT_PAGE_SIZE),
    eventId,
  });

  return `${API_URI.replace(/\/+$/, "")}/api/v1/audit-logs/${encodeURIComponent(appId)}?${query}`;
}

async function loadEventAuditHistory(request, appId, eventId) {
  let firstPageResult;
  try {
    firstPageResult = await fetchJson(getAuditApiUrl(appId, eventId, 1), request);
  } catch (error) {
    if (request.signal.aborted) throw error;
    return {
      auditLogs: [],
      auditPagination: { loadedPages: 0, totalPages: 0, totalAuditLogs: 0, limit: AUDIT_PAGE_SIZE },
      auditError: "Unable to connect to the audit service. Try again.",
    };
  }
  if ([401, 403].includes(firstPageResult.response.status)) return { redirectToLogin: true };

  const firstPage = firstPageResult.payload?.data;
  if (!firstPageResult.response.ok
    || firstPageResult.payload?.success === false
    || !Array.isArray(firstPage?.auditLogs)
    || !firstPage?.pagination) {
    return {
      auditLogs: [],
      auditPagination: { loadedPages: 0, totalPages: 0, totalAuditLogs: 0, limit: AUDIT_PAGE_SIZE },
      auditError: firstPageResult.payload?.message || "Could not load lifecycle audit history.",
    };
  }

  const { totalPages, totalAuditLogs } = firstPage.pagination;
  const pageLimit = Math.min(Number(totalPages) || 0, INITIAL_AUDIT_PAGE_COUNT);
  const auditLogs = [...firstPage.auditLogs];
  let loadedPages = Number(totalPages) > 0 ? 1 : 0;
  let auditError = "";

  for (let page = 2; page <= pageLimit; page += 1) {
    try {
      const pageResult = await fetchJson(getAuditApiUrl(appId, eventId, page), request);
      if ([401, 403].includes(pageResult.response.status)) return { redirectToLogin: true };

      const pageData = pageResult.payload?.data;
      if (!pageResult.response.ok
        || pageResult.payload?.success === false
        || !Array.isArray(pageData?.auditLogs)
        || !pageData?.pagination) {
        auditError = pageResult.payload?.message || `Could not load audit history page ${page}.`;
        break;
      }

      auditLogs.push(...pageData.auditLogs);
      loadedPages = page;
    } catch (error) {
      if (request.signal.aborted) throw error;
      auditError = `Could not load audit history page ${page}.`;
      break;
    }
  }

  return {
    auditLogs,
    auditPagination: {
      loadedPages,
      totalPages: Number(totalPages) || 0,
      totalAuditLogs: Number(totalAuditLogs) || 0,
      limit: AUDIT_PAGE_SIZE,
    },
    auditError,
  };
}

export async function loader({ request, params }) {
  const { appId, eventId } = params;

  if (!appId || !eventId) {
    return data(getEmptyResult("Both an application ID and event ID are required."));
  }
  if (!API_URI) {
    return data(getEmptyResult("The application service is not configured."));
  }

  const apiUrl = `${API_URI.replace(/\/+$/, "")}/api/v1/Events/${encodeURIComponent(appId)}/${encodeURIComponent(eventId)}`;

  try {
    const { response, payload } = await fetchJson(apiUrl, request);

    if ([401, 403].includes(response.status)) return redirect("/login");

    if (response.status === 404) {
      return data({
        event: null,
        eventError: payload?.message || "This event could not be found in the selected application.",
        eventNotFound: true,
      });
    }

    if (!response.ok || payload?.success === false) {
      return data(getEmptyResult(payload?.message || "Could not load this event."));
    }

    if (!payload?.data || typeof payload.data !== "object") {
      return data(getEmptyResult("The service returned invalid event details."));
    }

    const auditHistory = await loadEventAuditHistory(request, appId, eventId);
    if (auditHistory.redirectToLogin) return redirect("/login");

    return data({
      event: payload.data,
      eventError: "",
      eventNotFound: false,
      ...auditHistory,
    });
  } catch {
    return data(getEmptyResult("Unable to connect to the application service. Try again later."));
  }
}

export function HydrateFallback() {
  return <EventDetailsSkeleton />;
}

export default function EventDetailsRoute() {
  const { appId, application } = useOutletContext();
  const { event, eventError, eventNotFound, auditLogs, auditPagination, auditError } = useLoaderData();
  const revalidator = useRevalidator();

  return (
    <EventDetailsPanel
      appId={appId}
      application={application}
      event={event}
      auditLogs={auditLogs}
      auditPagination={auditPagination}
      auditError={auditError}
      error={eventError}
      notFound={eventNotFound}
      isRetrying={revalidator.state !== "idle"}
      onRetry={() => revalidator.revalidate()}
    />
  );
}

