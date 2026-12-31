import test from 'node:test';
import assert from 'node:assert/strict';
import type { PavilionEvent } from '../types';
import {
  calculateCheckoutPricingBreakdown,
  calculateSampleEffectivePriceK,
  classifySampleDiscountBucket,
  describeEventDiscountRuleVi,
  describeEventDiscountRulesListVi,
  formatCountdownVi,
  formatOrderSkillLabelWithEvent,
  getEventLifecycleStatus,
  shouldDisplayEventOnStorefront,
  validateAdminEventDraft,
} from './pavilionEvent';
import {
  calculateExactCheckoutAmountVnd,
  evaluateSepayWebhookMatch,
} from './payment';

const SAMPLE_EVENT: PavilionEvent = {
  eventId: 'evt_tet_2027',
  enabled: true,
  title: 'Hội Hoa Đăng Giảm Giá & Share Code',
  description: 'Mua từ 3 code thì code 7k còn 5k + tặng 1 code miễn phí!',
  startAtMs: 1_800_000_000_000,
  endAtMs: 1_800_086_400_000,
  mode: 'both',
  hideWhenEnded: true,
  skillDiscountEnabled: true,
  discountMinQty: 3,
  discountFromPriceK: 7,
  discountToPriceK: 5,
  discountScope: 'exact_price',
  introDiscountEnabled: false,
  introDiscountMinQty: 1,
  introDiscountFromPriceK: 20,
  introDiscountToPriceK: 15,
  introDiscountScope: 'min_price',
  pjDiscountEnabled: false,
  pjDiscountMinQty: 1,
  pjDiscountFromPriceK: 45,
  pjDiscountToPriceK: 35,
  pjDiscountScope: 'min_price',
  shareLabel: 'Code Quà Tặng Đặc Biệt',
  sharePreviewVideoUrl: '',
  hasShareReward: true,
};

test('getEventLifecycleStatus and shouldDisplayEventOnStorefront strictly enforce designated time window', () => {
  assert.equal(
    getEventLifecycleStatus(SAMPLE_EVENT, SAMPLE_EVENT.startAtMs - 1),
    'upcoming'
  );
  assert.equal(
    shouldDisplayEventOnStorefront(SAMPLE_EVENT, SAMPLE_EVENT.startAtMs - 1),
    true
  );

  assert.equal(
    getEventLifecycleStatus(SAMPLE_EVENT, SAMPLE_EVENT.startAtMs),
    'active'
  );
  assert.equal(
    getEventLifecycleStatus(SAMPLE_EVENT, SAMPLE_EVENT.endAtMs),
    'active'
  );

  assert.equal(
    getEventLifecycleStatus(SAMPLE_EVENT, SAMPLE_EVENT.endAtMs + 1),
    'ended'
  );
  assert.equal(
    shouldDisplayEventOnStorefront(SAMPLE_EVENT, SAMPLE_EVENT.endAtMs + 1),
    false
  );
  assert.equal(
    shouldDisplayEventOnStorefront(
      { ...SAMPLE_EVENT, hideWhenEnded: false },
      SAMPLE_EVENT.endAtMs + 1
    ),
    true
  );

  assert.equal(
    getEventLifecycleStatus(
      { ...SAMPLE_EVENT, enabled: false },
      SAMPLE_EVENT.startAtMs + 100
    ),
    'disabled'
  );
});

test('bulk discount reduces 7k codes to 5k ONLY when buying >= minQty AND strictly within active time window', () => {
  const duringMs = SAMPLE_EVENT.startAtMs + 5000;
  const beforeMs = SAMPLE_EVENT.startAtMs - 5000;
  const afterMs = SAMPLE_EVENT.endAtMs + 5000;

  const cart2 = [{ price: 7 }, { price: 7 }];
  const cart3 = [{ price: 7 }, { price: 7 }, { price: 5 }];
  const cartWithPj = [
    { price: 7, category: 'Skill' },
    { price: 7, category: 'Màu' },
    { price: 45, category: 'Pj' },
  ];

  const b2 = calculateCheckoutPricingBreakdown(cart2, true, SAMPLE_EVENT, duringMs);
  assert.equal(b2.discountApplied, false);
  assert.equal(b2.remainingQtyForDiscount, 1);
  assert.equal(b2.exactTotalVnd, (7 + 7 + 10) * 1000);

  const b3 = calculateCheckoutPricingBreakdown(cart3, true, SAMPLE_EVENT, duringMs);
  assert.equal(b3.discountApplied, true);
  assert.equal(b3.discountedItemCount, 2);
  assert.equal(b3.savedK, 4);
  assert.equal(b3.savedVnd, 4000);
  assert.equal(b3.exactTotalVnd, (5 + 5 + 5 + 10) * 1000);
  assert.equal(b3.originalTotalVnd, (7 + 7 + 5 + 10) * 1000);

  const bPj = calculateCheckoutPricingBreakdown(
    cartWithPj,
    true,
    SAMPLE_EVENT,
    duringMs
  );
  assert.equal(bPj.exactTotalVnd, (5 + 5 + 45 + 10) * 1000);

  // CRITICAL: Even when Skill scope is 'min_price' (7k+ -> 5k), a Pj or Intro item NEVER drops to 5k!
  const minScopeEvent: PavilionEvent = {
    ...SAMPLE_EVENT,
    discountScope: 'min_price',
  };
  assert.equal(
    calculateSampleEffectivePriceK(8, 3, minScopeEvent, duringMs, 'Skill'),
    5
  );
  assert.equal(
    calculateSampleEffectivePriceK(50, 3, minScopeEvent, duringMs, 'Pj'),
    50
  );
  assert.equal(
    calculateSampleEffectivePriceK(25, 3, minScopeEvent, duringMs, 'Intro'),
    25
  );

  assert.equal(
    calculateExactCheckoutAmountVnd(cart3, true, SAMPLE_EVENT, beforeMs),
    (7 + 7 + 5 + 10) * 1000
  );

  assert.equal(
    calculateExactCheckoutAmountVnd(cart3, true, SAMPLE_EVENT, afterMs),
    (7 + 7 + 5 + 10) * 1000
  );
});

test('separate dedicated event discounts for Pj and Intro apply independently with fixed/min_price and amount_off modes', () => {
  const duringMs = SAMPLE_EVENT.startAtMs + 5000;

  assert.equal(classifySampleDiscountBucket('Pj'), 'pj');
  assert.equal(classifySampleDiscountBucket('project'), 'pj');
  assert.equal(classifySampleDiscountBucket('Intro'), 'intro');
  assert.equal(classifySampleDiscountBucket('Skill'), 'skill');
  assert.equal(classifySampleDiscountBucket('Màu'), 'skill');

  const multiTierEvent: PavilionEvent = {
    ...SAMPLE_EVENT,
    // Skill: mua từ 3 code trong đơn -> 7k còn 5k
    skillDiscountEnabled: true,
    discountMinQty: 3,
    discountFromPriceK: 7,
    discountToPriceK: 5,
    discountScope: 'exact_price',
    // Intro: mua từ 1 Intro -> từ 20k+ đồng giá còn 15k
    introDiscountEnabled: true,
    introDiscountMinQty: 1,
    introDiscountFromPriceK: 20,
    introDiscountToPriceK: 15,
    introDiscountScope: 'min_price',
    // Pj: mua từ 1 Pj -> từ 45k+ giảm trực tiếp -10k mỗi Pj (VD: 50k -> 40k, 70k -> 60k)
    pjDiscountEnabled: true,
    pjDiscountMinQty: 1,
    pjDiscountFromPriceK: 45,
    pjDiscountToPriceK: 10,
    pjDiscountScope: 'amount_off',
  };

  // Single Pj (50k) alone -> drops 50k -> 40k (+10k privacy = 50,000đ)
  const singlePjCart = [{ price: 50, category: 'Pj' }];
  const bSinglePj = calculateCheckoutPricingBreakdown(
    singlePjCart,
    true,
    multiTierEvent,
    duringMs
  );
  assert.equal(bSinglePj.discountApplied, true);
  assert.equal(bSinglePj.discountedByBucket.pj, 1);
  assert.equal(bSinglePj.exactTotalVnd, (40 + 10) * 1000);

  // Mixed cart: 1 Skill (7k) + 1 Intro (22k) + 1 Pj (60k) -> 3 items total!
  // Skill: 7k -> 5k (totalSelectedQty = 3 >= 3)
  // Intro: 22k -> 15k (introSelectedQty = 1 >= 1, min_price 20k -> 15k)
  // Pj: 60k -> 50k (pjSelectedQty = 1 >= 1, amount_off -10k)
  const mixedCart = [
    { price: 7, category: 'Skill' },
    { price: 22, category: 'Intro' },
    { price: 60, category: 'Pj' },
  ];
  const bMixed = calculateCheckoutPricingBreakdown(
    mixedCart,
    true,
    multiTierEvent,
    duringMs
  );
  assert.equal(bMixed.discountedItemCount, 3);
  assert.deepEqual(bMixed.discountedByBucket, { skill: 1, intro: 1, pj: 1 });
  assert.equal(bMixed.originalSubtotalK, 7 + 22 + 60);
  assert.equal(bMixed.effectiveSubtotalK, 5 + 15 + 50);
  assert.equal(bMixed.savedVnd, 19000);
  assert.equal(bMixed.exactTotalVnd, (5 + 15 + 50 + 10) * 1000);

  // Cheap-filler loophole protection: if pjDiscountMinQty = 2, buying 1 Pj (60k) + 2 Skills (7k)
  // discounts the 2 Skills (3 total codes >= 3) but does NOT discount the single Pj (pjSelectedQty = 1 < 2)!
  const twoPjRequiredEvent: PavilionEvent = {
    ...multiTierEvent,
    pjDiscountMinQty: 2,
  };
  const fillerAttemptCart = [
    { price: 7, category: 'Skill' },
    { price: 7, category: 'Skill' },
    { price: 60, category: 'Pj' },
  ];
  const bFiller = calculateCheckoutPricingBreakdown(
    fillerAttemptCart,
    true,
    twoPjRequiredEvent,
    duringMs
  );
  assert.deepEqual(bFiller.discountedByBucket, { skill: 2, intro: 0, pj: 0 });
  assert.equal(bFiller.exactTotalVnd, (5 + 5 + 60 + 10) * 1000);

  const ruleList = describeEventDiscountRulesListVi(multiTierEvent);
  assert.equal(ruleList.length, 3);
  assert.equal(ruleList[0].categoryLabel, 'Skill / Màu');
  assert.equal(ruleList[1].categoryLabel, 'Intro');
  assert.equal(ruleList[2].categoryLabel, 'Pj');
});

test('evaluateSepayWebhookMatch honors category-aware discounted sessions inside event window and rejects tampering', () => {
  const duringMs = SAMPLE_EVENT.startAtMs + 10_000;
  const afterMs = SAMPLE_EVENT.endAtMs + 10_000;

  const validDuring = evaluateSepayWebhookMatch({
    transferType: 'in',
    transferAmount: 25000,
    sessionStatus: 'pending',
    sessionAmountVnd: 25000,
    authoritativeSamplePricesK: [7, 7, 5],
    includePrivacyFee: true,
    activeEvent: SAMPLE_EVENT,
    evaluationTimeMs: duringMs,
  });
  assert.equal(validDuring.shouldFulfill, true);
  assert.equal(validDuring.expectedAmountVnd, 25000);

  const invalidAfter = evaluateSepayWebhookMatch({
    transferType: 'in',
    transferAmount: 25000,
    sessionStatus: 'pending',
    sessionAmountVnd: 25000,
    authoritativeSamplePricesK: [7, 7, 5],
    includePrivacyFee: true,
    activeEvent: SAMPLE_EVENT,
    evaluationTimeMs: afterMs,
  });
  assert.equal(invalidAfter.shouldFulfill, false);
  assert.equal(invalidAfter.reason, 'insufficient_amount');
  assert.equal(invalidAfter.expectedAmountVnd, 29000);

  // Category-aware webhook evaluation: Pj (50k -> 40k) + Intro (20k -> 15k) + Privacy (10k) = 65,000đ
  const pjIntroEvent: PavilionEvent = {
    ...SAMPLE_EVENT,
    introDiscountEnabled: true,
    introDiscountMinQty: 1,
    introDiscountFromPriceK: 20,
    introDiscountToPriceK: 15,
    introDiscountScope: 'exact_price',
    pjDiscountEnabled: true,
    pjDiscountMinQty: 1,
    pjDiscountFromPriceK: 50,
    pjDiscountToPriceK: 40,
    pjDiscountScope: 'exact_price',
  };
  const validPjIntroWebhook = evaluateSepayWebhookMatch({
    transferType: 'in',
    transferAmount: 65000,
    sessionStatus: 'pending',
    sessionAmountVnd: 65000,
    authoritativeSamplePricesK: [50, 20],
    authoritativeSamples: [
      { price: 50, category: 'Pj' },
      { price: 20, category: 'Intro' },
    ],
    includePrivacyFee: true,
    activeEvent: pjIntroEvent,
    evaluationTimeMs: duringMs,
  });
  assert.equal(validPjIntroWebhook.shouldFulfill, true);
  assert.equal(validPjIntroWebhook.expectedAmountVnd, 65000);
});

test('formatting and admin validation helpers behave deterministically across Skill, Intro, and Pj tiers', () => {
  assert.equal(
    formatOrderSkillLabelWithEvent(
      { code: '#S91', title: 'Skill Lồng Đèn', price: 7 },
      5,
      7
    ),
    '#S91 (Skill Lồng Đèn) • 5k (gốc 7k - Sự kiện)'
  );
  assert.match(
    describeEventDiscountRuleVi(SAMPLE_EVENT),
    /Mua từ 3 code trở lên → code 7k giảm còn 5k\/code/
  );
  assert.equal(formatCountdownVi(1000 + 3661 * 1000, 1000), '01 giờ 01 phút 01 giây');

  assert.match(
    validateAdminEventDraft({
      title: 'Sự kiện Tết',
      startAtMs: 2000,
      endAtMs: 1000,
      mode: 'bulk_discount',
      discountMinQty: 3,
      discountFromPriceK: 7,
      discountToPriceK: 5,
      hasAnyShareAsset: false,
    }) || '',
    /Thời gian kết thúc phải sau thời gian bắt đầu/
  );

  assert.match(
    validateAdminEventDraft({
      title: 'Sự kiện Tết',
      startAtMs: 1000,
      endAtMs: 5000,
      mode: 'bulk_discount',
      discountMinQty: 3,
      discountFromPriceK: 7,
      discountToPriceK: 7,
      discountScope: 'exact_price',
      hasAnyShareAsset: false,
    }) || '',
    /nhỏ hơn giá gốc/
  );

  // Rejects when all 3 tiers are turned off in bulk_discount mode
  assert.match(
    validateAdminEventDraft({
      title: 'Sự kiện Tết',
      startAtMs: 1000,
      endAtMs: 5000,
      mode: 'bulk_discount',
      skillDiscountEnabled: false,
      discountMinQty: 3,
      discountFromPriceK: 7,
      discountToPriceK: 5,
      introDiscountEnabled: false,
      pjDiscountEnabled: false,
      hasAnyShareAsset: false,
    }) || '',
    /bật ít nhất 1 mục giảm giá/
  );

  // Allows Pj-only discount event with amount_off even if Skill tier is disabled
  assert.equal(
    validateAdminEventDraft({
      title: 'Ưu Đãi Project Riêng',
      startAtMs: 1000,
      endAtMs: 5000,
      mode: 'bulk_discount',
      skillDiscountEnabled: false,
      discountMinQty: 3,
      discountFromPriceK: 7,
      discountToPriceK: 7,
      pjDiscountEnabled: true,
      pjDiscountMinQty: 1,
      pjDiscountFromPriceK: 45,
      pjDiscountToPriceK: 10,
      pjDiscountScope: 'amount_off',
      hasAnyShareAsset: false,
    }),
    null
  );
});

test('flat_price discounts every differently-priced item down to target price without fixing any original base price and never increases cheaper items', () => {
  const duringMs = SAMPLE_EVENT.startAtMs + 5000;
  const flatEvent: PavilionEvent = {
    ...SAMPLE_EVENT,
    skillDiscountEnabled: true,
    discountMinQty: 3,
    discountFromPriceK: 7,
    discountToPriceK: 4,
    discountScope: 'flat_price',
    introDiscountEnabled: true,
    introDiscountMinQty: 1,
    introDiscountFromPriceK: 15,
    introDiscountToPriceK: 7,
    introDiscountScope: 'flat_price',
    pjDiscountEnabled: true,
    pjDiscountMinQty: 2,
    pjDiscountFromPriceK: 40,
    pjDiscountToPriceK: 25,
    pjDiscountScope: 'flat_price',
  };

  // Multi-price cart:
  // Skill items with 5k, 7k, 8k, and a cheap 3k item
  // Intro items with 15k and 25k
  // Pj items with 40k and 50k
  const multiPriceCart = [
    { price: 5, category: 'Skill' }, // -> 4k
    { price: 7, category: 'Skill' }, // -> 4k
    { price: 8, category: 'Màu' },   // -> 4k
    { price: 3, category: 'Skill' }, // -> stays 3k (never increases!)
    { price: 15, category: 'Intro' }, // -> 7k
    { price: 25, category: 'Intro' }, // -> 7k
    { price: 40, category: 'Pj' },   // -> 25k
    { price: 50, category: 'Pj' },   // -> 25k
  ];

  const breakdown = calculateCheckoutPricingBreakdown(
    multiPriceCart,
    true,
    flatEvent,
    duringMs
  );

  assert.equal(breakdown.discountApplied, true);
  assert.deepEqual(breakdown.discountedByBucket, {
    skill: 3, // 5k, 7k, 8k discounted; 3k unchanged
    intro: 2, // 15k, 25k discounted
    pj: 2,    // 40k, 50k discounted
  });
  assert.equal(breakdown.originalSubtotalK, 5 + 7 + 8 + 3 + 15 + 25 + 40 + 50);
  assert.equal(breakdown.effectiveSubtotalK, 4 + 4 + 4 + 3 + 7 + 7 + 25 + 25);
  assert.equal(breakdown.exactTotalVnd, (79 + 10) * 1000);

  // Rule descriptions do NOT mention any fixed original base price
  const rules = describeEventDiscountRulesListVi(flatEvent);
  assert.equal(rules.length, 3);
  assert.equal(
    rules[0].ruleText,
    'Mua từ 3 code trở lên → giảm đồng giá còn 4k/code'
  );
  assert.equal(
    rules[1].ruleText,
    'Mua từ 1 Intro → giảm đồng giá còn 7k/mẫu'
  );
  assert.equal(
    rules[2].ruleText,
    'Mua từ 2 Pj trở lên → giảm đồng giá còn 25k/mẫu'
  );

  // Admin validation requires no fixed original price when using flat_price
  assert.equal(
    validateAdminEventDraft({
      title: 'Sự Kiện Đồng Giá Toàn Kho',
      startAtMs: 1000,
      endAtMs: 5000,
      mode: 'bulk_discount',
      skillDiscountEnabled: true,
      discountMinQty: 15,
      discountToPriceK: 4,
      discountScope: 'flat_price',
      introDiscountEnabled: true,
      introDiscountMinQty: 1,
      introDiscountToPriceK: 7,
      introDiscountScope: 'flat_price',
      pjDiscountEnabled: true,
      pjDiscountMinQty: 2,
      pjDiscountToPriceK: 25,
      pjDiscountScope: 'flat_price',
      hasAnyShareAsset: false,
    }),
    null
  );
});

test('Firestore event payload builders strictly conform to isValidPavilionEvent and isValidPavilionEventReward schemas', async () => {
  const {
    buildPavilionEventFirestoreFields,
    buildPavilionEventRewardFirestoreFields,
  } = await import('./firestorePayloads');

  const evtFields = buildPavilionEventFirestoreFields({
    ...SAMPLE_EVENT,
    introDiscountEnabled: true,
    pjDiscountEnabled: true,
  });
  // 26 scalar fields + startAt, endAt, updatedAt added at write time = 29 exact keys
  assert.deepEqual(Object.keys(evtFields).sort(), [
    'description',
    'discountFromPriceK',
    'discountMinQty',
    'discountScope',
    'discountToPriceK',
    'enabled',
    'endAtMs',
    'eventId',
    'hasShareReward',
    'hideWhenEnded',
    'introDiscountEnabled',
    'introDiscountFromPriceK',
    'introDiscountMinQty',
    'introDiscountScope',
    'introDiscountToPriceK',
    'mode',
    'pjDiscountEnabled',
    'pjDiscountFromPriceK',
    'pjDiscountMinQty',
    'pjDiscountScope',
    'pjDiscountToPriceK',
    'shareLabel',
    'sharePreviewVideoUrl',
    'skillDiscountEnabled',
    'startAtMs',
    'title',
  ]);
  assert.equal(evtFields.discountFromPriceK, 7);
  assert.equal(evtFields.discountToPriceK, 5);
  assert.equal(evtFields.introDiscountFromPriceK, 20);
  assert.equal(evtFields.introDiscountToPriceK, 15);
  assert.equal(evtFields.pjDiscountFromPriceK, 45);
  assert.equal(evtFields.pjDiscountToPriceK, 35);

  const rewardFields = buildPavilionEventRewardFirestoreFields({
    eventId: 'evt_tet_2027',
    qrUrls: [
      'https://res.cloudinary.com/i712k4br/image/upload/v1/qr.png',
      'javascript:evil()',
    ],
    drvUrl: 'https://drive.google.com/file/d/abc',
    note: 'Mã quà Tết',
  });
  assert.deepEqual(Object.keys(rewardFields).sort(), [
    'drvUrl',
    'eventId',
    'note',
    'qrUrls',
  ]);
  assert.equal(rewardFields.qrUrls.length, 1);
});
