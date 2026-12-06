import prisma from "../DB/index.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ISO_DATETIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/i;

function requireUuid(value, label) {
  if (typeof value !== "string" || !UUID_PATTERN.test(value)) {
    throw new ApiError(400, `${label} must be a valid ID`);
  }
}

function readQueryString(value, parameterName, { maxLength } = {}) {
  if (value === undefined) return undefined;

  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ApiError(400, `Invalid ${parameterName} query parameter`);
  }

  const normalizedValue = value.trim();
  if (maxLength && normalizedValue.length > maxLength) {
    throw new ApiError(400, `${parameterName} is too long`);
  }

  return normalizedValue;
}

function parseDateFilter(value, parameterName, isEndDate = false) {
  if (value === undefined) return null;

  const dateValue = readQueryString(value, parameterName);
  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(dateValue);

  if (isDateOnly) {
    const date = new Date(`${dateValue}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== dateValue) {
      throw new ApiError(400, `Invalid ${parameterName} date`);
    }

    if (isEndDate) {
      date.setUTCDate(date.getUTCDate() + 1);
      return {
        queryOperator: "lt",
        queryDate: date,
        comparisonDate: new Date(date.getTime() - 1),
      };
    }

    return {
      queryOperator: "gte",
      queryDate: date,
      comparisonDate: date,
    };
  }

  if (!ISO_DATETIME_PATTERN.test(dateValue)) {
    throw new ApiError(400, `Invalid ${parameterName} date`);
  }

  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) {
    throw new ApiError(400, `Invalid ${parameterName} date`);
  }

  return {
    queryOperator: isEndDate ? "lte" : "gte",
    queryDate: date,
    comparisonDate: date,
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

const getAuditLogs = asyncHandler(async (req, res) => {
  const { appId } = req.params;
  requireUuid(appId, "Application ID");

  const application = await findOwnedApplication(appId, req.user.id);
  const pageValue = readQueryString(req.query.page ?? "1", "page");
  const limitValue = readQueryString(req.query.limit ?? "10", "limit");
  const currentPage = Number(pageValue);
  const pageLimit = Number(limitValue);

  if (
    !Number.isSafeInteger(currentPage) ||
    currentPage < 1 ||
    !Number.isSafeInteger(pageLimit) ||
    pageLimit < 1 ||
    pageLimit > 100
  ) {
    throw new ApiError(400, "Invalid pagination parameters");
  }

  const action = readQueryString(req.query.action, "action", { maxLength: 100 });
  const status = readQueryString(req.query.status, "status", { maxLength: 50 });
  const eventId = readQueryString(req.query.eventId, "eventId");
  const notificationId = readQueryString(req.query.notificationId, "notificationId");
  const search = readQueryString(req.query.search, "search", { maxLength: 255 });

  if (eventId !== undefined) requireUuid(eventId, "Event ID");
  if (notificationId !== undefined) requireUuid(notificationId, "Notification ID");

  const fromDate = parseDateFilter(req.query.from, "from");
  const toDate = parseDateFilter(req.query.to, "to", true);

  if (
    fromDate &&
    toDate &&
    fromDate.comparisonDate.getTime() > toDate.comparisonDate.getTime()
  ) {
    throw new ApiError(400, "The from date must be on or before the to date");
  }

  const createdAt = {
    ...(fromDate ? { [fromDate.queryOperator]: fromDate.queryDate } : {}),
    ...(toDate ? { [toDate.queryOperator]: toDate.queryDate } : {}),
  };

  const where = {
    appId: application.id,
    ...(action ? { action } : {}),
    ...(status ? { status } : {}),
    ...(eventId ? { eventId } : {}),
    ...(notificationId ? { notificationId } : {}),
    ...(Object.keys(createdAt).length > 0 ? { created_at: createdAt } : {}),
    ...(search
      ? {
          OR: [
            { id: { contains: search, mode: "insensitive" } },
            { eventId: { contains: search, mode: "insensitive" } },
            { notificationId: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const skip = (currentPage - 1) * pageLimit;
  if (!Number.isSafeInteger(skip)) {
    throw new ApiError(400, "Pagination offset is too large");
  }

  const [auditLogs, totalAuditLogs] = await Promise.all([
    prisma.auditLedger.findMany({
      where,
      skip,
      take: pageLimit,
      orderBy: [
        { created_at: "desc" },
        { id: "desc" },
      ],
      select: {
        id: true,
        eventId: true,
        notificationId: true,
        action: true,
        status: true,
        created_at: true,
        event: {
          select: {
            id: true,
            eventType: {
              select: {
                eventCode: true,
              },
            },
          },
        },
        notification: {
          select: {
            id: true,
            channelType: true,
            status: true,
          },
        },
      },
    }),
    prisma.auditLedger.count({ where }),
  ]);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        auditLogs,
        pagination: {
          currentPage,
          limit: pageLimit,
          totalAuditLogs,
          totalPages: Math.ceil(totalAuditLogs / pageLimit),
        },
      },
      "Audit logs fetched successfully",
    ),
  );
});

const getAuditLogById = asyncHandler(async (req, res) => {
  const { appId, auditLogId } = req.params;
  requireUuid(appId, "Application ID");
  requireUuid(auditLogId, "Audit log ID");

  const application = await findOwnedApplication(appId, req.user.id);
  const auditLog = await prisma.auditLedger.findFirst({
    where: {
      id: auditLogId,
      appId: application.id,
    },
    select: {
      id: true,
      appId: true,
      eventId: true,
      notificationId: true,
      action: true,
      status: true,
      metadata: true,
      created_at: true,
      event: {
        select: {
          id: true,
          created_at: true,
          eventType: {
            select: {
              eventCode: true,
            },
          },
        },
      },
      notification: {
        select: {
          id: true,
          channelType: true,
          status: true,
          created_at: true,
          updated_at: true,
        },
      },
    },
  });

  if (!auditLog) {
    throw new ApiError(404, "Audit log not found");
  }

  return res.status(200).json(
    new ApiResponse(200, auditLog, "Audit log details fetched successfully"),
  );
});

export {
  getAuditLogs,
  getAuditLogById,
};
