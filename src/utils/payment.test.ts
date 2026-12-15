import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRIVACY_FEE_K,
  PRIVACY_FEE_VND,
  buildVietQrUrl,
  calculateExactCheckoutAmountVnd,
  evaluateSepayWebhookMatch,
  extractPaymentCodeFromContent,
  formatVnd,
  generatePaymentCode,
  generatePaymentSessionId,
  getBankDisplayName,
  getUnpricedSamples,
  isBankPaymentConfigured,
  isZaloPayTransferPayload,
  sanitizeBankAccountNo,
  sanitizeBankCode,
} from './payment';

test('generatePaymentSessionId produces a 128-bit hex capability token prefixed with pay_', () => {
  const id1 = generatePaymentSessionId();
  const id2 = generatePaymentSessionId();
  assert.match(id1, /^pay_[0-9a-f]{32}$/);
  assert.notEqual(id1, id2);
});

test('generatePaymentCode produces bank-safe VDC codes without ambiguous 0/O/1/I/L chars', () => {
  for (let i = 0; i < 20; i++) {
    const code = generatePaymentCode();
    assert.match(code, /^VDC[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{7}$/);
  }
});

test('calculateExactCheckoutAmountVnd sums strictly from each skill price, adds +10k when Privacy is checked, and returns 0 if any skill is unpriced', () => {
  assert.equal(PRIVACY_FEE_K, 10);
  assert.equal(PRIVACY_FEE_VND, 10000);
  assert.equal(calculateExactCheckoutAmountVnd([], false), 0);
  assert.equal(calculateExactCheckoutAmountVnd([], true), 0);
  assert.equal(
    calculateExactCheckoutAmountVnd([{ price: 8 }, { price: 12 }, { price: 15 }], false),
    35000
  );
  assert.equal(
    calculateExactCheckoutAmountVnd([{ price: 8 }, { price: 12 }, { price: 15 }], true),
    45000
  );
  // Any skill without an explicit price must NOT fall back to a flat default price (even if Privacy is checked)
  assert.equal(
    calculateExactCheckoutAmountVnd([{ price: 10 }, { price: 0 }], true),
    0
  );
  assert.equal(
    calculateExactCheckoutAmountVnd([{ price: undefined }], true),
    0
  );
  const unpriced = getUnpricedSamples([
    { code: '#S01', price: 8 },
    { code: '#S02', price: 0 },
    { code: '#S03', price: undefined },
  ]);
  assert.deepEqual(
    unpriced.map((x) => x.code),
    ['#S02', '#S03']
  );
});

test('buildVietQrUrl generates exact VietQR QuickLink URL and rejects unsafe/invalid inputs', () => {
  const url = buildVietQrUrl({
    bankCode: 'mb',
    accountNo: '0123 456 789',
    accountName: 'NGUYEN VAN A',
    amountVnd: 15000,
    addInfo: 'VDC7K9M2XA',
  });
  assert.ok(url.startsWith('https://img.vietqr.io/image/MB-0123456789-compact2.png?'));
  assert.ok(url.includes('amount=15000'));
  assert.ok(url.includes('addInfo=VDC7K9M2XA'));
  assert.ok(url.includes('accountName=NGUYEN+VAN+A'));

  // Reject amount below 1,000 VND
  assert.equal(
    buildVietQrUrl({
      bankCode: 'MB',
      accountNo: '0123456789',
      amountVnd: 500,
      addInfo: 'VDC7K9M2XA',
    }),
    ''
  );
  // Reject missing account
  assert.equal(
    buildVietQrUrl({
      bankCode: 'MB',
      accountNo: '',
      amountVnd: 10000,
      addInfo: 'VDC7K9M2XA',
    }),
    ''
  );
});

test('extractPaymentCodeFromContent parses VDC codes from messy Vietnamese bank transfer memos', () => {
  assert.equal(
    extractPaymentCodeFromContent('MBVCB.99812345.VDC7K9M2XA.CT tu 0987654321'),
    'VDC7K9M2XA'
  );
  assert.equal(
    extractPaymentCodeFromContent('chuyen khoan mua skill vdc99ab88c'),
    'VDC99AB88C'
  );
  assert.equal(
    extractPaymentCodeFromContent('khong co ma', 'VDC44XY55Z'),
    'VDC44XY55Z'
  );
  assert.equal(extractPaymentCodeFromContent('chuyen tien an trua'), '');
});

test('isZaloPayTransferPayload detects ZALOPAY, Zalo Pay, ZLP, and ZION markers while ignoring VDC payment codes', () => {
  assert.equal(
    isZaloPayTransferPayload({ content: 'MBVCB.123.ZALOPAY.VDC7K9M2XA CT tu 0909' }),
    true
  );
  assert.equal(
    isZaloPayTransferPayload({ description: 'NHAN TIEN TU ZALO PAY VDC7K9M2XA' }),
    true
  );
  assert.equal(
    isZaloPayTransferPayload({ content: 'IBFT ZION VDC7K9M2XA CT TU CTY CP ZION' }),
    true
  );
  assert.equal(
    isZaloPayTransferPayload({ description: 'NAPAS247 ZLP VDC7K9M2XA' }),
    true
  );
  // Random payment code containing ZLP inside VDC... must NEVER false-positive
  assert.equal(
    isZaloPayTransferPayload({
      content: 'MBVCB.889911.VDCZLP2345.CT tu 0123456789 NGUYEN VAN A',
      gateway: 'MBBank',
    }),
    false
  );
  // Normal bank transfers (VCB, Techcombank, ACB, MoMo, etc.) are not flagged as ZaloPay
  assert.equal(
    isZaloPayTransferPayload({
      content: 'NGUYEN VAN A chuyen khoan VDC7K9M2XA',
      description: 'FT26123456789 MBVCB',
      gateway: 'MBBank',
    }),
    false
  );
});

test('evaluateSepayWebhookMatch blocks ZaloPay transfers, outgoing transfers, replays, unpriced samples, missing +10k Privacy fee, underpayments, and client price tampering', () => {
  // Valid incoming transfer matching exact sum of each skill's price + mandatory 10k Privacy fee (8k + 15k + 10k = 33,000đ)
  const okRes = evaluateSepayWebhookMatch({
    transferType: 'in',
    transferAmount: 33000,
    sessionStatus: 'pending',
    sessionAmountVnd: 33000,
    authoritativeSamplePricesK: [8, 15],
  });
  assert.equal(okRes.shouldFulfill, true);
  assert.equal(okRes.reason, 'ok');
  assert.equal(okRes.expectedAmountVnd, 33000);

  // Incoming transfer from ZaloPay (even with exact amount) MUST NOT unlock code -> zalopay_prohibited
  const zaloRes = evaluateSepayWebhookMatch({
    transferType: 'in',
    transferAmount: 33000,
    sessionStatus: 'pending',
    sessionAmountVnd: 33000,
    authoritativeSamplePricesK: [8, 15],
    transferFields: {
      content: 'ZALOPAY VDC7K9M2XA',
      description: 'CT TU ZION ZLP',
    },
  });
  assert.equal(zaloRes.shouldFulfill, false);
  assert.equal(zaloRes.reason, 'zalopay_prohibited');

  // Already rejected ZaloPay session must not re-process
  const alreadyRejectedZaloRes = evaluateSepayWebhookMatch({
    transferType: 'in',
    transferAmount: 33000,
    sessionStatus: 'rejected_zalopay',
    sessionAmountVnd: 33000,
    authoritativeSamplePricesK: [8, 15],
  });
  assert.equal(alreadyRejectedZaloRes.shouldFulfill, false);
  assert.equal(alreadyRejectedZaloRes.reason, 'already_processed');

  // Paying only skill sum without mandatory +10k Privacy fee (23,000đ instead of 33,000đ) -> REJECTED!
  const missingPrivacyRes = evaluateSepayWebhookMatch({
    transferType: 'in',
    transferAmount: 23000,
    sessionStatus: 'pending',
    sessionAmountVnd: 23000,
    authoritativeSamplePricesK: [8, 15],
  });
  assert.equal(missingPrivacyRes.shouldFulfill, false);
  assert.equal(missingPrivacyRes.reason, 'insufficient_amount');
  assert.equal(missingPrivacyRes.expectedAmountVnd, 33000);

  // Outgoing transfer must be ignored
  const outRes = evaluateSepayWebhookMatch({
    transferType: 'out',
    transferAmount: 30000,
    sessionStatus: 'pending',
    sessionAmountVnd: 30000,
    authoritativeSamplePricesK: [20],
  });
  assert.equal(outRes.shouldFulfill, false);
  assert.equal(outRes.reason, 'not_incoming_transfer');

  // Already paid session must be idempotent
  const replayRes = evaluateSepayWebhookMatch({
    transferType: 'in',
    transferAmount: 30000,
    sessionStatus: 'paid',
    sessionAmountVnd: 30000,
    authoritativeSamplePricesK: [20],
  });
  assert.equal(replayRes.shouldFulfill, false);
  assert.equal(replayRes.reason, 'already_processed');

  // Unpriced skill must NOT auto-fulfill with a guessed default price
  const unpricedRes = evaluateSepayWebhookMatch({
    transferType: 'in',
    transferAmount: 20000,
    sessionStatus: 'pending',
    sessionAmountVnd: 20000,
    authoritativeSamplePricesK: [10, 0],
  });
  assert.equal(unpricedRes.shouldFulfill, false);
  assert.equal(unpricedRes.reason, 'unpriced_sample');

  // Client tampered sessionAmountVnd down to 1000 VND for a 25k sample (+10k Privacy = 35k) -> REJECTED!
  const tamperedRes = evaluateSepayWebhookMatch({
    transferType: 'in',
    transferAmount: 1000,
    sessionStatus: 'pending',
    sessionAmountVnd: 1000,
    authoritativeSamplePricesK: [25],
  });
  assert.equal(tamperedRes.shouldFulfill, false);
  assert.equal(tamperedRes.reason, 'insufficient_amount');
  assert.equal(tamperedRes.expectedAmountVnd, 35000);
});

test('bank config helpers sanitize and format cleanly', () => {
  assert.equal(sanitizeBankCode('  vcb-1  '), 'VCB1');
  assert.equal(sanitizeBankAccountNo('0912-345 678'), '0912345678');
  assert.equal(getBankDisplayName('MB'), 'MB Bank (Quân Đội)');
  assert.equal(formatVnd(35000), '35.000đ');
  assert.equal(isBankPaymentConfigured({ bankCode: 'MB', bankAccountNo: '123456' }), true);
  assert.equal(isBankPaymentConfigured({ bankCode: '', bankAccountNo: '123456' }), false);
});
