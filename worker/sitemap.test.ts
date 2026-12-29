import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import worker from './index';

test('sitemap date changes at Kolkata midnight and is not cached', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-29T18:29:59Z') });
  const request = new Request('https://nakshatralive.com/sitemap.xml');
  for (const [time, date] of [
    ['2026-12-29T18:29:59Z', '2026-12-29'],
    ['2026-12-29T18:30:00Z', '2026-12-30'],
  ]) {
    t.mock.timers.setTime(new Date(time).getTime());
    const response = await worker.fetch(request, {});
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    const xml = await response.text();
    const entries = [...xml.matchAll(/<url><loc>([^<]+)<\/loc><lastmod>([^<]+)<\/lastmod><\/url>/g)];
    assert.ok(entries.length > 1);
    assert.ok(entries.every((entry) => entry[2] === date));
    for (const path of ['/aaj-ka-rashifal', '/aaj-ka-rashifal/mesh', '/kal-ka-rashifal', '/kal-ka-rashifal/mesh', '/panchang']) {
      assert.ok(entries.some((entry) => entry[1] === `https://nakshatralive.com${path}`), path);
    }
  }
});

test('worker and static robots contain the sitemap URL', async () => {
  const response = await worker.fetch(new Request('https://nakshatralive.com/robots.txt'), {});
  const staticRobots = await readFile(new URL('../public/robots.txt', import.meta.url), 'utf8');
  for (const robots of [await response.text(), staticRobots]) {
    assert.match(robots, /^Sitemap: https:\/\/nakshatralive\.com\/sitemap\.xml$/m);
  }
});
