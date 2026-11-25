// POST /api/reply – admin membalas pesan kontak lewat email (Gmail). Butuh token login admin Supabase.
import { json, readBody, supabase, hasSupabase, hasMail, sendMail, emailLayout, esc, siteUrl, env } from './_lib.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return json(res, 405, { error: 'Method not allowed' }); }
  if (!hasSupabase()) return json(res, 503, { error: 'Supabase belum dikonfigurasi di server.' });
  if (!hasMail()) return json(res, 503, { error: 'Email belum dikonfigurasi (GMAIL_USER / GMAIL_APP_PASSWORD di Vercel).' });

  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) return json(res, 401, { error: 'Belum login.' });

  let b;
  try { b = await readBody(req); } catch { return json(res, 400, { error: 'Data tidak valid.' }); }
  const id = String(b.id || '');
  const reply = String(b.reply || '').trim().slice(0, 5000);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json(res, 400, { error: 'ID pesan tidak valid.' });
  if (reply.length < 2) return json(res, 400, { error: 'Isi balasan masih kosong.' });

  try {
    // Verifies the JWT (PostgREST rejects invalid tokens) and the admin role in one call.
    const isAdmin = await supabase('rpc/portfolio_is_admin', { method: 'POST', body: {}, token });
    if (isAdmin !== true) return json(res, 403, { error: 'Akun ini bukan admin.' });

    const rows = await supabase(`portfolio_messages?id=eq.${id}&select=*`, { token });
    const m = rows && rows[0];
    if (!m) return json(res, 404, { error: 'Pesan tidak ditemukan.' });

    const subject = b.subject ? String(b.subject).slice(0, 200) : `Re: ${m.subject || 'Pesan Anda di portfolio'}`;
    const quoted = `<p style="margin:0;white-space:pre-line">${esc(reply)}</p>
<div style="margin:16px 0 0;padding:12px 14px;border-left:3px solid #c7d2fe;background:#ffffff;border-radius:8px;color:#64748b;font-size:13px">
<p style="margin:0 0 4px;font-weight:600">Pesan Anda:</p><p style="margin:0;white-space:pre-line">${esc(m.message.length > 800 ? m.message.slice(0, 800) + '…' : m.message)}</p></div>`;
    await sendMail({
      to: { name: m.name, address: m.email },
      fromName: env('CONTACT_FROM_NAME', 'Willy Hutagalung'),
      subject,
      html: emailLayout({
        heading: `Halo ${esc(m.name)},`,
        sub: 'Terima kasih sudah menghubungi saya lewat portfolio.',
        card: quoted,
        button: siteUrl() ? { href: siteUrl(), label: 'Lihat portfolio' } : null,
        foot: 'Balas email ini untuk melanjutkan percakapan.',
      }),
      text: `${reply}\n\n---\nPesan Anda:\n${m.message}`,
    });

    await supabase(`portfolio_messages?id=eq.${id}`, {
      method: 'PATCH', token, prefer: 'return=minimal',
      body: { status: 'replied', reply, replied_at: new Date().toISOString() },
    });
    return json(res, 200, { ok: true });
  } catch (e) {
    console.error('reply failed', e.message);
    return json(res, e.status === 401 ? 401 : 500, { error: e.status === 401 ? 'Sesi login berakhir, silakan masuk ulang.' : 'Gagal mengirim balasan: ' + e.message });
  }
}
