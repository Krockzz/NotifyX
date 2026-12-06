
import prisma from "../DB/index.js";
import { writeAuditEntry } from "./auditLedger.services.js";

const MAX_ATTEMPTS = 3;

const RETRY_DELAYS = {
    1: 10_000,
    2: 30_000
};

const PERMANENT_ERROR_CODES = [
    "EINVALIDRECIPIENT",
    "EENVELOPE",
    "INVALID_RECIPIENT"
];

const PERMANENT_ERROR_MESSAGES = [
    "invalid email",
    "invalid recipient",
    "recipient rejected",
    "mailbox does not exist",
    "user unknown",
    "bad recipient",
    "malformed recipient"
];

const isPermanentError = (error) => {
    const errorCode = error?.code;
    const errorMessage = error?.message?.toLowerCase() || "";

    if (PERMANENT_ERROR_CODES.includes(errorCode)) {
        return true;
    }

    return PERMANENT_ERROR_MESSAGES.some((message) =>
        errorMessage.includes(message)
    );
};

const shouldRetry = (attemptNumber, error) => {
    if (attemptNumber >= MAX_ATTEMPTS) {
        return false;
    }

    if (isPermanentError(error)) {
        return false;
    }

    return true;
};

const getNextAttemptNumber = (attemptNumber) => {
    return attemptNumber + 1;
};

const getRetryDelay = (attemptNumber) => {
    return RETRY_DELAYS[attemptNumber];
};



const scheduleRetryAttempt = async ({
    tx,
    currentAttempt
}) => {

    const attempt = await tx.deliveryAttempt.findUnique({
        where: {
            id: currentAttempt.id
        },
        select: {
            id: true,
            attemptNumber: true,
            notificationId: true,
            notification: {
                select: {
                    eventId: true,
                    event: {
                        select: {
                            id: true,
                            appId: true
                        }
                    }
                }
            }
        }
    });

    if (!attempt?.notification?.event) {
        return null;
    }

    const nextAttemptNumber = getNextAttemptNumber(attempt.attemptNumber);

    const retryDelay =
        getRetryDelay(attempt.attemptNumber);

    if (retryDelay === undefined) {
        throw new Error(
            `No retry delay configured for attempt ${attempt.attemptNumber}`
        );
    }

    const nextRetryAt = new Date(
        Date.now() + retryDelay
    );

    const scheduled = await tx.deliveryAttempt.updateMany({
        where: {
            id: attempt.id,
            status: "FAILED",
            attemptNumber: attempt.attemptNumber,
            nextRetryAt: null,
            retryClaimedAt: null
        },
        data: {
            nextRetryAt
        }
    });

    if (scheduled.count !== 1) {
        return null;
    }

    await tx.notification.update({
        where: {
            id: attempt.notificationId
        },
        data: {
            status: "QUEUED"
        }
    });

    await writeAuditEntry({
        tx,
        appId: attempt.notification.event.appId,
        eventId: attempt.notification.event.id,
        notificationId: attempt.notificationId,
        action: "RETRY_SCHEDULED",
        status: "QUEUED",
        metadata: {
            // This is the next attempt number that the scheduler will publish.
            attemptNumber: nextAttemptNumber,
            retryAt: nextRetryAt.toISOString()
        }
    });

    return {
        nextAttemptNumber,
        nextRetryAt
    };
};


const createRetryAttempt = async ({
    currentAttempt
}) => {

    const retry = await prisma.$transaction(async (tx) => {
        return scheduleRetryAttempt({
            tx,
            currentAttempt
        });
    });

    if (!retry) {
        return null;
    }

    console.log(
        `Retry #${retry.nextAttemptNumber} scheduled for:`,
        retry.nextRetryAt
    );

    return retry;
};


export {
    MAX_ATTEMPTS,
    shouldRetry,
    getNextAttemptNumber,
    getRetryDelay,
    isPermanentError,
    createRetryAttempt,
    scheduleRetryAttempt
};
