
import prisma from "../DB/index.js";
import { ApiError } from "../utils/ApiError.js";
import { getDeadLetterAnalytics, getDeadLetters, replayDeadLetter } from "./DlqReplay.services.js";
import { parseDeadLetterListQuery } from "./DlqReplay.validation.js";
import { sanitizeDeadLetterRecord } from "./DlqReplay.utils.js";


const getDeadLettersController = async (req, res) => {
    try {
        const appId = req.application?.id;

        if (!appId) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized application"
            });
        }

        const filters = parseDeadLetterListQuery(req.query);
        const result = await getDeadLetters({ appId, ...filters });
        result.deadLetters = result.deadLetters.map(sanitizeDeadLetterRecord);

        return res.status(200).json({
            success: true,
            message: "Dead letters retrieved successfully",
            data: result
        });

    } catch (error) {
        console.error("DLQ Listing Error:", error);

        if (error instanceof ApiError) {
            return res.status(error.statusCode).json({ success: false, message: error.message });
        }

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

        const filters = parseDeadLetterListQuery(req.query);
        const result = await getDeadLetters({ appId: application.id, ...filters });
        result.deadLetters = result.deadLetters.map(sanitizeDeadLetterRecord);

        return res.status(200).json({
            success: true,
            message: "Dead letters retrieved successfully",
            data: result
        });
    } catch (error) {
        console.error("Dashboard DLQ Listing Error:", error);

        if (error instanceof ApiError) {
            return res.status(error.statusCode).json({ success: false, message: error.message });
        }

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
            data: sanitizeDeadLetterRecord(deadLetter)
        });
    } catch (error) {
        console.error("Dashboard DLQ Details Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve dead letter details"
        });
    }
};

const getDashboardDeadLetterAnalyticsController = async (req, res) => {
    try {
        const { appId } = req.params;

        if (!appId) {
            return res.status(400).json({ success: false, message: "Application ID is required" });
        }

        const application = await prisma.application.findFirst({
            where: { id: appId, userId: req.user.id },
            select: { id: true },
        });

        if (!application) {
            return res.status(404).json({ success: false, message: "Application not found" });
        }

        const analytics = await getDeadLetterAnalytics(application.id);

        return res.status(200).json({
            success: true,
            message: "Dead letter analytics retrieved successfully",
            data: analytics,
        });
    } catch (error) {
        console.error("Dashboard DLQ Analytics Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve dead letter analytics",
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
    getDashboardDeadLetterByIdController,
    getDashboardDeadLetterAnalyticsController,
    getDeadLetterAnalytics

 };
