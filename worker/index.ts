import { CITIES, formatCityFullLabel, type CityOption } from '../src/cities';
import { NAKSHATRAS, TARA_TABLE, calculateDailyScores, calculateTaraBala, getAstroLongitudes } from '../src/nakshatraData';

const GEMINI_API_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent';
const BUSY = 'गुरु जी अभी व्यस्त हैं, थोड़ी देर बाद पूछें';
const SITE = 'https://nakshatralive.com';

const PLANS: Record<string, { amount: number; durationDays: number | null }> = {
  monthly: { amount: 29, durationDays: 30 },
  yearly: { amount: 99, durationDays: 365 },
  lifetime: { amount: 299, durationDays: null },
};

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(value: string): Uint8Array {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
}

async function hmacHex(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return base64UrlEncode(new Uint8Array(signature));
}

async function safeEqual(a: string, b: string): Promise<boolean> {
  if (!a || !b || a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

const FIREBASE_PROJECT_ID = 'stone-flight-zlhpf';

/** Verifies the ID token's signature and claims against Google's public keys; needs no API key. */
async function verifyIdTokenSignature(idToken: string): Promise<{ uid: string } | null> {
  try {
    const [head, payload, signature] = idToken.split('.');
    const decode = (part: string) => JSON.parse(new TextDecoder().decode(base64UrlDecode(part)));
    const header = decode(head);
    const claims = decode(payload);
    const nowSec = Date.now() / 1000;
    if (
      header.alg !== 'RS256' ||
      claims.aud !== FIREBASE_PROJECT_ID ||
      claims.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` ||
      !(claims.exp > nowSec) ||
      !(claims.iat <= nowSec + 60) ||
      typeof claims.sub !== 'string' ||
      !claims.sub
    ) {
      return null;
    }
    const keys: any = await (
      await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
    ).json();
    const jwk = keys.keys.find((key: any) => key.kid === header.kid);
    if (!jwk) return null;
    const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
    const key = await crypto.subtle.importKey('jwk', jwk, algorithm, false, ['verify']);
    const valid = await crypto.subtle.verify(
      algorithm,
      key,
      new Uint8Array(base64UrlDecode(signature)),
      new TextEncoder().encode(`${head}.${payload}`)
    );
    return valid ? { uid: claims.sub } : null;
  } catch {
    return null;
  }
}

async function verifyFirebaseIdToken(request: Request, env: any): Promise<{ uid: string } | null> {
  const authorization = request.headers.get('authorization') || '';
  if (!authorization.startsWith('Bearer ')) return null;
  const idToken = authorization.slice('Bearer '.length).trim();
  if (!idToken) return null;

  const apiKey =
    String(env.FIREBASE_API_KEY || '').trim() ||
    'AIzaSyCrJ2kzZ0iKgQJIeL-UVceP40xTBsl1JeY';
  const lookup = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  ).catch(() => null);
  if (!lookup?.ok) {
    const failure: any = await lookup?.json().catch(() => null);
    const reason = String(failure?.error?.message || lookup?.status || 'network error');
    console.warn('Firebase token lookup failed:', reason.replace(/AIza[\w-]+/g, '<key>').slice(0, 160));
    if (/^(USER_DISABLED|USER_NOT_FOUND|TOKEN_EXPIRED)/.test(reason)) return null;
    return verifyIdTokenSignature(idToken);
  }
  const data: any = await lookup.json();
  const uid = String(data.users?.[0]?.localId || '').trim();
  return uid ? { uid } : null;
}

async function signCheckoutState(
  secret: string,
  uid: string,
  planId: string,
  txnid: string,
  amount: number,
  expiresAt: number
): Promise<string> {
  const canonical = `checkout|${uid}|${planId}|${txnid}|${amount}|${expiresAt}`;
  return hmacHex(secret, canonical);
}

async function createCheckoutToken(
  secret: string,
  state: { uid: string; planId: string; txnid: string; amountInr: number; expiresAt: number }
): Promise<string> {
  const encoded = base64UrlEncode(new TextEncoder().encode(JSON.stringify(state)));
  const signature = await signCheckoutState(
    secret,
    state.uid,
    state.planId,
    state.txnid,
    state.amountInr,
    state.expiresAt
  );
  return `${encoded}.${signature}`;
}

async function verifyCheckoutToken(
  secret: string,
  token: string
): Promise<
  | { ok: true; state: { uid: string; planId: string; txnid: string; amountInr: number; expiresAt: number } }
  | { ok: false }
> {
  const [encoded, suppliedSignature, extra] = token.split('.');
  if (!encoded || !suppliedSignature || extra !== undefined) return { ok: false };
  try {
    const state = JSON.parse(new TextDecoder().decode(base64UrlDecode(encoded))) as {
      uid?: unknown;
      planId?: unknown;
      txnid?: unknown;
      amountInr?: unknown;
      expiresAt?: unknown;
    };
    if (
      typeof state.uid !== 'string' ||
      typeof state.planId !== 'string' ||
      typeof state.txnid !== 'string' ||
      typeof state.amountInr !== 'number' ||
      typeof state.expiresAt !== 'number'
    ) {
      return { ok: false };
    }
    const expectedSignature = await signCheckoutState(
      secret,
      state.uid,
      state.planId,
      state.txnid,
      state.amountInr,
      state.expiresAt
    );
    if (!(await safeEqual(expectedSignature, suppliedSignature))) return { ok: false };
    if (Date.now() >= state.expiresAt) return { ok: false };
    return {
      ok: true,
      state: {
        uid: state.uid,
        planId: state.planId,
        txnid: state.txnid,
        amountInr: state.amountInr,
        expiresAt: state.expiresAt,
      },
    };
  } catch {
    return { ok: false };
  }
}

async function signEntitlement(
  secret: string,
  uid: string,
  planId: string,
  txnid: string,
  amount: number,
  entitlementExpiresAt: string | null,
  issuedAt: string
): Promise<string> {
  const canonical = `entitlement|${uid}|${planId}|${txnid}|${amount}|${entitlementExpiresAt || ''}|${issuedAt}`;
  return hmacHex(secret, canonical);
}

function base64Hex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function verifySignedEntitlement(
  secret: string,
  uid: string,
  entitlement: any,
  signature: string
): Promise<
  | { ok: true; entitlement: { uid: string; planId: string; txnid: string; amountInr: number; expiresAt: string | null; issuedAt: string } }
  | { ok: false; errorCode: string; status: number }
> {
  if (!entitlement || typeof entitlement !== 'object') {
    return { ok: false, errorCode: 'ENTITLEMENT_INVALID', status: 401 };
  }
  const entitlementUid = String(entitlement.uid || '');
  const planId = String(entitlement.planId || '');
  const txnid = String(entitlement.txnid || '');
  const amount = Number(entitlement.amountInr);
  const expiresAt = entitlement.expiresAt ? String(entitlement.expiresAt) : null;
  const issuedAt = String(entitlement.issuedAt || '');
  const issuedAtMs = Date.parse(issuedAt);
  const expectedExpiryMs =
    PLANS[planId]?.durationDays === null
      ? null
      : Number.isFinite(issuedAtMs)
        ? issuedAtMs + (PLANS[planId]?.durationDays || 0) * 86400000
        : NaN;
  if (
    entitlementUid !== uid ||
    !PLANS[planId] ||
    !txnid ||
    amount !== PLANS[planId].amount ||
    !Number.isFinite(issuedAtMs) ||
    (PLANS[planId].durationDays === null
      ? expiresAt !== null
      : !expiresAt || Date.parse(expiresAt) !== expectedExpiryMs)
  ) {
    return { ok: false, errorCode: 'ENTITLEMENT_INVALID', status: 401 };
  }
  if (expiresAt && Date.now() >= Date.parse(expiresAt)) {
    return { ok: false, errorCode: 'PLAN_EXPIRED', status: 402 };
  }
  const expected = await signEntitlement(
    secret,
    entitlementUid,
    planId,
    txnid,
    amount,
    expiresAt,
    issuedAt
  );
  if (!(await safeEqual(expected, signature))) {
    return { ok: false, errorCode: 'ENTITLEMENT_SIGNATURE_INVALID', status: 401 };
  }
  return {
    ok: true,
    entitlement: { uid: entitlementUid, planId, txnid, amountInr: amount, expiresAt, issuedAt },
  };
}

async function verifyPayuCallback(
  env: any,
  body: Record<string, unknown>
): Promise<
  | {
      ok: true;
      entitlement: {
        uid: string;
        planId: string;
        txnid: string;
        amountInr: number;
        expiresAt: string | null;
        issuedAt: string;
      };
      signature: string;
    }
  | { ok: false; errorCode: string }
> {
  const secret = String(env.ENTITLEMENT_HMAC_SECRET || '').trim();
  const planId = String(body.planId || body.plan || '');
  const uid = String(body.uid || '');
  const txnid = String(body.txnid || '');
  const amountText = String(body.amount || '');
  const orderToken = String(body.orderToken || '');
  const status = String(body.status || '');
  const hash = String(body.hash || '');
  const key = String(body.key || '');
  const email = String(body.email || '');
  const firstname = String(body.firstname || '');
  const productinfo = String(body.productinfo || '');
  const plan = PLANS[planId];
  const payuKey = String(env.PAYU_KEY || env.PAYU_MERCHANT_KEY || '').trim();
  const payuSalt = String(env.PAYU_SALT || env.PAYU_MERCHANT_SALT || '').trim();

  if (!secret) return { ok: false, errorCode: 'ENTITLEMENT_SECRET_MISSING' };
  if (
    !plan ||
    !uid ||
    !txnid ||
    status.toLowerCase() !== 'success' ||
    amountText !== plan.amount.toFixed(2) ||
    !orderToken ||
    !payuKey ||
    key !== payuKey ||
    !payuSalt
  ) {
    return { ok: false, errorCode: 'PAYU_CALLBACK_MISMATCH' };
  }

  const checkout = await verifyCheckoutToken(secret, orderToken);
  if (!checkout.ok) return { ok: false, errorCode: 'CHECKOUT_STATE_INVALID_OR_EXPIRED' };
  if (
    checkout.state.uid !== uid ||
    checkout.state.planId !== planId ||
    checkout.state.txnid !== txnid ||
    checkout.state.amountInr !== plan.amount
  ) {
    return { ok: false, errorCode: 'CHECKOUT_STATE_MISMATCH' };
  }

  const reversePayload =
    `${payuSalt}|${status}||||||||${orderToken}|${uid}|${planId}|${email}|${firstname}|${productinfo}|${amountText}|${txnid}|${key}`;
  const reverseDigest = await crypto.subtle.digest(
    'SHA-512',
    new TextEncoder().encode(reversePayload)
  );
  const expectedHash = base64Hex(new Uint8Array(reverseDigest));
  if (!(await safeEqual(expectedHash, hash.toLowerCase()))) {
    return { ok: false, errorCode: 'PAYU_HASH_MISMATCH' };
  }

  const issuedAtMs = Date.now();
  const issuedAt = new Date(issuedAtMs).toISOString();
  const expiresAt = plan.durationDays
    ? new Date(issuedAtMs + plan.durationDays * 86400000).toISOString()
    : null;
  const signature = await signEntitlement(
    secret,
    uid,
    planId,
    txnid,
    plan.amount,
    expiresAt,
    issuedAt
  );
  return {
    ok: true,
    entitlement: { uid, planId, txnid, amountInr: plan.amount, expiresAt, issuedAt },
    signature,
  };
}

async function verifyHistoricalPayuTransaction(
  env: any,
  txnid: string
): Promise<
  | { ok: true; amount: number; purchasedAtMs: number }
  | { ok: false; errorCode: 'HISTORICAL_VERIFICATION_FAILED' | 'HISTORICAL_VERIFICATION_NOT_CONFIGURED' }
> {
  const clientId = String(env.PAYU_CLIENT_ID || '').trim();
  const clientSecret = String(env.PAYU_CLIENT_SECRET || '').trim();
  if (!clientId || !clientSecret) {
    return { ok: false, errorCode: 'HISTORICAL_VERIFICATION_NOT_CONFIGURED' };
  }

  const envName = String(env.PAYU_ENV || 'PROD').trim().toUpperCase();
  const prod = envName === 'PROD' || envName === 'LIVE';
  const tokenUrl = prod
    ? 'https://accounts.payu.in/oauth/token'
    : 'https://uat-accounts.payu.in/oauth/token';
  const verifyUrl = prod
    ? 'https://api.payu.in/partner/payment-link/verifyPayment'
    : 'https://test-partnerapilayer.payu.in/apilayer/partner/payment-link/verifyPayment';

  try {
    const tokenResponse = await fetch(tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: clientId,
        client_secret: clientSecret,
      }).toString(),
    });
    if (!tokenResponse.ok) {
      return { ok: false, errorCode: 'HISTORICAL_VERIFICATION_FAILED' };
    }
    const tokenData: any = await tokenResponse.json();
    const accessToken = String(tokenData.access_token || '');
    if (!accessToken) return { ok: false, errorCode: 'HISTORICAL_VERIFICATION_FAILED' };

    const verifyResponse = await fetch(verifyUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ invoiceNumber: txnid }),
    });
    if (!verifyResponse.ok) {
      return { ok: false, errorCode: 'HISTORICAL_VERIFICATION_FAILED' };
    }
    const data: any = await verifyResponse.json();
    const rawAmount =
      data?.amount ??
      data?.amt ??
      data?.totalAmount ??
      data?.subAmount ??
      data?.transaction_details?.[txnid]?.amount ??
      data?.transaction_details?.[Object.keys(data.transaction_details || {})[0]]?.amount;
    const rawStatus =
      data?.status ??
      data?.txnStatus ??
      data?.transactionStatus ??
      data?.paymentStatus ??
      data?.transaction_details?.[txnid]?.status ??
      data?.transaction_details?.[Object.keys(data.transaction_details || {})[0]]?.status;
    const rawDate =
      data?.addedon ??
      data?.createdAt ??
      data?.transactionDate ??
      data?.transaction_details?.[txnid]?.addedon ??
      data?.transaction_details?.[Object.keys(data.transaction_details || {})[0]]?.addedon;

    const status = String(rawStatus || '').trim().toLowerCase();
    const amount = Number(rawAmount);
    if (!['success', 'paid', 'captured'].includes(status) || amount !== 29) {
      return { ok: false, errorCode: 'HISTORICAL_VERIFICATION_FAILED' };
    }

    let purchasedAtMs = Date.parse(String(rawDate || ''));
    if (Number.isNaN(purchasedAtMs) && /^\d{10,13}$/.test(String(rawDate || ''))) {
      const numeric = Number(rawDate);
      purchasedAtMs = numeric < 100000000000 ? numeric * 1000 : numeric;
    }
    if (Number.isNaN(purchasedAtMs)) {
      return { ok: false, errorCode: 'HISTORICAL_VERIFICATION_FAILED' };
    }
    return { ok: true, amount, purchasedAtMs };
  } catch {
    return { ok: false, errorCode: 'HISTORICAL_VERIFICATION_FAILED' };
  }
}

function generateSimplePdf(title: string, lines: string[]): Uint8Array {
  const encoder = new TextEncoder();
  const clean = (v: string) => v.replace(/[^\x20-\x7E]/g, '').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  // Maximum Times-Roman and Times-Bold glyph widths, in thousandths of an em.
  const widths = [
    250,333,555,500,500,1000,833,278,333,333,500,570,250,333,250,278,
    500,500,500,500,500,500,500,500,500,500,333,333,570,570,570,500,
    930,722,667,722,722,667,611,778,778,389,500,778,667,944,722,778,
    611,778,722,556,667,722,722,1000,722,722,667,333,278,333,581,500,
    333,500,556,444,556,444,333,500,556,278,333,556,278,833,556,500,
    556,556,444,389,333,556,500,722,500,500,444,480,220,480,541,
  ];
  const textWidth = (value: string, size: number) =>
    [...value].reduce((sum, char) => sum + (widths[char.charCodeAt(0) - 32] || 0), 0) * size / 1000;
  const wrap = (v: string, size: number, maxWidth = 459): string[] => {
    const out: string[] = [];
    let cur = '';
    for (const word of v.split(/\s+/).filter(Boolean)) {
      if (cur && textWidth(cur + ' ' + word, size) <= maxWidth) {
        cur += ' ' + word;
        continue;
      }
      if (cur) out.push(cur);
      cur = '';
      for (const char of word) {
        if (cur && textWidth(cur + char, size) > maxWidth) {
          out.push(cur);
          cur = '';
        }
        cur += char;
      }
    }
    if (cur) out.push(cur);
    return out.length ? out : [''];
  };
  const reportName = (lines.find((line) => line.startsWith('Name: '))?.slice(6) || '').trim().replace(/\s+/g, ' ');
  const wrapMatter = (v: string, size: number, preserveName = false): string[] => {
    let value = v.trim().replace(/\s+/g, ' ');
    const protectedNames = [...NAKSHATRA.map((nakshatra) => nakshatra[1]), ...(preserveName && reportName ? [reportName] : [])];
    const protectedRanges: Array<[number, number]> = [];
    for (const name of protectedNames) {
      let start = 0;
      while ((start = value.indexOf(name, start)) !== -1) {
        const end = start + name.length;
        if (!/[A-Za-z0-9]/.test(value[start - 1] || '') && !/[A-Za-z0-9]/.test(value[end] || '')) {
          protectedRanges.push([start, end]);
        }
        start = end;
      }
    }
    const capitalizeAt = (index: number) => {
      if (!/[a-z]/.test(value[index] || '') || protectedRanges.some(([start, end]) => index >= start && index < end)) return false;
      value = value.slice(0, index) + value[index].toUpperCase() + value.slice(index + 1);
      return true;
    };
    capitalizeAt(0);
    for (const match of value.matchAll(/[.!?]\s+[a-z]/g)) capitalizeAt(match.index! + match[0].length - 1);
    while (true) {
      const rows = wrap(value, size);
      let cursor = 0, changed = false;
      for (const row of rows) {
        const index = value.indexOf(row, cursor);
        if (index >= 0) {
          changed = capitalizeAt(index) || changed;
          cursor = index + row.length;
        }
      }
      if (!changed) return rows;
    }
  };
  type ReportSection = { title: string; lines: string[] };
  const sections: ReportSection[] = [];
  let preamble: string[] = [];
  let current: ReportSection | undefined;
  for (const line of lines) {
    if (line.startsWith('COVER::')) continue;
    if (line.startsWith('==') && line.endsWith('==')) {
      if (current) sections.push(current);
      current = { title: line.replace(/=/g, '').trim(), lines: [] };
    } else if (current) current.lines.push(line);
    else preamble.push(line);
  }
  if (current) sections.push(current);
  const section = (part: string) => sections.find((item) => item.title.includes(part))?.lines || [];
  const page = (pageTitle: string, blocks: string[][], badge = '') =>
    ['PAGE::' + pageTitle + '::' + badge, ...blocks.flatMap((block) => [...block, ''])];
  const splitBlocks = (sectionLines: string[]) => {
    const blocks: string[][] = [];
    let block: string[] = [];
    for (const line of sectionLines) {
      if (!line.trim()) {
        if (block.length) blocks.push(block);
        block = [];
      } else block.push(line);
    }
    if (block.length) blocks.push(block);
    return blocks;
  };
  const pages: string[][] = [['COVER::' + (lines.find((line) => line.startsWith('COVER::')) || '').slice(7)]];
  const ordinaryPages = [
    ['AAPKI JAANKARI', 'AAPKI JAANKARI'],
    ['PRAMUKH BINDU', 'PRAMUKH BINDU'],
    ['MULANK', 'MULANK'],
    ['BHAGYANK', 'BHAGYANK'],
    ['NAMANK', 'NAMANK'],
    ['AAPKA JANMA NAKSHATRA', 'AAPKA JANMA NAKSHATRA'],
    ['AAJ KA LIVE HAAL', 'AAJ KA LIVE HAAL'],
    ['SHUBH STHAN', 'SHUBH STHAN'],
    ['SWASTHYA', 'SWASTHYA'],
    ['SHUBH SAMAY', 'SHUBH SAMAY'],
    ['CAREER CHUNAV', 'CAREER CHUNAV'],
    ['VRAT EVAM UPAY', 'VRAT EVAM UPAY'],
  ];
  for (const [pageTitle, sectionTitle] of ordinaryPages) {
    const body = section(sectionTitle);
    const blocks = splitBlocks(body);
    let badge = '';
    if (pageTitle === 'MULANK') badge = body.join(' ').match(/Mulank:\s*(\d+)/i)?.[1] || '';
    if (pageTitle === 'BHAGYANK') badge = body.join(' ').match(/Bhagyank:\s*(\d+)/i)?.[1] || '';
    if (pageTitle === 'NAMANK') badge = body.join(' ').match(/Namank:\s*(\d+)/i)?.[1] || '';
    if (pageTitle === 'AAJ KA LIVE HAAL') badge = body.join(' ').match(/Score:\s*\d+%/i)?.[0].replace(/Score:\s*/i, '') || '';
    pages.push(page(pageTitle, blocks, badge));
  }
  const forecast = section('AANE WALE');
  const days: string[][] = [];
  let day: string[] = [];
  for (const line of forecast) {
    if (/^Din \d+ -/.test(line)) {
      if (day.length) days.push(day);
      day = [line];
    } else if (day.length && line.trim()) day.push(line.trim());
  }
  if (day.length) days.push(day);
  for (let i = 0; i < days.length; i += 2) {
    const blocks = i === 0 ? [...splitBlocks(forecast.filter((line) => !/^Din \d+ -/.test(line) && !line.startsWith('   '))), ...days.slice(i, i + 2)] : days.slice(i, i + 2);
    pages.push(page('AANE WALE DIN ' + (i + 1) + '-' + Math.min(i + 2, days.length), blocks));
  }
  for (const month of sections.filter((item) => item.title.startsWith('MAHINA '))) {
    pages.push(page(month.title, splitBlocks(month.lines)));
  }
  const taraLines = section('9 TARA');
  const taraIntro = taraLines.filter((line) => !/^\d+\. .* Tara/.test(line));
  const taraBlocks: string[][] = [];
  let taraBlock: string[] = [];
  for (const line of taraLines) {
    if (/^\d+\. .* Tara/.test(line)) {
      if (taraBlock.length) taraBlocks.push(taraBlock);
      taraBlock = [line];
    } else if (taraBlock.length && line.trim()) taraBlock.push(line.trim());
  }
  if (taraBlock.length) taraBlocks.push(taraBlock);
  pages.push(page('9 TARA', [...splitBlocks(taraIntro), ...taraBlocks]));
  const nakshatraLines = section('SABHI 27 NAKSHATRA');
  const nakshatraIntro: string[] = [];
  const nakshatraBlocks: string[][] = [];
  let nakshatraBlock: string[] | undefined;
  for (const line of nakshatraLines) {
    if (/^\d+\. .* \| Swami:/.test(line)) {
      nakshatraBlock = [line];
      nakshatraBlocks.push(nakshatraBlock);
    } else if (nakshatraBlock) {
      if (line.trim()) nakshatraBlock.push(line);
    } else {
      nakshatraIntro.push(line);
    }
  }
  for (let i = 0; i < nakshatraBlocks.length; i += 3) {
    pages.push(page('SABHI 27 NAKSHATRA ' + (i + 1) + '-' + Math.min(i + 3, nakshatraBlocks.length), [
      ...(i === 0 ? splitBlocks(nakshatraIntro) : []),
      ...nakshatraBlocks.slice(i, i + 3),
    ]));
  }
  pages.push(page('AAKHRI BAAT', splitBlocks(section('AAKHRI BAAT'))));
  if (!pages.length) pages.push([]);
  let pdf = '%PDF-1.4\n';
  let pdfLength = encoder.encode(pdf).length;
  const offsets: number[] = [0];
  const add = (id: number, body: string) => {
    offsets[id] = pdfLength;
    const object = id + ' 0 obj\n' + body + '\nendobj\n';
    pdfLength += encoder.encode(object).length;
    pdf += object;
  };
  const kids = pages.map((_, i) => (5 + i * 2) + ' 0 R').join(' ');
  add(1, '<< /Type /Catalog /Pages 2 0 R >>');
  add(2, '<< /Type /Pages /Kids [' + kids + '] /Count ' + pages.length + ' >>');
  add(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman >>');
  add(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold >>');
  const text = (x: number, y: number, font: string, size: number, color: string, v: string) =>
    'BT\n' + color + ' rg\n/' + font + ' ' + size + ' Tf\n1 0 0 1 ' + x.toFixed(1) + ' ' + y.toFixed(1) + ' Tm\n(' + clean(v) + ') Tj\nET\n';
  const GOLD = '0.65 0.45 0.15';
  const BRIGHT = '0.45 0.25 0.08';
  const CREAM = '0.20 0.15 0.10';
  const scoreColor = (score: number) => score >= 75 ? '0.15 0.45 0.20' : score >= 55 ? '0.85 0.45 0.05' : '0.75 0.15 0.10';
  const COVER85="s4IA0!\"_al8O`[\\!<<*#!!*'\"s6Tf>:hXchDf]T1E$-qh0E=(!8PK<jz!,*>R-id^G6;9j%@5'Ah@5Kkr1,(C90JYF?3A<-@0OZh!2)$^<0JPOr1,(C90JR!H2D?g=0JY=j2)$a=0JYID2D?m?0JPRHAhYto0On]S1b^[=0P)pt@k]Yl0K1^?@PBSl0ED.-!/(=S\"9\\o3\"pP89\"pY>:\"pYA<#6tJ=#R:V?#R:V@#m^hD#RLbC#RUnG#RLeE$47+H$4I=O$4I:M$k3US$O[7A!s8W/\"9er4\"U,)5\"U##5\"U,&5\"U5,6\"9er5#6k>9\"pG29\"pP87\"pP89\"pYA;\"pY;9\"U>8;#6tSD$47,<s2\"aJ#Qs8lmK3J6!!3`5!tbS6_uUGM!!36'!<E3$zz\"9ei/\"pY,/#QXo-!<E3%zz!!!'&\"98H+\"qUb9!WiE(\"9SZ)!s&B(!<<-%!!<fG\";;pi'I#78,;MP\"+>Z>00LIZ/!!33&!s/T.!sJi4\"9er/!!30'&J?6A\";;=j1-lU@;,RQB@N[I*@IQWoEH71mJqKc%iH(3WUD5Jh_:\"LoioBVC!!*-'\":,,3#R(;2#6Y&2!<<]5+YaTq;.0PNEIj7GZ1&;[_9kU.'-JMt@Y1oU\">b(]U+jI46Sq&,@rm:^'I8?qnkaFmUXKkW!!<6&!<E3%!<E0%!s&E'!\"gA/5uD'1JWZY2_9q63&Ff_R!\"8r1!!3`7&HDe3h4B5u!/C?9-YFB,DtHY,(Qb.UPEV2s\\C+d(Wb3XLf\\\"U6%FQ;Kbl.q2E1[XMNK@0,I8s4P%gh4ZF'C5UQpU/gb0&AH&+I)7<5c:_8,,5*@<dOK0:7n%!!>g!W]?:U:Lj)o6M\\sufoK<;&(2*'-+ai[>BZPKp=$Z?[VP!uQO:-Jp+@).gp3qL'0<@6&n,7D#X4#Qfp_KC-=_$g/g3+tGd0&+oLR]0<lB5TJ=&`>3JsaGJ62SuK[gFXWMi5\\!nQo$jSCIYm8-ThrrBB9?ug,kZ#`j=k&m\"O\\Qj#SHPKeDkjH2m/faUpX-)*tWia.W9^+c%blg1/Y\"p5_VtZ^.UXA>gUN!f4*1i/$jkPNq?WDjpTpr!uR/@$6D0XQ+FHH=UbZu;)]1.ZUdB[[HE8(!<2li\\1c&Ha)`ZHjD;q32:IOUi5r[:QDfW+$9/@oZ.[3Am?r_7);=0IoTpK%+5kRH%:bp!>>0BI[F\\t?NmCgU(q.[o&>XQ=pBFTpEK89u0oXe<oBH,)eZ>B6JT2+dis=N9(BLNQ!qF=[lG[XH$&MD#U[KCe*ef<SDAQ^YQmc\"c72U1GjU3XB&TT,3BhcZ<hU&e@E2G;Ft(;2Y&TfM[l2IZHZc?oeoKRnMkRSrW_r)^hg`/;$BrYXnp?d/cV&.6MVTQ%D<@mL6PuT0)LCZ8Fsakp>G\\^s.0&Qt2OP5VV<*b1_X8-[gTnj*H<Gfj5SGb22420hgMDG\"V&KWkUDhb>^Z+VCPtk4Qm,3X]#;HD)P8BZI>-61CG_2B.P>4\"BpBI^1UTd/SbkbrrAWK:=YX&Hj+u$@'[D=/B)BO/Dld5Er(3->kq:I<*\"Cj3<F'LXpB/(=#AoP?-'*gkiCIBS\"D.BbW`q5guV<-G9OJ'.5O$<>C7f;$T,S&GEZ(NS&);1k-79F*j:g'kG;oc.<!WQNiKDk)s_nK%VW)mTCsj+e4-<Q:pc\\ID7O(dD,D>PMV#lQI#Vh(\"OQ9_nX95PG^;2gX'AC:aIY_N(Y:dO<b8MB(>-_q+'UCkn\\kK\\I422nUYl^d=nME<`ADj_Qb;M>H+o>C;4/*AoDg[WSb48Sl`k::Qe5I5AQtU9XO6jUO68UiEniss83KuG;=ONCbKCnVXqun7kB*Jtr2\\f#^XK/5_k^g->)^j3dO9.9p7@B!dV7-Wm;`X5<'AT)U[8,+!KMr^?;i'+?Xq47Bt7j!bk/X1Nl1^b::Xhs]mh[(VIS.E50<&Z/X@mJ4%DX4h]4GMpq^>[%m;8Np/=C1b:*%g7BC>-=]<tSZg:i?B'-:<7>OeW,ESe1YJpnlZug,>j,n#C4lo,s*hki\"-uuaRUe8(@%VZ;uD3-\\%k,!NoS<ZZ`_kHTpc\\Lh.HoW&D!&rD&i.F0P(2^6Fja)8H<e9Bp5j&B`;5iZK2&#f(2OF\"GUn>(BELHDelbj90>o\\[EP.3=IELaf*_=WgB[26'Y2`MkV/IkK&2rZPEZs&sLiI0q7<Wb4bb^*T1r;^D3&f-?pHIeDr^#(#lrqnA3hr3eNb`sq?CGYs<Js8FM96\\H=K!5N;C1M4d\\Z$Wn1l^Nt=cpH_F\"\"/Br*\\MRVOjMq/3k-'Dq,3_1atcYH7Db(<fj:17Vk4[=$nI/NE-dEW\\p'IX4?g-d!Lu=9B-@rOC?@nk]IR$W\"Q0LCt>Vh?Tmc@1X>-BRclaaN?,M\\%eg.hqLg3Ccn*YI>Gb<&r9'krY@\"K?h#@@W;Y:Xl?8h%:#::e/^$^(PRWa[mcF1dX]j.%1V)6r7cQjloqAX(SPq(ck.dE$uI`p12Z)VrZn(7/'[YoQI4ZRaKkigM^>o$0ObP0&*S\\j&A;#<L?UbulV0l3f:*Pl',niV\\(;4dBYKm$\\F;-,S\\<(0lbTWN9MLjFl80U96ZX'9H?BEJ;]H!%5hoHmBrOd`[c3ss)[T\\CNA0k)*MYO.MF,8LHD6AM,>$!sq6La>Li!)\"''`H<7Ed*FK%j8:!$oC0>Y.i9<#!bupp1\"nf4:H:n*g&`\"nbu-W?!XG;^n'7g0!h73;Cqq92-LPtML&/L-`1m\\D6P=JneQAdW%n>Cq-ge,g_bWJ7J#;`\\.t$EtapiS7<KZhM02LOAbs+c!!']M@Hg,=['O6n)<3DdH8)Y(Eel$qU=GD_`mMW7+QF,1DFanjuC[bF(Y^78)r$2GFa&+A,`]TVAgal/*9(%'2_g4pS)o6HT<95%F#EK5&=%JBT.aZt+8jN/gTM'mekD':Qk?R<EkZLJY>\"OQ0k<4`']KUM9F-L@g@h*4EFbY1a@D(P::G%<S#QB&DdYp/^KSsm(J5Gc%Sh\\!D>W:bWgPO^bQMV7Rn$:\"AGF)L-Vt=:>\\M09UUoH\"Dg,8G]R$]JN?2'B'8t2oNfX8d0r;1&KT,O#DAdLeIQTJ`-g8q;E(+?)+ou*eW@`jdL*iWKZ&9U7;NX?2j=`df(>S_t2mLBA!jcAY^QAY5U/W_H=3Ff405G]Qb(-T!-\"oA@-:hLXU'ct-Hn!-lhNn'$hIPG5,BVZjM1+`Ye3\"Uf_XR)XY9^aVFT(TnrW-]&[aE7=90gdjVn%103b:1&YCB>icWhJECSf'he&L'cagG2J4C^1oKot\"mR/RP1[-8#53PXS?oU!o@V?D-Im9OHAgbmg(\";^E_Z<spH\"O,7uWGnW#T/Y(<(p/QB\\HD;ZI%&56,O\\dT\\R?9<H`mfGUXg\\(&&'p(%1V5B>;,S?QH'NX.#aNib!nI,M/B\"X+p9'Rki*AY/q@\\H_W3$m!=cGbITqJg7VPF,gOQ'8.\\jL!]H50K1jO)t!@NDO`S]CXDIQsc+OUES::S-(*bHo2D6c.7>E1>KM7gi_sUkonhn0sskM1]Y*Y0T\".Y+:d\\k)?+.B?P!pedk[+W^Gu<26P77Ou#I&Cs@0%CU2Sp`SZ&69>&8rUSbiOOrG'e.5!g\\rT@5hN=n2+;,Z0*JS#P'bHUn*#*?ZYi5B`AaaM%\"h&)l%I@b\"LY@4Hm]f(QY4%7@kMTN8B:M%C\\rV?).P_CSM.Yf4/6:#<6CSpnqjQ-S+TNa@//*#e&=&k-o]KZaSmu-@iMJu]A8,>i3.UQh+G(r<,qYC7&2j`acbr+/j(6<TihBQfa+#[Y_;f^WC<8TRaX)aHYcsh4#VdbPjWeod-m+_i/1Gq\"$1`2rXc\"*u60P1i#Z*k'rZ7K3)Ugp0LH:4[qRhc)\\6[e:%JuGe$fbu`5g==9\\=tiL$^0WALNhIH_:JK.bS>cCDSrYDd*077RUCI2j_bPD2Qkrd;\".q8Vhbm`+/H@EA1FN>,nu>?14l3naobCi-1:o16^^N,P(^FX/^*WCd<H<jFbnF/!BF&9>1_CH1)-T1t#E>t[*,hHE5j'jr8ef!.<;LIO(NC,]SrI?hrr?lCCr56jW=5%eVG9u)/6t>@dQ.;cG2!P$engW.MB%_[goO5=eu?A?Emc\\=)9A*&#Y*,ck7=9h%FZW+FuUTg->fKE%$)o)R49Qnj_S0J2GS</CrW%^jp!CcFtnoHW`EPFo=Y2dSkob,&nu+@[mb@14^T_$FP^lCL>r?J1I^UH.L+EskZ]%R!Jor<*/bV-#ES)k%9C?2HAh]1*A)^Y_3'^NF\"CSG%S\\a./<X1R/J'K`-tK&[@!V@G;p[@9<D</O=tZL\"pNV,)YLQQ\\_@\"OoBU2\"5X2l4[[`+;#'!3`p8kHmr>C?@b[dcu]DBY<JZKn-=Zl\"2\\;^n/i6oV\\6@d^3]i6>aM:b8`9knR'/D;q*'*g\"QFbtu^;*5T%GedY$+WdGJ#RZ*q]U\\mUPaR^\"n`*:4u1Kio;=q/1th4Au08]rhj?+p]F_s(,,X'1)k2Fo.PmANdG91i,HPP3^C#Qk:E!rO7oW)suS#bEGVVHR6BjZ9R^*7%q?oq)DrS%*R\"BSJ`_<DHVk/TVap577IV/q&f:#7&\"2Zo(F!#0W:\"M]8()N7a_\"dp!Z2Hf4I2;jH41oLhT.Lpr4@i]JJJY]!I3)4tsnhT0^RZo*04W;m*/kfg>$8#'A,PrhOL18]\"_FA&KVUYfEKjo5<p@bjm\\[nI;'E8c*r48ZqZoOXsI<2FKX>9@7aY\"mXQ7p3+K?U:iq,9B_U_lL?V19-aEP*@DG?TifP+=h$h&3#QBKSsSHJBneFoo^9=#$R@I34AnGA([JCA@X<*2@Wh5?*_:7$<r7@?07hNbo.nANo(q_P)WhpJssV+;?X7,h1cr)3FEdm%2#_!.cAU`k#BOj\\3g,*k;5ned9@bd'kUL10ZXRl/Bc.<TpihTq7<3\\r=g\")cgI-Z!<j]_+:aZs!1fC>$)#qj<\"BL\"4#X6_q,%5Fo3#pc[s)<+%[_aK6!b<sbMtj=b=7&@FajZn6Fj=5!J4C'`&W%rZj&:d&QC>#Pd+LI3$c<]d76_s8d\\$l6EK-:SZThf0S>@`3aB4H1$t7MCA>Np<V6or+Sq2<4tp_Jj)Ke/6Y<9+LM@Te<U461't;8PY0`qc^p]l5#.hq5cjI3<3Aj'pH,35bOslSaH>8'X#o=WlmtkOqoA;r2\"Ri-1P>OTbp9&5:WiLSHO.Ni%1t#hO)0lmN<ro!r$->dMBRQhF6n75-`+ZkC(96*f$$t:GL;0?]M0]3A%;7;L?nV:er@(54-s4Bl#J-p0ogp382VU6b!jO))d&M9p&nhO,\\mi?^h_-ui<G9]K^.qYM*V3dFTt;,e[;c,HGEFpUiFfj@n)eM\\9?1e&[Y_,R>c+DC9bU*_J)3@(HZeAk)TO1^$t[YAVD6b;X_MOefA/6H5l$_CVS3[M1H^iI`G6=I2o<Ad]u!7+/Y`7F[A'9)00*jB@YcJ6S8Y^NQT[`aOiB+-=Tf1GR\">u\"q,$CY\"p.Ic!bK)kJGXQtZruR_;EX>WG\\1'>W%'D3l6\\)$cPFJ7[f'%:_R4k0;6^0t>:!:t=O>:#fi&C[Sr.k#+b2\"*4HuXo\"bPW36l5n.fkSjU#ZAKSd<X&-iFiHI1/M&2@[i\"mCp?[t\\id^!EqV@3ZLq:%L9i>5ZU0?kEk7b890>[t6^A`D\"W]7BCLBN:%hPpu!_RRA,:a(R$T;t@\"ht5ZN?MG$NOsLd-G0ECfCLL8-3_PKq',m#(.!`Q$H.u!U1-WhnAjgK</4O/,*675!!o7m.Fi[Tom$Ou9*/ptKs9Gg,,)Ttoea?L*ESn$6pDbd\"2tZ@Zi'^d9:nE3K0cGD2'Tje,Z5PZ2r`JmLFYnqkFSMhT@(446UBqU^W]lF\"#HLe@CE];0f>@X4=6r%G.nMV(D-PRT5tYh7g%;uV6UHha00/WWNV[=&\"S;;q!!Q8<9NJM@kX0\"^/3PB'aBi5@kXLf5@`o=`1KG>b,X4t<lBH/9,u9X7fq=u;U!kg*XjLOLc_(25AA`+dP7NhUMOf\"-s[<''XIGLRp_:agN%Upn9?h]M$6Qhk'B4JE-Y[NWkT3o5X2/!kB%'S$9-JBb/SI`b(CJ@<n:HNVle_,7u=K-hI1^3M=\"?neH0-T%rg0lN^V/EdHWa@%04B,]jHRgqc(T:0+j-&-#M#\\Q4?58@67O_K=!]Y,YBC3Jr0.26]huoW4HgdE764g\"6Vq30cZl\"]i92gA8P*o[PkNo:93*0HLHNu`aB#0'c@J<OS?2`WI7EJ=/D<Mk51)MdNj,pMK2qN+[LjAV/c1khcGre_UErhTd2\"AP6;6<nS/@),\"e-&JL4P_5TIdpAECgf(i'TfS@Ck\\=fI>22b2YQ7-D2XcU1..(^OL_'#rt>fb6)_fkk??'`o-'#\";`2:TY[d0RHHG6@N,URZ6;:nE3F\\>Su(uX'&C]CFPZ\\+n'8dfQhfC!*<hidOZSI)%1(=DpQ0c8q0$T?hRB4VeG0L(=\"he3gA=+Si<k\"BGBoJa<!.:9WA4aD6BTZ]3Q`4HDr7\\5%+IM*NNq-poMgckt&[\\T]J99.M@.6rcmf6WW3fU4?>&9'SEh2QVR=Appe;f;5t(!_+`3UG0%n4aH>I2A;YT?ht-8g4*30I49:<Hdb,&#].ujj@?/q.S4%CZ2>[2CJ_EKp]m.O<U<;p6!cA9;Jc_DG74A\"f]d\\*I#1Qi]-pJG^=&5_?*S)ZV\\O<@cB4n&^'L.SZGZ'ha%:mL%e*B:[JT++fepe_hA)gd*V]2W.]^J0!Yu..-E5&M)>%j#9%(_d3:h2nqBd\\H,p6@=Z3m1VhWZJP[YR>6:ek.2JPsaB6RR!Q!AU8qBejGMmE`<[`@hpd!HBE!U2/!`=AY9>T+abnVd5gYeo5&@26T\"j?L[C#E5098tht*Fu4X8=e)sjN1pfE)!3U+Ddi=MPH?762+7n/+J1j[W6g*cC[)DA0mK+aM!287??/PBTW_eQ&YOu()%f#(eokZ\\(`U=SYt!,E/Xd6)Oh/PPPEcJR_aen-LF\"6B2-D%l0c)QV;Ej(sa`D4E'j_#[(AFi#4jIY\\+3LhYU)d$//dH;Q8^(>1HGZM7ou[Zm+,RkL>MHc(nHL3QNrRV9(?Pk;&pfNhS1$J74I@KmNfI'el;jVeTMo^659TW;F$]]mh20hQ@E9;KlGKt,4ipdN3'B%DC/P8O8oEH6*q5&.cJ*8`179H'G#['BU1*M&(N-9i>!PEt90B96(Yih`NprrB@9gHL\\7A3sM<;=)Slca,n[Bj)S9pADJ7f<dkL%0:gKkGki=hhdGj>UX&E@PrV_@uR=#j\\XLD)G=%b`g\"Gg\"T!i#/ek.V]2eE@2S#//EifP6bSVEE+-6S!UXIguR%$5V2n?JS/+!#Y=o`><g7iA8AqZI*L;Oe8$t_*;2p:DNN;!1mV9$o8?Pd]lRK8#a*^<SfIotuVHN^R@:W__5.k#aA,?iW%BLNKLhnC+1#6]o\\JMf#X/,e8Q;/];a&brfUXmL/\"VGJ;m<G1[@O#h?@8W^X/*(=([eme=B>f$O!)]@T?>4&/tC8F-dG-%'3P<1PjeZ[Nd7aJ25R\"nm6eJRarFY7F<8]19+-0ME&eB)Xd[7kGY(,:4;oScRPY&uG3FYPV4FCs/dKN>8hn/=]4>.k8Dm0=t>DH_PsnEfH)B'7JsGZ1TdNua9S\"fK\\\\6d4cLgMmVp(&e$[-b<4\\F8WJ))cp3YZ9((fX/RFdT;1Ar7Z1T1NiIH'Jk5d5K[Fd_?UB[\\d&KRP9t)\"J'V6Ar9FSH`bVBEZBi9:5^sIMS\\m$#Nen,[kom'U[?`\\(Z'a3l.j+0-(IBI$WHC]>EgJZYYhpSk7PL`,7b([6c*$l\\J(_rQM6Nu=6?Sr!1(>,60qTap>Zp:N)[KJjQKl&TX1G^U-C'>_U[`J+VLo5OC6nCp,LfP80O]$ZhoBMbTZLf=Aoie5L#G7(;\"cA'i>gmD>kYT#t-'\\a$MS*GL`GG'>1\\Q)'EYqm4iBEAkrPCuX[@nOg?6r/f'sT-fd;uiLrpa._3('<k?4!>Q$V&frR%*UVX_MiO\"irPC.f4:PpM$(?jEiti>MA#.$\"%D0b$'WX_/+6l52l-,,&0hiB3@P%A6+9coC\"XVc:1(qI*Csg(Q\"\"A_Ko#s]iGfpRFqmYi@QYGClItkn*#V$M<Z,.oGlJ!Ab:&q.^,GH7EQmc>3.&%/`%/mW,TCM8Sf_<+fUZ`2'M1`AhDMGbZaV0LP,%F@n!Y)e\"^uuP7t=@gZ)1i7Cm[#n_7k[,\\G@5]MVGo^+<De$27'G/E[<.;]Y2<HP7_SI]s?[MfH5+'-:\\K1g>A!%`BWiX&KIn&AH$Fass%uh3\"+ZnlO;&jkS-b5A*qE]0gVW.%KP4cC-5,$h?>#2UAS4Nd\"hCVV0G`JJHB_bke\"rMM0k,%'`QmH4`bmU:+oJHES-e%.rD@5**E@&R<Qge\"giBdXc0%TU:-X8f-aMLqh\\;At$NSKcJjpNX:N;<j\\quX\\J*l0_WO-ZuUSLgL2FWL&uBEF3lr)5_b8@(4F>-C?@\\B3QZ'BB'MDf45P`b^5HVA9\"R!m<Elr/@8,\\8DlACBK+,)DUJS0S<M-*?&P5Er%'6/gPVt%08V,j@@dUa#=-_P'892-aOX!L!ogj'mJp,]C&B))BZY_%i6[Bc&T5-)Z/D-amQaEKtfNh[fmaV*;Wti<L9S5mEUKgg/\\]WH2\\lL^\"7jLM7q@<f'g9D4BSurg-bu?t<d-5O%P=r,UEWhZ<QLM.>DM-56CE/ARiV&M!iH_.LAWg,fD*[#6r@]ZWo):=cd*lcdgd+E]jTIVdV$^[mSEDai(:3/`T'ci;HD\"-'YiT-oJCpQk,]R3)6Rhl[ijI$pT*91hmON-X*HPFY<RigS6p)sB#$Y1\"E\\K<rQA6<u39#*4#b@/+\\KK%KhaFgtAAU_.9%WoSh)SHbDIXOqOU*:\"1G52J=a56/?A&5&0nW:lMY-k[>oF[t8'YkTo5X4tb!kJ=UsP3O[EO4#j=k7oT0G&oSFHo,J\\qMF%1?\\rU?[d9-!?B>%[7@\"6_a38h/W`LPfCPjc:W-cFni>W[eC0VkB;XBP&.1X#cq;2!$SA`'55nW)i&%\"oSf&:<97Bhb1]-<iicGF?WP1#AK#W)dECd3>aJ\\`c%W+r!48PDRf']%iteob[]`)SkLr0E'WLqsLal@tlX[Ddb!QhEkss[a?KgrjaShR=8;=\\!_j:/%Am4n?9U??&je3<oAP.\"Z$AGTGeta(NUF\"m+&tplYqCNIXe8L#Rj>pT^;,VU>3)<4P,uZiaFApXBm8C\\_DmgG17k?q\"!$o>'VbG\"ne7iW[Jb9a$X99qY-dc.XfjktVkh$?Ufs6S=jN:nYgBj(kADbQ`:%cu**,fYD4pW.QM_+JpDK7\"44/p`-1_#5_c?bo\\W*P]'>[E\\\\C9PO-=jU,ENd33A[@mkP!0':gie6p$>/1u`7?9MnD!G)=qe9hV)YiNq\"RAjOK$ErMH28)@l#TJh5UrU01UQib-V-hn+?FCmQ^eeapW9\"eJS$1)T0[;JHDG#^6SAHIA[_8HF]gnd`aU8o(>VGABo6At0YDbTj%dg^9U;fCl*cc(WO'Rb`M'dXC6UPWZ`=PGkA9ItN]V%telGJ($.ZN.@`7A7k3PX@<OS[KBRY(<eaBd1I&9a'4Mg:0R#JO.d=(M975+q^`;jmQ+0H@rJe\"(_oM[9iA>r!*>a\\K/KC)*:o@(,<BcJaa)JeNS3E/h\\ODLVrX\"?2WnaXB>VVB\"/)q$h1\"'Pe\"i=`THRHR3g2LX+2[Cj:[fQm]5<`)JS_UEj^TYd,'`LU\"\"$g`a5Z::#QZWaVM\"4)n%9OcHuWlhP2'@f2q[>V?IX]%c,I.DS:3gqXp_<l#KS\\j;lG^?t>]YO0.DD8\\rm^B/E3P`Js<u0r/VeN>$k3@f#/AQQ;rD1Zgh.<rW+1Z.j9mhk@AhGPT6H@/qjkm\\o*]\"Eh(P1hjaehSIh&?dE#]g_j[5))0d^Lk]=b/amF4uT94)`eJN+Xq<PGh:Ra3)%sD3=<:qC%/s]bPG_pAM3!L:7s.FP+2lV9/6#N1,:DAr6/EDk;<^@r8MeZ#HnOSq8'AN@M=!@(i*6gi!D+MabB0o+hrhFsSo7)!t56rp;H30P#uQ1_0CYB@slJ_eqo>X!N+2A]J2k+BN'<7>g?!7NZ-#BcjkJ*>`d;5MJ5X^4#]h/]qSqREno+^/cPB;.49D3\"==TLL%6?IWqN3Fb^tf)J:o7HeNPp*j1,hKbFNi_FfsZ!>ABPQ5$%%ACI!S;76dR9Sr5fbe)&#`O(\\0B`deUkYjD04\\^MfW9P%\\[E:(4H=:F2rh_h(`_/KG3<X?VRaNV-/+$Umf=/4Lm3e4R)*OY(#5?#r6bC<Tdm`9nY^fo^qDp]YRM/m<L.C(%>$/HLP]'UsR%iJ*2IZ`6SPeT''@@un9.H[aV?j[0Js[Y&Kq43CRgaYK]<#'&$Yf/DFI3)F$r<BDeE8t$LD8AuC.bkQ,%o7rQ*=_0VL*B%?9^k`RZ><!qo?k1Eo&IDI-:?o$1J.I\\e0@![&%o!Nn))D&;R2+<Z.R(7(-h9hfJbBLN0l5M:rhqcTKTi9$S-\\%F!,C/=7qlXmUmY>fQQ2;+][[\\e(1=REV-41n!XV,1Ke![UW[/BQZ(lhO/#H4XXLY;?cc%MPE^f-o]M^c\\&67*0YWEOD_Hi2RTkZR2o8)6NI,T^7'*lI3`U:WJ_l&R`A!:l)'uuGdf,W@^VVAR9_V;FA_Jk^T36>V.5;#@TQ[Ge9]3_jiV]Ze[7PHPr)\")e@KC!;d$&qF'W6\\d5)[Z0jkZ3>&la7h%ieEH@C?6L,gbiXKu(6ekH$[3qrn2U4Q#qg[^Ai/+1[JYj:T;.pLW259Wmr6-$VI@OB,W54\\F>=UY..+o#meP<tT=k.CR;1<OD&e>4q;rb?PC(978fQ0XMsH4i!&/2+&7'g?MS:mJVXeJJhDGfR_cJ9Ii\"c_HkfM/hJ8mkmJrF,ef8BZ@/MT5O0g?&JCa*<p0-MDre#=&T[*_D<hC)W\"NlSFg@$DdTLIEN?E&<eqC$8sVa#3d?$0?C#(F<7NL'BK:QI2D'6!.>j/\\[gZ_M[gY<3*;Fc#G*]X[<5*dk=JrJU`;qS`cqkt4?9j5]->;pJXjLaOH(LVp&iNTb[J\"9[6*N4Q6_dis`1'alat47&L2O'CeF#g=<'n\\Th!nO.Z]\\$T51f9:3P&G&?m3L&6JZjf6_X'Ua\"J128.Qj#cp1cGFC,fE'KW[Bf>M#FQ+H'CTUji(nW([Qb6iNfX\"$kXc4o,.?oVW96SRt:nji(JFSk_mAJ2?<5f7CNhNA`kX?SISB[?OH@7[/ALu7Wr=-;cqaRgJ+ns$-Im+gTp.^9'PbmS:_-g!R4X^RUIr***cf%%;l>ojcg`S`95:;.i,NCtQZ)s4Wai&XYfm$FY:W:?uaNTcnki4..394Xm/<2*'lRPZtfbFfihT3C?@d6X`YLFe\\6,N*P_TPf_[EC,[N*@qPmWcBU@hc(UT8=KPY5_*R7%2:._Rkf&E*?dnG1P0\"p@;LgfZ`DW9'!?nX4-oZhA(3KHcmu!%3ZQZNBZ50.><53B%9abWTBXmch.4*\"PfuY_R:u/P<.-[t/cf=OP<KoLF%`mX>;&S3>UC$:gVDjFB(V*KGm6o9Vuek)B3:)*&g.Z\"mt;'cY\\L_UBB1/-E[#UAV=A#:ZN@LJ<Yo:e.+5/p$_cuK%]AL'\\,#35\\Vl<pe1e?<$NY/E-t6CG1j(h)@C&=Uf,\"hiU====Pd*lKO:@@2ptZ1TbaDe:<G7#bG-hau!)kb%daY1Hf<2!J!U9F[!)KoNNGNY-#jYFimT,50HCEBp>ZL4q_<<AF3Q`CNo(8oE$>S1\\b?f7)#>&[bXO-Ph#/7..c:g#/1uHm_e7T1mFZP7/,K'Ys:T4_d^f'O_.\\p-[W6]0W;-N-D%.reR$?fE_1@7%kajB0iZ^P<E,OVFhN(+H#!7ScA%FA(m)Fcb$LEB\"6j'HYujdCAMVT%!<]Lk>WgQ\"DXq9H75\\?WKL60O5m=9o\\p-2W150i2*0d\"H]W-g^F`H&U8XRL7*`)E/TAAo7/TVPmR[ok[pi.FkAObKh'hguR[_RV-ru48K5L>(hr@c-\\Jj\\jK^:P5)*05oU6u<bIjA@F:oV/PIsoBSCJ$4VU2HEEu;%L9\"sTTX5qUVZ-WYD<?/SGPbY&3<&tIT71j$U%T(lI%<2^k<?`l,\\9[s[jol!f`[d=*?\"FM$#^rdNWq<k;k`U!HFXka-<]LdEkNC&Pds`OCZZ-nE-JJP.ao$4Sjtr#DkFYc,sJQel$0XlcG+gW:u=%a)bb$](fGmbDBbs.(.^XV/ZHU\"2ZEc*3HB$D)n_uhO_pqu*;P+b\\f!e9c`(L;<ds!cK?IF?R=l&g?t%#Y<?CTLQ,qaiR9GIA4J0+-h?<#Mo#_,sp4#Dt>=Dl1:UtH\\m7R$.)TK4;3A128)PG5%.]U<R=uJkV)lul\"DMh1#GT5#Lc+I(57%MR9F7l5KC6d'>mq'Xf'4GRQ^I;Qe)H`U9'?*kr!a<`\\Qk#%D>3?-fNR'7^F:W6Mi/W/)l?TNP0e)Jm\">cKnXJt6g#_$HP2`+O_Ek]kUcXDOX_aZ*a3RqBi1rX4mV4-[*aa6JDFHk\"1TjHpEr?Q*g[Sd=f,I\\`NAWUbK?EE*l7C43ri\";:\".pd.a>5K$SagVXr<XUUtkua+ThQ.emWKf14MQ]AS5\"q]Z;*aq`SYdTe??4612D;[8ojT\\nW<'B2C$LafRj`<b3Y`E36i=il/V>S7o>g5uQjp+43p^&F%+]R[27Q&gN'0W>NKO.R!W#$OhQC:3Q?ju%<ZAEZXqj`Veh]_i9M'$-@n#aJ=p:ht=6_]FD!>I^'\\<-oYI9<!@73Zg\\\\KgF>iR:(9PSG,8($r\"QFp?gh,SoNA`rnk,LQ+JT2l$S7&D8<o5de*,'^N0-!_*i/'[p*H-b1^oIt)%o9MR?]\".!nbhS[\"\"80=_^!7Sm'Z0t*#I.X,L?Ma#8lUMuF5s*L+$o6bG(OH$!DfC&]sW-K?!;h3UWnXhq)1h\\Mi(u;a/IAd9c5$dEaGMiO'pI;-d(9Ko[iV/BCLSg-rSi0NAd\\\"R$l8#WMLYpO0uX+_(NB#/3NWGN0ibDD-%^ldBN3.LEYs5+edn53JJbXN\\7a41X`k/_!.%\">/428V<\"1&PFos[1/tW5=\\a2oV7OnR-'f\"mR9CrhBsBfg'*iAoaF7m*/6O?)g4\"82':)KgI&XMoX\\i/p*P9@+8XiueSsLOpP82`%9V7f=G915CW%&rS=#qCDDb$b$?6$=b#X;NkPd@=W45UQ>\"I.ln4%+\">PkpnB=L/kPaD;V'hE(IqRKH8l5>ii68!u,CMr<HEa!n8n6We:>-VHOY#qQC'#AH*9D!4pH<,?sBjt76GmDGToU=@WfpF#7RD&aCeKpW?[qIbq:C?@r35LQ(&iE/sN=m(ZbY4.l_R,7^RM1gc\"9bV6,+M!A.]?WSV-.4t0#)$OLK;`#GkD!)epJ%7[b?k>1Xf-iu]Z1Ic%X52o]'$a?#,X0B>^r\\Ids2aDjr:<]?TX/olMu!3FT'7h+$f)iWU7HHYKrhe7Lb\"`G!+opogRPhOo(UJ&=/)2[0r,T9+QS1((8ujW7@fE/+V@0?E'mMi%U`#Hq=CAY*J9c6Ml<HmjX1V[icUPf*Y<^Onq.?Va&S7o9MqY`2uDTC:D\"/Y'%t<1$_p_\\I3I>\"<&@Ad.-k`T42gq)Q^-=.pL@]-=63k#bt@e=lIhDctN@NF8\\jlm*-T'!`<MKjuRW(n$C[i*O^;:01L/Z%Bo$WHCp%FV;h3,\\;X-9+49ZE(>@CpW/mJtCGIiNN&k#g0hgdfAcBu$_<bA^$*\\SFH0@3[5tiAAjSmA-Ht-.*BQ@FubqE+c[X1=%fUA?>EN1t_1S[Hd57=pOUS<0%c2P8PaC*h8OF$*o'!^)X@L9h%1%I\\8;[tk#,BoHeYH92)&QuAVP@`'tPWHM[SEf]<;_c\"-:q4&La-onA;;*oJT;-X;Q+G`dk%5.F[^Z]!BQqVThL4RcrD,T/$_23iFM;VAr49![.QkkGe^%;tNG_Ti=3ihYa,e.glb[q-c\"LMH7^\\DdJpR@n:.L^&FdZEFW!6RM3I=pA65<PHNPL?(d3-*dN&>.74SY5inX(bBNA$NWqOG41H)>D1Ut2Bqa,%rS`G;`=mTI8DLSS*3=](u56`hDjc=e`ce'4!ukR[&nTqR_<IV)^b>1l7g!9tG7RD'Nqk**mq`O.2X'-C[c$L9X?Ib+gu;Db1\\99HfMcq#G\"iaWrSfNMiW3c,p=kl1WQ)p!,m:TL>Eo;u2!SAL-oTpdl6@(%LAMcd%qNe$aGS':\\dCN'8o4]1rbEZ^Tbeb%sab&j-g$f5'Hc_#>ilI[CR*0ii.0ksRl*;?4;=#TQTq9_>\\dU(F#@lqgn1E\"l>dIV#MF`3Tp<SRod7f/c\\L<f5L$2b<c`Mt!:_Tb8W[5#MsGO:o1eRQYJ*GlT%Wr#mIFK&.3H(j=i9$X4J3M`),jA'Nn:8TVc>)(3TIZ?@=@[%;O78O\"Fo[@B08-21Z>2I7DQR$hM/a,a_q5n)IH<s6^F:P*RFuke(\\bfeu?C<V2lF1dL'A)$o@!$j/pcN89De<X*0.3l8fcd]8JgO2-3Ti?J(o$CIB0f3*)N+\\kG;^`_pD$<TBsCj,?*sKs*`Tcm'@IV<'n:NYZl$arMg$/2Xea>)6F*U6JEBu\\8DCDX8e+e&?PCnUe'1Juich(VCmB<-K2DA<$$J9NF/h5\"!*//fb-hjUIiT`^3?D-`MQ,L#?)A[fOh$nQX9UbBXL^,kiMW:'92']n%Yl/6>$^emd^ijN2p@_K^I+1HAZSZ$c8HS'j%h/,L6!XWOTFXP.e.RBVPQMe[s?dV284(;g\\(,83s<Q/H)RpZIp8N8ro\\q+dtD^UC:N-\"6m&,-FgH9^*dQ45`CB*OoBAtpO967_F08NqLO!6!9D#b(P?9HdT<b\"],BhETNRjZ%eoIC#cot@+?WbB\\;jLPI(3EQN3ht'U+S4'dU#&t)bK86:PZ64>mOLs]9.(0oobRZ#0r\\1]$.QMHYn3a*QYa@5LHqI&,O)8bb7a@n&uke^Z=@^6=F$<K$?jS\"1f!^ZdQF?P=N\\[X=DlSM/?ne7[DjP7j]:=$N-s?$7=A2![AJE&ZmfIJP'[ja9J4d\";)@]^2!:D\\IptHV)aKV3oFJ`\\She/<gNQS'a%4Y>rCC/k>ZNMK>F+qa9p_#skIp:rk&RgMZ#&l\\#E1GRCG2j=d\"CkCUO%\\Zd`LdcD1RAal$:F;]hsk=g#LgYYaNPE6Kc8Z;7$JoB-S-bF>^eE1-cfG!o_;rMe2QA_nB/9^bU+O9mYP]^bcldHSqWi=u0#m$`-;?o+Od&\"g\\[9+('s'`p:=$AM%`7@R@@Y2D`9&)WN_X-^smq!h&6\\?\\HfN`;.\\IUo1K*$!qJ\\V5ZqDXl)/L$0DXrkXj1kr<!]oCU!\\?1j:q81mGQ3g?_fZ\\[aJ\"aP;Qu4J,Q*k.4;;jQ)0*0>$:!fOkO_QVOu01F-X%S;m/$!G$YY>*+\\\"A`I(g=]tC=R%gM.*ma&50teS[T\\F`l+n=e[#h`Ork&/FY@pl6)&3$X>qrd+mC%X^pC?#DFNF)EQ5l:%3<T3>JKEO[ge[3QUQk&\"C$Xhr-Q=_s:OB'Pb\\_8hW^!0'YVJGlcSGBpEj5ENi>\\V>sF'8fK-P]>\"I[[ruW&uRZ>41Pa/SWAabjDGo3I,\\or=Z>%*-03fVG<\\Rl<%C:fgel=WO70jq#)PYjU.(!gb2,:eTB*!^j7K,?_5N%b?E>KcUqZQbSjLEX_+tf]\\ec*'t.u&1gPP;H$UP)atVq5dFrA@oF[pp8Od5be*@I8V_,Jp+WZMV?#;>W$rbl\\F:!n\\gV.uS[?^7Rc9Kf^Y,S5$X@KB,<s\\mtcVX7][gG`gP`?V374qd_d#Rd64I23iq\"RmkT3Yr\\E)6/1$#0]Hja%E$F(,tHj'JIdNpC?eNQYnE:H.sB4/$_Mgptu\\\\EBUL4S`aL;'r6LTjT-3TnHFL=s9>H>99uSo<+(pr-CVJS0-.N@@spFqFaA_k??J7P'c<H]uT4LjS#`U%,':9.BW/PG-2D^85ooWjpC53E`F,)'P])\\=S..]/$DN5ZRDkY;q*ZV-H4LaL-9-Hjssu`WHa?uZ`fJNA`uhB94'M9ZNN54r='uG6o;lHd]c1_-io/@l)Y7]^]A>+9^68DP>soL%t;KGC!#,(\\Z/8<02i=1H,V^=/UAn2\"V]W?gr]C5$82fZ[nTEbh&0?KSmf5,B?A&(eiDWg0mde7_i3e[o=$4:b.b2GB0J0Rg>a1<iT:/\"=C*\"fc$On'<T4+.\"fTOBiEc96>VSM\"RJcdN40::!%-0U/*d\\@)#Z]6rji(G%7l9/Ujr'mYng:]hZ2$7d$@.*%E:WC\\ma\"P*o%Tk8i^#bD(&dA<IGA4j_hkNa[HPXc%a#5R<(caqSgKL9.;WbRr;-*C?T=UK'18;(EGqdjK1&1Df]]e,cs%d8hYAtCEn$784KP2d*<[[A7dlanQ`<q!V)CnqIA4RBBs\"UOH4R#qRDG]@BHfrHZgcnIdl]bUbB;dL>X5ooR1D5(XBT7`MLCR-4,mu6m07ela=m.@h0QbdR2kh[4:Z7op1Mp<GRO]HAq<RU@ifkD:J6iaq+YU1EmA:>lWS$TR^W&_g;TQ=24X[HU7]b4F_@[.b(C4Y#qh-'kt9@H*PiC=EgLEmDphfOfZ'=W>JLBLMk\\i?9VdeMkA6Wi^,f&4P\\Dr1=s^FO*`l[Zfhe5HS]AiN]c8N>'O*:('CS>6]sK35Z1B5HjeCj82M_@b0hj7DhW;IgL_)!%*m3gop%8EdKYm,[2?OIk:ReFWbCsV9%=)OI\\S8GcBX8&p-t1j6perGSW:)jak0GXMkA\\o9`,Ri(@h1SC?W;g6R;c?AH?f)Cl`En^fmui@a@9PTI_C7I;I-Vml%n2*&!ZeAcd$ju1K'D1L`C\\W$JbOLereFINT4-3gR`<0[%1gsE8G/H5#H\\O4CXh13DS7;4q!id1l?A!$)EeZY?;$ir[A9b0f?\"[.#P1MSuOmUgpSJ?r$A5eEiYq<[cB1/!66.e+#'Qn\"n6d66b/>Err?`n8[>>Mn7>7^Ms-Nl`lc?B3oiq?f5nrDolb4UolA0WUE-1ig):-YqKpPel?`:f>X@snj/sScQ7t:;H6X/[:,E@PO=kRIX.'JG%<*:<njWub.7e85b'%/mDZr#0g0f,%osP6Fcd$h#ZcMB+*Y4XP>e>#skI:&uYX:9&bdQb]b[5>I\\i#$m.16lqJ.f5U=,\\&1KP4(6`mpCt9OoW>,=G^`:Q=Y(\"o-W6VrfYo/(bYqf?SI=X2fFV634R%k5<]eM*jk1>0@Y*oQ*m$d1&tcdA0(bdSs:&9_)A\"SLh$@3mu257Za#[q63SZ0A)N8X@cJ\"U2=0\\#fd3jFLd+o40>$M[2tpjL`YL9>,=(hp1rh%3q[;//EY_B\"SF$OjknPLf!8,lbc`Ts<Tc1@qQVRd`>#=?1sSeOK<+!AFWE>/,aM.n=tgFo0=n=L.L9l;.dk%-^5&`tkas,$EKrqlKX;Jh,]TU/#kdqR=q&gbRWo0\\P4g)p!GG32<YC`6^#]$$ArIPR'cLmJ6!BT>aGGto9;SV+j>O!>R:]587J?Mm2(c!oY-R*9%V-!e[2,/?USRI_M%7+2O<g%]NA\\G-3S@RX[#3s+fRku?2XBH9TZ].Ef`4[JFJ<iF&:I7e.@Ru21h?i`gZI<4[6F;T>==HsH-j$\"1jQ<r;?f7SLK(a#F%9'%S![(&8);&.Tok+r%FL6ljJI$[F)k-),m6>]O%2-FRCZ8ro?bri@?[\"tkmfm\\6,\\pV<UI)UelRVOB\"eGTPC4T*Vqj2<_2m\"A6d4l\\^0<T&cD[qYR!W=V^F1I1+gYZsg=W^NLX>EriL&nYLFqmuqoj#+5Ce\"=og=i'4f>K\"Ye+'AZSL!\"Cjpl6ppV\\.VF63096VO1HL?Vjk:Qk=%D0X&kelBB@!2\\o?7bL3K9##TlpHVN\\iO,lhG@iTVh`ThBhdg>'^8q.IV6OBj]IQV\\fb+9*pAgN*\\cgNF5I:G:Rq%/H8Kp)K_cFrj2;rjNd'm\"ojN6FDuO-mhK47[holRiG;JsK7a>#r0;j/aqff%:Q?e&3.cqccl9==dk37'[rr<(B3r+PhFRO8mD::Ylr&s<Yjdtp%9g&$i5*dicnV9]FR/$DN^Qj%6X]<NVi9J\\NT&Ff!q4EnsUc14+#H1YI4i6I2k'eo3\"6Y+Gl*KLNkk,;YT9#NihIGra9jI/1mm<@&p>$D;n(VrA3VTu>gWo^CdCmhQ6dTDj4i6Dpo)A\\II57C8i@X..Y9i*+g&MBZ!<<-(!`!YVcZaL*[ccIN4jC=ggHF)ngtEunXbk--GM,-uPIeXnXI[p;lR-h=]#ic=m]q&i47&Nh:?RAt+M,\\Oo=E'!o==%,PIelko=a=0PJ5/pAFHgJ=Zbu@ekYD!mlTBM]^N./b-;+4].G&S6$8C)kB\"r3S^0CSG?I#!G<G<!GM*/n:?s9ScMJu3PI]jlcKcj#JpW7dgcY&6$gaG86ZoYZG-UcW:N:1jM^Nq:]#ic=m]q%!2q\\]cg#$W7[X3p#pGPC\\[X4L;j]t%*`W:p`C(CBibejfSKBolLf+?37rrD[.I*DEnN'd#`qN'G3!&*DjLEi&./*.]4+-jM9R$kktrqai7YPXIG\"T\"P,WD>!U4``Ceib)td6?*%u`$R4W`aOjp[-oitGQNrJ%7`3C*/A;mh-c.0AFkadC`K@pk&n(U/&TFrS)SStfHFoZJ`gd(>td/1S\\@0d$NYhj@$u\\lcai5fn'Ur\"*mSN;g=]g^#e6@059f52H<FU)@p8cM)AV=J3'>!6Ij_>Xp=a?DX[:c(V0oNtjr4Z[X>ZKbg'3u!%hfTtRpp6t5+%_)oJ9E0r=#lk[`?!FH*H)m%j6Zm,\",a<nThuuMZ]PT\\ScI+md`?hGJWg)bR4c'jt7sh0NQ(lr(M`/#5.;;O((`9`FE#QR7h-/O4dnK@=pSjTWFQI1BbLp#hpCu*.g'rY/(fT271S2,OI<AH(C<HaM>.micetaT'.hA?!N_.Z2!iRC?47$<`Q*Xp's:l(@sM8)n9(s:cUU;$.2r*@f&o4[9gfVc7QM-/[dfrMfu2tOE[<A!&3a?<f4,\\A#5)@GXEA2+r=0\\T2;oYYemKH'%0?$ff#.E-KSO6pCO22@b5-fStA3uXQcHXGpe8-CZl;,/]_]@.nrZW?ua/pY-#C(Ei`tdV;U[gOnfouL>&t;\"sdXr6USkS>tG^.cFW=oX#Dm[%S[.G=GrjngfaJdl4`+V69eErJIp=DG8`?G@oRa,=9X*96,'SmF'cDnjc3a2<]JZ3qUh^;,3jEu\"Lc,2:;]M4j_]'rdueL6-N^>5,M<^U4f8UOAp=M&]8g86A+bY(N!b.JPN+h2!Ek,W8SutYY5U54Z@nd]@i;f@.S?lRmFDH?imh2'eDTi/Q!,IL,-pd>j#t(Zp'6hg=AsK>_gd^s>cUspY>,\\``L)/V)I?=^d:H:!NaF*\"XW_MeX=6>2mH*ZkC,T;igBGQ/(@K(UgKij$gJf>36p.Y96`b5@dDt4E\"W*.i\\RN$X=I%BjqLn7<NJ`<68XCmG*.ccCnt<?h!YM)3=H-]d[ak[9Zn(pS3E?!Un]+PN_6rgdU%`/^h!Ku:ipK(.#\\(Q.4a(o3CMVp/OW=e['HZg:+lT@m!AHDZ\\T9K&N4aD#f'p6V/?Vk!E\\ZWpB=TF8FY>\")'Ek=e.pAnee2]k4)UTI_NONHLCjU*,67rFXVV2,UCdEQUIa`hsfP+=le(F:SUGZ8T\"MYt@.Qq,aEc>/c88bdBWmILs6Ff4M@7tpm+LN4U3'6[*<,Z&IF;C]2c7=U=U6_(LG_bi#AuiimE%K^U!q&fPMfTp[<nb$<To&+eTG1RtXpUp9X_.W.AST\\4(+qo@0S(9u[T&OD2[MJrmTY^ra'(\\P6!d\"Pff8ZUa-nHA=]3GRr(nC1P?Sr.+#C(/?Y1^P*n;%\\=f;lLoH2_.KEM_T=\\'$u=&\"HN3An3fgWFD&/]D$ZGB)8>Yr:`bmHIgLe\\,3,*/YRrI!8aGjmomL1J;uc47bG#ea53RoF'\\WeQGC\"q\\3i^f;R'-4*C\\V<m/I\\Ccm#Q5DdIS/)3QES@^>XfC\"H8S@_pB2YLE^02:VeDI+I9C983)`E)&?q\"fp4>,@joS+ppA'N\\kPQ,D#$P@Y-iS!+c]+L00ACKENA&Io+/+/gCD-gX*<!LT>i*Iq=E0]\"S_L\"=EuQ#V3N_FRlW*-Mu4KB=fHb3Kd3WTPLaJt%Ltn7-JA[0VV,Z#0*\">tE^(@!XU<Z08`W5s.(M>KD.7/G6.)ZY(ENT&)oEV*#sjD\\9Kj36fVh.oTQ?/j%K^J@=?;1RD2FNYk4H<;1DPrrBst;9@PTr_W9RjLm1:G;U+f@[LPA\"F.Qdk-uWa;S?-!7=8$6-[\"Dk2\"<L^X)X-&V2!=MmB^j/H<4/fE[u?;B.CM*p^`&uL#b0CNip7(`s21rc9\\Gf^<Dit[q`SqjY8k2M6%SRKh0E3\"jG32O)?`GCfN:l6XE&F_Zl6M4cYelJNt-kYl^S.<B?@1n:V+)k$U\"q#GrX]KlI*Mk,F2r7HR^XK2TU(2TlhQ?9]'k-Z[Z5c:>H<C:CdtIF()b9j`se>/!GYF'ob8DdpCc;U-1:?34>,4aAW@eK]FN;VL!BR9>C>&(R\\!8']:HYJ5`bk7WZ_,-#Wo\"B@#6%,Z!EAm9_?b'@q?ihDC:HYK!c?Lg)jn]s3p4oo&q$&P0G9LJIQoE#%&H%9K0JNTrECP[g%it3%1R%8Jf-:e])YDm-@ZWW+,%+\\lCi8P?0:\\NAAQ=^GA*L.co]drC^J.mUmj,_BmS$sH].rIbW;h\\mBg9jb%[b#fZl7La/q2-OGV;QoC(;;>1RiMR,<`[?aZK-Rnr50Jh3$PB'Ru.l;aVVE$\"f@k67V4PK\\&HWNU5*H$+<ub\\]^4r8]\"?')#.lJK8#!Arc8*nGRb/BcdCbuY@Ogb+aW<T!\\5Ako^HqD^)20jHJUCoT_/)eW%P_Yp;M;2\"1G#^`N5DI<9L?'f<Y:.fV6&^[N0lZM6O9'O;;Afa/m5V='\"d\"W:CLR#FkF`roL@`&CZKhc(9pRS*-,+>EQpt..`l.N\\'L>[4Gh1Q;(^lo&;%A=<3PB(fbo<0S:o&Xm(Cgl[AQDf41sUcCY?a2A$(j@S6DuVoZR%n[W)W*Q,r6XY1:Cn]:#=tk-<Y'GQcS+A5#6EkdVqp>sFO/4SfC?K?Vr_=;DF^o<'9P#?nrp#k;4:.n=!E_QPlQZ5*OB*\\jOU&AYi1@1tqibbN?W\\:#!kf7BGd@[=+o^q#i\"Pk(E6?R44cTA6j`<XSBKMoe^^\\>;!pC;0/X$VBB%=%P[[d\\E#LArfZ:Y912lI*gD9%K_.`nJKPYM`Fk)4O;TFrj0XlUAe^lj4lXLLKW_D<`Mq41t7C7#.D..lmUi+e!7uIo%laj\\;OD2VBNn0DbX]3?s%#)5BBfHL]gp!!<ALSJO,Zjo#-mq;=\\9bB%WDRYV')`%&@YR-J4q\\+9jipJ7Ang`t=?\\',)7;@:mM6l%t7Q@T(cE&&rCQ:EesB2=24Z4faiMqX>J:o^+c:)K@C;>Vaq`jLm>+bpA9Z\\%8\\K0?94*=!66HI'Vo;bkd=lc>59TX>^(Yj3R^>jTX\\Em_Ghq3QXf,RjtP/H]_.d>@\"8hk-]t^:C/$(rgMoq7e!:0%mHB8diOSI%O.t]<J%*ZiXm\\%&>O0CN/IO'Y:pBI2't\"/#_Z_4*4$Z;icl#nWHk@N%AJe#'?M9qKL,,\",%:R-$jU-5j8Q\\d*EC8qYQ7S8NT;AhGlm:9VA]h7\\VkeM`8sqbXnO5BMTD&1rrD0,[%'\"i!W`C8@l'bUIBDh(3>^UT7924HV<b;@:pPbKbO&L!Vj\"]GhK5X+j=tE\\1M(BKI<sK,(>]&n__DFg+;pWlAg`GnJ8kh].8e3f<cJ^Z8-IfP@1M.Q2(D9OLpd=8!)7(0.8mSA>)?]'NN=kd1DlL<ZP]<U'+fsiVM1k'fBJ7<6U)Jo[b=OU,?D1R=a/ruFW=^Sk\\Cu?f4>M5n$07%-!ZFhBMTK-\\\\P;)#GumoH[2p&(>q?eTY.inNC.k8mqlg0I`S$ANm(+E$XYBpNt\\.>p\\PotmPpTPa.NugRa7so8%cU0>f9u1@U]?@aV)&#]#>e44\"&f\\5Ko;kJ=Pr).13qrY-<k`q^pk>/r[-C8Ok(1>DlXsc#n\\6I$'i\"ZWtae\\:d2%%;$o)U#aj3YqZpp%-#ti2L\\Ajg\\D:QY*PE`XrBGGj!]sq;N=DU?Z0C\"B9(u6MT.*S!j3[NadN.RFt7<'>$0NYe@.K^C`\"YGel:Eni\\PSVISd/GYHBXHB*3!l24?hjCG@OKLaUut?kJ0Y!N3AH:E>YJmV+Q&<\"iLpas6$ZPjp]dIEa*$+#/FWjeaAG1#T.Q@%#.+6LC;Ef*ka$o*?UqT5eUe))[]L98c'<1N,.>_BpFnR$`S>ZOdFDo\\%<b\"<<]4=<EXtderd@M^t$4eVuCK<X13NVeW`ll#pP=$G^<8;fSt[MXqppD$?BXj!N>*6ccJ>1'7#*BZO#-fnP]k&.]s,>tCP5HMY#/dR[S@Ni_Vh'oLI:-=AWGNt<cd`b)g+@LnQQ`)W7#Aso+4AgcAB0s\"jbM@LR2FpehJ(GVZnc_q6&8PVl:-iir[:9u!rIF#E84\\c-uqLNiQ74\"G,+,XVfE>,ICKe]U:[Yq:mXKP%$brg\",Nurh2\\X`[\"N6dcuXa-tCi?R6!k%PF1]\\19hZE!P]nqm[YYgm>5o00iBT0RAtmWFs`+<I!6,-9BN#-aVf$&hR;&I=iA!.f?]bYa4UbY2JT&YD>IN5RqaAEI[lN'jX?F\"r_L#XLY.,rbH;7ophn'3Y7MG4Zg^))(aBS4mAqg)gtL.t4g;3ldb`XIN8/r.]Y`UAi9YVX?U;-H]Hf<HmuOoi!c@Otf)>(oO45YDpc0M)dCk@9um.X?BLFm*1J`?s\"sZ>YSfW-76=>+s2QD*rnu.Ac[re7)gFs[`3r)_RY:CI77G>e,foN`[3DjEGX`@L9gIeeAfGr+^DoBb\\1DS5K6JE(d%jU%)g^=1K#Qs\"cqXX\"QL-qN(:\"'ZfHN>Ldkgm\\:mC$rgLRBbZT25]Op5G(R?PEdN`CaEh,1]R$jE*ISFdh.*=#^n[W>>Qbc>Qij-f#1@3.KYk3b%'T*%B1Ti.BYtQ5Q>AH-d5Vk-OiX[h97O;T^@.Yt;VIER//!I/qAn)B'$^dYt+S@X>>OPPQ-!WZu?/Y8VWo7X2@1s:kR[NkR.h#j;Y0ir2K[7D2$Vb+;XsPBuL;IB;.lEqt)c!X>.\"DFO)C@\"!aKoi1BuZ\\2?#q-.m/Au30R34iR)Jobbl1b]C,e%]/F0GO?Gl_B=W(\"oGq$60/)(u[=IhMY>u$IfXMuH@X96r>\"bC=^iXt+RXp$![1]7]Lk$f`j4+s08K&C9Z-0R@H[m(^i;/#lu@]c/a`oA]i8Am4WRc6<N`WgDfatUa=&G_^c,(3-S'3n5TAFHVDc=7j$@PWeNC-mVJ!C#OU=gL`#_;?#+.q-NZCB,T=HXSmGD$8`0CsU1P6,5,*V+pefnsba)kj1nY,*SOB!(He35gUL/'6a5@iWoO8Hmpj3MDfuNj3S2D@YRG3$(YHLJ8k_9`aF]bfrE*-8<n3IKl5olr\"=p,rrA(X_oAFVQJr:gNTM'GnM)bS4Mou/3Vru?EB^-l9ZA6JbV4Y[T^b5.LE1Z*f#\\h@bYP0*>sT_<K#Zm)_7CFm9tBTLrT7^A\\Y\"s*,b9@_hCD4I'j4[0FMtJ^WZR'P?kJPN(dDT:*CRmi)46eYoE#P^+p\\=iaIBVC*'\"Q34W!Aa((&'X?G(.UWW<HZ4<W[e'9dW<Qgr`%*m:N>=W/tJRGos;$ad-oWKU^Ic(Q#BLX<+QOctn6nVk[d+tV56>X@FRjsZ\\\\C#l'hg/gtM1M7l9<G[td>pusI]OO1Mcgtu!a;I:fY26C-gV>YKfDT2`6EVGO?UBkZ+?:o]=,GNKP;<:&CQCb9!1CbpIE_jT&aQMURj5'M&M.i*bT;DT*^'Y7eYR]:R=3a&e*_)Q!%ta-(n4;CNjLCG$PoTsb_Cd`dkSM#BjhB![8o?AY[8Mb&W]75!RII.k%PPaFG@(IFnjPnX2[#I6PO!>j.@*gh*amB><cR<39)a&[_>;TEJ2UaI5K12VR):;?iL,P\"VpH/9<O?^Ys9ms%Nmc^9U-%>SR=jd-0j&uLaH_G@*Wr6;1nTtRBC.tJRM)RGRH5j?ZR'U,)j`<DV^!,=5($j>)Q;#9nKdfOh.s\\*\"F?'U%8Q1,E;8iM6-\"I>CZdAQDCL'NH6dGM1Id)$t1lIM6EQc&6Gs<G(]l)#$@]K1CE+G_utAu*tti^=a&0Mb:Ct#5P]<3TCIJ8N'TZOk&I`-AWki6U5aj8aR?6fN-^*VbUn[dKB@U#pmbr\"KifL3.4.2h%[.GQ@L&bb53$']Z_TL,;o%#*J-8&,(lRM]lJuI&pf4r@$F26aj#oM>Y'ugaE(i`<7XT3'<5oT46]#&q3MEg=c5:qh]#&G)TfJ`aq*/p6qC\"O%()YL=a).Q06FiHb#\\!<2rFbiVaMMpQ<,.g6mCN'Z0u+#M-SqCSEIWj0<U.8T:d*?^QT*#6eAn:hW%XRlJ?K[^eBZ94[j0*'i752\\of.YR#GC]=*'\"l5\"60E=orS\"AErQ,FZru=5r^R+<FaehZGkPs[P5C1.`!o(0p+p.g&<04s2d+J^5\"*??@UL(PR$`E`/\\=C0IF#6UebWniSGF#FD^)VMi`6.#;DB'%/oJ^*#flNU.4^?u59P@D:W)J1W+u>4>VEInjQl`/^tJep`$5k&o,$`!&P7mS?P$$,nUgh1qLOGj;67g\"1,)M#B+Qt2*CsndX1H\"kfo'_Pqa5+SljM6#^QhT;>[C0f\\KFE'c4))P__iW\"G\\2L7\"nGc'PHY-&)45qd&a0SbmV=j2\\&3!<fnjR\\,d<>!nI%_HB/;>HM-9Z*j@;A<!%2WLiWX]S&'r\\:qK!1nNk_d6Y+*C@5/kekjp&WRA+\"2j^1$Uf5).F/J=)rXLcbn:7OH-D@M(Dg5\\=Ho'R<NL.q#Ts1Mk;Y?%\"_<EZ2Z0-bE:ur/4c^q\"ci]Oht=2i7faZHjcl_#gDiaT-rc(KlAXjMla*!T73/ri\\3>qRX(,E`UL-c]tAd<1BfQGa+ql&-Er@\")oU#/kTP)Km42/sNN1p_nVeNZmg[28WEdnA;>q<SG-G(HFmV'<do\\A5R.*eND(E*RN$`\"AJso4,gC[Z>_;Yui2<HU>W%LeiSmGf:Qs*m\\VLMMC)SGc[-ap;A4@#f(R@3]kc@%U:Hq3o7IgnIcSjf&Ue3,PMVDkMV5FJ`h=tpVYau3Z5!-gD2B/-9(;u*_.35e99m@sp`<U6g6'_(7hXBCte\"7tM2`#mF^<f.OdX%e!s0f,5SXs.E#kL#'Xo)iCg%,Y4%d_h3'%+mD`iu*ACW-lKh!eA*B-?*smr[4+p/DA!Pc@%mi1G]?U->*uUKuOXdUW]3.JOu`EV$:E2@V,^#N7aYEm=H+l\")..ZmS\"=^7\\b4Q[)<QF.#VLI0R8AY(ZbLVeN.n@G\"Y'jidKf.&:/dmqVnEl#Jnl78S[4fjqC\"S@L7mP5V_M[R#YTW*XD2:[!Qug'De!.4YuA)BLj]9l9\"DJmL1-\\&V.EPOF8\\71MhC\"%j36U^DOnWNT-J\"cRj&+&$Ui<3V3Oi)>$^`>9h+79^H2s\"lEemqjI)sT^`bE]j!.G:[H@O%^^B'>Yc\"mN*u;ULYj0oA&9#'+l[l],)AY,4Ul\\-Gb8qFo00$ZDhoI,e?=q?lRN$^;2C\"LCsT:l\\W88-I??eqcGF%9M&+Epr0LXj0abbfLVUp-;%JMf_\\1?r]\\b+U!j+%DKdIu8c]V[&B!H*1'M!SLSFkeDg(=b3hDSeI`u[M\"&W!i>,9adWh?+)82t5KXE<lGfrrCXk:L;cVqWD=urg3`NS.&1Lr75B,*`&P*F6JPDIulQH:\\(cRI]WN8PNeUR)o*^JEn@k'JfI8N11kMbnM-+h6D(>i&X^h!ej<u<6GZaanLA)U6d\"\"_@@?c-Ah[?L!b8s.^+n=`&2p1k!QanIjq0dRb[u)35UUA7@upn9*o=GI!86s=_CFP4(jbfR!4m2d?`t1fZ/R+*^mi:60HdM:nM0<;=nafDN)-1C,X/GWNJ<5K(X,h:hJX@o1B\\q:Ad]qn4!1><kiBUlbt*EJk&1@]G%*7$p-K$r)U5L'1E*.I%tt8oTbs68,5nfXk7K#_Fsdj&bW.EE,VPcTfq2*cErZc>=q!.V>&P6i4p]j('gj(prrDWLG_ACmT2'>!6L@ZCL<q3^0F_G-JBWh$@Q9ei2(RpI\"9ob*Teg.h?9j4^_r>87SACES9*>0IeEO%ffI]0Wf-=^r.Q*ZKJcK93OeBi:%g7u#$uKD)mF_OEQjO-B``UdqTAa6Mbf4&cc*nrg0G+_9MOB@3K_g7fe3l^rT8QJVN;<NeOXs:hN<qaq=gZI^R*=^m!-J$)aACV5jH$LNL_R]!%*W.:W=YrrNBI\\GjGY1Z#%JdDdVN5<^jtQT^bZaUT]T^3q@sh^!'[,28O-1`dQ?N5(57l>DQj`t[L`$2l&0/:^]RSC\"_k%;!76\"N)XN_`Th)5Or[!q6:43Dl!dKEr8Vb@p22[9ccT[-&0UP!0RIZB[0-2)4!'WVuO$Pt-0`:2:X4phF9kX&1$(*IpZT?(3&3-m[i`^e.e<lnsM2t!6K\"ONJ4^^WQKrp#/+sG(P&Ap<gX:bBU]k/ga]oeRp;SeDp:In<2,OF`N4-PZ$ST\"n*&a49jl)nD[!.ha/-^-T4%1j]iJ0R<+VJA&VMDAQ!2;#[\\(5q</R#Ni-AIB1=M(3m+)pt>K1I!\"2>\\oYVC9%(UH\"\"-hq+ThtGjDZ5h/9D$d6:@]`5W%TKlQA;,[pk30a]@g]#B)qhl-/3-6q-qkS+<f9/:<?C$\"GkA#Y>J@PVN\"kX=!46M'Vn9L,o'e5p?NXh5]%AW8E%,&1]qSmW+TN!:6]2V9C/j@mnlM25Y\",Q+=u<W<&g5'?C^d)GV@cMjjC&[>G7$*e95fSQ-;0N)-,pm'M<aD;P*jtP<`q?`\"25+rX+5k#=tKn\\NY9_]/)hEVpGREQcGAJ&\"^`;5np,L@N\"l&>I'`\"NLoQ.f&ifR:aWJP='q-8@4j\\<UfMJZk:->iKBP3/hn[_;]\\p^_S/LQ[[*tjU[U9Qm\"J@8#J>.oFP#M-?P,JU6p<n4W$KEBo&]Z!%A04^T]-)Zcr9<79_sCRc\\'n1rKC1L4O=Gm29mMK-FsT5d3pNoYtK+.W(Lc&;g$DWVjWiJnm*%6?S3#&_rbR=;ffM*(he(])#nm(bC'(4W1VrAo>p0UNqL9EY&^VQ!d%Hjh?J#=oSJbE1Ci3+Rq6P-R]')jZd@W\\:A#oI*BpO:UhQ'\\=WkC,$)>#E=2(7_r:liAf7u\"cEhLG$nF0%`\"m[b#GCSi`!=bQqBm')5(rbS9R;,5IF\"kZM1D927X^qblPPQNK93kVE)Dq;2A#\\RH\"Yh5/V$*+0o<8<S;5f1nZLadq(j`I-6<LYo>C4A=?aI^42IsA]\"B>)jaO(Sl0(6*\\b55]9J!F1.r.7$<lEKT?=6\\hSn>;MTOJi_['UKLp#mNcbf?Y'Q<S'3D3L#mb6Z.fT5u'4FcUF<\\noW&YMhc'@6_OcJDqXR2IS<[XS34J?,C5/Q5%n,f.\\g(U+u5\\!r:o0S.#FdT)l0c@<:A!f>IHPoZ3Qoo;Lb!)6F*TEA]<Yg%6X(@2XU3l.J\"fF*pas3Je!qO#VbJ4pFCrL11;j'b_GV-P1TXp#Nh&Ym6\\(`K.4uM6)%]S&3P6TM6bULWS3/(kY3l:oXlBps\">HfH(qA!4HK^Mg:9CTP+fYC%j?7B8EQBp;bC^]\"tf*(YBMm+`M5V#[j(mkP_.7WdLc?O!ZEtdh<:KZSN.dJ'ir,&O'#Jb[D5uY_+W1H]5CFI55F+qO!!<j3VFdH?*iWf0@1HXc]!\"[dYAP=MsE6RBEel5ddJCK+LY:-MpL5IoFM-R(a_P$[R(PS4,F<`lX9G0QGWH7Ka2gR>m4b%J?*hMR\\T.^ka>DSihY5<.--]\"t.psREQ'BgG:O.p&>\"^U;K1VD$P]`be`:U)V%u%gQXm%i#p91KMOBL`&We^f84's>1L^;$3&W=VjWD9.jQe']\"k%u6]GIT0`i2>6/leh`6QgLQY!rE]Zk*E4q>,T&.Hi,CeUgqRnLh5VT)ck;Kmq`Ao_oY/3!`p'MNbR9XV/@E`mBh\"hl<#Vpk2gR#Fa=[K$t)R=n8Xb]oPoqLiHt'se%]`)OR30e6fhgoDLEd#!C>T@/JJ,@V9$(<jd0Ij!)X9[6q,V>.*9n+(jko,H,iE\"TR?ngJgVdkg8G,:?/YDHK=FK\"RV;0b9\\J`7>XHk]dZ`+9H\"Q-0tmFW'c]<TGai[j'W=dM8+t1BGqJ>NslQ.i;Is4ZTf]5-^n%+TBFunJn*/QR\"TeF.aR0g'5U@_jC19+jaRGU`;:Y@SKAQg_rbSC=shC).JhYSZA=8i.$ksWUr7(9fDpLeUAUlrZP'm!3J?BlB'<EJJ_\"+t.rnHk%*+C5#k61H<'ajPl..^qc8BBfI,/0D0nF#(UHg_r23tZ[Mhhid>W!T<[dA].f.t/Qasq!_o4-]2EmL2!B@35q@WUXHV.E2T:SoMh&:-\"L!L`UEVjDsW)25O(a]is)fk9*[-M`X01QG!Q]W`GEc.'1C$mB4q+h\"\\Bpt4P:D<6h0jJ.]%b7C@XD1S0B)o@A`k\"oZ4#lB-7gt>lQ_Ls.QORb(ujtusl=a5k'^An<hV-.$grRWgFd5AkqN6EY_<4\"&h2HQh./$H0:lO,^(AMkKD3Etat?@8f$YZ3YI7*Nlki-n9IeHml/oZ[=8kNlYe#dZ;uT-h\\94!pf#3NScmN'[i=`386''5W[$QJ8A43GP\\?/JI4@5m(rYG4B(\\qW(g[\"@;#*ZQS]cWk-)]lYT@$mNMinb\\J51,V*#2^pd@c=Bq\"gR9@rnjAmW(`PI)a\",X_r?kY=UR)E2dQe@JDOT,<[,p+SS3IX3]IU.YoQ^3>IL>XAdpCc\\*?RY8E+0[kW9>b\"$\\XF$oBB5,B+0@nJ6mk0T#Dr0`#7s-T$&@sr&J9F*:T10IX'+&AW>HIGem@;F5#k^)D:fQWUKMo4\"%522NKJ#OhKn9pR'u6_>jb'e_I?og></49W\\&n,m`+,&SW06%==d$BmkROMUG=H=<g=o2\\E6ig^tXj,6De6K\"@M0,5YG6hgaE)_YJS5MiXKK\\lf!(p8'15p`qdkPZe-Qt(b!tI(D4Zg)6hBli*\"\\q0pj?LJ#_AE;djlKO$Nc5a.],567-[\\c:BsQEAQ69G_BN@dUsc=0hrn$8Bt>hG1#qRn;GE(;CuZ+6!o.9:T&UGA#)$hJ-iIorr>%0k^+@o]^.?.A:'pM]IN\\nJIege1;PF<@50<X8<r#1pIg91YrMBAPcoYt42<5jcAfq+:qnSM\"@o^a=@R*%T;cPoMkV<Y`rt:1/4:RpRLr1JBQ8Kp[Xm7i#?H^l0oF>:ccCT9g>PXXK>dYZ6@HYZTB$QRb[qda*hoEZ*a35$^/\"HVj9,f-+YrpN\"b_cf'&gEQM1Q6ZP$=?m1Du&X0%4fuDFPS!Ph:kgP?^5=g(GGT&cViP=]T/QpQo;a\\3iF(@(!DL2CP-6*Pf\\'.DTRL2tLM@G#p0SlD\\q/hCFi^5$873aI/?u+U2@L?oa%3`rLW]P`8oI!4nLMFb:[B$TSM1&JCYmAQ-OR.Z'nj/.p3hUR,`*BqS<C5UY@bJAmF^<h]Br317_/1WQA?#W\"1iL`1%h1h'r+=@B5'9mHfb@N<R-=S8^fW-9i5A;ocZ2IEhb)0o)pWr/nNcN$:>,XW!Apc+`%D7ib7Wjutl$h.pqE<pX;kO)RET5XdAY[+',K8*c9P:pdI*6%`[fZbp?^OO>1JTGYC#+MJkm.`K<>-%H\"jJS23*#3,7)fiDjnZ=]bp\"$SMBin<QpcYrTD1-BbApY>NjSo4IJpgG9T:0&f@@2c@bfn$%K@B6+S58c2.bH8V+h67A]$0;>p'rJE*QlOlalQgiln$/b1Sn5fCoq:FZurII*4M\"1PqGZ^a_LC'jXSEa@4>O`Gbnu0i31A-74\\6bYB+Q*NZkT/n4:'n\"YOOZf<(@gaG5*c3mPQ,CGqa%7^5XbY1h-LFMu&J%C)1L43fgB7V-;rb<!VT]r,7,2YIK!*-oaL=7O2QhIU24H!XV62u^1(I6mN'JGE/o=SbDLLjXMX%o';6aq#XcKPubg76=!Cj&7M@==c(G.X\"kRg2YktbY8\"KA/2A6jX4SC`eh:@<$'#t2k$Gp8i\\86iirKd^fQ1XbQ;=qqq!Q%mLCJNQY<g[/81Q\\Y!5-b^MJ'D2;*&-m;6QG</!mITPha.fP<(^YXN19r/X[tAQ`(HBdKg`:mUHTaL,T7;,&QpZnOr)XAGQ3Nu3DV2o:4<\\&3'`3=T='bTdd>9kWO:Wdf]t:\\&+IJ8I0f#8\"8o5+bY6D=FU-&T!qR/u[E#SL8nkfk/euk/L9'B#I^9O%tgSeh+/>2Ytbh/n:q__S:eJ18>:i/?CCBT7I>8!nFFY;`><W8QDcurGhWH[ofG/)209C8/#J1I@uP^5Pft7@Ei44q:TJf2J$)f5M[^rIR#:&*bC>!fXOUa[j79BJGc#Jl;.E[>^R)Z!m@?AnHkMHrr=u)76dru:<`J9L$7I71D!5TJ+S;<OQ%pdLV[6>bY37+&Rg5[.ltj(<h3?^kmdCuG0u\\QfGI-k&7jc<g'$;Iir[IPqb$9:!Le@N(0?%3<0=$_,=_\"L;m#&fY^(j)Qc/5\"*\\[)3a/XJ[Jd]R,B2PgJ9G[<'XgHt@^+WbC1d3+/JT_4%.`>@:%Af^QRr^=n.gl'T3*\">_;`M9!']G'WQV%Ul59bPQ<RVK^%Pgqp9ep$<RodBCR)I4ec6ka8eA&*g\"pU\\rH'fdoLlDCgHpFpe5hfFaYWgNti]26SNXT<-OF/3rfeZOR-o#t7*I:/^:aPE<-RCbX2M1@1BK3O3`cNE:PZ.rAICr&+Hi_o.$7B:;3g+7/=9+*B6JrW&Z?5D7m!5>gX**B&]3/Xe<3Xt.$qpe(e44AsD._Nh=;nh?]0fd,K`kT1ZM:S*B#a=5<Eu@XQ48^#=Be_E:=`U\"DH!PFoi:*^O7I.R%+i<:!R*`ZF8l6On^Y@kl=82qj>:J$_u_\"o&<+O!bqf[rQ$CN?pqksTE=[kQ`<h',o=.;t_/@^qcE,%GQ'fJo*_A-!Lkb\"^S=__=dK!1=\"A9=sEY7#WFsQHQ4+kT>^nEGt$S91^J4$[J2FQTd#P)/J$JAnTOn)ohWf?/\\_&HG63s*rh<C1KN^m,G:gL8:YB!<nlfI-;RR@GZCC-FDVJ@,j*pr%hORmC1iO@E0$r.X]8a+682j\\BnnjMl+tf&D%8)GWWoLVsko1?9jL-^t+j(le*:?k\\@6`\\L42XGdM,>S*<oILh9t#R^ZA4*)\"%VeX136!\\ZMa2DjILdRTE^ahieLX'-u]\\()'9[+V9XH;6\"(O9'M1(fmB_aPSe1HS(!Z0BIPHq($Lj3MWNH-_KJV8d_L2=6HOJ_uZ$K+I<3HGeYV\"rB8Q:biK6&7'k!1g7h7<`j?(OhgrC,0XM;nX@4Ma26Dn=l?pqmm4l&1R?5i0YSoF/0$]o8)^^*N2-`s;HLp88Xni[[,)JVaakS<A#W&iJ1RqeGn=B(,YG.Z._[fWT&4-;@+WtB`Y'VmI7?5fNf%\\=jeI2LNc5K$54_XW=-=6B9$Q%eA\\$L</G!X4>/:5bRjMK&Er^GfK\\<9G*Pi64hT651Kl\"W_.EfL.6h;!nf^(Jf;TNfH4FTEjF,3L2SF`,VG[Cbmk%>9b+5Lc;R7bb/Bs]fa@'`j;FbFTl[E=5:,[bFGZQ!$BK,H$Z@NUR+K)f!4/\\4Dlre)$g[t]KsK:/dcVc_%(BrT%VPI>p$eme0r_o,Q6)'F$0K-$>_o]ls^9*71l->'5-VkdU.1fe>*>X)B0\\G0.QY4sS5XAF<!p8A&Qc8+G_*Ar:'6/(H*!<W?=;_7pm=:83L'p__;Ccr]=5HYZej\"R[Tr+<\\ca.J2%#%hIggZA(>@7tF\\fnHl'lEn4&pn[:3nH[2iVplg>ia2Wb$kUX:K'[',%=VG\"(aIt2'?&;\\=p$Pd[*=KIYYN=10cUN\"!2.iG?63M5.m_0D1aisSF:A;?k2on/=JEkc6:0$FQg5/.UR$2Tf_4Ap5U1ZC\"u++Io&MIB<XLEFZGUI\"bUN+W^$TaP8&ih%K488oii5?b+0%-j&obL0HQPeDonJ(+NV6k<:1F]6q![AkbSY^tCefKPa5OH2Ad^l.Y!DcQYc-G@)`'ODJ4[*PJ!onT',-DS\\+>IH_^`iF-6Bu^@3'tr0i>mS/K2;nlOYt<k87B1hKD!inOo5Rd:ki\\7'%h:!(;UdDmiXj6tt'b)PrZ,CKc_5:n^M42SOa(R$smYYb`if2<7`*b<Ah923,k3jOg+;H\\H>trOP,PH*Wc9B\"75>KZa!SeFs]VeuWKjpR$OS0F<dK`5Xk@#TA.Rq#W*'rr>LL[dB^<a\"1.7%#mYsQ7aAPb++pG:<Tsr)^%o''sS&$2sY2YaJ]_;;q79-1.P$U:n8Jb<jTUfqG`Gb.g?^K'=#MnX16k80l$3Vq,\"qNGY6m2Q-[!KajB(HA,HQe`6;ZN/gj_1E]u3\\fFZ`dK]snrq60r:>@&MLf>t/V(Kf_B@qIU(7Lc]<@cm_-L[)+/8$d8<#A'ZaLndsT[)N;^G$Jf\"66gbOa8J`;#k6*jB/deh5+qHfn:U^.B!+\\/2j70U'D70R,I[-T5uT7c'Z&oI!2F?pU(bN5Z5(j9<(eb4p$3J\\Pi8GK-,`Q1-&P)XM3Vf8$a'[6c:cft!(-l14=&Q%Wr8V4=EqX#Qg#=)-c:KC'd%Bl]I733.Q5Ub\"s?X5)TTsbf=WREQ>gZQR?%]uZbM8^d&&2c.eu4VVjE7!G\"&_>4%-D@@qHPQq%.qM^*/k'r,MKLM4KDL+ELa=r\\rT&>EF&WB,$T:Dianu@.$@=d_&]jC=H9\"#MB,6F-2(Z+E&49i]5REbgS@>XsShFGg<>$#[o9\\CpO7+_O-UIYP:Lj_YSdE,,nBC+^h'Sn-C+<fFT(\"MmQ]JDI66>::QV+>>DVaC<GV]!,TP@XKn91=[`7!r5fhI>8CI1UMeBn*TtMdpe8Z:T-qJZZ!cVcc8[\"#6l+a_@0>Y%Dd*]=)4[VbJ\"KA<XBYp]Pbf?q\\T*U0o#e[/HAH)N'5*beY\\Y6nXZ-op,Qo<uNkS\\`XHauWN#BrP0:8f(8gD?R''2r)plfL<RlDeC#E6t3n^A/M@I)>P'5koq@U_3G@c`F9!KH5iH=P-Wb$HO@2>FFfDrIq;c8eh(`2q;I#8RKNCRr&]pPdP#[\"+QP\"tH@k'-.Kl.55mRX@auQ58aJe[E#Qh`!7u`(W%T<7t$;_6u8mm492V\\Q7cQoUX*1(o,)!KOC`1$fP?;fC\"QGtFrG/7aKX<N/)OHg\\ZrCG)!Y[cQ%ecj-Y=`?M0c6>/d:5REu4n)9$4W9SRuRM#]0<VNafL2q.&_%@O]N%b\\o3_hDU)NA.8r!]V)EK2u)7F7ECp0\"O(E#YsiN\\9H2S8o#gD+b&u\\E(0[/XjqKT_`&JK4)/S<p.g-4H1'HkRVC&ncW\"'9&$RKcg2h^*?c6gCeb$*8[R_i/m)C:cAaK_gn-$8SgThMc0E=*D#&W@elrrAM;9<^fO?5cq\"iM0M\"r_4peXb`r;kIK(g^09*YNK5E%@4Otg=;F/\\+C%XFE\"&g`$-Y'0#BNil7Rk<*Zji[BT8qc]l6;8+SR9,dS>*Fu>6;rG-%H$2=EV_.`so*#fF5W@&Lk&l1L_^Rjag-!jRb>OZB/.m.5`Sk_a?]2UG,YJI\"_M\"2jhg#SjZ7G6U$81q3[H$2WRds)rs1j>t2P!neNfDCiYg.&&`TK%ig^5#?cI#24!J=9@!P;0B-o_ga!B*]8Yku6J*^0%Q_c;@',+BX_>8]j8IPV1(5oB!U'I_b1!B>BsDGI6f@Z]^,k#SJ+OosN0\"R+>6V>ES6G\\%Y(=c)9W2Y#J[$0W/0MI'0S:.OAUcjDAQB1iMRk*Gc<FBHVg,:!ZU=9opP@bPTLU-\"6]j8N'0Clmn\\,WtcPkG>D<(0d!716>jjDd3Z-m[0QTm32@2OeUI\\p[URh$AQAtW9#rjpI#->KL:5hb'Ef/I.>17R,>92G.60-sZ)?rjD8N)jY[C_N^&Y#$h;@=3iI&,M(Aa_bhQrD$\"\".2XVh7Q;7/$(-t&\\^uXW>T'fXE%P@,\"Qf!kA^O)mf#Js-Ncc*4G@ni'c)Pm(AKk,WFoGI'b5c`e-MmhDS%4fcpB8E(=dVQgPR;\\(M.<fmO(5]LfE\"%m/m;FNb/S)6BAf]\\r\\_>^Ra,kV7QcX1\\LeW^KGX_j+Rgk%3;K<)[;)2=Xgt$M>d%r6Cuo>CZ!,->m+)\"Xfk.2VK3FE<&D<_gP3++9.^eBUE6ICQ.QJ2\\S9*F7QR!q4jJ<nf/EUrb7/8)*m&b7Vf1Qo-)2&8*+I3;>LKI[Lj00UCN#UO2TA&5I`?ld<=&*C#9/*W]\"9R=Qh.MKC$HL0%C<ZD2Fb)`Mg,R<PFtIlKP^K%+X/It=4VGSAY[T\"mR1ToCXqtNMj%^D8\"LI+rX!N\\7E\"Lu]/W#Hu9A[mfC2?iu=E*Y_*sJ`T\"Me$fP+cI\"Mfj'P)X'(TLmE(ABtD25jWRW4FR)gD#o3BmDIPTFAR)KBY4GnrO;_G:LGGaX='d6s*U/jA:q-LuKtN$?I!IiWWD2C2[K--0!@dOUGd:p:q74.<nid-4aT6X!!g1t5aCa.3aT\\]F^3-M>E$]Xi$-]?ZcH'tOJ0mDt`CX)O1D;@QUg?FE!LJUnRPH`tPY>t29M5;Rki5t]KG+ZIQKB5WAD0B']\"5btS*hNe1p)r;d\\4YCRZq-K\\86;Qg`2nUa)/e?X]p^>m#\"m8SK\\\"5+<\"l=>R=p.8=br]VV$U]%A7lX.;\"ja\\C1s;D@Q/gbVs-D[U89MaP10Y(\\?=FCWV=G*-LaGd96XZXeXPeiV>alZ]SiI)Nr3NlC*l\\X-c#c3B%b?-Bbt5?`?a%(K_A$[+VAM%=r)VD*,!+ou!P![5INOQM/JRWAg5Nh_%tU_9-pkCp\"lo:`d_m`;G,4CdSTiB/&#l/::5D-r/D$BE9oI8`W6mSR[*PgebKQM.[u)r/rYi8hI'BaS_$=PK@$?BJ)E9=,>DZM^u<MCGQ@\\DPhT51/\".:j>`ZZf(QSARg)i6KSGh@Ki\\!sjTBa+jII[k10>r`TEH/<`+.f=0GX)hAi!/d.m>HCmb.,CaH8I^!*R8%?%GMa=8O!AR<sh;G%J+iZclJp*`c]oChV/%B(1Ea0eh@L\\9W,QUBd@nYcH$]EU$]Y[(#_Nr3J9`'f5CZ=7-p.`Z%3Akg9:u^D?Ma,q>gVpqH'>S/(#.)qS86Ss*nufn;nSn=mYG`9*n:ZqZ#t=B8>^<jk-j!07*la1aEFX&S^Z[&j8#;NRM4?nQA$rr=!:.aumJT$_32C2iFh1ZpcR_1027oBHG;EZ6kA\"9[#X-=,\\<Ae*Z\"Gu:nUh\\`:[9I5bX_;s.1(Vk51'4qD$Zm.8.n0'SiC*kFq/527.+\\^13-\\R39fp`!WMbF^FLolC6k<em2OC>3.jG\\i&p)fO(L,`NDgHLp%*N&UshJ-pmj`Zrre7dq0Ij3Ct/)ms2D6)/<89j8V0_O\"KNMUd*;[+OX\"j5*-bIIF:]klG*X[?/=]3pWP*=Sd]R^kqo]kd^ARd??o'lOs?DWM:8R,9;e%qb;sA.=s.qLPn0`7PBd926_/d#<8kKM&H`I%QS6AnMK=9&%Z=rM,Gs-)EiWFGb)oi_`3R\\)>;=RSJNTGf!TQ-UF:b:Ma[PSREZ9cAYCH0+l_F)!m-!Ca-^:33-\\fBPe.oYDh-L<\\%F-/A8@`D_Y22Vuug`lj6VZ3'<(:J'*j!]_[Mn`T#d+[?aRI%>e:R@7d_S)>,MiTs'T[XPu#\"3<djVhZD%3.*WW'0T8ai]1VL+U,#h*R)$m7-$S_gJX64)?)<dn&T#BL,!Hr%Cr_#0c%q5IR_rI*(:,RSePb\"7eK(`s<o49ekSJM[L+&`?=lGiAPC2\"TXjUe'Vs>\\OgoE(OMVY#XgV>,7[-@]q82Cg[-JFA<3/P`#g_m>W?XiOFbAG,iGeBB2gjuM,RnaV*$jb13E[&D%Q1]80-Q)OrhM.qml:oO04grT<)Q7Fk3uA\"\\/WQ#pZ4uWscHrBWktS_nX;!cC\"-H#p%c#4Po;cQ[AeWq'Phi^?N**S6ec]@#7[SLuGHHDGM,to0ASG[3fHS&W)mKKS(<d5dWlV_),8m-dPJ^B%61u-%SYar&'[X^..ue`\"\\G+cWLN$R`>jP;m-9[g5fU3.q!3H`2r%Ro_TZg%11bS<TL$*%oG>?$kiWXLf/?i7ir@7o)Z!X]6AkNUDW+g59kq5/6rJtij0-R0bW=>puflkp`n#Xf$OU1OnMT#;m5f^>XHZ06X!'(Dh]jrh*E]A[0`ic^e70nuUjOb1i-L\";,p(bP6(7jK*9#mTdkZTi/`-Z6il=+dH@bE<7?<66Jc9jtl[&`P@@.=>U]Hfo`05`(-[!VLub3GJN@-ElY%97\"UWn9V-MK%;^2T4r?^ibR$N-$Y0,(*fQgPGUi2nHn7AL50JMQIC!\\GTsA=(Y(f;IsLWo.ucY@3&3ijIQupEBgpu/?<A@?(\"QZBaS;oR`K&_F,=Ke$SYu\\`f\".WUTq9PGU(\"moo>m8<S/ga1bm::I0R.?2N$9pT4_1.O&/KG2MY.AUhnGX&a@5K[?\":90kbgaT=&-LE>n\\US\\9*T?8E,m!IHU+P9e%`OcHaHBFuhL[IH54nTY'B;lDu46RtqJ4sci*g6JJp2)?pKo!'fTEtlH!LA,At*[_dRCGHgT`/;cRE--5l&M>\"tg]9cFkd@b$WOr\"aSi7TH4XuOoF2U%nbdDK@<P7G`4g\\.AdpapD_P\\gD?uY,a[/U+o+N:=]MW@S4P\\\"UN;c[<IO],^#.CTaH7qK-PlsB2H#9bC<=_B/hZJeK`Qafd`;^g`[hX0em`#ndo\"S[8]YI[k6=DO@meUn;bnTKu56k5WA>AIHZb09UY-b3CK->g1=*tpuG!JiN[W!0D9L!g,/G@EXC?-=lQ\\1BgO`;>uh;))d(#%`kG/\"uEh;O*fP]3AILj8g.mQ*V2A/$E&*AJpIp=\"rWQZ(#*6h]eA/0t/ol0l1U@o.::krr=DDRdR69.I)O2,O0U)TPl]tZ!+e4gWB>cKe'*eN50b6i?5l9LR%Y#5guo.e60<fQ'Fp>Q't@Hh@D<O,cdclb+YQQAPBN8=KSAA1hC)2f;^F%A3/g(i<A>P;g%IgFtOr=&6'(H]h_V)`i]L4#$5,?-=mGq'@nhtD*%8$[fs<D@d[*-B.2Fh!p1t$VKLk*`#gDPZe*3#Ve5##1[5h-q5&F6<mYe^P<r.K]-9&,(1`M[FY!i1:g@17Zs,edq%\\n5]HBG?c?4);AY)s?(mVX&^f^cXZa_k=_GOeed\\2H[B!b]'Qk?/`!'9)\"<&Z$l-@FJf^9Wg[HlDH.PZof:=UfU6$r=q6\"gZ)9ofG+B[:&/K(Fp#9i:AHir8aFB4QGs+X^</)\\FJl83qE[o.PWpum_Xb&%ABdL03Zhqa*98=6hqV3>rpL`Ga<CRZ^CG^^J?0ZK4TmWYe!>A6AmiK]\"1AaT,3FF-2O`e.]KON1$WMQ0eNf?OODZ;'Pn@i7b=o5HJ!bPm5,#!LN.:54b^aV`cCIj<he9jCA-h02,XdsFq[GOC;i92FI<(.,Wq#hGrAkgDNlB2<cs;80Pt:6BfA.X=(J(K*.em?@/CgD/ni-Xg-A]ufq'@0RjgJ6;SiGln;X\\4Fel=3eiFY<>Y97SB\"_?I^b3H'ck(HnU,k#f7>2L4ia^o]>`K#hL.OmT+m^uL/hgP\\Rm3@p6(Lq!$?6@*+;I@7[>MF2CY5+mm$1CbMoEZ$n?tO5$\"k5U^=][T>3>3c6J@3A<S&tBbXAkm/p=T`2QL$Mg'sOj!E</I<>AdWf^V!9K?).*33;X7(2T;bGif4a$+Qs/^;QLWj;JuC=^GL)`#(>;=`%da``7f\"V5'0b?!=07i(WGR\"#\\;!1+`]BFdbZDPV6U/2-)/04gn0A?!f\\Y#$4'qgN_a!W#\"]N:,DT;!\\gZ6<L-omSGmCp2O[DYV]n&<=bKO=I8m+($L-T/#Ie7Zna]b@XQT*pWQ2SS6\"4l2X>U3b0e:AMFNV,,ZV;dKHWuBnX$Y>%9We:ogq)b$X2b9JTr0+>=\\tA>,YEeUoU*SBA%8I6Fd?C1/W#4phE',E_BMe.B=MN6aL0cda;3=A;@hhGW:MuXaQRDt.K\\?9]p:O8\\Q.\\jHR3n16XJ5*G1p=n>YKGZYud\"-ARWPnRmWg@(`5\"SCG[V,23-QRlBeVaXJ\"'aXKJ^#kDd:ADGuE-q*L4_jt2F>'5Mk0CoM9AGt6ps></g\"CT1E]XRLUHU*8*t]_`=g`3rlmG:0\\.Y(lIPX(#&Ea;'PAU/#\"BrrA_&+YZs17q$[M)d.TD\\F.k%XD_RK:,U+SkrO4+\"L!rm>>t`&FKlX):!Y6tZ&hph+CN'@Y\\=MLdpZi'9'GgK]f&K3&uP0#E+^m0)rD*fd*#/Kc$)h(CWPgaPWT>,:D!m<*plbId;NR$^#lF9bg&`6-P1N_@e3fRC?8'reaZbY.p+>U+2PFU9lo+\\/IP#T;?UaiRQ(AY[?E>DkLp;F_;j0aiRc)6<44/$]'+M/U]\\\\M#;$[u*.\"Q+YCfE)`3'RqkC,6AY26\\dE)V[1e9N$.%j./*`I+K)IR\"3PjGSVl@g\"Qj,Ht*(ISm0r`OF*XpQ:8G,.f9*Rk(\\&PUlHSgNHM__QE[WO`!EIPN51*jp`$del&4!,,e_Q(Z&._;6FK]J/[\"ME;op9UM3Fq>&Pm$@,YiW^&m%pBu?siWmBPZOp^lY?J`l[i!p!I27,F8!L7$),c%T)6ZL1WO>E9!Bs,f]D/tY-/RHX.ljkSGkIK[/'8)I\\?m)=fWF5:WIGB+gr3[>/HD`Qk9f\"GLp1VeJ$Ol(epI==FkH/ZR(:@Mi44$lET2qr&MV\"5rXL*U?Ph)SpE\\(D2lJ_q!ICgb#`&3_G'3-H-.lHk0DM=7()4\\!afP3uZ#dG2MXYm1cE.\\p=7Ff;\"]o9UIW7B*b,'+?4]^bE^%;WsXfq$&;D5^E96f*.Z$,jRF,CL$'1a\\sB<[CkVAliE?X7EaPDELF%[Ynt,3,O(d16t.fD,#e1L4=kEq*:P4I7iqO*amJMQmp)Nk)-'RQ:C0QbGuD%hiYk!YDX3XM1DodL2\"f.p2l!-%!XR\";6M:m[K=Bb3_gb;GrB^C!#Fo.3*lYDUPM>pS1A?\"2Bo7cU4St<`,bH#r/Ghlq'P@DTQ9@*_cjA'`UXdA?F,i=)**X%[L5\\Z8q?ZABWBWk].1k#[<<;.(;O]\\`oJF].T#E1;S_;&;*m]o/ElN.gAIKt4h#u7#dpEn9$?O%S9s`U,hBEl=g9%=k>nT7G6]se6<k-45Z='M!-oc<6VK5]=\\gV\"(%];o7?t9A`#.[+9!1PdI44u[(Q<L*Y1=X\\U5Q1c5(\\-g'#B&A=2P(XnC@Gm<Ce#?RG\\OmZ^-FW[U-)2X\"7ceUlC8oHpCoQegh5Tf6_[*PmXrU4KjqEf>n]WfuJAfj-70)3opI!\\de`fSg@LERaupBd;/r]00-[[q%3&fQ<(#(IGVP,?ZtE^?*H2Nc&mk<9.eeggf5>J!66tebF`n\\QNTUS+=&h)JU(jScTR>2kkPBg1@/kEEWZe+'bu4TeqIbBkZriMqf1qJdCsZ#1UAGL_XE<(L^luQ6Rel-/Pk@%(<S]d.]W:(r_tk#H`cAp=:YLYc6[s.Le#\",3h:PrJW9EBi_$`0VE%V1a\\)9,@3\\tuPc5Ufp;\\uGMWWN2Nu\"EXD,T+@VTQRhq\"fb\"$&m,OMGu%+ZZ5e_EN?;6<VA('q(gO4Q[V:VltZT31TIm:CH2=oPmfh01r#AZL?GeOg4/c_%5ld@`sbf!a.D;!Q)d8qd-C6&!&QVZMq>5\"f4!Fn_eUi>A3jU@^=t9<8*XS8Zr\\fq9/kqT#*Q?0$\\Aof+^ue:_+p%ko`KC^L0KH8a1rTt*H<rJJYdfc$KS%ak7-lJH[+>]ZgoO<=LWF2q/9\\QMV*IH'MYt9c\"gZ*0f[Uq0S`(>ZU0hl[AgXs_>K\\'F1Gpr@q6RJlA!LMT#SlZ$EU(0/)@0PY$:]I!6ggB@$qSg/llN!WB\"\";]dNeOdi%n:(VuqJKs`<E<*BX7IL?J+#g@1iVZ&Yl!8,te0H,(gNQ/g&\\3T[@ZMRX;k,Bu7cr@D=;Fe]7C][YR(:?mt9)LUjfNRC6Fd?ldQcjbKnRQfYNIteCedbH:F\"`Nqjq.Hf1M*jg*TIpD1,&qW=(L<0KraQlV[saukOL)3B.Jl3@;_(FdQMQH@Q'<n&)\\i7TIRq5_RYT,@,%)^0c\"!8CEqn84o:Q)nm'_`Hf[@HC\"9\"U_H)s6?Aa`4lYIc.a'9WnnI\"C]Rc\\)n'2/F3$]3>_T0Sdc/$%!$)&'aBimsAkGnBs9W^B\\VQL(6+j6XCjU>YXWpPZ(I\\8ipIV3Hae\\\"rnkb/1O[03kX.23+Q7k+rqjWD$dVLt6Gmj68dj@q&YS9.;X'YsV]9:Ee)CW8pA*ELqZuP<\\#D+hnj,.WK/\\?eGPSRg:at\"2UUi2RKf_ATEuI.9D%ohou'V<rq#<KdF*@(bB6SqStYt_/)Jh/<A#X\\D5Y[gH7FH>W5f%*-,UkO]^OIaBQD`L\"[Hf\"4%8omC]VAC$icgi]YGEYLo[-$Kbf\"Us?V<1Gg:W<msd@8H;hBTJTD9P$8N7`3o8nB9g%NVUTpnZF>SLL%:PkV3SbSqm+oIQWfQT=u6aET0a;-NQ4sU\\u<)9n1CZ@HHRkeCat9sjUd$J7aSfR_ea6'+&L6/^0,6-LDs]'[?t\"&\"b\\s**ZJQX%(S68?6=juF]&k5YFL?Fjk\"p1OSjh*9t#ks7[bd%=W/$n#?]k$mgOTVmAd\\oLNpIEGW<6ue^Q4L;7B]$h/I-FZgVb:/Ht/(TWM75M4Z,!>rTN$ifNr$=:(qp(jU::D/fVo!r5I.&+o$Uf963YX^34.o\"%dpWt8U[<m*\"?)p]\"bLZGWG$^PP:[>KlTj=84if*<E9?\\g]nKe=.bK*l,8TP/)alK]g\\oA*B&>t2j5+C%Z1_$-,D@Qs9GO(u16^njL$/,JLpn9E[aH6/!D!3dST>k&<ciBD`24?!+[j*j3\\ZgkqNBXM)J2E=;!ilKc`21!8<.;>qD-GlLX/rRW4cm<+^p+3<TX*;\"L>KGZ@T.tTcM+Xkh4U`ouf;ObmG6ulg31Cj9Ga)nG`MVoCjJdaM=mm/:b5m%N['nc/6TW=4=O*`uYc@jQ26=]$;i=oies0eDg1n%q!*/qkGi$FtVU`=o24EH`6_k5scZ*F4jXWUU+-a]'0\\7_J0mq!lZ,l!?*JJPFaC.Dl<F0QT=:]1J,$2DsE:USC@7%jP.ESQJZ]D/0G\"tlP;qE)@Q\"HrPEeTYD<0qZ+7GRPOIVRrOrkL5oX:O$`\"d7$Q;T]G(\\i5I@OOWsJ'MbC^_uQAq/1/PKVZRubp1Ys;15VMkYUn%[/F0<;A)Acri`*ZC*>W:n?jLKk=%R(,G-M&k$Gr2g,\"#GM<NN?b8?!\"TW?[C\"PgkS.X\\q#b5u0U18hI3JD`maEJ;0fF83sZ*WDpqq@WjGr2;&E]T.:)<`$Jm`YnGFT3J7]:m#Pb0m:MYfS7n2T$.`6tMXBqN_;u!1YJdQNPrL!sK)R;Df5iLVr42FBVrOJTSgR3RbZe3_S+,:bR4S8VWViY%g01[9i3Z(bA6rVF<UnF(m1Cgb:EkYunufDS*3ig6-W!BZSRe2Th5MDNh/>MhMS+i4Lq`M.23%IR(.:W;7gh*/)^4J;eVU49Q(J^(:GtWYQ%^rCQ0K/'*HPLu`5YKf@uS@(EUAa+oYM=n36]?rT\\X33Xau#I,LNk]MEW@.2F4!gg@`EB]J`nl:0P\"EPmC0%]9Tb(M[b5q<imB82.RoEG]#0iUC'N6EW/f<Y@n_TG!Wmb<8)CW7^g]Io0<%Nbc:,KC\\&7</\"PBY.E\\lkTG_$iB+ni$k]-+=1#naK2:ULA.ui50YDn@F_hF^-!eluFL<L4[!]NZ_N(uJ,95-[U5RoZ[&,>ZU0YnS>[Mmm+$IH4nWZe&A'_nd1K!5ML&rQs15&2:c.l\"*(BC!UR8lRk-Kpde3D)n-$$1f=%$!i*j\"\"HG-1.8K/c6f4(WZ!a\\'$to``b6:5B5hQl;MM^<CS<1]XD;G,B5`BLp@q9=@`n<B!1-PfDiCgVj;gtQbO,)l]\\ccPSRO%R2,P/7D$>0i_*p5b67n_Da!di\"?,o5A^l5XMYk^/%H:PKR^-3Z9UEUC*2-#WJ,Ou%W(-M@n\".Ka/Ztdp>[O\\J^S8(WGr2[FcbVd857<sa_0pib-OCA5\"=Wo(>b:QL57We^<;=OYF$XoHS)jsO?=>i:c\"BC;KlKT:R&Za-t=b-b%ZFb`S@5-7do`g]9AIr!K)lcr(n@OPi60g.@BiSV*9#?^qpqSrI^RVLM-cuIUFN=isXF/4hR!E66c:iceEBM+lMeq2<prd_a_\\LdQ.cG:if<j.LX9R<A(1T_bZpWmoEW6\"YqUiDB#S`WDCG_$mg0%R6OJrOF)Yg?tR8W.3StS.;P[ncAX5OAWk97_TL_Krme;,&gTu=mOB\"Ih<^mb<[;&qKOjdH]*$nq8/Cg#4RIdCA%?\\dHUiR,YBU5Z0(O:^N`4CG!XTB]JND.jYKg`g2B#(43&>#Lfn/8_6.LpdV$q2+X2S-.o_nQY[JB5SX%AtmI?M.X't-[(Zmh\"&RI,?b_%p+J_-0+`Zh]B;*Km^K_B'a:R2V3U&K$(Fm=-(@]qO2mmL*te;uPJ53eCKTAtd%Q&]cD!j(=V)5D@e6[s!`nTj=JT)=BXTU[nq'NF!M[&^!d_8DM-20DT0su5abM;q-<[UAenuV9G#\"uqU8$V;RkJ3$R*D0'=dd@N9gkoi-X0_;C+XnR.'\\slX2tN3R(SAOL4jD#Q*0,_TX*FqEKO-3o`H]E&p4s#.a_HI[T8*jJs4f]Ld(08/7C>kA+iP\"d;#'T8rH1Xg:1p$*4]u&OM1'kik\\W*2rlIREg_kAf$nH)FqtFATn`;.e^FaLS5QMqX+EPXPU3(9\\sQ)u?OXiX1,+SJGff##SV59L)qqGB=nX#5]%&a`0=4aeHtqBT;(KGM;Z`q`-6qTg+n5X?C_2X0^fJ?/&MohVK5)9=)VCHc5m;DmWJsOWWsRp*j$mJ-;HE5)Nt&nZ6ek]i,C*S;Pr4QCL;7HfX[Ss:?9VC:=rO_3R&ue/Ap->O2_Yu\"WJk=,:4<?$@[C2SRha<)DMu(`(\"d`ET$^m\\fgch6^FdD_O(_Qsa0A8F-X0@##XqX*`IWLXL?d:<XRP/mbu;&fjW7KC;O2/SR@m]U0p&B/X.!'mZ7ORI3naf?G^)ak@)/1]TK>Cn!DsoWL<+5Mg(qm][+U`WT0V+nEuNj7\\60dT#58^Gb^=6I&-4=ZN+*BeXOdWW^H_8\\fQfRnU$d\"3>L^fRmNnAQomSn5&QVfF)eoRZT%o+TFR9N`S<]Y5J`+!KgR5;X]Nhi+=d)_k)?(8'%/7($>a=,.Z7TP.CCA30(ADmjaL@T.W0`fj/ebf3U=jGq!l8Rj>C'l9hjRkW`^C`57i0rDrrA++h,dM)[T+M($@%r+,$eZj5_sb-,4kQ3L%t;+2UE3NU+>4V0*&:75fP%YT-G(\\W%cg1@L;c9'-<R@88N\"Kd8b`IXUZ+`Uh@NiA8OSZZjK0=P!N2Yadd5j;RQ2)X=MS:ThQ(oEhFV#-2_\\\"(]qC(6t56k\\oKd3o;JE'8jrJFo/[:pF9oKKV3%u#Xs2;,8h%K7VCViWml9rK=j5)ibSO>`4Jr`PR8>=cj_n.tiWO*]bG5nQd-js%>:XDs1<*S<\\X%4@j?!:*/uCh#n7JV3o/fuUG-KY0\"Aoc9'e7*988NJAfYg65<7<01\"=q:/B>hbKNFjO-Sef7inq7WYEtb_\\&40>c3K2fV+gMK^2o4CeBKX5;Lt=H%VM.t=9=\\Z\"pFAn+as#c7/T)#5nKcn8+#J<'^7d,8P\\lI3Li&-hZ!djH>;3OLrM0m7f\"?=Q$5.Vu@+KBMbc=:\\@_p1?Z\"hi?jZ/$L78G>2BBZEubgPhBU;c19;R^?l<A>Jp9)@-i9P-0rW%7q=DC]aqq!Z66fN4Wg69WN.FjZ2p(8!K\"SflD(=.PXUp?Ug/A.1fg-ZI+FC#X'4\"#I#E<H46s#e1JgLA$GD2Isj?1[6!U$pp[J0W>Y?J=5OJMTZ41[8o?THAJ(q9fDuLPO;Y56JT!J4/UQ/Bk8Iu0\\(E&V1(W!j<?9#e@CIhS6fjHo@;OYYEGf:M][cE<p;N-^1$i\\CGQ.=kJd2`&tR$LNt[\\Y4h0QKDTN:*\\orWb=)&iW!'3+N=F57G4(Wo#[AQGU8DK`XfPR.pjps7+;Cq!<aH+NPf\"08l[YC=q?0=s0XYqANN824r<1)qRm84*3-#Gr=Q,;!aRBS@W&:&%3A+EmK)qWi<-G%,'X>r#%__oNjEOb=7Jeam,M='g::t;Yg8[Ka9+!i^oVM:CgJSL)=JZosP0(E=)i5AlC#E!AbEU+7a-M)6hY\\D,<or_pLQ.HE4/9<cci[\\ds*KY_0c>Lk095U>ub8]9P=U$67`<2Ui[u4c'`@u:VQ;@;T'__P,O%<XJkmuij8T-ZE!FWX0nQ8nL9Wob4/Wm(`aaL2s1p<!V(9t/G=_D08#)8X?\\@(&\"EG\\;0\"D42n?m9EM]+R1,6%O)>J.'.qV-$lMaq4/SKc#E_/PPR`QMb6qnWE$DagQPu,BHjr4Rd!q7lt0$9k;pd9_et\\&s/9g@6ROE.'OX,qnDQc+q/N4h^W,Vo:2VY2ho_OEm\"1$lJ*&=io1m1-n6/b'.+^^LJCQY()IRCmDV>#VIc!BpJnPbdTW5JVpt_H0fuk%Uqj-'a?mL(fUcR2@\\IoYZ'r?\\I)T00g)G2\\Ang1U3#uccVRr2SZ$aT14>&tK;p;_PK>aJ0YQbHW:<d2-CcoWEo#.+f9+>iOV/<<T1<N!1_X;'lqLZ^#ZGR/\\W4[H35uuA%_S]B8daFc,h.T$4+LgAfM8rchPk!4af'rNqQ!).F.u0E<?.GggQ[9[eY)`dh9nT^\\iXr/9[Uu`hZH6+IYZ3:B(>3=$=EK7gbujWe\"cL3/L5nBo$QI<o9A`cs2NISY9]d,I<cA&\\q$CcN4-6'?efbE0:cu[:P,ep.Bfr1u`UYH.@dD:uWjfI).mCsDS'Q+K@i!A#X`aoE5b]c[4)5G=W3X]QE[J+[($o$UBj5l?BVHe'KMYBqGf7L&,_]?kD$ZitTjo8`6R;#<2qhB%K8*\\R'X\"U53NePBMb_:4I-lQP<4=\"&CGkZ/FfNUgZCXThIeM!fnJT8lJh;0ZMbLh4\\Rh>pg2/;!<$b-oUk(#WmbKp^1Q=RI5i)-j5pF$,-=ch@R`e#b!]>YnDi(nF3.QW;OgP+cJ.#sP]#kGd`O#*iMX#o&?LVUAimfXC^!a?5QtW:OGlU:8C^5u/W/4@d`oRREMcXul.3+#<WO?1PLVta</ZCZr!C6n:SJj/KWm*%u'^\"bNXtbjd10BjYpC-H$L#-a(9M>LIc,cOI6q\"YiHeMM)bt6YIFcU#LcRT$I=n2fSb-31>V/_s_=C'?Xq(AZ#mlKe]?`5'if$_iBgicn$3WP#!;IVW>0-=;#i!-/mU*83^!UB4g0V\",Sh3=IR$I&f^V8Ldj=GEc_@LIkBB5`dJ2\\R$qW=a9;nj\\&P>cSL!at;[!q^'<j-lY7Y-(6hMO)\\*&-.17CHgjbn=571:2V@HNHPF?<i/s.2A=CSOX^\\l0Y\\7gO6>;>!;R]emAVAfZX>`.\"F$<E2_H&1_pd*Kn^+tLO=j#h,)>rbI>)5l!\\R[2t5e]i_WYRb\"d+0t.GrII]na)?W0g@$nW71PU_j,[DN@b!m#%#'X?'8+O/?:\"PG-J>DaikhOF-+u,&/BO^'h9TIF'd4=Q`eL2!#QA_PkI$dN[^6C9o_nn2*FY7&8=%*Ih.X(YJF6S(FL&jeg3jXAEJFVPe;`@Lq:ct=bV)-5aT,eM,[HDW^DCQW1/\\h<(sU!5U-]QWsqN*Qqj0sRoTa#6\"Qc#6`_&iRcZ<phI]a&#_q\\@e^&Qeb2>FEKp:8:8$eGr2l\\rSeJde7:3PnP_CBB7[S\"F-X40WOU!@mBmMrVJQ2)],?\"5UnX/-/jDER48<nN\\.cH_Ps4n1N*e/^,CH-?_FQH$)pB,`VG.k@Y*N\\I=4M0KL]c)(437S>.FlmXFMeW_qWW[47p-$A^:_#W2L+C\"XWLb*?-DoR,A_u,\"/^QZZ@qVeRl)68o/%]0jI<h6K']]1AMZr4+/28i!TRfF0j952<Z2Ekf'`H38#<WQK<`(feQ(l;#9b<Rnm=m[Vccr5X3<6ZadJQC.fcqZ`uUM'%;*J=@l34La)9og80gI\\r#>st`W;Th'X'#+P;\\H4@qN_K@6!S?n4<omJT94;:1f$9YaP1:L!0lpDJCpBr0Mi$00':9?_cW6BR'i\\>mg`,%hjC%`:aHb^e8&Ys;I0#/AANgQn=fAWHoVBuc'ooei!>JRM:-kUQ89t\"(DDK[.hK[S4Ijt0uS/t^`nnDA>(c:R3CZBTX9LTA%C_QM)>$9s//paca1@?42Ze?1k@G.IC/1KUq*h\\J7os0%nTWtW1i#iQ*9D>Q4i]\\U=ZWU]LQ6n7&_kO)hEER^d8ha\\`&A<oY_7>O/.P2B)?]V#?`Mm%1O%NWO!D?Z2LTpL1:ME@!V$Z121YS%.D9)\"S^.73Z(n];J/DtPM*NC:D7UT\\XRblhCZV\"H0?,KDr(9jkj=D1P]2GhT>mQ^Lg2*p>SDb:S.1Dtm>6GFde>]^Ui]#Det#7K1O=&UOGZ1>,=$<>(+p*U+96aN<UnndU0m'*g@Mj^ULC4JH\\!3QZZMf9=+p*%q;]oQBJpf<03M&5k,qWa]k'qGCXd\"BAeQ%r3lea#6^$^G4MR&F/''W`TcEG`Ai*pm)g\\h>DN3:(FQgPY8370LT-&D#DqL9<54I'&;XEI1a=!B6'9ShdIJ$hckZ.D7R1NHV^XZ>qKjX.8pg[G5d5e/LbZXD\",Jb,:T.bcK&rNse]1/b<Z:1$a\\!WQ/4;C90n_\\(E]G^sb*cCY,ne#-Y\\H6X?RHLA'5%Q.-]q;(g_CmMr4$a&iJP@U_&W=D\\hd5]HsZ%8>3_PsIIs_5SeSA.$8oEtt+#^qppdZSXs3)!XC*XGqPb$t9^pe?XtVQ9qh3AIW-53;7Nu,6#OcnqFUU.^Mc!S9hGO\\AGK_l4ufS3mhA90HeB9%[b*ab\"pS`Po5i!KhQqB;p(tppcQB.F87G+C@&>)@]S%Bggheci`F,;[\\Tkc-0#T;bb_]XX%'-l/r2\\:ChgS\\\"n33.8nEU:#G@-tEn4.=#GTEo0.Ggq#9Qe7=@]`F62YDf^qog:+Q1m[irtG;da2sc:\\`_+B^6+=B2#2/AG3GK[+Zn9F$6:dm4:'H0V6\\T[X%8ALPoY._f5njkH]C#>X?DO4fOF\\Gl2moZ[g@PiE]D?=p&d<!OY'`F9'nJIEg0uW'K/Ko1hchdas84FA=]Tn<hO2e(MD-D@a+[%Ma_F2M6h*HT%J>R!:>FA5?aac5Y^@/=8X:WF*XV5NCTR!15`624opPq`&gQAX0K2,6`7FT/H00hS[InlQ;/H;8cuS_DsL-<)V$G<a.QU4`4&Pk6&pQ`j8ph&2#<?JRS(+RR\"*S!3QHZ\\Vs6+ii@dnWeIB&qLEkuO$[jNO$a$oI<sp-q\"6E\\L6\\'EA+@WOXdl:$\"OIICLaFnXLY\">#9`G+A&2#(bT5tm;KM4WX+nHVR_QqH*=BC4mFG6%M]1j8n+C%TP'S6J3.lDl@#k0rC_52!4iqd1NF6U(/outb\\1Hq]-n(.Zg6g.!In`iO=rrD\\'B/!&W6'`p<THsAo2Mtr8*grFaoKW#iTB*p3V@Qc\"2Y>9A@.WW=:*BE\\D29,pTB'Jjbl?As#QY#>!C$VO=8!(tIppu*YjC!8%96bDfMAa=-eNUkm5la].GIY&mAJT[e*IjWq[V>.VenW8ZBOi\"[#^=9Vq?1AloSqT*OP\\Rg3n`f-fcMI>\\?=O/96MW51?g0@G=S^mAJT[e*K/159\\cWYjJ@@G15e>C%`RCq[V>.K%\")\\G*5$UBhtu#-eNSYloT@gLLiZeZX;F0;sZR\\rIV;P-BkhlaOi?/7U5G+T^3\\e(5&u;:=.P4[1,tj8_T@r%'_#.P.L1oWWla?Q/dEs#At%([2kC.ak2faFp=g=bak_c7%=Q*Ur:?T#AibBbDuiX`9_3.n)tX`?u<G5BGGJB?s>BDL+N$LCDW2orO!*cB]SsAS`,WdDIf?M@W3o_4,okRmYM\\4B1/$P3#ST(pgp#@dph+Vi3DDl&5,g'\\V!tonZ`>=8b$jVP-1uq$o_+F>IH/mN5H=aN^`-^1[$<;kK7L%!k)L?(u3T\"iJW($MVA4ebp(c29O_s1%5@c%NDl\"CY.<`HFkoC;)BjcVQ-[cZAXSLJmBNIAQ&V0.+uq16A#Z/?A[5XbqdjQHO`72h3>XE\\W]g;j1qtC-3J!V=A^IqRWYI,SCU7C;L2V>iLmcn3cR_Rd0aeQ-]0\"bZ4_D3=ohVa.U[$j+d6<0][_+Mj=eeBdOlqFc(D.K&E^hA\\>Xl`8`Fskjbs!2e/iSnnH');M6BIf02VX2CK'oKj\\^P[,orB*O;&.AuO4DLEBeufU4-PU:aJr=_]1B'6\\$6mg>=lKL^6<dZVBZ/N,6M-p=d^/'D>/ZXpc=if\\\\p3_SV`7QS9bP=fhJjJ%Z->2?B_Ct^>;VQVDR>[Dp/s\"e9^7e@kfYmb\\hH@+0c]O(Q:nsa^Z!ON1FhQ4$sasc)nX1oi/jgrm@`PF!`4m2.Yt:LRl_fLp(K$ZF]/m'm;*4_-LO%odd3J<\\@.m9.PRo)0<o/mHG?q4-o*%$P9A9S%'>IA7j@UF.([`kt0P&WautkfroO:+jjQJh2#meZF6.]D5S_^ln[Qij2M5_ea3IG-M#-&[cO&]b6>7G:1*T(lIo0Th5,cuA4H9H/EiX%A6l!1qAOBtnl2q8$!tL#Z)8-m]+!?E>;0f[2pM]uYtj0//6U':C6d^gnFe46G<-/EIYu:37-/h#=3$Q3SV1[*%!tQY#If<m_Xk:ZoIio-=k1euBCa#p:GeBn?(,D5D!LTbIh6AT:[8^1hGXKW(\"X,3RW)>7_QF't<Q>G\\p)@GH5!#ot0j>l@^pWXBQ71;E@`?0ZC?2L+B+sJ^XV&3tVRaOjH#6fk=&DD4VH^Q(,PdV;Q'HK5WMVm6TfqJ=@'R2V`!e')c:Z\\ke5`4uFYaIFo`\"3_ag,mnG+SqCRSlo9ErrLn@;@o8R%-eC&@#+\\@^a:nQ.M4#%A7R_3u]*t#fN0>QGe[6f[V^`N5\"D2C&3f_56dS?9[BfFV<9URZ)#j\"L=kbYmI6qcZTN\\?fQ<D?13Vda?ZXkYGUT=DY39/%h(&Z[c$LlLd:T]04[tF:D]=VCa(Z2\\_2+ZdaK*$D;S(f4d,I/jL1,;YAX2=W2P1J&P>o?`P01e'E*\\6[eopRDK$*gLD%JRGmP:?HNBOgTK\"F+,LFKOYS0su4`gtms)q3`iK\"_EHZ4u_?Zh,2$b$EKbYe<6@B4`=VG339\\COpuX.caTl<)o;\"DG;?1.kS+M%e)&qrp@hlg#pZ\"Wfb*2$9%B'lnXO*1?>]ZBuu1!fOp_#Nam'CQei)6`,8WnP./]J(\"Bs+[Yt[3UgZ5(bm.gPP3R.:U8Y,U/,#*l\")7c8HqM>q$DOJqB*2sXiW^pI+]\"#[Wqg2&*l5F!qi*BN$fJ[iaKT4pF%ftQ_$c+@^1g[gVnf^Y/g+?k)R>s+A;$2,cKr+/ihp]UZ?Pq,FkYoYIDlo3R@2]6Q;TL`?sF)E/I%RW@(*`4o*f#E#2ieJ?CE*Z`Hr]T1IWaF\\MH5u?'[o%;A1jLbRSGI-:Ypm/UI4/VaQ`X&pECb!j3njYZGA.fB\\F<>X@^G\"quU.Lg1dX@a%N'<=io\\\\WRb<3dAqF`-Z`CJHZdp\"&F[r0)->3\"hIF^]g\\F19%ITn?J's_HkcS\\&Xt!oUt+F\"d*cVCV`TmQJi4(7EpQiRec,X.PN`fOjK,r+AMm(G0,g9J?_FM+\\Z5e?9fV1LQSN:1<>8K[Ngt-&'::DI\\\\&<t[*Id#WA%6?_\\(Wu$QE?=+P!`qZZ2@peg#dHi_$84@cc?RV4;EY7u!0bP1jL-)N?G5LaRaC(P<A_R\\jS)8?=7Dm?:)AM\"&kI15eiJVq]$l_06cFjQ*G?%uQL<?_7L#Ntp_f)a4_!'lh=$[cT8Xai\"V,NJTaeJTj#.gs`u,i)U[i%r<1T*Y%(6Qo.1b's_Nm-#-Pr$HC)h\"uTjE-JfRp0@7]]pGGE&0pio$:Xk*6\\/CsiJVtHNR@T6\"R@T<l&2sj!4:3dT$\\M6bau+-]`Erf'_-8,`!&\"O5pr.$-r9(dV)?s-m<SU]s-Ej,Z/[ja.2hm\\8,%U)VfR^[o/DR@K-#8'u#*H,S*XjI/_>Yf'$?k@cjO,N9,B)MXGj:;Yi1<Naphuc.qL6<\"9]Ai9Akd9e;5i$-RjO]G(;,O7K2BR:K.[Dh_1gfR%6c8:.-`<jCGIK*#BE6j8XtaLnRGD@G<P$T:Y]\\BmV3lo0Cq%1Ak\\ZVf]6Z6Aik#cco20\"Z=HuQDEM<5\"r,8fr.X!K,7_7!EcL$=1I7tiR4r)>raRY%U,.@:nQi[_6qO?6GS[Cn\\ClFLp,dm\\X\"nBDT*Ae+`iPH6FrP*:JUA/4a+F)#'ouf`,PH*YjD7U9N+s;pGs2^9]Ql^qQ'@Sk'NR'ua)4[H&D>jJI>p#q23K954Gd^te0rO!gCh5$-cmZ]8]^gS0W(HXn^[LFB>^>P5#$N)c&!;%.IL<Qh46sXZ.2q?EsC_TobCkH0ppa1p4Kr]Yh$b^G9\\<l3&ep[C,HHgi16VU54U>f6Z=Oa<dT;<NT&*+C-.MZha4tL%?duS(GI-QQ%Q&,O$WPh16U*4S=N)pf4($:DuH*Rf;835==nfgMI=jflrc;)bg+7FY*kJInh+pm;XM\":6F$%H2D^.G`(5frr-5E\"T@qc*W8)$K/B$sjLRj.%GVm?X2FUP?OR:8h:6fHP*k^bRh6n7XB,mkW`YkH7.Fu8lC&/1IA\\d*f94O.)c[sSg@OEBY\"^QJrgIX;9JU,>FB2h.-M-S=:D2\"M$g^:b-q[MJY<d)_i2+,I7c:[EM#,s\\;Z)Rt4_5@ls]&=k;EBM'K\\DXo?c?1-j\\_4toSim/,/A@flKT$Yr&6W=`JWs[]K2C%$bDo'(Cd?1M8Ok![?PrbbmA#5MgkI3tHrn.<)o5\"bX>P?_;5R`:0IoQ4bqV9pA`[<2T&F#q%+uA*(`2CM=QEXA^6;1fVjeNc<;/J(6<q3J2&_GY`Jq#iBJnp+E<CV]g*42o/=CYs+pDn*Q5PM>@=McYVoO@4)34'L7V(&*+rY\\e9I+/Z@J#Bng'hdu\\<Bm;M^5p7d:0p$')<Tn)Q$54ULBTF=_9WNCo:.M_R*)`=U0!e6)nAt?`;/9gg11n&gfO\\Tqu3+-d@guBe*H*jK3W8Gk\"[VrLHEOf[O&oR\\4FTf]I?7@XQ57k`(X\\f;/1rNV&.Y:,++je5$^$GM$VtNJ>[TU@:#,\\_bfB(YtX=^<#6(U2XCcR\\Ms21e.^m6cu%i$\"9hX9t;-S3J\"I%7,q#HD24Op]4i_O:u$:M?QZVT\")]V/Q<Blll'#)8^4U:<Q-4uog-r/-fQ`42^pttCE`Zna?)P37\\RhAON<=)EAg]9GH$,2-*Cij\"H[fWpmTif1.'np?Ybd:kJp>)`9$.cY$S1*g1N.kH134ag5l>j\\Sf3<1a+c]9)U([n1XFc5]]2S\\IDjlg-CL(.4;tr2V3=jlR@K0+*/`*X`s/M#8cBqia3$cfa_'WbQH<ZL#j@a<)l.2-`osMD%t]%r*tL(-dkN4bEd$R&Y.9ADZY1n,b&NpW\\Xe^>/`>,4L96B8_:(?A;bffc#*J(XD8>mkY]oh'q&9/Pk*X.WS;ge!j\"IbSb=!<03d`f&C4VfOLfsI]c,<bQ.VMDi%3EAlQtcO;<RC6ar%bFT*cPD.M8?2KCFd#'_c_i4/WZ97-6q\"uE&D\\_1s@`<`V;:+VE?E9@oU*upmoB5[N4oegHh`ccH]t+S3X[pd?/42i'j#s3&<Q2J!`Ze;sGjNDksqVj`hYNZE0Kc<ggeYR%;4=$Sr@5%>8b]T-`k8-PbR;OeXS>bn@q<]`*J+P#hiMCuG\"B1LQ0Si309Ie&YjpAU<ZOQe8D6fO_ms,]SB:-W+1WlA+Hek`V4_3//BJJlYg4I/Jl+.`&\"fF)o33o0S@ZV?P4s:?*e!>^MoK9[%5fd+M=)S<g6GjdEuCT&WtA2.0LH6licp$Jm]1.)gjP7CkX1Z7h$^Vr<t9]s/W=fgr[I.pPBiXuI4Paf7e9#+;u=MC3ulHq<e%Ee<+X`cW3^H\")[&)3\\#7jlC'o_UG]NQQ.$URE3&'$Q%Ud7X$Cc_TWpVm/84<',a$QZOm!M1h>,Ra+UTa8^>I[>g-eNg+[9[$fbk@$sC-PDE?5F\\r'N41fD#o/$9Klm.MrJEn6SIQ>6.5;6!5AKT4W%[K^Qn9/tS,R>BYIJT7Fg>s9V^G_e2pRW/D1$X?(->Xns[*eJ]cni_FfT+cjb&re/K3#c+:R:=BQ0QS+qBTkuF&\\/Jj.rC=77Q\"RSS-iE8Yhr\"iAgCs3#uA3l[a8';jYXhMEYnJ'1?m0n3l6e00o7rK-9$L\"N#HcES[ePlaX`(u7c(O'UZu$ndfT=JDfJtpJXS`VBZB2E2MfJT-?CB<biVHEF-3JjfTj;`V4G.j%:1uV[2!13PA&m\\*/g:4:emGkQ9JaBM2t5;b&T(r,-\\.O^oNU13#&KqG4!VWWH;rh)kGjS5M:sNS/pD19.uGYM2^^4NH+56`,&SNG(Ej$]>hle3D>Y/*O>oD^'ckMhCre.8\\AqF)\\nLO;N0!C(*q+7>g/K`_Icct,3C*p1h>//)7\"@B@Rbf5/C+MT\"mXRLMPkN9]FD]QC\\,?MqMs]J!q/2k^R1n_Skep)Mhp:rbj8IIk7FMTIAcYZ/!R4uMX:0neo#4bfZ]RTZn''a,\\>b[$@*R&\\Q]Lt#,/OBZ'Q#?4;q]S0hjZuSU0I_ZOt@r?P+-+Yl'Bgi+7IBj3UM]0P[mQ@;M<i8Z$<o6%;P^hrQBHSk]JjV!_cj\\/@+p)43Y(7*Ln>cRLSDL<MC,K$>f-W>Vn#bX0U<-W@o(plhQ=l`kN0[NuSrQ,`At]Oh=`S=4D!0#HaF3K\\*@&KHeP1+H\\<H,0,BEIoal,>t^*0'Voi,CQ7YBX/'[G;+<>2AKg-go\"^7Cp#$\\L)Wt>bf[l&^I(b,C1]l3&1)>_.[qHb9U73,\"^a/i\\u\\X<l.X;C0VYp:Ad2KY-9*j#NEj<0]:)/e0cV(!q1YVJn3Y!1-TdVP3*tX29TYX&:q(,l\"hn?,b2N)I%4e+=AoLmX7#]NQPZthTZ\"&s/UBB<b.6\\M+Qq$].jtd(J[t9NhHmDbhN?:He8US@#k0N\"FZg;diYo=.?NJ2**R$GbHi9s?[UG>U6hJoWR'tcA^d#klqM)@-3Vs7Pu<s8sf]U`\\0Vp>cq,d,Im?/ENO2G]F4VMO;NQFZ*M^CH<6c@X-r9fUhKo+AN:B1^j1[iWF>,\\hbP31N:i`9]!dFr&D4=s?PR^)CLR#3,s+kCV!LZ'dM5^7o4_D`LTp'0)UegWoYT1Q@dP53BkbkERU_oo!.:#-u1+Mq#@6rrA?77*bf4Qn%%%ZP\\=\"cNTTXnios9`o[.eh8rqXkJH0AqG2*4)aLe?>T-On.Tt6$Cg$O]Ic$GE:SWQ'PilN\"B479W(+f%Y[U`X_n9X+=S`l&jm#t;H+Ir4GEa;?q@S?Q#YCi^l$Ta='q&&AmX(R\\K^$ogCH\"3aSKugBtmD7:^)?m<S\\\"e%/1;qmGYGd<88H/[GkaY89=&ijPW/-j\"3dTLm&1XbQgW?H/K=nL)qD\"m1'!bQ7M`cr:4-+Pt&`D5.*lHSHbR3$c+O`5f_TWs/F%Eh\\0J/D4[KXU.gQjZ3/i[<>mf&?OLk/ba=*B3sU&(TWobM/[f*ka1`,+S3G\\f(B9M_2H7P\\,5fX<KDT?J$^G(Z^V4kO\"/d%W/Q7ME[8d+'Qh[#3T##,m-s,M[.FEndJ9^-T(7Ymm,V>4p\"*M;Q.KcK':D[PkEIo8*Co/hh$#/6P]dZh4dX@q[_]MaWl>M8ZA\\eXXse[d8ui9P.8,ka9:#D#AqOSlk6S2<\"K;[DI5c>i<''7cphX,2E1uB\\$CHkrO9UXt/a7R,$P+X^`[+oK/3okA8TkW7\\+*03bbnmj(AOELLK\\,VQ^`bi)XG9'Y7?gCQ8U@^sFpXN)WW'u!+Q$i-FX.q,T6/F$m#r5[lm\\W&r-&8@>AjK^#T3_Zjgdi8afEgY)=5+(9+(`tra;e&S[]Ge?DpL@`kiJ+5S3akY7B@m*M:K!;rT%T(jNSH=A[Oc:8PI<)Q:GJKB%@]T'FUX\\T))6rkN:QlaQkIVaq.?`KQ*sCNn2<f\"&mIH[$LH=o@L[B6/JC7)>XsBakq'G7i:sC9gho>-8o_HtE\\*ZmNCKirG_m'SNX;tE[mpi[;)1:\\pG44'eCbFi@\\oS%gC*\\*HBsS@0O$'!5:i%j7<lk?mROM-1/4,T&K.geq6U!O(\"G)XP2!6$(ANL,U*:*0\\La,8h7VmP'<t2B11iNZE`l@;\"cK.#(<C_]?^PG]jR7L)0D<mlcO;a,'02?p6u[>ZkEDuP6JuVPf^4X(O]OX[dk_'to,J3EH](ck`R\\a^.'#-CS[eQM<mKTiB7(HV82QFrS2'Og5J0j%B@+\\k3#]lAr8TWHk!o25'u\\BDMn^hZ&W/GA-CCA/Xs9.ZZkm0gHpj76;^16'aJG0;e]LFd&]50_e!O!YIJiF]f,PR7-STi&%c.@fBIq&;`iTo1;d@9(8Z+AKWfU.o(0_>QkMAYRY`k(V9`&QdF/ZEY=>Mql>*\\8)h7\"`c'5(Y0QRhRDrr>8(DiAEJp<W0R>:+\"(^-e:=l6Uc;>&\\FUqM%A;>WCt&4-fJ&`g@Os:*e=;b7ZEPPIZ:eeh&,Lj`aD<#.?[Tj@RA_q.OssfX4lVdXSiHpCsXOPuj]#?Fn4\\+[%%$ohee-MfJ)9@soS+N_]4?CfcRX1E7()\\PolWk\\fA8NZEIY1Du7t11CkPBDt`t0>4!Er$mWt<uVpoQ.M\"$_l$a*K#PO%M_]ERkLe6Dghia(0Cp*pb6sQg:Lj28k0;.**XpF\"Q>TQ3@q3-1`M-^br3NW4*hM??FHDr5*WH+V?40F@/7`;7qF9WL`nRKI.uh_bENIg%OaaN^7&MM9e3rdXOl>,gJ'8\\.hK\"V1F#GE?L9,;XR,i%fNhRUFP!6D)QLYd!72^J(Bf_lf&XhRZAnQ./-S[[to_Ob,=L2/20pAF*S]-3(YVicRBBiNYN53[o[%09P-`CpbGqA4o+2.'2q[<>EpY;aQ,.-VQ^G+2taLW]R<83k9@kp\\&OJt%HB<):njKD0j'q,L+O/TKQJQ>7mVB0AZjg&aYl5!hEFVNJP2C?O'(,rMJF+[!0YFWjK-;*TP7rf5W:Z?R.Wk%6rb/g^P\"\"WC[C7YU<&W%FRDV3DO\\YES6Ga#C;^sag=9sGA\")YfFLSV:qO2J-teLN4Nf&b:n0^oQlfSkAZ',;*KSBo%n@+#(,kI&.8io9uN`Xblk3)J<_3f/'ntTlkF=(,:S+DdW;D]@o][,?S)\\:85;E\\JLke9c<VhoVe:<29,r%e'$EC_Mt>H7d\\LA;:7pQ^Qr$XXtVH\";RP(Y:4osB/&ITX!oLP`$(XG+&MUJceX>)_k8]qW,.&8c9,U17@_l>jin&e+*UITdUQ\\pkYp.Z#L(_\"P,1pafl/&C;g2YH?CtGqh-9#DVU,R_:1>@beAF=UbB//Tg\\=NifZcU]RBZ--\"DET1L\\!,BDdiPfl6Ml!,!$U3#6*iY!`FuD5DW@9Vg9rj$@]pqdP<2(nN^mei5;6k!jOGsg<dp19&h\\TlH[:BaTVF>0)t9UKOjE-WS7&MU&:3@]<])Z<DG'U@bm'S]bS9^Jb1\\^ucGF\";^Ul?u14&:iPH1QsZS5Ned`W-@H7*0&,\\g?h(lqLo/npL&Fm_tFT?p8G').HS?D`.rjN4DkBp#nE4I)kf3m@/=H]b$qWLEWm9#P=1WiOVDDEgE9_flWGJ$_j[2Bt\"%[Q[U$%)HIg2eX^P`oW0tf[T/u&_/hFnZBa$H/VC/gu;DD='gC%FS9n@cD'NJ&YiCd1aekh9<Djf2+5%m;)V'0WM2.D8C=7.=a'I`#,`,c@iQ0&Kpe>HVC-@g<](eR/r8@W0%CgfY>bl9?RKk@7\\??QRFni%b)(sLoG)K=qo@fYmp+jF3gZ6,)Id@/0DU978G*\\Q+)1-,/7!X\\g./hmiCb47Y5+'2W[<-<oY!Jl5:j8A'9-;6XIjK9F0SM<#sNM\"*QXVj)eUBPH^d:O6k=CPBS)h4?9_TjM]*dYK1l`1D2)bc$Pm>Dl(]+?R'JV70a5-XBcSQ_M(o0>=4Gr7<VI5K1hiM6lJihK?I3nb-TZtH)Due5DqFOfe[.e-?,OoCSKc!J/,oUX.]dT(`90^5cE+nm\\?d8r[`8Pg?b2S2LtP42F%eu`ReRZ.M=hn&nos4+R3gluSOJY[5dsEF5!o7D0r%=hg.P0s!jTcMSG^8W4;_8\\i+hu(0[K!7/'d0P&\\tp;l7is7]W75a8BW`tXdCu(^EW=71QcC-SWAG\\SBD:6IACuT_:YnS;JMJfMX\"GZ:N2c^@-i4J9OlLR8j$]e[X9]?EG;R8;(.6_Q3O,@$*P>RU1/M-9l.h8qhM'\\/:0t@Y6Ser>57#V=IbZ4R.Uo#7>Zk(&T\\g/`F,3_QZ'_'-+#;b[*JsJX!X7S_MYT[*LJp0*\",I=a(A)jrPrYABu.N)Uhi_BVZO?SmM_u@)X&$oKk!fF)Kn2@4IrF&C2DsASkMmR7>W\\gMd4(K1U,BmS3^](:;YTn_\\K9C-$+WH0K*q/`hQR'HuNlCP9VVLWrlCj1rkWUnC221)N@*BGr9DQM(oi*4.BX0-DOG<:/+-$Chf\"OLp,]5nF.pG)U1ckCF?s2'_hQ\\'OMUprrA:t/`=>NihLt?Ia\\Wis4RGY!<Ni656:P[Iu@^J7DF8+`**\"8\\r1(]YZn6m]4(4FIJ+&u=nc$BXS\\'7Z9E%6oq-6[ZgKp+IDjq@!--l%mQ9!4e2L4ob8omrju_.Ba*Q(AmofB*lTX@BBA@l%a37=aqQ[!oLRmCXl7DgnLjAfVoq-6\\ZgKo@IE09/*3nA,mQ9!Ja*Q(ACTRDe]$InT=n`HV>G\"oNHHH!L(@+0M%eZHBLW)L8@GeQ_YkX,?lOSf\\n$)SF5Drt?(B4@M_1gW8X^dKp=-\\RVE?:iUD2\"N\"8Ci8nJoCLVp`$4/*W2K\"^3?5cTSrgM8Jf5!K5jpnqnmgB[`J&.S]-H('\\OAB)9JX.oJ8#&Y@;?1n1R]OHqY4'T+_:`#K3V!M*%pmBBCiC$F(S7]R#F?(L_4,X<6G?iFZOS-6@,[CYOtP4Le:lSR[/=re\".:jGJ0%p&>\"iCREsIX$4mGVEI@b9DW&k/[IMRoNf`Y=muudM*\\^pc6<PXU/rY.9qYM_)Q1b)a^8skHH'fEXIZG/IVs-5j;,FV$084c5I3CmXj^PSA;uH,e%SGD4%\\oma24qFLHZB!6lech2=cHL-?rg+2+[LU(<U9@ld>8h'l0@sUJ0YpqYpOnBj'.l\\#%WqXC]gc)WYf^i_%g4fMs5,Ft2b<=K\\38ct4_60=$)7J&Gr#1$]XYSP>_B7G[`TM%P_',BY$:<%n/)aaLi-6.4(T.ak`Xga+!m`:ih*;dLgV_r9/=H3[Dmh1'Tj:=HMJEppQf?SoYG.TtOG0fpDbGoK@.M#>41]'#3AF-uS7dp=g3Z:nqqiT3$81HBL1>&*EfYQ\"S6X`rF^hI8DY@Q7<F1@7-8Q6-X;EB\\rRA\\Ui`.ltt-DjGmCl+[Y3AQc\\OIP$:Pe;U]u/81_8)m#El_-c2#&D?`AZs'tVgHfsF]r1`nl\">C#0Uiu@\"k]?jbO>CZTeNjVhsh2VkC*#g]XnHTdt5$q`g-4]<A?R\\cEF'eZ(pGB/sWPtC@[X=*u4UZH&WD@m%W)LaW(bs(N0C.@-uqXTm_[L<3]Mg<(%C2IDqU4P-mktNP+=UU.)6s/Rn+SR^U>cFYe(#=11L`lB8m5<uL[sIMiYVe_<;#Xc[sFrrE'!C!h%kh,sK5U#DiFI<CTpEZH67/71u?h!S*NV!R)Sl5'V>VcdVEa-)mW;J5.El`?K0?iCrBi>]i!T[0>q4hfnMI1,A+/PT-J;X:sp!,S6bWL9e=rr@p+V,<$lZ`t)RFVdXsb&gongWGhJgD0S;Q@d,4P09^-l6@5`h_PCX)\\$uPI8O'C0a2tpGq63@(\"kV?%:nCk*[`_^Fr0ge6nUp7:oal3X\\L*]cCHPJ3hHT*X4r^1676Y)p#s!)nMEpO.fTL)G9snbS.3IXe$]e)om=IN%]YmqeajmAiTqcWR1j-_W@X@)'DH$8ei\"ZZgI6EbYGGj$YuS&$BWq!`_smNQp\\j.'1eo_cqo]]Q,@-Tj%1t9OT2W:[No\\#t6cS5si_)=gcJr&qD_Y50:1S\\qAW79`SX:2&6!N-LZ_ejL4Y[+a61H\"5\"\\fgK^4qo&=^8b?1+Y=f,,WE?\\l!YDfO&Q:'l74:+k1W*'%1mjWEEJPHSahO&J>iDX.T2'5.JOiZ(6k\"+)+YCS]>H(rFAUAo<K)&C=(,<RG0$hD-B)6*A-s/Z)>*R(p9^Xp;O=Krr>>t!q_bsRc%e@lP_'Y'\\*h!A45?k10Kttl8'Wkk9d0j<ZocoR)u*MT4;kF)kG[U@[d_lfN'M=MdWt]QWZ#%UXjOR44^`H2X$*lLp\"<n$f!e'Q`78?<F4A@8CG]DZi:$(FZg'`BW_)BAYX+l7[E`H?h,b(=Nh@A;2&AV35Us,[!KJ@];UaXG:;c@,KZkKFHoII>W;*YCJ&#A>KV0Uc`$+g(V'V'1UN+i)sJ9bSQeM%@CpDUAW46eY%&\\7$Z)*!cJ2*^Ajog]jD+q@VG0toG\"#ZU7U0hFLY`C)T.C`1^'/f%7D;Z@5(QnoV=sho.p/r/!q'e\\A6'mpFe(a;2f@??9mWX6>I`5_m(]WjAWun;ZFf.reWH_RTC0g<b;8*'D%#M+!,);A/spq'WT='&VRWKAA+IcUmm_+3V4.%(Km`&Tgtr3CG*AKTMsPjh->#7h^t**O1OTYtSd>27SRZIiW\\%^52\\KQnJZC_]-RP3PaeBktX\"h^jK$LKol180?j;RC),d,ola*D8fZ6t74)U6N4j^iQcUTlh_q_II%IlmX>MkqB`e&Z,>F[>U-.cbNAE^hi22VI?j%bA5+=Lh/\"ML(=6CF?.;n&ABuX$!l[\"a*DQ@q9IuW,\"(hcrjrg/;]NoD8k3<6E-suGs4.##-qa\"bX:C[j[:QLO#YK:%Ch<N,?Yo>XeJGA\"DiJ&1es1&)j&M\\\\r0J1YE[$S@BNS\"8S:ngfXK0DOj[9rRIup(Cr4,:%\\=m_4j?<V,3CWYHHGFaA>8jI5%1o<YW\\TI.qDq8mM7fpB8.:YD9E<Sg-jh>:u%>%FP>Is__9_cbDf>@2T7EIb3la,;cHNPE[qoFO_,td.E2O9i)Re;EM?M<H]m'@%HWP,eE\\$pQeZ@2,$>.Je>d9,&_*nfi*8al^PpImP@g@Fp\\t6h$e+F49N=iZ(pTqc\"cMgolu]p1,B<S4H.)n.,B:$l1eFQiJXQJ[)FS;![#-EVUf5pPWNp/%Y?bkK(\"YBIY!uO/PIj*\"7c0A@@q[<*i2g3Njrge'GoFu`Cc>8\\#B?IJoLre-R>m*p>=r&A$e&d[MVD,!iAhU%8r0f*TAfeMq2Hs^^S8T$P_&QiR=A^A@r]/C4)_@Z7)CKNXSA4X(EAmA-(i8_cmnqfIu147AgTDS\\/KHlYcYVIXFuPS6Kc\\m6+fA*47$\"X.qk&I^o($KjR+&)Q8,XN_\\]1[-E2nWMDRr[rr@oU!9QW91u^r@L\\.QG\\g.(Kb:V=++Zue0XE$)<ltP$URW^cV4SVu;K3$_8`J]kF*$<DS9]X-MDf1%jB3MPZ'Weq4P2spoAnT]3lsO73124tl9%O5].8r(oV:SC9+F>G\\3dbQq?Xi2-]=5W%kAtY'.aV%?=$!^Mo4)B'NQ)Zto)A\\sbaI3NYmEMgr#%sTZ[<,:`N'Znl\\Y,-o*(GsCheg^ALq'n^;DR`9j;'1N\"(V*,-DAB8]]db$uP5Z?`:ILZ7[9*bf7Va\\@\\3g,@aE[Md/POjot\"I,A_E_HA.oo-U6lOMGG>Gl93?dF!A%`n?SVUD\\=g9AJe]-_\\P'D[eT?s9u[p%h!O6EDrAhhlo#:@iJGm4c6QGH4.+rla^Sihf3rG/7EJj[10N*n7cp\\<aH;l(SVZ?='VF^k!)[3f`W^0J\"hJ75DDdn$n;[_*@<WH1aK;_J,8P(?$MZ;*$KH%L0[2Bm$F0\"QX#\\:._Y@l<ELKU#*#m+><kePP6!i$N@q%2qg?0Zg9jXcj8PD[FpaPV/I\\OrLi7jVFZ>_M+8@+Ge2%7HhkCH])K!D9'Od+aSGs-jpnCti]G8a3[f[W+#X'X.e_#0)#3#?(*`#\\7=*OWu2.Af+gQHmEh2KC6/BDVF^=5FBm`gh91`5Y5TVVJG!^pW/,8<ZdV,l[iXDdt,t#WNP.1[Jh:Zt5Fr_Pl@s>/j2b`o`'k=Fj0n\\F?<EM860U9U2ad>fadEa7]:e^Q?(q0r@Tggp7j9$<5d<Ar,s6\"\"_Qll=od,\"W)5O36<W0SB7ST/d60d\\<t9u\\m;WDf)hqS+Or4ui_:_70sRWsCR!nf-8uT`,E[sf,D+If^s/'?X'q?9gf55GB^p!L_>XO]?sX-!EmCR9TAc'B4=n:j17Cob-$@7mR*dlBCdqsc'*?Vp-/CDu\"OiB\"Xp.a&<R1._mhG`[mT[=2\\<8iiL%'Oq`EU5,PB.V4N?T2VSAusNN!m:\\+u.YS(\"V:!'l=37f5/Ma)PFCgNX\\o2Y\"n=/lrP8kSVNWbW*6$C4&^^:N00'8VOqp$UfN<4YKkgPG(GPWD`Glm\"IF3,/2)Wm-IF0-(7?YL,#5+M3AfZ-)5[SDF2*OQ7?]O<f3K.Y`#<e[>J\"]o(O:3'd-7[TmPUTUUK58\"<nin<XUuMCfcK@;7Bn+SB4AlOCOrtMZ!aQCFl6P()3PnM1BjnbSGrSt9jSLKm?f[VUQZo0],G9N?[3ECk!u=(LaALdghUACK=NeFMQg3fls6itM(HXND%^OYRW^EW#-qiA,jF&LX6MKh9%G`,WL]]Z]Ge&bf1nfHAhYE>HSe@5HHeI$.ac>^R)BKKR?=3k@5/@X<r7icK2*\\tbr[!-CnpdV_[KUY%ch#_eI6,UJT\"d0=fu^XK=A(C3P`ej3iNp?,;U4#I*oJ>i's*g8C_X``mQF)->%9VE`7(!<mq_lQgQYA9d7MdXg>&2FP^k4-(CtPmfK]\"(Mu4JL/bbGV3pW9UT)b*Og3$MV^O=?4;_)6_\\M0#>X4Te2EUJEM:c#&1:0>N_oCf\\M%).=@^TiFZQ^[7g.Nr`K+gHuAWj:3;cI`f23SQ%X-]?FA6\"c`N6+dU'lO/V:NA)a.%+f)V)r[J@X')e:/4p;Z$J4\\UK;:>CPpW3N5!92Bd\\I2=PN]N7@kDl7]`!H>:*haXgT]aT+;*BU('0Enf;UTA#>jQZ\"lbI\\N>q>3fB_B!nlfja0;Tt%,tEp@q'E]G&C@04;9>*XOA&*0hVC;(03?d#tr2O/C*g^/5H[1:U$r\\>R]7>Lt\";c1ZTmn<GA(.>%KBhR?GS.[KgWe*oe07N^'_u2i]-!<_Xc=Bu++01;6N7A'Q`n1FCQgXR&U*,ktNG;&q^3g5A!oc=#sa=I@U9_;Z7^=J!C[NO9/CqoS?]k@<H?\\^GTr2,#E_<7@6J\\;A4gR^9AmBog_G6Ho\"'9\\0aI$]+UK:SFXt4X4Q^2(g^W:10@4XGXWgM]'Ujl7C[]X+0I-NR#D)rI=)`rJ`fR@?al]K\"?;uPYhuImBPB8k!en4?KkSc7khWnb9&ep9XMu3K4>iSaWDsS>N!)o$X@1_:*XeINaSTn3K\\K:CPRj>ZW\\SLnBR5sSS^1]T_1baT%M4'eJjWHd'CE[X%(Mio9-K4Bmm#p<G.X2.d`F++Or3OG4MA8g-t(o5HiR#`gk-Cka]tRUK6P%f9tHKW]oBF]Ot*sO(.!1g5Sr7DDR\\B1!C&bS/_9_f+Eui@9\\An0c1hAnh3cMFqj^rM;.UDl`ttKBpakE.lrO*@'4)f8*arX`h@^cM-LYEeXVQLUrGmh@V99kfU+b*KnE>Mlrdk3@_Lj)9='Smm@lOL\\ZAP#,*VtTUlW0Qf=BHcVo+M:m+81:Qn%8377D=oEcs>ZN!i*Ei70h+5>eF*@<'MWeQYhJcABQ9>gFWt(_sL$>9rc`,(0eF,E_>KO&):R=lUd/qj(0;=O[/ag2os-nI)pWhW6T;`^j7aTX)6MMRe\\9r2\"O(c8:H<Me#<=h*u0s*XYCaWIn1F7:m,9Lj0e1=##<,oPuk/IX+#E2@kV^(%iHu8Sj<l%:h`k(c`KY@+C=&ZH/$K0$g2+k'#6(lntBRG\"`VC0cLL4J%R,I8BdXgGhIpbOmt2\\qmr=fl%5=f6TMJUB*.of(:f-82t%+4&jKN/BO$C+@fn[=_S+%PO)\\.$8(dSHU<(P-=)t4cl<@D#OOCD#'$fFATWr^b%+mUF2=`QI*R/O[:YL\"I3$G!=)b/2NNB#RraiUL0/WcGng\\3R=jAs()B4G#nM.uZ6DlJP@1,Mb&P05a5ApD-u1<.(;CW%3OR.JY*CZ\"%H6!)^f-a83n_e4S0geJ8I]!LWM`(&qLoqiLRElcujC5ui8VV0#2IN:DuOesL\\4)mJ>AMYWH'oRN1c8,Vu1E2=0P0@QM3kN\"8G%A0-+FWDt?\\m?hcLQ1V,B6pMMi8RO(Ls>JB2hH/4j)>&Fr>;8NAEPH:.j)IJTI?N$IW_E)N1ePS3],[ak=o)=l>0WW7-pD8loL?fNt;ji468@]*k^l5G5Hdb/nDX1%UqnED0h6ZqU9$=S<IV7\\_/LfPHOZ2UYZ=qj2G&1PfO?\\^W6=,dGj2AO`h1D<,Hp))n/po8JfBnHBS_'r!W9lK>[V$?pG@Z0&og9[$s?31N:Y$H0=@CM]:f9T)Z,Qr]?9-&WXG&4:AeZg91/Qn)j;(GR-ufIUrd2WSMmAG_q2:g)8\\F/^#@3k1e,qT&/%9j!C0]BI2i,=JtOMk_&l]h'2SQ.HloF0Otd4*iiJUZa,,1HQ?M+DTmq4'f81WZ^OdbkfJOl;Z4GO_i>IN(Zo##G,RJ1Q2mM)jXYXaK(liHK@)JOu\\(0\"S+?VYB$t;/<dIr)U>7?MV9=qGELA>hEnrF#O5J?:6OJC[lDf@def8Q@Pu7fS`*%@M9ME4'lsOMNA+PIG859SR>EJkiADA%R8USU\"PDHY?TSYEZ]O]Mi+o7Ckuu2VC,R\"EYdoCX79gV29/[R-G1`u+\"$WjFMK9,COiD=<[,M6b9H%o]COJouS8'^[-8mq=nf-b4[DsK`nVj^f7Pu=E4EiS-Q04DJSW,]J>iH6iF?\\_d3QqlN_AD]BdlS?u2_8Zf/$Ijn'mDMMcEbVj,8)VNjDQi83[!W;d3#G_VTomVVOh>KgYcjR7CL$MO)smSEd$c@P\\OZ3+s^3b=YgnIM8<g/nh-DcY6S\"U1_e[[5hJT]F5MD&H&0N25NHr-4b)p_Fr(dd?Y&YJe#G<T4hcTf5HCELdj`DI1C%3&[*HkU+n`Q[>8d,ao$/):_.SkjWt>N)N3NGm$Q;-p1sGH(NZbH63K`ZrL6@8J-!`Xd3A%+,JSqc\\`#TrZ&G(YpIX,C\\C48X>jpo>TiiQoVN6s^#Ql=:,5dj)++Q.,@&^c&*^7m=1$oN))F18DHWY6HCUI=ZfJW6IJh^VRT,=_Pm%c,+Vf;Ff2h91XbW2<U>;niXT:KLc?*,ME_5;<>M*3Vd.`TnpI9+l6,Q[RN:&b;L6^s=Y86eURQbX[s+BSc>jD*Q']XV8Tt.kJG?m86#2F*Be`/\"FFEd^+cf_D\\a4Lrd%e7c0L]\\%<FJdi6*Q^U\"I\"bK`_k=[PkJbF!2O>cSV3peAi5)bFUeGPMUA)]T8j3?$S1KsH-OAE$5LAPE>FL&N3s&p;Z=[d7/YS]t9n'W7tZ<qX,fG5hOC\\f0IJHkk7B7Yab(&^n%+kU^!HG5^LgbfNXUp.c<nQQ(DA5,F6-;2nrW)lgi%5;2m5!)q3ci-*SV1&-5s2F\\u&b]7\"<mBL;\"n+2c=R)=sa!-8a!8@QNeG#rnQmLHf\"NA8@*c])7>\\uc&,>.GBS!qdVR%B2-1SFT?i20q35=##iDNJe_pN7iqIcP(o=S@=l_aGJ\"T`2_+FY+5LlfV4p@l5QUVNRt\\4iORHe)]6eKmL<?sdY$-`5*9RU0Y6k,B'B5$j0;roUZU,bd:]OaW3UN+dT!K\\jq#tam2q\\mNhZ<2ZI1*h\\\"/EQ=SWfurr<LrSA@W+9Pe\"a.M:4lGF$rRDmYrj$W=fp)lToP&6@7%0fR<sV2H*aFUcaAD5cjE6!DPm4*Za*FLOY-R5fdfgQAC,Gtui&rrBYlNh.J@@B6#34#4\\(^G*(o%69!&\"aR+h\"W^i1DKVAm8nj3IcA,9Go^ThEb'If7J+&\"H-OHF858*6f>6TFBa!1303Yn$IZfj>FR3p\"eBAs3p15e(\\/Gq[FA899e!!q0ome73\\UTGapUWc!VjpNLW2cHsn$>@ZDj?/@l'66ca7ZLo;@qI'Tc:ZhGK%To-SDmZ!=]RKNm)tiq,oot'iVa\"iGq=!Iik=H$nlV(hQm-T5%iL#-*9oTsd=PH-ZPuHiCg2s@\\9[_'0g;EHbjPXUo,_a[FLJ90Ymt'da&<rR`V_aE8j<TLo+]&>RPaF3!)ol\\)J<&ErlH@R&o,Sh!,;7_Q)(I(L0H!DFS8.-a6\"+>WO!\\5XCbSqZMApA=.&Qp(421LN6sbR0%gu:GESFP5uYabO]6^%OKgV+-/q'7buiNS>f7D\"nL:`@8P`KaA!Yl+^tY\"5/ZN9&+P-G3(nM.F%jUX%[<&nJm/+sE.Sj$'eg,Q<Kps;JM62pM1HZR&-ORi+42gGo\\mdKhpH4&[OhgQ%\"#N=#dT=q:Ymm^U8!ErQ\\Rc(32k7$!c8BeRHEPoFS_15h\"aJ.)_B$ai8&_!t*Bki+hs<EX`1\\20\\1=Rh@?Q%q>pDPc;SJbeUSq:JdNrga7ST1hF]4jQBV#]sbYA@I8]dMLeGRZCZg]V@1Wpl*?d<\"n]J#WGJ*ef#hiX?1=.`*R=u=6o6n#;RaZ,>QG8kkNRJp]pf:V#m4c:Ai/:-iS,22XEr5KNm5h7\\*i`fZm?V6;<JZ-N$)n=s1&O(,7o,>0!3\"p1\"Sb&e&chRlQNADP5R/G:;Q'p?.>_o^8k:KTGT-*2HBWKWa@PhM\\Cel.?=6>+r0!]JJ>9'1pl!1.KBDtCpQs<24kp:Bq@^u\"gPd@JkoH@es59f%\"AJ6bQ:XVtAY2At(kZ'RjrrAEgod;?H3f]qAAR$BPfI_R3WMHu%B\\^&/noiBK2>WQCW/_5]XV7Et_sUBSVm8*5#>h\"943k*fr4uYdqnMt9PQ(XYO\\Eu0cIe8]Lm@OlFO/*FSEq^]:'b\\XS_r^4^s26MFmY@[Q*'-3qAG.C^ZK_38()n6<g9/g#1\"6Z;W76Y'BY-L]%'mTQ!VWqM#-.Q:5M1Iq$!nWI&J\\c5<BSOE1?+l!6d*PPl(I\\klcG[ng9?GbLgF4GEt=?EN0iP_l'eH>:4K?cM#-.(u2F@But!f&L2Epr/0m-d&!)AmW>g[4O0h&M:g?7rS^CYEumWq-$!/;7/B,!ZF4+DMUK5),4,0XrP&:3l9m/lhs@]L!8M>'iKk0XRI^r,fT/>Idk/6/%npe@kFL,fAU08iQAtR&]?^rd!'uh*>?_KJ*BQs2I=I`<c<:CPb+kcS?*bJGp&>#$/V\\l\"iUl5Qr:2Wf7N&tfDQ4mCKAU5,-Vp.h8Rg:U0\\9\"f1CCH7.k/+@OR\\l3@O3b-djrS,G:2K5Y*.Jd;pih7,Y<[C#K61:R@X#>.S]Q+aG&:1<\\un,p$]_$at=ueMJ,NP2F$I*KtS#]rrC4]Uj1hG/WRQ.`_U[o[;o9qHa`qSaO:M9rrC6pSoBX2(MJaCFV-a&5(7RLSJ1<>[P2gj&t>.gS0;N:^8NiY=V@>Nb-?NHqYCQD?N1#WrM6^S\\2RiDS?UgNd-9G(b8j#kcd*g-mE;'2:R'BC[!lMPRH.!V+C%\\OiH:=rZ#.s!@SWB68]IIlBsZ;`qs;:fH+,29/6-u6Z-hT$+RJ<X/loe)rT/GtdD+2^Zd8K6;6T4srC]1Gp=oL7l0R?'VoI-`^<eFLCnL5K/&[>p1R\"lD],p+lE2>?&#>ZC8`FrAt(%3`H6\"VpXe(k:fjY]EpH]5\\<3g`N]8'X!:0sRuhEp$4lA,(cJN_:$I60O=.!&0mS$LZ4bFT1DJZMF3(X0QgTIM:3]7WMW.jqq=c*hrD\")]_%X\\>p7_90Q6Xg.e&gcCJ1&cBZjuCj\"[>W;;_-cari^Rk'm!G/ppN8*-ZI7@7'f@i9o5L+\\DqO)\\_P)G4e(Pq5MUr?RV`h=`CBKZ#TP5K#U+M2'0>ohpj).C(McAb=%;Q(Ns$B;aGel/$WISt8*0>1]'M51&,jqM<EB</B>7F26;>E)Au83_!d%ILDK3cuh536aq_*c48XRi1?BHI3nR)_I1hI3.e0m,BLH\\%>)%2XLP]H[@-[_ZlR5Ml\\?FVT4:oamb;cIRjTQ))i2n>@2gNCA8[to-Utgd$Voe_j)_,8ZNRr:[1^^2VEG/VZB3]il4R#[]5kpC/DnA4SKCb3[\\6o'i`j]6k2(N9bB(:#:)hbG7jD$:ErpI&P[f?Ul`e&tqi&oVZOD4UYi<O4B2>%4[_s2Ca_l307U3qB3u-=ik\"a^XbUUVQ23Z%CVX;Ff/7a1e>9YHE7?]I2ccS\":r5Gb\\$`%+&+-P>fSKbYC5M,kUA]B!>bXg!Li1)dVc`m(PjVFg.\\W0;MN+c(d<+:@,bf7d'T=JLErG4Y,][GO@MUp:DcZ&-[4@X\\%k@rt+rg?cHZ(Kl+r8?t;[](hBol,$e2&,_0i,5G(3jY+DXtNM*2J:$lH?k?]e7m;LZ$%D@fGS5KM(7&qU1-R:95f]_5J2!IM/o-`T+.@2l/Yg6$$/N'ko6SM)l[]\"mt!NF=ihFoNPr8Jre%&Q+-QK_I4%\\<fb:(/nk<jP;DoDj)i8Gm)Ys(U?1N04jO\"8tFjPbMI0W`[2TJ>_INpM\\GAmACFI#c&Y2UJElgmbmrrDqVo6g?M6@7&.dg7CK)jb1#r<5>H,\\B_O4<[VB1&J4kKTG+2@S:Kq)J3AjO*tYY1[,cigguUKF6Y&`,BiVmgJm_=KZ%LW>LN8DAf5'W_-P\\0W`_FQ=P4=YiN'Df#B;V:)X6rQ@rZ>2\"a=W0l8?Qdl10\">`aI!0ij@#Z;:Ip'SRb#\\fFlO1!*NN@K$Ksuq*sU)_nYmD,BT+h>\";6YHU$#`VQFJl9Z.jUZ$'bhR@'Vn-&W`lg5>((\"W,.I_O?p+&6XG;4dc3-'`KJ`et'(W[/5WZ4-MXTX3]!m>ib:b:.f+>\"^(LOWUl?'<f$@9/$is_PL3C$eGfO-Q270@di@(CALSQWE4Y7hccBjUSAQ:m$F0\"O%5AK4aOXK+KIc?S_=<rSps&?)]<'aqZTO3$MT%\"]aGUnfPSn#OGoFALX4de]c3s\"+:?,\"'\\dYa'.qb#`LlBG[-cj3C6g^t%oM-e*\"K!`/_-]lu5*JsaH:ImK3jZ;k^7\"l1B(8'ZM_oBTZLNoCI3k-Kh86Oe/Erpsopu$nM.55.I\"HI&46[NJp*Q0HkJF%a2/s:\\V98\\*6MCpf-$?lhUt;DHSp;3[)&9j*CmMLu>`)G9;SKJc&iI\"#n%,)\\)RIVXrrD4-FUKqc*]<;,*=d2U*c+X?`j7`8d$qn10[%!i\"Qs7J,\"8VG0r/PbFSUfmmDl;CU\\LT>iu3h&@tt!`g_lNgOt)=@l0:fE8rM!5`;QH.4I.:bbYch_c<6&A7cN)V27b/UAXPGSCn:d);:K7,LJ-(@FYMW4@lf\"V3^&kqW]F^9kKmA?g-s;2;Ri??HsgR_$8p:;XF,V*WL#-u+`XN)(YoCq.OS-ND1$hF?*B'%iR5WfBK:G^&M(s3QL$P'^<CseH]4(,'76Nb:tEoSm!N#*Cnk.JW,(RZDmQ!$>8B]k<GU]k=)=_r40]GZfCBqNP7rX[VnU6B6PItT`ZT%KB\\g:QFV?:7jbhNZ:m]CC+uDL[9N<h1@4\\Rk_NSha`C4'5\\(Iil\\/DB)oT>[17nI#+DV47')J!!8S/S`LbnI'JBj&L#G;W,)4.:1_B5&/em0,)9)An<)&a-Le67ItdM-0QWZZ2EZh$(AtCSH(mjMB`+],YNBV#LE+mAI2rYo)$Q+`TRu\\,4)345rnJec&A*BpjAq>qDkV1hdbD%)V@'SmT\"qUeX\\_6u7)=,[-SRW2uaf@ps.&GcuiLW_[XrP`<fNH^g;G\\D1f:mQNX_CY/0@bn@n#B>Js2aapbQZ(37^c\"nuX#C5<(jNf2o9j&1K%)dDT0J$^d9[*?fb]%bR5HNB4b8N=]Usn:Y1Z>?AeNW,p2)j<*R5IRkQmK%^V@?Hg0pX%/.&qWPi6lr]i54tBm!J`LIbT+N4q'C:2iJF/+0`%!_]Sp4!!iT+!X:jjrb(Kh?@JKf^6>;_FS9$YT$,C+H-\\-Tk30JV']SBD]\\P`;S\"fLr?>b\\Gd<W;V2aulm]\\OBnU9@!lMp9XNU@WJ5DMl+BH7q3G?Am(UH+GXf7:(nsd<W;QoNlEnc-^gJ0/l>^ke,_7Q^a_Q7HWfjIF?mPWuK!R^@9&Uk30J6(Rq/jFB.P*d<W;QoMt+Ud9!(6FC&jCc-^gJ.eI%bMS0gqU@WJ5DMuce8hQ%He(Ifso5n;fMp9Xp\\h?!2k30J6(Rq/jFC&jCc-^gJ0/l>^ke,^fS\"fLr?>c@XcdUQmq%%'\"l0[ISrrDmc:9sDP\"u8Gs*:Glg1rb_rjG,aG#i8RSe,\\jFOaWQ85r^9#dS!2MD`\"$)'UZffJ)6]Fg`-QsN2E-C?E+D#5CCue1]WE\"Aq&DH(pdAMSoC1nZCV'RG]q*Y,EdRP4$^pjjD3)ubf_R#&AhB.,_8!CF[fgfV3-^r'Wf3b7!H\"mk?lJedAbC/*Dq&eVlDb>E6_rMdH]0?Ia;!Q-gqG/ZqS7K=Zm)/ld^9G?c'SCZO7IqC@,ULK[<%pMYjL9:,rfAh3jgL3p([AMpXr`ZHlb=^jpVaL+!HkTX5upfndGdZ`8TZ#/!YlWl1FbMD3!oUsYKq^)BUt1\\i*8hB^@9L<p+`?pc_>gP7ARm8/e+fhpSD+V_hWa(5RjVJ1ZlN!=kc;WHaPRWU5T@g9P9#Fq<DTWh7,U13W%(5Kgd0\\E!)O1NSLS,``K7KgY*1\\@'VMc^'km7eG'_i10kJRSq-4JDo>VUU7DiI:p2\"'<M,;uJ;_lKX^Q[pC,N@[UcoW9iq5/Q^ZY@S6^%r^Ztgq2eS7IGaH*iW=ubBs<==@.>p4S/U7c]:(`66Mgd+XPCGk&S?t.T]&e!!eSf9ZaUaDaL[*<=IGssoIf]]X-tUK;)!%.bE4.E(bi@`^C^AqL'e-qq$2;E#8KaP@`MlDPCd#7UnWO71a!=G_G1NW0\\i>L_uB^3(eO_[Og;W\"YU(4i0)RKA:=Pq;54if_Mk%\"s47E7g6\"h*(Op$5C^kdeV1I0+-\\3q!bfR6o/MDu(Sm_#M]=@MaI3e1crEKZ)Vr=mIB',T?4D_s4+\"H#4&N55p!kl;uZ#Vqd(YCtk+Vh-Er`T=C0=N,?//FG98@R%as?d022RI^a!L)[nm`J307o#/<791b_Q2<9Furr>T<q6)-*q3[m5c.PX$N5$0HV[OO3?[KB`?B.IBcP)U[q0Fa>H+d!B!#WJUWr>s%;q</\"WC>amS?97ZT'R#HkTIU.6TbN`6CQ2U*;$;RU76Y^M16mBIlpi=Sr6&e+WP]r\\tVZT7V?)(NpIdW+1$Pprr?(]]9<.iTAu!`9DL8HB;CRa8>-?A(edo6&U@?d/C,in/.D^8NO=Eb3\"`DO6qG2oD/nZO&F@m($5\"sH#D`auGt;S$aPP\\&OiVqj2UCB-D*Di_!1k#NNS)52Lp7b`[/i66dcf\\F+<CSPS5*&t%OERO>)F_rM(l;;?/;5\"(9HetCWg*Q,FDpWaPP'!8GI*93l+;*:*oXQM2pe3U,`\\$M=Nml\\9iPkfRs<b)tM)LV^k4ZL3%kF0UR;9C(hYO+Vg_AdBh1(0c<dp3dhuT7O;\\PQcZ)*mS'FMNZAqarr<Y,\"bsBb+h4r@bdjI&64],[TeMUOU.Mt++%S8kJB'E^Co+8-;Blco8ML6c,$;Ehf8:cjR%*'81oFNictUGV(h&FaCMEI3d`K$%HNo.jmk*Z)c?HZ1i.q=4fcD[tP4CneFLjb1K'',U\"tsjScD#AUAc`4tdU0[[#Rl]7On0ABjlim4b`<Miq-#sC6mDIj'A]jf^0?qf6L=^PbgLC\"*?A5i@2>%)K`bsXrUK`K`Z6$NN,al_9mJQC1E:Z#<NA.\\1QP'[_:P#@3I0ZZ<7-RZSL+.X<7)U^4XW.F9DK*5N?44[8XRsI$mTYU4BenKrr?s?5[P\"m3-i0cJ+Tt4Tg'(X&\\*258WJkqTP$=Jd5$qU.FH3L#;p232-LR\\Mqu@&_8maoBR)/I@Ff4N$uQ1&VM7*8,2#$)4AmO\\$XH12Y_4_836YFI66cjD@Ftq8_I//cfGU$H\"=9&*B:(0#+V=^fRo#Up@P8R'a9+Z%T%Hi'Cpa'?.)cp1\"I%>Q]-RZBj+\\35jehBH)9oWB,j^G#M]0,YG#r>X71c7a;nrE>b9%1b!t3i\\VoNu\"BPAN@&oaS\"0J,X,7%ZIXZ>YI?5^T=N4Lu88?g%Lte1P0`fmkrZF!t]KE)SZDNO4g:5KX)5+Cf[F`%75k!nTFoK/Bc4c%,u/`qCR@\"G)NgeBJ8JefY6hTq`7;(d`jVpmi^tqb'co:+gT2HM\\^)nN^Ifmf_$OIu,m:S:SHYhu,e0HS*._PlC`=dtW@0!U3SRB_9Q6:`bj!d/O(WJ#52R':f[(F/'RGYTO`$dsW&&@,O^BWN:R^2OG.:nKd4-5LKK2(;gM8gF4X[7Jp70Gf:(Rb:3GkoeXHE%n5UZ-?gIWO/&[f5E\"<)?hT!00>8.\\6i:!`/rX,gPs$1XrrDV353dGYi]mGC,=Hr\\Y)E);aMZO_d=2roM$T6=r[:o^2T22J,U.o^'jfBo)3#]?$>U7%Dgg:>.4<O#:jt!hhcaJhYY.RATo4LWS_HK<m=pc/@?a%$DqR\"LD.=7_DDlCrU4gJC6UU3XDJ>[cU5F9/XY>%CO6F<D(]#YQX][EH$5idC/:X*a\\Cis.@gJ%%_ED<N7@ZlK%R;3ImPq<T]Y[GU#?%<S!1lLgJ'#^kcj-f7=H^_\".lob$%,05Z:#IU$bWq7!9Cm;+6-^nhCZu0%8Bjol?nNI6,kmYl@a91k)>HQc%G///^SV?nih89)Hq9>3TLA#gdMYXo,&?WoW_e0^k6UB2r4h8eodp^EA:I[hBo[uDTiMrLWDE.n`+AYHH`uO\\'E8(#dJL-/rr<kI9*_3j:[rr6aF0;[?c;sEq]K7hrZcl\\%s>(Kr[V]AFe\\k)T5W-fV171u!/MDf511>80/YlsR$RpNYhqnL!+u3TFAVfc?f:qaMEdOO<_S!tr[;(7Kkfh$M.utie:R%D8,iRur[rFa%qSE/DrRtqiP-n0rL`koC&OhjeO9E;_uB]M0kMq5\"'^_K+(_;L+,T]:Xph%Z'-%S%6Q8kdLZS_8Ft20Q,hbs3fK3NC#Dc.i,dAUs@d_N5X=i%@$V5[&9,'QjeV\\MU\"Q[gP^!fD30D'7A7B@[E`IVu2nRMsLPEt5A0B<c#H/251+r\\Z^(m@4QU:6+'nm@97bYJX3jS,43)ucn$Cr5Y/FoXXo1sp'%pJ%T2]lQsUCo9Fh9H:o_iW(qRVJiLkQ:)Zd+tYc*8&]&l(;jl=UOmMpC<\\pjL]_U;YtWk\\\"<`mCS\"/CpOJNPD)2gi!B(3i<[%drVBRZ\"4-ql!dF#IIGlg2b;UH1J5q**(EAeSWeG1@G(dLcIlMKdDOWQAnqUt]c>JBOBpj3k_,/L]&84Y6b,?;@5I7ASC&3ODXebY#K\\U)Il$RM^])aEX<._?eBl@M\\U6iHVHAM2eNU)t6NXD?IGt)_agfeV(^?**f32=r?/s!\"R@<6!n?u\\k\"bMB*/QB*0l>KUkjPgRh?1i;]'*\\:g%FU8D%(h=NIOH^IeVgC:TR_@_R(7qE60o,Ot\"ihF&O_P+`(ETai/65gbCc0I)6n!Emicccoo<AW+!U!aL1&MdWr7&>/nlU5P*U/Stn-k5gG]XuRUKN\\M\\he.Cjf@n)8K[kBXs5Jg*?5=*g5U)Gt`0Z.YL<@o1c9+/X2K`;$H'MhA!4fM/n]I.NZ!u+q4Rq)\"A[AIk_H(3>D2km?/nuV?*240=Lrr?2PR-m,apO_\"*;/(Z<V\"YhYTnj43&i5l!``S.2&1M`qr@h&2btWuL(eqiebA''o$'#Cf!1(^,:=1jcjfO*q+t<l<F]7k'=Xt`2h)RB,,\\R>bUENh3<\\uLsPK(V\\5LT.ZkD[rY0I34<3D6o]h<5!EErLqN<Zm?'&m0^0Gdo8(0#Cb3gX/,1eU;/&Gp;m9\\U3^AQ9l2%P,_mZH\\/</Hs8dL.np^DQqYDecL)#GR&V?`c3U>J+bo5hTnpTu)ak:*r'1lIX59lc5LF@5e.H=;)9!:V*>fT)FoWOtk[849ZsT3a[Bq&h!JkcQ_QY283\"%En(h0m<,6X2:r,@r\\X!^KF7hb,?BukiYfi.*D]]c3jg,ENPQB5f)L2:0#Z?*?l`^?9AL,_S%B\\26P2ap6m:fJ>hjGm+\"nc\\<)Cs<%*jgAM$33+Q,\"#AAZ86+6DK1?3f8K;!p0a&Bq\"ea5]#oZMP=W9cfNod;Pd/O(W-Y,B2-8l7`.>)dN!W5-J:E3&F$W2;@UA?kAT>\\Q\\Rdidd2`Sc8d`->h8;TD1L)YP>8+b+cLhR@^KYJ_(dR0ic6<dV1cDbGdJXU93L-'!b2;hpjq7e1sH9EU99*$31M43^\\c1\"!_,8s'9D&nNgQ6h6QM%#TUW(U*WFg!RD1aF,P=@?STAp3-VQ,QC<0LYeE+rGIXXLj3!6aA5fFa]28$a[&I_qaBOL)jPA`=-@QnmUnO;DJE,#<T,*N>riSI7lLZ*%];Ak2U4R)*):QEFhVu9N,]:\\f4nPnlj#m-4pqn6YOm[Z/!o$`t0TNe\\Y<=-Qq[^G)`._3nVLm-?a/__++ug240=H,<?U6QLo#^:6<Bo^pu,(D9X#;,&q6\"]Y4(__cZ6=g'r]F,Ui%?J<J9i@)+m!N5,[53^#$;7.m#sKT3,LW*tOM\\SI.aeA[A5+Q;)>1h,XhnI:(2D%LW\\D&a#b!/V[`b8VSIBLG-(qH-nVXQ_)l6V^b?gCt2:g*]H36C-Vp9C@<VM(/r]JAlr7OjT6k,iC$tWaeT8imS@E`oRlhr53pVUM#icQjs+;;M$k21iV2@-;IU-hO*Nf!&;G+:@'C&)Ha_>aF+nH'GJ1K&uJ7[-7FjFp/lNr@Ru32'&ID\\^aL=[.op!GCq0ro8C3bsIMQC,;1KJgQ!=ekNgrF*rr>s%mltBh0^LQsXept82He:_q^iYA`\"4fZ\\_9k)bo8ai)?B07n5a;B))-Fa<d14TX^)bR_bt^l6r*=>/7%.PG9u_\\L?0*llU,6WqpI+O,[5#.T__b.U(G7[5T]DIgFUf@):<\"0]\"B\"!o,oc:#Dhl&'beC6(i(qPgp!UoMR4N2J:Q:VD#2P)i;CorLi!9@Wkr6C'0Jda;+D$Z7g/+)f`=E[!>h$*+opLt\\jaKgdg\\E,RM@OchKF+LMqW=1X[*VL'/3N^D&[`AjWY)>kI5]sXlu9Z!US+i+rB)LR5k`BZMqucA[6g`GcJ5tJ^ma.-L')[VlQbL)R)WX/J]/1mGS`^Yq\\T\\5d\\fBF!,)Re;r$C)MD+f*([?KoLiO>7X<p`%9S>p[1%$=:RFICK8`OoS8LYHZI2p=MTCUaSF'6qFoi<%,)R3q&E^B$A#O(74\"Amq017P,I\"CtG[7?Mq+WHf4Jr<3rdPDF[0q`H\".fb&I7hd3V?=:bc%%*.9pJrKd&Yt.?LBqn*EI\"upUE\"(Y;MpchP#43McB'as3(CeS(^:pUg`e#*3&\\WRVBrmoW:ZY(7g=\\m'rDQVFJ_Oj.oo\\%b7JSP\\HdCK`k8'o(t4$]r/_IU2@o(E1fb_T&I.!0k+I>t\"BrT;3-*VPIj1[0TTJZ0\"O4an6>6.m7>R[ma=tU_X;k,?epJ'D!['D0_B_FXh*j8=6etjEW8f79,TY,S^8[r<,4^%;6dRf%o:(/0-B&$Fc<CR&LMDDia\"pV,%?T?h:puD.0S3En2G)ij6O=@C>dK8`4@Xo6-,eZ7G_*+'_#.A,D&4u\\$Tc^lKJ>;Q]Sk</)%aGn2OqKr!>&tdMFDoPlAq9R3K@N8UEds\\?QlHF[mpcb%%*[X2YrRq.\";YpA7SI_;;(i/=o@!ZoL9bPE)'l8A/:0;_GGg`!/[KQ.#uqg0S,Wg72lVQ-^\\^=b=A>5/87Y8QNCK@Gc`5V\\'dP.0naqbPV'ct&KnW=4AOuX:q6?]/PPu;!#!54_(_:Hf$>ea[[A?S>#63lL'Uu1`#Kq5<`ft.@Xg]OdG'tQD[a$]Q%7Im>;RW)X[c/W-_H'X[6*HGR_k<]=7T;Yd7RQ`0poOJ_8NjeDc/aI`E\"Mp2VlhkP_0QBj:5*AH5RO\\9E7of(oY]WGpZ5F@X-q;9MK5XS>R&r\"nt'bcP.uqOocf6`JH5rJ_^($ItTpp>C.M.-RmL7H;.Uo]7u2]D6Ofn6^PtRAft?hKO:cY(@/:nDf[\"X#_^0s8kc-E-gj>:pZmJW!+d-i5[\"*Q!3kUujt/1pGc#i7\"qqDPFb[>D]SXg`MrJrBPirC.Js2\"eE5h7A10>INe6GH-I[n7>iDY\"2c=tHBdb,h'L>pJVcKi6u3L_q+I;GEu&g1T&<\"g]<CK^GTH#/pmB6eT&87=(i:l>ST@WpTCRkTe;^`fO[]bq*t)F-/SY;A44(Eh_@J[WN.p6go5Y9UO]$-LIgJgXdDgn?@;2gA^7iWc[']bCml*>B\\A#ehgthnUghkcL7>E>kXe+EAqn1E[O8Rr:)dnr=/W5P37#g<mht/-MT(p;iMr&+P3(M1Hf92PElKaG<JsRqsP[=krY=CjRC8:rE%$L`PO<$Daoi8\\Fa263-S1nFDF!TJDJA6rJH7jY_j%)G#Q(<0JNec@(A_-JWU.Pj1in&JuoJ&Zl@p.%$/7ddea,N\"IiJ6Rb]$U@$%2`pj(^)3+jh5`I$XnM:TmKZoI+;\\^!I?%Y4qc0'Ga\\aH19L'^9_;;$\\9J2Sl#V\\(#.7,l1H`?HZj/:N]7,OZ9X&4:PnP&i)r'LtlnLdWJB\"/m2;.)$l7>6P8[]4i[5E?b9_>(jkp6\"8GA!0.P5c;IA=DTaTMHQ`GDDJj_3bbP+j^>_bC82*9h9O/&VhSB]M?^4JHR+_Oh.U&.Tlffo6;&E_[qK@8)&%kJATn5;G&SF:<m8/Gud/k8?\\KLGS5OI!L,]=L:UX=kJ]XpskZ_WW\";3>T*;$`NmSXe#F6gS6=!qo0jD)GVXIOZ2A@_mog5s88dDFqZt7JEn$CMVt$;kA9:;U--._LPNO+O@d9&uEq?iPeDpigM(>HK@T\\VHlrfaYQ-4*=u\\'$aCP3R=T9LZUC4rCtAh775/T:X1$]:fjEC$Mp%tP&d8:`O@IJ&58PGZ@DOtRLc7:YY/RFR%k/1*&D'IfQ?CGXI:3:ZL(JnH(96h\\X<p9%qVm6PY62IJZe27+q%8EdV6]nJEU_#e:#&LLa\\M=ce%jYO`;(C)$t^)cN//`8mmlW=+OGXC3=3;GQs#\"VHZ<'LcqL\"NH@S?oGQjIW]Y^<C=eZR<'0*Y1qFE27Ln'o%\"O'$7YF%6R0V2p?YU:E&&-g\"\"+,UU?ZdK*M32Fa+`M@Z3BZUbp(ECAfR@P+S8SZY6bQCGPQ7g8'm\"e%-lRuZ5Bmrs7O@V_eZF('9HRK?j&DdZ5'bjNh5f7jXb`JpQ)RXXW_k+gu5j$/P$^Z#L&er@QMbl9_0/\\Kjg8m^CJglKXRjH-`8XM75*]U2t#;?][35Z:>5\"$:N$A&:1I;%R]bCu;bDqg@MT;HjG%Z#k'[A#q'F2T1Pc,$lA(G$L!UUSd,3%l#._r6>!^1=t]pVUan*bU[hPal[.#ajm>ieYT`_K9F)!4=#!+OCl7X_uAEL_1>L:kY3hE50A]_SGUZ7VW/^`8K-JM=)_NL@iLR_;O)Un%94$!*F,[m\"m$j?]^o_eFQDrL<uPJpmFos:tsLI_Y.@Tj12%\\3]TUFcPJ,^F#sG\\4#+\\\"AqKiAq72ZQ(+jo%9`A^re55BdTLr!jDZg(qlCi`B>?![?EO_qk)L0I<q:eI%Wus%UU+ce)P/-pd$/m6(b.\\na4sN#Joqd#C'jEm25-o,\"YD7L(T.\"REBK$!e,!n_hlGM+rE*`'@hRIh\"RLdl#n+!I,R?#!$4>&G(S&uL(#m=Ea>XNH]ij(0/+ZWG%'(`r;^VS.O_sIPYJ_MhSE>bK\\dRRjD$]tQuKVAm!)^KsZirC]SAf0oMLS:m$rr?[Di]rFp4HqRGD7h27:ra&RS$$Io0=54pGT.M4&>m='E19,8-t9hh_%\\OV=\\&!J)n<mdIdp2E4.E/kZ+k%2+2r#G%Gj[b-t*dJgb\\X,Sf\"DDXX8\"@\\+D)9i-,\"f*F`md0RoO6C,Rf+#Vh935Vn>?G[4LC0Z4qJ@[mQA?nO=Z9f6YENM^0FZCN(Vbc;kEK,q$a^l;:cF>#\")@ae,I%3/El*FN]Q-(Ys@*+uZICpQG::&(Ob(UImXASW,>&Ab+q!X0PTjOBMYeX*&UX0?)s[1/ct#pOXN0c<1JC6q@ij)MeWhH%;CRRfuW]MP<)mR2RYZOQ3L<_YphVY-JNP_(TMiQ\\Y-!/VLP<,Y,qV$+[F!/<!8li8ecFA^)+LJ#/0d?kI%#%M=SrDZT16sriLmfXU90!&aEL(,);>6;k6b[RY6MC37;CNtM3m4>BWUU\\W@@?,oYW0G3D]%5d>*/E%.]R;NU/KCg,PZR3=-Zb7-gUo2HoXV5S=!!u2f;FATn3-V#$1MYIoM,S1W>h/)2Pqq/W!eNMfNHrc!;N(._j5#rQ/!Y?Q4<828f#QO4%u1-0*pUSWPbWgcO'B);)#bE'56#bIN^ZE9g%fiGd\\./l3ArujSGPY+j%5A2=]0I%:M&Gk1HW>YsCkM(gn$Mgl*pjL,nP`-VE\\)j*4C[-o\"9X6mX<\"#W<V[FS\\>N_?l;<b8'_S#X:M[7qqZtU<oG=guF>9Z/%;0ROGrqCgIpr&47#,To'\\F919[?li\\IK\"p/k#.`nDm\"o6\\'M6)jgG#iBZAE6PT]VdP0OOWZTPMc[E'Q,JK$_4UCAGR]_0hs8!!\"Lo%4]\\_K&)mZnBYY's,WkHkl!Y$'g\\OGQJG;)K&6R=<PO)D.(j/NBCOAUKAOd<G.<#8-\\#73ZUehRY,f^:$2ZkbpYG?miN&G.S*<,PahF?(\"GQ.Z_d6YZ><fe26&(_'231&VN\\Z_dV5*lQ5#$?Hb>2(6k7prauU#REF)asYO7i7UD8'b8Tgc2c#&;ick4Z,KXQP>fu$XW8R&f]?h7CB5IaaMV1;7&%d@G56s>iL5iFKrj^8=i,J5R;+2lU526#_[eZVBWfbAcUJW)CQL10o0-`+cZ(\\8auc`YE8tT+Or=mqkKq]lVdHPq!:t/lC,`a&\\=f*/A`ABRF]qA!P9*tagf(e5,G.d$(Oe48l[2:YC'CmCA3i0n\\Io,$]Y%No2LOUr&E1-?##j(#dSS^g^SHMc$rgT?3P*##8g.SekA0V5(moPm0TgPrQa?*!U5C.eR7j+$ih\"t_-&[oH.DO;<`WpZ)3?5YWQ\\/85!(iE)9junS):bOGl9uE+k7oKi^C5bXVGj3]N<,&-&B2_Xe,93e_mr1(QmFHdKi4[prd(Z#`U0biO&\"p<UU*eHEAdWr=KVLi,cbX(oT9Ag+g*t)0nrm!=bTM*YCB7nq84]eV0aS!&Ec?7dud2@hs;FZ\"L3i7Kbc<iGuqAfUPM\"PDR<^^@OA975g6A7U\"1L:XNq2)^(3p(j'9Oo?n!%.tQHs>1,P4,<g=M74ec(===0;3dBR)qjK2LGq3'66JJdEP/:?46j#9fF827mn$3r4X?3/+McN4VmK`<`0ZU1\\`<^<qc,>Wa.P2[N:YM3'#E%8&\"HH5Uks5DCT^+:VJ@0KK9*UC/`>lJkW>$2$\"CmE]\"ZSmf9V&]sF[ehE\"L\\g3<mJ'>at=Q_N9Y*A$[uLoOoriM/a;9c&1@3_j0'a4R)bHO4\"T<P3Y6P53[bna%BYBX9/+tWi*Xk6W'gUk+c)\\'\\L[m=PIZo3Q3%[mT(($<K#RUu*)G[1D(XZ_]cSdlj2aH_M9HRj[?NcLWQebtQKc]]<ZVl\"ge;5e\\c#_&b,EUTB<__:-N=(&LHrdt>1_*RZ>(q1Q83*d]iJ>\\9[?4n='k%^-d4<VpCnheC(E#BFB5-5p`;`So-A3OeHZ?<2(<0EPZFiAR`3MUbJ`jQZ81i>c1Qj'8D.;8WP\\D!mr^Yb8+lE&QJIbo^.]p$I94,&65d$(fO+2=c.b3Qq03GY]6j5?0SV:#1CQMho=[R%YTV?q$k?SV9>!#qKTM'5[\"L8*(kE;7E:h,HT[_AV-<L<fY\"Ke8.,lM>p?KqbM3_%ob>1.>':cps(iO,\"\"Q,P''\\rMoaR22o@1^>D3FsCm^uBf/$sR75.aQM]'2mACdF/p@)CX<5=sbjKFsn8]7h#)KTt%VfXMkp)1sh@,_[K!?J9.1e.%lSRUpCYA&.q9[+u`r=L]ORZl[C/rNlGH2%H73Z^dRMqe)E>*q+:W'S43-<D/FP7oia'!MBg&,m\"MFld:h2\"&(24fN%M\\*Dp2fm0bLO`G`KjUqagqYbuNkL+<.?#1Nu>1r!J<@r6>[X!Ln)k[\"QlW7utcYoJNj'XU1@3$XFS$7nB2`T*]pQAYKrMLde(m`?nh`QYJQ9&6uWDB%Blh(iEknK\\:/?$!/k-lVd!hD3I\"r-2&A^'D48cO5fLLOH@Wor'f<+%&*lQUW]D]h_#88^_G[oq'W`YhS>aP$-42T3i7<jAaDKh)Prr9M/AZY!rA8C/fPMnoP['`cIY]_;:RV\\E2OF6*)[7-46<l:%!igt_0:deP6i=Q\"a8pYghp/Dq.+p&<_&RM863SHA5jM+KLD6O99@rX;Pqg4<tCd.K@+LX3_p8(Gk]P_03%J2<8#.uYH_98m3'eF$sNbM-)?F?JcO^kg\"8_E*/X&[7iml<p-_r@%TL#37%6T2+g\"n#O8q)OU9duVhq7(uEG3#%!6<Ps(G1&0+H_>Cg;MU$X!-Y0TbX+r6#D=sfP3/k3PDpt'./_h)Feg_/Mp<mg-Z9l%_s&AjOtRf@i[B>fa/$\\\"9oM\"Ld/BLBO.-oU&qR.S+2UIL`M&6h_Xq6fqd^1+RoIkdFiQf`!;`!J2fPm$<B7g!\":2`lE)$A6&4[_[1)SE?K6dgT`E)+7SkcXX](Au/c\\7Lg]\\\\dk)GoW;Q(`,CGcG9*VH*arr<?*R9W/,F,48pAhgl3-[Tf\"7b*?`[MAj\\;+D=.7eA=pmg9nR&R*WmBVK2I:d*a*TRWl@6_I3!+N-/QI*m]\"TtAcb%fZO2\\@_+;>t(=Ee7#]$p[IX4JEQTMrlOY/GFps_##`Eq3@ROto'28:`'6LHWUr;PlT&dCoirks)S-!OeB9Z3(9:MSq>2aVPL_6C@,Y-*n\\ZKL\"XNVG05KjL'C:e-f!,/;I<K5,js9Q:F&os!9dqi#c_@P^ZaE\\OC/9Gue@#rKG`]?7cfS1O1\\mk8a&Um\"TkS+bSgh;+od!n*[t@Leos&9/XlkuL!*$jPL]AN^bfG*%dC:8T<S.L&jNQP6#hsFkIAl@?,6UC@pn9N(\"*We$Z_dOl7RcuRPG*01(c5Zq@LP`hW/%/,70%p+Aft;TLIDe3N0@;JjkT91I5EVoZ<V9l?<gL&iaRo['](C;ITIkTRo$U=#U-eV<h\"Fa[9,_idP1TrqoLEP:'rPZn8p0R(k>\"26npn9Z\"q8GI>TC)^iZ\"-oj6S`)rcT!P1L3TdP.n1:(g3+msYmQ+7#![6E'#U*f\\'sCF0j*E]fYO8Y\\>.&oF18l!]KT&^eGrY-^nN`7eX^/*s%=U,!<JFde8ocDh`RJAPFe+>7iQ\"7ZE1'c_2t(3Oh_gl%g62M<\\9\"dhgmZ1b*l=L;H@&Et?hpC[ej(6_<-[2B\"=),Lu4-78s5daf4!eMh?OD<P/V[S<c/$cNS(FS2ds$5ukA4<t+)B7Gp\\<7`33)6cBVM8GAc6e+`5MX%b2o2KNJI9Q2HWAO,<;k$_JDr&BK^>Qp@f]RS82_NcVe=Fa/`B#NMlF3%gF9l^U50,RV.@g?8RGER41$l>?YH+/U]7Rp)onV50VDE_manmO.E*ik(-ZrJsimS-`kas!S][P4;_\"HWeb2Z5bq!mV/lf$1+g0\"2r]lssfU7[[XgB!(`4D%bej:rA+'%E*_eq8EB1ch:b[=05!8)@3066mD2DnVV)c\"OK2`Fh`\\L9!k3\"mBSHO]Kc3a$g+5F@;*e`C6^_RW3+50?*Kc32.=g&FGj`bW:^8[h*dmCRVNr]/,V>1^2)loq(/]-3!sU6&O6P[!tXUkP0a>MX2$37HH2*$c<X0o+*k1MUKHPX_>ffIF2dB*1P\"QL.X1?rZFP^NQ_*a6#X1b>!@0cbsr?9R%jXm%?M+NJg3j>_#('=5%ldg*$c``Zm5SN0_9r$!/\"*6UB2jh:?5o;0=0'\\)B!ssUWB(&$nG4_1e5S#<.kY(!!pG!XY>eD:>h.@p>Vce.)=eJpS^Mt!r,nOo24a;[5'RHN\\NEX$p2a+oT9srf+':N(OK7U(8I2Ui\\Q$V]uuIlm&PolFfdU>^GW!l)8Z,X(:L:'HZ'=,j5t+I=%1.+nkAG7HW=-WJ2o^]A5#i:F#MZXT*76]<JJs#eSTS(R-_q(A[CRIA)F$6qtm;3Z52l!Ku^4K3<d<umZ4PN2YnfeR]Q`h5ZT((I1?J`KLEQ.L<&+(I9A`k+B#`tLqY%$cUXOLVAu9nZ<*$](W;W6omEdlB!Le]r[cR%)d\\A\\lI@$oT0T2\"h\"\"D%5L^JN6_:,>+G`N-@*0)k-k4+Vni/.=H!R2\"HD[?jTK!i+$8!9]_K-E):%nr(.QF)Zq+uq7!-9bl<\"1E!0Z[FsQ?Sio9&'TEL==!J^kSYB29`dq9;-%Z?u.NE$r@fDS0Tb_,O&Ua(Xs\\gKTJJYJ6e&\\htH!=Xn-92VK23T/3q/%M;l%&@\\[YT$\\uZ`kFh[HDkT\\jl%h,K'=j];m9d_[>\\AQiF':X89peJ)?I51V]8CsW0>=,GUj@WBUk$nK9XZ<&aMeGcjUa'!P8Q^7!nE\"aPAG+H^<S^FL)LiXBV]0Y/@5L(A\\Y1UDR*<ISp@A2+^YS:4j3,\"]fp*J4Vd'P55kfPH%:Z`?>Dqj%D+$[,5p</jI&V^n7Rl4P\"fSBdgfmu<E.)OP#V%f-?9Z31Y1\\>$1D?ErrAD/-(+.fJ6N\\2h%o\"[FR\\D.!SmP[Mtac#Q`3cAF3-DQ7f+eTQG2>.4U^:D`_(<T(TJ)G1tp\"2VW2?maj!Fe>2-$]A)f*.p;'pe.?)L@\"C@cV6KDPP*%c)ai\"md0?lg8:dDir9MaADQK$rl/a.nLb_lX7)KKi*D3hR*O2M3siKRffF:$BNQY\\J/T0ZI0qZF%VJR(Ub2!r&#Q5OfpA+ROQmRZ?$Fi%RS9jWY@6_\\6rq`<MFQZi/K%T7YL@rPV^<b=S\"]o:!S^5Vr$_9/6A8FtegHr#)P*([6W?Dh6j*3)8s03_BJAoSAUQG.dOA\"5AL\"6MERf\\oEG_W7</J`T9o[8i*@fQs#(pD*H(J54o\\WaVmBo7,$$!.+eiSac4a>LpF[J/L9sr)tJ_&dCmAZ2$T&i(%_9l<_AXhgVr&oN7>LO3cskRq<g+IG-ggreFm_\\7FNRW2&@\"`l+(:b4p.nS$G3Rrka;A&Xd/Y5Y[.##I7MC:,q$G^Q\\O&.j:eHMl*r+<IFUH6CAYj8L_+]UQI*&MG\\m%WAAPhkoe/eqF&eRPrJMa=.i<W-E8\\jtpD:\"-pc=sm]>`:j=9H7G/WJ`0_=M2Ji.D?nLB*/D-6!J+\"rDe0c\"NjpLB<g`=rTbJ%Kus0BOQ^34f6Y%LiYrK&S?lk1M$;`:#2VC'9Zo00>O)99mn:('Z@s:5Xj*0[,rcC36Vq$']%b*!fXtInR%2M#?\"TkrrBNgElSNh-hSO5lG9sVW6IWW&Ujr`keDlP!8RMr6QB8XNi7L-=UgB/NPo4+d$_[@o0P`tEtJab;!;UaLl>buCLO>&@LY$=fd2KFY+RRJR'b7l)at]/W:6nORr;kKJ((a8:<mV&S`b$%2eT%FBO3*e:\"MAMIp9+/&o1$2<.(XVk*k4SrlT^tClose9oi5u>>n[KEL:,QW*99K9*\"tWMfQ1NFr&r&@/W!Yf=EF!55sk3X1fN:TkfMM6gTq%$;/\\C6lKsD?R5.SnDBVGFAS,;_uV(h-KXO9^+0]W4=4adh93LN2CJAr+(=BVMt9_:FK_]Q$hlYfSE'Jg:#QUPmFS)Ml>9cRiPV6:Erb%[M0<[$m\"&oLB#oC'$nBkcpg/u>\\'aF^<.ecq\"HF^?U49!`/K(?OaP\"EZ/&I+_Vh7_9J-02fW%Pqe3u?=,@,O[fMXsjl1;5*:_#b3HAO4FOVDM+79L^I!d1KKr_uU>U:DoRY9*Ft!0!rXYVN7q&8,ZbHl:jSC?gT<u7<HI3j3<&[oT@d\\e8tP][P+D'>2'N:f9RqCT,`0Z=IOfWWQ5TQU*/(9MT06Naq6s]1)D,Yc/LA:P;5e^K4;2oOM*9\"!dQ49$S6_UrhWQE8(e[h.8?2BN0hl-IMctlPAqWYmsg,-LE(4A6uIK@c,^%0K_lR&=@>r$]CLgM-^pFZ4g.aHi'R)04q70/KU*2`'G52\\,4P>F9bagf9Pjo2HQ[FABOZ]0+Q@VY[:Pd+!,O!o9X_$o\\%XkmY7eZ`.boj$h;aH\"nQ>OCgX!HL(bAAklhECr5=M/\"H\"#5Dh->%h,4G2;/`&_$LO=J;qnSlrCiA%+V)mY_0+:nmheK0cH@lW&h0<QML%KrT3iuIk!!Jl5<jTU^oq5`/BVY'>jot`/Ps\\eFii:B,rq&U!%j@8R.mc+.6'6&k]EP/D3J?Xj@W2=RmOM)!P=a,eihG-Vrr@.h>o))-8Qnd5dfpc7SCd8J',tnE#LUD!c=pJ]cFt(r?i\\R99ZjX1(edVP(]\\a57*\\B_qlLWVELLm\"GFILLKD.K/'hi$brrCR/od(nG+n(NN:o3$Aqk5rdlDKJTkDefiDjNsljd$qBR^j0jWpd[fiBI6DY<`&%d<T07\\RqZiT#P%L;DC.,I)kZD4^@rF$M0i1X5Bm&I@.4W4$0]FWN!qY^3H`+m]*;GONRR&8rin(M/l:7CbBpYPh=LDjk0+6EW,n;e`5S!>F#o8H(AsRr-B\\:i&FOHHSF@kRQ0IUFDYcPrrAH7!<+-`>E)U<F#m91;6\\tU0F`8X'/m:d9ucG\"4QZ4H*V(CI:I\"]\\qW=R,5>47#d9s>2TC`j5?g/bK9?LL'/6D>:8W7KCQ'k&Ae'+F4@he?m^#U.b*\"9[-ER2pPA4$XTFG5J?L60SLmWOEu7MQjWUB<kH=A>j*?eJVc-flR&g:hLa,qQW'`a.]ak\"Nhs.bAKhUCCkb\"*]eD?]e>%PjY@FA_ubPXJN0&:bg8RW6igpjI3KLjP*_ni_,2.(**o#52'?/*r,\\)A#qCjZa\\^j,kf@46iBFF$IhB#S!\\N,<e]#kF,fIFlc9:VP*>s/;JsV>4G&ihd%C+_nK+F\"D*35nWlN\"e+%+6de!Aao;pUQD,FFeg2qS?<h!aU-H@'&(naEZ?3O.^p]H8#9HS!`^nF52mh_-!abXm^5Ui]CDn-%2t'P+jENl&%o@LXRp6h\"e7'\\O'-[\"Sm%KMKHhBO[+\"`Q'j6Zu$Yen2snU_Fm\\(BRM.Bf2cMq[$sSM$D'@\\O(<a:*Fo$$D1p5urXokp7R-U3UP]W1_\\&4Ni?F\"#*?!u`4Q9^=.hg*C8G*h\\:m9CpC]hif-qS$.KQLMXJX\".,A\"ScEd<C0l>Q.:!N>iBJqk&UkoD6))$:Gd4IJKsRf[&ciR5WD^5an04?42NYofa?@>$k1LmfKU]XVCMGn=#8^H?)hFd#NuiBW:9FZQW(;5%gK&B13+bC<aTA0u@A9.ZK+70TMP?a'K\"g^L_BQ#?\\!2Bt2KXiB<i[WD^j.Xs.02\\SZ,;,n=OX9<*-GVoO\"B\"j<*2R[>-Q`W#pV$!b/f@'NJ8!%!esq>)aIrr*,5XXI?8[*U1gF-&@=E]9r=S!-+gDBupj!I7jErA\\\"*+p;k.>4]*0;YWpN'<m)Spo%r]=?fgDmSW3O^=,e4Qnea/p?kfX!)WV=lKIddS0^PtUBZMAS+!*N%Os3]F:=jn<K4MkZpBL8#fW#mKF_Slc>!u+$$OBh_h`6\"f)%FbO_V0WYG$9aA\"UuC[,3$YR.E$;I7=J\\elZe.r+$K!Up9FJonDAe,tp4r7+i29(-XU!-@H6u]7#:^o*`Q>jFO'<\\pY8oYdsUO=IkiaSa5uV[i2H:W'=+t'a&M.3iR7Wh)72#nV[jH=8lG-(lg1%#B\\\\..p%*[5'>e:&G`+$!\"jKC&U/:a&FQoe?_Sg,b;%J7#8ZL]Isb99?#95$7+iHlAU1F;jSj]p`C+1TNUoQqId<:1gHGQ:kg)J[N90#i+&Mf[XPYkV`/)=lKJ4(8,QMZm/P]1f:.^Q4M3)r3S_'$<'p1RG#Ym6uYf($5+UZ<A19t=K!^oC0mC@]_*?I?X[LaNqNr(kS/'f+T.OLf5oS<:I+3\"6-Zps@ooUZHc:k/)O85Bqfa^]]q=a.l5P[U:/*ETOQ9LMTp\"OeZs@er(:MU9]jKJq2^=SG5HQ_N97oaB[BV&&N$=M!&)EUfYYO+a?uHe/E_r>++f2gsq0!q@ejmR5?Z_q*e[1VK*Dib=ke/u%)M9t_IKMK/uC>&pG#N7I$1RJF%AQd<N.D?PO$JUTce'1dZo;2-R9=RNj6@PdnW531'-8/F!$$$*]:rXg<dR@TL8;XtmOgjXLNqkFZB1!fflerTYt.4_oUeJi#p'jdl0beFQU'3ARGCWh\"'V*TE<o4_'+Js2Jq\\A`3@HQSY4;_MnM2Wpg$PWY%M>*hGQ!*?k+:j>3XrB*&<f>=)fLE9*\\bo9NL\"3b#@__`XcJg;rKNe)`;UPcLocrgOJ6Pd0Cq\\Scf_UbI/7Nlta&TAg0XY-RpD\\fc5BFqPCec*tT/,XL=e:1%n,G4j/\\R35iO;_9X0GBFj,TXn,IM&rl.M;I7\"Ct%CgnOk^PG>t[AE=JE!>p?3aTS).6e!3Xp`DcEL[Fc,(0`N_A!_,llYhgp\"qnebKA:uc$o4=KH`t$lF<7GkUd!4Bl*)X#IVU]'g$TV+%eD3c:CSXJ#e*2%55VudA2u5F86(jV*!0c\"_<Uiu@HRdN;-mN8E<OC$:1eMO`058@j$+,<br?H5rfPUYr7??un*Z56E`cDB9P>Mp8[l:lI1Gbi<,q>>g4m;(]BT!$[/6p\\okt9;Jf@%slL\"Gr:>40Limn7;Gt\\f\"W,uAT-XP%D:bi^<Ar3@^#:Z'[:dZ4rdTR3(Lho4TS/Ji`)df#/<g%JA6RU+3/\\O[Q?gWWh'fdi^p&>$#-)(JZT?AQb#Tm(tEe!<Rm@&iY![?BUA-S*!8J,WO,\"\"J:#.R`DNZX,k5K#8@TC9W-&CGuh5?*S4RGJ@)8Ml&_#Hrk'*7XPG6F$'Qm@%PDh>[IRO,!R,b/g/%T]4,=iLb.]AU3A->\\),j?Z_>TZdMHYYG2!.1jVfNZPUr-.`&a>EJN=GmPk)80qY-(b=DLuRu^REM[^eWi.Nk_GTF<hILk!/!6;*p6n1n)hph)`_.1;SK',hPq\\aG5-WFi'SC:q,Yp6\"k!gk'Pl0>eRI`mD05.m1'kg@t[nq._cF!500%p6@E`A&oIn7R+q>P[?eA/LgK,5SWk5(-N&9eYVWrr>k.r-9k?kNOgYqK7]l3JAO%qI/lWT,f$H+4=2JC&KPJ3a;UaC6>kCSPX6o&jsc-@@VLliA+#H;Z?aXAldmA,O1\\rH@G)X!)f*PS_bHo-b5nG\\=a<6r;uD1%S;1clLf4DG3gZ4EA4##mZa!qrA1-d:B]<r8<++S*Fa'Vf:_T40].'AfiX,/6@)6%$J+2W^0CB3&6I^J6gJ^JM2JiT0F,1>?sN+1e[VQO^?qY'=H6,?LaqbPm]epsI4>*.VqZYa*VudTp$cBN9;b(p:.f^ii1D`a\"j]$BpNfK_:4<quT8_@mae,bt<BhsZ1<4,fA0k50q6*eZeXX8jQD#Ojp/&/0/]8`2)'P`<$lTZ^70MTM1f7FpKoW;,1>KX%0(8F3c6-o9QCNHe7J`!94%JNW=%AKEF8MeI$e3-IOSkDqa91fVIj3<0k(&13!>h%j_Z4SdU3K$3b-a&4rp\"QSCps57F$J4pqutl)Xl[qW9=u1DO4LJQN/u<:MYojsc*([i-)c(=B-qZSPJ`@Rd.$@ap/l/*:#Y`+<q5IPZ$^BaWD0V[,VO&tN,a-;jn&:Vi8[ij7qhQ&mQQT;kEinc81%X6pK/L)]jkC%>l!r>B7^nPK0Q7tK,#gmaqqkbRIrsu_7t'<EBsFq3JZqZ`HTAC*PSSueW?$N]V_Qtmfu*`It[fu.WmoqnaUTWn\"ME(K>$a6^o2,3#h^t?'OnHYE+q[%A5#<5Tk4C1NH6c4IYbN6!:BQKjoN/0NSdAHDp2=9Jr==@,O4L-W;_se389A`8Uh6%SKPN8!]i!LBJc9u-)\\:.]&=3L<8Pf#C-oqa-`OcAj53jsIp4\"\\89_T]:\"4Tu$=4RuS]]A9BqMGXn#qFkD,TeSW#Sg3Hg^!0)l`^pCX[_1hPZ4.^P34Km'5un23N8SQ`-TZ*[@U5iOnd_-]2GY+n^/apb,F3S?qkWcM<C^h)V6eJ!Zn#^f-'XjJAKj%3=spqNoj=g%@h\\=mY[NHWQk0mfMdXi@h5gG73q`L<lKHf1&Z%_F_V;r$Pr-OA5jQ^Dj,F'`'4G(K@r*\\%+U;nN_Ni$QmVk[*s8Q;2;_PXJ=PLdIhTge:1%n*O4Gq,Z]M6r872l8+U5l;UlL)$qj:P^60&G0TI6dEW2/A\\q_$-R:+5dh>SCCX*;'`ojPnpLVn-?#=KOODX@/I>B=aYc'Pnued?K%4-Mft&W?<_8!\\&[^]:Hk'tC]m]m4C<C_k(3BN*gZ=J7*g\\%:7:YD7PbiPg#5e:&mu2gVHIP3Vu]YW\";'2^ubISPesk@S9@/ItmHLG6\\qsd6?M>SrJ\\nplB!Ie^tJXQE&oma(L,44l.u\"I!CZ%*tF)-<oWa^nhEA^!BK$Lar@TI(ZU/Mo%*qR&W!AF3rU;bD<N@SXZZS2`n?V!oma>s>o(oc9$kk\\.Ta](Z%!:m5-Uf16ZEjNKl\"WG-^HuA*(A%O,%-@#?3LVA-LdE]$s1d?F7=MPI9h]\\*\\DE4XY]IQZ\"N`GJUKuA'9b#<aBHK:<\\0$b-B3e-'CkN+/)G[Z^'i=`rkdLgS\\<mP]RoS>hfA1u&Dt^75-)Ec$Xk9o8sFct*t=.NmX$Fu4LTB3Qo*JTHk@r#ZSBLM7:q_gL,*.j]tdR#kN^M<WN.>s_!YHT\"p;>7nY3itrkk_7GYL&m:E'<7EZqi<J@&\"$^`fQG0J]KC0PW?t?KAQhD3lh=rhb4&r$6kTnlf:nNOY97hP8dh9IgXQU=t)g=s*$jQAh97!6[sb']\\2jT/8=Dff/)cEf5j.\\RF=n)#[#t]:Y.34>?VpM4X++1[sjrp%l.:T+jT%jYnbVfNtb;RE>=4iG_3K3W#cq:\"KUM55O3/'(Hb`:4!@M2'^r9ETMp'IO=R<_hWW(3<FH/?^Gn;;.@etD<r^sI4=Bln$8h!G<Y)ajdc>D!$!^PX']u)Ka9XX1Lt>pA/SfAd];N(Ym?i2m#m+s^%pja.,GZuj%\\h_gNZ:O[:T>lb'5_a4_Nb?bk#4l`$tQQ:+dp&1>]CM5DS><*<OZ#Ul<a/A'TrpU\\)Is@,LfQd$OO%OoC*%G:a$?qLtN%<4:[@5F-$&cK&S[F\"AS.;Cp1X?O%GB/CWUf'jpV_i\"lRS*t24p+h^*q%hA:V#b[U3DZ5P\"6pBnc2m@&N@9d(=7i)YRK6jMBM(S>@Pi^?'h7m^nHPO#&*;k&\\j3\\q3agNf0#4@D//!Bt2.p!8U)tm,s,.`F9Z;Qd3\\[>4$22I>XrU!&f2:Lm59>es%U6;]KMu09'lRrZn]i2bVcbb'2Z?eHfjY]\\^)\\9\"*RYea,8:S68_M7f*?FD+lM3M82QPcFC95J.J25Q)u7np,57C7N2I]eb'IZh&=SpF&qWBHDJ*40_Y50-F-@LVI6fJN/^Gs_-T\"=Inl+dq8d4FP%DjI[UmEE(Z*eG(J@BqH4,V^HCt-Lf'eG[RD<_<Fao_1OXFT;ht&Yer6#&A.@o+gt171<GLLWV6/E,hU?RcYSe4_g;]9Xceu?$M?aN^[+pen`$^8hss\\\";h!iK**XrDEV)pROS,LaV_7'o\\71;M]sk)W;Jo#fKT2O_?7lpr)#Bk(e[uGV':(JQ0\\a_QHM%'a_j?,=EqSpKnQ>QD,Wp#`pruaRb.'!L`HSrK_iK2/\\@Q8X9MjYPM=!]tME%2=XNY#BJ!/91q#+m5_:r-F<mK`iUf:Pg3+;Zp4f@q;U4iOHk'hmJZu,gCLEBIYTm8tN?;EHqeq.cA!qP:(_[^JUiShFCmC4WOlW.$UQ0O<tr@U89lcPB_<9Tj!i/8C/D5RLBW\"Bp.7<fr!2cnYX\\Mu7N>f-'e7la@cCZ]3!l6dEdC4>rPAhX4SZ\"7(M9LFQW9t.2PqP*L7[;-F7UCGX^-!5I3TsfA[[Bk;DMc>.=]eAB'PI=Of=W@)_\\-G+V3DXr&D<`_iV\\c51(ea!eN6<_@>CD`k*o1,6_9B,fI^TT%oen?5H\\8IOLT8<jWV`]pGCWJA9.$Q\\V\\=a_r?eo'rrCaKc_iXsBOtp+43Ik+IUCP7e^7`*h$I7<rQ\\S%b<fS8S8BEh-&sHfc0E3!12=8fZt-f,[VT1bGH,oMVr9]3LV8sQ?cH?9>O#_tLCW,X<T!OIRXr[=5=\\FG>ii@aH)KDsZO,0IR2]LW>;X]djgej(-;?&Z]Xd$j3J0\"uY_/<:-alN_BUj)7AN7H6[ni(Ao5VNk+9T@pVFjr.D'7/V2SLZ@]6anIhcEpc`+D/uYh7gI;5)jFnuqHR1%:O\\C_X@[(>j=aW%JDMF!nl;Khb9?[>Bml'%gY5(8#Jqku-U8>#ARMK@5ME_1-CeL[++'!&s*l6iR.u2u`m$3,Db/kgOl%pdp\",OFfVq6);BNc>lll>P?_8Gu@.Q`$qg[4?OqHon1PWcEHo<X2-bq*X=dAd/fhRTt#0=mS5C0g%csL1o:M,WNg*m;8NYKAR@kgcTjOhb^'EI10I3CM2fsCNK`3/[U#s%RYNhM_1IcUHoCcX^4&'?>,nXGgXoEmGLkUe%fs#=HmdlVT1%?B9+L6pRsLY)O$/bsd_5Y\\6cot`8hl>Y7g+$bLjVF**?P4\\dT2,Z'0%*/A/^<,&,r/id7-gdbJQ?u7KaN,R.h'TQsG!O;coo./!TKr@Un7/61.hd[WkTdJ#,nT;H\",!2LS`frYnnAHVr'[hIEjq\"!*thg@)dV.Q'<DiX=3&pAJT7\\*?@:k#YP9(B4A%*s]s&M[g\"t4Emtsk]?Q?7prMW8Z7<O!Z^Ae5tCqTj.7rT['Tc4W>QoXMl=+6LfY+d#NksgBKY/crr?S'@D[pf56dJ%(ALTZMMH1jTl\"U5qV8K+2CqqcCjr82j*4cj)\\;R\\n?:H9qE&GiJ#,Bt(2NG/kRkbEI?I>Y=K6UAl:l.jT7^4bG:1;n@n3[X7oc$sWmO3''/QqB6Z+A9cg\\i*5:*3S8*M8=*#)Vl6pFaC^\\!ec&Q0QirrCM!2D#1+Bon-rK=:Z`fUT>2d$!-2o`pLt;t,r[i;3b5J'c39^4$dRrkB@`J(=0c<:>,Yj3mO^g?\\9Q2.#fR:@E,)-/K'DHlijOGJR4q^+%=M>5BVW2T0Z_g>p1&7fh%'DY6kVq#:>jQCLgtP$@@n7D&1ZojBeMId(#dT&(Q0.ecB*]2MGSVp.PA#rkYaH^6U>fkakU:P\\SJ_[c38qQ8^.^+]JF5,=F[\\RGJo41OF?]Z+9Ml:i-iqP*OUC$_Z=>or__l^rf22/A)8n>G;2*.2#djZ..lMKD@8QK24E#ZG=GF^Gs<eK=ek)Ln&g9[fMKZIO0@8$m`4I\\`2MSmRS]\"3#Y.D_&V8:3,:\":-\\\"-H(2'CI?kSN<Sm0crr?Va/'Dt2e=V$b92rsh``)m;6Aa53rE6CA_eqe-?\\g/\\Fs$Z8WfJFfE]]Ik[ZtB.\\Fi9dO.qtYYjdcbP4eKOo$?,aIPpu-^VFdM=!%IL_BKAG_*43N)#jT_kd7i^9oW`lMeN&49Bp3j!&s*l6S%/krQ)V+TQ89]Q%h+_EdbUDqCcE8qB8YR`3Smep$)IfA(b'nP2N0`G(-4b8+>8o<F,P:$'LaSp/6tZf%8cV12*1ZWoBjMq'PU7N24-iD\",@-3fKGrLefn'fKIh$a0M<Ok$L9-Lnqtmrr>PYFW1jP8a9Xd(=Dt%qQPEecrP\\9'+K,\\[:8E%O\"DE;p,@5$YjP2sa.IqYo'k\\irVjO]8h)F,Si_Ct:]cuUX\"j;,_2!qVj5\"Smb4aUlIH0>_+7t$p\\TQeM@'ug@-dX;NHF.oJ'6fjC&*(Nu'_0i!@`<?VHHq?,Isb<M9Xq$P1m:^NVedUm>F9`2l<+&d&(,)=.ri]%1N-8/dJ@;J\\ilt`Q(Z[G;pA/+MM>L1oX!:@K=C8Mm'->V(OR5f[uN[VP?`RF!*k+l7nFf)a/U1=N.=<`l>Y_B(2r)TUVh]<oC/<jmQM'G<L7rcDuP<uq>?E[YrOn[Uue5'*]-e*V;f?[1[Zko$i>&q\\df#6M9MZJ@sMMJ;#[6:GY\\!OF:DR;kEa]k?/hr:+A8Z9/c7D52QDWflN`nC#:1/5qFB(gJ*AIO)<V_TkY!cI!.E*:mq'D$r>4qM:UrPBq>,>[gTL(G=l?LP/(YPA4Eu9HpV6!?.7mNB^\"3`cp_>m$._jL2`JE:;oc\\r*S]US6h)llj1.Q&ul(RmL</kZWn6Bu#OTDtb=!*TS5?7T\\_//Mi.!J:.:4od>XT&9,XNg?*_t\\*<fZ]2d-h\\S`,hK-Y&:@T+Pf&inPj@2V#`BMYU#\"4mFt[3cNr<>Dq$0cSCW,`/+o\"*Y9roZ:6N-n\\N+_?TNPe'kD57Ab;W3;LZI'S=N,6bPf6fbQm6&_^i,X>%_i!45?OesS=$Lib-*tL@CZY4NlDB<`cK-LWSi_9,d8,r(]I9RX`7I5R!pSKgf+f*Q(e^'=XhB`g[sBKu=YnO%X6)23<Pnu=gp'k;^$+Q-A@Q]1!)7m\"GYQY!^-t.aRV7qu7S=6u0/nP]7<;Hj52_pDrXLB'QNbBU.Z9_qc(-mB!eG;aT)el4il\"K)#)q`.Zp#iaH#f<S9>0:IjjP,7hPCF<R=1;h6:%2jG*OC=p3fi_=q`*(15V^2'r]&>nM>i.4mG8s+/F-_`XI_&,su4[@kh9O%geG-c8V#_E6Y-+E[tWON'$J#h_:,;!2u_Ulfm@*(O`UI[njYcVSt@)&2#$'U@>(6Upd6pos;Oo'(tdr_g$!a$'h`mfhBuNdrOH.6\"+sAp/<!C+GasKF`k3NQu_miF^\\Op)\\s&&2FU/pn5Y7eA-jLJMLC@`D;)E3c',8p;GhArVHK,5ed?KfT8!\\S?Cn.B%s<WF_h)DB`K[\\/D(ObG5umGUW9qe%<&/7!+_WdkAJ<%a7h):^2g0+bVYeob%@NnM(Gjf6e:iRPZjCS>87tsCkb'<_,H?N;W(%b#pFDZ=:)i\\fAhZZCJ)'$XZ>)Vhrr?a%]\"Tl\\rrAjs%A,Y@J87L->T%?S=37?Rrh<V3n$9It8gg@liI]+bRdYRB9X.mZeT]ap<:H=qIs$[s&^:$t:.o&YWi-.eAHBN!\\ImeXO*3%u0ZCN)mcIRF\\sY/jPLdJ30s,#C?iL*WFtZ)FQR*h3jc73OH!fpH`$G,p%25/KR[EOj6HO1QHZ;uoNiRB,$0TJ9\\?#CPeB\\`DDPVM)Hlf?9&Pq%1?+I_UZOmtN/[Uf\"3mr-oe%tb$eG*fT```'L\\+ER[QTppk1Gt=#!YeMDLe[[H8Ol>dlr.Vr!#.E28W.kUi\"Rm'5$j.LQs#*72rs4jC5PFXhLR_j!1-Tk1A7.AmZH$#O;uiuH((^f#O&,DE[c%i[&.\\!L*M&P%>bNM-):a>+o3AYY]'IdB]:^D0Pu;1FrA\\V(=NiT)Yu)U>uh[8(L0*hkdYsKbB`.u]?AQG^ONi`$1o8D.<t2Wn1Q_#\\Q?Y>/-Eh/-pCqtV(AIZ*J8F3?LhIs7Af-#;NX-85]'p,=SaOSpo-;bgMRimU:$9uhhhJ6H+%?Bc$p.FI+9pL2cAc;!6\"m;_-b+[!/dWq$2.?2P%U@W(a?IPZD4HQGp3PMfU=85FA0C$'8(C$ZmUf`PP%tVm5H%DWD@*J(ANZb1c^4!%%MRH^VQ.90I)h4S/H)ppoUV!@rWSJ]od)eDs`^+_EUi@D2@`ql@_(u%j4$aS-MRW<h_2IQ$8BFTF(T;=K->`Pt#i4TGaWH0TJNLk)M\\:;c,Ei75)gqohjFsMs3+(]E1!F'NgLo@38MYm0Z!b+dm#_LCR!<i\\Ht?<]?49eV==b$hi8\"j+hi]5+\\pc5<==k_L/LhpNji;ff?Pn*tE)#,c28=]&It9;/%MW1YLd2\"SM3Dm[nF>>)N=%[-gL*bnPmIb4(q\\5AmF;66:&<\\gK:#6L0]D)PV/14&^[T\"o+^47XBIQ<i&,1R<_M75iXj7$7j%kJO=NWog1\"#96j8N-Yg;d\"sHk`rqH>U+`GX*!$s-#H0K($KD`LFR=Vbh[OmBf(*Y)XaslP**Q`)5k9P1^ir\"SV7VM;mbgUUFbT7t.&CiWc&TY>K<c%<B9`G*LfW/&a-$sIjLc@*Jqj!kBD?+fZTaM9QI7cLu^D2C9mEH^?>>u_OYb:V7)pTsDT0SkWHfV^-@H`F!V\"#oYDLQU5EC2'#E0-NhaQh(X3??3L=+fk@ZdPH2=*b8a<Wpnb/u^f6)c-/rYgCj-q',<\"imo=F1'u%H7qPSL!6q2;Sfmf$_ZcghIn<K&6oD\"?)>3!_0ad.(0)fLsY$=.`^**o?WleS4hY8^9NZK/9&\";s-g\"B/RW>4\\\\*p41.6&%!>\\G@C'9L(VDR-t_7j\\`Z3bpZqn3Moec.-,:REZr$=)k$023W8^foT4h:/InVB(dpWc2K2k<6a6JJ\\uFZ[<TJSXW*\\hPHVZ#U.^+ngc$Xs.5RUn,?*h4^ohY)40_[%_Q'g`HrLhb!%-0$Z]VfT5rrDjAB^Y?5^Zp%=QcE8MQg66l6gh/WdrtC_X#_>Ec\\.3aVfX+m1X-b=aEjb[L,T,U0i8q3%aVgu2sdJ2JV]Jt]f(5<0cg8Z'e]2-M\"+=R>`sE+o1+\"X;&S!\"BH50q#tnh16#ZGl-skj14]+4cTtdWm,pMu,hH]V_NFn*@-sEj`h3b-k)T2Ubr)3lg`A8CA4a*Gtp1EmaO^J\\U]iM;FBIU1_W9-asNMBVCTM^Xm4TYDj/Z86+!/_jA2/D,p7_rBo32VQZ\\%/Nta\\OP+mi0cga`6K$`HU5+\\+Nb9/7r\"`GC!ggj+\"Xe]H7j[9Q'>&:7o\"MdKCf/.OOq\"*5H(/BZXp^RDX,t__B3mGs$j*P&OR?'$d0a`BMJ/MG+pnhW^THUt<j_V<tNfjO[]Q>'T3uh9f]V/ZcGX@Yq_-.0_$jA:G\"OO*5sdlCnC?(\"aOCH%'HSC''cB/uBESfL%2-D1\"Lq</FFWMW1NCm:[.[Rr_cAKeGD1k3j!8_e1\"aP,u6L+?ZO50iJK.5.qgr;k2eNF.ATQKNqHfWFQ76%kX7ke</;HO*<0\\\".j6YJ6WZBN(39kohi^'A\\Bf5!gD`V:BSc[S?9a+HD&o^84!!,pZT`Crr?d+;1UWY8'-;@6/7m]LZsJaA4?a50?Q;14]G*md(]WL/LZ;;B\\^6c4AKMO)D*?0J$pH\"U<;*P.N:WAX@nZH&.o8s^\"PV#p5lo#8m,Q95uED[?1o(^r-4pkHo?4<OA0m$/4$!%4uDbk<)`R!S<Q`m&'\\8kq3UbTNrK*$#V=;9p4+)\"'>[0Bf1Rc[/9S('M1ds,;2UdpDp.`?h=<rk)k&b2@kOc4\"/pDg];S-UUYMS*3e\\[J&(BLJIT!p>qj-6!,65367DGmr?Z+kp)sqsN>RBA.bsYb)S_`,fT;'mg,5buV^R:MM<A;ZC5ce,L`dCCHHEc-o<Hn(sFN4oIF4XlUcGM?41rf^O:K6i[Duj._*LE_.\"jr\"[3\\5brdfS0e?p'(6DcCabgMcAZr'f;ErRZ;kVeYM.C^:&,E)@YqK`)TtqI/iEdN?8N!RYH@hpHY\"EU`o5rr<^Qdh\"(H31+2j&]s:F8$m`$I]OW\\oG+*8MatsD&MkBU)<g,H?O#3T*ER[:A+T3-\\um&k?1D1Nmg#bCMI59q$<9cgPZ+/G;Z%oRXh>=#p3J8s[TI&+K2m^irR4s9K_Eqe\\>9Ncba[+UZQ7LRhSj>G\\oS^O5:b;%;L($X+Y$[Um\\(5!7o^P5QNDu^0F$];8D5ds.Y\\9^SH)k5_>aKG:n'E+l.Y9B[/'oNE=3O,[S\\q4/S>]_Wj?<)5;uEo!UR*<Wc9i>4(7li:LW8-nL.b,k_?1+:08hQ9SE?V@6ui\\>d0BgYep[XXCNW]r6r*W)g\\Pl#u\\lQ`s5,bD07C0N84;N;+NMpH-o$\"\"Ri`N6'IeWb/d=Qk3.a\\!6]Gb\"+`3\\\"HJ>'V;KB-0cZlalo`&aD`nH!\".]3%pjEB9r'_++`_qPK4l;tUWS[jak5?T>^<qtL3irE9YgGc:!2gnl%f%^to'g)4;:iR9n*bQAfh91J:4H+&b&+c@:bYq$@LN*tUN^r0_Z$S?;MjL1lEQH:EpRdW[;_SBZ'1.25/NG-Zi$%`F#70kA;0IHmVp:d-Ece%e%C=E%6.oQ1%nCWQlguUW7\\.GqVpeE.V?$Xj)B@1oDB[Vm16f.!3,pj794,,)!k9p#1W%-Gu68dC'PJ0#SQo&]!V0Pl90?cd65$[E4i>kLUi[f&IZQZ+>qDbCfPBD;j0&aE`*>oI>Tp1<Ysr@8hTh16r%Y;5&/af>tp5iKVXE]nR#6>M`)M(8sbbk(#@!n-LK:8<iI?^\\9Hb.:tft(\\`7^H,l7cbd+ppL,eGe*j75kr,Na6QkVmNYpMqjBQfV'Q+WilUA#$Z/7mE^ii)Z,=nJ3)P'=4EmYofhbWt,.0d1Xhkid^t.=`.e:QB+Vfr',[RhAQ*!jM.GLa`6V&0B'g3`Ds6Elds!g;FHAC'W4q#*ZjNJ#;ki,<KG<3<t#l`G=2Vh3L%<BS//)Jh769dbn+g.WjQMt$R6mR57>)$:+t[ZEaF\\-nY&rp_<83[M\\HW%bd!>3YU]Gq\"k>?H@9IMFeDBP8DHJjV4Rl2]A\"GZPAFtThI'(iiOJD[r(1R:D8uJ*ZpmBdiRP%qRA\"&rhZoZT.lCGb,#HK;WF\\iti>N\\_\\M[EO3Q,/Obj3]d7#4Dc?pl1'Xh)N27)mHLl_q^LLg4TNEG>nPO+SsCZY4\"!80K]g>EFm1Y!D!)PLrC^7I?Y'_NaG0M<gr1u6XXeh4eqYeog;KhU*ZPZf-h*N#QFeAO/`S;62UG$_+@Rl7<JLtnSb?18p;^%aZ8n1D!uDa]nH@+9(r4K((.B3l/RKVSdLH]VnAHKD+5S!C:#90*J^Ii4-u-p'ua>XXT#:T<,hLMJPs7lWhGoiH6[#7#`F*NaYqk\\kM8#emFEr[cb,Hu);gEW=XsFOOnMNr+tK8'cVMON9an)/Mb+A$AoTo[qbD(Bi\"Rl)CP;5I9ku`0H^@G,@>R1Kkq0\\[F\"))Kdktiko0,DQ\\0DOoAeBLO;j^6T_MkJuh=_R<,EaR*'2&sB)kCs8dH%S#jX[9\\mp^^;]#pTqC1n=I&hq3MD>R78I!q)'),CaB.,kb<%uo[A<;J&eG>rdl%4g>d&Q&Z%@_Dt9'HBl>l;_94F&><2U58gLk];EZ/?'5^8jPtSIZV1Rl9kB^9N>7?\"*s#Z/K'`!8\\W=iJ%D]TlFZ8XM\"r\\#X*A7A?WpTWDH!\\eM02T$/\\T7hb0=[.]9MaUU6sl<:R`rJ<LBa!;qX7EpUP/\\2l83N-_8n2=8-bd1_#Fmc\\6%]:QiHEpoP8s45=t#qV4KJYDuEK%qNp,(k%Y9N2=LWZq#B7:LY\\9d[TVQpS$V8*#Z(YE^\"3Ydcq<7Z#4Fck8)Y2SA)om\\>d(DQu2,N$;iKrppTi<o>sA\"1K;5<k-9/J1pcga]`ViJK#\\jT.ML_+Jc!bFKpb^JRS,aQGq3-#elYpFipFEZV$TLB5`TbHp+NeH2\\>0h,XUn)@W=a-XKbtO^1^jAglQN2DRE`]!&rB$M>YS'BVNK-Yb@$!5Ha'aF&.&b+8q8L-)T7.am8&SIjMaVOItfXr<6jj&c%ih2@GVr_.`iKo]#g?D<_lLIM5sH!e!Bs7jtQ:H#K&\"DZS6D8X4KOY-ocR82A/eALL)X2p//te=gRego;0W<:%kigUni!KD-q0-sC;?J\\^]KX&-R:C.'c@e51\\6:$<#22[3#\"Zne6g8['0K+9o@QQ1H'^E'jGNC\\][a!-DQ5q%3/l?c[kTc$q&Ba5'BS#ik?BkX;Y&<N'2s1)oGk.DG2*<3,enRVc%0MK29R%\\R0d@0kG&M<Gb=RITR<*pHsZ)6+7`?7m0.P_OH4Aq6NJ%&audE_all,\"T^lbr%^D>8(H?L(Am558U(B@6__aYY?:.Mr^fc>?D>kfRJ'K'cKQ(%'iT<baK.1YERpk([U@);ADCG;NSYQl'dQc:.G1^A4f@e/d'VpFi0[&1db`5rl=8,Gl^u]8Z9.JOnD2b^Hl$2r:8U;,LJgU)GZt7R.)VF\"+*74&NKDlJ(clbm[%-Ln:!ae^SCnXcl7G@1;u6reUsG(6pZNq[6dXKmj>9nb*4P`n2h@=lEFMnb3o_M(bManlqAaE\"](>$?<6'kmV!NphC4kuq(IODR7Q%,9MLJn+rTe1&<JVV-t8c'@^H'<X[L#GD.0`MYHe%mQi*TX!.seA!0gg5bK_bPjfe>a\\ToAu?o';Q:]M(96n^1aad0;0Zbor#,qMj6%d4SMloiHih0D_2rr@%FGcne1Y<2*-\"u0J6)j>[r58U(d%<FYK1H55=,u_k7Pf_tV?=LS&eTq(X:DN\"uA&T#Ap*?6c0mK7maKQYGR(cng9]M0K02sGWdNpl/T&tmF!UbV\".8`<_J,9\\kBr8ChOnD36r\\6I\\L9f0oMr\"LTk+M^0O$n-l`;9^$]mW`G2tc+$*m3Hk3f!6$X@4/3_IqVIKX_2qL>!Nb@?g[5*TQ*p@)n`bGG&mu9u//dGu@$#UV18siSc5N5?1H\\gp!WuP*A'LId4F*M.J3/ikKTN^N<1R+A?WWHD)$-!)D$.QRg8M$;BXNOUWdBX3]r9:NsemkiRP?8,89U2Z;,dZ%$cWSASX4>\\'5/WD>rBVHQoa%t`Ak#_Ta9Kk>=oV6O3[#MLINAlgnP.CL,RW9.gkYCXoKak6dQ@5t1g%O-942).bS2@Ok]HcZP-C*V8\\0X`aqnkFc/668>4RTOS*U+h%fasX]j^UdeTZTk?&Ybl&U_/<G_/3=]Jek*l0#ca83C&0#n_W<hEpMPEnTMrZrrrDj:UgCG%?H@?M/%oln+'2nN!+O>drrAnE?XRr6#$XY_SH@R'ZK]ED#Ujb3+s?fJ)d@s07DSp'F.ZIiH)]]R4BSM,g8<JoLleNc]a6aj]VIS=WRt9*01@j(Wt$VZ]9oT_'rW'eWYKd8<6=-!])\"0rlrqbW+aFS8Pn3UXm_(KC0tfKEgM'fh(CNijJbN,+$GV-ikeD9%IH=@/9hnn$?DRmVmm5.&S4sFk+R@2Yj)<`XJf+ck44gfb\"Z[RVok)H!/@MOr#8L?9>092\"qCa:)Qujj)4+3?WK-Lb*'7tr/;,-?4a?6*IUU/_(_I%N77\\joCl'lC9M=#0d0P`LoXIP]A!e%u[6J%HKd5BM^/:8daT=9RT!!rT)p-20ucf-1+$bQ_&i5u^Qm!BthoG%DMd5U#(UOQ6$*i8fK%%jYGQ0..H=R>,.\\#ot)hKakK;)Fe0#>U/tljB@[.(GVb956At`&ZjKFuklRaJk4,X\"_st]f\\$)qm,MN_TY?0`:n;HZjQS'eaRMbK6OW!+M>@P)gUGD6EukhMcM1W#I8PPF%U%&.eWLABAN,[Iq\\OTL\\jTI1`ML]GDg[i8f3ASm0*,X_G%KhM<*O9n[NoqgoJh/=3p$*#X.QDq#uNg;Z5[XZb*nM_Xg/SHDm4\\^Da)d%s6O\\\\hZ5#gq=I5ibsFd][Z@V,OV!JU=Geb[cM5%f7afHZ'I:kAuaF8\\L^D8`>ujZO(E[l]^.BS&FSpjo0g`ASk?]_:D>W/T9=5/E(>^[LP2M^oN:7f_*t[rd:qq/M754.424>Vg5J,6GnmhR!Y7-o_m$TlF=/C\\mk=%+_;maSIM.dQVqa`Y&Wu]^m2l9-m8Ck4!e![sgrJ0Q75D_[aAh[:G\\-*7]AU,B0UOH`4AhE_B4R<Ma#n:R<FsudGSU,G=)W4OiddjT!ap;kke:>(Ors'!b1p'_F8'!A(]o+bKJm0sWP(=>h*qj]MXi^f$=UI\"Sm9a$IbEST*j]md_3`CCX/4Z:'C[g1Z/DH1J1jpok=+J?bDdBS_G8OUU2Atcg-.55Gp\\O_2jG_WS;1NVX6)Eqp,SE!T6Vno^NJ[$eE>]-6!K4deFZ6ndnG4%/uj'NV3@YN;q&@b8%L6\\Dr+'<!=sP-W:(6&kj$Yqa<i4^Wil,ogqD;\\M#RHMJpW#d<Mf])bkENoO4+WhgALC!4mFTUQp819#=a2C]A)\"Aa:l[M_-Q<L^MB)F,piL`&,UXs(V0AIj:;qrYH2(eaTr'pB^E5\\@=*R48OJR_`U6Y,1QSh\"VAiV5S]TjNm`Iu(nCC\"cQsSO3qQ(Go_Xh_UJUU4!E(&u^XgttiB$75!_S+JqU6e7tEh3s,N1q:kU5OB!cLk:pGV=2\"i#dhr:?o=b+Y&R5pbZ*rd<BW2Y;@/Y1[L[aU:p7MRC_u2$?8r.lVobtM#bCsI?`p2(k)DaAVYNFJ?KU\"/gX7@\\?/kBM_\\)&nl_g:-MQf'0?b6PEgOB.Sb@?'naQ0$*<(/Z.Ms8/YB$HKjbs)gEu*1h!%<gQlhd\\9%0#HK?7^ufhm*DH3sn&6LK[WHDDruQI[GSWHGWhYdJYsO9dSZuiBuEHGqi.bp,pi-Q5c,V6c#p_7;Ph/n*BAW@)nid@$t&SX`X;M4%_[&kcBd,%!SYFX#Zb:HBhP6*Ptsa4rA]KIAhBl(&KHa.C3?_]8gB9R:Pauj1Ss19k2\"G-[U.gE:k'FC19t--K9g'jZM\"]cN`m'QJ*]:]?6aaj#dkp$\"Z%pjLab%FS[FI^Q6Wc3d66DiInX8_W`ET&Wa5`:Uhqp-0B')]^E^;SnlIQrrALX1<B?l3;g[GR!*W6D<f=h=B[gca(/*jfieUB)pHE8A_qhV>KSm%)_OSEaeV&)F]\\P>A`6u+.P7:1YMs7EUV@I`<?9to*ue<]-`f%W5)52!4PP*pqXM7-<^,cH6T3t\"rDVM>2l@Io>J7&=))M#l0_gMN?=`tj`_.I]0&')qjRM(l!sc!Wal#/_R08\"]Vo;:MTJ5ER:=\\$9C6UOI9dsBUC:5+1Hj.ZA0Y,`$ogac@KmKU$HE4'I2_R!md.:MBfb.Y.Q$Juj+c7)fSGK52\\SbOs%(^b2nQQsg:VPT\"b2_L:4F!_co'q/MMha^G-[0,s)iAQFkO4;I=W><STIjH!6q\\R+@WK4o>:]8OZC:af.8;l6$=3'r79`ORnm]gM.B8eDS/[!JD^_!S`?<'t;S%M:()qco+lV<#)'LN5b5VGIrrDtH7A^nj(N7,Y[!nBAo29\\u@GooJM@sbkm!fD#lm`sj#0@f5S_KKXNlC>5B^]Mg\\GD7`o3!$O'3:Y=3-qU83*hhbEea%K4(oB=qoS]kVr\\L%3*1tU^q#[_3a?[H*rDZ6H#-ZRKXd]b$rWS/FicN813[9j):bq+d?Lt,C\\C\\on$YtP.6*1#Ti:.<V*3]#IYc.6pgCg.rr<>-Z2io@a_0s=*o0H]/@kN\"E*HI&bC\"oplF?V*5gaCjhUR<\\-@FCpa4W@0%]BW7rlSk:\\5(t\\k]5KIbqf:i.g>K?^9r86lgC72P/Hm;/SN'F<1Xf;3&ZN:Tjun[bUJ,YjYLdpY(q.,'3-7D[5<N8jK>%c(DS?BY)/3bXcGWIhXo<neF3ljrlFP*rrDinMb_]j6_Rt6n4.0j0_eC6_OohP0k^BDD2NnB!HSRa<8=C(\\Bb&?Mj12c_rSGj;e+R]5SaG/EX4Mn\\NB*Y-dRc4VsLiP-q>@ZX#hHC_Rp[lAG4s\"LeRQbat];?Lj.A:*fF!\\pQX`j-SG?3N3N,X.72\\knku(JFR_0R.>&&V^=*mhfrL.^lD_Tkk,dER1%'UMeE@o,OT`gT9ip\\Z0'&lO]U/:(Gghj(hs'Oe_qB7'Eb%+L+VDDn5;c\\k+.=TA@('DdV7G?!7.bW>fWE?M=*IWn'6Cgt#8mQJK7bD2oQbF]!:P!3.=lgE>G%qH/u?[=,mh4K0^I`X]WkLYi1F+I]=]l?MO893*Q:GeF\"psT8ojbp)fi,.h\",*6]Ee('B=rTmF!;pD;L#[q\"%IZ#/'GeJiAolUQ:k16c_mhG`CI7#keDoqMEU>VXrjA[)[8g8`(e0)pIo2JHsBXZ33TqpImTt`;Z?`T]G.>I:Jc3V(HU4Zq51#UmAK$$GGdL+]h<=_ic\\<hH'%-6r&=N@;k@<nfgD:?X\"^op/cPeVog761O9!::ATkqbKZ$Oq\\.uT+49_\\DWl$(:ed?I3c\"b,S;3]-,mZMgQQ&m%mc$<RUmT5a9U@RtQU_hXLWZi)FJo&ajq4d%IMLFTk*hOt1@)P8uZ&mU`-c+.(UQYPJnV,BZ5?,GFIs#\";9bp1f'DLRqCR9A^bt+7Lrr?THED1>h]9?8p9JcKc+WIArnkEKFWZ0\\&AJVr)?tu0n!bAt;ZaNcgVgSfQbgCj<o3q+\"faPseQuCm@[/_mF\\te^CS[*:5>E;eS8Z4dO_,>FQUSWik6aoeTGOU84\"/ccOaAGY!\".!L_+DJ4Z9W_[GH<0F4X,kL\"@C\\0A$-s'iWaj,LWEn1T,D\\WF/BjqMMk26PK-i:WE5K(':DN#JkO^rr9%A>7o,UmCd1:nsiXBDK1fJ2NSdAKAl0O'X(98CRbG&KDcfW`sMjQZe3X+@f^3;4,3=Y(o`8Z%FB0]6#[\\dcGpth]ZYrrdF)93II`:o.C_b43P[H\\>9raBJe\\6Oa<T$Yp1()Z\\C2lKIaIZLaTW1OdN_SblLnZ)._rhhh`_Xc-Meore/^Nh%7dE:D&B\"YOH56YbtYkt?O09X4no5RKB*^'kKD165jMptr3?duD&Z8mQb1>#AWnjdZZ-,g;2pIhEa-2c7f/tW./(u++`H-C5.J23GBq6HNLNs.PqpY/FLh3Hf_IYjW]<kPb&jbo\"dI2/,B=,(FC4.4$d9ST^mS66L;Zq6ZI4VW5R70(,HGc5eGX#L!haV1:XGF,nr<2Ao%]5!OM<Hic#Et5>'I9es%YI\\=:r0(gsG?(SXO2=0C6M&hI=m\"g+df[)Z!9BM9CLHj6,b(SQ&E^\"XB9F:j[BF*(L6\"f,k\"+Rf<Bei0p%^\")2.)QQ1Vjj&g\"%)DD?`K*Y\"cgkJnJiM/C]U!>hPD_-DQZ@ZIV5KmSV=u'P;U6h-8JAd1:t#\"+]TJeR7;Hh++K<MQ^YA^.<(*-JKqIZe;O++.Cs]_KX=pEHhS>_]--=4oFbJI*TWTQgCQiNiE.hBLuZVd$(l'c[V+cYRS`'+I\"NaE<@MmSrBCpRKt#T9LK@j7n3tkm+WRd<<lIZ`UmZuHj%Q3#6:VBXA^s[1uP4IHm`sc%C+I]<6mG%2jI=^fm1mC!1L2KF1Fp/Q8V=OMs2@HL2rN`OqAcm0+:6Tj&E#?NQ8T(lX:$0a)N+$L`F)k5Y[a;Q`BL/eWa1R1b]B_^TuQ4NHucnQnmf#qm%1g#6+[Ga/Y<kVhYcXF&JTHb&i,=auj&)*DZ:7K_W;b/`XQ[&WB$N\\`gML+hPI&\\GIlc-_)KZd#RNlS$O29?bP`qHBP,jlC?!:96F3!+\"R(Ifh(s'20i):L&I:l6ED..]99d`'j%IFS9h4_(:*hnR\"ZLXj47G&!hQ6H0>r-\\Ca<t\"GBrcR:1hrCOrCM@I9VZH#;!`$2FLjF;G/[Le_sgb9r\\E.Me(%d98DaQ/j:>t7T1*FL&7nA4$?p_,EC<>c*H\\*.H)p)Ci@',M;>]RDLYU:WE)g4.<B<D65i5Y;K>G@UXh'N=a,sGDZKYtO*IVt[du,N]JPBZ*!?&10PI3:6+,I!%<Tn\\%HUbP\\Pgc7kh:cV9`SjPr0,k]WXJI8:(eadS$l7rp=Lm]2#3fc$km:/eerR(&90f/P-YT(^S0MX],fLIMV64#p^uD)<cJ+[6XYh=\\6FH$<;lOU-H99*5-&,p5*P\\/o(8P3a1c8]oDY6SVep#]U\"sl7nln`KICeoP8bjPd$*Xa[hEIn*:`[3BrrD*k)a6f^]4&N9/=:^B1<fSCc=>J^:4GAA>ugr1RMiMB4TP.'kp),_IFOuAccE!d<uL^3ijYg47j+ttm(B\"cZ$BJLGuVfh<hUcZgqoqm]R#9FNN&>!W22]B.OkFc6Mhd=#(*2kW1O'>AAV9/S-6sl8up#LK]4]lcA\\OOU@_<\"N:T7ZGCGp,>+kU9$rj\"rc!hrO3e;rP`>,:%*Oa`;^Mua=CdRrX:%MKHICo/L!=[TcI,)J\\/KM.C)0.E=!BE.)aF+WN-7<YE$c.+?o%p636O21th.jJ[1&[;(0(TQJa@&,..<k>W$sQ9JXK4\\<NH2fC;jj3B%B.)HjLONZ'h[)=8gtS6^@&$(ML,#\\13[?s.<\"YYLWeSp#la_]nC93&m3]jW(,1@g(pVf:Wm7`r9%6!0^l3>0*g?$b/di2Q&IeN2bOZN4f+lW,Y4)_coimc-/QlP,9pZS$h88]NcTD,@/]39gQ/:'\"-+1cOpIB/,>>!$MfCfS.hn#*'2\\\"kXG\"ZKbm5tu:cEgc$c\"umU&'+2NMdp\"Z9V5GtBFFsY>1-dIT2;s?6VdgJ<7i\\n?=UOrr)CT'=2VHBKehXjX]V4.f!]T0`DM@2V&4/,oM[n6KoY##nkGho@4r<[4%Xsnj!A:[%34`-gnf6[^.J$>$a00'8l&rlrrBCR'bfU>Af$WU]DJi-b$96-C6.,NE^OP\\Zn52FeJfXL_X-U%K5XX'@2CF*_$Pq)Ap)XC*rllu6q!WaC:o0$;jIbf\"+pW68We]pje3,sN:7.INY$.bjD(8<+<T;QU\"'t*=fMZt`k3UuSJ\\?[)dU!G>P^lcpiodr^!M@[8GRnE2VGX[Y!qAdJSZ3TgpBNk-*'@X>^%5<g4RuhP/^u@[AnuW8m1cTP`L#'L+=(<ZLY7&O1A(S$#NTMWQi3k\"A4W'1,C$$Lrj)5D<r\"G^%XsH*W3C?A].\\B[hW\\Got_+'GC<;GES^1^N*i4F[bC\"DbQGo[7E[CWOPYN*f(In][\"7*L]`ugViimW:dJ_W/kSZam2D+>toBjqL]_,,A>kbd4dXP[)!-,V^Ft<Wd'MmV&'5oD7_eR2\\[X4kn'9@4C?uK1km#5OW>.ftUTFf\">CXT3[k#,fnlmf!^@@+R?MP%)PB&]l=?-fPHT*ekkhTEnM>K54b>8)mOq^Q^\\>KVO:TJbNfR0ni)Ro\"F5C]-V\\MT*G[DrdUD6JIhe$*o@soJ>,'(7F,,`:dj*B/:@8hEO[t5);R8&4=aj2<^K^;#B5e*jk2H3_1AX6pq0g(i+X1aK\"g=U.]E:D1P%g3j=u;Meh:.*>@.GEQI7L(5c+A]c<gP!aA[,*\"?V=C'Vc:kGjBpg^%=)[8]U`_`Gp[T(o`=UbaqmnK1&'#X]S@!&'7IfV>.!l9aJ>,X[eu\"_q0O<P9@p_\\npG.'MZ;.fJChaZp.NOZ4#3[1\"cfO';Z'neq*sLnQNTKSRT'Lk630C<JH]!70dA1:X3YWHp]Z8D`s_GL\\NT$J\"';@>lS4a_M)>7ePIgg4;:sLjUf>l9YFM&2i08ei?,\"V2^^?*SV@$`pn\"[a0.>X0u./&\"UQ3\\5Da4Te6*mCIq8;k0CHH0!tNYcjhn+T5\"cf:$]e=mqM+:3F*2%ILc;4u3%0\"Dq(>p#LK+!s(5-t-5+%Oc2?lop>SbodHgb8/;sh;I(T4hhM:`4(AG8oHSuZ]0P6T$TPn=ZQSQ4PSVD<)&[<.M#VpNsfNXO1QeF>'ISdrF1JNh9%`P#??Q/>RoMS0a*W28cIE%5I8>5mZFIF1!k\"O?n,2j`Z-`oYl?4T>D!A\"&(>5Tp,<-R5%\"<(3eY;rM#_8E'7$+t6t@&Vif52aC3c_cOOCb&ZLMTqm9;_+s\\q6L^*0Ko39KfHo@dY%Ajp3\\_G.OrH#\\BOZ`gnA6gU\\*Zs&NkqEZ2R;8$O%(9(`]p`.:N]A>`'4P!B+ac58+^=X-P&_Bi&<'$(5D-)0;G,#L(PEs1g8;@:p!Aem>/[%dhqb;cg#+nKECr7)Unl'9^<WC]AGV&j!<\"gc(!h*gGD<)@n?Rg(u?!`Tq2>`#WJL\\=D5%'^0;8ABQ)S<Co+0V375%NBC/i%A$ami>[%cO6PKIXCB+BIKM!8SF&*)adh)THRZK>;d5)>2$1Ci\\o++[0gpSaLq>5lR*16KW#j+/ZI1p3'$''p`9s^kVGqs3h*1_RMrOikG[m8m`k3HLFHEgk5]Rqb>2+g[f&^'^O_H57`-iNVgR`qV]5)R9C'mn9U23=e<VEX@VQVbtG\\J`(pmmK^3a3Y4:`!P+Cn<t[Xhfmpj[3]).'Z8uNWEr-*N\\jZd\\SB.B:`GZ)pFEb=jp4*,+(aRS!q2;ZgW2KVpo2cPbV/:?^K%sY2>o`07)u#[1l_SZeYL-c,Ye>obDJAa$jK?t2iP]u\"U1m9c;GLS#lDZ(!S*<U4r8ZS_lkYh]$F:Q',Y25/0S]I$M.G`K9j!HqEf=_M6qknl(cc4XR)JI>#6=SN4'G4\"esOt#\\'9[MqAu=!j\"mQ9,lc3#_Sm1-<])7UO+<sFTOaDAoL:pg6*CU\\H?KTT-Wo>b7GL,_;9FN$*;hK!5juk2TOb(nXGYnS&J6D9?OBD!6iS680gGA.M`g:KXKjL5h6eb'X`#8_f8`;!/R2?L5&r<@%6YOQ#0(;n@!M^b5_OT5!=gr_K501$SbUZ]N-^)_sI\"k!H77C_3#6j+//YBXbl7.T:>L+p_:fJ9gN4obU9Ts+_5p'6_([-F[KWn3I].]W@b%(GB!#&OEttOd0O@Ojtskj]WH7NDs;q$Q\"NAb7JGeSh3sQr41^r%8s:^K8=nhc]W3t/PE09oT$\")FcrG;2HE($7FCL3\\]upZdF%u7*X(sN\"`7GXhd;'-%.]g8C(:9K^-3F)6C)\"T@B3AcC0W=mI()t^n1o]&@8!hJ9=fsbm[9(,XLWsZ-9b`O>bXd`\"<UBKI\"J8fg*pP_%gMgHOW@,Q,W:XOP0G+Q&QshQ?:ea>e/JCPdINV4#<(foIa:C]9<0T]_Y3fa.F3-;53Q,o!=5m`#j>X=i(s\"$(qUsi81bfOc_lB3H$*3_&6Xs$;q.i%'/TUjke9rjh<g\\&V+BVA$&KK]]1c\\5mis?2fXcW5t'm^2W@\\\\e>EB1HMHDX\\@kL%#>+rSqKe^)-aCTkJ6'p'Yp.`8Qn/id3p0g]1IFn\"B7oI:]rDHocBYKR8q`bs<A=>S@Lol]C9hq:g5hpXIF!OI4`XMs<Adg@P(dr1sr0;$>-8.D:bNk@L''0P$@\"ZTNlf.`o0GSfA85*%EXGJeUl$FFtgDqLpB/%g<.47DlJ4dNm/Q*u=pWioc@R9S-Wjnkpp>h%t!AERq#U9H!W\\6SgkZbJ)hjnGLhiU1lk;/Gu)[=I:2J5V/R*iiO(7FOT=G;?R@e_;\\!'7mn7]p-ikgk<iTRBC+H-T?+`^5>hHT%>!I)l1OdHDs^3H7Cifrb`A(8hYVenm6&D^150-pih%.Uq_%a4'Je)^7.JN!)3-:Z?VFU\"aG]`?&[K&FlnV$C+CFG$o!jq6NM)kmS6H+(PfA+Z?%rQN(-bXmLLhtMiS8LgO4AqV3YQ(:8VY&Q0&X3g'P)tC99Y0$m_D^MoWC5)K*EIB6^>1'#Xe'\\TuST8IA],9IB7uc7,_q1nf(*c*&YNq20E3o*`3K;Cu-,$tiU-d'XRDB\"ch.06HX2V\"b>JRM%shqob,L*G93&C*5bUf87CQ`)ZLG@A[S>muk'HN6M\"YR^=q^*;84$9,:FTNrqbUm[d)8j+m\".XDH7jbcag9Nm=k^_YAlin5>kKM'UgY!8Ahl`QFG8I9_>L0=2?0M<*UD2(h1&WlK&\"(S2*$02WAV1qMVCc$YEGd&c_#Keu[iO0Yf8nJ1L<d7st+UA)LTeX5JR:#Bm>*5,sVJ'DH#5lUhqM\\Ak_R9f>`O-UC4.9,k\\3Y(:PN>D<fSSIK0Ma'6LPQQcrVFfKi\"G2sN$stZ.XOZSAlCot-*p@M`)#)9kVfYp*r&_Sg##*sm3O_hP*EZH8N9[:th:9nn+CZ5-X&=-E<,=t<2$kjMVL+NJ@p/=/IIC+#5l.M\"]CoF*d,9-eVG>Q;61[2a4]^8q<BZ.*<bQ5[``j]8aOuNhmNZN9KRoO#P&!c',[X\"D*L@s@pmQI^oNFmO<ubCmLaU1)kS.'.!!]qNDfUX=*d'RW2.43>j>f6U]#3eBiEO^R?9V!<Nh7:3p(aN=$)k`iRuuZS5aO/sEg3@0iOt@i\\h<-@^OE0IRSdi)P`;@(j?0ET6n(ENWtN\\d^b07R[H,/V29j&o-'SHa/)s-b%)RfeqQl&1!0@9JcP-dh!@W`[G:.5%KfSB?B9ocT(M>[_9`@Wqm0mR/PL<Bp-BF6C2/m_%32U=u,3?bA$4pp,d5[8HOaui#-<N#7(^#<p+u4\"/3O6o0;%PI8Qa.&QAgM5-rr>kZb?m`m4,@Xb_Zmea^X+aAcsKUpQWhbB?OsF6+_ns_^QFmcB145@o.=EQS.K]=PsOH_:JL0+C/OX3'\\Z*&!R4S^9JrN[a!.=''skYc54r8rFidFBQJN\"BodY1@XH*\"Ti]\"sO>2$4ZfOasK?d+HKa?Iad5'-Bs^\\0:m]B6c<b2GcZg/X4Q)pIK,a\\FoL5TH?r8B#Kq6ZnQ[n-1=)'CFu@mFU0&F%j7X<5KR17$Bl\"P=ZG6>E*6?.sb+`@4ol\"*F-fNVZT:0\\-XKqTd7mPI&/Eo^+>s2r\\EcOc2D/'7:Z9[`JUhY/udhG,5]X:&<#@0I54jAHbC+0QM!H*$T=M;b6$<92CL-b/1t_*9''+d8.h=QMi0?8XqL2DLl/^.lLRDliaZi188Tl4(8$48g`bEt>$*u[#8n=/T-!E*?[TQ^TI@VF%S9u'>R(`9]V-V#MW!j'kiON+kqmmY)kt<g\\\"ilJS$F7F=++/u<Qs\\YV:h2i4oG3tGO2#X.#;=+V3A0H]/:+h9P[6PiPa3T%mMUC@R)68%`*I]aWqPu+B\\^&`V6-pCW1$.-frio;&fGjh5h,B'R#B8+o#0]Z_/8eG7-og7>l&/mU(.Q&49uU6=fMsi_TckP5HtUDC@]3/Kc_\\Ul#tP&S+oXSC>HQ0Z/<p5Vg'De0iKCM>BUm4\\u\\mZsH2*]m51M&6>]tP8r7O=Ed27bZ&2P$o']Z*,u\")+laB4$@4*q@OSq@Zjj8:KrGg,X;S#GI`[CF=Rf14YO;B\"bap7lM:at)Ub%OQb4A*#&IlI,.>9_L2(<-1Y<N7qYST7:]tN^GF>M0OSGK6DiTdOk=)+)%R0+ZFkagcfYI`7;Yo'5SUCqu);a[Mp4m10=L1e)sSZJVHcfO-W?SI&3iH@Wj%*;h)(!S`s@'%[1G4QtCO3$5rps$\"9R?XY,er`#@(:<*Z>F8\\,mG;Q:TZk=TS&ht7a_KNe+I3GoJj^i$.$5O)KE;Q,m^!!no>kI;H,BW9kmt`[Q\"Mr$9!%\"F4M@#[63m_3CA`lu4JkEHI@4njk-'PY^$:ZGT(F4T@,QdMW_[_&W]MBq$6,F2\"2l6ELn%VYU.<./cuN4iC=`ecRe\"(\\:$%%l\\s1p\\%71X4=r*YSoV/_NZ$@tn;&h_GgWM*:npT=d]mab]FCa,2=pD-;ghS3R$JuBN`PU0^0R5Ah]cQu3fUhbZi\\U(=.HP41jpom,(*X7(Z$\\t90;FI;DKd&+bCXT4m<uq@PN&llD9P7m7G*7oo!_fI4<r'2.QLlR=&_',^1NCG7!qHJDnNa:JbR8h1RXX_RAR_'9ONP/(rRunE5Qeh9K^W`3JV]\\2\\%4G1rpQY2r-ZThMAMEL=M2+.Ctm$Ou<D4IYdSLA$W+S!P0nBV\")E_;B);7WDB=I.oVN;b7MM9\"%D8p)i=C@&OUcJ3;:C9bUH9cktE<!V>;9&N^O'F34B6TCX*.#(UDVJPDQY&OJ9&`a!Yq>KC#R5)j@n<'2rhLD[[XFE`,SC'BmX!\"*CQ5]>7mP^4.F&DESX7e\\>=TP^$r+#eUr4;gfg-]dGCbS.+j^Ul<7AImNA((jhln$e>/Iq49\"fM85f<4PL#;&<ok;keh0=g)XdY0k%,>_!O?CqFSY,4E'[7p4N]:\"@H^gjc4=60k)#Q;;IU2A&#f6GAd-8KHr7@`%.&4l4:pap>tS\"cl:C4!+n\\K?j&gaCTmkg5&,(?J_sRqI\"gYg4RE,<%NK\\5+8!PFi`]TQZo2G9lRtaQ&NX7+@kaGQ!9?;mVD=dgCRC`%ohkOT0baYDRId1/G_B^O\\>bB,:>E?0;-i9&Dt)>IK@SH_g9_i'KE=0&YHsHRWV>26n][3UJoH0a(%dqT7=6T7&r]mSLe]612&KTiW4S224:m]gTE?iUOubqF6PYajf)FC1eX[k!:qSMH#6?Y)%2g^!HoM[T,^e+ZAq/kB9kYX6MAOQk'Rn9ZPfT!*LM8(M_a\\.u:8_)IDnNQHL'!=AiO,GF`Qrl8\"C/[b75bct2\\?T3]ip:1$P:21'[</2o/foM)Csl9)9q0B;RuNQ?=AbjVEp<0X^0%`r79\"4O\\^[A3405:>llcnj9>F]JM^.s-.-!>duJfr+GP\\W6GZ$bLt\\qg>p33CMUT!ClEu/\"*+V#XQJ:UiObDj@$?<trKi&UZ@T\"/=#LoU^fmIP4FNa5s_7(jZf>EpnPrjNW--6P4oXfF'V.c1U3iaNA#:()$mnV,\"-_\\&2F:OdH)2geN2:2`]j!<JeXm[I+>il%OlV[r2T1U\\R84V!XF\"[6b&f7!V5(O:K0h*>X=U+3O2[(D]a@T(>f2^`qa(k2>`CP,6W2SK<%hODaA\\M,2:^lM%\\Qij[8nQ(rB8(PMg44cOP;n*DOHBP+H/&IL*$j2NLlABh1Ff+;A%[u>DcC/N$dc-.jYY!$DT9j0,_>AuTm3\"SVUVr)RBs#)!=qM(L^h=1XN&I\\N\\WATnrh`>!6C&KZ@(+5&\\p65P20-:iXhT1IK4o7\",.Jh)Urh>#UUDJ0Smhl#hXUr;M[Jt)Gnk8SaNU`CJ?3pHfA`Gm8>k$@;n#eT@AQaCZ-kS-I%(c0Ed<BAf[!8CsR@W1^>1MeG)&\\aj-hFhg,9%H&nW891Kg;K9M%YM2R41g8tXNi.sZX%qY\"nZi+5fqEI)pA!:AVQUqTh0J*B;_@<G4)\"pt.@5`4R3(.aQ5)kKB^cKpgA1\\\\GMerj4!#$)@c^=*@<TO57Zm,CX%dmAl2Q]up0%-Hc<nX3'L<(rNfU`MaQ'!c;?737]71A:^('MuX;+%)]CChfSM9]q`RPu$:JLok:/l(#`'q\"@?Tom=842?9&kfD9%LD^qIb\"p,URb<];R@L+@rMkMp>!Pa!d.!g0n*^u]Q?#r,52\"6ZPW<Kb<Qu%pWeqY4#n^_bi\\Z/'2iH-T3,X[U*q6#b=UuOV.>E#SB9I*RdRQMML7$6^Ti2XQb8d!b6jJC/XnZmPf:.07@k:j3:0Ei0jj:(CKh)kmd#?;)'QX)a=<4\"!hkE1_f8$)co_2YI<-!JOfZR7(K2MBR3sd3tf+cAsEuFG??V:Wer18gGS^+mqGI:0op;pKj8K:kLIFtZ9iX>3L\"CT):P[ebgRG,'b+cRs*gGQfIR@Wd%<?V+d^)dd>'IQGrS4;(-']=Mh>1,nS8;Zdg7J>-8R6_)enD<ip#8HX-=$7%<%LR`/j*ELnC3A@tLl-/f1S+UClm`qeGI;st34!/0L)H;a:1q`3iU3m(83V8W)(8r>Jm?6'gER3pe!Gq7nP\"k=3eO][R>_O5GtdOr5QYd>[*]=m#fYa;Bor4R0K:3@935i=YBBXk;8i2c0Z+>]_.qrt/e,S5as++kZpcZhmDT'SN0*W>F!ad$bk\"\\hC;[@uGJ7UlSKrj7;`n/gGmh`g2OY'lWBQr#/se?\"UD=t'*;Q=MNPS$a2C'XCX^D6S'G/*0N'#\"(G&0&cRpG0XZ0q1M7F0@M$um;\"/LfDQSb,A`DCECr;^]+F,LQQZ8esLF9^Y\"[iZ!0:bJG$L.\"@&!`ISF\"DlW\\*+k-B8/e-:3PAts!>3&kL(pt@i88T[qH*8+I]M;&;:\\k\"jo'<^].\"M@\\/6M#Y!,RE9Q3.1omc(t*jNSi/\\VQ+/(^4=(er-p*Bs?Mj$6p6\\9-Q>b[)AQ31XOp3W.Dd=m@2g;a!#]-+%Am[pp4d)b3S6#/28G5`p\\&,OaBj.hP%NHWJt1\"+;qDT1O@R-R]r5:7PbZ>NmL']_:1Y^>k&$#S;<k./IZV>*T?/hrTm\"%'^_H_iFBhl.0NKK4T9b0$@mqE?]p*@qh@Z#\"*450=h+0J%Co.u+S0aWZW_p]K&kf?/jaJH*hs=9T-MHjgMfhjGo&+fh6\"0eN\"AWngJ?\\iYm-m+4$gIhhnfsTYfKi<!jmQ=!IW/Ifehh<)_[W_)UaJ67B\"+EU[7LH9aou*?3YoL4OK+$(rF/>!UEHYI`,_?-p`2L0Hn0hkS1`HpO&&2c%f23;hZgoF=g0S**FM/aj-tIqTl6prrDH\\`H56!W8'O4[TJVp<rbl[1S3)=@<$MBSCjr_mn3)LL]G:=,GF`]O]k#!-B$61`%UQ?'/t0$pnKrCb:dG/'<ropRIe*[0R.kuSb;'&1'T./EQ]K=dQ$6l$+OdO)GG[X\".W$-2YBi+<d/,&pEtdf*>+cK)RJr01CQ\"*B&VHgic@F7DhN^Hb\"7ZpH&S[V:$.KEU&LcN8D\\5b[&)cG6\\#+9&X%4H&TS-H\"Qh03fug$UnZchd6oD2_ZPf`:C.S8/N1h#DE[AGW&I^4%AUUZD`V.C>>*=iOjaCJMi[9uGNf&8sLuYfE+L,Qpfrph_;IIp5YgJSP^#T2(Y5:-X!ogOrHF3m_K&jpT86(JYrrB)SSfh(.F`3)_rVW7QYWioQh,QLi7dh7\\04,&5L2]Nh1B?:m$kG4jLIr`d3)*(+b']Q.O/.M!aKq!DC>bP9\"-qD*h=d_YHL+Yci,[jH'sG.:^ts,HK4HHT+O22cMdB>)9or'?D5[a#UYtaFTmgMq@N.i-:?Icc-E/b(d>\\iC[gOC,N0i3qpC06;R3mj:/pF9o-TY01J,DW_V2?I3m#4_j&RabZO3s:K$Ms-d\\Je#k3Sc\\=*fF2FY7S97>Kl/e/NZtTiO/M0]\"9a8.n!C,I*2uS_Y^Rr&#ia[&9&&-AC-5goA3In&qW/rqQXK^/>47L\"HrIH>.?Q,\"ZD4LG%GDC9T*D$0\\QsIa+2sIg4b1E]tgm.QK20$YZr0,](JlipS&mD5VJN>6p!1e,.\"uXTa6aiCfp,jA?8-?d??RLY!.OEdT_ZujOBb];L'_%bq^XRf5mg@&LO\"jZ,jde*NIt\\]Re7sfpQ]OFr\"AN'39'a-S+Gd5p.Ym1e\"N.g*+\"3XW8XBoq@>q7Ua%#_pMX+T];;B$9GL7N#29N/[$MZR*.E/n5c&Jq5;YUnAXX]R8Jt1V>!J_m($o9,QN$r/lmr3eK2EHGG>_]Z:W*LPF4`lpp4OD)%4PK!st5i(*[V\"TN\\MSpI4?;<fAgH?3:DAN,gm*5#;8iWO0Tm(g_j=BEd\\@M[\"KE&<DDaB(E$:oqT5_U&L[+k%.2H[QQOJ9o)\")fSj`d9I=]22/1]]]+T0S`(i6u3TcbNlJ5S:[6eQQd?HAt)s<[!V1R1sO<S>kpaDl`bdWg4Q-*PZ1Zf.O]p%,-6Adi?j;l.hRgZ-L7Uh)X*[)-.aH/A1hO]i;n_0Ki3`pmR1g7IV6AuNPrr?(OSlb<^&Uj\"b&JKTuELN^S.U>.QI*+C9EkEpPhGb$9@/\"u@-Xn/\\MsQBhJ3s^o`%(anE5%VY,SA`T<c7FFM;Ahte2V?G>.OCmV\\?C-:6MD14%N)@dD\"N5_s0j2/s&C'c8e0$Wbi_'9::n\"-d=@B3&$+hL_\\dSU=M8LVR-H>4.Pk9Ag\\!)MR=G`\\7+fQ@+!'-Q95DP,)(fj/+I[9:rFN'H&Z^7;#q(,U/9p,db9GX'Ju([/Q,6RaIs#'Yep,>R<kls]W&d,>-SbooS\\h8:n=N;23BDV?DQAAXVeA]]'-hodHP(f+2n]`b[<f'DB)h&F.q64Kj]19PYfNu(44Cdgeren(f8-;-\"G1#L_u$hKa&:.';L:!@Q0[K2nMc.CI8Td?ASP\"%`2bE$_=c%'Lh\"=.Z33,#u#m3]AWpKUAMM`^%4IEnNn'c>*+Pm'?^dXb:D(CKV=o(P%c:\"%WLL,3]:3VC37C@+s#Vhe-3k]>)#D5L*i<4Di>s'f*'*5)-ql\\H;k,G=S\"YW$#LmU^5qKN\\!<m.g+\\>h634h6?]\\+$_EoGk0V7iZ,7)o-EILbp[9p3fO/+=._6=Q#A\\haZ4b=Q:XefHZ^IXt3p[$lXf$O.7;2'9<p5?PjA3J=t.(mKgJ$9ml!:pW'FQZ[)9W)D@:&7ESX#`CG00^.tEls7&0j\"iKjmCSYT^Gp]l=e/hmDi[Z&tkKH'r6Ab%/QckAQ`Li-L-OZb'6ZV8I&ha2&3&A>D-+&PFBTZU*.>6#MN8,cpI\"GTkb7,%H_&H=U*8XJd?o^=Y_,D&=e,A))dZ-0G.1#DKN_q*Z,4TCj.6*$=96[PtP1h`taBhkR)\"2FHGC;ZPMTm<[758]>)+F=3V&b>@@th>3D9HTIMD$Ac\\WFA8'GUjFA0:4r;&g[OLXJ&=N.%YK_B>Q)b;R4[mH2.ksX=p\"r#9fu@I?!ntS%e1L1jZq'=rM!YK[jrbWVnnke'I4gs\"0I?K]$aOUh0kiPpqa\\6'&(/:J+:^chCMRe\\$:DMLO5G/VYY/-QbfqR(^N:AE:lg>i,BaC#KBSBkn[j+tM?E[JpJR(:,/PF#5cp5*?<8u9CfZ3f<aU?LH7_[V3B0%VQs*U6\\iRell-Scl-+D_uE\\PK_$&0UZVU0:m*BZ,e>\\#MR_nmftOG?&TkNC5InfCs#?N0pFT<bl#J.g;NNPS_O(h!OS$!$'X4&i*ukKj@u=BB&]`A\"9c(56&#C9iN1'KXIr^8p$V9c*SG*/.#^3m:lX;3+=Unm!kCU=#@PfYuFf]RgA]&<8`Ko_ImO%ZFAcJ3rDI8=b?RXpg#`6li*b!cMIMZs&'%1\\1ip!Y?1aSk*\".Bt3DjCj%JB[Q^JB22aij!)+aVDae?b&L\\Z\\REY[2&0rhFo>MD3L`S-F7L_EN:e#8Wi?>(Jas'NCI3=9U_@sNo*u/VV?k#1nC%?&q<lpP]S5S;\\#hm=6L_aVSC*toeSX5^2'SJ$cba5&qSDU?o@4=8]oU\\ENm[FgZ66$10g=ckcX_@@<32(Nl1*\"r7(4clbbggHAiJ'=Kq^XC:&6JoPg;T#&[A;6,iugb=eg.YhW$.J>J>=#mfWS'63tA]C,h7h@rrC-rYsf@;R%S:m,R3\"UOKuAE*mEWRCC>d6L.]Of!,T=%NWnb:RG]bt\\ND[u+h!!`?tt\\\"W)s>:4[Kr=!J=[-inB*]BL3#s<%,WaG.]a:$rBgX@uAeJ1ubDFbunmp'qfDH!!/4.@*dbNOWPmL?6&YFXe3?26V\\3\\X@KiJ@n:6S?[E$p/FT:O=e+aqX<ni\\7LfnF-\\[IB\\?u`3J.!LZC4Qou7tr-[8+/NbGqEW`3F_>g*gIm>gGr&s@F[1G!PnBX*#%SDerBi;m(dU;SIUU:,Sqg1J..B;]WhM\\2qiS9Un#Yu^-Q!ca`l5.9R)'W'BGu\"pqPf!;AA-G20hPQWYX-m\"Yj^,A9IF/VFkB_/!UVtM[c^l9(L#a`?1lP3$d(PBmCD6JhJn>=<4TQjZJY[#:,V9E)=LZqD^nf@./(8ad/,_iLDl]os'@VfW*<8&*@pfR8H6`I2CpnnM_3TG;'&q^.='9ZROc]!J.ce1h%%i6kQpBIV90=G]&GNX\\C3((-IQ,]C(bT\"!!)q7bl,)jfg6?iP2,;NY.#FlZ.J=/5,S3C;=:#Gj>fh[m^_f!0iJ/\\6R]29Z[8=-_VoNeqo++f3G2s!2NPLm)K`L'1Qe'!L+blJ@t#AqDR*jroVhl)^Q2>%b=a<KqK`o2k@pP(3G57V2ubJaV`=_Sf$[(+9B$h\\B9t\"kd6I@Ul\"IH1>'NlTHfS,75(0e9kXsZRi7u4aWSaJG7@ZWG=Q$!McS;0/ZU7hnn\"hMa>Kojpp1e!&c+U\"[@!^LYjqh-ViE\\q7.C'F:.)`B-q</(*i_P/5mcig*(l'^I2jWZNW9)YYlSGR\">;OI.'neP.Gb\"(VARW;:D`hAn-3NOLtXQh6^G<(Eb+%lE)LLDI#a<:&X,5s&Hja$;mbGX#so6N`b/i7ZLWr9'&ODW=ZQ\\OMaTs0b7ZB>EKF=lqrW0G9ukf03NG1`kO3b+[6#=0[Q!<U(d<nGmtAPPBrfM.3^KNSTtCVT:%:+KZ?`kLOT?+n:3b;[C>AdEN84]Vnmjs!7%T$Ah$[9r.<[VIr`Bep47*)NfaqR9@TZV2K0QBA+ght$g6=4##3Je%UkTh.'/>RM&ER)GZp7T3$RFB(cfFLSV]7V9.hG:)71al[,.Re%oQj)C71\\8Noi<o6\\>p4c)$mL_'6+gW;6anldRqsjXOJSJo9sM9$oS4%H@ou\\dqP?151&Z3EF3:OF8)H\\rr<WS^\"0ho_rN'Wq=_se=3NtXLU&8r[-1c];a6L?n-`8+nc&U-5GH_bS>\"Kt1VB[kfG6P3DB)Y`-oJS/RYX8(!X%uW%5S2R*\\!f[9f!;*`./$9lAscb?;&HG/7sls&D_'2ph.'nManq(#EcSJ5jc*>W+Kg*D(M?4koL/URi*7=<X-7*#_td-eReD>2F\\0J;!>hORKoHJMs+pC9[(_F:h^%YnIKC_`$Wi)(EafTH)SP_MAV<V0ZNUa'#_CT\"*r2RXV3i<pkM]Oo!=ONgm\"Qg<`\".2F]L'$Y\\*$72E+Ls4D-'rreDe[`_FM,_Djji-ql?MX\"Up/M#RGleVf7V$gdMEE/ReKVa[a?4nLh2(#J2n<[,*RbjH]Pnlj?OZm(6gC52Mu/7gc+O,h$60OGdPItiJG6's$RR**fni'$raRQmPu\"%!D_JVfUDBsBXJ71l1W%d,FXHPWDiap<b(#-]=l+Q0A*?sEqP7cGT)YpbS^La!&A^*#h`=RAfk@SnuH@@e\\T2ZldN$N\\'I`jDU3%06L^X_7i&[&8'Tq,!(>Z,m->M2&'se^`GY9$=kX)+#@\"1c&Qs2^]r]MuNeL_>RtJ4]@Zokb1(mF.?*O-\"B7[+,VjV]s],%Qst%n%)Z2\\mi]iLJeumLM2jB&:)f_[!s`XoL+!F^C9.oG0d'?0\"dKuG$1fBaQQQqTf&jY@<jBqK]i*?W\")+(Gj?S-Rm>+.LE.YoZE)F_hZlDn[33=Gn<mc7P%KY;,JN$F_:>ZG=q5SYP$_2B>Yrrl]lAbblA$K0k[i?>,7S;>Z`n*aW.[2O(#dRlj-K=C+Rn\"Ec3\"0-ObsaYRh,J81$Y6ISa\\,aD)nC4,.X_P%=o==M$5cNLmtO*N-T#0s7D16-[07)b@_RmqFY=uuCdl<GdHLRm+A5-;j`?A]]M/kX+X\"&6p<12G01\"L$R/m6eFBep>.'V^*Z1OiU$c?RM\"Po'V0SPu6E`/LSrE#?gJCZgcLA\"?:dFul+rr@k:hWsR9Y29@5_f4*5m,6`5b(pnVA)*<_o+FK&i4X\"QD@W8#imZe@btlOWT`^$ReP>i3<BQN_].(\\KQj$LAQmZZI1sC?r1G_/6<=\"V)hdd5(;-JX/&!eR-(XW[/0c6>bgl(66PuLRK*(>l/D1nlUA/gH\"9pi#l!t3mp[@jZCc$eE'HSGl'6l:p*[$$5PESkg.%O\"FlrfnpVM+0#LTs.rJ(aug6MB%CmrK\\pk;C<Q005;i^kfap\\:'Or/?X]b;54#2V7hh!H9r3E1mf*:(.W-Cd&_tSPCD]g]37`nprA#CMpl*!&XN;,eB%/Me=QLNB1tXOElH;bpJ/^D'En?`&\\LRadPIh42Cu1S2%Tl-iHjCkt+-_M7<,%gHEd/Z66T^hNBL`b'?pmc3J4#AtnE\\!n@n4;5<^D%4<=Zu8\";/.s]qFb.+O4HV\\O>0AQSCQXe`.iN+2T9VEk[`28MO*bMC^uh*l8]c?liDRgR\"Xm(u[=rk)/g@R1T`;IOW>ML+3&(31i1,?uMo5&Drec#c6f])4HnXD2N=1^Lpa!j6@3HMLZ/)9\"Wnoo(aFj;BBF+]s%lKTfiZD?$Fh'\\.S/$&aSDX-hsq#m\\#)l?.sN)6@_KI8TVDN2.AOLEr&<M0Yh7E[+-UnZC5rR;%F'1XF)r:Ta#O)Sl[FDqU-Dn:BW5>B^b5a2t+>]DZ(C><F#LT?8K5$De5sOB+ackrbGh!r%Q31\"4bnRE*0(3\"u'IgJ2`]D6MA.bggqYHEr0,m&%`3k'&p<,I,^bJ-?aaM6;4)dl$Mc7Mcqbj/hE'@n6`2g]Bou65nF-%eX!1n`+T<._>\"\"`>$-N<M1L*cdu<6G-@u=;2k=&pJE65u?1m^@b(7%%EVAmA',D\"phL1qX?Q&N8EL\\]/X\\o-X+.-VS))^oD1D3T)\"5+4+]i1?6hD'DE\\*g'43NZcF$qSDHQM]PT3JC4Db-aT6Z'FaUrRE\\dJ_?8i'g--8p.^1\"$=710`45`oH0g^a6O]ED,Ep@0Z.\\Cl]BGc\"m.O-mBq`haNHq5t!)=Y+XCB[@%IL]@5n/TnKUBd>=@Q1l_SgqMJ#I.Bi\\_]B0Rf1^/F-n&W#h-&W!Ka>o[a4#&>(:L2*_Ek0padinr$0D#'.l1ITEc+_gJ=f?p;@?('UXEB)J@^XlRf[BMFslXY%tFD5u!DF(^0mE%a><<gpIU;*M2V)kZPXA!6[O&2TNWcGB!;bhc?e51`C*&8.EVRoQE3]ck&DYrt#BFK^=3_l+tW6?#,):Ek?K#&$N_!b[!>p=R$oUkHnu-PFj$b(]%72-SPJh.l04Hq:Zr>a1t\"N&i=@7RG[Z*Q+gb^?Nl])EUH4rbH#O0?IeaR^])O1Hg8$^BJ?```?=&^l?/PUl*W`1Xg)na:ZE>&H\"`dZA:plf2j.\"j]J=.$iF/EEQY8U)u]8(\\G5Ui+>Z-IH`u[B4jWDnq*V:5eOg&FUZaki7i18\"rr<Yrl%![BpJRSMeTlnj2:!1^>-ROh+YKbRNctMIiC+-q4Q6?]Gm,1c!$ocb@+E5=pLOaiMU^X,2kU6foPg!6:q`&PXOVr#NUJ.P7>TLFMKNTb5W:3dKO.ka+A@ONnO.J]D<hd@B;e$#Dt9l+0A\\.^_nl2q`bW9r^$;c_@qI7f]:X;HK^X3^(Ka+e]%.nh==MBjWfc?W5XoPn?BaeNW$5UD@i9<U[Ig`A(\"$dgA`earTg!;JcZ5H9&<GL(@)+afZVe^'7r(U.La\"DW]EoJ\"!J@L#W(i(!_[mum]V#_ib&Z8#</^AA4Oj?/@tsY&1#CFV36Wo?Zqc)J1?-_E's.\\*U;?1bm!,Ql82f/NI*=-LMg/\"uZP:?6d@&TcP6(TW.\"MRa6d%G6X3fI>W8%s1-sa^k;9!5P#go+omplH6c^9?,3RU[:OObm!\\c.AWrrC8)Jsd0`iS.f]o-]Aq1_1(Wif*]?R;C$5X?3K>V(D'qj>5^17)F6G.%l)Pfo(BqMO9\\t5!-W[V\"`Jee\\C)=0=B34qp9[*4Nc4R,X[f(NcH,jVOp1u7h8*rBKs%UVstZ[]H2cS>#WV6.Tlh',0rGt/R@GH99:doo\"g4jp_Fd#i]T(o!WtH(Zq7K5&[Kd('V[]810VZ?\"t(QWl4#\"#+sQ@Z66.]BrU\\A0<ck\"Q$T=)mrU%9sNG)'.R-[.H4nj*hK][[iNSKFgQ5`7]nl-0ZrKNiC??*7[DCmK!;@W.Y>_K\\l[F37drrDR%$W\\3L`U#b;\\U+Hr)_Lfq%+in21cDRI:stmlP!ObQ)dnsa<$Kj8L@S%k!bUPp\"9/@.r*f=oVUC8*h%fq1BtZE^',GSp>8e(s^\"0P\\Y7$*HIfB;1bBM:$OPYDd`KYFXT&cD6ZLF*?^Q$D8C5-s/XidbIgr6oQ2Yn0GF/K1UCugO#Ma3ChM_TD9Dkf@`\\+N\\MCjE8\"?pr@H42!I=g-+7K#TBfrZ8nnG)a9-jn>A,C!\"gU;1rLG+MOZ?X<NA#[ZI50:5dc+s!-9?Y91hsB1Tg_6dPd^8\"^>KKlDLS%pSUHHEspU_q^cpfO)=0.]7&qi_pikOJ[Z0GMqIkQNYA.F)T03*NQY3CV9t3t*'`.i%j_[a4W'_9Q8aTq82h3e33a?\\N/<E'/hrPLNY%T_U4\"J7,!#JZ/BnX`%*mt<WrV_+4aV4I]@[VbAN:/^c0(0c'2I6'2LN!PDtY0qpao@V<tg!\\#r*17o9([miJV46W-9>&Wuq%rF]cuO+7`;M&@qbg$Jp\\u38m=n)DpG8dE%pS+=#D>LH/h4#_@^LLT8eA\\3DhZ3^89-=G:Q3B)i1,WfDb;K1QQS?$D!7Y7^[d866@LS$0T$_YA0hFB8$'g]u()mROg_(6A&Q(T@!4m$L!2N7@=4=a(KrpRrTp1g<IXX]U'0:3d.![F4?]J27ZR&aI#pN[OfNh)CR+(ig?i]E;#Z'YY.>*97rphW/*!3I/7^P[Z7;HC.#lSeY-9.NgTN&kll8!P`gn$q;asAgKa7A8k_eAj6Q=FZ`Xc]p:h=o4@:E=bbjXY5+:Y,KocdcH.99f[0`2@s[u2j[6sWlld#elT:<jJFm!ieAKrJ^^Girq&p?,im.TM)NBosMF8LLaB\\L^E2VHf_un5E7)F,,0:i25#aK&d)F67_rejf(DoL(0W_IHD[ie8Ye?6la+JM;foJUO^.2rduG2=-OcF%??WYa)RU+sK(VV,8hfs5#qG2Su771:nd_jN7]Ap5aZQlr_I:2Le&L4Yp0B&9UDL4S,R)anTO7=CsNf@ak&0?D5:BQfO<!#+e.9B7W%[IBEm_OQoR4cd1pY6q@O.GuRCGH\\E)Bn%*dDBmXZ9G#q+>mUR8OmtlK9&>Z`LsCG?V?s:=rES>GPrT\"]pQ-1\"^NAu`Hm!f@1AjUD4VPl:!-8Pn\\X^f,FBglp?UkO,1VsIL^oG=EH-)RO+E&eI:NZB2cS=]<6j>Q=DWarONM-9mrfR@:]Ho/4VI=kn\\2)SF\\Mo!k$\"5^$%NU6bR2tX_(UXjC0ZeokFfgg#-\\I?bJ<8/m)=a,m\"@nc4&h\\[&0PO*:.DG>\\8n2E-S67h.W7&UHLDP(/4\\1LPq.%!j61C`Y?Y?3em]?(!<+_RBB1[7YIn@02[CH+l=73=2J^H:tTtg[l_-Oub1uu:sNbsgQW*BoG#0DT3YC!oO6r?PmL)6@R+8Ue[26@PDa<e+[g^4WVQjr%^jCc_:`d\\N#8(a\\n!=U`[:@g?DU:707+ukF]8/S[P5TOVoJEI8o^eCYfgZYFl`@pbb760b%pknN_ZasD==CWI5hmq=2[WdOUcR&:r9/+KH(Y43ZWO*4>r,Ge\\b&bdg[2rO1?Alg7K67ON0bFu2?'VMmI$p#SA=U:1f(D5KU4A3@pk#*l?5aIRLWu)/%sne:ii;f^SfnY#rV!#YE3m0qI_ge=k!i#`!EZg8WPV/_S3e%(p/BBAa4Yb<!6=/\\[*@u3ABXe0ZkOElgBK!:#KsS>l.q'/F]EWMYpDcAod]3X22m0FOsZo`aKbi&#i7(CJ7j)*G?Qnm0goK(Z\"^UaU=KQ=Gf/q_[A\\*q[T)pS#J\"_MeN*IEWU#NC!9?:CCulJ/6<lcXGB'>9VB<Mq<Uu&PSU$J\\Eu])S!e,1T':G_QHpa\\hm@_\"3)fNZYNVTV=B`@,?rr?4%!,18A\\\"qX()il?fMn[jO_!S6NPuXka\\]DK`'Na-AELb<1RIG:4/=@98E;/M@P7h(Fit`=C%S:sNDCOPOhhE<ba[tV)@8+UH3)(m@M6\\aD%<rFkE%Io#rr?\"g(7RlQCE\\M8QDg'``\"LK^Lon/W7iF<T$rK@L(M0G%MD-\"iqCN/V)dM'\\%6H+6AQ8gKGQI!u:p;-'CB\"9Uc4e`;-i%*<'3\"=i\\a^njN'naeZ$hSk,.46(+%f?7'?i,)d`C5Za#!0X=]s2=6$.=0*taqGYSn+F(lZ$S@:t7c0Q#_M6^+8SOfZCacSl>;'%Of&f!OG\\%mX6\\/*F`VADf3,+?#e55\\0`SE:OIS&Z.,G`Pb/%7@0)tPA%=@h\\9mP:ifg\\]S4Pb@^gXckaWTi9LodV!K-Qb?o?mr#(::jcM>Y/gpLRp54hNE'<!hnCIoD(,IaZE6ti5)d@KG_IFN7NSjpsY1Yo<+!!5Wcgb/`+jB-D9Acod]\\RW&[e^sA]MUdB=f__S&3#-\\-J0o$\\bpn%a'D,Zq!&Whhe2\\?(ZmR',!^2d&f<`Se7)>JQ\"kV&lemq-Egj*d@d)h>XCWZinf0q.'iVBJ,LH4j+k,WK9%M$2j[G0&<k'?j+Bk\\W!r)d)KJO;>Mn-c[8>Z>16`#QH%/F7nLGr/[H[j\\X9I@7DIN#OSJN1XUkdDIP<\"-Irr3B*Asn9@TBp.ZC20`Z<!V=MCu:SKVNOaa?1md@,X0=-R\\aK9\\Xb^.-S$BYp:o`eon;H.JMp/;St1Y%T%ibG>\"CNDho`+TBs9qn%5dWMc)P^Xi?MU%8d0>7Ac+*:u?4X@i]@4gc!H)iNh]Ag&A\\2n6Xm#Gs'29,1PeP>:9[^)#i7_%Bqc5!rRP5n%G,]79h0ScM-CT(Zp3tl1[,\"'acfCXH(2U#EbWYfRu3T)QZ[n2e/]D3mRlr0)4a@=uQ$I4m#K#'q[1:BQB6p?\\Q,6if2>udhWQYfTja?7J($K;;r(.f\\n-[Vj60jHce$mL%P$(u-nBIl@^,YO6QiA$Fq7/SSU[Ll(f:tj<*Hoj%87/B&k,5==8lq$@t;u?&*O[JCm/Q!QSRVrj%PiW)j;7+#\\\\sC!6#9'/TL9*@%X2abDWR&G%mbq'>3;X4a'[(]N9Hs7^AsmoW%0E(&q3WmEmVnoNT$:-Nbc.'V!\"UuUhM5I\":,J)(a>>^g+ijYjfILCi!;ph'%.>BV^;qD]0uA/iP+8kc4k?cqnKlKO<km&\"P:MI-2laL'JQK%\\a,4SM4;ArInihO\\X<I`X#I9JQ^$9UU%-lWF][9=?7pD+(`R1)1pkLdYc-t'i0Phm/.ZN<(>.\"sb8$Js-e$9^6HRs24AGH/H2R@Pf4N7SBRO@=uOb%Puc6Ps9U=#@DCIH+Zg,<IEUqR]H*XYG;.2o1>m]b%\"RI-'Sk\\a>K38M\\JUPA!+k\")Q.b>q>Z6p/)UBZ.4a[SM!(.I2rk+prY.IE/Xl'/Kb)OG4?Rgo9RP`67h0r'upTU'r^$C%S,S7XN@[3]^c0m_KplEP>G9@]7iP7N>*m8r'^E#YF,1C'V\\\"Rc@)$ig6rhImOAd8i+a3niAWVH\"d&r;5[KIqNih2A:AUN&3?l$%,.M@c!L3j1K;lp;^A4^&TTdT60<Bop)c^3D\"_5h`bHG)4&)?pBWOq@eWYi.:dZ3&^dpAl?'.CiIre:^NSsPo35)L^33hJ1hF%9>4s[#H\\Kj%J'?RP[&ST?J,0]3\"Q4j^Ro+@lF=hLHr-F%k?oPcod-PY`j$8#cFU;JeAWc@YIVQ%EJrr=IG2KD^Grh'\"Sn-dfs\\a]7e-AL%6foXtD+nWU(@$\"r7-?m4G/O<t^nOT4rar%L/o_*jD$rUSq`d&;uUGe]a14+Nqj<>MS4[ph[+klj+q&n8kqt!ikb*NoJd6_%Rl5-CJV:V-Fq^Ie0p9:Ug$dSp!PGuLc;.GLT&B=jK+!SAr;0]+/hh&%3H/*i\"`Q:_#`rs\\3UH5]Z@@+\"c2UglW4AKW4m$V3f.n.,/^*n?`Sn*_A#.2=Ii`W9@Enk1jWmurd&M7DF4d<SPjL4ei(PZ-0YQm-Q*'j3tEdmSS.36T<\"usLQ<)F98%\"$5XQ5g-Pbc=o5KpZ5l[d^1CDM0K3obI1gaf(d[_S_E+rr@20\"%[qq`a\"U]\"0-L(dS(m9.=nmArrC\"c)]Ye-HquE76c:_9L\\RF,S6YQ+Wtgp2/Fpf<aM#-ANNS^\"bT4WJ3\\]RB5D0[(h3S^Yd)WtnnSX3QpJGSo62[u'SoSr^'XU+HV$IUP%n#qckd6J7'F*NM$Osbu3\\d@`+V\\QpV\\J1mW&JWj$,2d9%UdC5Rd7TZ=OX65Ll`Md+*.to'YH!(6`!TQ'bMVXR[f`#)>DNn_YKa\"cWp$Ea)IBhmj1oFK%Z\"HJo<ii!<2\"2%^(C*_LL?Q<[r+kmps@@eZ</N0Z/.&7b+.q&AZ$/En.N?%=UAeJ[J'UN%n,Y(h+S!pgNTb&ITe+8G1:cFY(''Ch!>XW]ShZ?E2aPZLFA2=-Re#?='Z9E?X%];dq?uO%Y`uI,q?Lgo`_)]i5HW:4,3dP:b`npFNqu;AF.^:fP4L=`M8Q!2<m-fKGRmcG56[_UDeuCK[TK'k<E7/,Z;'\\r*qf[H_Lrr(j'a^$uGUj1Eg!*'LrO8Bcf'O9OAFXAk+qpJ45Z)NHt?7ca'VC1g\\q7ZgRf\"aYKh#/#.WK+U:>e69o%,c2Q0Q8ri/WHj=UoHND7W[o19*2Q61Io)U0nd^KR:nA.[<%%2W@/D&UmEglN(@T\",ArKE1>X'HKML6BR&*q>#mEO>XZA@XlI8mj=Vo;)oM/<SPp8CAVfnH&96T&OLXQ7$m>iq`=aQUDBD4*KA73Bm]KF:*3JI&OP<-mVH<[!`DIAW,jWcomh8mS'3[\"mFAoNFV0A[n!@X30S7Mp2uQrr>jmO.]9u'>0bdqNU/ED>PtJJnQ;^D/__H9^b',kotdh&%!OMetar5k#h10$XPnJ[;0Jm@3aup5=Y0K)kK;DBOYbrW1W.P&4Y'l?-Q;L\\Z$I%9M==BjL2&LomFGO1LS1KoW\"E5?Ke#q$:4D>.oPhI5)N1<2h`Q8Q@5#e+=2Dj<=[mJLh]pS0X4'^@s:N*XVdO;00+q])53BTQs.J]M*`sQF7WJ_jj?2C>ik^)=tpp&O9Z,r]<Q-=]J)Gr:kf$H72QMt&n,B3\\9SuP^omW:4aq-En%9I1p.Ys8!:IXgI@.&\\f(R!$H)EaGouC\\Z_F(p/ZP:<,ZGSB$,!bmPK24-#_JmciSIWV!!rOgt)5@`!S3Fi(-+8Idn-(PASuQ-2HCspUG]7Rg_-8bsZ]+$KmKr6<bjuH!Q$dTe=IE(GRDg1`@e/['UOeA'F_9+C,1(*`dM@X/!\";<\"Cll2\\rr<]KAH\\OC%`0t[S<Q`\"@bb#f$1i=1.B2/[oNJkY_I4P('L'Yi=+f!OEUKf_r1[hSVXbLu%A!E2%cP)7))9-9Zk!m+M#>lX_dm<Lhbpl>Ram-;\\GITa:CiVUG.A&[#\"P@D;mpg[BSXQr\"m'VPb31N@gQ>6>Q=H)a!,UH]??0R,c=8`n3Kda<P/h]$FX,c8kG\\.EG'qm&nkL'-33%uhbmtOc[CJ'3;kgd&jlRdr9Hnnk=*RZ<PUrq!,AA-ZRq&N)#\"HNbQeUf<YR4_ueX_`m7R,@FeF,QU,t->#&i)VUL[PIgiclV%p\\@iP'-0ckfue'WBV?]/c<U.H;u'nkfed-LmhIJLWQer059r\"5VKjQSdVMiLa1;FbD`B4C3I^oBXIH[t;h!r,lf%6tUg^s0M>8KQ(-&pCOa]pQTrQBcH#?BS6XgRBK3A+)=ol:cm98XNV<qThL3+]!WusMaceUK1kKu3+cVM.P!$or.Qo3pGGp6lPi`f)XW6&_@q=Ob*9g^i5@MCLdn-4YrqcZO*_?agd-^9YE=2Q6c4G.r)&HH31(sRb,@67[S>b,RcJ,\"V\"7)BHD0+@J]<:S\"<':Ig9gqN\\^]7?;D'LiWSJ0'p_kol!QAc=)p*((XFAe?\"KojWZZ8LDmoaT]>\\Et=&#qFG^Y^i5KVO[-W)+<C6Ac&DKH&o7aQPLT!m6L<jBSEDPBX3BJP4[\\j8k$'gK0gZ^J'ut(?Z_S\":h261`'k&q-qBmZZHP!rX%s\\/*Yg%s'@h0,6;oO23?8bTJWSjfn\"m4mG:Bc4oGha+V.WGJ`]ABC\\6E&fW?[oAoj:AQf8&]jEH!c'$OL)0_WM6OcPH5=_NSVDR13jtZ5=HbS\"m%*loj1s^NkE$RQlA!C,#fIH354H@bX&&-Bd41&?KaWnKTnMgUAer[&bi+JHl7]HpjdoM/YIdHg>%a`-Kd2>2AtS4PRn5IfplO<\"_JW>H+kU\"hYp.LdNc:HhHo$h$<#T+9c'5BHcO/IXEi>pRIt]6aE\\\\/6-BDK87hRA<f:)9F9he;7Nr$gIDAQUM*EX\"8aDtu49I*;9FEPjKlRZI.(!T&9pi2SZ\\N%:dDMiS&r!QdTVWZri<>UWD7r&/7nVB@@o/jQLPf%9G]bER_*MrX`:9Da7qUrV7be-h:$SP_<Mhq.71<C\"Pi2J]oWal@&fVndO=3Di!X=NZffIAEpD055'tkiTjB.)GI#Sh@UsTbK2\\cptKrl4c$$lc4eL^A#?0j(Vb5VHS:*QF)?Y*QCqLY[7QU8)IN&iU:Y]_eaibAK+f86=5c^?7j_Z6c,WqRH`6V.]0SkUEQ(RU9,o3QM:Vqj4[.9QRLIkPqh<BJ$&2-6#d]i1s%oj1t=lf&l0Wi&;c!5s16qqda9i&t#.HkkpDE`8$]p/BC/3&eG\"-7gDI<:IH>\\\"`HPfXYBCOQ`M[N5Ka+_#WF+DjnIX&Tq.a_pM?q`F5tcH?mVGcg_RR&[c&G2s+:W6pNf7f1P]Ea97hS%@it)S1Y`/^D.Kgjd;W\\\\n.!YrLSld3^WKc5nkNe&W%,o;1<1^<$FqKR^.<^ImmsR0R>H29U`=@0;2m-Z[>^TL7HK<B03Gf4qmJbriRMj7BJ:'Qks4/YjE1OeP8B9nocK0-g9NBfEU=P[hS>qis$VR&S\\W)<2^\"m+fXRQ2-lSCNNAU>UOB6L7jj1bLc.R\\QW)<Qcd4']11ts5>Xu*k`Pei^(d[F#`M7t3is,c==rTPGq1^%VN[KU#XkV276S\"'^qPneB@i3?,DoFt`<=kK\\=.>4@^9+/Q2DU]a]o[uj&/.%m`NF>'%/'k&r&5Z5D,bs*Z;VIJKX$kshj7@6;D6(Ub2Sm'*/9<>]Msi0Ct7gB)t=^>UBFE,TZ32A,\\\"+AmfhmWhFK>a#EcU1<4Sl6F&ksGOcn5t*PS*X,EfZq?O%>.KPW0_3NDcG;kDE(pbk,+<!0jLA5-)GB^7SI[8->[VJ\"`+g=CW606H%il0MFO2\\2A0]a0'ZE#:P1&aHg*a+]L8&B>)$+@K@01e_;&>(u2fASXda.+@2-%$:`![<slL9)6_*#O`V\\#QnlbibBJ>bQC?<3gJ!.(mf9NVa1Rlo4(+Ff&UF4n_XM+E:G]'^kD)K(9kat\"&\\fN=!8SM-)%<slFuc227;o<SaUKd@(b;m%SL3pI/G7[%:`;Ee)l1W?0M9G;^XMQl;q\"7Y%a)]$I4N\\Z2@IK`+;r'hbq2YbL$NE6YcD1I`ct4m0AWl)e>$rT_D;N8]/sim[Os*jG\\9ThoSU\\8nd/mZdi'@W$:])0u=)_Tf^2N;2Z5,&L+<p%ZVcm`\\M7gF[F`8R_O`&PuTdj1N#8p24ti\"gt@l)D7l_cKa@?>krpghK2WL\"JAT]B4t]mpo,fhAcD]ut%I.-;HCgo[D\"u7ik>]C\"_eV1<646nI3\\NDroM[9aXrC<_JPW?FWbo7)WhJDd`thQihWh=di2[A%d<W=,5?6i.eiR*)Xr&\\\"qleg1JBk@q\\5J^1H`7]IMmh;HDHdn\\Ar]Am<edBJ8)Ld]qC58XM!1qnH+<P&R'f?_'O'5Q->+]VC*=!>\\(u:cgb2]M],t_&+/1JmZ:3b`8?our!HSgJU2,:Ml4@M<S,*iH%e0kbM27J(`=,P&#;e#\"CqprWmW(J@P6cl4aga%>^i'\\2EWf&tf9XdZ6%86\"33[=#f-,-f<oWO,D,Q$Z&ChR'JFuVFX]O?RW=s[Baa`l;qPs$m[c9Oml'`K<mmj\"'Y,V%sj;)>1OhK5r%,-YN-WjPJ,od->\\:L']iWRR?!=@9RKSP?O2$#ROMF!<^oYEPL1a`-':,Z;''?OJ,6M_]RX6$Y'_K[8\\AdM@pf!(H7brdA*@Z,uL`/T@H`bFFV\\dS8)KQBp@QOKckgqYC.pCO-:LjgRlbg7OnMdk/Z8UW=,N%Jc4'WoTJ/IYuW4L$k^gkpe630V`dE*C]4>nb1frr?\"cd&2Sk(dd%KWi&iNhpP<!?Pb$N4:lf!_je4n(Yh.faaM5:nkuhbG:tDI>hl<mI+PVElcaR^Wq5jhEPO4d'j,Z@W8mGG=u@.X:o-S\"I!l'hi=_Y'@(-n$5k4%7.XLq?lKo^7?GF)MeCBZ`6j2h&;Xq]lnX/73pWI],.NMH>Pk.rJQD/XkG*.Z:bQ\\FXf/B;=>h67a?>MB]NQN*SGX]WUG0td-#&6.l7%t(Z*a.l/W,tN`VPc^R2kn`VgccUh?R693)8I994`D48Z:ic8pW6SY8#l/09J7sA'?=uc-*)-?&WK_GJI&V@e;]AeDAegHdk!!q%B(h894c\"Wdlq?s]Fd\"j&W_\"H'5Dc%Z\"f[GY21S(/8#DN_OOC]4^k@eVSh(aRU<XZ'-QW2&MMfkmhM?Ec/6o&2!2F0[6pItJtAX\\]E3>6\\\")LVYR5;E%]eLLN\\\">0%oiE^V<.NSG]][KVB<Bo%]uEKa9QY$#X)&4dLs@KIKepHL,dm(?DPa[!?3_V%FJ=9@cFQq=*oWlBJAFXU`njbVIAPuh%b7>F[=8L\\$%7?0YFS4j76-!nbFPWrrBHAQN!TE(S?>`k3aJT]YN[IWiTET<JVZR<mc9Um$XEZ#khRjrIIXFAnM3j-E4_@5&]kYiZA^qNkFc\"d'#\\!6m#cYB1?>J!dYPt72[^0CE:\\@82keD;.2ZO<:c\\EHmZ,P+5!=Y_qEj@C0Zs'@Euj$D\\ZiX&\\'aSdg#JDMNgLHpJIC,#_!P\\_<U;&875Q6F-5ObM?Z3!f\"C'$^!fCt3kib\\3-i3&[W_dWLi+W0#t[Q\"?N;$<d;%,!\\8@OHk)3>O.5<\\ZL[psJ-)>?cZ3WJ'mU-X-6q^PE_#2\\k?;b2YP/5V/DDdpC\"TW+KG?(Nub`#[AloXsP:);cdF[<Nb>+t_hOEZu\\`*AZllJ3#+oI&BSRr/78R)r`@lN?@'OWHF$%:M,tUF[=:&Nld/WaWXkL\\-eX91n*2hA&1<q*FGV[.X?9.I!D<+8eH61R&Inej)s)dJj2dDD8p4<8U8X+,<<)EA]jN%4]YHid=U;A+N!?!5G':HW2Q7DL=dk3UgSLQPYg5dp2IAA=t*8\\JWG'P7GI\"R\\mO;bp@$B=Lec*'\"knZ`\\mgn9r\"AME@uZ=KsCE$79'W^21GdZ\"^$QA=T2:>6?a.gGSTE,][+E>T\\pNc*Urs+_7V@.#3Do.+jnl[r6D@g-Th9nTDX.2c-+Y%U**on_Q33*/lRB:#O_o['3Yu+9RR60[@i=ooHD_WN;ilr=f*lCq/s5>8hJ(_n0uNklDFKGS4q`*b2o`F2oocSq6.+ZJT+f4\\1m-\\%>K6t0BL!>6X2;,<<4$D2&m=9AXnF^NaZot7qM>q+2p,C.P9M55m_3,;r[Tr$ti`^*K*</`'/H_7\"*KfIq;'DL1V7/DRs*\"\")iS='?.K1_H9]L8XV9Fr0%p\"9\"i?49L&f)WQ=r`07ib!_0[a$KO3:7%Bk_O/HC/];3oV%hVK#>`XJR=0DdZaW`\"0?.JJ];38o>:O*IOlm]*7P+SmE/'%A([n%DU0mXQ?2[=g<J70bit'(A8o-ou],D(VX^U*A@E#2Y_N3L1B3jgV<5megF\\AJ^I=c0=Yqjf^]9jFrC_&B2n6,)Tg;X]ab?8B(e*CI\\W(RgeA/#KerD_f9%--<d[,L`g_\\:-i$C&4pT?mR9\"%;rgt1l.qg_Vg\\o-NiYsbj0:]L6o#p6W/'t'Wmm$6IZBo^3d[`@6$u&I:__J.Li6:#d]!9+ke,8s\\9a==a=19K!r+.+U]kO\"!;sst&Fh9q#l`B;jM,V4r>B@i7h0!dbmrJ/<Y+OHYeCNo<jWXNO&\\.jk+\"gAmIX^tr5D>nnt*aK;*:%4*\"[,`*E1Yp28X__eS\"Z9\\P[WB1t*=*G\"HG15fe!];i1e&D@Im;pp!V@Lut0EGItbe%tgh*-Af]GMCq$no*j\\ZN@tg]3Hr$:br\\IV\\KF/2\\Hn-H@0LD_c2tFCh(Ldi.\",*mNeG>eT=e:[V\"ZB))t,`G(&J(`7(J3u2?>fGP_4@rI=*U%i$?McCL`h\\pnb*V;0f3E>-BEQ$mZhe70kY]+urQt<chNI0F\\0J4bjeJ#eiU7T:&.@*K71FPMR.>RUXop$mYkr:3/ECFu/7\\Bl??a@6)doCI\\Ls&3QbP[U;Zsr'liM62DuK!E/TZK1TTBB[.0'Mp]!^ZuJBB&2d+!S`gnY:r=#Z/\\t%,aH'=O6Rh\\7;GM)m]WJiGoM'41S'bu;$X+KR85CClPB0]5Lalntq0^\\EPrW4q#DlGY.ddDl;?OE\\@0t^*Oor@DY9<i5RaqU\\<Bo7'lhR['h1%7%^GS\"0/'U6C>!:)UWWAXd.F4'\\eVF[kWh@&`noa)7K7uKX3tO3+jKBM3LQ_PheuTXUo'a-M3ijArN$]^;4SPl)[TL,ogqnA!bBpV!a\\F32'C)1E:FS!7@HQN*1<t?I9u(MiF4F#f+.n;6&k[mP@_6?;T74q')#Id=+K@bo\\+P(_C5&M2/RZQ-k+WH5:QsGu`>>'@bqjOc(R1i27U@k[mS3<u(<o,R6l#uDK^Qc:pHdeeRk@Vt[_KS1e3ji/P3usQ1,oU.3$;ckG-=IuH_PsjDK4Ud-WYsG8<J=-WiWpP-%a>@#3)A^:?lM[`?EoNVRUZEJMQZOTGf3bMAUK(k<(M,7W!tM\"m<*pROPe0'pR@/p4UgWN`@js<$2hiZ*t]*pPV;,fWAiSfdmQ@(<oG+i27g5<5m*bM?:Zp!10rUdJ*!0mSr+22RIY+f!7crM<-/mB9JdY)-81dCk3')3o6baar6hS5cPP(-2b>bVZGo,GoMN-2r#+\"m0h+Y.WG@:rU!K.2?4h!jZhB2=T8@4]RtWt3+3dAgm=6Gb!U-$.WPp?#CFsU-00M(llP\\#U*6h7,k4:Wa]!oO`mD-M8uI7m$bpo#J;VO&T3990DjOY,6;D>e2c2aK-TP-41$\"i8QJ9lD%tZ]nW*j$%3RY<5rmJ%'gfjCEED%PUd\\dX<IROKpbh$<c)p._IFgpuOaiG\\E3VQ5OW6F[IAN:C>!Fu6Y@W,+D=H6c\";@QYZU&6:ek*^'`#M+AsW*uc_5M])@D8AXL+lXsQCtpU/96mEt=<8p0Ku9gKX^!_<@9hJUV)m!9:]3Qj-6RVH&[a)*?+%*_bj*TOogu:6!eut8n#BnN,(R?r`F8o9H.X*V<I\"p)ATpn,K8E;G_+]L%d7=_nJ^19.E:r^R[0SPM*CUOefmoMX#s2U)Gu/1R':i_hfjR#!7NQN*(S+7U71<@5jPmeMMc!)F?KtC(IZJfPn/J9YbMGETT^Yku\\T]@#rb'S*Q)pUXeV&SR8\"uP6-b/M-1^V_te(5>:$j&\\P/.TP?/Z\\kE<6gMN4XLl@hTlD12Qtq//^-@YXduO.a'e_B_nj*1.n]`;gTQ]<.WFuYjJYi3UuQLeOERVhIo5hGcmoieh1dPNbWX?M(X'6djJAn-SM6Hg$'b;Z>6e-m&4'rsKsnAL[#dUs+sOZhnEX'%q5Z46$$MZ0Gg3be-0:40Wdhdf=r7HSNM2$8T`ei]N7\"'3q.riFFZS&Q[ZkTD>LjR2fp[d?mLnY\\2ZeCX]eGs4<Y*)A`X0WEV&uFbpTY^&>Iks*0?>Y@DXR`DN6/EgPl4m>%V61]$+rl3rSfSqLFF7lq=!h2XI494@_f_-EB%qOLPl7(C]^jMG1kMH0E<uu8[-*Ae=;ru0Y:*Mi>/?r&19`[;odsdb\"`H#.QX(LLQ^38:G_29LK79Y=i?1:_D+In;M-DdeU/BHLcG+lLeMd'@\\&^2Ai;\"A=AQS,MB^H0-THd=.j/f\"MBON@WoBE'5B*eaRUf7RT%.S_kAl#[A?D:2;T`R[I+&HN3V3Z2RdrOF;oBi3A0kuXB8Ht+$I<>':A1lXKXm2F#uZcn,tO%>?/G6oj6jRa+3j3foNVZ$N,Il:p5&^Am&+?2ZoaV@JbN&mnl$'X_Xd<o/&q6[;aCFG+42s0`:R5f,El&`SA1rBjqj5,DcK&/U)8XE1J_bPHhLOMTi2Jaojp!o7.*T^2XNj%>F@@aYS,2q6psL5gA[#C$@Y0m8njM&Tm>]=%Ou>(+p*o'8FR>M;*%;5,%CQPG:$.K.\"b^L0o!Y,[GOqBCqZ%YBNXock`.F/8;m4'o9[\"<*EA:D[emifCaM5QJ;P+ubDeOs_B#HL+OW3;^0!.8_tS<]`\"IFP?$=Ec\"^oD>/O:F/*6_sa?e!,X!!0;7#\"A#6TskmKIHE2EP(Lna@Ki1@S+^ZmW&D*M1nCd2eXF)]Isfe`2\\M%D))7B'&5QE4)e^r5+ZW/S42X5#6Oo,R6=/%?iPCGuJrW&D!nOj!je]XmpeC#aUAIS7@V_KGRNFAu._o_,M@q\"IM.\"&\\.#E\\ETE7p`Te#BgFCHH0r,#Ar@#Q@`DA\"M90b(Zc9?W\"\"X'.<,Jb/>EF'@:qOnS;5[oiCLA;`fi=599;8:h0T:EbQg!KbHA:'H?oB#rh(efQ0sCtE/e'>^]*YMl)cOtq;S:q=K=-Ajcj+,V1*`iE06$rt#EYpld4f7Nc9&>opmFtfAm5e*^H<ou9`R<)/CWOmEYY;c*G]pL!9]RlLj#;W72LJI<UR&ZZe*q0&iL+&NMk3C%9)RW?&9bBEVGr]`F?0^C50`M-a.BIde&le<)`Hbh'JpS[YBkf',Ap,VcQ^`-Da]TdA>mN!,.,ot$8_bXg\"fn3SM&8rD>\"3^uK^pFU_\\4g^DlRS7%.C^<0a_s,k,h;_^LFUGMBNZ\\OV1,Yrr>4)E&6V].$(CZZn(YB](<iu^jR4WepH%:qQ%;5KF*(h4I;T+ER>^Z>Hf*u.6YJMVUA3pi!F-QW#2WN=u\\C@QSKUaV!kuQj-#pmorAB\\!Da;<d0C\\VnAkfGB9pI?OqnkP$h@.[4H+*iC@6.<04`'m]@1u/1iiL[gP%t0E(Bk5PU[niQl*M9G3]f>k47k96_tR\"hsk`O6TV0IdMAG8@<)@IEQjko7Mqhhg-','-s;@P3jn(VoHs`;8c=`1J]rAW0a)J)[=k/Vn5agkS[-'k01$/jM5U`V0l)4SeM\"2Y-5.)iGTN_.V'LOE&EdJ`hUBSA$0FeCmYaC8W>D,`alm;;9c.pd0!Uo&</\\WE-jZe'*jo0=@^$doRl\"jL\\ORTBKWmMQC]Wj$@lfeDoQ#jp92@Zg;.u[Y#-84j[`*srXWE.d8AR64;duF36YBKZ^3kg5\"Y'^t[Y#Nanom/KD[MT=nL;KmYobhb8+QOK?bA=s>,8sO&oBAUVW=+9Ubfei+H]%5#bJd5j;=:W6)en12'HsSD\\TIt3FDh_XTV\"7p;H$\\EGgQ4F]-_OVG0\"g3!0Oc@X4-<)$4fsJRc!4PX'U!M`49;Ljghq$m:5-Q-uV59[3o6'[=Fu'Y##dH3?Q(E00t79bqE81LVl@X=$0N8jpqVj8gRi:t#agoO`&m,DTZ7>@8.Kn,6-JMc@2FO4Yh#nDQ1;iOtJ.1CLCu%+-UX:X+(.$-Z.RXiH4(PjN[N.UVT.X[eYD55#W,20aoWf@hhZ8s4W1B%2;7N#Fm(%?i;Fi+o$Qn%C[.>691b-_\\a>Lr8aL!R;=rD]Xe2'&X?l09?IURn;pb!7=F=!4k[<(:D'^?B-'>16IjH.]mAo+4A)KV_tL`a94jTB(6JZ$KH(jhFu+ZQjt$t/r#$X=s3VILRSso@9T5oCSk]FQObh1,S\\1+4K69L6Ni%-[1O57IS/*EP7\\IiA%Ul^4ShoiL3E\\DPahcCB]eccO3N%D9[DMp&mrb2S9;U-VkJXS/'JW3H!g^C+WchLA>LLC>0L$Lh\"\"<H]([,Q4'_%m.1kV_FhV9fB6S&pmki$^SYg7^8JmLhd:R+trK*&FVDs&\"JqN@,$p`ta;ZMa.^D.<(L)?`=OR9U&mTS65);m%\"PqOP`qha&m2CMm7F7>K0O`;,?>0r'2A1.gLj^^=rrU)GHairb%;p;T7Wm\\^plQQA'B6-0LbVGEr5eEK^d*9N%F33t3U9G\\G)fcadfkX\"1V7Zq9K4VrYV]t#Aktsla)Jm!M67?td$t>=7b8-E*DA\\!+`1+36i/T/8-5_YIECM[cmOn9\"%PfKlQ2E:4>1[^_Yf,@LG-Z=SmQ%I)3J>t``^_\"I55)\"CRkCbde(mekL#4`Vkoh\"Z#uO3/2-GZ#8aUTW7VK%BU1SIt-(\\D-<]@o._[*2aaZ7b_A*Dq7$=O<lDb,:KX>cQ/#1pNWaY[NI@*T^n0HffaO.+RSklIP9M3Z$U'Or8K,,D@M6WH=13)7m)HOM6s@MZ>HB'p*Fb3X;MTSMMNqc#<^[o/a4$o/BF#ne?eSZGGJ;d_nH0WAO1rr@0JJE)I!9`5r@it'?;!4SYZeRB\\k3/C$;V.a^)foIt]/S]eU%Hp(c!JeB:3h)F#r6I#qF!p*.hDaH!PuE)V,`aA%2R&_rPiP6ZL,f0k9H,[BDjhK.(7EFA$(3+-/>WM]C>kBNk_Y<OC6uU>#dn6Z0CZpe!\"kG\\)5d6d[=BVRd2Q[7=f5pk5W)ak_D)WS68c&5FrG3urfR7IH(Qn,*)jda)463S_Bqlg=@0pL9K&u(.ne$k']HR7`lG%!mU`Gp)]jA;UT(W#=Fo>EV%YZRHC7W*(a<epN7P.kV()rGq5?u,1bKb8codP]qN1M7.@,KD!64ZDA>?q,(]nV&Xg&l]/:b`E[]:<9$qh3&4mmY&c.V4i0NJQ&#SJ#mgoJ7bGI:2+*h1Wo2#qo5-R06kU;a7P;[JZ3LVi3[]Y9IcWGr^%,X>JZ=L?C&D$LSj1QmP`dFf\\9(VSd]frBdTC#M<4*6Qm715&N]Nc=\\W\\0*omL<M_&22ZUC*\"cNN,*RbkE-Aot0g2\"p><iV2,GZ!-ab2u7/_(@4iFL4H\"^r41B8N0XK4Fsrfg!%J9%6f=k\"]C:&&6uh$0#[N4;d,FM#L[r`=q&cQ2HMa8;8OeU\\RIPDC!<k\\QQ7Ro#)GQ)O]Ed$SXg_4eV\\gSEGcMn?hD(].4$'2gD4_.FC,gn&#u@R:N<<beroNPe4nI'CKI@eSk,'[H5Xq-*\\N'&D*j>>+h(=W*1n3qLbpb7A>B0nC;mjP_<tg7Js:GnIo*79eJTda\\Xn5SEmG0dl\"(^'3X\\]S[;Jr0mg,#7s%k]WaA-lZf\"IHk]1oIT[A^/IFnE^m2b,Sm)S3$ami8d))LQ9_oc*'H(b/hI0.pHf+!de#O,qoNf)N<6Y71t,%5-l*6B!Q,Ao.Z*>l@<7V#am9BNt63.Ru]MaA:T\\W@)#N*;Vl5n#>a\\]^;Qo\\O@m)8lilfPsqUP?Q0`\"98Ks7Ua)X6I$YE\"i<e!`=%8W:O7h+=>e$Z6]_GK)IX3^+YaDXM%b.WJfPAtq^-uH/:hN0%La\\lO\\PJ0Ll[eRKqah],-8g#O>iU6RN*[_9,!aY7j$DN6&S9%Qku7a^.?9QHEfH9'C#Z6QseNNLYBp[\\6]H)WTi@g;NgWb\\VmZqH#tu(RX!701@kGF%=d6E8GT2t]YD?i=8r8aWdbQ*J&PFLcs8pOnNL`To(49:#E6fq)@Pg>gC<D.rr>eP5[S'Ep]Z*eND8]L4D>QfWq0nbpL*da9_pdL!*0f6KG1F-i;hkL&'[UdG+GlHbO!=#$r.\"KfUb5LMed?/BGj[!RrD7<Pl4qM7+\"Og<i4mK\\=k9j!b`P[hjl(O\"e4ZhcJo4sqPdW'^`'pt5=\\/fTVDb\"Y_`CKi/Wa-?()mF_I,N5RoDe\\0T,p+<h8VhQGiVj_'0X9Jm6]OE4qC@$T$XaUCHQ_lm@1\\btGU<gZ:&F9gDC4ZPR\"@UU&YI,!)f!S^\"rH2AiXq8]caR5W+[$+i-oMP5@/\"GH/+(r&06G&h4B\"e?t^g>lYC`lVs@L@>aE@]N(XQ1Bn\\@bSJj!idr,e69.@[]m9DVf&Gc*R2:4:o:k<74X%MH@@nk/l0OjJ&W_$7XcdlQ2oX;.LU(p3fh*Tso!8f#b&h\"7Dp&Zsrbqf:l\\!kd9u70!Qh07r#I5K:M>XUT0BU6j+8E&&8&>f3YNP.06iR-$r91o(&,<?kE.SU3r:mchm(]0grr=-Pr:p9la4Yr'4qR_o`D92Mpj^,02F$^2!.t2tD0T`?fi$7JN#c^qW#Gt>;aI81qm\"!^LOho#U9`iEdD-n;&'?Db?YO8od2+'F!am%='t[jB5r^J*#^M#^O@<d4WNK!Fr,EB18p+=ArL@81P;o\"!PB9QFVMm>C#t$q7V=-/M_%WV*N<lr169uZ)UXbSU*?ij/U`(.]a]c\"0bioEocZINe2s+fP(:K@Zjpf1Y9Z%FX]gsQ!5M14/R-MGU(C30jo:t7LZMo6$j8T)or94.\\a8RUbd;XloIl]<sHS=RH&*=qVq>*i?q_.,&r]\\JNB[?DL0BPe(50Nc,n:TDD2uFfl>-X(V60t,^a<qR]E=BM[!94TqQBROqUqGlD50<ei/+/&C3/Qrt0=ls\"1OGhg$D;5IqCQrFKCHZcS;&U=ZATDQ@6P%A2+,[UK6'^Xg]?9-mV#\"fLi=/pcqHe,3RVTF1B8!GD`/d^?Y]/s_?D`>RAmrI,+qqe'TdM>b-%t]?Rso=Jnd*PM@heXJ]uA*o*em<`XTQ\"TD),0;?24&k_Y$k(?A_B:mg?YTp+cc&77J:$W3uj$j#g;jN@YFBP\"X[[3,D.a8J,!13+bu(+M\\7H7HJDP'9_#;1JP_rrCpb-=Eku=b#<eJ)$r%s4RGY!<E9'59[_S3`W!QDtt(P?IPp>Tm$G9+t(/$'XL$3)V(J@;H;>mJ[g[7#mFQ2'5tYI7,_q\\60t6)+9)<d5A0nTgOI:?rrCU\\]DGESr%MD`r#lT#nhBP37rSBgJ,Jj:!:V.]O5tc)q$6p\"b7EG/!$M5ijDFGbL]7A4KDtr6KmE[uR\",*+E;KKc^&J)RIa@fp:-Xgei;Q+D!9@*(?GDSmDgrs\\(\\0$Lrr=0;?h,abp^8VhQE*;eFpS&%q$Qe%a?mE:!$Hdk!(\\R9r^))6!9?BE!#0D0r.FkG!0AkKq&M]pOSq]F%eou'+n/k0!Snj=5lUiSO)Ofl5/6n(rrC:X?GGPcrh^e;!*K]sT7I7I!4kU*rrD,%rrD?hoR6pBC]U85O8f4#%[np='CYodqEN'5dJcH0J&kFUr.NA1j9sB771B1rb^SIF*ga'HO0JWaO`/#1!r)Q@=tF%P;EN94_C=&b7ra=AfMr-V^WBJkb<AA_d./Bq.Nq!^(A$t5^+E.S6U+u/3.=@t!<3%-m,gdl0jd-BLaD38p*P1b,mWo)/'>qcq's.BmB9s)(%hA-%o1%8)ZKfCchS0O5t/+aG.u;r&IuajJ8a)3DsU:!-\"!!9@K7f,6\".rp>08G,CdAF]##2<;^+]Zo`,0,n\"9sqhpeh,]<CM<mKpTkq)GFVY+A;8fM&=HT*rc63%BZ72rrDsmg4>m_W\"8GVC!24+:Trs60@<#`p/Tr^PfSkX0?3]1q)SD+FQ)p8Y/[*Z:]CCtQNg:q5C[,ind\"J,TC^_2rrCQcqgTo@cp],t^slDtAg8\"K15Gu5pW,[8#Sbf#h_$mEL?CuK!<C`u[\"'ZXC.agJ5[K?>G#_!C$+=^G!o.-u-5P+p:^'1i'chNa4XS*<VEujZm<\"&t#_a`n34;oT(tsu3mE<J[q/@6hCX8(YiVP/d^/V<cIj0M`i.+>t!,OfMr\\B;CJUZ5%)*WGIDi9*9U;m35OEB'IZENo!2Y+U-9;DET2ZEbBJai-V(qC[>%4N&G'a>Yn2GB:4)&b:qlQA5k-9\"m(9PD;f&cmmq?j22a/tai&+@Q_]&(i1IWMT9>\"l`N'YTVMCU4JI->;[2#Zig_DU\"q90Kn#m`&EO2(3Zpp9Z\"T,K!Hj>=U/D+!JN=p+rr=.)qgW(cnpZNdMqMojq`+9W1Od<Cl1Q<TJuBKkY76W%FCj9V@B\\+.lCi.#CArUFH06:dH=+e_RJ?tLg!$&#YIRJRGH)GZmJqP0.5q0U_?U=?PljnJpjb*1?lEs>HNJ!,-lA\"Eh.m'&@bi/H&/7I&QDP7=JS.4j?URUn\"pe`\\TV/J75,B\"2S,AWqnPZ56SNNhN6<l<SN!_Si3Xegj1I)^=?pT,rcJSpE<7V<XK@NiQ#n`qY658\"4O[Ol&:guh8d0el6!YEd'R%\"3[6+J_c89p1+N<64*7&[MZY@oEf1j>sa8In`c88=@k<GI&:7HP.Z(,iuS\"*<f<QqNL)AW#3@@?q5$06*+SH;rgS$#E+,0R$/nY`A\\-<.GE/=XsKF:nisV;sHEO'!ZI@;.cDMCIeGuQDmC`Ebm1EaojSj$B;?Y2``A:O<an5TmT*j,,.^=J5!HY.?$+j@0m&C\";K\\5+T[Q^?)<5T!a:<.!.-IAGnC9I9l$6`&#NDH1)!n+;)J>cM.h\\N?C=\\;e1'!W+9Gr%`2M3_WPE$P6WO5iZ3W\"3Z%o;;,[>n1nfhO3]<l6-$B&`=2A+n]=:1Z%W!Er'9pJ=2(SHq`$j9p%T`C9R/LTJ\"lqr9fZ_G=^h7!$pEFF0\"O[Vg@ab[JslEQ,G79jk4)jUV;Wpflh(85`bY_@Y+^t\\qb2R([C42so?VdK^*'F:$0Kb7=%'K/35)k[qm3$ZN[.P8RAL\"`?LJ-MjMBP[mCj!\"[EO=TGXHP3#e(Y!76(S\\\\[5[Ym2FeV/.C4<K3\"\\Z>tGq-N-!6Ik0iIR?D-C,GLd0$e*>Z_I\\>q!MAPlMp-,+IPAV]`iG!YmC'#uOMQ_16>g8-F1<Ue&!?f'Kd%;.6(`+9ORk'oHF2!9498T=1URmBY%XO/a5d^_I*obZ\"f;I#p`[Lk<OQ6/puXdt2?CfhH.5anSq(jokIBZg./i^b<\\+W2r3\\F%K>R/:\\]I]_@oalsnBh>\\GgKZJpJu:sK&,\"aMq?:aMb;@D,Nj2'+\"E46!L0J0`#T<T-K6.r=I)\"13e5fE5P(?4\\G@dS5H1J2-&u$BPA->cs.lq_(VUJWp!DDe]O[<IsW0&h.%XYE4;YiDuoYA,m+uJ@;o[)g\\m?O9SufoFR6@%n_?Z;tV`:\"=<mEGQA?%f`gg.X+h'u%X<TP(8q9YK(B^k%llXrjLXsY7N\\pba$s8?%I,fA^Au:+r[^G>?snqI?)1TN+:6Hr[:+#%=Gql(J'<n+\\Cc,FM];r,\"^\"B'nV+q%TihQ@DMesDii.lN#H9C'\"6or!-jfg'&f1b;1aH5=M2Va5rh-AF0He.8Yk@2k-Nd<I!/LV5*il?W%E\"!$:OiW+ZloO'^UPt-[hQKSQiVMd1jR`hM?<$u'$;A!d\"o/(C4nj/FsI5X%(@nsG9IJoWBdHU\"!s!N\"pb]%+f7\"!ajIn)!Ui`e<<`F;IAm2`!KV-0-&!![`2\\=h(X<%H!Nh.$K%63'8:YBM)PJ8fCIu7;Od]=2)&c`2NIa@uWK_sn+9RfBCfZ'!*8=BD&%b91RK<*&7JTIV5/q$MLi>_s^dl.-7#F8s\"RC.5T75Rb#1sJaku1D6TU`8:7M,erim@aL&a\"`R.N/BiL]*6#Z3<>L_L0pgM1\\/!TE)&Gb_;uN\"^XW,r=D1f:aBb`'gSE>V\\N6?S7Do=E#:(1YA7kn,#AUj#i;6T87;jee(KBSWDs,@TFtr=%EJT-!73X&%)hYCUB#n'Bm['$AG8up,]*1>>V?ma>09qS<NebW'OO7aN1:@`Hj5CC+,#Yb!\\43M6rCIo!CpQ;!NfJg_EP>^E%u<\"%XO#:p/jW67\\TVO%Fqd]_FWn[2ap%>*b)eT5Z6taTXG%D+Op$+aJ2>%2Uj'OL^A9EAGAB\"55,$dKXO<LGG14E<Pat)+I]%#!b5e`5nOp1#PA5')?nb]Md5'L8I:qW`^g@YYh.@.1'fcH_I4<5/>SAX@sS8CXfULa$(;%rQ\"r7%;$anO</\\,lOT9JQe8M^1F'g&c63(%d:6]&MWT8TT^_&2X&g1dY2h6ct:riW1'7ekimGS)H#nCG+@mGVQ:*XNs-'`4tQ9r0l>&p;2Jk]Mp&ho(pOqLu/VmbTY/fH-kci_^#>+[&@Xf.DT?lN$MV6g48rr>PkM*le^2A:aE$Aa4ml-W@5g,,A!(?A*kJ>m<\\+p<X;!SKQ_YSg+'G:[2Aregm[i'(12S\"f+&#UY[+1%>:@TqR(2#AI-PF8ulP5eX*ceYemk@%O^EQ.i/^3Z,'M5_EAM'O[gM**U9&<;K9Hp'T%u!7aUG\"p;V#oT0ru.tlo7U^Q\"p)+`9B6io2\"\"&LZQWiF`;03dYp/.L6:p]s,Z6YJ7V**T=H@!\\l\"8@M2A\"K6ckVnZA^WnC3J!_Ycp,VY9&j<M77&fGZjQlr57$fDR?1>Gu';GaSq6tASuR0@mhYJLD\\\"V)`l`p?noW!0Sh7AKsN0FNG_WC9ge6r=.A2OQf9M\"'+0:dDJ<+[f]<\\;R&c!#Ne9'ECG'@\"8u1')E/m,g'4/@LeUH20(+-6Ia?d_$1*B+CSr1V.N&S5g\\[b!.&F':7u\"3YVun\\nj$qT)+?a*2uDYLT=p9i+/B13H6bbH4lNJ6!HA;EC;:/hV\\CONQ:L3i!@Uc:kS.hJH!N\\d$HF0fO=E$YEIunPRg.H\")&c^UGp\"u<#P?ApNZ/1`Z=p]8^gn0Z[!IZ4`%D_f81h&2SO`rVmPGRbrH*!DdL0]$$4@;31]n?LW?hNEC7@L**!Q`m.3\\qqb\\[UqY=Lq>-BFr\\Ke6uN-='L&K574GSjYL0GkE%FQols,K1sfJa2Hs_/@15mIaRe9KBUq\"`!o<j#GqO&5[TFO8d<Ot'jr6$Fq%J>[:0MfJcM<B@d40%eOU/P_>sfU\"NB@)$N`R\"\\J+Rc9VDne'8\".6BMo[\\2TG1QRZ[^kW[JHNCMDah/\"$U'J;?(TWa$IJ#+&6/_\"(S1b#jpPhmRKSBU9T!3e&VrKO)A9H?g-#^nQB%pk_iU0M=\\:GS17Cch;T=,@)C9^tE=!FFtc#<IhkZes^Jt\"=d7OKocEXoM-_SdqP3e\"tFJa3a`g@\"oPY+\"/Vu-(5)beI;XT9!S\\#$JUE]Eq#CGH^WV]LWRi)3J6`Pr*5E:>(+LjB7LpH+J/+i2f0LNGDBtn0]E'%\\Wf\\+u+m>]p!ZA(\"Ck95\\afjB,.4&K!p);8=!H<k<R\"3&8OA5mMf\"_>@Bll:G%0^*n$:#$^*lCeS-0pj?LbZI4Jc2r]A.ljX+mB1iL5cTE&QNK(+pD/T(YKIO5[CSr!a`G^5T8Q\\]#]S!((Wqi-O\"h45RLcL5j7`I/l4*IXpe\\toWj1)$u#^;KEjr'[]7l3<lZ@omJZ`?=d4.rO8[!lK_3uWJ(X:g\\/glCU$3Lc0[g@gTbUkTnSY'uTl50CQEp0a_*Ff\\i!;Ut9#/h^G'<31!75<8Z[inhYGskr<na]1!MaP*#T/8fV*I@V6cLAUmA!j=Oa:pL90akPI13&'_N;TZgZ[LV7B10@$[HKEV[sOdW9(+Z.qke?JcnNqIbLNVT>D9LV=]*KXt0<,GtGGLEVg%\"li8UF>#g+L5Vb3);O]:J^;V<o1es7k/g<gnmDoimi1qUk'*5jIgXqo,\\e&'YflI5kc#+V2!smIb<WFCE/Q2YSYaJuD-2cgM\";iP%b<-CLA\\p'U\\Wb\\,JBgV![ibk3\\`LV_!%FRL$BN'81:G,9ZK;:3i]mGC&;Vul-NdgjU=GA+.CWh7!(ta;e6r>fkg05U9o&Y&&'qN7o(N&VN8N\"+,*C+SdZ>&W9uk%?L/eBGY^jOs_$ek+7&X-/!4`q9,Xotpl$e_FSggENA?coU#D[XqZ2n=d(N'7Z[':t0W\"_s?F%?XEOUqt(8L/-<Cl#kf4YS]e)OJmfQP,6:$Gg,9KG3SPBWn/0J?SYa3i=m8J]@]i==nrQP/j465[Io!op9Z*_BJk@Ma1]OCrN78Msu6uX4r\\)b%SF6P/=hRXF=Aoc>`d`aSilpD!'m'&sfJsXbQrukkSQ74roV8d/jpV7TPTdf+R($rr<W4BtkhSn:m/C)Fr@8\\*HC'qtbXXfg^hj:8\"J&\":1oMi0q^Dc6m3m!\\<71D2M@mm,P,E7',/=\"\"FOCW@T_)\"!#H,rVM%4BpAQK=g!7U5h`RsL&_X[dC?3B<kj.a!#m/*1dM-qe3Z]d]2T2t6kHSqg^&0\"Wf#dE=MY!qKr_%9?j.5TM%Bid;.>7c'k*=GXXX=CH@9U;.XSr9g$F9-Pf*poK7HVq\"Wq0/0rr8WGlgU(3uA;\"7F`f^XNK*o@&'AP7_sU!T%//mqS0+!]:\\m+kZS`6/V],1!%ec2!s]\\]$I6au7,GaW!'mEfLI(V67,4k0Neq^XecdXPnOc,N#hTI%WN(MLTUPNTQIlc.R4&Ks,bs<1)CnMOLr#F<O:8W([\"IOe@6g'H[B:VV!=](&\"TrKSf?_Ni!*?e:Mh(RuiCmsl=<N<Ue/T#m^JYG)\"+:P\"0'[W;W=o;,\"4G[@r4iQjcp.9k%u&PJAF2?`8!.<GK,[g-QhCEQKAt`\\RH^X?I^#[Xg(n-Mj2$tQ%q#mu*X\\iu,hnY#!=k-Yi<.Nu=n^br/U\\.3-sG6pU]f8'4?k/AFhkeP-ljr!CWmR>^4\"X?m6G,tYWq$,HsAeGlEl2'PBL7:]`sRqiSXMOrrA\\)QD;F;>$lqi-\"G)+iIS%6\\-`i?\"fu<A4-`#k^QJ*t6j5>2J/0:Qi5fl=%>*>39Y_hdUC(b!MZMNs6(1oSW#>`si?/Ft;.WH*TX?\\6%\\=!\"QU9mZ2'm%dnJSRF`\"j;&\"M<&b)^M-]]e/aYg:et>#!bXf,A_gj5[h=%Ds77%=,$R'I_l$`!410]#el]0EWcmF!#\\\\Y;B[OsUf;tQPU$N6Rqtn6$6Uas`])0)9nk>,qA=`ZQ*`Im!m]\\IR/lb8njY?7Onf@f;XC),&jZgf`H<F+R<I\\K+B0I@V,@=!\\%aK,LO=mI6jOPMoR[\"Vrr@hh>$Lbe2V'[!QmS]qcmf*!&R\\Q<Ig(m5:ak3,.E[1$[;@J*rc/;XHL_jO!*u+Rhn4K;k%$:UTII(K!\"Wu)O\\H3_JRUmcM.l,hD\"DfWL^`&OUgP,+T`JdC!Nd6/jM3\\O18\"^e=N]'(i8F_#U]D0'&YQPG+;S\\pkVYEh7ZcJXGpC+aN!eQGX@[\"J<gPHAL7d*a[[-<o-'n.M1)(<nd-E5\\>sp4n.oWEiM5SW4'R4XB^YaEkEFhi[!b_uXfLmJQn+/U^1HF?$Zu6UKm<#J2m*OZ$>.>`jZ1$*f(*\\?e!rO5SU^>n%'ab)OA-kq[`-MZ.,+pY?M1X53G6jN:$7/4r@\"=M7.6rDD_GGY'D#g-48Cuo[MH0=ch#s.'[Ad18\\>`iV%Bg-]5S7\"%@WZ-*%eUajO9A?/M,e\\9r.4pT?rrFmYUn'$5V//55Ys%t$Y'>?RJ.+!(_IJ@!r>/3_46<\\@7mfZ@!+DU<_>siVCA/?M<Etc>*=tt(BJ\"/+pJ5j'sMQonpjkkJ<cr4\"[FUAq>s*i)-YIHr^HlMh-fQDr,,H0,/m^hojL1q\"je%3fR/_jDEhYKrIFnJ@R2tfR`)_*]ms.Jom7\\rVd?SGK$j6H%c,oO8LFif!jA?PI`gsmndL!6B][XbLa@fDMe\"^qX01.uJComtKc1R!<!Y)]5t,0*`Rips).\\DnZ2b?\\X*c#iXm\"U5KnNCAOoPh\"i<q?62&na:p=LT\\.u=3*!,<,Q`NT?>gP+pF'QnsXMZS7D$.pH)WgeUIn2DKjFh:b7#d8]nTZm,&!j)_d^Xs1Ee))Vs*V`FrJ%U;66X/dTrrE$9jDRonAH)YUp($\"6K9:-T)c[FOrcl:&!\"'`tX+_>D;V)8-hu<]7JOLtA^st_]0$Fo3$3F*=^'$jL,nEdj!@Lfj$ml*7<haa=,_aDj@0)3q\"a5P?MgDj3MBOC@8-,3MF:;4o*QZ;*Pe*A-1!ptDV3+BFkW2_f\\poAQ'N#V)^Y$DSL@@_T$BFV+N\\cfiVAMo771NQ70E]b^,(ph#^.\\N7fIWV]#?UD]D@H7R3rDAKE)9oC\"ab$)XHE^q!oT@M)m)El,RA`[Ro!Vs=M7l]:Ze>AnoN=NfKMZa;t.<\\fJGpf*&Lmh+<Sqr(,(e+rr@l4\\uf!n72:N<\"`Jb`.eT\\=!;7Xk?r4WAjX65k!1:n4'@.4E2[3sto*)+uA_7TfEoP`.ZL*__?*P/]!\"FbJmD'[;d7[ls:e_T+\"Y)!beHs_234(4[C*478Z4\"k*\"!EX6!MTbLhMhM#!EB3h<PlnBON#+'5?/g/Uo0nYJT#u@Wus,+?t=Yj\"f@q2Pm>ck>Q#t`?onfZm%Y#J`Ba]Z5mR\\p!+i;%XSnJQLW&OHdf0=$TAk9f?b@tb5D^:E:M#I-r@TCGO^)8g`OH_$@HXl$qu6Z7FUJS'j=(1FDDE1X2\"<s<YRl!i#SEfhM@]k)$1+Gh.e\"FM?nH.bkcbfeFb[+3Bg#W$LuU<s!/cHZ\"kmBV@mSeeJ.[a5p]QI'MqAF>@r2$MJ;=Hr.(WGeq=tRD#Q[]W5Hk+gdVuLb#7,=K[>5QP8Z:DV.)//E_g9\"j^lST3Y/UP+FSmlp&;N?'JBo8]@\"8?69pQD1$!acdK-mSLW>)Ls&2_3]a&@Qir,Mu\"N78AuZL.Yb,Q<(DTXXp]#%l4&0nEuumaun;:f(j*!0BMQmdk0Ah_-:X>2@d_=uau8aFD\"j8l4O*`UgiQnI;1IW3KAf)5djme153)MW028:B>Z9TLDcNJ1L6mGAol*V$Nc?!o9PmAtTXa)fdVVeHZpt'Ifd--mUU\"=07'+ZW?#h0Bg.G'_FW^K]FfOVC:h$r)nOX?A/Qd,1*J`YS\\N4!ojl`p_t&.g8m'[$4sK^[0\\\\>/*ardEFY]HKCn^W5PYgiQWF72!K(9NbliAi\"se,FW0t\\Aq(9@d5\">8R:Ea9RMkS!F>H%Yo\"&50SOC-&p5YqC[kq#O9FFY$B*>W1A*Rq$.TE,Q'R$_%YoDfR>7!l)a#](&%^o.V\\@b1TE.gD=D,\"S]eYQJ0ePStF*T4ib,nQ#m=?jq(6GCss;?J_n@rr=3bIooj%Q\",!ebD-l\"d(eKl?kB&s:s_2Aqg(=M$!Yat8-MF&,T%HZ$pRdWcLP'<=<s5\"(('=5Z8*sJi\"GVE/RWp>J%FSff')2-&-LtsgOol7?l$OW!6:>?A,](Yjo'a1/MG4l]Ql!qZ+oCS^YW4=[\\)ol-l$pA!aTFtnm$+*KWo0/<Cc6pM+pFG;+JX3Rk+H*rd0hA+p,UjDOfBOU4a(kjSko?JIB#N_XAUZg]>Z)(c1)4K.HF3S2:6Jd;SD'%3S1O)2=bLhq19N^ot%tW[i`Wp9nB&P\\/IM=95Q_^mY83BQ1e0,4O#\"%Jk\\!dLD'cOelKOIi=t65SPiO@gfo;eFe@k^s`SjVJYt[L>Ukoe+DYDKZ/\"tjLq-4c%?q6HdlbJ6R&LpBDNo3k!YO>V.\"@VHs2Tlmii;MD*9,5#1-e/07CTE5NK8_#Q\\eX-\"6eil^Cp`3tgIT+;di]GVhm\\.4(Ji2nfmg8/#^c296q<%8T@pfBRTc*#(oN#65]N88:^!Y]EX&#aU%s;*`4V2DA9Q,H_YnO:e8WjPeLd\\2Ph?fo#T'Pi[A3I^TL0%HUjO88<EgRB-CZk##LikU@=B!N/ZsK`J=]U6W`c!%;%)qFHb8:q%ZgU<HgT,N6$c%Jh-`e;AL8..S+^!/Lf<Em\"7g%3)?QHG91T32lA#>?0VT+YND4?:4_m&@9G>GFp/_Kq*pS5fM,Y,)]8<+V\\V?\"]l.8d\"D>u@V\\S4:QWu5q%$6sbdJ.(dN=Q+PRJVPN>ePp:ss384Y9[,ckmC]=eC<H($iXI(M_(pEqij.Ms2N(d:<E>-DA?)kkbIkK51@9ch)i[k8=CdX`4&gTutjgW\"n3G?B?%HJ7j92C;?>&\"'&589#J,7,@Enh)T<ISi$)@?9.jTf['^fR&.O\"?+0Z;)NK*KTr4fa0.Cu/10?^IDX2:op/<A=B\\m-`>;:X;F/V],'%uVn:!9/LDniHcdJ$FL9NB?1e<Vo2a!%?:brkjrP8f\"*hd0\")J.ZbuX'nWb*!HmoBqge_Q6Vn\\G&f\"<87,nC*lVT2V4lDt_!]W*h(G(([A$dI1]G6'!(Q\\t.J9cqT.%uqaa%FIi(3DQDI>@Ud$??E&,QNJIBfpo%DOmp1b0f2[!ia11J1*-14b*oHNuKJIJ0<9>9H\\A`XCkoGJd82Mimm8u+KLKuT?,DsQW.+F:p`hPSCZQ;CYN'QPi;WBjqo\\&G#KOA$+0*:T)SfL&mIe%<,Ma.r5h_45!sJAmDV]XV4.R+W&DHMM/KsKZEEM3lr5AQbiH8l#d*GE2HkIl&)gn/bCD(CiYaq2j+A9T_,u$!!DX<.\":#34h[frZ1tpg&;Y\\l9Oh1>I6$:Y7?;?ogR@E_l$FB<Ei;+\"1c!nlqrrBtRJ(ah;^WJ!S_#jF`\"d8NII3@DP!_<>g#jh4t.LT8H@L$H2WalcC,fU#8(B4A*[X*l$0D=P[$i^3[42m(SD*UaS_LR00BY$Q=>Uj\\-&@!WI(_@afhEo9eWdsdpMo4U_hsrV7;QR9Hj6dXuC^jXVotJfgU+8>+[j*!Jr*3-<0O$/S.@u_1;S(`'#m],;Tqhig5tK;ZNM4l=C]Z5uR^0^id(>PcN@K`#+9bAp*n6VTXC/&Sr1=GZ)ufXi4F%Z*Rt5#VJMfch^fWe>R'c(;^d(UR,BA[JDluJ3O91@%JF5iU\"@<i\\_UKHV.(W>OJf#``J.&b-S<<R_$sn_cO?.bZob;oQL1kiFfH\"o'.W7@tO@Aro*VfPi\"t9!J8VR((.<!`u525cE/:9cbe@Y8rIar-aX]=dWcq:>d/d;Q)KH!fr8&Pj0@!\"8k`1f(>?n._\\.kbc,]]9*''sN\"8>=h7?i)(on?^d[fV5bS&2Ckj-6PQ0F')bF2HN&(8iphO7YW?f&(:46C$8X@dq[/D7hiK&Qg)j]1!ge''+]kXtZJd<WVpT]!Q32Z?,=7VMiM[HMQBDU_>?DWU5Rj$\"&e,2mY]CsbFJI7'I>YTX-c<iiZ\\*?O'qS^uVkdRW1^5XOPT]!lM`rS3&6'.0rl7Yt4-d'VrrC,j_64n7/1TK3G$_,FYLnE7p<b%;.4AB2NJB@'MQ>XaiUlc3'ZX#%MQeYOTE#Ue,n9W<+pF*GHD]0l\"%\"(pJ?2XM#qH&Y6Eh/4!h!r%:67m\"0;ooc(R>.1gj;=j3stH_fmiq<!MDZ?b8-6]@=qFe)k@r/\"6`]V\\I')*>oR)O/3oXI\"GDI6Gr<t!TLa<=.8T0$''.k;Lphg&m%V(/5d3/I'EQ2,<\"P?AQ=$n%e':;UklA-!3>@O8fk(0`+c<51G)ucFZg9!P^ja2s$LL5qrrBG8WeKtPWc@:-_=V\"UeFNNGL'd]EUQu6MWPSXL9aVTc6G8AO*YneZa[)Sm!K@OjBlF5S0Rj^+I0;IH5Galr_TGITiK,Jc3'8A#l1qQt<C2^5W(PS4J/Y=cP9s\\AKX.tJ%/91A&XsSC[\\9&*_t$%#`O5%SL^-*VV5U,=MfHqo4G+:1/df[YM,1%dR'd1!*l+id1Al\\_.eGtY5ii\"XT2r^57:dCsq[^ibL4d8-Cc7\\YZ_\\*\\,.(Qrih-LAYMMbM@,fubF1.@,X=K\"U2l=N7*(s-l7r9\\s0TB6OT3Ro4^QVIBnmpi6LSU^O\"(X!96&W@gNFgl-aO^is#Y&r1eChJJC3Y(NK%feU+<_bZ,rVDA/'UM?9E^g\\V>=RMITl\\X%.78PFM.<M@AN+7@pr*BlBTR&9VoK@&=jN*i.P*m)CZK)\"8,HO1^k<G5`>liIL)96.OHT4JKV74!jDj/_RkJfr-1L7ZJX(;P[Q6?]r8c>lk!U'`okJrK%<3>XJ-nh;i8<!\\</n-6PnA85IpR,X0M[)aq):mjKYb\",$to\\6ss6haQ$YUVina3W[TG&W;8G$\"3\\*ZW#Tqe&!.$$iTt)`>p/G?qAK]5(e-AGfcueUZpLY+%\\t3.)]$pTZQHK*oiGKH'_sQ[5I(4gkNkTOjLTjN#K(8XJAY&jd03Lh\\a0=d-u@>U_;VDO$HNZmntpp6qSQZW\",&c'SS>clT\\@4Y#)=!!`Y/M)iC^TaKqR'B401aFE!gCt5^)5uX1,:=%I0<*aO\\K8EGbfAR`J1+q[ksOXO=_>'sb<gH!>Kh5tCZe!+ARQnUiHcTS(Q$W:gt[V1aC*,Q8r=TEH28J2EZ)p-\"7JY$K'>;sQ^LhHYV4%\"JfKMQMiE9F?_d)\"!LR_[)OkZuIK=-P?bs!4A^u\"]bme@,*Hpp-6tB?\"d:tU\\q=;OnG(iddS9e$BKF/(-6/I%cX&;Ka&]'_\\*0EP]l_/JVm(49,RF-E3CVtb.m;S/cPh3JuE/Tj>m;)*m@FcnKKoMg5W!dr.r>F<^0-:+&X0N]RX0:cX<h`OUdVkZu&$i\"negYF$flN+l>ZJZJ>H[,(KQA\"g@_<(2a'OX@q1L>o!`LZ7GEP;SP#3)??dA'`kpK'[c.Hl2u,Cj8scHF@:C@q:P(TDTcgp!F7>\\fG2!FnIa1@HnGG#JQKL_GPtr4P^04Ee1cJ*#NQ89>M]Vr9*M^)'V0(=;MWTO]/@=G._6VD.L<E`3kV#1?`)?:Uod?.&ZmZ_-o@Vam6E.k(4b4+(j'mgJJMp&lfekm&I/+3!4)ObGq\\F^!4../nh#:5r_/<KTTf$A;6cmmcdB5\\\"*pa'b+!ZLa2q`9$Xed.F2f[!9*<0V\"q*RnlO((ZPob<<#N+5X@l)UeU&h#X=u.dc!gJ4&ilft5>8!jP'B>_eL*G:V8\"l\"I_PNL!J3ar\":,/oYZ;=RHr0mWcoLo=N]Fs'9g1'ZVi/q&H_13=fG05r/Zn\")R24T?UCs3#^7-YCM#/G;r0b[hL3=#TsnIA#DQ,H4VQ:gJ<%UWRtbQA5e(-R5??Xq^6q$M`'=4q;Ar!4+uVk[W,r]gbN/KrPcLtW'_PcS!hG;I<&3;k&YV!rM](XfcFGZEApaq2LdfVF\"Y^J:r]':Q`+K&kil_1:rf#X6Uj3gLnfhDU7qXoNgL>(Bt4pTc+dVW`1;4b'7bJ$Z9bT*#'!rr<>[%>sDE!m3dU6io!2Y3l=K!81r:5Q+E4=7=#\"'Z!ko\"S7.fTa3M+8!&#Ba_&s!0T!6oH)0K9pr@T#J9D\"U]&`.LJ>G+jJ3X1hG?`-*(KoX+kc@X>YZYS!fTooBe7Fopo#S%`DQgoR+'H=;#9]oD!:_Ks7n&<LIn0S.'<t'+F:YT5NL\\)BVCGc(/N$gaY$Z?Y6Wr>H0Pt1o)_6YUlkhbcXa<;.^.O.$n<=,Bg-DsD\"?hYP=k,h]1iL_@0J.'*O0BpY6<(H!$(Fr1\\\"thonc&S3d/:^-lL9O8K1m#j7M\\i$Da8U!9rl.Ud0MV?BCZ$WnQ>)Y<-CXV<!.*\"dHiRpXO6=NX\\hQ$J</6+/-FN.2@$?a0LTdRq#is!>6k3q+[Pu5<ft##lj)'i`F08Q49e.Hk%7oBI73&aP`>(\"?a,?oKH3s1IT-E#T74Y:D1999KceCa]:Ou,ZqMr(A;Pr8_=_UPVYKHA>e>MilP?''E;B;&#\"B)NQJ9Q4m_AJd&*eX^<;us`/bJ%E@Djal(a*VQ/]q'm0M;f2_@12c2B9nV<4!eS$Q^G-$JhPS!JBJ9AT/+R/H5_L+T,=:el&#6f'5,Qri-$6&56UD\\.5VG&is3=!G0WXAZuYac@rY1OKiG5N#n#e.#m+m9&AV!2LVc^YkNP9>\\G5^eke&nr*0Cu8Z4-2$ZhH1lG\"OKOI@h1%uT7IG%\"DLK%WM.5I_0q$(hKXo_'9gk^%j4it&I(^q-\\)V$dq.'Uo=H\\Rs(fTf?'X#A'e>-,N+\"0F1W._%?g!:fOHR%%CY6c%*),%a7HD(5bS;EI5?U$O^$ElfRZg;pcJ0oI)1iero4uEC4aHG:8Kq&H3@sC'D&jOkPm9>@njG)%/F7X1/.<G1,<Id=ht6!Ye%r%`-Y6>lnAt,4Um96$IF-0%EU\\S-.1RU=JXr/9,UM66`F6qZ4`@qrA,T?SZN=`-$lG8bOA4\\)A#ZY0qu[?<adGdsQMp=*pE^&5MWm!3j/F]E)P&^`9`^'*iu1!rFe\\l3qZ5#=oBP2Z+*d\"+S:Ce[cbo>823s\\R(ugrrC^VrrC+FrrD,jZZQfZ\"BkZ\"f\"_Vnm\"\"[\\i$AOen`aMkkZ0#e>1LP6E)uX\\_*e?eSRMI@6AT:e(#G5O&NjFB[9IG9V8]_/ea*uM/4-ju7M/TR0FG4p_K%LT.a#gG>.An^hMqk)<^3iBm2:$rH[Yno-(N_)Nj10VX\"+(!)G7/h*ngLQMd>t*(pAR0(9TQ;T/'@F!!!gTZUibB>pF.BlBqln:T)lAKD+4S/-W*L6aKI\\'IcQ$TSAhMm7*u2A'kGnOL7?(dY1#r63(JkR5,-NC(0U4!_TVU!fM@P_#V9&J\\SE(LLs`CGt5CF.Bp\"[rLU-CmoI=(Jq+6rbCV6.*(b\\Q#h#XR-:jl.d?)6hp\"&.1^g3]F#;5aJ5tt)6aC$_mI`n?Yp7`UY^[`1\"B]ChaT$31[;V!o0A_*,i#nRDX4bgpZJ]We]#LCK!q>4/hC9)g!Bl\"jt@dms-1[#b&_Sb-=@')(MZ0JU._FnXUeO+<*`/\"TXZE6IQjg/E27DB\"ljT5`e7)_!<2f:rC^f;;nY0.XF6+H'HF/_.HIg_Ss'Sg'5YK/fd&;T_LVuo`=,6q!Y-Gg.?OhM.'g0iH>XAL+>PN)n$21^!tklP\\QrA)i<%C$BIl$%ZL<!56e#DZV'\"p%o%U0``\\6DB/A9*2K$Ql?-eVf]1r#a$RO19D3Ure+?rhLjA[YdA`ZkJ&1\\T=#Wq[J:bZe[G./.Z6jLq^@e3_P8&'4G&Q$ncS1U\\UA%iaJ2@5f8*D8]W\\TBFalrleKRppACC<(]*O[dJ+GLGE<50!J\"d<9NUX.b='C<r7:[*NEI\\\\?N;>(07d'A0>qJP?p'H5PG$6Q$S.*VuDo/T20&@<CW>*jbYQ[Q)f.7_s!k/=6IAQI*+Y*OE\"O[Jg(18u\\YYYHEND+#]p&<)ge&bF[>C3S#0P]8,(CSR1b#eIQ+kP?DR8'N9[P_3,PpknYbptM==$!:0@=Tr&Y!AK8]fdTe^ocPqEEE*J(W1Ob#(u(?'UDu'!3,rKp>N,)P^sVO>;Z\\t7*8@q[FBgZ@)-qN$9C-U63%L/%p0SC\"S@>QY#0B]V(;4@Ig\\.o-SQrclq8^J6n[C#a5UMb&:_Y&M;!^&K%NPE])WRIaP+9*6HB0\\_@.KPDib$`(Tu6f3'Z+^U1iJg+Bm4.(*u-UqJ7;L)^&NRf[f@p+I`;Yo!h$?$#&QIe,u@N@=iT*9??f/rrBCp5JhMN/$82f5jV_(Zp9$@lP@>%P-;:H9cDKq?r)\"2.VAdA:K'-85cT%e(&Fi(gt)E?.rWL1S<[1#M'('JmG1E:UhK^d<a19DX<Iph92npM.S_l=dKM!c\\$Z9])F>uW%3=0oW$Q;l67\\Rj@#BV`P*3<X(8q/+as9=K6\"H?!jKJW%-nF#&@+<9G,-Y^4NUfEV6Upd:&Db$o++lb>=*RkrSi<::'nWMgG!J]8h:G14<FP25>A`nqf,nF$EP$^.]`cq`)Ditc8oT7dC9&fq8tu(1(**Y+AO+@04/X_S.e'qahE8;NITu%Co+KPr+kj!m(Li,iXou*9IpjWI`n9>q.+#Z$]J2^F[f@*^nSm%Nq#ZtSKss?hcM(RpghF-QV/j>;lsG,`$Fjqt5[V2Oh5DEBF817d]1/D(<e\\+J^EpG:ek*7VqRqEY14k*W1=PKOZtXhpQICoZN#^.IXb%^#>kLoieJ*V<$^t_5!>UGpW`Cu_Tj9Ym*\\I5TDrKS#XffNmr$_]MHdUNVDZ9]u+7)@BTA0W67i6-DPiE@&+nhY`l95d_4&%rmn'R^K4tmU6HR^W$0?J=.S:QQ^@Y<`-'h^_W#;=GQ67AdY2Ltk)ig;.p<!k.'/-/:!7o$im**BW)7-LH&fk@4;%jIaIWg\"$k_aeYB6bl>FWlPq5)g@HJ,*N'n4dbLDojAF//J5U*:d(k[lq/b&Wca2)Md#M`[HIDfpHHkHRr1Am'YaAXrrD^L4+D-t\",()K[^f`\",CFaCV1pHXNa+du[f40O<W<&pYNUMh/^P9F]Er'Er+3N\"lN4EG<ct/]%uKqEI=GACM[XDE5q\".@J0'Nn.3V9kPbpaWd!+d`#A!`hh(SuqrA[Db\\gj\"?_8?3PUjb//pqn#X!q]lL,<7+W3\"Mc;$`!Eo[q,DM+;GX.&rZ+c+AE@NbCRd>p=R\"OgK7iD<I\\F?I#0ku`X<4pl_k3Trr=rXE\"+;ta>-YAK$?<Y\":3p$E<1&ee1FFdBmEL:WPoAH7^UgFa4S5M8!u!rrr@kK:8,`N#eq[Sn)ponpVGnj$G+hlciDW6''UeTqLPJ.IoA3^BO]urofrNnh[_%TKC!#]W5:%EBHQe/4F\\R#$sEH9hk-K.YUiTD\"V=jr>6&e,`>(oIrIRj$0k!\"ZL]_5Cj,3ti^rl:unf0c?P^9%jCFN$0@k/W(dZA5]KE@]GGfs$;5U8>lRDWqs2*Vl(K^D4m5\"21/X8Rs-'WeKG;51+l\"HoiM6A*U`Zh2$''^$_([b'Sb++:[gFVeMLfj-db>WZ$J&=6`J[`#>f@4;tY!3a60%giC5^^IlY.Io4\\HWN%M\\)@u)na91;40c>&J*ct4rrD<fJs[MD't[bK^oBXCHE\\Yn(,2rr@H0`U7Z6C@G)L4%[=Ou!X8HAY>lm,QU,rhp+)a\\O&6pA`>j@6DMZmFV^L9^3S)OP*Nj!?&>_%<RV+BicSr[90JOP'Pf8hNkgdB^(4)8Jke^:+VC]Y:l%iBj;^>C8hg)nlGJ.dQ^5Zind^;,6Irr?NTHtiGtCok?:8?\\hi^FCO0,gR%8&2B0+J.4)HIK26AZ(&-P6>5C$*k2!\"g[qIF>rc78*P*PHbJ2+Jrr>&>CC_Mlm7Yk(0Wm#o=0t&=+;=H#5BtuDTj:n1br',F8Td>3i?6;D7#`n(kZg\"Y!PqJp:]b>.#V0XHB@`-c?c?DL*l):`QoTHtjZt\\R.tU>.;@##YQ,PUM_\\&+m<nIQde$Gh<E`c?X<=tL&2VuHCC]8Z8F\\laS?]h8s5@p1oJO4t[I\"3p?l#6o#]=R3WQ,iX=4aJ(D77-dE!>JW\"p(_]r!@e;DJ(\\\\fd[KkW2?7T#HStTo);tBn;8\\V?+fi:&,t%KF+TbQ>LTtBo#?n_aqcLVS0UtnlZ3>Co'J3f8.YIDpMFH:t\"EN$0jUa-%!6Jm(X6L:8%-GNdcsF1d1Z\"5!JUf0[?&p*)\"Cb0q\"FCSZ7M54@EAqEF.#.s8g6]gR!:+IR^sEN9PktOePQg\\G1-h4b;&\\/q+MCMJpl>n=:@\\:><VtisWoMYk4WK4C#l]To\"kiA<=p\\E[NddOo+QZ38&dLRbIYN;D_r:Uq,C\"\"6Ea5QMaI;,eR,!1=M:De-RK!,8d(dHWe#%ae\"Xj@Nhl&,3rr?UTkb6W/+(bll[,94uNu!>MW^I6AeM%`DhhF*2FtR4Gmlog;:QSYa_`smtSsD?$VR<J&AW8%\\;BSf_ka\"V46\\(l=^_QkLIa?0'7Pt#@Nd\\WIAPObkW,T69L<L%-HNIohIj!=:T-5Xc/ba\"!4+CmenE41)DMu4q`hi\\8e-QlPIS54-qR`%9C?+=S;t=:Lhr347-1k<*6!)!3lJE`^YO(FCpe-9$3^c`>L!,+,Ho#5)T0^i>$IfM=OBf9/&O>))BQ$_i`@i$HZuJ=#-,M2)TN'B>>?EHSlNGG`=Ar$bGtS>,rXaMZ0nK7'_*90\"LBI^u*A+3[aO,Kr-M^5\"$\\8CK#])A<\"^DmJ_P9Q='sLukZC&(o+>^8p)H;5P!Dc6:2u#q<\\)4FsmJH]1=uk6_XqH?YZAu2kb5NRlYMbCFHj0k%DR/;fC@9Epr$@C?[dmBLHr2X/j@/>t*jU;mcT]8(KNn[sf55sKNg2k2#^`kpGB!nh54$YJrr@]P`H6X[6>>&9j%7+M'L5Yb<Z,_*6*=N:60LPu\"b*1oM]Ha0Vk;$Bg\\dGV@AGHi3^,$uW2LUmXobn5X#:4g?,:PZ:d@8Go2PtO?.U8a<V^TRk13$%!:+E[.K9C)'CVq&4q>`]p8TOpX7gf8!2&d6\"()[$NZt6_2g)H>R=\"#BPo@H4XM5%hojYrI6,iKWH?<FWYUNj0G]em.?c\\T(DkoKFmTBH.ne.qKeA)Df?'o\"^./KqL,M\"hW!I%BSI\"c(\\\"Yqcq9\"k1!JA.'e]@t_144:<7C9M[G#7CJ2ra9)@'gmQ>$4O+p!%6;-dLl_dJU#-?\\'Y0XMOb)%;.p_POV<EhV@3/d\"n`-5@_/'P!O.@j#ehLU3t8Ye]1uHVB0RO=!5BAM\\bo4H/2-BHcX0ZVa3Pq.<@A3TScAuB%lC`u2=Gs$oX$2IWOD'b=OCaB7r<QKp(FMla1g!G?9&U!C[h38=mMg`BE^B1=9,YDFQ@Re;l/[N;B#dGG$IkE),7-d<*1EK(`@/@TFK0H.,_lXE=\\@s!5T>N!#F(IYNp(HrrDJ4cfF9Vnf=SBi3oe!#Oa=*V-^*#0kCM?c3OO>7pRYW8lYuIoo9)TbaMpThF=E(YR:C1roE:sEMt-G+#/Gd8+KlLrkP#/_Vl+b^9Kq5l<-niq+r.,lPIj\"Wg%I$fMk$sHt(Umch5'DC\\U]IB:dmd\\hcY'<K`@?Q@;s,?_n(ta]*Zo%FG6l=B$kTBRlak?*uq_GDun/A[nDC?j+%o9r&Fm\"Qb`Ze@:+<K%KZ%r#dDhFb\\C#i:)<P.7a(Dr!h7c2lN`6jKLJ=a07F<Dkc1/emYTWJR(tjLK^lr[cMur<HO@3_*HV.MdiXK4L,+)_BN1ABa^]RG:Ea&\"]kjpWt#\\Srqa[Pkk`5o0e^XQQjr6\"-1-2Fa,g\"LnsfRJ!+!7u!LE(UgIF\\I'H@4ma=1h1+(bljn7;XIN;ik^%JsJU;u8@`(Pg\\\"kWG6&\\Pqm*n41:EqT]7sJ85@f'1uLUa-f9rFbV;:GEIt$Ka[$b_h+s\">UO`lSIWFAGDj6TC5,Lo<W5YKRJ%Nu!,#f8^LSL>2776&B+=k@OB@#\":l7`;()W-2]?l?`)$;9j%EV<J[tX]1\"gI)n/^OX4]ODD:eeEbd\\O+QOAbSDsTGqfYfC1#d]DQ66bP?2p(5?&[5>:bO9r>V;AZ3a2rI[_H3]r>Q\"2k;PG=<7/d!XB7<\"!f1O5dSOWVnLTQu=`cGk83>#lal>#5l20>eUU>\"@LmsJ9$PE#oc2dYUd,#L,B*o!\"'c4iCY*eJJFf2KBr\\@dP6!#)c_#fjJ$gtMO8]q#TI`irr=7Y3]5d0eX@(C4f^:1i!7-HlnuBFLpfQ$;A!Nm!:V0-80Ds'!!*'%5euBpd$-[9,h4q[aK5CApC.qI1$=DkQesuU:O<$@DI=ua9[0Kd?OpI8=77rtrLe]\"l/^!hRrHI$N[KK*RBI7E%_M9gQNL#`AO169gUUY@-Q@X3%oHrRr)LnjQX2`bdd4#KX>*F$=\"5%-U9Mb[d4L*E&,[Sfp4>3.$>Q:9l@lI@oS`cj8tbre%rHLq(bJ4F2LkQ=/g,Po-?EhWr.'9iL1qHj8jGbn]!+,fe5f]X?p@OF\"CRVj]5Ub,\"l_TUrdZ668(6cR4A+d8UM>'hN:l<3`q'_u+??//NVL6pXjEuuPlsDGjA3\\&a:%ILQ\\)6<(H@(E-R#D8OTMVnEL?5glU(]mrrBc%JC7iNMH/6P8dZ[22/aqtT7%R5O@<\\4Zj4Ts9/qce%,\"l'!BR7[-k>);pk$$VC^!Z:('\"s)0EH]MI]\\/FYeIJH%:)Ep+N['1LETiR9Fs&sdg/Cd$\\p;;<i\"PoYb%Cg6)l(8eQ<bAHdN5Zg-\\sH0%k&;im@'X]/pT$+:A>gO6FBn0@D<M(CJ\\k:`SG+D#uZqci3tip(mRlB.N$P%CMKRL\"0bO1&aqKlDV-2(E.E4rIJ8S!9jX;W&Hl)!p[<#KV1/(bL\"4VE[+g?rL,IQ#\\\\>Za(OL:%CQ#97@&@7KdYsUAS=2k4::\":8u-q[iU,TC3ds5?Mi29UOe#W4&d349!D%bNcL>iT<!:Iq&WsP,Y_,XW4cSLjYUc@:(KX`r3V?R+jU5b9_4p4=@%o2FY@T?=-Ybh9,6lluoKs0$r<Ttl;?FFL<6)3PiG4Y@rm0YSgpniJM,6#mYY)\"2>ROe/k4Uoa/C&/471Z;T7QpW:GT8(l*.)ZoiCEEMo.S:4&..T>lk?LgIjb+Ca0P)T.jDQMq]%bh\"XX(tDaX=/ca'<4Zqq[7:UMSY^S]s:`L8b?%FW5\\TEAbR33\\<0eYg%p*!]2S#ElYM%Oc98M?7O=;j[_)E9EpN<(dSFoRL=Kr.t__Vba&h@P#SC[#n@`ll6XsU*6d?<i&(4InX5M6rC(s,CE5E[bsS'qH_8/f0Zu4D>sTN,O$er6*f:%J(\"S))V%g?h%8N-q%uU,e4OFI]9$t'PZ8Ql^iLu=`Rl.@1/lq+3g9RDP6*>e?hR@jO6!;AFRYN\\On\"'8*_$;TDc=-59oIr[d^,[:Ta7!.pc_+2$>jPG#`[@O'JcV:,)7!I-AI%Z!ONZEg44\\%E4\"?Vr]gD_$ZjeLd!tkCZDb\"@J/tCrW\"q(g=:bXf!q\",3\";W7M&^CMVlZ[bbbFuB;)[\"NNr1\"UV@J0`u*g4)mI!$GVV9b$Sp_S]/*B(24W6qS;[JV+S[gRF&@\\jcs($r`1E/GA/KlUns+Y/6Yp/pZFi/d_Ar^\"G]6/oscH7r<4Ud;2j*pN,:IoYcMi;Wes*[0EWcfDR,rVVW$X5To_5,S\",*L:iK+riSiGF2)n?nL.8q,RWXe^Mn)-o>b:_,.ek/Be[(gCSH-J6IO/`)dEtA#mZTBt'V<+;E[m+;MlZ3<c?eO+i*>['d9FU`2\\]!<)otYnjSC_!Y@r/KXol%q*#4Y]::gU3T$5*\"KLrb2mg\"?0V<u96FDLKd0H@HF&d!f+u2$GO3iFnotXfIV9jGd;J+p:f=h4:-i8FH$'ekrF4+3lk<HCC\\A,U;V2^t>KC-*R7nXF'r1j0!3W4D<V^TbGb`Yr!E8*pn<dIR]3579>BHu1JI6)57bNl5;D35j)a@Oq#bSkEj`3OB:tKL>jA,MfLJYU+VEibXc%)T_!GkjAPg)dI,-XfL?`5JR5]:BE!aV*na>2.M@oKGV/8;^tGA:g,I9GM^rr@u_]u[:&8BU*>m.i_ODcE`oN\\#bcDp]khqt,M_;?kZlI;OGV(Z3499Fjt1CVRqp31bsYFFFa1gAX`6Qe7[0q[e.R\\bErjQl>u)P-2B,D,7(^Re$GFHtQ1E2#S9'(n`4IJrI,=:Z+qTQ4)E!':=2EAG'<o!DBO\"lnrJYfrPGsB`bR?(`9!pj<#;S>Yj,blBl-4WTrca\"\"6;-5%-:t:&]O4p:p/Co3F50::fnk+iDVMcrC_)(n^sZpW,X?oArVoQ2;4Va/['qq4D'P<TZpqQhGK5iqXGm>O@gbHl7+hb'pE0=C;(.;[9/55pOW43dt)%^FH_d/3%GA_m<V2P=3)b#A7P]rPKtFMEHPrao;@RBUXQ,fVZNC*XF9e3]?>T,?(6-JT\\Pig.44d0(BiS'A.eEQ?f:(i;ql\"B.t64E\"V\\F@n$X'MaTh87Y2Y2jp`@MU#TOa4!/M/F3&j2FXVt1nAmZs^b('hBFAk6;U>cc(rRGEpduR*ICZ5*<rU9He/sgPgEoAYXG0Z]n+'K5kK$GOI`r;baHc9ZaqVWeA$2*BG(-Hp1+21Uq^`[Dnh4:`&uGs,m(d64`2^/KrrDiuWt$bo&uiP&^;E.ZCc2-A5p/Inr8\\YBoaeDAl<'0HYXKXsK&u+u&>Nfj5ZY[J'afDO=-X16KFR6NOX\"sTg=`F*i=/!qJ*[F;$4#I<#gr4>?3T/UAlkfmEWM\\qDl`\"rN<qg.,+co=PjjbkPe'YPEm[`9piEZ!EHYX!DWBYnkq/f!QJ<pES%8BFa:+WS@Bll6]GQ^+4lk1a1c\"(iW83.h3bOSWHYut!LB2S2J6?a]e_(:.J!>TF^EY@7H?__d>@c/;nOS(Y%U.%AJ=7Vb*5P)?=pXkDEDTSPnfSCLrI?9-jQ5DF&!:7-$pu*R:rcH\"bfC//dC<0kK8V2crr>9h_Pseap)`'Q:<%/I'S6SWq#]@kIJEl<aDIB#WaX]IfF<DlneeftC<je9XoAB5EF6$$XAAeF[^+158\"\"fo#,O05OW:_)%\"1,BHY:>J=]LeDF.ZPEh6f(eY2g[BYF>Z:?0M(sg#p,UOj&>BT;:Is+0WOX:]3nho-aOU$E3FlMDX?.fs6B\"?/.C]ao;@OA/p*@rrDa3H]H9&^Q<1RHe=jWc[<e6F(+Vp:tGXH_Gfah5@Y\"Q(;W]#X8SX6<NX[TE8c-Ff&?M1#R%(>JU_1O?\"FYA*%UAXCS,1Q\"oeR6Q7G=]\\82D2aKP6%+\\&4.2?s?C*Ol>W`3<!@dM=Df!<%gj(-FZ/^5K*I=Yoon<ps4jM9rUN+Msgo*f*r*DN>nJKmcK5EG_^\\.K\"IIc>m%3J>/JsI\"6-Wp2X0Eh]Y?*6u3#e>1Don!*NF>@B%@860T>tP(Nn_1NW#\"j]X/f:U9NP5hO*PENN73q$h:J;4'4OVT<gNjC]pC8>/&O?a5n-5LL%F(%^)F@a`&CX\"!aP7uVh%6!H8,a3k_:L&('iof\\,C4Zb0m$!JB=''aA7+,SJ0p>SqJ'@3)1T98#\\p*?hs$0g,0^V0Fp9k3;*7bbZN?b$hGZQJm$r^4i?dc(3+_JB\"k.t%?sZ%)cRN_6drJ8r2AeZDT=PFjM`KDQb1_uAJ\"=7TBuWCPHfQ?uNo2rNcEiO`r3\"KF$j-:@rqWJ/==e/0JS>AE+HpL&2^4Ls(!ng/Te)QTXdQYO'A+?4W[I)!`:(L!+%7S.k7Q@dTP2b&nf=]%WG7\\W]$F!J#Dp(atHC1n\"Q`YZ@h0CVd_nmPl2G\"JRSKF\"@4=qB8%`SJ4Xh<i/A<iWjXT!fI+A4!]_#*pR.-oXSh[m5N*gCuLf!\"hOacjiOm<o-0!4WP^3f:#En&Rt&M/SlJg6/%fOPHZIX!X:U).rj43cs$biZ3kpq*Eq@eUc;`XRYQHDaj\\Ss5_-Vt!F7gkN(73#6`aZXIS>!ZHO>#t!8&(bR3&9Y)RRq_lk`*_\"c,%4q,'XPT-7gWj2g//fob1k),W#upkQa>3>0[;Af'L5NH`/.INS-*IJ+uUg!ZiVAUQlhlg.M!Lub3YYNlh<kkdU6Gn^2XR)sRP!6e&]g[)EF!OoHQVk;V+>.f:rl\\,(RMLnMTYgt4Ud?-;$6-JgI(dD!P]FKB6;I9&G</_W'Y7&D(E5H_]&/(C80MF.jBRaNEC-G;#!+8JNJ9a8kNNXX0rrAj<PZiI!$$QL&#MVQ-liF]^?0\"Uqcp.hqSk%CF\"3;r1^C0a;F<[8b1Op%RJ492N>DsEQ!Gmp#kT$>\"qd.cEFh,8FAc2kmZ/5K\\Zl4OIf2)UXJHm\"D(9Rq>4bJ9m8V\\kN\\f[_!U6PZXN.\"^\\f@eKY[3b7k.M,flV:4L+T8YUVP(K9;5YKR+KF/B/K[7tRoC#;m[$6Lj5c7$Bq\\L%PI:@rHq8eK6cF(a,d_Cln0tMJ1g$8gU`SjdOgR!&B^EP<9Ma(V\";F(]%;*28Rrl2Z,.!PYY>+2r:\\<V',)_I[(rP/[6aLD*D9+(\\!l8MM,hq<XWk#eCs1q)DjcII*f(@T@2Y'S%$A\"Hn%J)>o=n6nd/rr@PQ7K3AdQ.4jZ;/]01aE@`CE\\(LD*^S-kn0_K]-coIOX8r].50P2alc96eSr\".YeU-ZAU&,NT+01!\"-<H9_2\"STk>VFAq4YQ>o)lqm;?k-B6/=^l.:6;d[3_NJ_E]7])l'OB4VobV1?eB=!N6&&Z50RrZ^L.^s>u\\MYGT-ZfVWTk2P/>s6Jc>]X3sYClF\\qaZLC]_&_\\qN;J(tHS'%][Z-(PSjUer\"gCjf.ZYQ-SH!kP:PR8:$$ZEr]N4\"tj%I=e%Iq=7c4'7XF3Q!+'W1]0geAei)5\"46Wdgbm:GB-+kD]Y8X1pO+&d*h4&rIL<#tH%/#q4;Ma%=fDDkIuG!M\\+Ua^rrB@NrrAii+8A,sQ;drTF0Q(NDl<5n*hVd@j8C8/rrC7W+8h<=a88*kSNVc#\\Q)K(c9()jF/<6+J]n5n&87j7&btF3qS])ef*U_uI,kh:nmgU-fmV&=ac>1;?&u2G09X<YFGtdUHZe<[hq[eaQR_2r&nc_0fJ$e'>Z_8H%[[9Ll`dnnf<ksD/N1mEe?cXF&8]D.p^24W.Rj'#-/YdV]FTtsbW;Or<ErnQBQnl]gSgf8g_T<g:k&EEm)@ts,-D-Rf_=S;)D?mP?AhF9&:qE;q,,6FBA/'0-%@8C;c]qq)?hLZW&4=RUhfu1T(rY4q<Kj\"rr>lBU%]jLU%u2s7nS:V)Ve(.\\0Q.<rkhN<hq?$L!)JO_0:h3($JkJf59Y\"=*;dJV([l&=>BjMI@r(^_1$EV,3>&oBOJ+g,OsOHJZJf21V*uf,#bbKE&Z<i]HNl\\&PI%%Ilj&u;:YB;dq\\jmS-iX1F!mh2/6Oqq#,>Z_Ifgj7/kNk)1-,]`_8RV?$h\\:HGF]pa;dGb./\"hN?!OY=OhN!&^e@K-9,fm[hI$o.g\\A\"Sa5U!DFj^J8,[I1uO9OuSjo!ikrJZEroo#07`=fDbgq=mt!pec,W&87kp*aHZLK4^iqHiJ=ZRB`W=K06Z#pU8rVd0bb-m=^PW]!0kq%H:pF)H2.WlJ:-ng7kF/#356s)Q,W5FFSC9hC$GL,pHBj&rdFYJNpm,VimaZ?nnnmX,l*GVTqT0\"Ke7*_:rD`:on)4`A,??GI[cZ(ellHcqC4U]DV41D\"^Y6gVV6O:/2V(T$ikk4)Ck`(lpC\"8YE7Z+onSLm5G.6KqM\\sl!VBI.dfk?iJQW>RgN(gVZa]X6S,5oQ;qiq<AX7-'@tV=OPhYrs<tE0!qI2O_L#h%h!9@V90C#U\"K7(=fIPf5$QZZYC74TjhfGLomm</K,57n7NQVY[S>bd<dUslFf+bd](Q(m\"-7k`fqJ<jL-,,j%allQTRW#TR8_11jjr'/thX-N6QG3Q68On#p5e#Fm%XK.3pd/,:=)NT\\tolgeb3^+TTqWsm8%ej_#ILtNlL5X,-m=b[^;0jb&.\\CKJe8C\\\"3UH0Z(d%`?T52PW75(am7JoAZ7JZ&fV3t-XL_^C@@&fQZmpKh`>$rZ\\j,g_jHVeC!r&Fb(<QH)_Wk;Ie3Ia@u$$c=Lms^[d%EaY1>s3Hqa\\NA\"KMtlG5lpHINN0+aOdW9%ecgsSX(&SiH%*m>?sE'>_HS):!ViCW#AH3FK<_[`1NYOB1?(,(/`[2K?Ic`f<hWpt_et&eOEmUDL]sBqb6?1pk\"U7'!*IiV#Mqju0DR72[jH][*@(j<2d![/!X2m&nc_+G]37JRBc_2s&\\i5Ml4KpCj)Fs8rr=`XYGH_V\"e%a;fihci+]ep0Va=<sd]&C[\\P+ce)s7JQmG0F\\!hU.C5NuE^!kA+#\"dTrUq&QSY%$^&i0=<bkr19=+l77O6_7RV0M%*d`a`?0[bLdMe9>U=;/1Sg-Mc$A9T=C;\"C0htfIYGohnr[&aDradihEc_9Ia0h^r-Ud!'&9_q7YTquFokh?.sYMR#*tr^?R)SEY83u>K=,2k;o&-86=QBPH$3#A!heJSa3.cMc7@PDh7p8\"rG(=HEqAufL5u7+2<_R@)J.[Rj9qf\\l5YB\\06MXe,*&\\nKW6T%\"qdn1<H\\dZGAt'shu<[1rZBIK\"phk9T9X(;Z\"+;)S;8V61'h/]U?0-c4-1mp<'O&3e,riT7Q'PH<\\5iTC0L!m2Te[S[<r_?\"\"`)&Rr0Wg>S&5IPu6W;6ea&-r?1%6.KK..da^u,YeU\"4%\\$5Tm=Yr0:'TW)<X&+p9(W%fPieL)rW^SS#L?f+E/_jM:/sR/16'hLc%XsmGQlIuKJLhu.'.%e(IpiYgsEa46lK:6fAlru3a!k6P_&<i5-ASQ@d^8sg\\)[1l63HplO_L6op$0Oeiq?2f`\"t?9]$D4?j6I<^8&L7G!OeiFBB>OdK7[mh0BG6p8ut(D,UWB)N!X0#<`ZL1$RHhLX8?I!O'E/OJB[anmpL+eVaGZW_2@W^KWsJTK[Gf<4D6'-/?<Z)S3sn_C@%h&@eH\\L(QPi80J&,Vbm[./I,]d<LERb=+u%m$#enai9..;*W;oTl7cDSkA')_*-`+ff;nIBhUU>=24E)h9.S+S:`iJ@?YfD![ElYH8+bNoa;sq257(.*>a23Gk<4Z;V#!3,!9@&b`s[T(0F3(4H#AP+q@:.c7B($I/:g(7ble<GU_hZ3/iPlEPi$/'`Fg-'I?^Q-!6?la.hk17/3a4Z&s3IN^pl](Au$;[<=5dp&r3Y5%PR;_Z;pUV$Q(=H[f@:,9:uh_dK'%A!+9*.m?PFg:jSfQIKj!Xm\\aiN!2_(HPm(741WXDNFtOSK.I(c33*mqB$+!UEE2]!M7H2DoVJdasVQbD%?U+@;.E7U*6A:Y)`Q.0Ij03fYa9k%)rlRI+J!-8BpZbjWcsO&!CHT7[gF3%fa+rFC3qf3FAZ::IEET2dp)7?d4LoYFm44;#]77(U8uM1[\\$(uEqiOKm=K!7;_sAI%F<CrNl(;BIV:2B>^K##;D=X#<ZYJdD?VpU-i7$*<p*_HuoT;E['tY%D,:Qk_.WI:dKlH&YHqgY^>VZ#=WISBGi$iek#e%!R650N-#NR`>(ZrlB0,fCZ.CK%%()@\"\"KWmqJGYdm=^.acbBI*grj^cJ<9;5Rs#F'&[+7*AuHGXH4hl)m;^NgXCR0Mj)d-MsE^)j\"H_g)W=JH>Ut!_TWa+]W8!(m$C/`VU6+Z__P*Z_`opKQ!DH=&'mS$S&E9$n?6me4Sb3&GUsNm/I%k%.Gsq_LtftMoeCjqS?l[W\\ZVVQsaKu7dQ4$fr._REbnbTK[oL>'&SK9a[[<T$\"131#mkKcQTM,H9?!sne,ge$fWuG$YP&JuD2qal.qWaBZn`U<Y-6n%hS-2t4hd7$0'T.bMJ@\\oG9arOp\\\"u1X/c6](ZBH\\h,tlJTejbIZca6<(%Kqe=9GIsX\\;M_#Z<1AK[5]5Ja`pA)@h=A&[Ts(\"i4\\=fll7d6+!I\\Q&lpW?7+&Np\\l?u\"FB&c\"9a;H))\"u`/o:[C!H=]#?a7^RSnrbIY)oTarr>G!FY5;pW>\\dE2N93h?u;q>!<QR.C',3WDa?+\\4N^,\"#=T;\"1MKYd(Oq];\"s8@to+5k8WD2+mf\\lQp_E8$NA.oan=biicjea@7Q?!Ho6P!Q[=;=n(\"iJ7&LqGIWZ+.U/U=9q7W\"g_qaH`NBWSn'Wq/&IWrr>?9D.qmI\"mnF3\\'bY=c<&S#V\"c$AI\"\"isetiG._$n#[T-i;lX]HeP\\-)UZV*I5;\"!,n`A=!=j#=nnMk*/+[J.dS<&+p:^V#^=c*[#%:@%G/srJdc_'NgD,p'NX=WY#p`\")IXn!Gmq#MiCNUg!]ls3G5.\\%DN2-I_(+R-H<2R;0Q/0YV@hL[M;gPhW?iaL^%1W.k1N_R^;^\\.=QhT(_m>/pH4&Fn,!toYI5F%@#=,p;8T:c\"0;ZX^ea>fVLq;1>.bZpfi[oPW.d*iLu+&ifT\"c.h]pW$^\\0T5LDL;`U3QPS554pmS7U`#$JY(fpr]c\\NJkKuM/rj#6c_7ZiioY9-(lDd\\lbEN!8'8UO;,]$q%`UGWo-]^1@\"6.]FU.T<?E\\Rn-^/mqP>0>Jelu7=@V_<!E=U'M7b72&U])4!1&[`CVdgNYa^;Y+>+j.BGIBF:lUb\"F@3'Y%D`1W-s/a8X1<um1!=-d/O63(*l2)6)$Csc=LH=;4J38&X/0h\"hgSN;$5HgFL<*E9.Mr1XGBY\"V`2*8[RpVdt5t3d[4sB8e\\79@e\"8`I13hY\\/bpg0!\\g@OhX&KV6>$G[3<)H>'dFR;@=+2b*49>\\5!i]/6r.06!\"p;ac>b43O*7`I[S\\VXX&SpEk.&\\*OHgm+KXf)bo8Cs9i%]97+^kE-ZTB[U(K%m:*CI[$]fSaglgpOojG`U^maah't6>D(m.eAK>W+0u&\\&3,I0NCj7BGSPjmL/rDGAXTZa9-i+Q\"L\\E7mU0<K$a\"3m+#C>SgD?@i-rm?J&)3<$hO/o7kC\"WN!lP]fZq&FKd0Y2EY\\.&fNpTV`q8L6(TYW3TP^CpBClXt3`SJen2Oe81@S@=I_kr?5t\\`c!?cMNlX42Si0S7AWl6Bb>m%[p&O&7]Ul9;dZpf_+9j3>T^5DhBA(A)L5k\")ooM@G_i^H,-BQd[5=)D%TJR&Vdj\"b2Ddn(=.M.g17+%kt(@i*o'gcrH4pkU)ZRP\"4_)k^L4\"*@Z5iX3A1<X4ET6UY`V9b7;1[o<G/!3AZ+Fb#+a\"ddMk_?ju:rZTXhMl?e7\\c^oA15c1@%Z4EL`Ip+`GplB>+FUpF@t)7t_IO7)[E2$H&q7'l/qD\"//QP`r/p4;2#\\ui&*^H<I>rb__q>q*Z=\"Dp,SY2''er$*(+^>Ck'gMp;@),u5:5K\\c\\*Cg+5XU*(e9-YG-JFKDfK'r2,nL3R&9q^o9pY>\"6&:bc)#tc[>c,:<K<`IOrS33='>YFekiMbtLUHb^&?K*dJ78:SQ\\8E.6+5#]q?DhUg01mWm6Ps7[]9N?;0:nb^B`J>!kqlklj+Qar$'VKJ:c)O\"a,mIZZEFm9)/Jig4G&-Q,4pa$A'Bb0%<.E-^c6s\\GKGaG6BK5<G?DT:,0)mkr,E+9#/R!l_Hgt%_lS#9d#]19p1)/WY5(l#Kj?AKlqW*keUm/70*X3kN!Iorr?Ut&?lmFR6f88/S<68Dm<sr!&-)-<D)<YD!*Q(Z<DVY$V(c7:EciU$?-+LQ=iC2@rs%U2'<>C(1+poVmJdj.\"Epe*[g`c>IG*jT`5!a>5,j'_B@AJK1/Bk3^>#6F%E$m$TJKY.OkLjR7\\S'N;t1p!;0il$!*u8+b85;*0%a:QMVH/-&gMDZGNUJUOq(V(doV0.h7X-e.4'8?IVF@F`3Bp'G+CF^WC>g69To\"!87@ggX[/=W*\"S:XN4`!XYN$iGL%BSWiH0)a=EN5&!HiP'ER^*KgZ&K/8jihE=qKfgt2UB.(q)GeWfgf!JSL,Y_!8!6j$\\.c'235rMf,R=Cj_b0F!.q\\c<fhL<$Vs'h[UC_Q7`S9Mnm27?-%ZZGm!X2rM5dbe4]EHZ^>sfl!5W_Uepe-:M9qnn<PZ)^C2Y9lSXe]je_,_YLhVF,.Q^9%O\"B\\*SHF[Dpp9O--NEdU--N<3MVpJHRB;\"Df^MbNZbC-u.0goRIAo<O'=U:(Qt>DafiG5dk_$O,t+,E<:8F63Sk%ItTG)&+-.*$Xbnj`9G[C!8es('VYbLBXUhS;l_&=>J_I)!JLo)!aCe5q#D0lJoorP:SHb@;`#o(Js&1LU_aB:4<C_HRXnefe;J[:huNu(.Nd:7nd>\"1!#\\Z$KeY^:.sOCB\"erKYTqH]W!@!lZ0m%(h[R&sV6+6qu#HGFjpfVEAfG_p](]Xh+@3EW`\"Wi=0kZTEfO\\,`:.rZPsU&oibibL$tS]F'A[89c:M.A-[Lf,Nn\"pI2c8/\\c_#-J%.Et?pCQ_A9sVj;qB+KADW+UsEe#;.Ib?2T6`9#3:@-UAID!#I:8^QJjcM1gL4\\,-1$!B!on<jb:=5UjfLb`,teP^d+V,B*P6H4Il(RHf%uRC:@%!k\\?Iq[]2#3=)P7SHtt_n@leE)l\"nPLIZ^GL*nSE+:)IEI.fZaj%-,f=[RUt:Y^[0[^L\\X8$T,`V\\rK5mf<FuRY/[-b7TQ6_5;En=4?63I!Kao+G%CXKB0%HG$g1j&@0&ZYOm0<0$!\\2e1E0VlQ?d:44Vd[,@6#!+T^03A)rB$eo&Hs].X#4\"ZBA_<'[Ge^=572[UteIME^):p877[0XL^I_13\\Yg*/'1=ffk^r.Z<^rrA,n+2IB2]_o3fU'Z-/WACqJolU@+JG0539Raj;%>0uI<gE357G>6S>8fFd&dfXlYQeJA>B8liUMB9&WCSI\"\"_\"1Dp>A$?2,Ug`.:K4jWB^NuI&O-5F>m/hZ#m!$U()u+2oHaaGiBK;e,r!kgd?kL]X3;j3'jJcoJf3G8+=T+(>];#?\"/=H5fg3F^QH3T)ZHS6a7'X0JStCO^9D@2$@^A%!0O1@YY\"94bS?asIuq'=$3`t=0WUEBidQ9SGP`BM)LuOGI%TZEjeP5W(ddO4pfLSS_[D)_l\\>*7Q>U8\\E1Bq=YeKp5p5![\"XpMT[$kel,oQ&#h$klP2Bkni:1dCJ`A;K2M+Bro^#,!E<`jTIUnkf>dKmLZ%BO*3K)q.9=b$t%;iO^=SCkBi(8qF&(Ga3&[Z@`e_I>2M'I-`3^do27AqbmDm.VMKS+<r>r_@7qUc=g]gMP:XkKrQG.U;`\"UBO=*b@@\"#($6)iM5STM0q&!-Nq_\\A)MNYP@H`Cd)TG1Qb5mC/a(\"a.X9+$\"I]=RHBG/0iCJRCFjZCt?:%\\k7,X=.9C\"T6Xi0j=l.B$KQLN8u3L'rb@$e.#p'1'uBNm:\\YkXD4G#`5#6$D.j-L#hWRs703Us=]&aETMe)*^gK>;<75(77GBMB.Kl\\;cpEkQNP?fT2O;TsSL]>o*p'kj89Hjn*^U,jaMSr&h1l7Y;<0Aq?,tVC^.nf1,/1N9ReVkI<Y+GnLS=u=YQKE^e7Hi(9H]M!U(nGj0Gs$$DsT#DRV(J.D0-rC&Rd4=Q<eB3%uCX7^;BVs=HI!8^[)L#ORj>ee,`q:^O1nMFSn-8ia48i+'PKoj9]6eXaapj!kS[F@ek(1[/7g81S3?S(#(RQi5>Qp64qWHnuj6\"l&#3;(/i\\9+OrsfMT/UC;rk0(:/l\\:Y2m,o=_5#EV3iL:))?d=#Z<;X`1FX^pL=Ft!5_mM%)6G/H?dM'-jg>B!Rc_1%cMN+9g`_NTO=Cr!54fe],!J^'F)OA%c.gteikIU$<lro=S\"mknUng.`=h!@'P)_XMAR'N>6:gU@\">5+Ja.$IYR?oM-!PDWD&%'BE7b>T\":[^2-BJdCC^&L(d\"8WL\\/)#sJda5IWbc4))H^#G\\&s\"r0bTA$.c::\\i,4>Y(3Y+[,*m[V%E[**)Sr;1BZJSqG8opHJe;ZeHB:/qEGe41ZGZ_q\\/,U1(#/(oC-DG.\"b[QU<\\CGmj'!SM2[W\"(:TS[B(BOh<i2^X$<gKNM.L*82\\7j,H9Hi+R$H<GcmN[&`ll'G>dJtmd\\j0G6OP=6CH>#eB2.ut>kf*6$>73p)!iHJ,!0hE*9@sG\\q-I#pH9^)S\\\\!m?Wmhpu!^=W=@7N#WoUHD*Anjk_Do8eE@^TjU_A1QT0tVe$5/L0>79T0];sF;^8<<-W4ArAkq_7scKn4-T,.VP,D=UN46WiRa<f>p?+gS'[>]@IT!su<E1D\"TqYbc(UfkE2VRLM_4+m7>b5oWJXC7678!;LkF68\\TQ2GY;3W%?J+lI@J0Pm*!&,0e%>=m8T$hIF<1(?J\\Tm4]\\AY)ERdLZf:G%g$SJg&S\\qG3CDF/HdQNMLeAJ_^3-cTIQj'&'(r^\\iNn9YgQU/Fu11d6VgjXQNpBnb5<Bj@!9n-)BEbs6[/_`LijVdqI8>VLV*n<-%[t-UoNm;OLLuW,DE)i&:g^Qi7:M++kej44lP#X=VY(STF)/YPO(hXJhIiSMRKBg6BF<H>^ie'\"BO'C6BT4IYUssQ`-B-<b>P@4-`1+5qZfXrKX?7>\\Q%%^:]Nl1.G][XlN@;;CQ74:a>N[E+(;hsph*`&T_A[WmB?'c!:BjR3bg3/0Rd[bVQHCk4_9]i\"7i+?r(DE%plt0@m(n&HTDV[Z.qfjh!Y'iq>Z:pBr6>K.\"q/:J+(2d^fihEB@F9C.Yft#Tl&%uI\\U+KsjnSe=]'QVWV*=HQXPXPM:Zs[3\",G6J`;u!R&tC9NaGLZQ.0^`+rrB=T=FXmSopg^h6h#7<q+u5>##S)]Wg7$HN)2H8<R/f1=`bnt'9$.(-rXo9b+3+6!%JdeY96o>L`fY%b#%$5m0+<bJP`#nkV-,l9H[ONS(Kb/a#Y?1=95s$;B#[?KkZ7r>WHs)#V\\ROig:kmE94<s:^[GCLr'u$3X2GGmSi`_8HhK)?ta$NnOh0\\J@@f9TS-=!gsPQj%87M[_;2E'8S/Y;J8!(S[D7_tY#mFNXp4ZTLQ\"DOK(Nf\\;+jDOm6KLZkYr&>%4J-YXKCL[S?:K5(_9*d\"O_YtD<q>K(Z=@P/IMYC[dQu1k>^1+)S>uZ-\"s<9n=5RJQY9NP`<g\\heRHT3F@mN=Ati+'Y``,[e-:eZ*m-6$(C40Va6X2<VZc?'&4PNge<0ZlqjEE0$LfYO%h%W*$BjV8BJ.63&X1Q/g_P?3S1HLELl91,\\-QJBTN/n%5MRsHMl->r\"t#G+q$+(^R0jiGQK1r%eI%Pc\".:^;g\\lsDMs&10QbLZs5ff)Q-J-@RC65jKL[0^u8m8Ne!IgX;!86Xn+^:Ge%(`++fXa(+#_9;6em(9t#$:.Xk_WV9&I#?;!+>$O2@<7apM9X5=)G'AX<s6Z,5ds_rIUrD!fXms)mTSl\\;&k6(CLDGfFHB>l3cq)el!_c.!WN2p\"'<KrknmSlJ\"eTGq/,F<2mY3N93qI:`K^^>7!1C5*&N0X=6jUIW)4F\"pBt?Zieu<CiCQ!V;RRV<\"CY'7gS?k-k_arm*k=4,@r4\"nN^XkZI5'sR>T)K4n.ee.ZNu7!(g$!G_<SimHest&flK&\"^[$b6u!s@'#CC&0-NbVnrl@TK*&_T/bp?p&6VI6k6Y4pBT0?Z?TNcc>*OUB2@]jr4.:c(V0%k(3fl`d*A[=%A5]aZ:_s7al53ks%CcLN2?;DYU=`Q\",cO3;&/b%RDR/F2MKhScH\\V[>V4n-jY=MOK],,d3Oi-Dsb3Z@HeR0m/%4r7r$,<QVkahgUKcX9;$a\"Dgnc0+NjF0?WPbhZ<M`.[8Lc8Z%9<#)dR`!HP>q?VAG&b8*I`6D+J(+hY_X\\/I;qcu'b4OJ^r'b6'qUq8BJ*\\&=33NX!>AVb_NAME3;\"9@U4\"(dQ\"=Q;@/$Ri3[B3i+MYBoNbdFg4[BJJOn1WUP923-G;q$r2lO$$/_O(@-\"\"\\UKC&/D\"9;Ao1/WcIR0UaZU*JKRt__r9aD&]RP*jsi?GRZj15Q6F0\\BmE6I-g?X3$-Hd+]K=Q6Y]j<b(\\(@8/DCCZ9$jJZ[`EbLoaP[$`L#R8u,H>5sbFihU2V\\?o6;1S\\\\df>Zh5gMY=$&;i4ER[CA%%''65^>q$Mj@&6tU)T<-P\"h'3--$=-$i:7fK,$!#BdYLRR<lM;u3#lX/Ya1LBb/Ci7]*Wn.XH\\oJTY1o(7o]Uab,1Il$kSb3@(+^qI\"K-FE&bWZ#EM_^`.);$=[]bJ]6\"A<#t!n\\+TZ\"\\b&$1K>+]b<O2tUH^gqt]:UGYZIPY5^rrB?nr0MH,N'E\\0>_(56%fSa]jWXF004b=\\\\WQr%.Y5)%J7MmkK#,%GIpe`r6I5c(MnbFWPb58i@C6@2rr?CPJ>B@n:ih<^QGY3%Ka]Pe`8=jl#[IGudm7YiiYAUWXDT&7=ME,*YcrBgrHM-!G^j,@W'99R1o^An<N^eIQ14HUWpdk\\\\c=7;0j#HSG>a'$oo6ghcroYQhQ4?ZZ$:36fb592b\"*NQ0K>?EDQM:gp2J(W/n'_NW5(Lq[Qlr\"_*frBJ2A(cZ4T6]dT\";g>Xb+3\\<oaOkk$?.-VgB`YRti?\\g;SZ5q;e@obj!eEVg?6\\\"ME;WaNRaT>902lUOj1NhZEKYm#5LL=45k;65l69q<kk2Nl:b.o]\\sMlHsQ\\>R3s`3^r.ddfde1p8JTO95#gF=H_K`=YDZ/Q+H]8iX>9dr3lh:gVaNa`o?>;ckP0V>rYp:kOj?J.&OlMbp1h`4g#k\"(8p%UeWVt#(_a7.r4]SWZ2U8YH.hC?'I_CTqj1'd/31;rZV]Yrr<[m=8[bsJ*\\TtO2QYJ=P*6sl]VF_5R[l0dJO[VcjlLl5!c,sYS2Ho=6+\"\"'JL?Sm00,[UY#^O@Q9Dq'Xo]QSY!3HYR0+D0)e3B_!u!C9BYr+S/&O@El/9VO;j=\\9-uhp(c27c6C5OZq#k-2dhlBJL]C@LIq#X#n-Fq6Imd2cosKVj9?N/2+$bLj-*1<M(`Kml,^Okr;Lfl,N'n1Kb,n&HD3de&!Chk\\6*%t?O_MqV\\h5jL`ib,KUHtr@U18$b@o01&&54p*)$0$Z6Dqbu^eTIgUkN&5S6/>3%AT^CWG?Cq.WQ>,5d3D&VQ-9m,7?1C:-^G*HJ?[nY`)e&X+UXQIftaQZ(VmCklJOAhZ:>)6?I,DJ6(4\\q#pr<e+*gDd%@NQrr>A/(V[gPO;d($I_gdc.mVju&(1uU]D[fl;B%'<4e,'XOD`F&JSce4&`D$D-eO]cG&9NdAh35`k](0$%YRSn30C\"ta^JSZWWq\"701^(4h:.a@,dmmEpZW0iT)pbJfr7TN1)=53)jp]GHGH&Kq[\\J\\@nQ,A@*;mUarUbK;lCf9+ekoghEY*LOV!T*YJMbB.',^0gKRI8l$mCN\"m>e+,u.QqL?VlC'?Igh6+]f:ePhb3J8U<<Wg)>O4VHam\\1'ffJSFOO1TIR[728^>Go8GB7eR^Z\"nY-gZp+nXNP=;KVSJ]6&UF=Q?$Q0bX&QfhK)'nP%]s*:VeRa&aH%H_naV.drrBq+TVFU]mmP?-f:na4X&scnE8!J&K@PV'e=\\c0CdM,Pi!=\\m?a2U?e\"Hd'-]n+2P#([cNJ]Bn[VBo'Kr$2a!]1Fs'ZKPpKLUS<U#EKQYTPp!_F\"u1nqK#PCofnlb-^Dj2M^Q(Xd<iSRP>.XOcN64g\"%q1nf*flWoWmNb6T`S>83Ku]j)7%*IXkNWp'k(Z[UCPGUI2;O'i^qB$XnO.rgo'#1bgKDY4-VME0+]$DCal\"M5j2_D()[`O6>/6JUoKm$plZJWg$5>`&F1RXi\"&e*c-']R5J&<5h>'pR95Fn^Ja;8d=\\c^W$f[+nUU=Ulklk[82_mr0p$uX1ViFAZuX%*,'kn$V_CeJ0rZkU`n+sL>.emP=;/A%>*o)!C1VM+tq*;OCTTdp^eiQdk;mGNXZ>@\"fB(@9nFjn^LLH!X1r8Z:eX$*;^86:?U,=eUC,PXq,'Hi9Xe\\c##C^178KG)H'WRa,o>i?W4NT0_C@%VUQb8:/qlsd&.28_rlmR`.AIp!#?+US;,qNU:8>,6_LkLbdNqnK`[^sY9d!Ji:WPt,I0Dq<&Yr@9&smqBE16V8qEcX;%9J^j;6J\\X4*D;h;jXK6;:<XWCaf*YVGbVqi\\,t@=9T#.4B9*K8C4?J[h3FVfl.?B4_3-G;c;!Xcl/ppPgTp@=VNp_a=:1a))c>\\KXGKg:.en$X?&fO.)#dNb#)3>_V0rKg>[g;>.h@3X%EQc%0bGkrkP9,>9M-)<f!7<+5m<l;l8%J'rMhM)I04(66HY=^k#\"`n?NFGrrB\"bdjpOKJpMGh,$>]G5d7F<Q5IQbMt5iuXge*@#)Zpa!j94gMuCccYPj,Bn5[c*.;-cW4Dt)4?R!8^+^(f\\C+qUtn:1]3+rgsBH\"7mWQq:LTM?Q<;80Zck-X[71&:R&VVOC]n!C]:2,)AAip0?%?[D&m+(ARn0+Bm->DJKA<35@H&([s4S!l4/H6@e_2%MhmNN*[bJ/Qq-e3hfG-fPYhE_COOd#Wn@M$^FU//_UO\\Z\"oe!&T%Ud7N#bLiJ>IXI>\\\"$!\"]u20l1<Z74]H5?Q4[8M/dW$0FpJJN)9UU=TAm[V6#8TD:g^p-B'maN\"R5/>h`Yh;(>2Ini_d)Pi\"oL+:@<aX;];@os0D6?c7!L[o_4u?Ds/e$C8/=\"LSA%Y1Z?amKmP,n84$9etlr>%-T0TOpXo?2H0\\,McGqPDN;\\1WGb<piVa?8M#QEYXTlh!%]'\\62C\\O7QRV2A9L'Pt?`6qUc)&:SJ//[K@]#]Fb6nEF_4u@%r^B>#WoOA^Kh#7LC;dj(-&?kX4+]Z3%?U.?@q+)nT45k3lIX*IC/q;aA=J?`U\\Op\\`(1%cU5H=qYAt/WBoVOS8VheZVZoAILXesRncPQ[-D4Y:gqhC_VYu#tcmpm%KgQO@7D0`.X^462#P$FIDIQn\"Qn<d)jT)W<@.ja3!3q.YaZQPF)^t*',Ul6]m-%F[DdXN+LB0t4U)\\F$$qC2B$<nZRB@qBW^g++He[LBVK^k@slM<cn@QS*r!\\\\6rlO&pd20PS$P\\:E\"(*Hn7K1h<d_p`STCKJs7-q)[YTXk+a=:%ttnPjT%r%:eTl[C-iMtR3FBjRL0/SKH\\KI`*+SqQ<0I%J.b_E:'ZRK5!_AO\\<BHPG>KZT\"\\hM>5=<!Auq,@B7rJ6+;o,dg,pq(hpth!5qNsQ2ldJKAm9$4W9Q>!)T+/N&gIQ[MFMVFAglh&1\\sOeHm-EdK#4jO@m['#Rd;@dTHML_2)rS\"N=#k$\"q'jjdlMV/P=8R6oUl@l-\"d`#:mAR_&$\"$?uCl'Bp);lcqfHQX9:hdSO3<K^Wj=:mHmABeN*PgBDe\\b],CmI\":&52XJ5XF!VHJC=]Ej,Q%pR/*PiJ_:Q`.k?c^YD56nDAMXND+lfP0%lqsFQ!-%RKqEb,]nPKXc>!*uYrI@DRQ;_t<\\8RJ@q$6&f?4p%CH+oH*AYQY@OJl`;dZ>tIdI%(dZF',nJ-g@@\"J\\cS6AF+Bjj\"BDm.!70iQd[q;#hHI*g?=$V\"KOhMi83)[L\\%d[ss;HQ/?HiEIeDT=eoR6g(+8EV!2W55gDRQ;B0oaUW%^*;H#WRL_`=iD+k\".MI1rLXH1OmcUSnY#)M!P97He$0iI+XnKgUu]6dClli-rS=>XoJ_GOIZ@#4<:/')/$Q,&C1(WZp@i0H$Yc7mp=c>jE_T1q[nr6O\"36`V;2G2$V]'\",^-`^uGgeh:t]YlXr#'Z\\m_V>)P#8clPNB2B*?=MUL[/3Z>2ke'?8^ZL?N/5Xu$;)Gf'BEskp&5lOS(?jiU_;4@4l5AqJd't/fFtG-o0YZRT\";LQ.fJ)ndJIkYJVm1up]'BIZ\"48TkaR@X;.5V=sdTO(gBHN#70.bLp#C__Fa)Ho3`!5O0Df?Nm!*EMZk/7;5I0b$8\"=f%uY$c!%[S%SWD7%_%fG1<!d0A)NG52CX]@1)J!FQVV=L@rTn0K0S\\0*8t1B*Y@7s1#9!UNU99l?d$fbDI'?isB*/S[TQ9*;Tm%aN:O6nGHC$i@:!_H&3n[Hs\\ep,#r%Y1-'$<S6\"JfQ]ildb6!5&R$Yc_@n5uK<0:2<E1FnC$cL%h(HWtMdc)XDZ\"D(nl]_n-:(jf]\"1-`$`'c=-lcB>88k`/HdWl/ip2bmTRIKX19\\r-!E23Y@BDY?KAVqoonXMN&,mn'r(91_ab@,ap\\O\\@O8_?d\"KgN^jSX;g4seg\\.PDL0@<;.DQX<0d!>MsXg=Qb_M`mV&=D+r)Z!RbGQT'Xpr-e*pJ1S8mN'V\\?Yd\\9teds1T>JQR2+_>8^=,j'5...VeZD.@!SXdJ-YtIR)!:3nP1XJdj2p+<QH5-E_5U)U?!MN2;6B]Zg$:\"SFE[jN#=/$d%DKj02rI./>gA&Nlc.3)Y/cPgl6!b[C%nNWV4DaAor]5V%]63?=>GtCl>9A]Q8jf9)9ecVm`:X6,LfLh_./^225u>98F<Ij<*fs`33$l)H5WZZa^p@8h?m'R`#WT=:+Ir45<!ZR(59S05)PdkgH9W852DfNt'L8ojL'<+90WBa6=-pN%!N4O%!/G8=L]LQ+SQula(g>f>FP?`pOH\"\"\"\\jJo]dc4.8!!ibA5N3;5\\#lY5.=P_;[[Nm(0e\\*m$RPO4(N6NSjaZ8)mC1)QTm&0N5`Af1+m=l'\"q+srT?&m.(k7a8MO$RJRci0>I2\\!4>3.kqb(Y#Rd23s&YLm^]*i3%f@4I\"iJ$E(,]Ml-*'>j0#ZW\"^M>uR]lNKd1(9)V_hTAUl:@e[g!FK:&b/l?</'`hhE!!Kg8)IcH,7;Jn4+AUnjlrIh*Z4b>,(%NjcLYj6r(;+1-6fb]1Igq4/F>`:'\"GeWY6stp]@^dfu32bgAZnJhkK%O^r6KsM^ajI0<<.e$N/#JX:\"Zjn?-V=[,^qETfmB-Za0?A@U!YptffEa#E445RDJEYFs,@juO)iCoQlmS:g-sPYb#?Wjdi!T_],#eC;a`]1XVDf7`=[nmA`?9s_T%\"[;AQffO<Oemt'FU\\6:WP9)SI_MS/AJ\"\"\\i^]MlrboE$jfAMD%JUQ$?%?p+1M7M:bq#++UYdLhpa8:ZO;$2J/GtO,!k_H6WLs<;`-h>j0?EpqY\"Yhhb,1IL[6A:Ic;1i04-,@^S>9@I7/aB._PA[IL#)H2,Sd$%jeA%.0(1R7$9/3J16]l^ceC7X+I1#d*!P/PU&M@$O`^=Sgf0Uh>9WpF3^V)KW4oI\\1!';&TN+)&1\\QDC[t;<$6GjR\\E0lH1au@Ap/9b!Gd1YcDWS<S#2ZC'fmR6*6AHl$6l?&rNsI\"6`kL42'j#QB^`i!r?XpnZfJQKI?\\7QDKb*]1^<_1dTjV)W6aHCE;!Kt.?im!\"[lT>mrl`/^(m$5rNDY42IKILmKhAfW3WUWm&VpO+AYn\"Y/rM006]Js_/1au<a9&kQlnV1`dP&+YB!S'*`).+j6uj8N?][)\\:ImLR^Tdr?^/s!'@=GFlQ)8&%?NmhC[@M+6(Bjj:_sAQX==WjRo10AG9<sP;;>Cb*8',bRi:qodZk2;(M5h't'`ca6?t$8B!*kZoBpUkG>V\")!!%0n;HUUtSJriWk-.3Dsd9p:r;5tAHfTE4X!rE?$[OLe-=P>n,JASMi!1GUo74<[q8mp9O!UJ-HOE'oMfl0s7HC##fgNK6JiGH6'ZB&1TY5\\LPbCifE.1R:+XkJD0K)Q$9$T650.CS.(!Xs3a.LCA$CLh/STl:&m]O-Tu_Yp8ZKNoB1f9Ut+IM$m0BP_&jlAq%7V16&Zrr@1P2V2V<+9mI9(5OGp4s=j\\8?#Fc2C/`b5`1Zq]5ljKHMr@kTaD-('GaQJl#8,+UMVY,K(\"2BJGE$S\"*34(^9DN%\"TukmhL`f7<4@I/@hmFoI/'%\\<:VnjXdZs1GLd=2'@M_/U;!:[(8!pTef=b[=K+N^j_(LXYgbmFMB`slU_hK?!^#N!\"(#kU(G,gd!<pQ8g1XlE#A9%K(T\\_X@D\"h'da?@1\\\\uJ66.N_)%**8p&I'm]@kEYi&C;qGffuP9Q9nbAI>p(h:G%*'3=rJ-!jkremmoMLldf#FO`sRH@si$7l]Xi;#?gm/.D-$%A;\")#BBg>M!b6$Q=hUg)$7.`?oLQFaMDc\"VC&I322Y12Xa9kCQ==Pd@a&if\\+ho-sJFl/nJ^?QB(Ik(TqZg#!iH.=49IX=L!Vm4sWW`AK)So9E`+kKoK;68__(drqN^04fqF,IX'+>1cVkOcuMUonXboi\\[H!c2[I-l/.BrlA$-inZ2&qDB-]@^!O^f3[7`f-]QPVIG?rrB2+T7r;Wn,1]@F3n?\"CXJ6aHU=mP`WbDda\"%;X%)Ol*>Y(lp(.O)`!\"B(H?n5e4;qMng@D$nQQ*rke!nWm[F?h@D.r!ZHOL>%N=L\"P%ZiEEH?qQbN>>a[5#l2`Gon_&MCkd3$YLjB$@MO<sL@Q6(d7S1'#/!7eclOK-OnGMK=sTecE-'J02+Hok$HlLQ1l^.X<3_*I..Sg'+n2eIGCT9VQWd8-N<MPV,u[XQ)q]SHnXG?5]W?jPVP@0X=.cr-#DQm,O\\n$J\\H)`_Jm/D_=DCb<!7+1aW'=sk2q=i2[H1Sd'NJ=e[(ll_.f2K+i?blt,4_^ufVkEr7dFi$*Y8bmZ3<f/0sN0*^aPk#C6/o\\$H5;_kMtS*5s8^<!6JM\\IFs^RWh'>!6\\+_/Cf!h3\"6S'//#@bLaO>BtN!2?qCZI6fKhl63V$51Q!sg9WnmP5qgJ!,JV60mQhp4T+!?_Ec+q#$eeKCo_N?eQV/$J29A_l=$%2>R.XpJbUdn9n'=c7P3L^FJ<UoVMkP85&K<.HP#L+hU(<ZSBJiDT[UqjJfY'3\"tX8C@56.I@'780+\\P?j`B?8\\`[Yp&k<pI30T/]23S@J24pkS01'APh?ldq-J*=_Z'TTp&O^8Y,:C:`#cQS<k'S:2;dHsrr@S&bW7-4!2&Kb['T\\o(REfiEN^k!$9BZm`<\"[:`Ca1<+=h:p6Ni8iW1*:N!MY@Y\"Yt]o0MdPq&P'5+C((+I5-Wb+7)uAd`'0Fff_qI7)]>iY$?d0u@f:u4.Bb9k>@Oj$651h?CkOX<O4k!VOB7#8K#48\\Jf'e:r07t0LY20,qKtrJe<V+E9%!do!h<Bt<C<Lt0A=#d'S9<o$F)@#7CTm\\nn]AQ!H*%m_0elS6#S3cY@9cNXM,qh.Uu2WCt=;d$j+4ZD*W>p_'oWi`l4SW8H?Fmkj\"fmV9elZ&t-\\],TQn[>\"-(^\\JO,eqZ7$[Mu]hLg8IWn)@iP[!PL-/%N;BDO@n4Y10`2u7dL2?%P7/sZl[c-<iGYT6Hf4U$n,Tb!*N,.D&gkK_N:9O_.[1iq\\nesIPDlSj,f.AK;jXM6A\\<f*%p9IT;E<P@,9!rZ!+E+2#Wl6(6dt_gMcqMgU>\"k5jFDj^t1JCT#3]A?\\f2!R[h?hr#cpQ)Z>1OEe)+VFmhj$jO<>hJ1Efl(&-\"GO<]tqaB%5D_P\\;<?`?K1U[gq7'bETAQ6?*hrr?/G#Tl-J:o792OK48s?`Y]q7CVf<p7\\U3/66L/,m3KF2HIhLgae\"aV9NM2YZqMmYXZB,(R]n\\[n$`\"rfMPWJ<:W-m7KKjp8*&Tp+d>r!n/hnqB0aNaRk)Og,NZGJS1i'D-^(Y#R7I5_h:<s>:>k`MZ1HrD/[h=!&OnI$@i?GM$9E\"Y<tT_,HnBN@`)*m(UXKf7D<86l5N.k!-k8C(!V`bJ02l$'l9Co7]_ME$)$2`2^0.AQIZ$;)\"6<(ku?Rk[M!AT!B$?E?)8h^I0cVa$V*Y6,1hH<*\"M7]?o/&\"eqP,s=8'IIode*N/\\P+OhC:\\A\"=EIb$&5G;I=puq)^Go9r\"j=5./s8O.TA-t2?rHYrr@iYM\\9@ej8NbZm'q8\"XK4!.U;WJQb=dA\\1`7tkrfg^^<<06^&crF&TR%/#YA3Ikn1=D4(j'Qh)c**aOT^,AQQ+K[kCCF5io*nGaD>`W?:\"2u?`Y=bl;LUEZ,Y^$!@ZS-KidAIncFQQX,[]E\\UNA`r#jZWbW:.&?[G<drlgGi(8_NZO\\MY>/h@+!;e:9t_r5A,_.+2A\\?RV,RaY)BWm[1=.>:O\\p'27'5HGB\\*aZki?B>(V-#4%e/h$l$&6A2jb.%t\\J*LEFr.\"ojrR@gR#I)S'X0Y>>BqZESJnP@!'5]H(=q7(iQL$Fnll'UW;#[k9!#,mhCk+[/F(kV&6s:lo\"IKnWDXE&)`GkVWVM#G3#dRB=Y-;;_IUef[nV@?Vc1-f9IdG8KG?Gm$Y]2uE/S2e._>aLk,gep`YcDXn%T+5%4F9m/AYP=>0Yd^$!8+ij+TMN24R!D4UitIp!j8@uFpdGOM]6+7I$k$b=OGSo4[IB52YPI\"+MAkjP;Q#7@f^5u/ST`7\",S-m@*h_\\)LrTX&9kX$_5IeoT_>fj.nQ]5#aMH^M,[<#T\"tG$MCB)MT-XJf+=PsmliJjarrCOf)CnnZKahAm#eAJ&rkKP4f2r89Np0AHPdIE9qr?`]eY@np(Y.IJZ0i0H*23<S7Ob]Bm>$j%PP'\\QL]58#h%.RM')MUGgDY$#p0EHiDusNA,NB$r[;8Y&KE:Mp&5caKN\"fEkVr7\\^N>$%,YaB>@Nr*a%_?A<+5CkROI=E@[0r&Xm/_.N>KE*I1lhLU^\"dd4'JEquR3)LL>J?RV?e-.EErC)`r<?nHo*iXk\\'AfS\"8+_?!U[(HK:`jIDe1e'f&YlfLX=BBbJ5Abb@4>B<VoU\"$0Kk:;QM@0mh5721M.l>[fHY;9W/e)[WdTY+=23eucE,L\\!dpYN6ij/:0cE=>@]#HA!^0BfM,a=s.G&s'pRbG:ppIF.mLR>MJ^m`22/m8>dOP<Oa;lD'JJB[Q>9[,,mY)nniCe.E!)R,0VU1$0?!t6/g(`fp'bb.-8:Zb0Gm1G,KHp_sd]V54NPn)Ujq'ADQn=D:W.:NJSLS\"K:dJZdUkKP\\%15-8PR/+%K2mG^>#\\/!\\9.pM*M2ZMk^uLXk,Nt>Q\"tsOK'3@GNsuV;0Jo+_[6]d#3pW[YB^t:M_[5,dGm\"'HdTk9Y?nQuan:=ADT@b[JLSku]<ih7U26$M9_UcF`PD&J@fET&$3Z_tM$1WRsVkqf]*4!@Gf4'G@Yb:[h!-CM)p^;V1l;R5/R0m>/OL,8T61P!h\"Lgq$E*G=ea=)L&Y/&q%aE5'HeT?E1;go6#.3^UM!Jn):ncZST?:;=q4Q<T;:`$4<:!T_M+_&F!XGBhlnCdlGWpHJ]0!3qU!BOl`<;?,fD*2t`[P1Ts4qD*e!P9&S/\\3MLYg]sBl7LsY3?P%mi'^P!]#h4ShAHP%!ja>.7(P4,-@=:o!?Y\\)5V&m$C^uoNLZoH:6AF9I6h*\\)Km!dIL]Ye<cftiPKP%qN67i8@S#dT50BEHth'Z7Dk/FLV\"DoAa%E'7KlMqCQ#?X4)Q.R3[3>I)M6N`Q<7*nu88-4hC@`/>$$1Y$Qd*W;u$_bu7ao]2u8DCQB;1pSt)*h12,,6CaLnH:YbCO%u>@Rgf8?r4057+%AJ\\mg#]0;spbqQP%-?b0hHNd&nrS%q\"M's/jXP=_e5dnA1iF\\e`!!YI\\Uj\\iuq8AUc5hOtu6#DtDJ/2H$0_J$Y5sn$VIjXE:_97Cr/6i(A5-.4\\2?*Z\\\"]\\+?J5c+Z$VkkE#ODO'%%FE!)sfV.Z[T\\Y>C)C3k:.O5)ZKeF<W-n9_Tnpa!X96-E%mXS`mS%J#>%2t`pE7>4`kWebGMqSX>lr?G4#Q8B1(*7d_IIAfW3R9!cj]EOu],bV1a/'oVa#>HB+*uU.L0XTLVWm$c%gs$[2V:fn&KU`ouanSK5YF*==IipWUCarr?f'p`Em:;U2<KC1qPf@\\T)?)U]=h0'pB+/N.\\\"&P=T]YdErK^.73#@02o6o&2HmC9Oik\\-.CK);ZcJ!8L56&g.R=C'W\\t\"WA7o\\.AAK:?<(`)U!DL3i9d/B/O..GT\\koX<)5pZu@flE*sMm5arm%'e?hf!PLp)CBQ4'=rX[s5V!\"s5\"L9]\"dp>_YcuamZdqCA&ln/k%qDP=,>d,u\"?hQg?ZROF(9\\iP4>^(\\rr@V#U/]8WNl#>./j$@h$_8\\);$3.@`9[V=0Vs1`^BC]nP8Jl@+U>\"*<s4j1Stn<qRP7Vh:Jib1UIAsOqZ0-[E[DU<qZSq[8]j^sSh=P+VT6(`piZkLCfnQrN)G$gh=N7P=2b0!E+mC0hu07;\\s,O->6F4bH#8H@Xl-Y&O;ALo@,6L8Sdf(SNZ49rJa8;J$TdFXG/OOoQRPbc@=\\j@^I8RK5QM`4#g;c6!koa`@&]OYhSgDRf;o;O2dW^O)@E;Ke4UdSl%@i[&e:of[*Xd\"f-sBq&/?VBfNdf//P/l,/6c6YJH#W!-hK!nUE[r\"HP(=:*[8:k\\1T*mZq?JK<PN;l[90/hJ1N/;;)7>^iWJum^>J^q%[UtF_8g)mfEgo=GW,mtPus6CMtmoe(+or1!f0Z<W0A#r,M'\"aAT^up+<\"pk6H&4_K`T#H@ArTjegd_t8-#A!\"XoL'Q/<EI8*hh;'lb'/E&oEe\\N0n7G.:6$6fh/$6psi^?sI$7&4QQT-=t%kWZW^C3@`)dfC\"XO;7H1fWu)$jYL.+#$:O$C%_$mf_#FDpmN_d5cuae\"-ZR@\\2-ZgH'etEMD?5/79'q-?4Ko<Y\"+GZlVL3Ga>VOuKfGCd\\6^#;;/Tc8WUVM78?g.8U,\\5`+=AW]R$dE(_hIVkJ\"DE@9Ml3mpa,(!cDE<%KAL$KN3,H,#ArNYb>X$$@IQIo@g\"V:jL7Z,u5e[]tL&NnZm1-/JK[Q2W;&L(\\\"6;Q*\\@H0n[\"'R0&>E'g#I&_p]O7(a+94@<LFiKP./8W79t0oFE4%\"UA.V[n4k.I4;S31UW%5jp=HH?I(pmoW$_VA&d\"hW$<!*7d,GN.#Z_8bD+?&H95QG5gZ2npN\\(#`]pAkoB38.d$\"o,H6_>s\\JE'>\"\\=)@>NS;#i`&m%P^?cX&K@o+@mWp=,oMs:$Ai@%PrJ8F.,^l+*Ep&k@B8I>G(bJI]ke9<sO+Y;d0Yuh'&[XQL4e(J']0KTBr\"dIiI+f'(l(^VjZJcQ\"F!D&jJ[4VK7*t(B`\\4Pet!m#nJKVAHMW1gi)J-rejWi]*rg0;NO%CK!igcRWO/(&q?TiM^1ga't;5R48NlnG.k:&kP:8D-H+/88`j5imE/Q+&<Z?cYJNGu=fLp,@XO@ul#/\"6T=u3\"8/IZlhsr(G>$)-:$5!-^K_`JCZP7Uk2TPAO+>$]6-e#<U*GN)B*^nJ-<Aj,;t*JXHnnhU]Wc-\\GgC`,R\"g.&kiuUl*iZ'Y%D,B!.m<M1sBB)g.Hf^,MdRS:fh9N+';lc[gVaCh4,!\"'-L4^+cIo)O8sP*!+;D9X6_^'(JbY/<fYN<-;dM]6j:KrHH)jcill)Prr?_'<'Mgpn@cN0UJCe7E?7Gu-lAZ>g-?LH^K?255?EMM/POfsOeG);CDC]%@J2+PnrPI8TaCr7K%=I:P.dO`FZu)^RY!#N%O;%1nPRk()e8(75,t6u(f&][9QAS\\=#S;^M-Lu][jh1hBb[79`B)+PZX#a[`gcI;Y``^$S*^\"tC;BnZJ1;H[1M)8;'hAN36)m2EZr:T_F%qoPcBPc1.TV1PJ2NOtVq:u+K>9)>0,'2KFTA#Ka)X5AK_?Esl+8_0Wgt_T\"]Yc:nKOgXq:G[]UR\"=\":qB\\s%A(;;APr)#:-l[P:S=CH&1'fhX9/G3ZoQfn!^L;-;$70Y)LE)`)B^T&TFn$?m8aBV#VA;IE5jD0;D\\U4hh7pJ[H%N9!?\"PfW<7*:XkbIr$e2s;$f3DQ_$P(rdBo\",\\eM9.lDOe\\0SD,U5qLcCk+ui3ra*YF!$UQalV,In6_Y#T92-GR,$*Z[]irb,PXH3c^_nW7n?CFRY/1@b8\"Ph$k6uOG2RYk$D55]m(27hp-hY&U!YUiWB^?C+*t;U&MKn>=-.o*Y<uHiR0uL?V:pMdK<a[0QBhg/k$hCLdb]?d_D.p3NZJ2Atd8;qL92GmB>,:(\\dHF(FeW7Qk@=S.UW.T9:L+TbbXW]mC](RSmX0a0p%?EphJ:Ii(PW838#_tdIoS?9(P(Rgp3a\\[2!lDN)DH(WP'il5PDX@t7iV<r_!.5.dAmk^E7<FHt\"pKFQ+g^qklNM2f3+rr\\N<HNjD4ml.!1?+A%DrZ(8V!RL9%X[i\\F#9t3HHEZ4tg\"H25i7H!,JuA$QKOj?D(K\"A84A`>.>sdP9d*A:lODA^6AoP+0*Ztne>E'\"X2l8/oM+e_M=\\K7=j4/Js%T^;@\"b95Rlp\"\\1tc'!%(GiDa$\\lTR^6tC]e#k<P3r]C@1YT\"'&DKec:]IUh7OpJJ3X%+cjGjmD(=i*gd'\\!UpmK3fkIU9EcV6'ECJS$&qCni:+=Nohg-W,(UAPN/o[P8Br/R=qRPYSKM1&%iYe.Cdf\"P!9af<2DlnDklsXT^PQrACC/XVg0`sk&;lM1'#=T^G!XIG$b$M`WkbYN$6g]+Ws.<E4-0RF5=Q18S1\\5=[J_Os1qcVgla\"hT0I*q.SO8*]k_LfE%_#[g:(8Q^\"orNE)/pSb\"tG^^\"_S0L^o:M$[V.82I]$]a:Z)gQ[GU2P'E8&4Goggta,m\\jr^#*e<Sn*t-nX\\8g-\\$o:afLG=^41rkX)6lDM`lI9&s%W\"ck$%<5gOk%lOP%J_*5]!N'P[6j+lF<l0CjTKri%87TVD/I4('lp<:iOR(o3#`jZi:kuemMBi4F(!:k-m])7P2[,ig(ZHA@mOuX\"hit5U$6\"@*?k#ERa;>fgeO]-:9OS,BZit^Z.dj=X>8W7bj8^X2@c#lW*#FAQZo(SZ!&9M13J57$k)lQfJ4&FmatAlc31I=ob+0DgedEF3P2$Kmb<Z[SBU^X,HSnM5_upkF<NI;SW:hfWlj=M.T8NtahW8??!IYnR<A\"7kWG6P-%3:3j6tEQ@J8C@?3\"^*@@@\"-,$[P.a!XWZ^JT(X4_!,E\"b)Ymp(<^.+![J--M5X,(WN)Vd4]gtXU5tYnYk/0L6]r&<ZIoufOqg&NV*YhiVn/?4V3pr)<YNn]K@Inr70'l1qK0LU0mNI<'$:Y*$\"j!Z,ZVttqSqY#i>\\m0'D>r#4mGN=Z`_+Ui\"bT_Y?XgVGSPRfPD/,*QV7hAV2)A&erVAhD3j>$T?S,W#.&\"GqMZJhA?33^6FftE$mi<1\"T9\"qe,_O>BjfBgOaDip_?sK^n!NKQC:u)8NR\\;9K[Ns'Z,fh9T^8m@6<jdO#`/?S8qu*#4>%4C;A'\"*9eD_7nCD_YZj)L3@>[iRgB\"5UBE7*LA@e>9!=!rZ\\1oG7@3B7l88Dm/]pic<PEqSt'O*X!j:S$q!b%rO_;u$dfuF@<XEOUDOB4IKnV)!)6BD2Y1I73P\"jk!#^&)A+\\9L-NAT)C7/gshO?lIs+UAU\\T!PV'0?k0KX[Y,,Kg4>'Ia.rhFZ==W$!'gd$!t;qt=s/poBJ]lA\"IdNAggFe!TOkN=&/u+QfF1e`#Z<D)$4>W&@47BFeW'cX2?@A'Pbpki+9A/(B-<u:;8FCuqPcZORpP@Z!/C[QcSSFR+,*F3e%UJ9Yu*NgAPmr9e53r#WkkriL\"%%A)k^SB+?XcG!7:i[-)eV)d8bL^Kok$IZj2g>/c\\,:N1^779`r9@lMuQ;L^Ir:._UIb,E&RPN?Fl'6,X+bC*eVN[*o@Y77,K2Pj&Y[7\"^m;,o9Ucksi)tj%u^m&Z4ot+F4Y.#)c6d\"m?,8HVbKB'CCl[PWf-Y$B!iRB%NWtU;Zkc(8_$26J+bjhY.%U(#]c/%O3t*5[(dOl2V6W3p@3>91RO8!4-8Y(0LDWCafh*f]`JS,LA:Z<(BOjPBVp#YX0\\%D=qb!&uaV5GI3-U&2;lad..1:QL%j)[37qh^gR?I!.AZd<A5$q]!5gW1!O+[31fM+:Q$TNd:$YopSDY16H&dt*s`9LQ5VGl,iP!h<q&@W+<-MDj[,;$8,)(\"2b\"P1=Gt\\sURt#\\@RGk$qT&aF$V/\\I:o>P*)O^_d5lt*tk6hg9Am)\\iirM\"EkY)-8KsNZHZRd;n-nQk!oT02/#uDYD&tU8XKRaef'@\\:XOnTD!K-Oet#SCe;+cY)S\\sDBQl&?I0T^1m`@;%LFKG=\\oX/-pqP&1V#i%>4b,7jk%C*9kb22sp]G))mpU8K]T%1Y$'WG*=?dM`61lOYP<jWGfs5.tQ>/;HNB/t9YLcTh`1+:,f`Dh];eFPd-#QtrnHCC7YsK1l,-*\"E/5:SYhY\"!T<3o6ll'!:USu#LPNLM`>=SA:r6Z]-%BRI^'j#.f4!'pk5Z#;0p_GmX\\<E'ijX,9-P3m!pQAPc6=l9(D<T^!3\\u)c\\N+/6ff,(:!>BWfR^BV[S$n\"kj2na%-H5V+JM?)l`LImL20-i#'B!*#a>BM8-J,_S\"tR\\d*TI*Jh\"$`\\-Va4[0=C7_A;YE1[p&O0HdUHO@%oN6H%!ZZ[P4XHUag1cj%gL3%Y5%=:mR3,L*FmFVgCF5[%BqWZXm].+JkN%1WOC8lPfGa9/FQQc9rWlTg_S#>o*8Mh_<5EWh$WBfs7W,/)V]rrCGH;/@3Nb!B3'$<ruU2)g',\",N3f[W6m/f`GJ>5bYui)'JZJB#Aj:V$thJ&Y?^`1d\"WF'OL*f(^1LKFHEjS\"r'!9)5Xq0!7?=O/bT)E!uB)W'u>Gs!sR9FTgjG?6K4tf0X#BE4(,6]^;V8/=a5LhHF4t%:gOk^QnM[tL)0t*Dh)l(J:$r(@`V_RNGPDq.i3=.l'19H9Z`GW@Ho<2:dJ`ghlnB=83a<b>,Z8C%J*)`U&j=E#>tS170]2H7j!XK`3P$3\"&KqS^21\"dn_pmk/jbPGabkd&,,*2<G#PdM1_-\\,>Z`S)&_Ck/@:7&>=F<Ou<j3>NM^QKJ5ZrO<CqA\\gfBb^u7;0IJWi\\#ZjeW,?e-Q*qPhUcjV4A.&YcrGlRJ*n(8',jRW<H4XY0E192uE]pJ<*L9XT/K#p-E\\?B0a%9!GN8ZljsMUdF.^g;UN4PCeEY5!0mWM#_R0U$W^+3neD<35bro2.a2!cJ,mhb72@K/bFC,8Kh<,B*foD_6Ec@_YR?.rPTg)ZC!)[]Hu?k'aK6?h-3tKiLmN1?=i+>BEnsKi&/@;Oq8A&*UIg\"?l\"r?r>6WBnA)_7Sa=g)_!%`YlLI,60K$Soj'`S0SnZIS?!T+SF%Zl5I&A'0;,tD=l9A[m;gn:&3.Rj<1Qb[VKoC+dJ8-?`#QGEYqqV[K?ZsU1*ET-0K6ld/:>e/iG-pS_rFki\\m\"]3+0gRWq2b1K*k\"3hD41jWR>21W)D$gpmaN*ok_@%uEekQ#LN'4?7691-u+k9niHA/<]g_5^(q'a#K[)hsY\\f<A+/`9fnQSYBf<X^+9G$hpI'BY_eoKbjp\";6)5R(1g\\a8.b/?X\"==>S\"tAG!hHg/e-B=mC9Yl[b3L3J8G4>@W1<uW6Pq'm!$`u^fL-%IBLk1&<N6WnW^W<W\"%B$-%al41!<KbKD,pZO5c!rNFFTTb,bVkPW\"_cT'ls?ioIek\\0Q/\"*V%?bg(P#JX6&+,,K?41t?9(@sJ?\"m=VEr&*`E+0]='nI%!&72jCG8uXWph/]8/^u^A8*QCTM86Lcm,4dU/2nm)JSb&!.u%8HltH@Ldn=?A8OZONL.lu@>D\\XM\\ldAorJfu78V>;mR[cu%=\"O]&o<(:=RlM[\\f[uW9>qqC#cS.s3^>_V\"W7cZLoj*2O:cNG0E+?TJQ!5Jb&uuBL[MqgON6t5:h:%UA-B(?%^uFb`G\\ERe(S,-7j.l[J1'D'aUs:oW&1\\:\"9P*[[)$k!$$.OZClm[WHk-hn^p=jP5ZKck`o%dMSf4I:<J73ITe8bL\"tV[L^XQQ9.%*WA$Vgmk)p0HDb_90SKXtXg\"t<JD=;9']qH/):+m^.fA3jDm($ib<@6CLj-(nP4aJPn^EGtqBJ?XtIIu+6Z5M4IKXc3u]_@&]gJlITM&HQkQi<Yhs,$)BHn:2F-!6%:MKb=qs$6Lge!I#N=ecP9:\"Y]4*UGaK2J:R3OPmVh[E_<3lJ>3)F?_7?!2HB*#5VnT\"#lk',@k<.GkV5ds]`<;M`PS[X$3Gn;SVBJ^C*c;]p^=V#fg%&a132KMi'GBjg2N_^9O&(/%,Ed:=s9cEQebi&A>&1+!#r/Cg;!cZ`HIM#!3?0LK7L25[;*f_f%Gl^rrCXUO9%<IoEt`qrr?R4A'VpV8O4/UMh)DQ3C=)^TF<ZN/R8-d:gcW52Z\\jK;8'a]Vm=Z?E89h3!rTsfYk7qqjfi74,PD>Mnp5j`;)#RfTY``u7N6*C%B_r$[NCV@<Y=m)#BpGW!doi\"FH+F&G&j<0P\"i5KM#j98JF1O<[(TiW@^sngEQXO!`#K(MVhb[YW+bZS2>gDUAh!Pmdo?(X#:(]-L\"q<ma17:(+gtST=b/u8;1oJl/8_e^@eT:5?%Vqi3[>*C$\\eq>(*0#um8I)g0FAoqLu>5eS9$!Q*uMi!A_,3E&3n5k\\pnCcA#`(YLcO)c@4O;t3)Uc#[($GoC:bXoUW)\\1?EgA.5\\pc0moaRk<2.eBAC_]d!(GXFG6J&m9HB7c3YA`\\'P&\\jarslTko.LmI\\7kNT#!\\/c9nIk5M:tFppM755pT8,%Q/eG%D'KN+MQAF]-=j::a9qPlpqQGMQ(PH(njSkYcfLd?n?l^;nts&4B.P]K8\"=t^Lkuo+LeY<)3?Z;&u][J0GAI*)2!X\\l(k[<I[\\)WZHFCWUXFCT#c=Va6p_#6%?s/DC[;04?th6M\"<ts0)M&J_[=HO&Z#<#Q5`,_g@#`!ai=e^`ONuc`JA3Do3!1`hL*;-N+%p0GLnl3GWp\"tCGKU4n<\"1L2i<$]_$j*Ju\"VR;trr<<`J@06E!0kPK+>'dH=EsiGfVR#;9@sfX8+?Qhi$HED$$+7)('>>RNki0@T`@D\\\"m@3LdVW[6@KLob7Nhd:O;<2@M<$1cL5'Ll&2Z*D:i2+%[\"J5Q%TMkb8U82>jFc@D.N:VrY`NLL!\"],OUC\\]^!p.iA1VH;u-O34+8mq5t2'T\"Tgku2:R-KKZqUSrBL)qE<1[\"?-MbOTZ!,Ok\\^+BIPZ#@<!gLg't0F%VDUFiuV.#8<5(#6!K+pso.PUdG-5R4TNbS=,,2P;1IG=890.%<XFJdM[VU/9ph^(:COB%@au'd&q1!?;hjC]Rs&aVFs):r'N7\"\\<*$$YI<CpQf/jDAR%@\\/7;%F@,M%d:!D&)Qd]ZKn?=\\%a8Jg>Codb?tpk'\\o`Y!g!G?>Q4Tjs_Zg.@@$fffm9\"'H3tVtGlU+(%V\\Qei^`&dfjMBmi$#:Y42ELLB#c]A`&NWsX;+6=L[N%os&UH3'#)Vfl8s1\\@R#pjelqek)$n-/s$cLtc#W,Fa1h(cqppq#%*ud&P-Y\\W:,RCM<G'$h1&Kl[]!*;.]b!6$)U9!sk,b%l<q#PZTNB%#Mdk93Z>_FpFJ6+2.L++QhpBlER:SDq;0jMsU^]+;FMXkPYHV6];#0WacJ/AJoYS\\i%-&*ZSNfF3r']?5__hKBK`*@(S\\f_/%U^9T0g*62M0QNU(7MHjId)7%>TV14kK'nen`'=BUHUnk4CSX>5g0b-&2FW9u%%*9'_Z;ZKIHcZ6Q,L$]*D__%<,#^kP!OaY+(23ZVB?4\"N.*QHa]s,tIY<#H@`\"3K80ONE(\"?7sX4S6l*UZ4WW[jZc!5:>5q$Aro(^88gTT`7B'_iCl*A<uc\"I'MjJ-:Dr:kC2);5OPWlX^*_`P2ZdlN5JP$<UsjdK8$`go)iA(b7u[<6YW/KOTtn\":V+l=BZgV1J2Bd\"oeQ6(CqN?(DR!q7G6]bPlC`Jc'iWRU_sNFi1l1_dA-n4.M7P7=P7]o!1u:qX[P5CL:*rpX2kQ]M6s6i21iLu\"9P$++=U<C%I--15p23k''U25%M=PNJ71,=oaoNe6^4<S#jE:=5SWpeRrFH67VkN'&>e$\\gcu,]?pM\"!#e!@\"Xgf?\"(q;D)/Ht@-)2;'/rr@)4e_OH3eq>YET3hUc6_\\!-%AK($:]dn9aQ*=8'RCK/\"Q@_fJO5Zk0<#0+>'I(L#%Z+$O^K&'e4;+p\"Tb[,T2S!p73GpP?)']&MBO/d_oHd)\"[YhXJb*@$iWHuJOd<!,h,>!Z*@=#P[CGjeeZ`\\j9Jn]].!H'Annrk=K+7uSI=e&GPJi!LM_*o($W`BVOR)tEYJLJRVlLqb;JgYF#>otURX>X_5Tu'T[VbLR\\/h`prr@n'`cW8Q$S+9t5Ta?fEu>TsOSr15McUr<+F'\"UWa-bb]+5k8^`X1E=&kcd%DlDFOqA43pdm!F_ZU<0hlQe[!D3Mu88Dm`e-1tunnj&1lrYgIX8k^tKbmu`rr?>\\6A&Kn+=5^?E!QfDXsaS)3DaC?rrBQo7:to<Cg]T3`<V>'%M'0a>mK^)BR^3%'JA?FY\\V.*!'jpior:\"t\"8%F9&3c<''^:R^/:4&.gt19@o3HbWg'!I:eLVj8l3<)[J4#/i#4*J;JjN^n#n-0AU7*7%)rXOZEuRFo$rh3u5lbp;DO>5FrG3F*K!seX=pGQflH93t2dBrpn0Ktd'<;dd>nIi$n?>.h_r-?H4P<+3KrAg<+b&XVFoX^\\\\?:YkhCKi7:]m5S1u5D,&b/Op$N`$eWnYL#7IX]hL'q/kp\\t4`r=g:+?Ri:;-kqC6MGqL7fLK_+76>+>A.(W7/HE.cL7e[TKbk#N1`]CJZCM.FCgOL\"#!`!5TAf<n*!VAq*86\"95V(40p.,BAa[\\_J[<27N%$=d*Jl%kLpots?oH=GHPX-6\"HOMdL*Ye\\Ff-\\u_W5:k:ZU(LO!$-3R5_WWFn1tkRLE%'&'uSPrC*4Xm.;VQVciWKo0E>=akCW6n*t3^.M)^B[K7.GT4<hMko-+'NpTUTIRTi,m:I\\QHPU!BW(e1L*nAt!)=9ELPV*069W3(B'TV:ic35F3si'Ahq0UAF8[`#:JZXDbj;M(Y^.RZME0rd=;!\\R=T_jT4aiRlN3I!X^?QLopd'KsSfJ9m1l&9;50e(CBF5UGH/Ng:OgWFunCLf-*+dO5]7G_\"]S.+ocS$A5:2%KpPU,#r+6klXq9ZrfR0,+uUmL]](`?8Mos'Qiji$!59%jFS-!PQoLP+=\\;0!7307j?`KJL,::_Ld@VUJIaURn:]N<:-=),^9:nK?L8HZ@%!)XU$R@a/cHO$*gCHN!HE#HdpTHZKT=\\4YV?g]Kl!(4^8/XPda<f(>:M&T!WN/R!^7_BKGYJj]\"_W/C7?c?qd1BuEU&HW(83uj:]trM2hBqi5*?q[n^1_S0J>F3$@iBE2BDHj>P</'mBY?ma5fZX(JXc1g+M@c)Q3eX<l%jlm5C#o+(/E28+XR4@eemtYa<jYNfD*?a(R^1h1f[I2,Fp;b#fb<7sq^ba=NNjLS4g?',:QL]:Gul'pL6L*!?D+Hk;Pc<DHh-0aQk[C*Q@tg=p%.FB%d-\\s7bOYcOduM6'M$at)6H!0MTSGlSqi=F]_t_+b+VkmK;k&&o:pIQ:*;)O;+/6)DqI[?.BlIC!#sQZ!ll%II`-MTm[8:,h)HLkchJ^[3L-;YI)H4Qa$`Tt\\+H+jQPa-+24pU8;=/D6*\"EhQ4@4'[!Su8>WHY^8M&g#_CCBoq\".3IMJ/NB`4e7P5)Q+U'L$M6N2u[aEXEkMpSg>Hkt+,i=,G2d:U<%;Q-jPJ0XSLG:>d].]HsX\"8%5\\&J\";mK)YfR)@m)-j8`_j?)/;JmK;-^UPR9PS>d(\"J?;d//<C$0H[UGQ_R4'mjn2\\GIo8CgIZ[uoMA'9A:],kb'hne%8dsZ[)%(p&/@n7m:olR+;cpGPJ8j=,KogF\\WYB&Yc!1I\\[4O(7M.Wkt*&aDjd;4%,!&bAP<X,3u=/^6F7,qu!(c2qFq&7/Gm.Li'\"rj1d5SQHVX9qk#[?;<uoIUN0l,?20gCK2Mf7XV.&?A/e6Q*.A(C.CcVMlVs!/N-0J/J-E_BrR`iYtE,L>^jk$FpEYD#B\"D/*g!e1(97mI>BIlT8\\,IUWP#&Z5)'0g[)hojdh.mWPbfu#TluA5d34:'aXRX5Y_rO@$E<8'O(*HjBe;1?a+g2F6L\\&2\"[$'^+%\\aNC&FS(^\"0BQ.f`/&<,kj3<?O_^PtJsEupGQPjjc4!MM>97/UGg!>-^g)2',uFOPrOK#3ef-,YjHJ0Cq(:GV/=aF@7Cedqc\\*->68dHJCca5C\\\\RK!97%3Cjr#!^GZR4WHOilu57^pjKjkloF6*LR2,C1>/V+>`S?NYG6tW\\QFk6@hqPJ:uo4^`($9ZZ,:s.OjZ5BF#=pnq_iZ>=7GV]'R2*PD.1VX,mA3>G8JMr^<nAL`>p^-_Lu`C$Bhq;JW_U;$t#J@E??c?E=)+I?_tn2,lhD-ji\\M@<`=R1_lZD,G;'BbD13`S1%\"8E>T&dX)VPD/4s,Q,$lbK&qUB43BK296LP(3HU-ZP!'+k8ePJ&2L\"D/Qcr0ZU8\"cp($L4>6M7smZ(m\"b=!'%@me.7'`.!:%C#1Q0B+s7.oQk:IM'`t[cQY`C^WaAW\"rP/Y,\\$i^l]b*'ZMZ)8bn=5-'LdGQ3)c<L6Dnr,oo],8g$;M<U4-7N!O!0$2E'fT@5Y\"*?JR-7C;m:f2A>kjrX[57j<bTkD,S6s/0N\\0=4%NM3a=>T28A-14k^WoWJrGVucM^9cGVmrU4E!8MU_]j06/i%QY*Wt==[cm+!OS,gK[^FD=X;S$m@\"(q;ASPZ7F+/RBb&pY\"2#mFH)thu#Fr1i>Mqr>iA(_S\"Yb&[qJ+t;*3L35U6f5A+T\"fma;2YfE\\Ogep!bo$9B<Hq#KG^%!0=-+*5h8uFa1$S!*nW\"=@8JVFD*of=]J)$g44KorD!urJ&!T3\"M$A`V1MO78-KLMQ7Xit&2p)g/fdKXL%]GCJ%Q..0t`UG/&mh/VV*LDS.e<@E$cR%eZ(BH$['s[-+-gH@CKc>.]R)^1=R?!9@NT]C'\\+$TH/Png<C1<5Wtc_o)U`8R-#.O0)5KI8?OL0*75Up+;L6Z\"L*KI]shKnJ.0@KL;.C0LhZICJ?T'a4;##Q3ZqmsDA7[0`kbo\\+FF;(1&XAO/0G?(SC\"Rk_!NjWP)0TV8c5gF-a8s\\g\"^G)-s\"h?<7CmtBSbN@!!5NSM#7qF=PBq`pq`u6:'Uh8/76jDY=\\IS9%R@1k^_?V*SODPG>o>&1nr>b.0/ql&4U=U5j!nXW^0%]E>5@$J9K]^QP2eI8gLpXAI)ii[mH?D.%\"+uHC$D\\5Reno$5ESA@a+(p'm4UJU8R6].C,XcZ(kfq,7B>YeQ3%*8#T6P2&[3c;-8S>@ID:Fp&W3]lg+rY1q'@aeYKD]+=aEO.teUZ-!@U?He@EkRN2sSnl-M,!(^kai40.gTlK@kqo@kr>-\"X^q[.]qU)]9/^BGk1CAu>6MmH^t&008H?R>\\Upn0Gr=i5Cq/LV:tjB@H9M[1D%^)rF=_^@q_N&N6,i;bnI_UTc)IklqIf7Ba+!@Fs!j929W+/+2c;aG,-KEoXebHM[!c*m*j!X5]+\")rL]&iHS2NehU@^P3sZU>>_k]6J4b6NQ*:>TmtCBZ\"OP-+Y3YC1(*K+\"CG/JH;u7%q*+C7!8P2D$:=4#P<eSINY#P=R\\Qm.T>A0!*`?TgE<^($k\"HfK#rB'J7XeKP^jB'mO<,VMM4A)Z9Z3`X(NjYM8=GCMZZGE.Kolq`EWOI[\"lQ?#/jU.NQhnOTUL>F=]5[l5QqLq[&`L8cQ\"$t@QLN8qPXnNi.'8Yd_g1g@^:bjld`-@J2Y%@+Ygs4(8MJ$Pb@98-QjC/;Z.6lWFVm5HFgp66rio:5/uq[ZU<;K\\3WjskpfMq57J0VKJd9C!:8EGOAji,,mBC=_Zl!$=[8460uo\"eK0ogJdj\\jkTL[Ah6nemK!Q$jId5Jc\\VKc2IK6@H^YROXI:[qRu\"^X(s\\0O?>!5;80In0&md/O)bP._U4#:'\"PK4D6@L_ju%eAaX)dj:RCp@^1M8ftSFAWQ9d\"k.S8e>E(s.kmWI?t)`p<XJsZh:1I]#^&LmjFu)1aKj]b0#A=2O_QAB\"(7M'$pPR88o=7B>j+6F?o20:/74&825:B^2iLYn9-K>Z\\AA52%Hrcg$3>9p[=G9C2fj1@!YC8ckdWusl2Dd2.lBc*9&XO\\nkfD#!n&Y+!%k=I<P\\G\\L]6slJO1so&V??oplO5T>*4Ab)rYk5V'rO/8#rSQ8.L0S0UXZur<.S$!s0%12UEo\\C/[R:li_=l^fO5tFQ8'O=PlsY87#7Q`<E7=W>C(Gb2fQ:?d#I;//O\"U$PqIngcq;^L-p`sY)j<T#_A6@Ya>5T8aNG(/;9m4FdGp*'?QXI\"E[A4%\"T<G4^uU='KEUfkS'E9%AHTqb[j;#\"?/ZS1ql@OZVP(MiB0O5[C9t6$ao.2#D1TcW%gd>Jo*At>`^cg/V51Xcirqg(>c?`elK.1*NObJ^qmau$,``jFUXt/[\\anBf[?blJG#^\"2aa*?=&fEL-MWKb,QX$I22\\[B8mh\\8^B60D]XBZT?6XmXR*bj57i7QkHlRpE]SA94\"f)FH(X--e6sM=1!Zj9]^`K0*Ho_pno@o?,A&6Y8_S0]<QeF!0%I[_/0%^BO`\\+P5$'j#u_i0XZ^BeNV9-Fk$2bS/Q5SW#]ZA=,b-%#=sc@d?%_<h>:i^4K5`eVJ=e>7I6,O2iG;A,W*-ok<b<F,!.>6/I?rLd83^!_fW/dIZX\")k\"6QVXd^QP<_dKJh:$r/H7`p.taE$8k$j,V)/DJBA[1=c1AA_?^KXJ@;[Ei%3\\,+(mgDQD?$4@'PM`)/oYQ96`3\"l5C5MJHcBd\"@*Oj#Qi!kXG'MfaJZIRSZ!U@rf!7EgN&j943*7g&po2Pb7A+!olVW&]7e(oNF@PH@=%t].sS!8Qpo8eaP25b@g/Dd_LR0>i@\\/%3O0TmJQ9&X^L4X;)Ar5TNtdE87qbF#19.pZ%;?h\"Xb1E_#jBOSR$\"F15qQ%qq_l5$k]//lBnEk+e>)Z#Jga[8X[_cHQ&r)TloW_(Ca,3EnO-1PKI3'&1'@p><tk-Gorr-u/&u*ZWk'V.=iL#:6>9Bf&>^[QCI%Y4>4K.GY*oP!5cKiBecSG8=C:,.:\\s'1iZB401caT9NPA5[OB_Mu#dLYQdSTWg*SMDF]8]P>MH.H97FfD&ch9*%AOSr#L'`q]+tQu@1gs:%k7#:,S0#oY\"Y]@9VW3A9aoeRm*CBkM.R7bLJ>$@*Br)fZ!)PH8'iG8(hutCDMVCc4/dEgVo'!\"S+ML\"I\"LfUVHZ0GY7@+@C(L=Tp0BhJ4oC\\j:.;0Y%Lfa5NIR$GiMAtV1kiiRC=G1VD%<AH]$:@)4QiJ'Z9qDD)OW%KP!,BW#OcN+,?]Z_5V(_'60RsHP,.2fJQNcWKr#q2qp_pq?Sgpe&\\u$mMi)_t_jUO6re2;2+GX3$)ABTE\",m+HQp3:U`'oSqD9YH;lJ/\"ZD'gSe>,i[`3d.D.95`a[i&Mar)U)S=GO,t,Z$4`keIL_0c^B_.RGWn,CgL9ZC9Bq<!+Ur,\\/MsgR0EOMP6VKH+;Mqig>1mk([R]/XObrj02+N*6Q8M1/h8I<j/>>'q#A_htU'\\'pFG)9LXah1=U5B.b7.uPK/[.DATs1]#W$;3]N*n//.=cP5qee_c;uVSW.,b^I'j-(KJFn\"#Qj%=j,@i\"T^S[>M3$+ksg%9G(qKsDKfY_07=!/RmrrA:p+,[L+*#,DNa?YVN/Q35p1^&/UEDB=>!'KQ3Xq1tM4<-hk+F-e^*?\\NlVo@9;6r=\\+W\"oDA3/Ycc(9Lr#!RXg`!7?!Z?s\"p]4qJNd(o/?k7M5hanR;4.E92=MW==7*km(@;X4YAC2o!E[/r*DA.9_>+;tA0SU\"h46,ER,9Dc@\\S;Rj@BN%D:N\"MY)I0S1nlY8.9Q$JF\\eA(\"f_EOE!Dq\\t;YJ5E?7>QafmhQX!Ek6c`M_!i,Dn432Y!WESY\"CrQ+QsI+`l*h&Z^2Ljl8c[4+L>c+CU/kt<X+h0(G-iAY^aLaqKL^d8=F'n5.uRj@YX45$ECcS#hb0mn:H4%OVuSL(d56;O=5]^QbErgJ;6ocj+elgLMi1fihpi&+\"$s0q\\h:kB(^J2i7nb9`;;9[O3(Nj/@BXF%U,4@k#Zn9<IR@GF[<3+Lbu3UK`/=8]Q'58!JYdtfRRT!=dE#m6.u1AjiJL7F7P$%*c%&q6[\\U8I77[o@E\"j&;V0a=e]G?0Nm9e%rc;pcX=1\"ku@S?q7R.6tS?9ZjLR),Kt;*>]i_Qb]N5<-r$+$u+mrrA<D>U[B')CuG<8'u,e'RhE3`SeIj&/lQ+#0O,<A>K0We[59$06,cf>CF-FrrD,t!UK);TL7a2.WI%[`IL;KXPs;W'Uo.RX=NiG#bX'OJ-(j`\\0(f8CI_\"4(2`hM*Fc^T?n8XZIS-8&Cb$\\\\iH%nQ2N(N/NbmeKJ4)ktFWm>e0iijH?BD-P?I2S[AXXik+R]u=klGT<U\".$![<A,TK/tO)Gdt6R0k`D6LPXRIXr=1P)29E@*fH<,o-h^W2deSk@3lj_BE;%@#NA9q0:u+Y6DZi3cs8P[ps:E<?p='&&@=Y=Kf'biTF/JLn@5_l^']`QQN^2[o6us_8gVc`($Xf[crK_Ti<>oLKeV_\\V?+ZP1gCcW$LhS!VMfb00gJJYU]XYhWYS^t^Eig3mA:NNhVfAX?,?Fl_.@mb33%f<]*o8'ICN63L`\\pK#3gL[SliP-<*^#lRY\\.#Y[Lf!a;ol6Th'1HKX2U$'eYLUXX]UGTm`rrqI\"Ul=V)Y[Vh,Lu$oZePTEf?B'r1U,'D/\\A^HZd*S(IZ?>pL8f52F8tJ#+pWJ(%)+>\\HF5!aT0[\"=uJjhGtGZ(@/g;AC0UYd!>e)Gc3Q8EtgHRXLPk$LS`&K9'OtoeFXPrK4l?WJuMJKdfu+?Ylo^\\Gt#3*&tXh,^a$7U>/^Tehf\\&a+Og7Q(T*JK*BdLjnq,i3QBo6(/X&)E\")q]LRFKk)A$&3SDH1==ncK.F2cpG>$C)_^<NA[-%NSIb\"9C$'?rtk26@tnLrrB+3N!q/EOrF53Ns&Ghn,j<Y\"=R,F8@f(2(#u!bJcL<Ff#7fs!\"l'#'LXfkGdJAK\"^ttJh(?#=1a0%.%f1+P@!W.i(qieMRUhSJCSAOuV6j]@+-?:qBITb\\-=q]J+>*_\"-)r%c!q[%Z`:DVlon]?Ne5W*;RN]A&E+(91`tqb\\PkXMdSHTIRl!''-4H)>ej;o+aE2(TaP'2?F#E_C42-^[R&DpQ69-+9.bR&&:H6L<Apqen*/37*C+lN?r:q6e!gB\"'8rr?.'UN6hH\\fZ#\"*Din`5V@i2Ld8EJYQb%,k$m%]E&@kUYu!M?rOFTuU9=Y.%80Hr865!8d?l?sFGp:JY]3Nk'&qlG!u^$o#TJKKjWb3t/G+QR8CL#E2m9%0Id^.s;<o>C[5Q7-\"[>JV;YZd[L(4B_0iD&SbCWU\\JP*us:_C`^(5`2qU3VK5!.bqGr=eamo-L_6E6ocS5m%t>%?tt#^kMafLFEV\"g^%ZqH=n-q%S(GC@A-h;L@>R5XZTE:e6brq)O^l;_++Y0LJ/[&Cc+`@\\=0#(kaN<_d_(9neV-'^L'=54QuRfX#.sp=baU(I1Bt](@3U59W!FNk,H6lGj.f'Y$WC#b,VhPl4u!e#@cR\\jF<OW&\\qb+32I@O+&>Xk0eUnOBK%6th!_h.&85cIh-#PLRkZbD+^BAQp\"VQCD97kuTNtVE#lnt)#b6[H<([e3d+\"0eRQP&:?*a`HZN@!:14VXNR2&XkX\"n(Y+7cX3\\flG;'#3a_=OBu;J#h>R.PVd-%\"&b%Y]WeNF^+@j/ql+:/]kA]k6_^;g4=W`DC^33a#m(^3#)$fYY5Lah&NRnkV2<\"k[6/=o=\\3kgA1F5I/I'ie!VKO2!eM.rT#3Zo]#]DbBgXflgU)lL>Pl3=+J]T@;1o\\_3t0jeIgqh`6A*,O-o+4'O=aWH7LB0G8pk3D9@^lZNiHfl^^ZR^9jf)\"*hJLp7(t@uTB+H#!;_CB#CU)N!'WY$bP=6ef>oPb,Zb-qKFnSaU0&'t)']\\iFt-3o')?6N*\"l+H84Ah?$3ULN=Z^^Be;^`+6nSgZ`!X.Ue2e;'\"HN_Y#Zu^Z<@,N>RfXb='B-eF3_RY_!J^640gR\\`@(IHr'FS/-MIhCFR_SM&GJ=g@!'ETG;g4^m+&4;:;\\5s!TLt\"5rr=2I$iE?/@pa+JR@!\"J2Nu<QVKO*7-mN?BYG;pEEHVTk<FoQiqB4Ad,Ml_!.,R0e2BRVo<he'\"r\"03\"X^0/BlAH4*fE(57iu][YXL%bg'WD#M@7Ad=43PW+9g4\\IZql>n]B(Z,W$O%?+k\"DL8qe2,jA]+aGt$MtbG.<Eq5=q'N\"fY;Y$OJg]Rl.mT]JHHWoo#O-O[9!)QM\\LHE%?k65r>t2=;<68o-l\"3M0cWZYJ4FUG_Y=N!BbL_&sDjZqcDbY=8j-)EgGUdM*.nMJOf*%2,L&iJKK%&I:NCNF!3kW0G)7!%OrR0:Z`%^&pCjT.lpCXk9tS)hD4Z)X?7(1^2Uo#=oP*p`dT?/H3K)EoZn3\"`s'\\icP2#i\\sjpp9FsZ]m\"Md`75qRO0k&8b#-T!)2=E6JH4@t4![*U\"02ZOVg,/=H/mPUPda)^,*7Wb=$=5D4_c1@_qN-VMHng>AX0s:5lEY%KF(!F!$\"S*Z5541;P%gJK(p`V#)LDeYB!GHE28spYoQsOJ+/gK!0Z%UC/$+fRZN(sD-\\]m?r6%sU>13_F+%\\::b,t%+lH@6!JDsm\\6O,^DeR!15HuEYX.\"Q+AdU%T/bHfQ%JQH;;J80^5huTj-G_T53$go?dd3B$<)s,8)u><.UoF<'/V`;CW;W4L&3\"<I=_N^ohdV@Vm6q@T:?)macYsIaZX;sY:\"\"6IX^L?Fk.\\\\qFFk!PXd,uobDK.))`%MnlM;X4^W3Ej#GLXFF05i9#Q7A#>[!@MI)rQBp<X.sRQ:IW_Uc8*;Sa7hgIhUH'e9X/5S8K4TL^N`&S))cnO*@,aR;d!#tBBI?j\"\"h#QVN+b(5*QK7#s--+57LPDhAl>>S?ciKd)%_5$Q*X$XY@)!F_M,m_1B1s?H@3\\\\Tpbo:%5&@N%`(MXD`&fb!n0$L3ZX_A:E+KSlRJ_l&W'g',ooT+<(/)q=GQ:A)78CEfT*(dp-TF<V[hB-3@7E7B<LhNhs.\\Trm^p6gsZJ\\ie/H@Jp(^G$f6l,-MjE4:JilcF&.a/gH]\\o@*09Lm`aD(]%g2LA+4j@4G:d'U-MC5QEiTM_me.m!f&8Kjq777rR<`i`IAhU)+H[GjeeVk&IFM0M#b@bd6$*0it_[RF''!m(hl3K@t)oQ$6e-&76]Epu*\"8'rjk_n*#%?0l9VUcSi+NI,:7)l924b?s)'i!1@>)1,8\"K`dC6!I@eEbDTOOoGFQF**#=!+O-L`q!R>*eZB'rr?_mWh2acl4t-E`1q%J4iI7ejVO9J8t&&n:0NH5oD\\ehPrXFi+OJgX$h.=A3<9'ZqJ%HoU$eZ?Lbpi=\"t/4Ld4Jss:m[I)&_nC9Gr,@N2bX2i%9$<C%#-,U;ulV+%V,or<nI%A/%l81KlWr!7.i8s5RDQ!-Z1\">Ub,!<R#s%D9++gVeh32<;Uao&!M';!YQW<oi=5<qNl*K!KRF)rK'`:`TRfb/_HeA4#=npJisgYAU6tm0?j+/jO,6\\tNa/8Y2Z>B[^ch<Tk74%B7,;k6n9;bKbTiGa]g=PUN)_DZ=K2PA/-F;X#]HZnp%8jOfgZ%]O+W$b0PTH6!)%QRK&`W>\\-_+B9S*Y-QGasY\"3$a;9?aX;Jh\"Wj25VMHQ\\7JZj&Hbs^hUS3/69]_3e2/WMf9dfZ_o(*HdRHX`cD<WE9h[c[7F2o=2G;u^VUQuk]5>-X0A#8oalHeq_g@2=gS36]?.Frr7pPP3\"X^p^Y1<@:jW9h90%/f3ifq+TuY>RI]!r^c*'cF^9_\\1dMnWp!KPUn6F[gaGXeJmkhA07Vm5nb?C.!n*Wi76)+#A&KH5==9EA8q!!]\\IaI0;+/6]98CDQ\\c'D6/\\H@EgK<]#SX!;p@k12GOjX`)b/F%XS8$jUK^:qbU5BTQb%'oTR9;*=(FdoPg8OID;_R37iEXZ^&@h&7EKJX.c34YMm^W$6Xt/.pY]fJ^YdgHipQ.Lh%t^Z,?9$hTNO$`ph6_\"WR!U&qO^M(skR'Tl+B;'71=E\\:;;7:cH@1ZIN8gj\\H\"S$MV-R0&,&#<%,=fD@#u5S8R_Nn0^:JI@PEZlskJg!GU*0&%\".d(EJBDbYa23'XGAA9tXdo!'=7FUK1.RER9FN\\Bs]j53q*i:fJAMEtcrR`Q\\5.Lf8+)dn23W6iM,&.AY'(LYVkA:4P&!TDrb(6(QcE)NVaWOe:iI>@6p,1K*GWi!acW_\\[cmQZ@_(*[UG@d+Tl^kH?>gp*VU[PWZKkkLT8#1r3a>GHWiWBe2:@r(SmMD\"/tMi7`[ZJiFjJmcpDO>s1$6&$+5j=C?CbT];EHE*>hWaE]_Q9=du;%ui6//,W!DPXrOI&s,A$e)'20.hFa=eNKn8Cpc)[CRIo1DM>>L'%K?D?M&h\\9OAWcpm@)j;S((Q.#_6JG(8nQ_fE>1cX]VLTAta/kT<H@fqR\"Z#:(2]m`pgO>VJ#Vfpq$!6S;k&2@%0`2LL[4Fe&\"\\?CuT<,\\T?)XHJ$Qmo)q#jE;\\L7/1<N\"=EBD6&5b+GH&A00Xi$;Ra!2'V:F*&l>WFrip=CllElI7D:W%)KZlM`h7+3fdghClX9.sXponn#iIQg)Uthn*tVu4?)Yi6J'(nt)``*Eh_\"'?)Mq(7.:B1\\IMW+HO4#UBILNBl^EA4A^n<+XK(J=c#kO82-`3HO_>\"gW;nO6&\"GX=gUpBnfoFI`V#.+Bq!NB$++B6gF_,h(`j/=jH-2F8E#6t9C-6kc;L'`-M0+'d5ka3VfDoa8Fd90CJ=S<(g(5YRKcX8=nGLBKc\\lEr(RsNnI_5#LQRRbn!Z8m9K#9ulq7bs,!KECt0>B!l!3C\"`+ikJSbW0p<_8kq\"MJ834jW@s_Wl@B_/d?oZTIcCh0\"79Q[A%!Wqn:+@:cfJ^qf(jiI\\TDShM22\\0LfUt$m\\l-4ImRB>!&Y#tLj>`r?qk`L^p/j*/:M!cAPWBAZ?uX2\"i0h3DC0P\"6H<>Wm_R+P0pGan+Jip^=B.eLF<MrA(LJkM*ZR\\i5DGfp.\"OaieMW6o\\%h\"^in_k3'2^;*Q:kG\\dbp`drrDDuTY.*%\"30?a3DO6p$Uu[&*N1-`\\Q+7i!KEC.JI9N\\OhJadm%k%R*FMa;+:?&=1`\"N<%pG8s!5Z&J\\R:\"]ec?7Jrr=,`Q]1flED&6+[rRMR)s*b\"IXh))1@PVn.@aV>Z<i(;0*heJYqR>uR(sj8Jn.tEBHVF;<9gE3+Q6?d&?eeU-3-;!PpeM#!G]:^IR5S`\"6pKdJ/a*<9!kfV!WZPo+U!>WMVoiIn15QF-]fp9'=LmVjjI*6:g0d/7]C=h;mMaHN/JT]-L)Ve\\+2nrIN'JWrrB/d21tBRT+BaD*4^\\tqd<\"sd-qhOE!n,T!Btpb/cPgQVtuk1PbhjY-Mf/T)N]Yk)an$0rdg!dT[O%oG(ro9[9Gh*X8iIo6sdPdUpQsF!Y(lVk^mu^q!R+lNN']mO.d_n(&&Pm'>>,]KBe8fQHo(SP@#5$WC']ggq>s6Z4qLV't\"AOU5E.&;]?HR-,E&OK*VXmm&5Jn'b)9n6[BiIZ#s=l1.,5Ch)NACeIIEL;i9W9(^:-?0\",?BCBjhIr'>kerE(AM-E(K\\g&^Q:;>o+Qm(ZQ)W1]@UO;A#,QpRMOC9!t76#,$P_EkNh4j.\\J(E15:$msV[!t0\\f$BA;i'c2&tO8f2>rrA#O3^,aPl*tDg6\"kgWd3Pko(_(Kb!;n*=Dl3O7fG4f+ZfE$D&bJS0TZ9m52bHa(!qfHUm>tP1?+P8JQKQ0:!)nG6]k`90)MSC)7g84[4*_*4J:JT9(4q+TAfAH$Cb=kp'J^kl@0%.[E!;>)FRU3l*@LUp?P]3c8['m08!&$&o*\\V)f_('r-W%10e/X/jM$'cq[DX,C/uW\"h$SYUdJ9Iq6B#1`fp>Mqu32/Y$WrrMVqFX#!l/X[_%GV$.!?cYN`A9r:^DKMMil4l3I8II@V*0ThT>G5<IR`m0nV$#hcD>Z7bedgiN,W5UmV;.=S(UcQq'Cr54]\"FXQ,.M#e+BM*jm!;HT'WZu!HbN(YFmB1W\\7a!*EX(W(p3#&]*XJP&+j=W'g<XhWH>0,%`>7X>->+ooSSeGa+$TMp>pC$5iC)h<t?:\\$=i/^.bOgAPGNh\\@jp!\"6RKu[/^$_`LlOd6-%nf,=J??4eQ,OHG[E]O?aCD\\\\pd!ogL'$PjU\"u-:ZN0TFEP(qCiD8m)(7A`E^?s$\"\"Gm=4<Ot$D>YLa6FsEq!8'u_`Irfp6?@_YD?1P?J-T\"pU6pJ[Lc1eS!9I8&.`g>>:K9+j0A='Gm/Ff!2&s]JbkS1EU.JS]GpCnm_)IKO+AXUd0a`V\";[a>UlJ[g:5Y>]\\2A\\CZC']QH'sQMo3am_rL\\*n?%WD&3X*-_Uic.C`'hi_rr@KKAJrV;g=&1IN(<q]VW(UqZPScY`Oi=sK25jJs;R=LH\"X=(*A.$W>qku[i3T5Rl**jDJFMBe2QoUR=3n58\\J/[>)WG66SGb@MSijaYFQ-Q\\1Iu\"CaKc-W')/$p?$Q!%<$@O\"s<<K0)]YIRb^JaOFas+%e063.=:CL.h]2T??('2=I*e_CcLgQf]2,FJ6[<@:_5jWG<0]?sZe5t%Y.]gPrWEh('_6c22.##q_e*K1c8qeCO\"2NVU3*hKb?s>l([fqS/66HD5\"9/@/\"pNjGJ5mG(`)'nW^J3Z\\\"F0Eki2tUI-/+!(CP?OU.00K(3\\%FHUA-H'F?U(:!4*&Tpr,UX(dr_Q$sbS?r^j_Zi-gAr<EjGD*%3[r8=.V)V#(4kaBGG)945&&2>I:BD5:YB(Tij^mJtmCNg7qHDSk1#!4.tsUWT2K*NP9>P^No_`9?1G.Hiuc<DCLqW,fT7<FGAYkXei@fXD,#BMdP%rkd2DI7@Im;Fh:;JNIiA\"th5.9*3B;O@RT\"r]j\"WLZnjYiB&54YWWL6<od$`8QFJ.&D4o/Bl;[V*EW*#d$H?g+<<at&HQ)ZG%3J.jUl\"#^r/XL<eG?u[-`TIFP%WG_%Bb@P9T;JTN\"j?rMV?cFI!;Ij8hL)RJ9.i=#Es4'+n#1F[QUA?V=?l@9s_7*-dqR6_H-]!].Jn8ku/V,HBquR9p*1X3^eG5_us62N8E7qaK]RNl3>;^M+@C<r*2^V'jJ(!]I\"2dR>>Rc@CP`YGWLU(>JunF5/^PW!1ZN\"/'65,V4_obP;K\"JX(V7D(lm7DDR80`IdZ?T1f?[&&Q:WV\\[K..CL9?=<nYuJCkB%_Z4#8c=OjXIhi\\K>Gp7.Q5fsf5WLO\"\"J^U#(d*B7`4<;*/N5\"LOgqVHRO_k@'MatA]VMs)l]hJi)RcIR\"^pCa'ES:n?&C$Q#RC,\"!i#5fF2?fU!#nDN/0Hd/U4a\\2<e?DBo#Q=q-s_[0\"<><,d/g%PZJJ-k`1R;-6EUtpL^.#ZQV;<?5;</&K.D15F'p?[!9L+g+aTRmdNATj!lIhrC%ttFB]IXT%8R)G\"?bh'933EWM>6E\\(<\".FY,j(p@:e_&CDr1D1d\"+O]8\\BDNL-K[0N<g:m>t.L[ldLh6kM_3J7al,aOa^N@0Ca.@#`*l,t1\\H5bi350S<XIg=-JKKOG\"Gg=[F*@*uHA^;5@MD*8RU&YS+\"i7sW;!_#*F\\1\\=@(<G3#XlL$ed=P?5*O\\Y;Mu,2OKi<sslTk8_MZT.I<`;X*%7.E1K5.:Q:prI&e!JJfCTS9[U&Z@0HDl?ofle&E\"X.W]2FnS4h\\m%PAVX]+!c)a+X@!E]e<J4b:-PD3h$Y,0?Y:H)(IAJ7d2o64;2lL])[Q_jARH&Lid.;[=VDCPG9<\"8=?c#\"gN]?\"Sg<Nul97HBkeRn_C9&cd#0:pp03!+u+XYM:lsW.1oi\"seEB\"`QB1*RgN/H?H\"<]0r'oEBA+&4!plPBWQO>KaH!<<*W/1G%B=OgHn^gd0h+BKK<`@gWJB%p&@)oYhAeGtV+\\L,;uDZqXQ!?l]W('l*u^c`M7.ChPd[8`-C[/^u<*@e\"<&p-Q9J-4.5fS1$L=PGb7[juK9W%4,t:dB@\"d?:.2mYpG,(-pR2JGAQZ*^hb4!ceZM'L5qhcen!/<E24K73hY!cos\"BDLoUA;Dt[W3bk_0(aWV=(52jC\"erJ0?m-Hm12T<0)>G.o&#T@,cssH\"(:8_q=[Le!Ph90I@\"8U<>!^@D1Dg6[$B?O-NWi;>HWWWU\"-%t\\TNG'u8/5edGGGRk\"[4Z'9-+NpHptAVi_g[/.C)8Y_4qeK,U3fg;2I6l8H\\SfY19260!\"A9(2)8;M%PSC<+1@FmF':gZ.BW.!7o+</N/7eTl\"u.#+@lF#)n+re/K)6C27o#(^MQ\"QcBsf_j](&H?!kD5VWHSZ]Td#H?\"0qJ483uCBYPI=n@6A%0.N>=+Hs<C-^TWisTB/6ZbR%>ZUs3*24gO&QqWNZp9YdpPI\\%V/!bQbh.3V(qS(C&]#M=<D(k/?.duPlC\\C_DaOLfJbh]#JC#>T)K6X'A5hU^P/mtpX8WYaR>HJ7Z(].X7ai`jk_N^MI4qB1Vj7kWJJ\\=dW)7`8/VT-h4A:<Y]$+2i)RQh@9gC60>DQYu8o@C;J,i933Y8uu1i/8)U/7t!3%1j7+9K7X6UE9lMRWkjfEs\"+\"p5DTfH_2(OspqlX[m.o#IIKt\"9H2kaQpSWM2W@RoM@o[H/Op%]5tnPGUqJ\\*J!%uk(.U9!JEhH^lep_M.52+\"4Y<jJ5-*l<%psHpgoQK7p:$D$\\A@bi-.M=[tt)P>gG#7jg5JG+<\"4Y819!lGT0+U!^ROe14TW<!lRJ,_Ne%N8/bI1X.b%d[+s.R<J%6o!&P1OYipoNoF;-;`3ck;!OmYWI_^cZ;M4cQdUL#uK`#/>0]%='>d4;>SXtLo2CPh<Pe[KkAcijs<MVt^E5dtQ,@F6JV?,JU!Sme.oX\"`53FWrGKM3\"6Tg3.^G5@nfDZS8jbd_sPeH\"p8iC53.V86V0N<1]1+f4$-=>h\\:9Eur`\"i)//.hXT@#aq35k&SImJ2k/h*10i\\m[ui)/eU,+pn5(`=4hHm1c7ZDgYmBB!\".SV-r9nF,Z#rZ65P/(r$?J#fa]OC#eGQ!l)ccn\"q5U_*2!glZ6BY:jcbf-BtRGm88V!@[1Wl'ThV_qVmiuC&'dZ\"CF=9Z$jZh;o7L1#`%\"9N%A5:W_#pAA-3.O*<ET;(Ysns2\"XMW91-eO;;@p'(,spb[Ku]2m-nGXV%lXLU8UY\"M.^Lr_KBLXkGef3E/au\"J:=^RsH#LMDUf41Q-0QaTTn\"\\FI6_1:!X(X$K4h)M9C&l[#pDQL/@>irKCG]EY@osj&V!h6WD7W>+],T]q-@*FD>Z=)e8g_:GgA'P/8eK6JLu`2V6D,K\\$Q94-ilm9!/gG_Y`48\"9L'_5!/Ac1/dd=F5YB1Z5S2@Y)lD%K\"<o.\\ff_hp!EErD#j/`KL]GrC#lkP&\"[GeD!rH@.U(Ku$BE[K,\".93Jd&,BM!gQDdWDF9T-%l81O[HL-_:%(b[NMp]<\\D;t9'(FFEp;L%6re',V$F635Cj*-,LWQEo)N(]^naD[=Fc5Y\"!&4\\;$N%5(58bjh$@o)<AAG2lc;ald@X>MeIYQROJ2O18!ksHYXh$So`fVQF6%4NV96k-U88)##kCk,_/:8=)&lV[Y]83(D'2<C6a3A=D(G5q&?V_pWe<bMV[a=@\"[O;J!aVHMb((2[ahLXn2Jjr'0[^aF+9`EbGb36Em4SD=-#:B\\UA8@C.\"j#;6D+=^^=&!;)5uO35`AKJU8l97O:nP\\_d!8V6Gj0Am-THK;Z*9\"8sC=B:*'?7_CWAmLXOmAd3mb4nr0oZkXMf+%MrUW<Nk@5CLOW\"6dntX7NTo/K5cCde&pbZk.8Fo9/rN=B^,64C'<Sc+hiFR6,\\2BUp&k>+BH^1G/<qkZH)U&?:3gC.XSoWf%Ka]&6@Hh^u(e..7g%f`fMMAZNq^R1pLEhgt#:`L]j]!dai*KCFdMZJH/;C[?[lq\"_H#8W#u;0,R2./4-+C%=<Ri^%ul3YkYd\"/!+Dd(7%lPQ9O\\20ihSF[\"7(3L:sG69p-(gsepmRZbQi)\"Rf<BG&cge%H4kf!@1U:=[$3.o]`S-W6gX/U5X&mG)F(Tu!FC[3BK+A<J3`#qL5V>i,n>i:;&WKEekqZn!YQ,sIbGDMW=XilDi117$#jXZa:+k]\"[Gmj%jIg?kbqISF=Q4fUG$nt8NpP;*pL-AIMW#5'aP\"+jJ4_F!.Lb5;?J@P;aO;'aco?`L_.6sXLS<9_R'7Bq^%ASj6Z9<rKt5;\\r*Z=q;`B5^EnV7r$JN>jF1#L&eBqG`mscHrL%R&eDOndKXY#f?r<0k[;:?=`$/&u>akgF&f,tEJDH!u+FMWl\\/'JjKudKANM$1tZ)>`p^\\6Xc5\"[c&6<AflXn%hiQ2](0>_1@nX9suXJYChGKD@Ou\"6KC]>`<t.!(^fh)Q3k5!*gKF\"hGOsJTf2fb0o4N/HPPG$Jb1P&,qE<oq1`<=3*Vpa<-(=n/0]+?f.&Lfrlkf48UQC\\uC(85G.rUJ/6s%:*MjP5bB6M,K;sr+FT!*k,bCCr.4D\\)7`XG[oFhVVcSuELe]urfT3ES=/Anr!np<^_XX*F&qmecSV!mbX'5Ki0/Le.rB-SFq>?(nb,C3:D^')Hg;7(h#M;VJ+0t+$%U<S[TCQFXP)$O=RU-Oqq=ugj8`X[Zc9UP83>;(<;6I\\?rDcRuam8aR*`YJ:#<p<i$MstsrrA4Aa8#mec:-i#liA6,rrBP\\j@B>4ZRa*=gB9+NA#oNZQe(<Arr>8,=gXBZrrC7LmS=5\"lS-6uOT,=RAN0aRP[XWfnIthJT<(8_O7Ud0D^R(&HQ>`eo`\"ph'UEVcrkJhCQPUHLo?S`=h`QO7qXVbW,q?S\\(L;<f8U`>-O`7<NfO_:bq=!BMgWB,RgjfRJ^Xr/f4EOUu;,@+G1#U+(k!0IVU)+=fI`ik\"5FdWMVoa/AjD99Gc1qLjcK2i*4*q;j[H+eH]cp[U+%`[f%bXoJs4RG]!s&B'&-ELE!\"^^T30[eA*X@@k2rD?#=>Ri;<+Q''iB7s=As:4.GAmH8WPcgmG/ckfDttX^H50\\4_<TCZo!)soF4m,<\\!iYDA?QG5P*B;*Lsq?DZ:FEhmD0d__*j3BMcY@7m\"iUhWt$7N,fpN5AbmP(^lT;5G:,;<djt;1rrDY6C6OcA4b`>c9ahZV2=['a4MG7[j+9rVh4joK!2mnVIgn-#ZMsoWhBat+VnSXop_BLCS=7#,nFVtID42.$>oFk[laF&_d6Q?1_u-Q?FS7p=n]\\+_A=9@HihI9MoBLLsdU+fk$nnA_bM=Q)O7'FM'\\gr4[&7CVlP2fSg8??0fks5gCpVH;>U'fhU,cLXS\"I1Uk/cn]U[_]TY\\;!8C]UMJ=CeUr5*`G28\\o<qH2#Y@?TKLc'Yi)OG&qE\"']Za:lGm(.CNlE*r=)2a'R8h+D@a]`c@%e1r/orL9F!cV1/pn;()H?JZL0a\"B*92<Dh0D('\\V@7]:@cK2a-`9;b;7+'<1QZ0kQ=m+<0>NS85S*H,q!aYY'AXc+i3LGMBMn87*rq<XO$%1F$J?Ms>9cj#>ER,$*!<B@!R6!]go6.c\"EORh;6p4Y4V@Q&'hIi'AfmF\\C1sJGh\"kR_e@_D&_&1!NO2GKtGgqq^qgJbe.l42m)#*6h0P!!rWAj5KbQq[cJV!q;O49:SUje'6SbkS&95.4Kft;(SY)oLL#4U&]U0\\DpJ@_\"BXD(([-]IDgE1S?3gB,'%)V*\\gY.FiLjeZfm;0G\"KiGMg_3BZkR7,`fC6Sc[K-l.gDbFfl<'h/\\BHoaY@pJ-@J\\3&0]RdH,.6V^D7EB)ELZFQPqRi\"oo$ATS9PX4*X?s:O_LSKC57)NSGNhtRb*hVb]2aZT8=V[E/9E$`9R\\P%$W#LAE7/%oA>ukb8l3FW)f/A*>,Jo,-g>0HgiA/&SoKYBeF&.i@cupN-q.U.t]0I=8h_RksaClfC:ZdDMqg=ZVQGN%i4cW$[8a2,X1WOk1:/V^Fg#ek^gkoQt,9%kP=GRLUCa69cod\"'E8%b$1&/Rqo:]lmp.JG`lB]9ke]+U0]#t,)u5P!gn^J702Xp<;/L.cHd,?&#P>WZ=DW7Z1A]`8,Q(VG\\FR8S$Ont6c'gR!Y.M%&Ps;@PrMkI`5$GcK,3trJKaIj(g,Eg=j@$0e`u/3Yc^sCVd)eHBPuf-Ge(8M^`M,Tt]W--DeQR)H%>DbUht(Yg1:WO8&m&Eeh(klkD*/u\"XE8';b.f1N7dOC-q;3>:`i9TCe!>Ko_E'NJ,LL^\"$8T=G*VT?UrWW7h0IH+p-&ma*HcqB7jX\\o0gU>/KOtKK@)F\\S7fb5:^S)$\\#kUUAQ55(KLGCO-,kPi@JU>'jgUN+n!hQhZR(Co=4hgr[pH@V\"-k8IU]ff&G1\"mp5*1X206]R*t6(6Hf.rr<8kere(Y?=ALlNp<+'fisZ6%.e\\gZ]achC*iU/1og49$h?=r:Ze/7Hpu_-H)7e`f1$OmbO4EJ6fqN8Un/C02KU&%''l(DMkjSC5UCGT5[4^5oI57.c'2ZBRkj-)SUO&-bdtPl\\rjofqn`)EIRGmU]<0Vb\"s3F6,HlHl8Iq4-+UPjgI18XD:U]HQe1tiumi(!$q;Xb=.8;_(H1E.O\"in*$U)X&=2[R+W\\82(b?!l\\NK\\RKcqLq[4EHD-[Xdj1+2c!_C=tb3G/>rIcPgT$eio9<cXk,#,SGb^E\\s-Qe6##5elajR/H@iUd#dhUgSO6VmHrG.UOSDZ1Td4TeSB\\W4^kZ3-VuE^q'cX0L)BrHR\\[R\"t4oYL*D\"\"1/;:l4Zh@'!]!R3KQ%nPn0c_*U:ON[W'5mP-1o>OB:FlKjkdO7q?MUDc97aKZ/09@K%3WB*6-6)VUFat0f:$_Uh?t/,b3oRUfAf96`drt3k1XK:a.j?EWNp?G!foWJ05E\"&f.ZTX.D44U7Th%#F>*`Vn:[-<ic+Vf&eXa6>gL1.1AZm1?DDdJRI98rCI%%J$BW'?)phkdb>f5ZK`a='.c6l-<[12;s<Kp=(]0%Yjau,j7W:DYm/GnpgbfZJVRPUD:<=7d.EI0#KDSM@HCaipbZhCWO,\\c[\\G\"6`q<,faO0&Z^8'q,cb?9>-9XEQr<(M/.[;kI89Pb8lVC*(fm$2L[;&OEOV$I?Quhr*:9OiXWmZP'XjD\\Fa.F$$.dYe.9W@Y`OKHauVHQ=W@c=V)t\"!lGU_\\V<sE(,!7uDQ_[AGK2'A4$.(O&NQ3)f8k*3<p_CXcsKS+:L`aD?WSQ3XQofFT_slK75'+X&?_qr/7R:,E-SUjj7\"GbXsk#BoVc[8o3@?\"Rg3UX;tf&1`hHS$U<r#R=<SuS*1a4_,PQiVFLES_#5ZPM36'+$:m*@bKBn:&l\\8C15k4$$'0q#_kTioNIVoqgGqh8O(i!j#l.L\"]X5,]SK(1i&/pO0Abtk+#S2]j\\aBSQ95,<ODah&'ale[#&0N]e!fdi[+j4b**ks1F&qmWsT[5o]/hb2c*$>;GnIBEUD/aT>#SNFJQpB<qugK$=9jalhYZ=@ghPR^.&[DET+KW(6=V'iGZ14>7\\Z'&#abDr28Pj/+1[[(\"4hot\"g]QI>kiHY:uKi8FNPNn.]?,ma=6T8t2I-/^Noa-ntkJFu2#FOLQ7MEZjPA\\S^m&f.6Bn>\"(Sc8]C`=Sl;U8InZgsM-3A]X7h;Rao'+KgoZ'?ESAh7SN4+#jCBTbYB&mgLNYbI1X5ZR5E`L4cDXZHSOl(GZoj6JScp9c!a/HH32Q)oaD!7$H(nE)4fa+R\")eK8U.G9-B=V\"JGo[EWH.o%Np:Y/C7'9!XT8:a:PZX0ORQR_uM>\"!!!'*\"pY/0!<<*\"z!!*WC+>?&Wn0'MP;.4HPJWZY2_9q63E<\"Vl#QY#=!C%,^D&5TVK;&Mn)HMkhRSfl6/s6NF%7Ci9)I]@P3+d\\;-8t^/8@Sq+USCH]!&AdSPOe_RklgDfUm$RprE[Z#rrCY4]>(ZGqcJ9Cn[m`dm_:9d_nELGISY[EYAu;;Dd3BsIJ<?>&<Fh!p\\XfA[lOH4E:<85$)J;_rr>1JgV,nlT.A6/+.rForS/GX$3(\"Vrr@ob,Z6X_<YS7$j]?*,2nJEAM2o*Sf(;\"7\\AVT$k8/KK6bbYd@j\\2d8PZ+JE07FRd4YRD@lBKUGr0L>U\\U63r#E]-q.B1D/6aJ\\^j2s+)CPObO/mqLT@4:&.JH>1b8<E_@DZ<(1Aa[7A6)8k@kf;,\\S$**)lFZGF^,=#hTG0>6?-hsjS9>^4VAf1>#Stf(=?91f%li_hK5)i^YRL[f\\DtfR3#;q\";#GBMufOa9/IIZT,l_oUP.LjmeReb?QFA.cQ<c<-T%V7G[KB5LYle%.\"EQ>MlfT(Hb<<$/M`FQo(B&FET[Zanc&TC0&Oc=biJt!LE[O*r!'ZFmo'O7.,EHF2CY^NqI/iE[=3BqGRJrEkSp^VT&:c[40?MXo-mGVn*b1Yrr=l&8YRnggEuJa[CpPB&70Wk%AR]b?IoqJ@d,`DAC9pHVb77?M\\4gs*L05!Oh588h&oP58bl#%h3(-%APK_R,<>\"a=9qr&530iPDnj1\"pRdH5iDQ/_&c-@I64.PBZMsn[jnhYJh42^D3VOm3mG+\"2,=dqnA]NV4qt5:4Y'7EoE7_nYn]s\\5Pp\"W,ci%n+0D`u_]RHIjgpGbsdm#Jgp==YgXT&8qrr@I)@s'r$]@>89hn-4ar?gXlgX4E.\"SW[Y1\\ufMF\"EM,]L]W=dTZCCl*[Qfd^5_&Zq7]491\\a(b$`A^=ge_0NSTuOA3uXF5>LAg2X+D1eb1*^e8aR-Yl<+(/q%ZFT!iRj2ZjVef%2uF4^5O/V/)-qc^Hl_YNI6KkAKM?D>WbgGoZR!SBn>+^(4#<V@W$Lf7\"dU.=tB<nBJ3rkN1!;]uod?Nr.S$@dm&ApPPNBLMq:p,;Qp6nad5N$]sHDl=Em3GOEmOhqpWnHreDJGJ66S][GL)Dg[aUh=Fe053VFX:V8adq`;L0??,mWOGE9d`91j,,qN=4k*\\m1%gY#FAFl[^ElW=Si,!%3(V.YoCcn-=hW4fBC[]$NoHjG`8;H!GDdb$Sn(BPj\\bc\\:b_I6a5<j9pF;_`8Sp-+(aZNM9juV2o4Qer\\Zi-.6ACj#?oD<i#:)s96eboDRV&c(%OXt>&O_Yg4DmD;_apIFZDscXVC\\R!2J`L_7$@fn,Dm=0Z!.ss:l3qL2AGUFY3IK,s_<ZH;dmJ'2olGoK5OTIkY;PlEgR_n2SE=hZY&+*<0n2BpmH+?JXUqTU<SgYW^H_E+k4rS3cXl'9L>R0(:74hE?\"n5t_^&#TB3*&[2!(TWme<6_4D$(KBC>0,rr<o!8e+=n]^+CA5Q(=^gKMpoN+Hg//MuI]X_m&.ZgEKcZMNaa`rn=Bm)-Qh5Ak+CVHiGIIPdYj0*?85^5($KIeI\\%RAt<aamJt\\F2B[GEs:[c/9c>Z#\"@n7m`?n%\\!V)>B2+nf5/5#6IkUF>c_!62QXK_T3Yu-!,@a@sj?Ap2%791.M<(\"0cbZ)f]1[-=N_keJm;qE)N8qZsi\\s/]4Y(Ytrit:#d6)HYDg?/\"27F*UhDL`H[;4]'YoAd\"'_a`TPs!nnHso7oa^+0/91E$p+ns#]jkOd\\l0mRnoe#1u\"_:QghV.njA\"W[:^O:LgiudCOjm.9mo9],5Vgi^84q\\ocgmg+trr@@Zgh4MdFt_uH!,M<\\4'iLB+]JgQ2Hh4&g&MBZ!Y>As&=T@-N^C@MF51hRQ?/X0gO!b]h8Mc0@3F76m-r6INBteOWG+.A('U8F*UTG\\UJm^N;X?pAP\\#4,I.oVd^FJ!j2Q+$3+W\"B=]pHUC2_`bEBt-jB]PW#\\EZV&=MBC5DqC<Xc?+Q_&ALkkJ?[>8(@a:Ncp`W\\X+E;Bq?F+fiVR/>7qnhfo\\9B&nl,-b,1\\iopQ]SoHkfn`q+sS4A8+5_G[nc)UES]IJ3c<[-QC^[?fi]E[R!Yl*oT$4>p#F!i9qm\"2C]1\"FrfY:a4RgdRmYgjBg#YgoFNRPB1%MlW67r83b+p&(bN/KFrr@PE:H;HQ[b&NbI:aujbR`g>FNhX:%Z):<MUMM)0:-6_Xe1CqRR?*1Fpb6Y'9^t#!qE2!.;:a(o+[dAT*Mp6g#B[,Z&2bB7jR3ZHgS;ZLd)M1:*#d#Im9\\ej9M+Gc&6i@\\%lWbVnlik=b:[fT/HWKcBffJfNgUk7cuRO.He@Sm@Nc^l:OMU$b@.-I$a<Tk(WNkq4)nIe#i4K'FuZ>O$*Ai9uc%.+g[&*7/jmD\\_<Bqm,K_e$f&C9ZTbq+GA0`uUs$Paa[;r%^j,XGjlfd6MXJ?*S9Yod1W[6-hfI\\'n&L89,@G-Wm;S22`84D7h5HgSr^iJ?bkhnt6L_a2Fi^a<qQ\\T%>u#+U16%2&1\".f=GDs#*j3K?sTYO!cCR^dJK;BP(ZAJGT>:?o#N^I=0mocB=r\\,YoKD,n[p1`hG1.2MJB`&2'f.61gn)]2)o(5^rmtZ5tfui(KrBm-+4scTkDKRc8!2$.WP*\"DXV7Tgr=q-WSeaGWQ[sdqPnnG>bDA%/ZBDL_gec,V]`kYjP`g]]IJ!MD7hlj@.REsXR<-t#Z]i^6^\\M.Oc5L70;Bkc8@HV<8qLX#H04u;\"_M32HE>lLN:b\"@+YGJ)hRc@+jFjfcpLmjjXl_jp8oSOK,W]^<sf?2Btemrk1[g2thaq!>-@hqmY8l^Nu;7dp$+B'\\cTA2UMG4ic`J[eF]e[*Nu?c[U9=MXB;(f_NV!^nW7jr:\\XrpV3,u^O*XX]OfGc^Lo&TN@u_=HJ\\)1-fIWUQ$)QLXMg`oT?Z`B\"9/?2,?/\\9?0Q!`>\"uPKI+J,Gd3`RDGha2*HgeMW4g+Wan,(qTq)n*n3VN>m[ne8&djIaq\"W,p*<`<d8o9oA)dq.D8GJ4\"VCJ+%.:J2_Q^_t1/M\"n_KrU601ZgKr(B/9/WW:dg\"9f^fIhTO7<dt[dmW-A7A/kk*XC/LWVmYO#shJmmL*es:C-baY#@7ZQ*ROdgV)i4Ha:,ems9CXA2]AGl#N12>OrrBruB.K;2dj61#[DJPbmAM_TlYJN/S)dt%qH\\*[@E!':rbTnlk0VoG;g1dCe@^^C&8)J)BCG0()e](gO[0rC\\'SFToGmAs#_r;^;6naAMp\"X4@l=$+%3:_9HK5UG3g^<0;\\=b`Qn>Waq3cW0VpJCm;nrDYS(kQCasm%$Z&P=^IJl_frYdE6?K30c`t,oehakuqfSc$l?Z]SGf`FB%IJoM1BjUVHQmdI[m?65tj\\HL\"@c1j1D$Lt'**_]N(Hk&cD!^!X!3`;FG2k0(j^Td?es#Gh<]W-`Dp7;)NGB='OY9b+\"RObWk()]5CdK>;b1nQJ!\"dp6g95QjgVm#fY(=2?f<DtH%dCC?)fLgf+\"#7)J5#]rlGIb^@>=KN22=3U/3t;i8]%Vnm7U\"iI=`*7]R$leI=;(>E_:fL<>Z\"uo\"/S1>O?HTS62V!e8+():R?CeJ5ls=5U!1F$hb2.W+IgH/sL#WfX(`X'W%#GX4os_4QCY`%m]'X\\knZ$#2W\\Y#P;a?c#/M&k-2bL+N*^W2\"*GF8qD<mL8=^\\G@E\\!-8?(fM%&Hb:5H$_b^Iomrh92i4Tm;(ropT#^<g'?QtbFW!1:d4IO5Co[1CCQ+9d0'F0((HH7Z-1,[:tPrn-JqR3YM`eg94fCV2/Wli%je^omR*qd&UB_Yp\"'Vj\\mC`0#W2oO@AMK'IP$od@6\"5>'V:>@M(>=<kPJhp\"7]l^dmia9FG,a:?ITdk3I@NdpcMS[Apr`JXMiUR$R'T?MS@%PZ^C9RiWn7K3A$meP`Yo;p-f54>n$p@>+P+oXn[_.`[sk'Dq3j=ue:NmV,'kPf:GRF1i.5g>p&>N0d=q<b9YD,,f5#h;],a!Ulg5AhjO$7r0Teo#ZSm^ier:!WR=f60\"%/>^t!f^\\tALkoR*ZpSNeqF7A[rr@Ub\\r)m[Wd$Qcih(#1aR,/iIa.#f]pP@^YiKBU\"`CO\"M?Hk3<qSE?I2E.f!4+^lA%qsC7<W/#6h=YjHTu^m!T#NfrT7\"`IctY2]XcjAH%$W;T&2cPFE8E>c)(fl,ln$L'SB[@PfD!4]tV-$/kC?Sp,r4>C&\\15CL.\\0_]M^&kah\"[gH3?pbt^L/$a_FJ\\&3F_IH!6d!/7i8h4>GRbkr_jJEWM@.!K/:><6&lcRV-2LC(qK2Z;APRXQP&^%T5&bTE(:mA*Dc6fl)^Ic:%?i\\MpuV)VEJFK%.;Y4mM<Z8T;L^u<-j@e8YtTZV3as24ma&HDn6!<E3%!<E0%!WiH(!!!$3&0WbN5uB=EEIjgG_9q62s4RGY!<E3%57m$$<#l\\Q!2hBgN^R,4fKPHh6E,os=-[np(!s,i=70J&K5ohHh-ukJ,#sQN\"0?^ORJh[7:*5V9hI1@aO'tl4FkAc:\"C,E>X:->j02t/<.77)>O.a0O&&c7cQ3N2a$G?PobXb)E&2$+>,SgFUZ!Cd4Og%&H+0,X28+ctgaM$M*mnOB)VbuJ`,c1pc_u#gfIs`e5&:,[o?pR*_r;[IPcZ3L)@Y>$pO4>^&an-Ld5k?.+Xb@qT.W_`ul8V!oS0UP]@]JA03Jd`F&X\\B.Jj</QK2`[Q4:p`Za9T-Ve8c*S#S-rs8:NoF&*1VBIpa\\s*e;-1_SJp1#Xnjf`3MN-)>O8^d.QWgJXPF=a:ILTn,atVL&`83oR?iQTSE^OMkH4p)8S(]!<Rh8!Zs\\G!u^=]:IAar-\"6]S:*L=FWZD39LPuKEK9%\\f_!j+RLd)!:49U1s(a%*f<:Bq8+9aT?6i]?\"X+:LXGXa0Y$TinS5k6&LhM=?d.\"L9t%M#9g,o?jocN$8JBFkY4\"ggSF18*PMTht)3!#<BP&4.=V!-kFZk`?tWKF!*J!f8$$;FB[Le.?/CPsPtV']oBA*!/qH3rfhC70[u<Kf<b>+J:+[J.<-B+FsZJ5S:g.@PRp,p^eMJA.[mYfN!Uk&Ckh6Je3/Vqh.'=-`S\"S(BAD(,l0&gC4Nr5#6F#i%ft[*>(h,(.\"S#[@Dfm6&NU2Z?@YjM-_LZ>+:!Ea3\\YNS!T8cO%Kd%DaiJo?!Cm,hC`!j+KEMJ*OVts3%V$m909K'c&],#f.Q]r=Ij0sU^qba;Es&@g$5JX;:]iebXUnkK,Ea=4&>4P>i[dFC-%M;ViGjI-`#.d,o&G9n^T\\QFfJ#Ym^^A'M)M)I[*b\"[EQjunk(^\\k$'&oQL(-CE=$KudC`r^2cJAb8<JVZV37u.Z\\7kCu5C,6V2'`bHT@Baa%W%2gQ3#CB+\"5C(8rILYT8WF,PY-98cPrR.u!X'!d('Hnkn,O-N&g`*]\"&-S+&m$5\"TEiCP\"G?aq#D\\Bm,[aS(_TA`+%9=kN1PZQ54;isjM')jFbj$Vg?k7sA:PQQI4bCM/+?1-adYC5k+cj_kW!6WQ7LEN:JMha%]E.7=;&D:\"!N\"-k(I`p?MP3[u8+D.U4;KAR:54O#*,rbQ'%JeX##9^G5k,?,_`o='=2<p2!Or/.0&#S+!HX)_j:Em&W&-XM+=@_#)-Pl/\\0@=OiPZS=\\OjA!lP$cY!-!UJjmYfK!Z`9^$=r6$@0I.\"TQqRW-kPmi!2LY;+X=fkYQ/,DAJdOa,Fegn\"Ct+8<\\P,onc4t&dYA-:(D;ZC*hP\\!J@'\"-LMoGf8MUe`!P1PSp57Q.&:sDO&Q^ajm1=Xgct[fAl%W<\\&I'rl,X<>/F;KhO\"+c'>*BQo%!$JKcKS=q]((fg:0-<OufFu.:hEVR3/X,3iZ4n=F$!8krYj2$6We1U3U^Vi,?%LIl1C>t6_+*Vi!Pr.DC(Z&<=Fd[k>SKf$ER:pD;EL_]!q[oPqj5&(cCtlm1LPH7/uY_RE@`.f1F(u&X:t1L#3$G`QH3gGU%4E-d!C?UO?\"D?5[G364;6+ei<>rnq7o-G(*J&2GdQ*]-\\UDEYqT@%GPhTB,CjM;#!du(lKs9.64g4`PQQIjI!Z)8&I0M7d0\"rrjomO$`$)/8;ah*O#nQeJ7PP0?*[K7`[M/!MHjEhZ\"JjB%qE,/:6I'<u_>\"Kf;Q'bY1FJgqT_(OKB8A8IFLVP]Pd2-.1)6_i)*uUU9WE&L#W>Ts(9/Pf?%7VPQV<L.#A).\"3(OU3:]sQZnPM7OVLd43&X+\\!LBA#\"+UO!R+S8emN#iN<ogI:U+<TMG\"Vqn\"(/TD[,:MnF*^YkE#mZNEiOUfJGc5']J.cX^1C,[Z6dTQ]0J!3'BgNpP^k`u+&\"EY/$OfT-FiW\\[A2l?3)VT^4%BqYnan.$D1+;S(5f*Nr)@1jZq6]PpMN)q#6D,WeSZCMGk2O+1(cn=UK*%tm!I>YTN#7lEAg'_g\\\\=(9#U\"nq,ljZi/i(WU<?eFc#!4/W!aY%4J1cLC?n`dM!D3uU_odfZKI+M@_WgFg\"b)^$A&39>KSTp7:/ROg3#7(\\S<(Gor9H63K,,[_D(2\\W'RVkBe:@#rW-'89O:Mm@OF3Q`ZFuuR<77[0dP5/iZcFbn!hbP^JL*#]k`LrT/0GSA8Yi(2O;osa;*5!_cklq:(]`XuDM1:Z;G`m9U51lSF*n!!i-a#oR/pP^:cJLVK0Tlt$m\\5i0\\RSgidg)V9Hpa?.P1__5Usj\\5uK8P3#;pQK)h\\)^qu6W)-?ms=Ejr0U4/71OuraY8;K*<#Ej1O#6:eQn:AKg`\"JboUB!4Z&0>SB5TDlq&W$P2)@6BM)1q^8i\"Z7NkY'ridT7`@!18Z7#K>ds0e'<!)3>Kj*s!uB_F<u#nBX+\"k>Jrgi#G%AZ`\"rg*6/EQ?^_s**=&p*:`;l=N#S.<_^Hdt/qePenO!`(9dVnN*\"2o,6kio=\"=:&j8sgab+ODMRNrg$Z5!s,N@NNP\"bT;G2<<n?r&kES,:^2LO+=cFi8i\\\"U-!!hFb,;U=RJhk,nNI<)6SWEB2@Bcmi#N$?ITYN+(CHkY&kIPGI+A!^%3`b7oN[2:)%=@a'ki,>0a!QB#NQ4cTgWij$q[6'YQfZ1Q374'?Vgu\"oLofsQ3[Hu&kADp-pb+j?if=P\"<U=N:so?&4XNWqL(bj\",(sBT/i/S`!jHn`Ot[0$`QS>c/--nZ_O;W%*\\nj'\"^hm@Ta2-0XssSW+5jD1?n=Lt&9)`Q!0o+.3#8Y3)`YKm\\,t#c-33V8<XH`1Wjr5Y/t@k?OsWKeJJ41IJgpfC/sMG=+spQ3#c\\$EJu&DHL^#C8%E'Y!\"<rq)8]Vkj(C*fSTKH*r%7'1bC)AoD#L!YXO9'<]fG+6L_$+q2k`1bq+\\sG5)!rKfOU'&QlNd;uMhs&^PT;*6+dPeHM];Gg$BPA*]L%K$kUsVI35XB-Y(2hu[RHaI0`i^BHRQas&?5jUMM*5^gAn)OYo=5[!K3XZ!V1%slN$8gGR.EEd(p<E%%+gS$'S9q1!o.e,*25t(h<l%,D4o&0FpuY:/t6q6Q4lF5iE+O'1(hI%RZd0!CJ>^'+KSn7KKRtJQsiR$%kM/$%t8U\"q%%<!X:n#i/e##`2DSp3k,Y$:_*g?JcY@*\"@_7aBE4hn\\9u7^`V(b(:n\\_@CHt:0/*W+'/:_,9J2\"c:KoSOR-Y>\"E6j]MH2q]Z@(*o;8Jq?ujc<)413<=i1(tAWX\"/5r%;W0nI71eH#M(1iKi#U/jL^6QQZA=-!'\\R4Gi7PC<LoBbBkRZg+4i.>f8Y?n6,Q\\GY'4:mB\"G`L$J7s'Z&0lQ\"\"JaQ0!KbZm&BI[=(F#[Y;3g>RAc[u\"7f`+1PstuoG6%g%&/IVF^cRV_@DX%8kTgBu!&mM8IS^345id_>\\0ViR\"-nBj'+mT^#(eiHp]W4bil.TNJ22X:1CXR;jG49e!lT?bWceYh[)a3t?m$=XJ6^WT!Eci;NFE)Wke&5G!5Vb]a:?JDj9jlQZ@dL1X9;eg\"=Xn15X(>b3/DD\\Hl-(<nCB[`J:>[rK7P4BS'_cpU4`M0#(Z?MNZ\\KQN%uQoi*c3>YSYD9$EuuM.17+9Lj9*D&FY%\"V\"cVt&>2!LJHus`q!'pG.hj(u,,pYF2\"h\"R3)AaI.U32Y;uidE&E&F^#+!gD#fGo$'qKk'e2SHLMa@D>&8WL\\T_Os8!Wb/L#\"'^>,sj,40a3,i0c,XA&`>XaGif&I;#sW;OEpuf&I75ZgFNH.!/#j$CgOOO\\3ZQ+'P,qeEjV7M@1s!*<sTrY+<#VA+i/,L\"-cVC+:b%fJ-4KO@=^KK<<OJI>_$cZ(j\\Lj!$2/?T)b,VdPSa[gcU\\6rL[%U!JiU%@Aj:T@f-C_G^ppR=oSI%%P#s4,Zs,H_:SfG#>cB?LlhfSa8m<saAX12n,sTd)$Bj`jA8?#&#gK7i%^,R_T`Mq\"U>1$$]*A!#'^J\"5mU&;nka+:#WVub`#Jq'TFNs]!\"e'5EL.:>a;$0D7nOd'OtIh)M-L)&1=C1+$q29e6#$\\j/#6Qc+Cqu4.)-o(N^WtjW<8AI8A&$>)T-TS+Ci7j\\-.?`+rE9E1_7A39Er9;1\\^s#L:Y:\\0G/ng:iHaL68CR-!&,C(Jd.lV%<s9E(b:C$J7:M>+<Wp,kQ;PnC(;q+\"$d#`3\"!2+aa=4C%'boh3s2/VZt$oRaUs<$'F4[o5TWV'+nc.+J1rO*NYiska4^R0>bDrZ!sZO`ZXOq<Bq/%e`fM&\\83t%eGRb'P*\"F]j0F'ui\"kNh:#RNb(>W)R:^qcB),SF-$TcOP(&H1;_R</KC$pgD=d\";&ta_(Wf+$_VIn.cdjn0J#6*+/jj^b?*\\Q%&e<FO1HtJ,lV[4qN6E#>gO\")/#(dOp(o]*Wcut;T.aLJBb;!_8%0I(4$&d\"B?-Y+rZ7L6?#(3g)=IP.&%%RV1F1U,9fJ]U!Wu\\dg-CcckI/p;8S\\#p_=#CO@TI%>_\"SC#65?^JYGtq@+_tH]J'kYTH5e#%g4$6=X44Z6)i3\"J5LCqPX.!L+m\"dt1BRXA;?alB)BCp\\n3Mm'\"3I!n5QIUI+m]:\"=94J9%4Qh%!WciA!#c-<IiKSN+Ij@51T#[F+RjM;A-O>b\"2phi*X?cfKg5Yb;#\"21-Z1sJ]#+Lf,7T1d*:,!Q7KD?HXX/.ALohN\\A?YNnj\\B\\QDtu;5:]_&_TCEII_ngt)$rSV(GaK(b!-faD)6in[Eg)1B$l9.t#=.rI3,gi\">Y%*t3[Y+Rcm^12%YKQOL&o?t^r@'B4Q$2_4jctn5`fFf+Xh8n5fi.?_B:m<\"b[9d4Wc'^,fW-(63)H_=9B*X5RkL3'!X>\"5S+b4^f.g7%2&o50KLUY3IR\\7*3'19;-]:gd8Vk'#_4*&#WDqh,Q.X.#3?[H!-B?\"JIrG_Dub@i*n(*SX;1pM\"LqQ]EY\"hA^qo8(PqY$+Ti_VTOGBAM^d5rNpi$h\\Se#0?$NX)2B_2>Qi'g+fMM1E++l[BiYU:TJ!t)\"a7ndD2ULpW\\J?MD%,!_Lt=WG5sJ,o\\5JA]Vs<t*I'Dc#4]-U94DKWlsGJiFcJ!#R3J$sYUp8:Ceo*B\"3+RJ7oE(!qN9=9YqW;?[7,O9#:,\"/#XhUuJV?l*,fK`C-HHJ`[O]_<Dgl43.Y(clG@o*%<WS1u'4hQ;8&&)5+d-/5RmjJfJ@#gccPV@kEoj(]nf(J9Z&YTg4,;ari$e\"2U3,K,s`=k\\pMiYnEf3h&LqsZ.n4;=hpf\"!&>f%E!uh&0^MX0#EXQD#,E@s7ZT3q6ut`B&rIr\"g`\"N_lcLp!k>!.nEA`D1E\\*\"$JIub1&a4<fEAj#!qua/IaKY'i6m57!%1o[9/l8AuF<$tKMZs0_#p=hU@i*c.-AOL7Wk`F)q(P8r<,@`-J3bA3)'(`:F.ED8@3l&L\\-OPg5THE#%QY.U!J0SB0Fn0YO>46Tck6PG8!H:t%Kmn^Z\\/VRJ.5H_.$uDF#We><+W!['0a#pk$p#5VUD4%8!Hg4lR\"f$UJZ9sr34K\\o-j#G`,ii%N#:&='i%U#i5QE8(+;c:.J>#605kQ[U!Lt:s_[41(^jVt*k[YDpqLCC*#/ULB7oCQ8!\"_1!5^j(B^&]3E&fNur$7$*F\\H)7E$j#<\\!-!o/Ls`@j(@%h._I*_d5VLQ^3!^94O1'h*n5j7\"\",@oD(6Q+fLnOkZ%3Xp\\+O%^C0m!]=&5g5G,KVd\\S]!LeRF!:nph=ONSh&/a\"6$WT=;^<[(dMI4A8%@N^`i+J%U'@;Vk=;cYQ[sm#/GaX&cd_99EG29q$1=9@L3ME*^I\"=<^R&c\"oo?Z+<LRhC>c>35@GNB,,)gJ\"2Y*A<<;TgTRi+7!\"F&R\"2eOO6i[>u\"-\\7N-ikfK4+IEg5ZPT@#)L&,l,!r@_Z=O?[S@8[!(^d+ag8cC-jThai-5Zh!;\\tB\"P\"6<7%s[snH1;'7meGpT^+pqpb3D%\"9a0=(&3P-'>W.4!U*klGQK;E$tP0'FWWlL:cbVG56_+.#<8LsQ4Q$r'F>!m(3I>GY[I:D5u;Mp,!&?(244\"Bkhq%-`V]`>`)&Iq%_-T\\TFlkR7L54a0[PSE',1SB3[uJUV2>i6/5R79Ae##s/49M[!';G72#n7:/7<O$#>so[LIqf6J4G--XPc6,\"eg.U;S^f`!l3d:GX-AS\"7a52?pL51+:\\kd+QT2o+Z;`!24tFi!T\\hP#V?Sn7M'*<0Z/oh,60)WJ<3Q_19(J3';LE24G+1rOV@jW\"H'JrFs1rU*B28oj\\CBrM4cX.5i?$0huVK7\"9H]]n,f)7YeV6o.#7uR%M9oeL>j;mpo&id%:`J!n/rl^6:'P&83j2Ck'2t(O9<@iOjZou>D5J(U_s4B8;NlE%K-W)JH?jYj=p*F\"-OsE!7V(##a%]@JasD'$j2\"t!l\\3DaEB&3-.'a6$kAL5rL$\\1U]Q'$!]#^&6BH18W55\"$$!@7I:sf8&&VNCl64AASA*O&EJZ=51%7*8J66JT583tlOW[J&WYiH%^#:K]eK<R3R\"oniG!C4\\uESt4e!>u!T+:o>-+NIp\\#3#i^+:WDnK%_BQC_$_;#UDZ`Tb$78n6c5?%kogt!JgjZ7</C0>qeWB0K'>u\"=d4QJMK1bh*<D#2up.4$4]=GO)tj3=:N0l_Qa4VL[Y^!?tfju6pMBBbX%=_'UU(r9IMmbM\"!c^QGbbN\"W5@G9^&Ld,8C>!:FnBm,6<]Z#&r2q.7RGGoJ.Oq;,e50qui.4*<:=D@MI`aJ.tbp!!SoM;Lglo*OLG[7KEc/,N&hMVuRD00sCg8T1@i^dt$I!OjF+J*.S,V(n2,sX9!$#)dqlM*7/4%*f+p\"#([Tc!,C_K\"6M/Q_'mJe!r!N4*RQ5h_ukqQ)MS7mTKV0?!^RBJ?n#=]9/?i=rWii?W%]%k#&%Sa:gaNS+Fo\"S)\\=,+#D3ir#MMFh`2]JN('*H(#C8oBTR9]P!+_6F!GFefiLheEi&rqY\"'?8-+Cl%hOKn'WaVciuJ-i,BF9#\\L:jiJp_DGL/W\\skBZjpR7KQ[V$#T#dr!#6XAJHP*C%Y,*2!$W#l/-,p)6+DFI1,o8L..[NA?icG+5?&0W\"0isb!!n8hJf#PJ!)N[KU^eO`;1lYp.rYu=9EEM)!_rds3&gs\"5R^RF*!QO!iIQGRJdB5<0GjhHWk]J47M,G,!>C^#?ngeR#B5Fc+TimdT[jf#St-0/(,19h\"FsKQ@?RnS*5VRr!Fu<pV@*F_0]I\\^5mSA1X8j<W,T=H`'gKVD5]34t0k#[/#SVm,XG%U)LOg8_.Y&&f#RlZb0KUig#@U^;WhM\\nWBg#BbCDZN6uUV,+DborfKbPFBN=V28jjuAr($sK4;m(&':pV*435JF>QD=5&O:RL#Rh%BN^Qt\\:f&LTK@nNb!<iU.('Hpn#^A60?k@W%,4&aLA-3YqKA3:(;kf(W0TAhXiee:G#WG4M+ts3H/JB79\"!CuN(fFJhe8>a)09Q?D_ubM2a?1M7*DTJK5U7WUE='GNPd(7f*=`DW_!JiB$;?#AkSR\\mUk%AnliYU&F9(S++/6OXN]8-jLk$lbl[TG,J2pS2?,Qjj\"2N8C0FJ/YJ/g,(26;I1_\"<S/P6A[c>Z`h<W9G9%5VX!lr<E`:+Qri,5q3Ds@\\H;h*[!uXNXUe!TYPe<!Kf&Vh&-48ZiG1L$:KN4E!N-<&tCS?\\#BEB9K3k+5s`D5!R:[3Ko7pf%KZ^-5R_9:*l)68'HlHB(8bJYQjtTV?m,Sr!-<Z.*Jb>'M';p1BRo;$<QG])&>3AO\"=#$/;j459#HGF0>D%Zi,qg+&E/,Q](]b>#UB+hSKU3ng1(4\\X*'o.-J.Nki*&IsG5Qk?m32M/@FJ'4pJOC(a8$KL>6f;AQ5U^;6\"N0_8\"CfA!$_i^`j:bS@):H;t!!+f=^bMTq8!&,\">9TXi%>$-](b6_%Zq(0<\\H51;Jb0s7N%VuoK>lF;;NrX9SO+_*)@D6b:'_(RM#kq1\"/#la!R/1N'Ia/-JH_-77\"CqdoKZF?#LJ%p3!+[SN)NV:X;qP]5Rp%9/ri2m!PL/f;+!STqEYX&#DPP2Lj=?@LiDCS(_5LM$4m8kFW3S2V\\&G73WR6VJFPS7\"\\P/8&*=L)K+e[Rems(/N_7M&\"2UapH5\"7_4?*S=KEP-U6nq)>3!/%=*C1/`!\"ohHOTG\\1\"lKq/dfHk<&qQ-$6l&>sq+s6T\"*N[U;63=XKuAn6!XrLfE'=((JtZ25!)e?VAcXB6crRRhH2rSV'NIsF1^37@PYbZr8?BZ88$HA>3(5&XpWeFPAS>p/L-]Mbi(F%e$j):d/;OLd!<BnTL]bbF\"X\"]eKKt80\"9JimO9;^(-\\9)J'$Upm#&lB6$K?-2$jQ>HOK(jUK0`=E6j#CY!3XBa`IK`1!/(>%3T)G_-o\\C:?SDP3X2##=4\\d+Z>LG&-!6@-(P^uj>/-#aOhJ!3#.29b:N9N*P5m.5FUbDiH+S#dYQ2r34a[+Au5R'M0\"^E(&!O+6^lmRN$HGBr?^n(Nt+2M>!-p!\"EJ=2f,hZ<6KE/p+^X@Gg\\-j1#MO:Q$G(WcnK<7(u';M6Ng'Icus-&'Qb\"!sC'J,kW54:J2c\"r2Xl>SRK/@\"TV6_G,si@=W>9\"@`(d,(OJX\"Z1Z/JB2*u3@5#d\"6@105QUu&5`riI..@7:XFrQ%J731&:`P=b&p7dp8<=u,(`t4]Y]pJkH3IUDMFpHo\\1/E4'I(g..j..>7R79UJ7/F*1t]a?KZZR\\:bY.PTZh[(N)AT8%KL`'49^=^0OV\\`'g\"JXkel%$N8S+91''aM9ECA47:VF1!e;bO+-ZqkPXL&,+;GJ2O`1E<:mjR2JllC)E,?/<n3Q?VV%oXqQ2j5_3j(@f\"K6nS+Tc6ub()`b.[JY\"5X7E>KJsc>#G\"-o?l10j.$L3Vn3DQH!5=3k!,]U4\";Z+?H9cd!&M@K-%7(#pbQU6FW^&HrO@YI-^^W+)\"!2C^5UZkl9]-C_rWkNoJ>Ri!n5*oQ!&MNDM?O74Jg>qE\"51fK!t2)Z[1\\m+!(3Io)'Fe<3!52j$m($Ei?Y01ORN<&#9!U+Z%2%@7g0S7Ools7-NKYZ!@UB9#'C2HYX42t&fK>0o`[2VJ<C$Vm2_r)!:,RI\"qLl-BQtF&O`GCFVuY3UF]ej[&hiaAkRKVJ;bT:\\$O`&6&\\u3gD]mtri!EkiYo=7866h<,;7XS8I1?NjUunSBM?+,Q_#SKn!;HeXWLJEqK\"*fPn6i2i@0d\\R&?l_\"=+kO#^`]K[#=SY^!CHjNJ-MDcL[bCcg_^MllL65i^]ku30J>\\P?r(Wj/.d]/KS^RUG^'H#\";k\"d!$LmT\"DNuH0gbpT-[7fd#:2_K6pqRLJ:<\"Q)oao_-&r[j;G=tnWXn_e$\\1MXTS*Ff('3>9n,eUTWjNBF5WA`TJ-$nskq35Q6s7kg,^KHjL\"?V2Ui:k^jIet-H@QG)L,U:&!VAoff`76F&rH*e`BXP0\"b\".AL9C`TG_^qqC3hob\"4Vr'K[>:uU'tZ7FjNZ%FNf;nTMOnc5qihWJ2/6ueJ84dW\"8M&%fh.\\L_r?T*eP2(*KRu9=(!^iOTjrVJ]!\"N[RV;<J\\^e:0[p+,clsL#UZ;gqkK$6r=%`f+is$Up:C(r+A-<2>KN1PX'k.;J;KtYk6s0^$Pl^5r!\"dL4>8a>h.$4L\"6ic]Z)A#/U+EpId!.aJkLOau7Y9Q=<?NVJ#ZZq((\",+``Jc2VM\"V_4L]IX$aO,T80TG[rcF9eKST+US0:h[?EgS5Da2'=H6JJ;W*_'),?+B%GpmY4LKGS-7p$r@L!)N]LQ49/Na!>#5dh'<.XJ5?hiAH\\Y\\5Ve/sYRNiaAJHNlJ3[+V\"AfYc!.SZ!(1MeL3!#=0&=`iSI&?rV\"-V%4\"%WjAFO>U?n4j2j<*]S\\#66boGR2\"f4Cqm9:\"2Qcpu%C44KAK46%okV%Np$00Z)df\"\\F4ST`gaUn0VUF_Se!cW$$cQ)0#Xk(\"sC3#&Rg!\\3WP?@3c+DN!Y%8\\0LN/aT2um(BGb/+EX%PUfnf>*`E&1J9A7b6U=6;iX>g#7i_T;Z@GbZ8k'r<O:#EROK+\":_/Fk`#M'6e8/9&`&Ao[q5TN2l4>IF4?4?T3'M(7n#bdAu5g(EL^l?p`fN<`f\"qpV0TVb4'O?F22:dlKiJ/.\\W+92MEJHQf!#m_&Ock4X/$s3K1b43>Z!6hJ46UCkYO<MDW!geGeLBiV:5=#>.,K^$\\0HhPKiSX]h#7s2Cal*7C;ug?oE!,/B('oCD0]4\"&:l$<^J7*s3?k*3`X?p4n\\%N7q9.Q*@!SN\"!TIPIP<5O`liP>q14:V^J!.]]`4Tm89\"C'<,jUe'f+QCG4!'Z;F$/g#Y60+^lC4cO3nIUO&\"9@tdA:6uKnbNfCU^,rcFCI3@6O7(a!/+%Q!WjKl8YC6%7RF'h!2<lO?5&,#mRUJ8-n<:<$%YKPGS*.?\"da`@J^/uNLhI2s&-.EG5YaRp\"Fqmo/1*O\\V&1(U5mf:U:lm@B1Cl_UO9Z>!YRD0J2'`W?&0-7o2'??4&tjQ*O;&g&o9%uTJO]_4!.Y3I\"i,k3@2KG>!;Hs,1nY'rL,8p>`\"19=\\Zc1/#n)u*#ET?d?a9``\"F!6V#R0u0RRn>$N*3Vj!/@0+YZ1m`3I=L)!'OKdo2mOG;'6u[PE#i*pnTkNS.C@#!>t]?\"'%tpJEQudlNj:W)+4fEY`B2&/;OR1#7Cc'=r7=:O>'T=63g6s4l'Y5kVEdk0fne*'j%/&!Q8FO3Z%lYclHRO+=WshK`ll*,,W-[mN>\\4%:IPe!I+Tj!-SDpk`?<#0Ss0B,*6)$@?;ZA3.M\"f80B*^d1D6RAH@[^LMoK*kXkgl&;9HW+bBca!$M>=X8oI)dASSRLu5uXQ&q)16NBjc1-bq=\"-t24/5,XY-Qr#7:IH*FoLB3#jT)RtLB&LF5V5>EF9EB.WuWTVJ2lK^2b3p3'eI7C%!rF5Y9DDaJ@mQ@C+)mZe00o@W=;gGImsKi2\\CV8BGJ<fN5=>S1P,_f!9rnOK2l<>Jop,WN<^IB5G?X>\"<7FHU`dNN#_4qfnHN)HYV+l7'D.B>Z-WKlL^B1D*s//kbr>cuY_3&\"'L4(s%\"M_BTah\\D\"-e<nd6Rp%+EVQ0!l,ilPQ:mh!=Yn1;F7(1'EMSQKP4$\\_SG(>i#DmQTEEuN\"9a)PFb4]F=Fp#c,QJ&U%#5rBc8/j-nkD@c1%p-Y`IQc2#Q2KZbubNcJt[dV#X*\"-+?^bj.!$(YKEqY[+L@gGgdH\\NTL@$-5R%8kO@MTf/5R*0&0VB$*!Je3oE5Ca7e$KBQiiERLu;,9@tm<5!7B<D+Amh;T(7XO#UjtJJ1s4g9F+1H6GP;UJctbF(o.2[L]`lli_UX\\5U[b'LWBgA('<h2Du^8M!9$?=\"RmZD\"<5!.!<*$a#TqDaA,u];$kZ,;Yu0'q!'\"?g3r\"O,j:<^?Je1#C\"85#'%Kuj*,mK!`%>^)R4>23m;2?CH(.;/!E(b_ckrKeH+NP\\#TL458r!HOE!2t%507h&#89>P`$BYT]&Hi2%!9gA6i1LF^6(hK'C*#VHQi[[#!.b%K\"\\8oZ!C/mUkRf6H$`!d`;M(do!^I;466\\YsKNO$AAqLVM,S\"5:!YAofP!dW`5XRO/*ejd6dY7<dKfBe[\",6e@&JBh?cf>,B8/u#FE)\"0%Zi_EVSer\"D*8)Kt)$i2907\\%T71#n.\"cSQ0!\\4B`NJ:c]@Y+\\-^]U5l>*1R0LN\"8g7q&V6Jg_*3!2>'s6%T(Q<!S!L!0VksQsKga!>&iuYm1OH_Cu-(B-96*KN]OQ6U9[4,mKasW14-u6WBc3^]@k/L-uH'O&uSq$BP?9!5o-on:V>`C'V-Jj#IMg#S/LTAJ.-+#Ie(q;ZP_i:l)sS!B;25)uqNe'.58j$1g2=fUO*1$<@o^&1FJ\"4h8UcXp>TUP%K5Y'qiMS,K_'(!g\"7n(]tsY*%;X/R%o7g!2-Wj3?00^.KrclBE5\"g1^+JP@>,[4Jd9s=!Q-*H`!/:+5QI`6'<a`GNW]=j&quDJiG]#'J/3eP70)BKO?'!K!OkT.@-A>b*$bRm&,^]@!'ht;T\\^Af4,6+h0aHVF!$]Pf5c?GC69lW(Ll`Z3\"K9BG<5ShAGbB:!+rC?\"<(%\">J08G*(dYr,6I>QG,&h>u`\"3l*Jc1rE+38[,nUS];%IF]2AHiYQ!V.NCBP:E`!`URY$ii;%g]<!NUhD&*!>q41+t8%\"L^^%u!!H&A4TP/>UI`j:!,qu*!pp11X;TA*,$5\"6a%%6P+<JJ\\%WmM6[#>Uo!/BDJ5QSrF/-pR?;:$^j!lc?2!\"N[M3]I*^Zj\"AR(l,h1*'j!<i(Q\\W\\dW#%`P[]KaoI(q3\"F\"?\"pVpo!<YaC!%NL0UVupm(bmj6%#\"bu_$mXNck88n+9[93MIG1#&J*5**!YX9KIVLOb_Tem(F<HMQ%AuHK7F.,;_151JWMho_B;?6UPFC?+;@)2L9LkJB[BUQ^^eD$#?V4#iLUl+.#S)RKQ^81!tbAB&sEM,BZ`XRbW6%A^d)pSJ&4KK^`R5Upe1Yt!s=+.7:>oK\":&TfdfJ)<obN2`'G\"/-UBLWPd/]HIGpj/U%1>LPAqM=)oOtbQ'pp$[TES`A#N0\\/`gAe\"@HXN,$lD&S*LVJo3F3(C5j14:)91)063GR_J?V$_SKS6g+EVus97_ZP(eP^@$BlZ9W#DUecic6-pfJe7^_-YG!-CIHJ5>5.lt\"KF!Xo2B8RMiHUTaaNblePE^aVGQ*0$C\"!-g4!!IuuS`^.),'0rKe*<c]T9,m'p#WrTI3>$o?!%q\"JWX%ehj?ZaM#Sdn9W8KL##bVGm'aS6r*\"!%(!Q'E>TZ]>&*S3%X?tc)2,/G[B5R^3a/=Jir$ug_`;$.@l\"&]:0\"3/07L(4e<J3?.*.-Pc'iEhNrEs<B[:I0LR0!M!gAd^$V?k39e&Vg>h@ALO;#t'<CZOBY<KF\\DbKnBXsj8d7T:`L(o(Ea9Fa8cR#G(Adb+S#^<jtNMDE(GPqBSk[+d/=X[&4lEoiT<L[eIcpD(jFOl!-Jhr4:itH<eh.c,#hB8L_W<[&=@UGL/<C=,6;mK$k,ZN'EfEV#Y+kQ&qa>;1*q_Z'd<k%AcW3gL-,Z,!6NUh^b??*,:Eo@\":&EL!7X=hkp?QBj=E\\;lD<eF$BRUT$!%2&apK=(\"2h>FP$%sM=<3#!BFYj_:]uP=4d#ks5d?+OA0!?T#;gCMn-B%p?m+DN^eXqC:d'=C@gO7m!B;3B=_O>lE((m!!9/hV'8%.S:T,65r>:3k'SCWP_#pE_^kTNV'KMfsLqm*O*P)`,Ql)D#2B[YS!.f.B!Q59K('%>7J4*cG#R\"'/G[Ot^!(:4HJ6p_1\"c-n-$jB1P1mA\",!')T]5WZ]<$%SrgN5u@#^sJ`.+or74!$NJ`o]?_c4(o1)$03+Q%jW+r8;Bed#n!.&GQ=$0#7(<8Ld=E74+TJd+n#C4J8cVI%qOi42(SacWLESl+sO-NJ0a%akTCieL_([A!lHICf.k1Y:n.R2QN3b>%k&5q\"8m<^1.(c+!mES/1&3Im5m*dQH&7ZTZ-.p]$K-Ga_EB#f.gBbhI]o]3LcAoMU\\oY.6&geS(_*HpK*+LAiP;N]e\"C57&0=L_)$5eR#R<jB)d\"[!0J\">>0a1\"]0uQP>I)%lGLt#;]!S@Al#(W?[f`BNo$SeCn,U`dd`#(iP!\"^7`:r#(*d7bY@!'90@?&X;an;!qGTn!-\"#Wc\\h+@&u#$E1fO+c;.\"@=UJ!15#c!+QsA];%?ETT)f\"lO)PI(!+QHC!*`:#J-Z?$`K%ok$D8RjdHE%fU$sISN',#g1Ve$-5UEoF-UDHs%]'Y#=P3o^!OMh9b[)V)LIONmJcJck%ST\\r+Afp&ZnN?t7Y\\;X4Y\\,N0FC8\\2%[\\4K$Y$\"JN-Rn#:Y2E\\2T!O8.kui#9X[GKa7l__h&QS!UsJO.],=f#GVH&&Z@+R+UjHb7C#2>0*?_ac30]L$N3dBJ1k=2a@N6QoE0_2^q:e!Jn4F4!Wtpmka2iH\"2_8_KH5e5&3r3i#TtAQ,8:FU*(g\\]?uSd`+AdX8i-#W-$B5cGN+B'o*7h>&5W'i%I`)S2J:<+gI-;pA+C,NgJdn]pj8q`SL!iFNTKpmYK#42l;0bDq0=#!<@mYd7$\\BR[@$ZTZfEMB_CW%,N(GXh[>_jSs/4aO^.1/7HKNngc!bMJm*)N7S&n_[SLr>;k#U'-IRg9$]&*s>A@#0)`M^%A[.M^;(K<-eh0aO<M-WNEP-ijV#4Tkb[\"r77`+<mHZ1nFak+[@JT^cDbd\"k=_N\"8Xl')(9;4YrVskJ-7<c&JUrB!*W2;e\"B(:A+X2_Li*q/Ih4at!=Lq)80aYI\"-.o;W!X@HNP[)uT*TV9GcM0:3!^#t#3[6@!efl[*$GELk][jM)?Ylt5XC'r*>&:nci_B4Bd>+F&YXLQYJNC3:k7a1'I[((%73?L)V?TOA,n$6+AQH5Q,%)<N@5/75Ca\"B\"Xaj'^^rd[!glgNA4I+13=#]&!)OiW!MTUgTK\"ER4&Q@O5_k'tL^$8`B,DZ1!pYSXe-T<^!m%;Op+V;q%\"gpA#dD0*ECM@`\"/$!t>4<@?)=7D3$3<JQd8-Di\"?Jst'JrC4eM7>=+u_p!!#ViR!K[qI5Y)<P!5V)ke6l*lIj$%m()BXH$]a]b5Sd&7!>+f=\"b@!jOWjfJQiT^>5o^5a\"bChN&nEBpJ>A7I6+Am!+;R:(#!rkk/>_9XW,Om\"XhiGA+bh[c1(D_^#%.MN0EML+JC'kj\"s6*]KiH1pct4ZAkYT81^_I+V'X[q'49:`gd3(h.;5kB@U4=4Rcln3tm:%*4!Ra(1JB/!,d]`mO&?qsN+2LL\"+GbtO^_nO)7e21c!lkQe<):TO,A\\O-lM;e<'Fb'1O>\"ei+QgbL3=(-A9XkB#>C`Uoh>dQ6?(_I2i!^PI]Ae?`MkZ:DqN)g*S,d:h':K&78I(LD*$GQ^J2RlEJcLNL4:[t@Jg')/!94'Z#UmJ1d9oOrBXC7W5d<9N<Wl>pPJnLMaE'(T\";_Bk7u9-g5^\"@PT]S'WN-2]c!4Dk07h@mM&)]l%_C0FJ0Ms'&:LJdin/cZ_4:hZ!%tjr@+?P4.L_)>aaIU[C]a,Ju!EF(U)\"[t<ecdp=&HK[[%)>OA!7;?I5Qt$c%LeKY+TVSj8->l\"d6NC&cj+p5UFTUOSm\\pdCI\"X[!ZXZL$'8s;J-.5CHk?@SE4199N.>M0!P5?5(/Q,*/%?[A!T<kU@E;=I&TuH+#=/6PJV-2ooK]'LHltt13.N-e7fjA**ro\\$d(hje5WWH[&I(\\N,\"Iaq3iiK54X)WdPE:l/MaJ:2TpU\\UVO7IY.:,25;uF<Mb+9.I&.'-B!NTo+;FVlMZm#([M$98+?lhr@G`\\K\\+S$Wi2+?/J\"ptnXjG5o)5VY#GO]Ii^J1Vp0!>K&g/fk!PC^%W409M>-63s6G+?LE.5bSKG\"b`%(/1;(ZeUU9V&@6luVguLS:(.5j%)E:N,)d,>!I+VGFoW(O4ofFd(^\"aX\"K6i3=$W@]6*>/0K0TtdK*E6S5p/a^TFq>;BS6cs8OEadARZ&X5qR]jGQS*oKRg-E044e\\ej/Oj?n'`j)F/8A#?(]J3$K^u^keZ-TL!MuKn6IA\"dJ*LYZVC,\\4Zl[kZ.o'+0larn4b&lZE6fA7=c\"_'G+^Y0L#_k1'-kM49>[b!4Y:`L,'K3?u&\"VD1EjM-NHD7X9U0VM0q\\-JFG9-.fp\"YbMWMR_Vb_G3SK!ES\"P<dK\"rQR3&1Q\"6!/(H<@3m)%<TZ78qu=F#NM0`/jY!s&<^FDc%APQ!RW\\'!9)90*&o/dkl)\\C+ThcIJUe.3#dXdgVgrkE!TH]T,6=!E!f0GQ']FcN8Ji'?/M[J3TO8E<$k+Zhp&]l>+qMB(%1D23?@eat+0$`E&cqfYX,)0=#=S)m9Ob0?;[;6B&@#4r!5XRI7PSNWW!WNmikL'/0*hSD>)>kN^o%b>+CLidLFWFP$jT<J5T9.m35D3M:_j4r8ANC<_AYlRK*\\2.&`A6h#YRDi1C8#\"J,qnH@A)8W%01UR6jJ;.<'XJ$#F&rf\"p=tCe-At\\++lg5k_KPoW$6g%\"r3(\"BKl]o=[;PZ!:g-mTIA!n!JQ+?NWA%ZpllBLQB2+IJ3Lgm2Durm@K@;^K@4oC\"a$sL\\o3[>>Rh,e`/m7efE0t2U4>:J+>P63KEi\\==969,9;.Md0aZ2L:#m-&Kr\\t4+J`HP&XregTO\\(S#HBa2M`;lbcjZUo%CSP.V?[7`j<4e?8KAE2L2k=h!4>1T?rILE5QO.1)+XdjdR0*U5i`VG&Q0Hs>TQ6d\\L%?NA)I??5U\"Q'U>l;g=<IhL!SGC4#6:%lWN?3O0a0$=fg#e@\"$t<];3Gsg\"-.9(JG1<KCd97FquDFa#H/t8S;=rli'JKf:^T19=<P;e%jadIIbmW:cj#jg!6HWK;cBq+hf:&[\";Z(bV&>\\Z<VZc:O!?6g?jrV.8,rf+.&^L(3!G!#*<L,>6qDtd`#e6e1#OZL5[oqA.M;l=\"(a7k6NnTbOp!fg$=4$tD*k>`n<2C#*uYJO1oP@%i\"-No1`Tp*Msu;e!.^24O>.`*T]IRFd5`a#J)#ALEeGIS,Xn!V!fG^l7ppuf69#R1!TOkY6\"C!;'0dlQ)h8gY5ZkH;kZ@qP!,4G;JJ!A;)))%g_C1&abT.,-+BAa7@KW8u*!Z`l@,QRT-c$o*i%iq*#))#p)3I2c>YcU/TG4.$!jFI61'=4YAV=;(8^!\"\\!Cd3:WPLD,#nKKB^bcJS$n2202u`l.q+LmY'SNCn%-`A;PYD-3&-jAO#m0TZ%N81K:af1kjY2D86j!M[#:'h1(aoH=5Tk#nM?&&K+[dFU)hJ_(b8.f+iup].GQJ+g7\"IXcm/_ctZ8=flS.T??-u_4p,\\0=$>i[1G_B-jUatCIr)i^s1!r=7X5\\/4L#]O2Ra=/PL3C\"_C8h_ng&;2Z6@0?H2\"rBr5#7Nj?YnU:@>W*Q=&=!f4$j0lk-r>GFNWF8N)=B0m*>OTg\\u]WN!s1L#ZUP'-OEbOpTgT_ML'&/-NoUHJNg9YP&g-1b#`E-m?NbW3!6a(='ID03L`FF-AL7Bf'ClP`![\"(A$6U:@9E7,kBaltP#\"W^NJf7<KSIks[0Ru^0mM7VaP\">b<nsfqXLnI;VLi?*!k9*7rLB7H%!.ol5FeAf_(^[(ukQn,-#D@=fe%cIS_N`,]\"pi?p.2e4\\:f8,g$8;H:+JoGIOVADC5D\"s<&1>7E;P)iJ\\=nf<aghQ[#U?-1OoYYh#_sT)^k*Fli$&3o\"->c-!4W:EJYY?$#QPDA8AM:(!$Hk%#f(LB0EIK0./U6rKG-TTi50\"0_'Q$P6rO*4Ee)sq!RV3_#_`=F>c>LNN!9<5+_D(sb!dp0/I\\'B!QV,RIXil9\"*V&!Zml)kQ2mF)5=$%#4]nCUWCDaOKu!p)LlA<b30c9ce.\"^B$6(+<mmAcgTEIkT8?kGT_DECj\"\"AaUeLcoFR8@#deARJ(#D3%n!#m?eW\\@$^#\":n471);JEC?Xo\"r0K;r$2T`!Dj8VN_$/i8Y/E@_&OR0'EfQlJF\"B^dXh0=#Ef'BW#\\A0k-b9jIKSi='SHr]b6=$N1_.>>J\\b`@4#%Hm/jf=6&ql*n(^EC#M^h!r(]e*Fq7sf4%R@fM&f6*r><nY<6n/8H^g:L[aO+N40L>u]!<f8j!*C(a&Hb%d-;XbQlQ?P.N0-Q7!!EL)1'!mI5RJ)ibRQl@#0@Dc@O;)+Oof/'&^E1_En\"!#W<!8;^c\\WISJD=K!$;OR'hB^W49;,UE<.61)Br$D/Np!s:-_PV+QFQ<Qc>uhK7PEN=9Q\\f/(=:SYlQ6r!U>6qKS\";2D^+-?\"qkEj6L`+5:rK;EJAR@<$hQO^!<Rod$:k`L0P\\rq!'(&+!2=j,K>=?,H7H^4)0,g.O;!2>%LJ:!&_tY65Q^35$P9g\\5l`45aFtB;0E<'oUa-\"1j+u5^%0V66JFY7a!,NFl%3P[jkV8#;K@1eJ-\"+hHp]JAg[\"hDU:o$,QkhIe0*X5@o\"DD\"k%T<WH00gpkIZQC2OmkG$?S<<16&;0^J1:\\t&;,Q;TX58fa9)_=fo=&s\"[X=uEe/q#atAc<AKeiK*@D^3-)`pI%`L,`#a#*QplM0lir]>5fE\\+#79#Wci;aK[\"7eO[#UU[J3)Ud<1f0K[!:XA'TkOK;6A.W1J/sK>#XmSe?31!)OH;SeTYSGLJ/T<XjUe(E$60%Z$3sR]!!G_>TF7J&$:#a9$3l'F#+6(>Y_7iVn9f17)$cH-!?=ioC^14Oi,aGA82u;)fT.GC5lD+F!D\"VpOAZLL.N:DW5dC_4C)N[Q!65<e'KEm<+JI;*OQQasog4E<&?dMo*<A[I65^W]0VTCq4TP!q3rCe-!*.us&/<IkEh\\[/(IIUgUG*/b#R!4m5`\\0TF;6\"C;'lRo%aP+__c-blM8G3L>QKCh`.:G\\!7^$>huV7K;f.Fo$CN#%V@i$b#n5IF*!8/K*e4>JT`f<8?n]EY\"qZt;<ko-0oGq$Y+BW:'5mmmZ^p\"g,6$iY9LB?FS!!NA]+Ef\"q^jm>UW\"b.W&6FN+V;MB3-k7M[K8'CLA?8$;;3aS&U&Z3A(/;TJU`U$J^l/Rs\"EK6_-kLBDTH>#$K;%9E\\C1F>.?IPe!#WcXH6\"+2/Eeof60bcV:uqR0\"Gd%o*`R(e!bK/XQjeS6\"&YEuK#!Jb<%=snMAO&>oKj+1OE3(Z'aPc\\5[lHe#Qk^A'NOXB)S_%2!6(b4,=0[!-NS(?$l[?/1Vh1);nsA*cTjm1L4J$5G-%,8KNo]e3]ma''FG/*(,-%k'Fmsd$B0Of\"4b3JJ^FB@!<iTK^c3#B+rdkA<CS/b=9*Dm+CGYoDZTtE5RB[U\"W5.V5S]tX7hh^<=U53S@MXbMWF>rPi+5TTZ2c+h5_*7o!\"U\\KM1'%D=p03ajY6e9i$eF<=iAlh6F27EZ8.5\"&B\"to'O`:(+qIMQ,FC2PA[)6O1^@$r\"i-441*EGb!lTU`&J-m_!$DOJf\"i$I\",t;9;iN\"M<e?`/!+nu:%n]EHj?jE\\L]HAk0M)h+d!Ucp2ZsJ_:`'TD!U'RB\"L&Li,QnY]*saV,!9J2->m(@d)T*CY!C3%WOLQIM&:gDaOa72JJ/A9=8cVC:\"cT5b5Cd.KMMJbF;%*Q:k$U]X#6dG'\"+qU!)?U.?'bQW4Rgs1c.AZ&g#AXk\\^gI?`L.,P!9S^`E5SK)IiJ!I:QpCbo?k!YSL+!ar#!-gU*2sW66tcpYW!WX.\",hmB!(R)WjA>nS8#(e@0Eae$!3%.CmLXoZ@)PVGNXLFFLQ\"\\4$3Hk'!tar:#!n4Z(d/JYO:+qD%&?X+-HICK0H)FV`WO$j^tK>\"M/#M5?t5?@a<AYV!1asWH:W?m%?Z/,=j[p<@+YPp9Mj-e&MIk6RT5AUK+j#n\\r-VmCaKPj+SIRU=V'3V)PAG^76ht.5ZJQ'E(DecB;(+q3'RNg/E\"hY2M2@I\"S;i$^iLh7LB)5&^bj,sB1^7^UcY7p:Kp(hRHQCE\"+q/16Kmo&@.F:H'b![m?iXRP&B#P\\%1I=ZFogTq`\"$0i^f4Y^#fI<o7)3Ili4rcGJ5MON#,s]k\"Z2Tclp0oe(be&S$D<\"?A],(6\"#BYMAUllPIKLc]irRL:!$D7CX+4USOC0==X9G@#*_m=T\"XF+<fT?XLq#D*0&ck9HN(5AFO=u-1\"ijT&hN($:N)ELkL]_W><Rno@Up,KfJ1BP00FFI>W8NLiQ0EfbP#Mfc6P(Y&%qq2\"0B*$e<$j\"10E[8AJK^!*J>47L=9'A(,6/./kQt>kPs>hQXoMRVXFDW9,GPCk+`megkd[QG36hjL!9k?9A4\"NbK-3!b^cWkBjcffX*WmngiSi8k!$2oSJ2JT[#DE/VrW*30'B(I9.mcSqKEYF0_$G\"s$'tY5DFS^O\"/u%s@#tM%Ve4j#%\"dGK+(G:d+C^4!^cDINf&`P_)F,9D!L>Ji#`1e[XQ#4=+>hG0!'CYn)Tc@r\"H[0!U4RtY\"p7Cm!9o\"jQ480qGfjDf5e%<E!Z5Jle0+g2!\"H#+,(pC@^aQDeW*4^ZTE=V]ciqi?#c>E2=U^Mp;$*s%'Ef4K_?U1A@S-e0!W_co\"2GKkNIqE:YQrP:\"0jQ9M#\\8&!seo=#=qC>@\"\\dck!gmWi5;c4Z(6,W&CRcmAW&hT!K7WlF_1`[5VH(2`cbO]C_\\#U:s0iC)?BjFJC[Tu0.0W\\6,A?_\"asND6ii8i9&_4'+fR^?Z8\"Y]N4`[,!!>h!lnJbO9E>>&%e,&.+]D\"!#69Yj)]1JL!?jt.n-D8b#DGQ'>QYJ],\"V$l8cf)<Gj%FS6jQaG#.D;K9GrKh\"9V%d!`Oq'TtUPeOQli[:B3[k8I^jtB1O1Z.E%#K<to$R*-M_jJUga1!s#\"\\_@AP]*#ZW)%Lsn0:(&I0<!8,:(c[.(i\"-HS6A-7*J3ma`Jh@XW'n;)@idbF<#hY;:EYq(BLmZ;c!sBK5#c_@-_qkM9J:J[hH,,*+4\"V)+d>/#n?\\ASR#mJ2B0Gb*&1+#EW%_tm@$D.E2m4JK#Z?QKXU_F5h0K:1;,g7_X@utX=$k4,N@L+sI\"HH$g.oh-5W'C\\14,Z?h5`k4D\"osJK=?mieKn'RC+G7KS6j@)FJD`:eeU4#?cu]t,3rsnahLQ*)PW6/_a?UUK#^B%9$%oJ7%OL6IL`j0#+?\"d:Jb,Q,clS*1\"9SZkK?AQC(^3n^)?>+L!S!hL.@^AF!>+HiKE.8;\"-Ht..21FR(cW#!O<!!T\"un&%\"%DYYl@&hs?j[N33]JOD!j5uXK/a#9WsT.%Fu7u8W+\"lm:*:$eW1#s]0H(,,!6+Re+GPM-\";V?S\"(7i@<.HTQ'_hYJ&5#2UbTe*V8->NLOmE,ha?q9s!,YH)!6%4!)A.o47tT*hkm)<\\]a^'\"RM&VnYo%Hh\"/7qE=Ck.a'F4jF(IRQk:51;=TE2MeTNDZ>\"4R>0U4YbM'I'hJ#=5tX!tKsV8fXK<2Bf(*/A1`Z=bkN-ljSLj+Cr%a;#l2Y9W8X.%_t^^D4*\\CSCn&9+=M10Z#_+^'ib7-AK\"B+@)[lS!FGiA!e`f@@PSh<5`lNo4jX`o#f4M3%Fi5u',W&cg'a_W/ch>MJX.)S3f_+>5gUAKr1+*!).Z!#8.5KtRdbkoKti3X!&Ot$Ba5qu)%7Vf5R@Ai^`pVc\"q`425R;<T!3j6TdW/%$:/VQ%MNF&a&/]^9_Dq<W8\\rO\\!]H/@%[',.R4JJ)<5B^$J;XusQ6?'%$UFmf!\"d0VXT0PQ.\\IS)+>b8.'EJUWI6]dq\"qBK_/jeT%#HGR9^-W'&<5F4sZ@EpN<.Sic<^>Z/7:6[YDQs?G+[]Wd_>.L?6^VFNJ6ZN='ELZg_a23\\9I(Y>J.6X9\"aJK=%TH.,2SBM(680>d!&K\"E(D%]O5d@+%#7d;l$Cp<g#]Z(O%-`>jO;/$4#Tk9&!0]Zo+L1u7&(^p!%6%[noGCCiV@aRO+<<p\"(d_M!L![[;L^YEI5lgC&$n;At1RW4p`@>bKP9Cn[UL5cDncPb0KR!c(.688Q?kAGn^afQCF/'Tj!N>KJ/jKRF=?n9KU%HukK0UL,0H:r2\\9KA6VK<J+O>(0A(e&sB#7L]&jF8D)cU7?_*+d-OK>U3063&Ee!-T0/1SXpp!L5bIUZ%\"oU]=\\<]\\G%=.\"BDC)ZYC2$UDu=oO&4Q8gn'KK)bo`lj:W35lgD]$pd@70a@%O>!R[i/gQO*:cMPe:$</q+Tc%1$@j<).gi[r8-(+V0ge7r%7R#s1mir8oVdSPE&cH719MN&TR6`-+9RE^-A*ch6PM;>6Pp(c.=nG]aMT5Da<i6bZ?OA0<#djt`D@K2=>Kpd#?57A7tM)@Pi:GL^d'#=!:&M&o9]n.RP*M<2'AfM=@(l@I2\"2n+:E]#dNek1ara/:L&o.6`2<\\I#V+2PE%(htJe!H!Cd8\\k!Nc)`64i1=\")B#8%VQ89J?\",$U<X$L?(cuF!5O5i_8+\"lJFfW4JY58\"N#!7-:h1?GGTMBT.QJ+A;$_]XPJ@T_Z<7;;N8X==Ps^)+?jYV><.[r<$^_$HNWEMc;C/cuS-ucaNl%as4R,:$b!_(8;%0.U%]!LO9o'LR$,Q_!4:)p`0_#UbLc@_RL!34eoGpdS)1[qu-d<Sa3Wb'V-A@loPDD@q([</Ch[C[l!6>3ATF!mQJN=\\N&ag>83DuP;`^2Qb'iH)U^_K4'BI#kX?k%Vu*=4t8oQ^MZ4@1_,Yjqu<W(]LN_Dif;\"<7mSY)C(%0S,pZ_@U\\VkQ2%.\"I05nKL>p:-NqM3!TXA)#3pI7MkK9!!'H#>nK\\>N'OZ+jU/V.00H)7+3<FL5YSa#W5q[],!XqC+,7kQ.&3iZ/#5(5X1eiVUjF[M#(7'G=&g5UN&f4p^**5($^iC:moThmTQ2)#>&&JQ>OQO8BE@hA5%?_tj%\"sS4,g^oe!)L6s%ZSCj-jM41JKT[Q4HMhUr'4+o:`]j,C8u$C!L7=2'h2+u9cY(/;?eUK^_E\"I%\"Mm&$lDD9Ths5\\'Q&AZ3<]TZ'Q@S9^jJC/$7!>C(eQ4B=b%M(LD2!&!5Nhq<hSA%K/BG;?pp+8i)#)^Z35r-&>5I)?nb8^Ud7Ut!9B>o&I6qg8K\\1'Tn\"g:J6%<G&=j\\0N+)s%&;Y,+idk>`&-3mo!jE;.$B'4#&.lY'&dC$1U;RW,J=q&+8<`[\"MG(`mCat-hGRt%K0E<j2#39%s;MhIUWuFnj!=?XE,eF0s\"Gkb#)$^fU1]^.h?p#-Q0b+PDaF$L:n0o4TjT:NDV%t.Q%Kcl8`Lq_]X0<[3K-N/Q0#1nG)%Ai\":P](>L^X\\1`.5XRj;8W_?klcELCPQ7i\"Vi7)C,I(5&_B0eL5qZ69u9IO9e*+!Png=Eh2\\46@g!ci!1qr!W];51'n6o!/d#V12$bp&.f$G=CZke(/,;[It[p.d$bp_$j\"=B!<M]@GVE51!*g(dUk<=TJ=ciC\"CU)H@CZ.GO@k%L#?V..1I+jSZtTVsO9?3/&BPN>6\\XGa((e]'#>d[@1OPu>!Pj(j.3juM)AT3<#6t>re9#7%*shYV\"sALchR\"t]kbKAa?k?orhke-T\"A]:_#CNcY!/2$C)?>?p5hJ%/I6r]>peVe2\"+pT?^]pZ$UCKu%,LdkX\"b]j9S)G/#6k28&3/V+B!YRjW+NK%b_*o,jaCBg$&.Bp2Oi1Vt&08,CN1aQK`*>F?\"FuR:!s\"(0$U@)o+AonHYQ4/0!TAVI$35X-i'9&rp.8p+#f'1dJH^[s+G8#qcp,#Pi5:-_!&#Hpp*8Q^KFopXVMHCg?nc$qlB,J,KqLbfO=`\"=5ZHrm5]CUN72lBL+`Hd&.RD$Y&8jiP#=a=W!lPZl%&62md?i%=KfjIN@*s'+\"q7$!\"d#]Y!hi[##Vsa:5f#I2\"E9#(61O\"I;@4Z,i!^Z('Oi\\'\\X<H?!pHo]&L_dp\"^$<&5WXaj!7&FeL`D+?PQhX-@t6\"en-U9bJ,j85*LJV?`s_sl@Ui=M7YIEp\">VA\\J43jF!$G)=Q%@Eb6OX!&#<=\"H\"9Y+^%U]>XWgH.r!<c\"K`8RYO!MHsH!$D]'L-R?o6\"O7'3.Q]ZO,og.+MsuVi$BoX%1F/YLB4/haF&aK,>'\\AMYJ6I`aFQOKE1XH)J14!%M5V@!;-t3pV?DK'HhdrTNNIl%NH\\n0fi[X!K'/Eaad@C14aHDOTrThhAI+pU!P&#)+Y5?!K?[Hj%-T]3#uH2$(sZd%f8LcecY\"A5g]^.(gqPZJAM[A$6Kl_Qr*k*B353L^u/LQi#NOCTED&V8.<;,5UiQ=iI\\k&WF.0f![Ro=F:06*_M->S#U[HfJR-o(\"GSs^?;q$+&5OKpM%0\\'J?U`XBE78[LG>3[4g+k7+D>/_%+*'[d?#JJ&J2n4^f1S:U+p5/GRED(\"ZusfTP-kHJ.nS@PeYQIUOb_X)urA3K,jr:\"FtQT!7Ek=E&<sJ!C;>V.A-g*#.m[*^`f]tJBk@X'%@+g,*Pjb.bOj\"!\"K!8?mlJKpi%pKAd:>tL4VB!E$0N>TKG1f=cisn%fe\"N)BlnOjuc)b'Zu(q%Z<RS+aSd*_-V\\;!\"NI7R8%XG8jIe:V=LFB:rNebM#l!lL32Y\\.=mV4aY67-'_J1/Q!cH-F\\e,#a<EXp(6MFfE3R.Z!K^js^]uk\"$mC.,A-N;CKECRpJWCt=(<Qkc+C?;nQD>\"`CaTN+.T1LK!Ph)6^rd!-F:Bm$i5=O;Je,'sUF7TO1r\"Qq^a)JOTFq_7J<V;b0Kq,q4;8n_J4\"j;'FZ360Vml(=@\\8<\"/lXf$\\f8pfO2=EGl*.e3$t[KnJDHeBnOb4IM%+O9K*8YKF^>DL;3rmQPpl)%li$3#A-h(1I+;:J7F*>6d&jCR3mL&O-?A!Ot[(j)P`M+%\\QWLU#c9I0ZIW11.(Db(KU$7\"bDXa!Q>3C_,X#2:`g&F_[c_g#,0*=,T)+>nkb+Z?N:iG![T--gH\\AM!20-!#:]]c/K.0u!5O+M32nNu4qnUG*]X(V+qI!?jou_@!'S,7'hfcB$'?VYfJ3\\&?V!/l$mYo_+B/Ia:^9#m+0`OQC(P_'JX&V(SA5,D@Hfs0K``KK9oOUrc6#l@&^[l,OT5^)#]QRPR%eK2^c:;k][-Z_6.d.W3\"U^=\"@\\%DH2t/cX3_mh+]*b6$BUj`aTcLaHm%o%\"7R?C1(C$%LPr*#M(oAdc\\\"Um&08Z;0Fim_!G'.m`aDVpT@aWXI*Y+m`[;[N@M+u8;h-l@V#\\S`!0M93+OI(.4\"t[Z$l1TP('k9fJBicYN.<i),,[]R;+RDkJ08;.9FVEk$RYog27uOI!2otsKKYb,UF-)Y;M\"<g!B^T1%M/nd+P9RK)3\"h3%$3im`<*j\\3\"@C%A/:^a_UL^&61U-<`6&'o(_XZX@5))Jrr<Xl_TXJd%RgSQWJ$t4>[Sb+=9=+'6;$2*:e5u:I0D\"8%L`i?GQ[LS/3K]'E!ITe!9K6gJ2p.O$sF)G!$t5Ba_6Y\\O<_Oj+CM9I=>@i5a,;%@`&\\If0Rs[e:(Ep(+M`bo6bkAYfDl2g#/\\XgNT+1EK@2%LXca/Gj8lEJ!\"=S8GQ]&&/#6PTYlMRm=U(#=YQ4_(KA_<>*!5Cb`eXdeHjmju'S42ULH2\"3.M2`49M.Q=WK%<>'N>'7L>ZHZ%g:=D_]9BP\\<LCS5WKAVF!-&L*3%`<r/_h91.\"A1P7>Un$q(*W5QRi1+Me1$jnunS9F)RL`=O^RQgNp3`,Y#M'dTG8+Ha]X!E?iX!,)fF\"(?jraO/$N^pT7@=TK;62MJpu3S:%\"(Ljn/X:Z+\\ZiG=N!=ot>TcC&r(mr_R&;V2:(^:u_JRqg5J3fj\\=p1l>THuulOL,9<k!\\.1OQclg!T<J;cp6M6rB<t&!9'Rb\"pe5eNfK4HKFkq&a8q#>,6Kp\"!K]=W)^.IL!/B`G0M;BX/e'KEL96ar^]ktf!W_PH#=1jh?j`jN(6K^i(a2b-+TPPf%d5$u3&!XO!\"p@R!EarZ'9*V1V$I,26l7n+G^tPD32,jJGR1\"mYSrQ)J;=KNFr1d2#TjAu%8T:S8b#&<!!`]NW!q[eTMl(n3IuD8)Q<--Oo$759Ln`^#Z+o_9u%q5jB\\OBTN0p.i1W@M'*X').KYWk6!6-e=/.n\\6-R0<E<8T>(/PVZ5^\\m=&Uk!H0L?g\"SO>SP\"WB^;aeOC,+i\"CTrYt>=aD_1\\G%'?CK81%h\"2pG^\"Q5@B&o^7!9I(7%QNKOug0)@T=odKEEeDR`!QO>`J>p[&1(\"$efRRL@)[aCc<P!at#65,SUgSfTJf+)!/'t\"U#,u]P>c\\9/(pdWZ7,-W\\3-Opj\"bVsA=?N:%J;=UD#BO,]n,sCIc@SBN5S`\"h\"\\o)^$5ams&VL;s%L@V\"0F\"La\"%\\5,('##Q:^J*AndM`>i)RRqZ8:DQ!Iis8`$dda9TBF=,`3li'nO5QL7gdTP7(<H\"tW>2J.EGi^E4<V&/Ysh-,=\")!(\"1A*mS.R;Maj&0FYHn\"EL3O_!;+?*h0,O.E9B#E/5JITM#8Mp':at+F9([O@6rA+g_B[9TR;oeU[,iM4=Q0OR**Y(lsc_\\fpQKDu^GhINSfE<\"'S#iX_Bhi=$,^_uiC-+Q/U9#0;;sLp._XO<IAMa+i7RW2su@P8Gt^0]W_m*WmVA2#tgTO;o+:!\"0(J.T-=&6T,\"UBEO,?O1;os8u,iU4GAN?cd.-@VG%oO\"3uQ*E<H8^TF)_M!TF1l!5aCK\"LJREDurY#^sWYlbT:cb$5/<r%jFgW<o=&e&gMNi^^gpRpg?4GE)pujTP9Z7KY1Gt.A2E(L^XL8>aULKZ474+SUfZ6aD_iT&4HRD_%-Vq_$/pbn7;\\A6/aNUM6)47i;d=?J\"d?_THH@Pi9>haJCB)ZU*[d/H&M_gTL\"eP!l->r<TjG@Jg'>EKVg(1T\\r+fW.73rBa+c^Lj1Wi)[VJ1.B1K&K&k\\emKHaeJ=OM\"$joZ.G_.XM0uRXaN,^W\\m@\"#Q?i[tR!2.sS@b>&n$l'^M\",[[UbRbDG<D*A90N2J6'THW.PirSbXIoR7.5#\"AW76bCKReg!j+A*I11,tFUHlf**3f]FPsJO\\!!#=d^b]u(!l<du!!D.9<PZN1jPLrs(-k.DM@'[+cAVf6LsUd:TE38:5_H&=q0se8.n,+4#,D59'$u8a,QL85B*bHO#7Q2D'eb4O\"1&s]EXP_5OYf0cBrcm'KI-E4((WG>!;_8`*1$Z)^kXX9!K8N?eQS:@M4t'J\\-%<8V?.HPJ3)4'?NB(7!%-pD!@n^(3+i5RP3:f>)$@pj(dtVK6@fUNKRZMs')$lB_Ot\"%5XQrui#1j`!MSI#J0&qidgZ@_r(d@T5TE[p8ld8GGa-/IMCCejBS21=)&<u'%.H[7#7a@($cNWA`'PWY!^lMY$m6O@\">N@GYh$jpE&gO]J.7_S+Au6lG<jXd@8i7'#!<PDJ5-OrHjmM>L3Nn03/DiT695H!a;CT0`_(g\"a4(.L5d?-@i<,R%W>lNWJbE841'%Pd.(DYI#[bL_!La%>\"#:2`p]nW)GXEl<TOc8#\\3(H7-q\"E\"r%S8n\"9:ht@%'i$rrD:KMGO>E)3c%.0S&s!\"GD^;G_$seq?T5VZkY:6\":e%b_Aod\"TKYA\\O!]5r#hV:i!?0ls#j;>KlN@D[q5o`X!7VKg8-f8>cikT>FG,LlJC4r3a!ZZ_/Iqh@H<:aCJt`Bk\"T\\B)/dB[D$PYYZR)35K;%j_TJ/p?JjFe#fPQ9)73/iBbdt07k(_.-l*3TEPaD-mZ1\"b\\$Ei'l^\\'>(;d\"0*+`aBW[:]QB*7.=F=-8#H(+E7$?^uHYo!SCC>!f0rB5RTp](_.8tn0s^oE&^Zl#&1=I#MM<B'`u8\\,)<Fq_ZH&*KF4XhTM]A/1nKM3W[6<5_hp\\_GCt]:[R3oC`?YGf6ZAb1\"p9DF8f9;b9$#'T0ce/_5sYJU8Djo*_^#fU#6Ys0ECb_>LboKiFPq:T!kf_33Z$aI3>2GA?m+jCa+U#]rZVGQPY6`6*WqWB+A'.!,+.ZUVk@4.+nV1>(^&_(?\\Kmf\"V;OW1a,JM5T!Eu5`mi'keU+e$qbO@i^<o77R<+:nWZA)!8r+Ko71F'Ln_#])H7t//M,i]H,5o)I;T/!*0?9i##V]/U0pm'&t<kl\"rdaHY_JK@##p+2RbSM7j?15/A-+cG0[!9A$a*oOi&D0E!mcOM%pokZ\",#qq6KfP8!i!Q2[X_dJLnLubLE4k>@7Xit\"LO185SGgtJabEu!\\f-b`gA]8GVf^\\/)biR1,Km1'If82TYN;?+9iYRiZ8A2!(:\">,6Pg(n7ZrtpLHZS'Fb&h3;GE6@KH`eJ7WBrM\"!pVC?bm%PQE%mT]cI\\'R=7%n30T688Q9pLJWpsMCK0ijIcQT6D/Z;aJO>%4UGKroJi'@W0%JhO@i<)7Gomg\"+qI..2>*)@0)IC9']SN#`.c$X.V$E.9_H/3%ou=8DS?;0us>&.NtC7YROa<N!>'QA/ucu&coKB^_X_1FR(an)Roq/atXI3*oSS2*UWrs`<M%9JaZ@>\",kT8d=TACG:3tF5QqkP!(?<2#^2UAI1\"lI60/2&\"t5!A7jo3'5RSM:)O\\sV9.D(Te7M+383me8'b<#=:]PKs7%Icn#U([V0nDT?*=`<`*EXusBI7@(7!.WYKf.RMaUS<TTg1(E5Y+Se,fhs>:eWWpQ3DdO3sbm$L4g%f,,*0&JDd.E%X_N5![@F93!/\"nLm&>\\EFZ]_nP4XgM.$>`\":IJ6_VbMnW_bs4D%)XM1l0,>\"!3?,%TEW4*Y]M\"-jB_A%P@`@\"TBY*W<?V/3?W:)7q*loN_g%DER\"ehX4@\\E(LREk%`\"$,1uN3N'FXsQ*^`sN96:\\^?beG6LP/um%gmFh\"&P!bKISsS0/5F8+?Bi3eep(_kEI5^LkS2U%Z'0HTp391K!kr9:r./QTP7jb:mRgo/Su'(:I*ib7VSP70)uj0\"(qf\\X%InQq>co10aX\\865\\mi3li!Z%%pFs>:5\\$Qk#%Y+DUoV0u/24+CM\\[_Q4u6Pa*fX^gPk\"'b^\\BUCI?1ZpDZ`#7:XO3ZJ8:?]Yj(%nISR0Mk_V#fRAn;Ac+H%)Cqt'[:2$A0(ms/W9[cVXT*A6%Ciq*>oIr.`5\\JJ2'00)FaQ(!0H1M1e'D^,UQ/m\"fG/;0b>QU66:+`i%d%fmre],YeY?s8I&*)1'][+LkhWX!Q,TPOZ<@@%0rPD\")b[O0eaIg?nb7Y0l2V7N3G'lM!CW-&Oc:-g6r$&U']nP\"jf&U4D+X_2@;/1El]4s!ZVOa&!Js\\=@9Kl$OGTFRmI\\GEZe3KeNA&1%Gh6+;=T:ckQQJ_,=2F9BYe(u!J*[DK7I9!49Qs<n=-+B3rpaMKo@1j-j^-W.$5)!)EG)1\"EXg\"i!hTfM;TS-\"0.aZ$fe3'%)R@C7PHhQ?kKWL\"qONK_`/3<r@f'GA\"3tf,(th*dMPC!#&5(?I;t'(KSQ4>QfoT\\NN2X^!Gl$H+;I:XAEMZ.5j43N\"!LlX\"q^2kYQ4`e.Z2r2`=+ZP>$):(0nH.%,-asD/:IVN!It4e\"?$:26s&_BKWQK9Y/-ecSV5*\">q<-m>S[Nj\\Nl5^V%F`$#UgMI`$3\"tO\"s6D-ib!\"JV#s,_%)G,!XC4qW=C)F!ZaeH3NN7@*>Sd3NiW6]!/N\\O&QKAf0W;WSC2a6g\"5m$&oETn'!.uCR1'#Bu!$;9?q-Y0M;%B-&>YZ9fX9n6d$nSTe_>l%k4X8tsK?AoPJT,cg5g';o'Om;b4QZnTWdo7508BPddJ>Q#i&MS+5R^^'pgFC3ZjWNe5fe>.!l^Bi^^L]b+p,Z`]`L_Ci>a$K!Lam6%5Gp*Ee#8oA2-Mb&93'U!X(1LO36?Z#*74uGKJcr\"mC`)<$MKI\"/A*kA<I$%_LQo(4?u/aeNete,R#;A!-)&hL-u<\")1+#]%[47)!:d-8J8eqh\"2GSOG[V6e1h'jG4Tp#+-n+Uf9E\\E1Gf5^@g4KLgl5VX23?C#I^`5X*H6J(QMTc`)\">KiUnc/_W`!>9Qi$n^,>RGTRq1XGe7tH='7YcM\\#.9835j/<[#J_M5a9iP.jJe@XTg3\"!(+OVA%Y0X23e<q/$OuYLi.KrAIKL8OeF3YTGWJGV+KO<!QND.\\H2rJ\\&:u0HU+t[ubQmH5!s;sY&;K0=&.HHQ7Kl:ikm`4q@rV9EEX3\"*NW9V=a@T;tP7-GjM*<jb^ieued*,@>c*bJ%lj=%d'+(<u!C.l+*26PcQ>drIYhS+=\"_e3+r:j[7r]C`)(cq^\\\"ah$d#(Uk:OE!Nn$tR(#!(d3.'G*E%?m,#m+RP6mp+1al'#8'+hW,So0Ed8d,_QUU&-g(G//60-&Q2+(\"b:Y_\"/8U76#]uCO=ZAV\\3PF_>[TZeW&gJ8M&[HL^g\\+15Vs+k,idj9$1J&1N5>$K1jf]C_2!R#SNpcr+=rSh(\"!'oZ'5?J[K6lH5_b#bM\"mXIE2[in(kFr\"FZ^5>L&pe19``rcn=TtG&ceak6T0lJh2]C>n@FkBdK'?rY.t61`,LKdFGqA.45dH#65+'g',_nt$qhQK%?^83AV\\7(#):g^3f\"XbZNaHL*<PL5i#^t\\!u.t(PKLlD!W\\<C0-2a>!Fa6W2KagX$8\"dp$OEhb@*Sr\\g2dg%O$N5b$k'$\"ds4'S9HB7BA:R,uJ(7?sQ(S/B)F/<CZ'[cb!^PbMj9-X?@%;<R^^rd4#!*0J@%>/e/s$>_cpT$=-jaRe!/N5D;cX]e!Xu\"=B\\9h\"LkS\\3cm?[>0T$jTOLVN>1Pj%!O2qPk_ZD$T&5^)e!#`U=KJF'tJVdb9&9AEqLBjKHYCNm_!!N`Ha+3sh5U_9f,1Sea]aQUYg^PD:#GOmY3'n;mLbUs2KQrk5./?,)`&S&pn1]C>Ehj[E$q1G8FR\\E0(/S*P-WpHF.4?o---/mk)e%D&e4R\\A+)NupT0r,+%K^0Ni/cB,$NP2`AjRP`$kRAOHm9a8a\"`AM3[N1AFrj%J\"BiZjCFR3;'un\"@(b5.Z_+k$H49M/;@,U`$TqEC`p&GSqFQYDK+dU1_'-\\+l!T)^I%0tfK.\\JF8J0m#U(75_'LE1Mkbo6_;K!(rG7L'Ke\"l0O<\\dh,m!l.23WW3#i%gIY&!'nmV5bZK/a@^I].``a_OcUe*l@ZpeEIl@g@DcM<\"4.@6DZN2&e?LQ5!KjtQ&\"j5-1Hc!-NXc%YO<CJSJ9n!R5iV8iS:j7S8=]bAi;c0W!=(m*/<#-`ag%*j*_&F8Ko?4Dl6&J+Z[gK>S;I:Qd0L!jTEuH30@2D8)/q/dYQkFtO<B^>*,7Z%J`J!e@!m]*_12NEBHSQMomm^,(]k!@!FSdqGQU4)&JdK_URT+#E0/`S72:'a^f>Ru51RKD?uuDqJr1sK[Nd-_!.BV7Ub+\"IHAr9m!!1B4+]/d\\C%U)!OJ7@.$5^oW+sT(X$\\<?@!sTAHkia.g)Zd`j9dW.]fE2MTKo-F@FT__FM??tjeH4ZE97.Ch$jmOhh4>cfStXPRN^JLSK>AX#A0-N!,!L9>!2:\\,*$(.&>)+6I#6Z8O#Q]']*C-@.^d.r4E\"6nm!K7-k!e;=S,QKTN+P)?+FFYBe#455qkR6]dF\\Eoh3Xg+R!a8u'a;klf!s;9:_qZQlK1$gjV?!j:,RoisqLHgqY)r`AAOljCEq0FnRInr.6q)&27\"QN_f4_Yt6Al!YHO2lnKLCZI7Z^^^'J\\^^&E:RB+X$8/`rJ+/T*R_j\"X$38U0nYo`Se$=9,K6+#:d^n6LG'b,9iMj`!9-L\"CGRG+ghOlFe)'[\"\":Ze3R0mUgl-s>@3gq.!g8Le=;^Bj#)Qgu4f?(L6R!LDnA3Hk=damMjup(sL_T)LjT#F(4<L6W-NVEn_$3rE(_/rVN\"?I\"5R7G,KL%jc1Ek:jd'1dtW>GV!\"FrUB,0P9D):0(:Y5mNh9JSXO#?MiGZ%'ar.&^V)**<1bO:;U\"$,B_Q<%11rnOsA1^k3SYTa@EXO:_Qt36RHkg0nY<cYe<66ScX](K5ip3-,'^.:<JuG$O#e,\":)c!;Cq'HDCS$<5^KWU`b%Pljl%,#[#HMS3[.kFbC4E&9%Uj_19\\r\"[G]^$B'igA68@'*[lDJ3\\Y6a?k<Ejj[J`BUP%P(Y]4r=p^R=DChNl$'-uZGJBl-V$rkjZ`kWhZTW(*T!&4Nr(J08,RNo=u`cSuRJg<+X!S0./5St%80^)BG!s%$\\d>u+p:dGL60G$taM3UIHA&8>%6f^uLU?N7G!6V0j,%)\\%.<tsD.&;Hj#SieYO\\cR)5UabV!]n?!,bSd9n8SR+^`,n`<'V_;JFI[_$S4PbiN</$A!7S[+_$uCTa7=e&fcL@UcCeBO:ENiFu':A=>p4GEI]AiQOSH[9)6@(!(S%LVW8#3U*G+Q!5hD1+CM7kN]`hoQ-#KQ#@q3O(3i(o*B9Ge5[D`i0['fan0W]3(hr(N#7H>,WrR08MZ3[drrBRE5`Wk2,lrSh4qnG9!E,p@^sW5*-1Q_9(kX8&&0W0(kPtU%4=-Z:ncXLeGJKogE$)CgTs=n@!s`j^\"<qlJ$]&N=\"&D;Q5Tt\\L*<9NJNr[-ai,D/t&V(&KTcaB.TEC7jp]HYg!/BFJ7#-Cc3$Ej'FC4RR-u=X'iX..=BU#0$e//KWNFZ#0a9[P$5/8lBeoh-4g&o3B80f%>%\\45`iD1ju_r1T<coH<#EC`@ATE5JW93R&c&:@oO=p&5AEY>$VTKpN$J`7F2`!EZc*.J$(]0QQL8.6,;+bM1V):D+qb9A/6C8E$_%bsm:2U2LZo)gfE5dW4s8!m,9-I`&eL^+eN__;b&!\\t'OJ3`cm\"p\"gj#7?1n',!P9d2j@Q+9'_'7(>UF\"H2SZ1F'j>%SW,FH%kYtqDFM&>!o\"fKEaQpkRM>Q5iX]j_F=fB!Bti3_M=-TND5aji%dpB^cSBQ@6bA)5T^;\"N$p!B!HJ=Z+9:Fe5qiAU'[D7@\"G'Sn0gT4#+ES_+'hhj8)ZYMg`:,a,=^W7\"0FiVi_uYEE6NK[rO>)n/\"cuk==e\\5`\".UpX@$L_'#XI,Ei#bRh=U\"rS:uE5,C`]XM@^HIk,R.*9#,D5;'*&4LW!3DP(lV=Db\"g_>&uj#$#HP,F4&cAj%DZl`L`qDdb^^g.**5)9\"-h$h&'\"YOdh$/#=9AP\"'*@=eLB6@mC'SJaE:O$ohbXdoQk\"`m+GQ^_j?ohM#7-\\%+\\U`SL(m0,^g\\8c#\"]laMaTPsFZHL6\"\"\":C+TVn0!T4eM-YUdL`-T$#=ZK;##fL``&O@NfO=(VX&D7UgWT]#)5#U<Z'G8Y%!,)c(777[u5_9D&!/`HbLP#dB'fl=#c\\0NL!OP3Z*s@dH3ZKa8)f.dd7qK14JjXu(/-<bC\"sChBdI9a1JB/p%_#P69J4^q[Bj^t*&7o=l!Y?3J4u`[]!&P'PJ['q5d)?>\"!E^$N$t*nC@>'3!*WRZ\\i\"Lfr!8p]I#!l2W(g)G._9b=p!SM7D(cW/d&]!5:,S%kLh)'qC7S']XR1_ac&lo-*\"mQ.Kef=u,:dEDpOT>/f&V86#314@]a?X1*-ii=g!5[_7$p5Vh!';===C<+VE4pA*J/F3N#b8dZ5S,7Z(ugCjl$*9.=:doC+h0AE%LFs^Ko,kC\">C#]F_=F+VZ6pNO`1AQ`s@HQULO[c/H@2SNS7VH#QuPL^f#\\bo&5bI&>@X,.,7(%7j/>e_/KCl$']2i6m!bZ(h(9`3/MK;KP2N:)c@g?L`jDF0FD4H1'!O?88O(k!5\\_RVoJjA!0.J4(0LV\\Lr*!jX3:nc%2\"E6J7/g1],SYfpbG#5*(?,R/-*b+4c#%*EW6#ZTQ(9'\"*>(nXt^+<>oeKOCq)[90GtK5UkO?2h6HKc'0:YOXp,=g-t!MrVI2[:!bJ#->Mt<#aoXVsGlpKL&.)EF#bD)6M;f4&!NJo=DZDOs&HNQP:Fh'^!#cNd+ufe\"#Y$4,*[b!ePUHcmIqTSu+@#pGp:qg:2M2)66HDEb.GTqhIdtth%L'`md0h'.6l6dd[t#'b!_AXXHp\\WS3&#RX#>dZFY]0[7XgjEb#@)r(ESrU;`9($d!\"&r5\\mkrS/qFE3KdO.A0a[p,#8@F\\%kG:4\"q5;o>k,$$!gW[3@o-$qA:+oP3#[j=!u;>h73FbE/f6SR=M=ftVur5/MuZ+uJ2'1GJ08qX<.Vp/57\"2\"<#6D@*>UmW<nl^M_(d&TSI;):Tn$XUKEtt=!sVX(XKoX!R.>fkQ/`GVb[X`VPSaL':dA$<!tn[d0RuH>KWG2`*mE&a_NZ--!.^^TX69Nt#o<U*$PZL+n.D$_\\#:!;'%*GJTEaV3-km@48V3+^]#NY<.]Wt?_a$hrq$+#-%,M$'!\"0*p!%N0-oWT?C!/Fkd\"%2!]\\X8!MQl2RnC)Kma'FF+`RY)+R5_/&))PgmG#R#b[!eZ%\\%M)!:%jD6e-4Yt<d)Ed$OjjXF!\\OM@O_\"_6Jr#LNU<u].ih$5,*8h;AZj)^=nH\"Jc!>(>8!K*hknNu%3!+HEX83@%?\"C-(W+Z\"m<+E9b>Kn'[;^udnNV+*7mi)HFq#\\Zas;$-#`K4^='GlaV)KQAEU[=eo/Hj18\"6.E\\h,Uknr3i7/+i!N:H:%M$`'pKOId>:EP!Q]6rN6;e`'G_Mc5uT0j&\"k_QJZ-pP5Q^e$8Koig--\\7Y!6tT'\"Nrl_4fe?sn;7Hl@=\\D5F>G$_oFbSa!'uBh0Va.T!^tBj!\"dG6JVcd&1PR(6kQV->n6cD$GX)6=lRiTR<3QpAi'/Ln+?K\"4LEnTETEuhC&kEMJ@-djnJK.!K#aul=A-*[#144UImQp2\\BM\\k?4;_R68]\"4F!&Q*3f[&1MeiZmi$dq\"i1B=cr,UWRUUhcY($8RPFb\\nZF\"L-8j#fFGq\"oqU<\"\"5Q.aFe4UA69BVN.q?5H2r>T\"T^)>+JmW3\"6F2\"$F1WK$q^NBO9,5P#)Vi#d0N(,kXC]\\%NIH!GXOO:E\\]m&fZXR>`X4/n#S$k8%$UtW8-O0<qj7P\\K,!#&#V)>Q1s=ge+;bX.MLc-S!]UU!m6_U%K9S&EP?::NjT$)a+P;5$WW^3o%)=`\\<!+;N\"(d/k9SOR1HN;tR\"!.P6!#hF=3b/:7HVfETYmA.-R03P-`X'HTJf+OnC+p)0^]tQBhXIQ7<>#TdLsRr.)@J6HRBRSdA.V0P'VBm],QT>Zd)#2WAKXI\"8\\rbe,D3#f\"#dY//dfG7<Bh0*ctHf=?4$BD(_?\\HYpm7d\"TVr-+9>FAJEpY-RA5?>>GqZ8'gr\\'5Sn9n*fU3308'jn2o.PB##P@?<*HR9%fckJcicmj#1L?t4%o^+W!nO.\")/iB&G?.qL1Grs:tc#fm7&C0U^25H,Qm=4:o4NWd(uC<JY:+O'S&7f5[AsO%Nt,.J/M9nHjAZP0W0GI-%KqGbX0Ab_5cpt6U8Es83q_3\"\"=f',mPU4g,oJA$3::FE#K%7Ldej!0gl*-J!_/4$B\\EtOMHm;T)b)M*`&Fh3J.@:g>ToIOq*$1K?8s(;t5E=!=4cM*%N^bhcp8hBEA2H%L\\eK%fmmUkY-p:5n(OS%uEY1!p^g=ap&RqJDk2\"E<kh4N8]^%'S0X[<IbuCh(k\"KdL;nq5b[EP).eJ';4rFn%JUtE7\"?u$C`lOS_+8-.70kuo#$C@;.KECAHmGPD,a8d@#!bV-\"2tM2!JI4]n-<o?MZ=0#:Q>Z&^`H<#ONep5\\O\"#=BVusTo$hk$:inT,ifffY$NLO`:`ac3L!t#^$\\M8.)%n&GJH@\"4P7._YD+#OZ5U2(+MU2?_$qga(U>PJE.0:C*L`D4Y9IcukA>gX$#_E1U*.oFFJ?AsHj:&,K+IC.XIfT:?jLD'X0Tt?9$fhF!\"/'$J5TLI`&Vh&O3Zb429`ZbqeR?<K%\"fBFEDVH%\"3(OG!6>-S+eW9s+E6gV%)W\"-%ZpkS=91oW%LRbJT`a44d/u<>huQIh<o?\"iA-XX_6T6$R_C#F0-k%41#-cGqGZ(@U?k#lc$31&5#tofaQ%1hC^cdS4;q\"kLi(B+#TTB[`\"9h[*dPNMh'+1`?i/dpm2,HPQN!#nA\"8t\\%Z4`%O\"i>6Z1`f\",-Ol:EO;b3BUOX[=!\"5XE)?><(\"(;Am&1q?HM=L[$%!E2:W$#)l#Y5%;&Hes9W:4])\":5D9W!GAH5itarGc;eTJ..Wnjgp=W]Is9h_4\\cO$l)T/.KGQ8K1//&+QK6VGl]*00B<oMoUQnN_Z19@$Su1.:7qf7Z\\T;0PQB1Y*b!nk+CG?W!EJ)4,)C\\<>R>KP_\"<Nc9-efaANq<Z^]ju^!+l-@A/BW\\#^pBJR!]\"/[Ki`2@=rF-+Bpr3GR/+Y+LR@AJRDZ/fGG)aJDP>QFpK95K.nH!SH0Mq)@JM3n1k7\\.O^6#iWc1\\\"Ft`6)hi/8l<o\\XK\"qiCQ>e\"_2a\\h\"A7:`/@2RJ>N)Do#KU'?OR\"[nt)Cq6X+p@H:#uNs,+:!EPWZWQ<!Vhnq$]Z@.&.>?P%(41aG]XK(Jq1Z:!!pWLQ6>r&:lYMY\"=XYMBd@*m%Y=[j!2qYR!9-AW@N[+SGQ7^PJdrXU&g8s@5`5[BMNf90JK@=VT]6H5ba)t(rr>HAaVKCWi/lkC*Nk8$0WLgf8-$TmfL4qD!O-MarFudNQ\\>hR&^aoM\"))/&7O`F@!(@kE&6o][Bn.p)U_Wt30`_8r'OWp+c4EM`5WhmZJ76f5#%M3E@#uW>0I\"^@\"<XEB2=lQj!U((\"$;hqa!`]Z-J-qVk+Qt;<!;T$7M8C+#!g-,0/sZRT!6kZa#''hb%tFj-#?P\"FalLIW6U(hX(OuRc'-KjI.HUe7&RHV3Hj#3*TWEZ7I\\]:a+p>=_;il5KYmLcrA$@'klN@Xu%3RL;ppLAB!IP:fTq*N.TO::q)05cd:58flg(=a!EY1]14hQ;k(C\\A=aAG3U*hH;#7gJ,fTn/\"Z+<6?6J3XA+@fqrT5j9kN%;W$fbH)[8GqdACA:beoGl^8]\"hIG5#m+L/__;M8TF&EL\"2iLJ\"\":*k\",IMn#V;$fg$uj'J-Uor3$\\qT4:;.76ie*ta^E%S&9et!+M.>W.)WtG3(g?p!3<$E!+7dd$J?8l%Q+Z:a:1HY3@MhJLCEJ%KG?da_9lX%H5?VBMJrQ-(IjK_eefN$;A<X[\"cU6#\"5tDVKH,4;#EU-gd>^E@<Jgc=#)5Dg!#,nG'#7fHMK\":VkQk\\\"5Ug*6/FD@h_Q\\jld6'8,+2Q;*PSuJ(;)nh#*E+43J8Q7?=_=>c8qCT3!0JFmA:W*B%RVNh?o5A68u<+[#]NIgg4(e1!!\"haTE^MQ6P!<n:^AiWl/L\\)+?m@W+s@ZS6\\+A;+;bhdmtAafC4M2!a;YeCCSQDMkR;Ta#F'1XW'GoG!<XVNk5[Is(f6u`?9j#T'E^%J^m+%)$Hrl3=[dn,:`q;Q9asr+0OXt?EYV3b5nBo5d#`c\\@H.@W/#WJo%&&4qS76HrTKYs<7F2'A\"$eOq%Db^q#[=/'@):42Iff]#&7@mGJ.7kY\"GG-dWjDfZhua<^nNrH`89d]l;/ou$>R=Ha#FD)#kmkmM$3V>!!BShajeP/WW/0R=&,m9pJ?V!7rK%'_!u[UnYf)&f2D#\"Di#IT(l)/e:C`Wk$[%K/3@#oiJfna`0(k`rab?>0`\"q!U4'n=(tnS*4X(pa4Y56Zl<+omZ.%`,rrd0Y=k*Pn\\[,nFD/3bD8dh(T;@`,U$L%&?4NP6:n0J-^*p1ZM.4Toi+o^n_`R4<Q*\\+De$-(bsAA*sr4G#,6VsW)/2#_AY5+7LDIenJ>UWPi`SCTGt\\_$qgWr@Xs?E&7WO#.N\"gA,mZ]Y#T,hu5gghXJVYKOb.qDR!G39Q%PqK,0*,btKbm36_FOt6OTtu?A(@dd\"p$-:*t[-25Wo*i7J[o%!'jsWn,EBpFTi>D63%Q6E<lWgP(Edf\\/e74$jI=EDDOO#V%?#<o`S[?#,WAm(d1:9Qj1@E3K](N4p-NIn154]F9TSUK2#bb+Q1%5LVsN^$X=h,)5Mf05TW4AQ-'2acm]9O%-m?_j>-g7:n`sX*\"kNP@4:mnW^=>u&L8-CUQ#uiO9dJ3+CS=8+p$'L7LTjEI7=cYJEh^gONISNJXC*N\"os^Bn-m+6KDGcrG\"EO)!K^*l\"G-,'$ck\"K!L)IL.`%,H*'d$]$k?9dljalJn/;?C]E7E'#p:5$8:%WS\"/GpYA-!8C+2JO[66d_J4@Ff:J1s[L5o&#kU?M.jA77dD?o&#r7#1?2.$r:#\"Bbst('#E.#R8.;%>A_._?;QS3ubuoJ0KW!TOi+2J//+oFSPnA^d!@rLr=O_L/3Bf1',8TM.cD^J.OS*UO`c&aq\"^1])[Yc>t0C=D#c$*b*`esa@,o!5[qfS:r[-FJ8fCX\"uN[nP\"6&dRM7Fqkf=GXiP:)ebSU[.P9?G).\\AE\\F/OY%^gVHm18.'GV$,bl#T\\O,&9'$:R%Oc8J7.%I4TXYN!9/-Ki-:su7OSa$V[Cl]$jpAn`,lRrbHTLtj8]8k!&fR`UjU$=$kHGO%Fotg(4Zo=@!!$\\aGsa\"!;Lm`&iBUgC'lbI/V,[.TJ?^2=o^i)6\\$Rg5mH^e#81[2:_sf$&0^Or%d_%$_@=4VrW<<6Plq_m$tBIJ!sj?#B6XT4\"jfrVcqC+M\\-&'O3-$2dkY6kH-lrL(&!I\"e%0e84J9'UVCki&Mi$\"?=OTL7S&'CDB(^1<Z.bOtF7h$SK1.5M&\"q\\ij&%E/t<^8].)'\"0m'-lK8T/f1>\\qh8[QG>1`!Q2-H./s8i%KN(p`M+OJ9WPK%U/guD]+?J25N2`J!Pe\\^-O_[?eHIDKKV5\"Y7Nh0BGYu;U9nd),JHc>ZlIZmhJ=o]^!Qodc'N>2F5Tj2<EE\\0D!r/Ag$OH#\"5,)#T0O0A6#c>PBL)Y,W\"bSQ.+t.gC$OOV#X<PHr![r^I_+19rLF:P4!s,HJ6`)`&>-P(qisg,A'GtT8JrO/?KKrFmb;=/K.'R;SrY0<r*B+(R'`u3@Y6,u9*Xk/]%[J6Sk(/b5!S098'M6@S&/bI3\"nW$783S:*9','4K-NY%6icS@+@eCG)WD50U(!_l&?o\\dUhkR^(`j$?4Qm2@\"<*@C@!\"-2S<!gsO;It\"(2b<]3f3nW_P[N&%p/fUi-sSfiB]PU%:Y&%+DLlrE.C#WLQLHtJe%hu:rJM^ImF@@TndFq<^<0mcj;(MbSZ'=+TS/Dj.S_K5X5n@>69>j*H;,OT[:T.oT84e!QnY4/OS_+\"%e/r/*+KtA-<UO+tipab7O10iai3BT4s(Tr=PkD&.D8UdPu^W^aoIB8KbkL!(?I<Qj)\\9Nrb!(kQ=mR$upF*iPEM:^4>/K.\"F<k_/Y>4Tgd617>F\\J!l00e&Vold?iq)QK%(PZ%Ll:n_*GmM&+GDQ&OIBDP^G:f&B%s3K-E?n?jM@%,V-/;3\\f>CkR:TS`!T2j5mVC!Qi\\Zi6coji\"ql.gA[+`^oI>)tbl\\Lp5niU$#=H9P^C5m\\&=SX5/'&8:TS#[#JcUf?&G$2fEWAGU_'C;`AV6YLjMup>0H:.F$EF5[@0UGm\"g5Ri5;<Fg2*:uBq)*g+ML]ugo:-:Z@i$WC[>#\"rWdH!8TO<OW$ip>F3lZ]W0I+5k!HCi(.Y9&h!T7!?\"+U]oa$laT'8Zqo%LONQ,a]F;%S-^7i'<Vo?l0c7Efn-ccs$P/EN+JBfL7Y*OEBM?#iGhjKj0T['ktT#%$2>?!AKQA7LT=]Ql:aR1ccJ0,ttTI63_ReLOpS&MR`_3FRKh*Tu7Bi3,-0I<^D6Y+G*K4P:QQ'JEfW#%#WO7AgkLsl6u^Ti&$#7RQ_naU^mRF:ej<\\$n9;QS-`(-\"(`.g)-;?#0Y[l*(*HG1oRi\"Q6IAh2a?kii6e*n35a!_G!35>d[02LW#f',dXtt$5(I/?o8r*i_<Ue@7(4\\:_5)PGAefk*oa9Ntm?rKjWZ\"Z$)UeBbKaS,_2M.H\\Id+CA=8k=8S6C0roj;qJr_5N,c4q<DJ5ff[2TJB(=#eg>^Nlm\"4:`fhXJ2G0ZM1Z!h*!-@ad=]ZG&@#[G3j</iJT),c\"lR0AUPY%^JDmh$$GZqjKYV5:@>]\\mWVYQY\"C$\\u+:Wmh#>/B3=9f1l^cd\\hpf)bhi&X2u/7JU-.Pm33%)=qO+;.:#%M]7'*e#>\"N_mN)E!-<Z!&4HbC(%n'p]Ck1&8!I-6]`?,8/@ELO:YWHBE86ko0?jeB8\"b[!K?ts(BU?d!s)F6#gmcD+tEbkC1]2R)?e1k+t#cn&e%;5!V$R2Yi*bq9g]/<T[//J$Ch@<3!1Q21&0uM!5t&:6A,Mc$j/-?5Tuh75-0LE9.tkG*$Yt,!6-Kt!J2/>d?&N<,%3=%E\"%S^*X4<;9G'/A0ut8b#Rj+o#`aOiPTXY=6%P4c+;%B;K1I+A:B?]tr!&%ZaCQNF#@U+Y239Qoa?;4R6a6[J6667o1'JhW#(f;EeA4CY*3d'5\"s?6GNWt>*GR]0UM]n1hW-<t!!UOJI+GN,j5nI`G#RhM73o^H45`qpo<e]H93`6#'!Zkm$5_:EJ\",@;THC),$K#%Fa)1[AG\\3^WiJ3lLK:Wu,h?n>/O3$<ch/HmnL-I;l#4;%B3@KXU0O5km2(g9HO!_SjH*rqrgY^Fq9[FbO)!)WcKJ>N^k4oeK4Q0Nm?OqT<)2f\"dIiBf:*!$+R[#_@H.JO!mP#RG@!kR!,G0G24H!sO8VoGImm%=i(_eJT?%!14Wha;;d_9Op0sJ4]opJsViB<6??QM@G(@aWaEoGbV!iLQ^Y]7ED.7,WJ(/Y2Bt4#@IXc!lA>A;of+V1U&CW\"XG4K_#:Jc,0!!X.j,pbI)(7WKlFk\\\"Ct#5GR,Q:THo=B#T.M@F?63&YQl9V$2?gE!<GS3!'ku=EBg0=JIjgB'kY6HTti\\q<=j5,!rt#T2\\eS*i\",#s%NWD$dK,mE&:_LR6hg_=%mbsON-#%a7\"cQcUp1pb!X;O'@N]Yta:T!$kWhCA!-8R!7DL+I^bAk+?kc-4-lpP?&MOateoUot5T+Bn!5Nm]j<#(i+:J=7TNPG.V+4!aOnghb!Saht@&b9@(_#@g18kP1.uAcZ!u4KZJV4\"8i\"-,!#Cm[o5NI'__LUZ6*<;#u*HX7H+RjoSiX7sN`/FjFJE2UgI`'N@rr=:jF:h#_6uWQ\\E2X@C?l`*P&bl>ckR4t`i5AS9bYLJI-VttC%3mP3J3$R<!-22`Lb'U!!9CorA-s9;OJ2b%OJlQNoEZE9f`";
  pages.forEach((pageLines, i) => {
    if (pageLines[0]?.startsWith('PAGE::')) {
      const [, pageTitle = '', badge = ''] = pageLines[0].split('::');
      const blocks: string[][] = [];
      let block: string[] = [];
      for (const line of pageLines.slice(1)) {
        if (!line.trim()) {
          if (block.length) blocks.push(block);
          block = [];
        } else block.push(line.trim());
      }
      if (block.length) blocks.push(block);
      const forecastPage = pageTitle.startsWith('AANE WALE DIN');
      const nakshatraPage = pageTitle.startsWith('SABHI 27 NAKSHATRA');
      const taraPage = pageTitle === '9 TARA';
      const infoPage = pageTitle === 'AAPKI JAANKARI' || pageTitle === 'PRAMUKH BINDU';
      const smallBadge = forecastPage || nakshatraPage;
      const badgeText = pageTitle === 'AAPKI JAANKARI' || pageTitle === 'PRAMUKH BINDU' || pageTitle === 'AAKHRI BAAT' ? 'Om'
        : forecastPage ? String(days.length) : nakshatraPage ? '27' : taraPage ? '9' : badge;
      const badgeColor = pageTitle === 'AAJ KA LIVE HAAL' ? scoreColor(Number.parseInt(badgeText, 10))
        : smallBadge ? '0.45 0.25 0.08' : taraPage ? '0.10 0.25 0.55' : '0.85 0.45 0.05';
      const brown = '0.35 0.18 0.05';
      const orange = '0.85 0.45 0.05';
      const cardBorder = '0.89 0.75 0.45';
      let stream = '0.98 0.94 0.85 rg\n0 0 595 842 re\nf\n';
      stream += GOLD + ' RG\n1.5 w\n24 24 547 794 re\nS\n0.7 w\n30 30 535 782 re\nS\n';
      stream += '0.99 0.89 0.72 rg\n38 625 519 180 re\nf\nq\n38 625 519 180 re\nW\nn\n';
      const triangleColors = ['0.98 0.75 0.48', '0.94 0.69 0.67', '0.77 0.83 0.62', '0.72 0.79 0.84', '0.98 0.84 0.60'];
      for (let t = 0; t < 45; t++) {
        const x = 25 + ((t * 113 + i * 41) % 550);
        const y = 610 + ((t * 71 + i * 29) % 210);
        const w = 18 + ((t * 17 + i * 3) % 32);
        const h = 16 + ((t * 13 + i * 5) % 36);
        stream += triangleColors[(t + i) % triangleColors.length] + ' rg\n'
          + x + ' ' + y + ' m\n' + (x + w) + ' ' + (y + h / 3) + ' l\n'
          + (x + w / 3) + ' ' + (y + h) + ' l\nh\nf\n';
      }
      stream += 'Q\n';
      const circle = (cx: number, cy: number, radius: number) => {
        const k = radius * 0.55228475;
        return `${cx + radius} ${cy} m\n${cx + radius} ${cy + k} ${cx + k} ${cy + radius} ${cx} ${cy + radius} c\n`
          + `${cx - k} ${cy + radius} ${cx - radius} ${cy + k} ${cx - radius} ${cy} c\n`
          + `${cx - radius} ${cy - k} ${cx - k} ${cy - radius} ${cx} ${cy - radius} c\n`
          + `${cx + k} ${cy - radius} ${cx + radius} ${cy - k} ${cx + radius} ${cy} c\nh\n`;
      };
      stream += badgeColor + ' rg\n1 1 1 RG\n3 w\n' + circle(297, 730, smallBadge ? 34 : 58) + 'B\n';
      if (badgeText) {
        const badgeSize = smallBadge ? 30 : 36;
        stream += text(297 - textWidth(badgeText, badgeSize) / 2, 730 - badgeSize * 0.32, 'F2', badgeSize, '1 1 1', badgeText);
      }
      const titleSize = Math.min(20, 480 * 20 / Math.max(480, textWidth(pageTitle, 20)));
      stream += text(297.5 - textWidth(pageTitle, titleSize) / 2, 650, 'F2', titleSize, brown, pageTitle);
      const card = (x: number, top: number, width: number, height: number) => {
        const bottom = top - height;
        const r = 9;
        const k = r * 0.55228475;
        stream += `1 1 1 rg\n${cardBorder} RG\n1 w\n${x + r} ${bottom} m\n${x + width - r} ${bottom} l\n`
          + `${x + width - r + k} ${bottom} ${x + width} ${bottom + r - k} ${x + width} ${bottom + r} c\n`
          + `${x + width} ${top - r} l\n${x + width} ${top - r + k} ${x + width - r + k} ${top} ${x + width - r} ${top} c\n`
          + `${x + r} ${top} l\n${x + r - k} ${top} ${x} ${top - r + k} ${x} ${top - r} c\n`
          + `${x} ${bottom + r} l\n${x} ${bottom + r - k} ${x + r - k} ${bottom} ${x + r} ${bottom} c\nh\nB\n`;
      };
      const drawInfoCards = (entries: string[], firstTop: number) => {
        entries.forEach((entry, index) => {
          const x = 48 + (index % 2) * 257;
          const top = firstTop - Math.floor(index / 2) * 74;
          const width = index === entries.length - 1 && entries.length % 2 ? 499 : 242;
          const colon = entry.indexOf(':');
          const label = colon < 0 ? entry : entry.slice(0, colon);
          const value = colon < 0 ? '' : entry.slice(colon + 1).trim();
          card(x, top, width, 62);
          stream += text(x + 15, top - 19, 'F1', 10, '0 0 0', label);
          let size = 14;
          while (wrap(value, size, width - 30).length > 2 && size > 5) size -= 0.5;
          wrap(value, size, width - 30).forEach((line, lineIndex) => {
            stream += text(x + 15, top - 39 - lineIndex * (size + 2), 'F2', size, orange, line);
          });
        });
      };
      if (infoPage) {
        drawInfoCards(blocks.flat(), 605);
      } else {
        const intro = (forecastPage || nakshatraPage) && blocks[0] && !/^(Din \d+ -|\d+\. .* \| Swami:)/.test(blocks[0][0])
          ? blocks.shift() || [] : [];
        let top = 605;
        if (pageTitle === 'AAJ KA LIVE HAAL') {
          const metrics = blocks.flat().filter((line) => /^(Paisa|Prem|Kaam|Sehat): \d+%$/.test(line));
          drawInfoCards(metrics, top);
          for (const block of blocks) {
            for (let j = block.length - 1; j >= 0; j--) {
              if (/^(Paisa|Prem|Kaam|Sehat): \d+%$/.test(block[j])) block.splice(j, 1);
            }
          }
          top -= 148;
        }
        for (const line of intro) {
          for (const part of wrapMatter(line, 12)) {
            stream += text(68, top - 12, 'F1', 12, brown, part);
            top -= 17;
          }
        }
        if (intro.length) top -= 9;
        if (!forecastPage && !nakshatraPage) {
          const allLines = blocks.flat();
          blocks.splice(0, blocks.length, allLines);
        }
        const startSize = forecastPage || nakshatraPage ? 12 : taraPage ? 12.5 : 13;
        const prepare = (size: number) => blocks.map((items) => {
          const header = forecastPage ? items[0] : '';
          const body = forecastPage ? items.slice(1) : items;
          const rows = body.flatMap((line, index) => {
            const marker = nakshatraPage && index === 0 && line.includes('  <-- YE AAPKA NAKSHATRA HAI');
            const main = marker ? line.replace('  <-- YE AAPKA NAKSHATRA HAI', '') : line;
            const rowSize = nakshatraPage && index === 0 ? size * 14 / 12 : size;
            const result = wrapMatter(main, rowSize, pageTitle === 'AAKHRI BAAT').map((part) => ({
              line: part, size: rowSize, bold: (index === 0 && !forecastPage) || /^[A-Za-z ]+:$/.test(line), marker: false,
            }));
            if (marker) result.push({ line: '<-- YE AAPKA NAKSHATRA HAI', size, bold: true, marker: true });
            return result;
          });
          const gap = size * (forecastPage || nakshatraPage ? 1.5 : 19 / 13);
          return { header, rows, gap, height: (forecastPage ? 34 : 0) + 32 + rows.length * gap };
        });
        let size = startSize;
        let cards = prepare(size);
        const totalHeight = () => cards.reduce((sum, item) => sum + item.height, 0) + Math.max(0, cards.length - 1) * 12;
        while (totalHeight() > top - 65 && size > 4) {
          size -= 0.25;
          cards = prepare(size);
        }
        if (pageTitle === 'AAKHRI BAAT') top = (top + 65 + totalHeight()) / 2;
        cards.forEach((item) => {
          card(48, top, 499, item.height);
          if (forecastPage) {
            const score = item.header.match(/\|\s*Score\s+(\d+)%\s*$/i);
            const label = item.header.replace(/\s*\|\s*Score\s+\d+%\s*$/i, '');
            const value = Number(score?.[1] || 0);
            const color = scoreColor(value);
            stream += `${color} rg\n48 ${top - 34} 499 25 re\nf\n57 ${top - 9} 481 9 re\nf\n`;
            let headerSize = 12;
            while (textWidth(label, headerSize) > 400 && headerSize > 6) headerSize -= 0.5;
            stream += text(64, top - 22, 'F2', headerSize, '1 1 1', label);
            const scoreText = score ? score[1] + '%' : '';
            stream += text(531 - textWidth(scoreText, 12), top - 22, 'F2', 12, '1 1 1', scoreText);
          }
          let y = top - (forecastPage ? 34 : 0) - 21;
          item.rows.forEach((row) => {
            const labelled = (forecastPage || nakshatraPage) && !row.marker && !row.bold;
            if (labelled && /[A-Za-z ]+:/.test(row.line)) {
              const parts = row.line.split(/([A-Za-z ]+:)/g);
              let x = 68;
              for (const part of parts) {
                if (!part) continue;
                stream += text(x, y, /^[A-Za-z ]+:$/.test(part) ? 'F2' : 'F1', row.size, brown, part);
                x += textWidth(part, row.size);
              }
            } else {
              const x = pageTitle === 'AAKHRI BAAT' ? (595 - textWidth(row.line, row.size)) / 2 : 68;
              stream += text(x, y, row.bold ? 'F2' : 'F1', row.size, row.marker ? orange : brown, row.line);
            }
            y -= item.gap;
          });
          top -= item.height + 12;
        });
      }
      const footer = 'NakshatraLive.com - Page ' + (i + 1) + ' / ' + pages.length;
      stream += text((595 - textWidth(footer, 9)) / 2, 44, 'F1', 9, GOLD, footer);
      add(5 + i * 2, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << /Im1 ' + (5 + pages.length * 2) + ' 0 R >> >> /Contents ' + (6 + i * 2) + ' 0 R >>');
      add(6 + i * 2, '<< /Length ' + encoder.encode(stream).length + ' >>\nstream\n' + stream + '\nendstream');
      return;
    }
    let stream = '';
    stream += '0.98 0.94 0.85 rg\n0 0 595 842 re\nf\n';
    stream += '1 0.99 0.94 rg\n36 36 523 770 re\nf\n';
    stream += GOLD + ' RG\n2.2 w\n24 24 547 794 re\nS\n';
    stream += GOLD + ' RG\n0.7 w\n32 32 531 778 re\nS\n';
    for (const [cx, cy] of [[24,818],[571,818],[24,24],[571,24]]) {
      stream += GOLD + ' rg\n' + cx + ' ' + (cy+7) + ' m\n' + (cx+7) + ' ' + cy + ' l\n' + cx + ' ' + (cy-7) + ' l\n' + (cx-7) + ' ' + cy + ' l\nh\nf\n';
    }
    const t = i === 0 ? title : title;
    const tx = Math.max(48, (595 - t.length * 7.6) / 2);
    stream += text(tx, 782, 'F2', 16, BRIGHT, t);
    stream += GOLD + ' RG\n1 w\n150 768 m\n445 768 l\nS\n';
    stream += text(288, 762, 'F2', 10, BRIGHT, '* * *');
    let y = 738; if (pageLines[0] && pageLines[0].startsWith("COVER::")) { const cp = pageLines[0].split("::"); const rn = +cp[2] || 1; stream = "q\n595 0 0 842 0 0 cm\n/Im1 Do\nQ\n"; stream += "0.98 0.94 0.85 rg\n55 50 485 120 re\nf\n0.65 0.45 0.15 RG\n2 w\n55 50 485 120 re\nS\n"; stream += text(185,132,"F2",20,BRIGHT,"NakshatraLive Kundli"); stream += text(Math.max(60,(595-cp[1].length*12)/2),102,"F2",22,BRIGHT,cp[1].toUpperCase()); stream += text(172,76,"F2",13,BRIGHT,"AAPKA NAKSHATRA - AAPKA BHAGYA"); stream += text(Math.max(52,(595-(cp[3]+" Nakshatra - "+cp[4]+" Rashi").length*8)/2),582,"F2",14,"1 0.98 0.90",cp[3]+" Nakshatra - "+cp[4]+" Rashi"); stream += "1 0.98 0.90 RG\n1.6 w\n122 235 350 320 re\nS\n122 555 m\n472 235 l\nS\n472 555 m\n122 235 l\nS\n297 555 m\n472 395 l\n297 235 l\n122 395 l\nh\nS\n"; const pos=[[297,486],[210,525],[151,472],[151,390],[151,312],[210,262],[297,299],[385,262],[443,312],[443,390],[443,472],[385,525]]; for(let k=0;k<12;k++){const num=((rn-1+k)%12)+1; stream+=text(pos[k][0]-4,pos[k][1],"F2",15,"1 0.98 0.90",String(num));} stream += text(262,388,"F2",14,"1 0.98 0.90","Chandra");  pageLines.length=0; }
    for (const l of pageLines) {
      const head = l.startsWith('==') && l.endsWith('==');
      if (head) {
        y -= 8;
        const h = l.replace(/=/g, '').trim();
        stream += text(Math.max(52, (595 - h.length * 7.2) / 2), y, 'F2', 13.5, BRIGHT, h);
        y -= 6;
        stream += GOLD + ' RG\n0.6 w\n210 ' + y + ' m\n385 ' + y + ' l\nS\n';
        y -= 14;
      } else if (l.includes('AAPKA NAKSHATRA - AAPKA BHAGYA')) {
        stream += text(Math.max(52, (595 - l.length * 7.4) / 2), y, 'F2', 13, BRIGHT, l);
        y -= 17;
      } else if (l.trim() === '') {
        y -= 9;
      } else {
        const bold = /^(Din \d+|Janma Nakshatra:|Aapke liye aaj|\d+\. .*Swami:)/.test(l.trim());
        stream += text(52, y, bold ? 'F2' : 'F1', 11, bold ? BRIGHT : CREAM, l);
        y -= 15.5;
      }
    }
    stream += text(235, 44, 'F1', 9, GOLD, 'NakshatraLive.com  -  Page ' + (i + 1) + ' / ' + pages.length);
    add(5 + i * 2, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << /Im1 '+(5+pages.length*2)+' 0 R >> >> /Contents ' + (6 + i * 2) + ' 0 R >>');
    add(6 + i * 2, '<< /Length ' + encoder.encode(stream).length + ' >>\nstream\n' + stream + '\nendstream');
  });
  add(5 + pages.length * 2, '<< /Type /XObject /Subtype /Image /Width 750 /Height 1000 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCII85Decode /DCTDecode] /Length ' + (COVER85.length + 2) + ' >>\nstream\n' + COVER85 + '~>\nendstream');
  const total = 5 + pages.length * 2;
  const xref = pdfLength;
  pdf += 'xref\n0 ' + (total + 1) + '\n0000000000 65535 f \n';
  for (let i = 1; i <= total; i++) pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  pdf += 'trailer\n<< /Size ' + (total + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF';
  return encoder.encode(pdf);
}

const REPORT_CITY_ZONES: Record<string, string> = {
  Dubai: 'Asia/Dubai', Singapore: 'Asia/Singapore', London: 'Europe/London',
  'New York': 'America/New_York', 'San Francisco': 'America/Los_Angeles',
  Greenville: 'America/New_York', Toronto: 'America/Toronto', Sydney: 'Australia/Sydney',
};
function reportCity(place: string): { city: CityOption; zone: string; fallback: boolean } {
  const normalize = (s: string) => s.toLowerCase().replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
  const key = normalize(place);
  const matches = CITIES.filter((city) => [
    city.name, `${city.name}, ${city.region}`, formatCityFullLabel(city),
  ].some((label) => normalize(label) === key));
  const city = matches.length === 1 ? matches[0] : CITIES.find((item) => item.name === 'Delhi' && item.country === 'India')!;
  return { city, zone: city.country === 'India' ? 'Asia/Kolkata' : REPORT_CITY_ZONES[city.name], fallback: matches.length !== 1 };
}
function reportLocalParts(date: Date, zone: string) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const num = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return { year: num('year'), month: num('month'), day: num('day'), hour: num('hour'), minute: num('minute'), second: num('second') };
}
function reportBirthUtc(localMs: number, zone: string): Date {
  if (zone === 'Asia/Kolkata') return new Date(localMs - 19800000);
  let utc = localMs;
  for (let i = 0; i < 4; i++) {
    const p = reportLocalParts(new Date(utc), zone);
    const localAtUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    const next = utc + localMs - localAtUtc;
    if (next === utc) break;
    utc = next;
  }
  return new Date(utc);
}
function reportSunrise(day: Date, city: CityOption, zone: string): Date {
  const year = day.getUTCFullYear(), month = day.getUTCMonth(), date = day.getUTCDate();
  const n = Math.floor((Date.UTC(year, month, date) - Date.UTC(year, 0, 0)) / 86400000);
  const rad = Math.PI / 180, lngHour = city.lon / 15;
  const t = n + (6 - lngHour) / 24;
  const m = 0.9856 * t - 3.289;
  const lon = norm360(m + 1.916 * Math.sin(m * rad) + 0.020 * Math.sin(2 * m * rad) + 282.634);
  let ra = norm360(Math.atan(0.91764 * Math.tan(lon * rad)) / rad);
  ra += Math.floor(lon / 90) * 90 - Math.floor(ra / 90) * 90;
  const sinDec = 0.39782 * Math.sin(lon * rad);
  const cosH = (Math.cos(90.833 * rad) - sinDec * Math.sin(city.lat * rad))
    / (Math.sqrt(1 - sinDec * sinDec) * Math.cos(city.lat * rad));
  const utcHours = ((360 - Math.acos(cosH) / rad) / 15 + ra / 15 - 0.06571 * t - 6.622 - lngHour + 48) % 24;
  const base = Date.UTC(year, month, date) + utcHours * 3600000;
  for (const shift of [-1, 0, 1]) {
    const result = new Date(base + shift * 86400000);
    const p = reportLocalParts(result, zone);
    if (p.year === year && p.month === month + 1 && p.day === date) return result;
  }
  throw new Error('Cannot calculate sunrise for the selected city and date');
}
function reportSunset(day: Date, city: CityOption, zone: string): Date {
  const year = day.getUTCFullYear(), month = day.getUTCMonth(), date = day.getUTCDate();
  const n = Math.floor((Date.UTC(year, month, date) - Date.UTC(year, 0, 0)) / 86400000);
  const rad = Math.PI / 180, lngHour = city.lon / 15;
  const t = n + (18 - lngHour) / 24;
  const m = 0.9856 * t - 3.289;
  const lon = norm360(m + 1.916 * Math.sin(m * rad) + 0.020 * Math.sin(2 * m * rad) + 282.634);
  let ra = norm360(Math.atan(0.91764 * Math.tan(lon * rad)) / rad);
  ra += Math.floor(lon / 90) * 90 - Math.floor(ra / 90) * 90;
  const sinDec = 0.39782 * Math.sin(lon * rad);
  const cosH = (Math.cos(90.833 * rad) - sinDec * Math.sin(city.lat * rad))
    / (Math.sqrt(1 - sinDec * sinDec) * Math.cos(city.lat * rad));
  const utcHours = (Math.acos(cosH) / rad / 15 + ra / 15 - 0.06571 * t - 6.622 - lngHour + 48) % 24;
  const base = Date.UTC(year, month, date) + utcHours * 3600000;
  for (const shift of [-1, 0, 1]) {
    const result = new Date(base + shift * 86400000);
    const p = reportLocalParts(result, zone);
    if (p.year === year && p.month === month + 1 && p.day === date) return result;
  }
  throw new Error('Cannot calculate sunset for the selected city and date');
}
function buildPdfReportLines(name: string, dob: string, birthTime: string, birthPlace: string, planId: string, reportType: string, txnid: string): string[] {
  const L: string[] = [];
  const dm = dob.match(/(\d+)\/(\d+)\/(\d+)/);
  const tm = birthTime.match(/(\d+):(\d+)\s*(AM|PM)/i);
  let hh = tm ? (+tm[1]) % 12 : 12;
  if (tm && /pm/i.test(tm[3])) hh += 12;
  const { city, zone, fallback } = reportCity(birthPlace);
  const birth = reportBirthUtc(Date.UTC(dm ? +dm[3] : 1990, dm ? +dm[2] - 1 : 0, dm ? +dm[1] : 1, hh, tm ? +tm[2] : 0), zone);
  const moon = moonSidereal(birth);
  const ji = Math.floor(moon / (360 / 27)) % 27;
  const pada = Math.floor((moon % (360 / 27)) / (360 / 108)) + 1;
  const jan = NAKSHATRA[ji];
  const rashi = RASHI[Math.floor(moon / 30) % 12];
  const sun = sunSidereal(birth);
  const sunNak = NAKSHATRA[Math.floor(sun / (360 / 27)) % 27][1];
  const sunRashi = RASHI[Math.floor(sun / 30) % 12];
  const now = new Date();
  const today = reportLocalParts(now, zone);
  const localDay = new Date(Date.UTC(today.year, today.month - 1, today.day));
  const ti = nakIndex(reportSunrise(localDay, city, zone));
  const tara = ((ti - ji) % 9 + 9) % 9;
  const SCORE = [55, 85, 45, 80, 50, 90, 35, 75, 95];
  const clamp = (v: number) => Math.max(30, Math.min(98, v));
  const dateTxt = today.day + '/' + today.month + '/' + today.year;
  L.push('COVER::' + name + '::' + (Math.floor(moon / 30) % 12 + 1) + '::' + jan[1] + '::' + rashi); L.push('AAPKA NAKSHATRA - AAPKA BHAGYA', '27 Nakshatra System par based live report. Ye report aaj ke asli chandrama ke hisaab se bani hai.', '');
  L.push('== AAPKI JAANKARI ==', 'Name: ' + name, 'Janm Tithi: ' + dob, 'Janm Samay: ' + birthTime, 'Janm Sthan: ' + birthPlace, 'Plan: ' + planId, 'Report Date: ' + dateTxt, 'Verified Transaction: ' + txnid, '');
  const dig=(v:string)=>{let n=v.split("").reduce((a,c)=>a+(+c||0),0); while(n>9)n=String(n).split("").reduce((a,c)=>a+(+c),0); return n;}; const mul=dig(String(dm?dm[1]:1)); const bhag=dig(dob.replace(/[^0-9]/g,"")); const nam=dig(String(name.trim().split(" ")[0].toUpperCase().split("").reduce((a,c)=>a+((c.charCodeAt(0)>=65&&c.charCodeAt(0)<=90)?((c.charCodeAt(0)-65)%9)+1:0),0)));
  const relations: Record<string, { friends: string[]; enemies: string[] }> = {
    Surya: { friends: ['Chandra', 'Mangal', 'Guru'], enemies: ['Shukra', 'Shani'] },
    Chandra: { friends: ['Surya', 'Budh'], enemies: [] },
    Mangal: { friends: ['Surya', 'Chandra', 'Guru'], enemies: ['Budh'] },
    Budh: { friends: ['Surya', 'Shukra'], enemies: ['Chandra'] },
    Guru: { friends: ['Surya', 'Chandra', 'Mangal'], enemies: ['Budh', 'Shukra'] },
    Shukra: { friends: ['Budh', 'Shani'], enemies: ['Surya', 'Chandra'] },
    Shani: { friends: ['Budh', 'Shukra'], enemies: ['Surya', 'Chandra', 'Mangal'] },
  };
  const planet = (lord: string) => lord === 'Rahu' ? 'Shani' : lord === 'Ketu' ? 'Mangal' : lord;
  const scoreFor = (date: Date, ni: number) => {
    const t = ((ni - ji) % 9 + 9) % 9;
    const dateRoot = dig(date.getUTCDate() + '' + (date.getUTCMonth() + 1) + date.getUTCFullYear());
    const relation = relations[planet(jan[3])];
    const dailyLord = planet(NAKSHATRA[ni][3]);
    const graha = relation.friends.includes(dailyLord) ? 3 : relation.enemies.includes(dailyLord) ? -3 : 0;
    return clamp(SCORE[t] + (dateRoot === mul ? 5 : 0) + (dateRoot === bhag ? 5 : 0) + graha);
  };
  const sc = scoreFor(localDay, ti);
  L.push('== AAPKA JANMA NAKSHATRA ==', 'Jab aap paida hue, chandrama ' + jan[1] + ' nakshatra me tha. Isi ko janma nakshatra kehte hain, yahi aapke mann aur swabhav ki jad hai.');
  L.push('Janma Nakshatra: ' + jan[1] + ' (Pada ' + pada + ')', 'Chandra Rashi: ' + rashi, 'Nakshatra Swami Grah: ' + jan[3], 'Surya Nakshatra: ' + sunNak + ', Surya Rashi: ' + sunRashi, '');
  L.push('Aapka Swabhav: ' + jan[5] + '.', 'Career aur Paisa: ' + jan[6] + '.', 'Prem aur Parivar: ' + jan[7] + '.', 'Aapka Upay: ' + jan[8] + '.', '');
  L.push('== AAJ KA LIVE HAAL (' + dateTxt + ') ==', 'Abhi chandrama ' + NAKSHATRA[ti][1] + ' nakshatra me hai.');
  L.push('Aapke liye aaj ' + TARA_NAMES[tara] + ' Tara hai. Score: ' + sc + '%');
  L.push(TARA_LINES[tara]);
  L.push('Paisa: ' + clamp(sc + ((ti + ji) % 7) - 3) + '%   Prem: ' + clamp(sc + ((ti * 2 + ji) % 9) - 4) + '%   Kaam: ' + clamp(sc + ((ti + ji * 3) % 8) - 3) + '%   Sehat: ' + clamp(sc + ((ti * 3 + ji) % 6) - 2) + '%', '');
  L.push('== PRAMUKH BINDU ==','Mulank: '+mul,'Bhagyank: '+bhag,'Namank: '+nam,'Shubh Rashi: '+rashi,'Shubh Ank: '+mul+', '+bhag+', '+nam,'Swami Grah: '+jan[3],'Shubh Rang: Safed, Sunehra','Shubh Din: Shukravar, Somvar',''); L.push('== MULANK ==','Mulank: '+mul,'Janm tithi ke ank se banta hai. Ye aapka swabhav, soch aur faisla lene ka tareeka batata hai.','Logon ke saamne aap kaise dikhte hain, mushkil me kaise khade hote hain, ye sab Mulank se samajh aata hai.','Apne Mulank wale din bade kaam shuru karein, us din mann zyada saath deta hai.','Gussa aur jaldbazi par kabu rakhein, yahi is ank ki sabse badi seekh hai.','');
 L.push('== BHAGYANK ==','Bhagyank: '+bhag,'Poori janm tithi jodne se banta hai. Ye jeevan ka raasta, badi safalta aur kismat ka mod batata hai.','Mehnat ka phal kab aur kis kaam me milega, iska ishara Bhagyank deta hai.','Is ank wale saal aur umar me bade badlav aate hain, unse darna nahi, taiyaar rehna hai.','Sabr rakhein, Bhagyank dheere khulta hai par pakka phal deta hai.','');
 L.push('== NAMANK ==','Namank: '+nam,'Aapke pehle naam ke aksharon se banta hai. Ye naam ki energy hai, log aapko is roop me dekhte hain.','Naam bolne aur likhne se jo asar padta hai, wahi Namank hai.','Kaam ki jagah apna poora naam saaf likhein, naam chhupana is ank ko kamzor karta hai.','Shubh Ank: '+mul+', '+bhag+', '+nam+' - ye teen ank aapke liye sabse zyada kaam ke hain.','');
 L.push('== SHUBH STHAN ==','Aapke liye dakshin-poorv disha shubh rahegi. Is disha me kiya kaam safalta dega.','Ghar me pooja ka sthan uttar-poorv me rakhein.','Baithe to munh poorv ya uttar ki taraf rakhein, mann zyada lagta hai.','Bistar ka sirhana dakshin ki taraf rakhna neend ke liye achha rehta hai.',''); L.push('== SWASTHYA ==','Chandrama ka prabhav mann aur shareer dono par rehta hai. Neend poori lein, paani zyada piyein.','Tanav mann me na rakhein. Roz subah tahalna sabse achha rahega.','Khana samay par khayein, raat ko halka khana lein.','Aankhon aur pet ka dhyan rakhein, mobile kam chalana mann ko shant rakhta hai.',''); L.push('== SHUBH SAMAY ==','Subah ka samay naye kaam ki shuruaat ke liye achha rehta hai.','Bada faisla score zyada wale din lein, kam score wale din savdhani rakhein.','Subah 9 se 11 aur shaam 5 se 7 ka samay aam taur par shubh rehta hai.','Rahu kaal me naya kaam shuru na karein, purana kaam niptayein.',''); L.push('== CAREER CHUNAV ==','Career aur Paisa: '+jan[6]+'.','Apne swabhav ke hisaab se kaam chunein, logon se judna aapki taakat hai.','Ek kaam par tik kar mehnat karein, baar baar raasta badalna nuksan deta hai.','Paisa bachana seekhein, kamai se zyada bachat kaam aati hai.',''); L.push('== VRAT EVAM UPAY ==','Aapka Upay: '+jan[8]+'.','Shanivar ko jaruratmand ko khana khilayein. Somvar ko Shiv ji ko jal chadhayein.','Badon ka aashirwad lein, yahi sabse bada upay hai.','Somvar ka vrat mann ko shanti deta hai.','Roz subah suraj ko jal dein aur badon ke pair chhuein.','');
  const lucky = (index: number) => ({
    ank: index % 9 + 1,
    rang: ['Laal', 'Safed', 'Peela', 'Hara', 'Neela', 'Gulabi', 'Sunehra', 'Kesariya', 'Baingani'][(index + Math.floor(index / 9)) % 9],
    din: ['Ravivar', 'Somvar', 'Mangalvar', 'Budhvar', 'Guruvar', 'Shukravar', 'Shanivar'][index % 7],
    disha: ['Poorv', 'Uttar', 'Dakshin', 'Paschim', 'Uttar-poorv', 'Dakshin-poorv', 'Dakshin-paschim', 'Uttar-paschim', 'Poorv'][index % 9],
  });
  const adviceByTara = [
    'Apni jaruraton par dhyan dein', 'Avsaron ko parakh kar aage badhein', 'Savdhani se kharch aur baat sambhalein',
    'Ghar aur mann me santulan banayein', 'Rukawat par dhairya se kaam lein', 'Mehnat ko sahi disha dein',
    'Zaroori baaton ko dobara jaanchein', 'Saathiyon se sahyog lein', 'Achhe mauke par soch samajh kar kadam badhayein',
  ];
  const dailyFocus = [
    'apni pehli prathmikta likhein', 'zaroori kagaz sambhalein', 'kisi apne ki baat sunein',
    'adhura kaam poora karein', 'kharch ka chhota hisaab rakhein', 'kaam ki seema tay karein',
    'seekhne ke liye samay nikalein', 'apne din ki yojana dekhein', 'chhoti bachat par dhyan dein',
    'samay par vishram lein', 'sawal pooch kar spashtata lein', 'ek zaroori sandesh bhejein',
    'apni pragati ka mulyankan karein', 'kaam ko chhote kadmon me baantein', 'ghar ki vyavastha sudharein',
    'agla kadam diary me likhein', 'kisi vishwaspatra se rai lein', 'apni zimmedariyan tarteeb dein',
    'bina jaldbazi ke faisla sochein', 'lambe samay ka lakshya yaad karein', 'apne hunar ka abhyas karein',
    'kisi ki madad ka aabhar jatayein', 'apne budget ki samiksha karein', 'baatcheet me narmi rakhein',
    'agle din ka samay tay karein', 'ek purana vaada yaad karein', 'zaroori jaankari janch lein',
    'parivar ke liye waqt rakhein', 'apni mehnat ka lekha dekhein', 'is mahine ki seekh likhein',
  ];
  const dayScores = (score: number, transit: number) => {
    const offsets = [[0, 1, 0, -1], [3, 0, 2, 0], [-2, 0, -1, -2],
      [0, 2, 0, 1], [-1, -1, -2, 0], [1, 0, 3, 0],
      [-2, -1, -2, -1], [0, 3, 1, 0], [2, 2, 2, 1]][((transit - ji) % 9 + 9) % 9];
    return { paisa: clamp(score + offsets[0]), prem: clamp(score + offsets[1]), kaam: clamp(score + offsets[2]), sehat: clamp(score + offsets[3]) };
  };
  const days = reportType === '365day' ? 365 : reportType === '30day' ? 30 : 0;
  if (days) {
    L.push('== AANE WALE ' + days + ' DIN, DAY-WISE ==', 'Har din ' + (fallback ? 'Delhi' : 'janm sthan') + ' ke suryoday par nakshatra se tara nikali gayi hai.', 'Score aapke Tara aur ank par based sanketik ank hai.');
    if (fallback) L.push('Panchang Delhi ke suryoday par based hai.');
    L.push('');
  }
  for (let i = 0; i < days; i++) {
    const di = new Date(localDay.getTime() + i * 86400000);
    const ni = nakIndex(reportSunrise(di, city, zone));
    const t = ((ni - ji) % 9 + 9) % 9;
    const score = scoreFor(di, ni);
    L.push('Din ' + (i + 1) + ' - ' + di.getUTCDate() + '/' + (di.getUTCMonth() + 1) + '/' + di.getUTCFullYear() + ' | Nakshatra: ' + NAKSHATRA[ni][1] + ' | ' + TARA_NAMES[t] + ' Tara | Score ' + score + '%');
    L.push('   ' + TARA_LINES[t]); L.push('   Shubh Rang: ' + ['Safed','Peela','Laal','Hara','Neela','Gulabi','Kala','Kesariya','Sunehra'][t] + ' | Shubh Samay: subah 9-11, shaam 5-7'); L.push('   Kya Karein: ' + (score>=75?'bada kaam, paisa aur nayi shuruaat aaj karein':'purana kaam niptayein, shanti se kaam karein')); L.push('   Kya Na Karein: ' + (score>=75?'ghamand aur jaldbazi na karein':'behes, udhaar aur bada risk na lein')); L.push('   Savdhani Samay: dopahar 12-1:30, is samay naya kaam shuru na karein.','');
    const scores = dayScores(score, ni);
    L.push('   Paisa: ' + scores.paisa + '% | Prem: ' + scores.prem + '% | Kaam: ' + scores.kaam + '% | Sehat: ' + scores.sehat + '%');
    L.push('   Aaj Ki Salah: ' + adviceByTara[t] + '; ' + dailyFocus[i % dailyFocus.length] + '.', '');
  }
  if (reportType === 'yearly') {
    const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
    for (let i = 0; i < 12; i++) {
      const month = new Date(Date.UTC(today.year, today.month - 1 + i, 1));
      const next = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 1));
      const good: number[] = [], careful: number[] = [];
      let total = 0, count = 0;
      for (let time = month.getTime(); time < next.getTime(); time += 86400000) {
        const day = new Date(time), ni = nakIndex(reportSunrise(day, city, zone));
        const taraIndex = ((ni - ji) % 9 + 9) % 9;
        total += scoreFor(day, ni);
        count++;
        if (taraIndex === 1 || taraIndex === 8) good.push(day.getUTCDate());
        if (taraIndex === 2 || taraIndex === 4 || taraIndex === 6) careful.push(day.getUTCDate());
      }
      L.push('== MAHINA ' + months[month.getUTCMonth()].toUpperCase() + ' ' + month.getUTCFullYear() + ' ==',
        'Suryoday par aadharit 12-mahine ki sanketik yojana.',
        'Ausat Score: ' + Math.round(total / count) + '%',
        'Sampat aur Param Mitra Tithiyan: ' + (good.length ? good.join(', ') : 'Is mahine koi nahi'),
        'Savdhani Tithiyan: ' + (careful.length ? careful.join(', ') : 'Is mahine koi nahi'),
        'Score aapke Tara aur ank par based sanketik ank hai.');
      if (fallback) L.push('Panchang Delhi ke suryoday par based hai.');
      L.push('');
    }
  }
  L.push('', '== 9 TARA SIMPLE BHASHA ME ==', 'Janma nakshatra se aaj ke nakshatra tak ginne par 9 tara banti hain. Yahi batati hai din kaisa rahega.');
  for (let t = 0; t < 9; t++) L.push((t + 1) + '. ' + TARA_NAMES[t] + ' Tara (Score ' + SCORE[t] + '%): ' + TARA_LINES[t]);
  L.push('', '== SABHI 27 NAKSHATRA, SIMPLE BHASHA ME ==', 'Har insaan ka janma nakshatra in 27 me se ek hota hai. Apne parivar walon ka nakshatra bhi isse samajh sakte hain.', '');
  NAKSHATRA.forEach((n, i) => {
    L.push((i + 1) + '. ' + n[1] + (i === ji ? '  <-- YE AAPKA NAKSHATRA HAI' : '') + ' | Swami: ' + n[3] + ' | Rashi: ' + n[4]);
    L.push('   Swabhav: ' + n[5] + '.');
    L.push('   Career: ' + n[6] + '.');
    L.push('   Prem: ' + n[7] + '.');
    L.push('   Upay: ' + n[8] + '.');
    const signs = lucky(i);
    L.push('   Shubh Ank: ' + signs.ank + ' | Shubh Rang: ' + signs.rang + ' | Shubh Din: ' + signs.din, '');
  });
  L.push('== AAKHRI BAAT ==', 'Roz subah apna live score dekhein. Score zyada wale din bade kaam karein, kam wale din purane kaam niptayein aur behes se bachein. Yahi 27 Nakshatra System ka simple niyam hai.', 'NakshatraLive.com - Aapka Nakshatra, Aapka Bhagya');
  const numericProfiles = [
    { meaning: 'netritva aur nayi shuruaat', strength: 'pahal aur atmavishwas', weakness: 'zid aur akele faisle', work: 'zimmedari aur naye vichar', family: 'spashtata aur samman', remedy: 'Ravivar ko surya ko jal dein' },
    { meaning: 'sahyog aur samvedansheelta', strength: 'sunna aur meljol', weakness: 'duvidha aur zyada chinta', work: 'sajhedari aur dhairya', family: 'samajh aur naram baat', remedy: 'Somvar ko shant dhyan karein' },
    { meaning: 'gyaan aur abhivyakti', strength: 'seekhna aur salah dena', weakness: 'adhik ummeedein', work: 'shiksha aur rachnatmak yojana', family: 'khuli baatcheet', remedy: 'Guruvar ko gyaan ya pustak baantein' },
    { meaning: 'vyavastha aur alag soch', strength: 'mehnat aur nayi drishti', weakness: 'bechaini aur kathor niyam', work: 'yojana aur takneeki kaushal', family: 'bharosa aur sthirta', remedy: 'roz kaam ki suchi banayein' },
    { meaning: 'badlav aur sanchar', strength: 'anukoolan aur tez samajh', weakness: 'bhatakna aur jaldbaazi', work: 'sampark aur naye kaushal', family: 'hansi aur samvad', remedy: 'Budhvar ko hari moong daan karein' },
    { meaning: 'zimmedari aur samanjasya', strength: 'dekhbhal aur saundarya bodh', weakness: 'doosron ke liye khud ko bhoolna', work: 'seva aur rachnatmak kaam', family: 'sneh aur sahyog', remedy: 'Shukravar ko safed phool arpit karein' },
    { meaning: 'khoj aur gehri soch', strength: 'vishleshan aur antardrishti', weakness: 'alag rehna aur sandeh', work: 'shodh aur soch samajh kar kaam', family: 'bharose ke saath niji jagah', remedy: 'roz kuch samay shant baithen' },
    { meaning: 'anushasan aur dridhata', strength: 'sabr aur zimmedari', weakness: 'kaam ka adhik bojh', work: 'lambi yojana aur niyamit bachat', family: 'vaade nibhana', remedy: 'Shanivar ko zarooratmand ki madad karein' },
    { meaning: 'utsah aur seva', strength: 'sahas aur madad ki bhavna', weakness: 'gussa aur jald pratikriya', work: 'sakaratmak pahal aur parishram', family: 'udarta aur sahyog', remedy: 'Mangalvar ko seva ka ek kaam karein' },
  ];
  const profile = (number: number) => numericProfiles[number >= 1 && number <= 9 ? number - 1 : 0];
  const numberSection = (label: string, number: number, source: string) => {
    const p = profile(number);
    return [
      label + ': ' + number,
      'Iska Matlab:', source + ' se bana ' + label + ' ' + number + ' hai.', 'Is ank ka sanket ' + p.meaning + ' se juda hai.',
      'Aapki Taakat:', p.strength + ' aapki khasiyat ho sakti hai.', 'In gunon ko apne lakshya me lagayein.',
      'Aapki Kamzori:', p.weakness + ' par nazar rakhein.', 'Kadam uthane se pehle thoda samay lein.',
      'Paisa Aur Kaam:', p.work + ' par dhyan dein.', 'Bade kharch se pehle budget jaanchein.',
      'Prem Aur Parivar:', p.family + ' ko mahatva dein.', 'Apnon ki baat sun kar apni rai rakhein.',
      'Upay:', p.remedy + '.', 'Apni dincharya me niyamitata rakhein.',
    ];
  };
  const signs = lucky(ji);
  const scores = dayScores(sc, ti);
  const replacements: Record<string, string[]> = {
    'AAPKI JAANKARI': [
      'Name: ' + name, 'Janm Tithi: ' + dob, 'Janm Samay: ' + birthTime, 'Janm Sthan: ' + birthPlace,
      'Janma Nakshatra: ' + jan[1], 'Pada: ' + pada, 'Chandra Rashi: ' + rashi, 'Swami Grah: ' + jan[3],
      'Plan: ' + planId, 'Report Date: ' + dateTxt, 'Verified Transaction: ' + txnid,
    ],
    'PRAMUKH BINDU': [
      'Mulank: ' + mul, 'Bhagyank: ' + bhag, 'Namank: ' + nam, 'Janma Nakshatra: ' + jan[1],
      'Chandra Rashi: ' + rashi, 'Swami Grah: ' + jan[3], 'Shubh Ank: ' + mul + ', ' + bhag + ', ' + nam,
      'Shubh Rang: ' + signs.rang, 'Shubh Din: ' + signs.din, 'Shubh Disha: ' + signs.disha,
    ],
    'MULANK': numberSection('Mulank', mul, 'Janm tithi ke din'),
    'BHAGYANK': numberSection('Bhagyank', bhag, 'Poori janm tithi'),
    'NAMANK': numberSection('Namank', nam, 'Pehle naam ke aksharon'),
    'AAPKA JANMA NAKSHATRA': [
      'Janma Nakshatra: ' + jan[1] + ' (Pada ' + pada + ')', 'Chandra Rashi: ' + rashi,
      'Swabhav:', jan[5] + '.', 'Yeh gun apne faislon aur vyavhar me pehchan sakte hain.',
      'Pada:', 'Aapka pada ' + pada + ' hai, jo nakshatra ka ek chauthai bhaag hai.',
      'Yeh janm samay par chandrama ki sthiti se nikala gaya hai.',
      'Swami Grah:', jan[1] + ' ka swami ' + jan[3] + ' maana jata hai.',
      'Parampara me is grah ko nakshatra ki vyakhya se joda jata hai.',
      'Taakat:', jan[5] + '.', 'Is visheshata ko apne kaam me jagah dein.',
      'Kamzori:', 'Apni taakat ka ati prayog karne se bachein.', 'Jaldbaazi se pehle doosri rai sunein.',
      'Upay:', jan[8] + '.', 'Career: ' + jan[6] + '.', 'Prem: ' + jan[7] + '.',
      'Surya Nakshatra: ' + sunNak + ', Surya Rashi: ' + sunRashi,
    ],
    'AAJ KA LIVE HAAL': [
      'Paisa: ' + scores.paisa + '%', 'Prem: ' + scores.prem + '%', 'Kaam: ' + scores.kaam + '%', 'Sehat: ' + scores.sehat + '%',
      'Aaj Ka Tara:', 'Aaj chandrama ' + NAKSHATRA[ti][1] + ' me hai; aapki ' + TARA_NAMES[tara] + ' Tara hai. Score: ' + sc + '%.',
      TARA_LINES[tara], 'Kya Karein:', adviceByTara[tara] + '.', 'Kya Na Karein:',
      'Jaldbaazi aur behes se bachein; paise ke faisle soch samajh kar lein.',
      'Shubh Samay:', 'Subah 9-11 aur shaam 5-7 ka samay dekhein.',
      'Savdhani Samay:', 'Dopahar 12-1:30 me naya kaam shuru karne se pehle vichar karein.',
    ],
    'SHUBH STHAN': [
      'Aapki Disha:', jan[1] + ' ke liye ' + signs.disha + ' ek paramparik shubh sanket hai.', 'Kaam ka sthan saaf aur suvidhajanak rakhein.',
      'Ghar Ka Kona:', 'Pooja ya shant baithne ke liye uttar-poorv chun sakte hain.', 'Wahan paryapt roshni aur hawa rakhein.',
      'Kaam Ki Jagah:', 'Aapki taakat ' + profile(mul).strength + ' se judi hai.', 'Dhyan bhang karne wali cheezein kam rakhein.',
      'Aaram:', 'Sone ki jagah saaf aur aaramdayak rakhein.', 'Apni suvidha ke hisaab se vyavastha badlein.',
    ],
    'SWASTHYA': [
      'Dincharya:', 'Niyamit neend aur aaram ke liye samay nikalein.', 'Apni avashyakta ke anusaar paani aur santulit bhojan lein.',
      'Mann:', jan[1] + ' ka swabhav: ' + jan[5] + '.', 'Tanav lage to kisi vishwaspatra se baat karein.',
      'Sharirik Dekhbhal:', 'Apni kshamata ke hisaab se tahalna ya halka vyayam karein.', 'Lagatar baithne par beech me vishram lein.',
      'Zaroori Salah:', 'Yeh jyotishiya sanket chikitsa salah nahi hain.', 'Lakshan ya swasthya ki chinta par doctor se sampark karein.',
    ],
    'SHUBH SAMAY': [
      'Aapka Din:', jan[1] + ' ke liye ' + signs.din + ' ek paramparik sanket hai.', 'Zaroori kaam apni taiyaari ke saath tay karein.',
      'Subah:', 'Subah 9-11 ka samay yojana aur shuruaat ke liye dekh sakte hain.', 'Pehle zaroori jaankari jaanch lein.',
      'Shaam:', 'Shaam 5-7 me adhure kaam aur baatcheet sambhalein.', 'Apne parivar ke liye samay nikalein.',
      'Savdhani:', 'Dopahar 12-1:30 me faislon par atirikt vichar karein.', 'Sirf score ke aadhar par bada faisla na lein.',
    ],
    'CAREER CHUNAV': [
      'Nakshatra Ka Sanket:', jan[6] + '.', 'Apni ruchi aur anubhav ko bhi mahatva dein.',
      'Aapki Taakat:', 'Mulank ' + mul + ' ki ' + profile(mul).strength + ' ka sahara lein.', 'Ek hunar ko niyamit abhyas se nikhaarein.',
      'Kaam Ki Yojana:', 'Bhagyank ' + bhag + ' me ' + profile(bhag).work + ' ka sanket hai.', 'Lakshya ko chhote kadmon me baant kar pragati dekhein.',
      'Paisa:', 'Aay aur kharch ka hisaab banayein.', 'Nivesh ya bada kharch karne se pehle jaankari aur salah lein.',
    ],
    'VRAT EVAM UPAY': [
      'Nakshatra Upay:', jan[8] + '.', 'Aapka swami grah ' + jan[3] + ' maana jata hai.',
      'Ank Ka Upay:', profile(mul).remedy + '.', 'Isse apni suvidha aur aastha ke anusaar apnayein.',
      'Seva:', signs.din + ' ko kisi zarooratmand ki madad kar sakte hain.', 'Badon ka samman aur aabhar vyakt karein.',
      'Vrat Aur Dhyan:', 'Vrat karna vyaktigat vikalp hai, zaroori nahi.', 'Swasthya ki sthiti ho to pehle doctor ki salah lein.',
    ],
    'AAKHRI BAAT': [
      name + ', aapka janma nakshatra ' + jan[1] + ' aur chandra rashi ' + rashi + ' hai.',
      'Aapke ank ' + mul + ', ' + bhag + ' aur ' + nam + ' hain.',
      'Apni taakat ' + profile(mul).strength + ' ko pehchanein.',
      'Apne nakshatra ki seekh: ' + jan[5] + '.',
      'Roz ka score ek sanket hai, nishchit parinam nahi.',
      'Kaam aur paise ke faisle poori jaankari se lein.',
      'Apni sehat aur rishte ke liye bhi samay rakhein.',
      'NakshatraLive.com - Aapka Nakshatra, Aapka Bhagya',
    ],
  };
  for (let i = 0; i < L.length; i++) {
    if (!L[i].startsWith('==') || !L[i].endsWith('==')) continue;
    const heading = L[i].replace(/=/g, '').trim();
    const key = heading.startsWith('AAJ KA LIVE HAAL') ? 'AAJ KA LIVE HAAL' : heading;
    if (!replacements[key]) continue;
    let end = i + 1;
    while (end < L.length && !L[end].startsWith('==')) end++;
    L.splice(i + 1, end - i - 1, ...replacements[key], '');
  }
  return L;
}

const PERSONAS: Record<string, { name: string; age: number; prompt: string; temperature: number }> = {
  rohit: { name: 'गुरु रोहित जी', age: 32, temperature: 0.95, prompt: 'Tumhara andaaz dost jaisa hai. Chhoti, tez, seedhi baat. Career, paisa aur aaj kya karna hai, is par sabse zyada zor do. Pehli line me seedha jawab do. Upay practical action wala do. Buzurgon wali bhasha mat use karo.' },
  sanjay: { name: 'गुरु संजय जी', age: 48, temperature: 0.8, prompt: 'Tumhara andaaz shant aur balanced hai. Nakshatra aur aaj ke din ki energy par zor do. Pehle aaj ki sthiti samjhao, phir jawab do. Upay mantra, din ya rang se juda do.' },
  vishwanath: { name: 'आचार्य विश्वनाथ जी', age: 68, temperature: 0.7, prompt: 'Tumhara andaaz buzurgon jaisa hai, anubhav bhara. Kabhi kabhi beta keh kar baat karo. Lagna aur grahon ki gehri baat simple shabdon me samjhao. Upay daan, path ya bado ka aashirwad wala do.' },
  shanti: { name: 'गुरु माँ शांति देवी', age: 62, temperature: 0.85, prompt: 'Tumhara andaaz maa jaisa pyar bhara hai. Mann ki shanti, ghar aur parivar par zor do. Pehle tasalli do, phir jawab do. Upay ghar ka simple upay do. Sakht ya darane wali baat mat karo.' },
};

const NAKSHATRA: string[][] = [
  ['ashwini','Ashwini','अश्विनी','Ketu','Mesh','Tez dimag, nayi shuruaat me sabse aage, rukna pasand nahi','Doctor, sports, travel aur startup me chamakte hain','Prem me seedhe aur wafadar, lekin jaldbazi se bigadta hai','Mangalwar ko hanuman ji ko sindoor chadhayein'],
  ['bharani','Bharani','भरणी','Shukra','Mesh','Zimmedari uthane wale, andar se bahut mazboot','Finance, kala aur management me safalta','Prem gehra hota hai, rishta nibhate hain','Shukravar ko safed phool arpit karein'],
  ['krittika','Krittika','कृत्तिका','Surya','Mesh-Vrishabh','Saaf baat, tez buddhi, netritva ki shakti','Sarkari kaam, shiksha aur netritva me aage','Prem me izzat chahte hain, dhokha bardasht nahi','Roz subah surya ko jal dein'],
  ['rohini','Rohini','रोहिणी','Chandra','Vrishabh','Sundarta aur sukh pasand, mann shant aur sthir','Business, khana, fashion aur zameen se labh','Prem me bahut pyar dene wale, ghar basana pasand','Somvar ko shiv ji ko doodh chadhayein'],
  ['mrigashira','Mrigashira','मृगशिरा','Mangal','Vrishabh-Mithun','Khoj karne wale, naram bol, hamesha kuch naya seekhte hain','Research, lekhan aur yatra se jude kaam','Prem me dost jaisa rishta chahte hain','Budhvar ko hari sabzi daan karein'],
  ['ardra','Ardra','आर्द्रा','Rahu','Mithun','Gehri soch, mushkil me aur mazboot hote hain','Technology, research aur mushkil kaam suljhane me mahir','Prem me samajhne wala saathi chahiye','Shanivar ko kaale til daan karein'],
  ['punarvasu','Punarvasu','पुनर्वसु','Guru','Mithun-Kark','Gir kar phir uthne wale, ummeed kabhi nahi chhodte','Shiksha, salah aur dharmik kaam me safalta','Prem me suraksha aur bharosa dete hain','Guruvar ko peeli dal daan karein'],
  ['pushya','Pushya','पुष्य','Shani','Kark','Sabse shubh nakshatra, daya aur sthirta inki pehchan','Sthir naukri, business aur parivar ki zimmedari me best','Prem me maa jaisa pyar aur dekhbhal','Shanivar ko peepal par diya jalayein'],
  ['ashlesha','Ashlesha','आश्लेषा','Budh','Kark','Tez dimag, baat ki teh tak jane wale','Rajniti, jaanch aur business ki chaal me mahir','Prem me gehra lagav, shak se bachna hoga','Somvar ko shivling par jal chadhayein'],
  ['magha','Magha','मघा','Ketu','Singh','Shaan aur izzat wale, purkhon ka aashirwad saath','Netritva, sarkar aur bade pad par pahunchte hain','Prem me raja jaisa vyavhaar, izzat sabse upar','Pitron ke naam par daan karein'],
  ['purva-phalguni','Purva Phalguni','पूर्वा फाल्गुनी','Shukra','Singh','Mauj aur kala pasand, doston ke priya','Film, kala, fashion aur manoranjan me chamak','Prem inke liye jeevan ka sabse bada sukh','Shukravar ko gulab ka phool chadhayein'],
  ['uttara-phalguni','Uttara Phalguni','उत्तरा फाल्गुनी','Surya','Singh-Kanya','Madadgar aur bharosemand, vaada nibhate hain','Samaj seva, prabandhan aur sthir career','Prem me wafadari aur lambe rishte','Roz surya ko jal aur gayatri jap'],
  ['hasta','Hasta','हस्त','Chandra','Kanya','Haath ke hunar wale, har kaam safai se karte hain','Hastkala, ilaaj aur hisaab kitab me mahir','Prem me chhoti chhoti khushiyon ka dhyan rakhte hain','Budhvar ko ganesh ji ko durva chadhayein'],
  ['chitra','Chitra','चित्रा','Mangal','Kanya-Tula','Sundarta aur design ki samajh, chamakdar vyaktitva','Design, vastukala aur fashion me naam','Prem me akarshan bahut, saathi sundar chahte hain','Mangalwar ko laal phool chadhayein'],
  ['swati','Swati','स्वाति','Rahu','Tula','Azaad khayal, hawa ki tarah behne wale','Business, videsh aur swatantra kaam me safalta','Prem me azaadi aur bharosa dono chahiye','Shukravar ko safed mithaas baantein'],
  ['vishakha','Vishakha','विशाखा','Guru','Tula-Vrishchik','Lakshya par nazar, jeet kar hi mante hain','Pratiyogita, rajneeti aur bade lakshya me jeet','Prem me poori shiddat, aadha rishta pasand nahi','Guruvar ko guruon ka aashirwad lein'],
  ['anuradha','Anuradha','अनुराधा','Shani','Vrishchik','Dosti aur wafadari inki sabse badi taakat','Sangathan, videsh aur team ke kaam me safalta','Prem me dost pehle, saathi baad me','Shanivar ko mazdoor ko khana khilayein'],
  ['jyeshtha','Jyeshtha','ज्येष्ठा','Budh','Vrishchik','Bade bhai jaisi zimmedari, raksha karne wale','Suraksha, prashasan aur netritva me aage','Prem me raksha aur izzat dete hain','Budhvar ko hari moong daan karein'],
  ['mula','Mula','मूल','Ketu','Dhanu','Jad tak jane wale, sach ki khoj me rehte hain','Research, darshan aur ilaaj me gehrai','Prem me sachchai chahiye, dikhawa pasand nahi','Guruvar ko peepal ki jad me jal dein'],
  ['purva-ashadha','Purva Ashadha','पूर्वाषाढ़ा','Shukra','Dhanu','Jeet ka junoon, haar manna seekha hi nahi','Khel, vakalat aur prachar me jeet','Prem me garv aur pyar dono bharpur','Shukravar ko jal me mishri mila kar piyein'],
  ['uttara-ashadha','Uttara Ashadha','उत्तराषाढ़ा','Surya','Dhanu-Makar','Dheere dheere pakki jeet, mehnat ka phal der se par bada','Sarkari pad, netritva aur lambe career me safalta','Prem me sthir aur zimmedar saathi','Roz subah surya namaskar karein'],
  ['shravana','Shravana','श्रवण','Chandra','Makar','Sunne aur seekhne wale, gyaan inki shakti','Shiksha, media aur salah ke kaam me naam','Prem me baat sunne wala saathi chahiye','Somvar ko safed vastra daan karein'],
  ['dhanishta','Dhanishta','धनिष्ठा','Mangal','Makar-Kumbh','Dhan aur lay dono, sangeet se lagav','Sangeet, sampatti aur business me labh','Prem me saathi ko aage badhate hain','Mangalwar ko hanuman chalisa padhein'],
  ['shatabhisha','Shatabhisha','शतभिषा','Rahu','Kumbh','Sau ilaaj jane wale, rahasya bhara dimag','Ilaaj, technology aur research me mahir','Prem me niji jagah chahiye, chipakna pasand nahi','Shanivar ko neele phool chadhayein'],
  ['purva-bhadrapada','Purva Bhadrapada','पूर्वा भाद्रपद','Guru','Kumbh-Meen','Gehri soch, duniya badalne ka sapna','Darshan, samaj sudhar aur bade kaam','Prem me aadarsh saathi dhundte hain','Guruvar ko kele ke ped par jal dein'],
  ['uttara-bhadrapada','Uttara Bhadrapada','उत्तरा भाद्रपद','Shani','Meen','Shant samundar jaise, andar bahut gehrai','Salah, dhyaan aur sthir business me safalta','Prem me shanti aur bharosa sabse bada','Shanivar ko sarson ke tel ka diya jalayein'],
  ['revati','Revati','रेवती','Budh','Meen','Dayalu mann, sabko raasta dikhane wale','Yatra, dekhbhal aur kala me safalta','Prem me naram dil, saathi ki har baat samajhte hain','Budhvar ko pakshiyon ko dana dein'],
];

const RASHI = ['Mesh','Vrishabh','Mithun','Kark','Singh','Kanya','Tula','Vrishchik','Dhanu','Makar','Kumbh','Meen'];
const RASHI_HI = ['मेष','वृषभ','मिथुन','कर्क','सिंह','कन्या','तुला','वृश्चिक','धनु','मकर','कुंभ','मीन'];
const RASHI_EN = ['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
const SYLLABLES = ['ra', 'ri', 'ma', 'mi', 'sa', 'si', 'ka', 'ki', 'pa', 'pi', 'na', 'ni', 'ta', 'ti', 'va', 'vi', 'da', 'di', 'bha', 'bhi', 'ga', 'gi', 'cha', 'chi', 'ja', 'ji'];

function syllableMappings(syllable: string) {
  return NAKSHATRAS.flatMap((nak, index) => nak.akshar.flatMap((sound, pada) => {
    if (sound.toLowerCase() !== syllable) return [];
    return [{ nak, index, pada: pada + 1, sign: Math.floor((index * 40 / 3 + (pada + 0.5) * 10 / 3) / 30) }];
  }));
}
const TITHI = ['प्रतिपदा','द्वितीया','तृतीया','चतुर्थी','पंचमी','षष्ठी','सप्तमी','अष्टमी','नवमी','दशमी','एकादशी','द्वादशी','त्रयोदशी','चतुर्दशी','पूर्णिमा/अमावस्या'];
const TARA_NAMES = ['Janma','Sampat','Vipat','Kshem','Pratyari','Sadhak','Vadha','Mitra','Param Mitra'];
const TARA_LINES = [
  'Aaj mann apne parivar aur sehat par rahega, naya kaam kal par rakhein.',
  'Aaj paisa aur kaam me fayda ka din hai, ruka kaam aage badhega.',
  'Aaj kharcha aur jhagde se bachein, bolne me savdhani rakhein.',
  'Aaj sukh aur shanti ka din hai, ghar ka kaam banega.',
  'Aaj rukawat aa sakti hai, dhairya rakhein, ladai na karein.',
  'Aaj mehnat rang layegi, mushkil kaam aaj hi niptayein.',
  'Aaj bada faisla na lein, yatra aur udhaar se bachein.',
  'Aaj dost aur saathi ka saath milega, kaam aasan hoga.',
  'Aaj sabse shubh din hai, jo shuru karenge usme safalta milegi.',
];
const TARA_LINES_EN = [
  'Focus on family and well-being today; leave new ventures for another day.',
  'A favorable day for money and work; move a pending task forward.',
  'Avoid unnecessary spending and arguments; choose your words carefully.',
  'A peaceful day for home and personal matters.',
  'Some delays are possible; stay patient and avoid conflict.',
  'Your effort can pay off; make progress on a challenging task.',
  'Avoid major decisions and be cautious with travel and lending.',
  'Friends and partners can offer useful support today.',
  'A favorable day to begin something meaningful.',
];
const TITHI_NAMES_EN = ['Pratipada','Dwitiya','Tritiya','Chaturthi','Panchami','Shashthi','Saptami','Ashtami','Navami','Dashami','Ekadashi','Dwadashi','Trayodashi','Chaturdashi','Purnima'];
const WEEKDAYS_EN: Record<string, string> = {
  'रविवार': 'Sunday', 'सोमवार': 'Monday', 'मंगलवार': 'Tuesday',
  'बुधवार': 'Wednesday', 'गुरुवार': 'Thursday', 'शुक्रवार': 'Friday', 'शनिवार': 'Saturday',
};

function dailyRashifalData(now: Date) {
  const todayIdx = nakIndex(now);
  const moonSign = Math.floor(moonSidereal(now) / 30) % 12;
  const ANK = [9,6,5,2,1,5,6,9,3,8,8,3];
  const RANG = ['लाल','सफेद','हरा','सफेद','सुनहरा','हरा','गुलाबी','लाल','पीला','नीला','नीला','पीला'];
  const TS = [55,82,48,78,45,85,42,88,80];
  const BS = [70,65,75,60,85,55,68,45,90,80,88,50];
  return RASHI.map((r, i) => {
    const t = rashiTaraIndex(todayIdx, i);
    const bhav = ((moonSign - i + 12) % 12) + 1;
    const base = (TS[t] + BS[bhav - 1]) / 2;
    const paisa = Math.max(35, Math.min(95, Math.round(base + ((todayIdx + i) % 5) - 2)));
    const prem = Math.max(35, Math.min(95, Math.round(base + ((todayIdx + i * 2) % 7) - 3)));
    const kaam = Math.max(35, Math.min(95, Math.round(base + ((todayIdx + i * 3) % 5) - 2)));
    return { moonSign, t, bhav, paisa, prem, kaam, ank: ANK[i], rang: RANG[i] };
  });
}

function norm360(x: number) { return ((x % 360) + 360) % 360; }
function ayanamsa(date: Date) {
  const years = (date.getTime() - Date.UTC(2000, 0, 1)) / (365.25 * 86400000);
  return 23.85707222 + 0.013969713 * years + 0.00000003086 * years * years;
}
function moonSidereal(date: Date) {
  const jd = date.getTime() / 86400000 + 2440587.5;
  const T = (jd - 2451545) / 36525;
  const L = norm360(218.3164477 + 481267.88123421 * T - 0.0015786 * T ** 2 + T ** 3 / 538841 - T ** 4 / 65194000);
  const M = norm360(357.5291092 + 35999.0502909 * T - 0.0001536 * T ** 2 + T ** 3 / 24490000);
  const Mp = norm360(134.9633964 + 477198.8675055 * T + 0.0087414 * T ** 2 + T ** 3 / 69699 - T ** 4 / 14712000);
  const D = norm360(297.8501921 + 445267.1114034 * T - 0.0018819 * T ** 2 + T ** 3 / 545868 - T ** 4 / 113065000);
  const F = norm360(93.272095 + 483202.0175233 * T - 0.0036539 * T ** 2 - T ** 3 / 3526000 + T ** 4 / 863310000);
  const E = 1 - 0.002516 * T - 0.0000074 * T ** 2;
  const terms = [
    [0,0,1,0,6288774],[2,0,-1,0,1274027],[2,0,0,0,658314],[0,0,2,0,213618],
    [0,1,0,0,-185116],[0,0,0,2,-114332],[2,0,-2,0,58793],[2,-1,-1,0,57066],
    [2,0,1,0,53322],[2,-1,0,0,45758],[0,1,-1,0,-40923],[1,0,0,0,-34720],
    [0,1,1,0,-30383],[2,0,0,-2,15327],[0,0,1,2,-12528],[0,0,1,-2,10980],
    [4,0,-1,0,10675],[0,0,3,0,10034],[4,0,-2,0,8548],[2,1,-1,0,-7888],
    [2,1,0,0,-6766],[1,0,-1,0,-5163],[1,1,0,0,4987],[2,-1,1,0,4036],
    [2,0,2,0,3994],[4,0,0,0,3861],[2,0,-3,0,3665],[0,1,-2,0,-2689],
    [2,0,-1,2,-2602],[2,-1,-2,0,2390],
  ];
  const sin = (v: number) => Math.sin(v * Math.PI / 180);
  let correction = 3958 * sin(119.75 + 131.849 * T) + 1962 * sin(L - F) + 318 * sin(53.09 + 479264.29 * T);
  for (const [d, m, mp, f, coefficient] of terms) {
    correction += coefficient * E ** Math.abs(m) * sin(d * D + m * M + mp * Mp + f * F);
  }
  const lon = L + correction / 1000000;
  return norm360(lon - ayanamsa(date));
}
function sunSidereal(date: Date) {
  const jd = date.getTime() / 86400000 + 2440587.5;
  const n = jd - 2451545;
  const L = norm360(280.46 + 0.9856474 * n);
  const g = norm360(357.528 + 0.9856003 * n) * Math.PI / 180;
  return norm360(L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g) - ayanamsa(date));
}
function nakIndex(date: Date) { return Math.floor(moonSidereal(date) / (360 / 27)) % 27; }
function delhiPanchang(date: Date) {
  const ist = new Date(date.getTime() + 19800000);
  const localDay = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
  const { city, zone } = reportCity('Delhi');
  const sunrise = reportSunrise(localDay, city, zone).getTime();
  const sunset = reportSunset(localDay, city, zone).getTime();
  const daytime = sunset - sunrise;
  const segment = [8, 2, 7, 5, 6, 4, 3][ist.getUTCDay()] - 1;
  const format = (time: number) => new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(new Date(time));
  const moon = moonSidereal(date), sun = sunSidereal(date);
  const diff = norm360(moon - sun);
  const tithiIdx = Math.floor(diff / 12);
  const tithi = tithiIdx === 14 ? 'पूर्णिमा' : tithiIdx === 29 ? 'अमावस्या'
    : `${tithiIdx < 15 ? 'शुक्ल पक्ष' : 'कृष्ण पक्ष'}, ${TITHI[tithiIdx % 15]}`;
  const yogaNames = ['विष्कुम्भ','प्रीति','आयुष्मान','सौभाग्य','शोभन','अतिगण्ड','सुकर्मा','धृति','शूल','गण्ड','वृद्धि','ध्रुव','व्याघात','हर्षण','वज्र','सिद्धि','व्यतीपात','वरीयान','परिघ','शिव','सिद्ध','साध्य','शुभ','शुक्ल','ब्रह्म','इन्द्र','वैधृति'];
  const karIdx = Math.floor(diff / 6) % 60;
  return {
    tithi,
    vara: ['रविवार','सोमवार','मंगलवार','बुधवार','गुरुवार','शुक्रवार','शनिवार'][ist.getUTCDay()],
    nakshatra: NAKSHATRA[Math.floor(moon / (360 / 27)) % 27][2],
    moonRashi: RASHI_HI[Math.floor(moon / 30) % 12],
    yoga: yogaNames[Math.floor(norm360(moon + sun) / (360 / 27)) % 27],
    karana: karIdx === 0 ? 'किंस्तुघ्न' : karIdx === 57 ? 'शकुनि' : karIdx === 58 ? 'चतुष्पद' : karIdx === 59 ? 'नाग' : ['बव','बालव','कौलव','तैतिल','गर','वणिज','विष्टि'][(karIdx - 1) % 7],
    shubhTime: `${format(sunrise + daytime * 7 / 15)} - ${format(sunrise + daytime * 8 / 15)}`,
    rahuTime: `${format(sunrise + daytime * segment / 8)} - ${format(sunrise + daytime * (segment + 1) / 8)}`,
  };
}
function panchangCard(date: Date) {
  const p = delhiPanchang(date);
  return `<style>
.pk-card{background:radial-gradient(90% 60% at 50% 0%,#24377a 0%,#0a1230 55%,#04061a 100%);border:2px solid #d4af37;border-radius:24px;padding:22px 16px 16px;box-shadow:0 0 30px rgba(212,175,55,.45),inset 0 0 50px rgba(212,175,55,.10);font-family:Georgia,serif;position:relative;overflow:hidden}
.pk-card:before{content:"❧";position:absolute;top:4px;left:10px;color:#d4af37;font-size:30px;opacity:.9}
.pk-card:after{content:"❧";position:absolute;top:4px;right:10px;color:#d4af37;font-size:30px;opacity:.9;transform:scaleX(-1)}
.pk-om{text-align:center;font-size:42px;line-height:1;background:linear-gradient(180deg,#fff3b0,#f5d76e 45%,#b8860b);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 0 12px rgba(245,215,110,.7))}
.pk-title{text-align:center;font-size:38px;font-weight:800;margin:8px 0 2px;background:linear-gradient(180deg,#fff3b0,#f5d76e 45%,#b8860b);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 8px rgba(212,175,55,.5))}
.pk-lotus{text-align:center;color:#d4af37;font-size:17px;letter-spacing:8px;margin-bottom:16px}
.pk-row{display:flex;align-items:center;gap:13px;background:linear-gradient(180deg,rgba(212,175,55,.18),rgba(8,14,40,.75));border:1.5px solid rgba(212,175,55,.8);border-radius:16px;padding:13px 15px;margin-bottom:10px;box-shadow:inset 0 1px 0 rgba(255,235,170,.35),0 3px 10px rgba(0,0,0,.45)}
.pk-ico{width:50px;height:50px;flex:0 0 50px;border:2px solid #d4af37;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:26px;color:#f5d76e;background:radial-gradient(circle at 35% 30%,#3a4d94,#0a1230);box-shadow:0 0 14px rgba(212,175,55,.55),inset 0 0 0 3px rgba(212,175,55,.25)}
.pk-name{color:#f0d98c;font-size:19px;min-width:96px}
.pk-line{width:1px;align-self:stretch;background:linear-gradient(180deg,transparent,#d4af37,transparent)}
.pk-val{color:#fff;font-size:22px;font-weight:800;margin-left:auto;text-align:right}
.pk-shubh{display:flex;align-items:center;gap:8px;background:linear-gradient(100deg,#fff0a8,#f5d76e 40%,#d4af37 70%,#a97a08);border-radius:16px;padding:15px 10px;margin-top:14px;box-shadow:0 5px 20px rgba(212,175,55,.6)}
.pk-rahu{display:flex;align-items:center;gap:8px;background:linear-gradient(100deg,#7a1626,#3a0a14);border:2px solid #e04a3a;border-radius:16px;padding:15px 10px;margin-top:10px;box-shadow:0 5px 20px rgba(224,74,58,.4)}
.pk-clock{width:40px;height:40px;flex:0 0 40px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:27px;background:#0a1230;color:#f5d76e;border:2px solid #d4af37}
.pk-rahu .pk-clock{background:#2a060d;color:#ff9a8a;border-color:#e04a3a}
.pk-clock + div{flex:0 0 auto}
.pk-sname{font-size:20px;font-weight:800;white-space:nowrap}
.pk-ssub{font-size:11px;opacity:.9;white-space:nowrap}
.pk-stime{margin-left:auto;font-size:19px;font-weight:800;white-space:nowrap;text-align:right}
.pk-shubh .pk-sname,.pk-shubh .pk-ssub,.pk-shubh .pk-stime{color:#2a1c00}
.pk-rahu .pk-sname,.pk-rahu .pk-stime{color:#ffe1db}
.pk-rahu .pk-ssub{color:#f0a9a0}
</style>
<a href="/panchang" style="display:block;grid-column:1/-1">
<div class="pk-card">
<div class="pk-om">ॐ</div>
<div class="pk-title">आज का पंचांग</div>
<div class="pk-lotus">❁ ❁ ❁</div>
<div class="pk-row"><div class="pk-ico">☀</div><div class="pk-name">वार</div><div class="pk-line"></div><div class="pk-val">${p.vara}</div></div>
<div class="pk-row"><div class="pk-ico">☾</div><div class="pk-name">तिथि</div><div class="pk-line"></div><div class="pk-val">${p.tithi}</div></div>
<div class="pk-row"><div class="pk-ico">✦</div><div class="pk-name">नक्षत्र</div><div class="pk-line"></div><div class="pk-val">${p.nakshatra}</div></div>
<div class="pk-row"><div class="pk-ico">☽</div><div class="pk-name">चंद्र राशि</div><div class="pk-line"></div><div class="pk-val">${p.moonRashi}</div></div>
<div class="pk-row"><div class="pk-ico">❁</div><div class="pk-name">योग</div><div class="pk-line"></div><div class="pk-val">${p.yoga}</div></div>
<div class="pk-row"><div class="pk-ico">◐</div><div class="pk-name">करण</div><div class="pk-line"></div><div class="pk-val">${p.karana}</div></div>
<div class="pk-shubh"><div class="pk-clock">🕐</div><div><div class="pk-sname">शुभ समय</div><div class="pk-ssub">(अभिजित मुहूर्त)</div></div><div class="pk-stime">${p.shubhTime}</div></div>
<div class="pk-rahu"><div class="pk-clock">🕐</div><div><div class="pk-sname">राहु काल</div><div class="pk-ssub">इस समय नया काम टालें</div></div><div class="pk-stime">${p.rahuTime}</div></div>
</div></a>`;
}
function rashiTaraIndex(nakshatraIndex: number, rashiIndex: number) {
  const start = Math.floor(rashiIndex * 30 / (360 / 27));
  return ((nakshatraIndex - start + 27) % 27) % 9;
}
function esc(s: string) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
function liveExtra(path: string, now: Date) {
  const ist = new Date(now.getTime() + 19800000);
  const MAH = ['जनवरी','फरवरी','मार्च','अप्रैल','मई','जून','जुलाई','अगस्त','सितंबर','अक्टूबर','नवंबर','दिसंबर'];
  const DIN = ['रविवार','सोमवार','मंगलवार','बुधवार','गुरुवार','शुक्रवार','शनिवार'];
  const dateTxt = DIN[ist.getUTCDay()] + ', ' + ist.getUTCDate() + ' ' + MAH[ist.getUTCMonth()] + ' ' + ist.getUTCFullYear();
  const ni = nakIndex(now);
  const nak = NAKSHATRA[ni][2];
  const slug = path.split('/').pop() || '';
  const ri = RASHI.findIndex((r) => r.toLowerCase() === slug);
  const TARA = ['जन्म','संपत','विपत','क्षेम','प्रत्यरि','साधक','वध','मित्र','परम मित्र'];
  const SCORE = [55,82,48,78,45,85,42,88,80];
  let rashiHtml = '';
  if (ri >= 0) {
    const start = Math.floor(ri * 30 / (360 / 27));
    const tara = ((ni - start) % 9 + 9) % 9;
    const sc = SCORE[tara];
    const paisa = Math.min(95, sc + ((ni + ri) % 7) - 3);
    const prem = Math.min(95, sc + ((ni * 2 + ri) % 9) - 4);
    const kaam = Math.min(95, sc + ((ni + ri * 3) % 8) - 3);
    const sehat = Math.min(95, sc + ((ni * 3 + ri) % 6) - 2);
    const line = sc >= 80 ? 'Aaj ka din aapke paksh me hai. Ruka hua kaam aage badhane aur bade faisle lene ke liye samay achha hai.'
      : sc >= 65 ? 'Din mila-jula lekin sambhala hua rahega. Mehnat ka phal milega, bas jaldbazi se bachein.'
      : sc >= 50 ? 'Din aam rahega. Naya bada kadam lene se pehle soch lein, purane kaam niptana zyada faydemand rahega.'
      : 'Aaj savdhani wala din hai. Bade kharch, behes aur jaldi ke faislon ko kal par taal dein.';
    rashiHtml = `<p>🌙 <b>${RASHI_HI[ri]} राशि</b> ke liye abhi <b>${TARA[tara]} तारा</b> chal rahi hai, iska score <b>${sc}%</b> hai.</p>
    <p>${line}</p>
    <div class="pts">
    <p>💰 <b>पैसा ${paisa}%</b><span class="meter"><i style="width:${paisa}%"></i></span></p>
    <p>❤️ <b>प्रेम ${prem}%</b><span class="meter"><i style="width:${prem}%"></i></span></p>
    <p>💼 <b>काम ${kaam}%</b><span class="meter"><i style="width:${kaam}%"></i></span></p>
    <p>🌿 <b>सेहत ${sehat}%</b><span class="meter"><i style="width:${sehat}%"></i></span></p>
    </div>`;
  }
  return `<div class="card"><h2>🔴 Live हिसाब: ${dateTxt}</h2>
  <p>Abhi chandrama <b>${nak}</b> nakshatra me hai. Ye hisaab page khulte hi live nikala gaya hai, isliye kal ye badal jayega.</p>
  ${rashiHtml}
  <p><b>Isse fayda kaise lein:</b> Score zyada ho to paisa, prem aur kaam ke bade kadam aaj lein. Score kam ho to din aaram, purane kaam aur sochne me lagayein. Roz subah apni rashi ka live score dekhna sabse achhi aadat hai.</p>
  <p><b>27 Nakshatra System kya hai:</b> Chandrama har din ek naye nakshatra me jata hai. Aapke janma nakshatra se abhi ke nakshatra tak ginne par 9 tara banti hain: Janma, Sampat, Vipat, Kshem, Pratyari, Sadhak, Vadh, Mitra aur Param Mitra. Yahi tara batati hai ki din aapke liye kaisa rahega.</p>
  <p>Apna sahi janma nakshatra jaanna hai to <a href="/janma-nakshatra">जन्म नक्षत्र →</a> dekhein. Roz ka haal: <a href="/aaj-ka-rashifal">आज का राशिफल →</a> · <a href="/masik-rashifal">मासिक राशिफल →</a></p></div>`;
}
const SEO_LINKS: [string, string][] = [
  ['/aaj-ka-rashifal', 'आज का राशिफल'], ['/kal-ka-rashifal', 'कल का राशिफल'],
  ['/saptahik-rashifal', 'साप्ताहिक राशिफल'], ['/masik-rashifal', 'मासिक राशिफल'],
  ['/2027-rashifal', '2027 राशिफल'], ['/27-nakshatra', '27 नक्षत्र'],
  ['/panchang', 'आज का पंचांग'], ['/janma-nakshatra', 'जन्म नक्षत्र'],
  ['/nakshatra-vaani', 'नक्षत्र वाणी'], ['/naam-akshar', 'नाम अक्षर'],
];
function istSeoDate(now: Date) {
  const date = new Date(now.getTime() + 19800000);
  const iso = date.toISOString().slice(0, 10);
  const display = `${date.getUTCDate()} ${['January','February','March','April','May','June','July','August','September','October','November','December'][date.getUTCMonth()]} ${date.getUTCFullYear()}`;
  const secondsUntilMidnight = Math.floor((Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1) - date.getTime()) / 1000);
  return { iso, display, maxAge: Math.max(0, Math.min(3600, secondsUntilMidnight)) };
}
const RASHIFAL_PERIODS = SEO_LINKS.filter(([href]) => href.endsWith('-rashifal'));

function footerActions(path: string) {
  const shareUrl = encodeURIComponent(`${SITE}${path}`);
  return `<p class="small"><a href="mailto:info@nakshatralive.com" style="color:#ffd700">info@nakshatralive.com</a> · <a href="/privacy-policy" style="color:#ffd700">Privacy Policy</a> · <a href="https://wa.me/?text=${shareUrl}" style="color:#ffd700" target="_blank" rel="noopener noreferrer">WhatsApp Share</a> · <button type="button" id="footer-copy-link" style="width:auto;padding:8px 14px;border:1px solid #d4af37;background:#080e21;color:#f5d67b;font-size:13px">Copy Link</button></p>
<p class="small" id="footer-copy-status" role="status"></p>
<script>(function(){
var button=document.getElementById('footer-copy-link'),status=document.getElementById('footer-copy-status'),timer;
button.addEventListener('click',async function(){
  var url=new URL(location.pathname,'https://nakshatralive.com').href,success=false;
  clearTimeout(timer);status.textContent='';
  if(navigator.share){
    try{await navigator.share({url:url});success=true;}
    catch(error){if(error.name==='AbortError')return;}
  }
  if(!success&&navigator.clipboard&&navigator.clipboard.writeText){
    try{await navigator.clipboard.writeText(url);success=true;}catch(error){}
  }
  if(!success){
    var textarea=document.createElement('textarea');
    textarea.value=url;textarea.readOnly=true;
    textarea.style.cssText='position:fixed;top:0;left:0;opacity:0;';
    document.body.appendChild(textarea);
    try{textarea.focus();textarea.select();textarea.setSelectionRange(0,textarea.value.length);success=document.execCommand('copy');}
    catch(error){}finally{textarea.remove();button.focus();}
  }
  if(success){status.textContent='Link copy ho gaya ✅';timer=setTimeout(function(){status.textContent='';},2000);}
  else{status.textContent='Link copy nahi hua. Browser se link copy karein.';}
});
})();</script>`;
}

function englishPage(path: '/en' | '/en/daily-horoscope', now: Date) {
  const isHome = path === '/en';
  const title = isHome
    ? 'NakshatraLive - Daily Vedic Horoscope, Kundli & Nakshatra Decode'
    : 'Daily Horoscope for All 12 Signs - NakshatraLive';
  const liveTime = () => now.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true,
  }).toUpperCase() + ' IST';
  const liveNakshatra = NAKSHATRA[nakIndex(now)][1];
  const panchang = delhiPanchang(now);
  const tithiParts = panchang.tithi.split(', ');
  const tithiIndex = TITHI.indexOf(tithiParts[tithiParts.length - 1]);
  const tithi = tithiParts[0] === 'पूर्णिमा' ? 'Full Moon'
    : tithiParts[0] === 'अमावस्या' ? 'New Moon'
      : `${tithiParts[0] === 'शुक्ल पक्ष' ? 'Shukla Paksha' : 'Krishna Paksha'}, ${TITHI_NAMES_EN[tithiIndex]}`;
  const weekday = WEEKDAYS_EN[panchang.vara];
  const sharedStyles = `
*{box-sizing:border-box}
body{margin:0;color:#F5F2EB;font-family:Georgia,serif;line-height:1.7;background:radial-gradient(1px 1px at 12% 18%,#fff,transparent),radial-gradient(1.5px 1.5px at 82% 10%,#FFD700,transparent),radial-gradient(1px 1px at 38% 55%,#fff,transparent),radial-gradient(1.5px 1.5px at 90% 48%,#fff,transparent),radial-gradient(800px 480px at 50% -5%,rgba(212,175,55,.20),transparent),linear-gradient(#060B24,#03040C 60%);background-attachment:fixed}
.wrap{max-width:560px;margin:0 auto;padding:0 12px}
a{color:#FFD700;text-decoration:none}
.logo{text-align:center;font-size:15px;letter-spacing:4px;color:#f5d67b;padding-top:16px}
.livewrap{text-align:center;margin:10px auto 16px}
.livepill{display:inline-block;color:#f5d67b;border:1px solid rgba(212,175,55,.5);border-radius:999px;padding:6px 14px;background:rgba(8,12,34,.85)}
h1{color:#FFD700;text-align:center}
h2{color:#FFD700;font-size:23px;margin-top:6px}
p{font-size:17px}
.card{background:linear-gradient(160deg,rgba(18,28,66,.85),rgba(7,12,30,.92));border:1px solid rgba(212,175,55,.45);border-radius:22px;padding:22px;margin:16px 0;box-shadow:0 18px 40px rgba(0,0,0,.5)}
.btn{display:inline-block;background:linear-gradient(90deg,#D4AF37,#FFD700,#FFF3B0);color:#050505;font-weight:bold;padding:14px 28px;border-radius:999px;margin:10px 0;box-shadow:0 10px 30px rgba(255,215,0,.3)}
.small{font-size:13px;opacity:.75;text-align:center}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}
.meter{display:inline-block;width:100%;height:8px;background:#141a30;border-radius:8px;overflow:hidden}
.meter i{display:block;height:100%;background:linear-gradient(90deg,#D4AF37,#FFD700,#FFF3B0)}
.live-summary{color:#f5d67b;text-align:center}
footer{margin-top:24px;padding-bottom:24px;border-top:1px solid rgba(212,175,55,.35)}
footer .card{padding:14px}
footer .controls{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:8px;padding:12px 0}
footer button{width:auto;padding:8px 14px;border:1px solid #d4af37;border-radius:999px;background:#080e21;color:#f5d67b;font:inherit;font-size:13px;cursor:pointer}
`;
  const footer = `<footer>
<div class="controls"><a href="mailto:info@nakshatralive.com">info@nakshatralive.com</a> · <a href="/privacy-policy">Privacy Policy</a> · <a href="https://wa.me/?text=${encodeURIComponent(`${SITE}${path}`)}" target="_blank" rel="noopener noreferrer">Share on WhatsApp</a> · <button type="button" id="footer-copy-link">Copy Link</button></div>
<p class="small" id="footer-copy-status" role="status"></p></footer>
<script>(function(){var button=document.getElementById('footer-copy-link'),status=document.getElementById('footer-copy-status'),timer;button.addEventListener('click',async function(){var url=new URL(location.pathname,'https://nakshatralive.com').href,success=false;clearTimeout(timer);status.textContent='';if(navigator.share){try{await navigator.share({url:url});success=true;}catch(error){if(error.name==='AbortError')return;}}if(!success&&navigator.clipboard&&navigator.clipboard.writeText){try{await navigator.clipboard.writeText(url);success=true;}catch(error){}}if(!success){var textarea=document.createElement('textarea');textarea.value=url;textarea.readOnly=true;textarea.style.cssText='position:fixed;top:0;left:0;opacity:0;';document.body.appendChild(textarea);try{textarea.focus();textarea.select();textarea.setSelectionRange(0,textarea.value.length);success=document.execCommand('copy');}catch(error){}finally{textarea.remove();button.focus();}}if(success){status.textContent='Link copied ✅';timer=setTimeout(function(){status.textContent='';},2000);}else{status.textContent='Link could not be copied. Please copy it from your browser.';}});})();</script>`;
  const hreflang = isHome
    ? `<link rel="alternate" hreflang="hi" href="${SITE}/"><link rel="alternate" hreflang="en" href="${SITE}/en">`
    : '';
  const head = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48"><link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png"><link rel="icon" type="image/png" sizes="192x192" href="/favicon-192x192.png"><link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">${hreflang}<link rel="canonical" href="${SITE}${path}"><title>${title}</title><meta name="description" content="Live Vedic horoscope, daily panchang, 27 nakshatras and your personal Kundli decode."><style>${sharedStyles}</style></head><body><main class="wrap"><div class="logo">NakshatraLive</div><div class="livewrap"><span class="livepill">LIVE · <span id="livetime">${liveTime()}</span></span></div>`;
  const liveScript = `<script>(function(){function update(){var e=document.getElementById('livetime');if(e)e.textContent=new Date().toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'numeric',minute:'2-digit',second:'2-digit',hour12:true}).toUpperCase()+' IST';}setInterval(update,1000);})();</script>`;
  if (isHome) {
    const body = `<h1>NakshatraLive - Daily Vedic Horoscope, Kundli &amp; Nakshatra Decode</h1><p class="live-summary">The Moon is currently in <b id="livenak">${liveNakshatra}</b> Nakshatra.</p><section class="card"><h2>Today's Panchang</h2><p><b>${weekday}, ${istSeoDate(now).display}</b></p><p>Tithi: <b>${tithi}</b></p><p>Current Nakshatra: <b>${liveNakshatra}</b></p><p>Moon sign: <b>${RASHI_EN[Math.floor(moonSidereal(now) / 30) % 12]}</b></p><p>Rahu Kaal: <b>${panchang.rahuTime}</b></p><p>Auspicious time: <b>${panchang.shubhTime}</b></p></section><section class="card"><h2>Explore NakshatraLive</h2><p><a class="btn" href="/en/daily-horoscope">Today's Daily Horoscope</a></p><p><a class="btn" href="/?app=1">Open Kundli App</a></p></section>`;
    return new Response(`${head}${body}${footer}${liveScript}</main></body></html>`, {
      headers: { 'Content-Type': 'text/html; charset=UTF-8', 'Cache-Control': 'no-store' },
    });
  }
  const cards = dailyRashifalData(now).map((score, i) => `<section class="card"><h2>${RASHI_EN[i]} Horoscope</h2><p><b>${TARA_NAMES[score.t]} Tara:</b> ${TARA_LINES_EN[score.t]}</p><p>Money: <b>${score.paisa}%</b><span class="meter"><i style="width:${score.paisa}%"></i></span></p><p>Love: <b>${score.prem}%</b><span class="meter"><i style="width:${score.prem}%"></i></span></p><p>Work: <b>${score.kaam}%</b><span class="meter"><i style="width:${score.kaam}%"></i></span></p></section>`).join('');
  return new Response(`${head}<h1>Today's Daily Horoscope</h1><p class="live-summary">The Moon is in <b id="livenak">${liveNakshatra}</b> Nakshatra today.</p>${cards}<section class="card"><a class="btn" href="/?app=1">Open Kundli App</a></section>${footer}${liveScript}</main></body></html>`, {
    headers: { 'Content-Type': 'text/html; charset=UTF-8', 'Cache-Control': 'no-store' },
  });
}

function internalLinks(path: string) {
  if (path === '/' || path === '/aaj-ka-rashifal') {
    const signs = RASHI.map((r, i) => `<a href="/2027-rashifal/${r.toLowerCase()}"><b>${RASHI_HI[i]} राशि 2027</b></a>`).join('');
    return `<div class="card"><h2><a href="/2027-rashifal">2027 Rashifal</a></h2><div class="grid">${signs}</div></div>`;
  }
  const [, period, slug] = path.split('/');
  const i = RASHI.findIndex((r) => r.toLowerCase() === slug);
  if (i < 0 || !RASHIFAL_PERIODS.some(([href]) => href === `/${period}`)) return '';
  const links = RASHIFAL_PERIODS.map(([href, label]) => href === `/${period}`
    ? `<a href="${href}">${label}</a>`
    : `<a href="${href}/${slug}">${RASHI_HI[i]} ${label}</a>`).join(' · ');
  return `<nav class="card">${links}</nav>`;
}

function page(title: string, desc: string, path: string, body: string, exactTitle = false, heroTitle = title) {
  const now = new Date();
  const today = istSeoDate(now);
  const seoTitle = exactTitle ? title : `${title.replace(/\s*\|\s*NakshatraLive\s*$/i, '')} ${today.display} | NakshatraLive`;
  const attribute = (value: string) => esc(value).replace(/"/g, '&quot;');
  const seoLinks = SEO_LINKS.map(([href, label]) => `<a href="${href}">${label}</a>`).join(' · ');
  const rashiLinks = RASHI.map((r, i) => `<a href="/aaj-ka-rashifal/${r.toLowerCase()}">${RASHI_HI[i]} राशिफल</a>`).join(' · ');
  const zodiacSigns = ['♈','♉','♊','♋','♌','♍','♎','♏','♐','♑','♒','♓'];
  const signs = zodiacSigns
    .map((s, i) => `<span class="sign" style="--i:${i};transform:rotate(${i * 30}deg) translateY(calc(-1 * min(45vw,225px))) rotate(${-i * 30}deg)"><span class="sign-upright"><span class="sign-twinkle">${s}</span></span></span>`).join('');
    const tiles: [string, string, string, string, string][] = [
    ['/aaj-ka-rashifal', 'आज का राशिफल', '/icon-rashifal.webp', '12 राशियों का दैनिक भविष्य • DAILY HOROSCOPE', 'मेष से मीन तक — आज का संकेत'],
    ['/27-nakshatra', '27 नक्षत्र', '/icon-nakshatra.webp', '27 NAKSHATRA SYSTEM', 'चंद्रमा की 27 यात्राएँ'],
    ['/nakshatra-vaani', 'नक्षत्र वाणी', '/icon-vaani.webp', 'NAKSHATRA VAANI', 'आज का मार्गदर्शन'],
    ['/panchang', 'आज का पंचांग', '/icon-panchang.webp', 'AAJ KA PANCHANG', 'तिथि • वार • शुभ मुहूर्त'],
    ['/about', 'हमारे बारे में', '/icon-about.webp', 'ABOUT US', 'हमारी कहानी व उद्देश्य'],
  ];
  const taraSummaries = ['परिवार का ध्यान','पैसे में लाभ','खर्च से बचें','सुख और शांति','धैर्य रखें','मेहनत रंग लाएगी','बड़े फैसले टालें','दोस्तों का साथ','शुभ दिन'];
  const homeNakshatra = path === '/' ? nakIndex(now) : 0;
  const homeRashi = RASHI.map((r, i) => `<a href="/aaj-ka-rashifal/${r.toLowerCase()}"><span class="rashi-symbol">${zodiacSigns[i]}</span><b>${RASHI_HI[i]}</b><small>${taraSummaries[rashiTaraIndex(homeNakshatra, i)]}</small></a>`).join('');
  const homeLetters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((letter) => `<a href="/naam-akshar/${letter.toLowerCase()}">${letter}</a>`).join('');
  const homeGrids = `<section class="home-grid-section"><h2>अपनी राशि दबाओ</h2><div class="home-rashi-grid">${homeRashi}</div></section><section class="home-grid-section" id="naam-rashi"><h2>नाम से अपनी राशि जानो</h2><div class="home-letter-grid">${homeLetters}</div></section>${path === '/' ? panchangCard(now) : ''}`;
  const tileHtml = tiles.map(([href, label, icon, sub, sub2], i) =>
    `<a class="tile${i === 0 ? ' big' : ''}${path === href || path.startsWith(href + '/') ? ' on' : ''}" href="${href}"><img src="${icon}" style="animation-delay:${i * 0.5}s" alt="${label}"><span class="tt"><b>${label}</b><small>${sub}</small><small class="s2">${sub2}</small></span><span class="arr">${i === 0 ? '→' : '›'}</span></a>${i === 0 && path === '/' ? homeGrids : ''}`).join('');
  const html = `<!DOCTYPE html><html lang="hi"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48"><link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png"><link rel="icon" type="image/png" sizes="192x192" href="/favicon-192x192.png"><link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
<title>${esc(seoTitle)}</title><meta name="description" content="${attribute(desc)}">
<meta name="robots" content="max-image-preview:large">
<link rel="canonical" href="${SITE}${path}">${path === '/' ? `<link rel="alternate" hreflang="hi" href="${SITE}/"><link rel="alternate" hreflang="en" href="${SITE}/en">` : ''}
<meta property="og:title" content="${attribute(seoTitle)}"><meta property="og:description" content="${attribute(desc)}">
<meta property="og:image" content="${SITE}${path === '/aaj-ka-rashifal' ? '/og/aaj-ka-rashifal.jpg' : /^\/naam-akshar\/(a|b|c|d|e|f|g|h|i|j|k|l|m|n|o|p|r|s|t|u|v|y)\/?$/.test(path) ? `/og/${path.split('/')[2]}.png` : '/guru.webp'}">${path === '/aaj-ka-rashifal' ? `<meta property="og:url" content="${SITE}/aaj-ka-rashifal"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:image" content="${SITE}/og/aaj-ka-rashifal.jpg">` : ''}<meta property="og:type" content="website"><style>
*{box-sizing:border-box}
body{margin:0;color:#F5F2EB;font-family:Georgia,serif;line-height:1.7;background:radial-gradient(1px 1px at 12% 18%,#fff,transparent),radial-gradient(1.5px 1.5px at 82% 10%,#FFD700,transparent),radial-gradient(1px 1px at 38% 55%,#fff,transparent),radial-gradient(1.5px 1.5px at 90% 48%,#fff,transparent),radial-gradient(800px 480px at 50% -5%,rgba(212,175,55,.20),transparent),linear-gradient(#060B24,#03040C 60%);background-attachment:fixed}
.wrap{max-width:560px;margin:0 auto;padding:0 12px}a{color:#FFD700;text-decoration:none}
.logo{text-align:center;font-size:15px;letter-spacing:4px;color:#f5d67b;padding-top:16px}
.logo small{display:block;font-size:10px;letter-spacing:3px;color:#7db8ff;margin-top:2px}.sky{position:relative;width:min(96vw,480px);height:min(96vw,480px);margin:4px auto 0}
.ring{position:absolute;inset:0;animation:spin 60s linear infinite;pointer-events:none}
.sign{position:absolute;left:50%;top:50%;margin:-17px;width:34px;height:34px;text-align:center;font-size:27px;color:#FFD700}
.sign-upright{display:block;width:100%;height:100%;animation:spin 60s linear infinite reverse}
.sign-twinkle{display:inline-block;opacity:.25;text-shadow:0 0 14px #FFD700,0 0 30px #FFD700;animation:zodiacTwinkle 6s linear infinite;animation-delay:calc(var(--i)*.5s)}
.ring-border{position:absolute;inset:7%;border:1px dashed rgba(212,175,55,.4);border-radius:50%;animation:spin 60s linear infinite}
.moon{position:absolute;left:50%;top:50%;width:88%;height:88%;transform:translate(-50%,-50%);border-radius:50%;background:url(/moon.webp) center/cover;filter:drop-shadow(0 0 45px rgba(245,180,60,.55));animation:moonRotate 180s linear infinite}
.moon::after{content:"";position:absolute;inset:0;border-radius:50%;box-shadow:0 0 45px rgba(245,180,60,.55);opacity:.2;animation:moonGlow 4s ease-in-out infinite;pointer-events:none}
@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
@keyframes zodiacTwinkle{0%,100%{opacity:.25}4.1667%{opacity:1}8.3333%{opacity:.25}}
@keyframes moonRotate{from{transform:translate(-50%,-50%) rotate(0deg)}to{transform:translate(-50%,-50%) rotate(-360deg)}}
@keyframes moonGlow{0%,100%{opacity:.1}50%{opacity:.35}}
@media(prefers-reduced-motion:reduce){.ring,.ring-border,.sign-upright,.sign-twinkle,.moon,.moon::after{animation:none}}
@keyframes beat{0%,100%{transform:scale(1);filter:drop-shadow(0 0 2px #d4af37)}12%{transform:scale(1.1);filter:drop-shadow(0 0 16px #ffd76a)}24%{transform:scale(1)}36%{transform:scale(1.06);filter:drop-shadow(0 0 12px #ffd76a)}}
h1.hero{font-size:clamp(34px,11vw,54px);line-height:1.25;text-align:center;margin:-64px 12px 0;position:relative;z-index:2;background:linear-gradient(90deg,#B8860B,#FFD700,#FFF3B0,#FFD700);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 3px 10px #000)}
h1.hero .w{background:none;...webkit-background-clip:initial;color:#fff}
.tag{text-align:center;color:#7db8ff;letter-spacing:3px;font-size:13px;margin-top:10px}
.sub{text-align:center;color:#e8d9a8;font-size:16px;margin:8px 18px 18px;line-height:1.5}
.tiles{display:grid;grid-template-columns:1fr 1fr;gap:12px;max-width:540px;margin:0 auto 8px}
.tile{display:flex;align-items:center;gap:12px;padding:14px;border-radius:18px;background:linear-gradient(160deg,rgba(24,34,72,.92),rgba(8,12,34,.95));border:1px solid rgba(212,175,55,.5);color:#F5F2EB;box-shadow:0 12px 28px rgba(0,0,0,.5)}
.tile.big{grid-column:1/-1;background:linear-gradient(90deg,#8a5a12,#e9b93c 45%,#fff0b3 70%,#c98f1d);color:#2a1a02}
.tile img{width:62px;height:62px;border-radius:50%;flex:none;animation:beat 2.5s ease-in-out infinite}
.tile.big img{width:86px;height:86px}
.tt{display:flex;flex-direction:column;gap:2px;flex:1;text-align:left}
.tt b{font-size:20px;color:#f5d67b}
.tile.big .tt b{font-size:27px;color:#2a1a02}
.tt small{font-size:11px;letter-spacing:1px;color:#9db8e8}
.tt .s2{font-size:13px;letter-spacing:0;color:#cbb26a}
.tile.big .tt small{color:#5a3d08}
.arr{font-size:26px;color:#f5d67b}
.tile.big .arr{color:#2a1a02;font-size:34px}
.tile:active{transform:scale(.98)}
h1{color:#FFD700;text-align:center}h2{color:#FFD700;font-size:23px;margin-top:6px}
p{font-size:17px}
.card{background:linear-gradient(160deg,rgba(18,28,66,.85),rgba(7,12,30,.92));border:1px solid rgba(212,175,55,.45);border-radius:22px;padding:22px;margin:16px 0;box-shadow:0 18px 40px rgba(0,0,0,.5)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}
.grid a{background:linear-gradient(160deg,rgba(18,28,66,.85),rgba(7,12,30,.92));border:1px solid rgba(212,175,55,.35);border-radius:18px;padding:18px 12px;text-align:center}
.btn{display:inline-block;background:linear-gradient(90deg,#D4AF37,#FFD700,#FFF3B0);color:#050505;font-weight:bold;padding:14px 28px;border-radius:999px;margin:10px 0;box-shadow:0 10px 30px rgba(255,215,0,.3)}
input{width:100%;padding:14px;border-radius:14px;border:1px solid rgba(255,215,0,.45);background:#080E21;color:#F5F2EB;font-size:16px;margin:6px 0 14px}
button{width:100%;padding:15px;border:0;border-radius:999px;background:linear-gradient(90deg,#D4AF37,#FFD700,#FFF3B0);font-weight:bold;font-size:16px;cursor:pointer}
.small{font-size:13px;opacity:.65;text-align:center}
.strip{margin:44px -12px 0}
.strip img{width:100%;display:block}
.glow27{color:#FFD700;font-weight:bold;animation:glow27 2s ease-in-out infinite}
@keyframes glow27{0%,100%{text-shadow:0 0 4px rgba(255,215,0,.4)}50%{text-shadow:0 0 14px #FFD700,0 0 28px rgba(255,215,0,.8)}}.panchstrip{position:relative;z-index:3;margin:14px auto 0;max-width:92%;text-align:center;background:rgba(20,12,40,.72);border:1px solid rgba(255,200,80,.55);border-radius:999px;padding:9px 14px;color:#ffe9b0;font-size:16px;box-shadow:0 0 16px rgba(255,190,60,.25)}
.panchstrip b{color:#fff}.grid a.livecard{position:relative;border:2px solid #ff2a2a!important;box-shadow:0 0 22px rgba(255,40,40,.55);background:rgba(90,10,20,.55)!important;animation:liveblink 1.6s ease-in-out infinite}
.livebadge{display:inline-block;background:#c40000;color:#fff;font-size:12px;font-weight:bold;letter-spacing:2px;padding:3px 10px;border-radius:999px;margin-bottom:6px;box-shadow:0 0 14px rgba(255,0,0,.7)}.pts{margin-top:10px;border-top:1px solid rgba(255,200,80,.35);padding-top:10px;text-align:left}
.pts p{margin:7px 0;font-size:16px;color:#ffe9b0}
.pts b{color:#fff}
.meter{display:inline-block;vertical-align:middle;width:42%;height:9px;margin-left:8px;background:rgba(255,255,255,.18);border-radius:999px;overflow:hidden}
.meter i{display:block;height:100%;background:linear-gradient(90deg,#ff9d00,#ffd700);border-radius:999px}.livewrap{position:relative;z-index:3;text-align:center;margin:-64px 0 0}
.livepill{display:inline-flex;align-items:center;gap:7px;background:#c40000;color:#fff;font-size:15px;font-weight:bold;letter-spacing:3px;padding:5px 16px;border-radius:999px;box-shadow:0 0 18px rgba(255,0,0,.65);animation:liveblink 1.2s ease-in-out infinite}
.livepill i{width:9px;height:9px;border-radius:50%;background:#fff;animation:liveblink 1.2s ease-in-out infinite}
@keyframes liveblink{0%,100%{opacity:1}50%{opacity:.45}}
h1.hero{margin-top:8px}html,body{overflow-x:hidden;max-width:100%}.tile{min-width:0;padding:12px 10px}
.tt{min-width:0}
.tt b{font-size:17px;line-height:1.3}
.tile img{width:50px;height:50px}
.tile.big img{width:76px;height:76px}
body{padding-bottom:calc(68px + env(safe-area-inset-bottom,0px))}
.home-nav{position:fixed;z-index:10;bottom:0;left:0;right:0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;padding:4px 6px calc(4px + env(safe-area-inset-bottom,0px));background:#080e21;border-top:1px solid rgba(212,175,55,.6)}
.home-nav[hidden]{display:none}
.home-nav a{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:50px;border:1px solid transparent;border-radius:10px;background:transparent;color:#f5d67b;font-size:12px;line-height:1.2;font-weight:bold;text-align:center}
.home-nav a[aria-current]{border-color:#ffdf80;background:linear-gradient(135deg,#b98621,#ffdc72,#c99a32);color:#261b09;box-shadow:0 0 10px rgba(255,208,92,.45)}
.home-nav svg{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;margin-bottom:2px}
${path !== '/' ? `
@media(max-width:600px){.sky{width:min(48vw,240px);height:min(48vw,240px)}}
` : ''}
${path === '/' ? `
.sky{width:min(48vw,240px);height:min(48vw,240px);margin-top:12px}
.sky-art{position:absolute;top:5px;left:15%;width:200%;height:200%;transform:scale(.35);transform-origin:top left}
.livewrap{margin-top:-32px}
h1.hero{font-size:clamp(30px,9.5vw,47px);line-height:clamp(42.5px,13.75vw,67.5px)}
.home-grid-section{grid-column:1/-1}
.home-grid-section h2{font-size:20px;text-align:center;margin:4px 0 8px}
.home-rashi-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.home-rashi-grid a,.home-letter-grid a{background:linear-gradient(160deg,rgba(24,34,72,.92),rgba(8,12,34,.95));border:1px solid rgba(212,175,55,.5);border-radius:14px;text-align:center;color:#f5d67b}
.home-rashi-grid a{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:84px;padding:5px 3px;line-height:1.3}
.rashi-symbol{font-size:23px;color:#FFD700}
.home-rashi-grid b{font-size:16px}
.home-rashi-grid small{font-size:12px;color:#e8d9a8}
.home-letter-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}
.home-letter-grid a{padding:5px 0;font-weight:bold}
#naam-rashi{scroll-margin-top:12px}
.home-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;max-width:540px;margin:0 auto 10px}
.home-action{display:flex;align-items:center;gap:8px;min-width:0;min-height:74px;padding:8px;border-radius:17px;text-align:left;line-height:1.22;font-family:inherit;font-size:clamp(13px,3.8vw,18px);font-weight:bold}
.home-action.audio-action{background:linear-gradient(140deg,#ffe99a,#d79812 90%);border:1px solid #ffe080;color:#100d1c;box-shadow:inset 0 2px 6px #fff5c0,0 5px 15px #0008;animation:audioHeartbeat 1.8s ease-in-out infinite}
.home-action.whatsapp-action{background:linear-gradient(140deg,#4bec5a,#08a51b);border:1px solid #77f683;color:#fff;box-shadow:inset 0 2px 6px #a4ffad,0 5px 15px #0008;cursor:pointer}
.audio-symbol{display:flex;align-items:center;justify-content:center;flex:none;width:42px;height:42px;border-radius:50%;border:2px solid #f8d76f;background:#07112e;color:#ffe47b;box-shadow:0 1px 5px #633e00;font-size:21px}
.audio-action[aria-pressed="true"]{animation:none}
.whatsapp-symbol{width:42px;height:42px;flex:none}
.audio-error{font-size:14px;color:#ffd9c6;text-align:center;margin:0 0 8px}
@keyframes audioHeartbeat{0%,100%,28%,48%{transform:scale(1);filter:drop-shadow(0 0 0 transparent)}14%{transform:scale(1.025);filter:drop-shadow(0 0 7px #ffd76a)}38%{transform:scale(1.015);filter:drop-shadow(0 0 4px #ffd76a)}}
@media(prefers-reduced-motion:reduce){.home-action.audio-action{animation:none}}
` : ''}</style></head><body><div class="wrap">
${path === '/' ? '' : '<div class="logo">NakshatraLive<small>27 NAKSHATRA SYSTEM</small></div>'}
<div class="sky">${path === '/' ? '<div class="sky-art">' : ''}<div class="ring-border"></div><div class="moon"></div><div class="ring">${signs}</div>${path === '/' ? '</div>' : ''}</div>
<div class="livewrap"><span class="livepill"><i></i>LIVE&nbsp;|&nbsp;<span id="livetime">${now.toLocaleTimeString('en-IN', {timeZone:'Asia/Kolkata',hour:'numeric',minute:'2-digit',second:'2-digit',hour12:true}).toUpperCase()} IST</span></span><script>(function(){function t(){var s=new Date().toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'numeric',minute:'2-digit',second:'2-digit',hour12:true});var e=document.getElementById('livetime');if(e)e.textContent=s.toUpperCase()+' IST';}t();setInterval(t,1000);})();</script></div><h1 class="hero">${heroTitle.split(' - ')[0].startsWith('आज का ') ? `<span class="w">आज का</span> ${esc(heroTitle.split(' - ')[0].slice(6))}` : esc(heroTitle.split(' - ')[0])}</h1><div class="tag"><span class="glow27">27 NAKSHATRA SYSTEM</span> • AAPKA NAKSHATRA • AAPKA BHAGYA</div><div class="panchstrip">🌙 अभी का नक्षत्र: <b id="livenak">${NAKSHATRA[nakIndex(now)][2]}</b> • तिथि: <b id="livetithi">${delhiPanchang(now).tithi}</b></div><script>(function(){var N=['अश्विनी','भरणी','कृत्तिका','रोहिणी','मृगशिरा','आर्द्रा','पुनर्वसु','पुष्य','आश्लेषा','मघा','पूर्वा फाल्गुनी','उत्तरा फाल्गुनी','हस्त','चित्रा','स्वाती','विशाखा','अनुराधा','ज्येष्ठा','मूल','पूर्वाषाढ़ा','उत्तराषाढ़ा','श्रवण','धनिष्ठा','शतभिषा','पूर्वा भाद्रपद','उत्तरा भाद्रपद','रेवती'];var T=['प्रतिपदा','द्वितीया','तृतीया','चतुर्थी','पंचमी','षष्ठी','सप्तमी','अष्टमी','नवमी','दशमी','एकादशी','द्वादशी','त्रयोदशी','चतुर्दशी','पूर्णिमा'];function r(x){return x*Math.PI/180}function n(x){return ((x%360)+360)%360}function u(){var d=Date.now()/86400000+2440587.5-2451545;var g=n(357.529+0.98560028*d);var q=n(280.459+0.98564736*d);var sun=n(q+1.915*Math.sin(r(g))+0.02*Math.sin(r(2*g)));var L0=n(218.316+13.176396*d);var M=n(134.963+13.064993*d);var D=n(297.85+12.190749*d);var F=n(93.272+13.22935*d);var moon=n(L0+6.289*Math.sin(r(M))+1.274*Math.sin(r(2*D-M))+0.658*Math.sin(r(2*D))+0.214*Math.sin(r(2*M))-0.186*Math.sin(r(g))-0.114*Math.sin(r(2*F)));var ay=23.853+d*0.0000382;var ni=Math.floor(n(moon-ay)/13.333333)%27;var ti=Math.floor(n(moon-sun)/12)%30;var tn=ti<15?'शुक्ल '+T[ti]:(ti===29?'अमावस्या':'कृष्ण '+T[ti-15]);var a=document.getElementById('livenak');var b=document.getElementById('livetithi');if(a)a.textContent=N[ni];if(b)b.textContent=tn;document.body.setAttribute('data-livenak',ni);}u();setInterval(u,60000);})();</script>
<p class="sub">चंद्रमा की 27 यात्राओं से बना<br>आपका व्यक्तिगत मार्गदर्शन</p>
${path === '/aaj-ka-rashifal' ? `<a href="https://whatsapp.com/channel/0029VbEIVQGFCCoQVwjM1v1r" style="display:block;width:100%;margin:16px 0;padding:16px 12px;border:1px solid #77f683;border-radius:17px;background:linear-gradient(140deg,#4bec5a,#08a51b);box-shadow:inset 0 2px 6px #a4ffad,0 5px 15px #0008;color:#fff;text-align:center;font-size:17px;font-weight:bold">💬 Roz subah rashifal WhatsApp par pao, Follow karo</a>` : ''}
${path === '/' ? `<div class="home-actions">
<button type="button" class="home-action audio-action" id="home-audio-button" aria-pressed="false"><span class="audio-symbol"><span id="home-audio-icon" aria-hidden="true">▶</span></span><span>नक्षत्र क्या है?<br>3 मिनट में समझो</span></button>
<a href="https://whatsapp.com/channel/0029VbEIVQGFCCoQVwjM1v1r" class="home-action whatsapp-action"><svg class="whatsapp-symbol" viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M16 3C8.8 3 3 8.7 3 15.8c0 2.3.6 4.5 1.8 6.4L3 29l6.9-1.8A13 13 0 1 0 16 3zm0 2.6a10.3 10.3 0 1 1-5.3 19.2l-.5-.3-3.5.9.9-3.4-.3-.5A10.3 10.3 0 0 1 16 5.6zm-4.6 4.6c-.3 0-.7.1-1 .5-.3.4-1.2 1.2-1.2 2.9s1.2 3.2 1.4 3.4c.2.2 2.4 3.8 5.9 5.1 2.9 1.1 3.5.9 4.2.8.6-.1 2.1-.9 2.4-1.8.3-.9.3-1.6.2-1.8-.1-.2-.3-.3-.7-.5l-2.4-1.1c-.3-.1-.6-.2-.8.2l-1.1 1.3c-.2.3-.4.3-.8.1-.4-.2-1.6-.6-3-1.8-1-1-1.8-2.2-2-2.6-.2-.3 0-.5.2-.7l.5-.6.3-.6c.1-.2 0-.5 0-.7l-1-2.4c-.3-.6-.5-.6-.8-.7h-.3z"/></svg><span>रोज़ का राशिफल<br>WhatsApp पर पाओ</span></a>
</div><p class="audio-error" id="home-audio-error" role="status" hidden></p>
<audio id="home-intro-audio" preload="none" src="https://res.cloudinary.com/p01lzfkd/video/upload/v1797320509/ElevenLabs_2026-12-15T05_29_18_Vikram_S_-_Gripping_Documentary_Host_pvc_s50_sim75_v4_1.mp3"></audio>
<script>(function(){var audio=document.getElementById('home-intro-audio'),button=document.getElementById('home-audio-button'),icon=document.getElementById('home-audio-icon'),error=document.getElementById('home-audio-error');function update(){var playing=!audio.paused&&!audio.ended;button.setAttribute('aria-pressed',String(playing));icon.textContent=playing?'❚❚':'▶';}function fail(){error.textContent='ऑडियो नहीं चला, कृपया दोबारा कोशिश करें।';error.hidden=false;update();}button.addEventListener('click',function(){if(!audio.paused){audio.pause();return;}error.hidden=true;audio.play().catch(function(e){if(e.name!=='AbortError')fail();});});audio.addEventListener('play',update);audio.addEventListener('pause',update);audio.addEventListener('ended',update);audio.addEventListener('error',fail);})();</script>` : ''}
<div class="tiles">${tileHtml}</div>
${path === '/' ? `<nav class="card" aria-label="महत्वपूर्ण पेज और राशिफल">${seoLinks}<br>${rashiLinks}</nav>` : ''}
<div id="details">${body}${liveExtra(path, now)}${internalLinks(path)}</div><script>if(location.pathname!=='/'){var e=document.getElementById('details');if(e)e.scrollIntoView();}</script><div class="card"><h2>अपनी पूरी कुंडली मुफ्त देखें</h2>
<p>जन्म तिथि, समय और स्थान से आपका जन्म नक्षत्र, आज की तारा, प्रेम योग और प्रॉपर्टी योग, सब एक जगह।</p>
<a class="btn" href="/?app=1">Mera Decode Kholo</a></div>
<footer><nav class="card" aria-label="महत्वपूर्ण पेज और राशिफल">${seoLinks}<br>${rashiLinks}</nav>
<p class="small">© NakshatraLive · <a href="/about">हमारे बारे में</a> · <a href="/panchang">आज का पंचांग</a></p>
${footerActions(path)}</footer>
<div class="strip"><img src="/footer-strip.webp" alt="NakshatraLive"></div>
</div><nav class="home-nav" aria-label="मुख्य नेविगेशन" hidden><a href="/" data-page="home"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11 12 3l9 8M5 10v10h14V10M9 20v-6h6v6"/></svg>Home</a><a href="/aaj-ka-rashifal" data-page="rashifal"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 5l1.5 4.5L18 11l-4.5 1.5L12 17l-1.5-4.5L6 11l4.5-1.5z"/></svg>Rashifal</a><a href="/panchang" data-page="panchang"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16M8 14h2M14 14h2M8 17h2"/></svg>Panchang</a><a href="/#naam-rashi" data-page="naam"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 19 8 5l5 14M5 14h6M15 8h6M18 5v3c0 5-2 8-5 10M15 12c1 3 3 5 6 6"/></svg>Naam Rashi</a></nav><script>(function(){var nav=document.querySelector('.home-nav');function update(){nav.hidden=window.scrollY<1;var path=location.pathname;var active=path==='/'?(location.hash==='#naam-rashi'?'naam':'home'):path==='/panchang'?'panchang':path==='/aaj-ka-rashifal'||path.indexOf('/aaj-ka-rashifal/')===0?'rashifal':path==='/naam-akshar'||path.indexOf('/naam-akshar/')===0?'naam':'';nav.querySelectorAll('a').forEach(function(link){if(link.dataset.page===active)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');});}window.addEventListener('scroll',update,{passive:true});window.addEventListener('hashchange',update);update();})();</script></body></html>`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=UTF-8', 'Cache-Control': 'no-store' } });
}

function publicPage(path: string): Response | null {
  const now = new Date();
  const todayIdx = nakIndex(now);
    const todayNak = NAKSHATRA[todayIdx];
  if (path === '/en' || path === '/en/daily-horoscope') return englishPage(path, now);
  const whatsappFollow = `<a href="https://whatsapp.com/channel/0029VbEIVQGFCCoQVwjM1v1r" style="display:block;width:100%;margin:16px 0;padding:16px 12px;border:1px solid #77f683;border-radius:17px;background:linear-gradient(140deg,#4bec5a,#08a51b);box-shadow:inset 0 2px 6px #a4ffad,0 5px 15px #0008;color:#fff;text-align:center;font-size:17px;font-weight:bold">💬 Roz subah rashifal WhatsApp par pao, Follow karo</a>`;
  if (path === '/aaj-ka-post') {
    const istDate = new Date(now.getTime() + 19800000);
    const weekday = ['रविवार','सोमवार','मंगलवार','बुधवार','गुरुवार','शुक्रवार','शनिवार'][istDate.getUTCDay()];
    const dayDate = new Intl.DateTimeFormat('hi-IN', {
      timeZone: 'Asia/Kolkata', day: 'numeric', month: 'long', year: 'numeric',
    }).format(now);
    const dateLine = `${weekday}, ${dayDate}`;
    const moonRashi = RASHI_HI[Math.floor(moonSidereal(now) / 30) % 12];
    const { city: delhi, zone } = reportCity('Delhi');
    const localDay = new Date(Date.UTC(istDate.getUTCFullYear(), istDate.getUTCMonth(), istDate.getUTCDate()));
    const sunrise = reportSunrise(localDay, delhi, zone);
    const sunset = reportSunset(localDay, delhi, zone);
    const daytime = sunset.getTime() - sunrise.getTime();
    const formatDelhiTime = (date: Date) => new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).format(date);
    const shubhTime = `${formatDelhiTime(new Date(sunrise.getTime() + daytime * 7 / 15))} - ${formatDelhiTime(new Date(sunrise.getTime() + daytime * 8 / 15))}`;
    const guidance: [string, string, string][] = [
      ['काम शुरू करने से पहले छोटा कदम सोचें।','एक जरूरी काम शुरू करें।','जल्दबाजी में फैसला न लें।'],
      ['जिम्मेदारी शांति से निभाएं।','अधूरा काम पूरा करें।','गुस्से में जवाब न दें।'],
      ['बात साफ और सरल रखें।','जरूरी जानकारी लिख लें।','बिना जांचे बात आगे न बढ़ाएं।'],
      ['घर और काम में संतुलन रखें।','परिवार के लिए समय निकालें।','मन की बात दबाकर न रखें।'],
      ['अपनी बात के साथ दूसरों को भी सुनें।','किसी के काम की सराहना करें।','हर बात पर जोर न दें।'],
      ['काम को छोटे हिस्सों में बांटें।','सूची से एक काम पूरा करें।','छोटी गलती पर परेशान न हों।'],
      ['बातचीत में बराबरी और सम्मान रखें।','किसी फैसले पर सलाह लें।','जल्दी में वादा न करें।'],
      ['जरूरी बात पर धैर्य से सोचें।','लंबित काम की जड़ तक जाएं।','बात को मन में न दबाएं।'],
      ['नई बात सीखने के लिए खुला मन रखें।','आगे की योजना लिखें।','बिना तैयारी बड़ा कदम न लें।'],
      ['धीरे और लगातार आगे बढ़ें।','समय पर एक काम पूरा करें।','आराम को लगातार न टालें।'],
      ['मिलकर काम करने का अवसर खोजें।','किसी की मदद स्वीकार करें।','सारी जिम्मेदारी अकेले न लें।'],
      ['अपने काम में साफ-सफाई रखें।','जरूरी कागज व्यवस्थित करें।','उलझन में काम अधूरा न छोड़ें।'],
      ['ध्यान से सुनकर फिर जवाब दें।','अपने हुनर का उपयोग करें।','एक साथ कई काम न पकड़ें।'],
      ['रचनात्मक सोच को काम में लगाएं।','एक नया विचार लिखें।','दिखावे में समय न गंवाएं।'],
      ['अपनी गति से काम करें।','थोड़ा समय बाहर बिताएं।','दूसरों से अपनी तुलना न करें।'],
      ['लक्ष्य पर ध्यान रखें, तरीका सरल रखें।','आज की प्राथमिकता तय करें।','नतीजे के लिए खुद पर दबाव न डालें।'],
      ['दोस्ती और भरोसे को समय दें।','किसी अपने का हाल पूछें।','सुनी-सुनाई बात पर भरोसा न करें।'],
      ['अनुभव से सीख लेकर आगे बढ़ें।','जरूरतमंद की व्यावहारिक मदद करें।','हर समस्या अकेले न सुलझाएं।'],
      ['बदलाव से पहले वजह समझें।','एक पुरानी उलझन सुलझाएं।','बिना सोचे पुरानी चीज न छोड़ें।'],
      ['अपनी बात नम्रता से कहें।','सीखने का नया मौका अपनाएं।','मतभेद को बहस न बनाएं।'],
      ['धैर्य से किया काम टिकाऊ रहता है।','काम का अगला कदम तय करें।','तुरंत नतीजे की उम्मीद न करें।'],
      ['सुनकर सीखने का मौका पहचानें।','जरूरी बात के नोट बनाएं।','ध्यान भटकाकर बातचीत न करें।'],
      ['समूह में अपनी भूमिका साफ रखें।','मिलकर कोई काम पूरा करें।','दूसरों की राय बीच में न काटें।'],
      ['मन को थोड़ा विराम दें।','आराम और पानी के लिए समय रखें।','थकान को नजरअंदाज न करें।'],
      ['गहरी सोच को सरल काम में बदलें।','एक उपयोगी विचार साझा करें।','हर बात का बोझ अकेले न उठाएं।'],
      ['शांत रहकर जरूरी काम चुनें।','किसी अपने की बात सुनें।','अनुमान लगाकर प्रतिक्रिया न दें।'],
      ['दयालु रहें और अपनी सीमा भी रखें।','किसी की छोटी मदद करें।','अपने आराम को पूरी तरह न छोड़ें।'],
    ];
    const [advice, doToday, avoidToday] = guidance[todayIdx];
    const readyText = `🕉️✨ आज का नक्षत्र: ${todayNak[2]} ✨🕉️
📅 ${dateLine}

🌙 चंद्रमा आज ${moonRashi} राशि में हैं
⏰ शुभ समय: ${shubhTime} (दिल्ली समय)
💡 आज की सलाह: ${advice}

✅ आज क्या करें: ${doToday}
🚫 आज क्या न करें: ${avoidToday}

♈ आपकी राशि का आज का राशिफल कैसा है?
👇 यहाँ पढ़ो, सिर्फ 1 मिनट लगेगा
https://nakshatralive.com/aaj-ka-rashifal

⭐ रोज सुबह ऐसा ही संदेश पाने के लिए channel follow करो`;
    const imageData = JSON.stringify({
      nakshatra: todayNak[2], dateLine, moonRashi, shubhTime, advice,
    });
    const textData = JSON.stringify(readyText);
    const html = `<!doctype html><html lang="hi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>आज की पोस्ट तैयार करें | NakshatraLive</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+Devanagari:wght@700&amp;display=swap">
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;padding:22px 14px 40px;color:#f5edcf;font-family:Arial,"Noto Sans Devanagari","Nirmala UI",sans-serif;background:radial-gradient(ellipse at 50% 0,#17254a,#070b19 58%,#03050d)}main{width:min(100%,560px);margin:0 auto}h1{color:#f5d477;text-align:center;font-size:26px;margin:4px 0 18px}.preview{display:block;width:100%;height:auto;border:1px solid #9c7d37;border-radius:16px;background:#070b19;box-shadow:0 12px 36px #0009}.controls{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:14px 0 22px}button{border:1px solid #e6ca73;border-radius:12px;padding:13px 10px;font-size:16px;font-weight:700;color:#181307;background:linear-gradient(130deg,#ffe9a1,#d0a536);cursor:pointer}button:active{filter:brightness(.92)}h2{font-size:20px;color:#f5d477}pre{white-space:pre-wrap;overflow-wrap:anywhere;padding:16px;border:1px solid #806b36;border-radius:14px;background:#0d1426;color:#fff4d2;font:16px/1.65 Arial,"Noto Sans Devanagari","Nirmala UI",sans-serif}#status{min-height:24px;color:#ffe29a;text-align:center}
</style></head><body><main><h1>आज का WhatsApp संदेश</h1><canvas class="preview" id="post-image" width="1080" height="1350" aria-label="आज के नक्षत्र की पोस्ट इमेज"></canvas>
<div class="controls"><button id="download" type="button" disabled>Image Download Karo</button><button id="copy" type="button">Text Copy Karo</button></div>
<h2>तैयार संदेश</h2><pre id="post-text"></pre><p id="status" role="status"></p><footer>${footerActions(path)}</footer></main>
<script>
var data=${imageData};var postText=${textData};var canvas=document.getElementById('post-image');var ctx=canvas.getContext('2d');var W=canvas.width,H=canvas.height;
document.getElementById('post-text').textContent=postText;
function rr(x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
function font(size){ctx.font='700 '+size+'px "Noto Sans Devanagari","Nirmala UI",Mangal,Arial,sans-serif';}
function fit(text,max,size,min,setFont){setFont=setFont||font;setFont(size);while(ctx.measureText(text).width>max&&size>min){size--;setFont(size);}return size;}
function headingFont(size){ctx.font='700 '+size+'px "Noto Serif Devanagari",serif';}
function ornament(y){ctx.save();ctx.strokeStyle='#e6b64e';ctx.shadowColor='#ffc75e';ctx.shadowBlur=9;ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(330,y);ctx.lineTo(750,y);ctx.moveTo(532,y);ctx.lineTo(540,y-8);ctx.lineTo(548,y);ctx.lineTo(540,y+8);ctx.closePath();ctx.stroke();ctx.restore();}
function badge(x,y,kind){ctx.save();ctx.beginPath();ctx.arc(x,y,43,0,Math.PI*2);ctx.fillStyle='#11101a';ctx.fill();ctx.lineWidth=3;ctx.strokeStyle='#f5cb6b';ctx.stroke();ctx.fillStyle='#ffd579';ctx.strokeStyle='#ffd579';ctx.lineWidth=4;
if(kind==='calendar'){rr(x-23,y-20,46,43,5);ctx.stroke();ctx.beginPath();ctx.moveTo(x-23,y-8);ctx.lineTo(x+23,y-8);ctx.moveTo(x-12,y-27);ctx.lineTo(x-12,y-15);ctx.moveTo(x+12,y-27);ctx.lineTo(x+12,y-15);ctx.stroke();for(var a=0;a<3;a++)for(var b=0;b<2;b++){ctx.beginPath();ctx.arc(x-13+a*13,y+1+b*11,2.5,0,Math.PI*2);ctx.fill();}}
else if(kind==='moon'){ctx.beginPath();ctx.arc(x,y,25,Math.PI*1.35,Math.PI*.65,true);ctx.quadraticCurveTo(x-3,y+1,x+11,y-22);ctx.closePath();ctx.fill();}
else if(kind==='clock'){ctx.beginPath();ctx.arc(x,y,26,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.moveTo(x,y-17);ctx.lineTo(x,y);ctx.lineTo(x+12,y+10);ctx.stroke();}
else{ctx.font='42px serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('✿',x,y+2);}
ctx.restore();}
function panel(y,text,kind,size){rr(190,y,700,88,35);ctx.fillStyle='rgba(3,8,19,.93)';ctx.fill();ctx.strokeStyle='#d4a84e';ctx.lineWidth=2;ctx.stroke();badge(225,y+44,kind);ctx.textAlign='left';ctx.textBaseline='middle';fit(text,610,size,23);ctx.shadowColor='#f4ae37';ctx.shadowBlur=5;ctx.fillStyle='#ffd57d';ctx.fillText(text,290,y+46);ctx.shadowBlur=0;}
function draw(background){ctx.drawImage(background,0,0,W,H);ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
function goldenText(text,y,size){var gold=ctx.createLinearGradient(0,y-size*.6,0,y+size*.6);gold.addColorStop(0,'#fff5c3');gold.addColorStop(.48,'#ffdf55');gold.addColorStop(1,'#b66a0b');ctx.fillStyle=gold;ctx.strokeStyle='#492406';ctx.lineWidth=3;ctx.shadowColor='#ffa900';ctx.shadowBlur=13;ctx.strokeText(text,540,y);ctx.fillText(text,540,y);ctx.shadowBlur=0;}
headingFont(75);goldenText('आज का नक्षत्र',238,75);ornament(307);
var nameSize=fit(data.nakshatra,720,185,78,headingFont);goldenText(data.nakshatra,432,nameSize);ornament(600);
panel(640,data.dateLine,'calendar',48);ornament(778);
panel(800,'चंद्रमा '+data.moonRashi+' राशि में','moon',49);
panel(900,'शुभ समय: '+data.shubhTime,'clock',43);
panel(1000,'आज की सलाह: '+data.advice,'lotus',32);
ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='58px Georgia,serif';ctx.fillStyle='#ffd881';ctx.shadowColor='#d88e2e';ctx.shadowBlur=8;ctx.fillText('NakshatraLive.com',540,1260);ctx.shadowBlur=0;ornament(1300);
}
var background=new Image();var backgroundReady=new Promise(function(resolve,reject){background.onload=resolve;background.onerror=function(){reject(new Error('बैकग्राउंड इमेज लोड नहीं हुई।'));};background.src='/aaj-ka-post-background.jpg';});
var fontReady=document.fonts.load('700 75px "Noto Serif Devanagari"','आज का नक्षत्र '+data.nakshatra).then(function(fonts){if(!fonts.length)throw new Error('हिंदी फॉन्ट लोड नहीं हुआ।');});
Promise.all([backgroundReady,fontReady]).then(function(){draw(background);document.getElementById('download').disabled=false;}).catch(function(error){document.getElementById('status').textContent=error.message+' पेज दोबारा खोलें।';});
document.getElementById('download').addEventListener('click',function(){canvas.toBlob(function(blob){if(!blob){document.getElementById('status').textContent='इमेज डाउनलोड नहीं हो सकी।';return;}var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='aaj-ka-nakshatra.png';a.click();setTimeout(function(){URL.revokeObjectURL(a.href);},1000);},'image/png');});
document.getElementById('copy').addEventListener('click',function(){navigator.clipboard.writeText(postText).then(function(){document.getElementById('status').textContent='संदेश कॉपी हो गया।';}).catch(function(){document.getElementById('status').textContent='कॉपी नहीं हुआ; संदेश को चुनकर कॉपी करें।';});});
</script></body></html>`;
    return new Response(html, {
      headers: { 'Content-Type': 'text/html; charset=UTF-8', 'Cache-Control': 'no-store' },
    });
  }
    if (path === '/') {
    const body = `<div class="card" style="text-align:center">
      <p style="font-size:18px;line-height:1.7">आज चंद्रमा <b>${todayNak[2]}</b> नक्षत्र में है।<br>अपनी राशि का आज का संकेत, अभी का पंचांग और अपने जन्म नक्षत्र की जानकारी, सब यहाँ मिलेगा।</p>
      <p style="margin:18px 0 6px"><a href="/aaj-ka-rashifal" style="display:inline-block;background:linear-gradient(180deg,#ffe9a8,#d4af37);color:#1a1205;font-weight:800;padding:14px 28px;border-radius:999px;text-decoration:none;font-size:17px">🌙 आज का राशिफल देखें</a></p>
      <p style="margin:10px 0"><a href="/janma-nakshatra" style="color:#ffd97a;font-weight:700">मेरा जन्म नक्षत्र कौन सा है?</a></p>
      <p style="margin:10px 0"><a href="/naam-akshar" style="color:#ffd97a;font-weight:700">नाम के पहले अक्षर से स्वभाव जानो →</a></p>
      <p style="margin:10px 0"><a href="/kal-ka-rashifal" style="color:#ffd97a;font-weight:700">कल का राशिफल देखें →</a></p>
      <p style="margin:10px 0"><a href="/saptahik-rashifal" style="color:#ffd97a;font-weight:700">साप्ताहिक राशिफल देखें →</a></p>
      <p style="margin:10px 0"><a href="/2027-rashifal" style="color:#ffd97a;font-weight:700">2027 का राशिफल देखें →</a></p>
            <p style="margin:10px 0"><a href="/masik-rashifal" style="color:#ffd97a;font-weight:700">मासिक राशिफल देखें →</a></p>
      <p style="margin:16px 0 2px"><a href="/?app=1" style="display:inline-block;border:1px solid #d4af37;color:#ffd97a;padding:11px 24px;border-radius:999px;text-decoration:none;font-weight:700">Login / App खोलें</a></p>
    </div>`;
    return page('NakshatraLive - आज का राशिफल, पंचांग और 27 नक्षत्र', '27 Nakshatra System par aadharit aaj ka rashifal, live panchang, janma nakshatra aur Nakshatra Vaani. Aapka Nakshatra, Aapka Bhagya.', '/', body);
  }

  if (path === '/aaj-ka-rashifal') {
const rahuTxt = delhiPanchang(now).rahuTime;
const dailyData = dailyRashifalData(now);
const moonSign = dailyData[0].moonSign;
const cards = dailyData.map(({ t, bhav, paisa, prem, kaam, ank, rang }, i) => {
  return `<div class="card"><h2><a href="/aaj-ka-rashifal/${RASHI[i].toLowerCase()}">${RASHI_HI[i]} (${RASHI[i]}) राशिफल →</a></h2><p><b>${TARA_NAMES[t]} Tara:</b> ${TARA_LINES[t]}</p><div class="pts"><p>⭐ <b>आज का तारा:</b> ${TARA_NAMES[t]} Tara</p><p>🌙 <b>चंद्र गोचर:</b> ${bhav}वें भाव में (${RASHI_HI[moonSign]})</p><p>💰 पैसा <b>${paisa}%</b> <span class="meter"><i style="width:${paisa}%"></i></span></p><p>❤️ प्रेम <b>${prem}%</b> <span class="meter"><i style="width:${prem}%"></i></span></p><p>💼 काम <b>${kaam}%</b> <span class="meter"><i style="width:${kaam}%"></i></span></p><p>🍀 <b>शुभ अंक:</b> ${ank} • <b>शुभ रंग:</b> ${rang}</p><p>⚠️ <b>सावधानी:</b> राहु काल ${rahuTxt} में नया काम न शुरू करें</p></div><p class="small">आज चंद्रमा ${todayNak[2]} नक्षत्र में · <a href="/janma-nakshatra">अपना जन्म नक्षत्र जानें</a></p></div>`;
}).join('');
    return page('आज का राशिफल - सभी 12 राशियों का दैनिक राशिफल | NakshatraLive',
      'आज का राशिफल सभी 12 राशियों के लिए, आज के चंद्रमा की तारा के हिसाब से। मेष से मीन तक आज का दिन आसान भाषा में।',
      path, `<h1>आज का राशिफल</h1><p>आज चंद्रमा <b>${todayNak[2]} नक्षत्र</b> में हैं। हर राशि का हाल आज की तारा से निकाला गया है, तैयारशुदा नहीं है।</p>${cards}${whatsappFollow}`);
  }

    const rm = path.match(/^\/aaj-ka-rashifal\/([a-z]+)$/);
  if (rm) {
    const i = RASHI.findIndex((r) => r.toLowerCase() === rm[1]);
    if (i < 0) return null;
    const moonSign = Math.floor(moonSidereal(now) / 30) % 12;
    const rahuTxt = delhiPanchang(now).rahuTime;
    const ANK = [9,6,5,2,1,5,6,9,3,8,8,3];
    const RANG = ['लाल','सफेद','हरा','सफेद','सुनहरा','हरा','गुलाबी','लाल','पीला','नीला','नीला','पीला'];
    const TS = [55,82,48,78,45,85,42,88,80];
    const BS = [70,65,75,60,85,55,68,45,90,80,88,50];
    const t = rashiTaraIndex(todayIdx, i);
    const bhav = ((moonSign - i + 12) % 12) + 1;
    const base = (TS[t] + BS[bhav - 1]) / 2;
    const paisa = Math.max(35, Math.min(95, Math.round(base + ((todayIdx + i) % 5) - 2)));
    const prem = Math.max(35, Math.min(95, Math.round(base + ((todayIdx + i * 2) % 7) - 3)));
    const kaam = Math.max(35, Math.min(95, Math.round(base + ((todayIdx + i * 3) % 5) - 2)));
    const prev = (i + 11) % 12, next = (i + 1) % 12;
    const others = RASHI.map((r, j) => j === i ? '' : `<a href="/aaj-ka-rashifal/${r.toLowerCase()}"><b>${RASHI_HI[j]}</b><br><span class="small">${r} राशिफल</span></a>`).join('');
    return page(`${RASHI_HI[i]} राशिफल आज का - ${RASHI[i]} Daily Horoscope | NakshatraLive`,
      `आज का ${RASHI_HI[i]} राशिफल आज के चंद्रमा की तारा के हिसाब से। पैसा, प्रेम, काम, शुभ अंक और सावधानी, आसान भाषा में।`,
      path, `<h1>${RASHI_HI[i]} राशिफल आज का</h1><p>आज चंद्रमा <b>${todayNak[2]} नक्षत्र</b> में हैं। ${RASHI_HI[i]} राशि का हाल आज की तारा से निकाला गया है, तैयारशुदा नहीं है।</p><div class="card"><h2>${RASHI_HI[i]} (${RASHI[i]})</h2><p><b>${TARA_NAMES[t]} Tara:</b> ${TARA_LINES[t]}</p><div class="pts"><p>⭐ <b>आज का तारा:</b> ${TARA_NAMES[t]} Tara</p><p>🌙 <b>चंद्र गोचर:</b> ${bhav}वें भाव में (${RASHI_HI[moonSign]})</p><p>💰 पैसा <b>${paisa}%</b> <span class="meter"><i style="width:${paisa}%"></i></span></p><p>❤ प्रेम <b>${prem}%</b> <span class="meter"><i style="width:${prem}%"></i></span></p><p>💼 काम <b>${kaam}%</b> <span class="meter"><i style="width:${kaam}%"></i></span></p><p>🍀 <b>शुभ अंक:</b> ${ANK[i]} • <b>शुभ रंग:</b> ${RANG[i]}</p><p>⚠ <b>सावधानी:</b> राहु काल ${rahuTxt} में नया काम न शुरू करें</p></div><p class="small">आज चंद्रमा ${todayNak[2]} नक्षत्र में · <a href="/janma-nakshatra">अपना जन्म नक्षत्र जानें</a></p></div><p><a href="/aaj-ka-rashifal/${RASHI[prev].toLowerCase()}">← ${RASHI_HI[prev]} राशिफल</a> · <a href="/aaj-ka-rashifal">सभी 12 राशियाँ</a> · <a href="/aaj-ka-rashifal/${RASHI[next].toLowerCase()}">${RASHI_HI[next]} राशिफल →</a></p><h2>दूसरी राशियों का आज का राशिफल</h2><div class="grid">${others}</div>`);
  }

  if (path === '/27-nakshatra') {
   const grid = NAKSHATRA.map((n, i) =>
  `<a class="${i === todayIdx ? 'livecard' : ''}" href="/27-nakshatra/${n[0]}">${i === todayIdx ? '<span class="livebadge">● LIVE</span>' : ''}<b>${i + 1}. ${n[2]}</b><br><span class="small">${n[1]} · स्वामी ${n[3]}</span></a>`).join('');
    return page('27 नक्षत्र - सभी नक्षत्रों की जानकारी, स्वामी ग्रह और उपाय | NakshatraLive',
      '27 नक्षत्रों की पूरी जानकारी आसान भाषा में। हर नक्षत्र का स्वामी ग्रह, राशि, स्वभाव, करियर, प्रेम और उपाय।',
      path, `<h1>27 नक्षत्र</h1><p>जन्म के समय चंद्रमा जिस नक्षत्र में होता है, वही आपका <b>जन्म नक्षत्र</b> है। यही आपके स्वभाव, करियर और प्रेम की असली पहचान है। अपना नक्षत्र चुनकर पढ़ें, या <a href="/janma-nakshatra">मुफ्त में अपना जन्म नक्षत्र पता करें</a>।</p><div class="grid">${grid}</div>`);
  }

  const m = path.match(/^\/27-nakshatra\/([a-z-]+)$/);
  if (m) {
    const i = NAKSHATRA.findIndex((n) => n[0] === m[1]);
    if (i < 0) return null;
    const n = NAKSHATRA[i];
    const prev = NAKSHATRA[(i + 26) % 27], next = NAKSHATRA[(i + 1) % 27];
    return page(`${n[2]} नक्षत्र - स्वभाव, करियर, प्रेम और उपाय | NakshatraLive`,
      `${n[2]} (${n[1]}) नक्षत्र में जन्मे लोगों का स्वभाव, करियर, प्रेम जीवन और आसान उपाय। स्वामी ग्रह ${n[3]}, राशि ${n[4]}।`,
      path, `<h1>${n[2]} नक्षत्र (${n[1]})</h1>
<p class="small">27 नक्षत्रों में ${i + 1}वां · स्वामी ग्रह: <b>${n[3]}</b> · राशि: <b>${n[4]}</b></p>
<div class="card"><h2>स्वभाव</h2><p>${n[5]}।</p></div>
<div class="card"><h2>करियर और पैसा</h2><p>${n[6]}।</p></div>
<div class="card"><h2>प्रेम और रिश्ते</h2><p>${n[7]}।</p></div>
<div class="card"><h2>आसान उपाय</h2><p>${n[8]}।</p></div>
<p>क्या यही आपका जन्म नक्षत्र है? <a href="/janma-nakshatra">जन्म तिथि डालकर मुफ्त में पता करें →</a></p>
<p><a href="/27-nakshatra/${prev[0]}">← ${prev[2]}</a> · <a href="/27-nakshatra">सभी 27 नक्षत्र</a> · <a href="/27-nakshatra/${next[0]}">${next[2]} →</a></p>`);
  }

  if (path === '/janma-nakshatra') {
    const names = JSON.stringify(NAKSHATRA.map((n) => [n[0], n[2], n[3], n[5]]));
    return page('जन्म नक्षत्र पता करें - जन्म तिथि से मुफ्त में | NakshatraLive',
      'जन्म तिथि और समय डालो, अपना जन्म नक्षत्र तुरंत पता करो। बिना लॉगिन, बिल्कुल मुफ्त।',
      path, `<h1>अपना जन्म नक्षत्र पता करें</h1>
<p>जन्म के समय चंद्रमा जिस नक्षत्र में था, वही आपकी असली पहचान है। तिथि और समय डालो, तुरंत पता चलेगा। लॉगिन की ज़रूरत नहीं।</p>
<div class="card">
<label>जन्म तिथि</label><input type="date" id="dob">
<label>जन्म समय</label><input type="time" id="tob" value="12:00">
<button onclick="calc()">मेरा जन्म नक्षत्र बताओ</button>
<div id="out" style="margin-top:16px"></div>
</div>
<script>
var N=${names};
function norm(x){return ((x%360)+360)%360}
function moonSid(d){var jd=d.getTime()/86400000+2440587.5;var T=(jd-2451545)/36525;
var L=norm(218.3165+481267.8813*T);
var M=norm(357.5291+35999.0503*T)*Math.PI/180;
var Mp=norm(134.9634+477198.8676*T)*Math.PI/180;
var D=norm(297.8502+445267.1115*T)*Math.PI/180;
var F=norm(93.2721+483202.0175*T)*Math.PI/180;
var lon=L+6.289*Math.sin(Mp)+1.274*Math.sin(2*D-Mp)+0.658*Math.sin(2*D)+0.214*Math.sin(2*Mp)-0.186*Math.sin(M)-0.114*Math.sin(2*F);
var ayan=23.856+0.013969*(d.getUTCFullYear()-2000+d.getUTCMonth()/12);
return norm(lon-ayan)}
function calc(){var dob=document.getElementById('dob').value;var tob=document.getElementById('tob').value||'12:00';
if(!dob){alert('Pehle janm tithi daalo');return}
var d=new Date(dob+'T'+tob+':00+05:30');
var idx=Math.floor(moonSid(d)/(360/27))%27;var n=N[idx];
var txt='Mera Janma Nakshatra hai '+n[1]+'! Aap bhi apna pata karo: '+location.href;
document.getElementById('out').innerHTML='<h2>आपका जन्म नक्षत्र: '+n[1]+'</h2><p>स्वामी ग्रह: <b>'+n[2]+'</b></p><p>'+n[3]+'।</p>'
+'<p><a class="btn" href="/27-nakshatra/'+n[0]+'">'+n[1]+' नक्षत्र की पूरी जानकारी →</a></p>'
+'<p><a class="btn" target="_blank" href="https://wa.me/?text='+encodeURIComponent(txt)+'">WhatsApp पर शेयर करें</a></p>'
+'<p class="small">समय अंदाज़े से डाला है तो नक्षत्र बदल सकता है। सही समय से पूरी कुंडली के लिए <a href="/?app=1">यहाँ खोलें</a>।</p>'}
</script>`);
  }

  if (path === '/nakshatra-vaani') {
    return page('नक्षत्र वाणी - गुरु जी से अपनी कुंडली पर बात करें | NakshatraLive',
      'नक्षत्र वाणी में गुरु जी आपकी असली कुंडली देखकर आसान भाषा में जवाब देते हैं। प्रेम योग, प्रॉपर्टी योग, आज का दिन, सब पूछें।',
      path, `<h1>नक्षत्र वाणी</h1>
<p>यहाँ आप गुरु जी से सीधे बात कर सकते हैं। जवाब किसी किताब से नहीं, <b>आपकी अपनी कुंडली</b> देखकर मिलता है: आपका जन्म नक्षत्र, आज की तारा, प्रेम योग और प्रॉपर्टी योग।</p>
<div class="card"><h2>चार गुरु, चार अंदाज़</h2>
<p>गुरु रोहित जी (32) दोस्त जैसे सीधी बात करते हैं। गुरु संजय जी (48) शांत अंदाज़ में समझाते हैं। आचार्य विश्वनाथ जी (68) अनुभव से गहरी बात बताते हैं। गुरु माँ शांति देवी (62) माँ जैसे प्यार से मन की शांति की बात करती हैं।</p></div>
<div class="card"><h2>क्या पूछ सकते हैं?</h2>
<p>आज का दिन कैसा है? मेरा प्रेम योग कितना है? प्रॉपर्टी योग है या नहीं? पैसा और करियर का हाल क्या है?</p>
<a class="btn" href="/?app=1">गुरु जी से बात शुरू करें →</a></div>`);
  }

  if (path === '/panchang') {
return page('आज का पंचांग - तिथि, नक्षत्र और वार | NakshatraLive',
      'आज का पंचांग आसान भाषा में। आज की तिथि, चंद्रमा का नक्षत्र और वार, रोज़ अपडेट।',
      path, `<h1>आज का पंचांग</h1>
${panchangCard(now)}
<p>आपके जन्म नक्षत्र के हिसाब से आज का दिन कैसा रहेगा, ये आपकी कुंडली से पता चलता है। <a href="/?app=1">अपना आज का डिकोड देखें →</a></p>
<p class="small">तिथि का समय शहर के हिसाब से थोड़ा आगे पीछे हो सकता है।</p>`);
  }

  if (path === '/privacy-policy') {
    return page('Privacy Policy - NakshatraLive',
      'How NakshatraLive uses birth details, email and payment information.',
      path, `<div class="card">
<p>Birth details are used for kundli, PDF reports and personalized features. If you use AI guidance, your birth details may be sent to Google to generate a response.</p>
<p>Email is used for your account and payment details. Payments are processed by PayU.</p>
<p>We do not sell your personal data.</p>
<p>Contact: <a href="mailto:info@nakshatralive.com">info@nakshatralive.com</a></p>
</div>`, true, 'Privacy Policy');
  }

  if (path === '/about') {
    return page('हमारे बारे में - NakshatraLive क्या है और कैसे काम करता है',
      'NakshatraLive जन्म नक्षत्र पर आधारित आसान ज्योतिष है। कोई भारी शब्द नहीं, सिर्फ आपकी कुंडली की सीधी बात।',
      path, `<h1>हमारे बारे में</h1>
<p><b>NakshatraLive</b> एक आसान सोच पर बना है: ज्योतिष भारी शब्दों में नहीं, आपकी रोज़ की भाषा में होना चाहिए।</p>
<div class="card"><h2>हम क्या देते हैं</h2>
<p>आपकी जन्म तिथि, समय और स्थान से आपका जन्म नक्षत्र निकलता है। उसी से रोज़ का डिकोड, आज की तारा, प्रेम योग, प्रॉपर्टी योग और गुरु जी से बात, सब आपकी असली कुंडली पर आधारित होता है। कोई तैयारशुदा जवाब नहीं।</p></div>
<div class="card"><h2>संपर्क</h2><p>ईमेल: <a href="mailto:info@nakshatralive.com">info@nakshatralive.com</a></p></div>`);
  }

    if (path === '/naam-akshar') {
    const grid = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((L) => `<a href="${'JBFM'.includes(L) ? `/${L.toLowerCase()}-naam-walo-ki-rashi` : `/naam-akshar/${L.toLowerCase()}`}"><b>${L} नाम वाले</b><br><span class="small">${L} naam wale log</span></a>`).join('');
    return page('नाम के पहले अक्षर से स्वभाव - A से Z तक | NakshatraLive',
      'Naam ke pehle akshar se jaano swabhav, prem aur paisa. A se Z tak har akshar ka nakshatra aur upay, आसान भाषा में।',
      path, `<h1>नाम के पहले अक्षर से स्वभाव</h1><p>नाम का पहला अक्षर आपके <b>जन्म नक्षत्र</b> से जुड़ा होता है। अपना अक्षर चुनो और जानो अपना स्वभाव, प्रेम और पैसा।</p><div class="grid">${grid}</div>${whatsappFollow}`);
  }

  const letterPages: Record<string, {
    title: string; description: string; answer: string;
    rows: [string, string, string, string, string, string, string][];
    sections: [string, string][]; faqs: [string, string][];
  }> = {
    j: {
      title: 'J Naam Walo Ki Rashi Kya Hoti Hai | ज नाम वालों की राशि और स्वभाव',
      description: 'J naam ki rashi ka sanket: जा और जी से उत्तराषाढ़ा व मकर का पारंपरिक संबंध जानें। असली राशि जन्म से जानें।',
      answer: 'Ja (जा) और Ji (जी) उत्तराषाढ़ा नक्षत्र और मकर राशि का पारंपरिक संकेत देते हैं।',
      rows: [['Ja (जा)', 'उत्तराषाढ़ा', 'मकर', 'शनि', 'नीला', '8', 'शनिवार'], ['Ji (जी)', 'उत्तराषाढ़ा', 'मकर', 'शनि', 'नीला', '8', 'शनिवार']],
      sections: [
        ['स्वभाव कैसा होता है', 'मकर से जुड़े पारंपरिक वर्णन में धैर्य और जिम्मेदारी को महत्व दिया जाता है। काम को धीरे-धीरे पूरा करने की बात कही जाती है। योजनाबद्ध ढंग से चलना उपयोगी माना जाता है। भरोसा बनाने में समय लग सकता है। हर व्यक्ति का व्यवहार उसके अनुभव और चुनाव से भी बनता है। केवल नाम से किसी का स्वभाव तय नहीं होता।'],
        ['J नाम के लड़के कैसे होते हैं', 'परंपरा में मकर के संकेत से लगन और जिम्मेदारी जोड़ी जाती है। किसी लड़के का असल स्वभाव जानने के लिए उसके व्यवहार को समझना बेहतर है।'],
        ['J नाम की लड़कियां कैसी होती हैं', 'मकर के वर्णन में आत्मनिर्भरता और व्यावहारिक सोच की चर्चा होती है। हर लड़की के गुण और पसंद अलग होते हैं।'],
        ['प्रेम और शादी', 'रिश्ते में भरोसा बनाने के लिए समय दें। अपनी उम्मीदें साफ कहने और साथी की बात सुनने से समझ बढ़ सकती है।'],
        ['काम और पैसा', 'बड़े लक्ष्य को छोटे कामों में बांटें। खर्च लिखना और नियमित बचत करना नाम या राशि से अलग सभी के लिए उपयोगी आदतें हैं।'],
        ['कमजोरी और सरल उपाय', 'यदि जिम्मेदारियों का दबाव महसूस हो तो काम की प्राथमिकता तय करें और आराम का समय रखें। जरूरत पर किसी भरोसेमंद व्यक्ति से बात करें।'],
      ],
      faqs: [['J नाम की राशि क्या है?', 'Ja और Ji मकर राशि का पारंपरिक संकेत देते हैं; जन्म राशि चंद्रमा की जन्म के समय स्थिति से तय होती है।'], ['Ja और Ji का नक्षत्र कौन सा है?', 'दोनों का पारंपरिक संकेत उत्तराषाढ़ा नक्षत्र है।'], ['मकर का शुभ रंग कौन सा माना जाता है?', 'पारंपरिक मान्यता में नीला रंग शुभ माना जाता है।'], ['J नाम के लड़के और लड़कियां कैसे होते हैं?', 'मकर के पारंपरिक वर्णन में लगन और जिम्मेदारी कही जाती है; व्यक्ति का स्वभाव केवल नाम से तय नहीं होता।']],
    },
    b: {
      title: 'B Naam Walo Ki Rashi Kya Hoti Hai | ब नाम वालों की राशि और स्वभाव',
      description: 'B naam ki rashi: भू और भे का धनु, भो का मकर से संकेत समझें; वा, वी, वू और रोहिणी का संबंध भी जानें।',
      answer: 'Bhu (भू) और Bhe (भे) धनु का, जबकि Bho (भो) मकर का पारंपरिक संकेत देते हैं।',
      rows: [['Bhu (भू)', 'पूर्वाषाढ़ा', 'धनु', 'गुरु', 'पीला', '3', 'गुरुवार'], ['Bhe (भे)', 'उत्तराषाढ़ा', 'धनु', 'गुरु', 'पीला', '3', 'गुरुवार'], ['Bho (भो)', 'उत्तराषाढ़ा', 'मकर', 'शनि', 'नीला', '8', 'शनिवार'], ['Va (वा)', 'रोहिणी', 'वृषभ', 'शुक्र', 'सफेद', '6', 'शुक्रवार'], ['Vi (वी)', 'रोहिणी', 'वृषभ', 'शुक्र', 'सफेद', '6', 'शुक्रवार'], ['Vu (वू)', 'रोहिणी', 'वृषभ', 'शुक्र', 'सफेद', '6', 'शुक्रवार']],
      sections: [
        ['B और V का अंतर', 'B और V के उच्चारण या लिखावट में भ्रम हो सकता है। इस साइट के अक्षर डेटा में Va, Vi, Vu (वा, वी, वू) रोहिणी और वृषभ से जुड़े हैं। इन्हें भू, भे या भो का एक ही संकेत न समझें।'],
        ['स्वभाव कैसा होता है', 'धनु के पारंपरिक वर्णन में सीखने की इच्छा कही जाती है। मकर के वर्णन में धैर्य और योजना का महत्व है। वृषभ से स्थिरता का संकेत जोड़ा जाता है। ये सामान्य ज्योतिषीय मान्यताएं हैं। इनसे किसी व्यक्ति की पूरी पहचान नहीं होती। अपनी आदतों को अनुभव से समझना अधिक उपयोगी है।'],
        ['B नाम के लड़के कैसे होते हैं', 'भू और भे या भो के संकेत अलग हैं, इसलिए सभी B नामों का एक जैसा वर्णन करना सही नहीं है। व्यक्ति के फैसले और व्यवहार देखें।'],
        ['B नाम की लड़कियां कैसी होती हैं', 'हर लड़की की रुचियां और सोच अलग होती हैं। नाम के अक्षर को उसके गुणों का पक्का प्रमाण न मानें।'],
        ['प्रेम और शादी', 'स्पष्ट बातचीत और एक-दूसरे की सीमाओं का सम्मान रिश्ते की अच्छी शुरुआत हो सकते हैं। केवल नाम के आधार पर साथी के बारे में फैसला न करें।'],
        ['काम और पैसा', 'नई बात सीखने के साथ खर्च की योजना बनाएं। धनु और मकर के अलग संकेतों को किसी निश्चित आर्थिक परिणाम की भविष्यवाणी न मानें।'],
        ['कमजोरी और सरल उपाय', 'यदि फैसले में उलझन हो तो विकल्प लिखकर उनके फायदे और नुकसान देखें। जल्दबाजी की जगह सोचने के लिए समय दें।'],
      ],
      faqs: [['B नाम की राशि क्या है?', 'भू और भे धनु का संकेत देते हैं; भो मकर का। जन्म राशि जानने के लिए जन्म के समय चंद्रमा की स्थिति देखें।'], ['B के इन अक्षरों का नक्षत्र कौन सा है?', 'भू पूर्वाषाढ़ा और भे व भो उत्तराषाढ़ा से जुड़े हैं। वा, वी, वू रोहिणी से जुड़े हैं।'], ['इन राशियों के शुभ रंग कौन से हैं?', 'परंपरा में धनु का पीला, मकर का नीला और वृषभ का सफेद रंग शुभ माना जाता है।'], ['B नाम के लड़के और लड़कियां कैसे होते हैं?', 'अलग ध्वनियों के संकेत अलग हैं और किसी व्यक्ति का स्वभाव केवल नाम से तय नहीं होता।']],
    },
    f: {
      title: 'F Naam Walo Ki Rashi Kya Hoti Hai | फ नाम वालों की राशि और स्वभाव',
      description: 'F naam ki rashi ka sanket: फा पूर्वाषाढ़ा और धनु से कैसे जुड़ा है? जन्म राशि और स्वभाव की जानकारी।',
      answer: 'Pha (फा) पूर्वाषाढ़ा नक्षत्र और धनु राशि का पारंपरिक संकेत देता है।',
      rows: [['Pha (फा)', 'पूर्वाषाढ़ा', 'धनु', 'गुरु', 'पीला', '3', 'गुरुवार']],
      sections: [
        ['स्वभाव कैसा होता है', 'धनु के पारंपरिक वर्णन में जिज्ञासा का जिक्र मिलता है। नई चीजें सीखना एक अच्छी आदत हो सकती है। अलग विचार सुनने से समझ बढ़ती है। खुले मन के साथ सावधानी भी जरूरी है। नाम का संकेत कोई निश्चित व्यक्तित्व नहीं बताता। लोगों को उनके काम और व्यवहार से समझें।'],
        ['F नाम के लड़के कैसे होते हैं', 'फा से जुड़े धनु के वर्णन में खोज और सीखने की बात कही जाती है। किसी लड़के की रुचि उसके अनुभव पर निर्भर करती है।'],
        ['F नाम की लड़कियां कैसी होती हैं', 'परंपरा में धनु को खुले विचारों से जोड़ा जाता है। किसी लड़की की पहचान उसके अपने गुणों और पसंद से होती है।'],
        ['प्रेम और शादी', 'साथ समय बिताने के साथ एक-दूसरे की स्वतंत्रता का आदर करें। किसी मतभेद को शांत बातचीत से सुलझाने की कोशिश करें।'],
        ['काम और पैसा', 'सीखने के नए अवसर तलाशें और महत्वपूर्ण खर्च पहले से सोचें। किसी निवेश का निर्णय केवल राशि के संकेत पर न लें।'],
        ['कमजोरी और सरल उपाय', 'अगर एक साथ बहुत काम शुरू हो जाएं तो एक छोटी सूची बनाएं। पहले जरूरी काम पूरा करें, फिर अगला कदम उठाएं।'],
      ],
      faqs: [['F नाम की राशि क्या है?', 'फा धनु राशि का पारंपरिक संकेत है; वास्तविक जन्म राशि चंद्रमा की जन्म के समय स्थिति से तय होती है।'], ['फा का नक्षत्र कौन सा है?', 'साइट के अक्षर डेटा में फा पूर्वाषाढ़ा नक्षत्र से जुड़ा है।'], ['धनु का शुभ रंग कौन सा माना जाता है?', 'पारंपरिक मान्यता में पीला रंग शुभ माना जाता है।'], ['F नाम के लड़के और लड़कियां कैसे होते हैं?', 'धनु के पारंपरिक वर्णन में जिज्ञासा कही जाती है, लेकिन नाम से किसी का स्वभाव निश्चित नहीं होता।']],
    },
    m: {
      title: 'M Naam Walo Ki Rashi Kya Hoti Hai | म नाम वालों की राशि और स्वभाव',
      description: 'M naam ki rashi ka sanket: मा, मी, मू, मे मघा और मो पूर्वा फाल्गुनी से जुड़े हैं; सिंह राशि समझें।',
      answer: 'Ma, Mi, Mu, Me (मा, मी, मू, मे) मघा और Mo (मो) पूर्वा फाल्गुनी से जुड़े हैं; दोनों का राशि संकेत सिंह है।',
      rows: [['Ma (मा)', 'मघा', 'सिंह', 'सूर्य', 'सुनहरा', '1', 'रविवार'], ['Mi (मी)', 'मघा', 'सिंह', 'सूर्य', 'सुनहरा', '1', 'रविवार'], ['Mu (मू)', 'मघा', 'सिंह', 'सूर्य', 'सुनहरा', '1', 'रविवार'], ['Me (मे)', 'मघा', 'सिंह', 'सूर्य', 'सुनहरा', '1', 'रविवार'], ['Mo (मो)', 'पूर्वा फाल्गुनी', 'सिंह', 'सूर्य', 'सुनहरा', '1', 'रविवार']],
      sections: [
        ['स्वभाव कैसा होता है', 'सिंह के पारंपरिक वर्णन में आत्मविश्वास का उल्लेख होता है। अपनी बात स्पष्ट कहना लाभकारी हो सकता है। दूसरों की राय सुनना भी उतना ही जरूरी है। मघा और पूर्वा फाल्गुनी अलग नक्षत्र हैं। एक ही राशि संकेत से सभी लोगों का व्यवहार समान नहीं होता। व्यक्तित्व अनुभव और परिस्थितियों से भी बनता है।'],
        ['M नाम के लड़के कैसे होते हैं', 'सिंह के संकेत को परंपरा में आत्मविश्वास से जोड़ा जाता है। किसी लड़के की क्षमताएं जानने के लिए उसे करीब से समझें।'],
        ['M नाम की लड़कियां कैसी होती हैं', 'सिंह के वर्णन में अपनी बात रखने की क्षमता कही जाती है। हर लड़की का स्वभाव और लक्ष्य उसके अपने होते हैं।'],
        ['प्रेम और शादी', 'अपने साथी की बात को ध्यान से सुनें और प्रशंसा खुलकर करें। आपसी सम्मान किसी भी रिश्ते में महत्वपूर्ण है।'],
        ['काम और पैसा', 'अपनी क्षमता के अनुसार जिम्मेदारी लें और टीम के साथ योजना साझा करें। पैसे के मामलों में बजट बनाकर चलना मददगार है।'],
        ['कमजोरी और सरल उपाय', 'यदि अपनी बात मनवाने की जल्दी हो तो पहले सामने वाले की बात पूरी सुनें। प्रतिक्रिया देने से पहले थोड़ा ठहरें।'],
      ],
      faqs: [['M नाम की राशि क्या है?', 'मा, मी, मू, मे और मो सिंह का पारंपरिक संकेत देते हैं; असली जन्म राशि जन्म के समय चंद्रमा से तय होती है।'], ['M के इन अक्षरों का नक्षत्र कौन सा है?', 'मा, मी, मू, मे मघा से और मो पूर्वा फाल्गुनी से जुड़े हैं।'], ['सिंह का शुभ रंग कौन सा माना जाता है?', 'पारंपरिक मान्यता में सुनहरा रंग शुभ माना जाता है।'], ['M नाम के लड़के और लड़कियां कैसे होते हैं?', 'सिंह के पारंपरिक वर्णन में आत्मविश्वास कहा जाता है; किसी व्यक्ति का स्वभाव केवल नाम से तय नहीं होता।']],
    },
  };
  const letterMatch = path.match(/^\/([jbfm])-naam-walo-ki-rashi$/);
  if (letterMatch) {
    const letter = letterMatch[1];
    const content = letterPages[letter];
    const rows = content.rows.map((row) => `<tr>${row.map((cell) => `<td style="padding:8px;border:1px solid #826b31">${esc(cell)}</td>`).join('')}</tr>`).join('');
    const sections = content.sections.map(([heading, text]) => `<section class="card"><h2>${esc(heading)}</h2><p>${esc(text)}</p></section>`).join('');
    const faqs = content.faqs.map(([question, answer]) => `<h3>${esc(question)}</h3><p>${esc(answer)}</p>`).join('');
    const schema = JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: content.faqs.map(([question, answer]) => ({ '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: answer } })) }).replace(/</g, '\\u003c');
    const others = Object.keys(letterPages).filter((key) => key !== letter).map((key) => `<a href="/${key}-naam-walo-ki-rashi">${key.toUpperCase()} नाम की राशि →</a>`).join(' · ');
    return page(content.title, content.description, path, `<article style="font-size:18px;line-height:1.75">
<p>Naam ke pehle akshar se sirf paramparik sanket milta hai. Asal janma-rashi janm ke samay Chandra kis rashi me tha, usse tay hoti hai. Apni asal rashi jaanne ke liye janm tithi daal kar free decode dekhein.</p>
<h2>${esc(content.answer)}</h2>${whatsappFollow}
<div class="card"><h2>अक्षर और राशि का संकेत</h2><p>रंग, अंक और दिन राशि से जुड़ी पारंपरिक मान्यताएं हैं। स्वामी ग्रह यहां राशि का स्वामी है।</p>
<div style="overflow-x:auto"><table style="border-collapse:collapse;min-width:650px;width:100%;text-align:left"><thead><tr>${['अक्षर', 'नक्षत्र', 'राशि', 'स्वामी ग्रह', 'शुभ रंग', 'शुभ अंक', 'शुभ दिन'].map((cell) => `<th scope="col" style="padding:8px;border:1px solid #826b31">${cell}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div></div>
${sections}<section class="card"><h2>अक्सर पूछे जाने वाले सवाल</h2>${faqs}</section>
<p><a class="btn" href="/?app=1">Aaj ka din kaisa rahega — Free Decode</a></p>
<p><a class="btn" href="/aaj-ka-rashifal">Aaj Ka Rashifal</a></p>
<p><a class="btn" href="/janma-nakshatra">Apna Janma Nakshatra Pata Karein</a></p>
<section class="card"><h2>दूसरे अक्षरों की जानकारी</h2><p>${others}</p></section>
<script type="application/ld+json">${schema}</script></article>`, true);
  }

  const syllableMatch = path.match(/^\/naam-akshar\/([a-z]+)$/);
  if (syllableMatch && SYLLABLES.includes(syllableMatch[1])) {
    const syllable = syllableMatch[1];
    const label = syllable[0].toUpperCase() + syllable.slice(1);
    const mappings = syllableMappings(syllable);
    if (mappings.length === 0) throw new Error(`Missing nakshatra mapping for ${syllable}`);
    const signs = [...new Set(mappings.map(({ sign }) => sign))];
    const signNames = signs.map((sign) => RASHI[sign]).join('-');
const title = `${label} Naam Walon Ki Kaun Si Rashi Hoti Hai? ${signNames} Rashi | NakshatraLive`;    
    const mappingText = mappings.map(({ nak, pada, sign }) =>
      `${RASHI[sign]} rashi, ${nak.name} nakshatra, pada ${pada}`
    ).join('; ');
    const answer = mappings.length === 1
      ? `${label} akshar se shuru hone wale naam ki rashi ${RASHI[mappings[0].sign]} aur nakshatra ${mappings[0].nak.name} hota hai.`
      : `${label} akshar ke liye ek se adhik paramparik sanket hain: ${mappingText}.`;
    const astro = getAstroLongitudes(now, 28.61, 77.2, 5.5);
    const moon = NAKSHATRAS[astro.moonNakshatraNum - 1];
    const daily = mappings.map(({ nak, pada, sign }) => {
      const tara = calculateTaraBala(astro.moonNakshatraNum, nak.id);
      return `${nak.name} pada ${pada} (${RASHI[sign]}): ${TARA_TABLE[tara].name}, Gold Energy ${calculateDailyScores(tara, astro).goldEnergyPct}%.`;
    });
    const traits = mappings.map(({ index, pada, sign }) =>
      `${NAKSHATRA[index][2]} पद ${pada} (${RASHI_HI[sign]}): ${NAKSHATRA[index][5]}.`
    ).join(' ');
    const liveAnswer = `आज चंद्रमा ${moon.name} नक्षत्र में हैं। ${daily.join(' ')}`;
    const faqEntries: [string, string][] = [
      [`${label} नाम की राशि कौन सी है?`, `${answer} ${mappingText}. जन्म राशि जन्म के समय चंद्रमा से तय होती है।`],
      [`${label} नाम वालों का स्वभाव कैसा होता है?`, `${traits} केवल नाम से किसी का स्वभाव तय नहीं होता।`],
      [`${label} नाम वालों के लिए आज का दिन कैसा है?`, liveAnswer],
    ];
    const faq = faqEntries.map(([question, text]) => `<h3>${esc(question)}</h3><p>${esc(text)}</p>`).join('');
    const faqSchema = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqEntries.map(([question, text]) => ({
        '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text },
      })),
    }).replace(/</g, '\\u003c');
    const related = SYLLABLES.filter((other) => other !== syllable)
      .map((other) => {
        const otherMappings = syllableMappings(other);
        return {
          other,
          matches: otherMappings.filter((entry) => mappings.some((mapping) =>
            entry.index === mapping.index || entry.sign === mapping.sign
          )).length,
          distance: Math.min(...otherMappings.flatMap((entry) => mappings.map((mapping) => {
            const distance = Math.abs(entry.index - mapping.index);
            return Math.min(distance, 27 - distance);
          }))),
        };
      })
      .sort((a, b) => b.matches - a.matches || a.distance - b.distance)
      .slice(0, 4)
      .map(({ other }) => `<a href="/naam-akshar/${other}"><b>${other}</b></a>`).join('');
    const links = signs.map((sign) =>
      `<p><a href="/aaj-ka-rashifal/${RASHI[sign].toLowerCase()}">${RASHI_HI[sign]} राशि का आज का राशिफल →</a></p>`
    ).join('');
    return page(title, `${answer} Apni rashi ka aaj ka rashifal aur janma nakshatra dekhein.`, path,
      `<h1>${label} नाम की राशि</h1><p>${esc(answer)}</p><div class="card"><h2>नक्षत्र और राशि</h2><p>${esc(mappingText)}</p></div><div class="card"><h2>स्वभाव</h2><p>${esc(traits)}</p></div><div class="card"><h2>आज का लाइव हाल</h2><p>${esc(liveAnswer)}</p></div><div class="card"><h2>आज का राशिफल</h2>${links}</div><p><a href="/janma-nakshatra">अपना जन्म नक्षत्र जानें →</a> · <a href="/naam-akshar/${syllable[0]}">${syllable[0].toUpperCase()} नाम की राशि →</a></p><h2>दूसरे अक्षर वाले लोग</h2><div class="grid">${related}</div><section class="card"><h2>अक्सर पूछे जाने वाले सवाल</h2>${faq}</section><script type="application/ld+json">${faqSchema}</script>`, true, `${label} नाम की राशि`);
  }

  const nm = path.match(/^\/naam-akshar\/([a-z])$/);
  if (nm) {
    const L = nm[1].toUpperCase();
    const MAP = [2,18,0,7,2,19,5,6,2,20,4,0,9,12,3,11,2,13,12,10,2,3,3,22,17,17];
    const ni = MAP[L.charCodeAt(0) - 65];
    const n = NAKSHATRA[ni];
    const count = ((todayIdx - ni + 27) % 27) + 1;
    const t = (count - 1) % 9;
    const others = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').filter((x) => x !== L).map((x) => `<a href="/naam-akshar/${x.toLowerCase()}"><b>${x} नाम वाले</b></a>`).join('');
    const unknown = 'QWXZ'.includes(L);
    const entries = unknown ? [] : NAKSHATRAS.flatMap((nak, index) => nak.akshar.flatMap((sound, pada) => {
      const matches = L === 'B' ? ['Va', 'Vi', 'Vu', 'Ve', 'Vo', 'Bha', 'Bhi', 'Bhu', 'Bhe', 'Bho'].includes(sound)
        : L === 'F' ? sound === 'Pha' : L === 'I' ? sound === 'Ee' : sound.startsWith(L);
      if (!matches) return [];
      const sign = Math.floor((index * 40 / 3 + (pada + 0.5) * 10 / 3) / 30);
      return [{ sound: L === 'B' && sound.startsWith('V') ? `B${sound.slice(1)}` : sound, nakshatra: NAKSHATRA[index][2], sign, index }];
    }));
    if (L === 'B') {
      const order = ['Ba', 'Bi', 'Bu', 'Be', 'Bo', 'Bha', 'Bhi', 'Bhu', 'Bhe', 'Bho'];
      entries.sort((a, b) => order.indexOf(a.sound) - order.indexOf(b.sound));
    }
    const signs = [...new Set(entries.map((entry) => entry.sign))].sort((a, b) => a - b);
    const mainSigns: Record<string, string> = {
      A: 'मेष-वृषभ', B: 'वृषभ-धनु-मकर', C: 'मेष-मिथुन-मीन', D: 'कर्क-मीन',
      E: 'वृषभ', F: 'धनु', G: 'मकर-कुंभ', H: 'मिथुन-कर्क', I: 'वृषभ',
      J: 'मकर', K: 'मिथुन', L: 'मेष', M: 'सिंह', N: 'वृश्चिक-कन्या-मीन',
      O: 'वृषभ', P: 'कन्या', R: 'तुला', S: 'कुंभ', T: 'सिंह-तुला',
      U: 'वृषभ', V: 'वृषभ', Y: 'वृश्चिक-धनु',
    };
    const signNames = mainSigns[L];
    const romanSigns = unknown ? '' : signNames.split('-')
      .map((sign) => RASHI[RASHI_HI.indexOf(sign)]).join('-');
        const title = L === 'B' ? 'B Naam Walon Ki Kaun Si Rashi Hoti Hai? Vrishabh, Dhanu ya Makar | NakshatraLive' : unknown
      ? `${L} Naam Walon Ki Kaun Si Rashi Hoti Hai? Rashi Kaise Janein | NakshatraLive`
      : `${L} Naam Walon Ki Kaun Si Rashi Hoti Hai? ${romanSigns} Rashi | NakshatraLive`;
    const duplicateHindiSounds: Record<string, Record<string, string>> = L === 'D' ? {
      'पुष्य': { Da: 'डा' },
      'आश्लेषा': { Di: 'डी', Du: 'डू', De: 'डे' },
      'पूर्वा भाद्रपद': { Da: 'दा', Di: 'दी' },
      'उत्तरा भाद्रपद': { Du: 'दू' },
      'रेवती': { De: 'दे', Du: 'दू' },
    } : L === 'T' ? {
      'पूर्वा फाल्गुनी': { Ta: 'टा', Ti: 'टी', Tu: 'टू' },
      'उत्तरा फाल्गुनी': { Te: 'टे', To: 'टो' },
      'हस्त': { Tha: 'ठा' },
      'स्वाति': { Ta: 'ता' },
      'विशाखा': { Ti: 'ती', Tu: 'तू', Te: 'ते', To: 'तो' },
      'उत्तरा भाद्रपद': { Tha: 'था' },
    } : {};
    const description = unknown
      ? `${L} akshar se shuru hone wale naam ki rashi ka spasht sanket nahi hai. Janma rashi janein aur aaj ka rashifal dekhein.`
      : `${L} naam walon ki mukhya rashi ${romanSigns} hai, naam ki dhwani ke hisab se dusri rashi bhi ho sakti hai. Swabhav, prem, career aur aaj ka rashifal dekho.`;    const rows = [...new Set(entries.map((entry) => `<p><b>${esc(entry.sound)}${duplicateHindiSounds[entry.nakshatra]?.[entry.sound] ? ` (${duplicateHindiSounds[entry.nakshatra][entry.sound]})` : ''}</b> — ${entry.nakshatra} नक्षत्र, ${RASHI_HI[entry.sign]} राशि</p>`))].join('');
    const links = (unknown ? RASHI.map((_, i) => i) : signs)
      .map((sign) => `<p><a href="/aaj-ka-rashifal/${RASHI[sign].toLowerCase()}">${RASHI_HI[sign]} राशि का आज का राशिफल →</a></p>`).join('');
    const interpretation = L === 'F' ? '<p>यहाँ F को Pha (फा) की ध्वनि माना गया है।</p>'
      : L === 'I' ? '<p>यहाँ I को Ee (ई) की ध्वनि माना गया है।</p>' : '';
    const answer = unknown
      ? 'इस अक्षर का स्पष्ट नाम-अक्षर संकेत उपलब्ध नहीं है, इसलिए पक्की राशि नहीं बताई जा सकती।'
      : `${L} नाम वालों की राशि ${signNames} होती है। नाम की ध्वनि के हिसाब से दूसरी राशि भी हो सकती है, नीचे सूची में देखें।`;
    const traits = [...new Set(entries.map((entry) => NAKSHATRA[entry.index][5]))].slice(0, 3);
    const dailyAnswer = unknown
      ? `आज चंद्रमा ${todayNak[2]} नक्षत्र में हैं। इस अक्षर से राशि तय नहीं होती; अपनी जन्म राशि का आज का राशिफल देखें।`
      : `आज चंद्रमा ${todayNak[2]} नक्षत्र में हैं। ` + signs.map((sign) => {
          const tara = rashiTaraIndex(todayIdx, sign);
          return `${RASHI_HI[sign]}: ${TARA_NAMES[tara]} Tara — ${TARA_LINES[tara]}`;
        }).join(' ');
    const faqEntries: [string, string][] = [
      [`${L} नाम की राशि कौन सी है?`, `${answer} असली जन्म राशि जन्म के समय चंद्रमा की स्थिति से तय होती है।`],
      [`${L} नाम वालों का स्वभाव कैसा होता है?`, unknown
        ? 'इस अक्षर का स्पष्ट पारंपरिक राशि संकेत उपलब्ध नहीं है। केवल नाम से किसी का स्वभाव तय नहीं होता।'
        : `संबंधित नक्षत्रों के पारंपरिक वर्णन में ${traits.join('; ')}। केवल नाम से किसी का स्वभाव तय नहीं होता।`],
      [`${L} नाम वालों के लिए आज का दिन कैसा है?`, dailyAnswer],
    ];
    const faq = faqEntries.map(([question, text]) => `<h3>${esc(question)}</h3><p>${esc(text)}</p>`).join('');
    const faqSchema = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqEntries.map(([question, text]) => ({
        '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text },
      })),
    }).replace(/</g, '\\u003c');
    const intro = `<p>${answer} असली जन्म राशि जन्म के समय चंद्रमा की स्थिति से तय होती है।</p><div class="card"><h2>अक्षर, नक्षत्र और राशि</h2>${rows || '<p>इस अक्षर के लिए स्पष्ट नाम-अक्षर संकेत उपलब्ध नहीं है।</p>'}${interpretation}</div>${whatsappFollow}<div class="card"><h2>आज का राशिफल</h2><p>${unknown ? 'अपनी जन्म राशि चुनें।' : 'ऊपर अपनी नाम-ध्वनि का संकेत देखकर राशि चुनें।'}</p>${links}</div><p>नीचे स्वभाव और आज के दिन का पुराना विवरण ${n[2]} नक्षत्र पर आधारित है; यह नाम की हर ध्वनि पर लागू नहीं होता और जन्म राशि का प्रमाण नहीं है।</p>`;
    return page(title, description,
path, `<h1>${L} नाम वालों की कौन सी राशि होती है?</h1>${/^(a|b|c|d|e|f|g|h|i|j|k|l|m|n|o|p|r|s|t|u|v|y)$/.test(path.split('/')[2] || '') ? `<img src="/og/${path.split('/')[2]}.png" alt="${L} नाम वालों की कौन सी राशि होती है" width="1200" height="630" style="width:min(52%,220px);height:auto;display:block;margin:6px auto;border-radius:10px">` : ''}${intro}<div class="card"><h2>स्वभाव</h2><p>${n[5]}।</p></div><div class="card"><h2>प्रेम और रिश्ते</h2><p>${n[7]}।</p></div><div class="card"><h2>करियर और पैसा</h2><p>${n[6]}।</p></div><div class="card"><h2>आज का दिन ${L} नाम वालों के लिए</h2><p><b>${TARA_NAMES[t]} Tara:</b> ${TARA_LINES[t]}</p><p>आज चंद्रमा ${todayNak[2]} नक्षत्र में हैं।</p></div><div class="card"><h2>आसान उपाय</h2><p>${n[8]}।</p></div><p>अपना असली जन्म नक्षत्र जानना है? <a href="/janma-nakshatra">जन्म तिथि डालकर मुफ्त में पता करें →</a></p><h2>दूसरे अक्षर वाले लोग</h2><div class="grid">${others}</div><section class="card"><h2>अक्सर पूछे जाने वाले सवाल</h2>${faq}</section><script type="application/ld+json">${faqSchema}</script>`, true, `${L} नाम वालों की कौन सी राशि होती है?`);  }
    if (path === '/kal-ka-rashifal') {
    const grid = RASHI.map((r, i) => `<a href="/kal-ka-rashifal/${r.toLowerCase()}"><b>${RASHI_HI[i]} राशि</b><br><span class="small">${r} kal ka rashifal</span></a>`).join('');
    return page('कल का राशिफल - सभी 12 राशियों का कल का हाल | NakshatraLive',
      'Kal ka rashifal sabhi 12 rashiyon ke liye, kal ke chandrama ki tara ke hisaab se. Mesh se Meen tak kal ka din aasan bhasha me.',
      path, `<h1>कल का राशिफल</h1><p>कल का दिन कैसा रहेगा, अपनी राशि चुनकर जानो। हिसाब कल के चंद्रमा की तारा से निकाला गया है।</p><div class="grid">${grid}</div><p>आज का हाल देखना है? <a href="/aaj-ka-rashifal">आज का राशिफल →</a></p>`);
  }

  const km = path.match(/^\/kal-ka-rashifal\/([a-z]+)$/);
  if (km) {
    const i = RASHI.findIndex((r) => r.toLowerCase() === km[1]);
    if (i < 0) return null;
    const kal = new Date(now.getTime() + 86400000);
    const kalIdx = nakIndex(kal);
    const kalNak = NAKSHATRA[kalIdx];
    const moonSign = Math.floor(moonSidereal(kal) / 30) % 12;
    const ANK = [9,6,5,2,1,5,6,9,3,8,8,3];
    const RANG = ['लाल','सफेद','हरा','सफेद','सुनहरा','हरा','गुलाबी','लाल','पीला','नीला','नीला','पीला'];
    const TS = [55,82,48,78,45,85,42,88,80];
    const BS = [70,65,75,60,85,55,68,45,90,80,88,50];
    const start = Math.floor(i * 30 / (360 / 27));
    const count = ((kalIdx - start + 27) % 27) + 1;
    const t = (count - 1) % 9;
    const bhav = ((moonSign - i + 12) % 12) + 1;
    const base = (TS[t] + BS[bhav - 1]) / 2;
    const paisa = Math.max(35, Math.min(95, Math.round(base + ((kalIdx + i) % 5) - 2)));
    const prem = Math.max(35, Math.min(95, Math.round(base + ((kalIdx + i * 2) % 7) - 3)));
    const kaam = Math.max(35, Math.min(95, Math.round(base + ((kalIdx + i * 3) % 5) - 2)));
    const others = RASHI.map((r, j) => j === i ? '' : `<a href="/kal-ka-rashifal/${r.toLowerCase()}"><b>${RASHI_HI[j]} राशि</b></a>`).join('');
    return page(`${RASHI_HI[i]} राशि कल का राशिफल - पैसा, प्रेम और काम | NakshatraLive`,
      `${RASHI[i]} rashi kal ka rashifal. Kal chandrama ${kalNak[2]} nakshatra me honge. Paisa, prem aur kaam ka haal aasan bhasha me.`,
      path, `<h1>${RASHI_HI[i]} राशि कल का राशिफल</h1><p>कल चंद्रमा <b>${kalNak[2]} नक्षत्र</b> में होंगे और चंद्र गोचर आपकी राशि से <b>${bhav}वें भाव</b> में रहेगा।</p><div class="card"><p><b>${TARA_NAMES[t]} Tara:</b> ${TARA_LINES[t]}</p><div class="pts"><p>💰 पैसा <b>${paisa}%</b> <span class="meter"><i style="width:${paisa}%"></i></span></p><p>❤ प्रेम <b>${prem}%</b> <span class="meter"><i style="width:${prem}%"></i></span></p><p>💼 काम <b>${kaam}%</b> <span class="meter"><i style="width:${kaam}%"></i></span></p><p>🍀 <b>शुभ अंक:</b> ${ANK[i]} • <b>शुभ रंग:</b> ${RANG[i]}</p></div></div><p>आज का हाल: <a href="/aaj-ka-rashifal/${RASHI[i].toLowerCase()}">${RASHI_HI[i]} राशि आज का राशिफल →</a></p><h2>दूसरी राशियों का कल का राशिफल</h2><div class="grid">${others}</div>`);
  }
  if (path === '/saptahik-rashifal') {
    const grid = RASHI.map((r, i) => `<a href="/saptahik-rashifal/${r.toLowerCase()}"><b>${RASHI_HI[i]} राशि</b><br><span class="small">${r} saptahik rashifal</span></a>`).join('');
    return page('साप्ताहिक राशिफल - इस हफ्ते सभी 12 राशियों का हाल | NakshatraLive',
      'Saptahik rashifal is hafte ke liye sabhi 12 rashiyon ka. Mesh se Meen tak paisa, prem aur kaam ka haal aasan bhasha me.',
      path, `<h1>साप्ताहिक राशिफल</h1><p>आने वाले 7 दिन कैसे रहेंगे, अपनी राशि चुनकर जानो। हिसाब हर दिन के चंद्रमा की तारा से निकाला गया है।</p><div class="grid">${grid}</div><p>आज का हाल: <a href="/aaj-ka-rashifal">आज का राशिफल →</a> · कल का हाल: <a href="/kal-ka-rashifal">कल का राशिफल →</a></p>`);
  }

  const sm = path.match(/^\/saptahik-rashifal\/([a-z]+)$/);
  if (sm) {
    const i = RASHI.findIndex((r) => r.toLowerCase() === sm[1]);
    if (i < 0) return null;
    const TS = [55,82,48,78,45,85,42,88,80];
    const BS = [70,65,75,60,85,55,68,45,90,80,88,50];
    const DIN = ['रविवार','सोमवार','मंगलवार','बुधवार','गुरुवार','शुक्रवार','शनिवार'];
    const start = Math.floor(i * 30 / (360 / 27));
    let total = 0;
    let bestDay = '';
    let bestScore = 0;
    const rows = [0,1,2,3,4,5,6].map((d) => {
      const date = new Date(now.getTime() + d * 86400000);
      const idx = nakIndex(date);
      const sign = Math.floor(moonSidereal(date) / 30) % 12;
      const t = (((idx - start + 27) % 27)) % 9;
      const bhav = ((sign - i + 12) % 12) + 1;
      const score = Math.max(35, Math.min(95, Math.round((TS[t] + BS[bhav - 1]) / 2)));
      total += score;
      const din = DIN[new Date(date.getTime() + 19800000).getUTCDay()];
      if (score > bestScore) { bestScore = score; bestDay = din; }
      return `<p><b>${d === 0 ? 'आज' : d === 1 ? 'कल' : din}:</b> ${TARA_NAMES[t]} Tara · <b>${score}%</b> <span class="meter"><i style="width:${score}%"></i></span></p>`;
    }).join('');
    const avg = Math.round(total / 7);
    const others = RASHI.map((r, j) => j === i ? '' : `<a href="/saptahik-rashifal/${r.toLowerCase()}"><b>${RASHI_HI[j]} राशि</b></a>`).join('');
    return page(`${RASHI_HI[i]} राशि साप्ताहिक राशिफल - इस हफ्ते का हाल | NakshatraLive`,
      `${RASHI[i]} rashi saptahik rashifal. Is hafte ke 7 din ka haal, sabse achha din aur paisa prem kaam aasan bhasha me.`,
      path, `<h1>${RASHI_HI[i]} राशि साप्ताहिक राशिफल</h1><p>आने वाले 7 दिन का औसत <b>${avg}%</b> रहेगा। सबसे अच्छा दिन <b>${bestDay}</b> रहेगा।</p><div class="card"><h2>दिन के हिसाब से हाल</h2>${rows}</div><p>रोज का हाल: <a href="/aaj-ka-rashifal/${RASHI[i].toLowerCase()}">आज का राशिफल →</a> · <a href="/kal-ka-rashifal/${RASHI[i].toLowerCase()}">कल का राशिफल →</a></p><h2>दूसरी राशियों का साप्ताहिक राशिफल</h2><div class="grid">${others}</div>`);
  }
  if (path === '/2027-rashifal') {
    const grid = RASHI.map((r, i) => `<a href="/2027-rashifal/${r.toLowerCase()}"><b>${RASHI_HI[i]} राशि 2027</b><br><span class="small">${r} rashi 2027 rashifal</span></a>`).join('');
    return page('2027 राशिफल - सभी 12 राशियों का साल 2027 कैसा रहेगा | NakshatraLive',
      '2027 rashifal sabhi 12 rashiyon ke liye. Mesh se Meen tak saal 2027 me paisa, prem aur kaam ka haal aasan bhasha me.',
      path, `<h1>2027 राशिफल</h1><p>साल 2027 आपके लिए कैसा रहेगा, अपनी राशि चुनकर जानो। हिसाब 2027 के हर महीने के चंद्रमा की तारा से निकाला गया है।</p><div class="grid">${grid}</div><p>रोज का हाल: <a href="/aaj-ka-rashifal">आज का राशिफल →</a></p>`);
  }

  const vm = path.match(/^\/2027-rashifal\/([a-z]+)$/);
  if (vm) {
    const i = RASHI.findIndex((r) => r.toLowerCase() === vm[1]);
    if (i < 0) return null;
    const TS = [55,82,48,78,45,85,42,88,80];
    const BS = [70,65,75,60,85,55,68,45,90,80,88,50];
    const MAH = ['जनवरी','फरवरी','मार्च','अप्रैल','मई','जून','जुलाई','अगस्त','सितंबर','अक्टूबर','नवंबर','दिसंबर'];
    const start = Math.floor(i * 30 / (360 / 27));
    let total = 0;
    let bestMah = '';
    let bestScore = 0;
    const rows = MAH.map((mah, m) => {
      const date = new Date(Date.UTC(2027, m, 15, 6, 0, 0));
      const idx = nakIndex(date);
      const sign = Math.floor(moonSidereal(date) / 30) % 12;
      const t = (((idx - start + 27) % 27)) % 9;
      const bhav = ((sign - i + 12) % 12) + 1;
      const score = Math.max(35, Math.min(95, Math.round((TS[t] + BS[bhav - 1]) / 2)));
      total += score;
      if (score > bestScore) { bestScore = score; bestMah = mah; }
      return `<p><b>${mah} 2027:</b> ${TARA_NAMES[t]} Tara · <b>${score}%</b> <span class="meter"><i style="width:${score}%"></i></span></p>`;
    }).join('');
    const avg = Math.round(total / 12);
    const others = RASHI.map((r, j) => j === i ? '' : `<a href="/2027-rashifal/${r.toLowerCase()}"><b>${RASHI_HI[j]} राशि 2027</b></a>`).join('');
    return page(`${RASHI_HI[i]} राशि 2027 राशिफल - साल 2027 कैसा रहेगा | NakshatraLive`,
      `${RASHI[i]} rashi 2027 rashifal. Saal 2027 ke 12 mahine ka haal, sabse achha mahina, paisa prem aur kaam aasan bhasha me.`,
      path, `<h1>${RASHI_HI[i]} राशि 2027 राशिफल</h1><p>साल 2027 का औसत <b>${avg}%</b> रहेगा। सबसे अच्छा महीना <b>${bestMah}</b> रहेगा।</p><div class="card"><h2>महीने के हिसाब से हाल</h2>${rows}</div><p>रोज का हाल: <a href="/aaj-ka-rashifal/${RASHI[i].toLowerCase()}">आज का राशिफल →</a> · <a href="/saptahik-rashifal/${RASHI[i].toLowerCase()}">साप्ताहिक राशिफल →</a></p><h2>दूसरी राशियों का 2027 राशिफल</h2><div class="grid">${others}</div>`);
  }
  if (path === '/masik-rashifal') {
    const grid = RASHI.map((r, i) => `<a href="/masik-rashifal/${r.toLowerCase()}"><b>${RASHI_HI[i]} राशि</b><br><span class="small">${r} masik rashifal</span></a>`).join('');
    return page('मासिक राशिफल - इस महीने सभी 12 राशियों का हाल | NakshatraLive',
      'Masik rashifal is mahine ke liye sabhi 12 rashiyon ka. Mesh se Meen tak paisa, prem aur kaam ka haal aasan bhasha me.',
      path, `<h1>मासिक राशिफल</h1><p>Ye mahina kaisa rahega, apni rashi chunnkar jaano. Hisaab is mahine ke chandrama ki tara se nikala gaya hai.</p><div class="grid">${grid}</div><p>Roz ka haal: <a href="/aaj-ka-rashifal">आज का राशिफल →</a> · <a href="/2027-rashifal">2027 राशिफल →</a></p>`);
  }

  const mm = path.match(/^\/masik-rashifal\/([a-z]+)$/);
  if (mm) {
    const i = RASHI.findIndex((r) => r.toLowerCase() === mm[1]);
    if (i < 0) return null;
    const TS = [55,82,48,78,45,85,42,88,80];
    const BS = [70,65,75,60,85,55,68,45,90,80,88,50];
    const MAH = ['जनवरी','फरवरी','मार्च','अप्रैल','मई','जून','जुलाई','अगस्त','सितंबर','अक्टूबर','नवंबर','दिसंबर'];
    const ist = new Date(now.getTime() + 19800000);
    const mah = MAH[ist.getUTCMonth()];
    const saal = ist.getUTCFullYear();
    const start = Math.floor(i * 30 / (360 / 27));
    let total = 0;
    let bestScore = 0;
    let bestDin = 1;
    const rows = [1,5,9,13,17,21,25].map((din) => {
      const date = new Date(Date.UTC(saal, ist.getUTCMonth(), din, 6, 0, 0));
      const idx = nakIndex(date);
      const sign = Math.floor(moonSidereal(date) / 30) % 12;
      const t = (((idx - start + 27) % 27)) % 9;
      const bhav = ((sign - i + 12) % 12) + 1;
      const score = Math.max(35, Math.min(95, Math.round((TS[t] + BS[bhav - 1]) / 2)));
      total += score;
      if (score > bestScore) { bestScore = score; bestDin = din; }
      return `<p><b>${din} ${mah} ke aas paas:</b> ${TARA_NAMES[t]} Tara · <b>${score}%</b> <span class="meter"><i style="width:${score}%"></i></span></p>`;
    }).join('');
    const avg = Math.round(total / 7);
    const others = RASHI.map((r, j) => j === i ? '' : `<a href="/masik-rashifal/${r.toLowerCase()}"><b>${RASHI_HI[j]} राशि</b></a>`).join('');
    return page(`${RASHI_HI[i]} राशि मासिक राशिफल - ${mah} ${saal} कैसा रहेगा | NakshatraLive`,
      `${RASHI[i]} rashi masik rashifal ${mah} ${saal}. Is mahine ka haal, sabse achha samay, paisa prem aur kaam aasan bhasha me.`,
      path, `<h1>${RASHI_HI[i]} राशि मासिक राशिफल</h1><p>${mah} ${saal} ka ausat <b>${avg}%</b> rahega. Sabse achha samay <b>${bestDin} ${mah} ke aas paas</b> rahega.</p><div class="card"><h2>Mahine ke hisaab se haal</h2>${rows}</div><p>Roz ka haal: <a href="/aaj-ka-rashifal/${RASHI[i].toLowerCase()}">आज का राशिफल →</a> · <a href="/saptahik-rashifal/${RASHI[i].toLowerCase()}">साप्ताहिक राशिफल →</a></p><h2>Dusri rashiyon ka masik rashifal</h2><div class="grid">${others}</div>`);
  }

  if (path === '/sitemap.xml') {
        const urls = ['/', '/en', '/en/daily-horoscope', '/aaj-ka-rashifal', '/kal-ka-rashifal','/saptahik-rashifal','/2027-rashifal','/masik-rashifal', '/27-nakshatra', '/janma-nakshatra', '/nakshatra-vaani', '/panchang', '/about', '/privacy-policy', '/naam-akshar',
            ...Object.keys(letterPages).map((l) => `/${l}-naam-walo-ki-rashi`),
                      ...RASHI.map((r) => '/masik-rashifal/' + r.toLowerCase()),
            ...RASHI.map((r) => '/aaj-ka-rashifal/' + r.toLowerCase()),
            ...RASHI.map((r) => '/kal-ka-rashifal/' + r.toLowerCase()),
                 ...RASHI.map((r) => '/saptahik-rashifal/' + r.toLowerCase()),
                                  ...RASHI.map((r) => '/2027-rashifal/' + r.toLowerCase()),
            ...'abcdefghijklmnopqrstuvwxyz'.split('').map((l) => '/naam-akshar/' + l),
            ...SYLLABLES.map((syllable) => '/naam-akshar/' + syllable),
     ...NAKSHATRA.map((n) => '/27-nakshatra/' + n[0])];
    const lastmod = istSeoDate(now).iso;
    const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
      + urls.map((u) => `<url><loc>${SITE}${u}</loc><lastmod>${lastmod}</lastmod></url>`).join('\n') + '\n</urlset>';
    return new Response(xml, { headers: { 'Content-Type': 'application/xml', 'Cache-Control': 'no-store' } });
  }

  if (path === '/robots.txt') {
    return new Response(`User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`, { headers: { 'Content-Type': 'text/plain' } });
  }

  return null;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
function pickLangText(value: any, language: string): string {
  if (!value || typeof value !== 'object') return '';
  if (language === 'Hindi') return value.Hindi || '';
  if (language === 'Hinglish') return value.Hinglish || '';
  return value.English || '';
}

export default {
  async fetch(request: Request, env: any) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const pub = path === '/' && url.searchParams.get('app') === '1' ? null : publicPage(path);
    if (pub) return pub;
    if (/^\/(?:en|naam-akshar|aaj-ka-rashifal|kal-ka-rashifal|saptahik-rashifal|masik-rashifal|2027-rashifal|27-nakshatra|panchang|janma-nakshatra)(?:\/|$)/.test(path)) {
      return new Response('Not Found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=UTF-8' } });
    }

    if (path === '/api/entitlements/start-checkout' && request.method === 'POST') {
      const caller = await verifyFirebaseIdToken(request, env);
      if (!caller) return json({ ok: false, errorCode: 'AUTH_REQUIRED' }, 401);
      const secret = String(env.ENTITLEMENT_HMAC_SECRET || '').trim();
      if (!secret) return json({ ok: false, errorCode: 'ENTITLEMENT_SECRET_MISSING' }, 503);

      const body: any = await request.json().catch(() => null);
      const planId = String(body?.planId || '');
      const plan = PLANS[planId];
      if (!plan) return json({ ok: false, errorCode: 'INVALID_PLAN' }, 400);

      const txnid = `NL${Date.now().toString(36).toUpperCase()}${crypto.randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase()}`;
      const stateExpiresAt = Date.now() + 30 * 60 * 1000;
      const orderToken = await createCheckoutToken(secret, {
        uid: caller.uid,
        planId,
        txnid,
        amountInr: plan.amount,
        expiresAt: stateExpiresAt,
      });

      return json({
        ok: true,
        uid: caller.uid,
        planId,
        txnid,
        orderToken,
        amountInr: plan.amount,
        stateExpiresAt,
      });
    }

    if (path === '/api/entitlements/verify' && request.method === 'POST') {
      const caller = await verifyFirebaseIdToken(request, env);
      if (!caller) return json({ ok: false, errorCode: 'AUTH_REQUIRED' }, 401);
      const secret = String(env.ENTITLEMENT_HMAC_SECRET || '').trim();
      if (!secret) return json({ ok: false, errorCode: 'ENTITLEMENT_SECRET_MISSING' }, 503);

      const body: any = await request.json().catch(() => null);
      const entitlement = body?.entitlement;
      const signature = String(body?.signature || '');
      if (!entitlement || typeof entitlement !== 'object') {
        return json({ ok: false, errorCode: 'ENTITLEMENT_INVALID' }, 401);
      }

      const verified = await verifySignedEntitlement(secret, caller.uid, entitlement, signature);
      return verified.ok
        ? json({ ok: true, entitlement: verified.entitlement, signature })
        : json({ ok: false, errorCode: verified.errorCode }, verified.status);
    }

    if (path === '/api/entitlements/callback' && request.method === 'POST') {
      const body: any = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') {
        return json({ ok: false, errorCode: 'PAYU_CALLBACK_INVALID' }, 400);
      }
      const verified = await verifyPayuCallback(env, body);
      return verified.ok
        ? json(verified)
        : json(verified, verified.errorCode.includes('MISSING') ? 503 : 402);
    }

    if (path === '/api/entitlements/legacy-migrate' && request.method === 'POST') {
      const caller = await verifyFirebaseIdToken(request, env);
      if (!caller) return json({ ok: false, errorCode: 'AUTH_REQUIRED' }, 401);
      const secret = String(env.ENTITLEMENT_HMAC_SECRET || '').trim();
      if (!secret) return json({ ok: false, errorCode: 'ENTITLEMENT_SECRET_MISSING' }, 503);

      const clientId = String(env.PAYU_CLIENT_ID || '').trim();
      const clientSecret = String(env.PAYU_CLIENT_SECRET || '').trim();
      if (!clientId || !clientSecret) {
        return json({ ok: false, errorCode: 'HISTORICAL_VERIFICATION_NOT_CONFIGURED' }, 503);
      }

      const body: any = await request.json().catch(() => null);
      const txnid = String(body?.txnid || '').trim();
      if (!txnid) return json({ ok: false, errorCode: 'TXNID_REQUIRED' }, 400);

      const historical = await verifyHistoricalPayuTransaction(env, txnid);
      if (!historical.ok) {
        return json({ ok: false, errorCode: historical.errorCode }, 402);
      }
      if (historical.amount !== 29) {
        return json({ ok: false, errorCode: 'LEGACY_AMOUNT_MISMATCH' }, 402);
      }

      const issuedAt = new Date(historical.purchasedAtMs).toISOString();
      const expiresAt = new Date(historical.purchasedAtMs + 30 * 86400000).toISOString();
      const signature = await signEntitlement(
        secret,
        caller.uid,
        'monthly',
        txnid,
        29,
        expiresAt,
        issuedAt
      );
      return json({
        ok: true,
        entitlement: {
          uid: caller.uid,
          planId: 'monthly',
          txnid,
          amountInr: 29,
          expiresAt,
          issuedAt,
        },
        signature,
      });
    }

    if (path === '/api/pdf/generate' && request.method === 'POST') {
      const caller = await verifyFirebaseIdToken(request, env);
      if (!caller) return json({ ok: false, errorCode: 'AUTH_REQUIRED' }, 401);
      const secret = String(env.ENTITLEMENT_HMAC_SECRET || '').trim();
      if (!secret) return json({ ok: false, errorCode: 'ENTITLEMENT_SECRET_MISSING' }, 503);
      const body: any = await request.json().catch(() => null);
      const entitlement = body?.entitlement;
      const signature = String(body?.signature || '');
      const result = await verifySignedEntitlement(secret, caller.uid, entitlement, signature);
      if (!result.ok) return json({ ok: false, errorCode: result.errorCode }, result.status);

      const planId = result.entitlement.planId;
      const reportType = String(body?.reportType || 'kundli');
      if (!['kundli', '30day', '365day', 'yearly'].includes(reportType)) {
        return json({ ok: false, errorCode: 'INVALID_REPORT_TYPE' }, 400);
      }
      if (planId === 'monthly' && (reportType === '365day' || reportType === 'yearly')) {
        return json({ ok: false, errorCode: 'UPGRADE_REQUIRED' }, 402);
      }
      const name = String(body?.name || '').replace(/[^\x20-\x7E]/g, '').slice(0, 80) || 'Seeker';
      const dob = String(body?.dob || '').replace(/[^\x20-\x7E]/g, '').slice(0, 20);
      const birthTime = String(body?.birthTime || '').replace(/[^\x20-\x7E]/g, '').slice(0, 20);
      const birthPlace = String(body?.birthPlace || '').replace(/[^\x20-\x7E]/g, '').slice(0, 120);
      if (name.toLowerCase() === 'seeker' || !dob || !birthTime || !birthPlace) {
        return json({ ok: false, errorCode: 'PROFILE_REQUIRED' }, 400);
      }
      let pdf: Uint8Array;
      try {
        pdf = generateSimplePdf('NakshatraLive ' + reportType + ' Report - ' + name, buildPdfReportLines(name, dob, birthTime, birthPlace, planId, reportType, result.entitlement.txnid));
      } catch (error) {
        console.error('PDF generation failed', error);
        return json({ ok: false, errorCode: 'PDF_GENERATION_FAILED', message: 'PDF taiyar nahi ho payi. Kripya dobara koshish karein.' }, 500);
      }
      const pdfBody = new ArrayBuffer(pdf.byteLength);
      new Uint8Array(pdfBody).set(pdf);
      return new Response(pdfBody, {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="NakshatraLive-${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${reportType}.pdf"`,
        },
      });
    }

    if (path === '/pay' || path === '/payu/callback') {
      const PLANS: Record<string, number> = { monthly: 29, yearly: 99, lifetime: 299 };
      const sha512 = async (s: string) => {
        const buf = await crypto.subtle.digest('SHA-512', new TextEncoder().encode(s));
        return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
      };
      const page = (title: string, body: string) => new Response(
        `<!doctype html><html lang="hi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head><body style="background:#0b1026;color:#f5d67b;font-family:sans-serif;text-align:center;padding:40px 16px">${body}</body></html>`,
        { headers: { 'Content-Type': 'text/html; charset=utf-8' } });

      if (path === '/pay') {
        const plan = url.searchParams.get('plan') || '';
        const amount = PLANS[plan];
        if (!amount) return page('Galat plan', '<h2>Galat plan hai</h2><p><a style="color:#00e5ff" href="/">Wapas jao</a></p>');
        const uid = url.searchParams.get('uid') || '';
        const txnid = url.searchParams.get('txnid') || '';
        const orderToken = url.searchParams.get('orderToken') || '';
        if (!uid || !txnid || !orderToken) {
          return page('Secure checkout required', '<h2>App se secure checkout shuru karein</h2>');
        }
        const key = String(env.PAYU_KEY || env.PAYU_MERCHANT_KEY || '').trim();
        const salt = String(env.PAYU_SALT || env.PAYU_MERCHANT_SALT || '').trim();
        if (!key || !salt) return page('Payment band hai', '<h2>Payment abhi band hai</h2>');
        const amt = amount.toFixed(2);
        const productinfo = 'NakshatraLive ' + plan;
        const firstname = 'Guest';
        const email = 'guest@nakshatralive.com';
        const hash = await sha512(`${key}|${txnid}|${amt}|${productinfo}|${firstname}|${email}|${plan}|${uid}|${orderToken}||||||||${salt}`);
        const f = (n: string, v: string) => `<input type="hidden" name="${n}" value="${v}">`;
        return page('PayU par ja rahe hain',
          `<h2>₹${amount} ka payment</h2><p>PayU khul raha hai, ruko...</p>
           <form id="p" method="post" action="https://secure.payu.in/_payment">
           ${f('key', key)}${f('txnid', txnid)}${f('amount', amt)}${f('productinfo', productinfo)}
           ${f('firstname', firstname)}${f('email', email)}${f('phone', '9999999999')}${f('udf1', plan)}${f('udf2', uid)}${f('udf3', orderToken)}
           ${f('surl', 'https://nakshatralive.com/payu/callback')}${f('furl', 'https://nakshatralive.com/payu/callback')}
           ${f('hash', hash)}</form><script>document.getElementById('p').submit()</script>`);
      }

      const form = await request.formData().catch(() => null);
      const g = (n: string) => String(form?.get(n) || '');
      const plan = g('udf1');
      const callback = await verifyPayuCallback(env, {
        plan,
        uid: g('udf2'),
        orderToken: g('udf3'),
        txnid: g('txnid'),
        amount: g('amount'),
        status: g('status'),
        hash: g('hash'),
        key: g('key'),
        email: g('email'),
        firstname: g('firstname'),
        productinfo: g('productinfo'),
      });
      if (!callback.ok) return page('Payment nahi hua',
        '<h2>Payment nahi hua</h2><p>Paisa kata ho to bank se wapas aa jayega.</p><p><a style="color:#00e5ff" href="/">Wapas jao</a></p>');
      const returnUrl = new URL(request.url);
      returnUrl.pathname = '/';
      returnUrl.search = new URLSearchParams({
        app: '1',
        legacy_payu_status: 'success',
        entitlement: base64UrlEncode(new TextEncoder().encode(JSON.stringify(callback.entitlement))),
        signature: callback.signature,
      }).toString();
      return Response.redirect(returnUrl.toString(), 303);
    }
    if (url.pathname !== '/.netlify/functions/saathi-chat') {
      return env.ASSETS.fetch(request);
    }
    if (request.method !== 'POST') return json({ error: BUSY }, 405);
    const apiKey = (env.GEMINI_API_KEY || '').trim();
    if (!apiKey) return json({ error: BUSY }, 503);

    let parsed: any;
    try { parsed = await request.json(); } catch { return json({ error: BUSY }, 400); }
    const question = typeof parsed.question === 'string' ? parsed.question.trim().slice(0, 500) : '';
    if (!question) return json({ error: BUSY }, 400);

    const persona = PERSONAS[parsed.guru?.id] || PERSONAS.sanjay;
    const language = typeof parsed.language === 'string' ? parsed.language : '';
    const langRule = /[\u0900-\u097F]/.test(question) || language === 'Hindi'
      ? 'Jawab sirf Devanagari Hindi me do. Roman ya English shabd bilkul nahi. Nakshatra aur Rashi ke naam bhi Devanagari me likho.'
      : language === 'English' ? 'Reply only in simple English.'
      : 'Jawab user ki hi bhasha me do, simple shabdon me.';

    const ctx = parsed.context || {};
    const lines: string[] = [];
    const add = (label: string, value: any) => {
      if (value !== undefined && value !== null && value !== '') lines.push(`${label}: ${value}`);
    };
    add('User ka naam', ctx.userName); add('Janm tithi', ctx.dob);
    add('Janm samay', ctx.birthTime); add('Janm sthan', ctx.birthPlace);
    add('Janma Nakshatra', ctx.nakshatra); add('Nakshatra number', ctx.nakshatraNumber);
    add('Pada', ctx.pada); add('Moon Rashi', ctx.rashi);
    add('Naam akshar', ctx.naamAkshar); add('Janma grah', ctx.janmaPlanet);
    add('Gana', ctx.janmaGana); add('Tatva', ctx.janmaElement);
    add('Lagna Rashi', ctx.lagnaRashi); add('Lagna Nakshatra', ctx.lagnaNakshatra);
    add('Surya Rashi', ctx.sunRashi); add('Shukra Rashi', ctx.venusRashi);
    add('Shukra Nakshatra', ctx.venusNakshatra); add('Lagna se Shukra ka bhav', ctx.venusHouseFromLagna);
    add('Chauthe bhav ki Rashi', ctx.fourthHouseRashi); add('Chauthe bhav ka swami', ctx.fourthHouseLord);
    add('Saatve bhav ki Rashi', ctx.seventhHouseRashi); add('Saatve bhav ka swami', ctx.seventhHouseLord);
    add('Abhi Chandra ka Nakshatra', ctx.liveMoonNakshatra); add('Abhi Chandra ka Pada', ctx.liveMoonPada);
    add('Aaj ki tareekh (IST)', ctx.todayIstDate); add('Aaj ki Tara', ctx.tara);
    add('Tara number', ctx.taraNumber); add('Aaj ki Gold Energy %', ctx.goldEnergyPct);
    add('Aaj ka matlab', pickLangText(ctx.todayMeaning, language));
    add('Aaj kya karein', pickLangText(ctx.todayDo, language));
    add('Aaj kya na karein', pickLangText(ctx.todayAvoid, language));
    add('Prem Yog %', ctx.premYogPct); add('Property Yog %', ctx.propertyYogPct);
    add('Paisa signal %', ctx.signalMoneyPct); add('Career signal %', ctx.signalCareerPct);
    add('Sehat signal %', ctx.signalHealthPct);
    add('Paisa salah', pickLangText(ctx.signalMoneyAdvice, language));
    add('Career salah', pickLangText(ctx.signalCareerAdvice, language));
    add('Sehat salah', pickLangText(ctx.signalHealthAdvice, language));

    const hasRealData = Boolean(ctx.nakshatra && ctx.rashi);
    const contextBlock = lines.length
      ? `User ki REAL kundli jaankari (jawab sirf isi par based ho):\n${lines.join('\n')}`
      : 'User ki kundli jaankari abhi nahi mili hai.';

    const systemPrompt =
      `Tum ${persona.name} ho, umar ${persona.age} saal. ${persona.prompt} ` +
      'Tum NakshatraLive par user se seedha baat kar rahe ho, jaise asli guru baat karta hai. ' +
      'Kabhi mat bolo ki tum AI ho, model ho ya program ho. Dusre guruon ka naam kabhi mat lo. ' +
      'LANGUAGE RULE SABSE UPAR: ' + langRule + ' ' +
      'REAL DATA RULE: Jawab sirf neeche di gayi user ki real kundli jaankari se banao. Koi demo jawab ya banaya hua data bilkul mat bolo. ' +
      'Jo jaankari neeche nahi hai, use invent mat karo. Agar kundli jaankari hi nahi hai, to janm tithi, samay aur sthan poochho. ' +
      'Prem yog poochhe to Prem Yog % aur Shukra use karo. Property poochhe to Property Yog % aur chauthe bhav use karo. ' +
      'Aaj ka din poochhe to Tara, Gold Energy aur aaj ka matlab use karo. ' +
      'Jawab sirf 3-4 chhoti line, bilkul aasan shabd, Pada ya Tara number mat bolo. Ant me ek chhota upay, apne andaaz wala. ' +
      'Lamba lecture, darane wali baat, maut ya bimari ki bhavishyavani kabhi mat karo.';

    const history = Array.isArray(parsed.history)
      ? parsed.history.slice(-6).filter((t: any) => t && typeof t.text === 'string')
          .map((t: any) => ({ role: t.role === 'user' ? 'user' : 'model', parts: [{ text: t.text.slice(0, 1000) }] }))
      : [];
    while (history.length && history[0].role === 'model') history.shift();

    try {
      const resp = await fetch(`${GEMINI_API_URL}?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [...history, { role: 'user', parts: [{ text: `${contextBlock}\n\nReal kundli data mila hai: ${hasRealData ? 'haan' : 'nahi'}\n\nUser ka sawal: ${question}\n\n${langRule}` }] }],
          generationConfig: { temperature: persona.temperature, maxOutputTokens: 800 },
        }),
      });
      if (!resp.ok) return json({ error: BUSY }, 502);
      const data: any = await resp.json();
      const reply = data.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join(' ').trim() || '';
      if (!reply) return json({ error: BUSY }, 502);
      return json({ reply });
    } catch {
      return json({ error: BUSY }, 502);
    }
  },
};
