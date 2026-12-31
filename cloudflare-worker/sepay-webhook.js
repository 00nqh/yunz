/**
 * Vân Điệp Các — SePay Webhook -> Firebase Firestore Auto-Delivery Worker
 *
 * Zero-dependency Cloudflare Worker (runs on the free tier: 100,000 req/day).
 * Receives SePay incoming bank transfer webhooks, verifies the API key in constant time,
 * re-computes authoritative prices from Firestore /samples (blocking price tampering),
 * reads secret delivery assets from /sampleVault/{sampleId}, and marks the buyer's
 * /paymentSessions/{sessionId} as "paid" so the web app unlocks the purchased codes instantly.
 *
 * Required Cloudflare Worker Secrets (set via `wrangler secret put` or Dashboard -> Settings -> Variables):
 *   - SEPAY_WEBHOOK_API_KEY       : Shared API Key configured in SePay Webhook (Authorization: Apikey <KEY>)
 *   - FIREBASE_CLIENT_EMAIL       : Google Service Account client_email (e.g. sepay-bot@...iam.gserviceaccount.com)
 *   - FIREBASE_PRIVATE_KEY        : Google Service Account private_key PEM ("-----BEGIN PRIVATE KEY-----\n...")
 *
 * Pre-configured vars (in wrangler.toml):
 *   - FIREBASE_PROJECT_ID         : gen-lang-client-0435351120
 *   - FIREBASE_DATABASE_ID        : ai-studio-vnipcctngnhluqua-607c5916-cac1-4396-8d95-7906cfb7818d
 */

const TOKEN_AUDIENCE = 'https://oauth2.googleapis.com/token';
const FIRESTORE_SCOPE = 'https://www.googleapis.com/auth/datastore';
const MIN_PAYMENT_VND = 1000;
const PRIVACY_FEE_VND = 10000;

let cachedAccessToken = '';
let cachedAccessTokenExp = 0;

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function timingSafeEqualString(a, b) {
  const enc = new TextEncoder();
  const bufA = enc.encode(String(a || ''));
  const bufB = enc.encode(String(b || ''));
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < bufA.length; i++) {
    diff |= bufA[i] ^ bufB[i];
  }
  return diff === 0;
}

function verifySepayAuthHeader(request, expectedApiKey) {
  if (!expectedApiKey) return false;
  const auth = (request.headers.get('authorization') || '').trim();
  const match = auth.match(/^(?:Apikey|Bearer)\s+(.+)$/i);
  if (!match || !match[1]) return false;
  return timingSafeEqualString(match[1].trim(), expectedApiKey.trim());
}

function extractPaymentCode(content, explicitCode) {
  const candidates = [explicitCode, content];
  const strictRegex = /\b(VDC[A-Z0-9]{5,12})\b/i;
  const looseRegex = /(VDC[A-Z0-9]{5,12})/i;
  for (const raw of candidates) {
    const str = String(raw || '').trim();
    if (!str) continue;
    const m1 = str.match(strictRegex);
    if (m1 && m1[1]) return m1[1].toUpperCase();
    const m2 = str.match(looseRegex);
    if (m2 && m2[1]) return m2[1].toUpperCase();
  }
  return '';
}

function isZaloPayTransfer(payload) {
  if (!payload || typeof payload !== 'object') return false;
  const candidates = [
    payload.content,
    payload.description,
    payload.gateway,
    payload.subAccount,
    payload.referenceCode,
  ];
  // Matches ZALOPAY, ZALO PAY, ZLP, and ZION (Công ty CP ZION — legal operator of ZaloPay in NAPAS/MB Bank)
  const zaloRegex = /(?:ZALOPAY|ZALO[\s._-]*PAY|\bZLP\b|\bZION\b)/i;
  for (const raw of candidates) {
    const cleaned = String(raw || '')
      .replace(/\bVDC[A-Z0-9]{5,12}\b/gi, ' ')
      .trim();
    if (!cleaned) continue;
    if (zaloRegex.test(cleaned)) {
      return true;
    }
  }
  return false;
}

function base64UrlEncode(input) {
  const bytes =
    typeof input === 'string' ? new TextEncoder().encode(input) : new Uint8Array(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function pemToArrayBuffer(pem) {
  const normalized = String(pem || '')
    .replace(/\\n/g, '\n')
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function getGoogleAccessToken(env) {
  const nowSec = Math.floor(Date.now() / 1000);
  if (cachedAccessToken && nowSec < cachedAccessTokenExp - 120) {
    return cachedAccessToken;
  }

  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: env.FIREBASE_CLIENT_EMAIL,
      scope: FIRESTORE_SCOPE,
      aud: TOKEN_AUDIENCE,
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );
  const signingInput = `${header}.${claim}`;

  const cryptoKey = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(env.FIREBASE_PRIVATE_KEY),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    new TextEncoder().encode(signingInput)
  );
  const jwt = `${signingInput}.${base64UrlEncode(signature)}`;

  const tokenRes = await fetch(TOKEN_AUDIENCE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text();
    throw new Error(`Google OAuth token error (${tokenRes.status}): ${errText}`);
  }
  const tokenJson = await tokenRes.json();
  cachedAccessToken = tokenJson.access_token;
  cachedAccessTokenExp = nowSec + Number(tokenJson.expires_in || 3600);
  return cachedAccessToken;
}

function firestoreBaseUrl(env) {
  const projectId = env.FIREBASE_PROJECT_ID;
  const databaseId = env.FIREBASE_DATABASE_ID || '(default)';
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents`;
}

function fromFirestoreValue(val) {
  if (!val || typeof val !== 'object') return null;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    const arr = val.arrayValue && Array.isArray(val.arrayValue.values)
      ? val.arrayValue.values
      : [];
    return arr.map(fromFirestoreValue);
  }
  if ('mapValue' in val) {
    const out = {};
    const fields = (val.mapValue && val.mapValue.fields) || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = fromFirestoreValue(v);
    }
    return out;
  }
  return null;
}

function fromFirestoreDoc(docObj) {
  if (!docObj || !docObj.fields) return null;
  const out = {};
  for (const [k, v] of Object.entries(docObj.fields)) {
    out[k] = fromFirestoreValue(v);
  }
  const parts = String(docObj.name || '').split('/');
  out._docId = parts[parts.length - 1] || '';
  return out;
}

function toFirestoreValue(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    if (Number.isInteger(val)) return { integerValue: String(val) };
    return { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(toFirestoreValue) } };
  }
  if (typeof val === 'object') {
    const fields = {};
    for (const [k, v] of Object.entries(val)) {
      fields[k] = toFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

async function getFirestoreDoc(env, token, docPath) {
  const res = await fetch(`${firestoreBaseUrl(env)}/${docPath}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Firestore GET ${docPath} failed (${res.status})`);
  }
  return fromFirestoreDoc(await res.json());
}

async function findPaymentSessionByCode(env, token, paymentCode) {
  const res = await fetch(`${firestoreBaseUrl(env)}:runQuery`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'paymentSessions' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'paymentCode' },
            op: 'EQUAL',
            value: { stringValue: paymentCode },
          },
        },
        limit: 1,
      },
    }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Firestore runQuery failed (${res.status}): ${errText}`);
  }
  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length === 0 || !rows[0].document) {
    return null;
  }
  return fromFirestoreDoc(rows[0].document);
}

async function patchFirestoreDoc(env, token, docPath, fieldsObj) {
  const params = new URLSearchParams();
  const fsFields = {};
  for (const [k, v] of Object.entries(fieldsObj)) {
    params.append('updateMask.fieldPaths', k);
    if (k === 'updatedAt' && typeof v === 'string') {
      fsFields[k] = { timestampValue: v };
    } else {
      fsFields[k] = toFirestoreValue(v);
    }
  }
  const res = await fetch(`${firestoreBaseUrl(env)}/${docPath}?${params.toString()}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fields: fsFields }),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Firestore PATCH ${docPath} failed (${res.status}): ${errText}`);
  }
  return res.json();
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/health')) {
      return jsonResponse({
        ok: true,
        service: 'van-diep-cac-sepay-webhook',
        configured: Boolean(
          env.SEPAY_WEBHOOK_API_KEY &&
            env.FIREBASE_CLIENT_EMAIL &&
            env.FIREBASE_PRIVATE_KEY &&
            env.FIREBASE_PROJECT_ID
        ),
      });
    }

    if (request.method !== 'POST') {
      return jsonResponse({ ok: false, error: 'Method Not Allowed' }, 405);
    }

    if (!verifySepayAuthHeader(request, env.SEPAY_WEBHOOK_API_KEY)) {
      return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
    }

    let payload;
    try {
      payload = await request.json();
    } catch {
      return jsonResponse({ ok: false, error: 'Invalid JSON payload' }, 400);
    }

    // Only accept incoming bank transfers
    if (String(payload.transferType || '').toLowerCase() !== 'in') {
      return jsonResponse({ ok: true, ignored: 'not_incoming_transfer' });
    }

    const paymentCode = extractPaymentCode(payload.content, payload.code);
    if (!paymentCode) {
      return jsonResponse({ ok: true, ignored: 'no_payment_code' });
    }

    const transferAmount = Math.round(Number(payload.transferAmount) || 0);
    if (transferAmount < MIN_PAYMENT_VND) {
      return jsonResponse({ ok: true, ignored: 'amount_too_small' });
    }

    try {
      const token = await getGoogleAccessToken(env);
      const session = await findPaymentSessionByCode(env, token, paymentCode);
      if (!session) {
        return jsonResponse({ ok: true, ignored: 'session_not_found', paymentCode });
      }
      if (session.status !== 'pending') {
        return jsonResponse({ ok: true, ignored: 'already_processed', paymentCode });
      }

      const nowIso = new Date().toISOString();
      const sepayTxId = String(payload.id || payload.referenceCode || '').slice(0, 80);
      const transferOrderDetails = {
        paidAmountVnd: transferAmount,
        transferDate: String(payload.transactionDate || nowIso).slice(0, 60),
        transferGateway: String(payload.gateway || '').slice(0, 60),
        transferContent: String(payload.content || '').slice(0, 400),
        transferDescription: String(payload.description || '').slice(0, 500),
        transferRef: sepayTxId,
      };

      // Block ZaloPay transfers strictly: DO NOT read /sampleVault and DO NOT deliver any codes!
      if (isZaloPayTransfer(payload)) {
        await patchFirestoreDoc(env, token, `paymentSessions/${encodeURIComponent(session._docId)}`, {
          status: 'rejected_zalopay',
          paidAmountVnd: transferAmount,
          sepayTxId,
          deliveredItems: [],
          updatedAt: nowIso,
        });

        if (session.orderId && typeof session.orderId === 'string') {
          try {
            await patchFirestoreDoc(env, token, `orders/${encodeURIComponent(session.orderId)}`, {
              ...transferOrderDetails,
              status: 'cancelled',
              transferMethod: 'ZaloPay (Bị từ chối)',
            });
          } catch {
            // Non-fatal
          }
        }

        return jsonResponse({
          ok: true,
          fulfilled: false,
          rejected: 'zalopay_prohibited',
          sessionId: session._docId,
          paymentCode,
          paidAmountVnd: transferAmount,
        });
      }

      // Re-compute authoritative expected total strictly from each sample's entered price in Firestore /samples
      // while honoring active time-windowed bulk discount events from /events/active (anti-tampering!)
      const sampleIds = Array.isArray(session.sampleIds)
        ? session.sampleIds.filter((id) => typeof id === 'string' && id.length > 0).slice(0, 30)
        : [];

      const [eventDoc, ...rawSampleDocs] = await Promise.all([
        getFirestoreDoc(env, token, 'events/active').catch(() => null),
        ...sampleIds.map((sampleId) =>
          getFirestoreDoc(env, token, `samples/${encodeURIComponent(sampleId)}`)
        ),
      ]);

      const loadedSamples = [];
      for (let i = 0; i < sampleIds.length; i++) {
        const sampleDoc = rawSampleDocs[i];
        if (sampleDoc) {
          const priceK = Math.floor(Number(sampleDoc.price) || 0);
          if (priceK <= 0) {
            return jsonResponse({
              ok: false,
              reason: 'unpriced_sample',
              paymentCode,
              sampleId: sampleIds[i],
            });
          }
          loadedSamples.push(sampleDoc);
        }
      }

      const parsedCreatedMs = session.createdAt ? Date.parse(String(session.createdAt)) : NaN;
      const evalTimeMs = Number.isFinite(parsedCreatedMs) && parsedCreatedMs > 0
        ? parsedCreatedMs
        : Date.now();

      const eventWindowOpen = Boolean(
        eventDoc &&
          eventDoc.enabled === true &&
          (eventDoc.mode === 'bulk_discount' || eventDoc.mode === 'both') &&
          Number(eventDoc.startAtMs) > 0 &&
          evalTimeMs >= Number(eventDoc.startAtMs) &&
          evalTimeMs <= Number(eventDoc.endAtMs)
      );

      const classifyBucket = (cat) => {
        const c = String(cat || '').trim().toLowerCase();
        if (c === 'pj' || c === 'project') return 'pj';
        if (c === 'intro') return 'intro';
        return 'skill';
      };

      let introCount = 0;
      let pjCount = 0;
      for (const sDoc of loadedSamples) {
        const b = classifyBucket(sDoc.category);
        if (b === 'intro') introCount += 1;
        else if (b === 'pj') pjCount += 1;
      }

      const applyTierPrice = (origK, enabled, qualifyingQty, rawMinQty, rawFromK, rawToK, rawScope) => {
        if (!enabled || origK <= 0) return origK;
        const minQty = Math.max(1, Math.floor(Number(rawMinQty) || 1));
        if (qualifyingQty < minQty) return origK;
        const toK = Math.floor(Number(rawToK) || 0);
        if (toK < 1) return origK;
        if (rawScope === 'flat_price') {
          return origK > toK ? toK : origK;
        }
        const fromK = Math.floor(Number(rawFromK) || 0);
        if (fromK < 1) return origK;
        if (rawScope === 'amount_off') {
          return origK >= fromK && origK > toK ? origK - toK : origK;
        }
        if (toK >= fromK) return origK;
        if (rawScope === 'min_price') {
          return origK >= fromK ? Math.min(origK, toK) : origK;
        }
        return origK === fromK ? toK : origK;
      };

      let authoritativeVnd = 0;
      for (const sampleDoc of loadedSamples) {
        const origK = Math.floor(Number(sampleDoc.price) || 0);
        let effectiveK = origK;
        if (eventWindowOpen && eventDoc) {
          const bucket = classifyBucket(sampleDoc.category);
          if (bucket === 'pj') {
            effectiveK = applyTierPrice(
              origK,
              eventDoc.pjDiscountEnabled === true,
              pjCount,
              eventDoc.pjDiscountMinQty,
              eventDoc.pjDiscountFromPriceK,
              eventDoc.pjDiscountToPriceK,
              eventDoc.pjDiscountScope || 'flat_price'
            );
          } else if (bucket === 'intro') {
            effectiveK = applyTierPrice(
              origK,
              eventDoc.introDiscountEnabled === true,
              introCount,
              eventDoc.introDiscountMinQty,
              eventDoc.introDiscountFromPriceK,
              eventDoc.introDiscountToPriceK,
              eventDoc.introDiscountScope || 'flat_price'
            );
          } else {
            effectiveK = applyTierPrice(
              origK,
              eventDoc.skillDiscountEnabled !== false,
              loadedSamples.length,
              eventDoc.discountMinQty,
              eventDoc.discountFromPriceK,
              eventDoc.discountToPriceK,
              eventDoc.discountScope || 'flat_price'
            );
          }
        }
        authoritativeVnd += effectiveK * 1000;
      }
      if (loadedSamples.length > 0) {
        authoritativeVnd += PRIVACY_FEE_VND;
      }

      const expectedAmountVnd = Math.max(
        Math.round(Number(session.amountVnd) || 0),
        authoritativeVnd
      );

      if (expectedAmountVnd < MIN_PAYMENT_VND || transferAmount < expectedAmountVnd) {
        if (session.orderId && typeof session.orderId === 'string') {
          try {
            await patchFirestoreDoc(env, token, `orders/${encodeURIComponent(session.orderId)}`, {
              ...transferOrderDetails,
              transferMethod: 'Chuyển thiếu tiền (SePay)',
            });
          } catch {
            // Non-fatal
          }
        }
        return jsonResponse({
          ok: false,
          reason: 'insufficient_amount',
          paymentCode,
          expectedAmountVnd,
          transferAmount,
        });
      }

      // Fetch secret delivery assets from Admin-only /sampleVault/{sampleId}
      const deliveredItems = [];
      for (const sampleDoc of loadedSamples) {
        const sid = sampleDoc._docId || sampleDoc.id;
        const vault = await getFirestoreDoc(env, token, `sampleVault/${encodeURIComponent(sid)}`);
        deliveredItems.push({
          sampleId: sid,
          code: String(sampleDoc.code || '#S01'),
          title: String(sampleDoc.title || 'Mẫu Code'),
          qrUrls: Array.isArray(vault?.qrUrls) ? vault.qrUrls : [],
          drvUrl: String(vault?.drvUrl || ''),
          deliveryNote: String(vault?.deliveryNote || ''),
        });
      }

      await patchFirestoreDoc(env, token, `paymentSessions/${encodeURIComponent(session._docId)}`, {
        status: 'paid',
        paidAmountVnd: transferAmount,
        sepayTxId,
        deliveredItems,
        updatedAt: nowIso,
      });

      if (session.orderId && typeof session.orderId === 'string') {
        try {
          await patchFirestoreDoc(env, token, `orders/${encodeURIComponent(session.orderId)}`, {
            ...transferOrderDetails,
            status: 'completed',
            transferMethod: 'VietQR / SePay',
          });
        } catch {
          // Non-fatal: paymentSession is already fulfilled
        }
      }

      return jsonResponse({
        ok: true,
        fulfilled: true,
        sessionId: session._docId,
        paymentCode,
        paidAmountVnd: transferAmount,
        deliveredCount: deliveredItems.length,
      });
    } catch (err) {
      return jsonResponse(
        {
          ok: false,
          error: err instanceof Error ? err.message : 'Internal webhook error',
        },
        500
      );
    }
  },
};
