
import { test } from "node:test";
import assert from "node:assert/strict";
import { HttpClient } from "../src/client.js";

test("HttpClient sends an authenticated POST request", async (t) => {
  let capturedRequest;

  t.mock.method(globalThis, "fetch", async (url, options) => {
    capturedRequest = { url, options };

    return {
      ok: true,
      status: 201,
      json: async () => ({
        success: true,
        message: "Event created successfully",
      }),
    };
  });

  const client = new HttpClient({
    apiKey: "test-api-key",
    baseURL: "http://localhost:5000/api/v1",
  });

  const result = await client.post("/events", {
    eventCode: "ORDER_CREATED",
    payload: { orderId: "order_700" },
  });

  assert.equal(
    capturedRequest.url,
    "http://localhost:5000/api/v1/events"
  );

  assert.equal(capturedRequest.options.method, "POST");

  assert.equal(
    capturedRequest.options.headers.Authorization,
    "Bearer test-api-key"
  );

  assert.deepEqual(
    JSON.parse(capturedRequest.options.body),
    {
      eventCode: "ORDER_CREATED",
      payload: { orderId: "order_700" },
    }
  );

  assert.equal(result.success, true);
});

test("HttpClient throws NotifyXError when API returns an error", async (t) => {
  t.mock.method(globalThis, "fetch", async () => ({
    ok: false,
    status: 401,
    json: async () => ({
      message: "Invalid API key",
    }),
  }));

  const client = new HttpClient({
    apiKey: "invalid-key",
    baseURL: "http://localhost:5000/api/v1",
  });

  await assert.rejects(
    client.post("/events", {
      eventCode: "ORDER_CREATED",
      payload: { orderId: "order_700" },
    }),
    (error) => {
      assert.equal(error.name, "NotifyXError");
      assert.equal(error.message, "Invalid API key");
      assert.equal(error.statusCode, 401);
      assert.equal(error.code, "API_ERROR");

      return true;
    }
  );
});

test("HttpClient throws NotifyXError when network request fails", async (t) => {
  t.mock.method(globalThis, "fetch", async () => {
    throw new TypeError("fetch failed");
  });

  const client = new HttpClient({
    apiKey: "test-api-key",
    baseURL: "http://localhost:5000/api/v1",
  });

  await assert.rejects(
    client.post("/events", {
      eventCode: "ORDER_CREATED",
      payload: { orderId: "order_700" },
    }),
    (error) => {
      assert.equal(error.name, "NotifyXError");
      assert.equal(error.message, "Unable to connect to NotifyX.");
      assert.equal(error.code, "NETWORK_ERROR");
      assert.equal(error.statusCode, null);
      assert.ok(error.cause);

      return true;
    }
  );
});

test("HttpClient handles invalid JSON responses", async (t) => {
  t.mock.method(globalThis, "fetch", async () => ({
    ok: true,
    status: 200,
    json: async () => {
      throw new SyntaxError("Unexpected token");
    },
  }));

  const client = new HttpClient({
    apiKey: "test-api-key",
    baseURL: "http://localhost:5000/api/v1",
  });

  await assert.rejects(
    client.post("/events", {
      eventCode: "ORDER_CREATED",
      payload: { orderId: "order_700" },
    }),
    (error) => {
      assert.equal(error.name, "NotifyXError");
      assert.equal(error.code, "INVALID_RESPONSE");
      assert.equal(error.statusCode, 200);
      assert.ok(error.cause);

      return true;
    }
  );
});

test("HttpClient handles API errors with null response data", async (t) => {
  t.mock.method(globalThis, "fetch", async () => ({
    ok: false,
    status: 500,
    json: async () => null,
  }));

  const client = new HttpClient({
    apiKey: "test-api-key",
    baseURL: "http://localhost:5000/api/v1",
  });

  await assert.rejects(
    client.post("/events", {
      eventCode: "ORDER_CREATED",
      payload: { orderId: "order_700" },
    }),
    (error) => {
      assert.equal(error.name, "NotifyXError");
      assert.equal(error.statusCode, 500);
      assert.equal(error.code, "API_ERROR");
      assert.equal(
        error.message,
        "Request failed with status 500"
      );

      return true;
    }
  );
});


test("HttpClient rejects circular request bodies", async () => {
  const client = new HttpClient({
    apiKey: "test-api-key",
    baseURL: "http://localhost:5000/api/v1",
  });

  const payload = {};
  payload.self = payload;

  await assert.rejects(
    client.post("/events", payload),
    (error) => {
      assert.equal(error.name, "NotifyXError");
      assert.equal(error.code, "INVALID_REQUEST_BODY");
      assert.equal(
        error.message,
        "Unable to serialize the request body."
      );
      assert.ok(error.cause);

      return true;
    }
  );
});



test("HttpClient rejects BigInt request bodies", async () => {
  const client = new HttpClient({
    apiKey: "test-api-key",
    baseURL: "http://localhost:5000/api/v1",
  });

  await assert.rejects(
    client.post("/events", {
      eventCode: "ORDER_CREATED",
      payload: {
        orderId: 700n,
      },
    }),
    (error) => {
      assert.equal(error.name, "NotifyXError");
      assert.equal(error.code, "INVALID_REQUEST_BODY");
      assert.equal(
        error.message,
        "Unable to serialize the request body."
      );
      assert.ok(error.cause);

      return true;
    }
  );
});


