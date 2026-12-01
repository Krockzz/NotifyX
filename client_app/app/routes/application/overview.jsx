import { data, redirect, useLoaderData, useOutletContext } from "react-router";
import ApplicationOverviewPanel, { ApplicationOverviewSkeleton } from "../../components/application/ApplicationOverviewPanel.jsx";
import { API_URI, fetchJson } from "./shared.js";

const RECENT_ITEMS_LIMIT = 5;

async function getApiResult(url, request) {
  try {
    return await fetchJson(url, request);
  } catch (error) {
    if (request.signal.aborted) throw error;
    return { error };
  }
}

function isSuccessfulResult(result) {
  return Boolean(result?.response?.ok && result.payload?.success !== false);
}

function getInitialOverviewData() {
  return {
    metrics: {
      eventTypes: null,
      enabledChannels: null,
      totalEvents: null,
      totalNotifications: null,
    },
    configuration: {
      apiKeys: null,
      entityGroups: null,
      templates: null,
    },
    recentEvents: [],
    recentNotifications: [],
    activityAvailable: false,
    error: "",
  };
}

export async function loader({ request, params }) {
  const { appId } = params;

  if (!appId) {
    return data({
      ...getInitialOverviewData(),
      error: "An application ID is required to load this overview.",
    });
  }

  if (!API_URI) {
    return data({
      ...getInitialOverviewData(),
      error: "The application service is not configured.",
    });
  }

  const apiBaseUrl = API_URI.replace(/\/+$/, "");
  const encodedAppId = encodeURIComponent(appId);
  const eventsQuery = new URLSearchParams({ page: "1", limit: String(RECENT_ITEMS_LIMIT) });
  const notificationsQuery = new URLSearchParams({ page: "1", limit: String(RECENT_ITEMS_LIMIT) });
  const initialRequests = [
    getApiResult(`${apiBaseUrl}/api/v1/eventTypes/getEventTypes/${encodedAppId}`, request),
    getApiResult(`${apiBaseUrl}/api/v1/Events/${encodedAppId}?${eventsQuery}`, request),
    getApiResult(`${apiBaseUrl}/api/v1/notification/${encodedAppId}?${notificationsQuery}`, request),
    getApiResult(`${apiBaseUrl}/api/v1/apiKey/get-api-keys/${encodedAppId}`, request),
    getApiResult(`${apiBaseUrl}/api/v1/Entity/get-entity/${encodedAppId}`, request),
  ];

  const [eventTypesResult, eventsResult, notificationsResult, apiKeysResult, entityGroupsResult] = await Promise.all(initialRequests);
  const allResults = [eventTypesResult, eventsResult, notificationsResult, apiKeysResult, entityGroupsResult];

  if (allResults.some((result) => [401, 403].includes(result.response?.status))) {
    return redirect("/login");
  }

  const eventTypesAvailable = isSuccessfulResult(eventTypesResult)
    && Array.isArray(eventTypesResult.payload?.data);
  const eventTypes = eventTypesAvailable ? eventTypesResult.payload.data : [];

  const eventConfigurationRequests = eventTypes.map(async (eventType) => {
    const eventTypeId = encodeURIComponent(eventType.id);
    const [channelsResult, templatesResult] = await Promise.all([
      getApiResult(`${apiBaseUrl}/api/v1/eventChannels/get-channels/${eventTypeId}`, request),
      getApiResult(`${apiBaseUrl}/api/v1/Templates/get-template/${eventTypeId}`, request),
    ]);

    return { channelsResult, templatesResult };
  });

  const eventConfigurationResults = await Promise.all(eventConfigurationRequests);

  if (eventConfigurationResults.some(({ channelsResult, templatesResult }) => (
    [401, 403].includes(channelsResult.response?.status)
    || [401, 403].includes(templatesResult.response?.status)
  ))) {
    return redirect("/login");
  }

  const channelResultsAvailable = eventTypesAvailable && eventConfigurationResults.every(({ channelsResult }) => (
    isSuccessfulResult(channelsResult) && Array.isArray(channelsResult.payload?.data)
  ));
  const templateResultsAvailable = eventTypesAvailable && eventConfigurationResults.every(({ templatesResult }) => (
    isSuccessfulResult(templatesResult) && Array.isArray(templatesResult.payload?.data)
  ));
  const enabledChannels = channelResultsAvailable
    ? eventConfigurationResults.reduce((total, { channelsResult }) => (
      total + channelsResult.payload.data.filter((channel) => channel.isEnabled === true).length
    ), 0)
    : null;
  const templateCount = templateResultsAvailable
    ? eventConfigurationResults.reduce((total, { templatesResult }) => total + templatesResult.payload.data.length, 0)
    : null;

  const eventsAvailable = isSuccessfulResult(eventsResult)
    && Array.isArray(eventsResult.payload?.data?.events)
    && eventsResult.payload?.data?.pagination;
  const notificationsAvailable = isSuccessfulResult(notificationsResult)
    && Array.isArray(notificationsResult.payload?.data?.notifications)
    && notificationsResult.payload?.data?.pagination;
  const apiKeysAvailable = isSuccessfulResult(apiKeysResult)
    && Array.isArray(apiKeysResult.payload?.data?.apiKeys);
  const entityGroupsAvailable = isSuccessfulResult(entityGroupsResult)
    && Array.isArray(entityGroupsResult.payload?.data);
  const apiKeys = apiKeysAvailable ? apiKeysResult.payload.data.apiKeys : [];
  const now = Date.now();
  const activeApiKeyCount = apiKeys.filter((apiKey) => {
    if (apiKey.revokedAt) return false;
    return !apiKey.expiresAt || new Date(apiKey.expiresAt).getTime() > now;
  }).length;

  return data({
    metrics: {
      eventTypes: eventTypesAvailable ? eventTypes.length : null,
      enabledChannels,
      totalEvents: eventsAvailable ? eventsResult.payload.data.pagination.totalEvents : null,
      totalNotifications: notificationsAvailable ? notificationsResult.payload.data.pagination.totalNotifications : null,
    },
    configuration: {
      apiKeys: apiKeysAvailable ? { active: activeApiKeyCount, total: apiKeys.length } : null,
      entityGroups: entityGroupsAvailable ? entityGroupsResult.payload.data.length : null,
      templates: templateCount,
    },
    recentEvents: eventsAvailable ? eventsResult.payload.data.events : [],
    recentNotifications: notificationsAvailable ? notificationsResult.payload.data.notifications : [],
    activityAvailable: Boolean(eventsAvailable || notificationsAvailable),
    error: "",
  });
}

export function HydrateFallback() {
  return <ApplicationOverviewSkeleton />;
}

export default function ApplicationOverviewRoute() {
  const { appId, application, user } = useOutletContext();
  const overviewData = useLoaderData();

  return (
    <ApplicationOverviewPanel
      appId={appId}
      application={application}
      user={user}
      overviewData={overviewData}
    />
  );
}
