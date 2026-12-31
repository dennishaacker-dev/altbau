const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logic.js');
const P = (id, name, prio = id) => ({ provider_id: id, provider_name: name, logo_path: `/${id}.jpg`, display_priority: prio });

test('Werbe-Tarife zählen zum selben Dienst, Amazon-Channels nicht', () => {
  const g = L.groupProviders([P(8, 'Netflix'), P(1796, 'Netflix Standard with Ads'), P(9, 'Amazon Prime Video'), P(2100, 'Amazon Prime Video with Ads'), P(77, 'MUBI Amazon Channel')]);
  assert.deepEqual(g.map((x) => [x.name, x.ids]), [['Netflix', [8, 1796]], ['Amazon Prime Video', [9, 2100]], ['MUBI Amazon Channel', [77]]].sort((a, b) => a[1][0] - b[1][0]));
});
test('Leihen zählt nicht als Streaming', () => {
  const a = L.availability({ rent: [P(10, 'Amazon Video')] });
  assert.equal(L.passes(a, 'stream', []), false);
  assert.equal(L.passes(a, 'mine', ['Amazon Video']), false);
  assert.equal(L.passes(a, 'all', []), true);
  assert.equal(L.passes(null, 'mine', []), true);
  assert.equal(L.passes(L.availability({ free: [P(1, 'ARD')] }), 'mine', ['ARD']), true);
  assert.equal(L.passes(L.availability(undefined), 'stream', []), false);
});
test('Ähnlichkeit: Quelle fehlt, mehrfach genannte und genregleiche Titel zuerst', () => {
  const m = (id, genres) => ({ type: 'movie', id, genres, lang: 'en', votes: 500 });
  const src = m(1, [878, 28]);
  const r = L.rankSimilar(src, [{ weight: 3, items: [src, m(2, [35]), m(3, [878, 28])] }, { weight: 1, items: [m(3, [878, 28])] }]);
  assert.deepEqual(r.map((x) => x.id), [3, 2]);
});
test('Person: Talkshows und Selbstauftritte raus, Doppelte einmal', () => {
  const c = (id, x) => ({ id, media_type: 'movie', title: 'T' + id, vote_count: id, genre_ids: [], ...x });
  const r = L.personTitles({ cast: [c(1), c(5), c(9, { character: 'Self - Guest' }), c(8, { media_type: 'tv', genre_ids: [10767] })], crew: [c(5, { job: 'Director' }), c(7, { job: 'Producer' })] });
  assert.deepEqual(r.map((x) => x.id), [5, 1]);
});
test('Stimmungen verwenden nur Genres, die es für die Art gibt', () => {
  for (const m of L.MOODS) for (const t of ['movie', 'tv']) for (const g of m[t].genres.split(/[,|]/)) assert.ok(L.GENRES[t][g], `${m.id} ${t} ${g}`);
});
test('Discover-Parameter', () => {
  const { params } = L.discoverParams({ type: 'tv', mood: '', genre: '35', sort: 'new', filter: 'mine', region: 'DE', providerIds: [8, 337], today: '2026-01-01' });
  assert.equal(params.with_watch_providers, '8|337');
  assert.equal(params['first_air_date.lte'], '2026-01-01');
  assert.equal(params.with_genres, '35');
});
test('Neu erschienen: genau 4 Wochen, digital in Deutschland, ohne Mindestbewertung', () => {
  const o = { mood: 'weinen', genre: '', sort: 'recent', filter: 'stream', region: 'DE', providerIds: [], today: '2027-01-10' };
  const m = L.discoverParams({ ...o, type: 'movie' }).params;
  assert.equal(m['release_date.gte'], '2026-12-13');
  assert.equal(m['release_date.lte'], '2027-01-10');
  assert.equal(m.region, 'DE');
  assert.equal(m.with_release_type, '4');
  assert.equal(m.with_genres, '18');
  assert.ok(!('vote_count.gte' in m) && !('vote_average.gte' in m));
  const t = L.discoverParams({ ...o, type: 'tv' }).params;
  assert.equal(t['first_air_date.gte'], '2026-12-13');
  assert.ok(!('with_release_type' in t));
});
test('Sicherung wird geprüft', () => {
  assert.throws(() => L.parseBackup('{"x":1}'));
  const r = L.parseBackup(JSON.stringify({ app: 'filmfinder', marks: { 'movie:1': { state: 'seen', title: 'A', poster: '//evil/x' }, bad: { state: 'seen' }, 'tv:2': { state: 'x' } } }));
  assert.deepEqual(Object.keys(r), ['movie:1']);
  assert.equal(r['movie:1'].poster, null);
});
