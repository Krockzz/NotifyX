import { data, redirect, useLoaderData, useOutletContext, useRevalidator } from "react-router";
import DeadLetterDetailsPanel from "../../components/application/DeadLetterDetailsPanel.jsx";
import EventDetailsSkeleton from "../../components/application/EventDetailsSkeleton.jsx";
import { API_URI, fetchJson } from "./shared.js";

const AUDIT_PAGE_SIZE = 100;
const AUDIT_ACTIONS = new Set([
  "DELIVERY_DLQ",
  "DLQ_REPLAY",
  "DELIVERY_ATTEMPT_STARTED",
  "DELIVERY_ATTEMPT_SUCCEEDED",
  "DELIVERY_ATTEMPT_FAILED",
  "RETRY_SCHEDULED",
]);
const AUDIT_DETAIL_BATCH_SIZE = 8;

function getEmptyResult(message = "") {
  return {
    deadLetter: null,
    error: message,
    notFound: false,
    auditHistory: { events: [], totalRecords: 0, loadedRecords: 0, error: "", warning: "" },
  };
}

function getAuditListUrl(appId, notificationId, action = "") {
  const query = new URLSearchParams({
    page: "1",
    limit: String(AUDIT_PAGE_SIZE),
    notificationId,
  });
  if (action) query.set("action", action);

  return `${API_URI.replace(/\/+$/, "")}/api/v1/audit-logs/${encodeURIComponent(appId)}?${query}`;
}

function getAuditDetailsUrl(appId, auditLogId) {
  return `${API_URI.replace(/\/+$/, "")}/api/v1/audit-logs/${encodeURIComponent(appId)}/${encodeURIComponent(auditLogId)}`;
}

function getAttemptNumber(metadata) {
  return Number.isInteger(metadata?.attemptNumber) && metadata.attemptNumber > 0
    ? metadata.attemptNumber
    : null;
}

async function loadAuditList(request, appId, notificationId, action = "") {
  const { response, payload } = await fetchJson(getAuditListUrl(appId, notificationId, action), request);

  if ([401, 403].includes(response.status)) return { redirectToLogin: true };
  if (!response.ok || payload?.success === false
    || !Array.isArray(payload?.data?.auditLogs)
    || !payload?.data?.pagination) {
    return {
      error: payload?.message || `Could not load ${action || "notification"} audit history (HTTP ${response.status}).`,
    };
  }

  return {
    auditLogs: payload.data.auditLogs,
    pagination: payload.data.pagination,
  };
}

async function loadDeadLetterAuditHistory(request, appId, deadLetter) {
  const notificationId = deadLetter.notificationId || deadLetter.notification?.id;
  if (!notificationId) {
    return {
      events: [],
      totalRecords: 0,
      loadedRecords: 0,
      error: "This dead letter has no linked notification ID for audit lookup.",
      warning: "",
    };
  }

  const [notificationResult, deadLetterResult, replayResult] = await Promise.allSettled([
    loadAuditList(request, appId, notificationId),
    loadAuditList(request, appId, notificationId, "DELIVERY_DLQ"),
    loadAuditList(request, appId, notificationId, "DLQ_REPLAY"),
  ]);

  if (request.signal.aborted) throw new Error("The request was aborted.");

  const listResults = [notificationResult, deadLetterResult, replayResult];
  if (listResults.some((result) => result.status === "fulfilled" && result.value.redirectToLogin)) {
    return { redirectToLogin: true };
  }

  const auditLogs = new Map();
  const errors = [];
  let totalRecords = 0;
  let historyIsPartial = false;

  for (const result of listResults) {
    if (result.status === "rejected") {
      if (request.signal.aborted) throw result.reason;
      errors.push("Unable to connect to the audit service.");
      historyIsPartial = true;
      continue;
    }

    if (result.value.error) {
      errors.push(result.value.error);
      historyIsPartial = true;
      continue;
    }

    const { auditLogs: records, pagination } = result.value;
    totalRecords = Math.max(totalRecords, Number(pagination.totalAuditLogs) || 0);
    if ((Number(pagination.totalPages) || 0) > 1 || records.length < (Number(pagination.totalAuditLogs) || 0)) {
      historyIsPartial = true;
    }

    for (const record of records) {
      if (AUDIT_ACTIONS.has(record.action)) auditLogs.set(record.id, record);
    }
  }

  const candidates = [...auditLogs.values()].filter((record) => record.notificationId === notificationId);
  const auditDetails = [];

  for (let start = 0; start < candidates.length; start += AUDIT_DETAIL_BATCH_SIZE) {
    const batch = candidates.slice(start, start + AUDIT_DETAIL_BATCH_SIZE);
    const detailResults = await Promise.allSettled(batch.map((record) => (
      fetchJson(getAuditDetailsUrl(appId, record.id), request)
    )));

    if (request.signal.aborted) throw new Error("The request was aborted.");

    for (let index = 0; index < detailResults.length; index += 1) {
      const result = detailResults[index];
      if (result.status === "rejected") {
        errors.push("Some audit record details could not be loaded.");
        historyIsPartial = true;
        continue;
      }

      const { response, payload } = result.value;
      if ([401, 403].includes(response.status)) return { redirectToLogin: true };
      if (!response.ok || payload?.success === false || !payload?.data || typeof payload.data !== "object") {
        errors.push("Some audit record details could not be loaded.");
        historyIsPartial = true;
        continue;
      }

      const detail = payload.data;
      if (
        detail.notificationId !== notificationId
        || detail.id !== batch[index].id
        || detail.action !== batch[index].action
      ) {
        errors.push("Some audit records did not match the requested notification.");
        historyIsPartial = true;
        continue;
      }

      auditDetails.push(detail);
    }
  }

  const matchingReplayEvents = auditDetails.filter((record) => (
    record.action === "DLQ_REPLAY" && record.metadata?.deadLetterId === deadLetter.id
  ));
  const unmatchedReplayEvents = auditDetails.filter((record) => (
    record.action === "DLQ_REPLAY" && record.metadata?.deadLetterId !== deadLetter.id
  ));
  if (unmatchedReplayEvents.length > 0) {
    historyIsPartial = true;
    errors.push("Some replay audit records could not be verified as belonging to this dead letter and were omitted.");
  }

  const replayAttemptNumbers = matchingReplayEvents
    .map((record) => getAttemptNumber(record.metadata))
    .filter((attemptNumber) => attemptNumber !== null);
  const firstReplayAttempt = replayAttemptNumbers.length > 0 ? Math.min(...replayAttemptNumbers) : null;
  const initialAttemptCount = Number(deadLetter.attemptCount);
  let missingAttemptMetadata = false;

  const events = auditDetails.filter((record) => {
    if (record.action === "DELIVERY_DLQ") return true;
    if (record.action === "DLQ_REPLAY") return record.metadata?.deadLetterId === deadLetter.id;

    const attemptNumber = getAttemptNumber(record.metadata);
    if (attemptNumber === null) {
      missingAttemptMetadata = true;
      return false;
    }

    const belongsToOriginalDelivery = attemptNumber <= initialAttemptCount;
    const belongsToReplay = firstReplayAttempt !== null && attemptNumber >= firstReplayAttempt;
    return belongsToOriginalDelivery || belongsToReplay;
  }).sort((first, second) => {
    const firstTimestamp = new Date(first.created_at).getTime();
    const secondTimestamp = new Date(second.created_at).getTime();
    return firstTimestamp - secondTimestamp;
  });

  if (missingAttemptMetadata) {
    historyIsPartial = true;
    errors.push("Some lifecycle audit records did not include an attempt number and could not be linked safely.");
  }

  const warning = historyIsPartial
    ? totalRecords > AUDIT_PAGE_SIZE
      ? "This history may be incomplete. Only the latest 100 notification audit records were inspected, along with matching DLQ/replay records."
      : "This history may be incomplete. Some audit records could not be loaded or safely correlated to this dead letter."
    : "";

  return {
    events,
    totalRecords,
    loadedRecords: candidates.length,
    error: errors.length > 0 ? [...new Set(errors)].join(" ") : "",
    warning,
  };
}

export async function loader({ request, params }) {
  const { appId, deadLetterId } = params;

  if (!appId || !deadLetterId) {
    return data(getEmptyResult("Both an application ID and dead letter ID are required."));
  }

  if (!API_URI) {
    return data(getEmptyResult("The application service is not configured."));
  }

  const apiUrl = `${API_URI.replace(/\/+$/, "")}/api/v1/DLQ/application/${encodeURIComponent(appId)}/${encodeURIComponent(deadLetterId)}`;

  try {
    const { response, payload } = await fetchJson(apiUrl, request);

    if ([401, 403].includes(response.status)) return redirect("/login");

    if (response.status === 404) {
      return data({
        deadLetter: null,
        error: payload?.message || "This dead letter could not be found in the selected application.",
        notFound: true,
        auditHistory: { events: [], totalRecords: 0, loadedRecords: 0, error: "", warning: "" },
      });
    }

    if (!response.ok || payload?.success === false) {
      return data(getEmptyResult(payload?.message || `Could not load dead letter details (HTTP ${response.status}).`));
    }

    const deadLetter = payload?.data;
    if (!deadLetter || typeof deadLetter !== "object" || Array.isArray(deadLetter)) {
      return data(getEmptyResult("The service returned invalid dead letter details."));
    }

    const auditHistory = await loadDeadLetterAuditHistory(request, appId, deadLetter);
    if (auditHistory.redirectToLogin) return redirect("/login");

    return data({
      deadLetter,
      error: "",
      notFound: false,
      auditHistory,
    });
  } catch (error) {
    if (request.signal.aborted) throw error;

    const detail = error instanceof Error ? error.message : "Unknown network error";
    return data(getEmptyResult(`Unable to load dead letter details: ${detail}`));
  }
}

export function HydrateFallback() {
  return <EventDetailsSkeleton />;
}

export default function DeadLetterDetailsRoute() {
  const { appId, application } = useOutletContext();
  const { deadLetter, error, notFound, auditHistory } = useLoaderData();
  const revalidator = useRevalidator();

  return (
    <DeadLetterDetailsPanel
      appId={appId}
      application={application}
      deadLetter={deadLetter}
      auditHistory={auditHistory}
      error={error}
      notFound={notFound}
      isRetrying={revalidator.state !== "idle"}
      onRetry={() => revalidator.revalidate()}
    />
  );
}
