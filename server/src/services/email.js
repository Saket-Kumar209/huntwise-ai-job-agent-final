export function emailConfigured() {
  return Boolean(process.env.MAIL_HOST && process.env.MAIL_USER && process.env.MAIL_PASS && process.env.MAIL_FROM);
}

export async function sendEmail({ to, subject, text, html }) {
  if (!emailConfigured()) return { sent: false, reason: 'Email is not configured. Add MAIL_HOST, MAIL_USER, MAIL_PASS, and MAIL_FROM to server/.env.' };
  const port = Number(process.env.MAIL_PORT || 587);
  try {
    const { default: nodemailer } = await import('nodemailer');
    const transporter = nodemailer.createTransport({
    host: process.env.MAIL_HOST,
    port,
    secure: String(process.env.MAIL_SECURE || 'false') === 'true',
    auth: { user: process.env.MAIL_USER, pass: process.env.MAIL_PASS }
  });
    const info = await transporter.sendMail({ from: process.env.MAIL_FROM, to, subject, text, html });
    return { sent: true, messageId: info.messageId };
  } catch (error) {
    console.error('Email delivery failed:', error.message);
    return { sent: false, reason: 'Email delivery failed. Check SMTP settings and make sure the server dependencies are installed.' };
  }
}

export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
