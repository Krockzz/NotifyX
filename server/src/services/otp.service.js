
import prisma from "../DB/index.js";
import { ApiError } from "../utils/ApiError.js";
import { generateOTP, hashOTP } from "../utils/otp.js"
import crypto from "crypto";

const OTP_EXPIRY = 5 * 60 * 1000; // 5 minutes
const OTP_RESEND_COOLDOWN = 60 * 1000; // 60 seconds
const MAX_OTP_ATTEMPTS = 5;

// Generate and store a new OTP
const createOTP = async (userId) => {

    const now = new Date();

    const existingOTP = await prisma.emailVerificationOTP.findUnique({
        where: {
            userId
        }
    });


    if (existingOTP) {
        const elapsed = now.getTime() - existingOTP.lastSentAt.getTime();

        if (elapsed < OTP_RESEND_COOLDOWN) {
            throw new ApiError(
                429,
                "Please wait before requesting another OTP"
            );
        }
    }

    const otp = generateOTP();
    const otpHash = hashOTP(userId, otp);

    const expiresAt = new Date(now.getTime() + OTP_EXPIRY);

    if (existingOTP) {

        await prisma.emailVerificationOTP.update({
            where: {
                userId
            },
            data: {
                otpHash,
                expiresAt,
                attempts: 0,
                lastSentAt: now
            }
        });

    } else {

        await prisma.emailVerificationOTP.create({
            data: {
                userId,
                otpHash,
                expiresAt,
                attempts: 0,
                lastSentAt: now
            }
        });

    }

    // Return plaintext OTP only for sending the email.
    return otp;
};


// Verify the submitted OTP
const verifyOTP = async (userId, submittedOTP) => {

    const otpRecord = await prisma.emailVerificationOTP.findUnique({
        where: {
            userId
        }
    });

    if (!otpRecord) {
        throw new ApiError(
            400,
            "No active OTP found. Please request a new one."
        );
    }

    if (otpRecord.expiresAt <= new Date()) {

        await prisma.emailVerificationOTP.delete({
            where: {
                userId
            }
        });

        throw new ApiError(
            400,
            "OTP has expired. Please request a new one."
        );
    }

    if (otpRecord.attempts >= MAX_OTP_ATTEMPTS) {
        throw new ApiError(
            429,
            "Maximum OTP attempts exceeded. Please request a new OTP."
        );
    }

    const submittedHash = hashOTP(userId, submittedOTP);

    const storedBuffer = Buffer.from(otpRecord.otpHash, "hex");
    const submittedBuffer = Buffer.from(submittedHash, "hex");

    const isValid =
        storedBuffer.length === submittedBuffer.length &&
        crypto.timingSafeEqual(storedBuffer, submittedBuffer);

    if (!isValid) {

        await prisma.emailVerificationOTP.update({
            where: {
                userId
            },
            data: {
                attempts: {
                    increment: 1
                }
            }
        });

        throw new ApiError(
            400,
            "Invalid OTP"
        );
    }


    await prisma.$transaction([
        prisma.user.update({
            where: {
                id: userId
            },
            data: {
                isEmailVerified: true
            }
        }),

        prisma.emailVerificationOTP.delete({
            where: {
                userId
            }
        })
    ]);

    return true;
};

export {
    createOTP,
    verifyOTP
};
