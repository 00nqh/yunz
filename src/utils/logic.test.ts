import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_DEMO_SAMPLES, SAMPLE_CATEGORIES } from '../constants';
import {
  DAILY_FORTUNE_LIMIT,
  calculateOrderEstimate,
  calculatePollPercentages,
  calculateSkillShopEstimate,
  consumeFortuneDraw,
  filterSamples,
  formatOrderSkillLabel,
  formatSamplePrice,
  getBackdropParticleCount,
  getLocalDateKey,
  getNextSampleCode,
  getRemainingFortuneDraws,
  hashSecretPin,
  isShowcaseSample,
  isValidExternalVideoUrl,
  lookupOrders,
  normalizeSettings,
  paginateSamples,
  parseGuideBlocks,
  resolveOrderSelectedSkills,
  resolveOrderStyle,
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

test('calculateOrderEstimate handles fixed and ranged pricing services', () => {
  assert.deepEqual(calculateOrderEstimate('edit_req', 2), {
    serviceName: 'Edit theo yêu cầu',
    qty: 2,
    priceDisplay: '70k',
  });
  assert.deepEqual(calculateOrderEstimate('input_code', 1), {
    serviceName: 'Nhập code',
    qty: 1,
    priceDisplay: '15k',
  });
  assert.deepEqual(calculateOrderEstimate('remake_skill', 3), {
    serviceName: 'Remake skill',
    qty: 3,
    priceDisplay: '15–21k',
  });
  assert.equal(calculateSkillShopEstimate(0), '0k');
  assert.equal(calculateSkillShopEstimate(2), '10–14k');
});

test('resolveOrderStyle adapts style options per service type', () => {
  assert.equal(resolveOrderStyle('remake_skill', 'Múa skill'), 'Theo skill yêu cầu');
  assert.equal(resolveOrderStyle('input_code', 'Múa skill'), 'Code có sẵn');
  assert.equal(resolveOrderStyle('input_code', 'Code trong trang'), 'Code trong trang');
  assert.equal(resolveOrderStyle('edit_req', 'Velocity'), 'Múa text');
  assert.equal(resolveOrderStyle('edit_req', 'Múa ảnh'), 'Múa ảnh');
});

test('validateJadeOrder enforces all 3 required fields, @username, and seal agreement', () => {
  assert.ok(
    validateJadeOrder({
      clientName: '',
      clientContact: 'Tik @a',
      musicIdea: 'link',
      agreedRules: true,
    })
  );
  assert.ok(
    validateJadeOrder({
      clientName: 'Vân không có a còng',
      clientContact: 'Tik @a',
      musicIdea: 'link',
      agreedRules: true,
    })
  );
  assert.ok(
    validateJadeOrder({
      clientName: 'Vân / @vandiep',
      clientContact: 'Tik @vandiep',
      musicIdea: 'https://music.example',
      agreedRules: false,
    })
  );
  assert.equal(
    validateJadeOrder({
      clientName: 'Vân / @vandiep',
      clientContact: 'Tik @vandiep',
      musicIdea: 'https://music.example',
      agreedRules: true,
    }),
    null
  );
});

test('validateSkillShopOrder requires >= 1 skill, @username, contact, and seal', () => {
  assert.ok(
    validateSkillShopOrder({
      selectedCount: 0,
      clientName: '@a',
      clientContact: 'fb',
      agreedRules: true,
    })
  );
  assert.equal(
    validateSkillShopOrder({
      selectedCount: 2,
      clientName: 'Linh @linh',
      clientContact: 'Dis linh#1',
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

test('filterSamples supports tags, VIP lock filter, new filter, and search query', () => {
  assert.equal(filterSamples(INITIAL_DEMO_SAMPLES, 'Tất cả', '').length, 6);
  assert.equal(filterSamples(INITIAL_DEMO_SAMPLES, '🌟 Mới ra lò', '').length, 3);
  assert.equal(filterSamples(INITIAL_DEMO_SAMPLES, '🔒', '').length, 1);
  assert.equal(filterSamples(INITIAL_DEMO_SAMPLES, 'Velocity', '').length, 1);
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

test('isShowcaseSample and filterSamples exclude non-showcase code videos from showcase grid', () => {
  const codeOnlyQr = {
    ...INITIAL_DEMO_SAMPLES[0],
    id: 'code_qr_1',
    code: '#S99',
    title: 'Code QR Gieo Quẻ',
    category: 'Code',
    codeType: 'skill_qr' as const,
  };
  const codeOnlyDrv = {
    ...INITIAL_DEMO_SAMPLES[0],
    id: 'code_drv_1',
    code: '#S98',
    title: 'ID Nhạc Dài',
    category: 'Code',
    codeType: 'long_drv' as const,
  };
  const showcaseCode = {
    ...INITIAL_DEMO_SAMPLES[0],
    id: 'showcase_code_1',
    code: '#S97',
    title: 'Mẫu Trưng Bày Mới',
    category: 'Intro',
    codeType: 'none' as const,
  };

  assert.equal(isShowcaseSample(codeOnlyQr), false);
  assert.equal(isShowcaseSample(codeOnlyDrv), false);
  assert.equal(isShowcaseSample(showcaseCode), true);
  assert.equal(isShowcaseSample(INITIAL_DEMO_SAMPLES[5]), true); // vip_locked

  const combined = [codeOnlyQr, codeOnlyDrv, showcaseCode, ...INITIAL_DEMO_SAMPLES];
  const visible = filterSamples(combined, 'Tất cả', '');
  assert.equal(visible.length, INITIAL_DEMO_SAMPLES.length + 1);
  assert.equal(visible.some((s) => s.id === 'code_qr_1'), false);
  assert.equal(visible.some((s) => s.id === 'code_drv_1'), false);
  assert.equal(visible.some((s) => s.id === 'showcase_code_1'), true);
  assert.equal(filterSamples(combined, 'Tất cả', '#s99').length, 0);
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
  assert.equal(formatSamplePrice(0), '5–7k');
  assert.equal(formatSamplePrice(undefined), '5–7k');

  const pricedA = { ...INITIAL_DEMO_SAMPLES[0], code: '#S10', title: 'Hoả Điệp', price: 10 };
  const pricedB = { ...INITIAL_DEMO_SAMPLES[1], code: '#S11', title: 'Nguyệt Ảnh', price: 15 };
  const unpricedC = { ...INITIAL_DEMO_SAMPLES[2], code: '#S12', title: 'Tơ Hồng', price: 0 };

  assert.equal(calculateSkillShopEstimate([]), '0k');
  assert.equal(calculateSkillShopEstimate([pricedA, pricedB]), '25k');
  assert.equal(calculateSkillShopEstimate([pricedA, unpricedC]), '15–17k');
  assert.equal(calculateSkillShopEstimate([unpricedC]), '5–7k');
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
  assert.equal(resolved[1].priceLabel, '5–7k');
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

  // Resets automatically on the next calendar day
  assert.equal(getRemainingFortuneDraws(draw2.nextState, day2), 2);
  const nextDayDraw = consumeFortuneDraw(draw2.nextState, day2, 'sample_4');
  assert.equal(nextDayDraw.allowed, true);
  assert.equal(nextDayDraw.remaining, 1);
  assert.equal(nextDayDraw.nextState.dateKey, day2);
  assert.equal(nextDayDraw.nextState.count, 1);
});



