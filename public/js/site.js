// SYATTER website: one script for every page. Each part only runs when its elements are on the page.
(() => {
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const nice = s => new Date(s + 'T00:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const getJSON = u => fetch(u).then(r => r.json());
  const params = new URLSearchParams(location.search);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- nav ----------
  const nav = $('#nav');
  const onScroll = () => nav.classList.toggle('scrolled', scrollY > 10);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  $('#menuBtn').onclick = () => { const o = document.body.classList.toggle('menu-open'); $('#menuBtn').setAttribute('aria-expanded', o); };
  $('#yr').textContent = new Date().getFullYear();

  // ---------- smooth page transitions ----------
  // Browsers with cross-document View Transitions (Chrome, Edge, Safari 18.2+) animate pages in CSS.
  // Others get a short fade-out here before leaving the page.
  if (!('onpagereveal' in window) && !reduced) {
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href]');
      if (!a || a.target || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname === location.pathname || url.pathname.startsWith('/uploads/')) return;
      e.preventDefault();
      document.body.classList.add('leaving');
      setTimeout(() => { location.href = url.href; }, 260);
    });
    addEventListener('pageshow', e => { if (e.persisted) document.body.classList.remove('leaving'); });
  }

  // ---------- phone action bar ----------
  const mbar = $('#mbar'), page = document.body.dataset.page;
  let barTick = () => {};
  if (mbar && page !== 'book' && page !== 'contact') {
    mbar.hidden = false;
    const foot = document.querySelector('footer');
    barTick = () => mbar.classList.toggle('show', scrollY > 420 && foot.getBoundingClientRect().top > innerHeight - 20);
  }
  addEventListener('scroll', () => requestAnimationFrame(barTick), { passive: true });

  // ---------- reveal on scroll (staggered) ----------
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    if (e.target.classList.contains('reveal')) {
      const sibs = [...e.target.parentElement.children].filter(x => x.classList.contains('reveal'));
      e.target.style.transitionDelay = `${Math.max(0, sibs.indexOf(e.target)) * 90}ms`;
    }
    e.target.classList.add('in'); io.unobserve(e.target);
  }), { threshold: .12, rootMargin: '0px 0px -40px 0px' });
  const observe = () => document.querySelectorAll('.reveal:not(.in), .rule.draw:not(.in)').forEach(el => io.observe(el));

  // ---------- settings (text, links, packages) ----------
  const label = p => (p.group ? `${p.group} · ${p.name}` : p.name);
  const split = g => { const i = (g || '').indexOf(' · '); return i < 0 ? [g || 'Packages', ''] : [g.slice(0, i), g.slice(i + 3)]; };
  let S = {}, cat = '', opt = '';

  getJSON('/api/settings').then(s => {
    S = s;
    document.querySelectorAll('[data-s]').forEach(el => { el.textContent = s[el.dataset.s] || ''; });
    const ig = (s.instagram || '').replace(/^@/, '');
    const wa = (s.whatsapp || s.phone || '').replace(/\D/g, '');
    if ($('#waBtn')) $('#waBtn').href = `https://wa.me/${wa}`;
    if ($('#igBtn')) { $('#igBtn').href = `https://instagram.com/${ig}`; $('#igBtn').hidden = !ig; }
    if ($('#mailLink')) $('#mailLink').href = `mailto:${s.email}`;
    const tel = (s.phone || '').replace(/[^\d+]/g, '');
    if ($('#telLink') && tel) $('#telLink').href = `tel:${tel}`;
    if ($('#igLink') && ig) $('#igLink').href = `https://instagram.com/${ig}`;
    if ($('#mbarWa')) { $('#mbarWa').href = `https://wa.me/${wa}`; $('#mbarWa').hidden = !wa; }
    if ($('#f-package')) fillPackageSelect();
    if ($('#pkgCats')) setupPackages();
  });

  // ---------- packages page ----------
  function setupPackages() {
    const cats = [...new Set((S.packages || []).map(p => split(p.group)[0]))];
    cat = cats.includes(params.get('c')) ? params.get('c') : cats[0] || '';
    $('#pkgCats').innerHTML = '<span class="seg-pill" aria-hidden="true"></span>' +
      cats.map(c => `<button type="button" role="tab" data-c="${esc(c)}">${esc(c)}</button>`).join('');
    $('#pkgCats').onclick = e => { const b = e.target.closest('[data-c]'); if (b && b.dataset.c !== cat) { cat = b.dataset.c; opt = ''; renderPackages(true); } };
    $('#pkgOpts').onclick = e => { const b = e.target.closest('[data-o]'); if (b && b.dataset.o !== opt) { opt = b.dataset.o; renderPackages(true); } };
    renderPackages(false);
    addEventListener('resize', movePill);
  }
  function movePill() {
    const on = $('#pkgCats button.on'), pill = $('#pkgCats .seg-pill');
    if (!on || !pill) return;
    pill.style.width = on.offsetWidth + 'px';
    pill.style.transform = `translateX(${on.offsetLeft}px)`;
  }
  function renderPackages(animate) {
    const pk = S.packages || [];
    const opts = [...new Set(pk.filter(p => split(p.group)[0] === cat).map(p => split(p.group)[1]))].filter(Boolean);
    if (!opts.includes(opt)) opt = opts[0] || '';
    document.querySelectorAll('#pkgCats button').forEach(b => { const on = b.dataset.c === cat; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    movePill();
    $('#pkgOpts').innerHTML = opts.length > 1 ? opts.map(o => `<button type="button" data-o="${esc(o)}" class="${o === opt ? 'on' : ''}">${esc(o)}</button>`).join('') : '';
    const tiers = pk.filter(p => split(p.group)[0] === cat && split(p.group)[1] === opt);
    const box = $('#pkgTiers');
    box.style.setProperty('--cols', Math.min(tiers.length, 3) || 1);
    box.innerHTML = tiers.map((p, i) => `
      <div class="tier ${p.featured ? 'featured' : ''}" style="--i:${i}">
        ${p.featured ? '<span class="badge">Most chosen</span>' : ''}
        <h3>${esc(p.name)}</h3>
        <div class="price">${esc(p.price)}</div>
        <ul>${String(p.details || '').split('·').map(d => d.trim()).filter(Boolean).map(d => `<li>${esc(d)}</li>`).join('')}</ul>
        <a class="btn ${p.featured ? '' : 'ghost'} small" href="/book?package=${encodeURIComponent(label(p))}">Book this</a>
      </div>`).join('');
    if (animate) { box.classList.remove('swap'); void box.offsetWidth; box.classList.add('swap'); }
    const addons = (S.addons || []).filter(a => !a.category || a.category === cat);
    $('#pkgAddons').innerHTML = addons.length ? addons.map(a => `<li><span>${esc(a.name)}</span><b>${esc(a.price)}</b></li>`).join('') : '<li><span>Ask us about extras</span></li>';
    $('#pkgTerms').innerHTML = (S.terms || []).map(t => `<li>${esc(t)}</li>`).join('');
  }

  // ---------- portfolio (home preview + portfolio page) ----------
  let projects = [];
  if ($('#projects') || $('#heroImg')) getJSON('/api/projects').then(list => {
    projects = list;
    const hero = $('#heroImg');
    if (hero && list[0]?.cover) { hero.style.backgroundImage = `url("${list[0].cover}")`; hero.classList.add('has-photo'); hero.hidden = false; }
    // home page: only show "Recent stories" once something is published
    if ($('#recent') && list.length) $('#recent').hidden = false;
    const el = $('#projects'); if (!el) return;
    const shown = el.dataset.limit ? list.slice(0, +el.dataset.limit) : list;
    if (!shown.length) {
      el.outerHTML = '<p class="empty reveal">New stories coming soon</p>';
    } else {
      el.innerHTML = shown.map((p, i) => `
        <a class="project reveal" href="/portfolio?p=${encodeURIComponent(p.id)}" data-i="${i}">
          <div class="img">${p.cover ? `<img src="${esc(p.cover)}" alt="${esc(p.title)}" loading="lazy">` : ''}<span class="view">View story</span></div>
          <div class="meta"><h3>${esc(p.title)}</h3><small>${esc([p.location, p.date ? new Date(p.date + 'T00:00').getFullYear() : ''].filter(Boolean).join(' · '))}</small></div>
        </a>`).join('');
      if (document.body.dataset.page === 'portfolio') {
        el.onclick = e => { const a = e.target.closest('.project'); if (!a || e.metaKey || e.ctrlKey) return; e.preventDefault(); openProject(shown[a.dataset.i]); };
      }
    }
    observe();
    const want = params.get('p');
    if (want && document.body.dataset.page === 'portfolio') { const p = list.find(x => String(x.id) === want); if (p) openProject(p, true); }
  });

  function openProject(p, fromUrl) {
    const v = document.createElement('div');
    v.className = 'viewer';
    const when = p.date ? new Date(p.date + 'T00:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : '';
    v.innerHTML = `
      <header><div class="wrap"><img src="/img/syatter-logo.png" alt="SYATTER" width="100" height="30"><button class="btn ghost small" data-close>Close</button></div></header>
      <div class="wrap">
        <div class="intro"><p class="eyebrow">${esc([p.location, when].filter(Boolean).join(' · '))}</p>
          <h2 style="margin-top:16px">${esc(p.title)}</h2><span class="rule"></span>${p.description ? `<p>${esc(p.description)}</p>` : ''}</div>
        <div class="photos">${p.images.map((src, i) => `<img src="${esc(src)}" data-i="${i}" loading="lazy" alt="" style="--i:${Math.min(i, 8)}">`).join('')}</div>
        <div class="story-end center"><p class="eyebrow">Like this style?</p><h2>Is your date free?</h2><span class="rule"></span><a class="btn" href="/book">Check availability</a></div>
      </div>`;
    document.body.appendChild(v); document.body.style.overflow = 'hidden';
    if (!fromUrl) history.pushState({ p: p.id }, '', `/portfolio?p=${encodeURIComponent(p.id)}`);
    const close = (pop) => {
      v.classList.add('closing');
      setTimeout(() => { v.remove(); document.body.style.overflow = ''; }, 280);
      removeEventListener('keydown', onKey); removeEventListener('popstate', onPop);
      if (!pop) history.replaceState(null, '', '/portfolio');
    };
    const onKey = e => { if (e.key === 'Escape' && !$('.lightbox')) close(); };
    const onPop = () => close(true);
    addEventListener('keydown', onKey); addEventListener('popstate', onPop);
    v.querySelector('[data-close]').onclick = () => close();
    v.querySelector('.photos').onclick = e => { if (e.target.tagName === 'IMG') lightbox(p.images, +e.target.dataset.i); };
  }

  function lightbox(imgs, i) {
    const lb = document.createElement('div');
    lb.className = 'lightbox';
    lb.innerHTML = `<img alt=""><button class="lb-close" aria-label="Close photo">Close</button>` + (imgs.length > 1
      ? `<button class="lb-prev" aria-label="Previous photo">Prev</button><span class="lb-count" aria-live="polite"></span><button class="lb-next" aria-label="Next photo">Next</button>` : '');
    const img = lb.querySelector('img');
    const show = () => { img.classList.remove('shown'); img.onload = () => img.classList.add('shown'); img.src = imgs[i]; const c = lb.querySelector('.lb-count'); if (c) c.textContent = `${i + 1} / ${imgs.length}`; };
    const go = d => { i = (i + d + imgs.length) % imgs.length; show(); };
    const close = () => { lb.classList.add('closing'); setTimeout(() => lb.remove(), 220); removeEventListener('keydown', key); };
    const key = e => { if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); };
    lb.querySelector('.lb-close').onclick = close;
    if (imgs.length > 1) { lb.querySelector('.lb-prev').onclick = () => go(-1); lb.querySelector('.lb-next').onclick = () => go(1); }
    lb.onclick = e => { if (e.target === lb) close(); };
    // swipe left/right for the next photo, swipe down to close
    let sx = null, sy = 0;
    lb.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    lb.addEventListener('touchend', e => {
      if (sx === null) return;
      const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null;
      if (imgs.length > 1 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
      else if (dy > 90 && dy > Math.abs(dx)) close();
    }, { passive: true });
    addEventListener('keydown', key); show(); document.body.appendChild(lb);
  }

  // ---------- booking page ----------
  function fillPackageSelect() {
    const groups = [...new Set((S.packages || []).map(p => p.group || ''))];
    const sel = $('#f-package');
    sel.innerHTML = '<option value="">Not sure yet</option>' + groups.map(g =>
      `<optgroup label="${esc(g || 'Packages')}">${S.packages.filter(p => (p.group || '') === g).map(p => `<option value="${esc(label(p))}">${esc(p.name)} — ${esc(p.price)}</option>`).join('')}</optgroup>`).join('');
    const want = params.get('package');
    if (want && [...sel.options].some(o => o.value === want)) sel.value = want;
  }

  if ($('#bookForm')) {
    let avail = {}, left = {}, limit = 5;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    let view = new Date(today.getFullYear(), today.getMonth(), 1);
    let selected = '';
    const dateInput = $('#f-date');
    dateInput.min = ymd(new Date(today.getTime() + 864e5));

    const loadAvail = () => getJSON('/api/availability').then(r => { avail = r.dates; left = r.left || {}; limit = r.limit || 5; renderCal(); showStatus(); });

    function renderCal(dir) {
      $('#calTitle').textContent = view.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
      $('#prevM').disabled = view <= new Date(today.getFullYear(), today.getMonth(), 1);
      const first = (view.getDay() + 6) % 7; // Monday first
      const days = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
      let html = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<div class="dow">${d}</div>`).join('');
      for (let i = 0; i < first; i++) html += '<button class="day blank" disabled></button>';
      for (let d = 1; d <= days; d++) {
        const date = new Date(view.getFullYear(), view.getMonth(), d);
        const key = ymd(date); const st = avail[key];
        const past = date <= today;
        const full = st === 'full' || st === 'blocked';
        const n = left[key] ?? limit;
        const cls = ['day', past && 'past', !past && (full ? 'full' : st === 'partial' && 'partial'), +date === +today && 'today', key === selected && 'selected'].filter(Boolean).join(' ');
        const lbl = past ? 'Past date' : full ? 'Full, not available' : st === 'partial' ? `${n} of ${limit} slots left` : 'Available';
        const tag = past ? '' : full ? '<small>Full</small>' : st === 'partial' ? `<small>${n} left</small>` : '';
        html += `<button type="button" class="${cls}" data-d="${key}" title="${lbl}" aria-label="${key}: ${lbl}" ${past || full ? 'disabled' : ''}><span>${d}</span>${tag}</button>`;
      }
      const grid = $('#calGrid');
      grid.innerHTML = html;
      if (dir) { grid.dataset.dir = dir; grid.classList.remove('slide'); void grid.offsetWidth; grid.classList.add('slide'); }
    }
    $('#calGrid').onclick = e => {
      const b = e.target.closest('.day'); if (!b || b.disabled) return;
      selected = b.dataset.d; dateInput.value = selected; renderCal(); showStatus();
    };
    // phones: after picking a date, a bar offers "Continue" until the form is on screen
    if (mbar) {
      mbar.innerHTML = '<div class="mbar-info"><b id="mbDate"></b><small id="mbLeft"></small></div><button type="button" class="btn" id="mbGo">Continue</button>';
      mbar.hidden = false;
      $('#mbGo').onclick = () => { $('#bookForm').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }); setTimeout(() => $('#f-name').focus({ preventScroll: true }), reduced ? 0 : 450); };
      barTick = () => {
        const ok = selected && !['full', 'blocked'].includes(avail[selected]);
        mbar.classList.toggle('show', !!ok && $('#bookForm').getBoundingClientRect().top > innerHeight * .55);
      };
    }
    $('#prevM').onclick = () => { view.setMonth(view.getMonth() - 1); renderCal('prev'); };
    $('#nextM').onclick = () => { view.setMonth(view.getMonth() + 1); renderCal('next'); };
    dateInput.onchange = () => {
      selected = dateInput.value;
      if (selected) { const d = new Date(selected + 'T00:00'); view = new Date(d.getFullYear(), d.getMonth(), 1); }
      renderCal(); showStatus();
    };

    function showStatus() {
      const box = $('#dateStatus'); const btn = $('#submitBtn');
      if (mbar && selected) {
        $('#mbDate').textContent = new Date(selected + 'T00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
        const n = left[selected] ?? limit;
        $('#mbLeft').textContent = avail[selected] === 'partial' ? `${n} of ${limit} slot${limit === 1 ? '' : 's'} left` : 'Available';
      }
      barTick();
      if (!selected) { box.hidden = true; btn.disabled = false; return; }
      const st = avail[selected]; box.hidden = false;
      const n = left[selected] ?? limit;
      if (st === 'full' || st === 'blocked') {
        box.className = 'notice err'; box.textContent = `${nice(selected)} is fully booked. Please choose another date.`; btn.disabled = true;
      } else if (st === 'partial') {
        box.className = n === 1 ? 'notice warn' : 'notice ok'; box.textContent = `${nice(selected)} is available: ${n} of ${limit} slot${limit === 1 ? '' : 's'} left.`; btn.disabled = false;
      } else {
        box.className = 'notice ok'; box.textContent = `${nice(selected)} is available.`; btn.disabled = false;
      }
    }

    $('#bookForm').onsubmit = async e => {
      e.preventDefault();
      const form = e.target; const msg = $('#formMsg'); const btn = $('#submitBtn');
      const data = Object.fromEntries(new FormData(form));
      if (!data.name || !data.phone || !data.date) { msg.hidden = false; msg.className = 'notice err'; msg.textContent = 'Please fill in your name, WhatsApp number and event date.'; msg.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
      btn.disabled = true; btn.textContent = 'Sending…';
      try {
        const r = await fetch('/api/bookings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
        const j = await r.json();
        msg.hidden = false;
        if (r.ok) {
          msg.className = 'notice ok';
          msg.textContent = j.waitlisted
            ? 'Thank you. The last slots on this date have other requests waiting, so you are on the waitlist. We will reply on WhatsApp soon.'
            : 'Thank you. Your request has been received. We will reply on WhatsApp soon to confirm.';
          form.reset(); selected = ''; loadAvail();
        } else { msg.className = 'notice err'; msg.textContent = j.error || 'Something went wrong.'; loadAvail(); }
        msg.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } catch { msg.hidden = false; msg.className = 'notice err'; msg.textContent = 'Network error, please try again.'; }
      btn.textContent = 'Send request'; btn.disabled = false;
    };

    loadAvail();
  }

  observe();
})();
