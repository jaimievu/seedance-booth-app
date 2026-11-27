import nodemailer from 'nodemailer';
import { markDelivered } from './story-history';
import { EventName, EVENT_ASSETS, normalizeEvent } from './event-assets';

function transporter() {
  const port = Number(process.env.SMTP_PORT) || 587;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    // 465 = implicit TLS; 587 (Brevo) = STARTTLS, which needs secure:false.
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
}

function smtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS && process.env.SMTP_FROM);
}

export async function sendVideoReadyEmail(to: string, videoUrl: string, event: EventName): Promise<void> {
  const banner = EVENT_ASSETS[event]?.email || '';
  await transporter().sendMail({
    from: `Seedance Booth <${process.env.SMTP_FROM}>`,
    to,
    subject: 'Your video is ready 🎬',
    html: `
      <div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px">
        ${banner ? `<img src="${banner}" alt="" style="width:100%;border-radius:12px;margin-bottom:16px"/>` : ''}
        <h2 style="color:#7c3aed;margin-bottom:8px">Your video is ready 🎬</h2>
        <p style="color:#374151;margin-bottom:20px">The personalised video you created at the booth is ready. Tap below to watch and download it.</p>
        <a href="${videoUrl}" style="display:inline-block;background:#7c3aed;color:#fff;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:600;font-size:14px">Watch / Download</a>
        <p style="color:#9ca3af;font-size:12px;margin-top:24px;word-break:break-all">${videoUrl}</p>
        <p style="color:#b45309;font-size:13px;margin-top:20px;background:#fff7ed;border:1px solid #fed7aa;border-radius:8px;padding:10px 12px">⏳ Please note: this download link is only valid for <b>24 hours</b>, so please save your video soon.</p>
        <p style="color:#6b7280;font-size:12px;margin-top:12px">📩 Can't find this email later? Please check your <b>Spam</b> or <b>Junk</b> folder and mark it "Not spam".</p>
      </div>`,
  });
}

// Fire-and-forget delivery used at job completion. Skips silently when there is
// no recipient or SMTP is not configured, so a missing mailer never fails a job.
export async function deliverCompletionEmail(opts: {
  id: string;
  email?: string;
  videoUrl: string;
  event?: unknown;
}): Promise<void> {
  if (!opts.email || !smtpConfigured()) return;
  try {
    await sendVideoReadyEmail(opts.email, opts.videoUrl, normalizeEvent(opts.event));
    await markDelivered(opts.id);
  } catch (err) {
    console.error(`[email] delivery failed for ${opts.id}:`, err instanceof Error ? err.message : err);
  }
}
