const SENSITIVE_VALUE_PATTERN = /((?:authorization|proxy-authorization|cookie|set-cookie|x-api-key|api[_ -]?key|access[_ -]?token|refresh[_ -]?token|auth[_ -]?token|token|client[_ -]?secret|secret|password|credential|private[_ -]?key)\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^,;]+)/gi;
const URL_PATTERN = /https?:\/\/[^\s)]+/gi;
const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const PHONE_PATTERN = /\+?\d[\d\s().-]{7,}\d/g;
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g;
const AWS_ACCESS_KEY_PATTERN = /\bAKIA[0-9A-Z]{16}\b/g;
const COMMON_TOKEN_PATTERN = /\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|sk_(?:live|test)_[A-Za-z0-9]{12,}|xox[baprs]-[A-Za-z0-9-]{10,}|AIza[A-Za-z0-9_-]{30,}|ya29\.[A-Za-z0-9._-]{20,})\b/g;

export function sanitizeDeadLetterError(value) {
  if (typeof value !== "string" || value.trim() === "") return null;

  const firstLine = value.split(/[\r\n]/, 1)[0];
  const sanitized = firstLine
    .replace(SENSITIVE_VALUE_PATTERN, "$1[redacted]")
    .replace(/\b(?:Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, (match) => `${match.split(/\s+/, 1)[0]} [redacted]`)
    .replace(JWT_PATTERN, "[redacted token]")
    .replace(AWS_ACCESS_KEY_PATTERN, "[redacted credential]")
    .replace(COMMON_TOKEN_PATTERN, "[redacted token]")
    .replace(URL_PATTERN, "[redacted URL]")
    .replace(EMAIL_PATTERN, "[redacted email]")
    .replace(PHONE_PATTERN, "[redacted number]")
    .replace(/[\t\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);

  return sanitized || "Delivery failed. Diagnostic details were removed.";
}

export function sanitizeDeadLetterRecord(deadLetter) {
  if (!deadLetter || typeof deadLetter !== "object") return deadLetter;

  return {
    ...deadLetter,
    lastError: sanitizeDeadLetterError(deadLetter.lastError),
    ...(deadLetter.notification
      ? {
          notification: {
            ...deadLetter.notification,
            ...(Array.isArray(deadLetter.notification.deliveryAttempts)
              ? {
                  deliveryAttempts: deadLetter.notification.deliveryAttempts.map((attempt) => ({
                    ...attempt,
                    errorReason: sanitizeDeadLetterError(attempt.errorReason),
                  })),
                }
              : {}),
          },
        }
      : {}),
  };
}
