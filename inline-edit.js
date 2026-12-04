/* =============================================
   EDIT LANGSUNG DI HALAMAN (khusus admin yang sudah login)
   Dimuat oleh script.js saat admin memilih "Edit langsung di halaman".
   Memakai mesin form, skema, unggah gambar, draft dan publikasi yang sama dengan panel /admin.
   ============================================= */
(async function () {
  'use strict';
  const SITE = window.PortfolioSite;
  if (!SITE || SITE.ED.on) return;

  const loadScript = (src) => new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = () => rej(new Error('Gagal memuat ' + src));
    document.head.appendChild(s);
  });
  const css = document.createElement('link');
  css.rel = 'stylesheet'; css.href = 'admin/inline.css?v=' + Date.now();
  document.head.appendChild(css);
  if (!document.getElementById('toasts')) {
    const t = document.createElement('div');
    t.id = 'toasts'; t.className = 'toasts pa'; t.setAttribute('aria-live', 'polite');
    document.body.appendChild(t);
  }

  const busy = document.createElement('div');
  busy.className = 'ie-toolbar pa';
  busy.innerHTML = '<span class="ie-state busy">Menyiapkan mode edit…</span>';
  document.body.appendChild(busy);

  let A;
  try {
    if (!window.supabase) await loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js');
    window.PORTFOLIO_ADMIN_EMBED = true;
    if (!window.PortfolioAdmin) await loadScript('admin/admin.js?v=' + Date.now());
    A = window.PortfolioAdmin;
  } catch (e) {
    busy.innerHTML = '<span class="ie-state dirty">Modul edit gagal dimuat. Periksa koneksi internet.</span>';
    setTimeout(() => busy.remove(), 5000);
    return;
  }

  const res = await A.connect();
  if (!res.ok) {
    const msg = {
      login: 'Sesi admin berakhir. Silakan login lagi.',
      forbidden: `Akun ${res.email || ''} bukan admin.`,
      config: 'Supabase belum diatur di config.js.',
      schema: 'Database belum disiapkan.',
      lib: 'Library Supabase gagal dimuat.',
    }[res.reason] || ('Gagal: ' + (res.message || res.reason));
    busy.innerHTML = '';
    const span = document.createElement('span'); span.className = 'ie-state dirty'; span.textContent = msg;
    const a = document.createElement('a'); a.href = 'admin/'; a.textContent = 'Buka admin';
    const x = document.createElement('button'); x.textContent = 'Tutup'; x.onclick = () => busy.remove();
    busy.append(span, a, x);
    return;
  }
  busy.remove();

  const { h, icon, modal, confirmBox, toast, openItemEditor, openFormEditor, collection, collSpec, FORMS, sectionFields, LAYOUTS, clone, uniqueId, tx, txId, newCustomSection, RESERVED_IDS } = A;
  const S = A.state;
  const C = () => S.draft;

  // ------------------------------------------------------------
  // CHANGE PIPELINE
  // ------------------------------------------------------------
  function commit(scrollTo) {
    A.changed();
    SITE.render();
    updateToolbar();
    if (scrollTo) {
      const el = document.querySelector(scrollTo);
      if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }
  const cssEsc = (v) => (window.CSS && CSS.escape ? CSS.escape(v) : String(v).replace(/["\\#.:[\]]/g, '\\$&'));
  const itemSel = (key, id) => `[data-item="${String(key + '|' + id).replace(/["\\]/g, '\\$&')}"]`;

  // ------------------------------------------------------------
  // ITEM ACTIONS
  // ------------------------------------------------------------
  function editItem(key, id) {
    const spec = collSpec(key, C());
    const index = spec.arr().findIndex((x) => x.id === id);
    if (index < 0) return;
    openItemEditor({ ...spec, index, onDone: (w) => commit(itemSel(key, w.id)) });
  }
  function addItem(key, preset, insertAt) {
    const spec = collSpec(key, C());
    openItemEditor({ ...spec, index: null, preset, insertAt, onDone: (w) => commit(itemSel(key, w.id)) });
  }
  function itemAction(key, id, act) {
    const spec = collSpec(key, C());
    const arr = spec.arr();
    const i = arr.findIndex((x) => x.id === id);
    if (i < 0) return;
    const it = arr[i];
    if (act === 'edit') return editItem(key, id);
    if (act === 'up' && i > 0) { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; return commit(itemSel(key, id)); }
    if (act === 'down' && i < arr.length - 1) { [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; return commit(itemSel(key, id)); }
    if (act === 'hide') { it.visible = it.visible === false; toast(it.visible === false ? 'Disembunyikan dari pengunjung.' : 'Ditampilkan lagi.', 'ok'); return commit(); }
    if (act === 'copy') {
      const c = clone(it);
      c.id = uniqueId((it.id || 'item') + '-salinan', arr.map((x) => x.id));
      arr.splice(i + 1, 0, c);
      toast('Item diduplikat.', 'ok');
      return commit(itemSel(key, c.id));
    }
    if (act === 'delete') {
      return confirmBox('Hapus ' + spec.noun + '?', `"${spec.summary(it).title || 'Item'}" akan dihapus dari draft.`, 'Hapus', true)
        .then((ok) => { if (ok) { arr.splice(i, 1); toast('Dihapus.', 'ok'); commit(); } });
    }
  }

  // ------------------------------------------------------------
  // FORMS / SECTIONS
  // ------------------------------------------------------------
  function editForm(name, obj) {
    const F = FORMS[name];
    openFormEditor({ title: F.title, desc: F.desc, fields: F.fields, obj: obj || F.get(C()), onDone: () => commit() });
  }
  function editForms(title, names) {
    // several singleton forms in one modal (each keeps its own target object)
    const works = names.map((n) => ({ F: FORMS[n], obj: FORMS[n].get(C()) })).map((x) => ({ ...x, work: clone(x.obj) }));
    modal({
      title, wide: true,
      body: h('div', null, works.map(({ F, work }) => h('fieldset', { class: 'group', style: 'margin-bottom:14px' }, h('legend', null, F.title), A.formGrid(F.fields, work)))),
      actions: (close) => [
        h('button', { class: 'btn', onclick: close }, 'Batal'),
        h('button', { class: 'btn primary', onclick: () => {
          works.forEach(({ F, obj, work }) => F.fields.forEach((f) => { if (f.key in work) obj[f.key] = work[f.key]; }));
          close(); commit(); toast('Perubahan disimpan ke draft.', 'ok');
        } }, 'Simpan'),
      ],
    });
  }
  function manage(key, title) {
    const spec = collSpec(key, C());
    modal({ title: title || spec.title, wide: true, body: collection(spec), onClose: () => commit(), actions: (close) => [h('button', { class: 'btn primary', onclick: close }, 'Selesai')] });
  }
  const secById = (id) => C().sections.find((s) => s.id === id);
  function editSection(id) {
    const sec = secById(id);
    openFormEditor({ title: 'Pengaturan bagian', desc: `Tampil di situs sebagai #${sec.id}.`, fields: sectionFields(sec, C()), obj: sec, onDone: () => commit('#' + cssEsc(sec.id)) });
  }
  function moveSection(id, d) {
    const arr = C().sections, i = arr.findIndex((s) => s.id === id), j = i + d;
    if (i < 0 || j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    commit('#' + cssEsc(id));
  }
  function addSectionAfter(id) {
    const s = newCustomSection();
    const err = h('p', { class: 'form-error', role: 'alert' });
    modal({
      title: 'Tambah bagian baru', wide: true,
      body: h('div', null, h('p', { class: 'muted form-desc' }, 'Contoh: Prestasi, Organisasi, Galeri, Testimoni, Publikasi, Volunteer.'),
        A.formGrid([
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
          s.id = uniqueId(tx(s.nav, 'id') || tx(s.nav, 'en'), C().sections.map((x) => x.id).concat(RESERVED_IDS));
          const arr = C().sections, i = arr.findIndex((x) => x.id === id);
          arr.splice(i + 1, 0, s);
          close(); commit('#' + cssEsc(s.id));
          toast('Bagian dibuat. Tambahkan isinya lewat tombol "+ Tambah".', 'ok', 5000);
        } }, 'Buat bagian'),
      ],
    });
  }
  async function deleteSection(id) {
    if (!(await confirmBox('Hapus bagian ini?', 'Bagian beserta seluruh isinya akan dihapus dari draft.', 'Hapus bagian', true))) return;
    const arr = C().sections;
    arr.splice(arr.findIndex((s) => s.id === id), 1);
    commit();
  }

  // ------------------------------------------------------------
  // DECORATION (runs after every render)
  // ------------------------------------------------------------
  const btn = (label, ic, onclick, opts) => {
    const b = h('button', { type: 'button', title: label, 'aria-label': label, class: (opts && opts.cls) || null, disabled: opts && opts.disabled },
      ic ? icon(ic, 14) : null, opts && opts.text ? h('span', { class: 'lbl' }, label) : null);
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); onclick(e); });
    return b;
  };
  const NOUNS = { stats: 'statistik', aboutCards: 'kartu', experience: 'pengalaman', projects: 'proyek', certifications: 'sertifikasi', skills: 'kelompok keahlian', socials: 'link sosial', custom: 'item' };

  /** Extra actions per section type: [label, icon, fn]. */
  function sectionTools(sec) {
    switch (sec.type) {
      case 'hero': return [['Teks', 'pen', () => editForm('heroText')], ['Tombol', 'link', () => editForm('heroButtons')],
        ['Profil', 'users', () => editForms('Profil', ['profileIdentity', 'profileContact', 'profileCard'])], ['Sosial', 'globe', () => manage('socials')]];
      case 'about': return [['Paragraf', 'pen', () => editForm('aboutParagraphs')], ['Info', 'list', () => editForm('aboutInfo')]];
      case 'experience': return [['Tab', 'list', () => editForm('expTabs')]];
      case 'projects': return [['Filter', 'list', () => editForm('projFilters')]];
      case 'contact': return [['Formulir', 'mail', () => editForm('contact')], ['Kontak', 'phone', () => editForm('profileContact')], ['Sosial', 'globe', () => manage('socials')]];
      case 'custom': return [['Paragraf', 'pen', () => editForm('customBody', sec)]];
      default: return [];
    }
  }

  /** Phones/touch: one "⋯" button per item/section opening a sheet of large buttons. */
  const isCompact = () => window.matchMedia('(max-width: 720px), (hover: none)').matches;
  function actionSheet(title, actions) {
    modal({
      title, sheet: true,
      body: h('div', { class: 'ie-sheet' }, actions.filter(Boolean).map((a) => {
        if (a === '-') return h('hr', { class: 'ie-sheet-sep' });
        const b = h('button', { type: 'button', class: 'ie-sheet-btn' + (a.danger ? ' danger' : ''), disabled: a.disabled }, icon(a.icon, 18), h('span', null, a.label));
        b.addEventListener('click', () => { const ov = b.closest('.modal-ov'); if (ov && ov._close) ov._close(); setTimeout(a.fn, 0); });
        return b;
      })),
    });
  }
  function compactButton(label, onclick, cls) {
    const b = h('button', { type: 'button', class: 'ie-more ' + (cls || ''), 'aria-label': label, title: label }, icon('more', 18), h('span', { class: 'lbl' }, label));
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); onclick(); });
    return b;
  }

  /** Make room above each section's content for its toolbar (it can wrap to several lines on phones). */
  function fitSectionBars() {
    document.querySelectorAll('#app > section[data-sec]').forEach((el) => {
      const bar = el.querySelector(':scope > .ie-sec-bar');
      if (!bar) return;
      el.style.paddingTop = '';
      const need = bar.offsetTop + bar.offsetHeight + (el.classList.contains('hero') ? 24 : 40);
      if (parseFloat(getComputedStyle(el).paddingTop) < need) el.style.paddingTop = need + 'px';
    });
  }
  let fitTimer = null;
  window.addEventListener('resize', () => { clearTimeout(fitTimer); fitTimer = setTimeout(() => { if (isCompact() !== document.body.classList.contains('ie-compact')) SITE.render(); else fitSectionBars(); }, 150); });

  function decorate() {
    const secs = C().sections;
    // sections
    const compact = isCompact();
    document.body.classList.toggle('ie-compact', compact);
    document.querySelectorAll('#app > section[data-sec]').forEach((el) => {
      const id = el.dataset.sec, sec = secById(id);
      if (!sec) return;
      const i = secs.indexOf(sec);
      const hidden = sec.visible === false;
      const name = txId(sec.nav) || txId(sec.titleGrad) || sec.id;
      const actions = [
        { label: 'Judul & pengaturan', icon: 'settings', fn: () => editSection(id) },
        ...sectionTools(sec).map(([label, ic, fn]) => ({ label, icon: ic, fn })),
        '-',
        { label: 'Naikkan bagian', icon: 'up', fn: () => moveSection(id, -1), disabled: i === 0, iconOnly: true },
        { label: 'Turunkan bagian', icon: 'down', fn: () => moveSection(id, 1), disabled: i === secs.length - 1, iconOnly: true },
        { label: hidden ? 'Tampilkan bagian' : 'Sembunyikan bagian', icon: hidden ? 'eyeoff' : 'eye', fn: () => { sec.visible = hidden; commit(); }, iconOnly: true },
        { label: 'Tambah bagian baru di bawah', icon: 'plus', fn: () => addSectionAfter(id) },
        sec.type === 'custom' ? { label: 'Hapus bagian', icon: 'trash', fn: () => deleteSection(id), danger: true, iconOnly: true } : null,
      ].filter(Boolean);
      const bar = compact
        ? h('div', { class: 'ie-sec-bar ie-sec-compact pa' }, h('span', { class: 'ie-sec-name' }, name), compactButton('Edit bagian', () => actionSheet('Bagian: ' + name, actions)))
        : h('div', { class: 'ie-sec-bar pa' }, h('span', { class: 'ie-sec-name' }, name),
          actions.map((x) => (x === '-' ? h('span', { class: 'sep' }) : btn(x.label, x.icon, x.fn, { text: !x.iconOnly, disabled: x.disabled, cls: x.danger ? 'danger' : null }))));
      el.prepend(bar);
    });
    fitSectionBars();

    // items
    document.querySelectorAll('[data-item]').forEach((el) => {
      const raw = el.dataset.item, cut = raw.lastIndexOf('|');
      const key = raw.slice(0, cut), id = raw.slice(cut + 1);
      if (!key || !id) return;
      let spec, arr;
      try { spec = collSpec(key, C()); arr = spec.arr(); } catch (e) { return; }
      const i = arr.findIndex((x) => x.id === id);
      if (i < 0) return;
      const hidden = arr[i].visible === false;
      const actions = [
        { label: 'Edit', icon: 'pen', fn: () => itemAction(key, id, 'edit') },
        { label: 'Geser ke atas / kiri', icon: 'up', fn: () => itemAction(key, id, 'up'), disabled: i === 0 },
        { label: 'Geser ke bawah / kanan', icon: 'down', fn: () => itemAction(key, id, 'down'), disabled: i === arr.length - 1 },
        { label: hidden ? 'Tampilkan' : 'Sembunyikan', icon: hidden ? 'eyeoff' : 'eye', fn: () => itemAction(key, id, 'hide') },
        { label: 'Duplikat', icon: 'copy', fn: () => itemAction(key, id, 'copy') },
        '-',
        { label: 'Hapus', icon: 'trash', fn: () => itemAction(key, id, 'delete'), danger: true },
      ];
      const title = spec.summary(arr[i]).title || spec.noun;
      el.append(compact
        ? h('div', { class: 'ie-bar ie-bar-compact pa' }, compactButton('Edit ' + spec.noun, () => actionSheet(title, actions)))
        : h('div', { class: 'ie-bar pa' }, actions.filter((x) => x !== '-').map((x) => btn(x.label, x.icon, x.fn, { disabled: x.disabled, cls: x.danger ? 'danger' : null }))));
      // double-click / double-tap on the card itself opens the editor
      el.addEventListener('dblclick', (e) => {
        if (e.target.closest('[data-ed], a, button, .ie-bar')) return;
        itemAction(key, id, 'edit');
      });
    });

    // add buttons
    document.querySelectorAll('[data-list]').forEach((el) => {
      const key = el.dataset.list;
      const noun = NOUNS[key.split(':')[0]] || 'item';
      const preset = el.dataset.tab ? { tab: el.dataset.tab } : null;
      const b = h('button', { type: 'button', class: 'ie-add pa' }, icon('plus', 16), 'Tambah ' + noun);
      b.addEventListener('click', (e) => { e.preventDefault(); addItem(key, preset); });
      el.append(b);
    });

    // footer
    const footer = document.querySelector('#footer .container');
    if (footer && !footer.querySelector('.ie-sec-bar')) {
      const fActions = [
        { label: 'Teks footer', icon: 'pen', fn: () => editForm('footer') },
        { label: 'Sosial', icon: 'globe', fn: () => manage('socials') },
        { label: 'SEO & tampilan', icon: 'settings', fn: () => editForms('Pengaturan situs', ['seo', 'display']) },
      ];
      footer.before(compact
        ? h('div', { class: 'ie-sec-bar ie-sec-compact ie-footer-bar pa' }, h('span', { class: 'ie-sec-name' }, 'Footer'), compactButton('Edit footer', () => actionSheet('Footer', fActions)))
        : h('div', { class: 'ie-sec-bar ie-footer-bar pa' }, h('span', { class: 'ie-sec-name' }, 'Footer'), fActions.map((x) => btn(x.label, x.icon, x.fn, { text: true }))));
    }

    // in-place text
    document.querySelectorAll('[data-ed]').forEach((el) => {
      const ref = SITE.ED.reg[+el.dataset.ed];
      if (!ref) return;
      const [obj, key] = ref;
      try { el.contentEditable = 'plaintext-only'; } catch (e) { el.contentEditable = 'true'; }
      if (el.contentEditable !== 'plaintext-only') el.contentEditable = 'true';
      el.spellcheck = false;
      el.setAttribute('role', 'textbox');
      el.title = 'Klik untuk mengetik (' + SITE.lang.toUpperCase() + ')';
      const write = () => {
        const text = (typeof el.innerText === 'string' ? el.innerText : el.textContent).replace(/\s+/g, ' ').trim();
        const cur = obj[key];
        if (cur && typeof cur === 'object') { if ((cur[SITE.lang] || '') === text) return; cur[SITE.lang] = text; }
        else { if (String(cur == null ? '' : cur) === text) return; obj[key] = text; }
        A.changed();
        updateToolbar();
      };
      el.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
      el.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') { e.preventDefault(); el.blur(); }
        if (e.key === 'Escape') { el.blur(); }
      });
      el.addEventListener('input', write);
      el.addEventListener('blur', write);
      el.addEventListener('paste', (e) => {
        e.preventDefault();
        const text = (e.clipboardData || window.clipboardData).getData('text/plain').replace(/\s+/g, ' ');
        document.execCommand('insertText', false, text);
      });
    });
    if (typeof updateToolbar === 'function' && toolbar.isConnected) updateToolbar();
  }

  // ------------------------------------------------------------
  // TOOLBAR
  // ------------------------------------------------------------
  const state = h('span', { class: 'ie-state' });
  const langHint = h('span', { class: 'ie-lang' });
  const discardBtn = btn('Buang draft', 'trash', async () => {
    if (!(await confirmBox('Buang perubahan?', 'Semua perubahan yang belum dipublikasikan akan hilang.', 'Buang', true))) return;
    SITE.setContent(A.discard());
    updateToolbar();
    toast('Draft dibuang.', 'ok');
  }, { text: true, cls: 'danger' });
  const publishBtn = btn('Publikasikan', 'upload', async () => {
    publishBtn.disabled = true;
    await A.publish();
    SITE.render();
    updateToolbar();
  }, { text: true, cls: 'primary' });
  const toolbar = h('div', { class: 'ie-toolbar pa', role: 'toolbar', 'aria-label': 'Mode edit' },
    state, langHint,
    btn('Pengaturan', 'settings', () => editForms('Pengaturan situs', ['seo', 'display', 'footer']), { text: true }),
    h('a', { href: 'admin/', title: 'Panel admin' }, icon('list', 14), h('span', { class: 'lbl' }, 'Panel admin')),
    discardBtn, publishBtn,
    btn('Selesai', 'x', async () => {
      A.saveDraftNow();
      if (A.isDirty() && !(await confirmBox('Keluar dari mode edit?', 'Draft tetap tersimpan dan bisa dilanjutkan nanti (di halaman ini atau di panel admin). Pengunjung belum melihatnya sampai Anda klik Publikasikan.', 'Keluar'))) return;
      const u = new URL(location.href); u.searchParams.delete('edit');
      location.href = u.toString();
    }, { text: true }));

  function updateToolbar() {
    const dirty = A.isDirty(), pending = A.needsPublish();
    state.className = 'ie-state' + (S.publishing ? ' busy' : pending ? ' dirty' : '');
    state.textContent = S.publishing ? 'Mempublikasikan…' : dirty ? 'Draft belum dipublikasikan' : pending ? 'Database kosong – klik Publikasikan' : 'Mode edit · semua sudah dipublikasikan';
    langHint.textContent = 'Bahasa: ' + SITE.lang.toUpperCase();
    discardBtn.hidden = !dirty;
    publishBtn.disabled = S.publishing || !pending;
  }

  document.body.appendChild(toolbar);
  window.addEventListener('beforeunload', () => A.saveDraftNow());
  SITE.enterEdit(S.draft, decorate);
  updateToolbar();
  toast('Mode edit aktif. Klik teks untuk mengetik, arahkan kursor ke kartu untuk tombol edit/hapus.', 'info', 6000);
})();
