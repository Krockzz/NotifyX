
import { HttpClient } from "./client.js";
import { NotifyXError } from "./errors.js";


function isPlainObject(value) {
  if (value === null || typeof value !== "object") {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);

  return (
    prototype === Object.prototype ||
    prototype === null
  );
}


export class NotifyX {
  constructor(options = {}) {
    const {
      apiKey,
      baseURL = "http://localhost:5000/api/v1",
    } = options;

    if (typeof apiKey !== "string" || !apiKey.trim()) {
      throw new NotifyXError("A valid NotifyX API key is required.", {
        code: "MISSING_API_KEY",
      });
    }

    if (typeof baseURL !== "string" || !baseURL.trim()) {
      throw new NotifyXError("A valid baseURL is required.", {
        code: "INVALID_BASE_URL",
      });
    }

    let parsedURL;

    try {
      parsedURL = new URL(baseURL);
    } catch {
      throw new NotifyXError("The provided baseURL is invalid.", {
        code: "INVALID_BASE_URL",
      });
    }

    if (!["http:", "https:"].includes(parsedURL.protocol)) {
      throw new NotifyXError("baseURL must use HTTP or HTTPS.", {
        code: "INVALID_BASE_URL",
      });
    }

    this.httpClient = new HttpClient({
      apiKey,
      baseURL: baseURL.replace(/\/+$/, ""),
    });
  }

  async publishEvent({ eventCode, payload } = {}) {
    if (!eventCode || typeof eventCode !== "string") {
      throw new NotifyXError("A valid eventCode is required.", {
        code: "INVALID_EVENT_CODE",
      });
    }

    if (!isPlainObject(payload)) {
  throw new NotifyXError("Payload must be a plain object.", {
    code: "INVALID_PAYLOAD",
  });
}

    return this.httpClient.post("/events", {
      eventCode,
      payload,
    });
  }
}
