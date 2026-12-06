import prisma from "../DB/index.js";
import { randomUUID } from "node:crypto";
import { sanitizeAuditErrorReason, writeAuditEntry } from "./auditLedger.services.js";


const claimDeliveryAttempt = async ({
    notificationId,
    attemptNumber,
    provider
}) => {
    const claimToken = randomUUID();
    const now = new Date();

    return prisma.$transaction(async tx => {

        await tx.deliveryAttempt.createMany({
            data: [{
                notificationId,
                attemptNumber,
                provider,
                status: "PENDING"
            }],
            skipDuplicates: true
        });

     
        const claimed = await tx.deliveryAttempt.updateMany({
            where: {
                notificationId,
                attemptNumber,
                status: "PENDING"
            },
            data: {
                status: "PROCESSING",
                workerClaimedAt: now,
                workerClaimToken: claimToken
            }
        });

       
        if (claimed.count !== 1) {
            return null;
        }

    
        await tx.notification.update({
            where: {
                id: notificationId
            },
            data: {
                status: "PROCESSING"
            }
        });

        const attempt = await tx.deliveryAttempt.findUnique({
            where: {
                notificationId_attemptNumber: {
                    notificationId,
                    attemptNumber
                }
            },
            select: {
                id: true,
                notificationId: true,
                attemptNumber: true,
                provider: true,
                notification: {
                    select: {
                        channelType: true,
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
            throw new Error("Could not load the event context for the claimed delivery attempt.");
        }

        await writeAuditEntry({
            tx,
            appId: attempt.notification.event.appId,
            eventId: attempt.notification.event.id,
            notificationId: attempt.notificationId,
            action: "DELIVERY_ATTEMPT_STARTED",
            status: "PROCESSING",
            metadata: {
                channelType: attempt.notification.channelType,
                attemptNumber: attempt.attemptNumber,
                provider: attempt.provider
            }
        });

        return {
            claimToken,
            attempt
        };
    });
};




const markAttemptSuccess = async ({
  attemptId,
  notificationId,
  claimToken,
  providerMessageId
}) => {
  return prisma.$transaction(async (tx) => {
    const attempt = await tx.deliveryAttempt.findUnique({
      where: { id: attemptId },
      select: {
        notificationId: true,
        attemptNumber: true,
        provider: true,
        notification: {
          select: {
            channelType: true,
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

        if (
          !attempt ||
          attempt.notificationId !== notificationId ||
          !attempt.notification.event
        ) {
      return false;
    }

    const result = await tx.deliveryAttempt.updateMany({
      where: {
        id: attemptId,
        notificationId,
        status: "PROCESSING",
        workerClaimToken: claimToken
      },
      data: {
        status: "SUCCESS",
        providerMessageId,
        errorReason: null,
        workerClaimedAt: null,
        workerClaimToken: null
      }
    });

    // This worker no longer owns the attempt.
    if (result.count !== 1) {
      return false;
    }

    await tx.notification.update({
      where: {
        id: notificationId
      },
      data: {
        status: "SENT"
      }
    });

    await writeAuditEntry({
      tx,
      appId: attempt.notification.event.appId,
      eventId: attempt.notification.event.id,
      notificationId,
      action: "DELIVERY_ATTEMPT_SUCCEEDED",
      status: "SUCCESS",
      metadata: {
        channelType: attempt.notification.channelType,
        attemptNumber: attempt.attemptNumber,
        provider: attempt.provider
      }
    });

    return true;
  });
};

const markAttemptFailed = async ({
  tx,
  attemptId,
  claimToken,
  errorReason
}) => {
  const markFailed = async (transaction) => {
    const attempt = await transaction.deliveryAttempt.findUnique({
      where: { id: attemptId },
      select: {
        notificationId: true,
        attemptNumber: true,
        provider: true,
        notification: {
          select: {
            channelType: true,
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
      return false;
    }

    const result = await transaction.deliveryAttempt.updateMany({
      where: {
        id: attemptId,
        notificationId: attempt.notificationId,
        status: "PROCESSING",
        workerClaimToken: claimToken
      },
      data: {
        status: "FAILED",
        errorReason,
        workerClaimedAt: null,
        workerClaimToken: null
      }
    });

    if (result.count !== 1) {
      return false;
    }

    await writeAuditEntry({
      tx: transaction,
      appId: attempt.notification.event.appId,
      eventId: attempt.notification.event.id,
      notificationId: attempt.notificationId,
      action: "DELIVERY_ATTEMPT_FAILED",
      status: "FAILED",
      metadata: {
        channelType: attempt.notification.channelType,
        attemptNumber: attempt.attemptNumber,
        provider: attempt.provider,
        errorReason: sanitizeAuditErrorReason(errorReason)
      }
    });

    return true;
  };

  if (tx) {
    return markFailed(tx);
  }

  return prisma.$transaction(markFailed);
};

export {
  claimDeliveryAttempt,
  markAttemptSuccess,
  markAttemptFailed
};
