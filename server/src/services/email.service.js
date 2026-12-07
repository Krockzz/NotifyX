import dotenv from "dotenv";

import nodemailer from "nodemailer";

dotenv.config();

const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT),
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
    }
});

const sendEmail = async ({
    to,
    subject,
    body
}) => {
    try {

        //   console.log(process.env.SMTP_FROM_TESTING)
        
        const info = await transporter.sendMail({
            from: process.env.SMTP_FROM,
            to,
            subject,
            text: body
        });

        console.log("Email sent:", info.messageId);

        return info;
        
     /*
      const error = new Error("Something went wrong");

      throw error;
      */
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