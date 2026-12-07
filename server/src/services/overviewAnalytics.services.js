import prisma from "../DB/index.js";

const CHANNEL_TYPES = ["EMAIL", "SMS", "PUSH", "WEBHOOK"];
const NOTIFICATION_STATUSES = [
  "PENDING",
  "QUEUED",
  "PROCESSING",
  "SENT",
  "FAILED",
  "CANCELLED",
];
const SUCCESS_ACTION = "DELIVERY_ATTEMPT_SUCCEEDED";
const FAILURE_ACTION = "DELIVERY_DLQ";

function formatUtcTimestamp(date) {
  return date.toISOString().replace("T", " ").replace("Z", "");
}

export function getOutcomeCounts(outcomeRows) {
  return outcomeRows.reduce((totals, row) => {
    if (row.action === SUCCESS_ACTION) {
      totals.successful += Number(row.count);
    }

    if (row.action === FAILURE_ACTION) {
      totals.failed += Number(row.count);
    }

    return totals;
  }, { successful: 0, failed: 0 });
}

export function createChannelPerformance(totalByChannel, outcomesByChannel) {
  return CHANNEL_TYPES.map((channelType) => {
    const outcomeCounts = getOutcomeCounts(
      outcomesByChannel.filter((row) => row.channelType === channelType),
    );
    const terminalOutcomes = outcomeCounts.successful + outcomeCounts.failed;

    return {
      channelType,
      totalNotifications: Number(totalByChannel.get(channelType) || 0),
      successfulNotifications: outcomeCounts.successful,
      failedNotifications: outcomeCounts.failed,
      successRate: terminalOutcomes > 0
        ? (outcomeCounts.successful / terminalOutcomes) * 100
        : null,
    };
  });
}

export function createStatusDistribution(statusGroups) {
  const countsByStatus = new Map(
    statusGroups.map(({ status, count }) => [status, Number(count)]),
  );

  return NOTIFICATION_STATUSES.map((status) => ({
    status,
    count: countsByStatus.get(status) || 0,
  }));
}

async function countEvents(appId, from, to) {
  return prisma.event.count({
    where: {
      appId,
      created_at: { gte: from, lt: to },
    },
  });
}

async function countNotifications(appId, from, to) {
  return prisma.notification.count({
    where: {
      event: { appId },
      created_at: { gte: from, lt: to },
    },
  });
}

async function getLatestFailureOutcomes(appId, from, to) {
  const fromTimestamp = formatUtcTimestamp(from);
  const toTimestamp = formatUtcTimestamp(to);

  return prisma.$queryRaw`
    WITH latest_outcome_per_notification AS (
      SELECT DISTINCT ON (audit."notificationId")
        audit."notificationId",
        audit."action",
        notification."channelType"
      FROM "AuditLedger" AS audit
      INNER JOIN "Notification" AS notification
        ON notification."id" = audit."notificationId"
      INNER JOIN "Event" AS event
        ON event."id" = notification."eventId"
      WHERE audit."appId" = ${appId}
        AND event."appId" = ${appId}
        AND audit."notificationId" IS NOT NULL
        AND audit."created_at" >= CAST(${fromTimestamp} AS TIMESTAMP(3))
        AND audit."created_at" < CAST(${toTimestamp} AS TIMESTAMP(3))
        AND audit."action" = ${FAILURE_ACTION}
        AND audit."status" = 'FAILED'
      ORDER BY audit."notificationId", audit."created_at" DESC, audit."id" DESC
    )
    SELECT
      latest."channelType"::text AS "channelType",
      latest."action" AS "action",
      COUNT(*)::int AS "count"
    FROM latest_outcome_per_notification AS latest
    GROUP BY latest."channelType", latest."action"
  `;
}

async function getSuccessfulNotificationsByChannel(appId, from, to) {
  return prisma.notification.groupBy({
    by: ["channelType"],
    where: {
      event: { appId },
      status: "SENT",
      updated_at: { gte: from, lt: to },
    },
    _count: { _all: true },
  });
}

async function getTrendBuckets(appId, from, to, timezone, interval) {
  const fromTimestamp = formatUtcTimestamp(from);
  const toTimestamp = formatUtcTimestamp(to);
  const lastIncludedTimestamp = formatUtcTimestamp(new Date(to.getTime() - 1));

  if (interval === "hourly") {
    return prisma.$queryRaw`
      WITH RECURSIVE
      bounds AS (
        SELECT
          date_trunc(
            'hour',
            CAST(${fromTimestamp} AS TIMESTAMP(3)) AT TIME ZONE 'UTC',
            ${timezone}
          ) AS first_bucket,
          date_trunc(
            'hour',
            CAST(${lastIncludedTimestamp} AS TIMESTAMP(3)) AT TIME ZONE 'UTC',
            ${timezone}
          ) AS last_bucket
      ),
      buckets(bucket) AS (
        SELECT first_bucket FROM bounds
        UNION ALL
        SELECT ((((buckets.bucket AT TIME ZONE 'UTC') + INTERVAL '1 hour') AT TIME ZONE 'UTC'))
        FROM buckets, bounds
        WHERE buckets.bucket < bounds.last_bucket
      ),
      event_counts AS (
        SELECT date_trunc('hour', event."created_at" AT TIME ZONE 'UTC', ${timezone}) AS bucket,
          COUNT(*)::int AS count
        FROM "Event" AS event
        WHERE event."appId" = ${appId}
          AND event."created_at" >= CAST(${fromTimestamp} AS TIMESTAMP(3))
          AND event."created_at" < CAST(${toTimestamp} AS TIMESTAMP(3))
        GROUP BY 1
      ),
      notification_counts AS (
        SELECT date_trunc('hour', notification."created_at" AT TIME ZONE 'UTC', ${timezone}) AS bucket,
          COUNT(*)::int AS count
        FROM "Notification" AS notification
        INNER JOIN "Event" AS event ON event."id" = notification."eventId"
        WHERE event."appId" = ${appId}
          AND notification."created_at" >= CAST(${fromTimestamp} AS TIMESTAMP(3))
          AND notification."created_at" < CAST(${toTimestamp} AS TIMESTAMP(3))
        GROUP BY 1
      ),
      success_counts AS (
        SELECT date_trunc('hour', notification."updated_at" AT TIME ZONE 'UTC', ${timezone}) AS bucket,
          COUNT(DISTINCT notification."id")::int AS count
        FROM "Notification" AS notification
        INNER JOIN "Event" AS event ON event."id" = notification."eventId"
        WHERE event."appId" = ${appId}
          AND notification."status" = 'SENT'
          AND notification."updated_at" >= CAST(${fromTimestamp} AS TIMESTAMP(3))
          AND notification."updated_at" < CAST(${toTimestamp} AS TIMESTAMP(3))
        GROUP BY 1
      )
      SELECT
        buckets.bucket AS "bucket",
        COALESCE(event_counts.count, 0)::int AS "events",
        COALESCE(notification_counts.count, 0)::int AS "notificationsCreated",
        COALESCE(success_counts.count, 0)::int AS "successfulDeliveries"
      FROM buckets
      LEFT JOIN event_counts ON event_counts.bucket = buckets.bucket
      LEFT JOIN notification_counts ON notification_counts.bucket = buckets.bucket
      LEFT JOIN success_counts ON success_counts.bucket = buckets.bucket
      ORDER BY buckets.bucket ASC
    `;
  }

  return prisma.$queryRaw`
    WITH RECURSIVE
    bounds AS (
      SELECT
        date_trunc(
          'day',
          CAST(${fromTimestamp} AS TIMESTAMP(3)) AT TIME ZONE 'UTC',
          ${timezone}
        ) AS first_bucket,
        date_trunc(
          'day',
          CAST(${lastIncludedTimestamp} AS TIMESTAMP(3)) AT TIME ZONE 'UTC',
          ${timezone}
        ) AS last_bucket
    ),
    buckets(bucket) AS (
      SELECT first_bucket FROM bounds
      UNION ALL
      SELECT (((buckets.bucket AT TIME ZONE ${timezone}) + INTERVAL '1 day') AT TIME ZONE ${timezone})
      FROM buckets, bounds
      WHERE buckets.bucket < bounds.last_bucket
    ),
    event_counts AS (
      SELECT date_trunc('day', event."created_at" AT TIME ZONE 'UTC', ${timezone}) AS bucket,
        COUNT(*)::int AS count
      FROM "Event" AS event
      WHERE event."appId" = ${appId}
        AND event."created_at" >= CAST(${fromTimestamp} AS TIMESTAMP(3))
        AND event."created_at" < CAST(${toTimestamp} AS TIMESTAMP(3))
      GROUP BY 1
    ),
    notification_counts AS (
      SELECT date_trunc('day', notification."created_at" AT TIME ZONE 'UTC', ${timezone}) AS bucket,
        COUNT(*)::int AS count
      FROM "Notification" AS notification
      INNER JOIN "Event" AS event ON event."id" = notification."eventId"
      WHERE event."appId" = ${appId}
        AND notification."created_at" >= CAST(${fromTimestamp} AS TIMESTAMP(3))
        AND notification."created_at" < CAST(${toTimestamp} AS TIMESTAMP(3))
      GROUP BY 1
    ),
    success_counts AS (
        SELECT date_trunc(
            'day', notification."updated_at" AT TIME ZONE 'UTC', ${timezone}
          ) AS bucket,
          COUNT(DISTINCT notification."id")::int AS count
        FROM "Notification" AS notification
        INNER JOIN "Event" AS event ON event."id" = notification."eventId"
        WHERE event."appId" = ${appId}
          AND notification."status" = 'SENT'
          AND notification."updated_at" >= CAST(${fromTimestamp} AS TIMESTAMP(3))
          AND notification."updated_at" < CAST(${toTimestamp} AS TIMESTAMP(3))
      GROUP BY 1
    )
    SELECT
      buckets.bucket AS "bucket",
      COALESCE(event_counts.count, 0)::int AS "events",
      COALESCE(notification_counts.count, 0)::int AS "notificationsCreated",
      COALESCE(success_counts.count, 0)::int AS "successfulDeliveries"
    FROM buckets
    LEFT JOIN event_counts ON event_counts.bucket = buckets.bucket
    LEFT JOIN notification_counts ON notification_counts.bucket = buckets.bucket
    LEFT JOIN success_counts ON success_counts.bucket = buckets.bucket
    ORDER BY buckets.bucket ASC
  `;
}

async function getNotificationStatusDistribution(appId) {
  return prisma.notification.groupBy({
    by: ["status"],
    where: { event: { appId } },
    _count: { _all: true },
  });
}

async function getChannelNotificationCounts(appId, from, to) {
  const groups = await prisma.notification.groupBy({
    by: ["channelType"],
    where: {
      event: { appId },
      created_at: { gte: from, lt: to },
    },
    _count: { _all: true },
  });

  return new Map(groups.map(({ channelType, _count }) => [channelType, _count._all]));
}

async function getPendingNotificationCount(appId) {
  return prisma.notification.count({
    where: {
      event: { appId },
      status: { in: ["PENDING", "QUEUED"] },
    },
  });
}

async function getPendingDeadLetterCount(appId) {
  return prisma.deadLetter.count({
    where: { appId, status: "PENDING" },
  });
}

export function getPreviousPeriod(from, to) {
  const periodLength = to.getTime() - from.getTime();

  return {
    from: new Date(from.getTime() - periodLength),
    to: new Date(from),
  };
}

export async function getOverviewAnalytics(appId, filters) {
  const previousPeriod = getPreviousPeriod(filters.from, filters.to);

  const [
    totalEvents,
    previousEvents,
    notificationsCreated,
    previousNotificationsCreated,
    currentFailureOutcomes,
    previousFailureOutcomes,
    trend,
    totalByChannel,
    currentSuccessfulByChannel,
    previousSuccessfulByChannel,
    statusGroups,
    pendingNotifications,
    dlqNotifications,
  ] = await Promise.all([
    countEvents(appId, filters.from, filters.to),
    countEvents(appId, previousPeriod.from, previousPeriod.to),
    countNotifications(appId, filters.from, filters.to),
    countNotifications(appId, previousPeriod.from, previousPeriod.to),
    getLatestFailureOutcomes(appId, filters.from, filters.to),
    getLatestFailureOutcomes(appId, previousPeriod.from, previousPeriod.to),
    getTrendBuckets(appId, filters.from, filters.to, filters.timezone, filters.interval),
    getChannelNotificationCounts(appId, filters.from, filters.to),
    getSuccessfulNotificationsByChannel(appId, filters.from, filters.to),
    getSuccessfulNotificationsByChannel(appId, previousPeriod.from, previousPeriod.to),
    getNotificationStatusDistribution(appId),
    getPendingNotificationCount(appId),
    getPendingDeadLetterCount(appId),
  ]);

  const currentSuccessfulCount = currentSuccessfulByChannel.reduce(
    (total, row) => total + row._count._all,
    0,
  );
  const previousSuccessfulCount = previousSuccessfulByChannel.reduce(
    (total, row) => total + row._count._all,
    0,
  );
  const currentOutcomeTotals = getOutcomeCounts([
    ...currentFailureOutcomes,
    { action: SUCCESS_ACTION, count: currentSuccessfulCount },
  ]);
  const previousOutcomeTotals = getOutcomeCounts([
    ...previousFailureOutcomes,
    { action: SUCCESS_ACTION, count: previousSuccessfulCount },
  ]);
  const successfulChannelOutcomes = currentSuccessfulByChannel.map((row) => ({
    channelType: row.channelType,
    action: SUCCESS_ACTION,
    count: row._count._all,
  }));
  const channelPerformance = createChannelPerformance(totalByChannel, [
    ...currentFailureOutcomes,
    ...successfulChannelOutcomes,
  ]);

  return {
    filters: {
      from: filters.from.toISOString(),
      to: filters.to.toISOString(),
      timezone: filters.timezone,
      interval: filters.interval,
    },
    kpis: {
      totalEvents: { current: totalEvents, previous: previousEvents },
      notificationsCreated: { current: notificationsCreated, previous: previousNotificationsCreated },
      successfulDeliveries: {
        current: currentOutcomeTotals.successful,
        previous: previousOutcomeTotals.successful,
      },
      failedDeliveries: {
        current: currentOutcomeTotals.failed,
        previous: previousOutcomeTotals.failed,
      },
      pendingNotifications: { current: pendingNotifications },
      dlqNotifications: { current: dlqNotifications },
    },
    activityTrend: trend.map((bucket) => ({
      bucket: new Date(bucket.bucket).toISOString(),
      events: Number(bucket.events),
      notificationsCreated: Number(bucket.notificationsCreated),
      successfulDeliveries: Number(bucket.successfulDeliveries),
    })),
    channelPerformance,
    notificationStatusDistribution: createStatusDistribution(statusGroups.map(({ status, _count }) => ({
      status,
      count: _count._all,
    }))),
  };
}
