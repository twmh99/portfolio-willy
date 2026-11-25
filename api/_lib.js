// Shared helpers for the Vercel functions in /api (files starting with "_" are not routes).
import crypto from 'node:crypto';

export const env = (k, d = '') => (process.env[k] ?? d).trim();
const SUPABASE_URL = () => env('SUPABASE_URL').replace(/\/$/, '');
const SUPABASE_KEY = () => env('SUPABASE_PUBLISHABLE_KEY') || env('SUPABASE_ANON_KEY');
export const hasSupabase = () => Boolean(SUPABASE_URL() && SUPABASE_KEY());
export const siteUrl = () => env('SITE_URL').replace(/\/$/, '');

export function json(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

export async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

/** Call Supabase REST (PostgREST). `token` = user JWT for admin calls, otherwise the public key is used. */
export async function supabase(path, { method = 'GET', body, token, prefer } = {}) {
  const res = await fetch(`${SUPABASE_URL()}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: SUPABASE_KEY(),
      Authorization: `Bearer ${token || SUPABASE_KEY()}`,
      'Content-Type': 'application/json',
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const err = new Error((data && (data.message || data.msg)) || `Supabase error ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export function fingerprint(req) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
  return crypto.createHash('sha256').update(`${env('FINGERPRINT_SALT', 'portfolio')}:${ip}`).digest('hex').slice(0, 32);
}

export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const hasMail = () => Boolean(env('GMAIL_USER') && env('GMAIL_APP_PASSWORD'));
export const adminRecipients = () => (env('NOTIFY_EMAIL_TO') || env('GMAIL_USER')).split(',').map((s) => s.trim()).filter(Boolean);

/** Send an email through Gmail SMTP (app password). Throws on failure. */
export async function sendMail({ to, subject, html, text, replyTo, fromName }) {
  const user = env('GMAIL_USER');
  const pass = env('GMAIL_APP_PASSWORD').replace(/\s/g, '');
  if (!user || !pass) throw new Error('Email belum dikonfigurasi (GMAIL_USER / GMAIL_APP_PASSWORD).');
  const { createTransport } = await import('nodemailer');
  const transport = createTransport({ service: 'gmail', auth: { user, pass } });
  await transport.sendMail({ from: { name: fromName || 'Portfolio', address: user }, to, subject, html, text, replyTo });
}

/** Shared email layout matching the site's blue–purple gradient. `card` must be escaped HTML. */
export function emailLayout({ heading, sub, card, button, foot }) {
  const btn = button && button.href
    ? `<tr><td align="center" style="padding:8px 32px 28px"><a href="${esc(button.href)}" style="display:inline-block;padding:13px 26px;border-radius:999px;background:#6366f1;background-image:linear-gradient(135deg,#3b82f6,#8b5cf6 50%,#ec4899);color:#ffffff;font-weight:700;font-size:15px;text-decoration:none">${esc(button.label)}</a></td></tr>`
    : '';
  return `<!doctype html><html><body style="margin:0;padding:0;background:#f1f4fb;font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f4fb;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:540px;background:#ffffff;border-radius:20px;overflow:hidden;box-shadow:0 20px 45px -28px rgba(30,41,90,.5)">
<tr><td style="height:5px;background:#6366f1;background-image:linear-gradient(90deg,#3b82f6,#8b5cf6,#ec4899)"></td></tr>
<tr><td style="padding:26px 32px 6px">
<h1 style="margin:0;font-size:22px;line-height:1.3;color:#0f172a">${heading}</h1>
<p style="margin:6px 0 0;font-size:14px;line-height:1.55;color:#475569">${sub}</p></td></tr>
<tr><td style="padding:16px 32px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8faff;border:1px solid #dfe6f7;border-radius:14px"><tr><td style="padding:18px 20px;font-size:15px;line-height:1.65;color:#1e293b">${card}</td></tr></table></td></tr>
${btn}
<tr><td style="padding:0 32px 26px;font-size:12px;line-height:1.5;color:#64748b">${foot}</td></tr>
</table></td></tr></table></body></html>`;
}

export function messageCard(m) {
  return `${m.subject ? `<p style="margin:0 0 8px;font-size:16px;font-weight:700">${esc(m.subject)}</p>` : ''}
<p style="margin:0;white-space:pre-line">${esc(m.message)}</p>
<p style="margin:14px 0 0;padding-top:12px;border-top:1px dashed #dfe6f7;color:#475569"><strong>${esc(m.name)}</strong> · <a href="mailto:${esc(m.email)}" style="color:#3b82f6">${esc(m.email)}</a></p>`;
}
