// Bedient die App in Chromium gegen eine nachgebaute TMDB-API. Braucht Playwright.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

const NETFLIX = { provider_id: 8, provider_name: 'Netflix', logo_path: '/n.png', display_priority: 1 };
const NETADS = { provider_id: 1796, provider_name: 'Netflix Standard with Ads', logo_path: '/n.png', display_priority: 9 };
const DISNEY = { provider_id: 337, provider_name: 'Disney Plus', logo_path: '/d.png', display_priority: 2 };
const APPLE = { provider_id: 2, provider_name: 'Apple TV Store', logo_path: '/a.png', display_priority: 3 };
const HULU = { provider_id: 15, provider_name: 'Hulu', logo_path: '/h.png', display_priority: 0 };
const film = (id, x = {}) => ({ id, media_type: 'movie', title: `Testfilm ${id}`, release_date: '2020-01-01', poster_path: `/p${id}.jpg`, vote_average: 7.5, vote_count: 1000 - id, genre_ids: [35], original_language: 'de', ...x });
// gerade IDs: Netflix, durch 3 teilbar: Disney, sonst nur Leihe
const offers = (id) => ({ link: 'https://www.themoviedb.org/x', ...(id % 2 === 0 ? { flatrate: [NETFLIX, NETADS] } : id % 3 === 0 ? { flatrate: [DISNEY] } : { rent: [APPLE] }) });
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => film(a + i));

function answer(url) {
  const p = url.pathname.replace('/3', '');
  let m;
  if (url.searchParams.get('api_key') !== 'gut') return [401, {}];
  if (p === '/configuration') return [200, {}];
  if ((m = p.match(/^\/(movie|tv)\/(\d+)\/watch\/providers$/))) return [200, { results: { DE: offers(+m[2]), US: { flatrate: [HULU] } } }];
  if (p.startsWith('/watch/providers/')) return [200, { results: [NETFLIX, NETADS, DISNEY, APPLE] }];
  if (p.startsWith('/discover/')) {
    if (url.searchParams.get('with_keywords')) return [200, { total_pages: 1, results: [film(201)] }];
    const page = +url.searchParams.get('page');
    const all = page === 1 ? range(1, 20) : range(21, 40);
    const only = url.searchParams.get('with_watch_providers');
    return [200, { total_pages: 2, results: only ? all.filter((f) => f.id % 2 === 0) : all }];
  }
  if (p === '/search/multi') return [200, { total_pages: 1, results: [{ id: 77, media_type: 'person', name: 'Erika Beispiel', profile_path: null }, film(1, { title: '<img src=x onerror=alert(1)>' }), film(2)] }];
  if (p === '/person/77') return [200, { name: 'Erika Beispiel', combined_credits: { cast: range(1, 6), crew: [] } }];
  if (/recommendations$/.test(p)) return [200, { results: [] }];
  if ((m = p.match(/^\/movie\/(\d+)$/))) return [200, { ...film(+m[1]), genre_ids: undefined, genres: [{ id: 35, name: 'Komödie' }], runtime: 100, overview: 'Handlung', credits: { cast: [{ id: 77, name: 'Erika Beispiel' }] }, keywords: { keywords: [{ id: 5 }] }, recommendations: { results: range(100, 110) }, similar: { results: [] }, 'watch/providers': { results: { DE: offers(+m[1]) } } }];
  return [404, {}];
}

test('Filmfinder im Browser', async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [], calls = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://api.themoviedb.org/**', (r) => {
    const u = new URL(r.request().url()); calls.push(u);
    const [status, body] = answer(u);
    return r.fulfill({ status, json: body, headers: { 'access-control-allow-origin': '*' } });
  });
  await page.route('https://image.tmdb.org/**', (r) => {
    const n = [...r.request().url()].reduce((a, c) => a + c.charCodeAt(0) * 7, 0) % 360;
    return r.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><rect width="200" height="300" fill="hsl(${n} 40% 40%)"/></svg>` });
  });
  const shot = (name) => process.env.SHOTS && page.screenshot({ path: path.join(process.env.SHOTS, name + '.png') });
  const cards = page.locator('.card:visible');
  const search = async (mode, q) => { await page.selectOption('#mode', mode); await page.fill('#q', q); await page.press('#q', 'Enter'); };
  await page.goto('file://' + path.resolve(__dirname, '../index.html'));

  await t.test('Einrichtung lehnt falschen Schlüssel ab', async () => {
    await page.fill('#key', 'falsch'); await page.click('.primary');
    await page.getByText('TMDB kennt diesen Schlüssel nicht').waitFor();
    await shot('setup');
    await page.fill('#key', 'gut'); await page.click('.primary');
    await page.getByLabel('Netflix').check();
    assert.equal(await page.locator('.pickSvc').count(), 3);
    await shot('einstellungen');
  });
  await t.test('Entdecken zeigt nur eigene Dienste', async () => {
    await page.click('nav a[href="#/"]');
    await cards.nth(19).waitFor();
    assert.equal(calls.filter((u) => u.pathname.includes('/discover/')).at(-1).searchParams.get('with_watch_providers'), '8|1796');
    assert.equal(await cards.first().locator('.svc').allInnerTexts().then((x) => x.join()), 'Netflix');
    await shot('entdecken');
  });
  await t.test('Stimmung setzt Genres', async () => {
    await page.getByRole('button', { name: 'Fürs Herz' }).click();
    await cards.first().waitFor();
    assert.equal(calls.filter((u) => u.pathname.includes('/discover/')).at(-1).searchParams.get('with_genres'), '10749');
    await page.getByRole('button', { name: 'Fürs Herz' }).click();
    await cards.nth(19).waitFor();
  });
  await t.test('Neu erschienen fragt den Zeitraum ab und erklärt ihn', async () => {
    assert.equal(await page.locator('.hint').count(), 0);
    await page.getByLabel('Sortierung').selectOption('recent');
    await page.getByText('in Deutschland digital erschienen').waitFor();
    await cards.nth(19).waitFor();
    const u = calls.filter((x) => x.pathname.includes('/discover/')).at(-1).searchParams;
    assert.equal(u.get('with_release_type'), '4');
    assert.equal(u.get('with_watch_providers'), '8|1796');
    await shot('neu');
    await page.getByLabel('Sortierung').selectOption('popular');
    await cards.nth(19).waitFor();
  });
  await t.test('Markieren blendet aus, auch nach Neuladen, und lässt sich zurücknehmen', async () => {
    await page.getByRole('button', { name: 'Gesehen: Testfilm 2', exact: true }).click();
    await page.getByRole('button', { name: 'Kein Interesse: Testfilm 4', exact: true }).click();
    assert.equal(await page.locator('.card:visible .title', { hasText: /^Testfilm (2|4)$/ }).count(), 0);
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    assert.equal(await page.locator('.card:visible .title', { hasText: /^Testfilm 4$/ }).count(), 1);
    await page.reload(); await cards.nth(18).waitFor();
    assert.equal(await page.locator('.title', { hasText: /^Testfilm 2$/ }).count(), 0);
  });
  await t.test('Suche zeigt Personen und alle Treffer, HTML bleibt Text', async () => {
    await search('suche', 'test');
    await cards.nth(1).waitFor();
    assert.equal(await page.locator('.person').innerText().then((s) => s.includes('Erika Beispiel')), true);
    assert.equal(await cards.first().locator('.title').innerText(), '<img src=x onerror=alert(1)>');
    assert.equal(await page.getByText('Hulu').count(), 0);
    assert.match(await cards.first().innerText(), /Nur leihen oder kaufen: Apple TV Store/);
    assert.equal(await page.locator('.card.marked').count(), 1);
    await shot('suche');
  });
  await t.test('Person: Titel nach Diensten gefiltert, dann alle', async () => {
    await page.click('.person');
    await cards.nth(1).waitFor();
    assert.equal(await cards.count(), 2); // 4 und 6; 2 ist gesehen
    await page.getByLabel('Verfügbar bei').selectOption('all');
    await cards.nth(4).waitFor();
    assert.equal(await cards.count(), 5);
  });
  await t.test('Ähnlich wie: Auswahl, dann Liste', async () => {
    await search('aehnlich', 'test');
    await page.locator('.pick a').first().click();
    await cards.nth(11).waitFor();
    assert.match(await page.locator('h1').innerText(), /Ähnlich wie „Testfilm 1“/);
    assert.equal(await cards.count(), 12);
  });
  await t.test('Details zeigen Anbieter nach Art', async () => {
    await cards.first().locator('.open').click();
    await page.locator('.where').waitFor();
    assert.match(await page.locator('.where').innerText(), /Im Abo\s+Netflix/);
    await shot('details');
    await page.click('.close');
  });
  await t.test('Markiert-Liste und Handy-Breite', async () => {
    await page.click('nav a[href="#/liste"]');
    await page.locator('.list li').first().waitFor();
    assert.equal(await page.locator('.list li').count(), 1);
    await page.getByRole('button', { name: 'Markierung entfernen: Testfilm 2' }).click();
    assert.equal(await page.locator('.list li').count(), 0);
    await page.setViewportSize({ width: 375, height: 800 });
    for (const hash of ['#/liste', '#/einstellungen', '#/']) {
      await page.goto(page.url().split('#')[0] + hash); await page.waitForTimeout(300);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), hash);
    }
    await cards.first().waitFor(); await shot('handy');
  });
  assert.equal(await page.getByText('Hulu').count(), 0);
  for (const u of calls) if (u.searchParams.has('watch_region')) assert.equal(u.searchParams.get('watch_region'), 'DE');
  assert.deepEqual(errors, []);
});
