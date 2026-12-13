import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCustomTrackFirestoreFields,
  buildGuestNoteFirestoreFields,
  buildOrderFirestoreFields,
  buildPavilionSettingsFields,
  buildPollFirestoreFields,
  buildPrivateSettingsFields,
  buildSampleFirestoreFields,
  isOwnerAdminUser,
  isValidFirestoreId,
  parseQrUrlsInput,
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
  assert.equal(built.videoUrl, '');
  assert.deepEqual(built.qrUrls, ['https://cdn.example.com/qr1.png']);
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

test('buildOrderFirestoreFields forces pending status and clamps qty & codes', () => {
  const payload = buildOrderFirestoreFields(
    {
      ticketId: '#NG-9999',
      date: '13/12/2026',
      client: 'Vân / @vandiep',
      contact: 'Tik @vandiep',
      serviceName: 'Edit theo yêu cầu',
      qty: 999,
      vibe: 'Múa skill',
      aspect: '9:16',
      codes: Array.from({ length: 40 }, (_, i) => `#S${i}`),
      needPrivacy: true,
      idea: 'Edit mượt 60fps',
      priceDisplay: '35k',
      status: 'completed',
    },
    'ord_123'
  );
  assert.equal(payload.id, 'ord_123');
  assert.equal(payload.status, 'pending');
  assert.equal(payload.qty, 50);
  assert.equal(payload.codes.length, 30);
});

test('settings, poll, guestNote, and customTrack builders strip unsafe URLs', () => {
  const pubSettings = buildPavilionSettingsFields(
    { ...DEFAULT_SETTINGS, customMp3Url: 'data:audio/mp3;base64,abc' },
    true
  );
  assert.equal(pubSettings.customMp3Url, '');
  assert.equal(pubSettings.hideDefaultTracks, true);

  const privSettings = buildPrivateSettingsFields('https://discord.com/api/webhooks/123/abc');
  assert.equal(privSettings.discordWebhook, 'https://discord.com/api/webhooks/123/abc');

  const poll = buildPollFirestoreFields({
    ...DEFAULT_POLL,
    leftVideoUrl: 'https://cdn.example.com/left.mp4',
    rightVideoUrl: 'data:video/mp4;base64,bad',
  });
  assert.equal(poll.leftVideoUrl, 'https://cdn.example.com/left.mp4');
  assert.equal(poll.rightVideoUrl, '');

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
