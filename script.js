/* =============================================
   WILLY HUTAGALUNG – PORTFOLIO
   Semua konten dibaca dari data/content.js (diedit lewat /admin).
   ============================================= */
(function () {
  'use strict';

  // ------------------------------------------------------------
  // CONTENT SOURCE (published file, or admin draft in preview mode)
  // ------------------------------------------------------------
  const DRAFT_KEY = 'portfolio-admin-draft';
  const IMG_CACHE_KEY = 'portfolio-admin-images';
  const params = new URLSearchParams(location.search);
  const isPreview = params.get('preview') === '1';

  function loadContent() {
    if (isPreview) {
      try {
        const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
        if (draft && draft.content) return draft.content;
      } catch (e) { /* fall through to published */ }
    }
    return window.PORTFOLIO_CONTENT;
  }

  const CFG = window.PORTFOLIO_CONFIG || {};
  const hasDb = !!(CFG.supabaseUrl && CFG.supabaseKey);
  let C = loadContent();
  if (!C) {
    document.getElementById('app').innerHTML = '<div class="container" style="padding:160px 24px;text-align:center"><p>Content file (data/content.js) failed to load.</p></div>';
    return;
  }

  // ------------------------------------------------------------
  // HELPERS
  // ------------------------------------------------------------
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const escMap = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => escMap[c]);

  let lang = localStorage.getItem('portfolio-lang') || (C.settings && C.settings.defaultLang) || 'en';
  if (lang !== 'en' && lang !== 'id') lang = 'en';

  /** Bilingual value → string for current language. */
  function t(v) {
    if (v == null) return '';
    if (typeof v === 'string' || typeof v === 'number') return String(v);
    return v[lang] || v.en || v.id || '';
  }
  /** Escaped text with **bold** and line breaks. */
  function rich(v) {
    return esc(t(v)).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br/>');
  }
  // ---- inline editing hooks: only active for a signed-in admin in edit mode (see inline-edit.js) ----
  const ED = { on: false, reg: [], after: null };
  /** In edit mode hidden items are still rendered (dimmed) so they can be shown again. */
  const visible = (arr) => (arr || []).filter((x) => x && (ED.on || x.visible !== false));
  /** data-ed: links an element's plain text to obj[key] (current language) for in-place typing. */
  function ea(obj, key) { if (!ED.on || !obj) return ''; ED.reg.push([obj, key]); return ` data-ed="${ED.reg.length - 1}"`; }
  /** data-item: marks one item of a collection so edit/move/delete controls can be attached. */
  const ia = (key, it) => (ED.on && it ? ` data-item="${esc(key)}|${esc(it.id || '')}"${it.visible === false ? ' data-hidden="1"' : ''}` : '');
  /** data-list: container where the "+ Tambah" button goes. */
  const la = (key, extra) => (ED.on ? ` data-list="${esc(key)}"${extra || ''}` : '');

  const COLORS = { blue: '#3b82f6', purple: '#8b5cf6', green: '#10b981', orange: '#f59e0b', pink: '#ec4899', teal: '#14b8a6', red: '#ef4444' };
  const colorKey = (c) => (COLORS[c] ? c : 'blue');
  const colorHex = (c) => COLORS[c] || (/^#[0-9a-f]{3,8}$/i.test(c || '') ? c : COLORS.blue);
  function soft(c, a) {
    let h = colorHex(c).slice(1);
    if (h.length === 3) h = h.split('').map((x) => x + x).join('');
    const n = parseInt(h.slice(0, 6), 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a == null ? 0.12 : a})`;
  }
  const icon = (name, size, opts) => window.portfolioIcon(name, size, opts);
  const isEmoji = (s) => s && !window.PORTFOLIO_ICONS[s];

  /** Images uploaded in admin but not deployed yet are cached as data URLs for previews. */
  let imgCache = {};
  if (isPreview) { try { imgCache = JSON.parse(localStorage.getItem(IMG_CACHE_KEY) || '{}'); } catch (e) { imgCache = {}; } }
  const img = (p) => (p && imgCache[p]) || p || '';
  const safeUrl = (u) => {
    const s = String(u || '').trim();
    if (!s) return '';
    if (/^(https?:|mailto:|tel:|#|\/|\.\/)/i.test(s) || /^[\w.-]+(\/|$)/.test(s)) return s;
    return '';
  };
  const tagsHtml = (tags) => (tags || []).map((tg) => `<span class="tag tag-${colorKey(tg.color)}">${esc(t(tg.text))}</span>`).join('');

  const UI = {
    en: {
      skip: 'Skip to content', cta: "Let's Connect", viewDetails: 'View Details', all: 'All',
      features: 'Key Features & Challenges', outcome: 'Outcomes & Impact', overview: 'Overview',
      respons: 'Key Responsibilities', learnings: 'Key Learnings & Impact', live: 'Live Site', credential: 'View credential',
      phone: 'Phone / WhatsApp', location: 'Location', name: 'Your Name', namePh: 'John Doe', email: 'Email Address',
      emailPh: 'john@example.com', subject: 'Subject', subjectPh: "Let's work together!", message: 'Message',
      messagePh: 'Tell me about your project or opportunity...', errName: 'Name must be at least 2 characters.',
      errEmail: 'Please enter a valid email address.', errMsg: 'Message must be at least 10 characters.',
      toastTitle: 'WhatsApp is opening', toastDesc: 'Your message is ready. Press send in WhatsApp to deliver it.',
      searchPh: 'Search sections, skills, projects...', noResults: 'No results for', searchTip: 'Press <kbd>Esc</kbd> to close · <kbd>↑</kbd><kbd>↓</kbd> to move · <kbd>Enter</kbd> to open',
      downloadCv: 'Download CV', cv: 'Curriculum Vitae', cvValue: 'Download PDF',
      openMenu: 'Open menu', closeMenu: 'Close menu', menu: 'Menu', navigation: 'Navigation', connect: 'Connect', darkMode: 'Dark mode', lightMode: 'Light mode', backTop: 'Back to top', switchLang: 'Ganti ke Bahasa Indonesia', theme: 'Toggle theme', search: 'Search',
      preview: 'Preview mode', previewDesc: 'Showing your unpublished draft', backAdmin: 'Back to admin', admin: 'Admin',
      sendEmail: 'Send Message', sending: 'Sending…', sentTitle: 'Message sent!', sentDesc: "Thank you! I'll reply to your email soon.",
      errRate: 'Too many messages in a short time. Please try again in a few minutes.', errSend: 'The message could not be sent. Please try again, or reach me by email/WhatsApp.',
      orWa: 'Prefer chatting? Message me on WhatsApp',
      visit: 'Open', section: 'Section', project: 'Project', experience: 'Experience', cert: 'Certification', skill: 'Skill',
    },
    id: {
      skip: 'Langsung ke konten', cta: 'Hubungi Saya', viewDetails: 'Lihat Detail', all: 'Semua',
      features: 'Fitur Utama & Tantangan', outcome: 'Hasil & Dampak', overview: 'Gambaran Umum',
      respons: 'Tanggung Jawab Utama', learnings: 'Pembelajaran & Dampak Utama', live: 'Lihat Langsung', credential: 'Lihat kredensial',
      phone: 'Telepon / WhatsApp', location: 'Lokasi', name: 'Nama Anda', namePh: 'John Doe', email: 'Alamat Email',
      emailPh: 'john@example.com', subject: 'Subjek', subjectPh: 'Mari bekerja sama!', message: 'Pesan',
      messagePh: 'Ceritakan tentang proyek atau peluang Anda...', errName: 'Nama minimal 2 karakter.',
      errEmail: 'Masukkan alamat email yang valid.', errMsg: 'Pesan minimal 10 karakter.',
      toastTitle: 'WhatsApp sedang dibuka', toastDesc: 'Pesan Anda sudah siap. Tekan kirim di WhatsApp untuk mengirimkannya.',
      searchPh: 'Cari bagian, keahlian, proyek...', noResults: 'Tidak ada hasil untuk', searchTip: 'Tekan <kbd>Esc</kbd> untuk menutup · <kbd>↑</kbd><kbd>↓</kbd> untuk pindah · <kbd>Enter</kbd> untuk membuka',
      downloadCv: 'Unduh CV', cv: 'Curriculum Vitae', cvValue: 'Unduh PDF',
      openMenu: 'Buka menu', closeMenu: 'Tutup menu', menu: 'Menu', navigation: 'Navigasi', connect: 'Terhubung', darkMode: 'Mode gelap', lightMode: 'Mode terang', backTop: 'Kembali ke atas', switchLang: 'Switch to English', theme: 'Ganti tema', search: 'Cari',
      preview: 'Mode pratinjau', previewDesc: 'Menampilkan draft yang belum dipublikasikan', backAdmin: 'Kembali ke admin', admin: 'Admin',
      sendEmail: 'Kirim Pesan', sending: 'Mengirim…', sentTitle: 'Pesan terkirim!', sentDesc: 'Terima kasih! Saya akan membalas ke email Anda secepatnya.',
      errRate: 'Terlalu banyak pesan dalam waktu singkat. Coba lagi beberapa menit lagi.', errSend: 'Pesan gagal dikirim. Coba lagi, atau hubungi saya lewat email/WhatsApp.',
      orWa: 'Lebih suka chat? Kirim pesan lewat WhatsApp',
      visit: 'Buka', section: 'Bagian', project: 'Proyek', experience: 'Pengalaman', cert: 'Sertifikasi', skill: 'Keahlian',
    },
  };
  const u = (k) => (UI[lang] && UI[lang][k]) || UI.en[k] || k;

  // ------------------------------------------------------------
  // SECTION RENDERERS
  // ------------------------------------------------------------
  function sectionHeader(s) {
    const label = t(s.label), title = t(s.title), grad = t(s.titleGrad), sub = t(s.subtitle);
    return `<div class="section-header" data-animate>
      ${label ? `<p class="section-label"${ea(s, 'label')}>${esc(label)}</p>` : ''}
      <h2 class="section-title">${title ? `<span${ea(s, 'title')}>${esc(title)}</span>` : ''}${title && grad ? (s.titleBreak ? '<br/>' : ' ') : ''}${grad ? `<span class="gradient-text"${ea(s, 'titleGrad')}>${esc(grad)}</span>` : ''}</h2>
      ${sub ? `<p class="section-subtitle"${ea(s, 'subtitle')}>${esc(sub)}</p>` : ''}
    </div>`;
  }

  function renderHero(s) {
    const h = C.hero || {}, p = C.profile || {};
    const stats = visible(C.stats);
    const chips = (h.chips || []).map((c) => `<span class="chip">${esc(t(c))}</span>`).join('');
    const statsHtml = stats.map((st, i) => `${i ? '<div class="stat-divider"></div>' : ''}
      <div class="stat"${ia('stats', st)}><span class="stat-num" data-value="${esc(st.value)}" data-suffix="${esc(st.suffix || '')}">${esc(st.value)}${esc(st.suffix || '')}</span>
      <span class="stat-label"${ea(st, 'label')}>${esc(t(st.label))}</span></div>`).join('');
    const heroLinks = [
      p.email ? { url: 'mailto:' + p.email, icon: 'mail', label: 'Email' } : null,
      ...visible(C.socials).filter((x) => x.showInHero).map((x) => ({ url: x.url, icon: x.icon, label: x.label, ext: true })),
    ].filter(Boolean);
    const cta1 = h.ctaPrimary || {}, cta2 = h.ctaSecondary || {};

    return `<section class="hero section" id="${esc(s.id)}">
      <div class="container hero-inner">
        <div class="hero-content">
          ${h.available !== false && t(h.badge) ? `<p class="hero-status animate-in" style="--delay:0.1s"><span class="status-dot" aria-hidden="true"></span><span${ea(h, 'badge')}>${esc(t(h.badge))}</span>${p.location ? `<span class="status-sep" aria-hidden="true"></span><span class="status-loc">${esc(p.location)}</span>` : ''}</p>` : ''}
          <h1 class="hero-title animate-in" style="--delay:0.2s">
            <span${ea(h, 'title1')}>${esc(t(h.title1))}</span><br />
            <span class="gradient-text"${ea(h, 'title2')}>${esc(t(h.title2))}</span><br />
            <span class="typewriter-text" id="typewriterText"></span><span class="typewriter-cursor" aria-hidden="true">|</span>
          </h1>
          <p class="hero-subtitle animate-in" style="--delay:0.3s">${rich(h.subtitle)}</p>
          ${chips ? `<div class="hero-chips animate-in" style="--delay:0.4s">${chips}</div>` : ''}
          <div class="hero-cta animate-in" style="--delay:0.5s">
            ${t(cta1.label) ? `<a href="${esc(safeUrl(cta1.href) || '#projects')}" class="btn btn-primary btn-lg">${esc(t(cta1.label))}</a>` : ''}
            ${t(cta2.label) ? `<a href="${esc(safeUrl(cta2.href) || '#contact')}" class="btn btn-ghost btn-lg">${icon('mail', 16)}<span>${esc(t(cta2.label))}</span></a>` : ''}
            ${safeUrl(p.cvUrl) ? `<a href="${esc(safeUrl(p.cvUrl))}" class="btn btn-ghost btn-lg btn-cv" target="_blank" rel="noopener" download>${icon('download', 16)}<span>${esc(t(h.cvLabel) || u('downloadCv'))}</span></a>` : ''}
          </div>
          ${statsHtml || ED.on ? `<div class="hero-stats animate-in" style="--delay:0.6s"${la('stats')}>${statsHtml}</div>` : ''}
        </div>
        <div class="hero-visual animate-in" style="--delay:0.3s">
          <div class="hero-card glass-card">
            <div class="profile-ring"><div class="profile-avatar"><img src="${esc(img(p.photo))}" alt="${esc(p.fullName)}" width="160" height="160" decoding="async" /></div></div>
            <h3 class="profile-name"${ea(p, 'fullName')}>${esc(p.fullName)}</h3>
            <p class="profile-role"${ea(p, 'role')}>${esc(t(p.role))}</p>
            ${p.location ? `<p class="profile-location">${icon('pin', 14)} <span${ea(p, 'location')}>${esc(p.location)}</span></p>` : ''}
            <div class="profile-tags">${tagsHtml(p.tags)}</div>
            <div class="profile-links">${heroLinks.map((l) => `<a href="${esc(safeUrl(l.url))}" class="profile-link-btn" title="${esc(l.label)}" aria-label="${esc(l.label)}"${l.ext ? ' target="_blank" rel="noopener"' : ''}>${icon(l.icon, 16)}</a>`).join('')}</div>
            ${(p.floatBadges || []).slice(0, 2).map((b, i) => `<div class="float-badge float-${i + 1}">${icon(b.icon || 'star', 14)} ${esc(t(b.text))}</div>`).join('')}
          </div>
        </div>
      </div>
      ${t(h.scrollHint) ? `<div class="hero-scroll-indicator" aria-hidden="true"><span${ea(h, 'scrollHint')}>${esc(t(h.scrollHint))}</span><div class="scroll-line"></div></div>` : ''}
    </section>`;
  }

  function renderAbout(s) {
    const a = C.about || {};
    return `<section class="section about-section" id="${esc(s.id)}"><div class="container">
      ${sectionHeader(s)}
      <div class="about-grid" data-animate>
        <div class="about-text">
          ${(a.paragraphs || []).map((p) => `<p class="about-desc">${rich(p)}</p>`).join('')}
          <div class="about-info-grid">
            ${(a.info || []).filter((i) => ED.on || t(i.value)).map((i) => `<div class="info-item"><span class="info-label"${ea(i, 'label')}>${esc(t(i.label))}</span><span class="info-value"${ea(i, 'value')}>${esc(t(i.value))}</span></div>`).join('')}
          </div>
        </div>
        <div class="about-cards"${la('aboutCards')}>
          ${visible(a.cards).map((c) => `<div class="about-card glass-card"${ia('aboutCards', c)}>
            <div class="about-card-icon" style="background:${soft(c.color)}">${isEmoji(c.icon) ? `<span class="emoji-icon">${esc(c.icon)}</span>` : icon(c.icon, 22, { color: colorHex(c.color) })}</div>
            <h3 class="about-card-title"${ea(c, 'title')}>${esc(t(c.title))}</h3>
            <p${ea(c, 'desc')}>${esc(t(c.desc))}</p>
          </div>`).join('')}
        </div>
      </div>
    </div></section>`;
  }

  function timelineItem(it, opts) {
    const loc = t(it.location);
    const o = (opts && opts.src) || it, custom = !!(opts && opts.src);
    return `<div class="timeline-item"${ia(opts && opts.key, o)}>
      <div class="timeline-dot accent-${colorKey(it.color)}"></div>
      <div class="timeline-content glass-card">
        <div class="timeline-header">
          <div>
            <h3 class="timeline-role"${ea(o, custom ? 'title' : 'role')}>${esc(t(it.role || it.title))}</h3>
            ${(it.org || t(it.subtitle)) ? `<p class="timeline-org"${ea(o, custom ? 'subtitle' : 'org')}>${esc(it.org || t(it.subtitle))}</p>` : ''}
            ${loc ? `<p class="timeline-loc">${icon('pin', 12)} <span${ea(o, 'location')}>${esc(loc)}</span></p>` : ''}
          </div>
          ${(it.period || it.date) ? `<span class="timeline-date"${ea(o, custom ? 'date' : 'period')}>${esc(it.period || it.date)}</span>` : ''}
        </div>
        ${(it.bullets || []).length ? `<ul class="timeline-bullets">${it.bullets.map((b, bi) => `<li${ea(o.bullets, bi)}>${esc(t(b))}</li>`).join('')}</ul>` : ''}
        ${t(it.desc) && !(it.bullets || []).length ? `<p class="custom-desc">${rich(it.desc)}</p>` : ''}
        ${(it.tags || []).length ? `<div class="timeline-tags">${tagsHtml(it.tags)}</div>` : ''}
        ${opts && opts.detail ? `<button class="btn-view-exp" data-exp="${esc(it.id)}">${esc(u('viewDetails'))}</button>` : ''}
        ${opts && !opts.detail && safeUrl(it.link) ? `<a class="btn-view-exp" href="${esc(safeUrl(it.link))}" target="_blank" rel="noopener">${esc(t(it.linkLabel) || u('visit'))}</a>` : ''}
      </div>
    </div>`;
  }

  function renderExperience(s) {
    const ex = C.experience || {};
    const items = visible(ex.items);
    const tabs = (ex.tabs || []).filter((tb) => ED.on || items.some((i) => i.tab === tb.key));
    if (!tabs.length) return ED.on ? `<section class="section experience-section" id="${esc(s.id)}"><div class="container">${sectionHeader(s)}</div></section>` : '';
    let active = state.expTab && tabs.some((x) => x.key === state.expTab) ? state.expTab : tabs[0].key;
    state.expTab = active;
    return `<section class="section experience-section" id="${esc(s.id)}"><div class="container">
      ${sectionHeader(s)}
      ${tabs.length > 1 || ED.on ? `<div class="experience-tabs" role="tablist" data-animate>
        ${tabs.map((tb) => `<button class="exp-tab${tb.key === active ? ' active' : ''}" role="tab" aria-selected="${tb.key === active}" data-tab="${esc(tb.key)}">${tb.icon ? esc(tb.icon) + ' ' : ''}${esc(t(tb.label))}</button>`).join('')}
      </div>` : ''}
      ${tabs.map((tb) => `<div class="exp-panel${tb.key === active ? ' active' : ''}" id="tab-${esc(tb.key)}" role="tabpanel" data-animate>
        <div class="timeline"${la('experience', ` data-tab="${esc(tb.key)}"`)}>${items.filter((i) => i.tab === tb.key).map((i) => timelineItem(i, { detail: true, key: 'experience' })).join('')}</div>
      </div>`).join('')}
    </div></section>`;
  }

  function renderProjects(s) {
    const pr = C.projects || {};
    const items = visible(pr.items);
    if (!items.length && !ED.on) return '';
    const filters = (pr.filters || []).filter((f) => items.some((i) => (i.categories || []).includes(f.key)));
    const f = state.projFilter || 'all';
    return `<section class="section projects-section" id="${esc(s.id)}"><div class="container">
      ${sectionHeader(s)}
      ${filters.length ? `<div class="proj-filters" data-animate>
        <button class="proj-filter${f === 'all' ? ' active' : ''}" data-filter="all">${esc(u('all'))}</button>
        ${filters.map((x) => `<button class="proj-filter${f === x.key ? ' active' : ''}" data-filter="${esc(x.key)}">${esc(t(x.label))}</button>`).join('')}
      </div>` : ''}
      <div class="projects-grid" data-animate${la('projects')}>
        ${items.map((p, i) => {
          const hide = f !== 'all' && !(p.categories || []).includes(f);
          return `<article class="project-card glass-card${p.featured ? ' featured' : ''}${hide ? ' hidden' : ''}" data-category="${esc((p.categories || []).join(' '))}"${ia('projects', p)}>
            <div class="project-visual project-visual-${(i % 3) + 1}">
              ${p.image ? `<img src="${esc(img(p.image))}" alt="${esc(t(p.title))}" class="project-img" loading="lazy" decoding="async" onerror="this.remove()" />` : ''}
              <div class="project-icon-large">${icon(p.icon || 'monitor', 48, { strokeWidth: 1.5 })}</div>
            </div>
            <div class="project-body">
              <div class="project-meta">
                ${t(p.badge) ? `<span class="badge-mini ${colorKey(p.badgeColor)}"${ea(p, 'badge')}>${esc(t(p.badge))}</span>` : ''}
                ${p.year ? `<span class="badge-mini"${ea(p, 'year')}>${esc(p.year)}</span>` : ''}
              </div>
              <h3 class="project-title"${ea(p, 'title')}>${esc(t(p.title))}</h3>
              <p class="project-desc"${ea(p, 'desc')}>${esc(t(p.desc))}</p>
              <div class="project-tech">${tagsHtml(p.tags)}</div>
              <button class="btn-view-details" data-project="${esc(p.id)}">${esc(u('viewDetails'))}</button>
            </div>
          </article>`;
        }).join('')}
      </div>
    </div></section>`;
  }

  function renderCerts(s) {
    const items = visible((C.certifications || {}).items);
    if (!items.length && !ED.on) return '';
    return `<section class="section certifications-section" id="${esc(s.id)}"><div class="container">
      ${sectionHeader(s)}
      <div class="certs-grid" data-animate${la('certifications')}>
        ${items.map((c) => `<article class="cert-card glass-card"${ia('certifications', c)}>
          <div class="cert-icon" style="background:linear-gradient(135deg, ${esc(colorHex(c.color1))} 0%, ${esc(colorHex(c.color2 || c.color1))} 100%)">
            ${c.image ? `<img src="${esc(img(c.image))}" alt="" class="cert-logo" loading="lazy" />` : icon(c.icon || 'award', 24, { color: '#fff' })}
          </div>
          <div class="cert-body">
            <span class="cert-year">${esc([c.year, c.issuer].filter(Boolean).join(' · '))}</span>
            <h3 class="cert-title"${ea(c, 'title')}>${esc(t(c.title))}</h3>
            <p class="cert-desc"${ea(c, 'desc')}>${esc(t(c.desc))}</p>
            <div class="cert-tags">${tagsHtml(c.tags)}</div>
            ${safeUrl(c.url) ? `<a class="cert-link" href="${esc(safeUrl(c.url))}" target="_blank" rel="noopener">${esc(u('credential'))} ${icon('external', 13)}</a>` : ''}
          </div>
        </article>`).join('')}
      </div>
    </div></section>`;
  }

  function renderSkills(s) {
    const groups = visible((C.skills || {}).groups);
    if (!groups.length && !ED.on) return '';
    return `<section class="section skills-section" id="${esc(s.id)}"><div class="container">
      ${sectionHeader(s)}
      <div class="skills-grid" data-animate${la('skills')}>
        ${groups.map((g) => `<div class="skill-group glass-card"${ia('skills', g)}>
          <div class="skill-group-header">
            <div class="skill-group-icon" style="background:${soft(g.color)}">${isEmoji(g.icon) ? `<span class="emoji-icon">${esc(g.icon)}</span>` : icon(g.icon, 20, { color: colorHex(g.color) })}</div>
            <h3 class="skill-group-title"${ea(g, 'title')}>${esc(t(g.title))}</h3>
          </div>
          <div class="skill-pills">${(g.items || []).map((x, xi) => `<span class="skill-pill"${ea(g.items, xi)}>${esc(t(x))}</span>`).join('')}</div>
        </div>`).join('')}
      </div>
    </div></section>`;
  }

  function contactItem(href, iconName, color, label, value, ext, attr) {
    const inner = `<div class="contact-icon" style="background:${soft(color)}">${icon(iconName, 20, { color: colorHex(color) })}</div>
      <div><span class="contact-label">${esc(label)}</span><span class="contact-value">${esc(value)}</span></div>`;
    if (!href) return `<div class="contact-item no-hover"${attr || ''}>${inner}</div>`;
    return `<a href="${esc(href)}" class="contact-item"${ext ? ' target="_blank" rel="noopener"' : ''}${attr || ''}>${inner}
      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="contact-arrow" aria-hidden="true"><path d="M7 17L17 7M17 7H7M17 7v10"/></svg></a>`;
  }

  /** 'email' = saved to the admin inbox (+ email), 'whatsapp' = opens WhatsApp, '' = no form. */
  function contactMode() {
    const ct = C.contact || {}, intl = ((C.profile || {}).whatsapp || '').replace(/\D/g, '');
    const want = ct.formMode || 'email';
    if (want === 'email' && hasDb) return 'email';
    return intl ? 'whatsapp' : '';
  }

  function renderContact(s) {
    const p = C.profile || {}, ct = C.contact || {};
    const intl = (p.whatsapp || '').replace(/\D/g, '');
    const items = [
      p.email ? contactItem('mailto:' + p.email, 'mail', 'blue', 'Email', p.email) : '',
      p.phone ? contactItem(intl ? 'tel:+' + intl : 'tel:' + p.phone, 'phone', 'green', u('phone'), p.phone) : '',
      ...visible(C.socials).filter((x) => x.showInContact).map((x) => contactItem(safeUrl(x.url), x.icon, x.color || 'purple', x.label, x.value || x.url, true, ia('socials', x))),
      p.location ? contactItem('', 'pin', 'orange', u('location'), p.location) : '',
      safeUrl(p.cvUrl) ? contactItem(safeUrl(p.cvUrl), 'download', 'teal', u('cv'), u('cvValue'), true) : '',
    ].join('');
    const mode = contactMode();
    const max = mode === 'email' ? 2000 : 500;
    const form = ct.formEnabled !== false && mode ? `<form class="contact-form glass-card" id="contactForm" data-mode="${mode}" novalidate>
        <h3 class="form-title"${ea(ct, 'formTitle')}>${esc(t(ct.formTitle))}</h3>
        <div class="form-row">
          <div class="form-group"><label for="name">${esc(u('name'))}</label><input type="text" id="name" name="name" placeholder="${esc(u('namePh'))}" autocomplete="name" required /><span class="field-error" data-err="errName"></span></div>
          <div class="form-group"><label for="email">${esc(u('email'))}</label><input type="email" id="email" name="email" placeholder="${esc(u('emailPh'))}" autocomplete="email" required /><span class="field-error" data-err="errEmail"></span></div>
        </div>
        <div class="form-group"><label for="subject">${esc(u('subject'))}</label><input type="text" id="subject" name="subject" placeholder="${esc(u('subjectPh'))}" /></div>
        <div class="form-group"><label for="message">${esc(u('message'))}</label>
          <textarea id="message" name="message" rows="5" placeholder="${esc(u('messagePh'))}" maxlength="${max}" required></textarea>
          <div class="char-counter" id="charCounter" aria-live="polite">0 / ${max}</div><span class="field-error" data-err="errMsg"></span></div>
        <div class="hp-field" aria-hidden="true"><label for="website">Website</label><input type="text" id="website" name="website" tabindex="-1" autocomplete="off" /></div>
        <button type="submit" class="btn btn-primary btn-full" id="submitBtn">${icon(mode === 'email' ? 'mail' : 'phone', 16)}<span>${esc(mode === 'email' ? (t(ct.emailSendLabel) || u('sendEmail')) : (t(ct.sendLabel) || 'WhatsApp'))}</span></button>
        <p class="form-note" id="formMsg" role="alert"></p>
        ${mode === 'email' && intl && ct.showWhatsappLink !== false ? `<a class="form-alt" href="https://wa.me/${intl}" target="_blank" rel="noopener">${icon('whatsapp', 15)} ${esc(u('orWa'))}</a>` : ''}
      </form>` : '';
    return `<section class="section contact-section" id="${esc(s.id)}"><div class="container">
      ${sectionHeader(s)}
      <div class="contact-grid${form ? '' : ' no-form'}" data-animate>
        <div class="contact-info"><div class="contact-card glass-card"${la('socials')}>${items}</div></div>
        ${form}
      </div>
    </div></section>`;
  }

  function customItem(it, layout, key) {
    const link = safeUrl(it.link);
    const media = it.image
      ? `<div class="custom-media"><img src="${esc(img(it.image))}" alt="${esc(t(it.title))}" loading="lazy" decoding="async" /></div>`
      : (it.icon ? `<div class="custom-icon" style="background:${soft(it.color)};color:${colorHex(it.color)}">${isEmoji(it.icon) ? `<span class="emoji-icon">${esc(it.icon)}</span>` : icon(it.icon, 22)}</div>` : '');
    if (layout === 'gallery') {
      const tag = link ? 'a' : 'figure';
      return `<${tag} class="gallery-item glass-card"${link ? ` href="${esc(link)}" target="_blank" rel="noopener"` : ''}${ia(key, it)}>
        ${it.image ? `<img src="${esc(img(it.image))}" alt="${esc(t(it.title))}" loading="lazy" decoding="async" />` : `<div class="gallery-ph">${icon('image', 32)}</div>`}
        ${t(it.title) || t(it.desc) ? `<figcaption><strong${ea(it, 'title')}>${esc(t(it.title))}</strong>${t(it.desc) ? `<span>${esc(t(it.desc))}</span>` : ''}</figcaption>` : ''}
      </${tag}>`;
    }
    return `<article class="custom-card glass-card${layout === 'list' ? ' is-row' : ''}"${ia(key, it)}>
      ${media}
      <div class="custom-body">
        ${it.date || t(it.subtitle) ? `<div class="project-meta">${t(it.subtitle) ? `<span class="badge-mini ${colorKey(it.color)}"${ea(it, 'subtitle')}>${esc(t(it.subtitle))}</span>` : ''}${it.date ? `<span class="badge-mini"${ea(it, 'date')}>${esc(it.date)}</span>` : ''}</div>` : ''}
        <h3 class="custom-title"${ea(it, 'title')}>${esc(t(it.title))}</h3>
        ${t(it.desc) ? `<p class="custom-desc">${rich(it.desc)}</p>` : ''}
        ${(it.tags || []).length ? `<div class="project-tech">${tagsHtml(it.tags)}</div>` : ''}
        ${link ? `<a class="cert-link" href="${esc(link)}" target="_blank" rel="noopener">${esc(t(it.linkLabel) || u('visit'))} ${icon('external', 13)}</a>` : ''}
      </div>
    </article>`;
  }

  function renderCustom(s) {
    const items = visible(s.items);
    const layout = s.layout || 'cards';
    const cols = Math.min(4, Math.max(1, parseInt(s.columns, 10) || 3));
    let body = '';
    const paragraphs = (s.body || []).filter((p) => t(p));
    if (paragraphs.length) body += `<div class="custom-text" data-animate>${paragraphs.map((p) => `<p>${rich(p)}</p>`).join('')}</div>`;
    const key = 'custom:' + s.id;
    if (items.length || (ED.on && layout !== 'text')) {
      if (layout === 'timeline') body += `<div class="timeline custom-timeline" data-animate${la(key)}>${items.map((i) => timelineItem({ ...i, role: i.title, period: i.date, org: t(i.subtitle) }, { detail: false, key, src: i })).join('')}</div>`;
      else body += `<div class="custom-grid layout-${esc(layout)}" style="--cols:${layout === 'list' ? 1 : cols}" data-animate${la(key)}>${items.map((i) => customItem(i, layout, key)).join('')}</div>`;
    }
    if (!body && !ED.on) return '';
    return `<section class="section custom-section" id="${esc(s.id)}"><div class="container">${sectionHeader(s)}${body}</div></section>`;
  }

  const RENDERERS = { hero: renderHero, about: renderAbout, experience: renderExperience, projects: renderProjects, certifications: renderCerts, skills: renderSkills, contact: renderContact, custom: renderCustom };
  const activeSections = () => visible(C.sections).filter((s) => RENDERERS[s.type]);

  const SECTION_ICONS = { hero: 'home', about: 'users', experience: 'briefcase', projects: 'layers', certifications: 'award', skills: 'zap', contact: 'mail', custom: 'file' };
  const navSections = () => activeSections().filter((s) => s.visible !== false && t(s.nav) && s.showInNav !== false);

  function renderFooter() {
    const p = C.profile || {}, f = C.footer || {};
    const links = visible(C.socials).filter((x) => x.showInFooter).map((x) => ({ url: x.url, icon: x.icon, label: x.label, ext: true }));
    if (p.email) links.push({ url: 'mailto:' + p.email, icon: 'mail', label: 'Email' });
    const copy = t(f.copyright).replace('{year}', new Date().getFullYear());
    const first = activeSections()[0];
    $('#footer').innerHTML = `<div class="container">
      <div class="footer-top">
        <div class="footer-brand">
          <a href="#${esc(first ? first.id : 'home')}" class="footer-logo"><img src="${esc(img(p.photo) || 'profile.png')}" alt="" width="40" height="40" loading="lazy" /><span class="footer-name">${esc(p.fullName)}</span></a>
          <p class="footer-tagline"${ea(f, 'tagline')}>${esc(t(f.tagline))}</p>
          ${p.location ? `<p class="footer-meta">${icon('pin', 14)} ${esc(p.location)}</p>` : ''}
        </div>
        <nav class="footer-col" aria-label="${esc(u('navigation'))}">
          <p class="footer-h">${esc(u('navigation'))}</p>
          <ul class="footer-nav">${navSections().map((s) => `<li><a href="#${esc(s.id)}">${esc(t(s.nav))}</a></li>`).join('')}</ul>
        </nav>
        <div class="footer-col">
          <p class="footer-h">${esc(u('connect'))}</p>
          <div class="footer-links">${links.map((l) => `<a href="${esc(safeUrl(l.url))}" class="footer-link"${l.ext ? ' target="_blank" rel="noopener"' : ''}>${icon(l.icon, 15)}<span>${esc(l.label)}</span></a>`).join('')}</div>
        </div>
      </div>
      <div class="footer-bottom">
        <p class="footer-copy" id="footerCopy">${esc(copy)}</p>
        <p class="footer-role">${esc(t(p.role))}</p>
      </div>
    </div>`;
  }

  function renderMobileMenu() {
    const p = C.profile || {};
    const contact = activeSections().find((s) => s.type === 'contact');
    const socials = visible(C.socials).filter((x) => x.visible !== false && (x.showInHero || x.showInFooter));
    const dark = document.body.classList.contains('dark');
    const first = activeSections()[0];
    $('#mobileMenu').innerHTML = `
      <nav class="mm-nav" aria-label="${esc(u('navigation'))}">
        ${navSections().map((s, i) => `<a href="#${esc(s.id)}" class="mm-link" data-section="${esc(s.id)}" style="--i:${i}">
          <span class="mm-ic">${icon(SECTION_ICONS[s.type] || 'file', 18)}</span><span class="mm-text">${esc(t(s.nav))}</span></a>`).join('')}
      </nav>
      <div class="mm-foot">
        ${contact ? `<a href="#${esc(contact.id)}" class="btn btn-primary btn-full mm-cta">${icon('mail', 16)}<span>${esc(u('cta'))}</span></a>` : ''}
        <div class="mm-row">
          <div class="mm-socials">${socials.map((x) => `<a href="${esc(safeUrl(x.url))}" class="mm-iconbtn" target="_blank" rel="noopener" aria-label="${esc(x.label)}" title="${esc(x.label)}">${icon(x.icon, 17)}</a>`).join('')}${p.email ? `<a href="mailto:${esc(p.email)}" class="mm-iconbtn" aria-label="Email" title="Email">${icon('mail', 17)}</a>` : ''}</div>
          <div class="mm-toggles">
            <button type="button" class="mm-iconbtn" data-mm="theme" aria-label="${esc(dark ? u('lightMode') : u('darkMode'))}" title="${esc(dark ? u('lightMode') : u('darkMode'))}">${icon(dark ? 'sun' : 'moon', 17)}</button>
            <button type="button" class="mm-iconbtn mm-lang" data-mm="lang" aria-label="${esc(u('switchLang'))}">${lang === 'en' ? 'ID' : 'EN'}</button>
          </div>
        </div>
      </div>`;
  }

  function renderNav() {
    const p = C.profile || {};
    const secs = navSections();
    $('#navLinks').innerHTML = secs.map((s) => `<a href="#${esc(s.id)}" class="nav-link" data-section="${esc(s.id)}">${esc(t(s.nav))}</a>`).join('');
    $('#navAvatar').src = img(p.photo) || 'profile.png';
    $('#navAvatar').alt = p.displayName || '';
    $('#navName').textContent = p.displayName || p.fullName || '';
    $('#navRole').textContent = t(p.role);
    const contact = activeSections().find((s) => s.type === 'contact');
    const cta = $('#navCta');
    cta.textContent = u('cta');
    cta.style.display = contact ? '' : 'none';
    if (contact) cta.setAttribute('href', '#' + contact.id);
    const first = activeSections()[0];
    $('#navLogo').setAttribute('href', '#' + (first ? first.id : 'home'));
    $('#langLabel').textContent = lang === 'en' ? 'ID' : 'EN';
    $('#langToggle').setAttribute('aria-label', u('switchLang'));
    $('#langToggle').title = u('switchLang');
    $('#themeToggle').setAttribute('aria-label', u('theme'));
    $('#searchToggle').setAttribute('aria-label', u('search'));
    $('#hamburger').setAttribute('aria-label', u('openMenu'));
    $('.skip-link').textContent = u('skip');
    $('#searchInput').placeholder = u('searchPh');
    $('#searchTip').innerHTML = u('searchTip');
    $('#preloaderLogo').textContent = p.initial || (p.displayName || 'W').charAt(0);
    $('#preloaderText').textContent = p.displayName || '';
    renderMobileMenu();
    requestAnimationFrame(fitNav);
  }

  /**
   * Desktop navbar: if the links don't fit between the name and the buttons (long labels, ID language,
   * narrow window) tighten them; if they still don't fit, fall back to the ☰ menu.
   */
  function fitNav() {
    const nav = $('#navLinks'), cls = document.body.classList;
    cls.remove('nav-tight', 'nav-collapse');
    if (window.innerWidth <= 1024 || !nav.children.length) return;
    const over = () => {
      const links = nav.children, first = links[0].getBoundingClientRect(), last = links[links.length - 1].getBoundingClientRect();
      const act = $('.nav-actions').getBoundingClientRect(), logo = $('#navLogo').getBoundingClientRect();
      const box = nav.getBoundingClientRect();
      return nav.scrollWidth > nav.clientWidth + 1 || last.right > box.right || box.right > act.left - 16 || box.left < logo.right + 16 || last.right > act.left - 16 || first.left < logo.right + 16;
    };
    if (over()) { cls.add('nav-tight'); if (over()) cls.add('nav-collapse'); }
    if (!cls.contains('nav-collapse')) closeMenu(false);
  }
  let fitNavTimer = null;
  window.addEventListener('resize', () => { clearTimeout(fitNavTimer); fitNavTimer = setTimeout(fitNav, 120); });
  if (document.fonts) {
    if (document.fonts.ready) document.fonts.ready.then(() => fitNav());
    document.fonts.addEventListener && document.fonts.addEventListener('loadingdone', () => fitNav());
  }
  window.addEventListener('load', () => fitNav());

  function updateMeta() {
    const st = C.settings || {}, p = C.profile || {};
    document.documentElement.lang = lang;
    if (st.metaTitle) document.title = st.metaTitle;
    const fav = img(st.favicon) || 'favicon.png';
    const favType = /\.svg(\?|$)/i.test(fav) ? 'image/svg+xml' : /\.ico(\?|$)/i.test(fav) ? 'image/x-icon' : 'image/png';
    ['#favicon', '#appleIcon'].forEach((sel) => { const l = $(sel); if (l && l.getAttribute('href') !== fav) l.setAttribute('href', fav); });
    const fl = $('#favicon'); if (fl) fl.setAttribute('type', favType);
    const desc = t(st.metaDescription);
    const setMeta = (sel, val) => { const m = $(sel); if (m && val) m.setAttribute('content', val); };
    setMeta('meta[name="description"]', desc);
    setMeta('meta[property="og:description"]', desc);
    setMeta('meta[property="og:title"]', st.metaTitle);
    if (st.siteUrl && st.ogImage) {
      try {
        const og = new URL(st.ogImage, st.siteUrl).href;
        setMeta('meta[property="og:image"]', og);
        setMeta('meta[name="twitter:image"]', og);
      } catch (e) { /* ignore */ }
    }
    const ld = {
      '@context': 'https://schema.org', '@type': 'ProfilePage',
      mainEntity: {
        '@type': 'Person', name: p.fullName, alternateName: p.displayName, jobTitle: t(p.role), email: p.email,
        url: st.siteUrl, address: p.location ? { '@type': 'PostalAddress', addressLocality: p.location } : undefined,
        sameAs: visible(C.socials).map((x) => x.url).filter((x) => /^https?:/.test(x || '')),
      },
    };
    $('#jsonLd').textContent = JSON.stringify(ld);
  }

  // ------------------------------------------------------------
  // RENDER ALL
  // ------------------------------------------------------------
  const state = { expTab: null, projFilter: 'all', first: true };

  function render() {
    // keep anything typed into the contact form across re-renders (e.g. language switch)
    const saved = {};
    $$('#contactForm input, #contactForm textarea').forEach((el) => { saved[el.id] = el.value; });

    ED.reg = [];
    renderNav();
    $('#app').innerHTML = activeSections().map((s) => {
      const html = RENDERERS[s.type](s);
      return ED.on ? html.replace('<section ', `<section data-sec="${esc(s.id)}"${s.visible === false ? ' data-hidden="1"' : ''} `) : html;
    }).join('');
    renderFooter();
    updateMeta();

    Object.entries(saved).forEach(([id, v]) => { const el = document.getElementById(id); if (el) el.value = v; });
    const msg = $('#message');
    if (msg) $('#charCounter').textContent = `${msg.value.length} / ${msg.maxLength || 500}`;

    bindDynamic();
    if (state.first) {
      $$('[data-animate]').forEach((el) => animObserver.observe(el));
      $$('.animate-in').forEach((el) => inObserver.observe(el));
    } else {
      $$('[data-animate]').forEach((el) => el.classList.add('animated'));
      $$('.animate-in').forEach((el) => el.classList.add('visible'));
      $$('.stat-num').forEach((el) => { el.textContent = el.dataset.value + el.dataset.suffix; });
    }
    startTypewriter();
    observeStats();
    updateActiveNav();
    state.first = false;
    if (ED.on && ED.after) ED.after();
  }

  // ------------------------------------------------------------
  // ANIMATIONS
  // ------------------------------------------------------------
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  const animObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry, i) => {
      if (entry.isIntersecting) {
        setTimeout(() => entry.target.classList.add('animated'), reduceMotion ? 0 : i * 80);
        animObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });

  const inObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) { entry.target.classList.add('visible'); inObserver.unobserve(entry.target); }
    });
  }, { threshold: 0.1 });

  let twTimer = null;
  /** Reserve room for the longest rotating word so the content below never jumps. */
  function lockHeroTitleHeight(el, words) {
    const title = el.closest('.hero-title');
    if (!title) return;
    const keep = el.textContent;
    title.style.minHeight = '';
    // keep the rotating word on one line: shrink it slightly when the longest word wouldn't fit
    el.style.fontSize = ''; el.style.whiteSpace = 'nowrap';
    const cursor = title.querySelector('.typewriter-cursor');
    const avail = title.clientWidth - (cursor ? cursor.getBoundingClientRect().width : 0) - 4;
    let widest = 0;
    words.forEach((w) => { el.textContent = w; widest = Math.max(widest, el.getBoundingClientRect().width); });
    if (widest > avail) {
      const fs = parseFloat(getComputedStyle(el).fontSize), scale = avail / widest;
      if (scale >= 0.68) el.style.fontSize = Math.floor(fs * scale) + 'px';
      else el.style.whiteSpace = ''; // far too long: allow wrapping and reserve the height instead
    }
    let max = 0;
    words.forEach((w) => { el.textContent = w; max = Math.max(max, title.getBoundingClientRect().height); });
    el.textContent = keep;
    if (max) title.style.minHeight = Math.ceil(max) + 'px';
  }
  let twResize = null;
  // the reserved height must be measured with the real web font, not the fallback
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => window.dispatchEvent(new Event('resize')));
  window.addEventListener('resize', () => {
    clearTimeout(twResize);
    twResize = setTimeout(() => {
      const el = $('#typewriterText');
      const words = ((C.hero && C.hero.typewriter && C.hero.typewriter[lang]) || []).filter(Boolean);
      if (el && words.length) lockHeroTitleHeight(el, words);
    }, 150);
  });
  function startTypewriter() {
    clearTimeout(twTimer);
    const el = $('#typewriterText');
    if (!el) return;
    const words = ((C.hero && C.hero.typewriter && C.hero.typewriter[lang]) || []).filter(Boolean);
    if (!words.length) { el.textContent = ''; return; }
    lockHeroTitleHeight(el, words);
    if (reduceMotion || words.length === 1) { el.textContent = words[0]; return; }
    let w = 0, c = 0, del = false;
    const step = () => {
      const word = words[w % words.length];
      c += del ? -1 : 1;
      el.textContent = word.substring(0, c);
      let delay = del ? 40 : 100;
      if (!del && c === word.length) { delay = 2000; del = true; }
      else if (del && c === 0) { del = false; w++; delay = 500; }
      twTimer = setTimeout(step, delay);
    };
    twTimer = setTimeout(step, state.first ? 1000 : 300);
  }

  let statsObserver = null;
  let statsDone = false;
  function observeStats() {
    if (statsObserver) statsObserver.disconnect();
    const box = $('.hero-stats');
    if (!box || statsDone) return;
    statsObserver = new IntersectionObserver((entries) => {
      if (!entries[0].isIntersecting) return;
      statsDone = true;
      statsObserver.disconnect();
      $$('.stat-num').forEach((el) => {
        const raw = el.dataset.value, suffix = el.dataset.suffix;
        const target = parseFloat(raw);
        if (isNaN(target) || reduceMotion) { el.textContent = raw + suffix; return; }
        const decimals = (raw.split('.')[1] || '').length;
        const start = performance.now();
        const tick = (now) => {
          const pr = Math.min((now - start) / 1500, 1);
          const val = target * (1 - Math.pow(1 - pr, 3));
          el.textContent = (decimals ? val.toFixed(decimals) : Math.round(val)) + suffix;
          if (pr < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    }, { threshold: 0.5 });
    statsObserver.observe(box);
  }

  // ------------------------------------------------------------
  // DYNAMIC BINDINGS (re-bound after each render)
  // ------------------------------------------------------------
  function bindDynamic() {
    $$('.exp-tab').forEach((tab) => tab.addEventListener('click', () => {
      state.expTab = tab.dataset.tab;
      $$('.exp-tab').forEach((x) => { x.classList.toggle('active', x === tab); x.setAttribute('aria-selected', x === tab); });
      $$('.exp-panel').forEach((p) => {
        const on = p.id === 'tab-' + state.expTab;
        p.classList.toggle('active', on);
        if (on) p.classList.add('animated');
      });
    }));

    $$('.proj-filter').forEach((btn) => btn.addEventListener('click', () => {
      state.projFilter = btn.dataset.filter;
      $$('.proj-filter').forEach((b) => b.classList.toggle('active', b === btn));
      $$('.project-card').forEach((card) => {
        const cats = (card.dataset.category || '').split(' ');
        card.classList.toggle('hidden', !(state.projFilter === 'all' || cats.includes(state.projFilter)));
      });
    }));

    $$('.btn-view-details').forEach((b) => b.addEventListener('click', () => openProjectModal(b.dataset.project, b)));
    $$('.btn-view-exp[data-exp]').forEach((b) => b.addEventListener('click', () => openExpModal(b.dataset.exp, b)));

    if (canHover && !reduceMotion && !ED.on) {
      $$('.timeline-content, .hero-card').forEach((card) => {
        card.addEventListener('mousemove', (e) => {
          const r = card.getBoundingClientRect();
          const rx = ((e.clientY - r.top - r.height / 2) / (r.height / 2)) * -4;
          const ry = ((e.clientX - r.left - r.width / 2) / (r.width / 2)) * 4;
          card.style.transform = `perspective(1000px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-2px)`;
        });
        card.addEventListener('mouseleave', () => { card.style.transform = ''; });
      });
    }

    bindContactForm();
  }

  // ------------------------------------------------------------
  // MODALS
  // ------------------------------------------------------------
  let lastFocus = null;
  function lockScroll(on) {
    const sw = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = on ? 'hidden' : '';
    document.body.style.paddingRight = on && sw ? sw + 'px' : '';
    $('#navbar').style.paddingRight = on && sw ? sw + 'px' : '';
  }
  function openOverlay(el, opener) {
    lastFocus = opener || document.activeElement;
    el.classList.add('open');
    el.setAttribute('aria-hidden', 'false');
    lockScroll(true);
    // focus the dialog itself (keyboard users can Tab to the close button) – avoids a focus ring on open
    const dlg = el.querySelector('[role="dialog"]') || el;
    dlg.setAttribute('tabindex', '-1');
    setTimeout(() => dlg.focus({ preventScroll: true }), 50);
  }
  function closeOverlay(el) {
    if (!el.classList.contains('open')) return;
    el.classList.remove('open');
    el.setAttribute('aria-hidden', 'true');
    if (!$('.proj-modal-overlay.open, .exp-modal-overlay.open, .search-overlay.open')) lockScroll(false);
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
  }

  function openProjectModal(id, opener) {
    const p = visible((C.projects || {}).items).find((x) => x.id === id);
    if (!p) return;
    const d = p.detail || {};
    const imgEl = $('#projModalImage');
    $('#projModalVisual').style.display = p.image ? '' : 'none';
    imgEl.src = p.image ? img(p.image) : 'data:,';
    imgEl.alt = t(p.title);
    $('#projModalTitle').textContent = t(p.title);
    $('#projModalDesc').textContent = t(d.desc) || t(p.desc);
    $('#projModalMeta').innerHTML = `${t(d.category) || t(p.badge) ? `<span class="badge-mini blue">${esc(t(d.category) || t(p.badge))}</span>` : ''}${p.year ? `<span class="badge-mini">${esc(p.year)}</span>` : ''}`;
    const ch = (d.challenges || []).filter((x) => t(x));
    $('#projModalChallengeSection').style.display = ch.length ? '' : 'none';
    $('#projModalChallengeLabel').textContent = u('features');
    $('#projModalChallenge').innerHTML = ch.map((c) => `<li>${esc(t(c))}</li>`).join('');
    $('#projModalOutcomeSection').style.display = t(d.outcome) ? '' : 'none';
    $('#projModalOutcomeLabel').textContent = u('outcome');
    $('#projModalOutcome').textContent = t(d.outcome);
    const colors = ['blue', 'purple', 'green', 'orange'];
    const tech = (d.tech || []).length ? d.tech.map((x, i) => ({ text: x, color: colors[i % 4] })) : (p.tags || []);
    $('#projModalTech').innerHTML = tagsHtml(tech);
    const gh = safeUrl(p.github), live = safeUrl(p.live);
    $('#projModalActions').innerHTML = `
      ${gh ? `<a href="${esc(gh)}" target="_blank" rel="noopener" class="btn btn-ghost btn-sm">${icon('github', 16)} GitHub</a>` : ''}
      ${live ? `<a href="${esc(live)}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">${icon('external', 16)} ${esc(u('live'))}</a>` : ''}`;
    $('.proj-modal', $('#projModalOverlay')).scrollTop = 0;
    openOverlay($('#projModalOverlay'), opener);
  }

  function openExpModal(id, opener) {
    const e = visible((C.experience || {}).items).find((x) => x.id === id);
    if (!e) return;
    const d = e.detail || {};
    const tab = ((C.experience || {}).tabs || []).find((x) => x.key === e.tab);
    const ic = $('#expModalIcon');
    ic.innerHTML = isEmoji(e.icon) ? esc(e.icon) : icon(e.icon || 'briefcase', 28);
    ic.style.background = soft(e.color);
    ic.style.color = colorHex(e.color);
    $('#expModalMeta').innerHTML = `${tab ? `<span class="badge-mini blue">${esc(t(tab.label))}</span>` : ''}${e.period ? `<span class="badge-mini">${esc(e.period)}</span>` : ''}`;
    $('#expModalTitle').textContent = t(e.role);
    $('#expModalOrg').textContent = d.org || [e.org, t(e.location)].filter(Boolean).join(' · ');
    $('#expModalDescSection').style.display = t(d.desc) ? '' : 'none';
    $('#expModalDescLabel').textContent = u('overview');
    $('#expModalDesc').textContent = t(d.desc);
    const resp = ((d.responsibilities || []).length ? d.responsibilities : e.bullets || []).filter((x) => t(x));
    $('#expModalResponsSection').style.display = resp.length ? '' : 'none';
    $('#expModalResponsLabel').textContent = u('respons');
    $('#expModalRespons').innerHTML = resp.map((r) => `<li>${esc(t(r))}</li>`).join('');
    $('#expModalLearningSection').style.display = t(d.learning) ? '' : 'none';
    $('#expModalLearningLabel').textContent = u('learnings');
    $('#expModalLearning').textContent = t(d.learning);
    $('#expModalTags').innerHTML = tagsHtml((d.tags || []).length ? d.tags : e.tags);
    $('.exp-modal', $('#expModalOverlay')).scrollTop = 0;
    openOverlay($('#expModalOverlay'), opener);
  }

  ['proj', 'exp'].forEach((k) => {
    const ov = $(`#${k}ModalOverlay`);
    $(`#${k}ModalClose`).addEventListener('click', () => closeOverlay(ov));
    ov.addEventListener('click', (e) => { if (e.target === ov) closeOverlay(ov); });
  });

  // ------------------------------------------------------------
  // CONTACT FORM → WHATSAPP
  // ------------------------------------------------------------
  const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  function fieldError(id, show) {
    const f = document.getElementById(id);
    if (!f) return;
    f.classList.toggle('invalid', show);
    f.setAttribute('aria-invalid', show ? 'true' : 'false');
    const err = f.parentElement.querySelector('.field-error');
    if (err) { err.textContent = u(err.dataset.err); err.classList.toggle('visible', show); }
  }
  function bindContactForm() {
    const form = $('#contactForm');
    if (!form) return;
    const rules = {
      name: (v) => v.trim().length >= 2,
      email: (v) => validEmail(v.trim()),
      message: (v) => v.trim().length >= 10,
    };
    Object.entries(rules).forEach(([id, ok]) => {
      const f = document.getElementById(id);
      f.addEventListener('blur', () => { if (f.value) fieldError(id, !ok(f.value)); });
      f.addEventListener('input', () => { if (ok(f.value)) fieldError(id, false); });
    });
    const msg = $('#message'), counter = $('#charCounter'), max = msg.maxLength || 500, note = $('#formMsg');
    msg.addEventListener('input', () => {
      counter.textContent = `${msg.value.length} / ${max}`;
      counter.classList.toggle('limit-reached', msg.value.length >= max);
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      let bad = null;
      Object.entries(rules).forEach(([id, ok]) => {
        const f = document.getElementById(id);
        const invalid = !ok(f.value);
        fieldError(id, invalid);
        if (invalid && !bad) bad = f;
      });
      if (bad) { bad.focus(); return; }
      const name = $('#name').value.trim(), email = $('#email').value.trim(), subject = $('#subject').value.trim(), message = msg.value.trim();
      note.textContent = '';
      if (form.dataset.mode === 'email') {
        const btn = $('#submitBtn'), label = btn.querySelector('span'), old = label.textContent;
        btn.disabled = true; btn.classList.add('btn-loading'); label.textContent = u('sending');
        try {
          const res = await fetch('/api/contact', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, email, subject, message, website: $('#website').value }),
          });
          if (!res.ok) throw new Error(res.status === 429 ? 'rate' : 'send');
          form.reset();
          counter.textContent = `0 / ${max}`;
          showToast(u('sentTitle'), u('sentDesc'));
        } catch (err) {
          note.textContent = u(err.message === 'rate' ? 'errRate' : 'errSend');
        } finally {
          btn.disabled = false; btn.classList.remove('btn-loading'); label.textContent = old;
        }
        return;
      }
      const first = (C.profile.displayName || '').split(' ')[0] || '';
      const text = [`Halo ${first}! Saya ${name}`, subject ? `Subjek: ${subject}` : '', `Email: ${email}`, '', message].filter((x, i) => x || i === 3).join('\n');
      const url = `https://wa.me/${(C.profile.whatsapp || '').replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
      // open synchronously so popup blockers allow it
      const win = window.open(url, '_blank');
      if (win) win.opener = null; else location.href = url;
      form.reset();
      counter.textContent = `0 / ${max}`;
      showToast(u('toastTitle'), u('toastDesc'));
    });
  }

  let toastTimer = null;
  function showToast(title, desc) {
    $('#toastTitle').textContent = title;
    $('#toastDesc').textContent = desc;
    $('#successToast').classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('#successToast').classList.remove('show'), 5000);
  }
  $('#toastClose').addEventListener('click', () => { $('#successToast').classList.remove('show'); clearTimeout(toastTimer); });

  // ------------------------------------------------------------
  // SEARCH (index built from content)
  // ------------------------------------------------------------
  function buildSearchIndex() {
    const idx = [];
    const secs = activeSections();
    const secOf = (type) => secs.find((s) => s.type === type);
    const add = (title, desc, href, ic, kind) => { if (title && href) idx.push({ title, desc: desc || '', href, icon: ic, kind }); };
    const sectionIcons = { hero: 'star', about: 'users', experience: 'briefcase', projects: 'layers', certifications: 'award', skills: 'zap', contact: 'mail', custom: 'file' };
    secs.forEach((s) => add(t(s.nav) || t(s.titleGrad) || t(s.title), t(s.subtitle) || t(s.label), '#' + s.id, sectionIcons[s.type], u('section')));
    const ex = secOf('experience');
    if (ex) visible(C.experience.items).forEach((e) => add(t(e.role), e.org, '#' + ex.id, 'briefcase', u('experience')));
    const pr = secOf('projects');
    if (pr) visible(C.projects.items).forEach((p) => add(t(p.title), t(p.desc), '#' + pr.id, p.icon || 'layers', u('project')));
    const ce = secOf('certifications');
    if (ce) visible(C.certifications.items).forEach((c) => add(t(c.title), t(c.desc), '#' + ce.id, c.icon || 'award', u('cert')));
    const sk = secOf('skills');
    if (sk) visible(C.skills.groups).forEach((g) => add(t(g.title), (g.items || []).map(t).join(', '), '#' + sk.id, g.icon || 'zap', u('skill')));
    secs.filter((s) => s.type === 'custom').forEach((s) => visible(s.items).forEach((i) => add(t(i.title), t(i.desc), '#' + s.id, i.icon && !isEmoji(i.icon) ? i.icon : 'file', t(s.nav) || u('section'))));
    return idx;
  }

  const searchOverlay = $('#searchOverlay'), searchInput = $('#searchInput'), searchResults = $('#searchResults');
  let searchIndex = [], focused = -1;
  function openSearch() {
    searchIndex = buildSearchIndex();
    searchInput.value = '';
    renderResults('');
    openOverlay(searchOverlay, document.activeElement);
    setTimeout(() => searchInput.focus(), 60);
  }
  function renderResults(q) {
    const query = q.toLowerCase().trim();
    const list = (query ? searchIndex.filter((i) => (i.title + ' ' + i.desc).toLowerCase().includes(query)) : searchIndex.filter((i) => i.kind === u('section'))).slice(0, 30);
    focused = -1;
    if (!list.length) { searchResults.innerHTML = `<p class="search-empty">${esc(u('noResults'))} "<strong>${esc(q)}</strong>"</p>`; return; }
    searchResults.innerHTML = list.map((i) => `<a href="${esc(i.href)}" class="search-item" tabindex="-1">
      <div class="search-item-icon">${icon(i.icon, 18)}</div>
      <div class="search-item-text"><h4>${esc(i.title)}</h4><p>${esc(i.kind)}${i.desc ? ' · ' + esc(i.desc.length > 90 ? i.desc.slice(0, 90) + '…' : i.desc) : ''}</p></div>
    </a>`).join('');
  }
  searchResults.addEventListener('click', (e) => {
    const a = e.target.closest('.search-item');
    if (!a) return;
    e.preventDefault();
    closeOverlay(searchOverlay);
    const target = document.querySelector(a.getAttribute('href'));
    if (target) setTimeout(() => target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' }), 120);
  });
  searchInput.addEventListener('input', () => renderResults(searchInput.value));
  $('#searchToggle').addEventListener('click', () => { if (searchOverlay.classList.contains('open')) { closeOverlay(searchOverlay); return; } closeMenu(false); setNavHeight(); openSearch(); });
  $('#searchClose').addEventListener('click', () => closeOverlay(searchOverlay));
  searchOverlay.addEventListener('click', (e) => { if (e.target === searchOverlay) closeOverlay(searchOverlay); });

  // ------------------------------------------------------------
  // GLOBAL KEYBOARD
  // ------------------------------------------------------------
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (menuOpen()) { closeMenu(); return; }
      ['#searchOverlay', '#projModalOverlay', '#expModalOverlay'].forEach((s) => closeOverlay($(s)));
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      searchOverlay.classList.contains('open') ? closeOverlay(searchOverlay) : openSearch();
      return;
    }
    // hidden admin shortcut: Ctrl/Cmd + Shift + A
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      location.href = 'admin/';
      return;
    }
    if (!searchOverlay.classList.contains('open')) return;
    const items = $$('.search-item', searchResults);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      focused = e.key === 'ArrowDown' ? Math.min(focused + 1, items.length - 1) : Math.max(focused - 1, 0);
      items.forEach((it, i) => it.classList.toggle('focused', i === focused));
      if (items[focused]) items[focused].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter' && document.activeElement === searchInput) {
      const target = items[focused >= 0 ? focused : 0];
      if (target) target.click();
    }
  });

  // ------------------------------------------------------------
  // LANGUAGE + THEME
  // ------------------------------------------------------------
  $('#langToggle').addEventListener('click', () => {
    lang = lang === 'en' ? 'id' : 'en';
    localStorage.setItem('portfolio-lang', lang);
    render();
  });

  function setTheme(theme, persist) {
    document.body.classList.remove('dark', 'light');
    document.body.classList.add(theme);
    if (persist) localStorage.setItem('portfolio-theme', theme);
    $('#iconSun').style.display = theme === 'dark' ? 'block' : 'none';
    $('#iconMoon').style.display = theme === 'dark' ? 'none' : 'block';
    const m = $('meta[name="theme-color"]');
    if (m) m.setAttribute('content', theme === 'dark' ? '#060b14' : '#fafbff');
  }
  setTheme(localStorage.getItem('portfolio-theme') || (C.settings && C.settings.defaultTheme) || 'light', false);
  $('#themeToggle').addEventListener('click', () => setTheme(document.body.classList.contains('dark') ? 'light' : 'dark', true));

  // ------------------------------------------------------------
  // NAV: scroll state, progress, scroll spy, smooth scroll, mobile menu
  // ------------------------------------------------------------
  const navbar = $('#navbar'), progress = $('#scrollProgress'), backToTop = $('#backToTop');
  const navLinksEl = $('#navLinks'), hamburger = $('#hamburger');

  function updateActiveNav() {
    const pos = window.scrollY + 120;
    let current = null;
    $$('#app > section[id]').forEach((s) => { if (pos >= s.offsetTop) current = s.id; });
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
      const all = $$('#app > section[id]');
      if (all.length) current = all[all.length - 1].id;
    }
    $$('.nav-link, .mm-link').forEach((l) => {
      const on = l.dataset.section === current;
      l.classList.toggle('active', on);
      if (on) l.setAttribute('aria-current', 'true'); else l.removeAttribute('aria-current');
    });
  }

  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const y = window.scrollY;
      navbar.classList.toggle('scrolled', y > 30);
      backToTop.classList.toggle('visible', y > 500);
      const h = document.documentElement.scrollHeight - window.innerHeight;
      progress.style.width = (h > 0 ? (y / h) * 100 : 0) + '%';
      updateActiveNav();
      ticking = false;
    });
  }, { passive: true });

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || a.classList.contains('search-item')) return;
    const href = a.getAttribute('href');
    if (href.length < 2) return;
    const target = document.getElementById(href.slice(1));
    if (!target) return;
    e.preventDefault();
    closeMenu(false);
    target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
    history.replaceState(null, '', href);
  });

  backToTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }));

  const mm = $('#mobileMenu'), mmBackdrop = $('#mmBackdrop');
  const menuOpen = () => mm.classList.contains('open');
  const setNavHeight = () => document.documentElement.style.setProperty('--nav-h', Math.round($('#navbar').getBoundingClientRect().bottom) + 'px');
  function openMenu() {
    if (menuOpen()) return;
    setNavHeight();
    renderMobileMenu();
    updateActiveNav();
    mm.classList.add('open'); mmBackdrop.classList.add('open');
    mm.setAttribute('aria-hidden', 'false');
    hamburger.setAttribute('aria-expanded', 'true');
    document.body.classList.add('menu-open');
    setTimeout(() => { const a = $('.mm-link.active', mm) || $('.mm-link', mm); if (a) a.focus({ preventScroll: true }); }, 60);
  }
  function closeMenu(returnFocus) {
    if (!menuOpen()) return;
    mm.classList.remove('open'); mmBackdrop.classList.remove('open');
    mm.setAttribute('aria-hidden', 'true');
    hamburger.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('menu-open');
    if (returnFocus !== false) hamburger.focus({ preventScroll: true });
  }
  hamburger.addEventListener('click', () => (menuOpen() ? closeMenu() : openMenu()));
  mmBackdrop.addEventListener('click', () => closeMenu());
  mm.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mm]');
    if (!b) return;
    const act = b.dataset.mm;
    if (act === 'close') closeMenu();
    if (act === 'theme') { $('#themeToggle').click(); renderMobileMenu(); updateActiveNav(); $('[data-mm="theme"]', mm).focus(); }
    if (act === 'lang') { $('#langToggle').click(); $('[data-mm="lang"]', mm).focus(); }
  });
  // keep keyboard focus inside the open menu
  mm.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const f = $$('a, button', mm).filter((x) => x.offsetParent !== null);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  });

  // ------------------------------------------------------------
  // CURSOR GLOW (desktop only)
  // ------------------------------------------------------------
  const glow = $('#cursorGlow');
  if (canHover && !reduceMotion && !(C.settings && C.settings.showCursorGlow === false)) {
    let mx = 0, my = 0, gx = 0, gy = 0, running = false;
    const half = (glow.offsetWidth || 400) / 2;
    const loop = () => {
      gx += (mx - gx) * 0.08; gy += (my - gy) * 0.08;
      glow.style.transform = `translate3d(${gx - half}px, ${gy - half}px, 0)`;
      if (Math.abs(mx - gx) > 0.5 || Math.abs(my - gy) > 0.5) requestAnimationFrame(loop); else running = false;
    };
    document.addEventListener('mousemove', (e) => {
      mx = e.clientX; my = e.clientY;
      if (!running) { running = true; requestAnimationFrame(loop); }
    }, { passive: true });
  } else if (glow) {
    glow.style.display = 'none';
  }

  // ------------------------------------------------------------
  // HIDDEN ADMIN ACCESS
  //  - Ctrl/Cmd + Shift + A
  //  - click the footer copyright 5x quickly (works on phones)
  //  - a small floating button appears only on devices already signed in to admin
  // ------------------------------------------------------------
  // Hidden admin access on the navbar photo (always visible, no scrolling needed):
  //  - press & hold ~1 second, or tap it 5× quickly
  (function bindLogoAdminTrigger() {
    const logo = $('#navLogo');
    const avatar = logo && logo.querySelector('.nav-avatar-ring');
    if (!avatar) return;
    let holdTimer = null, held = false, taps = 0, tapTimer = null;
    const open = () => { try { if (navigator.vibrate) navigator.vibrate(25); } catch (e) { /* ignore */ } location.href = 'admin/'; };
    const cancel = () => clearTimeout(holdTimer);
    avatar.addEventListener('pointerdown', () => { held = false; cancel(); holdTimer = setTimeout(() => { held = true; open(); }, 900); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => avatar.addEventListener(ev, cancel));
    avatar.addEventListener('contextmenu', (e) => e.preventDefault());
    logo.addEventListener('click', (e) => {
      if (held) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (!e.target.closest('.nav-avatar-ring')) return;
      taps++;
      clearTimeout(tapTimer);
      tapTimer = setTimeout(() => { taps = 0; }, 1200);
      if (taps >= 5) { e.preventDefault(); e.stopImmediatePropagation(); open(); }
    }, true);
  })();

  function adminChrome() {
    let signedIn = false;
    try { signedIn = !!(localStorage.getItem('portfolio-admin-auth') || sessionStorage.getItem('portfolio-admin-auth')); } catch (e) { /* ignore */ }
    if (isPreview) {
      const bar = document.createElement('div');
      bar.className = 'preview-bar';
      bar.setAttribute('role', 'status');
      bar.innerHTML = `<span class="pv-ic">${icon('eye', 18)}</span>
        <span class="pv-text"><strong>${esc(u('preview'))}</strong><span>${esc(u('previewDesc'))}</span></span>
        <a href="admin/" class="pv-btn" aria-label="${esc(u('backAdmin'))}">${icon('chevron', 15)}<span class="pv-long">${esc(u('backAdmin'))}</span><span class="pv-short">Admin</span></a>`;
      document.body.appendChild(bar);
      document.body.classList.add('has-preview-bar');
    }
    if (signedIn && !isPreview) {
      const wrap = document.createElement('div');
      wrap.className = 'admin-fab-wrap';
      wrap.innerHTML = `<div class="admin-fab-menu" hidden>
          <button type="button" data-act="edit">${icon('pen', 15)} Edit langsung di halaman</button>
          <a href="admin/">${icon('settings', 15)} Buka panel admin</a>
        </div>
        <button type="button" class="admin-fab" aria-expanded="false" aria-label="Admin">${icon('pen', 16)}<span>Admin</span></button>`;
      document.body.appendChild(wrap);
      const fab = wrap.querySelector('.admin-fab'), menu = wrap.querySelector('.admin-fab-menu');
      fab.addEventListener('click', () => { menu.hidden = !menu.hidden; fab.setAttribute('aria-expanded', String(!menu.hidden)); });
      wrap.querySelector('[data-act="edit"]').addEventListener('click', () => { menu.hidden = true; startInlineEdit(); });
      document.addEventListener('click', (e) => { if (!wrap.contains(e.target)) { menu.hidden = true; fab.setAttribute('aria-expanded', 'false'); } });
      if (params.get('edit') === '1') startInlineEdit();
    }
  }

  let inlineLoading = false;
  function startInlineEdit() {
    if (ED.on || inlineLoading) return;
    inlineLoading = true;
    const sc = document.createElement('script');
    sc.src = 'inline-edit.js?v=' + Date.now();
    sc.onerror = () => { inlineLoading = false; alert('Modul edit gagal dimuat.'); };
    sc.onload = () => { inlineLoading = false; };
    document.body.appendChild(sc);
  }

  // API for inline-edit.js
  window.PortfolioSite = {
    ED,
    get content() { return C; },
    get lang() { return lang; },
    render: () => render(),
    enterEdit(content, after) {
      C = content; ED.on = true; ED.after = after; statsDone = true;
      document.body.classList.add('ie-on');
      render();
    },
    setContent(content) { C = content; render(); },
  };

  // Live preview: re-render when the admin tab saves a new draft
  if (isPreview) {
    window.addEventListener('storage', (e) => {
      if (e.key !== DRAFT_KEY && e.key !== IMG_CACHE_KEY) return;
      try { imgCache = JSON.parse(localStorage.getItem(IMG_CACHE_KEY) || '{}'); } catch (err) { imgCache = {}; }
      const next = loadContent();
      if (next) { C = next; statsDone = true; render(); }
    });
  }

  // ------------------------------------------------------------
  // INIT
  // ------------------------------------------------------------
  /** Published content lives in Supabase (table portfolio_content); data/content.js is the offline fallback. */
  async function loadRemote() {
    if (!hasDb || isPreview) return null;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3000);
    try {
      const res = await fetch(`${CFG.supabaseUrl.replace(/\/$/, '')}/rest/v1/portfolio_content?id=eq.1&select=data`, {
        headers: { apikey: CFG.supabaseKey, Authorization: 'Bearer ' + CFG.supabaseKey },
        signal: ctrl.signal,
      });
      if (!res.ok) return null;
      const rows = await res.json();
      return rows && rows[0] && rows[0].data ? rows[0].data : null;
    } catch (e) {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function init() {
    const remote = await loadRemote();
    if (remote) {
      C = remote;
      if (!localStorage.getItem('portfolio-lang') && C.settings && C.settings.defaultLang) lang = C.settings.defaultLang;
      if (!localStorage.getItem('portfolio-theme') && C.settings && C.settings.defaultTheme) setTheme(C.settings.defaultTheme, false);
    }
    render();
    adminChrome();
    if (location.hash.length > 1) {
      const target = document.getElementById(location.hash.slice(1));
      if (target) setTimeout(() => target.scrollIntoView(), 50);
    }
    hidePre();
  }

  const pre = $('#preloader');
  const hidePre = () => {
    if (!pre || pre.classList.contains('hidden')) return;
    pre.classList.add('hidden');
    setTimeout(() => { pre.style.display = 'none'; }, 500);
  };
  setTimeout(hidePre, 4000);
  init();
})();
