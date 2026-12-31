import type { PavilionEvent, PavilionSettings, SampleItem } from '../types';
import { calculateCheckoutPricingBreakdown } from './pavilionEvent';

export interface VietnamBankOption {
  /** VietQR short code / BIN supported by img.vietqr.io and SePay */
  code: string;
  name: string;
  bin: string;
}

export const VIETNAM_BANKS: readonly VietnamBankOption[] = [
  { code: 'MB', name: 'MB Bank (Quân Đội)', bin: '970422' },
  { code: 'VCB', name: 'Vietcombank', bin: '970436' },
  { code: 'TCB', name: 'Techcombank', bin: '970407' },
  { code: 'ACB', name: 'ACB (Á Châu)', bin: '970416' },
  { code: 'TPB', name: 'TPBank', bin: '970423' },
  { code: 'BIDV', name: 'BIDV', bin: '970418' },
  { code: 'ICB', name: 'VietinBank', bin: '970415' },
  { code: 'VPB', name: 'VPBank', bin: '970432' },
  { code: 'VIB', name: 'VIB', bin: '970441' },
  { code: 'STB', name: 'Sacombank', bin: '970403' },
  { code: 'MSB', name: 'MSB', bin: '970426' },
  { code: 'OCB', name: 'OCB', bin: '970448' },
  { code: 'SHB', name: 'SHB', bin: '970443' },
  { code: 'HDB', name: 'HDBank', bin: '970437' },
  { code: 'VBA', name: 'Agribank', bin: '970405' },
  { code: 'CAKE', name: 'CAKE by VPBank', bin: '546034' },
  { code: 'TIMO', name: 'Timo by BVBank', bin: '963388' },
];

export const PAYMENT_CODE_PREFIX = 'VDC';
export const PRIVACY_FEE_K = 10;
export const PRIVACY_FEE_VND = PRIVACY_FEE_K * 1000;
export const MIN_PAYMENT_VND = 1000;
export const MAX_PAYMENT_VND = 50000000;

export function sanitizeBankCode(raw: string | undefined): string {
  const cleaned = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 16);
  return cleaned;
}

export function sanitizeBankAccountNo(raw: string | undefined): string {
  return String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 32);
}

export function sanitizeBankAccountName(raw: string | undefined): string {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 80);
}

export function isBankPaymentConfigured(
  settings: Pick<PavilionSettings, 'bankCode' | 'bankAccountNo'>
): boolean {
  const bankCode = sanitizeBankCode(settings.bankCode);
  const accountNo = sanitizeBankAccountNo(settings.bankAccountNo);
  return bankCode.length >= 2 && accountNo.length >= 4;
}

export function getBankDisplayName(bankCode: string | undefined): string {
  const clean = sanitizeBankCode(bankCode);
  const found = VIETNAM_BANKS.find(
    (b) => b.code === clean || b.bin === clean
  );
  return found ? found.name : clean || 'Ngân hàng';
}

/**
 * Generates an unguessable 128-bit capability session ID (`pay_<32 hex chars>`).
 * Used as the Firestore doc ID in `/paymentSessions/{sessionId}` so only the
 * buyer's browser (and Admin / Cloudflare Worker) can read the unlocked codes.
 */
export function generatePaymentSessionId(): string {
  const bytes = new Uint8Array(16);
  if (
    typeof globalThis !== 'undefined' &&
    globalThis.crypto &&
    typeof globalThis.crypto.getRandomValues === 'function'
  ) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `pay_${hex}`;
}

/**
 * Generates a short, bank-transfer-safe unique payment code like `VDC7K9M2X`.
 * Avoids ambiguous characters (0/O, 1/I/L) so customers rarely mistype it.
 */
export function generatePaymentCode(length = 7): string {
  const alphabet = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  const safeLen = Math.max(5, Math.min(10, Math.floor(length)));
  const bytes = new Uint8Array(safeLen);
  if (
    typeof globalThis !== 'undefined' &&
    globalThis.crypto &&
    typeof globalThis.crypto.getRandomValues === 'function'
  ) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < safeLen; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `${PAYMENT_CODE_PREFIX}${suffix}`;
}

export function formatVnd(amountVnd: number): string {
  const safe = Math.max(0, Math.round(Number(amountVnd) || 0));
  return `${safe.toLocaleString('vi-VN')}đ`;
}

/**
 * Returns the subset of selected samples that do not have an explicit price (> 0) configured.
 */
export function getUnpricedSamples<T extends Pick<SampleItem, 'price'>>(
  selectedSamples: ReadonlyArray<T>
): T[] {
  if (!Array.isArray(selectedSamples)) return [];
  return selectedSamples.filter((s) => Math.floor(Number(s.price) || 0) <= 0);
}

/**
 * Computes exact VND total strictly from the explicit price entered on each selected skill,
 * plus +10,000 VND (`PRIVACY_FEE_VND`) when `includePrivacyFee` is checked.
 * Returns 0 if no skills are selected OR if any selected skill has no explicit price (> 0),
 * because skills do NOT share a flat default price.
 */
export function calculateExactCheckoutAmountVnd(
  selectedSamples: ReadonlyArray<
    Pick<SampleItem, 'price'> & { category?: string }
  >,
  includePrivacyFee = false,
  activeEvent?: PavilionEvent | null,
  nowMs: number = Date.now()
): number {
  if (!Array.isArray(selectedSamples) || selectedSamples.length === 0) {
    return 0;
  }
  const breakdown = calculateCheckoutPricingBreakdown(
    selectedSamples,
    includePrivacyFee,
    activeEvent,
    nowMs
  );
  return breakdown.exactTotalVnd;
}

export interface VietQrParams {
  bankCode: string;
  accountNo: string;
  accountName?: string;
  amountVnd: number;
  addInfo: string;
  template?: 'compact' | 'compact2' | 'qr_only' | 'print';
}

/**
 * Builds the official VietQR QuickLink image URL (https://img.vietqr.io).
 * Returns empty string if required bank details or amount are invalid.
 */
export function buildVietQrUrl(params: VietQrParams): string {
  const bankCode = sanitizeBankCode(params.bankCode);
  const accountNo = sanitizeBankAccountNo(params.accountNo);
  const amount = Math.round(Number(params.amountVnd) || 0);
  const addInfo = String(params.addInfo || '')
    .trim()
    .replace(/[^a-zA-Z0-9 _-]/g, '')
    .slice(0, 64);

  if (!bankCode || !accountNo || amount < MIN_PAYMENT_VND || amount > MAX_PAYMENT_VND || !addInfo) {
    return '';
  }

  const template = params.template || 'compact2';
  const query = new URLSearchParams();
  query.set('amount', String(amount));
  query.set('addInfo', addInfo);
  const accountName = sanitizeBankAccountName(params.accountName);
  if (accountName) {
    query.set('accountName', accountName);
  }
  return `https://img.vietqr.io/image/${encodeURIComponent(bankCode)}-${encodeURIComponent(
    accountNo
  )}-${template}.png?${query.toString()}`;
}

/**
 * Extracts the `VDC...` payment code from a SePay webhook payload's `code` or `content` string.
 * Handles messy Vietnamese bank transfer memos like:
 * "MBVCB.123456.VDC7K9M2X.CT tu 0123456" or "chuyen khoan vdc7k9m2x".
 */
export function extractPaymentCodeFromContent(
  content: string | undefined,
  explicitCode?: string | undefined
): string {
  const candidates = [explicitCode, content];
  const regex = /\b(VDC[A-Z0-9]{5,12})\b/i;
  const looseRegex = /(VDC[A-Z0-9]{5,12})/i;
  for (const raw of candidates) {
    const str = String(raw || '').trim();
    if (!str) continue;
    const strictMatch = str.match(regex);
    if (strictMatch && strictMatch[1]) {
      return strictMatch[1].toUpperCase();
    }
    const looseMatch = str.match(looseRegex);
    if (looseMatch && looseMatch[1]) {
      return looseMatch[1].toUpperCase();
    }
  }
  return '';
}

export interface TransferOriginFields {
  content?: string;
  description?: string;
  gateway?: string;
  subAccount?: string;
  referenceCode?: string;
}

/**
 * Detects whether an incoming SePay / Vietnamese bank statement webhook originated from ZaloPay.
 * Checks common NAPAS 247 / MB Bank markers for ZaloPay:
 * - `ZALOPAY` / `ZALO PAY` / `ZALO_PAY` / `ZALO-PAY`
 * - `ZLP` (ZaloPay short tag in interbank transfer descriptions)
 * - `ZION` (Công ty Cổ phần ZION — the licensed payment intermediary operating ZaloPay in NAPAS)
 *
 * Strips `VDC[A-Z0-9]{5,12}` payment codes first so a random code like `VDCZLP2345` never false-positives.
 */
export function isZaloPayTransferPayload(fields: TransferOriginFields): boolean {
  const candidates = [
    fields.content,
    fields.description,
    fields.gateway,
    fields.subAccount,
    fields.referenceCode,
  ];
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

export interface SepayWebhookEvaluationInput {
  transferType: string;
  transferAmount: number;
  sessionStatus: 'pending' | 'paid' | 'expired' | 'rejected_zalopay';
  sessionAmountVnd: number;
  authoritativeSamplePricesK: number[];
  authoritativeSamples?: ReadonlyArray<{ price: number; category?: string }>;
  includePrivacyFee?: boolean;
  isZaloPay?: boolean;
  transferFields?: TransferOriginFields;
  activeEvent?: PavilionEvent | null;
  evaluationTimeMs?: number;
}

export interface SepayWebhookEvaluationResult {
  shouldFulfill: boolean;
  reason:
    | 'ok'
    | 'not_incoming_transfer'
    | 'already_processed'
    | 'zalopay_prohibited'
    | 'unpriced_sample'
    | 'insufficient_amount';
  expectedAmountVnd: number;
}

/**
 * Pure deterministic verification logic mirrored in `cloudflare-worker/sepay-webhook.js`.
 * Blocks prohibited ZaloPay transfers (`zalopay_prohibited`), and protects against client-side
 * price tampering by re-computing the authoritative VND total strictly from each sample's
 * explicit price & category in `/samples` (applying `/events/active` Skill/Intro/Pj discount
 * ONLY when active at `evaluationTimeMs` / `session.createdAt`) and requiring
 * `transferAmount >= max(sessionAmountVnd, authoritativeTotalVnd)`.
 */
export function evaluateSepayWebhookMatch(
  input: SepayWebhookEvaluationInput
): SepayWebhookEvaluationResult {
  if (String(input.transferType || '').toLowerCase() !== 'in') {
    return {
      shouldFulfill: false,
      reason: 'not_incoming_transfer',
      expectedAmountVnd: input.sessionAmountVnd,
    };
  }
  if (input.sessionStatus !== 'pending') {
    return {
      shouldFulfill: false,
      reason: 'already_processed',
      expectedAmountVnd: input.sessionAmountVnd,
    };
  }

  const detectedZaloPay =
    Boolean(input.isZaloPay) ||
    (input.transferFields ? isZaloPayTransferPayload(input.transferFields) : false);
  if (detectedZaloPay) {
    return {
      shouldFulfill: false,
      reason: 'zalopay_prohibited',
      expectedAmountVnd: input.sessionAmountVnd,
    };
  }

  const resolvedSamples: ReadonlyArray<{ price: number; category?: string }> =
    Array.isArray(input.authoritativeSamples) && input.authoritativeSamples.length > 0
      ? input.authoritativeSamples
      : input.authoritativeSamplePricesK.map((price) => ({ price }));

  let authoritativeTotalVnd = input.sessionAmountVnd;
  if (resolvedSamples.length > 0) {
    const hasUnpriced = resolvedSamples.some(
      (s) => Math.floor(Number(s.price) || 0) <= 0
    );
    if (hasUnpriced) {
      return {
        shouldFulfill: false,
        reason: 'unpriced_sample',
        expectedAmountVnd: input.sessionAmountVnd,
      };
    }
    authoritativeTotalVnd = calculateExactCheckoutAmountVnd(
      resolvedSamples,
      input.includePrivacyFee ?? true,
      input.activeEvent,
      input.evaluationTimeMs ?? Date.now()
    );
  }

  const expectedAmountVnd = Math.max(
    Math.round(Number(input.sessionAmountVnd) || 0),
    authoritativeTotalVnd
  );

  const paid = Math.round(Number(input.transferAmount) || 0);
  if (expectedAmountVnd < MIN_PAYMENT_VND || paid < expectedAmountVnd) {
    return {
      shouldFulfill: false,
      reason: 'insufficient_amount',
      expectedAmountVnd,
    };
  }

  return {
    shouldFulfill: true,
    reason: 'ok',
    expectedAmountVnd,
  };
}
