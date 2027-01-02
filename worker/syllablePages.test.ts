import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import worker from './index';
import { NAKSHATRAS, TARA_TABLE, calculateDailyScores, calculateTaraBala, getAstroLongitudes } from '../src/nakshatraData';

const expected: Record<string, [string, number, string][]> = {
  ra: [['Chitra', 3, 'Tula']], ri: [['Chitra', 4, 'Tula']],
  ma: [['Magha', 1, 'Singh']], mi: [['Magha', 2, 'Singh']],
  sa: [['Shatabhisha', 2, 'Kumbh']], si: [['Shatabhisha', 3, 'Kumbh']],
  ka: [['Mrigashira', 3, 'Mithun']], ki: [['Mrigashira', 4, 'Mithun']],
  pa: [['Uttara Phalguni', 3, 'Kanya']], pi: [['Uttara Phalguni', 4, 'Kanya']],
  na: [['Hasta', 3, 'Kanya'], ['Anuradha', 1, 'Vrishchik'], ['Uttara Bhadrapada', 4, 'Meen']],
  ni: [['Anuradha', 2, 'Vrishchik']],
  ta: [['Purva Phalguni', 2, 'Singh'], ['Swati', 4, 'Tula']],
  ti: [['Purva Phalguni', 3, 'Singh'], ['Vishakha', 1, 'Tula']],
  va: [['Rohini', 2, 'Vrishabh']], vi: [['Rohini', 3, 'Vrishabh']],
  da: [['Pushya', 4, 'Kark'], ['Purva Bhadrapada', 3, 'Kumbh']],
  di: [['Ashlesha', 1, 'Kark'], ['Purva Bhadrapada', 4, 'Meen']],
  bha: [['Mula', 3, 'Dhanu']], bhi: [['Mula', 4, 'Dhanu']],
  ga: [['Dhanishtha', 1, 'Makar']], gi: [['Dhanishtha', 2, 'Makar']],
  cha: [['Revati', 3, 'Meen']], chi: [['Revati', 4, 'Meen']],
  ja: [['Uttara Ashadha', 3, 'Makar']], ji: [['Uttara Ashadha', 4, 'Makar']],
};

test('syllable pages show every matching mapping, live score, links and matching FAQ schema', async (t) => {
  const now = new Date('2026-12-29T10:00:00Z');
  t.mock.timers.enable({ apis: ['Date'], now });
  const astro = getAstroLongitudes(now, 28.61, 77.2, 5.5);
  const moon = NAKSHATRAS[astro.moonNakshatraNum - 1];
  for (const [syllable, mappings] of Object.entries(expected)) {
    const response = await worker.fetch(new Request(`https://nakshatralive.com/naam-akshar/${syllable}`), {});
    assert.equal(response.status, 200);
    const html = await response.text();
    const label = syllable[0].toUpperCase() + syllable.slice(1);
    const signs = [...new Set(mappings.map((mapping) => mapping[2]))].join('-');
    assert.ok(html.includes(`<title>${label} Naam Walon Ki Kaun Si Rashi Hoti Hai? ${signs} Rashi | NakshatraLive</title>`));
    assert.ok(html.includes(`आज चंद्रमा ${moon.name} नक्षत्र में हैं।`));
    for (const [nak, pada, sign] of mappings) {
      assert.ok(html.includes(`${sign} rashi, ${nak} nakshatra, pada ${pada}`), syllable);
      assert.ok(html.includes(`href="/aaj-ka-rashifal/${sign.toLowerCase()}"`), syllable);
      const natal = NAKSHATRAS.find((item) => item.name === nak);
      assert.ok(natal);
      const tara = calculateTaraBala(astro.moonNakshatraNum, natal.id);
      const score = calculateDailyScores(tara, astro).goldEnergyPct;
      assert.ok(html.includes(`${nak} pada ${pada} (${sign}): ${TARA_TABLE[tara].name}, Gold Energy ${score}%`), syllable);
    }
    assert.ok(html.includes('href="/janma-nakshatra"'));
    assert.ok(html.includes(`href="/naam-akshar/${syllable[0]}"`));
    const related = html.match(/<h2>दूसरे अक्षर वाले लोग<\/h2><div class="grid">(.*?)<\/div>/)?.[1];
    assert.ok(related);
    const links = [...related.matchAll(/href="\/naam-akshar\/([a-z]+)"/g)].map((match) => match[1]);
    assert.equal(new Set(links).size, 4);
    assert.ok(links.every((link) => link !== syllable && link in expected));
    const faq = html.match(/<section class="card"><h2>अक्सर पूछे जाने वाले सवाल<\/h2>(.*?)<\/section>/)?.[1];
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)![1]);
    assert.ok(faq);
    const visible = [...faq.matchAll(/<h3>(.*?)<\/h3><p>(.*?)<\/p>/g)];
    assert.equal(visible.length, 3);
    assert.equal(schema.mainEntity.length, 3);
    for (let i = 0; i < 3; i++) {
      assert.equal(visible[i][1], schema.mainEntity[i].name);
      assert.equal(visible[i][2].replace(/&amp;/g, '&').replace(/&lt;/g, '<'), schema.mainEntity[i].acceptedAnswer.text);
    }
  }
});

test('sitemap contains each requested syllable with the Kolkata date', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-29T18:30:00Z') });
  const response = await worker.fetch(new Request('https://nakshatralive.com/sitemap.xml'), {});
  const xml = await response.text();
  for (const syllable of Object.keys(expected)) {
    assert.ok(xml.includes(`<loc>https://nakshatralive.com/naam-akshar/${syllable}</loc><lastmod>2026-12-30</lastmod>`));
  }
});
