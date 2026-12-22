import 'dotenv/config';
import crypto from 'crypto';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import firebaseConfig from './firebase-applet-config.json';
import {
  PLAN_CATALOG,
  canPlanDownloadReport,
} from './src/lifeSummaryEngine';
import {
  type GoalType,
  type LanguageMode,
  type PaymentMethodId,
  type PdfReportType,
  type PlanId,
  type UserEntitlement,
  type UserSubscription,
} from './src/nakshatraData';
import { GoogleGenAI } from '@google/genai';
import { generateNakshatraPdfBuffer } from './server/pdfGenerator';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

type SupportedLang = 'English' | 'Hindi' | 'Hinglish';

function getHmacSecret(): string {
  const envSecret =
    process.env.PAYU_CLIENT_SECRET?.trim() ||
    process.env.GEMINI_API_KEY?.trim();
  if (envSecret) return envSecret;
  return crypto
    .createHash('sha256')
    .update(`${firebaseConfig.projectId}:${firebaseConfig.firestoreDatabaseId}`)
    .digest('hex');
}

const GEMINI_SAATHI_TTS_MODEL = 'gemini-2.5-flash-preview-tts';
const GEMINI_SAATHI_VOICE = 'Charon';

const ttsAi = process.env.GEMINI_API_KEY?.trim()
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY.trim(),
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

function wrapPcmAsWav(
  pcmBuffer: Buffer,
  sampleRate = 24000,
  numChannels = 1,
  bitsPerSample = 16
): Buffer {
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const dataSize = pcmBuffer.length;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(dataSize, 40);
  return Buffer.concat([header, pcmBuffer]);
}

interface PayuServerConfig {
  merchantId: string;
  clientId: string;
  clientSecret: string;
  env: 'TEST' | 'PROD';
  oauthTokenUrl: string;
  paymentLinksBaseUrl: string;
  partnerVerifyPaymentUrl: string;
  oauthConfigured: boolean;
}

function getPayuConfig(): PayuServerConfig {
  const merchantId =
    process.env.PAYU_MERCHANT_ID?.trim() ||
    process.env.PAYU_MID?.trim() ||
    process.env.PAYU_MERCHANT_KEY?.trim() ||
    process.env.PAYU_KEY?.trim() ||
    '';
  const clientId = process.env.PAYU_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.PAYU_CLIENT_SECRET?.trim() || '';
  const rawEnv = (process.env.PAYU_ENV || 'TEST').trim().toUpperCase();
  const env: 'TEST' | 'PROD' = rawEnv === 'PROD' || rawEnv === 'LIVE' ? 'PROD' : 'TEST';
  return {
    merchantId,
    clientId,
    clientSecret,
    env,
    oauthTokenUrl:
      env === 'PROD'
        ? 'https://accounts.payu.in/oauth/token'
        : 'https://uat-accounts.payu.in/oauth/token',
    paymentLinksBaseUrl: env === 'PROD' ? 'https://oneapi.payu.in' : 'https://uatoneapi.payu.in',
    partnerVerifyPaymentUrl:
      env === 'PROD'
        ? 'https://api.payu.in/partner/payment-link/verifyPayment'
        : 'https://test-partnerapilayer.payu.in/apilayer/partner/payment-link/verifyPayment',
    oauthConfigured: Boolean(clientId && clientSecret),
  };
}

function extractMerchantIdFromJwt(accessToken: string): string {
  try {
    const parts = accessToken.split('.');
    if (parts.length < 2) return '';
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
    const json = Buffer.from(`${b64}${pad}`, 'base64').toString('utf8');
    const claims = JSON.parse(json) as Record<string, unknown>;
    const raw = claims.mid ?? claims.merchantId ?? claims.merchant_id;
    return typeof raw === 'string' || typeof raw === 'number' ? String(raw).trim() : '';
  } catch {
    return '';
  }
}

function formatIstExpiryDate(hoursAhead = 24): string {
  const istMs = Date.now() + hoursAhead * 3600 * 1000 + 5.5 * 3600 * 1000;
  const d = new Date(istMs);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`;
}

interface IssuedPayuOrder {
  txnid: string;
  invoiceNumber: string;
  paymentLink: string;
  uid: string;
  planId: PlanId;
  amountInr: number;
  amountStr: string;
  productinfo: string;
  firstname: string;
  email: string;
  paymentMethod: PaymentMethodId;
  orderToken: string;
  createdAt: number;
  payuEnv: 'TEST' | 'PROD';
  callbackReceived?: boolean;
  callbackVerified?: boolean;
  callbackReason?: string;
  callbackDetail?: string;
  mihpayid?: string;
}

const issuedPayuOrders = new Map<string, IssuedPayuOrder>();

function rememberIssuedPayuOrder(order: IssuedPayuOrder): void {
  if (issuedPayuOrders.size > 500) {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    for (const [k, v] of issuedPayuOrders.entries()) {
      if (v.createdAt < cutoff) issuedPayuOrders.delete(k);
    }
  }
  issuedPayuOrders.set(order.txnid, order);
}

type PayuVerifyFailureReason =
  | 'PayU OAuth credentials missing'
  | 'PayU OAuth authentication failed'
  | 'PayU Payment Link creation failed'
  | 'PayU Payment Links Verify unreachable'
  | 'Payment pending on PayU'
  | 'Amount mismatch'
  | 'TxnID not found'
  | string;

let cachedPayuOAuthToken: {
  cacheKey: string;
  accessToken: string;
  extractedMerchantId: string;
  expiresAtMs: number;
} | null = null;

async function getPayuOAuthAccessToken(
  payuConfig: PayuServerConfig
): Promise<
  | { ok: true; accessToken: string; resolvedMerchantId: string }
  | { ok: false; reason: PayuVerifyFailureReason; detail: string; statusCode?: number }
> {
  if (!payuConfig.clientId || !payuConfig.clientSecret) {
    return {
      ok: false,
      statusCode: 400,
      reason: 'PayU OAuth credentials missing',
      detail: 'PAYU_CLIENT_ID and PAYU_CLIENT_SECRET are missing or not configured on the server.',
    };
  }

  const cacheKey = `${payuConfig.env}:${payuConfig.clientId}:${hmacHex(payuConfig.clientSecret).slice(0, 12)}`;
  if (
    cachedPayuOAuthToken &&
    cachedPayuOAuthToken.cacheKey === cacheKey &&
    Date.now() < cachedPayuOAuthToken.expiresAtMs
  ) {
    return {
      ok: true,
      accessToken: cachedPayuOAuthToken.accessToken,
      resolvedMerchantId: payuConfig.merchantId || cachedPayuOAuthToken.extractedMerchantId,
    };
  }

  const requestToken = async (scopeValue: string | null) => {
    const form = new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: payuConfig.clientId,
      client_secret: payuConfig.clientSecret,
    });
    if (scopeValue) {
      form.set('scope', scopeValue);
    }
    return fetch(payuConfig.oauthTokenUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: form.toString(),
    });
  };

  interface PayuOAuthTokenResponse {
    access_token?: string;
    expires_in?: number | string;
    error?: string;
    error_description?: string;
    message?: string;
  }

  const parseTokenJson = (raw: string): PayuOAuthTokenResponse | null => {
    if (!raw) return null;
    try {
      return JSON.parse(raw) as PayuOAuthTokenResponse;
    } catch {
      return null;
    }
  };

  try {
    const scopesToTry: Array<string | null> = [
      'create_payment_links read_payment_links update_payment_links',
      'create_payment_links read_payment_links',
      null,
    ];

    let resp: globalThis.Response | null = null;
    let rawText = '';
    let parsed: PayuOAuthTokenResponse | null = null;

    for (const scope of scopesToTry) {
      resp = await requestToken(scope);
      rawText = await resp.text().catch(() => '');
      parsed = parseTokenJson(rawText);
      if (resp.ok && parsed?.access_token) {
        break;
      }
      const isScopeError =
        resp.status === 400 &&
        (rawText.toLowerCase().includes('scope') ||
          String(parsed?.error || '').toLowerCase().includes('scope'));
      if (!isScopeError) {
        break;
      }
    }

    if (!resp || !resp.ok || !parsed?.access_token) {
      const detailMsg =
        parsed?.error_description ||
        parsed?.message ||
        parsed?.error ||
        `PayU OAuth token request failed with HTTP ${resp?.status || 502}.`;
      return {
        ok: false,
        statusCode: (resp?.status || 500) >= 500 ? 502 : 402,
        reason: 'PayU OAuth authentication failed',
        detail: detailMsg,
      };
    }

    const extractedMerchantId = extractMerchantIdFromJwt(parsed.access_token);
    const ttlSec = Math.max(120, Number(parsed.expires_in) || 3600);
    cachedPayuOAuthToken = {
      cacheKey,
      accessToken: parsed.access_token,
      extractedMerchantId,
      expiresAtMs: Date.now() + Math.max(60, ttlSec - 60) * 1000,
    };
    return {
      ok: true,
      accessToken: parsed.access_token,
      resolvedMerchantId: payuConfig.merchantId || extractedMerchantId,
    };
  } catch (err) {
    return {
      ok: false,
      statusCode: 502,
      reason: 'PayU Payment Links Verify unreachable',
      detail: err instanceof Error ? err.message : 'Unable to reach PayU OAuth token endpoint.',
    };
  }
}

async function createPayuPaymentLink(params: {
  payuConfig: PayuServerConfig;
  invoiceNumber: string;
  amountInr: number;
  productinfo: string;
  customerName: string;
  customerEmail: string;
  uid: string;
  planId: PlanId;
  paymentMethod: PaymentMethodId;
  orderToken: string;
  successURL: string;
  failureURL: string;
}): Promise<
  | { ok: true; paymentLink: string; invoiceNumber: string }
  | { ok: false; reason: PayuVerifyFailureReason; detail: string; statusCode: number }
> {
  const {
    payuConfig,
    invoiceNumber,
    amountInr,
    productinfo,
    customerName,
    customerEmail,
    uid,
    planId,
    paymentMethod,
    orderToken,
    successURL,
    failureURL,
  } = params;

  const tokenResult = await getPayuOAuthAccessToken(payuConfig);
  if (!tokenResult.ok) {
    return {
      ok: false,
      reason: tokenResult.reason,
      detail: tokenResult.detail,
      statusCode: tokenResult.statusCode || 400,
    };
  }

  const endpoint = `${payuConfig.paymentLinksBaseUrl}/payment-links`;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${tokenResult.accessToken}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (tokenResult.resolvedMerchantId) {
    headers.merchantId = tokenResult.resolvedMerchantId;
  }

  const requestBody = {
    subAmount: amountInr,
    description: productinfo,
    source: 'API',
    invoiceNumber,
    expiryDate: formatIstExpiryDate(24),
    currency: 'INR',
    tax: 0,
    shippingCharge: 0,
    discount: 0,
    adjustment: 0,
    maxPaymentsAllowed: 1,
    isAmountFilledByCustomer: false,
    isPartialPaymentAllowed: false,
    viaEmail: false,
    viaSms: false,
    viaWhatsapp: false,
    successURL,
    failureURL,
    udf: {
      udf1: uid,
      udf2: planId,
      udf3: paymentMethod,
      udf4: orderToken,
      udf5: productinfo,
    },
    customer: {
      name: customerName,
      email: customerEmail,
      phone: '9999999999',
    },
  };

  try {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(requestBody),
    });

    const rawText = await resp.text().catch(() => '');
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : null;
    } catch {
      parsed = null;
    }

    if (resp.status === 401 || resp.status === 403) {
      cachedPayuOAuthToken = null;
      return {
        ok: false,
        statusCode: 402,
        reason: 'PayU OAuth authentication failed',
        detail:
          (typeof parsed?.message === 'string' && parsed.message) ||
          rawText ||
          `PayU Payment Links API rejected OAuth token (HTTP ${resp.status}).`,
      };
    }

    const resultObj =
      parsed?.result && typeof parsed.result === 'object'
        ? (parsed.result as Record<string, unknown>)
        : parsed;

    const rawLink =
      (resultObj?.paymentLink as string | undefined) ||
      (resultObj?.payment_link as string | undefined) ||
      (resultObj?.url as string | undefined) ||
      (parsed?.paymentLink as string | undefined) ||
      '';

    const apiFailed =
      !resp.ok ||
      parsed?.status === -1 ||
      parsed?.status === false ||
      !rawLink;

    if (apiFailed) {
      const errMsg =
        (typeof parsed?.message === 'string' && parsed.message) ||
        (typeof parsed?.errorCode === 'string' && parsed.errorCode) ||
        (typeof parsed?.error === 'string' && parsed.error) ||
        rawText ||
        `PayU Payment Links API returned HTTP ${resp.status}.`;
      return {
        ok: false,
        statusCode: resp.status >= 500 ? 502 : 400,
        reason: 'PayU Payment Link creation failed',
        detail: errMsg,
      };
    }

    let safeUrl = '';
    try {
      const parsedUrl = new URL(rawLink);
      if (parsedUrl.protocol === 'https:') {
        safeUrl = parsedUrl.toString();
      }
    } catch {
      safeUrl = '';
    }

    if (!safeUrl) {
      return {
        ok: false,
        statusCode: 502,
        reason: 'PayU Payment Link creation failed',
        detail: 'PayU returned an invalid payment link URL.',
      };
    }

    const returnedInvoice =
      (typeof resultObj?.invoiceNumber === 'string' && resultObj.invoiceNumber.trim()) ||
      invoiceNumber;

    return {
      ok: true,
      paymentLink: safeUrl,
      invoiceNumber: returnedInvoice,
    };
  } catch (err) {
    return {
      ok: false,
      statusCode: 502,
      reason: 'PayU Payment Links Verify unreachable',
      detail: err instanceof Error ? err.message : 'Unable to reach PayU Payment Links API.',
    };
  }
}

interface ParsedPaymentLinkTxn {
  found: boolean;
  isSuccess: boolean;
  isPending: boolean;
  txnStatus?: string;
  txnAmt?: string;
  mihpayid?: string;
  errorMessage?: string;
  apiMessage?: string;
}

function extractPaymentLinkStatusRecord(rawJson: unknown, invoiceNumber: string): ParsedPaymentLinkTxn {
  if (!rawJson || typeof rawJson !== 'object') {
    return { found: false, isSuccess: false, isPending: false };
  }

  const root = rawJson as Record<string, unknown>;
  const apiMessage =
    (typeof root.message === 'string' && root.message) ||
    (typeof root.msg === 'string' && root.msg) ||
    (typeof root.error_Message === 'string' && root.error_Message) ||
    undefined;

  const inspectTxn = (rec: Record<string, unknown>): ParsedPaymentLinkTxn => {
    const rawStatus =
      rec.status ??
      rec.txnStatus ??
      rec.transactionStatus ??
      rec.paymentStatus ??
      rec.state;
    const statusStr = typeof rawStatus === 'string' ? rawStatus.trim() : '';
    const lower = statusStr.toLowerCase();
    const rawAmt = rec.amount ?? rec.amt ?? rec.totalAmount ?? rec.subAmount ?? rec.netAmount;
    const rawPayId =
      rec.mihpayid ?? rec.txnid ?? rec.payuId ?? rec.transactionId ?? rec.id;
    const rawErr = rec.error_Message ?? rec.errorMessage ?? rec.field9 ?? rec.message;

    const isSuccess = lower === 'success' || lower === 'paid' || lower === 'captured';
    const isPending = lower === 'active' || lower === 'pending' || lower === 'initiated' || lower === 'in_progress';

    return {
      found: Boolean(statusStr) || rawPayId !== undefined,
      isSuccess,
      isPending,
      txnStatus: statusStr || undefined,
      txnAmt:
        typeof rawAmt === 'string' || typeof rawAmt === 'number' ? String(rawAmt).trim() : undefined,
      mihpayid:
        typeof rawPayId === 'string' || typeof rawPayId === 'number'
          ? String(rawPayId).trim()
          : undefined,
      errorMessage: typeof rawErr === 'string' ? rawErr.trim() : undefined,
      apiMessage,
    };
  };

  // 1) Check result array from GET /payment-links/{invoiceNumber}/transactions
  if (Array.isArray(root.result)) {
    const txns = root.result.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'));
    if (txns.length === 0) {
      return { found: true, isSuccess: false, isPending: true, txnStatus: 'pending', apiMessage };
    }
    const successTxn = txns.find((item) => inspectTxn(item).isSuccess);
    if (successTxn) {
      return inspectTxn(successTxn);
    }
    return inspectTxn(txns[0]);
  }

  // 2) Check transaction_details[invoiceNumber] map from Partner verifyPayment API
  const detailsMap = root.transaction_details;
  if (detailsMap && typeof detailsMap === 'object' && !Array.isArray(detailsMap)) {
    const mapObj = detailsMap as Record<string, unknown>;
    const rec = mapObj[invoiceNumber] ?? Object.values(mapObj)[0];
    if (rec && typeof rec === 'object') {
      return inspectTxn(rec as Record<string, unknown>);
    }
  }

  // 3) Check result object from GET /payment-links/{invoiceNumber}
  if (root.result && typeof root.result === 'object') {
    const resObj = root.result as Record<string, unknown>;
    if (Array.isArray(resObj.transactions)) {
      const txns = resObj.transactions.filter(
        (item): item is Record<string, unknown> => Boolean(item && typeof item === 'object')
      );
      const successTxn = txns.find((item) => inspectTxn(item).isSuccess);
      if (successTxn) return inspectTxn(successTxn);
      if (txns[0]) return inspectTxn(txns[0]);
    }
    const parsedLink = inspectTxn(resObj);
    if (parsedLink.found) return parsedLink;
  }

  // 4) Top-level transaction/status fields
  if (typeof root.status === 'string' || typeof root.txnStatus === 'string') {
    return inspectTxn(root);
  }

  return { found: false, isSuccess: false, isPending: false, apiMessage };
}

async function verifyPayuPaymentLinkWithOAuth(
  payuConfig: PayuServerConfig,
  invoiceNumber: string,
  expectedAmountInr: number,
  paymentLink?: string
): Promise<
  | { ok: true; mihpayid: string }
  | { ok: false; reason: PayuVerifyFailureReason; detail: string; statusCode?: number }
> {
  if (!invoiceNumber) {
    return {
      ok: false,
      statusCode: 400,
      reason: 'TxnID not found',
      detail: 'Missing PayU payment link invoiceNumber / txnid.',
    };
  }

  const tokenResult = await getPayuOAuthAccessToken(payuConfig);
  if (!tokenResult.ok) {
    return tokenResult;
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${tokenResult.accessToken}`,
    Accept: 'application/json',
  };
  if (tokenResult.resolvedMerchantId) {
    headers.merchantId = tokenResult.resolvedMerchantId;
  }

  const encodedInvoice = encodeURIComponent(invoiceNumber);
  const verifyUrls: string[] = [
    `${payuConfig.paymentLinksBaseUrl}/payment-links/${encodedInvoice}/transactions`,
    `${payuConfig.paymentLinksBaseUrl}/payment-links/${encodedInvoice}`,
    `${payuConfig.partnerVerifyPaymentUrl}?order_ref_id=${encodedInvoice}${
      paymentLink ? `&payment_link_id=${encodeURIComponent(paymentLink)}` : ''
    }`,
  ];

  let lastDetail = '';
  let sawPending = false;
  let lastFailedStatus: ParsedPaymentLinkTxn | null = null;
  let sawAnyResponse = false;

  for (const verifyUrl of verifyUrls) {
    try {
      const resp = await fetch(verifyUrl, {
        method: 'GET',
        headers,
      });

      if (resp.status === 401 || resp.status === 403) {
        cachedPayuOAuthToken = null;
        const errBody = await resp.text().catch(() => '');
        return {
          ok: false,
          statusCode: 402,
          reason: 'PayU OAuth authentication failed',
          detail: errBody || `PayU Payment Links Verify returned HTTP ${resp.status}.`,
        };
      }

      const rawText = await resp.text().catch(() => '');
      let jsonBody: unknown = null;
      try {
        jsonBody = rawText ? JSON.parse(rawText) : null;
      } catch {
        jsonBody = null;
      }

      if (!jsonBody) {
        lastDetail = `PayU Payment Links Verify returned HTTP ${resp.status}.`;
        continue;
      }

      sawAnyResponse = true;
      const parsed = extractPaymentLinkStatusRecord(jsonBody, invoiceNumber);

      if (parsed.isSuccess) {
        if (
          parsed.txnAmt &&
          Number.isFinite(Number(parsed.txnAmt)) &&
          Math.abs(Number(parsed.txnAmt) - expectedAmountInr) >= 0.01
        ) {
          return {
            ok: false,
            statusCode: 402,
            reason: 'Amount mismatch',
            detail: `PayU amount ₹${parsed.txnAmt} does not match expected ₹${expectedAmountInr.toFixed(2)}.`,
          };
        }
        return {
          ok: true,
          mihpayid: parsed.mihpayid || `payu_${invoiceNumber}`,
        };
      }

      if (parsed.isPending) {
        sawPending = true;
        lastDetail =
          parsed.apiMessage || 'Payment is still pending on this PayU Payment Link.';
        continue;
      }

      if (parsed.found && parsed.txnStatus) {
        const lower = parsed.txnStatus.toLowerCase();
        if (lower === 'not found' || lower === 'not_found') {
          lastDetail = parsed.apiMessage || `Invoice "${invoiceNumber}" not found on PayU.`;
        } else {
          lastFailedStatus = parsed;
        }
      } else if (parsed.apiMessage) {
        lastDetail = parsed.apiMessage;
      }
    } catch (err) {
      lastDetail = err instanceof Error ? err.message : 'Network error calling PayU Payment Links Verify API.';
    }
  }

  if (lastFailedStatus && lastFailedStatus.txnStatus) {
    return {
      ok: false,
      statusCode: 402,
      reason: `PayU status: ${lastFailedStatus.txnStatus}`,
      detail:
        lastFailedStatus.errorMessage ||
        lastFailedStatus.apiMessage ||
        `PayU Payment Link status is "${lastFailedStatus.txnStatus}".`,
    };
  }

  if (sawPending) {
    return {
      ok: false,
      statusCode: 402,
      reason: 'Payment pending on PayU',
      detail: lastDetail || 'Complete payment on the PayU Payment Link first, then verify again.',
    };
  }

  return {
    ok: false,
    statusCode: sawAnyResponse ? 402 : 502,
    reason: sawAnyResponse ? 'TxnID not found' : 'PayU Payment Links Verify unreachable',
    detail: lastDetail || 'Could not confirm PayU Payment Link status via OAuth Verify API.',
  };
}

function resolveRequestBaseUrl(req: Request): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl && /^https?:\/\//i.test(envUrl) && !envUrl.includes('MY_APP_URL')) {
    return envUrl.replace(/\/$/, '');
  }
  const protoHeader = String(req.headers['x-forwarded-proto'] || req.protocol || 'https');
  const proto = protoHeader.split(',')[0].trim() || 'https';
  const fwdHostHeader = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
  if (fwdHostHeader) {
    return `${proto}://${fwdHostHeader}`;
  }
  const originHeader = String(req.headers.origin || '').trim();
  if (originHeader && /^https?:\/\//i.test(originHeader)) {
    return originHeader.replace(/\/$/, '');
  }
  const hostHeader = String(req.headers.host || `localhost:${PORT}`).split(',')[0].trim();
  return `${proto}://${hostHeader}`;
}

function hmacHex(payload: string, secret = getHmacSecret()): string {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  } catch {
    return false;
  }
}

function signSubscriptionProof(
  uid: string,
  planId: PlanId,
  orderId: string,
  paymentId: string,
  expiresAt: string | null | undefined,
  oneTimeDownloadsUsed: number
): string {
  return hmacHex(
    `${uid}|${planId}|${orderId}|${paymentId}|${expiresAt ?? ''}|${oneTimeDownloadsUsed}`
  ).slice(0, 64);
}

function signOrderToken(uid: string, planId: PlanId, orderId: string, amountInr: number): string {
  return hmacHex(`order|${uid}|${planId}|${orderId}|${amountInr}`).slice(0, 48);
}

function signEntitlementProof(params: {
  uid: string;
  planId: PlanId;
  txnid: string;
  mihpayid: string;
  oneTimeDownloadsUsed: number;
  expiresAt?: string | null;
}): string {
  return hmacHex(
    `entitlement|${params.uid}|${params.planId}|${params.txnid}|${params.mihpayid}|SUCCESS|true|${params.oneTimeDownloadsUsed}|${params.expiresAt ?? ''}`
  ).slice(0, 64);
}

interface VerifiedCaller {
  uid: string;
  email: string;
  idToken: string;
}

async function verifyFirebaseCaller(req: Request): Promise<VerifiedCaller | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length < 20) return null;

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${firebaseConfig.apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string }>;
    };
    const user = data.users?.[0];
    if (!user?.localId) return null;
    return {
      uid: user.localId,
      email: user.email || '',
      idToken,
    };
  } catch {
    return null;
  }
}

type FirestoreRestValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { timestampValue: string }
  | { nullValue: null }
  | { mapValue: { fields?: Record<string, FirestoreRestValue> } }
  | { arrayValue: { values?: FirestoreRestValue[] } };

function decodeFirestoreValue(val?: FirestoreRestValue): unknown {
  if (!val) return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    const fields = val.mapValue.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  if ('arrayValue' in val) {
    return (val.arrayValue.values || []).map((v) => decodeFirestoreValue(v));
  }
  return undefined;
}

function encodeSubscriptionRestMap(sub: UserSubscription): FirestoreRestValue {
  const fields: Record<string, FirestoreRestValue> = {
    planId: { stringValue: sub.planId },
    status: { stringValue: sub.status },
    paidAmountInr: { integerValue: String(Math.trunc(sub.paidAmountInr)) },
  };
  if (sub.purchasedAt) fields.purchasedAt = { stringValue: sub.purchasedAt };
  if (sub.expiresAt === null) {
    fields.expiresAt = { nullValue: null };
  } else if (typeof sub.expiresAt === 'string') {
    fields.expiresAt = { stringValue: sub.expiresAt };
  }
  if (sub.orderId) fields.orderId = { stringValue: sub.orderId };
  if (sub.paymentId) fields.paymentId = { stringValue: sub.paymentId };
  if (sub.paymentMethod) fields.paymentMethod = { stringValue: sub.paymentMethod };
  if (typeof sub.oneTimeDownloadsUsed === 'number') {
    fields.oneTimeDownloadsUsed = { integerValue: String(Math.trunc(sub.oneTimeDownloadsUsed)) };
  }
  if (sub.serverProof) fields.serverProof = { stringValue: sub.serverProof };

  return { mapValue: { fields } };
}

interface ParsedFirestoreUserDoc {
  userId?: string;
  name?: string;
  dob?: string;
  birthTime?: string;
  birthPlace?: string;
  birthCityLat?: number;
  birthCityLon?: number;
  birthTzOffset?: number;
  language?: LanguageMode;
  goal?: GoalType;
  beadsCompleted?: number;
  streak?: number;
  subscription?: UserSubscription;
}

async function fetchFirestoreUserDoc(
  uid: string,
  idToken: string
): Promise<ParsedFirestoreUserDoc | null> {
  const docUrl = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/users/${encodeURIComponent(uid)}`;
  const resp = await fetch(docUrl, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (resp.status === 404) return null;
  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Firestore read failed (${resp.status}): ${errText}`);
  }
  const raw = (await resp.json()) as { fields?: Record<string, FirestoreRestValue> };
  const fields = raw.fields || {};
  const decoded: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    decoded[k] = decodeFirestoreValue(v);
  }
  return decoded as unknown as ParsedFirestoreUserDoc;
}

async function patchFirestoreSubscription(
  uid: string,
  idToken: string,
  subscription: UserSubscription
): Promise<void> {
  const commitUrl = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents:commit`;
  const docName = `projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/users/${uid}`;

  const resp = await fetch(commitUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      writes: [
        {
          update: {
            name: docName,
            fields: {
              subscription: encodeSubscriptionRestMap(subscription),
            },
          },
          updateMask: {
            fieldPaths: ['subscription'],
          },
          updateTransforms: [
            {
              fieldPath: 'updatedAt',
              setToServerValue: 'REQUEST_TIME',
            },
          ],
        },
      ],
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Firestore commit failed (${resp.status}): ${errText}`);
  }
}

async function fetchFirestoreEntitlement(
  uid: string,
  idToken: string
): Promise<UserEntitlement | null> {
  const docUrl = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/users/${encodeURIComponent(uid)}/entitlements/pdf`;
  const resp = await fetch(docUrl, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (resp.status === 404) return null;
  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Firestore entitlement read failed (${resp.status}): ${errText}`);
  }
  const raw = (await resp.json()) as { fields?: Record<string, FirestoreRestValue> };
  const fields = raw.fields || {};
  const decoded: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    decoded[k] = decodeFirestoreValue(v);
  }
  return decoded as unknown as UserEntitlement;
}

async function upsertFirestoreEntitlement(
  uid: string,
  idToken: string,
  ent: UserEntitlement
): Promise<void> {
  const docUrl = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/users/${encodeURIComponent(uid)}/entitlements/pdf`;
  const existingResp = await fetch(docUrl, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  const exists = existingResp.ok;

  const commitUrl = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents:commit`;
  const docName = `projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/users/${uid}/entitlements/pdf`;

  const mutableFields: Record<string, FirestoreRestValue> = {
    kundliPDF: { booleanValue: ent.kundliPDF },
    paymentStatus: { stringValue: ent.paymentStatus },
    planId: { stringValue: ent.planId },
    txnid: { stringValue: ent.txnid },
    mihpayid: { stringValue: ent.mihpayid },
    payuSaltVerified: { booleanValue: ent.payuSaltVerified },
    saltProof: { stringValue: ent.saltProof },
    paidAmountInr: { integerValue: String(Math.trunc(ent.paidAmountInr)) },
    expiresAt: ent.expiresAt ? { stringValue: ent.expiresAt } : { nullValue: null },
    oneTimeDownloadsUsed: { integerValue: String(Math.trunc(ent.oneTimeDownloadsUsed)) },
    verifiedAt: { stringValue: ent.verifiedAt },
  };

  const writeOp = exists
    ? {
        update: {
          name: docName,
          fields: mutableFields,
        },
        updateMask: {
          fieldPaths: Object.keys(mutableFields),
        },
        updateTransforms: [
          {
            fieldPath: 'updatedAt',
            setToServerValue: 'REQUEST_TIME',
          },
        ],
      }
    : {
        update: {
          name: docName,
          fields: {
            userId: { stringValue: uid },
            ...mutableFields,
          },
        },
        currentDocument: { exists: false },
        updateTransforms: [
          {
            fieldPath: 'createdAt',
            setToServerValue: 'REQUEST_TIME',
          },
          {
            fieldPath: 'updatedAt',
            setToServerValue: 'REQUEST_TIME',
          },
        ],
      };

  const resp = await fetch(commitUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ writes: [writeOp] }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Firestore entitlement write failed (${resp.status}): ${errText}`);
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  // -------------------------------------------------------------------------
  // PAYMENTS: PayU Payment Links API (OAuth Token -> Create Link -> Redirect -> Verify)
  // -------------------------------------------------------------------------
  app.post('/api/payments/create-order', async (req: Request, res: Response) => {
    try {
      const caller = await verifyFirebaseCaller(req);
      if (!caller) {
        res.status(401).json({ ok: false, errorCode: 'AUTH_REQUIRED' });
        return;
      }

      const { planId, paymentMethod } = req.body as {
        planId?: PlanId;
        paymentMethod?: PaymentMethodId;
      };
      if (planId !== 'monthly' && planId !== 'yearly' && planId !== 'lifetime') {
        res.status(400).json({ ok: false, errorCode: 'INVALID_PLAN' });
        return;
      }

      const validMethod: PaymentMethodId =
        paymentMethod === 'payu_upi' ||
        paymentMethod === 'payu_card' ||
        paymentMethod === 'payu_nb' ||
        paymentMethod === 'payu'
          ? paymentMethod
          : 'payu_upi';

      const payuConfig = getPayuConfig();
      if (!payuConfig.clientId || !payuConfig.clientSecret) {
        res.status(400).json({
          ok: false,
          errorCode: 'OAUTH_CREDENTIALS_MISSING',
          reason: 'PayU OAuth credentials missing',
          detail: 'PAYU_CLIENT_ID and PAYU_CLIENT_SECRET are missing on server.',
        });
        return;
      }

      const planDef = PLAN_CATALOG[planId];
      const amountInr = planDef.priceInr;
      const amountStr = amountInr.toFixed(2);
      const invoiceNumber = `NL${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const orderToken = signOrderToken(caller.uid, planId, invoiceNumber, amountInr);

      let userDoc: ParsedFirestoreUserDoc | null = null;
      try {
        userDoc = await fetchFirestoreUserDoc(caller.uid, caller.idToken);
      } catch {
        userDoc = null;
      }

      const rawCustomerName = (userDoc?.name || caller.email.split('@')[0] || 'Seeker')
        .replace(/[^a-zA-Z0-9 ]/g, ' ')
        .trim()
        .slice(0, 50);
      const customerName = rawCustomerName || 'Seeker';
      const customerEmail = (caller.email || 'seeker@nakshatralive.com').slice(0, 80);
      const productinfo = `Kundli PDF - ${planDef.name.English}`.slice(0, 80);

      const baseUrl = resolveRequestBaseUrl(req);
      const successURL = `${baseUrl}/?${new URLSearchParams({
        payu_status: 'success',
        txnid: invoiceNumber,
        planId,
        method: validMethod,
        orderToken,
      }).toString()}`;
      const failureURL = `${baseUrl}/?${new URLSearchParams({
        payu_status: 'failure',
        txnid: invoiceNumber,
        planId,
        method: validMethod,
        orderToken,
      }).toString()}`;

      const linkResult = await createPayuPaymentLink({
        payuConfig,
        invoiceNumber,
        amountInr,
        productinfo,
        customerName,
        customerEmail,
        uid: caller.uid,
        planId,
        paymentMethod: validMethod,
        orderToken,
        successURL,
        failureURL,
      });

      if (!linkResult.ok) {
        res.status(linkResult.statusCode).json({
          ok: false,
          errorCode: 'PAYMENT_LINK_CREATE_FAILED',
          reason: linkResult.reason,
          detail: linkResult.detail,
        });
        return;
      }

      const finalInvoice = linkResult.invoiceNumber;
      const finalOrderToken =
        finalInvoice === invoiceNumber
          ? orderToken
          : signOrderToken(caller.uid, planId, finalInvoice, amountInr);

      rememberIssuedPayuOrder({
        txnid: finalInvoice,
        invoiceNumber: finalInvoice,
        paymentLink: linkResult.paymentLink,
        uid: caller.uid,
        planId,
        amountInr,
        amountStr,
        productinfo,
        firstname: customerName,
        email: customerEmail,
        paymentMethod: validMethod,
        orderToken: finalOrderToken,
        createdAt: Date.now(),
        payuEnv: payuConfig.env,
      });

      res.json({
        ok: true,
        oauthConfigured: payuConfig.oauthConfigured,
        missingClientId: !payuConfig.clientId,
        missingClientSecret: !payuConfig.clientSecret,
        payuEnv: payuConfig.env,
        paymentLink: linkResult.paymentLink,
        invoiceNumber: finalInvoice,
        txnid: finalInvoice,
        orderId: finalInvoice,
        orderToken: finalOrderToken,
        planId,
        amountInr,
        productinfo,
        customerName,
        customerEmail,
        currency: 'INR',
      });
    } catch (err) {
      console.error('[Payments] PayU Payment Link create error:', err instanceof Error ? err.message : err);
      res.status(500).json({ ok: false, errorCode: 'ORDER_CREATE_FAILED' });
    }
  });

  app.post('/api/payments/legacy/create-order', async (req: Request, res: Response) => {
    const caller = await verifyFirebaseCaller(req);
    if (!caller) {
      res.status(401).json({ ok: false, errorCode: 'AUTH_REQUIRED' });
      return;
    }

    const { planId } = req.body as { planId?: PlanId };
    if (planId !== 'monthly' && planId !== 'yearly' && planId !== 'lifetime') {
      res.status(400).json({ ok: false, errorCode: 'INVALID_PLAN' });
      return;
    }

    const plan = PLAN_CATALOG[planId];
    const txnid = `NL${Date.now().toString(36).toUpperCase()}${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const orderToken = signOrderToken(caller.uid, planId, txnid, plan.priceInr);
    const productinfo = `NakshatraLive ${planId}`;

    rememberIssuedPayuOrder({
      txnid,
      invoiceNumber: txnid,
      paymentLink: '',
      uid: caller.uid,
      planId,
      amountInr: plan.priceInr,
      amountStr: plan.priceInr.toFixed(2),
      productinfo,
      firstname: 'Guest',
      email: 'guest@nakshatralive.com',
      paymentMethod: 'payu',
      orderToken,
      createdAt: Date.now(),
      payuEnv: 'PROD',
    });

    res.json({ ok: true, planId, txnid, orderToken });
  });

  app.post('/api/payments/legacy/verify', async (req: Request, res: Response) => {
    try {
      const caller = await verifyFirebaseCaller(req);
      if (!caller) {
        res.status(401).json({ ok: false, errorCode: 'AUTH_REQUIRED' });
        return;
      }

      const {
        planId,
        uid,
        txnid,
        amount,
        orderToken,
        hash,
        status,
        key,
        email,
        firstname,
        productinfo,
      } = req.body as {
        planId?: PlanId;
        uid?: string;
        txnid?: string;
        amount?: string;
        orderToken?: string;
        hash?: string;
        status?: string;
        key?: string;
        email?: string;
        firstname?: string;
        productinfo?: string;
      };

      if (planId !== 'monthly' && planId !== 'yearly' && planId !== 'lifetime') {
        res.status(400).json({ ok: false, errorCode: 'INVALID_PLAN' });
        return;
      }
      if (!uid || uid !== caller.uid) {
        res.status(403).json({ ok: false, errorCode: 'FORBIDDEN' });
        return;
      }

      const resolvedTxnId = (txnid || '').trim();
      const plan = PLAN_CATALOG[planId];
      const payuConfig = getPayuConfig();
      const payuKey =
        process.env.PAYU_KEY?.trim() ||
        process.env.PAYU_MERCHANT_KEY?.trim() ||
        payuConfig.merchantId;
      const payuSalt =
        process.env.PAYU_MERCHANT_SALT?.trim() || process.env.PAYU_SALT?.trim() || '';
      if (!payuSalt || !payuKey) {
        res.status(503).json({
          ok: false,
          errorCode: 'PAYU_CALLBACK_CONFIG_MISSING',
          reason: 'PayU callback verification is not configured on the application server.',
        });
        return;
      }

      const issuedOrder = issuedPayuOrders.get(resolvedTxnId);
      if (
        !issuedOrder ||
        issuedOrder.uid !== caller.uid ||
        issuedOrder.planId !== planId ||
        issuedOrder.amountInr !== plan.priceInr ||
        issuedOrder.orderToken !== orderToken
      ) {
        res.status(404).json({ ok: false, errorCode: 'TXN_NOT_FOUND' });
        return;
      }

      if (
        status !== 'success' ||
        amount !== plan.priceInr.toFixed(2) ||
        key !== payuKey ||
        email !== 'guest@nakshatralive.com' ||
        firstname !== 'Guest' ||
        productinfo !== issuedOrder.productinfo ||
        !orderToken ||
        !safeEqualHex(
          signOrderToken(caller.uid, planId, resolvedTxnId, plan.priceInr),
          orderToken
        )
      ) {
        res.status(402).json({ ok: false, errorCode: 'PAYU_CALLBACK_MISMATCH' });
        return;
      }

      const expectedHash = crypto
        .createHash('sha512')
        .update(
          `${payuSalt}|${status}||||||||${orderToken}|${uid}|${planId}|${email}|${firstname}|${productinfo}|${amount}|${resolvedTxnId}|${key}`
        )
        .digest('hex');
      if (!safeEqualHex(expectedHash, (hash || '').toLowerCase())) {
        res.status(402).json({ ok: false, errorCode: 'PAYU_HASH_MISMATCH' });
        return;
      }

      if (issuedOrder.callbackVerified) {
        res.status(409).json({ ok: false, errorCode: 'TXN_ALREADY_VERIFIED' });
        return;
      }

      const userDoc = await fetchFirestoreUserDoc(caller.uid, caller.idToken);
      if (!userDoc || !userDoc.dob || !userDoc.birthTime) {
        res.status(400).json({
          ok: false,
          errorCode: 'PROFILE_REQUIRED',
          reason: 'Save your birth details first to activate plan and unlock PDF.',
        });
        return;
      }

      const purchasedAt = new Date().toISOString();
      const expiresAt =
        plan.durationDays === null
          ? null
          : new Date(Date.now() + plan.durationDays * 86400000).toISOString();
      const paymentId = `payu_${resolvedTxnId}`;
      const oneTimeDownloadsUsed = 0;
      const subscription: UserSubscription = {
        planId,
        status: 'active',
        paidAmountInr: plan.priceInr,
        purchasedAt,
        expiresAt,
        orderId: resolvedTxnId,
        paymentId,
        paymentMethod: 'payu',
        oneTimeDownloadsUsed,
        serverProof: signSubscriptionProof(
          caller.uid,
          planId,
          resolvedTxnId,
          paymentId,
          expiresAt,
          oneTimeDownloadsUsed
        ),
      };
      const entitlement: UserEntitlement = {
        userId: caller.uid,
        kundliPDF: true,
        paymentStatus: 'SUCCESS',
        planId,
        txnid: resolvedTxnId,
        mihpayid: paymentId,
        payuSaltVerified: true,
        saltProof: signEntitlementProof({
          uid: caller.uid,
          planId,
          txnid: resolvedTxnId,
          mihpayid: paymentId,
          oneTimeDownloadsUsed,
          expiresAt,
        }),
        paidAmountInr: plan.priceInr,
        expiresAt,
        oneTimeDownloadsUsed,
        verifiedAt: purchasedAt,
      };

      await upsertFirestoreEntitlement(caller.uid, caller.idToken, entitlement);
      await patchFirestoreSubscription(caller.uid, caller.idToken, subscription);
      issuedOrder.callbackVerified = true;
      issuedOrder.mihpayid = paymentId;

      res.json({ ok: true, subscription, entitlement });
    } catch (err) {
      console.error('[Payments] Legacy PayU callback verify error:', err instanceof Error ? err.message : err);
      res.status(500).json({ ok: false, errorCode: 'VERIFY_FAILED' });
    }
  });

  // Poll PayU Payment Link status via OAuth Verify API (while PayU Payment Link tab completes)
  app.get('/api/payments/payu/status', async (req: Request, res: Response) => {
    const caller = await verifyFirebaseCaller(req);
    if (!caller) {
      res.status(401).json({ ok: false, errorCode: 'AUTH_REQUIRED', reason: 'Sign-in required.' });
      return;
    }

    const txnid = String(req.query.txnid || '').trim();
    if (!txnid) {
      res.status(404).json({ ok: false, errorCode: 'TXN_NOT_FOUND', reason: 'TxnID not found' });
      return;
    }

    const order = issuedPayuOrders.get(txnid);
    if (!order) {
      res.status(404).json({ ok: false, errorCode: 'TXN_NOT_FOUND', reason: 'TxnID not found' });
      return;
    }

    if (order.uid !== caller.uid) {
      res.status(403).json({ ok: false, errorCode: 'FORBIDDEN', reason: 'Order belongs to a different account.' });
      return;
    }

    if (!order.callbackVerified) {
      const payuConfig = getPayuConfig();
      const verifyCheck = await verifyPayuPaymentLinkWithOAuth(
        payuConfig,
        order.invoiceNumber,
        order.amountInr,
        order.paymentLink
      );
      if (verifyCheck.ok) {
        order.callbackReceived = true;
        order.callbackVerified = true;
        order.mihpayid = verifyCheck.mihpayid;
        order.callbackReason = undefined;
        order.callbackDetail = undefined;
        rememberIssuedPayuOrder(order);
      } else if (
        verifyCheck.reason !== 'Payment pending on PayU' &&
        verifyCheck.reason !== 'PayU Payment Links Verify unreachable'
      ) {
        order.callbackReceived = true;
        order.callbackVerified = false;
        order.callbackReason = verifyCheck.reason;
        order.callbackDetail = verifyCheck.detail;
        rememberIssuedPayuOrder(order);
      }
    }

    res.json({
      ok: true,
      txnid: order.txnid,
      invoiceNumber: order.invoiceNumber,
      paymentLink: order.paymentLink,
      callbackReceived: Boolean(order.callbackReceived),
      callbackVerified: Boolean(order.callbackVerified),
      reason: order.callbackReason || null,
      detail: order.callbackDetail || null,
      mihpayid: order.mihpayid || null,
      planId: order.planId,
      method: order.paymentMethod,
      orderToken: order.orderToken,
    });
  });

  // -------------------------------------------------------------------------
  // PAYMENTS: Verify PayU Payment Link via OAuth Verify API & Set Entitlement kundliPDF = true
  // -------------------------------------------------------------------------
  app.post('/api/payments/verify', async (req: Request, res: Response) => {
    try {
      const caller = await verifyFirebaseCaller(req);
      if (!caller) {
        res.status(401).json({
          ok: false,
          errorCode: 'AUTH_REQUIRED',
          reason: 'Sign-in required to verify PayU payment.',
        });
        return;
      }

      const {
        planId,
        orderId,
        txnid,
        invoiceNumber,
        paymentMethod,
        orderToken,
      } = req.body as {
        planId?: PlanId;
        orderId?: string;
        txnid?: string;
        invoiceNumber?: string;
        paymentMethod?: PaymentMethodId;
        orderToken?: string;
      };

      if (planId !== 'monthly' && planId !== 'yearly' && planId !== 'lifetime') {
        res.status(400).json({ ok: false, errorCode: 'INVALID_PLAN', reason: 'Invalid plan selected.' });
        return;
      }

      const validMethod: PaymentMethodId =
        paymentMethod === 'payu_upi' ||
        paymentMethod === 'payu_card' ||
        paymentMethod === 'payu_nb' ||
        paymentMethod === 'payu'
          ? paymentMethod
          : 'payu_upi';

      const payuConfig = getPayuConfig();
      if (!payuConfig.clientId || !payuConfig.clientSecret) {
        res.status(400).json({
          ok: false,
          errorCode: 'OAUTH_CREDENTIALS_MISSING',
          reason: 'PayU OAuth credentials missing',
          detail: 'PAYU_CLIENT_ID and PAYU_CLIENT_SECRET are missing or not configured on server.',
        });
        return;
      }

      const resolvedTxnId = (invoiceNumber || txnid || orderId || '').trim();
      if (!resolvedTxnId || resolvedTxnId.length > 80) {
        res.status(400).json({
          ok: false,
          errorCode: 'TXN_NOT_FOUND',
          reason: 'TxnID not found',
          detail: 'Missing or invalid PayU invoice / transaction ID.',
        });
        return;
      }

      const planDef = PLAN_CATALOG[planId];
      const amountInr = planDef.priceInr;
      const issuedOrder = issuedPayuOrders.get(resolvedTxnId);

      if (issuedOrder && issuedOrder.uid !== caller.uid) {
        res.status(403).json({
          ok: false,
          errorCode: 'FORBIDDEN',
          reason: 'Transaction belongs to another user account.',
        });
        return;
      }

      const expectedOrderToken = signOrderToken(caller.uid, planId, resolvedTxnId, amountInr);
      const tokenMatches =
        typeof orderToken === 'string' && safeEqualHex(expectedOrderToken, orderToken);

      if (!issuedOrder && !tokenMatches) {
        res.status(404).json({
          ok: false,
          errorCode: 'TXN_NOT_FOUND',
          reason: 'TxnID not found',
          detail: `Transaction ID "${resolvedTxnId}" was not found.`,
        });
        return;
      }

      if (!tokenMatches) {
        res.status(402).json({
          ok: false,
          errorCode: 'ORDER_TOKEN_MISMATCH',
          reason: 'PayU OAuth authentication failed',
          detail: 'Order verification token mismatch.',
        });
        return;
      }

      // Verify payment link status via PayU Payment Links Verify API using OAuth token
      const oauthResult = await verifyPayuPaymentLinkWithOAuth(
        payuConfig,
        resolvedTxnId,
        amountInr,
        issuedOrder?.paymentLink
      );
      if (!oauthResult.ok) {
        res.status(oauthResult.statusCode || 402).json({
          ok: false,
          errorCode: 'PAYU_VERIFY_FAILED',
          reason: oauthResult.reason,
          detail: oauthResult.detail,
        });
        return;
      }

      const resolvedPaymentId = oauthResult.mihpayid || `payu_${resolvedTxnId}`;

      const userDoc = await fetchFirestoreUserDoc(caller.uid, caller.idToken);
      if (!userDoc || !userDoc.dob || !userDoc.birthTime) {
        res.status(400).json({
          ok: false,
          errorCode: 'PROFILE_REQUIRED',
          reason: 'Save your birth details first to activate plan and unlock PDF.',
        });
        return;
      }

      const nowMs = Date.now();
      const purchasedAt = new Date(nowMs).toISOString();
      const expiresAt =
        planDef.durationDays !== null
          ? new Date(nowMs + planDef.durationDays * 86400000).toISOString()
          : null;

      const oneTimeDownloadsUsed = 0;
      const serverProof = signSubscriptionProof(
        caller.uid,
        planId,
        resolvedTxnId,
        resolvedPaymentId,
        expiresAt,
        oneTimeDownloadsUsed
      );

      const subscription: UserSubscription = {
        planId,
        status: 'active',
        paidAmountInr: amountInr,
        purchasedAt,
        expiresAt,
        orderId: resolvedTxnId,
        paymentId: resolvedPaymentId,
        paymentMethod: validMethod,
        oneTimeDownloadsUsed,
        serverProof,
      };

      const entitlement: UserEntitlement = {
        userId: caller.uid,
        kundliPDF: true,
        paymentStatus: 'SUCCESS',
        planId,
        txnid: resolvedTxnId,
        mihpayid: resolvedPaymentId,
        payuSaltVerified: true,
        saltProof: signEntitlementProof({
          uid: caller.uid,
          planId,
          txnid: resolvedTxnId,
          mihpayid: resolvedPaymentId,
          oneTimeDownloadsUsed,
          expiresAt,
        }),
        paidAmountInr: amountInr,
        expiresAt,
        oneTimeDownloadsUsed,
        verifiedAt: purchasedAt,
      };

      await upsertFirestoreEntitlement(caller.uid, caller.idToken, entitlement);
      await patchFirestoreSubscription(caller.uid, caller.idToken, subscription);

      res.json({
        ok: true,
        subscription,
        entitlement,
        verifiedOAuth: true,
        paymentLinkVerified: true,
        payuEnv: payuConfig.env,
      });
    } catch (err) {
      console.error('[Payments] PayU OAuth Payment Link verify error:', err instanceof Error ? err.message : err);
      res.status(500).json({
        ok: false,
        errorCode: 'VERIFY_FAILED',
        reason: err instanceof Error ? err.message : 'PayU Payment Link OAuth verification error.',
      });
    }
  });

  // -------------------------------------------------------------------------
  // PDF GENERATION: Secure Server Function checking users/{uid}/entitlements
  // -------------------------------------------------------------------------
  async function generateKundliPDF(params: {
    uid: string;
    idToken: string;
    reportType: PdfReportType;
    requestedLanguage?: LanguageMode;
  }): Promise<
    | {
        ok: true;
        pdfBuffer: Buffer;
        wordCount: number;
        filename: string;
      }
    | {
        ok: false;
        status: number;
        errorCode: string;
        message: string;
      }
  > {
    const { uid, idToken, reportType, requestedLanguage } = params;

    // 1. FIRST check Firestore users/{uid}/entitlements
    const entitlement = await fetchFirestoreEntitlement(uid, idToken);
    if (
      !entitlement ||
      entitlement.userId !== uid ||
      entitlement.kundliPDF !== true ||
      entitlement.paymentStatus !== 'SUCCESS' ||
      entitlement.payuSaltVerified !== true
    ) {
      return {
        ok: false,
        status: 402,
        errorCode: 'PAYMENT_REQUIRED',
        message: 'Payment Required',
      };
    }

    const used =
      typeof entitlement.oneTimeDownloadsUsed === 'number'
        ? entitlement.oneTimeDownloadsUsed
        : 0;

    const expectedProof = signEntitlementProof({
      uid,
      planId: entitlement.planId,
      txnid: entitlement.txnid || '',
      mihpayid: entitlement.mihpayid || '',
      oneTimeDownloadsUsed: used,
      expiresAt: entitlement.expiresAt ?? null,
    });

    if (!entitlement.saltProof || !safeEqualHex(expectedProof, entitlement.saltProof)) {
      return {
        ok: false,
        status: 402,
        errorCode: 'PAYMENT_REQUIRED',
        message: 'Payment Required',
      };
    }

    const access = canPlanDownloadReport(
      entitlement.planId,
      'active',
      reportType,
      entitlement.expiresAt
    );

    if (!access.allowed) {
      const errorMap: Record<string, string> = {
        free: 'PAYMENT_REQUIRED',
        upgrade_needed: 'UPGRADE_REQUIRED',
        expired: 'PLAN_EXPIRED',
      };
      return {
        ok: false,
        status: 402,
        errorCode: errorMap[access.reason] || 'PAYMENT_REQUIRED',
        message: 'Payment Required',
      };
    }

    // 2. Verify user profile and valid non-empty user name (never generate PDF without name)
    const userDoc = await fetchFirestoreUserDoc(uid, idToken);
    const cleanName = typeof userDoc?.name === 'string' ? userDoc.name.trim() : '';
    if (!cleanName || cleanName.toLowerCase() === 'seeker') {
      return {
        ok: false,
        status: 400,
        errorCode: 'NAME_REQUIRED',
        message: 'Apna Poora Naam likho',
      };
    }

    if (!userDoc || !userDoc.dob || !userDoc.birthTime) {
      return {
        ok: false,
        status: 400,
        errorCode: 'PROFILE_REQUIRED',
        message: 'Birth details required',
      };
    }

    const resolvedLang: LanguageMode =
      requestedLanguage === 'Hindi' ||
      requestedLanguage === 'English' ||
      requestedLanguage === 'Hinglish'
        ? requestedLanguage
        : userDoc.language === 'Hindi' ||
          userDoc.language === 'English' ||
          userDoc.language === 'Hinglish'
        ? userDoc.language
        : 'English';

    const resolvedGoal: GoalType =
      userDoc.goal === 'Paisa' ||
      userDoc.goal === 'Career' ||
      userDoc.goal === 'Love' ||
      userDoc.goal === 'Health' ||
      userDoc.goal === 'Study'
        ? userDoc.goal
        : 'Career';

    const { pdfBuffer, wordCount } = await generateNakshatraPdfBuffer({
      name: cleanName,
      dob: userDoc.dob,
      birthTime: userDoc.birthTime,
      birthPlace: userDoc.birthPlace || 'India',
      lat: typeof userDoc.birthCityLat === 'number' ? userDoc.birthCityLat : 28.6139,
      lon: typeof userDoc.birthCityLon === 'number' ? userDoc.birthCityLon : 77.209,
      tzOffset: typeof userDoc.birthTzOffset === 'number' ? userDoc.birthTzOffset : 5.5,
      language: resolvedLang,
      goal: resolvedGoal,
      beadsCompleted: typeof userDoc.beadsCompleted === 'number' ? userDoc.beadsCompleted : 0,
      streak: typeof userDoc.streak === 'number' ? userDoc.streak : 0,
      reportType,
    });

    const safeSlug =
      cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'kundli';

    return {
      ok: true,
      pdfBuffer,
      wordCount,
      filename: `NakshatraLive-${safeSlug}-${reportType}.pdf`,
    };
  }

  app.post('/api/pdf/generate', async (req: Request, res: Response) => {
    try {
      const caller = await verifyFirebaseCaller(req);
      if (!caller) {
        res.status(401).json({
          ok: false,
          errorCode: 'PAYMENT_REQUIRED',
          message: 'Payment Required',
        });
        return;
      }

      const { reportType, language: requestedLanguage } = req.body as {
        reportType?: PdfReportType;
        language?: LanguageMode;
      };

      const validReportType: PdfReportType =
        reportType === 'kundli' ||
        reportType === '30day' ||
        reportType === '365day' ||
        reportType === 'yearly'
          ? reportType
          : 'kundli';

      const result = await generateKundliPDF({
        uid: caller.uid,
        idToken: caller.idToken,
        reportType: validReportType,
        requestedLanguage,
      });

      if (!result.ok) {
        res.status(result.status).json({
          ok: false,
          errorCode: result.errorCode,
          message: result.message,
        });
        return;
      }

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
      res.setHeader('X-Summary-Word-Count', String(result.wordCount));
      res.send(result.pdfBuffer);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'NAME_REQUIRED') {
        res.status(400).json({
          ok: false,
          errorCode: 'NAME_REQUIRED',
          message: 'Apna Poora Naam likho',
        });
        return;
      }
      console.error('[PDF] generate error:', msg || err);
      res.status(500).json({ ok: false, errorCode: 'PDF_GENERATION_FAILED' });
    }
  });

  // -------------------------------------------------------------------------
  // NAKSHATRA SAATHI VOICE: Free Gemini TTS (Charon deep slow male voice)
  // -------------------------------------------------------------------------
  app.post('/api/saathi/tts', async (req: Request, res: Response) => {
    try {
      const caller = await verifyFirebaseCaller(req);
      if (!caller) {
        res.status(401).json({ ok: false, message: 'Voice thodi der me aayegi' });
        return;
      }

      if (!ttsAi) {
        res.status(503).json({ ok: false, message: 'Voice thodi der me aayegi' });
        return;
      }

      const { text, language } = req.body as {
        text?: string;
        language?: SupportedLang;
      };

      const cleanedText = String(text || '')
        .replace(/[*#,{}"]/g, ' ')
        .replace(/[`~|<>[\]()]/g, ' ')
        .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 750);

      if (!cleanedText) {
        res.status(400).json({ ok: false, message: 'Voice thodi der me aayegi' });
        return;
      }

      const langDirective =
        language === 'Hindi'
          ? 'Speak slowly and calmly in natural Hindi using a deep, warm, soothing male voice with gentle human pauses between sentences'
          : language === 'Hinglish'
          ? 'Speak slowly and calmly in natural Indian Hinglish using a deep, warm, soothing male voice with gentle human pauses between sentences'
          : 'Speak slowly and calmly in natural Indian English using a deep, warm, soothing male voice with gentle human pauses between sentences';

      const ttsPrompt = `${langDirective}: ${cleanedText}`;

      let responseAudioPart: { data?: string; mimeType?: string } | undefined;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const ttsResponse = await ttsAi.models.generateContent({
            model: GEMINI_SAATHI_TTS_MODEL,
            contents: [{ role: 'user', parts: [{ text: ttsPrompt }] }],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: GEMINI_SAATHI_VOICE },
                },
              },
            },
          });
          responseAudioPart = ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData;
          if (responseAudioPart?.data) {
            break;
          }
        } catch (attemptErr) {
          if (attempt === 0) {
            await new Promise((r) => setTimeout(r, 700));
            continue;
          }
          throw attemptErr;
        }
      }

      if (!responseAudioPart?.data) {
        res.status(503).json({ ok: false, message: 'Voice thodi der me aayegi' });
        return;
      }

      const rawBuf = Buffer.from(responseAudioPart.data, 'base64');
      if (rawBuf.length < 32) {
        res.status(503).json({ ok: false, message: 'Voice thodi der me aayegi' });
        return;
      }

      const mime = (responseAudioPart.mimeType || '').toLowerCase();
      const isRiffWav = rawBuf.length >= 12 && rawBuf.subarray(0, 4).toString('ascii') === 'RIFF';
      const isMp3 = mime.includes('mpeg') || mime.includes('mp3');

      let outBuf: Buffer = rawBuf;
      let outContentType = 'audio/wav';

      if (isMp3) {
        outContentType = 'audio/mpeg';
      } else if (!isRiffWav) {
        const rateMatch = mime.match(/rate=(\d+)/);
        const sampleRate = rateMatch ? Math.max(8000, Math.min(48000, Number(rateMatch[1]))) : 24000;
        outBuf = wrapPcmAsWav(rawBuf, sampleRate, 1, 16);
      }

      res.setHeader('Content-Type', outContentType);
      res.setHeader('Content-Length', String(outBuf.length));
      res.setHeader('Cache-Control', 'no-store');
      res.send(outBuf);
    } catch (err) {
      console.error('[Saathi TTS] error:', err instanceof Error ? err.message : 'TTS failure');
      res.status(503).json({ ok: false, message: 'Voice thodi der me aayegi' });
    }
  });

  // -------------------------------------------------------------------------
  // NAKSHATRA SAATHI LIVE CHAT: mirrors netlify/functions/saathi-chat.js for preview
  // -------------------------------------------------------------------------
  app.post('/.netlify/functions/saathi-chat', async (req: Request, res: Response) => {
    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    const noKeyError = 'गुरु जी अभी व्यस्त हैं, थोड़ी देर बाद पूछें';
    if (!geminiKey) {
      res.status(503).json({ error: noKeyError });
      return;
    }
    try {
      const { question, history, context } = req.body as {
        question?: string;
        history?: Array<{ role: string; text: string }>;
        context?: Record<string, unknown>;
      };
      const cleanQuestion = String(question || '').trim().slice(0, 500);
      if (!cleanQuestion) {
        res.status(400).json({ error: noKeyError });
        return;
      }
      const ctxLines = context
        ? Object.entries(context)
            .filter(([, v]) => v !== undefined && v !== null && v !== '')
            .map(([k, v]) => `${k}: ${v}`)
            .join('\n')
        : '';
      const contents = [
        ...(Array.isArray(history) ? history.slice(-6) : []).map((turn) => ({
          role: turn.role === 'user' ? 'user' : 'model',
          parts: [{ text: String(turn.text || '').slice(0, 1000) }],
        })),
        {
          role: 'user',
          parts: [{ text: ctxLines ? `${ctxLines}\n\nUser ka sawal: ${cleanQuestion}` : cleanQuestion }],
        },
      ];
      const geminiResp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: {
              parts: [
                {
                  text: 'Tum Nakshatra Saathi ho, ek gyani astro guru dost. Hinglish/Hindi me jawab do, jis bhasha me user likhe usi me. Jawab 3-4 chhoti line me, garam aur personal. User ke Nakshatra ka naam lekar baat karo. Lamba lecture, darane wali baat, maut/bimari ki bhavishyavani kabhi mat karo. Ant me ek chhota upay ya salah do.',
                },
              ],
            },
            contents,
            generationConfig: { temperature: 0.8, maxOutputTokens: 300 },
          }),
        }
      );
      if (!geminiResp.ok) {
        res.status(502).json({ error: noKeyError });
        return;
      }
      const geminiData = (await geminiResp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const reply =
        geminiData.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join(' ').trim() || '';
      if (!reply) {
        res.status(502).json({ error: noKeyError });
        return;
      }
      res.json({ reply });
    } catch {
      res.status(502).json({ error: noKeyError });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NakshatraLive server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();

