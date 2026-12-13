import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_DEMO_SAMPLES, SAMPLE_CATEGORIES } from '../constants';
import {
  calculateOrderEstimate,
  calculatePollPercentages,
  calculateSkillShopEstimate,
  filterSamples,
  hashSecretPin,
  lookupOrders,
  normalizeSettings,
  parseGuideBlocks,
  resolveOrderStyle,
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

test('SAMPLE_CATEGORIES only contains Intro, Skill, and Màu', () => {
  assert.deepEqual([...SAMPLE_CATEGORIES], ['Intro', 'Skill', 'Màu']);
});
