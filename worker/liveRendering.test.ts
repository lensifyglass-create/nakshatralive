import { strict as assert } from 'node:assert';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import { calculateDailyScores, calculateTaraBala, getAstroLongitudes } from '../src/nakshatraData';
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

test('panchang shows Delhi sunrise and the current tithi end', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-30T04:00:00Z') });
  const get = async (path: string) => {
    const response = await worker.fetch(new Request(`https://nakshatralive.com${path}`), {});
    assert.equal(response.status, 200);
    return response.text();
  };
  const value = (html: string, label: string) =>
    html.match(new RegExp(`<div class="pk-name">${label}</div><div class="pk-line"></div><div class="pk-val">([^<]+)`))?.[1];
  for (const instant of ['2026-12-30T04:00:00Z', '2027-01-02T11:00:00Z', '2027-06-07T04:00:00Z']) {
    t.mock.timers.setTime(new Date(instant).getTime());
    const html = await get('/panchang');
    const sunrise = value(html, 'सूर्योदय \\(दिल्ली\\)');
    assert.ok(sunrise);
    assert.match(sunrise, /^\d{2}:\d{2} IST$/);
    const expectedSunrise = getAstroLongitudes(new Date(instant), 28.61, 77.2, 5.5).sunriseLocal;
    const match = expectedSunrise.match(/^(\d{2}):(\d{2}) (AM|PM)$/);
    assert.ok(match);
    const expectedMinutes = (Number(match[1]) % 12 + (match[3] === 'PM' ? 12 : 0)) * 60 + Number(match[2]);
    const [hour, minute] = sunrise.slice(0, 5).split(':').map(Number);
    assert.ok(Math.abs(hour * 60 + minute - expectedMinutes) <= 3, instant);
    const end = value(html, 'तिथि समाप्ति')?.match(/^(\d{2})\/(\d{2})\/(\d{4}), (\d{2}):(\d{2}) IST$/);
    assert.ok(end, instant);
    const endMs = Date.UTC(Number(end[3]), Number(end[2]) - 1, Number(end[1]), Number(end[4]), Number(end[5])) - 19800000;
    assert.ok(endMs >= new Date(instant).getTime() - 60000 && endMs < new Date(instant).getTime() + 72 * 3600000);
    t.mock.timers.setTime(endMs - 60000);
    assert.equal(value(await get('/panchang'), 'तिथि'), value(html, 'तिथि'));
    t.mock.timers.setTime(endMs + 60000);
    assert.notEqual(value(await get('/panchang'), 'तिथि'), value(html, 'तिथि'));
  }
  const home = await get('/');
  assert.equal(value(home, 'सूर्योदय \\(दिल्ली\\)'), undefined);
  assert.equal(value(home, 'तिथि समाप्ति'), undefined);
});

test('rashi page and live section use the same standardized scores', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-30T04:00:00Z') });
  const signs = ['mesh', 'vrishabh', 'mithun', 'kark', 'singh', 'kanya', 'tula', 'vrishchik', 'dhanu', 'makar', 'kumbh', 'meen'];
  for (const instant of ['2026-12-30T04:00:00Z', '2027-06-07T04:00:00Z']) {
    t.mock.timers.setTime(new Date(instant).getTime());
    const astro = getAstroLongitudes(new Date(instant), 28.61, 77.2, 5.5);
    const list = await (await worker.fetch(new Request('https://nakshatralive.com/aaj-ka-rashifal'), {})).text();
    const listMoney = [...list.matchAll(/💰 पैसा <b>(\d+)%<\/b>/g)].map((match) => Number(match[1]));
    assert.equal(listMoney.length, 12);
    for (const [i, sign] of signs.entries()) {
      const start = Math.floor(i * 30 / (360 / 27));
      const tara = ((astro.moonNakshatraNum - 1 - start + 27) % 27) % 9 + 1;
      const expected = calculateDailyScores(tara, astro).signalScores;
      const html = await (await worker.fetch(new Request(`https://nakshatralive.com/aaj-ka-rashifal/${sign}`), {})).text();
      assert.equal(Number(html.match(/💰 पैसा <b>(\d+)%<\/b>/)?.[1]), expected[0], sign);
      assert.equal(Number(html.match(/💰 <b>पैसा (\d+)%<\/b>/)?.[1]), expected[0], sign);
      assert.equal(listMoney[i], expected[0], sign);
      assert.equal(Number(html.match(/❤ प्रेम <b>(\d+)%<\/b>/)?.[1]), expected[5], sign);
      assert.equal(Number(html.match(/❤️ <b>प्रेम (\d+)%<\/b>/)?.[1]), expected[5], sign);
      assert.equal(Number(html.match(/💼 काम <b>(\d+)%<\/b>/)?.[1]), expected[1], sign);
      assert.equal(Number(html.match(/💼 <b>काम (\d+)%<\/b>/)?.[1]), expected[1], sign);
      assert.equal(Number(html.match(/🌿 <b>सेहत (\d+)%<\/b>/)?.[1]), expected[3], sign);
    }
  }
});

test('personal PDF uses live birth-nakshatra scores', async (t) => {
  const now = new Date('2026-12-30T10:00:00Z');
  t.mock.timers.enable({ apis: ['Date'], now });
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = (async (input: string | URL | Request) => {
    assert.equal(new URL(String(input)).hostname, 'identitytoolkit.googleapis.com');
    return Response.json({ users: [{ localId: 'dummy-uid' }] });
  }) as typeof fetch;
  const entitlement = {
    uid: 'dummy-uid', planId: 'lifetime', txnid: 'dummy-txn',
    amountInr: 299, expiresAt: null, issuedAt: '2026-12-01T00:00:00.000Z',
  };
  const canonical = `entitlement|${entitlement.uid}|${entitlement.planId}|${entitlement.txnid}|${entitlement.amountInr}||${entitlement.issuedAt}`;
  const signature = createHmac('sha256', 'dummy-secret').update(canonical).digest('base64url');
  const report = (reportType: string) => worker.fetch(new Request('https://nakshatralive.com/api/pdf/generate', {
    method: 'POST',
    headers: { authorization: 'Bearer dummy-token', 'content-type': 'application/json' },
    body: JSON.stringify({ entitlement, signature, name: 'Test', dob: '15/08/1990', birthTime: '10:30 AM', birthPlace: 'Delhi', reportType }),
  }), { ENTITLEMENT_HMAC_SECRET: 'dummy-secret' });
  const response = await report('30day');
  assert.equal(response.status, 200);
  const pdf = await response.text();
  const birth = getAstroLongitudes(new Date('1990-08-15T05:00:00Z'), 28.61, 77.2, 5.5);
  const live = getAstroLongitudes(now, 28.61, 77.2, 5.5);
  const scores = calculateDailyScores(calculateTaraBala(live.moonNakshatraNum, birth.moonNakshatraNum), live);
  for (const [label, score] of [['Paisa', scores.signalScores[0]], ['Prem', scores.signalScores[5]], ['Kaam', scores.signalScores[1]], ['Sehat', scores.signalScores[3]]] as const) {
    assert.match(pdf, new RegExp(`\\(${label}\\) Tj[\\s\\S]{0,200}\\(${score}%\\) Tj`));
  }
  const sunrise = getAstroLongitudes(new Date('2026-12-30T01:45:00Z'), 28.61, 77.2, 5.5);
  const forecast = calculateDailyScores(calculateTaraBala(sunrise.moonNakshatraNum, birth.moonNakshatraNum), sunrise);
  const text = [...pdf.matchAll(/\(([^()]*)\) Tj/g)].map((match) => match[1]).join('');
  const firstDay = text.slice(text.indexOf('Din 1 -'), text.indexOf('Din 2 -'));
  assert.ok(firstDay.includes(`Paisa: ${forecast.signalScores[0]}%`));
  assert.ok(firstDay.includes(`Prem: ${forecast.signalScores[5]}%`));
  assert.ok(firstDay.includes(`Kaam: ${forecast.signalScores[1]}%`));
  assert.ok(firstDay.includes(`Sehat: ${forecast.signalScores[3]}%`));
  for (const [type, marker] of [['365day', 'Din 365 -'], ['yearly', 'Ausat Score:']] as const) {
    const response = await report(type);
    assert.equal(response.status, 200, type);
    assert.ok((await response.text()).includes(marker), type);
  }
});
