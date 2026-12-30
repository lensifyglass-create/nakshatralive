import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import worker from './index';

test('public pages render current Kolkata time and nakshatra without JavaScript', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-29T18:29:59Z') });
  for (const [instant, time, nakshatra] of [
    ['2026-12-29T18:29:59Z', '11:59:59 PM IST', 'उत्तरा फाल्गुनी'],
    ['2026-12-31T12:34:56Z', '6:04:56 PM IST', 'चित्रा'],
  ]) {
    t.mock.timers.setTime(new Date(instant).getTime());
    for (const path of ['/', '/aaj-ka-rashifal', '/panchang', '/27-nakshatra']) {
      const response = await worker.fetch(new Request(`https://nakshatralive.com${path}`), {});
      assert.equal(response.status, 200, path);
      assert.equal(response.headers.get('Cache-Control'), 'no-store', path);
      const html = (await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
      assert.ok(html.includes(`<span id="livetime">${time}</span>`), path);
      assert.ok(html.includes(`<b id="livenak">${nakshatra}</b>`), path);
      assert.match(html, /<b id="livetithi">[^<.]+<\/b>/, path);
      assert.ok(html.includes(`Abhi chandrama <b>${nakshatra}</b> nakshatra me hai`), path);
      if (path === '/' || path === '/panchang') {
        assert.ok(html.includes(`<div class="pk-name">नक्षत्र</div><div class="pk-line"></div><div class="pk-val">${nakshatra}</div>`), path);
      }
    }
  }
});

test('daily horoscope Rahu Kaal matches the sunrise-based panchang', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-30T04:00:00Z') });
  const signs = ['mesh', 'vrishabh', 'mithun', 'kark', 'singh', 'kanya', 'tula', 'vrishchik', 'dhanu', 'makar', 'kumbh', 'meen'];
  for (const instant of ['2026-12-30T04:00:00Z', '2027-06-07T04:00:00Z', '2027-03-13T04:00:00Z']) {
    t.mock.timers.setTime(new Date(instant).getTime());
    const get = async (path: string) => {
      const response = await worker.fetch(new Request(`https://nakshatralive.com${path}`), {});
      assert.equal(response.status, 200, path);
      return response.text();
    };
    const home = await get('/');
    const panchang = await get('/panchang');
    const panchangTime = (html: string) => html.match(/<div class="pk-sname">राहु काल<\/div>[\s\S]*?<div class="pk-stime">([^<]+)<\/div>/)?.[1];
    const expected = panchangTime(home);
    assert.ok(expected, instant);
    assert.equal(panchangTime(panchang), expected, instant);
    for (const [path, count] of [['/aaj-ka-rashifal', 12] as const, ...signs.map((sign) => [`/aaj-ka-rashifal/${sign}`, 1] as const)]) {
      const times = [...(await get(path)).matchAll(/राहु काल ([\d:]+ - [\d:]+) में नया काम न शुरू करें/g)].map((match) => match[1]);
      assert.equal(times.length, count, path);
      assert.ok(times.every((time) => time === expected), `${instant} ${path}: ${times.join(', ')}`);
    }
  }
});
