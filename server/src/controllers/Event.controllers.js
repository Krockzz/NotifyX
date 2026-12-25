import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import prisma from "../DB/index.js";
import { Prisma } from "@prisma/client";
import { sendEvent } from "../kafka/producer.js";
import { getEntityId } from "../utils/ExtractEntity.js";
import { writeAuditEntry } from "../services/auditLedger.services.js";
import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";


const ingestEvent = asyncHandler(async (req, res) => {
    const { eventCode, payload } = req.body;

    if (
        typeof eventCode !== "string" ||
        !eventCode.trim()
    ) {
        throw new ApiError(
            400,
            "Event code is required"
        );
    }

    if (
        payload === undefined ||
        payload === null ||
        typeof payload !== "object" ||
        Array.isArray(payload)
    ) {
        throw new ApiError(
            400,
            "Valid event payload is required"
        );
    }

    const application = req.application;

    if (!application) {
        throw new ApiError(
            401,
            "Application authentication required"
        );
    }

    if (!application.isActive) {
        throw new ApiError(
            403,
            "Application is inactive"
        );
    }

    const eventTypeLookupStart = performance.now();

    const eventType = await prisma.eventType.findFirst({
        where: {
            appId: application.id,
            eventCode: eventCode.trim(),
            isActive: true,
        },
        select: {
            id: true,
            appId: true,
            eventCode: true,
            entityGrp: {
                select: {
                    id: true,
                    entityIdPath: true,
                },
            },
        },
    });

    const eventTypeLookupEnd = performance.now();

    console.log("[NotifyX EventType Lookup Timing]", {
        vu: req.headers["x-k6-vu"] || "unknown",
        lookupMs: Number(
            (eventTypeLookupEnd - eventTypeLookupStart).toFixed(2)
        ),
    });

    if (!eventType) {
        throw new ApiError(
            404,
            "Event type not found or inactive"
        );
    }

    if (!eventType.entityGrp) {
        throw new ApiError(
            400,
            "This event type has no entity group configured"
        );
    }

    
    const entityId = getEntityId(
        payload,
        eventType.entityGrp.entityIdPath
    );

    const routingKey = `${application.id}#${entityId}`;

    console.log("This one is the routing key", routingKey);


    const eventId = randomUUID();
    const auditId = randomUUID();

 
    const databaseWriteStart = performance.now();

    const persistedEvents = await prisma.$queryRaw`
        WITH locked_application AS MATERIALIZED (
            SELECT
                "id",
                "isActive"
            FROM "Application"
            WHERE "id" = ${application.id}
            FOR SHARE
        ),

        locked_event_type AS MATERIALIZED (
            SELECT
                et."id",
                et."appId",
                et."eventCode",
                et."isActive",
                et."entityGrpId"
            FROM "EventType" et
            JOIN locked_application a
                ON a."id" = et."appId"
            WHERE et."id" = ${eventType.id}
            FOR SHARE OF et
        ),

        locked_entity_group AS MATERIALIZED (
            SELECT
                eg."id",
                eg."appId",
                eg."entityIdPath"
            FROM "EntityGrp" eg
            JOIN locked_event_type et
                ON et."appId" = eg."appId"
                AND et."entityGrpId" = eg."id"
            FOR SHARE OF eg
        ),

        validation AS MATERIALIZED (
            SELECT
                CASE
                    WHEN a."id" IS NULL
                        THEN 'APPLICATION_NOT_FOUND'

                    WHEN a."isActive" = false
                        THEN 'APPLICATION_INACTIVE'

                    WHEN et."id" IS NULL
                        THEN 'EVENT_TYPE_NOT_FOUND'

                    WHEN et."isActive" = false
                        THEN 'EVENT_TYPE_INACTIVE'

                    WHEN et."eventCode" IS DISTINCT FROM ${eventCode.trim()}
                        THEN 'EVENT_TYPE_CHANGED'

                    WHEN et."entityGrpId" IS DISTINCT FROM ${eventType.entityGrp.id}
                        THEN 'ENTITY_GROUP_CHANGED'

                    WHEN eg."id" IS NULL
                        THEN 'ENTITY_GROUP_NOT_FOUND'

                    WHEN eg."entityIdPath" IS DISTINCT FROM ${eventType.entityGrp.entityIdPath}
                        THEN 'ENTITY_PATH_CHANGED'

                    ELSE 'OK'
                END AS "status"

            FROM (SELECT 1) seed

            LEFT JOIN locked_application a
                ON true

            LEFT JOIN locked_event_type et
                ON et."appId" = a."id"

            LEFT JOIN locked_entity_group eg
                ON eg."appId" = et."appId"
                AND eg."id" = et."entityGrpId"
        ),

        created_event AS (
            INSERT INTO "Event" (
                "id",
                "appId",
                "eventTypeId",
                "routingKey",
                "payload",
                "created_at"
            )
            SELECT
                ${eventId},
                a."id",
                et."id",
                ${routingKey},
                ${JSON.stringify(payload)}::jsonb,
                NOW()

            FROM validation v
            CROSS JOIN locked_application a
            CROSS JOIN locked_event_type et
            CROSS JOIN locked_entity_group eg

            WHERE v."status" = 'OK'

            RETURNING
                "id",
                "appId",
                "eventTypeId",
                "apiKeyId",
                "routingKey",
                "payload",
                "created_at"
        ),

        created_audit AS (
            INSERT INTO "AuditLedger" (
                "id",
                "appId",
                "eventId",
                "action",
                "status",
                "metadata",
                "created_at"
            )
            SELECT
                ${auditId},
                "appId",
                "id",
                'EVENT_RECEIVED',
                'SUCCESS',
                ${JSON.stringify({
                    eventCode: eventType.eventCode,
                })}::jsonb,
                NOW()

            FROM created_event

            RETURNING "id"
        )

        SELECT
            v."status",
            e."id",
            e."appId",
            e."eventTypeId",
            e."apiKeyId",
            e."routingKey",
            e."payload",
            e."created_at"

        FROM validation v
        LEFT JOIN created_event e
            ON true
    `;

    const databaseWriteEnd = performance.now();

    console.log("[NotifyX Database Write Timing]", {
        vu: req.headers["x-k6-vu"] || "unknown",
        databaseWriteMs: Number(
            (databaseWriteEnd - databaseWriteStart).toFixed(2)
        ),
    });

  
    const result = persistedEvents[0];

    if (!result) {
        throw new ApiError(
            500,
            "Unexpected event ingestion result"
        );
    }

    switch (result.status) {
        case "APPLICATION_NOT_FOUND":
            throw new ApiError(
                404,
                "Application not found"
            );

        case "APPLICATION_INACTIVE":
            throw new ApiError(
                403,
                "Application is inactive"
            );

        case "EVENT_TYPE_NOT_FOUND":
            throw new ApiError(
                404,
                "Event type not found"
            );

        case "EVENT_TYPE_INACTIVE":
            throw new ApiError(
                404,
                "Event type is inactive"
            );

        case "EVENT_TYPE_CHANGED":
        case "ENTITY_GROUP_CHANGED":
        case "ENTITY_GROUP_NOT_FOUND":
        case "ENTITY_PATH_CHANGED":
            throw new ApiError(
                409,
                "Event configuration changed. Please retry the request."
            );

        case "OK":
            break;

        default:
            throw new ApiError(
                500,
                "Unexpected event ingestion status"
            );
    }

   
    const event = {
        id: result.id,
        appId: result.appId,
        eventTypeId: result.eventTypeId,
        apiKeyId: result.apiKeyId,
        routingKey: result.routingKey,
        payload: result.payload,
        created_at: result.created_at,
    };

    // const kafkaPublishStart = performance.now();

    await sendEvent(
        "naas-events",
        event.routingKey,
        {
            eventId: event.id,
            appId: event.appId,
            eventTypeId: event.eventTypeId,
            eventCode: eventType.eventCode,
            routingKey: event.routingKey,
            payload: event.payload,
        }
    );

    /*

    const kafkaPublishEnd = performance.now();

    console.log("[NotifyX Kafka Publish Timing]", {
        vu: req.headers["x-k6-vu"] || "unknown",
        kafkaPublishMs: Number(
            (kafkaPublishEnd - kafkaPublishStart).toFixed(2)
        ),
    });

    */


    return res.status(201).json(
        new ApiResponse(
            201,
            event,
            "Event created successfully"
        )
    );
});


const getEvents = asyncHandler(async (req, res) => {
    const { appId } = req.params;
    const { page = "1", limit = "10", eventTypeId, from, to } = req.query;

    const currentPage = Number(page);
    const pageSize = Number(limit);

    if (
        !Number.isInteger(currentPage) ||
        currentPage < 1 ||
        !Number.isInteger(pageSize) ||
        pageSize < 1 ||
        pageSize > 100
    ) {
        throw new ApiError(400, "Invalid pagination parameters");
    }

    const createdAt = {};

    if (from) {
        const fromDate = new Date(from);

        if (Number.isNaN(fromDate.getTime())) {
            throw new ApiError(400, "Invalid from date");
        }

        createdAt.gte = fromDate;
    }

    if (to) {
        const toDate = new Date(to);

        if (Number.isNaN(toDate.getTime())) {
            throw new ApiError(400, "Invalid to date");
        }

        createdAt.lte = toDate;
    }

    if (from && to && createdAt.gte > createdAt.lte) {
        throw new ApiError(400, "From date cannot be after to date");
    }

  
    const application = await prisma.application.findFirst({
        where: {
            id: appId,
            userId: req.user.id,
        },
        select: {
            id: true,
        },
    });

    if (!application) {
        throw new ApiError(404, "Application not found");
    }

   
    const where = {
        appId: application.id,
        ...(eventTypeId && { eventTypeId }),
        ...(Object.keys(createdAt).length > 0 && { created_at: createdAt }),
    };

    const skip = (currentPage - 1) * pageSize;

    const [events, totalEvents] = await Promise.all([
        prisma.event.findMany({
            where,
            skip,
            take: pageSize,
            orderBy: {
                created_at: "desc",
            },
            select: {
                id: true,
                eventTypeId: true,
                routingKey: true,
                created_at: true,

                eventType: {
                    select: {
                        eventCode: true,
                    },
                },

                _count: {
                    select: {
                        notifications: true,
                    },
                },
            },
        }),

        prisma.event.count({ where }),
    ]);

    const totalPages = Math.ceil(totalEvents / pageSize);

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                events,
                pagination: {
                    currentPage,
                    pageSize,
                    totalEvents,
                    totalPages,
                    hasNextPage: currentPage < totalPages,
                    hasPreviousPage: currentPage > 1,
                },
            },
            "Events fetched successfully"
        )
    );
});




const getEventById = asyncHandler(async (req, res) => {
    const { appId, eventId } = req.params;

    const application = await prisma.application.findFirst({
        where: {
            id: appId,
            userId: req.user.id,
        },
        select: {
            id: true,
        },
    });

    if (!application) {
        throw new ApiError(404, "Application not found");
    }


    const event = await prisma.event.findFirst({
        where: {
            id: eventId,
            appId: application.id,
        },
        select: {
            id: true,
            appId: true,
            eventTypeId: true,
            apiKeyId: true,
            routingKey: true,
            payload: true,
            created_at: true,

            eventType: {
                select: {
                    eventCode: true,
                },
            },

            notifications: {
                orderBy: {
                    created_at: "desc",
                },
                select: {
                    id: true,
                    channelType: true,
                    recipientTarget: true,
                    subject: true,
                    status: true,
                    scheduledAt: true,
                    created_at: true,
                    updated_at: true,
                },
            },

            _count: {
                select: {
                    notifications: true,
            },
            },
        },
    });

    if (!event) {
        throw new ApiError(404, "Event not found");
    }

    return res.status(200).json(
        new ApiResponse(
            200,
            event,
            "Event details fetched successfully"
        )
    );
});

export {
    ingestEvent,
    getEvents,
    getEventById,
};

