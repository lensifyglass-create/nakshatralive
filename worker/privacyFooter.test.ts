import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import worker from './index';

const origin = 'https://nakshatralive.com';
const env = { ASSETS: { fetch: async () => new Response('APP SHELL') } };

async function get(path: string) {
  const response = await worker.fetch(new Request(`${origin}${path}`), env);
  assert.equal(response.status, 200, path);
  return response.text();
}

test('privacy page is served by the Worker and listed in the sitemap', async () => {
  const html = await get('/privacy-policy');
  assert.match(html, /<title>Privacy Policy - NakshatraLive<\/title>/);
  assert.match(html, /<h1 class="hero">Privacy Policy<\/h1>/);
  for (const text of ['Birth details', 'PDF reports', 'AI guidance', 'Email', 'PayU', 'do not sell', 'info@nakshatralive.com']) {
    assert.ok(html.includes(text), text);
  }
  assert.ok((await get('/sitemap.xml')).includes(`<loc>${origin}/privacy-policy</loc>`));
  const config = JSON.parse(await readFile(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
  assert.ok(config.assets.run_worker_first.includes('/privacy-policy'));
});

test('all sitemap pages and the post utility have contact and share controls', async () => {
  const sitemap = await get('/sitemap.xml');
  const paths = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => new URL(match[1]).pathname);
  for (const path of [...paths, '/aaj-ka-post']) {
    const html = await get(path);
    const footer = html.match(/<footer>([\s\S]*?)<\/footer>/)?.[1];
    assert.ok(footer, path);
    assert.ok(footer.includes('href="mailto:info@nakshatralive.com"'), path);
    assert.ok(footer.includes('href="/privacy-policy"'), path);
    assert.ok(footer.includes(`href="https://wa.me/?text=${encodeURIComponent(origin + path)}"`), path);
    assert.ok(footer.includes('id="footer-copy-link"'), path);
  }
});

test('copy link button copies the page URL and reports failures', async () => {
  const html = await get('/panchang');
  const script = html.match(/<script>(\(function\(\)\{var button=document\.getElementById\('footer-copy-link'\)[\s\S]*?)<\/script>/)?.[1];
  assert.ok(script);
  for (const fail of [false, true]) {
    let click: (() => void) | undefined;
    let copied = '';
    const status = { textContent: '' };
    const button = { addEventListener: (_event: string, handler: () => void) => { click = handler; } };
    runInNewContext(script, {
      document: { getElementById: (id: string) => id === 'footer-copy-link' ? button : status },
      navigator: { clipboard: { writeText: (url: string) => { copied = url; return fail ? Promise.reject(new Error('denied')) : Promise.resolve(); } } },
      location: { pathname: '/panchang' },
      URL,
    });
    assert.ok(click);
    click();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(copied, `${origin}/panchang`);
    assert.equal(status.textContent, fail ? 'Copy failed. Please copy the URL from your browser.' : 'Link copied.');
  }
});
