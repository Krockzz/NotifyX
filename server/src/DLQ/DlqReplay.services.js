import prisma from "../DB/index.js";
import dotenv from "dotenv";
import { writeAuditEntry } from "../services/auditLedger.services.js";
import { buildDeadLetterWhere } from "./DlqReplay.validation.js";

dotenv.config();



const getDeadLetters = async ({ appId, page = 1, limit = 10, status, channelType, from, to, search }, prismaClient = prisma) => {
    const where = buildDeadLetterWhere({ appId, status, channelType, from, to, search });
    const skip = (page - 1) * limit;

    const [deadLetters, totalCount] = await prismaClient.$transaction([
        prismaClient.deadLetter.findMany({
            where,
            skip,
            take: limit,
            orderBy: { created_at: "desc" },
            select: {
                id: true,
                eventId: true,
                notificationId: true,
                channelType: true,
                attemptCount: true,
                reason: true,
                lastError: true,
                status: true,
                created_at: true,
                resolved_at: true,
            },
        }),
        prismaClient.deadLetter.count({ where }),
    ]);

    return {
        deadLetters,
        pagination: {
            page,
            limit,
            totalCount,
            totalPages: Math.ceil(totalCount / limit),
        },
    };
};

const DEAD_LETTER_STATUSES = ["PENDING", "REPLAYED", "RESOLVED"];
const DEAD_LETTER_CHANNELS = ["EMAIL", "SMS", "PUSH", "WEBHOOK"];
const RECENT_WINDOW_DAYS = 7;

const getDeadLetterAnalytics = async (appId, now = new Date(), prismaClient = prisma) => {
    const recentFrom = new Date(now.getTime() - RECENT_WINDOW_DAYS * 24 * 60 * 60 * 1000);
    const appFilter = { appId };

    const [totalCount, statusGroups, channelGroups, recentCount] = await prismaClient.$transaction([
        prismaClient.deadLetter.count({ where: appFilter }),
        prismaClient.deadLetter.groupBy({
            by: ["status"],
            where: appFilter,
            _count: { _all: true },
        }),
        prismaClient.deadLetter.groupBy({
            by: ["channelType"],
            where: appFilter,
            _count: { _all: true },
        }),
        prismaClient.deadLetter.count({
            where: {
                ...appFilter,
                created_at: { gte: recentFrom, lte: now },
            },
        }),
    ]);

    const countsByStatus = Object.fromEntries(DEAD_LETTER_STATUSES.map((status) => [status, 0]));
    for (const group of statusGroups) {
        countsByStatus[group.status] = group._count._all;
    }

    const countsByChannel = Object.fromEntries(DEAD_LETTER_CHANNELS.map((channelType) => [channelType, 0]));
    for (const group of channelGroups) {
        countsByChannel[group.channelType] = group._count._all;
    }

    return {
        totalCount,
        countsByStatus,
        countsByChannel,
        recentEntries: {
            windowDays: RECENT_WINDOW_DAYS,
            from: recentFrom.toISOString(),
            to: now.toISOString(),
            count: recentCount,
        },
    };
};

const replayDeadLetter = async ({ deadLetterId, appId }, prismaClient = prisma) => {
    return prismaClient.$transaction(async (tx) => {

        const claim = await tx.deadLetter.updateMany({
            where: {
                id: deadLetterId,
                appId,
                status: "PENDING"
            },
            data: {
                status: "REPLAYED",
                resolved_at: new Date()
            }
        });

      
        if (claim.count !== 1) {
            throw new Error(
                "Dead letter not found or already processed"
            );
        }

   
        const deadLetter = await tx.deadLetter.findUnique({
            where: {
                id: deadLetterId
            },
            include: {
                notification: {
                    include: {
                        event: true
                    }
                }
            }
        });

        if (!deadLetter) {
            throw new Error("Dead letter not found");
        }

        const notification = deadLetter.notification;

        const latestAttempt = await tx.deliveryAttempt.findFirst({
            where: {
                notificationId: notification.id
            },
            orderBy: {
                attemptNumber: "desc"
            }
        });

        if (!latestAttempt) {
            throw new Error(
                "Cannot replay: no previous delivery attempt found"
            );
        }

        const nextAttemptNumber = latestAttempt.attemptNumber + 1;

        const deliveryAttempt = await tx.deliveryAttempt.create({
            data: {
                notificationId: notification.id,
                attemptNumber: nextAttemptNumber,
                provider: latestAttempt.provider,
                status: "PENDING"
            }
        });


        await tx.notification.update({
            where: {
                id: notification.id
            },
            data: {
                status: "QUEUED"
            }
        });

        await writeAuditEntry({
            tx,
            appId: deadLetter.appId,
            eventId: deadLetter.eventId,
            notificationId: notification.id,
            action: "DLQ_REPLAY",
            status: "QUEUED",
            metadata: {
                deadLetterId: deadLetter.id,
                channelType: deadLetter.channelType,
                attemptNumber: nextAttemptNumber
            }
        });

      
        const outboxEvent = await tx.outboxEvent.create({
            data: {
                topic: `naas-${notification.channelType.toLowerCase()}`,
                messageKey: notification.id,
                payload: {
                    notificationId: notification.id,
                    attemptNumber: nextAttemptNumber
                }
            }
        });

        return {
            deadLetterId: deadLetter.id,
            notificationId: notification.id,
            channelType: notification.channelType,
            previousAttemptCount: deadLetter.attemptCount,
            replayAttemptNumber: nextAttemptNumber,
            deliveryAttemptId: deliveryAttempt.id,
            outboxEventId: outboxEvent.id
        };
    });
};

export { getDeadLetters, getDeadLetterAnalytics, replayDeadLetter };
