// Reine Logik ohne DOM und Netzwerk. Läuft im Browser und in den Node-Tests.
(function (root) {
  'use strict';

  const GENRES = {
    movie: { 28: 'Action', 12: 'Abenteuer', 16: 'Animation', 35: 'Komödie', 80: 'Krimi', 99: 'Dokumentation', 18: 'Drama', 10751: 'Familie', 14: 'Fantasy', 36: 'Historie', 27: 'Horror', 10402: 'Musik', 9648: 'Mystery', 10749: 'Romanze', 878: 'Science-Fiction', 53: 'Thriller', 10752: 'Krieg', 37: 'Western' },
    tv: { 10759: 'Action & Abenteuer', 16: 'Animation', 35: 'Komödie', 80: 'Krimi', 99: 'Dokumentation', 18: 'Drama', 10751: 'Familie', 10762: 'Kinder', 9648: 'Mystery', 10764: 'Reality', 10765: 'Sci-Fi & Fantasy', 10768: 'Krieg & Politik', 37: 'Western' },
  };

  // genres: Komma = alle nötig, | = eines genügt. not: ausgeschlossene Genres. min: Mindestbewertung.
  const MOODS = [
    { id: 'lachen', name: 'Zum Lachen', movie: { genres: '35', not: [27, 53, 10752, 18] }, tv: { genres: '35', not: [18, 80] } },
    { id: 'herz', name: 'Fürs Herz', movie: { genres: '10749', not: [27, 53, 80, 28] }, tv: { genres: '18,35', not: [80, 10765, 10759] } },
    { id: 'weinen', name: 'Zum Weinen', movie: { genres: '18', not: [35, 28, 53, 80, 27, 878], min: 7.4 }, tv: { genres: '18', not: [35, 80, 10759, 10765, 9648], min: 7.8 } },
    { id: 'spannung', name: 'Nervenkitzel', movie: { genres: '53', not: [27, 35, 16] }, tv: { genres: '80|9648', not: [35, 16] } },
    { id: 'gruseln', name: 'Zum Gruseln', movie: { genres: '27', not: [35, 10751] }, tv: { genres: '9648,10765', not: [35, 10751, 16] } },
    { id: 'adrenalin', name: 'Adrenalin', movie: { genres: '28', not: [10751, 16] }, tv: { genres: '10759', not: [16, 10765] } },
    { id: 'fern', name: 'In andere Welten', movie: { genres: '12,14', not: [27] }, tv: { genres: '10765,10759', not: [16] } },
    { id: 'gruebeln', name: 'Zum Grübeln', movie: { genres: '878|9648', not: [28, 10751, 35, 16], min: 7 }, tv: { genres: '10765|9648', not: [10759, 35, 16], min: 7.8 } },
    { id: 'familie', name: 'Mit Kindern', movie: { genres: '10751', not: [27, 53, 18] }, tv: { genres: '10751|10762', not: [18, 80] } },
    { id: 'echt', name: 'Wahre Geschichten', movie: { genres: '99|36', not: [14, 878] }, tv: { genres: '99', not: [] } },
  ];

  // „Netflix“ und „Netflix Standard with Ads“ sind für die Auswahl derselbe Dienst.
  const family = (name) => name.replace(/\s+((standard|basic)\s+)?with ads$/i, '').trim();

  function groupProviders(list) {
    const map = new Map();
    for (const p of [...list].sort((a, b) => (a.display_priority ?? 999) - (b.display_priority ?? 999))) {
      const name = family(p.provider_name);
      if (!map.has(name)) map.set(name, { name, logo: p.logo_path, ids: [] });
      const g = map.get(name);
      if (!g.ids.includes(p.provider_id)) g.ids.push(p.provider_id);
    }
    return [...map.values()];
  }

  // Antwort von /watch/providers für ein Land in eine einheitliche Form bringen.
  function availability(country) {
    const c = country || {};
    const kinds = {};
    for (const k of ['flatrate', 'free', 'ads', 'rent', 'buy']) kinds[k] = groupProviders(c[k] || []);
    return {
      link: c.link || null,
      kinds,
      stream: groupProviders([...(c.flatrate || []), ...(c.free || []), ...(c.ads || [])]),
      paid: groupProviders([...(c.rent || []), ...(c.buy || [])]),
    };
  }

  // avail === null heißt: Abruf fehlgeschlagen. Dann lieber zeigen als verschweigen.
  function passes(avail, filter, mine) {
    if (filter === 'all' || !avail) return true;
    if (filter === 'mine') return avail.stream.some((p) => mine.includes(p.name));
    return avail.stream.length > 0;
  }

  const keyOf = (item) => `${item.type}:${item.id}`;

  function normalize(raw, type) {
    const t = type || raw.media_type;
    if (t !== 'movie' && t !== 'tv') return null;
    return {
      id: raw.id, type: t,
      title: raw.title || raw.name || raw.original_title || raw.original_name || 'Ohne Titel',
      year: (raw.release_date || raw.first_air_date || '').slice(0, 4),
      poster: raw.poster_path || null,
      rating: raw.vote_average || 0,
      votes: raw.vote_count || 0,
      genres: raw.genre_ids || (raw.genres || []).map((g) => g.id),
      lang: raw.original_language || '',
    };
  }

  // Mehrere Kandidatenlisten zu einer Rangfolge der Ähnlichkeit zusammenführen.
  // lists: [{ weight, items }], items jeweils in der Reihenfolge der Quelle.
  function rankSimilar(source, lists) {
    const pool = new Map();
    const want = new Set(source.genres);
    for (const { weight, items } of lists) {
      items.forEach((item, i) => {
        const key = keyOf(item);
        if (key === keyOf(source)) return;
        if (!pool.has(key)) pool.set(key, { item, score: 0 });
        pool.get(key).score += weight * (1 - (i / items.length) * 0.6);
      });
    }
    for (const e of pool.values()) {
      const common = e.item.genres.filter((g) => want.has(g)).length;
      const union = new Set([...want, ...e.item.genres]).size;
      e.score += union ? 2 * (common / union) : 0;
      if (e.item.lang === source.lang) e.score += 0.3;
      if (e.item.votes < 50) e.score -= 1.5;
    }
    return [...pool.values()].sort((a, b) => b.score - a.score).map((e) => e.item);
  }

  function personTitles(credits) {
    const seen = new Map();
    const cast = (credits.cast || []).filter((c) => !/^(self|himself|herself|themselves)\b/i.test(c.character || ''));
    const crew = (credits.crew || []).filter((c) => ['Director', 'Creator'].includes(c.job));
    for (const c of [...cast, ...crew]) {
      const item = normalize(c);
      if (!item || item.genres.some((g) => g === 10767 || g === 10763)) continue; // Talkshows, Nachrichten
      if (!seen.has(keyOf(item))) seen.set(keyOf(item), item);
    }
    return [...seen.values()].sort((a, b) => b.votes - a.votes);
  }

  function discoverParams({ type, mood, genre, sort, filter, region, providerIds, today }) {
    const m = mood && MOODS.find((x) => x.id === mood);
    const rule = m ? m[type] : null;
    const date = type === 'movie' ? 'primary_release_date' : 'first_air_date';
    const p = { include_adult: 'false', 'vote_count.gte': '50', sort_by: 'popularity.desc' };
    if (rule) {
      p.with_genres = rule.genres;
      if (rule.not.length) p.without_genres = rule.not.join(',');
      if (rule.min) { p['vote_average.gte'] = String(rule.min); p['vote_count.gte'] = '200'; }
    } else if (genre) p.with_genres = String(genre);
    if (sort === 'rating') { p.sort_by = 'vote_average.desc'; p['vote_count.gte'] = '300'; }
    if (sort === 'new') { p.sort_by = `${date}.desc`; p[`${date}.lte`] = today; p['vote_count.gte'] = '10'; }
    if (sort === 'recent') {
      // TMDB kennt kein Datum „bei Dienst X hinzugefügt“, nur das Erscheinungsdatum.
      // Filme: digitale Veröffentlichung (Typ 4) im Land. Serien: erste Ausstrahlung.
      const from = new Date(Date.parse(today) - 28 * 864e5).toISOString().slice(0, 10);
      const field = type === 'movie' ? 'release_date' : 'first_air_date';
      p[`${field}.gte`] = from;
      p[`${field}.lte`] = today;
      if (type === 'movie') { p.region = region; p.with_release_type = '4'; }
      // Neues hat noch kaum Bewertungen, Mindestwerte würden fast alles aussortieren.
      delete p['vote_count.gte'];
      delete p['vote_average.gte'];
    }
    if (filter !== 'all') {
      p.watch_region = region;
      p.with_watch_monetization_types = 'flatrate|free|ads';
      if (filter === 'mine' && providerIds.length) p.with_watch_providers = providerIds.join('|');
    }
    return { params: p, not: rule ? rule.not : [] };
  }

  function parseBackup(text) {
    const data = JSON.parse(text);
    if (!data || data.app !== 'filmfinder' || typeof data.marks !== 'object' || !data.marks) throw new Error('Keine Filmfinder-Sicherung');
    const marks = {};
    for (const [k, v] of Object.entries(data.marks)) {
      if (!/^(movie|tv):\d+$/.test(k) || !v || !['seen', 'no'].includes(v.state)) continue;
      marks[k] = {
        state: v.state, title: String(v.title || 'Ohne Titel'), year: String(v.year || ''),
        poster: typeof v.poster === 'string' && /^\/[\w.-]+$/.test(v.poster) ? v.poster : null,
        at: Number(v.at) || 0,
      };
    }
    return marks;
  }

  const api = { GENRES, MOODS, family, groupProviders, availability, passes, keyOf, normalize, rankSimilar, personTitles, discoverParams, parseBackup };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Logic = api;
})(typeof window !== 'undefined' ? window : globalThis);
