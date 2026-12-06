
import { replayDeadLetter } from "./DlqReplay.services.js";


import prisma from "../DB/index.js";

const getDeadLetters = async ({  appId, page = 1, limit = 10,status,channelType}) => {

    const skip = (page - 1) * limit;

    const where = {
        appId
    };

    if (status) {
        where.status = status;
    }

    if (channelType) {
        where.channelType = channelType;
    }

    const [deadLetters, totalCount] = await prisma.$transaction([
        prisma.deadLetter.findMany({
            where,
            skip,
            take: limit,
            orderBy: {
                created_at: "desc"
            },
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
                resolved_at: true
            }
        }),

        prisma.deadLetter.count({
            where
        })
    ]);

    return {
        deadLetters,
        pagination: {
            page,
            limit,
            totalCount,
            totalPages: Math.ceil(totalCount / limit)
        }
    };
};


const getDeadLettersController = async (req, res) => {
    try {
        const appId = req.application?.id;

        if (!appId) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized application"
            });
        }

        const page = Number(req.query.page ?? 1);
        const limit = Number(req.query.limit ?? 10);

        if (
            !Number.isInteger(page) ||
            !Number.isInteger(limit) ||
            page < 1 ||
            limit < 1 ||
            limit > 100
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid pagination parameters"
            });
        }

        const { status, channelType } = req.query;

        const result = await getDeadLetters({
            appId,
            page,
            limit,
            status,
            channelType
        });

        return res.status(200).json({
            success: true,
            message: "Dead letters retrieved successfully",
            data: result
        });

    } catch (error) {
        console.error("DLQ Listing Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve dead letters"
        });
    }
};




const getDashboardDeadLettersController = async (req, res) => {
    try {
        const { appId } = req.params;

        if (!appId) {
            return res.status(400).json({ success: false, message: "Application ID is required" });
        }

        const application = await prisma.application.findFirst({
            where: { id: appId, userId: req.user.id },
            select: { id: true }
        });

        if (!application) {
            return res.status(404).json({ success: false, message: "Application not found" });
        }

        const page = Number(req.query.page ?? 1);
        const limit = Number(req.query.limit ?? 10);
        const { status, channelType } = req.query;
        const supportedStatuses = new Set(["PENDING", "REPLAYED", "RESOLVED"]);
        const supportedChannels = new Set(["EMAIL", "SMS", "PUSH", "WEBHOOK"]);

        if (!Number.isInteger(page) || !Number.isInteger(limit) || page < 1 || limit < 1 || limit > 100) {
            return res.status(400).json({ success: false, message: "Invalid pagination parameters" });
        }

        if (status && !supportedStatuses.has(status)) {
            return res.status(400).json({ success: false, message: "Invalid dead letter status" });
        }

        if (channelType && !supportedChannels.has(channelType)) {
            return res.status(400).json({ success: false, message: "Invalid channel type" });
        }

        const result = await getDeadLetters({
            appId: application.id,
            page,
            limit,
            status,
            channelType
        });

        return res.status(200).json({
            success: true,
            message: "Dead letters retrieved successfully",
            data: result
        });
    } catch (error) {
        console.error("Dashboard DLQ Listing Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve dead letters"
        });
    }
};

const getDashboardDeadLetterByIdController = async (req, res) => {
    try {
        const { appId, deadLetterId } = req.params;

        if (!appId || !deadLetterId) {
            return res.status(400).json({
                success: false,
                message: "Application ID and dead letter ID are required"
            });
        }

        const application = await prisma.application.findFirst({
            where: {
                id: appId,
                userId: req.user.id
            },
            select: {
                id: true
            }
        });

        if (!application) {
            return res.status(404).json({
                success: false,
                message: "Application not found"
            });
        }

        const deadLetter = await prisma.deadLetter.findFirst({
            where: {
                id: deadLetterId,
                appId: application.id
            },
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
                notification: {
                    select: {
                        id: true,
                        channelType: true,
                        recipientTarget: true,
                        subject: true,
                        status: true,
                        scheduledAt: true,
                        created_at: true,
                        updated_at: true,
                        event: {
                            select: {
                                id: true,
                                eventTypeId: true,
                                routingKey: true,
                                payload: true,
                                created_at: true,
                                eventType: {
                                    select: {
                                        eventCode: true
                                    }
                                }
                            }
                        },
                        deliveryAttempts: {
                            orderBy: {
                                attemptNumber: "asc"
                            },
                            select: {
                                id: true,
                                attemptNumber: true,
                                provider: true,
                                status: true,
                                errorReason: true,
                                created_at: true,
                                nextRetryAt: true
                            }
                        }
                    }
                }
            }
        });

        if (!deadLetter) {
            return res.status(404).json({
                success: false,
                message: "Dead letter not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Dead letter details retrieved successfully",
            data: deadLetter
        });
    } catch (error) {
        console.error("Dashboard DLQ Details Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve dead letter details"
        });
    }
};

const replayDeadLetterController = async (req, res) => {
    try {
        const { deadLetterId } = req.params;

        // Application authenticated by verifyApiKey
        const appId = req.application?.id;

        if (!appId) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized application"
            });
        }

        const result = await replayDeadLetter({
            deadLetterId,
            appId
        });

        return res.status(200).json({
            success: true,
            message: "Dead letter replay initiated successfully",
            data: result
        });

    } catch (error) {
        console.error("DLQ Replay Controller Error:", error);

        if (
            error.message ===
            "Dead letter not found or already processed"
        ) {
            return res.status(404).json({
                success: false,
                message: error.message
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to replay dead letter"
        });
    }
};

const replayDashboardDeadLetterController = async (req, res) => {
    try {
        const { appId, deadLetterId } = req.params;

        if (!appId || !deadLetterId) {
            return res.status(400).json({
                success: false,
                message: "Application ID and dead letter ID are required"
            });
        }

        const application = await prisma.application.findFirst({
            where: {
                id: appId,
                userId: req.user.id
            },
            select: {
                id: true
            }
        });

        if (!application) {
            return res.status(404).json({
                success: false,
                message: "Application not found"
            });
        }

        const result = await replayDeadLetter({
            deadLetterId,
            appId: application.id
        });

        return res.status(200).json({
            success: true,
            message: "Dead letter replay initiated successfully",
            data: result
        });
    } catch (error) {
        console.error("Dashboard DLQ Replay Error:", error);

        if (error.message === "Dead letter not found or already processed") {
            return res.status(409).json({
                success: false,
                message: "This dead letter is no longer pending and cannot be replayed."
            });
        }

        if (error.message === "Cannot replay: no previous delivery attempt found") {
            return res.status(400).json({
                success: false,
                message: error.message
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to replay dead letter"
        });
    }
};

export { 
    replayDeadLetterController,
    replayDashboardDeadLetterController,
    getDeadLetters,
    getDeadLettersController,
    getDashboardDeadLettersController,
    getDashboardDeadLetterByIdController

 };
