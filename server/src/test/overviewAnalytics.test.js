import assert from "node:assert/strict";
import test from "node:test";
import { createChannelPerformance, createStatusDistribution, getOutcomeCounts, getPreviousPeriod } from "../services/overviewAnalytics.services.js";
import { parseOverviewFilters } from "../services/overviewAnalytics.validation.js";

test("valid overview filters default timezone and choose hourly for a 24-hour range", () => {
  const filters = parseOverviewFilters({
    from: "2026-12-05T00:00:00Z",
    to: "2026-12-06T00:00:00Z",
  });

  assert.equal(filters.timezone, "UTC");
  assert.equal(filters.interval, "hourly");
});

test("valid overview filters choose daily for ranges longer than 48 hours", () => {
  const filters = parseOverviewFilters({
    from: "2026-11-06T00:00:00Z",
    to: "2026-12-05T00:00:00Z",
    timezone: "Asia/Kolkata",
  });

  assert.equal(filters.timezone, "Asia/Kolkata");
  assert.equal(filters.interval, "daily");
});

test("overview filters reject invalid dates, ranges, timezones, and intervals", () => {
  const base = {
    from: "2026-12-01T00:00:00Z",
    to: "2026-12-02T00:00:00Z",
  };

  assert.throws(() => parseOverviewFilters({ ...base, from: "2026-02-30T00:00:00Z" }));
  assert.throws(() => parseOverviewFilters({ ...base, to: base.from }));
  assert.throws(() => parseOverviewFilters({ ...base, timezone: "Not/AZone" }));
  assert.throws(() => parseOverviewFilters({ ...base, interval: "weekly" }));
  assert.throws(() => parseOverviewFilters({ ...base, interval: "hourly", to: "2026-12-04T00:00:00Z" }));
  assert.throws(() => parseOverviewFilters({ from: base.from }));
});

test("previous comparison range immediately precedes the requested range with equal duration", () => {
  const from = new Date("2026-12-01T12:30:00Z");
  const to = new Date("2026-12-08T12:30:00Z");
  const previous = getPreviousPeriod(from, to);

  assert.equal(previous.to.toISOString(), from.toISOString());
  assert.equal(previous.to.getTime() - previous.from.getTime(), to.getTime() - from.getTime());
});

test("terminal outcome aggregates count successful and failed notifications by latest action group", () => {
  const counts = getOutcomeCounts([
    { action: "DELIVERY_ATTEMPT_SUCCEEDED", count: 3 },
    { action: "DELIVERY_DLQ", count: 2 },
    { action: "DELIVERY_ATTEMPT_FAILED", count: 9 },
  ]);

  assert.deepEqual(counts, { successful: 3, failed: 2 });
});

test("channel performance includes all channel types and does not invent rates without outcomes", () => {
  const performance = createChannelPerformance(
    new Map([["EMAIL", 5], ["WEBHOOK", 2]]),
    [
      { channelType: "EMAIL", action: "DELIVERY_ATTEMPT_SUCCEEDED", count: 3 },
      { channelType: "EMAIL", action: "DELIVERY_DLQ", count: 1 },
    ],
  );

  assert.deepEqual(performance.map(({ channelType }) => channelType), ["EMAIL", "SMS", "PUSH", "WEBHOOK"]);
  assert.equal(performance[0].successRate, 75);
  assert.equal(performance[1].successRate, null);
  assert.equal(performance[3].totalNotifications, 2);
  assert.equal(performance[3].successfulNotifications, 0);
  assert.equal(performance[3].failedNotifications, 0);
  assert.equal(performance[3].successRate, null);
});

test("notification status distribution includes all statuses with zero counts", () => {
  const distribution = createStatusDistribution([
    { status: "SENT", count: 4 },
    { status: "PENDING", count: 1 },
  ]);

  assert.deepEqual(distribution.map(({ status }) => status), [
    "PENDING", "QUEUED", "PROCESSING", "SENT", "FAILED", "CANCELLED",
  ]);
  assert.equal(distribution[0].count, 1);
  assert.equal(distribution[1].count, 0);
  assert.equal(distribution[3].count, 4);
});
