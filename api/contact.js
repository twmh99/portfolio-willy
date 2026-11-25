// POST /api/contact – menyimpan pesan formulir kontak ke Supabase dan mengirim email notifikasi.
import { json, readBody, supabase, fingerprint, hasSupabase, hasMail, sendMail, emailLayout, messageCard, adminRecipients, siteUrl, env, esc } from './_lib.js';

const now = () => new Date().toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Jakarta' });

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return json(res, 405, { error: 'Method not allowed' }); }
  if (!hasSupabase()) return json(res, 503, { error: 'not_configured' });

  let b;
  try { b = await readBody(req); } catch { return json(res, 400, { error: 'invalid_body' }); }
  // honeypot: bots fill the hidden "website" field
  if (b.website) return json(res, 200, { ok: true });

  const m = {
    name: String(b.name || '').trim().slice(0, 100),
    email: String(b.email || '').trim().slice(0, 200),
    subject: String(b.subject || '').trim().slice(0, 200),
    message: String(b.message || '').trim().slice(0, 3000),
  };
  if (m.name.length < 2) return json(res, 400, { error: 'name' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.email)) return json(res, 400, { error: 'email' });
  if (m.message.length < 10) return json(res, 400, { error: 'message' });

  try {
    await supabase('rpc/portfolio_submit_message', {
      method: 'POST',
      body: { p_name: m.name, p_email: m.email, p_subject: m.subject || null, p_message: m.message, p_fingerprint: fingerprint(req) },
    });
  } catch (e) {
    if (/rate_limited/.test(e.message)) return json(res, 429, { error: 'rate_limited' });
    if (/invalid_email/.test(e.message)) return json(res, 400, { error: 'email' });
    console.error('contact: save failed', e.message);
    return json(res, 500, { error: 'save_failed' });
  }

  // Emails are best-effort: the message is already saved and visible in the admin inbox.
  if (hasMail()) {
    const site = siteUrl();
    const jobs = [];
    const to = adminRecipients();
    if (to.length) {
      jobs.push(sendMail({
        to,
        replyTo: { name: m.name, address: m.email },
        fromName: 'Portfolio · Pesan Baru',
        subject: `✉️ Pesan baru dari ${m.name}${m.subject ? `: ${m.subject}` : ''}`,
        html: emailLayout({
          heading: 'Ada pesan baru di portfolio ✉️',
          sub: `${esc(now())} WIB. Balas langsung email ini atau lewat panel admin.`,
          card: messageCard(m),
          button: site ? { href: `${site}/admin/#messages`, label: 'Buka kotak masuk admin' } : null,
          foot: 'Email otomatis dari formulir kontak portfolio.',
        }),
        text: `Pesan baru dari ${m.name} <${m.email}>\n${m.subject ? `Subjek: ${m.subject}\n` : ''}\n${m.message}\n\n${site ? `${site}/admin/#messages` : ''}`,
      }));
    }
    if (env('CONTACT_AUTO_REPLY', 'true') !== 'false') {
      jobs.push(sendMail({
        to: m.email,
        fromName: env('CONTACT_FROM_NAME', 'Willy Hutagalung'),
        subject: 'Pesan Anda sudah diterima – terima kasih!',
        html: emailLayout({
          heading: `Halo ${esc(m.name)}, terima kasih! 🙌`,
          sub: 'Pesan Anda sudah saya terima dan akan saya balas secepatnya lewat email ini.',
          card: messageCard(m),
          button: site ? { href: site, label: 'Kembali ke portfolio' } : null,
          foot: 'Anda menerima email ini karena mengirim pesan lewat formulir kontak. Tidak ada email lain yang akan dikirim tanpa balasan dari saya.',
        }),
        text: `Halo ${m.name}, terima kasih! Pesan Anda sudah diterima dan akan dibalas secepatnya.\n\n${m.message}`,
      }));
    }
    const results = await Promise.allSettled(jobs);
    results.forEach((r) => { if (r.status === 'rejected') console.error('contact: email failed', r.reason && r.reason.message); });
  }

  return json(res, 200, { ok: true });
}
