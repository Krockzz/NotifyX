import { data, redirect, useLoaderData, useOutletContext } from "react-router";
import DeadLettersPanel, { DeadLettersSkeleton } from "../../components/application/DeadLettersPanel.jsx";
import { API_URI, fetchJson } from "./shared.js";

const DEFAULT_PAGE_SIZE = 10;
const PAGE_SIZES = new Set([10, 20, 50]);
const DEAD_LETTER_STATUSES = new Set(["PENDING", "REPLAYED", "RESOLVED"]);
const CHANNEL_TYPES = new Set(["EMAIL", "SMS", "PUSH", "WEBHOOK"]);

function readPositiveInteger(value, fallback) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : fallback;
}

function createEmptyResult(
  { appId, page, pageSize, status, channelType, search, from, to },
  error = "",
  analyticsError = "",
) {
  return {
    appId,
    deadLetters: [],
    analytics: null,
    pagination: {
      page,
      limit: pageSize,
      totalCount: 0,
      totalPages: 0,
    },
    filters: { page, pageSize, status, channelType, search, from, to },
    error,
    analyticsError,
  };
}

function isAnalyticsResponse(value) {
  const hasCount = (count) => typeof count === "number" && Number.isInteger(count) && count >= 0;
  const statuses = ["PENDING", "REPLAYED", "RESOLVED"];
  const channels = ["EMAIL", "SMS", "PUSH", "WEBHOOK"];

  return Boolean(value)
    && hasCount(value.totalCount)
    && statuses.every((status) => hasCount(value.countsByStatus?.[status]))
    && channels.every((channel) => hasCount(value.countsByChannel?.[channel]))
    && Number(value.recentEntries?.windowDays) === 7
    && hasCount(value.recentEntries?.count)
    && typeof value.recentEntries?.from === "string"
    && typeof value.recentEntries?.to === "string";
}

export async function loader({ request, params }) {
  const { appId } = params;
  const searchParams = new URL(request.url).searchParams;
  const page = readPositiveInteger(searchParams.get("page"), 1);
  const requestedPageSize = readPositiveInteger(searchParams.get("limit"), DEFAULT_PAGE_SIZE);
  const pageSize = PAGE_SIZES.has(requestedPageSize) ? requestedPageSize : DEFAULT_PAGE_SIZE;
  const requestedStatus = searchParams.get("status") || "";
  const requestedChannel = searchParams.get("channelType") || "";
  const status = DEAD_LETTER_STATUSES.has(requestedStatus) ? requestedStatus : "";
  const channelType = CHANNEL_TYPES.has(requestedChannel) ? requestedChannel : "";
  const search = searchParams.get("search") || "";
  const from = searchParams.get("from") || "";
  const to = searchParams.get("to") || "";
  const filters = { appId, page, pageSize, status, channelType, search, from, to };
  const emptyResult = createEmptyResult(filters);

  if (!appId) {
    return data(createEmptyResult(filters, "An application ID is required to load dead letters."));
  }

  if (!API_URI) {
    const message = "The application service is not configured.";
    return data(createEmptyResult(filters, message, message));
  }

  const apiQuery = new URLSearchParams({
    page: String(page),
    limit: String(pageSize),
  });
  if (status) apiQuery.set("status", status);
  if (channelType) apiQuery.set("channelType", channelType);
  if (search) apiQuery.set("search", search);
  if (from) apiQuery.set("from", from);
  if (to) apiQuery.set("to", to);

  const apiBaseUrl = `${API_URI.replace(/\/+$/, "")}/api/v1/DLQ/application/${encodeURIComponent(appId)}`;
  const listUrl = `${apiBaseUrl}?${apiQuery}`;
  const analyticsUrl = `${apiBaseUrl}/analytics`;

  try {
    const [listResult, analyticsResult] = await Promise.allSettled([
      fetchJson(listUrl, request),
      fetchJson(analyticsUrl, request),
    ]);

    if (request.signal.aborted) throw new Error("The request was aborted.");

    const unauthorized = [listResult, analyticsResult].some((result) => (
      result.status === "fulfilled" && [401, 403].includes(result.value.response.status)
    ));
    if (unauthorized) return redirect("/login");

    const result = { ...emptyResult };

    if (listResult.status === "rejected") {
      result.error = listResult.reason instanceof Error
        ? `Unable to load dead letters: ${listResult.reason.message}`
        : "Unable to connect to the dead-letter service. Try again.";
    } else {
      const { response, payload } = listResult.value;
      if (!response.ok || payload?.success === false) {
        result.error = payload?.message || `Could not load dead letters (HTTP ${response.status}).`;
      } else {
        const responseData = payload?.data;
        if (!Array.isArray(responseData?.deadLetters) || !responseData?.pagination) {
          result.error = "The service returned an invalid dead-letter response.";
        } else {
          result.deadLetters = responseData.deadLetters;
          result.pagination = responseData.pagination;
        }
      }
    }

    if (analyticsResult.status === "rejected") {
      result.analyticsError = analyticsResult.reason instanceof Error
        ? `Unable to load DLQ analytics: ${analyticsResult.reason.message}`
        : "Unable to connect to DLQ analytics. Try again.";
    } else {
      const { response, payload } = analyticsResult.value;
      if (!response.ok || payload?.success === false) {
        result.analyticsError = payload?.message || `Could not load DLQ analytics (HTTP ${response.status}).`;
      } else if (!isAnalyticsResponse(payload?.data)) {
        result.analyticsError = "The service returned invalid DLQ analytics.";
      } else {
        result.analytics = payload.data;
      }
    }

    return data(result);
  } catch (error) {
    if (request.signal.aborted) throw error;

    const detail = error instanceof Error ? error.message : "Unknown network error";
    return data(createEmptyResult(filters, `Unable to load dead letters: ${detail}`, `Unable to load DLQ analytics: ${detail}`));
  }
}

export function HydrateFallback() {
  return <DeadLettersSkeleton />;
}

export default function DeadLettersRoute() {
  const { appId, application } = useOutletContext();
  const { deadLetters, analytics, pagination, filters, error, analyticsError } = useLoaderData();

  return (
    <DeadLettersPanel
      appId={appId}
      application={application}
      deadLetters={deadLetters}
      analytics={analytics}
      pagination={pagination}
      filters={filters}
      error={error}
      analyticsError={analyticsError}
    />
  );
}
