
import prisma from "../DB/index.js";
import {
    sanitizeAuditErrorReason,
    writeAuditEntry
} from "./auditLedger.services.js";

const createNotificationDLQ = async ({
    tx,
    notification,
    attemptCount,
    reason,
    lastError
}) => {

    const deadLetter = await tx.deadLetter.create({
        data: {
            appId: notification.event.appId,
            eventId: notification.eventId,
            notificationId: notification.id,
            channelType: notification.channelType,
            attemptCount,
            reason,
            lastError: lastError ?? null,
            status: "PENDING"
        }
    });

    await tx.notification.update({
        where: {
            id: notification.id
        },
        data: {
            status: "FAILED"
        }
    });

    await writeAuditEntry({
        tx,
        appId: notification.event.appId,
        eventId: notification.eventId,
        notificationId: notification.id,
        action: "DELIVERY_DLQ",
        status: "FAILED",
        metadata: {
            channelType: notification.channelType,
            attemptNumber: attemptCount,
            reason,
            errorReason: lastError
                ? sanitizeAuditErrorReason(lastError)
                : null
        }
    });

    await tx.outboxEvent.create({
        data: {
            topic: "naas-dlq",
            messageKey: notification.id,
            payload: {
                notificationId: notification.id,
                eventId: notification.eventId,
                appId: notification.event.appId,
                channelType: notification.channelType,
                attemptNumber: attemptCount,
                reason,
                error: lastError ?? null
            }
        }
    });

    return deadLetter;
};


const moveNotificationToDLQ = async ({
    tx,
    notification,
    attemptCount,
    reason,
    lastError
}) => {

  
    if (tx) {
        return createNotificationDLQ({
            tx,
            notification,
            attemptCount,
            reason,
            lastError
        });
    }

   
    return prisma.$transaction(async (transaction) => {
        return createNotificationDLQ({
            tx: transaction,
            notification,
            attemptCount,
            reason,
            lastError
        });
    });
};


export {
    moveNotificationToDLQ
};
