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
  );
  if (!lookup.ok) return null;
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
  const wrap = (v: string): string[] => {
    const out: string[] = [];
    let cur = '';
    for (const w of v.split(' ')) {
      if ((cur + ' ' + w).trim().length > 88) { out.push(cur.trim()); cur = w; }
      else cur += ' ' + w;
    }
    if (cur.trim()) out.push(cur.trim());
    return out.length ? out : [''];
  };
  const all: string[] = [];
  for (const l of lines) all.push(...wrap(l));
  const pages: string[][] = []; let curP: string[] = []; for (const l of all) { if ((l.startsWith(String.fromCharCode(61,61)) || l.startsWith("COVER::")) && curP.length) { pages.push(curP); curP = []; } curP.push(l); if (curP.length >= 38) { pages.push(curP); curP = []; } } if (curP.length) pages.push(curP);
  if (!pages.length) pages.push([]);
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  const add = (id: number, body: string) => { offsets[id] = encoder.encode(pdf).length; pdf += id + ' 0 obj\n' + body + '\nendobj\n'; };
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
  pages.forEach((pageLines, i) => {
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
    let y = 738; if (pageLines[0] && pageLines[0].startsWith("COVER::")) { const cp = pageLines[0].split("::"); const rn = +cp[2] || 1; stream += text(Math.max(52,(595-cp[1].length*11)/2),700,"F2",24,BRIGHT,cp[1].toUpperCase()); stream += text(215,665,"F2",14,BRIGHT,"AAPKA NAKSHATRA - AAPKA BHAGYA"); stream += GOLD+" RG\n2 w\n147 300 300 300 re\nS\n147 600 m\n447 300 l\nS\n447 600 m\n147 300 l\nS\n297 600 m\n447 450 l\n297 300 l\n147 450 l\nh\nS\n"; const pos=[[297,540],[220,575],[170,525],[170,375],[220,325],[297,360],[375,325],[425,375],[425,525],[375,575],[297,450],[297,450]]; for(let k=0;k<12;k++){const num=((rn-1+k)%12)+1; stream+=text(pos[k][0]-4,pos[k][1],"F2",14,BRIGHT,String(num));} stream += text(255,430,"F2",13,BRIGHT,"Chandra"); stream += text(Math.max(52,(595-(cp[3]+" - "+cp[4]).length*7)/2),255,"F2",15,BRIGHT,cp[3]+" Nakshatra - "+cp[4]+" Rashi"); pageLines.length=0; }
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
    add(5 + i * 2, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + (6 + i * 2) + ' 0 R >>');
    add(6 + i * 2, '<< /Length ' + encoder.encode(stream).length + ' >>\nstream\n' + stream + '\nendstream');
  });
  const total = 4 + pages.length * 2;
  const xref = encoder.encode(pdf).length;
  pdf += 'xref\n0 ' + (total + 1) + '\n0000000000 65535 f \n';
  for (let i = 1; i <= total; i++) pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  pdf += 'trailer\n<< /Size ' + (total + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF';
  return encoder.encode(pdf);
}

function buildPdfReportLines(name: string, dob: string, birthTime: string, birthPlace: string, planId: string, reportType: string, txnid: string): string[] {
  const L: string[] = [];
  const dm = dob.match(/(\d+)\/(\d+)\/(\d+)/);
  const tm = birthTime.match(/(\d+):(\d+)\s*(AM|PM)/i);
  let hh = tm ? (+tm[1]) % 12 : 12;
  if (tm && /pm/i.test(tm[3])) hh += 12;
  const birth = new Date(Date.UTC(dm ? +dm[3] : 1990, dm ? +dm[2] - 1 : 0, dm ? +dm[1] : 1, hh - 5, (tm ? +tm[2] : 0) - 30));
  const moon = moonSidereal(birth);
  const ji = Math.floor(moon / (360 / 27)) % 27;
  const pada = Math.floor((moon % (360 / 27)) / (360 / 108)) + 1;
  const jan = NAKSHATRA[ji];
  const rashi = RASHI[Math.floor(moon / 30) % 12];
  const sun = sunSidereal(birth);
  const sunNak = NAKSHATRA[Math.floor(sun / (360 / 27)) % 27][1];
  const sunRashi = RASHI[Math.floor(sun / 30) % 12];
  const now = new Date();
  const ist = new Date(now.getTime() + 19800000);
  const ti = nakIndex(now);
  const tara = ((ti - ji) % 9 + 9) % 9;
  const SCORE = [55, 82, 48, 78, 45, 85, 42, 88, 80];
  const sc = SCORE[tara];
  const clamp = (v: number) => Math.max(35, Math.min(95, v));
  const dateTxt = ist.getUTCDate() + '/' + (ist.getUTCMonth() + 1) + '/' + ist.getUTCFullYear();
  L.push('COVER::' + name + '::' + (Math.floor(moon / 30) % 12 + 1) + '::' + jan[1] + '::' + rashi); L.push('AAPKA NAKSHATRA - AAPKA BHAGYA', '27 Nakshatra System par based live report. Ye report aaj ke asli chandrama ke hisaab se bani hai.', '');
  L.push('== AAPKI JAANKARI ==', 'Name: ' + name, 'Janm Tithi: ' + dob, 'Janm Samay: ' + birthTime, 'Janm Sthan: ' + birthPlace, 'Plan: ' + planId, 'Report Date: ' + dateTxt, 'Verified Transaction: ' + txnid, '');
  const dig=(v:string)=>{let n=v.split("").reduce((a,c)=>a+(+c||0),0); while(n>9)n=String(n).split("").reduce((a,c)=>a+(+c),0); return n;}; const mul=dig(String(dm?dm[1]:1)); const bhag=dig(dob.replace(/[^0-9]/g,"")); const nam=dig(String(name.toUpperCase().split("").reduce((a,c)=>a+((c.charCodeAt(0)-64)%9||0),0))); L.push("== MULANK ==","Mulank: "+mul+" - aapka swabhav aur soch is ank se chalti hai.","== BHAGYANK ==","Bhagyank: "+bhag+" - jeevan ka raasta aur badi safalta is ank se judi hai.","== NAMANK ==","Namank: "+nam+" - naam ki energy, log aapko is roop me dekhte hain.","");
  L.push('== AAPKA JANMA NAKSHATRA ==', 'Jab aap paida hue, chandrama ' + jan[1] + ' nakshatra me tha. Isi ko janma nakshatra kehte hain, yahi aapke mann aur swabhav ki jad hai.');
  L.push('Janma Nakshatra: ' + jan[1] + ' (Pada ' + pada + ')', 'Chandra Rashi: ' + rashi, 'Nakshatra Swami Grah: ' + jan[3], 'Surya Nakshatra: ' + sunNak + ', Surya Rashi: ' + sunRashi, '');
  L.push('Aapka Swabhav: ' + jan[5] + '.', 'Career aur Paisa: ' + jan[6] + '.', 'Prem aur Parivar: ' + jan[7] + '.', 'Aapka Upay: ' + jan[8] + '.', '');
  L.push('== AAJ KA LIVE HAAL (' + dateTxt + ') ==', 'Abhi chandrama ' + NAKSHATRA[ti][1] + ' nakshatra me hai.');
  L.push('Aapke liye aaj ' + TARA_NAMES[tara] + ' Tara hai. Score: ' + sc + '%');
  L.push(TARA_LINES[tara]);
  L.push('Paisa: ' + clamp(sc + ((ti + ji) % 7) - 3) + '%   Prem: ' + clamp(sc + ((ti * 2 + ji) % 9) - 4) + '%   Kaam: ' + clamp(sc + ((ti + ji * 3) % 8) - 3) + '%   Sehat: ' + clamp(sc + ((ti * 3 + ji) % 6) - 2) + '%', '');
  L.push('== PRAMUKH BINDU ==','Mulank: '+mul,'Bhagyank: '+bhag,'Namank: '+nam,'Shubh Rashi: '+rashi,'Shubh Ank: '+mul+', '+bhag+', '+nam,'Swami Grah: '+jan[3],'Shubh Rang: Safed, Sunehra','Shubh Din: Shukravar, Somvar',''); L.push('== SHUBH STHAN ==','Aapke liye dakshin-poorv disha shubh rahegi. Is disha me kiya kaam safalta dega.','Ghar me pooja ka sthan uttar-poorv me rakhein.',''); L.push('== SWASTHYA ==','Chandrama ka prabhav mann aur shareer dono par rehta hai. Neend poori lein, paani zyada piyein.','Tanav mann me na rakhein. Roz subah tahalna sabse achha rahega.',''); L.push('== SHUBH SAMAY ==','Subah ka samay naye kaam ki shuruaat ke liye achha rehta hai.','Bada faisla score zyada wale din lein, kam score wale din savdhani rakhein.',''); L.push('== CAREER CHUNAV ==','Career aur Paisa: '+jan[6]+'.','Apne swabhav ke hisaab se kaam chunein, logon se judna aapki taakat hai.',''); L.push('== VRAT EVAM UPAY ==','Aapka Upay: '+jan[8]+'.','Shanivar ko jaruratmand ko khana khilayein. Somvar ko Shiv ji ko jal chadhayein.','Badon ka aashirwad lein, yahi sabse bada upay hai.','');
  const days = (reportType === '365day' || reportType === 'yearly') ? 365 : 30;
  L.push('== AANE WALE ' + days + ' DIN, DAY-WISE ==', 'Har din chandrama naye nakshatra me jata hai. Aapke janma nakshatra se gin kar us din ki tara nikali gayi hai. Score zyada matlab din aapke paksh me, score kam matlab savdhani wala din.', '');
  for (let i = 0; i < days; i++) {
    const d = new Date(now.getTime() + i * 86400000);
    const di = new Date(d.getTime() + 19800000);
    const ni = nakIndex(d);
    const t = ((ni - ji) % 9 + 9) % 9;
    L.push('Din ' + (i + 1) + ' - ' + di.getUTCDate() + '/' + (di.getUTCMonth() + 1) + '/' + di.getUTCFullYear() + ' | Nakshatra: ' + NAKSHATRA[ni][1] + ' | ' + TARA_NAMES[t] + ' Tara | Score ' + SCORE[t] + '%');
    L.push('   ' + TARA_LINES[t]); L.push('   Shubh Rang: ' + ['Safed','Peela','Laal','Hara','Neela','Gulabi','Kala','Kesariya','Sunehra'][t] + ' | Shubh Samay: subah 9-11, shaam 5-7'); L.push('   Kya Karein: ' + (SCORE[t]>=75?'bada kaam, paisa aur nayi shuruaat aaj karein':'purana kaam niptayein, shanti se kaam karein')); L.push('   Kya Na Karein: ' + (SCORE[t]>=75?'ghamand aur jaldbazi na karein':'behes, udhaar aur bada risk na lein')); L.push('   Savdhani Samay: dopahar 12-1:30, is samay naya kaam shuru na karein.','');
  }
  L.push('', '== 9 TARA SIMPLE BHASHA ME ==', 'Janma nakshatra se aaj ke nakshatra tak ginne par 9 tara banti hain. Yahi batati hai din kaisa rahega.');
  for (let t = 0; t < 9; t++) L.push((t + 1) + '. ' + TARA_NAMES[t] + ' Tara (Score ' + SCORE[t] + '%): ' + TARA_LINES[t]);
  L.push('', '== SABHI 27 NAKSHATRA, SIMPLE BHASHA ME ==', 'Har insaan ka janma nakshatra in 27 me se ek hota hai. Apne parivar walon ka nakshatra bhi isse samajh sakte hain.', '');
  NAKSHATRA.forEach((n, i) => {
    L.push((i + 1) + '. ' + n[1] + (i === ji ? '  <-- YE AAPKA NAKSHATRA HAI' : '') + ' | Swami: ' + n[3] + ' | Rashi: ' + n[4]);
    L.push('   Swabhav: ' + n[5] + '.');
    L.push('   Career: ' + n[6] + '.');
    L.push('   Prem: ' + n[7] + '.');
    L.push('   Upay: ' + n[8] + '.', '');
  });
  L.push('== AAKHRI BAAT ==', 'Roz subah apna live score dekhein. Score zyada wale din bade kaam karein, kam wale din purane kaam niptayein aur behes se bachein. Yahi 27 Nakshatra System ka simple niyam hai.', 'NakshatraLive.com - Aapka Nakshatra, Aapka Bhagya');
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

function norm360(x: number) { return ((x % 360) + 360) % 360; }
function ayanamsa(date: Date) {
  return 23.856 + 0.013969 * (date.getUTCFullYear() - 2000 + date.getUTCMonth() / 12);
}
function moonSidereal(date: Date) {
  const jd = date.getTime() / 86400000 + 2440587.5;
  const T = (jd - 2451545) / 36525;
  const L = norm360(218.3165 + 481267.8813 * T);
  const M = norm360(357.5291 + 35999.0503 * T) * Math.PI / 180;
  const Mp = norm360(134.9634 + 477198.8676 * T) * Math.PI / 180;
  const D = norm360(297.8502 + 445267.1115 * T) * Math.PI / 180;
  const F = norm360(93.2721 + 483202.0175 * T) * Math.PI / 180;
  const lon = L + 6.289 * Math.sin(Mp) + 1.274 * Math.sin(2 * D - Mp) + 0.658 * Math.sin(2 * D)
    + 0.214 * Math.sin(2 * Mp) - 0.186 * Math.sin(M) - 0.114 * Math.sin(2 * F);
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
function esc(s: string) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
function liveExtra(path: string) {
  const now = new Date();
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
function page(title: string, desc: string, path: string, body: string) {
  const signs = ['♈','♉','♊','♋','♌','♍','♎','♏','♐','♑','♒','♓']
    .map((s, i) => `<span class="sign" style="--i:${i};transform:rotate(${i * 30}deg) translateY(calc(-1 * min(45vw,225px))) rotate(${-i * 30}deg)">${s}</span>`).join('');
    const tiles: [string, string, string, string, string][] = [
    ['/aaj-ka-rashifal', 'आज का राशिफल', '/icon-rashifal.webp', '12 राशियों का दैनिक भविष्य • DAILY HOROSCOPE', 'मेष से मीन तक — आज का संकेत'],
    ['/27-nakshatra', '27 नक्षत्र', '/icon-nakshatra.webp', '27 NAKSHATRA SYSTEM', 'चंद्रमा की 27 यात्राएँ'],
    ['/nakshatra-vaani', 'नक्षत्र वाणी', '/icon-vaani.webp', 'NAKSHATRA VAANI', 'आज का मार्गदर्शन'],
    ['/panchang', 'आज का पंचांग', '/icon-panchang.webp', 'AAJ KA PANCHANG', 'तिथि • वार • शुभ मुहूर्त'],
    ['/about', 'हमारे बारे में', '/icon-about.webp', 'ABOUT US', 'हमारी कहानी व उद्देश्य'],
  ];
  const tileHtml = tiles.map(([href, label, icon, sub, sub2], i) =>
    `<a class="tile${i === 0 ? ' big' : ''}${path === href || path.startsWith(href + '/') ? ' on' : ''}" href="${href}"><img src="${icon}" style="animation-delay:${i * 0.5}s" alt="${label}"><span class="tt"><b>${label}</b><small>${sub}</small><small class="s2">${sub2}</small></span><span class="arr">${i === 0 ? '→' : '›'}</span></a>`).join('');
  const html = `<!DOCTYPE html><html lang="hi"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<meta name="robots" content="max-image-preview:large">
<link rel="canonical" href="${SITE}${path}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${SITE}/guru.webp"><meta property="og:type" content="website">
<style>
*{box-sizing:border-box}
body{margin:0;color:#F5F2EB;font-family:Georgia,serif;line-height:1.7;background:radial-gradient(1px 1px at 12% 18%,#fff,transparent),radial-gradient(1.5px 1.5px at 82% 10%,#FFD700,transparent),radial-gradient(1px 1px at 38% 55%,#fff,transparent),radial-gradient(1.5px 1.5px at 90% 48%,#fff,transparent),radial-gradient(800px 480px at 50% -5%,rgba(212,175,55,.20),transparent),linear-gradient(#060B24,#03040C 60%);background-attachment:fixed}
.wrap{max-width:560px;margin:0 auto;padding:0 12px}a{color:#FFD700;text-decoration:none}
.logo{text-align:center;font-size:15px;letter-spacing:4px;color:#f5d67b;padding-top:16px}
.logo small{display:block;font-size:10px;letter-spacing:3px;color:#7db8ff;margin-top:2px}.sky{position:relative;width:min(96vw,480px);height:min(96vw,480px);margin:4px auto 0}
.sign{position:absolute;left:50%;top:50%;margin:-17px;width:34px;height:34px;text-align:center;font-size:27px;color:#FFD700;animation:blink 6s linear infinite;animation-delay:calc(var(--i)*.5s)}
.ring{position:absolute;inset:7%;border:1px dashed rgba(212,175,55,.4);border-radius:50%;animation:spin 70s linear infinite}
.moon{position:absolute;left:50%;top:50%;width:88%;height:88%;transform:translate(-50%,-50%);border-radius:50%;background:url(/moon.webp) center/cover;filter:drop-shadow(0 0 45px rgba(245,180,60,.55))}@keyframes blink{0%,100%{opacity:.25;text-shadow:none}8%{opacity:1;text-shadow:0 0 14px #FFD700,0 0 30px #FFD700}20%{opacity:.25}}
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
.tile.big img{width:76px;height:76px}</style></head><body><div class="wrap">
<div class="logo">NakshatraLive<small>27 NAKSHATRA SYSTEM</small></div>
<div class="sky"><div class="ring"></div><div class="moon"></div>${signs}</div>
<div class="livewrap"><span class="livepill"><i></i>LIVE&nbsp;|&nbsp;<span id="livetime">--:--:--</span></span><script>(function(){function t(){var s=new Date().toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'numeric',minute:'2-digit',second:'2-digit',hour12:true});var e=document.getElementById('livetime');if(e)e.textContent=s.toUpperCase()+' IST';}t();setInterval(t,1000);})();</script></div><h1 class="hero">${title.split(' - ')[0].startsWith('आज का ') ? `<span class="w">आज का</span> ${esc(title.split(' - ')[0].slice(6))}` : esc(title.split(' - ')[0])}</h1><div class="tag"><span class="glow27">27 NAKSHATRA SYSTEM</span> • AAPKA NAKSHATRA • AAPKA BHAGYA</div><div class="panchstrip">🌙 अभी का नक्षत्र: <b id="livenak">...</b> • तिथि: <b id="livetithi">...</b></div><script>(function(){var N=['अश्विनी','भरणी','कृत्तिका','रोहिणी','मृगशिरा','आर्द्रा','पुनर्वसु','पुष्य','आश्लेषा','मघा','पूर्वा फाल्गुनी','उत्तरा फाल्गुनी','हस्त','चित्रा','स्वाती','विशाखा','अनुराधा','ज्येष्ठा','मूल','पूर्वाषाढ़ा','उत्तराषाढ़ा','श्रवण','धनिष्ठा','शतभिषा','पूर्वा भाद्रपद','उत्तरा भाद्रपद','रेवती'];var T=['प्रतिपदा','द्वितीया','तृतीया','चतुर्थी','पंचमी','षष्ठी','सप्तमी','अष्टमी','नवमी','दशमी','एकादशी','द्वादशी','त्रयोदशी','चतुर्दशी','पूर्णिमा'];function r(x){return x*Math.PI/180}function n(x){return ((x%360)+360)%360}function u(){var d=Date.now()/86400000+2440587.5-2451545;var g=n(357.529+0.98560028*d);var q=n(280.459+0.98564736*d);var sun=n(q+1.915*Math.sin(r(g))+0.02*Math.sin(r(2*g)));var L0=n(218.316+13.176396*d);var M=n(134.963+13.064993*d);var D=n(297.85+12.190749*d);var F=n(93.272+13.22935*d);var moon=n(L0+6.289*Math.sin(r(M))+1.274*Math.sin(r(2*D-M))+0.658*Math.sin(r(2*D))+0.214*Math.sin(r(2*M))-0.186*Math.sin(r(g))-0.114*Math.sin(r(2*F)));var ay=23.853+d*0.0000382;var ni=Math.floor(n(moon-ay)/13.333333)%27;var ti=Math.floor(n(moon-sun)/12)%30;var tn=ti<15?'शुक्ल '+T[ti]:(ti===29?'अमावस्या':'कृष्ण '+T[ti-15]);var a=document.getElementById('livenak');var b=document.getElementById('livetithi');if(a)a.textContent=N[ni];if(b)b.textContent=tn;document.body.setAttribute('data-livenak',ni);}u();setInterval(u,60000);})();</script>
<p class="sub">चंद्रमा की 27 यात्राओं से बना<br>आपका व्यक्तिगत मार्गदर्शन</p>
<div class="tiles">${tileHtml}</div>
<div id="details">${body}${liveExtra(path)}</div><script>if(location.pathname!=='/'){var e=document.getElementById('details');if(e)e.scrollIntoView();}</script><div class="card"><h2>अपनी पूरी कुंडली मुफ्त देखें</h2>
<p>जन्म तिथि, समय और स्थान से आपका जन्म नक्षत्र, आज की तारा, प्रेम योग और प्रॉपर्टी योग, सब एक जगह।</p>
<a class="btn" href="/?app=1">मुफ्त कुंडली खोलें →</a></div>
<p class="small">© NakshatraLive · <a href="/about">हमारे बारे में</a> · <a href="/panchang">आज का पंचांग</a></p>
<div class="strip"><img src="/footer-strip.webp" alt="NakshatraLive"></div>
</div></body></html>`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=UTF-8', 'Cache-Control': 'public, max-age=3600' } });
}

function publicPage(path: string): Response | null {
  const now = new Date();
  const todayIdx = nakIndex(now);
    const todayNak = NAKSHATRA[todayIdx];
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
    const moonSign = Math.floor(moonSidereal(now) / 30) % 12;
const ist = new Date(now.getTime() + 19800000);
const rahuSeg = [8,2,7,5,6,4,3][ist.getUTCDay()];
const rahuStart = 6 + (rahuSeg - 1) * 1.5;
const rahuTxt = Math.floor(rahuStart) + ':' + (rahuStart % 1 ? '30' : '00') + ' - ' + Math.floor(rahuStart + 1.5) + ':' + ((rahuStart + 1.5) % 1 ? '30' : '00');
const ANK = [9,6,5,2,1,5,6,9,3,8,8,3];
const RANG = ['लाल','सफेद','हरा','सफेद','सुनहरा','हरा','गुलाबी','लाल','पीला','नीला','नीला','पीला'];
const TS = [55,82,48,78,45,85,42,88,80];
const BS = [70,65,75,60,85,55,68,45,90,80,88,50];
const cards = RASHI.map((r, i) => {
  const start = Math.floor(i * 30 / (360 / 27));
  const count = ((todayIdx - start + 27) % 27) + 1;
  const t = (count - 1) % 9;
  const bhav = ((moonSign - i + 12) % 12) + 1;
  const base = (TS[t] + BS[bhav - 1]) / 2;
  const paisa = Math.max(35, Math.min(95, Math.round(base + ((todayIdx + i) % 5) - 2)));
  const prem = Math.max(35, Math.min(95, Math.round(base + ((todayIdx + i * 2) % 7) - 3)));
  const kaam = Math.max(35, Math.min(95, Math.round(base + ((todayIdx + i * 3) % 5) - 2)));
  return `<div class="card"><h2><a href="/aaj-ka-rashifal/${r.toLowerCase()}">${RASHI_HI[i]} (${r}) राशिफल →</a></h2><p><b>${TARA_NAMES[t]} Tara:</b> ${TARA_LINES[t]}</p><div class="pts"><p>⭐ <b>आज का तारा:</b> ${TARA_NAMES[t]} Tara</p><p>🌙 <b>चंद्र गोचर:</b> ${bhav}वें भाव में (${RASHI_HI[moonSign]})</p><p>💰 पैसा <b>${paisa}%</b> <span class="meter"><i style="width:${paisa}%"></i></span></p><p>❤️ प्रेम <b>${prem}%</b> <span class="meter"><i style="width:${prem}%"></i></span></p><p>💼 काम <b>${kaam}%</b> <span class="meter"><i style="width:${kaam}%"></i></span></p><p>🍀 <b>शुभ अंक:</b> ${ANK[i]} • <b>शुभ रंग:</b> ${RANG[i]}</p><p>⚠️ <b>सावधानी:</b> राहु काल ${rahuTxt} में नया काम न शुरू करें</p></div><p class="small">आज चंद्रमा ${todayNak[2]} नक्षत्र में · <a href="/janma-nakshatra">अपना जन्म नक्षत्र जानें</a></p></div>`;
}).join('');
    return page('आज का राशिफल - सभी 12 राशियों का दैनिक राशिफल | NakshatraLive',
      'आज का राशिफल सभी 12 राशियों के लिए, आज के चंद्रमा की तारा के हिसाब से। मेष से मीन तक आज का दिन आसान भाषा में।',
      path, `<h1>आज का राशिफल</h1><p>आज चंद्रमा <b>${todayNak[2]} नक्षत्र</b> में हैं। हर राशि का हाल आज की तारा से निकाला गया है, तैयारशुदा नहीं है।</p>${cards}`);
  }

    const rm = path.match(/^\/aaj-ka-rashifal\/([a-z]+)$/);
  if (rm) {
    const i = RASHI.findIndex((r) => r.toLowerCase() === rm[1]);
    if (i < 0) return null;
    const moonSign = Math.floor(moonSidereal(now) / 30) % 12;
    const ist = new Date(now.getTime() + 19800000);
    const rahuSeg = [8,2,7,5,6,4,3][ist.getUTCDay()];
    const rahuStart = 6 + (rahuSeg - 1) * 1.5;
    const rahuTxt = Math.floor(rahuStart) + ':' + (rahuStart % 1 ? '30' : '00') + ' - ' + Math.floor(rahuStart + 1.5) + ':' + ((rahuStart + 1.5) % 1 ? '30' : '00');
    const ANK = [9,6,5,2,1,5,6,9,3,8,8,3];
    const RANG = ['लाल','सफेद','हरा','सफेद','सुनहरा','हरा','गुलाबी','लाल','पीला','नीला','नीला','पीला'];
    const TS = [55,82,48,78,45,85,42,88,80];
    const BS = [70,65,75,60,85,55,68,45,90,80,88,50];
    const start = Math.floor(i * 30 / (360 / 27));
    const count = ((todayIdx - start + 27) % 27) + 1;
    const t = (count - 1) % 9;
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
    const diff = norm360(moonSidereal(now) - sunSidereal(now));
    const tithiIdx = Math.floor(diff / 12);
       const paksha = tithiIdx < 15 ? 'शुक्ल पक्ष' : 'कृष्ण पक्ष';
    const vara = ['रविवार','सोमवार','मंगलवार','बुधवार','गुरुवार','शुक्रवार','शनिवार'][new Date(now.getTime() + 5.5 * 3600000).getUTCDay()];
    const YOGA = ['विष्कुम्भ','प्रीति','आयुष्मान','सौभाग्य','शोभन','अतिगण्ड','सुकर्मा','धृति','शूल','गण्ड','वृद्धि','ध्रुव','व्याघात','हर्षण','वज्र','सिद्धि','व्यतीपात','वरीयान','परिघ','शिव','सिद्ध','साध्य','शुभ','शुक्ल','ब्रह्म','इन्द्र','वैधृति'];
const yoga = YOGA[Math.floor(norm360(moonSidereal(now) + sunSidereal(now)) / (360 / 27)) % 27];
const karIdx = Math.floor(diff / 6) % 60;
const karana = karIdx === 0 ? 'किंस्तुघ्न' : karIdx === 57 ? 'शकुनि' : karIdx === 58 ? 'चतुष्पद' : karIdx === 59 ? 'नाग' : ['बव','बालव','कौलव','तैतिल','गर','वणिज','विष्टि'][(karIdx - 1) % 7];
const rahuSeg2 = [8,2,7,5,6,4,3][new Date(now.getTime() + 5.5 * 3600000).getUTCDay()];
const rahuStart2 = 6 + (rahuSeg2 - 1) * 1.5;
const rahuTxt2 = Math.floor(rahuStart2) + ':' + (rahuStart2 % 1 ? '30' : '00') + ' - ' + Math.floor(rahuStart2 + 1.5) + ':' + ((rahuStart2 + 1.5) % 1 ? '30' : '00');return page('आज का पंचांग - तिथि, नक्षत्र और वार | NakshatraLive',
      'आज का पंचांग आसान भाषा में। आज की तिथि, चंद्रमा का नक्षत्र और वार, रोज़ अपडेट।',
      path, `<h1>आज का पंचांग</h1>
<div class="card"><p>वार: <b>${vara}</b></p>
<p>तिथि: <b>${paksha}, ${TITHI[tithiIdx % 15]}</b></p>
<p>चंद्रमा का नक्षत्र: <b>${todayNak[2]} (${todayNak[1]})</b>, स्वामी ${todayNak[3]}</p>
<p>चंद्र राशि: <b>${RASHI_HI[Math.floor(moonSidereal(now) / 30) % 12]}</b></p><p>योग: <b>${yoga}</b></p>
<p>करण: <b>${karana}</b></p>
<p>⚠️ राहु काल: <b>${rahuTxt2}</b> (इस समय नया काम न शुरू करें)</p>
<p>🍀 अभिजित मुहूर्त: <b>11:48 - 12:36</b> (शुभ काम के लिए अच्छा समय)</p></div>
<p>आपके जन्म नक्षत्र के हिसाब से आज का दिन कैसा रहेगा, ये आपकी कुंडली से पता चलता है। <a href="/?app=1">अपना आज का डिकोड देखें →</a></p>
<p class="small">तिथि का समय शहर के हिसाब से थोड़ा आगे पीछे हो सकता है।</p>`);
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
    const grid = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((L) => `<a href="/naam-akshar/${L.toLowerCase()}"><b>${L} नाम वाले</b><br><span class="small">${L} naam wale log</span></a>`).join('');
    return page('नाम के पहले अक्षर से स्वभाव - A से Z तक | NakshatraLive',
      'Naam ke pehle akshar se jaano swabhav, prem aur paisa. A se Z tak har akshar ka nakshatra aur upay, आसान भाषा में।',
      path, `<h1>नाम के पहले अक्षर से स्वभाव</h1><p>नाम का पहला अक्षर आपके <b>जन्म नक्षत्र</b> से जुड़ा होता है। अपना अक्षर चुनो और जानो अपना स्वभाव, प्रेम और पैसा।</p><div class="grid">${grid}</div>`);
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
    return page(`${L} नाम वाले लोग कैसे होते हैं - स्वभाव, प्रेम और पैसा | NakshatraLive`,
      `${L} naam wale log kaise hote hain? ${L} akshar ka nakshatra ${n[2]} hai. Swabhav, prem, career aur upay आसान भाषा में।`,
      path, `<h1>${L} नाम वाले लोग कैसे होते हैं</h1><p>${L} अक्षर <b>${n[2]} नक्षत्र</b> से जुड़ा है, जिसके स्वामी <b>${n[3]}</b> हैं और राशि <b>${n[4]}</b> है।</p><div class="card"><h2>स्वभाव</h2><p>${n[5]}।</p></div><div class="card"><h2>प्रेम और रिश्ते</h2><p>${n[7]}।</p></div><div class="card"><h2>करियर और पैसा</h2><p>${n[6]}।</p></div><div class="card"><h2>आज का दिन ${L} नाम वालों के लिए</h2><p><b>${TARA_NAMES[t]} Tara:</b> ${TARA_LINES[t]}</p><p>आज चंद्रमा ${todayNak[2]} नक्षत्र में हैं।</p></div><div class="card"><h2>आसान उपाय</h2><p>${n[8]}।</p></div><p>अपना असली जन्म नक्षत्र जानना है? <a href="/janma-nakshatra">जन्म तिथि डालकर मुफ्त में पता करें →</a></p><h2>दूसरे अक्षर वाले लोग</h2><div class="grid">${others}</div>`);
  }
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
        const urls = ['/', '/aaj-ka-rashifal', '/kal-ka-rashifal','/saptahik-rashifal','/2027-rashifal','/masik-rashifal', '/27-nakshatra', '/janma-nakshatra', '/nakshatra-vaani', '/panchang', '/about', '/naam-akshar',
                      ...RASHI.map((r) => '/masik-rashifal/' + r.toLowerCase()),
            ...RASHI.map((r) => '/aaj-ka-rashifal/' + r.toLowerCase()),
            ...RASHI.map((r) => '/kal-ka-rashifal/' + r.toLowerCase()),
                 ...RASHI.map((r) => '/saptahik-rashifal/' + r.toLowerCase()),
                                  ...RASHI.map((r) => '/2027-rashifal/' + r.toLowerCase()),
            ...'abcdefghijklmnopqrstuvwxyz'.split('').map((l) => '/naam-akshar/' + l),
     ...NAKSHATRA.map((n) => '/27-nakshatra/' + n[0])];
                  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
      + urls.map((u) => `<url><loc>${SITE}${u}</loc></url>`).join('\n') + '\n</urlset>';
    return new Response(xml, { headers: { 'Content-Type': 'application/xml' } });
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
const pub = url.searchParams.has('app') ? null : publicPage(path);
    if (pub) return pub;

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
      const pdf = generateSimplePdf('NakshatraLive ' + reportType + ' Report - ' + name, buildPdfReportLines(name, dob, birthTime, birthPlace, planId, reportType, result.entitlement.txnid));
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
