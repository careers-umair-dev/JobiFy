const nodemailer = require("nodemailer");

const sendPasswordResetOtp = async (email, otp) => {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    if (process.env.NODE_ENV !== "production") {
      console.log(`Password reset OTP for ${email}: ${otp}`);
      return;
    }
    throw new Error("SMTP is not configured");
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  await transporter.sendMail({
    from: process.env.SMTP_FROM || user,
    to: email,
    subject: "Your JobiFy password reset code",
    text: `Your JobiFy password reset code is ${otp}. It expires in 10 minutes.`,
  });
};

module.exports = { sendPasswordResetOtp };
