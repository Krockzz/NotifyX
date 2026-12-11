import { data, redirect, useLoaderData } from "react-router";
import { SettingsPanel } from "../../components/application/ApplicationDetailPanels.jsx";
import { API_URI, fetchJson, getCookieHeaders } from "./shared.js";

export async function loader({ request, params }) {
  const appId = params.appId;

  if (!appId) {
    return data({ application: null, error: "An application ID is required." });
  }
  if (!API_URI) {
    return data({ application: null, error: "The application service is not configured." });
  }

  try {
    const url = `${API_URI.replace(/\/+$/, "")}/api/v1/applications/getApp/${encodeURIComponent(appId)}`;
    const { response, payload } = await fetchJson(url, request);

    if ([401, 403].includes(response.status)) return redirect("/login");
    if (!response.ok || payload?.success === false || !payload?.data) {
      return data({
        application: null,
        error: payload?.message || "Could not load application settings.",
      });
    }

    return data({ application: payload.data, error: "" });
  } catch {
    return data({ application: null, error: "Unable to connect to the application service. Try again." });
  }
}

export async function action({ request, params }) {
  const appId = params.appId;
  const formData = await request.formData();
  const appName = String(formData.get("appName") || "").trim();
  const activeValue = String(formData.get("isActive") || "");

  if (!appId) {
    return data({ success: false, message: "An application ID is required." }, { status: 400 });
  }
  if (!appName) {
    return data({ success: false, message: "Application name cannot be empty." }, { status: 400 });
  }
  if (!["true", "false"].includes(activeValue)) {
    return data({ success: false, message: "Choose a valid application status." }, { status: 400 });
  }
  if (!API_URI) {
    return data({ success: false, message: "The application service is not configured." }, { status: 500 });
  }

  try {
    const url = `${API_URI.replace(/\/+$/, "")}/api/v1/applications/updateApp/${encodeURIComponent(appId)}`;
    const response = await fetch(url, {
      method: "POST",
      headers: getCookieHeaders(request, true),
      credentials: "include",
      body: JSON.stringify({ appName, isActive: activeValue === "true" }),
    });

    if ([401, 403].includes(response.status)) return redirect("/login");

    const payload = await response.json().catch(() => null);
    if (!response.ok || payload?.success === false || !payload?.data) {
      return data({
        success: false,
        message: payload?.message || `Could not save application settings (HTTP ${response.status}).`,
      }, { status: response.status || 500 });
    }

    return data({
      success: true,
      application: payload.data,
      message: payload.message || "Application settings saved.",
    });
  } catch {
    return data({
      success: false,
      message: "Unable to connect to the application service. Try again.",
    }, { status: 502 });
  }
}

export default function SettingsRoute() {
  const { application, error } = useLoaderData();

  return <SettingsPanel application={application} applicationError={error} />;
}
