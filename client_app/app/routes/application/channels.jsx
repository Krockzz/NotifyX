import { data, redirect, useLoaderData, useOutletContext } from "react-router";
import { ChannelsPanel } from "../../components/application/ApplicationDetailPanels.jsx";
import { API_URI, fetchJson } from "./shared.js";

export async function loader({ request, params }) {
  const appId = params.appId;

  if (!appId) {
    return data({ eventTypes: [], error: "An application ID is required to load channel configurations." });
  }
  if (!API_URI) {
    return data({ eventTypes: [], error: "The application service is not configured." });
  }

  try {
    const apiBaseUrl = API_URI.replace(/\/+$/, "");
    const eventTypesUrl = `${apiBaseUrl}/api/v1/eventTypes/getEventTypes/${encodeURIComponent(appId)}`;
    const eventTypesResult = await fetchJson(eventTypesUrl, request);

    if ([401, 403].includes(eventTypesResult.response.status)) return redirect("/login");
    if (!eventTypesResult.response.ok
      || eventTypesResult.payload?.success === false
      || !Array.isArray(eventTypesResult.payload?.data)) {
      return data({
        eventTypes: [],
        error: eventTypesResult.payload?.message || "Could not load Event Types for this application.",
      });
    }

    const eventTypes = eventTypesResult.payload.data;
    const channelResults = await Promise.all(eventTypes.map(async (eventType) => {
      try {
        const channelsUrl = `${apiBaseUrl}/api/v1/eventChannels/get-channels/${encodeURIComponent(eventType.id)}`;
        const result = await fetchJson(channelsUrl, request);

        if ([401, 403].includes(result.response.status)) {
          return { eventType, channels: [], error: "Authentication is required." , unauthorized: true };
        }
        if (!result.response.ok || result.payload?.success === false || !Array.isArray(result.payload?.data)) {
          return {
            eventType,
            channels: [],
            error: result.payload?.message || "Could not load channels for this Event Type.",
          };
        }

        return { eventType, channels: result.payload.data, error: "" };
      } catch {
        return {
          eventType,
          channels: [],
          error: "Unable to connect while loading this Event Type's channels.",
        };
      }
    }));

    if (channelResults.some((result) => result.unauthorized)) return redirect("/login");

    return data({
      eventTypes: channelResults,
      error: "",
    });
  } catch {
    return data({
      eventTypes: [],
      error: "Unable to connect to the application service. Try again later.",
    });
  }
}

export default function ChannelsRoute() {
  const { eventTypes, error } = useLoaderData();
  const { appId, application, user } = useOutletContext();

  return (
    <ChannelsPanel
      eventTypes={eventTypes}
      error={error}
      appId={appId}
      application={application}
      user={user}
    />
  );
}
