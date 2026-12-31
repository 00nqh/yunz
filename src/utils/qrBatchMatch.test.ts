import test from 'node:test';
import assert from 'node:assert/strict';
import type { SampleItem, SampleVaultSecret } from '../types';
import {
  autoFillUnmatchedQrItemsInOrder,
  extractBaseSampleTitle,
  getSampleQrCloudStatus,
  matchBatchQrCandidatesToSamples,
  parsePrintedDurationSeconds,
  selectSamplesNeedingQrRecovery,
} from './qrBatchMatch';

function makeSample(overrides: Partial<SampleItem> & { id: string; code: string; title: string }): SampleItem {
  return {
    id: overrides.id,
    code: overrides.code,
    title: overrides.title,
    category: overrides.category || 'Skill',
    aspect: overrides.aspect || '9:16',
    duration: overrides.duration ?? 3.0,
    software: overrides.software || '60fps',
    desc: overrides.desc || '',
    likes: overrides.likes ?? 1,
    price: overrides.price ?? 10,
    isNew: overrides.isNew ?? true,
    isDemo: overrides.isDemo ?? false,
    scene: overrides.scene || 'lanterns',
    codeType: overrides.codeType || 'none',
    locked: overrides.locked ?? false,
    hasAutoDelivery: overrides.hasAutoDelivery ?? true,
    videoUrl:
      overrides.videoUrl ||
      'https://res.cloudinary.com/i712k4br/video/upload/v1/sample.mp4',
    qrUrls: overrides.qrUrls || [],
    isCloudSynced: true,
    createdAtMs: overrides.createdAtMs,
  };
}

test('getSampleQrCloudStatus detects old-cloud QRs in sampleVault even after video moved to new cloud', () => {
  const s91 = makeSample({
    id: 's91',
    code: '#S91',
    title: 'Tên Dự án 126',
    videoUrl: 'https://res.cloudinary.com/i712k4br/video/upload/v1/s91.mp4',
    hasAutoDelivery: true,
  });
  const oldVault: SampleVaultSecret = {
    sampleId: 's91',
    qrUrls: ['https://res.cloudinary.com/wz1q571j/image/upload/v1/s91_qr.png'],
    drvUrl: '',
    deliveryNote: '',
  };
  const newVault: SampleVaultSecret = {
    sampleId: 's91',
    qrUrls: ['https://res.cloudinary.com/i712k4br/image/upload/v1/s91_qr.png'],
    drvUrl: '',
    deliveryNote: '',
  };

  const oldStatus = getSampleQrCloudStatus(s91, oldVault, 'i712k4br');
  assert.equal(oldStatus.state, 'old_cloud');
  assert.equal(oldStatus.needsQrRecovery, true);
  assert.equal(oldStatus.qrCount, 1);

  const newStatus = getSampleQrCloudStatus(s91, newVault, 'i712k4br');
  assert.equal(newStatus.state, 'ready');
  assert.equal(newStatus.needsQrRecovery, false);

  const gachaOld = makeSample({
    id: 's10',
    code: '#S10',
    title: 'Quẻ Free',
    codeType: 'skill_qr',
    hasAutoDelivery: false,
    price: 0,
    qrUrls: ['https://res.cloudinary.com/wz1q571j/image/upload/v1/free_qr.png'],
  });
  const list = selectSamplesNeedingQrRecovery(
    [s91, gachaOld],
    { s91: newVault },
    'i712k4br'
  );
  assert.deepEqual(
    list.map((x) => x.id),
    ['s10']
  );
});

test('extractBaseSampleTitle and parsePrintedDurationSeconds handle creator suffixes and ignore aspect ratios', () => {
  assert.equal(
    extractBaseSampleTitle('Khuê Mộc Lang || id: @00.nqh'),
    'Khuê Mộc Lang'
  );
  assert.equal(
    extractBaseSampleTitle('Hai Thế Giới | id: @00.nqh'),
    'Hai Thế Giới'
  );
  assert.equal(extractBaseSampleTitle('Tên Dự án 126'), 'Tên Dự án 126');

  assert.equal(
    parsePrintedDurationSeconds('1080x1920 • 9:16 • 60fps • 00:17 • 1.2 MB'),
    17
  );
  assert.equal(parsePrintedDurationSeconds('Khung 16:9 • 4:3'), null);
});

test('matchBatchQrCandidatesToSamples filters non-QR photos, deduplicates payloads, and matches codes, filenames, and OCR headers accurately', () => {
  const samples: SampleItem[] = [
    makeSample({
      id: 's91',
      code: '#S91',
      title: 'Tên Dự án 126',
      duration: 1.03,
      createdAtMs: 1_790_000_910_000,
    }),
    makeSample({
      id: 's90',
      code: '#S90',
      title: 'Khuê Mộc Lang || id: @00.nqh',
      duration: 17.03,
      createdAtMs: 1_790_000_900_000,
    }),
    makeSample({
      id: 's88',
      code: '#S88',
      title: 'Vì Người Không Xứng Đáng || id: @00.nqh',
      duration: 20.23,
      createdAtMs: 1_790_000_880_000,
    }),
    makeSample({
      id: 's87',
      code: '#S87',
      title: 'Phần tử',
      duration: 1.57,
      createdAtMs: 1_790_000_870_000,
    }),
    makeSample({
      id: 's74',
      code: '#S74',
      title: 'Phần tử mới 134',
      duration: 1.65,
      createdAtMs: 1_790_000_740_000,
    }),
    makeSample({
      id: 's73',
      code: '#S73',
      title: 'Phần tử mới 131',
      duration: 1.65,
      createdAtMs: 1_790_000_730_000,
    }),
    makeSample({
      id: 's40',
      code: '#S40',
      title: 'Phần tử',
      duration: 5.1,
      createdAtMs: 1_790_000_400_000,
    }),
  ];

  const result = matchBatchQrCandidatesToSamples([
    // Non-QR anime wallpaper mixed in Album -> automatically skipped
    {
      id: 'c_anime',
      fileName: 'IMG_4001.JPG',
      isQrDetected: false,
      qrData: '',
    },
    // OCR diacritic-stripped match on IMG_xxxx with creator suffix on sample ("Khuê Mộc Lang || id: @00.nqh")
    {
      id: 'c_s90',
      fileName: 'IMG_4502.PNG',
      isQrDetected: true,
      qrData: 'http://alight.link/khue_moc_lang',
      ocrText: 'Alight Motion\nKhue Moc Lang\n1080x1920 • 60fps • 00:17',
    },
    // Duplicate swipe of the exact same QR card -> deduplicated
    {
      id: 'c_s90_dup',
      fileName: 'IMG_4503.PNG',
      isQrDetected: true,
      qrData: 'http://alight.link/khue_moc_lang',
      ocrText: 'Khuê Mộc Lang',
    },
    // Exact numbered project guard: 134 must match #S74 (134), NEVER #S73 (131)
    {
      id: 'c_s74',
      fileName: 'IMG_4510.PNG',
      isQrDetected: true,
      qrData: 'http://alight.link/ptm134',
      ocrText: 'Phan tu moi 134\n00:02',
    },
    // Filename match
    {
      id: 'c_s91',
      fileName: 'Tên Dự án 126.png',
      isQrDetected: true,
      qrData: 'http://alight.link/tda126',
    },
    // Explicit #Sxx code in filename
    {
      id: 'c_s88',
      fileName: 'S88_qr.png',
      isQrDetected: true,
      qrData: 'http://alight.link/vnkxd',
    },
    // Duplicate title "Phần tử": printed duration 00:05 ties directly to #S40 (5.1s) over #S87 (1.57s)!
    {
      id: 'c_s40',
      fileName: 'IMG_4520.PNG',
      isQrDetected: true,
      qrData: 'http://alight.link/pt_5sec',
      ocrText: 'Phần tử\n1080x1920 • 00:05',
    },
    // Unmatched pure cropped QR without header text
    {
      id: 'c_unknown',
      fileName: 'IMG_4599.PNG',
      isQrDetected: true,
      qrData: 'http://alight.link/cropped_only',
      ocrText: '',
    },
  ], samples);

  assert.deepEqual(result.skippedNonQrIds, ['c_anime']);
  assert.deepEqual(result.skippedDuplicateIds, ['c_s90_dup']);
  assert.equal(result.staged.length, 6);

  const byCand = Object.fromEntries(
    result.staged.map((s) => [s.candidateId, s.matchedSampleId])
  );
  assert.equal(byCand.c_s90, 's90');
  assert.equal(byCand.c_s74, 's74');
  assert.equal(byCand.c_s91, 's91');
  assert.equal(byCand.c_s88, 's88');
  assert.equal(byCand.c_s40, 's40');
  assert.equal(byCand.c_unknown, '');

  // Sequential auto-fill assigns remaining unmatched QR to remaining unassigned samples (#S87 then #S73)
  const filled = autoFillUnmatchedQrItemsInOrder(
    result.staged,
    samples,
    'newest_first'
  );
  const filledUnknown = filled.find((x) => x.candidateId === 'c_unknown');
  assert.equal(filledUnknown?.matchedSampleId, 's87');
});
