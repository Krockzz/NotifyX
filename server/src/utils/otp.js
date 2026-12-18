
import crypto from "crypto";

const generateOTP = () => {
    return crypto.randomInt(0, 1000000)
        .toString()
        .padStart(6, "0");
};

const hashOTP = (userId, otp) => {

    if (!process.env.OTP_SECRET) {
        throw new Error("OTP_SECRET is not configured");
    }

    return crypto
        .createHmac("sha256", process.env.OTP_SECRET)
        .update(`${userId}:${otp}`)
        .digest("hex");
};

export {
    generateOTP,
    hashOTP
};
