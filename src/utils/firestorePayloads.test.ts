import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCustomTrackFirestoreFields,
  buildGuestNoteFirestoreFields,
  buildOrderFirestoreFields,
  buildPavilionSettingsFields,
  buildPaymentSessionCreateFields,
  buildPollFirestoreFields,
  buildPrivateSettingsFields,
  buildSampleFirestoreFields,
  buildSampleVaultFirestoreFields,
  isOwnerAdminUser,
  isValidFirestoreId,
  parseQrUrlsInput,
  sanitizeDeliveredItems,
  sanitizeExternalUrl,
} from './firestorePayloads';
import { DEFAULT_POLL, DEFAULT_SETTINGS } from '../constants';
import type { SampleItem } from '../types';

test('isValidFirestoreId rejects path traversal, spaces, and >128 chars', () => {
  assert.equal(isValidFirestoreId('sample_123-abc'), true);
  assert.equal(isValidFirestoreId('../admin'), false);
  assert.equal(isValidFirestoreId('has space'), false);
  assert.equal(isValidFirestoreId('a'.repeat(129)), false);
  assert.equal(isValidFirestoreId(''), false);
});

test('sanitizeExternalUrl drops base64 data URIs and javascript URIs', () => {
  assert.equal(
    sanitizeExternalUrl('data:video/mp4;base64,AAAA'),
    ''
  );
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), '');
  assert.equal(
    sanitizeExternalUrl('https://cdn.example.com/clip.mp4'),
    'https://cdn.example.com/clip.mp4'
  );
});

test('isOwnerAdminUser requires verified email matching owner account', () => {
  assert.equal(
    isOwnerAdminUser({ email: 'zanavalueteam@gmail.com', emailVerified: true }),
    true
  );
  assert.equal(
    isOwnerAdminUser({ email: 'zanavalueteam@gmail.com', emailVerified: false }),
    false
  );
  assert.equal(
    isOwnerAdminUser({ email: 'other@gmail.com', emailVerified: true }),
    false
  );
  assert.equal(isOwnerAdminUser(null), false);
});

test('buildSampleFirestoreFields enforces blueprint caps and drops base64 URLs', () => {
  const raw: SampleItem = {
    id: 'sample_42',
    code: '#S42',
    title: 'A'.repeat(300),
    category: 'Skill',
    aspect: '9:16',
    duration: 999,
    software: 'AE',
    desc: 'D'.repeat(1500),
    likes: -5,
    price: 18.7,
    isNew: true,
    isDemo: false,
    scene: 'lanterns',
    codeType: 'skill_qr',
    locked: false,
    hasAutoDelivery: true,
    videoUrl: 'data:video/mp4;base64,AAAA',
    qrUrls: [
      'https://cdn.example.com/qr1.png',
      'javascript:evil()',
      'data:image/png;base64,BBB',
    ],
  };

  const built = buildSampleFirestoreFields(raw);
  assert.equal(built.id, 'sample_42');
  assert.equal(built.title.length, 160);
  assert.equal(built.desc.length, 1000);
  assert.equal(built.duration, 600);
  assert.equal(built.likes, 0);
  assert.equal(built.price, 18);
  assert.equal(built.isPublic, true);
  assert.equal(built.hasAutoDelivery, true);
  assert.equal(built.videoUrl, '');
  assert.deepEqual(built.qrUrls, ['https://cdn.example.com/qr1.png']);
});

test('buildSampleVaultFirestoreFields strips unsafe URLs and caps note length', () => {
  const built = buildSampleVaultFirestoreFields({
    sampleId: 'sample_77',
    qrUrls: [
      'https://res.cloudinary.com/demo/image/upload/qr1.png',
      'data:image/png;base64,AAAA',
    ],
    drvUrl: 'https://drive.google.com/file/d/abc123/view',
    deliveryNote: 'N'.repeat(1500),
  });
  assert.equal(built.sampleId, 'sample_77');
  assert.deepEqual(built.qrUrls, [
    'https://res.cloudinary.com/demo/image/upload/qr1.png',
  ]);
  assert.equal(built.drvUrl, 'https://drive.google.com/file/d/abc123/view');
  assert.equal(built.deliveryNote.length, 1000);
});

test('buildPaymentSessionCreateFields forces clean pending status and empty deliveredItems', () => {
  const built = buildPaymentSessionCreateFields({
    sessionId: 'pay_0123456789abcdef0123456789abcdef',
    orderId: 'ord_999',
    ticketId: '#SK-1234',
    paymentCode: 'vdc7k9m2xa',
    amountVnd: 25000,
    sampleIds: ['sample_1', '../evil', 'sample_2'],
    itemLabels: ['#S01 Skill 1', '#S02 Skill 2'],
  });
  assert.equal(built.status, 'pending');
  assert.equal(built.paidAmountVnd, 0);
  assert.equal(built.sepayTxId, '');
  assert.equal(built.deliveredItems.length, 0);
  assert.equal(built.paymentCode, 'VDC7K9M2XA');
  assert.deepEqual(built.sampleIds, ['sample_1', 'sample_2']);

  const delivered = sanitizeDeliveredItems([
    {
      sampleId: 'sample_1',
      code: '#S01',
      title: 'Test',
      qrUrls: ['https://cdn.example.com/q.png', 'javascript:alert(1)'],
      drvUrl: 'https://drive.google.com/a',
      deliveryNote: 'Enjoy!',
    },
  ]);
  assert.deepEqual(delivered[0].qrUrls, ['https://cdn.example.com/q.png']);
});

test('parseQrUrlsInput filters invalid lines and caps at 10 URLs', () => {
  const lines = [
    ...Array.from({ length: 12 }, (_, i) => `https://img.example.com/qr${i}.png`),
    'not-a-url',
    'data:image/png;base64,123',
  ].join('\n');
  const parsed = parseQrUrlsInput(lines);
  assert.equal(parsed.length, 10);
  assert.equal(parsed[0], 'https://img.example.com/qr0.png');
});

test('buildOrderFirestoreFields forces pending status, preserves payerTransferInfo, blocks transfer receipt spoofing, and clamps qty & codes', () => {
  const payload = buildOrderFirestoreFields(
    {
      ticketId: '#NG-9999',
      date: '13/12/2026',
      client: 'Vân / @vandiep',
      contact: 'https://www.tiktok.com/@vandiep',
      payerTransferInfo: 'MB Bank - NGUYEN VAN A',
      serviceName: 'Edit theo yêu cầu',
      qty: 999,
      vibe: 'Múa skill',
      aspect: '9:16',
      codes: Array.from({ length: 40 }, (_, i) => `#S${i}`),
      needPrivacy: true,
      idea: 'Edit mượt 60fps',
      priceDisplay: '35k',
      status: 'completed',
      paymentSessionId: 'pay_0123456789abcdef0123456789abcdef',
      paymentCode: 'VDC7K9M2XA',
      amountVnd: 35000,
      sampleIds: ['sample_1', '../bad'],
      paidAmountVnd: 999999,
      transferRef: 'SPOOFED_TX',
      transferContent: 'SPOOFED_MEMO',
    },
    'ord_123'
  );
  assert.equal(payload.id, 'ord_123');
  assert.equal(payload.status, 'pending');
  assert.equal(payload.qty, 50);
  assert.equal(payload.codes.length, 30);
  assert.equal(payload.paymentCode, 'VDC7K9M2XA');
  assert.equal(payload.amountVnd, 35000);
  assert.deepEqual(payload.sampleIds, ['sample_1']);
  assert.equal(payload.payerTransferInfo, 'MB Bank - NGUYEN VAN A');
  assert.equal(payload.paidAmountVnd, 0);
  assert.equal(payload.transferRef, '');
  assert.equal(payload.transferContent, '');
});

test('settings, poll, guestNote, and customTrack builders strip unsafe URLs', () => {
  const pubSettings = buildPavilionSettingsFields(
    {
      ...DEFAULT_SETTINGS,
      customMp3Url: 'data:audio/mp3;base64,abc',
      bankCode: 'mb',
      bankAccountNo: '0123 456 789',
      bankAccountName: 'NGUYEN VAN A',
    },
    true
  );
  assert.equal(pubSettings.customMp3Url, '');
  assert.equal(pubSettings.hideDefaultTracks, true);
  assert.equal(pubSettings.bankCode, 'MB');
  assert.equal(pubSettings.bankAccountNo, '0123456789');

  const privSettings = buildPrivateSettingsFields('https://discord.com/api/webhooks/123/abc');
  assert.equal(privSettings.discordWebhook, 'https://discord.com/api/webhooks/123/abc');

  const poll = buildPollFirestoreFields({
    ...DEFAULT_POLL,
    leftVideoUrl: 'https://cdn.example.com/left.mp4',
    rightVideoUrl: 'data:video/mp4;base64,bad',
  });
  assert.equal(poll.leftVideoUrl, 'https://cdn.example.com/left.mp4');
  assert.equal(poll.rightVideoUrl, '');
  assert.equal(poll.enabled, true);

  const disabledPoll = buildPollFirestoreFields({
    ...DEFAULT_POLL,
    enabled: false,
  });
  assert.equal(disabledPoll.enabled, false);

  const note = buildGuestNoteFirestoreFields({
    id: 'gn_1',
    author: 'Khách',
    text: 'Rất đẹp!',
    time: 'Hôm nay',
  });
  assert.equal(note.isPublic, true);

  assert.equal(
    buildCustomTrackFirestoreFields({
      id: 'track_1',
      name: 'Local only',
      hasIdbBlob: true,
      externalUrl: '',
    }),
    null
  );
});
