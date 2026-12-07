import { data, redirect, useLoaderData, useOutletContext, useRevalidator } from "react-router";
import NotificationDetailsPanel from "../../components/application/NotificationDetailsPanel.jsx";
import EventDetailsSkeleton from "../../components/application/EventDetailsSkeleton.jsx";
import { API_URI, fetchJson } from "./shared.js";

function getEmptyResult(message = "") {
  return {
    notification: null,
    notificationError: message,
    notificationNotFound: false,
    deadLetter: null,
    deadLetterError: "",
  };
}

export async function loader({ request, params }) {
  const { appId, notificationId } = params;

  if (!appId || !notificationId) {
    return data(getEmptyResult("Both an application ID and notification ID are required."));
  }

  if (!API_URI) {
    return data(getEmptyResult("The application service is not configured."));
  }

  const apiUrl = `${API_URI.replace(/\/+$/, "")}/api/v1/notification/${encodeURIComponent(appId)}/${encodeURIComponent(notificationId)}`;

  try {
    const { response, payload } = await fetchJson(apiUrl, request);

    if ([401, 403].includes(response.status)) return redirect("/login");

    if (response.status === 404) {
      return data({
        notification: null,
        notificationError: payload?.message || "This notification could not be found in the selected application.",
        notificationNotFound: true,
      });
    }

    if (!response.ok || payload?.success === false) {
      const statusMessage = `Notification request failed with HTTP ${response.status}.`;
      return data(getEmptyResult(payload?.message || statusMessage));
    }

    const notification = payload?.data;

    if (!notification || typeof notification !== "object" || Array.isArray(notification)) {
      return data(getEmptyResult("The service returned an invalid notification response."));
    }

    let deadLetter = null;
    let deadLetterError = "";
    const deadLetterId = notification.deadLetter?.id;

    if (deadLetterId) {
      const deadLetterUrl = `${API_URI.replace(/\/+$/, "")}/api/v1/DLQ/application/${encodeURIComponent(appId)}/${encodeURIComponent(deadLetterId)}`;

      try {
        const deadLetterResult = await fetchJson(deadLetterUrl, request);
        if ([401, 403].includes(deadLetterResult.response.status)) return redirect("/login");

        if (!deadLetterResult.response.ok
          || deadLetterResult.payload?.success === false
          || deadLetterResult.payload?.data?.id !== deadLetterId) {
          deadLetterError = deadLetterResult.payload?.message || "Could not load the related dead letter details.";
        } else {
          deadLetter = deadLetterResult.payload.data;
        }
      } catch (error) {
        if (request.signal.aborted) throw error;
        deadLetterError = "Unable to connect to the dead letter service. Try again.";
      }
    }

    return data({
      notification,
      notificationError: "",
      notificationNotFound: false,
      deadLetter,
      deadLetterError,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown network error";
    return data(getEmptyResult(`Unable to load notification details: ${message}`));
  }
}

export function HydrateFallback() {
  return <EventDetailsSkeleton />;
}

export default function NotificationDetailsRoute() {
  const { appId, application } = useOutletContext();
  const { notification, notificationError, notificationNotFound, deadLetter, deadLetterError } = useLoaderData();
  const revalidator = useRevalidator();

  return (
    <NotificationDetailsPanel
      appId={appId}
      application={application}
      notification={notification}
      deadLetter={deadLetter}
      deadLetterError={deadLetterError}
      error={notificationError}
      notFound={notificationNotFound}
      isRetrying={revalidator.state !== "idle"}
      onRetry={() => revalidator.revalidate()}
    />
  );
}
