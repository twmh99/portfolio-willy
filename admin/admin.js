/* =============================================
   PORTFOLIO ADMIN
   - Login email + kata sandi (Supabase Auth)
   - Konten disimpan di database Supabase (tabel portfolio_content), gambar di Supabase Storage
   - Pesan formulir kontak masuk ke tabel portfolio_messages (+ notifikasi email lewat /api)
   - Draft disimpan otomatis di browser, bisa dipratinjau sebelum dipublikasikan
   ============================================= */
(function () {
  'use strict';

  const DRAFT_KEY = 'portfolio-admin-draft';
  const AUTH_FLAG = 'portfolio-admin-auth';
  const LOCAL_KEY = 'portfolio-admin-local';
  const IMG_CACHE_KEY = 'portfolio-admin-images';
  const BUCKET = 'portfolio-media';
  const EMBED = !!window.PORTFOLIO_ADMIN_EMBED; // true when loaded by the public site for inline editing
  const ASSET_BASE = EMBED ? '' : '../';

  const S = { mode: null, user: null, published: null, draft: null, remoteVersion: null, page: 'dashboard', publishing: false, unread: 0, pendingDeletes: [] };

  // ------------------------------------------------------------
  // DOM + GENERAL HELPERS
  // ------------------------------------------------------------
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'html') el.innerHTML = v;
        else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
        else if (k === 'value') el.value = v;
        else if (k === 'checked') el.checked = !!v;
        else el.setAttribute(k, v === true ? '' : v);
      }
    }
    kids.flat(Infinity).forEach((c) => { if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c))); });
    return el;
  }
  const $ = (s, r) => (r || document).querySelector(s);
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const icon = (n, s, o) => h('span', { class: 'ic', html: window.portfolioIcon(n, s || 16, o) });
  const isIconName = (v) => !!(v && window.PORTFOLIO_ICONS[v]);
  const tx = (v, l) => (v == null ? '' : typeof v === 'string' ? v : (v[l || 'en'] || v.en || v.id || ''));
  const txId = (v) => tx(v, 'id') || tx(v, 'en');
  function slug(s) {
    return String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'item';
  }
  function uniqueId(base, taken) {
    let id = slug(base), n = 2;
    while (taken.includes(id)) id = slug(base) + '-' + n++;
    return id;
  }
  const fmtTime = (iso) => { try { return new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return iso; } };
  const strip = (c) => { const x = clone(c); delete x.updatedAt; return JSON.stringify(x); };
  const isDirty = () => S.draft && S.published && strip(S.draft) !== strip(S.published);

  function toast(msg, type, ms) {
    const el = h('div', { class: 'toast ' + (type || 'info'), role: 'status' }, msg);
    $('#toasts').append(el);
    setTimeout(() => el.classList.add('out'), (ms || 3500));
    setTimeout(() => el.remove(), (ms || 3500) + 400);
  }

  // ------------------------------------------------------------
  // MODAL + CONFIRM
  // ------------------------------------------------------------
  function modal({ title, body, actions, wide, sheet, onClose }) {
    const prevFocus = document.activeElement;
    const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); if (prevFocus && prevFocus.focus) prevFocus.focus(); if (onClose) onClose(); };
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
    const box = h('div', { class: 'modal' + (wide ? ' wide' : '') + (sheet ? ' sheet' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('div', { class: 'modal-head' }, h('h2', null, title), h('button', { class: 'icon-btn', 'aria-label': 'Tutup', onclick: close }, icon('x', 18))),
      h('div', { class: 'modal-body' }, body),
      actions ? h('div', { class: 'modal-foot' }, actions(close)) : null);
    const ov = h('div', { class: 'modal-ov pa', onmousedown: (e) => { if (e.target === ov) close(); } }, box);
    ov._close = close;
    document.body.append(ov);
    document.addEventListener('keydown', onKey);
    setTimeout(() => { const f = box.querySelector('.modal-body input, .modal-body textarea, .modal-body select, .modal-foot .btn'); if (f) f.focus(); }, 30);
    return close;
  }
  function confirmBox(title, text, okLabel, danger) {
    return new Promise((resolve) => {
      let done = false;
      modal({
        title, sheet: true, body: h('p', { class: 'muted' }, text),
        onClose: () => { if (!done) resolve(false); },
        actions: (close) => [
          h('button', { class: 'btn', onclick: close }, 'Batal'),
          h('button', { class: 'btn ' + (danger ? 'danger' : 'primary'), onclick: () => { done = true; resolve(true); close(); } }, okLabel || 'Ya'),
        ],
      });
    });
  }
  // extra icon used only in admin
  window.PORTFOLIO_ICONS.x = { d: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>' };
  window.PORTFOLIO_ICONS.up = { d: '<polyline points="18 15 12 9 6 15"/>' };
  window.PORTFOLIO_ICONS.down = { d: '<polyline points="6 9 12 15 18 9"/>' };
  window.PORTFOLIO_ICONS.copy = { d: '<rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>' };
  window.PORTFOLIO_ICONS.trash = { d: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>' };
  window.PORTFOLIO_ICONS.eye = { d: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>' };
  window.PORTFOLIO_ICONS.eyeoff = { d: '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>' };
  window.PORTFOLIO_ICONS.plus = { d: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>' };
  window.PORTFOLIO_ICONS.upload = { d: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>' };
  window.PORTFOLIO_ICONS.home = { d: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>' };
  window.PORTFOLIO_ICONS.menu = { d: '<line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/>' };
  window.PORTFOLIO_ICONS.logout = { d: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>' };
  window.PORTFOLIO_ICONS.settings = { d: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>' };
  window.PORTFOLIO_ICONS.list = { d: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>' };
  window.PORTFOLIO_ICONS.more = { d: '<circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/>' };
  window.PORTFOLIO_ICONS.save = { d: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>' };
  const ADMIN_ONLY_ICONS = ['more', 'x', 'up', 'down', 'copy', 'trash', 'eye', 'eyeoff', 'plus', 'upload', 'home', 'menu', 'logout', 'settings', 'list', 'save'];

  // ------------------------------------------------------------
  // CONTENT FILE (de)serialisation + normalisation
  // ------------------------------------------------------------
  function serialize(c) {
    return '/* Konten website. Diedit lewat /admin – boleh juga diedit manual (harus JSON valid). */\nwindow.PORTFOLIO_CONTENT = ' + JSON.stringify(c, null, 2) + ';\n';
  }
  function parseContentFile(text) {
    const start = text.indexOf('{'), end = text.lastIndexOf('}');
    if (start < 0 || end < start) throw new Error('Format data/content.js tidak dikenali');
    return JSON.parse(text.slice(start, end + 1));
  }
  function normalize(c) {
    c = c || {};
    c.settings = c.settings || {};
    c.profile = c.profile || {};
    c.socials = c.socials || [];
    c.hero = c.hero || {};
    c.hero.typewriter = c.hero.typewriter || { en: [], id: [] };
    c.stats = c.stats || [];
    c.sections = c.sections || [];
    c.about = c.about || {}; c.about.paragraphs = c.about.paragraphs || []; c.about.info = c.about.info || []; c.about.cards = c.about.cards || [];
    c.experience = c.experience || {}; c.experience.tabs = c.experience.tabs || []; c.experience.items = c.experience.items || [];
    c.projects = c.projects || {}; c.projects.filters = c.projects.filters || []; c.projects.items = c.projects.items || [];
    c.certifications = c.certifications || {}; c.certifications.items = c.certifications.items || [];
    c.skills = c.skills || {}; c.skills.groups = c.skills.groups || [];
    c.contact = c.contact || {};
    c.footer = c.footer || {};
    const builtins = ['hero', 'about', 'experience', 'projects', 'certifications', 'skills', 'contact'];
    const defaults = { hero: 'home', about: 'about', experience: 'experience', projects: 'projects', certifications: 'certifications', skills: 'skills', contact: 'contact' };
    builtins.forEach((type) => {
      if (!c.sections.some((s) => s.type === type)) c.sections.push({ id: defaults[type], type, visible: true, nav: { en: type, id: type } });
    });
    c.sections.forEach((s) => { if (s.type === 'custom') { s.items = s.items || []; s.body = s.body || []; s.layout = s.layout || 'cards'; } });
    const ensureIds = (arr, from) => { const taken = []; arr.forEach((it) => { if (!it.id || taken.includes(it.id)) it.id = uniqueId(from(it) || 'item', taken); taken.push(it.id); }); };
    ensureIds(c.socials, (x) => x.label); ensureIds(c.stats, (x) => tx(x.label)); ensureIds(c.about.cards, (x) => tx(x.title));
    ensureIds(c.experience.items, (x) => tx(x.role)); ensureIds(c.projects.items, (x) => tx(x.title)); ensureIds(c.certifications.items, (x) => tx(x.title));
    ensureIds(c.skills.groups, (x) => tx(x.title)); c.sections.filter((x) => x.type === 'custom').forEach((x) => ensureIds(x.items, (i) => tx(i.title)));
    return c;
  }

  // ------------------------------------------------------------
  // DRAFT STORAGE
  // ------------------------------------------------------------
  /** Flag the public site reads to show the small "Admin" button on this device (holds no secret). */
  function markSignedIn(on) {
    try {
      if (on) localStorage.setItem(AUTH_FLAG, '1'); else localStorage.removeItem(AUTH_FLAG);
      sessionStorage.removeItem(AUTH_FLAG);
    } catch (e) { /* ignore */ }
  }

  let saveTimer = null;
  function changed() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveDraftNow, 350);
    updateStatus();
  }
  function saveDraftNow() {
    clearTimeout(saveTimer);
    if (!S.draft) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ content: S.draft, baseVersion: S.remoteVersion, savedAt: new Date().toISOString(), pendingDeletes: S.pendingDeletes }));
    } catch (e) {
      toast('Draft tidak bisa disimpan di browser (penyimpanan penuh). Hapus gambar lokal atau publikasikan sekarang.', 'error', 7000);
    }
    updateStatus();
  }
  function clearDraft() { localStorage.removeItem(DRAFT_KEY); }

  // images kept as data URLs (local mode) are cached so admin + preview can show them
  function imgCache() { try { return JSON.parse(localStorage.getItem(IMG_CACHE_KEY) || '{}'); } catch (e) { return {}; } }
  function imgSrc(p) {
    if (!p) return '';
    const c = imgCache();
    if (c[p]) return c[p];
    if (/^(data:|https?:|\/)/.test(p)) return p;
    return ASSET_BASE + p;
  }

  // ------------------------------------------------------------
  // SUPABASE (database, login, storage)
  // ------------------------------------------------------------
  const CFG = window.PORTFOLIO_CONFIG || {};
  const hasDb = !!(CFG.supabaseUrl && CFG.supabaseKey);
  let sb = null;
  function client() {
    if (!sb && hasDb && window.supabase) {
      sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'implicit' },
      });
    }
    return sb;
  }
  const dbError = (error) => {
    const e = new Error(error.message || 'Kesalahan database');
    e.code = error.code;
    if (error.code === 'PGRST202' || error.code === '42P01' || error.code === 'PGRST205' || /portfolio_/.test(error.message || '') && /(not find|does not exist)/i.test(error.message || '')) e.code = 'no-schema';
    return e;
  };
  async function checkAdmin() {
    const { data, error } = await sb.rpc('portfolio_is_admin');
    if (error) throw dbError(error);
    return data === true;
  }
  async function loadRemote() {
    const { data, error } = await sb.from('portfolio_content').select('data, updated_at, updated_by').eq('id', 1).maybeSingle();
    if (error) throw dbError(error);
    return data;
  }
  async function refreshUnread() {
    if (S.mode !== 'db') return;
    const { count, error } = await sb.from('portfolio_messages').select('id', { count: 'exact', head: true }).eq('status', 'new');
    if (!error) { S.unread = count || 0; const b = $('#unreadBadge'); if (b) { b.textContent = String(S.unread); b.hidden = !S.unread; } }
  }
  // ------------------------------------------------------------
  // IMAGE / FILE UPLOAD (Supabase Storage)
  // ------------------------------------------------------------
  function readAsDataURL(file) {
    return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
  }
  async function compressImage(file, maxW, format) {
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) return null;
    const url = URL.createObjectURL(file);
    try {
      const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const cv = document.createElement('canvas');
      if (format === 'icon') {
        // square, centred crop for favicons (PNG keeps transparency and works in every browser)
        const side = Math.min(im.naturalWidth, im.naturalHeight), out = Math.min(maxW || 512, side);
        cv.width = cv.height = out;
        cv.getContext('2d').drawImage(im, (im.naturalWidth - side) / 2, (im.naturalHeight - side) / 2, side, side, 0, 0, out, out);
        const blob = await new Promise((res) => cv.toBlob(res, 'image/png'));
        return { blob, ext: 'png' };
      }
      const scale = Math.min(1, (maxW || 1600) / im.naturalWidth);
      cv.width = Math.round(im.naturalWidth * scale);
      cv.height = Math.round(im.naturalHeight * scale);
      cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
      const type = cv.toDataURL('image/webp', 0.84).startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';
      const blob = await new Promise((res) => cv.toBlob(res, type, 0.84));
      return { blob, ext: type === 'image/webp' ? 'webp' : 'jpg' };
    } finally { URL.revokeObjectURL(url); }
  }
  /** Path inside our Storage bucket for a public URL we uploaded, or null for anything else. */
  function storagePath(url) {
    const m = /\/storage\/v1\/object\/public\/portfolio-media\/([^?#]+)/.exec(String(url || ''));
    return m ? decodeURIComponent(m[1]) : null;
  }
  /**
   * Remove an uploaded file from the draft. The Storage object itself is deleted only after the next
   * successful publish (the live site keeps linking to it until then; discarding the draft cancels it).
   */
  async function removeUploadedFile(url, what) {
    if (!(await confirmBox('Hapus ' + (what || 'file') + '?', storagePath(url)
      ? 'File dilepas dari draft sekarang, lalu dihapus permanen dari penyimpanan saat Anda klik Publikasikan. Klik "Buang draft" kalau berubah pikiran.'
      : 'Link dilepas dari draft. Perubahan tampil di situs setelah Publikasikan.', 'Hapus', true))) return false;
    if (storagePath(url) && !S.pendingDeletes.includes(url)) S.pendingDeletes.push(url);
    return true;
  }
  /** After publishing: delete queued files that the published content no longer references. */
  async function flushPendingDeletes() {
    if (S.mode !== 'db' || !S.pendingDeletes.length) return;
    const used = JSON.stringify(S.published);
    const paths = S.pendingDeletes.filter((u) => !used.includes(u)).map(storagePath).filter(Boolean);
    S.pendingDeletes = [];
    if (!paths.length) return;
    const { error } = await sb.storage.from(BUCKET).remove(paths);
    if (error) toast('Konten tersimpan, tapi file lama gagal dihapus dari penyimpanan: ' + error.message, 'error', 7000);
    else toast(paths.length === 1 ? 'File lama dihapus dari penyimpanan.' : paths.length + ' file lama dihapus dari penyimpanan.', 'ok');
  }

  /** Returns the URL to store in the content (public Storage URL, or a data URL in local mode). */
  async function uploadFile(file, { image, maxW, format } = {}) {
    if (file.size > 15 * 1024 * 1024) throw new Error('File terlalu besar (maks 15 MB).');
    let blob = file, ext = (file.name.split('.').pop() || 'bin').toLowerCase();
    if (image) { const c = await compressImage(file, maxW, format); if (c) { blob = c.blob; ext = c.ext; } }
    if (S.mode !== 'db') return readAsDataURL(blob);
    const d = new Date();
    const path = `${d.getFullYear()}/${slug(file.name.replace(/\.[^.]+$/, '')).slice(0, 30)}-${d.getTime().toString(36)}.${ext}`;
    const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type || file.type, cacheControl: '31536000', upsert: false });
    if (error) throw new Error(error.message);
    return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }

  // ------------------------------------------------------------
  // FIELD ENGINE
  // ------------------------------------------------------------
  const COLORS = [['blue', 'Biru', '#3b82f6'], ['purple', 'Ungu', '#8b5cf6'], ['green', 'Hijau', '#10b981'], ['orange', 'Oranye', '#f59e0b'], ['pink', 'Merah muda', '#ec4899'], ['teal', 'Toska', '#14b8a6'], ['red', 'Merah', '#ef4444']];
  const colorHex = (c) => (COLORS.find((x) => x[0] === c) || COLORS[0])[2];

  function asI18n(v) { return v && typeof v === 'object' ? v : { en: v || '', id: v || '' }; }

  function iconPreview(v, size) {
    if (!v) return h('span', { class: 'ic muted' }, '—');
    return isIconName(v) ? icon(v, size || 18) : h('span', { class: 'emoji' }, v);
  }

  function rowControls(arr, i, rerender) {
    return h('div', { class: 'row-ctl' },
      h('button', { type: 'button', class: 'icon-btn sm', title: 'Naik', 'aria-label': 'Naik', disabled: i === 0, onclick: () => { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; changed(); rerender(); } }, icon('up', 14)),
      h('button', { type: 'button', class: 'icon-btn sm', title: 'Turun', 'aria-label': 'Turun', disabled: i === arr.length - 1, onclick: () => { [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; changed(); rerender(); } }, icon('down', 14)),
      h('button', { type: 'button', class: 'icon-btn sm danger', title: 'Hapus', 'aria-label': 'Hapus', onclick: () => { arr.splice(i, 1); changed(); rerender(); } }, icon('trash', 14)));
  }

  let fieldSeq = 0;
  function field(f, obj) {
    const id = 'f' + (++fieldSeq);
    const wrap = h('div', { class: 'field' + (f.wide || ['i18n', 'i18nArea', 'i18nList', 'tags', 'list', 'strings', 'typewriter', 'group', 'checkboxes', 'image', 'textarea'].includes(f.type) ? ' wide' : '') });
    const label = f.label ? h('label', { class: 'f-label', for: id }, f.label, f.required ? h('span', { class: 'req' }, ' *') : null) : null;
    const help = f.help ? h('p', { class: 'f-help' }, f.help) : null;
    const set = (v) => { obj[f.key] = v; changed(); if (f.onChange) f.onChange(v, obj); };
    const val = obj[f.key];
    let control;

    switch (f.type) {
      case 'text': case 'url': case 'email': case 'number':
        control = h('input', { id, type: f.type === 'number' ? 'number' : f.type === 'email' ? 'email' : f.type === 'url' ? 'url' : 'text', value: val == null ? '' : val, placeholder: f.placeholder || '', oninput: (e) => set(e.target.value) });
        if (f.upload) {
          const input = control;
          const info = h('div', { class: 'file-info' });
          const drawInfo = () => {
            const v = obj[f.key];
            info.replaceChildren();
            if (!v) { info.hidden = true; return; }
            info.hidden = false;
            const name = decodeURIComponent(String(v).split(/[?#]/)[0].split('/').pop() || 'file');
            const isLocal = String(v).startsWith('data:');
            info.append(
              h('span', { class: 'file-name' }, icon('file', 15), h('span', null, isLocal ? 'File lokal (belum diunggah)' : name)),
              isLocal ? null : h('a', { class: 'btn sm', href: imgSrc(v), target: '_blank', rel: 'noopener' }, icon('external', 14), 'Lihat'),
              h('button', { type: 'button', class: 'btn sm danger', onclick: async () => {
                if (!(await removeUploadedFile(obj[f.key], f.fileNoun || 'file'))) return;
                input.value = ''; set(''); drawInfo();
                toast(S.mode === 'db' ? 'File dilepas. Klik Publikasikan untuk menghapusnya permanen.' : 'File dilepas dari draft.', 'ok', 5000);
              } }, icon('trash', 14), 'Hapus file'));
          };
          input.addEventListener('input', drawInfo);
          control = h('div', { class: 'upload-field' },
            h('div', { class: 'inline' }, input, uploadButton({ accept: f.accept || '.pdf,image/*', image: false }, (path) => {
              const old = obj[f.key];
              if (old && old !== path && storagePath(old) && !S.pendingDeletes.includes(old)) S.pendingDeletes.push(old);
              input.value = path; set(path); drawInfo();
            })),
            info);
          drawInfo();
        }
        break;
      case 'textarea':
        control = h('textarea', { id, rows: f.rows || 4, oninput: (e) => set(e.target.value) }, val || '');
        break;
      case 'i18n': case 'i18nArea': {
        const v = asI18n(val);
        if (val !== v) obj[f.key] = v;
        const mk = (lang) => {
          const attrs = { 'aria-label': `${f.label} (${lang.toUpperCase()})`, placeholder: lang === 'en' ? 'English' : 'Bahasa Indonesia', oninput: (e) => { v[lang] = e.target.value; set(v); } };
          return f.type === 'i18nArea' ? h('textarea', { ...attrs, rows: f.rows || 3, id: lang === 'en' ? id : null }, v[lang] || '') : h('input', { ...attrs, id: lang === 'en' ? id : null, type: 'text', value: v[lang] || '' });
        };
        const enEl = mk('en'), idEl = mk('id');
        control = h('div', { class: 'i18n' },
          h('div', { class: 'i18n-col' }, h('span', { class: 'lang' }, 'EN'), enEl),
          h('div', { class: 'i18n-col' }, h('span', { class: 'lang' }, 'ID'), idEl,
            h('button', { type: 'button', class: 'link-btn', title: 'Salin teks EN ke ID', onclick: () => { v.id = v.en; idEl.value = v.en || ''; set(v); } }, 'salin dari EN')));
        break;
      }
      case 'bool':
        control = h('label', { class: 'switch' }, h('input', { id, type: 'checkbox', checked: f.invert ? val === false : val !== false && !!(val || f.defaultOn), onchange: (e) => set(f.invert ? !e.target.checked : e.target.checked) }), h('span', { class: 'slider' }), h('span', { class: 'switch-label' }, f.switchLabel || ''));
        break;
      case 'select': {
        const opts = typeof f.options === 'function' ? f.options() : f.options;
        control = h('select', { id, onchange: (e) => set(e.target.value) }, opts.map((o) => h('option', { value: o.value, selected: String(val) === String(o.value) }, o.label)));
        if (val == null && opts[0]) obj[f.key] = opts[0].value;
        break;
      }
      case 'checkboxes': {
        const opts = typeof f.options === 'function' ? f.options() : f.options;
        const arr = Array.isArray(val) ? val : (obj[f.key] = []);
        control = opts.length ? h('div', { class: 'checks' }, opts.map((o) => h('label', { class: 'check' },
          h('input', { type: 'checkbox', checked: arr.includes(o.value), onchange: (e) => { const i = arr.indexOf(o.value); if (e.target.checked && i < 0) arr.push(o.value); if (!e.target.checked && i >= 0) arr.splice(i, 1); set(arr); } }), o.label)))
          : h('p', { class: 'f-help' }, f.emptyText || 'Belum ada pilihan.');
        break;
      }
      case 'color':
        control = h('div', { class: 'colors', role: 'radiogroup', 'aria-label': f.label }, COLORS.map(([k, name, hex]) => h('button', {
          type: 'button', class: 'swatch' + ((val || 'blue') === k ? ' on' : ''), style: `--c:${hex}`, title: name, 'aria-label': name, 'aria-pressed': String((val || 'blue') === k),
          onclick: (e) => { set(k); e.currentTarget.parentElement.querySelectorAll('.swatch').forEach((b) => { b.classList.toggle('on', b === e.currentTarget); b.setAttribute('aria-pressed', String(b === e.currentTarget)); }); },
        })));
        break;
      case 'hex': {
        const txt = h('input', { type: 'text', value: val || '#3b82f6', class: 'hex-text', 'aria-label': f.label + ' (hex)', oninput: (e) => { if (/^#[0-9a-f]{6}$/i.test(e.target.value)) { pick.value = e.target.value; set(e.target.value); } } });
        const pick = h('input', { id, type: 'color', value: /^#[0-9a-f]{6}$/i.test(val || '') ? val : '#3b82f6', oninput: (e) => { txt.value = e.target.value; set(e.target.value); } });
        control = h('div', { class: 'inline' }, pick, txt);
        break;
      }
      case 'icon': {
        const prev = h('span', { class: 'icon-prev' }, iconPreview(val, 20));
        const name = h('span', { class: 'icon-name' }, val ? (isIconName(val) ? val : 'emoji') : 'pilih');
        control = h('button', { id, type: 'button', class: 'btn icon-pick', onclick: () => iconPicker(obj[f.key], f.emoji !== false, (v) => { set(v); prev.replaceChildren(iconPreview(v, 20)); name.textContent = v ? (isIconName(v) ? v : 'emoji') : 'pilih'; }) }, prev, name);
        break;
      }
      case 'image': {
        const preview = h('div', { class: 'img-prev' });
        const showPrev = (p) => preview.replaceChildren(p ? h('img', { src: imgSrc(p), alt: '', onerror: (e) => { e.target.replaceWith(h('span', { class: 'muted' }, 'Belum tersedia di situs (tunggu deploy)')); } }) : h('span', { class: 'muted' }, 'Tidak ada gambar'));
        showPrev(val);
        const pathIn = h('input', { id, type: 'text', value: val && !String(val).startsWith('data:') ? val : (val ? '(gambar lokal)' : ''), placeholder: 'contoh: project-1.jpg', oninput: (e) => { set(e.target.value); showPrev(e.target.value); } });
        control = h('div', { class: 'img-field' }, preview, h('div', { class: 'img-ctl' }, pathIn,
          h('div', { class: 'inline' },
            uploadButton({ accept: f.accept || 'image/*', image: true, maxW: f.maxW, format: f.format }, (p) => { pathIn.value = p.startsWith('data:') ? '(gambar lokal)' : p; set(p); showPrev(p); }),
            h('button', { type: 'button', class: 'btn sm', onclick: async () => {
              if (!obj[f.key]) return;
              if (storagePath(obj[f.key]) && !(await removeUploadedFile(obj[f.key], 'gambar'))) return;
              pathIn.value = ''; set(''); showPrev('');
            } }, 'Hapus gambar'))));
        break;
      }
      case 'strings': {
        const arr = Array.isArray(val) ? val : (obj[f.key] = []);
        const box = h('div', { class: 'chips' });
        const draw = () => box.replaceChildren(...arr.map((s, i) => h('span', { class: 'chip' }, s, h('button', { type: 'button', 'aria-label': 'Hapus ' + s, onclick: () => { arr.splice(i, 1); set(arr); draw(); } }, '×'))),
          h('input', { id, type: 'text', placeholder: 'Ketik lalu Enter', onkeydown: (e) => { if ((e.key === 'Enter' || e.key === ',') && e.target.value.trim()) { e.preventDefault(); arr.push(e.target.value.trim()); set(arr); draw(); setTimeout(() => box.querySelector('input').focus(), 0); } } }));
        draw();
        control = box;
        break;
      }
      case 'typewriter': {
        const v = val && typeof val === 'object' ? val : (obj[f.key] = { en: [], id: [] });
        control = h('div', { class: 'i18n' }, ['en', 'id'].map((l) => {
          v[l] = v[l] || [];
          const holder = {}; holder.words = v[l];
          return h('div', { class: 'i18n-col' }, h('span', { class: 'lang' }, l.toUpperCase()), field({ key: 'words', type: 'strings', onChange: () => set(v) }, holder));
        }));
        break;
      }
      case 'i18nList': {
        const arr = Array.isArray(val) ? val : (obj[f.key] = []);
        const box = h('div', { class: 'rows' });
        const draw = () => {
          box.replaceChildren(...arr.map((it, i) => {
            const v = asI18n(it); arr[i] = v;
            const mk = (l) => (f.area
              ? h('textarea', { rows: 2, 'aria-label': `${f.label} ${i + 1} (${l.toUpperCase()})`, placeholder: l === 'en' ? 'English' : 'Bahasa Indonesia', oninput: (e) => { v[l] = e.target.value; set(arr); } }, v[l] || '')
              : h('input', { type: 'text', 'aria-label': `${f.label} ${i + 1} (${l.toUpperCase()})`, placeholder: l === 'en' ? 'English' : 'Bahasa Indonesia', value: v[l] || '', oninput: (e) => { v[l] = e.target.value; set(arr); } }));
            return h('div', { class: 'row' }, h('div', { class: 'row-fields two' }, mk('en'), mk('id')), rowControls(arr, i, draw));
          }), h('button', { type: 'button', class: 'btn sm add', onclick: () => { arr.push({ en: '', id: '' }); set(arr); draw(); const ins = box.querySelectorAll('.row input, .row textarea'); if (ins.length) ins[ins.length - 2].focus(); } }, icon('plus', 14), f.addLabel || 'Tambah baris'));
        };
        draw();
        control = box;
        break;
      }
      case 'tags': {
        const arr = Array.isArray(val) ? val : (obj[f.key] = []);
        const box = h('div', { class: 'rows' });
        const draw = () => {
          box.replaceChildren(...arr.map((tg, i) => {
            tg.text = asI18n(tg.text);
            return h('div', { class: 'row' },
              h('div', { class: 'row-fields tags' },
                h('input', { type: 'text', 'aria-label': `Tag ${i + 1} (EN)`, placeholder: 'Tag (EN)', value: tg.text.en || '', oninput: (e) => { tg.text.en = e.target.value; set(arr); } }),
                h('input', { type: 'text', 'aria-label': `Tag ${i + 1} (ID)`, placeholder: 'Tag (ID)', value: tg.text.id || '', oninput: (e) => { tg.text.id = e.target.value; set(arr); } }),
                h('select', { 'aria-label': `Warna tag ${i + 1}`, onchange: (e) => { tg.color = e.target.value; set(arr); } }, COLORS.map(([k, n]) => h('option', { value: k, selected: (tg.color || 'blue') === k }, n)))),
              rowControls(arr, i, draw));
          }), h('button', { type: 'button', class: 'btn sm add', onclick: () => { arr.push({ text: { en: '', id: '' }, color: COLORS[arr.length % 4][0] }); set(arr); draw(); } }, icon('plus', 14), 'Tambah tag'));
        };
        draw();
        control = box;
        break;
      }
      case 'list': {
        const arr = Array.isArray(val) ? val : (obj[f.key] = []);
        const box = h('div', { class: 'rows' });
        const draw = () => {
          box.replaceChildren(...arr.map((it, i) => h('div', { class: 'row card-row' },
            h('div', { class: 'row-fields grid' }, f.fields.map((sf) => field(sf, it))),
            h('div', { class: 'row-side' }, rowControls(arr, i, draw)))),
          h('button', { type: 'button', class: 'btn sm add', onclick: () => { const n = f.make ? f.make(arr) : {}; arr.push(n); set(arr); draw(); } }, icon('plus', 14), f.addLabel || 'Tambah'));
        };
        draw();
        control = box;
        break;
      }
      case 'group': {
        const sub = val && typeof val === 'object' ? val : (obj[f.key] = {});
        control = h('fieldset', { class: 'group' }, f.legend ? h('legend', null, f.legend) : null, h('div', { class: 'form-grid' }, f.fields.map((sf) => field(sf, sub))));
        break;
      }
      default:
        control = h('span', null, 'Unknown field ' + f.type);
    }
    if (f.type === 'group') { wrap.append(control); if (help) wrap.append(help); return wrap; }
    wrap.append(...[label, control, help].filter(Boolean));
    return wrap;
  }

  function uploadButton({ accept, image, maxW, format }, onDone) {
    const input = h('input', { type: 'file', accept, class: 'sr-only', tabindex: '-1', 'aria-hidden': 'true' });
    const btn = h('button', { type: 'button', class: 'btn sm', onclick: () => input.click() }, icon('upload', 14), image ? 'Unggah gambar' : 'Unggah file');
    input.addEventListener('change', async () => {
      const file = input.files && input.files[0];
      input.value = '';
      if (!file) return;
      btn.disabled = true;
      const old = btn.lastChild.textContent;
      btn.lastChild.textContent = 'Mengunggah…';
      try {
        const p = await uploadFile(file, { image, maxW, format });
        onDone(p);
        toast(S.mode === 'db' ? 'File diunggah.' : 'Gambar disimpan di draft (mode lokal).', 'ok');
      } catch (e) {
        toast('Gagal mengunggah: ' + e.message, 'error', 6000);
      } finally {
        btn.disabled = false;
        btn.lastChild.textContent = old;
      }
    });
    return h('span', null, btn, input);
  }

  function iconPicker(current, allowEmoji, onPick) {
    const names = Object.keys(window.PORTFOLIO_ICONS).filter((n) => !ADMIN_ONLY_ICONS.includes(n));
    const emojiIn = h('input', { type: 'text', maxlength: 8, placeholder: 'mis. 🏆', value: current && !isIconName(current) ? current : '', 'aria-label': 'Emoji' });
    const close = modal({
      title: 'Pilih ikon',
      wide: true,
      body: h('div', null,
        h('div', { class: 'icon-grid' }, names.map((n) => h('button', { type: 'button', class: 'icon-cell' + (n === current ? ' on' : ''), title: n, onclick: () => { onPick(n); close(); } }, icon(n, 22), h('span', null, n)))),
        allowEmoji ? h('div', { class: 'emoji-row' }, h('label', null, 'Atau pakai emoji: '), emojiIn, h('button', { type: 'button', class: 'btn sm', onclick: () => { if (emojiIn.value.trim()) { onPick(emojiIn.value.trim()); close(); } } }, 'Pakai emoji')) : null),
    });
  }

  function formGrid(fields, obj) { return h('div', { class: 'form-grid' }, fields.map((f) => field(f, obj))); }

  // textareas grow with their content (no hidden text behind a scrollbar)
  const autosize = (ta) => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, 480) + 'px'; };
  document.addEventListener('input', (e) => { if (e.target.tagName === 'TEXTAREA' && e.target.closest('.form-grid, .rows, .i18n')) autosize(e.target); });
  new MutationObserver((muts) => muts.forEach((m) => m.addedNodes.forEach((n) => {
    if (n.nodeType === 1) n.querySelectorAll && n.querySelectorAll('.form-grid textarea, .rows textarea, .i18n textarea').forEach((ta) => requestAnimationFrame(() => autosize(ta)));
  }))).observe(document.body, { childList: true, subtree: true });

  // ------------------------------------------------------------
  // COLLECTION (list + modal editor) – the CRUD workhorse
  // ------------------------------------------------------------
  function collection(opts) {
    // opts: { title, desc, arr: () => array, schema, summary(item) => {title, sub, img, icon, color}, make(arr) => newItem, idFrom(item), noun }
    const box = h('div', { class: 'collection' });
    const draw = () => {
      const arr = opts.arr();
      const list = arr.length ? h('ul', { class: 'items' }, arr.map((it, i) => {
        const s = opts.summary(it);
        const hidden = it.visible === false;
        return h('li', { class: 'item' + (hidden ? ' is-hidden' : '') },
          s.img ? h('img', { class: 'thumb', src: imgSrc(s.img), alt: '', onerror: (e) => { e.target.replaceWith(h('div', { class: 'thumb ph' }, icon('image', 18))); } })
            : h('div', { class: 'thumb ph', style: s.color ? `color:${colorHex(s.color)}` : '' }, iconPreview(s.icon || 'file', 18)),
          h('button', { type: 'button', class: 'item-main', onclick: () => edit(i) },
            h('strong', null, s.title || '(tanpa judul)'), s.sub ? h('span', { class: 'muted' }, s.sub) : null,
            hidden ? h('span', { class: 'pill' }, 'disembunyikan') : null),
          h('div', { class: 'item-actions' },
            h('button', { type: 'button', class: 'icon-btn sm', title: 'Naik', 'aria-label': 'Naik', disabled: i === 0, onclick: () => move(i, -1) }, icon('up', 15)),
            h('button', { type: 'button', class: 'icon-btn sm', title: 'Turun', 'aria-label': 'Turun', disabled: i === arr.length - 1, onclick: () => move(i, 1) }, icon('down', 15)),
            opts.noHide ? null : h('button', { type: 'button', class: 'icon-btn sm', title: hidden ? 'Tampilkan' : 'Sembunyikan', 'aria-label': hidden ? 'Tampilkan' : 'Sembunyikan', onclick: () => { it.visible = hidden; changed(); draw(); } }, icon(hidden ? 'eyeoff' : 'eye', 15)),
            opts.noDuplicate ? null : h('button', { type: 'button', class: 'icon-btn sm', title: 'Duplikat', 'aria-label': 'Duplikat', onclick: () => duplicate(i) }, icon('copy', 15)),
            h('button', { type: 'button', class: 'icon-btn sm', title: 'Edit', 'aria-label': 'Edit', onclick: () => edit(i) }, icon('pen', 15)),
            opts.canDelete && !opts.canDelete(it) ? null : h('button', { type: 'button', class: 'icon-btn sm danger', title: 'Hapus', 'aria-label': 'Hapus', onclick: () => remove(i) }, icon('trash', 15))));
      })) : h('p', { class: 'empty' }, 'Belum ada ' + (opts.noun || 'item') + '. Klik "Tambah" untuk membuat yang pertama.');
      box.replaceChildren(
        h('div', { class: 'card-head' },
          h('div', null, h('h3', null, opts.title, h('span', { class: 'count' }, String(arr.length))), opts.desc ? h('p', { class: 'muted' }, opts.desc) : null),
          opts.noAdd ? null : h('button', { type: 'button', class: 'btn primary', onclick: opts.onAdd || add }, icon('plus', 15), 'Tambah ' + (opts.noun || ''))),
        list);
    };
    const move = (i, d) => { const a = opts.arr(); [a[i], a[i + d]] = [a[i + d], a[i]]; changed(); draw(); };
    const duplicate = (i) => {
      const a = opts.arr();
      const c = clone(a[i]);
      if ('id' in c) c.id = uniqueId((c.id || 'item') + '-salinan', a.map((x) => x.id));
      a.splice(i + 1, 0, c); changed(); draw(); toast('Item diduplikat.', 'ok');
    };
    const remove = async (i) => {
      const a = opts.arr();
      const s = opts.summary(a[i]);
      if (!(await confirmBox('Hapus ' + (opts.noun || 'item') + '?', `"${s.title || 'Item'}" akan dihapus dari draft. Perubahan baru tampil di situs setelah dipublikasikan.`, 'Hapus', true))) return;
      a.splice(i, 1); changed(); draw(); toast('Dihapus.', 'ok');
    };
    const add = () => openEditor(null);
    const edit = (i) => openEditor(i);
    const openEditor = (index) => openItemEditor({ ...opts, index, onDone: draw });
    draw();
    return box;
  }

  // ------------------------------------------------------------
  // SCHEMAS
  // ------------------------------------------------------------
  const visibleField = { key: 'visible', type: 'bool', label: 'Tampilkan di situs', defaultOn: true, switchLabel: 'Tampil' };
  const tabOptions = () => S.draft.experience.tabs.map((t) => ({ value: t.key, label: tx(t.label, 'id') || t.key }));
  const filterOptions = () => S.draft.projects.filters.map((f) => ({ value: f.key, label: tx(f.label, 'id') || f.key }));

  const SCHEMA = {
    sectionHeading: [
      { key: 'nav', type: 'i18n', label: 'Teks di menu navigasi', help: 'Kosongkan untuk tidak menampilkan di menu.' },
      { key: 'label', type: 'i18n', label: 'Label kecil di atas judul' },
      { key: 'title', type: 'i18n', label: 'Judul (bagian biasa)' },
      { key: 'titleGrad', type: 'i18n', label: 'Judul (bagian berwarna gradasi)' },
      { key: 'titleBreak', type: 'bool', label: 'Gradasi di baris baru', switchLabel: 'Ya' },
      { key: 'subtitle', type: 'i18nArea', label: 'Subjudul / deskripsi singkat', rows: 2 },
    ],
    social: [
      { key: 'label', type: 'text', label: 'Nama', required: true, placeholder: 'LinkedIn' },
      { key: 'icon', type: 'icon', label: 'Ikon', emoji: false },
      { key: 'url', type: 'url', label: 'URL', required: true, wide: true, placeholder: 'https://…' },
      { key: 'value', type: 'text', label: 'Teks yang ditampilkan', help: 'Contoh: username. Dipakai di bagian Kontak.' },
      { key: 'color', type: 'color', label: 'Warna' },
      { key: 'showInHero', type: 'bool', label: 'Kartu profil (Beranda)', switchLabel: 'Tampil' },
      { key: 'showInContact', type: 'bool', label: 'Bagian Kontak', switchLabel: 'Tampil' },
      { key: 'showInFooter', type: 'bool', label: 'Footer', switchLabel: 'Tampil' },
      visibleField,
    ],
    aboutCard: [
      { key: 'title', type: 'i18n', label: 'Judul', required: true },
      { key: 'desc', type: 'i18nArea', label: 'Deskripsi' },
      { key: 'icon', type: 'icon', label: 'Ikon' },
      { key: 'color', type: 'color', label: 'Warna' },
      visibleField,
    ],
    experience: [
      { key: 'role', type: 'i18n', label: 'Posisi / peran', required: true },
      { key: 'tab', type: 'select', label: 'Kategori (tab)', options: tabOptions },
      { key: 'period', type: 'text', label: 'Periode', placeholder: 'Jan 2025 – Jun 2025' },
      { key: 'org', type: 'text', label: 'Organisasi / perusahaan', wide: true },
      { key: 'location', type: 'i18n', label: 'Lokasi / keterangan' },
      { key: 'icon', type: 'icon', label: 'Ikon (di popup detail)' },
      { key: 'color', type: 'color', label: 'Warna titik timeline' },
      { key: 'bullets', type: 'i18nList', label: 'Poin di kartu', area: true, addLabel: 'Tambah poin' },
      { key: 'tags', type: 'tags', label: 'Tag di kartu' },
      { key: 'detail', type: 'group', legend: 'Popup "Lihat Detail"', fields: [
        { key: 'org', type: 'text', label: 'Organisasi lengkap', wide: true, help: 'Kosongkan untuk memakai organisasi + lokasi.' },
        { key: 'desc', type: 'i18nArea', label: 'Gambaran umum' },
        { key: 'responsibilities', type: 'i18nList', label: 'Tanggung jawab utama', area: true, addLabel: 'Tambah tanggung jawab', help: 'Kosongkan untuk memakai poin di kartu.' },
        { key: 'learning', type: 'i18nArea', label: 'Pembelajaran & dampak' },
        { key: 'tags', type: 'tags', label: 'Tag di popup', help: 'Kosongkan untuk memakai tag kartu.' },
      ] },
      visibleField,
    ],
    project: [
      { key: 'title', type: 'i18n', label: 'Judul proyek', required: true },
      { key: 'desc', type: 'i18nArea', label: 'Deskripsi singkat (kartu)' },
      { key: 'image', type: 'image', label: 'Gambar sampul' },
      { key: 'icon', type: 'icon', label: 'Ikon cadangan', emoji: false, help: 'Tampil jika tidak ada gambar.' },
      { key: 'year', type: 'text', label: 'Tahun', placeholder: '2025' },
      { key: 'badge', type: 'i18n', label: 'Label kategori', placeholder: 'Full-Stack Web' },
      { key: 'badgeColor', type: 'color', label: 'Warna label' },
      { key: 'categories', type: 'checkboxes', label: 'Filter yang cocok', options: filterOptions, emptyText: 'Buat filter dulu di bagian "Filter proyek".' },
      { key: 'featured', type: 'bool', label: 'Unggulan', switchLabel: 'Ya' },
      { key: 'tags', type: 'tags', label: 'Tag teknologi di kartu' },
      { key: 'github', type: 'url', label: 'Link GitHub', placeholder: 'https://github.com/…' },
      { key: 'live', type: 'url', label: 'Link demo / live', placeholder: 'https://…' },
      { key: 'detail', type: 'group', legend: 'Popup "Lihat Detail"', fields: [
        { key: 'category', type: 'i18n', label: 'Kategori lengkap' },
        { key: 'desc', type: 'i18nArea', label: 'Deskripsi lengkap', rows: 4 },
        { key: 'challenges', type: 'i18nList', label: 'Fitur & tantangan', area: true, addLabel: 'Tambah poin' },
        { key: 'outcome', type: 'i18nArea', label: 'Hasil & dampak' },
        { key: 'tech', type: 'strings', label: 'Daftar teknologi' },
      ] },
      visibleField,
    ],
    cert: [
      { key: 'title', type: 'i18n', label: 'Nama sertifikasi', required: true },
      { key: 'issuer', type: 'text', label: 'Penerbit', placeholder: 'Dicoding' },
      { key: 'year', type: 'text', label: 'Tahun', placeholder: '2026' },
      { key: 'desc', type: 'i18nArea', label: 'Deskripsi' },
      { key: 'icon', type: 'icon', label: 'Ikon', emoji: false },
      { key: 'color1', type: 'hex', label: 'Warna gradasi 1' },
      { key: 'color2', type: 'hex', label: 'Warna gradasi 2' },
      { key: 'image', type: 'image', label: 'Logo (opsional, menggantikan ikon)', maxW: 300 },
      { key: 'url', type: 'url', label: 'Link kredensial / file sertifikat', wide: true, upload: true, accept: '.pdf,image/*', help: 'Tempel link, atau unggah PDF/gambar sertifikat.' },
      { key: 'tags', type: 'tags', label: 'Tag' },
      visibleField,
    ],
    skillGroup: [
      { key: 'title', type: 'i18n', label: 'Nama kelompok', required: true },
      { key: 'icon', type: 'icon', label: 'Ikon' },
      { key: 'color', type: 'color', label: 'Warna' },
      { key: 'items', type: 'i18nList', label: 'Daftar keahlian', addLabel: 'Tambah keahlian' },
      visibleField,
    ],
    customItem: [
      { key: 'title', type: 'i18n', label: 'Judul', required: true },
      { key: 'subtitle', type: 'i18n', label: 'Subjudul / label' },
      { key: 'date', type: 'text', label: 'Tanggal / periode' },
      { key: 'color', type: 'color', label: 'Warna aksen' },
      { key: 'desc', type: 'i18nArea', label: 'Deskripsi', help: 'Gunakan **teks** untuk huruf tebal.' },
      { key: 'image', type: 'image', label: 'Gambar' },
      { key: 'icon', type: 'icon', label: 'Ikon (jika tanpa gambar)' },
      { key: 'tags', type: 'tags', label: 'Tag' },
      { key: 'link', type: 'url', label: 'Link', upload: true, help: 'Opsional. Bisa juga unggah file (PDF/gambar).' },
      { key: 'linkLabel', type: 'i18n', label: 'Teks tombol link' },
      visibleField,
    ],
  };
  const LAYOUTS = [
    { value: 'cards', label: 'Kartu (grid)' },
    { value: 'list', label: 'Daftar (baris lebar)' },
    { value: 'timeline', label: 'Timeline' },
    { value: 'gallery', label: 'Galeri gambar' },
    { value: 'text', label: 'Teks saja (paragraf)' },
  ];

  // ------------------------------------------------------------
  // SHARED DEFINITIONS (used by the admin panel AND inline editing on the site)
  // ------------------------------------------------------------
  const RESERVED_IDS = ['admin', 'main', 'app', 'footer'];
  const sectionById = (c, id) => c.sections.find((s) => s.id === id);
  const STAT_SCHEMA = [
    { key: 'value', type: 'text', label: 'Angka', required: true, placeholder: '10 atau 3.72' },
    { key: 'suffix', type: 'text', label: 'Akhiran', placeholder: '+' },
    { key: 'label', type: 'i18n', label: 'Keterangan', required: true },
    visibleField,
  ];
  const e2 = () => ({ en: '', id: '' });

  /** CRUD collections. `key` may carry an argument, e.g. "custom:prestasi". */
  const COLLECTIONS = {
    socials: {
      title: 'Media sosial & link', noun: 'link', schema: SCHEMA.social, arr: (c) => c.socials,
      summary: (s) => ({ title: s.label, sub: s.url, icon: s.icon, color: s.color }),
      make: () => ({ visible: true, label: '', url: '', value: '', icon: 'link', color: 'blue', showInHero: true, showInFooter: true, showInContact: true }),
      idFrom: (s) => s.label,
    },
    stats: {
      title: 'Statistik', noun: 'statistik', desc: 'Angka yang beranimasi di bawah tombol.', schema: STAT_SCHEMA, arr: (c) => c.stats,
      summary: (s) => ({ title: `${s.value}${s.suffix || ''} — ${txId(s.label)}`, icon: 'chart' }),
      make: () => ({ visible: true, value: '', suffix: '+', label: e2() }),
      idFrom: (s) => tx(s.label),
    },
    aboutCards: {
      title: 'Kartu keahlian', noun: 'kartu', schema: SCHEMA.aboutCard, arr: (c) => c.about.cards,
      summary: (c) => ({ title: txId(c.title), sub: txId(c.desc), icon: c.icon, color: c.color }),
      make: () => ({ visible: true, icon: 'star', color: 'blue', title: e2(), desc: e2() }),
      idFrom: (c) => tx(c.title),
    },
    experience: {
      title: 'Daftar pengalaman', noun: 'pengalaman', schema: SCHEMA.experience, arr: (c) => c.experience.items,
      summary: (e, c) => { const t = c.experience.tabs.find((x) => x.key === e.tab); return { title: txId(e.role), sub: [t ? txId(t.label) : '(tab tidak ada!)', e.org, e.period].filter(Boolean).join(' · '), icon: e.icon, color: e.color }; },
      make: (a, c) => ({ visible: true, tab: (c.experience.tabs[0] || {}).key, icon: '⭐', color: 'blue', role: e2(), org: '', location: e2(), period: '', bullets: [], tags: [], detail: { org: '', desc: e2(), responsibilities: [], learning: e2(), tags: [] } }),
      idFrom: (e) => tx(e.role),
      validate: (e, i, c) => (c.experience.tabs.some((t) => t.key === e.tab) ? '' : 'Pilih tab kategori (buat tab dulu jika belum ada).'),
    },
    projects: {
      title: 'Daftar proyek', noun: 'proyek', schema: SCHEMA.project, arr: (c) => c.projects.items,
      summary: (p) => ({ title: txId(p.title), sub: [txId(p.badge), p.year].filter(Boolean).join(' · '), img: p.image, icon: p.icon }),
      make: () => ({ visible: true, featured: false, title: e2(), desc: e2(), badge: e2(), badgeColor: 'blue', year: String(new Date().getFullYear()), image: '', icon: 'monitor', categories: [], tags: [], github: '', live: '', detail: { category: e2(), desc: e2(), challenges: [], outcome: e2(), tech: [] } }),
      idFrom: (p) => tx(p.title),
    },
    certifications: {
      title: 'Daftar sertifikasi', noun: 'sertifikasi', schema: SCHEMA.cert, arr: (c) => c.certifications.items,
      summary: (c) => ({ title: txId(c.title), sub: [c.issuer, c.year].filter(Boolean).join(' · '), img: c.image, icon: c.icon }),
      make: () => ({ visible: true, title: e2(), issuer: '', year: String(new Date().getFullYear()), desc: e2(), icon: 'award', color1: '#667eea', color2: '#764ba2', image: '', url: '', tags: [] }),
      idFrom: (c) => tx(c.title),
    },
    skills: {
      title: 'Kelompok keahlian', noun: 'kelompok', schema: SCHEMA.skillGroup, arr: (c) => c.skills.groups,
      summary: (g) => ({ title: txId(g.title), sub: (g.items || []).map(txId).join(', '), icon: g.icon, color: g.color }),
      make: () => ({ visible: true, title: e2(), icon: 'zap', color: 'blue', items: [] }),
      idFrom: (g) => tx(g.title),
    },
    custom: {
      title: 'Item', noun: 'item', schema: SCHEMA.customItem, arr: (c, id) => (sectionById(c, id) || { items: [] }).items,
      summary: (i) => ({ title: txId(i.title), sub: [txId(i.subtitle), i.date].filter(Boolean).join(' · '), img: i.image, icon: i.icon || 'file', color: i.color }),
      make: () => ({ visible: true, title: e2(), subtitle: e2(), date: '', desc: e2(), image: '', icon: 'star', color: 'blue', tags: [], link: '', linkLabel: e2() }),
      idFrom: (i) => tx(i.title),
    },
  };
  /** Collection options bound to a content object, ready for collection() / openItemEditor(). */
  function collSpec(key, c) {
    const [k, arg] = key.split(':');
    const d = COLLECTIONS[k];
    if (!d) throw new Error('Unknown collection ' + key);
    return {
      key, title: d.title, desc: d.desc, noun: d.noun, schema: d.schema, idFrom: d.idFrom,
      arr: () => d.arr(c, arg),
      summary: (it) => d.summary(it, c),
      make: d.make ? (a) => d.make(a, c) : null,
      validate: d.validate ? (w, i) => d.validate(w, i, c) : null,
    };
  }

  /** Singleton forms: `get(content)` returns the object the fields edit. */
  const FORMS = {
    heroText: {
      title: 'Teks utama Beranda', get: (c) => c.hero, fields: [
        { key: 'available', type: 'bool', label: 'Tampilkan lencana status', defaultOn: true, switchLabel: 'Tampil' },
        { key: 'badge', type: 'i18n', label: 'Teks lencana', placeholder: 'Available for Opportunities' },
        { key: 'title1', type: 'i18n', label: 'Judul baris 1' },
        { key: 'title2', type: 'i18n', label: 'Judul baris 2 (gradasi)' },
        { key: 'typewriter', type: 'typewriter', label: 'Kata berganti (efek mengetik)', help: 'Kata-kata yang bergantian di baris 3.' },
        { key: 'subtitle', type: 'i18nArea', label: 'Deskripsi', help: 'Gunakan **teks** untuk huruf tebal.' },
        { key: 'chips', type: 'i18nList', label: 'Chip keahlian', addLabel: 'Tambah chip' },
        { key: 'scrollHint', type: 'i18n', label: 'Teks petunjuk gulir' },
      ],
    },
    heroButtons: {
      title: 'Tombol Beranda', get: (c) => c.hero, fields: [
        { key: 'ctaPrimary', type: 'group', legend: 'Tombol utama', fields: [{ key: 'label', type: 'i18n', label: 'Teks' }, { key: 'href', type: 'text', label: 'Tujuan', placeholder: '#projects atau https://…' }] },
        { key: 'ctaSecondary', type: 'group', legend: 'Tombol kedua', fields: [{ key: 'label', type: 'i18n', label: 'Teks' }, { key: 'href', type: 'text', label: 'Tujuan', placeholder: '#contact' }] },
        { key: 'cvLabel', type: 'i18n', label: 'Teks tombol CV', placeholder: 'Download CV', help: 'Tombol muncul jika file CV diisi di Profil → Identitas.' },
      ],
    },
    profileIdentity: {
      title: 'Identitas', get: (c) => c.profile, fields: [
        { key: 'fullName', type: 'text', label: 'Nama lengkap', required: true },
        { key: 'displayName', type: 'text', label: 'Nama tampilan (navbar)' },
        { key: 'initial', type: 'text', label: 'Inisial (layar pemuatan)', placeholder: 'W' },
        { key: 'role', type: 'i18n', label: 'Peran singkat', placeholder: 'Student · Designer · Developer' },
        { key: 'photo', type: 'image', label: 'Foto profil', maxW: 800 },
        { key: 'cvUrl', type: 'url', label: 'File CV (PDF)', fileNoun: 'file CV', wide: true, upload: true, accept: '.pdf,application/pdf', placeholder: 'Unggah PDF atau tempel link', help: 'Jika diisi, tombol "Download CV" muncul di Beranda dan bagian Kontak. Kosongkan untuk menyembunyikan.' },
      ],
    },
    profileContact: {
      title: 'Kontak', get: (c) => c.profile, fields: [
        { key: 'email', type: 'email', label: 'Email' },
        { key: 'phone', type: 'text', label: 'Telepon (tampilan)', placeholder: '0823…' },
        { key: 'whatsapp', type: 'text', label: 'Nomor WhatsApp (format internasional)', placeholder: '62823…', help: 'Tanpa + dan spasi. Dipakai untuk tombol telepon dan formulir kontak.' },
        { key: 'location', type: 'text', label: 'Lokasi' },
      ],
    },
    profileCard: {
      title: 'Kartu profil', desc: 'Tag dan lencana mengambang di kartu foto Beranda.', get: (c) => c.profile, fields: [
        { key: 'tags', type: 'tags', label: 'Tag' },
        { key: 'floatBadges', type: 'list', label: 'Lencana mengambang (maks. 2 tampil)', addLabel: 'Tambah lencana', make: () => ({ text: e2(), icon: 'star' }), fields: [
          { key: 'text', type: 'i18n', label: 'Teks' }, { key: 'icon', type: 'icon', label: 'Ikon', emoji: false }] },
      ],
    },
    aboutParagraphs: {
      title: 'Paragraf Tentang', desc: 'Gunakan **teks** untuk huruf tebal.', get: (c) => c.about, fields: [
        { key: 'paragraphs', type: 'i18nList', label: 'Paragraf', area: true, addLabel: 'Tambah paragraf' },
      ],
    },
    aboutInfo: {
      title: 'Info singkat', desc: 'Baris info seperti pendidikan, gelar, lokasi. Baris dengan nilai kosong tidak ditampilkan.', get: (c) => c.about, fields: [
        { key: 'info', type: 'list', label: '', addLabel: 'Tambah info', make: () => ({ label: e2(), value: e2() }), fields: [{ key: 'label', type: 'i18n', label: 'Label' }, { key: 'value', type: 'i18n', label: 'Nilai' }] },
      ],
    },
    expTabs: {
      title: 'Tab kategori pengalaman', desc: 'Contoh: Kerja, Organisasi. Tab tanpa item otomatis disembunyikan.', get: (c) => c.experience, fields: [
        { key: 'tabs', type: 'list', label: '', addLabel: 'Tambah tab', make: (arr) => ({ key: uniqueId('tab', arr.map((t) => t.key)), icon: '⭐', label: e2() }), fields: [
          { key: 'label', type: 'i18n', label: 'Nama tab' },
          { key: 'icon', type: 'text', label: 'Emoji', placeholder: '💼' },
          { key: 'key', type: 'text', label: 'Kode (unik)', help: 'Jangan diubah jika sudah dipakai item.' },
        ] },
      ],
    },
    projFilters: {
      title: 'Filter proyek', desc: 'Tombol filter di atas daftar proyek. Filter tanpa proyek otomatis disembunyikan.', get: (c) => c.projects, fields: [
        { key: 'filters', type: 'list', label: '', addLabel: 'Tambah filter', make: (arr) => ({ key: uniqueId('filter', arr.map((f) => f.key)), label: e2() }), fields: [
          { key: 'label', type: 'i18n', label: 'Nama filter' },
          { key: 'key', type: 'text', label: 'Kode (unik)', help: 'Jangan diubah jika sudah dipakai proyek.' },
        ] },
      ],
    },
    contact: {
      title: 'Formulir kontak', desc: 'Mode "Pesan" menyimpan pesan ke menu Pesan masuk dan mengirim notifikasi email. Mode "WhatsApp" membuka WhatsApp dengan pesan siap kirim.', get: (c) => c.contact, fields: [
        { key: 'formEnabled', type: 'bool', label: 'Tampilkan formulir', defaultOn: true, switchLabel: 'Tampil' },
        { key: 'formMode', type: 'select', label: 'Cara kirim', options: [{ value: 'email', label: 'Pesan ke kotak masuk admin + email' }, { value: 'whatsapp', label: 'Buka WhatsApp' }] },
        { key: 'formTitle', type: 'i18n', label: 'Judul formulir' },
        { key: 'emailSendLabel', type: 'i18n', label: 'Teks tombol (mode Pesan)' },
        { key: 'sendLabel', type: 'i18n', label: 'Teks tombol (mode WhatsApp)' },
        { key: 'showWhatsappLink', type: 'bool', label: 'Link WhatsApp di bawah formulir (mode Pesan)', defaultOn: true, switchLabel: 'Tampil' },
      ],
    },
    seo: {
      title: 'SEO', get: (c) => c.settings, fields: [
        { key: 'metaTitle', type: 'text', label: 'Judul halaman', wide: true },
        { key: 'metaDescription', type: 'i18nArea', label: 'Deskripsi meta', rows: 3 },
        { key: 'siteUrl', type: 'url', label: 'URL situs', placeholder: 'https://…' },
        { key: 'ogImage', type: 'image', label: 'Gambar pratinjau link (og:image)', maxW: 1200 },
        { key: 'favicon', type: 'image', label: 'Favicon (ikon di tab browser)', format: 'icon', maxW: 512, accept: 'image/png,image/jpeg,image/webp,image/svg+xml', help: 'Gambar persegi, minimal 192×192 px. Otomatis dipotong persegi dan disimpan sebagai PNG 512×512. Kosongkan untuk memakai favicon.png bawaan.' },
      ],
    },
    display: {
      title: 'Tampilan', get: (c) => c.settings, fields: [
        { key: 'defaultLang', type: 'select', label: 'Bahasa awal', options: [{ value: 'en', label: 'English' }, { value: 'id', label: 'Bahasa Indonesia' }] },
        { key: 'defaultTheme', type: 'select', label: 'Tema awal', options: [{ value: 'light', label: 'Terang' }, { value: 'dark', label: 'Gelap' }] },
        { key: 'showPreloader', type: 'bool', label: 'Animasi pemuatan', defaultOn: true, switchLabel: 'Aktif' },
        { key: 'showCursorGlow', type: 'bool', label: 'Cahaya kursor (desktop)', defaultOn: true, switchLabel: 'Aktif' },
      ],
    },
    footer: {
      title: 'Footer', get: (c) => c.footer, fields: [
        { key: 'tagline', type: 'i18n', label: 'Tagline' },
        { key: 'copyright', type: 'i18n', label: 'Teks hak cipta', help: '{year} otomatis diganti tahun berjalan.' },
      ],
    },
    customBody: {
      title: 'Paragraf pembuka', desc: 'Opsional. Tampil di atas item. Gunakan **teks** untuk huruf tebal.', get: null, fields: [
        { key: 'body', type: 'i18nList', label: 'Paragraf', area: true, addLabel: 'Tambah paragraf' },
      ],
    },
  };

  /** Fields for a section's settings (visibility, headings, and layout for custom sections). */
  function sectionFields(sec, c, onIdChange) {
    const base = [{ key: 'visible', type: 'bool', label: 'Tampilkan bagian ini', defaultOn: true, switchLabel: 'Tampil' }]
      .concat(sec.type === 'hero' ? [{ key: 'nav', type: 'i18n', label: 'Teks di menu navigasi' }] : SCHEMA.sectionHeading);
    if (sec.type !== 'custom') return base;
    return base.concat([
      { key: 'id', type: 'text', label: 'Kode anchor (#)', help: 'Dipakai di URL, mis. #prestasi. Huruf kecil dan tanda hubung saja (otomatis dirapikan).', onChange: (v, o) => {
        o.id = uniqueId(v, c.sections.filter((x) => x !== o && x !== sec).map((x) => x.id).concat(RESERVED_IDS));
        if (onIdChange) onIdChange(o.id);
      } },
      { key: 'layout', type: 'select', label: 'Tata letak item', options: LAYOUTS },
      { key: 'columns', type: 'select', label: 'Jumlah kolom (kartu/galeri)', options: [{ value: '2', label: '2 kolom' }, { value: '3', label: '3 kolom' }, { value: '4', label: '4 kolom' }] },
    ]);
  }

  /** Modal editor for one item of an array (new when index is null). Edits a copy; writes back on Save. */
  function openItemEditor(opts) {
    const a = opts.arr();
    const isNew = opts.index == null;
    const work = isNew ? Object.assign(opts.make ? opts.make(a) : { visible: true }, opts.preset || {}) : clone(a[opts.index]);
    const errBox = h('p', { class: 'form-error', role: 'alert' });
    const body = h('div', null, h('div', { class: 'form-grid' }, opts.schema.map((f) => field(f, work))), errBox);
    modal({
      title: (isNew ? 'Tambah ' : 'Edit ') + (opts.noun || 'item'),
      wide: true,
      body,
      actions: (close) => [
        h('button', { class: 'btn', onclick: close }, 'Batal'),
        h('button', { class: 'btn primary', onclick: () => {
          const missing = opts.schema.filter((f) => f.required && !(f.type.startsWith('i18n') ? (tx(work[f.key], 'en') || tx(work[f.key], 'id')) : String(work[f.key] || '').trim())).map((f) => f.label);
          if (missing.length) { errBox.textContent = 'Wajib diisi: ' + missing.join(', '); return; }
          if (opts.validate) { const msg = opts.validate(work, opts.index); if (msg) { errBox.textContent = msg; return; } }
          if ('id' in work || opts.idFrom) {
            const others = a.filter((_, j) => j !== opts.index).map((x) => x.id);
            if (!work.id) work.id = uniqueId(opts.idFrom ? opts.idFrom(work) : 'item', others);
            else if (others.includes(work.id)) work.id = uniqueId(work.id, others);
          }
          if (isNew) { if (opts.insertAt != null) a.splice(opts.insertAt, 0, work); else a.push(work); } else a[opts.index] = work;
          if (opts.onSave) opts.onSave(work, isNew);
          changed(); close();
          if (opts.onDone) opts.onDone(work, isNew);
          toast(isNew ? 'Ditambahkan ke draft.' : 'Perubahan disimpan ke draft.', 'ok');
        } }, icon('save', 15), 'Simpan'),
      ],
    });
  }

  /** Modal editing a copy of `obj` with `fields`; copies the edited keys back on Save. */
  function openFormEditor({ title, desc, fields, obj, onDone }) {
    const work = clone(obj);
    const errBox = h('p', { class: 'form-error', role: 'alert' });
    modal({
      title, wide: true,
      body: h('div', null, desc ? h('p', { class: 'muted form-desc' }, desc) : null, h('div', { class: 'form-grid' }, fields.map((f) => field(f, work))), errBox),
      actions: (close) => [
        h('button', { class: 'btn', onclick: close }, 'Batal'),
        h('button', { class: 'btn primary', onclick: () => {
          const missing = fields.filter((f) => f.required && !String(work[f.key] || '').trim()).map((f) => f.label);
          if (missing.length) { errBox.textContent = 'Wajib diisi: ' + missing.join(', '); return; }
          fields.forEach((f) => { if (f.key in work) obj[f.key] = work[f.key]; });
          changed(); close();
          if (onDone) onDone();
          toast('Perubahan disimpan ke draft.', 'ok');
        } }, icon('save', 15), 'Simpan'),
      ],
    });
  }

  // ------------------------------------------------------------
  // PAGES
  // ------------------------------------------------------------
  const BUILTIN_PAGES = {
    hero: { label: 'Beranda (Hero)', icon: 'home' },
    about: { label: 'Tentang', icon: 'users' },
    experience: { label: 'Pengalaman', icon: 'briefcase' },
    projects: { label: 'Proyek', icon: 'layers' },
    certifications: { label: 'Sertifikasi', icon: 'award' },
    skills: { label: 'Keahlian', icon: 'zap' },
    contact: { label: 'Kontak', icon: 'mail' },
  };
  const sectionOf = (type) => S.draft.sections.find((s) => s.type === type);

  function card(title, desc, ...kids) {
    return h('section', { class: 'card' }, title ? h('div', { class: 'card-head' }, h('div', null, h('h3', null, title), desc ? h('p', { class: 'muted' }, desc) : null)) : null, ...kids);
  }
  function pageHead(title, desc, extra) {
    return h('div', { class: 'page-head' }, h('div', null, h('h1', null, title), desc ? h('p', { class: 'muted' }, desc) : null), extra || null);
  }
  function sectionSettingsCard(sec, extraFields) {
    const fields = sectionFields(sec, S.draft).concat(extraFields || []);
    return card('Pengaturan bagian', `Tampil di situs sebagai #${sec.id}. Urutan bagian diatur di menu "Bagian & Menu".`, formGrid(fields, sec));
  }

  const formCard = (k) => { const F = FORMS[k]; return card(F.title, F.desc, formGrid(F.fields, F.get(S.draft))); };

  const PAGES = {
    dashboard() {
      const d = S.draft;
      const stats = [
        ['Pengalaman', d.experience.items.length, 'experience', 'briefcase'],
        ['Proyek', d.projects.items.length, 'projects', 'layers'],
        ['Sertifikasi', d.certifications.items.length, 'certifications', 'award'],
        ['Kelompok keahlian', d.skills.groups.length, 'skills', 'zap'],
        ['Bagian kustom', d.sections.filter((s) => s.type === 'custom').length, 'sections', 'file'],
        ['Media sosial', d.socials.length, 'profile', 'link'],
      ];
      return h('div', null,
        pageHead('Dasbor', `Halo, ${d.profile.displayName || 'Admin'}. Kelola seluruh isi portfolio dari sini.`),
        h('div', { class: 'stat-grid' }, stats.map(([l, n, p, ic]) => h('button', { class: 'stat-card', onclick: () => go(p) }, icon(ic, 20), h('strong', null, String(n)), h('span', null, l)))),
        card('Cara kerja', null, h('ol', { class: 'steps' },
          h('li', null, 'Edit konten di menu kiri. Semua perubahan otomatis tersimpan sebagai ', h('strong', null, 'draft'), ' di browser ini.'),
          h('li', null, 'Klik ', h('strong', null, 'Pratinjau'), ' untuk melihat situs dengan draft (berubah langsung saat Anda mengedit).'),
          h('li', null, 'Klik ', h('strong', null, 'Publikasikan'), ' untuk menyimpan ke database. Perubahan langsung tampil di situs.'))),
        card('Akses admin tersembunyi', 'Tidak ada tombol admin yang terlihat oleh pengunjung.', h('ul', { class: 'steps' },
          h('li', null, 'Buka langsung ', h('code', null, '/admin'), ' di browser.'),
          h('li', null, 'Tekan ', h('kbd', null, 'Ctrl'), ' + ', h('kbd', null, 'Shift'), ' + ', h('kbd', null, 'A'), ' di halaman situs.'),
          h('li', null, 'Di HP atau desktop: tekan dan tahan foto profil di kiri atas sekitar 1 detik, atau ketuk foto itu 5× dengan cepat.'),
          h('li', null, 'Di perangkat yang sudah login, muncul tombol kecil "Admin" di pojok kiri bawah situs.'))),
        S.mode !== 'db' ? h('div', { class: 'notice warn' }, 'Mode lokal: perubahan tidak bisa dipublikasikan langsung. Login di menu Akun, atau ekspor file data/content.js di menu Data & Cadangan.') : null);
    },

    sections() {
      const secs = S.draft.sections;
      return h('div', null,
        pageHead('Bagian & Menu', 'Atur urutan, tampilkan/sembunyikan, ubah judul, atau tambah bagian baru (misalnya Prestasi, Organisasi, Galeri, Testimoni, Publikasi).'),
        collection({
          title: 'Semua bagian halaman', noun: 'bagian', desc: 'Urutan di sini = urutan di situs dan di menu navigasi.',
          arr: () => secs,
          noDuplicate: true,
          canDelete: (s) => s.type === 'custom',
          summary: (s) => ({ title: txId(s.nav) || txId(s.titleGrad) || s.id, sub: (s.type === 'custom' ? 'Bagian kustom · ' + (LAYOUTS.find((l) => l.value === s.layout) || {}).label : BUILTIN_PAGES[s.type].label) + ' · #' + s.id, icon: s.type === 'custom' ? 'file' : BUILTIN_PAGES[s.type].icon }),
          schema: SCHEMA.sectionHeading.concat([visibleField]),
          onAdd: addCustomSection,
          onSave: () => renderShell(),
        }));
    },

    profile() {
      const d = S.draft;
      return h('div', null,
        pageHead('Profil & Sosial', 'Nama, foto, kontak, dan link media sosial yang dipakai di seluruh situs.'),
        formCard('profileIdentity'), formCard('profileContact'), formCard('profileCard'),
        collection(collSpec('socials', d)));
    },

    hero() {
      return h('div', null,
        pageHead('Beranda (Hero)', 'Bagian pertama yang dilihat pengunjung.'),
        sectionSettingsCard(sectionOf('hero')),
        formCard('heroText'), formCard('heroButtons'),
        collection(collSpec('stats', S.draft)));
    },

    about() {
      return h('div', null,
        pageHead('Tentang', 'Cerita singkat, info pribadi, dan kartu keahlian.'),
        sectionSettingsCard(sectionOf('about')),
        formCard('aboutParagraphs'), formCard('aboutInfo'),
        collection(collSpec('aboutCards', S.draft)));
    },

    experience() {
      return h('div', null,
        pageHead('Pengalaman', 'Pengalaman kerja, organisasi, kepanitiaan, dan lainnya.'),
        sectionSettingsCard(sectionOf('experience')),
        formCard('expTabs'),
        collection(collSpec('experience', S.draft)));
    },

    projects() {
      return h('div', null,
        pageHead('Proyek', 'Karya, aplikasi, dan studi kasus.'),
        sectionSettingsCard(sectionOf('projects')),
        formCard('projFilters'),
        collection(collSpec('projects', S.draft)));
    },

    certifications() {
      return h('div', null,
        pageHead('Sertifikasi', 'Sertifikat, kursus, dan penghargaan.'),
        sectionSettingsCard(sectionOf('certifications')),
        collection(collSpec('certifications', S.draft)));
    },

    skills() {
      return h('div', null,
        pageHead('Keahlian', 'Kelompok keahlian teknis dan soft skill.'),
        sectionSettingsCard(sectionOf('skills')),
        collection(collSpec('skills', S.draft)));
    },

    contact() {
      return h('div', null,
        pageHead('Kontak', 'Email, telepon, dan lokasi diambil dari menu Profil & Sosial.'),
        sectionSettingsCard(sectionOf('contact')),
        formCard('contact'),
        h('div', { class: 'notice' }, 'Link sosial yang tampil di Kontak diatur dengan opsi "Bagian Kontak" di menu ', h('button', { class: 'link-btn', onclick: () => go('profile') }, 'Profil & Sosial'), '.'));
    },

    custom(id) {
      const sec = S.draft.sections.find((s) => s.id === id && s.type === 'custom');
      if (!sec) return PAGES.dashboard();
      return h('div', null,
        pageHead(txId(sec.nav) || txId(sec.titleGrad) || 'Bagian kustom', 'Bagian buatan sendiri. Bisa berisi teks, kartu, timeline, daftar, atau galeri.',
          h('button', { class: 'btn danger', onclick: async () => {
            if (!(await confirmBox('Hapus bagian ini?', 'Bagian beserta seluruh isinya akan dihapus dari draft.', 'Hapus bagian', true))) return;
            S.draft.sections.splice(S.draft.sections.indexOf(sec), 1); changed(); go('sections'); toast('Bagian dihapus.', 'ok');
          } }, icon('trash', 15), 'Hapus bagian')),
        card('Pengaturan bagian', `Tampil di situs sebagai #${sec.id}. Urutan bagian diatur di menu "Bagian & Menu".`,
          formGrid(sectionFields(sec, S.draft, (newId) => { S.page = 'custom:' + newId; history.replaceState(null, '', '#' + S.page); }), sec)),
        card(FORMS.customBody.title, FORMS.customBody.desc, formGrid(FORMS.customBody.fields, sec)),
        collection(collSpec('custom:' + sec.id, S.draft)));
    },

    seo() {
      return h('div', null,
        pageHead('SEO & Footer', 'Judul tab browser, deskripsi untuk Google & media sosial, serta teks footer.'),
        formCard('seo'), formCard('display'), formCard('footer'));
    },

    data() {
      const ta = h('textarea', { class: 'code', rows: 18, spellcheck: 'false', 'aria-label': 'JSON konten' }, JSON.stringify(S.draft, null, 2));
      return h('div', null,
        pageHead('Data & Cadangan', 'Ekspor, impor, atau edit data mentah.'),
        card('Cadangan', null, h('div', { class: 'inline wrap' },
          h('button', { class: 'btn', onclick: () => download('content.js', serialize(S.draft), 'text/javascript') }, 'Unduh data/content.js (draft)'),
          h('button', { class: 'btn', onclick: () => download('portfolio-content.json', JSON.stringify(S.draft, null, 2), 'application/json') }, 'Unduh JSON'),
          uploadJson())),
        card('Edit JSON mentah', 'Untuk pengguna lanjutan. Klik "Terapkan" untuk memvalidasi dan memakai JSON ini sebagai draft.', ta,
          h('div', { class: 'inline' }, h('button', { class: 'btn primary', onclick: () => {
            try { S.draft = normalize(JSON.parse(ta.value)); changed(); saveDraftNow(); renderShell(); toast('JSON diterapkan ke draft.', 'ok'); } catch (e) { toast('JSON tidak valid: ' + e.message, 'error', 6000); }
          } }, 'Terapkan'))),
        card('Reset', null, h('div', { class: 'inline wrap' },
          h('button', { class: 'btn danger', disabled: !isDirty(), onclick: discardDraft }, 'Buang semua perubahan draft'))));
    },

    messages() {
      const box = h('div', { class: 'collection' });
      if (S.mode !== 'db') {
        return h('div', null, pageHead('Pesan masuk', 'Pesan dari formulir kontak.'), h('div', { class: 'notice warn' }, 'Pesan masuk hanya tersedia setelah login dengan database Supabase.'));
      }
      const FILTERS = [['new', 'Baru'], ['open', 'Semua aktif'], ['replied', 'Dibalas'], ['archived', 'Arsip']];
      const STATUS = { new: 'baru', read: 'dibaca', replied: 'dibalas', archived: 'arsip' };
      S.msgFilter = S.msgFilter || 'open';
      const load = async () => {
        box.replaceChildren(h('p', { class: 'muted' }, 'Memuat pesan…'));
        let q = sb.from('portfolio_messages').select('*').order('created_at', { ascending: false }).limit(200);
        if (S.msgFilter === 'open') q = q.neq('status', 'archived'); else q = q.eq('status', S.msgFilter);
        const { data, error } = await q;
        if (error) { box.replaceChildren(h('div', { class: 'notice warn' }, 'Gagal memuat pesan: ' + error.message)); return; }
        box.replaceChildren(
          h('div', { class: 'card-head' }, h('div', { class: 'tabs', role: 'tablist' }, FILTERS.map(([k, l]) => h('button', { class: 'tab' + (S.msgFilter === k ? ' on' : ''), role: 'tab', 'aria-selected': String(S.msgFilter === k), onclick: () => { S.msgFilter = k; load(); } }, l))),
            h('button', { class: 'btn sm', onclick: load }, 'Muat ulang')),
          data.length ? h('ul', { class: 'items' }, data.map((m) => h('li', { class: 'item msg' + (m.status === 'new' ? ' unread' : '') },
            h('div', { class: 'thumb ph avatar' }, (m.name || '?').charAt(0).toUpperCase()),
            h('button', { type: 'button', class: 'item-main', onclick: () => openMessage(m, load) },
              h('strong', null, m.name),
              h('span', { class: 'muted msg-email' }, m.email),
              h('span', { class: 'msg-preview' }, (m.subject ? m.subject + ' — ' : '') + m.message.slice(0, 140))),
            h('div', { class: 'msg-meta' }, h('span', { class: 'pill st-' + m.status }, STATUS[m.status]), h('span', { class: 'muted small' }, fmtTime(m.created_at))))))
            : h('p', { class: 'empty' }, S.msgFilter === 'new' ? 'Tidak ada pesan baru.' : 'Belum ada pesan.'));
        refreshUnread();
      };
      load();
      return h('div', null, pageHead('Pesan masuk', 'Pesan dari formulir kontak situs. Notifikasi juga dikirim ke email Anda (jika email server diatur).'), box);
    },

    history() {
      const box = h('div', { class: 'collection' }, h('p', { class: 'muted' }, 'Memuat…'));
      if (S.mode !== 'db') return h('div', null, pageHead('Riwayat versi'), h('div', { class: 'notice warn' }, 'Riwayat versi tersedia setelah login dengan database.'));
      (async () => {
        const { data, error } = await sb.from('portfolio_content_history').select('id, saved_at, saved_by, data').order('id', { ascending: false }).limit(50);
        if (error) { box.replaceChildren(h('div', { class: 'notice warn' }, error.message)); return; }
        box.replaceChildren(h('div', { class: 'card-head' }, h('div', null, h('h3', null, 'Versi sebelumnya', h('span', { class: 'count' }, String(data.length))), h('p', { class: 'muted' }, 'Setiap kali Anda mempublikasikan, versi lama disimpan otomatis (50 terakhir).'))),
          data.length ? h('ul', { class: 'items' }, data.map((r) => h('li', { class: 'item' },
            h('div', { class: 'thumb ph' }, icon('calendar', 18)),
            h('div', { class: 'item-main' }, h('strong', null, fmtTime(r.saved_at)), h('span', { class: 'muted' }, r.saved_by || '—')),
            h('div', { class: 'item-actions' }, h('button', { class: 'btn sm', onclick: async () => {
              if (!(await confirmBox('Pulihkan versi ini?', `Draft akan diganti dengan versi ${fmtTime(r.saved_at)}. Klik Publikasikan setelahnya agar tampil di situs.`, 'Pulihkan ke draft'))) return;
              S.draft = normalize(clone(r.data)); changed(); saveDraftNow(); go('dashboard'); toast('Versi dipulihkan ke draft. Periksa lalu Publikasikan.', 'ok', 6000);
            } }, 'Pulihkan')))))
            : h('p', { class: 'empty' }, 'Belum ada versi sebelumnya.'));
      })();
      return h('div', null, pageHead('Riwayat versi', 'Kembalikan konten ke versi yang pernah dipublikasikan.'), box);
    },

    account() {
      if (S.mode !== 'db') {
        return h('div', null, pageHead('Akun'), card('Mode lokal', 'Belum login. Perubahan hanya bisa diekspor sebagai file.',
          h('div', { class: 'inline wrap' }, h('button', { class: 'btn primary', onclick: () => { saveDraftNow(); sessionStorage.removeItem(LOCAL_KEY); boot(); } }, 'Login'), h('button', { class: 'btn danger', onclick: logout }, icon('logout', 15), 'Keluar'))));
      }
      const err = h('p', { class: 'form-error', role: 'alert' });
      const form = h('form', { class: 'form-grid', onsubmit: async (e) => {
        e.preventDefault();
        err.className = 'form-error';
        const a = fv(form, "np1"), b = fv(form, "np2");
        if (a.length < 8) { err.textContent = 'Kata sandi minimal 8 karakter.'; return; }
        if (a !== b) { err.textContent = 'Konfirmasi kata sandi tidak sama.'; return; }
        const { error } = await sb.auth.updateUser({ password: a });
        if (error) { err.textContent = error.message; return; }
        form.reset(); err.className = 'form-ok'; err.textContent = 'Kata sandi berhasil diganti.';
      } },
        input('np1', 'Kata sandi baru', 'password', { autocomplete: 'new-password', minlength: 8 }),
        input('np2', 'Ulangi kata sandi baru', 'password', { autocomplete: 'new-password', minlength: 8 }),
        h('div', { class: 'field wide' }, err, h('div', null, h('button', { class: 'btn primary', type: 'submit' }, 'Ganti kata sandi'))));
      return h('div', null,
        pageHead('Akun', 'Login admin memakai Supabase Auth (email + kata sandi).'),
        card('Status', null,
          h('dl', { class: 'kv' }, h('dt', null, 'Email'), h('dd', null, S.user.email), h('dt', null, 'Login terakhir'), h('dd', null, S.user.last_sign_in_at ? fmtTime(S.user.last_sign_in_at) : '—')),
          h('div', { class: 'inline wrap' }, h('button', { class: 'btn danger', onclick: logout }, icon('logout', 15), 'Keluar'))),
        card('Ganti kata sandi', null, form),
        card('Tambah admin lain', null, h('ol', { class: 'steps' },
          h('li', null, 'Supabase → Authentication → Users → Add user (email + kata sandi, Auto Confirm).'),
          h('li', null, 'SQL Editor: ', h('code', null, "insert into public.portfolio_admins (email) values ('email-baru');")))));
    },
  };

  function openMessage(m, reload) {
    const mark = async (status, extra) => {
      const { error } = await sb.from('portfolio_messages').update({ status, ...(extra || {}) }).eq('id', m.id);
      if (error) { toast('Gagal: ' + error.message, 'error'); return false; }
      m.status = status; refreshUnread(); return true;
    };
    if (m.status === 'new') mark('read').then(reload);
    const subject = 'Re: ' + (m.subject || 'Pesan Anda di portfolio');
    const ta = h('textarea', { rows: 6, 'aria-label': 'Isi balasan', placeholder: `Halo ${m.name},\n\n` });
    const err = h('p', { class: 'form-error', role: 'alert' });
    const mailto = `mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`\n\n---\n${m.name} menulis:\n${m.message}`)}`;
    modal({
      title: m.subject || 'Pesan dari ' + m.name,
      wide: true,
      body: h('div', { class: 'msg-view' },
        h('dl', { class: 'kv' }, h('dt', null, 'Dari'), h('dd', null, m.name), h('dt', null, 'Email'), h('dd', null, h('a', { href: 'mailto:' + m.email }, m.email)), h('dt', null, 'Diterima'), h('dd', null, fmtTime(m.created_at))),
        h('div', { class: 'msg-body' }, m.message),
        m.reply ? h('div', { class: 'msg-reply' }, h('strong', null, 'Balasan Anda (' + fmtTime(m.replied_at) + '):'), h('p', null, m.reply)) : null,
        h('div', { class: 'field' }, h('label', { class: 'f-label' }, m.reply ? 'Kirim balasan lagi' : 'Balas lewat email'), ta, err)),
      actions: (close) => [
        h('button', { class: 'btn danger', onclick: async () => {
          if (!(await confirmBox('Hapus pesan?', 'Pesan dihapus permanen.', 'Hapus', true))) return;
          const { error } = await sb.from('portfolio_messages').delete().eq('id', m.id);
          if (error) { toast('Gagal menghapus: ' + error.message, 'error'); return; }
          close(); reload(); toast('Pesan dihapus.', 'ok');
        } }, icon('trash', 14), 'Hapus'),
        h('button', { class: 'btn', onclick: async () => { if (await mark(m.status === 'archived' ? 'read' : 'archived')) { close(); reload(); } } }, m.status === 'archived' ? 'Keluarkan dari arsip' : 'Arsipkan'),
        h('a', { class: 'btn', href: mailto }, 'Buka di aplikasi email'),
        h('button', { class: 'btn primary', onclick: async (e) => {
          const text = ta.value.trim();
          if (text.length < 2) { err.textContent = 'Tulis isi balasan dulu.'; return; }
          const btn = e.currentTarget; btn.disabled = true; err.textContent = '';
          try {
            const { data } = await sb.auth.getSession();
            const res = await fetch('../api/reply', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (data.session && data.session.access_token) }, body: JSON.stringify({ id: m.id, reply: text, subject }) });
            const out = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(out.error || (res.status === 404 ? 'Fungsi /api/reply belum ter-deploy (hanya jalan di Vercel).' : 'Error ' + res.status));
            close(); reload(); toast('Balasan terkirim ke ' + m.email, 'ok');
          } catch (ex) { err.textContent = ex.message; btn.disabled = false; }
        } }, icon('mail', 14), 'Kirim balasan'),
      ],
    });
  }


  function newCustomSection() {
    return { id: '', type: 'custom', visible: true, layout: 'cards', columns: '3', nav: { en: '', id: '' }, label: { en: '', id: '' }, title: { en: '', id: '' }, titleGrad: { en: '', id: '' }, subtitle: { en: '', id: '' }, body: [], items: [] };
  }
  function addCustomSection() {
    const s = newCustomSection();
    const err = h('p', { class: 'form-error', role: 'alert' });
    modal({
      title: 'Tambah bagian baru',
      wide: true,
      body: h('div', null, h('p', { class: 'muted' }, 'Contoh: Prestasi, Organisasi, Galeri, Testimoni, Publikasi, Volunteer.'),
        formGrid([
          { key: 'nav', type: 'i18n', label: 'Nama bagian (di menu)', required: true },
          { key: 'titleGrad', type: 'i18n', label: 'Judul besar' },
          { key: 'layout', type: 'select', label: 'Tata letak', options: LAYOUTS },
        ], s), err),
      actions: (close) => [
        h('button', { class: 'btn', onclick: close }, 'Batal'),
        h('button', { class: 'btn primary', onclick: () => {
          if (!tx(s.nav, 'en') && !tx(s.nav, 'id')) { err.textContent = 'Isi nama bagian.'; return; }
          s.label = clone(s.nav);
          if (!tx(s.titleGrad)) s.titleGrad = clone(s.nav);
          s.id = uniqueId(tx(s.nav, 'id') || tx(s.nav, 'en'), S.draft.sections.map((x) => x.id).concat(['admin', 'main', 'app', 'footer']));
          const contactIdx = S.draft.sections.findIndex((x) => x.type === 'contact');
          S.draft.sections.splice(contactIdx >= 0 ? contactIdx : S.draft.sections.length, 0, s);
          changed(); close(); go('custom:' + s.id);
          toast('Bagian dibuat. Sekarang tambahkan item.', 'ok');
        } }, 'Buat bagian'),
      ],
    });
  }

  function download(name, text, type) {
    const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function uploadJson() {
    const input = h('input', { type: 'file', accept: '.json,.js', class: 'sr-only', tabindex: '-1' });
    input.addEventListener('change', async () => {
      const f = input.files[0]; input.value = '';
      if (!f) return;
      try {
        const text = await f.text();
        const data = normalize(parseContentFile(text));
        if (!(await confirmBox('Impor data?', 'Draft saat ini akan diganti dengan isi file. Lanjutkan?', 'Impor'))) return;
        S.draft = data; changed(); saveDraftNow(); renderShell(); toast('Data diimpor ke draft.', 'ok');
      } catch (e) { toast('File tidak valid: ' + e.message, 'error', 6000); }
    });
    return h('span', null, h('button', { class: 'btn', onclick: () => input.click() }, icon('upload', 14), 'Impor file'), input);
  }

  // ------------------------------------------------------------
  // PUBLISH / DISCARD / PREVIEW
  // ------------------------------------------------------------
  const needsPublish = () => isDirty() || (S.mode === 'db' && !S.remoteVersion);

  async function publish() {
    if (S.mode !== 'db') { toast('Login dulu untuk mempublikasikan.', 'error'); return; }
    if (!needsPublish()) { toast('Tidak ada perubahan untuk dipublikasikan.', 'info'); return; }
    if (JSON.stringify(S.draft).includes('"data:image') && !(await confirmBox('Ada gambar lokal', 'Beberapa gambar tersimpan langsung di draft (diunggah saat mode lokal) sehingga data jadi besar. Sebaiknya unggah ulang gambar tersebut. Tetap publikasikan?', 'Tetap publikasikan'))) return;
    S.publishing = true; updateStatus();
    try {
      const { data: latest, error: e1 } = await sb.from('portfolio_content').select('updated_at, updated_by').eq('id', 1).maybeSingle();
      if (e1) throw dbError(e1);
      if (latest && latest.updated_at !== S.remoteVersion) {
        const ok = await confirmBox('Konten sudah diubah di tempat lain', `Konten dipublikasikan ${fmtTime(latest.updated_at)}${latest.updated_by ? ' oleh ' + latest.updated_by : ''} setelah Anda membuka admin. Menimpa akan menggantinya dengan draft Anda (versi lama tetap ada di Riwayat versi). Lanjutkan?`, 'Timpa', true);
        if (!ok) return;
      }
      const stamp = new Date().toISOString();
      S.draft.updatedAt = stamp;
      const { data, error } = await sb.from('portfolio_content')
        .upsert({ id: 1, data: S.draft, updated_at: stamp, updated_by: S.user.email })
        .select('updated_at').single();
      if (error) throw dbError(error);
      S.remoteVersion = data.updated_at;
      S.published = clone(S.draft);
      clearDraft();
      await flushPendingDeletes();
      saveDraftNow();
      toast('Berhasil dipublikasikan! Perubahan langsung tampil di situs.', 'ok', 5000);
      return true;
    } catch (e) {
      toast('Gagal mempublikasikan: ' + e.message, 'error', 8000);
      return false;
    } finally {
      S.publishing = false; updateStatus();
    }
  }
  async function discardDraft() {
    if (!(await confirmBox('Buang perubahan?', 'Semua perubahan yang belum dipublikasikan akan hilang.', 'Buang', true))) return;
    S.draft = clone(S.published);
    S.pendingDeletes = [];
    clearDraft(); saveDraftNow(); renderShell(); toast('Draft dikembalikan ke versi yang dipublikasikan.', 'ok');
  }
  function openPreview() {
    saveDraftNow();
    window.open('../?preview=1', 'portfolio-preview');
  }
  async function logout() {
    if (isDirty() && !(await confirmBox('Keluar?', 'Draft tetap tersimpan di browser ini dan bisa dilanjutkan nanti.', 'Keluar'))) return;
    saveDraftNow();
    markSignedIn(false);
    sessionStorage.removeItem(LOCAL_KEY);
    try { if (sb) await sb.auth.signOut(); } catch (e) { /* signed out locally anyway */ }
    // back to the public site (replace: the browser's Back button won't return to the admin page)
    location.replace('../');
  }

  // ------------------------------------------------------------
  // SHELL (sidebar + topbar + page)
  // ------------------------------------------------------------
  /** Close any open dialog (e.g. when navigating with the browser's back button). */
  const closeModals = () => document.querySelectorAll('.modal-ov').forEach((m) => (m._close ? m._close() : m.remove()));

  function go(page) {
    closeModals();
    S.page = page;
    if (location.hash !== '#' + page) history.replaceState(null, '', '#' + page);
    renderShell();
    window.scrollTo(0, 0);
  }

  function navItems() {
    const items = [
      { group: null, page: 'dashboard', label: 'Dasbor', icon: 'chart' },
      { group: null, page: 'messages', label: 'Pesan masuk', icon: 'mail', badge: true },
      { group: null, page: 'sections', label: 'Bagian & Menu', icon: 'list' },
      { group: 'Konten', page: 'profile', label: 'Profil & Sosial', icon: 'users' },
    ];
    S.draft.sections.forEach((s) => {
      if (s.type === 'custom') items.push({ group: 'Konten', page: 'custom:' + s.id, label: txId(s.nav) || s.id, icon: 'file', hidden: s.visible === false });
      else items.push({ group: 'Konten', page: s.type, label: BUILTIN_PAGES[s.type].label, icon: BUILTIN_PAGES[s.type].icon, hidden: s.visible === false });
    });
    items.push({ group: 'Sistem', page: 'seo', label: 'SEO & Footer', icon: 'globe' },
      { group: 'Sistem', page: 'history', label: 'Riwayat versi', icon: 'calendar' },
      { group: 'Sistem', page: 'data', label: 'Data & Cadangan', icon: 'database' },
      { group: 'Sistem', page: 'account', label: 'Akun', icon: 'settings' });
    return items;
  }

  let statusEl, publishBtn, discardBtn;
  function updateStatus() {
    if (!statusEl) return;
    const pending = needsPublish();
    statusEl.className = 'status ' + (S.publishing ? 'busy' : pending ? 'dirty' : 'clean');
    statusEl.textContent = S.publishing ? 'Mempublikasikan…' : isDirty() ? 'Draft belum dipublikasikan' : pending ? 'Database masih kosong – klik Publikasikan' : 'Semua sudah dipublikasikan';
    if (publishBtn) publishBtn.disabled = S.publishing || !pending || S.mode !== 'db';
    if (discardBtn) discardBtn.hidden = !isDirty();
  }

  function renderShell() {
    const root = $('#root');
    const favEl = document.getElementById('favicon');
    if (favEl) favEl.href = imgSrc(S.draft.settings.favicon || 'favicon.png');
    const [base, arg] = S.page.split(':');
    const pageFn = PAGES[base] || PAGES.dashboard;
    let pageEl;
    try { pageEl = pageFn(arg); } catch (e) { console.error(e); pageEl = h('div', { class: 'notice warn' }, 'Halaman gagal dimuat: ' + e.message); }

    const groups = {};
    navItems().forEach((it) => { (groups[it.group || ''] = groups[it.group || ''] || []).push(it); });
    const sidebar = h('aside', { class: 'sidebar', id: 'sidebar' },
      h('div', { class: 'brand' }, h('img', { src: imgSrc(S.draft.profile.photo), alt: '', class: 'brand-img' }), h('div', null, h('strong', null, 'Admin Portfolio'), h('span', { class: 'muted' }, S.mode === 'db' ? S.user.email : 'Mode lokal'))),
      h('nav', { 'aria-label': 'Menu admin' }, Object.entries(groups).map(([g, its]) => h('div', { class: 'nav-group' },
        g ? h('p', { class: 'nav-title' }, g) : null,
        its.map((it) => h('button', { class: 'nav-item' + (S.page === it.page ? ' active' : ''), 'aria-current': S.page === it.page ? 'page' : null, onclick: () => { document.body.classList.remove('nav-open'); go(it.page); } },
          icon(it.icon, 16), h('span', null, it.label),
          it.badge ? h('span', { class: 'badge', id: 'unreadBadge', hidden: !S.unread, 'aria-label': 'pesan baru' }, String(S.unread || 0)) : null,
          it.hidden ? h('span', { class: 'pill' }, 'tersembunyi') : null)),
        g === 'Konten' ? h('button', { class: 'nav-item add', onclick: () => { document.body.classList.remove('nav-open'); addCustomSection(); } }, icon('plus', 16), h('span', null, 'Tambah bagian')) : null))),
      h('div', { class: 'side-foot' },
        h('a', { class: 'nav-item', href: '../', target: '_blank', rel: 'noopener' }, icon('external', 16), h('span', null, 'Lihat situs')),
        h('button', { class: 'nav-item logout', onclick: () => { document.body.classList.remove('nav-open'); logout(); } }, icon('logout', 16), h('span', null, S.mode === 'db' ? 'Keluar' : 'Keluar dari mode lokal'))));

    statusEl = h('span', { class: 'status' });
    publishBtn = h('button', { class: 'btn primary', onclick: publish, title: S.mode !== 'db' ? 'Login diperlukan' : 'Publikasikan' }, icon('upload', 15), h('span', { class: 'lbl' }, 'Publikasikan'));
    discardBtn = h('button', { class: 'btn ghost discard', onclick: discardDraft, title: 'Buang draft', 'aria-label': 'Buang draft' }, icon('trash', 15), h('span', { class: 'lbl' }, 'Buang draft'));
    const topbar = h('header', { class: 'topbar' },
      h('button', { class: 'icon-btn menu-btn', 'aria-label': 'Menu', 'aria-controls': 'sidebar', onclick: () => document.body.classList.toggle('nav-open') }, icon('menu', 20)),
      statusEl,
      h('div', { class: 'top-actions' },
        discardBtn,
        h('a', { class: 'btn ghost view-site', href: '../', target: '_blank', rel: 'noopener' }, h('span', { class: 'lbl' }, 'Lihat situs')),
        S.mode === 'db' ? h('a', { class: 'btn', href: '../?edit=1', title: 'Edit langsung di situs', 'aria-label': 'Edit langsung di situs' }, icon('pen', 15), h('span', { class: 'lbl' }, 'Edit di situs')) : null,
        h('button', { class: 'btn', onclick: openPreview, title: 'Pratinjau', 'aria-label': 'Pratinjau' }, icon('eye', 15), h('span', { class: 'lbl' }, 'Pratinjau')),
        publishBtn));

    root.replaceChildren(h('div', { class: 'shell' }, sidebar, h('div', { class: 'backdrop', onclick: () => document.body.classList.remove('nav-open') }), h('div', { class: 'main' }, topbar, h('main', { class: 'content', id: 'content' }, pageEl))));
    updateStatus();
  }

  // ------------------------------------------------------------
  // LOGIN / LUPA SANDI / SETUP
  // ------------------------------------------------------------
  function authCard(...kids) {
    $('#root').replaceChildren(h('div', { class: 'login-wrap' }, h('div', { class: 'login-card' }, ...kids)));
    const f = $('#root input');
    if (f) f.focus();
  }
  const fv = (form, name) => form.querySelector(`[name="${name}"]`).value;
  function input(id, label, type, attrs) {
    return h('div', { class: 'field' }, h('label', { class: 'f-label', for: id }, label), h('input', { id, name: id, type, required: true, ...(attrs || {}) }));
  }

  function renderLogin(msg, kind) {
    const err = h('p', { class: kind === 'ok' ? 'form-ok' : 'form-error', role: 'alert' }, msg || '');
    const btn = h('button', { class: 'btn primary block', type: 'submit' }, 'Masuk');
    const form = h('form', { class: 'stack', onsubmit: async (e) => {
      e.preventDefault();
      err.className = 'form-error'; err.textContent = '';
      btn.disabled = true; btn.textContent = 'Masuk…';
      const email = fv(form, "email").trim(), password = fv(form, "password");
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) {
        err.textContent = /invalid login/i.test(error.message) ? 'Email atau kata sandi salah.' : /not confirmed/i.test(error.message) ? 'Email belum dikonfirmasi. Konfirmasi dulu atau centang "Auto Confirm" saat membuat user.' : error.message;
        btn.disabled = false; btn.textContent = 'Masuk';
        return;
      }
      boot();
    } },
      input('email', 'Email', 'email', { autocomplete: 'email' }),
      input('password', 'Kata sandi', 'password', { autocomplete: 'current-password' }),
      err, btn);
    authCard(
      h('div', { class: 'login-head' }, h('h1', null, 'Admin Portfolio'), h('p', { class: 'muted' }, 'Masuk untuk mengelola konten dan pesan.')),
      form,
      h('button', { type: 'button', class: 'link-btn center', onclick: () => renderForgot() }, 'Lupa kata sandi?'),
      h('a', { class: 'link-btn center', href: '../' }, '← Kembali ke situs'));
  }

  function renderForgot() {
    const msg = h('p', { class: 'form-error', role: 'alert' });
    const btn = h('button', { class: 'btn primary block', type: 'submit' }, 'Kirim link reset');
    const form = h('form', { class: 'stack', onsubmit: async (e) => {
      e.preventDefault();
      btn.disabled = true; btn.textContent = 'Mengirim…';
      const { error } = await sb.auth.resetPasswordForEmail(fv(form, "email").trim(), { redirectTo: location.origin + location.pathname });
      btn.disabled = false; btn.textContent = 'Kirim link reset';
      if (error) { msg.className = 'form-error'; msg.textContent = /rate/i.test(error.message) ? 'Terlalu sering. Tunggu sebentar lalu coba lagi.' : error.message; return; }
      msg.className = 'form-ok';
      msg.textContent = 'Jika email terdaftar, link untuk membuat kata sandi baru sudah dikirim. Cek kotak masuk/spam.';
    } }, input('email', 'Email admin', 'email', { autocomplete: 'email' }), msg, btn);
    authCard(
      h('div', { class: 'login-head' }, h('h1', null, 'Lupa kata sandi'), h('p', { class: 'muted' }, 'Kami akan mengirim link untuk membuat kata sandi baru.')),
      form,
      h('button', { type: 'button', class: 'link-btn center', onclick: () => renderLogin() }, '← Kembali ke login'));
  }

  function renderNewPassword() {
    const err = h('p', { class: 'form-error', role: 'alert' });
    const btn = h('button', { class: 'btn primary block', type: 'submit' }, 'Simpan kata sandi');
    const form = h('form', { class: 'stack', onsubmit: async (e) => {
      e.preventDefault();
      const a = fv(form, "p1"), b = fv(form, "p2");
      if (a.length < 8) { err.textContent = 'Minimal 8 karakter.'; return; }
      if (a !== b) { err.textContent = 'Konfirmasi kata sandi tidak sama.'; return; }
      btn.disabled = true;
      const { error } = await sb.auth.updateUser({ password: a });
      btn.disabled = false;
      if (error) { err.textContent = error.message; return; }
      recoveryPending = false;
      history.replaceState(null, '', location.pathname);
      toast('Kata sandi baru tersimpan.', 'ok');
      boot();
    } },
      input('p1', 'Kata sandi baru', 'password', { autocomplete: 'new-password', minlength: 8 }),
      input('p2', 'Ulangi kata sandi baru', 'password', { autocomplete: 'new-password', minlength: 8 }),
      err, btn);
    authCard(h('div', { class: 'login-head' }, h('h1', null, 'Buat kata sandi baru')), form);
  }

  function renderSetup(reason) {
    const steps = [
      ['Buat project gratis di ', h('a', { href: 'https://supabase.com/dashboard', target: '_blank', rel: 'noopener' }, 'supabase.com'), ' (atau pakai project tajen85 – nama tabel tidak bentrok).'],
      ['Buka SQL Editor, tempel seluruh isi file ', h('code', null, 'supabase/schema.sql'), ', lalu Run.'],
      ['Authentication → Users → Add user: isi email + kata sandi admin, centang Auto Confirm.'],
      ['Di SQL Editor jalankan: ', h('code', null, "insert into public.portfolio_admins (email) values ('email-anda');")],
      ['Isi ', h('code', null, 'supabaseUrl'), ' dan ', h('code', null, 'supabaseKey'), ' di file ', h('code', null, 'config.js'), ' (Project Settings → API).'],
      ['Untuk email notifikasi: isi variabel di ', h('code', null, '.env.example'), ' ke Vercel → Settings → Environment Variables.'],
    ];
    authCard(
      h('div', { class: 'login-head' }, h('h1', null, reason === 'no-schema' ? 'Database belum disiapkan' : 'Hubungkan database'),
        h('p', { class: 'muted' }, reason === 'no-schema' ? 'Supabase sudah terhubung, tetapi tabel portfolio belum dibuat.' : reason === 'no-lib' ? 'Library Supabase gagal dimuat (cek koneksi internet).' : 'Admin memakai Supabase untuk login email/password, database konten, dan pesan masuk.')),
      h('ol', { class: 'setup-steps' }, steps.map((s) => h('li', null, ...s))),
      reason === 'no-schema' && sb ? h('button', { class: 'btn block', onclick: async () => { await sb.auth.signOut(); boot(); } }, 'Keluar') : null,
      h('button', { type: 'button', class: 'link-btn center', onclick: () => { sessionStorage.setItem(LOCAL_KEY, '1'); boot(); } }, 'Lanjut mode lokal (edit + ekspor file saja)'));
  }

  // ------------------------------------------------------------
  // BOOT
  // ------------------------------------------------------------
  // captured before supabase-js consumes the URL hash
  let recoveryPending = /type=recovery/.test(location.hash);
  const authLinkError = /error_description=([^&]+)/.exec(location.hash);

  /** Picks the working copy: a saved browser draft (asking if it's based on an older version) or the published content. */
  async function resolveDraft() {
    let draft = null;
    try { draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch (e) { draft = null; }
    if (!draft || !draft.content || strip(normalize(draft.content)) === strip(S.published)) return clone(S.published);
    const stale = S.mode === 'db' && draft.baseVersion && S.remoteVersion && draft.baseVersion !== S.remoteVersion;
    if (!stale) {
      toast('Melanjutkan draft yang tersimpan (' + fmtTime(draft.savedAt) + ').', 'info', 5000);
      S.pendingDeletes = Array.isArray(draft.pendingDeletes) ? draft.pendingDeletes : [];
      return normalize(draft.content);
    }
    const useDraft = await confirmBox('Ada draft lama', `Draft dari ${fmtTime(draft.savedAt)} dibuat dari versi konten yang lebih lama. Lanjutkan draft itu (bisa menimpa perubahan terbaru) atau mulai dari versi terbaru?`, 'Pakai draft lama');
    S.pendingDeletes = useDraft && Array.isArray(draft.pendingDeletes) ? draft.pendingDeletes : [];
    return useDraft ? normalize(draft.content) : clone(S.published);
  }

  async function startEditor(published, version) {
    S.published = normalize(published);
    S.remoteVersion = version || null;
    S.draft = await resolveDraft();
    saveDraftNow();
    const hash = decodeURIComponent(location.hash.slice(1));
    S.page = hash && PAGES[hash.split(':')[0]] ? hash : 'dashboard';
    renderShell();
    refreshUnread();
  }

  async function boot() {
    statusEl = null;
    S.mode = null; S.user = null;
    // old GitHub-token sessions stored a token under this key – remove it
    try { const old = localStorage.getItem(AUTH_FLAG) || ''; if (old.length > 1) localStorage.removeItem(AUTH_FLAG); sessionStorage.removeItem(AUTH_FLAG); } catch (e) { /* ignore */ }

    if (!hasDb || !client()) {
      if (sessionStorage.getItem(LOCAL_KEY)) { S.mode = 'local'; return startEditor(clone(window.PORTFOLIO_CONTENT || {})); }
      return renderSetup(hasDb ? 'no-lib' : '');
    }
    if (recoveryPending) {
      const { data } = await sb.auth.getSession();
      if (data.session) return renderNewPassword();
      recoveryPending = false;
    }
    $('#root').replaceChildren(h('div', { class: 'boot' }, 'Memuat…'));
    const { data: { session } } = await sb.auth.getSession();
    if (!session) {
      if (sessionStorage.getItem(LOCAL_KEY)) { S.mode = 'local'; return startEditor(clone(window.PORTFOLIO_CONTENT || {})); }
      return renderLogin(authLinkError ? 'Link tidak valid atau kedaluwarsa: ' + decodeURIComponent(authLinkError[1].replace(/\+/g, ' ')) : '');
    }
    S.user = session.user;
    try {
      if (!(await checkAdmin())) {
        await sb.auth.signOut();
        return renderLogin(`Akun ${session.user.email} belum terdaftar sebagai admin. Tambahkan emailnya ke tabel portfolio_admins.`);
      }
      const row = await loadRemote();
      S.mode = 'db';
      sessionStorage.removeItem(LOCAL_KEY);
      markSignedIn(true);
      if (!row) toast('Database masih kosong: konten awal diambil dari data/content.js. Klik Publikasikan untuk menyimpannya.', 'info', 8000);
      return startEditor(row ? row.data : clone(window.PORTFOLIO_CONTENT || {}), row ? row.updated_at : null);
    } catch (e) {
      if (e.code === 'no-schema') return renderSetup('no-schema');
      authCard(h('h1', null, 'Gagal memuat'), h('p', { class: 'muted' }, e.message),
        h('div', { class: 'inline' }, h('button', { class: 'btn primary', onclick: boot }, 'Coba lagi'), h('button', { class: 'btn', onclick: logout }, 'Keluar')));
    }
  }

  window.addEventListener('beforeunload', () => saveDraftNow());

  // ------------------------------------------------------------
  // EMBED API – used by inline editing on the public site (inline-edit.js)
  // ------------------------------------------------------------
  window.PortfolioAdmin = {
    h, icon, modal, confirmBox, toast, field, formGrid, collection, openItemEditor, openFormEditor,
    SCHEMA, LAYOUTS, COLLECTIONS, FORMS, collSpec, sectionFields, newCustomSection, RESERVED_IDS,
    normalize, clone, uniqueId, slug, tx, txId, changed, saveDraftNow, isDirty, needsPublish, publish,
    state: S,
    /** Logs in with the stored Supabase session and loads published content + draft. */
    async connect() {
      if (!hasDb) return { ok: false, reason: 'config' };
      if (!client()) return { ok: false, reason: 'lib' };
      const { data: { session } } = await sb.auth.getSession();
      if (!session) { markSignedIn(false); return { ok: false, reason: 'login' }; }
      S.user = session.user;
      try {
        if (!(await checkAdmin())) return { ok: false, reason: 'forbidden', email: session.user.email };
        const row = await loadRemote();
        S.mode = 'db';
        S.published = normalize(row ? row.data : clone(window.PORTFOLIO_CONTENT || {}));
        S.remoteVersion = row ? row.updated_at : null;
        S.draft = await resolveDraft();
        saveDraftNow();
        return { ok: true, email: session.user.email };
      } catch (e) {
        return { ok: false, reason: e.code === 'no-schema' ? 'schema' : 'error', message: e.message };
      }
    },
    /** Reset the working copy to the published version. */
    discard() { S.draft = clone(S.published); S.pendingDeletes = []; clearDraft(); saveDraftNow(); return S.draft; },
  };
  if (EMBED) return;

  window.addEventListener('hashchange', () => { const p = decodeURIComponent(location.hash.slice(1)); if (S.draft && S.mode && p && p !== S.page && PAGES[p.split(':')[0]]) { closeModals(); S.page = p; renderShell(); } });
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && S.draft) { e.preventDefault(); saveDraftNow(); toast('Draft tersimpan.', 'ok', 1500); }
  });

  boot();
})();
