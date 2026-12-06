const writeAuditEntry = async ({
    tx,
    appId,
    eventId = null,
    notificationId = null,
    action,
    status,
    metadata = null
}) => {
    if (!tx?.auditLedger?.create) {
        throw new TypeError("An active Prisma transaction is required to write an audit entry.");
    }

    return tx.auditLedger.create({
        data: {
            appId,
            eventId,
            notificationId,
            action,
            status,
            ...(metadata === null ? {} : { metadata })
        }
    });
};

const sanitizeAuditErrorReason = (errorReason) => {
    if (typeof errorReason !== "string") {
        return "Delivery attempt failed.";
    }

    const sanitizedReason = errorReason
        .split(/[\r\n]/, 1)[0]
        .replace(/[\t]+/g, " ")
        .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[redacted email]")
        .replace(/\bBearer\s+\S+/gi, "Bearer [redacted]")
        .replace(/['"]?\b(api[_ -]?key|access[_ -]?token|refresh[_ -]?token|client[_ -]?secret|token|password|secret)\b['"]?\s*[:=]\s*['"]?[^'"`,;\s}]+['"]?/gi, (_, key) => `${key}=[redacted]`)
        .replace(/https?:\/\/\S+/gi, "[redacted URL]")
        .replace(/\+?\d[\d\s().-]{7,}\d/g, "[redacted number]")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 300);

    return sanitizedReason || "Delivery attempt failed.";
};

export {
    writeAuditEntry,
    sanitizeAuditErrorReason
};
