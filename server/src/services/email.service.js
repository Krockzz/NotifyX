
import dotenv from "dotenv";
import { Resend } from "resend";

dotenv.config();

const resend = new Resend(process.env.RESEND_API_KEY);

const sendEmail = async ({
    to,
    subject,
    body,
    html
}) => {
    try {

         if (!process.env.RESEND_API_KEY) {
    throw new Error("RESEND_API_KEY is missing");
}

if (!process.env.EMAIL_FROM) {
    throw new Error("EMAIL_FROM is missing");
}

        const { data, error } = await resend.emails.send({
            from: process.env.EMAIL_FROM,
            to: Array.isArray(to) ? to : [to],
            subject,
            text: body,
            html
        });

        if (error) {
            throw new Error(error.message);
        }

        console.log("Email sent:", data.id);

        return data;

    } catch (error) {

        console.error(
            "Email sending failed:",
            error.message
        );

        throw error;
    }
};

export {
    sendEmail
};
