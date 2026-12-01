
import transporter from "./config/email.js";

const sendTestEmail = async () => {
  try {
    const info = await transporter.sendMail({
      from: `"Fintech App" <${process.env.EMAIL_USER}>`,
      to: process.env.EMAIL_USER,
      subject: "Fintech App - Email Test",
      text: "Hello! Your backend email setup is working."
    });

    console.log("Email sent successfully!");
    console.log("Message ID:", info.messageId);
  } catch (error) {
    console.error("Email sending failed:", error.message);
  }
};

sendTestEmail();
