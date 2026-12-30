import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import worker from './index';

const origin = 'https://nakshatralive.com';
const env = { ASSETS: { fetch: async () => new Response('APP SHELL') } };
const signs: Record<string, string> = {
  mesh: 'मेष', vrishabh: 'वृषभ', mithun: 'मिथुन', kark: 'कर्क',
  singh: 'सिंह', kanya: 'कन्या', tula: 'तुला', vrishchik: 'वृश्चिक',
  dhanu: 'धनु', makar: 'मकर', kumbh: 'कुंभ', meen: 'मीन',
};
const general: Record<string, string> = {
  'aaj-ka-rashifal': 'राशिफल', 'kal-ka-rashifal': 'राशिफल',
  'saptahik-rashifal': 'राशिफल', 'masik-rashifal': 'राशिफल',
  '2027-rashifal': '2027', '27-nakshatra': 'नक्षत्र',
  'janma-nakshatra': 'जन्म नक्षत्र', 'nakshatra-vaani': 'नक्षत्र वाणी',
  panchang: 'पंचांग', about: 'हमारे बारे में', 'naam-akshar': 'नाम', 'privacy-policy': 'Privacy Policy',
};

function expectedHeading(path: string) {
  if (path === '/en') return 'NakshatraLive - Daily Vedic Horoscope, Kundli &amp; Nakshatra Decode';
  if (path === '/en/daily-horoscope') return "Today's Daily Horoscope";
  const [parent, child] = path.slice(1).split('/');
  if (!parent) return 'NakshatraLive';
  if (parent === 'naam-akshar' && child) return child[0].toUpperCase() + child.slice(1);
  if (/^[jbfm]-naam-walo-ki-rashi$/.test(parent)) return parent[0].toUpperCase();
  if (parent === '27-nakshatra' && child) {
    const slugs = ['ashwini','bharani','krittika','rohini','mrigashira','ardra','punarvasu','pushya','ashlesha','magha','purva-phalguni','uttara-phalguni','hasta','chitra','swati','vishakha','anuradha','jyeshtha','mula','purva-ashadha','uttara-ashadha','shravana','dhanishta','shatabhisha','purva-bhadrapada','uttara-bhadrapada','revati'];
    const names = ['अश्विनी','भरणी','कृत्तिका','रोहिणी','मृगशिरा','आर्द्रा','पुनर्वसु','पुष्य','आश्लेषा','मघा','पूर्वा फाल्गुनी','उत्तरा फाल्गुनी','हस्त','चित्रा','स्वाति','विशाखा','अनुराधा','ज्येष्ठा','मूल','पूर्वाषाढ़ा','उत्तराषाढ़ा','श्रवण','धनिष्ठा','शतभिषा','पूर्वा भाद्रपद','उत्तरा भाद्रपद','रेवती'];
    const index = slugs.indexOf(child);
    assert.notEqual(index, -1, path);
    return names[index];
  }
  if (child && signs[child]) return signs[child];
  assert.ok(general[parent], path);
  return general[parent];
}

test('every sitemap URL serves its own public page, even with auth and app query', async () => {
  const sitemap = await (await worker.fetch(new Request(`${origin}/sitemap.xml`), env)).text();
  const urls = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);
  assert.ok(urls.length > 100);
  const home = await (await worker.fetch(new Request(origin), env)).text();
  const homeTitle = home.match(/<title>(.*?)<\/title>/s)?.[1];
  const homeHeading = home.match(/<h1(?:\s[^>]*)?>(.*?)<\/h1>/s)?.[1]?.replace(/<[^>]*>/g, '');
  for (const address of urls) {
    const url = new URL(address);
    for (const appQuery of url.pathname === '/' ? [false] : [false, true]) {
      if (appQuery) url.searchParams.set('app', '1');
      const response = await worker.fetch(new Request(url, { headers: { Cookie: 'session=logged-in' } }), env);
      assert.equal(response.status, 200, url.href);
      const html = await response.text();
      const title = html.match(/<title>(.*?)<\/title>/s)?.[1];
      const heading = html.match(/<h1(?:\s[^>]*)?>(.*?)<\/h1>/s)?.[1]?.replace(/<[^>]*>/g, '');
      assert.ok(title, url.href);
      assert.ok(heading?.includes(expectedHeading(url.pathname)), `${url.href}: ${heading}`);
      assert.ok(html.includes(`<link rel="canonical" href="${origin}${url.pathname}">`), url.href);
      if (url.pathname.startsWith('/en')) {
        assert.ok(html.includes('<a class="btn" href="/?app=1">Open Kundli App</a>'), url.href);
        assert.doesNotMatch(html, /[\u0900-\u097f]/, url.href);
      } else {
        assert.ok(html.includes('<a class="btn" href="/?app=1">Mera Decode Kholo</a>'), url.href);
      }
      if (url.pathname !== '/') {
        assert.notEqual(title, homeTitle, url.href);
        assert.notEqual(heading, homeHeading, url.href);
      }
    }
  }
});

test('only the root app entry bypasses public rendering; invalid SEO routes are 404', async () => {
  assert.equal(await (await worker.fetch(new Request(`${origin}/?app=1`), env)).text(), 'APP SHELL');
  assert.notEqual(await (await worker.fetch(new Request(`${origin}/?app=0`), env)).text(), 'APP SHELL');
  for (const path of ['/naam-akshar/not-a-syllable', '/27-nakshatra/invalid', '/aaj-ka-rashifal/invalid', '/panchang/invalid']) {
    const response = await worker.fetch(new Request(`${origin}${path}?app=1`), env);
    assert.equal(response.status, 404, path);
  }
});

test('required internal links between rashifal and nakshatra pages', async () => {
  const get = async (path: string) => (await worker.fetch(new Request(`${origin}${path}`), env)).text();
  const assertLinks = async (from: string, targets: string[]) => {
    const html = await get(from);
    for (const target of targets) assert.ok(html.includes(`href="${target}"`), `${from} -> ${target}`);
  };
  const periods = ['aaj-ka', 'kal-ka', 'saptahik', 'masik', '2027'].map((p) => `/${p}-rashifal`);
  const slugs = Object.keys(signs);
  for (const from of ['/', '/aaj-ka-rashifal']) {
    await assertLinks(from, ['/2027-rashifal', ...slugs.map((s) => `/2027-rashifal/${s}`)]);
  }
  for (const hub of periods) {
    await assertLinks(hub, slugs.map((s) => `${hub}/${s}`));
    for (const slug of slugs) {
      await assertLinks(`${hub}/${slug}`, [hub, ...periods.filter((p) => p !== hub).map((p) => `${p}/${slug}`)]);
    }
  }
});
