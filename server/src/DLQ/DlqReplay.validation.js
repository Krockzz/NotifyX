import { ApiError } from "../utils/ApiError.js";

const PAGE_SIZE_MAX = 100;
const MAX_SEARCH_LENGTH = 100;
const DEAD_LETTER_STATUSES = new Set(["PENDING", "REPLAYED", "RESOLVED"]);
const CHANNEL_TYPES = new Set(["EMAIL", "SMS", "PUSH", "WEBHOOK"]);
const ISO_DATETIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/i;

function parsePositiveInteger(value, fallback, label, maximum = Number.MAX_SAFE_INTEGER) {
  if (value === undefined) return fallback;

  const parsedValue = Number(value);
  if (!Number.isInteger(parsedValue) || parsedValue < 1 || parsedValue > maximum) {
    throw new ApiError(400, `Invalid ${label}`);
  }

  return parsedValue;
}

function parseDate(value, parameterName, endOfDate = false) {
  if (value === undefined) return undefined;

  if (typeof value !== "string" || value.trim() === "") {
    throw new ApiError(400, `Invalid ${parameterName} date`);
  }

  const normalizedValue = value.trim();
  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(normalizedValue);
  const datePart = isDateOnly ? normalizedValue : normalizedValue.slice(0, 10);
  const calendarDate = new Date(`${datePart}T00:00:00.000Z`);

  if (
    Number.isNaN(calendarDate.getTime())
    || calendarDate.toISOString().slice(0, 10) !== datePart
  ) {
    throw new ApiError(400, `Invalid ${parameterName} date`);
  }

  if (!isDateOnly && !ISO_DATETIME_PATTERN.test(normalizedValue)) {
    throw new ApiError(400, `Invalid ${parameterName} date`);
  }

  const parsedDate = new Date(isDateOnly ? `${normalizedValue}T00:00:00.000Z` : normalizedValue);
  if (Number.isNaN(parsedDate.getTime())) {
    throw new ApiError(400, `Invalid ${parameterName} date`);
  }

  if (isDateOnly && endOfDate) {
    parsedDate.setUTCHours(23, 59, 59, 999);
  }

  return parsedDate;
}

export function parseDeadLetterListQuery(query) {
  const page = parsePositiveInteger(query.page, 1, "pagination parameters");
  const limit = parsePositiveInteger(query.limit, 10, "pagination parameters", PAGE_SIZE_MAX);
  const status = query.status || undefined;
  const channelType = query.channelType || undefined;

  if (status !== undefined && !DEAD_LETTER_STATUSES.has(status)) {
    throw new ApiError(400, "Invalid dead letter status");
  }

  if (channelType !== undefined && !CHANNEL_TYPES.has(channelType)) {
    throw new ApiError(400, "Invalid channel type");
  }

  const from = parseDate(query.from, "from");
  const to = parseDate(query.to, "to", true);

  if (from && to && from.getTime() > to.getTime()) {
    throw new ApiError(400, "The from date must be on or before the to date");
  }

  let search = "";
  if (query.search !== undefined) {
    if (typeof query.search !== "string") {
      throw new ApiError(400, "Search must be a string");
    }

    search = query.search.trim();
    if (search.length > MAX_SEARCH_LENGTH) {
      throw new ApiError(400, `Search must be ${MAX_SEARCH_LENGTH} characters or fewer`);
    }
  }

  return {
    page,
    limit,
    status,
    channelType,
    from,
    to,
    search,
  };
}

export function buildDeadLetterWhere({ appId, status, channelType, from, to, search }) {
  const where = { appId };

  if (status) where.status = status;
  if (channelType) where.channelType = channelType;
  if (from || to) {
    where.created_at = {
      ...(from ? { gte: from } : {}),
      ...(to ? { lte: to } : {}),
    };
  }

  if (search) {
    where.OR = ["id", "notificationId", "eventId"].map((field) => ({
      [field]: { contains: search, mode: "insensitive" },
    }));
  }

  return where;
}
