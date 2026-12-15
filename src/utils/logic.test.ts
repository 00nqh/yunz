import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FILTER_TAGS,
  INITIAL_DEMO_SAMPLES,
  NEW_CODES_FILTER_TAG,
  SAMPLE_CATEGORIES,
  SKILL_SHOP_CATEGORIES,
} from '../constants';
import {
  DAILY_FORTUNE_LIMIT,
  FORTUNE_WIN_PROBABILITY,
  NEW_CODES_MAX_ITEMS,
  calculateOrderEstimate,
  calculatePollPercentages,
  calculateSkillShopEstimate,
  composeJadeOrderIdea,
  consumeFortuneDraw,
  doesOrderServiceHavePrivacy,
  filterSamples,
  formatOrderSkillLabel,
  formatSamplePrice,
  getBackdropParticleCount,
  getLocalDateKey,
  getNextSampleCode,
  getRemainingFortuneDraws,
  hashSecretPin,
  isShowcaseCodeSample,
  isShowcaseSample,
  isValidExternalVideoUrl,
  isValidTiktokAccountUrl,
  lookupOrders,
  matchesSampleCategory,
  normalizeSettings,
  paginateSamples,
  parseGuideBlocks,
  resolveOrderSelectedSkills,
  resolveOrderStyle,
  rollFortuneOutcome,
  sanitizeSamplePrice,
  sanitizeSamplesForStorage,
  sortSamplesNewestFirst,
  validateJadeOrder,
  validateSkillShopOrder,
  validateVipPasscode,
} from './logic';
import type { OrderTicket } from '../types';

test('hashSecretPin produces deterministic salted hashes', () => {
  const a = hashSecretPin('2026');
  const b = hashSecretPin(' 2026 ');
  const c = hashSecretPin('2027');
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.ok(a.startsWith('h_'));
});

test('calculateOrderEstimate handles fixed and ranged pricing services and skips Privacy on edit_req & input_code', () => {
  assert.equal(doesOrderServiceHavePrivacy('edit_req'), false);
  assert.equal(doesOrderServiceHavePrivacy('input_code'), false);
  assert.equal(doesOrderServiceHavePrivacy('remake_skill'), true);

  assert.deepEqual(calculateOrderEstimate('edit_req', 2), {
    serviceName: 'Edit theo yêu cầu',
    qty: 2,
    priceDisplay: '70k',
  });
  // Even if includePrivacyFee=true is passed, edit_req & input_code never add +10k
  assert.deepEqual(calculateOrderEstimate('edit_req', 1, true), {
    serviceName: 'Edit theo yêu cầu',
    qty: 1,
    priceDisplay: '35k',
  });
  assert.deepEqual(calculateOrderEstimate('input_code', 1, true), {
    serviceName: 'Nhập code',
    qty: 1,
    priceDisplay: '15k',
  });
  assert.deepEqual(calculateOrderEstimate('remake_skill', 3, false), {
    serviceName: 'Remake skill',
    qty: 3,
    priceDisplay: '15–21k',
  });
  assert.deepEqual(calculateOrderEstimate('remake_skill', 3, true), {
    serviceName: 'Remake skill',
    qty: 3,
    priceDisplay: '25–31k',
  });
  assert.equal(calculateSkillShopEstimate([], false), '0đ');
  assert.equal(calculateSkillShopEstimate([], true), '10.000đ (Phí Privacy)');
});

test('resolveOrderStyle adapts style options per service type', () => {
  assert.equal(resolveOrderStyle('remake_skill', 'Múa skill'), 'Theo skill yêu cầu');
  assert.equal(resolveOrderStyle('input_code', 'Múa skill'), 'Code có sẵn');
  assert.equal(resolveOrderStyle('input_code', 'Code trong trang'), 'Code trong trang');
  assert.equal(resolveOrderStyle('edit_req', 'Velocity'), 'Múa text');
  assert.equal(resolveOrderStyle('edit_req', 'Múa ảnh'), 'Múa ảnh');
});

test('isValidTiktokAccountUrl and composeJadeOrderIdea validate TikTok links and optional notes', () => {
  assert.equal(isValidTiktokAccountUrl('https://www.tiktok.com/@vandiep'), true);
  assert.equal(isValidTiktokAccountUrl('https://tiktok.com/@van.diep_99?_t=8abc&_r=1'), true);
  assert.equal(isValidTiktokAccountUrl('https://vt.tiktok.com/ZSjAbCdEf/'), true);
  assert.equal(isValidTiktokAccountUrl('https://vm.tiktok.com/ZMkAbCdEf/'), true);

  assert.equal(isValidTiktokAccountUrl(''), false);
  assert.equal(isValidTiktokAccountUrl('Tik @vandiep'), false);
  assert.equal(isValidTiktokAccountUrl('www.tiktok.com/@vandiep'), false);
  assert.equal(isValidTiktokAccountUrl('https://facebook.com/vandiep'), false);
  assert.equal(isValidTiktokAccountUrl('https://evil-tiktok.com/@vandiep'), false);
  assert.equal(isValidTiktokAccountUrl('https://www.tiktok.com/'), false);

  assert.equal(
    composeJadeOrderIdea('https://tiktok.com/music/123', ''),
    'https://tiktok.com/music/123'
  );
  assert.equal(
    composeJadeOrderIdea('https://tiktok.com/music/123', 'Đổi màu lạnh'),
    'Link nhạc: https://tiktok.com/music/123\nGhi chú: Đổi màu lạnh'
  );
});

test('validateJadeOrder enforces @username, TikTok account URL, payerTransferInfo (no ZaloPay), music link, conditional +10k Privacy fee, and seal agreement', () => {
  const validTiktok = 'https://www.tiktok.com/@vandiep';
  const validTransfer = 'MB Bank - NGUYEN VAN A';
  assert.ok(
    validateJadeOrder({
      clientName: '',
      clientContact: validTiktok,
      payerTransferInfo: validTransfer,
      musicIdea: 'https://music.example',
      needPrivacy: true,
      agreedRules: true,
    })
  );
  assert.ok(
    validateJadeOrder({
      clientName: 'Vân không có a còng',
      clientContact: validTiktok,
      payerTransferInfo: validTransfer,
      musicIdea: 'https://music.example',
      needPrivacy: true,
      agreedRules: true,
    })
  );
  // Plain handle or non-TikTok URL must fail
  assert.ok(
    validateJadeOrder({
      serviceId: 'edit_req',
      clientName: 'Vân / @vandiep',
      clientContact: 'Tik @vandiep',
      payerTransferInfo: validTransfer,
      musicIdea: 'https://music.example',
      needPrivacy: false,
      agreedRules: true,
    })
  );
  assert.ok(
    validateJadeOrder({
      serviceId: 'edit_req',
      clientName: 'Vân / @vandiep',
      clientContact: 'https://facebook.com/vandiep',
      payerTransferInfo: validTransfer,
      musicIdea: 'https://music.example',
      needPrivacy: false,
      agreedRules: true,
    })
  );
  // Missing payerTransferInfo or ZaloPay mention must fail
  assert.ok(
    validateJadeOrder({
      serviceId: 'edit_req',
      clientName: 'Vân / @vandiep',
      clientContact: validTiktok,
      payerTransferInfo: '',
      musicIdea: 'https://music.example',
      needPrivacy: false,
      agreedRules: true,
    })
  );
  assert.ok(
    validateJadeOrder({
      serviceId: 'edit_req',
      clientName: 'Vân / @vandiep',
      clientContact: validTiktok,
      payerTransferInfo: 'ZaloPay - NGUYEN VAN A',
      musicIdea: 'https://music.example',
      needPrivacy: false,
      agreedRules: true,
    })
  );
  // Missing mandatory Privacy checkbox fails for remake_skill, but succeeds for edit_req and input_code
  assert.ok(
    validateJadeOrder({
      serviceId: 'remake_skill',
      clientName: 'Vân / @vandiep',
      clientContact: validTiktok,
      payerTransferInfo: validTransfer,
      musicIdea: 'https://music.example',
      needPrivacy: false,
      agreedRules: true,
    })
  );
  assert.equal(
    validateJadeOrder({
      serviceId: 'edit_req',
      clientName: 'Vân / @vandiep',
      clientContact: validTiktok,
      payerTransferInfo: validTransfer,
      musicIdea: 'https://music.example',
      needPrivacy: false,
      agreedRules: true,
    }),
    null
  );
  assert.equal(
    validateJadeOrder({
      serviceId: 'input_code',
      clientName: 'Vân / @vandiep',
      clientContact: validTiktok,
      payerTransferInfo: validTransfer,
      musicIdea: 'https://music.example',
      needPrivacy: false,
      agreedRules: true,
    }),
    null
  );
  assert.ok(
    validateJadeOrder({
      serviceId: 'remake_skill',
      clientName: 'Vân / @vandiep',
      clientContact: validTiktok,
      payerTransferInfo: validTransfer,
      musicIdea: 'https://music.example',
      needPrivacy: true,
      agreedRules: false,
    })
  );
  assert.equal(
    validateJadeOrder({
      serviceId: 'remake_skill',
      clientName: 'Vân / @vandiep',
      clientContact: validTiktok,
      payerTransferInfo: validTransfer,
      musicIdea: 'https://music.example',
      needPrivacy: true,
      agreedRules: true,
    }),
    null
  );
});

test('validateSkillShopOrder requires >= 1 skill, @username, TikTok account URL, payerTransferInfo (no ZaloPay), mandatory +10k Privacy fee, and seal', () => {
  const validTiktok = 'https://www.tiktok.com/@linh';
  const validTransfer = 'VCB - TRAN THI LINH';
  assert.ok(
    validateSkillShopOrder({
      selectedCount: 0,
      clientName: '@a',
      clientContact: validTiktok,
      payerTransferInfo: validTransfer,
      needPrivacy: true,
      agreedRules: true,
    })
  );
  // Non-TikTok contact string must fail validation
  assert.ok(
    validateSkillShopOrder({
      selectedCount: 2,
      clientName: 'Linh @linh',
      clientContact: 'Dis linh#1',
      payerTransferInfo: validTransfer,
      needPrivacy: true,
      agreedRules: true,
    })
  );
  // Missing payerTransferInfo or ZaloPay mention must fail
  assert.ok(
    validateSkillShopOrder({
      selectedCount: 2,
      clientName: 'Linh @linh',
      clientContact: validTiktok,
      payerTransferInfo: '   ',
      needPrivacy: true,
      agreedRules: true,
    })
  );
  assert.ok(
    validateSkillShopOrder({
      selectedCount: 2,
      clientName: 'Linh @linh',
      clientContact: validTiktok,
      payerTransferInfo: 'Zalo Pay - Linh',
      needPrivacy: true,
      agreedRules: true,
    })
  );
  // Missing mandatory Privacy checkbox must fail validation
  assert.ok(
    validateSkillShopOrder({
      selectedCount: 2,
      clientName: 'Linh @linh',
      clientContact: validTiktok,
      payerTransferInfo: validTransfer,
      needPrivacy: false,
      agreedRules: true,
    })
  );
  assert.equal(
    validateSkillShopOrder({
      selectedCount: 2,
      clientName: 'Linh @linh',
      clientContact: validTiktok,
      payerTransferInfo: validTransfer,
      needPrivacy: true,
      agreedRules: true,
    }),
    null
  );
});

test('calculatePollPercentages sums cleanly to 100%', () => {
  assert.deepEqual(calculatePollPercentages(0, 0), {
    total: 0,
    leftPercent: 50,
    rightPercent: 50,
  });
  assert.deepEqual(calculatePollPercentages(18, 15), {
    total: 33,
    leftPercent: 55,
    rightPercent: 45,
  });
});

test('filterSamples supports Skill, Intro, Màu, Pj, VIP lock, Code mới ra lò, and search query', () => {
  assert.deepEqual(
    [...FILTER_TAGS],
    ['Tất cả', NEW_CODES_FILTER_TAG, 'Skill', 'Intro', 'Màu', 'Pj', '🔒']
  );
  assert.deepEqual(
    [...SKILL_SHOP_CATEGORIES],
    ['Tất cả', 'Skill', 'Intro', 'Màu', 'Pj']
  );
  assert.equal(filterSamples(INITIAL_DEMO_SAMPLES, 'Tất cả', '').length, 6);
  assert.equal(filterSamples(INITIAL_DEMO_SAMPLES, 'Skill', '').length, 3);
  assert.equal(filterSamples(INITIAL_DEMO_SAMPLES, 'Intro', '').length, 1);
  assert.equal(filterSamples(INITIAL_DEMO_SAMPLES, 'Màu', '').length, 1);
  assert.equal(filterSamples(INITIAL_DEMO_SAMPLES, 'Pj', '').length, 1);
  assert.equal(filterSamples(INITIAL_DEMO_SAMPLES, '🔒', '').length, 1);
  assert.equal(matchesSampleCategory('Múa skill', 'Skill'), true);
  assert.equal(matchesSampleCategory('Coloring', 'Màu'), true);
  const byCode = filterSamples(INITIAL_DEMO_SAMPLES, 'Tất cả', '#s03');
  assert.equal(byCode.length, 1);
  assert.equal(byCode[0].id, 'demo_3');
});

test('validateVipPasscode distinguishes global pass vs per-sample PIN', () => {
  assert.equal(validateVipPasscode('hoathanh', 'HOATHANH', 'secret'), 'global');
  assert.equal(validateVipPasscode('SECRET', 'HOATHANH', 'secret'), 'sample');
  assert.equal(validateVipPasscode('wrong', 'HOATHANH', 'secret'), null);
});

test('parseGuideBlocks and lookupOrders and normalizeSettings behave deterministically', () => {
  const blocks = parseGuideBlocks('# Title\n| Detail line\nPlain line');
  assert.deepEqual(blocks, [
    { type: 'heading', text: '# Title' },
    { type: 'quote', text: 'Detail line' },
    { type: 'text', text: 'Plain line' },
  ]);

  const normalized = normalizeSettings({
    splashSubtitle: 'TÀNG ẢNH LƯU QUANG • 1~5S',
    subQuote: 'Tàng Ảnh Các • Lưu giữ nhịp điệu 1~5s',
  });
  assert.equal(normalized.splashSubtitle, 'Tàng Ảnh Lưu Quang');
  assert.equal(normalized.subQuote, 'Tàng Ảnh Các');

  const orders: OrderTicket[] = [
    {
      ticketId: '#NG-1024',
      date: '13/12/2026',
      client: 'Vân / @vandiep',
      contact: 'Tik @vandiep',
      serviceName: 'Edit theo yêu cầu',
      qty: 1,
      vibe: 'Múa skill',
      aspect: '9:16',
      codes: [],
      needPrivacy: false,
      idea: 'Test',
      priceDisplay: '35k',
    },
  ];
  assert.equal(lookupOrders(orders, '@vandiep').length, 1);
  assert.equal(lookupOrders(orders, '#ng-1024').length, 1);
  assert.equal(lookupOrders(orders, 'unknown').length, 0);
});

test('SAMPLE_CATEGORIES contains exactly Skill, Intro, Màu, Code, and Pj', () => {
  assert.deepEqual([...SAMPLE_CATEGORIES], ['Skill', 'Intro', 'Màu', 'Code', 'Pj']);
});

test('isShowcaseSample, isShowcaseCodeSample, and filterSamples exclude Gieo Quẻ codes from Code mới ra lò', () => {
  const codeOnlyQr = {
    ...INITIAL_DEMO_SAMPLES[0],
    id: 'code_qr_1',
    code: '#S99',
    title: 'Code QR Gieo Quẻ',
    category: 'Code',
    isNew: true,
    isDemo: false,
    codeType: 'skill_qr' as const,
  };
  const codeOnlyDrv = {
    ...INITIAL_DEMO_SAMPLES[0],
    id: 'code_drv_1',
    code: '#S98',
    title: 'ID Nhạc Dài',
    category: 'Code',
    isNew: true,
    isDemo: false,
    codeType: 'long_drv' as const,
  };
  const showcaseCodeCategory = {
    ...INITIAL_DEMO_SAMPLES[0],
    id: 'code_showcase_1',
    code: '#S97',
    title: 'Code Trưng Bày Mới',
    category: 'Code',
    isNew: true,
    isDemo: false,
    codeType: 'none' as const,
  };
  const showcaseIntro = {
    ...INITIAL_DEMO_SAMPLES[0],
    id: 'showcase_intro_1',
    code: '#S96',
    title: 'Mẫu Intro Mới',
    category: 'Intro',
    isNew: true,
    isDemo: false,
    codeType: 'none' as const,
  };

  assert.equal(isShowcaseSample(codeOnlyQr), false);
  assert.equal(isShowcaseSample(codeOnlyDrv), false);
  assert.equal(isShowcaseSample(showcaseCodeCategory), true);
  assert.equal(isShowcaseSample(showcaseIntro), true);
  assert.equal(isShowcaseSample(INITIAL_DEMO_SAMPLES[5]), true); // vip_locked

  assert.equal(isShowcaseCodeSample(codeOnlyQr), false);
  assert.equal(isShowcaseCodeSample(codeOnlyDrv), false);
  assert.equal(isShowcaseCodeSample(showcaseCodeCategory), true);
  assert.equal(isShowcaseCodeSample(showcaseIntro), false);

  const combined = [
    codeOnlyQr,
    codeOnlyDrv,
    showcaseCodeCategory,
    showcaseIntro,
    ...INITIAL_DEMO_SAMPLES,
  ];
  // Main "Tất cả" excludes Gieo Quẻ code-only videos
  const visible = filterSamples(combined, 'Tất cả', '');
  assert.equal(visible.length, INITIAL_DEMO_SAMPLES.length + 2);
  assert.equal(visible.some((s) => s.id === 'code_qr_1'), false);
  assert.equal(visible.some((s) => s.id === 'code_drv_1'), false);
  assert.equal(visible.some((s) => s.id === 'code_showcase_1'), true);
  assert.equal(visible.some((s) => s.id === 'showcase_intro_1'), true);
  assert.equal(filterSamples(combined, 'Tất cả', '#s99').length, 0);

  // "🌟 Code mới ra lò" excludes Gieo Quẻ QR/DRV codes, while keeping showcase Codes AND new skills/intros/pj
  const newCodes = filterSamples(combined, NEW_CODES_FILTER_TAG, '');
  assert.deepEqual(
    newCodes.map((s) => s.id),
    ['code_showcase_1', 'showcase_intro_1', 'demo_1', 'demo_2', 'demo_3']
  );
  assert.equal(newCodes.some((s) => s.id === 'code_qr_1'), false);
  assert.equal(newCodes.some((s) => s.id === 'code_drv_1'), false);
  assert.equal(newCodes.some((s) => s.id === 'demo_4'), false);
  assert.equal(filterSamples(combined, NEW_CODES_FILTER_TAG, '#s99').length, 0);
  assert.equal(filterSamples(combined, NEW_CODES_FILTER_TAG, '#s97').length, 1);
  assert.equal(filterSamples(combined, NEW_CODES_FILTER_TAG, '#s96').length, 1);

  // Strictly caps "🌟 Code mới ra lò" to the first 6 newest items
  assert.equal(NEW_CODES_MAX_ITEMS, 6);
  const nineNewItems = Array.from({ length: 9 }, (_, i) => ({
    ...INITIAL_DEMO_SAMPLES[0],
    id: `new_item_${i + 1}`,
    code: `#S${80 - i}`,
    title: `Mẫu Mới ${i + 1}`,
    category: i % 2 === 0 ? 'Code' : 'Skill',
    isNew: true,
    isDemo: false,
    codeType: 'none' as const,
  }));
  const capped = filterSamples(
    [codeOnlyQr, ...nineNewItems],
    NEW_CODES_FILTER_TAG,
    ''
  );
  assert.equal(capped.length, 6);
  assert.deepEqual(
    capped.map((s) => s.id),
    ['new_item_1', 'new_item_2', 'new_item_3', 'new_item_4', 'new_item_5', 'new_item_6']
  );
  assert.equal(filterSamples([codeOnlyQr, ...nineNewItems], NEW_CODES_FILTER_TAG, '#S74').length, 0);
});

test('paginateSamples limits visible items to 6 per page and computes remaining count', () => {
  const items = Array.from({ length: 10 }, (_, i) => i + 1);
  const page1 = paginateSamples(items, 6, 6);
  assert.equal(page1.visibleItems.length, 6);
  assert.equal(page1.hasMore, true);
  assert.equal(page1.remainingCount, 4);
  assert.equal(page1.nextVisibleCount, 12);

  const page2 = paginateSamples(items, page1.nextVisibleCount, 6);
  assert.equal(page2.visibleItems.length, 10);
  assert.equal(page2.hasMore, false);
  assert.equal(page2.remainingCount, 0);
});

test('isValidExternalVideoUrl accepts http(s) links and rejects data/javascript URLs', () => {
  assert.equal(isValidExternalVideoUrl('https://cdn.example.com/clip.mp4'), true);
  assert.equal(isValidExternalVideoUrl('http://example.com/demo.mp4'), true);
  assert.equal(isValidExternalVideoUrl('data:video/mp4;base64,AAAA'), false);
  assert.equal(isValidExternalVideoUrl('javascript:alert(1)'), false);
  assert.equal(isValidExternalVideoUrl(''), false);
});

test('sanitizeSamplesForStorage strips any data: Base64 video URLs', () => {
  const dirty = [
    {
      ...INITIAL_DEMO_SAMPLES[0],
      videoUrl: 'data:video/mp4;base64,AAAA',
    },
    {
      ...INITIAL_DEMO_SAMPLES[1],
      videoUrl: 'https://cdn.example.com/safe.mp4',
    },
  ];
  const cleaned = sanitizeSamplesForStorage(dirty);
  assert.equal(cleaned[0].videoUrl, undefined);
  assert.equal(cleaned[1].videoUrl, 'https://cdn.example.com/safe.mp4');
});

test('getBackdropParticleCount reduces particle count significantly on mobile screens', () => {
  const mobileSplash = getBackdropParticleCount(390, true, false);
  const desktopSplash = getBackdropParticleCount(1440, true, false);
  assert.ok(mobileSplash < desktopSplash);
  assert.ok(mobileSplash <= 80);

  const mobileAmbient = getBackdropParticleCount(390, false, false);
  const desktopAmbient = getBackdropParticleCount(1440, false, false);
  assert.ok(mobileAmbient < desktopAmbient);
  assert.ok(mobileAmbient <= 10);
});

test('sortSamplesNewestFirst puts newest uploaded samples at the top even after reversed bulk cloud sync', () => {
  const olderUploadedLaterSynced = {
    ...INITIAL_DEMO_SAMPLES[0],
    id: 'sample_1770000001000',
    code: '#S07',
    isDemo: false,
    createdAtMs: 1779999999000, // synced later during bulk upload
  };
  const newestUploadedFirstSynced = {
    ...INITIAL_DEMO_SAMPLES[0],
    id: 'sample_1770000074000',
    code: '#S74',
    isDemo: false,
    createdAtMs: 1779999991000, // synced earlier during bulk upload
  };
  const middleSample = {
    ...INITIAL_DEMO_SAMPLES[0],
    id: 'sample_1770000030000',
    code: '#S30',
    isDemo: false,
    createdAtMs: 1779999995000,
  };
  const demoSample = {
    ...INITIAL_DEMO_SAMPLES[0],
    isDemo: true,
    createdAtMs: 1780000000000,
  };

  const sorted = sortSamplesNewestFirst([
    demoSample,
    olderUploadedLaterSynced,
    middleSample,
    newestUploadedFirstSynced,
  ]);

  assert.deepEqual(
    sorted.map((s) => s.code),
    ['#S74', '#S30', '#S07', '#S01']
  );
});

test('getNextSampleCode increments above the highest existing sample code number', () => {
  const list = [
    { ...INITIAL_DEMO_SAMPLES[0], code: '#S74' },
    { ...INITIAL_DEMO_SAMPLES[1], code: '#S12' },
  ];
  assert.equal(getNextSampleCode(list), '#S75');
});

test('per-skill price sanitization, formatting, and dynamic Skill Shop estimates work accurately', () => {
  assert.equal(sanitizeSamplePrice('15k'), 15);
  assert.equal(sanitizeSamplePrice(' 25 '), 25);
  assert.equal(sanitizeSamplePrice(-5), 0);
  assert.equal(sanitizeSamplePrice('abc'), 0);
  assert.equal(formatSamplePrice(12), '12k');
  assert.equal(formatSamplePrice(0), 'Chưa nhập giá');
  assert.equal(formatSamplePrice(undefined), 'Chưa nhập giá');

  const pricedA = { ...INITIAL_DEMO_SAMPLES[0], code: '#S10', title: 'Hoả Điệp', price: 10 };
  const pricedB = { ...INITIAL_DEMO_SAMPLES[1], code: '#S11', title: 'Nguyệt Ảnh', price: 15 };
  const unpricedC = { ...INITIAL_DEMO_SAMPLES[2], code: '#S12', title: 'Tơ Hồng', price: 0 };

  assert.equal(calculateSkillShopEstimate([]), '0đ');
  assert.equal(calculateSkillShopEstimate([pricedA, pricedB], false), '25k');
  assert.equal(calculateSkillShopEstimate([pricedA, pricedB], true), '35k');
  assert.equal(calculateSkillShopEstimate([pricedA, unpricedC], false), '10k + 1 mẫu chưa có giá');
  assert.equal(calculateSkillShopEstimate([pricedA, unpricedC], true), '20k + 1 mẫu chưa có giá');
  assert.equal(calculateSkillShopEstimate([unpricedC], false), 'Chưa có giá');
  assert.equal(calculateSkillShopEstimate([unpricedC], true), '10k + 1 mẫu chưa có giá');
  assert.equal(formatOrderSkillLabel(pricedA), '#S10 (Hoả Điệp) • 10k');
  assert.equal(formatOrderSkillLabel(unpricedC), '#S12 (Tơ Hồng)');
});

test('resolveOrderSelectedSkills matches both legacy and priced order codes against samples', () => {
  const catalog = [
    { ...INITIAL_DEMO_SAMPLES[0], code: '#S74', title: 'Điệp Ảnh Phi Vũ', price: 12 },
    { ...INITIAL_DEMO_SAMPLES[1], code: '#S55', title: 'Minh Đăng', price: 0 },
  ];

  const resolved = resolveOrderSelectedSkills(
    [
      '#S74 (Điệp Ảnh Phi Vũ) • 12k',
      '#S55 (Minh Đăng)',
      '#S99 (Mẫu đã xoá) • 20k',
    ],
    catalog
  );

  assert.equal(resolved.length, 3);
  assert.equal(resolved[0].code, '#S74');
  assert.equal(resolved[0].title, 'Điệp Ảnh Phi Vũ');
  assert.equal(resolved[0].priceLabel, '12k');
  assert.equal(resolved[0].sample?.id, catalog[0].id);

  assert.equal(resolved[1].code, '#S55');
  assert.equal(resolved[1].priceLabel, 'Chưa nhập giá');
  assert.equal(resolved[1].sample?.id, catalog[1].id);

  assert.equal(resolved[2].code, '#S99');
  assert.equal(resolved[2].title, 'Mẫu đã xoá');
  assert.equal(resolved[2].priceLabel, '20k');
  assert.equal(resolved[2].sample, undefined);
});

test('daily Gieo Quẻ limit allows 2 draws per day, blocks the 3rd, and resets next day', () => {
  assert.equal(DAILY_FORTUNE_LIMIT, 2);
  assert.equal(getLocalDateKey(new Date(2026, 11, 13)), '2026-12-13');

  const day1 = '2026-12-13';
  const day2 = '2026-12-14';

  assert.equal(getRemainingFortuneDraws(null, day1), 2);

  const draw1 = consumeFortuneDraw(null, day1, 'sample_1');
  assert.equal(draw1.allowed, true);
  assert.equal(draw1.remaining, 1);
  assert.equal(draw1.nextState.count, 1);
  assert.equal(draw1.nextState.lastSampleId, 'sample_1');
  assert.equal(getRemainingFortuneDraws(draw1.nextState, day1), 1);

  const draw2 = consumeFortuneDraw(draw1.nextState, day1, 'sample_2');
  assert.equal(draw2.allowed, true);
  assert.equal(draw2.remaining, 0);
  assert.equal(draw2.nextState.count, 2);
  assert.equal(getRemainingFortuneDraws(draw2.nextState, day1), 0);

  const draw3 = consumeFortuneDraw(draw2.nextState, day1, 'sample_3');
  assert.equal(draw3.allowed, false);
  assert.equal(draw3.remaining, 0);
  assert.equal(draw3.nextState.count, 2);
  assert.equal(draw3.nextState.lastSampleId, 'sample_2');

  // Resets automatically on the next calendar day and does not leak yesterday's sampleId on a miss
  assert.equal(getRemainingFortuneDraws(draw2.nextState, day2), 2);
  const nextDayMiss = consumeFortuneDraw(draw2.nextState, day2, undefined);
  assert.equal(nextDayMiss.allowed, true);
  assert.equal(nextDayMiss.remaining, 1);
  assert.equal(nextDayMiss.nextState.dateKey, day2);
  assert.equal(nextDayMiss.nextState.count, 1);
  assert.equal(nextDayMiss.nextState.lastSampleId, undefined);
});

test('rollFortuneOutcome enforces exact 35% code drop rate and returns poetic blessing on 65% miss', () => {
  assert.equal(FORTUNE_WIN_PROBABILITY, 0.35);

  const pool = INITIAL_DEMO_SAMPLES.slice(0, 3);

  // Strictly below 0.35 -> wins a sample
  const winLow = rollFortuneOutcome(pool, 0.0, 0.1);
  assert.equal(winLow.won, true);
  if (winLow.won) assert.equal(winLow.sample.id, pool[0].id);

  const winEdge = rollFortuneOutcome(pool, 0.3499, 0.7);
  assert.equal(winEdge.won, true);
  if (winEdge.won) assert.equal(winEdge.sample.id, pool[2].id);

  // At or above 0.35 -> misses and returns a blessing slip
  const missEdge = rollFortuneOutcome(pool, 0.35, 0.2);
  assert.equal(missEdge.won, false);
  if (!missEdge.won) {
    assert.ok(missEdge.blessing.title.length > 0);
    assert.ok(missEdge.blessing.verse.length > 0);
  }

  const missHigh = rollFortuneOutcome(pool, 0.99, 0.8);
  assert.equal(missHigh.won, false);

  // Empty pool always misses even if roll < 0.35
  const emptyMiss = rollFortuneOutcome([], 0.01, 0.5);
  assert.equal(emptyMiss.won, false);

  // Exact 350/1000 wins across uniform [0, 1) distribution
  let wins = 0;
  for (let i = 0; i < 1000; i++) {
    if (rollFortuneOutcome(pool, i / 1000, (i % 3) / 3).won) {
      wins += 1;
    }
  }
  assert.equal(wins, 350);
});



