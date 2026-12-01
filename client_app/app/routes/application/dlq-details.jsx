import { data, redirect, useLoaderData, useOutletContext, useRevalidator } from "react-router";
import DeadLetterDetailsPanel from "../../components/application/DeadLetterDetailsPanel.jsx";
import EventDetailsSkeleton from "../../components/application/EventDetailsSkeleton.jsx";
import { API_URI, fetchJson } from "./shared.js";

function getEmptyResult(message = "") {
  return {
    deadLetter: null,
    error: message,
    notFound: false,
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
      });
    }

    if (!response.ok || payload?.success === false) {
      return data(getEmptyResult(payload?.message || `Could not load dead letter details (HTTP ${response.status}).`));
    }

    const deadLetter = payload?.data;
    if (!deadLetter || typeof deadLetter !== "object" || Array.isArray(deadLetter)) {
      return data(getEmptyResult("The service returned invalid dead letter details."));
    }

    return data({
      deadLetter,
      error: "",
      notFound: false,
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
  const { deadLetter, error, notFound } = useLoaderData();
  const revalidator = useRevalidator();

  return (
    <DeadLetterDetailsPanel
      appId={appId}
      application={application}
      deadLetter={deadLetter}
      error={error}
      notFound={notFound}
      isRetrying={revalidator.state !== "idle"}
      onRetry={() => revalidator.revalidate()}
    />
  );
}
