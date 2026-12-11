
import { data, redirect } from "react-router";

const API_URI = import.meta.env.VITE_API_URL;

export async function action({ request, params }) {
    const cookieHeader = request.headers.get("Cookie") || "";
    const appId = params.appId;

    if (!appId) {
        return data(
            { message: "No application ID provided" },
            { status: 400 }
        );
    }

    if (!API_URI) {
        return data(
            { error: "Application service is not configured. Please try again later." },
            { status: 500 }
        );
    }

    try {
        const response = await fetch(
            `${API_URI.replace(/\/+$/, "")}/api/v1/applications/deleteApp/${encodeURIComponent(appId)}`,
            {
                method: "POST",
                credentials: "include",
                headers: {
                    "Content-Type": "application/json",
                    Accept: "application/json",
                    ...(cookieHeader && { Cookie: cookieHeader }),
                },
                body: JSON.stringify({ appId }),
            }
        );

        if ([401, 403].includes(response.status)) {
            return redirect("/login");
        }

        const result = await response.json().catch(() => null);

        if (!response.ok || result?.success === false) {
            return data(
                { error: result?.message || "Could not delete the application. Please try again." },
                { status: response.status || 400 }
            );
        }

        return redirect("/dashboard");
    } catch {
        return data(
            { error: "Unable to connect to the application service. Check your connection and try again." },
            { status: 502 }
        );
    }
}
