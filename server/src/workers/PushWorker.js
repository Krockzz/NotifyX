import prisma from "../DB/index.js";
import {
    claimDeliveryAttempt,
    markAttemptFailed,
    markAttemptSuccess
} from "../services/deliveryAttempt.services.js";
import { startWorkerHeartbeat } from "../services/workerLease.services.js";
import {
    shouldRetry,
    createRetryAttempt,
    isPermanentError
} from "../services/retry.services.js";

import { deliverNotification } from "../services/notificationDelivery.services.js";
import { moveNotificationToDLQ } from "../services/deadLetter.services.js";


const processPushNotification = async ({
    topic,
    partition,
    message
}) => {

    let notification;
    let deliveryAttempt;
    let claimToken;
    let heartbeat;

    try {

        const data =
            JSON.parse(message.value.toString());

        const {
            notificationId,
            attemptNumber = 1
        } = data;


        console.log("\n==============================");
        console.log("PUSH WORKER");
        console.log("==============================");
        console.log("Topic:", topic);
        console.log("Partition:", partition);
        console.log("Offset:", message.offset);
        console.log("Kafka Data:", data);


        // 2. Find notification
        notification =
            await prisma.notification.findUnique({
                where: {
                    id: notificationId
                },

                include :{
                    event: true
                }
            });


        if (!notification) {
            console.log(
                `Notification not found: ${notificationId}`
            );
            return;
        }


        console.log(
            "Notification found:",
            notification.id
        );

        console.log(
            "Channel:",
            notification.channelType
        );

        console.log(
            "Recipient:",
            notification.recipientTarget
        );

        console.log(
            "Status:",
            notification.status
        );


        const claim = await claimDeliveryAttempt({
            notificationId,
            attemptNumber,
            provider: "dummy-push"
        });

        if (!claim) {
            console.log(`Attempt ${attemptNumber} is already claimed or completed.`);
            return;
        }

        deliveryAttempt = claim.attempt;
        claimToken = claim.claimToken;
        heartbeat = startWorkerHeartbeat({
            attemptId: deliveryAttempt.id,
            claimToken
        });


        console.log(
            "Attempt number:",
            attemptNumber
        );

        console.log(
            "Delivery attempt created:",
            deliveryAttempt.id
        );


        console.log(
            "Notification status: PROCESSING"
        );


        const deliveryInfo =
            await deliverNotification(notification);

        if (heartbeat.isLost()) {
            console.error(
                "Push provider returned after worker ownership was lost; recovery will reconcile the attempt."
            );
            return;
        }

        console.log(
            "Push notification sent successfully"
        );


        const completed = await markAttemptSuccess({
            attemptId: deliveryAttempt.id,
            notificationId: notification.id,
            claimToken,
            providerMessageId: deliveryInfo.messageId
        });

        if (!completed) {
            console.error(
                "Could not finalize Push delivery; worker no longer owns the attempt."
            );
            return;
        }

        console.log(
            "Delivery attempt status: SUCCESS"
        );


        console.log(
            "Notification status: SENT"
        );


    } catch (error) {

        console.error(
            "Error processing PUSH notification:",
            error
        );


        if (!deliveryAttempt || !notification) {
            throw error;
        }

        if (heartbeat?.isLost()) {
            console.error(
                "Worker ownership was lost during Push delivery; recovery will reconcile the attempt."
            );
            return;
        }


        // 9. Mark delivery attempt as FAILED
        const failed = await markAttemptFailed({
            attemptId: deliveryAttempt.id,
            claimToken,
            errorReason: error.message
        });

        if (!failed) {
            console.error(
                "Could not mark the Push attempt failed; worker no longer owns it."
            );
            return;
        }

        console.log(
            "Delivery attempt status: FAILED"
        );


        // 10. Schedule retry if allowed
        const retryAllowed =
            shouldRetry(
                deliveryAttempt.attemptNumber,
                error
            );


        if (retryAllowed) {
            await createRetryAttempt({
                currentAttempt: deliveryAttempt
            });
        } else {

            const permanentError = isPermanentError(error);
            const reason = permanentError
                ? "PERMANENT_ERROR"
                : "MAX_RETRIES_EXCEEDED";

            await moveNotificationToDLQ({
                notification,
                attemptCount: deliveryAttempt.attemptNumber,
                reason,
                lastError: error.message
            });

            console.log(
                permanentError
                    ? "Permanent error detected."
                    : "Maximum attempts reached."
            );
            console.log("Notification moved to DLQ.");
        }
    } finally {
        heartbeat?.stop();
    }
};


export {
    processPushNotification
};
