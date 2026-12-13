
import { NotifyXError } from "./errors.js";

export class HttpClient {
  constructor({ apiKey, baseURL }) {
    this.apiKey = apiKey;
    this.baseURL = baseURL.replace(/\/+$/, "");
  }

  
async post(path, body) {
  let serializedBody;

  try {
    serializedBody = JSON.stringify(body);
  } catch (error) {
    throw new NotifyXError(
      "Unable to serialize the request body.",
      {
        code: "INVALID_REQUEST_BODY",
        cause: error,
      }
    );
  }

  let response;

  try {
    response = await fetch(`${this.baseURL}${path}`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: serializedBody,
    });
  } catch (error) {
    throw new NotifyXError("Unable to connect to NotifyX.", {
      code: "NETWORK_ERROR",
      cause: error,
    });
  }

  let data;

  try {
    data = await response.json();
  } catch (error) {
    throw new NotifyXError("NotifyX returned an invalid response.", {
      statusCode: response.status,
      code: "INVALID_RESPONSE",
      cause: error,
    });
  }

  if (!response.ok) {
    const message =
      data && typeof data.message === "string"
        ? data.message
        : `Request failed with status ${response.status}`;

    throw new NotifyXError(message, {
      statusCode: response.status,
      code: "API_ERROR",
    });
  }

  return data;
}
}
