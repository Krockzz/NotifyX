
import { test } from "node:test";
import assert from "node:assert/strict";
import { NotifyX } from "../src/notifyx.js";
import { NotifyXError } from "../src/errors.js";

test("NotifyX throws an error when API key is missing", () => {
  assert.throws(
    () => new NotifyX({}),
    (error) => {
      assert.ok(error instanceof NotifyXError);
      assert.equal(error.code, "MISSING_API_KEY");
      return true;
    }
  );
});

test("NotifyX rejects an invalid event code", async () => {
  const notifyx = new NotifyX({
    apiKey: "test-api-key",
  });

  await assert.rejects(
    notifyx.publishEvent({
      eventCode: "",
      payload: { orderId: "order_700" },
    }),
    (error) => {
      assert.ok(error instanceof NotifyXError);
      assert.equal(error.code, "INVALID_EVENT_CODE");
      return true;
    }
  );
});

test("NotifyX rejects an invalid payload", async () => {
  const notifyx = new NotifyX({
    apiKey: "test-api-key",
  });

  await assert.rejects(
    notifyx.publishEvent({
      eventCode: "ORDER_CREATED",
      payload: [],
    }),
    (error) => {
      assert.ok(error instanceof NotifyXError);
      assert.equal(error.code, "INVALID_PAYLOAD");
      return true;
    }
  );
});

test("NotifyX successfully publishes an event", async (t) => {
  let capturedRequest;

  t.mock.method(globalThis, "fetch", async (url, options) => {
    capturedRequest = { url, options };

    return {
      ok: true,
      status: 201,
      json: async () => ({
        statusCode: 201,
        message: "Event created successfully",
        data: {
          id: "event_123",
          eventCode: "ORDER_CREATED",
        },
      }),
    };
  });

  const notifyx = new NotifyX({
    apiKey: "test-api-key",
    baseURL: "http://localhost:5000/api/v1",
  });

  const result = await notifyx.publishEvent({
    eventCode: "ORDER_CREATED",
    payload: {
      orderId: "order_700",
      amount: 2499,
    },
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
      payload: {
        orderId: "order_700",
        amount: 2499,
      },
    }
  );

  assert.equal(result.statusCode, 201);
  assert.equal(result.data.eventCode, "ORDER_CREATED");
});
