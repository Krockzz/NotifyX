# NotifyX Node.js SDK

The official Node.js SDK for integrating applications with **NotifyX**, an event-driven Notification-as-a-Service (NaaS) platform.

NotifyX allows applications to publish business events through a simple API. The platform handles event processing, notification routing, and delivery across supported notification channels.

This SDK provides a lightweight interface for publishing events to the NotifyX API without manually handling HTTP requests or authentication headers.

## Features

- **Simple Integration:** Publish application events with a straightforward SDK interface.
- **API Key Authentication:** Automatically handles Bearer token authentication.
- **Custom API Endpoint:** Configure your NotifyX API base URL.
- **Error Handling:** Provides structured errors for API failures, network issues, and invalid input.
- **Lightweight:** Built on the native Node.js Fetch API with no additional runtime dependencies.

## Requirements

- Node.js 20 or later.
- A NotifyX account or application with a valid API key.
- Access to a running NotifyX API instance.

## Installation

Install the package using npm:

```bash
npm install @bitsage03/notifyx
```

## Getting Started

### 1. Initialize the SDK

Import `NotifyX` and initialize it with your API key.

```javascript
import { NotifyX } from "@bitsage03/notifyx";

const notifyx = new NotifyX({
  apiKey: process.env.NOTIFYX_API_KEY,
  baseURL: process.env.NOTIFYX_BASE_URL
});
```

The `baseURL` option is optional. If omitted, the SDK defaults to:

```text
http://localhost:5000/api/v1
```

For production applications, configure this option with your deployed NotifyX API URL.

### 2. Publish an Event

Use `publishEvent()` to publish an application event.

```javascript
const response = await notifyx.publishEvent({
  eventCode: "ORDER_CREATED",
  payload: {
    orderId: "order_700",
    amount: 3499,
    currency: "INR",
    customer: {
      name: "Rahul Sharma",
      email: "rahul@example.com"
    }
  }
});

console.log("Event published successfully!");
console.log(response);
```

Once the event is accepted by NotifyX, the platform handles the subsequent event-processing and notification-delivery workflow.

## Configuration

The `NotifyX` constructor accepts the following options:

| Option | Type | Required | Description |
|---|---|---|---|
| `apiKey` | `string` | Yes | NotifyX application API key. |
| `baseURL` | `string` | No | Base URL of the NotifyX API. Defaults to `http://localhost:5000/api/v1`. |

Example:

```javascript
const notifyx = new NotifyX({
  apiKey: process.env.NOTIFYX_API_KEY,
  baseURL: "https://your-notifyx-api.com/api/v1"
});
```

Keep your API key secure. Do not expose it in client-side applications or commit it to version control.

## API Reference

### `new NotifyX(options)`

Creates a NotifyX SDK client.

```javascript
const notifyx = new NotifyX({
  apiKey: "your-api-key",
  baseURL: "http://localhost:5000/api/v1"
});
```

### `publishEvent({ eventCode, payload })`

Publishes an event to the NotifyX platform.

**Parameters**

| Parameter | Type | Description |
|---|---|---|
| `eventCode` | `string` | Registered event identifier configured in NotifyX. |
| `payload` | `object` | Event data associated with the application event. |

**Returns**

A Promise that resolves with the JSON response returned by the NotifyX API.

Example:

```javascript
const result = await notifyx.publishEvent({
  eventCode: "ORDER_CREATED",
  payload: {
    orderId: "order_701",
    status: "created"
  }
});
```

The SDK returns the API response without transforming its structure.

## Error Handling

The SDK exports `NotifyXError` for handling errors.

```javascript
import {
  NotifyX,
  NotifyXError
} from "@bitsage03/notifyx";
```

Example:

```javascript
try {
  const response = await notifyx.publishEvent({
    eventCode: "ORDER_CREATED",
    payload: {
      orderId: "order_700"
    }
  });

  console.log("Success:", response);

} catch (error) {
  if (error instanceof NotifyXError) {
    console.error("NotifyX Error:", error.message);
    console.error("Error Code:", error.code);
    console.error("HTTP Status:", error.statusCode);
  } else {
    console.error("Unexpected error:", error);
  }
}
```

### Error Properties

| Property | Description |
|---|---|
| `name` | Always `NotifyXError`. |
| `message` | Description of the error. |
| `code` | Machine-readable error code. |
| `statusCode` | HTTP status code when available; otherwise `null`. |
| `cause` | Original underlying error when available. |

### Error Codes

| Code | Description |
|---|---|
| `MISSING_API_KEY` | API key is missing or invalid. |
| `INVALID_BASE_URL` | The configured API base URL is invalid. |
| `INVALID_EVENT_CODE` | Event code is missing or invalid. |
| `INVALID_PAYLOAD` | Payload must be a plain JavaScript object. |
| `INVALID_REQUEST_BODY` | Request body could not be serialized. |
| `NETWORK_ERROR` | Unable to connect to the NotifyX API. |
| `INVALID_RESPONSE` | NotifyX returned an invalid JSON response. |
| `API_ERROR` | The NotifyX API returned an unsuccessful HTTP response. |

## Environment Variables

For better security and configuration management, use environment variables to store your API credentials.

Example `.env`:

```env
NOTIFYX_API_KEY=your_notifyx_api_key
NOTIFYX_BASE_URL=http://localhost:5000/api/v1
```

Load them using your preferred environment-variable solution, such as `dotenv`.

## Contributing

Contributions, suggestions, and bug reports are welcome.

If you encounter an issue or have an idea for improving the SDK, please open an issue or submit a pull request in the project repository.

## License

License information will be added before the first public release.
