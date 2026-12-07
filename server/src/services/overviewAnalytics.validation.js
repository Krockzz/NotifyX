import { ApiError } from "../utils/ApiError.js";

const MAX_RANGE_MILLISECONDS = 90 * 24 * 60 * 60 * 1000;
const MAX_HOURLY_RANGE_MILLISECONDS = 48 * 60 * 60 * 1000;
const ISO_DATETIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/i;
const SUPPORTED_INTERVALS = new Set(["hourly", "daily"]);

function parseIsoDateTime(value, parameterName) {
  if (typeof value !== "string" || !ISO_DATETIME_PATTERN.test(value)) {
    throw new ApiError(400, `${parameterName} must be an ISO datetime with a timezone offset`);
  }

  const date = new Date(value);
  const inputDate = value.slice(0, 10);
  const calendarDate = new Date(`${inputDate}T00:00:00.000Z`);

  if (
    Number.isNaN(date.getTime())
    || Number.isNaN(calendarDate.getTime())
    || calendarDate.toISOString().slice(0, 10) !== inputDate
  ) {
    throw new ApiError(400, `Invalid ${parameterName} datetime`);
  }

  return date;
}

function validateTimezone(timezone) {
  if (typeof timezone !== "string" || timezone.trim().length === 0 || timezone.length > 100) {
    throw new ApiError(400, "timezone must be a valid IANA timezone identifier");
  }

  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone }).format();
  } catch {
    throw new ApiError(400, "timezone must be a valid IANA timezone identifier");
  }

  return timezone;
}

export function parseOverviewFilters(query) {
  const from = parseIsoDateTime(query.from, "from");
  const to = parseIsoDateTime(query.to, "to");
  const duration = to.getTime() - from.getTime();

  if (duration <= 0) {
    throw new ApiError(400, "from must be earlier than to");
  }

  if (duration > MAX_RANGE_MILLISECONDS) {
    throw new ApiError(400, "The selected date range cannot exceed 90 days");
  }

  const timezone = validateTimezone(query.timezone ?? "UTC");
  const requestedInterval = query.interval;
  if (requestedInterval !== undefined && !SUPPORTED_INTERVALS.has(requestedInterval)) {
    throw new ApiError(400, "interval must be hourly or daily");
  }

  const interval = requestedInterval
    || (duration <= MAX_HOURLY_RANGE_MILLISECONDS ? "hourly" : "daily");

  if (interval === "hourly" && duration > MAX_HOURLY_RANGE_MILLISECONDS) {
    throw new ApiError(400, "Hourly intervals are limited to ranges of 48 hours");
  }

  return { from, to, timezone, interval };
}
