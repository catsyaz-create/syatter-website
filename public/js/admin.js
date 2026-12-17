(() => {
  const app = document.getElementById('app');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fmt = s => s ? new Date(s + 'T00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
  const fmtLong = s => new Date(s + 'T00:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const todayKey = ymd(new Date());
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const money = n => {
    const v = Math.round((n || 0) * 100) / 100, dec = v % 1 ? 2 : 0;
    return (v < 0 ? '−' : '') + 'RM ' + Math.abs(v).toLocaleString('en-MY', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  };
  const daysUntil = d => Math.round((new Date(d + 'T00:00') - new Date(todayKey + 'T00:00')) / 864e5);
  const COUNTED = ['confirmed', 'completed']; // statuses that count as revenue
  // Money breakdown for one booking (same rules as the SYATTER spreadsheet)
  function fin(b) {
    const total = +b.total || 0, deposit = +b.deposit || 0;
    const balance = Math.max(total - deposit, 0);
    const paid = total > 0 && (b.balancePaid || balance <= 0);
    return {
      total, deposit, balance, paid,
      collected: paid ? Math.max(total, deposit) : deposit,
      outstanding: paid ? 0 : balance,
      payStatus: !total ? '' : paid ? 'Paid in full' : deposit > 0 ? 'Balance due' : 'No deposit yet'
    };
  }
  const payPill = f => f.payStatus ? `<span class="pay ${f.paid ? 'ok' : f.deposit ? 'due' : 'none'}">${f.payStatus}</span>` : '';
  const pkgLabel = p => (p.group ? `${p.group} · ${p.name}` : p.name);
  const pkgPrice = label => { const p = (S.settings.packages || []).find(x => pkgLabel(x) === label); return p ? parseFloat(String(p.price).replace(/[^0-9.]/g, '')) || 0 : 0; };

  async function api(method, url, body) {
    const r = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && !url.includes('/login')) { boot(); throw new Error('Session expired'); }
    if (!r.ok) { const e = new Error(j.error || 'Request failed'); e.status = r.status; e.data = j; throw e; }
    return j;
  }
  function toast(msg) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
    document.body.appendChild(t); setTimeout(() => t.remove(), 2400);
  }

  // ---------- auth ----------
  async function boot() {
    const s = await api('GET', '/api/admin/status');
    if (s.loggedIn) return start();
    const setup = !s.setup;
    app.innerHTML = `
      <div class="auth"><form id="authForm">
        <img src="/img/syatter-logo.png" alt="SYATTER" width="133" height="40" style="height:40px;width:auto;align-self:center;margin-bottom:6px">
        <div style="text-align:center"><p class="eyebrow">Admin</p><h2 style="font-size:22px;margin-top:10px">${setup ? 'Create your password' : 'Welcome back'}</h2>
        ${setup ? '<p class="muted" style="margin-top:10px;font-size:14px">First time here — choose an admin password (8+ characters).</p>' : ''}</div>
        <div class="field"><label>Password</label><input type="password" id="pw" autocomplete="${setup ? 'new-password' : 'current-password'}" required autofocus></div>
        ${setup ? '<div class="field"><label>Confirm password</label><input type="password" id="pw2" autocomplete="new-password" required></div>' : ''}
        <div id="authErr" class="notice err" hidden></div>
        <button class="btn">${setup ? 'Create & continue' : 'Log in'}</button>
        <a href="/" class="muted" style="font-size:13px">← Back to website</a>
      </form></div>`;
    document.getElementById('authForm').onsubmit = async e => {
      e.preventDefault();
      const pw = document.getElementById('pw').value; const err = document.getElementById('authErr');
      try {
        if (setup && pw !== document.getElementById('pw2').value) throw new Error('Passwords do not match.');
        await api('POST', setup ? '/api/admin/setup' : '/api/admin/login', { password: pw });
        start();
      } catch (x) { err.hidden = false; err.textContent = x.message; }
    };
  }

  // ---------- state ----------
  const S = { tab: 'overview', bookings: [], blocks: [], projects: [], expenses: [], settings: {}, filter: 'upcoming', q: '', finYear: new Date().getFullYear(), openMonth: null, calMonth: new Date(new Date().getFullYear(), new Date().getMonth(), 1) };
  async function refresh() {
    [S.bookings, S.blocks, S.projects, S.settings, S.expenses] = await Promise.all([
      api('GET', '/api/admin/bookings'), api('GET', '/api/admin/blocks'), api('GET', '/api/admin/projects'), api('GET', '/api/admin/settings'), api('GET', '/api/admin/expenses')]);
  }
  async function start() { await refresh(); shell(); }

  function shell() {
    const pending = S.bookings.filter(b => b.status === 'pending').length;
    const clashes = new Set(S.bookings.filter(b => b.clashes.length && b.date >= todayKey).map(b => b.date)).size;
    const tabs = [['overview', 'Overview'], ['bookings', 'Bookings', pending], ['finance', 'Finance'], ['blocks', 'Blocked dates'], ['gallery', 'Gallery'], ['settings', 'Settings']];
    app.innerHTML = `
      <div class="shell">
        <aside>
          <img class="side-logo" width="100" height="30" src="/img/syatter-logo.png" alt="${esc(S.settings.studioName)}">
          <nav>${tabs.map(([k, l, n]) => `<button data-tab="${k}" class="${S.tab === k ? 'active' : ''}">${l}${n ? `<span class="badge">${n}</span>` : ''}</button>`).join('')}</nav>
          <div class="bottom"><a href="/" target="_blank">View website ↗</a><button id="logout">Log out</button></div>
        </aside>
        <main id="main"></main>
      </div>`;
    app.querySelector('nav').onclick = async e => { const b = e.target.closest('[data-tab]'); if (b) { S.tab = b.dataset.tab; await refresh(); shell(); } };
    document.getElementById('logout').onclick = async () => { await api('POST', '/api/admin/logout'); boot(); };
    ({ overview, bookings: bookingsView, finance: financeView, blocks: blocksView, gallery, settings: settingsView })[S.tab](document.getElementById('main'), clashes);
  }

  // ---------- overview ----------
  function overview(main, clashCount) {
    const up = S.bookings.filter(b => b.date >= todayKey && b.status !== 'cancelled');
    const year = String(new Date().getFullYear());
    main.innerHTML = `
      <div class="top"><div><p class="eyebrow">Overview</p><h2>Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}</h2></div>
        <button class="btn" id="newB">+ New booking</button></div>
      <div class="stats">
        <div class="stat"><b>${up.filter(b => b.status === 'confirmed').length}</b><span>Upcoming confirmed</span></div>
        <div class="stat"><b>${S.bookings.filter(b => b.status === 'pending').length}</b><span>Pending requests</span></div>
        <div class="stat"><b style="${clashCount ? 'color:var(--danger)' : ''}">${clashCount}</b><span>Over the limit / blocked</span></div>
        <div class="stat"><b>${S.bookings.filter(b => b.date.startsWith(year) && ['confirmed', 'completed'].includes(b.status)).length}</b><span>Weddings in ${year}</span></div>
      </div>
      <div class="stats money" data-go="finance" title="Open Finance">
        <div class="stat"><b>${money(S.bookings.filter(b => b.status === 'completed' && b.date.startsWith(year)).reduce((s, b) => s + fin(b).total, 0))}</b><span>Earned in ${year}</span></div>
        <div class="stat"><b>${money(S.bookings.filter(b => b.status === 'confirmed').reduce((s, b) => s + fin(b).total, 0))}</b><span>Future revenue (booked)</span></div>
        <div class="stat"><b>${money(S.bookings.filter(b => COUNTED.includes(b.status)).reduce((s, b) => s + fin(b).outstanding, 0))}</b><span>Balance still to collect</span></div>
        <div class="stat"><b>${money(S.bookings.filter(b => b.status === 'pending').reduce((s, b) => s + (fin(b).total || pkgPrice(b.package)), 0))}</b><span>In enquiries (not yet accepted)</span></div>
      </div>
      <div class="cols">
        <div class="panel" id="calPanel"></div>
        <div>
          <div class="panel"><h3>Needs attention</h3><div id="attn"></div></div>
          <div class="panel"><h3>Next up</h3><div id="next"></div></div>
        </div>
      </div>`;
    document.getElementById('newB').onclick = () => editBooking({});
    renderAdminCal(document.getElementById('calPanel'));
    main.querySelector('[data-go]').onclick = async () => { S.tab = 'finance'; shell(); };
    // Needs attention: new requests, clashes, and upcoming weddings (within the reminder window) with money still owed
    const remind = S.settings.reminderDays || 14;
    const attn = S.bookings.filter(b => b.date >= todayKey && (b.status === 'pending' || b.clashes.length ||
      (b.status === 'confirmed' && daysUntil(b.date) <= remind && (fin(b).outstanding > 0 || !fin(b).total))));
    document.getElementById('attn').innerHTML = attn.length ? attn.map(itemRow).join('') : '<p class="muted" style="font-size:14px">All caught up.</p>';
    const nxt = up.filter(b => b.status === 'confirmed').slice(0, 5);
    document.getElementById('next').innerHTML = nxt.length ? nxt.map(itemRow).join('') : '<p class="muted" style="font-size:14px">No confirmed weddings yet.</p>';
    main.querySelectorAll('[data-bid]').forEach(el => el.onclick = () => editBooking(S.bookings.find(b => b.id === el.dataset.bid)));
  }
  const itemRow = b => `<div class="list-item" data-bid="${b.id}" style="cursor:pointer">
      <div><div>${esc(b.name)}${b.partner ? ' & ' + esc(b.partner) : ''}</div><small class="muted">${fmt(b.date)}${b.venue ? ' · ' + esc(b.venue) : ''}</small>
      ${b.clashes.length ? `<div class="clash-tag">⚠ Clash with ${b.clashes.map(c => esc(c.name)).join(', ')}</div>` : ''}
      ${b.status === 'confirmed' && fin(b).outstanding > 0 && daysUntil(b.date) <= (S.settings.reminderDays || 14) ? `<div class="clash-tag" style="color:var(--warn)">● ${money(fin(b).outstanding)} balance due · wedding in ${daysUntil(b.date)} day${daysUntil(b.date) === 1 ? '' : 's'}</div>` : ''}
      ${b.status === 'confirmed' && !fin(b).total ? '<div class="clash-tag" style="color:var(--warn)">● No price set yet</div>' : ''}</div>
      <span class="pill ${b.status}">${b.status}</span></div>`;

  function renderAdminCal(panel) {
    const m = S.calMonth;
    const first = new Date(m.getFullYear(), m.getMonth(), 1 - ((m.getDay() + 6) % 7));
    let cells = '';
    for (let i = 0; i < 42; i++) {
      const d = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i); const key = ymd(d);
      const bs = S.bookings.filter(b => b.date === key);
      const bl = S.blocks.find(x => x.date === key);
      const clash = bs.some(b => b.clashes.length);
      const nConf = bs.filter(b => b.status === 'confirmed').length; const lim = S.settings.dailyLimit || 5;
      const full = nConf >= lim;
      cells += `<div class="acell ${d.getMonth() !== m.getMonth() ? 'out' : ''} ${key === todayKey ? 'today' : ''} ${clash ? 'clash' : ''} ${full && !clash ? 'full' : ''}" data-date="${key}">
        <span class="acell-top"><span class="n">${d.getDate()}</span>${nConf ? `<span class="cap ${full ? 'is-full' : ''}" title="${nConf} of ${lim} slots taken">${full ? 'Full' : `${nConf}/${lim}`}</span>` : ''}</span>
        ${bl ? `<div class="chip blocked">${esc(bl.note || 'Blocked')}</div>` : ''}
        ${bs.map(b => `<div class="chip ${b.status}" data-bid="${b.id}" title="${esc(b.name)} — ${b.status}">${esc(b.name)}</div>`).join('')}
      </div>`;
    }
    panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
        <h3 style="margin:0">${m.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h3>
        <div class="cal-nav"><button data-m="-1">‹</button><button data-m="0" style="width:auto;padding:0 10px;font-size:12px">Today</button><button data-m="1">›</button></div>
      </div>
      <div class="acal">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<div class="dow">${d}</div>`).join('')}${cells}</div>
      <p class="muted" style="font-size:12px;margin-top:12px">Click a booking to edit it, or an empty day to add one. The number on a day is accepted bookings out of your daily limit. Red days are over the limit or blocked.</p>`;
    panel.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
      const v = +b.dataset.m; S.calMonth = v ? new Date(m.getFullYear(), m.getMonth() + v, 1) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
      renderAdminCal(panel);
    });
    panel.querySelector('.acal').onclick = e => {
      const chip = e.target.closest('[data-bid]');
      if (chip) return editBooking(S.bookings.find(b => b.id === chip.dataset.bid));
      const cell = e.target.closest('[data-date]'); if (cell) editBooking({ date: cell.dataset.date });
    };
  }

  // ---------- bookings ----------
  function bookingsView(main) {
    main.innerHTML = `
      <div class="top"><div><p class="eyebrow">Clients</p><h2>Bookings</h2></div><button class="btn" id="newB">+ New booking</button></div>
      <div class="toolbar">
        <div class="tabs">${['upcoming', 'pending', 'confirmed', 'past', 'cancelled', 'all'].map(f => `<button data-f="${f}" class="${S.filter === f ? 'on' : ''}">${f[0].toUpperCase() + f.slice(1)}</button>`).join('')}</div>
        <input id="q" placeholder="Search name, email, venue…" value="${esc(S.q)}" style="flex:1;min-width:200px">
      </div>
      <div class="panel" style="padding:0;overflow-x:auto"><table><thead><tr><th>Date</th><th>Couple</th><th class="hide-sm">Contact</th><th class="hide-sm">Event</th><th>Amount</th><th>Status</th></tr></thead><tbody id="rows"></tbody></table></div>`;
    document.getElementById('newB').onclick = () => editBooking({});
    main.querySelector('.tabs').onclick = e => { const b = e.target.closest('[data-f]'); if (b) { S.filter = b.dataset.f; bookingsView(main); } };
    const q = document.getElementById('q'); q.oninput = () => { S.q = q.value; rows(); };
    function rows() {
      const t = S.q.toLowerCase();
      let list = S.bookings.filter(b => {
        switch (S.filter) {
          case 'upcoming': return b.date >= todayKey && b.status !== 'cancelled';
          case 'past': return b.date < todayKey && b.status !== 'cancelled';
          case 'all': return true;
          default: return b.status === S.filter;
        }
      }).filter(b => !t || [b.name, b.partner, b.email, b.phone, b.venue, b.eventType, b.notes].join(' ').toLowerCase().includes(t));
      if (S.filter === 'past') list = list.reverse();
      document.getElementById('rows').innerHTML = list.length ? list.map(b => `
        <tr class="row" data-bid="${b.id}">
          <td>${fmt(b.date)}<small>${new Date(b.date + 'T00:00').toLocaleDateString(undefined, { weekday: 'long' })}</small></td>
          <td>${esc(b.name)}${b.partner ? ' & ' + esc(b.partner) : ''}<small>${esc(b.venue)}</small>
            ${b.clashes.length ? `<span class="clash-tag">⚠ Clash: ${b.clashes.map(c => esc(c.name)).join(', ')}</span>` : ''}</td>
          <td class="hide-sm">${esc(b.email)}<small>${esc(b.phone)}</small></td>
          <td class="hide-sm">${esc(b.eventType || b.package) || '—'}<small>${esc([b.service, b.time].filter(Boolean).join(' · '))}</small></td>
          <td>${fin(b).total ? money(fin(b).total) : '<span class="muted">—</span>'}<small>${payPill(fin(b))}</small></td>
          <td><span class="pill ${b.status}">${b.status}</span>${b.source === 'website' ? '<small>via website</small>' : b.source === 'excel' ? '<small>from Excel</small>' : ''}</td>
        </tr>`).join('') : '<tr><td colspan="6" class="muted" style="text-align:center;padding:40px">No bookings here.</td></tr>';
      document.querySelectorAll('tr.row').forEach(r => r.onclick = () => editBooking(S.bookings.find(b => b.id === r.dataset.bid)));
    }
    rows();
  }

  function editBooking(b) {
    const isNew = !b.id;
    const f = (k, label, type = 'text', span) => `<div class="field ${span ? 'span-2' : ''}"><label>${label}</label><input name="${k}" type="${type}" value="${esc(b[k])}"></div>`;
    const opt = (k, label, list = []) => `<div class="field"><label>${label}</label><select name="${k}"><option value="">—</option>${list.map(v => `<option ${b[k] === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}${b[k] && !list.includes(b[k]) ? `<option selected>${esc(b[k])}</option>` : ''}</select></div>`;
    const bg = document.createElement('div'); bg.className = 'modal-bg';
    bg.innerHTML = `<form class="modal" novalidate>
      <div class="head"><div><p class="eyebrow">${isNew ? 'New booking' : 'Edit booking'}</p><h3 style="margin-top:8px">${isNew ? 'Add a wedding' : esc(b.name)}</h3></div><button type="button" class="btn ghost small" data-x>Close</button></div>
      ${b.status === 'pending' ? `<div class="notice warn accept-bar"><span>New request${b.source === 'website' ? ' from the website' : ''}. Accept it to add it to your future revenue.</span>
        <span style="display:flex;gap:8px"><button type="button" class="btn small" data-accept>Accept</button><button type="button" class="btn ghost small" data-decline>Decline</button></span></div>` : ''}
      ${b.message ? `<div class="notice"><small class="eyebrow">Message from client</small><p style="margin-top:6px;white-space:pre-wrap">${esc(b.message)}</p></div>` : ''}
      <div class="grid-2">
        ${f('name', 'Client name *')}${f('partner', 'Partner')}
        ${f('phone', 'Phone / WhatsApp', 'tel')}${f('email', 'Email', 'email')}
        <div class="field"><label>Wedding date *</label><input name="date" type="date" value="${esc(b.date)}"></div>
        <div class="field"><label>Status</label><select name="status">${[['pending', 'Pending (enquiry)'], ['confirmed', 'Confirmed'], ['completed', 'Completed (selesai)'], ['cancelled', 'Cancelled (batal)']].map(([s, l]) => `<option value="${s}" ${(b.status || (isNew ? 'confirmed' : '')) === s ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div id="clashHint" class="span-2" hidden></div>
        ${opt('eventType', 'Event type', S.settings.eventTypes)}${f('time', 'Time', 'text')}
        ${f('venue', 'Venue / location', 'text', true)}
        ${opt('service', 'Service', S.settings.services)}
        ${opt('package', 'Package', (S.settings.packages || []).map(pkgLabel))}
      </div>
      <div class="money-box">
        <p class="eyebrow">Payment</p>
        <div class="grid-2" style="margin-top:14px">
          <div class="field"><label>Total (RM)</label><input name="total" type="number" min="0" step="any" inputmode="decimal" value="${b.total || ''}" placeholder="0"></div>
          <div class="field"><label>Deposit received (RM)</label><input name="deposit" type="number" min="0" step="any" inputmode="decimal" value="${b.deposit || ''}" placeholder="0"></div>
        </div>
        <div class="money-sum">
          <div><small>Balance</small><b id="mBal"></b></div>
          <label class="switch"><input type="checkbox" name="balancePaid" ${b.balancePaid ? 'checked' : ''}> Balance paid</label>
          <div id="mPay"></div>
        </div>
      </div>
      <div class="grid-2">
        <div class="field span-2"><label>Private notes</label><textarea name="notes" placeholder="Timeline, shot list, contacts…">${esc(b.notes)}</textarea></div>
      </div>
      <div id="mErr" class="notice err" hidden></div>
      <div class="actions">
        <div>${isNew ? '' : '<button type="button" class="btn danger small" data-del>Delete</button>'}</div>
        <div style="display:flex;gap:10px"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn">Save</button></div>
      </div>
      ${isNew ? '' : `<p class="muted" style="font-size:12px">Created ${new Date(b.createdAt).toLocaleString()} · ${b.source === 'website' ? 'from website' : b.source === 'excel' ? 'imported from Excel' : 'added by admin'}${b.autoCompleted ? ' · marked completed automatically after the wedding date' : ''}</p>`}
    </form>`;
    document.body.appendChild(bg);
    const form = bg.querySelector('form');
    const close = () => bg.remove();
    bg.querySelectorAll('[data-x]').forEach(x => x.onclick = close);
    bg.onclick = e => { if (e.target === bg) close(); };

    const hint = () => {
      const date = form.date.value; const status = form.status.value; const el = document.getElementById('clashHint');
      if (!date || status === 'cancelled') { el.hidden = true; return; }
      const others = S.bookings.filter(o => o.id !== b.id && o.date === date && ['pending', 'confirmed'].includes(o.status));
      const conf = others.filter(o => o.status === 'confirmed'); const pend = others.filter(o => o.status === 'pending');
      const lim = S.settings.dailyLimit || 5; const bl = S.blocks.find(x => x.date === date);
      const list = others.length ? ': ' + others.map(o => `${esc(o.name)} (${o.status})`).join(', ') : '';
      el.hidden = false;
      if (bl) { el.className = 'span-2 notice err'; el.innerHTML = `⚠ ${fmtLong(date)} is blocked (${esc(bl.note || 'unavailable')}).`; return; }
      if (conf.length >= lim) { el.className = 'span-2 notice err'; el.innerHTML = `⚠ ${fmtLong(date)} is full: ${conf.length} of ${lim} slots taken${list}.`; return; }
      if (!others.length) { el.className = 'span-2 notice ok'; el.textContent = `${fmtLong(date)} is free: ${lim} of ${lim} slots open.`; return; }
      el.className = 'span-2 notice ' + (conf.length + 1 >= lim ? 'warn' : 'ok');
      el.innerHTML = `${fmtLong(date)}: ${conf.length} of ${lim} slots taken${pend.length ? `, ${pend.length} waiting for your answer` : ''}${list}.`;
    };
    form.date.oninput = hint; form.status.onchange = hint; hint();

    // live balance / payment status, and auto-fill total from the package price
    const calc = () => {
      const x = fin({ total: form.total.value, deposit: form.deposit.value, balancePaid: form.balancePaid.checked });
      document.getElementById('mBal').textContent = money(x.balance);
      document.getElementById('mPay').innerHTML = payPill(x);
    };
    form.total.oninput = form.deposit.oninput = form.balancePaid.onchange = calc;
    form.package.onchange = () => { const p = pkgPrice(form.package.value); if (p && !+form.total.value) { form.total.value = p; calc(); } };
    if (!+form.total.value && pkgPrice(form.package.value)) form.total.value = pkgPrice(form.package.value);
    calc();
    const acc = bg.querySelector('[data-accept]'), dec = bg.querySelector('[data-decline]');
    if (acc) acc.onclick = () => {
      form.status.value = 'confirmed'; hint(); bg.querySelector('.accept-bar').remove();
      form.total.focus(); toast('Set the total and deposit, then Save');
    };
    if (dec) dec.onclick = () => { form.status.value = 'cancelled'; hint(); form.requestSubmit(); };

    form.onsubmit = async e => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      data.balancePaid = form.balancePaid.checked;
      const err = document.getElementById('mErr'); err.hidden = true;
      if (!data.name || !data.date) { err.hidden = false; err.textContent = 'Client name and date are required.'; return; }
      const save = force => api(isNew ? 'POST' : 'PUT', '/api/admin/bookings' + (isNew ? '' : '/' + b.id), { ...data, force });
      try { await save(false); }
      catch (x) {
        if (x.data && x.data.clash) {
          if (!confirm(x.message + '\n\nAccept anyway? The day will go over your limit.')) return;
          try { await save(true); } catch (y) { err.hidden = false; err.textContent = y.message; return; }
        } else { err.hidden = false; err.textContent = x.message; return; }
      }
      close(); toast('Booking saved'); await refresh(); shell();
    };
    const del = bg.querySelector('[data-del]');
    if (del) del.onclick = async () => {
      if (!confirm(`Delete the booking for ${b.name} on ${fmt(b.date)}? This cannot be undone.\n\nTip: set the status to "cancelled" to keep a record instead.`)) return;
      await api('DELETE', '/api/admin/bookings/' + b.id); close(); toast('Booking deleted'); await refresh(); shell();
    };
  }

  // ---------- finance ----------
  // Revenue is counted by wedding date (like the monthly tabs in the SYATTER sheet).
  //  Earned  = completed weddings      Future = confirmed, not yet happened
  //  Collected = deposits + balances marked paid      Outstanding = balances not yet paid
  //  Profit = (earned + future) − expenses
  function financeView(main) {
    const Y = String(S.finYear);
    const years = [...new Set([new Date().getFullYear(), ...S.bookings.map(b => +b.date.slice(0, 4)), ...S.expenses.map(e => +e.date.slice(0, 4))])].filter(Boolean).sort();
    const inY = S.bookings.filter(b => b.date.startsWith(Y));
    const counted = inY.filter(b => COUNTED.includes(b.status));
    const exps = S.expenses.filter(e => e.date.startsWith(Y));
    const sum = (list, k) => list.reduce((s, b) => s + fin(b)[k], 0);
    const earned = sum(counted.filter(b => b.status === 'completed'), 'total');
    const future = sum(counted.filter(b => b.status === 'confirmed'), 'total');
    const collected = sum(counted, 'collected'), outstanding = sum(counted, 'outstanding');
    const expTotal = exps.reduce((s, e) => s + e.amount, 0);
    const pipeline = inY.filter(b => b.status === 'pending').reduce((s, b) => s + (fin(b).total || pkgPrice(b.package)), 0);

    const months = MONTHS.map((name, i) => {
      const key = `${Y}-${String(i + 1).padStart(2, '0')}`;
      const bs = counted.filter(b => b.date.startsWith(key));
      const ex = exps.filter(e => e.date.startsWith(key)).reduce((s, e) => s + e.amount, 0);
      const e = sum(bs.filter(b => b.status === 'completed'), 'total'), f = sum(bs.filter(b => b.status === 'confirmed'), 'total');
      return { name, key, bs, count: bs.length, earned: e, future: f, revenue: e + f, deposit: sum(bs, 'deposit'), collected: sum(bs, 'collected'), outstanding: sum(bs, 'outstanding'), expenses: ex, profit: e + f - ex };
    });
    const maxBar = Math.max(1, ...months.map(m => Math.max(m.revenue, m.expenses)));
    const chase = S.bookings.filter(b => COUNTED.includes(b.status) && fin(b).outstanding > 0).sort((a, b) => a.date.localeCompare(b.date));
    const noPrice = S.bookings.filter(b => COUNTED.includes(b.status) && !fin(b).total);

    main.innerHTML = `
      <div class="top"><div><p class="eyebrow">Money</p><h2>Finance</h2></div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
          <select id="finYear" class="yr">${years.map(y => `<option ${+y === +S.finYear ? 'selected' : ''}>${y}</option>`).join('')}</select>
          <label class="btn ghost small" style="cursor:pointer">Import from Excel<input type="file" id="xlsx" accept=".xlsx" hidden></label>
          <button class="btn ghost small" id="csv">Export CSV</button>
        </div></div>
      <div class="stats">
        <div class="stat"><b>${money(earned)}</b><span>Earned · completed weddings</span></div>
        <div class="stat"><b>${money(future)}</b><span>Future revenue · confirmed</span></div>
        <div class="stat"><b>${money(collected)}</b><span>Cash collected</span></div>
        <div class="stat"><b style="${outstanding ? 'color:var(--warn)' : ''}">${money(outstanding)}</b><span>Balance still to collect</span></div>
      </div>
      <div class="stats">
        <div class="stat"><b>${money(expTotal)}</b><span>Expenses</span></div>
        <div class="stat"><b style="color:${earned - expTotal < 0 ? 'var(--danger)' : 'var(--ok)'}">${money(earned - expTotal)}</b><span>Profit so far (earned − expenses)</span></div>
        <div class="stat"><b>${money(earned + future - expTotal)}</b><span>Projected profit for ${Y}</span></div>
        <div class="stat"><b class="muted">${money(pipeline)}</b><span>In enquiries · not yet accepted</span></div>
      </div>
      ${noPrice.length ? `<div class="notice warn" style="margin-bottom:20px">${noPrice.length} confirmed booking${noPrice.length > 1 ? 's have' : ' has'} no price yet, so ${noPrice.length > 1 ? 'they are' : 'it is'} not counted: ${noPrice.map(b => `<a href="#" data-bid="${b.id}" style="text-decoration:underline">${esc(b.name)}</a>`).join(', ')}</div>` : ''}

      <div class="panel">
        <div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px;flex-wrap:wrap"><h3>${Y} by month</h3>
          <div class="legend-sm"><span><i style="background:var(--ink)"></i>Earned</span><span><i style="background:var(--accent)"></i>Future</span><span><i style="background:var(--stone)"></i>Expenses</span></div></div>
        <div class="bars">${months.map(m => `
          <div class="bar-col" title="${m.name}: revenue ${money(m.revenue)}, expenses ${money(m.expenses)}">
            <div class="bar-pair">
              <div class="bar"><div style="height:${m.future / maxBar * 100}%;background:var(--accent)"></div><div style="height:${m.earned / maxBar * 100}%;background:var(--ink)"></div></div>
              <div class="bar"><div style="height:${m.expenses / maxBar * 100}%;background:var(--stone)"></div></div>
            </div><small>${m.name}</small></div>`).join('')}</div>
        <div style="overflow-x:auto;margin-top:22px"><table class="fin">
          <thead><tr><th>Month</th><th>Events</th><th>Revenue</th><th class="hide-sm">Deposits</th><th>Collected</th><th>Outstanding</th><th>Expenses</th><th>Profit</th></tr></thead>
          <tbody>${months.map(m => `
            <tr class="row" data-month="${m.key}"><td>${m.count ? '▸ ' : ''}${m.name}</td><td>${m.count || '<span class="muted">0</span>'}</td>
              <td>${m.revenue ? money(m.revenue) : '—'}${m.future ? `<small>${money(m.future)} future</small>` : ''}</td><td class="hide-sm">${m.deposit ? money(m.deposit) : '—'}</td>
              <td>${m.collected ? money(m.collected) : '—'}</td><td style="${m.outstanding ? 'color:var(--warn)' : ''}">${m.outstanding ? money(m.outstanding) : '—'}</td>
              <td>${m.expenses ? money(m.expenses) : '—'}</td><td style="${m.profit < 0 ? 'color:var(--danger)' : ''}">${m.revenue || m.expenses ? money(m.profit) : '—'}</td></tr>
            ${S.openMonth === m.key ? `<tr class="sub"><td colspan="8">${m.bs.length ? m.bs.map(b => `<div class="list-item" data-bid="${b.id}" style="cursor:pointer"><div>${fmt(b.date)} · ${esc(b.name)}<small class="muted" style="display:block">${esc([b.eventType, b.service, b.venue].filter(Boolean).join(' · '))}</small></div><div style="text-align:right">${money(fin(b).total)}<small style="display:block">${payPill(fin(b))}</small></div></div>`).join('') : '<p class="muted">No confirmed weddings this month.</p>'}</td></tr>` : ''}`).join('')}
            <tr class="total"><td>Total ${Y}</td><td>${counted.length}</td><td>${money(earned + future)}</td><td class="hide-sm">${money(sum(counted, 'deposit'))}</td><td>${money(collected)}</td><td>${money(outstanding)}</td><td>${money(expTotal)}</td><td>${money(earned + future - expTotal)}</td></tr>
          </tbody></table></div>
        <p class="muted" style="font-size:12px;margin-top:10px">Counts confirmed and completed weddings by wedding date. Confirmed weddings move from "future" to "earned" automatically once the date has passed. Click a month to see its bookings.</p>
      </div>

      <div class="cols" style="margin-top:20px">
        <div class="panel"><h3>Balances to collect</h3>
          ${chase.length ? chase.map(b => { const x = fin(b); const d = daysUntil(b.date); return `
            <div class="list-item"><div data-bid="${b.id}" style="cursor:pointer">${esc(b.name)}<small class="muted" style="display:block">${fmt(b.date)} · ${d >= 0 ? `in ${d} day${d === 1 ? '' : 's'}` : `${-d} days ago`} · total ${money(x.total)}, deposit ${money(x.deposit)}</small></div>
              <div style="display:flex;gap:12px;align-items:center"><b style="font-weight:500;${d <= (S.settings.reminderDays || 14) ? 'color:var(--warn)' : ''}">${money(x.outstanding)}</b><button class="btn ghost small" data-paid="${b.id}">Mark paid</button></div></div>`; }).join('')
            : '<p class="muted" style="font-size:14px">Nothing outstanding. 🎉</p>'}
        </div>
        <div class="panel"><h3>Expenses ${Y}</h3>
          <form id="expForm" class="exp-form">
            <div class="field"><label>Date</label><input type="date" name="date" value="${todayKey.startsWith(Y) ? todayKey : Y + '-01-01'}" required></div>
            <div class="field"><label>Amount (RM)</label><input type="number" name="amount" min="0" step="any" inputmode="decimal" required></div>
            <div class="field"><label>Category</label><select name="category">${(S.settings.expenseCategories || []).map(c => `<option>${esc(c)}</option>`).join('')}</select></div>
            <div class="field"><label>For booking (optional)</label><select name="bookingId"><option value="">—</option>${S.bookings.filter(b => b.status !== 'cancelled').map(b => `<option value="${b.id}">${fmt(b.date)} · ${esc(b.name)}</option>`).join('')}</select></div>
            <div class="field span-2"><label>Note</label><input name="note" placeholder="e.g. Petrol to Shah Alam"></div>
            <div class="span-2"><button class="btn small">Add expense</button></div>
          </form>
          <div style="margin-top:14px">${exps.length ? exps.map(e => { const bk = S.bookings.find(b => b.id === e.bookingId); return `
            <div class="list-item"><div>${esc(e.category)}<small class="muted" style="display:block">${fmt(e.date)}${e.note ? ' · ' + esc(e.note) : ''}${bk ? ' · ' + esc(bk.name) : ''}</small></div>
              <div style="display:flex;gap:12px;align-items:center">${money(e.amount)}<button class="btn ghost small" data-delexp="${e.id}" title="Delete">✕</button></div></div>`; }).join('')
            : '<p class="muted" style="font-size:14px">No expenses recorded for this year.</p>'}</div>
        </div>
      </div>`;

    document.getElementById('finYear').onchange = e => { S.finYear = +e.target.value; S.openMonth = null; financeView(main); };
    main.querySelectorAll('[data-month]').forEach(r => r.onclick = () => { S.openMonth = S.openMonth === r.dataset.month ? null : r.dataset.month; financeView(main); });
    main.querySelectorAll('[data-bid]').forEach(el => el.onclick = e => { e.preventDefault(); e.stopPropagation(); editBooking(S.bookings.find(b => b.id === el.dataset.bid)); });
    main.querySelectorAll('[data-paid]').forEach(btn => btn.onclick = async () => {
      const b = S.bookings.find(x => x.id === btn.dataset.paid);
      if (!confirm(`Mark the ${money(fin(b).outstanding)} balance from ${b.name} as paid?`)) return;
      await api('PUT', '/api/admin/bookings/' + b.id, { balancePaid: true }); await refresh(); financeView(main); toast('Marked as paid');
    });
    main.querySelectorAll('[data-delexp]').forEach(btn => btn.onclick = async () => {
      if (!confirm('Delete this expense?')) return;
      await api('DELETE', '/api/admin/expenses/' + btn.dataset.delexp); await refresh(); financeView(main); toast('Expense deleted');
    });
    document.getElementById('expForm').onsubmit = async e => {
      e.preventDefault();
      try { await api('POST', '/api/admin/expenses', Object.fromEntries(new FormData(e.target))); await refresh(); financeView(main); toast('Expense added'); }
      catch (x) { alert(x.message); }
    };
    document.getElementById('xlsx').onchange = async e => {
      const file = e.target.files[0]; if (!file) return;
      const data = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(file); });
      try {
        const r = await api('POST', '/api/admin/import', { data });
        alert(`Found ${r.found} booking${r.found === 1 ? '' : 's'} in ${file.name}.\nImported: ${r.imported}\nSkipped (already here — same name and date): ${r.skipped}`);
        await refresh(); shell();
      } catch (x) { alert(x.message); }
    };
    document.getElementById('csv').onclick = () => exportCsv(Y);
  }

  function exportCsv(Y) {
    const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const head = ['Status', 'Client', 'Partner', 'Phone/WhatsApp', 'Email', 'Event type', 'Date', 'Day', 'Time', 'Venue', 'Service', 'Package', 'Total (RM)', 'Deposit (RM)', 'Balance (RM)', 'Balance paid?', 'Payment status', 'Notes'];
    const rows = S.bookings.filter(b => b.date.startsWith(Y)).map(b => { const x = fin(b); return [b.status, b.name, b.partner, b.phone, b.email, b.eventType, b.date,
      new Date(b.date + 'T00:00').toLocaleDateString('en-GB', { weekday: 'long' }), b.time, b.venue, b.service, b.package, x.total, x.deposit, x.balance, b.balancePaid ? 'Yes' : 'No', x.payStatus, b.notes]; });
    const exp = S.expenses.filter(e => e.date.startsWith(Y)).map(e => ['', '', '', '', '', 'EXPENSE: ' + e.category, e.date, '', '', '', '', '', -e.amount, '', '', '', '', e.note]);
    const csv = '﻿' + [head, ...rows, ...exp].map(r => r.map(q).join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `bookings-${Y}.csv`; a.click();
  }

  // ---------- blocked dates ----------
  function blocksView(main) {
    const up = S.blocks.filter(x => x.date >= todayKey);
    main.innerHTML = `
      <div class="top"><div><p class="eyebrow">Availability</p><h2>Blocked dates</h2></div></div>
      <div class="cols">
        <div class="panel"><h3>Upcoming blocked dates</h3>
          ${up.length ? up.map(x => `<div class="list-item"><div>${fmtLong(x.date)}<small class="muted" style="display:block">${esc(x.note)}</small></div><button class="btn ghost small" data-un="${x.id}">Unblock</button></div>`).join('') : '<p class="muted" style="font-size:14px">No blocked dates.</p>'}
        </div>
        <form class="panel" id="blockForm" style="display:flex;flex-direction:column;gap:20px">
          <h3 style="margin:0">Block a date</h3>
          <p class="muted" style="font-size:14px;margin-top:-10px">Holidays, personal days or bookings made elsewhere. Clients will see these dates as booked.</p>
          <div class="field"><label>Date</label><input type="date" name="date" min="${todayKey}" required></div>
          <div class="field"><label>Reason (private)</label><input name="note" placeholder="e.g. Family holiday"></div>
          <button class="btn">Block date</button>
        </form>
      </div>`;
    main.querySelectorAll('[data-un]').forEach(b => b.onclick = async () => { await api('DELETE', '/api/admin/blocks/' + b.dataset.un); await refresh(); shell(); toast('Date unblocked'); });
    document.getElementById('blockForm').onsubmit = async e => {
      e.preventDefault(); const d = Object.fromEntries(new FormData(e.target));
      if (!d.date) return;
      const clash = S.bookings.filter(b => b.date === d.date && ['pending', 'confirmed'].includes(b.status));
      if (clash.length && !confirm(`${fmtLong(d.date)} already has: ${clash.map(c => `${c.name} (${c.status})`).join(', ')}.\nBlock it anyway?`)) return;
      try { await api('POST', '/api/admin/blocks', d); await refresh(); shell(); toast('Date blocked'); } catch (x) { alert(x.message); }
    };
  }

  // ---------- gallery ----------
  function gallery(main) {
    main.innerHTML = `
      <div class="top"><div><p class="eyebrow">Portfolio</p><h2>Gallery</h2></div><button class="btn" id="newP">+ New project</button></div>
      ${S.projects.length ? `<div class="pgrid">${S.projects.map(p => `
        <div class="pcard" data-pid="${p.id}">
          <div class="img" style="${p.cover ? `background-image:url('${esc(p.cover)}')` : ''}"></div>
          <div class="body"><div><h4>${esc(p.title)}</h4><small class="muted">${p.images.length} photos${p.location ? ' · ' + esc(p.location) : ''}</small></div>
          <span class="pill ${p.published ? 'confirmed' : 'cancelled'}">${p.published ? 'Live' : 'Draft'}</span></div>
        </div>`).join('')}</div>` : '<p class="empty">No projects yet. Create your first portfolio story.</p>'}`;
    document.getElementById('newP').onclick = async () => {
      const p = await api('POST', '/api/admin/projects', { title: 'New wedding story' });
      S.projects.push(p); editProject(p);
    };
    main.querySelectorAll('[data-pid]').forEach(el => el.onclick = () => editProject(S.projects.find(p => p.id === el.dataset.pid)));
  }

  function editProject(p) {
    const main = document.getElementById('main');
    const render = () => {
      main.innerHTML = `
        <div class="top"><div><a href="#" id="back" class="muted" style="font-size:13px">← All projects</a><h2 style="margin-top:8px">${esc(p.title)}</h2></div>
          <label class="switch"><input type="checkbox" id="pub" ${p.published ? 'checked' : ''}> ${p.published ? 'Published on website' : 'Draft (hidden)'}</label></div>
        <div class="cols">
          <div class="panel">
            <h3>Photos <small class="muted" style="font-family:var(--sans);font-size:13px">${p.images.length}</small></h3>
            <label class="drop" id="drop"><input type="file" id="files" accept="image/jpeg,image/png,image/webp" multiple hidden>
              Drop photos here or <u>browse</u><br><small>Images are resized to 2400px automatically</small></label>
            <div id="prog" class="muted" style="font-size:13px;margin:10px 0" hidden></div>
            <div class="thumbs" id="thumbs" style="margin-top:16px">${p.images.map(i => `
              <div class="thumb ${p.cover === i.file ? 'cover' : ''}" draggable="true" data-iid="${i.id}" style="background-image:url('${esc(i.file)}')">
                <div class="tools"><button data-cover="${esc(i.file)}">${p.cover === i.file ? 'Cover ✓' : 'Set cover'}</button><button data-rm="${i.id}">✕</button></div>
              </div>`).join('')}</div>
            ${p.images.length > 1 ? '<p class="muted" style="font-size:12px;margin-top:12px">Drag photos to reorder.</p>' : ''}
          </div>
          <form class="panel" id="pForm" style="display:flex;flex-direction:column;gap:20px">
            <h3 style="margin:0">Details</h3>
            <div class="field"><label>Title</label><input name="title" value="${esc(p.title)}"></div>
            <div class="field"><label>Couple</label><input name="couple" value="${esc(p.couple)}"></div>
            <div class="field"><label>Location</label><input name="location" value="${esc(p.location)}"></div>
            <div class="field"><label>Wedding date</label><input name="date" type="date" value="${esc(p.date)}"></div>
            <div class="field"><label>Story</label><textarea name="description" rows="5">${esc(p.description)}</textarea></div>
            <button class="btn">Save details</button>
            <button type="button" class="btn danger small" id="delP">Delete project</button>
          </form>
        </div>`;
      document.getElementById('back').onclick = e => { e.preventDefault(); shell(); };
      document.getElementById('pub').onchange = async e => {
        if (e.target.checked && !p.images.length) { e.target.checked = false; return alert('Add at least one photo before publishing.'); }
        Object.assign(p, await api('PUT', '/api/admin/projects/' + p.id, { published: e.target.checked }));
        toast(p.published ? 'Published' : 'Moved to drafts'); render();
      };
      document.getElementById('pForm').onsubmit = async e => {
        e.preventDefault(); Object.assign(p, await api('PUT', '/api/admin/projects/' + p.id, Object.fromEntries(new FormData(e.target))));
        toast('Saved'); render();
      };
      document.getElementById('delP').onclick = async () => {
        if (!confirm(`Delete "${p.title}" and all ${p.images.length} photos? This cannot be undone.`)) return;
        await api('DELETE', '/api/admin/projects/' + p.id); S.projects = S.projects.filter(x => x !== p); toast('Project deleted'); shell();
      };
      const thumbs = document.getElementById('thumbs');
      thumbs.onclick = async e => {
        const c = e.target.closest('[data-cover]'), r = e.target.closest('[data-rm]');
        if (c) { Object.assign(p, await api('PUT', '/api/admin/projects/' + p.id, { cover: c.dataset.cover })); render(); }
        if (r && confirm('Remove this photo?')) { Object.assign(p, await api('DELETE', `/api/admin/projects/${p.id}/images/${r.dataset.rm}`)); render(); }
      };
      // drag to reorder
      let drag = null;
      thumbs.ondragstart = e => { drag = e.target.closest('.thumb'); if (drag) drag.classList.add('dragging'); };
      thumbs.ondragover = e => {
        if (!drag) return; e.preventDefault();
        const over = e.target.closest('.thumb'); if (!over || over === drag) return;
        const r = over.getBoundingClientRect();
        thumbs.insertBefore(drag, e.clientX > r.left + r.width / 2 ? over.nextSibling : over);
      };
      thumbs.ondragend = async () => {
        if (!drag) return; drag.classList.remove('dragging'); drag = null;
        const order = [...thumbs.children].map(t => t.dataset.iid);
        Object.assign(p, await api('PUT', '/api/admin/projects/' + p.id, { order }));
      };
      // upload
      const drop = document.getElementById('drop'), input = document.getElementById('files');
      input.onchange = () => upload([...input.files]);
      drop.ondragover = e => { if (drag) return; e.preventDefault(); drop.classList.add('over'); };
      drop.ondragleave = () => drop.classList.remove('over');
      drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); upload([...e.dataTransfer.files].filter(f => f.type.startsWith('image/'))); };
    };
    async function upload(files) {
      const prog = document.getElementById('prog'); prog.hidden = false;
      for (let i = 0; i < files.length; i++) {
        prog.textContent = `Uploading ${i + 1} of ${files.length}…`;
        try {
          const data = await resize(files[i]);
          const img = await api('POST', `/api/admin/projects/${p.id}/images`, { data });
          p.images.push(img); if (!p.cover) p.cover = img.file;
        } catch (x) { toast(`${files[i].name}: ${x.message}`); }
      }
      render(); toast(`${files.length} photo${files.length > 1 ? 's' : ''} uploaded`);
    }
    render();
  }

  function resize(file, max = 2400) {
    return new Promise((resolve, reject) => {
      const img = new Image(); const url = URL.createObjectURL(file);
      img.onload = () => {
        const s = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.86));
      };
      img.onerror = () => reject(new Error('Could not read image'));
      img.src = url;
    });
  }

  // ---------- settings ----------
  function settingsView(main) {
    const s = S.settings;
    const t = (k, l, area) => `<div class="field ${area ? 'span-2' : ''}"><label>${l}</label>${area ? `<textarea name="${k}" rows="4">${esc(s[k])}</textarea>` : `<input name="${k}" value="${esc(s[k])}">`}</div>`;
    const pkgRow = (p = {}) => `<div class="pkg-row"><div class="field"><label>Group</label><input data-k="group" value="${esc(p.group)}" placeholder="Photo · 1 photographer"></div><div class="field"><label>Package</label><input data-k="name" value="${esc(p.name)}"></div><div class="field"><label>Price</label><input data-k="price" value="${esc(p.price)}"></div><div class="field"><label>What's included (separate with ·)</label><input data-k="details" value="${esc(p.details)}"></div><label class="switch" title="Highlight with the green line"><input type="checkbox" data-k="featured" ${p.featured ? 'checked' : ''}> Highlight</label><button type="button" data-rmpkg title="Remove">✕</button></div>`;
    const addonRow = (a = {}) => `<div class="addon-row"><div class="field"><label>For</label><input data-k="category" value="${esc(a.category)}" placeholder="Photo"></div><div class="field"><label>Add-on</label><input data-k="name" value="${esc(a.name)}"></div><div class="field"><label>Price</label><input data-k="price" value="${esc(a.price)}"></div><button type="button" data-rmpkg title="Remove">✕</button></div>`;
    main.innerHTML = `
      <div class="top"><div><p class="eyebrow">Website</p><h2>Settings</h2></div></div>
      <form class="panel" id="sForm" style="display:flex;flex-direction:column;gap:22px">
        <h3 style="margin:0">Studio details</h3>
        <div class="grid-2">${t('studioName', 'Studio name')}${t('location', 'Location')}${t('tagline', 'Tagline', true)}${t('about', 'About text', true)}${t('phone', 'Phone (shown on website)')}${t('whatsapp', 'WhatsApp number for the button (e.g. 60176520719)')}${t('email', 'Email')}${t('instagram', 'Instagram')}${t('legal', 'Footer line (company / SSM)', true)}</div>
        <h3 style="margin:10px 0 0">Packages</h3>
        <p class="muted" style="font-size:13px;margin-top:-12px">The website shows one tab per category (the part of the group before "·", e.g. Photo, Video, Private event) and one option per group (e.g. 1 photographer, 2 photographers).</p>
        <div id="pkgs" style="display:flex;flex-direction:column;gap:16px">${(s.packages || []).map(pkgRow).join('')}</div>
        <div><button type="button" class="btn ghost small" id="addPkg">+ Add package</button></div>
        <h3 style="margin:10px 0 0">Add-ons</h3>
        <p class="muted" style="font-size:13px;margin-top:-12px">"For" must match a category: Photo, Video or Private event.</p>
        <div id="addons" style="display:flex;flex-direction:column;gap:16px">${(s.addons || []).map(addonRow).join('')}</div>
        <div><button type="button" class="btn ghost small" id="addAddon">+ Add add-on</button></div>
        <div class="field"><label>Good to know (one per line)</label><textarea name="terms" rows="4">${esc((s.terms || []).join('\n'))}</textarea></div>
        <h3 style="margin:10px 0 0">Booking & finance lists</h3>
        <p class="muted" style="font-size:13px;margin-top:-12px">One item per line. These fill the dropdowns in the booking editor and expenses.</p>
        <div class="grid-2" style="grid-template-columns:repeat(3,1fr)">
          <div class="field"><label>Event types</label><textarea name="eventTypes" rows="7">${esc((s.eventTypes || []).join('\n'))}</textarea></div>
          <div class="field"><label>Services</label><textarea name="services" rows="7">${esc((s.services || []).join('\n'))}</textarea></div>
          <div class="field"><label>Expense categories</label><textarea name="expenseCategories" rows="7">${esc((s.expenseCategories || []).join('\n'))}</textarea></div>
        </div>
        <div class="field" style="max-width:320px"><label>Maximum bookings per day</label><input name="dailyLimit" type="number" min="1" max="50" value="${esc(s.dailyLimit || 5)}"><small>When a date has this many accepted bookings, the website shows it as full.</small></div>
        <div class="field" style="max-width:320px"><label>Remind me about unpaid balances (days before the wedding)</label><input name="reminderDays" type="number" min="1" max="365" value="${esc(s.reminderDays || 14)}"></div>
        <div><button class="btn">Save settings</button></div>
      </form>
      <form class="panel" id="pwForm" style="display:flex;flex-direction:column;gap:20px;max-width:440px">
        <h3 style="margin:0">Change password</h3>
        <div class="field"><label>Current password</label><input type="password" name="current" autocomplete="current-password"></div>
        <div class="field"><label>New password</label><input type="password" name="next" autocomplete="new-password"></div>
        <div id="pwMsg" class="notice" hidden></div>
        <div><button class="btn">Update password</button></div>
      </form>`;
    const pk = document.getElementById('pkgs');
    const ad = document.getElementById('addons');
    pk.onclick = ad.onclick = e => { if (e.target.closest('[data-rmpkg]')) e.target.closest('.pkg-row, .addon-row').remove(); };
    document.getElementById('addPkg').onclick = () => pk.insertAdjacentHTML('beforeend', pkgRow());
    document.getElementById('addAddon').onclick = () => ad.insertAdjacentHTML('beforeend', addonRow());
    const rowsOf = sel => [...document.querySelectorAll(sel)].map(r => Object.fromEntries([...r.querySelectorAll('[data-k]')].map(i => [i.dataset.k, i.type === 'checkbox' ? i.checked : i.value])));
    document.getElementById('sForm').onsubmit = async e => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(e.target));
      for (const k of ['eventTypes', 'services', 'expenseCategories', 'terms']) data[k] = data[k].split('\n').map(x => x.trim()).filter(Boolean);
      data.packages = rowsOf('#pkgs .pkg-row');
      data.addons = rowsOf('#addons .addon-row');
      S.settings = await api('PUT', '/api/admin/settings', data); toast('Settings saved'); shell();
    };
    document.getElementById('pwForm').onsubmit = async e => {
      e.preventDefault(); const m = document.getElementById('pwMsg'); m.hidden = false;
      try { await api('PUT', '/api/admin/password', Object.fromEntries(new FormData(e.target))); m.className = 'notice ok'; m.textContent = 'Password updated.'; e.target.reset(); }
      catch (x) { m.className = 'notice err'; m.textContent = x.message; }
    };
  }

  boot();
})();
