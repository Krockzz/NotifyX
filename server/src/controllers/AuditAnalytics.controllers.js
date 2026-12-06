import prisma from "../DB/index.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ISO_DATETIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/i;
const SEVEN_DAYS_IN_MILLISECONDS = 7 * 24 * 60 * 60 * 1000;
const MAX_ZERO_FILLED_BUCKETS = 10_000;

function requireUuid(value, label) {
  if (typeof value !== "string" || !UUID_PATTERN.test(value)) {
    throw new ApiError(400, `${label} must be a valid ID`);
  }
}

function parseDateInput(value, parameterName) {
  if (value === undefined) return null;

  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ApiError(400, `Invalid ${parameterName} date`);
  }

  const normalizedValue = value.trim();
  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(normalizedValue);

  if (isDateOnly) {
    const date = new Date(`${normalizedValue}T00:00:00.000Z`);
    if (
      Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== normalizedValue
    ) {
      throw new ApiError(400, `Invalid ${parameterName} date`);
    }

    return { date, isDateOnly: true };
  }

  if (!ISO_DATETIME_PATTERN.test(normalizedValue)) {
    throw new ApiError(400, `Invalid ${parameterName} date`);
  }

  const datePart = normalizedValue.slice(0, 10);
  const calendarDate = new Date(`${datePart}T00:00:00.000Z`);
  if (
    Number.isNaN(calendarDate.getTime()) ||
    calendarDate.toISOString().slice(0, 10) !== datePart
  ) {
    throw new ApiError(400, `Invalid ${parameterName} date`);
  }

  const date = new Date(normalizedValue);
  if (Number.isNaN(date.getTime())) {
    throw new ApiError(400, `Invalid ${parameterName} date`);
  }

  return { date, isDateOnly: false };
}

function createDateRange(query, now = new Date()) {
  const requestedFrom = parseDateInput(query.from, "from");
  const requestedTo = parseDateInput(query.to, "to");

  let fromDate;
  let toInclusive;
  let toExclusive;

  if (!requestedFrom && !requestedTo) {
    toInclusive = now;
    fromDate = new Date(now.getTime() - SEVEN_DAYS_IN_MILLISECONDS);
    toExclusive = new Date(now.getTime() + 1);
  } else {
    if (requestedFrom) {
      fromDate = requestedFrom.date;
    }

    if (requestedTo) {
      if (requestedTo.isDateOnly) {
        toExclusive = new Date(requestedTo.date.getTime());
        toExclusive.setUTCDate(toExclusive.getUTCDate() + 1);
        toInclusive = new Date(toExclusive.getTime() - 1);
      } else {
        toInclusive = requestedTo.date;
        toExclusive = new Date(toInclusive.getTime() + 1);
      }
    } else {
      toInclusive = now;
      toExclusive = new Date(now.getTime() + 1);
    }

    if (!fromDate) {
      fromDate = new Date(toInclusive.getTime() - SEVEN_DAYS_IN_MILLISECONDS);
    }
  }

  if (fromDate.getTime() > toInclusive.getTime()) {
    throw new ApiError(400, "The from date must be on or before the to date");
  }

  const interval = toExclusive.getTime() - fromDate.getTime() <= 48 * 60 * 60 * 1000
    ? "hourly"
    : "daily";

  return {
    fromDate,
    toInclusive,
    toExclusive,
    interval,
    bucketUnit: interval === "hourly" ? "hour" : "day",
  };
}

async function findOwnedApplication(appId, userId) {
  const application = await prisma.application.findFirst({
    where: {
      id: appId,
      userId,
    },
    select: {
      id: true,
    },
  });

  if (!application) {
    throw new ApiError(404, "Application not found");
  }

  return application;
}

function countForStatus(statusCounts, expectedStatus) {
  const statusGroup = statusCounts.find(({ status }) => status === expectedStatus);
  return statusGroup?._count._all ?? 0;
}

function getBucketStart(date, bucketUnit) {
  const bucketDate = new Date(date);
  bucketDate.setUTCMinutes(0, 0, 0);

  if (bucketUnit === "day") {
    bucketDate.setUTCHours(0, 0, 0, 0);
  }

  return bucketDate;
}

function formatUtcTimestampForDatabase(date) {
  return date.toISOString().replace("T", " ").replace("Z", "");
}

function buildActivityTrend(groupedBuckets, fromDate, toInclusive, bucketUnit) {
  const groupedCounts = new Map(
    groupedBuckets.map(({ bucket, count }) => [
      new Date(bucket).toISOString(),
      Number(count),
    ]),
  );

  const firstBucket = getBucketStart(fromDate, bucketUnit);
  const lastBucket = getBucketStart(toInclusive, bucketUnit);
  const intervalMilliseconds = bucketUnit === "hour"
    ? 60 * 60 * 1000
    : 24 * 60 * 60 * 1000;
  const bucketCount = Math.floor(
    (lastBucket.getTime() - firstBucket.getTime()) / intervalMilliseconds,
  ) + 1;

  if (bucketCount > MAX_ZERO_FILLED_BUCKETS) {
    return [...groupedCounts.entries()].map(([bucket, count]) => ({ bucket, count }));
  }

  const activityTrend = [];
  for (let index = 0; index < bucketCount; index += 1) {
    const bucketDate = new Date(
      firstBucket.getTime() + index * intervalMilliseconds,
    );
    const bucket = bucketDate.toISOString();

    activityTrend.push({
      bucket,
      count: groupedCounts.get(bucket) ?? 0,
    });
  }

  return activityTrend;
}

const getAuditAnalytics = asyncHandler(async (req, res) => {
  const { appId } = req.params;
  requireUuid(appId, "Application ID");

  const application = await findOwnedApplication(appId, req.user.id);
  const dateRange = createDateRange(req.query);
  const where = {
    appId: application.id,
    created_at: {
      gte: dateRange.fromDate,
      lt: dateRange.toExclusive,
    },
  };
  const fromTimestamp = formatUtcTimestampForDatabase(dateRange.fromDate);
  const toTimestampExclusive = formatUtcTimestampForDatabase(dateRange.toExclusive);

  const [statusGroups, actionGroups, trendGroups, channelGroups] = await Promise.all([
    prisma.auditLedger.groupBy({
      by: ["status"],
      where,
      _count: { _all: true },
      orderBy: { status: "asc" },
    }),
    prisma.auditLedger.groupBy({
      by: ["action"],
      where,
      _count: { _all: true },
      orderBy: { action: "asc" },
    }),
    prisma.$queryRaw`
      SELECT
        date_trunc(${dateRange.bucketUnit}, "created_at") AS "bucket",
        COUNT(*)::int AS "count"
      FROM "AuditLedger"
      WHERE "appId" = ${application.id}
        AND "created_at" >= CAST(${fromTimestamp} AS TIMESTAMP(3))
        AND "created_at" < CAST(${toTimestampExclusive} AS TIMESTAMP(3))
      GROUP BY 1
      ORDER BY 1 ASC
    `,
    prisma.$queryRaw`
      SELECT
        COALESCE(
          notification."channelType"::text,
          audit."metadata"->>'channelType',
          audit."metadata"->>'channel'
        ) AS "channelType",
        COUNT(*)::int AS "count"
      FROM "AuditLedger" AS audit
      LEFT JOIN "Notification" AS notification
        ON notification."id" = audit."notificationId"
      WHERE audit."appId" = ${application.id}
        AND audit."created_at" >= CAST(${fromTimestamp} AS TIMESTAMP(3))
        AND audit."created_at" < CAST(${toTimestampExclusive} AS TIMESTAMP(3))
        AND COALESCE(
          notification."channelType"::text,
          audit."metadata"->>'channelType',
          audit."metadata"->>'channel'
        ) IS NOT NULL
      GROUP BY 1
      ORDER BY 2 DESC, 1 ASC
    `,
  ]);

  const totalActivities = statusGroups.reduce(
    (total, group) => total + group._count._all,
    0,
  );

  const data = {
    filters: {
      from: dateRange.fromDate.toISOString(),
      to: dateRange.toInclusive.toISOString(),
      interval: dateRange.interval,
    },
    summary: {
      totalActivities,
      successfulActivities: countForStatus(statusGroups, "SUCCESS"),
      failedActivities: countForStatus(statusGroups, "FAILED"),
      queuedActivities: countForStatus(statusGroups, "QUEUED"),
      processingActivities: countForStatus(statusGroups, "PROCESSING"),
    },
    activityTrend: buildActivityTrend(
      trendGroups,
      dateRange.fromDate,
      dateRange.toInclusive,
      dateRange.bucketUnit,
    ),
    actionDistribution: actionGroups.map(({ action, _count }) => ({
      action,
      count: _count._all,
    })),
    statusDistribution: statusGroups.map(({ status, _count }) => ({
      status,
      count: _count._all,
    })),
    channelDistribution: channelGroups.map(({ channelType, count }) => ({
      channelType,
      count: Number(count),
    })),
  };

  return res.status(200).json(
    new ApiResponse(200, data, "Audit analytics fetched successfully"),
  );
});

export { getAuditAnalytics };
