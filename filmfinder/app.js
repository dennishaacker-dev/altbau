(function () {
  'use strict';
  const L = window.Logic;
  const API = 'https://api.themoviedb.org/3';
  const IMG = 'https://image.tmdb.org/t/p/';
  const REGION = 'DE'; // Verfügbarkeiten ausschließlich für Deutschland
  const PAGE = 20;
  const $ = (id) => document.getElementById(id);
  const main = $('main'), dialog = $('detail');

  // ---------- Speicher (nur in diesem Browser) ----------
  function load(name, fallback) {
    try { return JSON.parse(localStorage.getItem('ff.' + name)) ?? fallback; } catch { return fallback; }
  }
  function save(name, value) {
    try { localStorage.setItem('ff.' + name, JSON.stringify(value)); return true; }
    catch { toast('Konnte nicht gespeichert werden: Der Browser-Speicher ist voll oder gesperrt.'); return false; }
  }
  const settings = Object.assign({ key: '', services: [], filter: 'stream' }, load('settings', {}));
  let marks = load('marks', {});
  const browse = { type: 'movie', mood: '', genre: '', sort: 'popular' };
  const saveSettings = () => save('settings', settings);

  // ---------- DOM-Helfer: Texte landen immer als Text, nie als HTML ----------
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else if (k in el && typeof v !== 'string') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...kids.flat().filter((x) => x != null && x !== false));
    return el;
  }
  let toastTimer;
  function toast(text, undo) {
    clearTimeout(toastTimer);
    $('toast').replaceChildren(h('span', {}, text), ...(undo ? [h('button', { onclick: () => { undo(); $('toast').replaceChildren(); } }, 'Rückgängig')] : []));
    toastTimer = setTimeout(() => $('toast').replaceChildren(), 7000);
  }

  // ---------- TMDB ----------
  class AuthError extends Error {}
  let active = 0;
  const waiting = [];
  async function slot(fn) {
    if (active >= 8) await new Promise((r) => waiting.push(r)); else active++;
    try { return await fn(); }
    finally { const next = waiting.shift(); if (next) next(); else active--; }
  }
  async function tmdb(path, params = {}, key = settings.key) {
    const url = new URL(API + path);
    url.searchParams.set('language', 'de-DE');
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    const headers = {};
    if (key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key; // API Read Access Token
    else url.searchParams.set('api_key', key);
    return slot(async () => {
      for (let attempt = 0; ; attempt++) {
        const res = await fetch(url, { headers });
        if (res.ok) return res.json();
        if (res.status === 401) throw new AuthError('Der TMDB-Schlüssel wurde nicht akzeptiert.');
        if (res.status === 429 && attempt < 3) {
          await new Promise((r) => setTimeout(r, (Number(res.headers.get('retry-after')) || 2 ** attempt) * 1000));
          continue;
        }
        throw new Error(`TMDB antwortet mit Fehler ${res.status}.`);
      }
    });
  }

  const providerCache = new Map();
  function providersOf(item) {
    const key = L.keyOf(item);
    if (!providerCache.has(key)) {
      const p = tmdb(`/${item.type}/${item.id}/watch/providers`)
        .then((d) => L.availability(d.results?.[REGION]))
        .catch((e) => { providerCache.delete(key); if (e instanceof AuthError) throw e; return null; });
      providerCache.set(key, p);
    }
    return providerCache.get(key);
  }
  let serviceList = null;
  function services() {
    if (!serviceList) {
      serviceList = Promise.all(['movie', 'tv'].map((t) => tmdb(`/watch/providers/${t}`, { watch_region: REGION })))
        .then((r) => L.groupProviders(r.flatMap((x) => x.results).map((x) => ({ ...x, display_priority: x.display_priorities?.[REGION] ?? x.display_priority }))));
      serviceList.catch(() => { serviceList = null; });
    }
    return serviceList;
  }

  // ---------- Bausteine ----------
  const logo = (p, extra = '') => h('span', { class: 'svc' + (settings.services.includes(p.name) ? ' mine' : '') + extra },
    p.logo ? h('img', { src: IMG + 'w92' + p.logo, alt: '', loading: 'lazy' }) : null, h('span', {}, p.name));

  function availabilityLine(a) {
    if (!a) return h('div', { class: 'avail none' }, 'Verfügbarkeit nicht abrufbar');
    const own = (p) => (settings.services.includes(p.name) ? 0 : 1);
    if (a.stream.length) {
      const s = [...a.stream].sort((x, y) => own(x) - own(y));
      return h('div', { class: 'avail' }, s.slice(0, 3).map((p) => logo(p)), s.length > 3 && h('span', { class: 'more' }, `+${s.length - 3} weitere`));
    }
    if (a.paid.length) return h('div', { class: 'avail none' }, `Nur leihen oder kaufen: ${a.paid.slice(0, 2).map((p) => p.name).join(', ')}${a.paid.length > 2 ? ` +${a.paid.length - 2}` : ''}`);
    return h('div', { class: 'avail none' }, 'Derzeit bei keinem Dienst');
  }

  const poster = (item, size = 'w342') => item.poster
    ? h('img', { class: 'poster', src: IMG + size + item.poster, alt: '', loading: 'lazy' })
    : h('span', { class: 'poster blank' }, item.title);
  const facts = (item) => [item.type === 'tv' ? 'Serie' : 'Film', item.year, item.votes >= 10 && `★ ${item.rating.toFixed(1).replace('.', ',')}`].filter(Boolean).join(' · ');
  const LABEL = { seen: 'Gesehen', no: 'Kein Interesse' };

  function setMark(item, state) {
    const key = L.keyOf(item), before = marks[key];
    if (state) marks[key] = { state, title: item.title, year: item.year, poster: item.poster, at: Date.now() };
    else delete marks[key];
    if (!save('marks', marks)) { if (before) marks[key] = before; else delete marks[key]; return; }
    dispatchEvent(new CustomEvent('mark', { detail: key }));
    if (state) toast(`„${item.title}“: ${LABEL[state]}`, () => {
      if (before) marks[key] = before; else delete marks[key];
      save('marks', marks);
      dispatchEvent(new CustomEvent('mark', { detail: key }));
    });
  }
  function markButtons(item) {
    const row = h('div', { class: 'marks' });
    const draw = () => row.replaceChildren(...['seen', 'no'].map((s) => {
      const on = marks[L.keyOf(item)]?.state === s;
      return h('button', { 'aria-pressed': String(on), 'aria-label': `${LABEL[s]}: ${item.title}`, onclick: () => setMark(item, on ? null : s) }, LABEL[s]);
    }));
    draw();
    row.redraw = draw;
    return row;
  }
  function card(item, avail) {
    const buttons = markButtons(item);
    const el = h('article', { class: 'card' },
      h('button', { class: 'open', onclick: () => openDetail(item) }, poster(item), h('span', { class: 'title' }, item.title)),
      h('div', { class: 'facts' }, facts(item)), availabilityLine(avail), buttons);
    el.redraw = buttons.redraw;
    return el;
  }

  // Zeigt Titel aus einer (asynchronen) Quelle, bis genug sichtbare beisammen sind.
  // hideMarked: markierte Titel verschwinden; sonst werden sie nur abgedunkelt.
  function results(source, { hideMarked = true, filter = () => 'all', empty = 'Nichts gefunden.', after } = {}) {
    const grid = h('div', { class: 'grid' });
    const status = h('div', { class: 'status', role: 'status' });
    const more = h('button', { class: 'wide', onclick: () => pull() }, 'Mehr anzeigen');
    const box = h('section', { class: 'results' }, grid, status, more);
    const cards = new Map();
    const it = source[Symbol.asyncIterator]();
    const f = filter();
    let done = false, busy = false, skipped = 0;
    const visible = () => [...cards.values()].filter((c) => !c.hidden).length;
    const apply = (key) => {
      const c = cards.get(key);
      if (!c) return;
      c.classList.toggle('marked', !!marks[key]);
      c.hidden = hideMarked && !!marks[key];
      c.redraw();
    };
    const onMark = (e) => {
      if (!box.isConnected) return removeEventListener('mark', onMark);
      apply(e.detail);
      if (hideMarked && visible() < PAGE / 2 && !done) pull();
      else say();
    };
    addEventListener('mark', onMark);
    function say() {
      more.hidden = done || busy;
      if (busy) return;
      status.replaceChildren();
      if (!visible() && done) {
        status.append(h('p', {}, skipped && f !== 'all' ? 'Es gibt Treffer, aber keiner passt zu deinem Dienste-Filter.' : empty));
        if (skipped && f !== 'all') status.append(h('button', { onclick: () => { settings.filter = 'all'; saveSettings(); route(); } }, 'Alle Treffer zeigen'));
      }
    }
    async function pull() {
      if (busy) return;
      busy = true; more.hidden = true;
      status.replaceChildren(h('p', { class: 'loading' }, 'Wird geladen …'));
      let added = 0, looked = 0;
      try {
        while (!done && added < PAGE && looked < 200) {
          const batch = [];
          while (batch.length < PAGE) {
            const n = await it.next();
            if (n.done) { done = true; break; }
            const key = L.keyOf(n.value);
            looked++;
            if (cards.has(key) || batch.some((x) => L.keyOf(x) === key)) continue;
            if (hideMarked && marks[key]) continue;
            batch.push(n.value);
          }
          const av = await Promise.all(batch.map(providersOf));
          if (!box.isConnected) return;
          batch.forEach((item, i) => {
            if (!L.passes(av[i], f, settings.services)) { skipped++; return; }
            const c = card(item, av[i]);
            cards.set(L.keyOf(item), c);
            apply(L.keyOf(item));
            grid.append(c);
            added++;
          });
        }
        busy = false; say();
        if (after) { after(); after = null; }
      } catch (e) {
        busy = false; more.hidden = true;
        if (e instanceof AuthError) return showSetup(e.message);
        // Ein abgebrochener Generator liefert nichts mehr, daher die Ansicht neu laden.
        status.replaceChildren(h('p', {}, `Laden fehlgeschlagen. ${navigator.onLine ? e.message : 'Du bist offline.'}`), h('button', { onclick: route }, 'Erneut versuchen'));
      }
    }
    queueMicrotask(pull);
    return box;
  }

  const seg = (label, options, value, onchange) => h('div', { class: 'seg', role: 'group', 'aria-label': label },
    options.map(([v, t]) => h('button', { 'aria-pressed': String(v === value), onclick: () => onchange(v) }, t)));
  const select = (label, options, value, onchange) => h('label', { class: 'field' }, h('span', {}, label),
    h('select', { onchange: (e) => onchange(e.target.value) }, options.map(([v, t]) => h('option', { value: v, selected: v === value }, t))));

  const currentFilter = () => (settings.filter === 'mine' && !settings.services.length ? 'stream' : settings.filter);
  const filterSelect = (redraw) => select('Verfügbar bei', [
    ['mine', settings.services.length ? 'Meinen Diensten' : 'Meinen Diensten (auswählen …)'],
    ['stream', 'Allen Streamingdiensten'], ['all', 'Egal, auch leihen & kaufen'],
  ], currentFilter(), (v) => {
    settings.filter = v; saveSettings();
    if (v === 'mine' && !settings.services.length) location.hash = '#/einstellungen'; else redraw();
  });

  // ---------- Ansichten ----------
  function viewDiscover() {
    const set = (patch) => { Object.assign(browse, patch); viewDiscover(); };
    const filter = currentFilter();
    async function* source() {
      const list = filter === 'mine' ? await services() : [];
      const providerIds = list.filter((s) => settings.services.includes(s.name)).flatMap((s) => s.ids);
      const { params, not } = L.discoverParams({ ...browse, filter, region: REGION, providerIds, today: new Date().toISOString().slice(0, 10) });
      const type = browse.type;
      for (let page = 1, pages = 1; page <= Math.min(pages, 500); page++) {
        const d = await tmdb(`/discover/${type}`, { ...params, page });
        pages = d.total_pages;
        for (const raw of d.results) {
          const item = L.normalize(raw, type);
          if (!item.genres.some((g) => not.includes(g))) yield item;
        }
      }
    }
    main.replaceChildren(...[
      h('h1', {}, 'Worauf hast du Lust?'),
      h('div', { class: 'moods', role: 'group', 'aria-label': 'Stimmung' }, L.MOODS.map((m) =>
        h('button', { 'aria-pressed': String(browse.mood === m.id), onclick: () => set({ mood: browse.mood === m.id ? '' : m.id, genre: '' }) }, m.name))),
      h('div', { class: 'bar' },
        seg('Art', [['movie', 'Filme'], ['tv', 'Serien']], browse.type, (type) => set({ type, genre: L.GENRES[type][browse.genre] ? browse.genre : '' })),
        select('Genre', [['', 'Alle Genres'], ...Object.entries(L.GENRES[browse.type]).sort((a, b) => a[1].localeCompare(b[1], 'de'))], browse.genre, (genre) => set({ genre, mood: '' })),
        filterSelect(viewDiscover),
        select('Sortierung', [['popular', 'Beliebt'], ['rating', 'Am besten bewertet'], ['recent', 'Neu erschienen (4 Wochen)'], ['new', 'Erscheinungsdatum']], browse.sort, (sort) => set({ sort }))),
      browse.sort === 'recent' && h('p', { class: 'hint' }, browse.type === 'movie'
        ? 'Filme, die in den letzten 4 Wochen in Deutschland digital erschienen sind. Ältere Filme, die ein Dienst neu aufgenommen hat, sind nicht dabei.'
        : 'Serien, die in den letzten 4 Wochen gestartet sind. Neue Staffeln älterer Serien sind nicht dabei.'),
      results(source(), { filter: currentFilter, empty: browse.sort === 'recent' ? 'Nichts Neues aus den letzten 4 Wochen für diese Auswahl.' : 'Keine weiteren Titel für diese Auswahl.' })].filter(Boolean));
  }

  function personCard(p) {
    return h('a', { class: 'person', href: `#/person/${p.id}` },
      p.profile_path ? h('img', { src: IMG + 'w185' + p.profile_path, alt: '', loading: 'lazy' }) : h('span', { class: 'face' }, p.name.slice(0, 1)),
      h('span', {}, p.name));
  }

  function viewSearch(q) {
    if (!q) return viewDiscover();
    const people = [];
    let rank = Infinity, any = 0;
    async function* source() {
      for (let page = 1, pages = 1; page <= pages; page++) {
        const d = await tmdb('/search/multi', { query: q, include_adult: 'false', page });
        pages = d.total_pages;
        for (const raw of d.results) {
          if (raw.media_type === 'person') { if (page === 1) { people.push(raw); rank = Math.min(rank, any); } }
          else { const item = L.normalize(raw); if (item) yield item; }
          any++;
        }
      }
    }
    const peopleBox = h('section', { hidden: true });
    const list = results(source(), {
      hideMarked: false, empty: `Kein Film und keine Serie mit „${q}“ im Titel gefunden.`,
      after: () => {
        if (!people.length) return;
        peopleBox.hidden = false;
        peopleBox.append(h('h2', {}, 'Personen'), h('div', { class: 'people' }, people.slice(0, 8).map(personCard)));
        if (rank > 2) list.after(peopleBox);
      },
    });
    main.replaceChildren(h('h1', {}, `Suche: ${q}`), peopleBox, list);
  }

  async function viewPerson(id, fresh) {
    main.replaceChildren(h('p', { class: 'loading' }, 'Wird geladen …'));
    const p = await tmdb(`/person/${id}`, { append_to_response: 'combined_credits' });
    if (!fresh()) return;
    const titles = L.personTitles(p.combined_credits);
    main.replaceChildren(h('h1', {}, `Mit ${p.name}`), h('div', { class: 'bar' }, filterSelect(route)),
      results((async function* () { yield* titles; })(), { filter: currentFilter, empty: 'Keine (weiteren) Titel gefunden.' }));
  }

  // Schritt 1 von „Ähnlich wie“: den gemeinten Titel auswählen.
  async function viewSimilarPick(q, fresh) {
    if (!q) { main.replaceChildren(h('h1', {}, 'Ähnlich wie …'), h('p', {}, 'Gib oben einen Film oder eine Serie ein, die dir gefällt.')); return; }
    const d = await tmdb('/search/multi', { query: q, include_adult: 'false' });
    if (!fresh()) return;
    const items = d.results.map((r) => L.normalize(r)).filter(Boolean).slice(0, 12);
    main.replaceChildren(h('h1', {}, items.length ? 'Welchen Titel meinst du?' : `Kein Titel zu „${q}“ gefunden.`),
      h('div', { class: 'pick' }, items.map((i) => h('a', { href: `#/aehnlich/${i.type}/${i.id}` }, poster(i, 'w185'), h('span', {}, h('strong', {}, i.title), h('small', {}, facts(i)))))));
  }

  async function viewSimilar(type, id, fresh) {
    main.replaceChildren(h('p', { class: 'loading' }, 'Wird geladen …'));
    const raw = await tmdb(`/${type}/${id}`, { append_to_response: 'keywords,recommendations,similar' });
    const src = L.normalize(raw, type);
    const kw = (raw.keywords?.keywords || raw.keywords?.results || []).slice(0, 12).map((k) => k.id);
    const base = { include_adult: 'false', 'vote_count.gte': '100', sort_by: 'vote_count.desc' };
    const none = { results: [] };
    // Zusatzquellen dürfen ausfallen, die Empfehlungen oben reichen notfalls.
    const soft = (p) => p.catch((e) => { if (e instanceof AuthError) throw e; return none; });
    const [rec2, key1, key2] = await Promise.all([
      soft(tmdb(`/${type}/${id}/recommendations`, { page: 2 })),
      kw.length ? soft(tmdb(`/discover/${type}`, { ...base, with_keywords: kw.join('|'), ...(src.genres.length && { with_genres: src.genres.slice(0, 2).join(',') }) })) : none,
      kw.length > 1 ? soft(tmdb(`/discover/${type}`, { ...base, with_keywords: kw.slice(0, 2).join(',') })) : none,
    ]);
    if (!fresh()) return;
    const norm = (d) => (d?.results || []).map((r) => L.normalize(r, type));
    const ranked = L.rankSimilar(src, [
      { weight: 3, items: [...norm(raw.recommendations), ...norm(rec2)] },
      { weight: 1.5, items: norm(key2) }, { weight: 1, items: norm(key1) }, { weight: 0.5, items: norm(raw.similar) },
    ]);
    main.replaceChildren(h('h1', {}, `Ähnlich wie „${src.title}“`), h('div', { class: 'bar' }, filterSelect(route)),
      results((async function* () { yield* ranked; })(), { filter: currentFilter, empty: 'Keine (weiteren) ähnlichen Titel gefunden.' }));
  }

  let listTab = 'seen';
  function viewList() {
    const all = Object.entries(marks).sort((a, b) => b[1].at - a[1].at);
    const count = (s) => all.filter(([, m]) => m.state === s).length;
    const rows = all.filter(([, m]) => m.state === listTab);
    main.replaceChildren(h('h1', {}, 'Markiert'),
      h('p', {}, 'Diese Titel werden dir nicht mehr vorgeschlagen.'),
      h('div', { class: 'bar' }, seg('Liste', [['seen', `Gesehen (${count('seen')})`], ['no', `Kein Interesse (${count('no')})`]], listTab, (v) => { listTab = v; viewList(); })),
      rows.length ? h('ul', { class: 'list' }, rows.map(([key, m]) => {
        const [type, id] = key.split(':');
        const item = { type, id: Number(id), title: m.title, year: m.year, poster: m.poster, votes: 0, rating: 0, genres: [] };
        return h('li', {}, h('button', { class: 'row', onclick: () => openDetail(item) }, poster(item, 'w92'), h('span', {}, h('strong', {}, m.title), h('small', {}, facts(item)))),
          h('button', { 'aria-label': `Markierung entfernen: ${m.title}`, onclick: () => setMark(item, null) }, 'Entfernen'));
      })) : h('p', { class: 'status' }, 'Noch nichts markiert. Nutze die Knöpfe unter jedem Film.'));
  }

  async function viewSettings(fresh) {
    const box = h('div', { class: 'services' }, h('p', { class: 'loading' }, 'Dienste werden geladen …'));
    const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: async () => {
      try {
        const incoming = L.parseBackup(await file.files[0].text());
        const merged = { ...marks, ...incoming };
        if (save('marks', merged)) { marks = merged; toast(`${Object.keys(incoming).length} Markierungen eingelesen.`); }
      } catch { toast('Diese Datei ist keine gültige Filmfinder-Sicherung.'); }
      file.value = '';
    } });
    main.replaceChildren(h('h1', {}, 'Einstellungen'),
      h('h2', {}, 'Meine Streamingdienste'), h('p', {}, 'Hake an, was du abonniert hast oder kostenlos nutzt.'), box,
      h('h2', {}, 'Markierungen sichern'),
      h('p', {}, 'Deine Markierungen liegen nur in diesem Browser. Mit einer Sicherung nimmst du sie auf ein anderes Gerät mit.'),
      h('div', { class: 'bar' }, h('button', { onclick: exportMarks }, 'Sicherung herunterladen'), h('button', { onclick: () => file.click() }, 'Sicherung einlesen'), file),
      h('h2', {}, 'TMDB-Schlüssel'), h('p', {}, 'Der Schlüssel ist nur in diesem Browser gespeichert.'), h('button', { onclick: () => showSetup() }, 'Schlüssel ändern'));
    const list = await services();
    if (!fresh()) return;
    const filter = h('input', { type: 'search', placeholder: 'Dienst suchen', 'aria-label': 'Dienst suchen', oninput: () => draw() });
    const grid = h('div', { class: 'svcgrid' });
    let open = false;
    function draw() {
      const q = filter.value.toLowerCase();
      const hits = list.filter((s) => s.name.toLowerCase().includes(q));
      const shown = open || q ? hits : hits.filter((s, i) => i < 24 || settings.services.includes(s.name));
      grid.replaceChildren(...shown.map((s) => h('label', { class: 'pickSvc' }, h('input', { type: 'checkbox', checked: settings.services.includes(s.name), onchange: (e) => {
        const had = settings.services.length;
        settings.services = e.target.checked ? [...settings.services, s.name] : settings.services.filter((n) => n !== s.name);
        if (!had) settings.filter = 'mine';
        if (!settings.services.length && settings.filter === 'mine') settings.filter = 'stream';
        saveSettings();
      } }), logo(s))),
      ...(shown.length < hits.length ? [h('button', { onclick: () => { open = true; draw(); } }, `Alle ${hits.length} Dienste zeigen`)] : []));
    }
    draw();
    box.replaceChildren(filter, grid);
  }

  function exportMarks() {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ app: 'filmfinder', marks }, null, 1)], { type: 'application/json' }));
    h('a', { href: url, download: `filmfinder-${new Date().toISOString().slice(0, 10)}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  function showSetup(error) {
    const input = h('input', { id: 'key', type: 'password', required: true, autocomplete: 'off', spellcheck: 'false' });
    const msg = h('p', { class: 'error', role: 'alert' }, error || '');
    const button = h('button', { class: 'primary' }, 'Prüfen und starten');
    main.replaceChildren(h('form', { class: 'setup', onsubmit: async (e) => {
      e.preventDefault();
      const key = input.value.trim();
      button.disabled = true; msg.textContent = '';
      try {
        await tmdb('/configuration', {}, key);
        const first = !settings.key;
        settings.key = key; saveSettings();
        if (first && !settings.services.length && location.hash !== '#/einstellungen') location.hash = '#/einstellungen'; else route();
      } catch (err) {
        msg.textContent = err instanceof AuthError ? 'TMDB kennt diesen Schlüssel nicht. Bitte vollständig kopieren.' : 'TMDB ist gerade nicht erreichbar. Prüfe deine Internetverbindung.';
        button.disabled = false;
      }
    } },
    h('h1', {}, 'Einmal einrichten'),
    h('p', {}, 'Filmfinder holt Filme und die Verfügbarkeiten in Deutschland live von TMDB. Dafür brauchst du einen eigenen, für private Nutzung kostenlosen Schlüssel.'),
    h('ol', {}, h('li', {}, 'Bei ', h('a', { href: 'https://www.themoviedb.org/signup', target: '_blank', rel: 'noopener' }, 'themoviedb.org'), ' ein Konto anlegen.'),
      h('li', {}, 'In den ', h('a', { href: 'https://www.themoviedb.org/settings/api', target: '_blank', rel: 'noopener' }, 'API-Einstellungen'), ' einen Schlüssel für private Nutzung beantragen.'),
      h('li', {}, 'Den „API-Schlüssel“ oder das „API-Lesezugriffs-Token“ hier einfügen.')),
    h('label', { for: 'key' }, 'TMDB-Schlüssel'), input, msg, button));
  }

  // ---------- Details ----------
  let detailRun = 0;
  async function openDetail(item) {
    const run = ++detailRun;
    const close = h('button', { class: 'close', onclick: () => dialog.close() }, 'Schließen');
    dialog.replaceChildren(close, h('p', { class: 'loading' }, 'Wird geladen …'));
    if (!dialog.open) dialog.showModal();
    try {
      const d = await tmdb(`/${item.type}/${item.id}`, { append_to_response: 'credits,watch/providers' });
      if (run !== detailRun || !dialog.open) return;
      const full = L.normalize(d, item.type);
      const a = L.availability(d['watch/providers']?.results?.[REGION]);
      const kinds = { flatrate: 'Im Abo', free: 'Kostenlos', ads: 'Kostenlos mit Werbung', rent: 'Leihen', buy: 'Kaufen' };
      const has = Object.keys(kinds).filter((k) => a.kinds[k].length);
      const length = d.runtime ? `${d.runtime} Min.` : d.number_of_seasons ? `${d.number_of_seasons} ${d.number_of_seasons === 1 ? 'Staffel' : 'Staffeln'}` : '';
      const genres = d.genres.map((g) => g.name).join(', ');
      const buttons = markButtons(full);
      const redraw = () => (buttons.isConnected ? buttons.redraw() : removeEventListener('mark', redraw));
      dialog.replaceChildren(close, h('div', { class: 'detail' }, poster(full), h('div', {},
        h('h2', {}, full.title), h('p', { class: 'facts' }, [facts(full), length, genres].filter(Boolean).join(' · ')),
        h('section', { class: 'where' }, h('h3', {}, 'Wo läuft das in Deutschland?'),
          has.length ? has.map((k) => h('div', { class: 'kind' }, h('span', {}, kinds[k]), h('div', {}, a.kinds[k].map((p) => logo(p))))) : h('p', {}, 'Derzeit bei keinem Dienst verfügbar.'),
          a.link && h('a', { href: a.link, target: '_blank', rel: 'noopener' }, 'Zu den Anbietern')),
        h('p', {}, d.overview || 'Keine deutsche Beschreibung vorhanden.'),
        d.credits?.cast?.length ? h('p', {}, 'Mit ', d.credits.cast.slice(0, 8).flatMap((c, i) => [i ? ', ' : '', h('a', { href: `#/person/${c.id}`, onclick: () => dialog.close() }, c.name)])) : null,
        buttons,
        h('a', { class: 'button', href: `#/aehnlich/${full.type}/${full.id}`, onclick: () => dialog.close() }, full.type === 'tv' ? 'Ähnliche Serien finden' : 'Ähnliche Filme finden'))));
      addEventListener('mark', redraw);
    } catch (e) {
      if (run !== detailRun) return;
      if (e instanceof AuthError) { dialog.close(); return showSetup(e.message); }
      dialog.replaceChildren(close, h('p', {}, `Laden fehlgeschlagen. ${e.message}`), h('button', { onclick: () => openDetail(item) }, 'Erneut versuchen'));
    }
  }
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

  // ---------- Navigation ----------
  let run = 0;
  async function route() {
    const mine = ++run, fresh = () => mine === run;
    const [path, query] = (location.hash.slice(1) || '/').split('?');
    const q = new URLSearchParams(query).get('q') || '';
    const [, view, a, b] = path.split('/');
    if (view === 'suche' || (view === 'aehnlich' && !a)) $('mode').value = view;
    if (document.activeElement !== $('q')) $('q').value = q;
    document.querySelectorAll('nav a').forEach((el) => {
      if (el.getAttribute('href') === '#/' + (view || '')) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current');
    });
    if (!settings.key) return showSetup();
    try {
      if (view === 'suche') viewSearch(q);
      else if (view === 'person' && /^\d+$/.test(a)) await viewPerson(a, fresh);
      else if (view === 'aehnlich' && /^(movie|tv)$/.test(a) && /^\d+$/.test(b)) await viewSimilar(a, b, fresh);
      else if (view === 'aehnlich') await viewSimilarPick(q, fresh);
      else if (view === 'liste') viewList();
      else if (view === 'einstellungen') await viewSettings(fresh);
      else viewDiscover();
    } catch (e) {
      if (!fresh()) return;
      if (e instanceof AuthError) return showSetup(e.message);
      main.replaceChildren(h('p', {}, `Laden fehlgeschlagen. ${navigator.onLine ? e.message : 'Du bist offline.'}`), h('button', { onclick: route }, 'Erneut versuchen'));
    }
  }
  function go(replace) {
    const q = $('q').value.trim();
    const hash = `#/${$('mode').value}${q ? `?q=${encodeURIComponent(q)}` : ''}`;
    if (hash === location.hash) return;
    if (replace) location.replace(hash); else location.hash = hash;
  }
  let typing;
  $('q').addEventListener('input', () => {
    clearTimeout(typing);
    if ($('q').value.trim().length < 2) return;
    typing = setTimeout(() => go(/^#\/(suche|aehnlich\?)/.test(location.hash)), 400);
  });
  $('search').addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(typing); go(); $('q').blur(); });
  $('mode').addEventListener('change', () => { go(); $('q').focus(); });
  addEventListener('hashchange', () => { scrollTo(0, 0); route(); });
  addEventListener('mark', () => { if (location.hash === '#/liste') viewList(); });
  // Zweites Fenster derselben App: Markierungen übernehmen statt überschreiben.
  addEventListener('storage', (e) => { if (e.key === 'ff.marks') marks = load('marks', {}); if (e.key === 'ff.settings') Object.assign(settings, load('settings', {})); });
  navigator.storage?.persist?.();
  route();
})();
