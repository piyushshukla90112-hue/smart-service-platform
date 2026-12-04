import nodemailer from 'nodemailer';

export const sendEmail = async ({ to, subject, html, text }) => {
  try {
    const transporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST || 'smtp.gmail.com',
      port: parseInt(process.env.EMAIL_PORT || '587'),
      secure: false,
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });

    // In development mode or without real SMTP creds, log to console gracefully
    if (!process.env.EMAIL_USER || process.env.EMAIL_USER === 'demo@smartservice.com') {
      console.log(`\n✉️ [MOCK EMAIL SENT]`);
      console.log(`To: ${to}`);
      console.log(`Subject: ${subject}`);
      console.log(`Body Snippet: ${text || html?.substring(0, 100)}\n`);
      return { messageId: 'mock-email-id-123' };
    }

    const mailOptions = {
      from: process.env.EMAIL_FROM || '"Smart Service Platform" <noreply@smartservice.com>',
      to,
      subject,
      text,
      html,
    };

    const info = await transporter.sendMail(mailOptions);
    console.log(`✉️ Email sent to ${to}: ${info.messageId}`);
    return info;
  } catch (error) {
    console.error(`❌ Failed to send email to ${to}:`, error.message);
    // Don't crash request if email sending fails
    return null;
  }
};
