
import { sendEmail } from "./email.service.js";

const sendVerificationOTP = async ({ email, UserName, otp }) => {
    return await sendEmail({
        to: email,
        subject: "Verify your NotifyX account",
        body: `Hello ${UserName},

Your NotifyX verification code is: ${otp}

This code expires in 5 minutes.

If you did not create a NotifyX account, you can ignore this email.`,
        html: `
            <div style="font-family: Arial, sans-serif; max-width: 500px; margin: auto;">
                <h2>Verify your NotifyX account</h2>
                <p>Hello ${UserName},</p>
                <p>Use the following code to verify your email address:</p>
                <h1 style="letter-spacing: 8px;">${otp}</h1>
                <p>This code expires in <strong>5 minutes</strong>.</p>
                <p>If you did not create a NotifyX account, you can ignore this email.</p>
                <p>Thanks,<br/>NotifyX Team</p>
            </div>
        `
    });
};

const sendWelcomeEmail = async ({ email, UserName }) => {
    return await sendEmail({
        to: email,
        subject: "Welcome to NotifyX!",
        body: `Hello ${UserName},

Your email has been successfully verified and your NotifyX account is ready.

Welcome aboard!

NotifyX Team`,
        html: `
            <div style="font-family: Arial, sans-serif; max-width: 500px; margin: auto;">
                <h2>Welcome to NotifyX!</h2>
                <p>Hello ${UserName},</p>
                <p>Your email has been successfully verified and your account is ready.</p>
                <p>We're glad to have you onboard!</p>
                <p>NotifyX Team</p>
            </div>
        `
    });
};

const sendLoginSuccessEmail = async ({ email, UserName }) => {
    return await sendEmail({
        to: email,
        subject: "New login to your NotifyX account",
        body: `Hello ${UserName},

Your NotifyX account was successfully logged into.

If this wasn't you, please secure your account.

NotifyX Team`,
        html: `
            <div style="font-family: Arial, sans-serif; max-width: 500px; margin: auto;">
                <h2>Login successful</h2>
                <p>Hello ${UserName},</p>
                <p>Your NotifyX account was successfully logged into.</p>
                <p>If this wasn't you, please secure your account.</p>
                <p>NotifyX Team</p>
            </div>
        `
    });
};

export {
    sendVerificationOTP,
    sendWelcomeEmail,
    sendLoginSuccessEmail
};
