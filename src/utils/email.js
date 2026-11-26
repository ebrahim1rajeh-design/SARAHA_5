import nodemailer from "nodemailer";

let lastSentOtp = null;

/**
 * Returns the most recently generated OTP (useful for automated tests when SMTP is not configured).
 */
export const getLastSentOtp = () => lastSentOtp;

/**
 * Sends an OTP email to the user. Uses SMTP if configured, otherwise logs to console.
 * @param {{ to: string, subject: string, otp: string }} options
 */
export const sendOtpEmail = async ({ to, subject, otp }) => {
  lastSentOtp = { to, otp, subject, sentAt: new Date() };

  const { EMAIL_HOST, EMAIL_PORT, EMAIL_USER, EMAIL_PASS } = process.env;

  if (EMAIL_HOST && EMAIL_USER && EMAIL_PASS) {
    const transporter = nodemailer.createTransport({
      host: EMAIL_HOST,
      port: Number(EMAIL_PORT) || 587,
      secure: Number(EMAIL_PORT) === 465,
      auth: {
        user: EMAIL_USER,
        pass: EMAIL_PASS,
      },
    });

    await transporter.sendMail({
      from: `"Saraha App" <${EMAIL_USER}>`,
      to,
      subject,
      text: `Your verification code (OTP) is: ${otp}. It expires in 5 minutes.`,
      html: `<p>Your verification code (OTP) is: <strong>${otp}</strong></p><p>It expires in 5 minutes.</p>`,
    });
    return;
  }

  console.log(`[Email Fallback] To: ${to} | Subject: ${subject} | OTP: ${otp}`);
};
