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

test('copy link uses share, clipboard and textarea fallbacks', async () => {
  const html = await get('/panchang');
  const script = html.match(/<script>(\(function\(\)\{\s*var button=document\.getElementById\('footer-copy-link'\)[\s\S]*?)<\/script>/)?.[1];
  assert.ok(script);
  for (const scenario of ['share', 'share-cancel', 'clipboard', 'share-fails', 'textarea', 'clipboard-fails', 'failure']) {
    let click: (() => Promise<void>) | undefined;
    const calls: string[] = [];
    let timeout: (() => void) | undefined;
    let delay = 0;
    let removed = false;
    const status = { textContent: '' };
    const button = {
      addEventListener: (_event: string, handler: () => Promise<void>) => { click = handler; },
      focus: () => {},
    };
    const textarea = {
      value: '', readOnly: false, style: { cssText: '' },
      focus: () => {}, select: () => {}, setSelectionRange: () => {}, remove: () => { removed = true; },
    };
    const navigator: {
      share?: (data: { url: string }) => Promise<void>;
      clipboard?: { writeText: (url: string) => Promise<void> };
    } = {};
    if (['share', 'share-cancel', 'share-fails'].includes(scenario)) {
      navigator.share = async ({ url }) => {
        calls.push(`share:${url}`);
        if (scenario === 'share-cancel') throw Object.assign(new Error('cancelled'), { name: 'AbortError' });
        if (scenario === 'share-fails') throw new Error('share failed');
      };
    }
    if (['share', 'clipboard', 'share-fails', 'clipboard-fails'].includes(scenario)) {
      navigator.clipboard = { writeText: async (url) => {
        calls.push(`clipboard:${url}`);
        if (scenario === 'clipboard-fails') throw new Error('clipboard denied');
      } };
    }
    runInNewContext(script, {
      document: {
        getElementById: (id: string) => id === 'footer-copy-link' ? button : status,
        createElement: () => textarea,
        body: { appendChild: () => {} },
        execCommand: () => { calls.push(`textarea:${textarea.value}`); return scenario !== 'failure'; },
      },
      navigator,
      location: { pathname: '/panchang' },
      clearTimeout: () => {},
      setTimeout: (callback: () => void, ms: number) => { timeout = callback; delay = ms; },
      URL,
    });
    assert.ok(click);
    await click();
    const url = `${origin}/panchang`;
    const expected: Record<string, string[]> = {
      share: [`share:${url}`], 'share-cancel': [`share:${url}`],
      clipboard: [`clipboard:${url}`], 'share-fails': [`share:${url}`, `clipboard:${url}`],
      textarea: [`textarea:${url}`], 'clipboard-fails': [`clipboard:${url}`, `textarea:${url}`],
      failure: [`textarea:${url}`],
    };
    assert.deepEqual(calls, expected[scenario], scenario);
    if (['textarea', 'clipboard-fails', 'failure'].includes(scenario)) assert.ok(removed, scenario);
    if (scenario === 'share-cancel') {
      assert.equal(status.textContent, '');
    } else if (scenario === 'failure') {
      assert.equal(status.textContent, 'Link copy nahi hua. Browser se link copy karein.');
    } else {
      assert.equal(status.textContent, 'Link copy ho gaya ✅');
      assert.equal(delay, 2000);
      assert.ok(timeout);
      timeout();
      assert.equal(status.textContent, '');
    }
  }
});
