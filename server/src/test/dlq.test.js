import assert from "node:assert/strict";
import test from "node:test";
import {
  getDeadLetterAnalytics,
  getDeadLetters,
  replayDeadLetter,
} from "../DLQ/DlqReplay.services.js";
import {
  buildDeadLetterWhere,
  parseDeadLetterListQuery,
} from "../DLQ/DlqReplay.validation.js";
import {
  sanitizeDeadLetterError,
  sanitizeDeadLetterRecord,
} from "../DLQ/DlqReplay.utils.js";

const applicationId = "app-owned-by-user";

test("DLQ list query accepts existing filters and validates the page-size cap", () => {
  const query = parseDeadLetterListQuery({
    page: "2",
    limit: "100",
    status: "PENDING",
    channelType: "EMAIL",
  });

  assert.equal(query.page, 2);
  assert.equal(query.limit, 100);
  assert.equal(query.status, "PENDING");
  assert.equal(query.channelType, "EMAIL");
  assert.throws(() => parseDeadLetterListQuery({ limit: "101" }), /Invalid pagination parameters/);
  assert.throws(() => parseDeadLetterListQuery({ status: "UNKNOWN" }), /Invalid dead letter status/);
});

test("DLQ date filters accept inclusive dates and timestamps and reject invalid ranges", () => {
  const filters = parseDeadLetterListQuery({
    from: "2026-12-01",
    to: "2026-12-03",
  });

  assert.equal(filters.from.toISOString(), "2026-12-01T00:00:00.000Z");
  assert.equal(filters.to.toISOString(), "2026-12-03T23:59:59.999Z");
  assert.throws(() => parseDeadLetterListQuery({ from: "2026-02-30" }), /Invalid from date/);
  assert.throws(() => parseDeadLetterListQuery({ from: "2026-12-04T00:00:00Z", to: "2026-12-03T00:00:00Z" }), /on or before/);
});

test("DLQ where clause combines application ownership, filters, date range, and ID search", () => {
  const from = new Date("2026-12-01T00:00:00Z");
  const to = new Date("2026-12-02T00:00:00Z");
  const where = buildDeadLetterWhere({
    appId: applicationId,
    status: "PENDING",
    channelType: "EMAIL",
    from,
    to,
    search: "abc-123",
  });

  assert.equal(where.appId, applicationId);
  assert.equal(where.status, "PENDING");
  assert.equal(where.channelType, "EMAIL");
  assert.deepEqual(where.created_at, { gte: from, lte: to });
  assert.deepEqual(where.OR, ["id", "notificationId", "eventId"].map((field) => ({
    [field]: { contains: "abc-123", mode: "insensitive" },
  })));
});

test("DLQ listing applies the same application-scoped where clause to rows and count", async () => {
  const calls = [];
  const prismaClient = {
    deadLetter: {
      findMany: async (query) => {
        calls.push({ operation: "findMany", query });
        return [{ id: "dlq-1" }];
      },
      count: async (query) => {
        calls.push({ operation: "count", query });
        return 1;
      },
    },
    $transaction: async (operations) => Promise.all(operations),
  };

  const result = await getDeadLetters({
    appId: applicationId,
    page: 3,
    limit: 10,
    search: "event-1",
  }, prismaClient);

  assert.equal(result.pagination.page, 3);
  assert.equal(result.pagination.totalPages, 1);
  assert.equal(calls[0].query.skip, 20);
  assert.equal(calls[0].query.where.appId, applicationId);
  assert.equal(calls[1].query.where.appId, applicationId);
  assert.deepEqual(calls[0].query.where.OR.map((condition) => Object.keys(condition)[0]), [
    "id", "notificationId", "eventId",
  ]);
});

test("DLQ analytics includes every status and channel and scopes aggregate queries to the app", async () => {
  const now = new Date("2026-12-08T12:00:00.000Z");
  const calls = [];
  const prismaClient = {
    deadLetter: {
      count: async (query) => {
        calls.push({ operation: "count", query });
        return query.where.created_at ? 2 : 5;
      },
      groupBy: async (query) => {
        calls.push({ operation: "groupBy", query });
        return query.by[0] === "status"
          ? [{ status: "PENDING", _count: { _all: 3 } }, { status: "REPLAYED", _count: { _all: 2 } }]
          : [{ channelType: "EMAIL", _count: { _all: 4 } }];
      },
    },
    $transaction: async (operations) => Promise.all(operations),
  };

  const analytics = await getDeadLetterAnalytics(applicationId, now, prismaClient);

  assert.equal(analytics.totalCount, 5);
  assert.deepEqual(analytics.countsByStatus, { PENDING: 3, REPLAYED: 2, RESOLVED: 0 });
  assert.deepEqual(analytics.countsByChannel, { EMAIL: 4, SMS: 0, PUSH: 0, WEBHOOK: 0 });
  assert.equal(analytics.recentEntries.windowDays, 7);
  assert.equal(analytics.recentEntries.from, "2026-12-01T12:00:00.000Z");
  assert.equal(analytics.recentEntries.to, now.toISOString());
  assert.equal(analytics.recentEntries.count, 2);
  assert.ok(calls.every(({ query }) => query.where.appId === applicationId));
});

test("DLQ analytics returns zero values for an application without records", async () => {
  const emptyPrismaClient = {
    deadLetter: {
      count: async () => 0,
      groupBy: async () => [],
    },
    $transaction: async (operations) => Promise.all(operations),
  };

  const analytics = await getDeadLetterAnalytics(
    applicationId,
    new Date("2026-12-08T12:00:00.000Z"),
    emptyPrismaClient,
  );

  assert.equal(analytics.totalCount, 0);
  assert.deepEqual(analytics.countsByStatus, { PENDING: 0, REPLAYED: 0, RESOLVED: 0 });
  assert.deepEqual(analytics.countsByChannel, { EMAIL: 0, SMS: 0, PUSH: 0, WEBHOOK: 0 });
  assert.equal(analytics.recentEntries.count, 0);
});

test("DLQ error sanitization removes credentials, tokens, URLs, PII, and stack traces", () => {
  const message = "Provider rejected request: authorization: Bearer abc123, api_key=secret-value, token=opaque-token https://provider.test/path?token=abc user@example.com +1 (555) 555-1234\n    at worker (internal.js:10:2)";
  const sanitized = sanitizeDeadLetterError(message);

  assert.doesNotMatch(sanitized, /abc123|secret-value|opaque-token|provider\.test|user@example\.com|555-1234|internal\.js/);
  assert.match(sanitized, /Provider rejected request/);
  assert.match(sanitized, /\[redacted\]/);
});

test("DLQ detail sanitization covers lastError and delivery attempt errors without mutating stored data", () => {
  const record = {
    lastError: "password=hunter2",
    notification: {
      deliveryAttempts: [{ errorReason: "token=abc" }],
    },
  };
  const responseRecord = sanitizeDeadLetterRecord(record);

  assert.equal(responseRecord.lastError, "password=[redacted]");
  assert.equal(responseRecord.notification.deliveryAttempts[0].errorReason, "token=[redacted]");
  assert.equal(record.lastError, "password=hunter2");
  assert.equal(record.notification.deliveryAttempts[0].errorReason, "token=abc");
});

test("DLQ replay remains atomic, creates the next attempt, and rejects duplicate claims", async () => {
  const writes = [];
  let claimCount = 1;
  const tx = {
    deadLetter: {
      updateMany: async (query) => {
        writes.push({ operation: "claim", query });
        return { count: claimCount };
      },
      findUnique: async () => ({
        id: "dlq-1",
        appId: applicationId,
        eventId: "event-1",
        channelType: "EMAIL",
        attemptCount: 3,
        notification: { id: "notification-1", channelType: "EMAIL" },
      }),
    },
    deliveryAttempt: {
      findFirst: async () => ({ attemptNumber: 3, provider: "mail-provider" }),
      create: async (query) => {
        writes.push({ operation: "attempt", query });
        return { id: "attempt-4" };
      },
    },
    notification: {
      update: async (query) => writes.push({ operation: "notification", query }),
    },
    auditLedger: {
      create: async (query) => writes.push({ operation: "audit", query }),
    },
    outboxEvent: {
      create: async (query) => {
        writes.push({ operation: "outbox", query });
        return { id: "outbox-1" };
      },
    },
  };
  const prismaClient = { $transaction: async (callback) => callback(tx) };

  const replay = await replayDeadLetter({ deadLetterId: "dlq-1", appId: applicationId }, prismaClient);

  assert.equal(replay.replayAttemptNumber, 4);
  assert.equal(replay.deliveryAttemptId, "attempt-4");
  assert.equal(writes[0].query.where.appId, applicationId);
  assert.equal(writes[0].query.where.status, "PENDING");
  assert.equal(writes[1].query.data.status, "PENDING");
  assert.equal(writes[2].query.data.status, "QUEUED");

  claimCount = 0;
  await assert.rejects(
    replayDeadLetter({ deadLetterId: "dlq-1", appId: applicationId }, prismaClient),
    /not found or already processed/,
  );
});
