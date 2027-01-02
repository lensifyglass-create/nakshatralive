import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import worker from './index';

async function getPage(path: string) {
  const response = await worker.fetch(new Request(`https://nakshatralive.com${path}`), {});
  assert.equal(response.status, 200);
  return response.text();
}

function decodeHtml(text: string) {
  return text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}

test('all letter pages have matching visible FAQs, schema, metadata and links', async () => {
  const mainSigns: Record<string, string> = {
    A: 'Mesh-Vrishabh', B: 'Vrishabh-Dhanu-Makar', C: 'Mesh-Mithun-Meen', D: 'Kark-Meen',
    E: 'Vrishabh', F: 'Dhanu', G: 'Makar-Kumbh', H: 'Mithun-Kark', I: 'Vrishabh',
    J: 'Makar', K: 'Mithun', L: 'Mesh', M: 'Singh', N: 'Vrishchik-Kanya-Meen',
    O: 'Vrishabh', P: 'Kanya', R: 'Tula', S: 'Kumbh', T: 'Singh-Tula',
    U: 'Vrishabh', V: 'Vrishabh', Y: 'Vrishchik-Dhanu',
  };
  for (const letter of 'abcdefghijklmnopqrstuvwxyz') {
    const html = await getPage(`/naam-akshar/${letter}`);
    const upper = letter.toUpperCase();
    const unknown = 'qwxz'.includes(letter);
    const titleSuffix = letter === 'b' ? 'Vrishabh, Dhanu ya Makar'
      : unknown ? 'Rashi Kaise Janein' : `${mainSigns[upper]} Rashi`;
    assert.ok(html.includes(`<title>${upper} Naam Walon Ki Kaun Si Rashi Hoti Hai? ${titleSuffix} | NakshatraLive</title>`), letter);
    const description = unknown
      ? `${upper} akshar se shuru hone wale naam ki rashi ka spasht sanket nahi hai. Janma rashi janein aur aaj ka rashifal dekhein.`
      : `${upper} naam walon ki mukhya rashi ${mainSigns[upper]} hai, naam ki dhwani ke hisab se dusri rashi bhi ho sakti hai. Swabhav, prem, career aur aaj ka rashifal dekho.`;
    assert.ok(html.includes(`<meta name="description" content="${description}">`), letter);
    assert.match(html, /href="\/janma-nakshatra"/);
    assert.match(html, /href="\/aaj-ka-rashifal\/[a-z]+"/);
    const otherLetters = new Set([...html.matchAll(/href="\/naam-akshar\/([a-z])"/g)]
      .map((match) => match[1]).filter((other) => other !== letter));
    assert.ok(otherLetters.size >= 4, letter);
    const schemaText = html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)?.[1];
    assert.ok(schemaText, letter);
    const schema = JSON.parse(schemaText);
    assert.equal(schema['@type'], 'FAQPage');
    assert.equal(schema.mainEntity.length, 3);
    const faq = html.match(/<section class="card"><h2>अक्सर पूछे जाने वाले सवाल<\/h2>(.*?)<\/section>/)?.[1];
    assert.ok(faq, letter);
    const visible = [...faq.matchAll(/<h3>(.*?)<\/h3><p>(.*?)<\/p>/g)];
    assert.equal(visible.length, 3);
    for (let i = 0; i < 3; i++) {
      assert.equal(decodeHtml(visible[i][1]), schema.mainEntity[i].name);
      assert.equal(decodeHtml(visible[i][2]), schema.mainEntity[i].acceptedAnswer.text);
    }
    if ('qwxz'.includes(letter)) {
      assert.match(schema.mainEntity[0].acceptedAnswer.text, /स्पष्ट नाम-अक्षर संकेत उपलब्ध नहीं/);
    }
  }
});

test('daily FAQ uses the corresponding rashi page live Tara', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-29T10:00:00Z') });
  const answers: string[] = [];
  for (const time of ['2026-12-29T10:00:00Z', '2027-01-03T10:00:00Z']) {
    t.mock.timers.setTime(new Date(time).getTime());
    const html = await getPage('/naam-akshar/m');
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)![1]);
    const answer: string = schema.mainEntity[2].acceptedAnswer.text;
    answers.push(answer);
    const rashifal = await getPage('/aaj-ka-rashifal/singh');
    const tara = rashifal.match(/<p><b>([^<]+ Tara):<\/b> ([^<]+)<\/p>/);
    assert.ok(tara);
    assert.ok(answer.includes(`${tara[1]} — ${tara[2]}`));
  }
  assert.notEqual(answers[0], answers[1]);
});
