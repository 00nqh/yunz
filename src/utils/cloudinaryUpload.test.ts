import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_CLOUDINARY_FREE_BYTES,
  buildCloudinaryUploadUrl,
  deriveCloudinaryAudioStreamUrl,
  deriveCloudinaryOptimizedVideoUrl,
  deriveCloudinaryVideoPosterUrl,
  extractCloudinaryCloudName,
  formatCloudinaryErrorMessage,
  inferUploadFileExtension,
  isCloudinaryConfigured,
  isCloudinaryUrlOnDifferentCloud,
  isCloudinaryVideoTransformBypassed,
  isDerivedCloudinaryVideoPosterUrl,
  markCloudinaryVideoTransformFailed,
  matchBatchVideoFilesToSamples,
  migrateRemoteUrlToCloudinary,
  normalizeVideoMatchName,
  pollHasVideosOnOtherClouds,
  resetCloudinaryTransformBypassForTests,
  sanitizeCloudinaryConfig,
  selectLocalSamplesNeedingCloudSync,
  selectSamplesOnOtherClouds,
  stripCloudinaryTransformations,
  uploadBlobToCloudinary,
} from './cloudinaryUpload.ts';
import type { SampleItem } from '../types.ts';

function makeSample(overrides: Partial<SampleItem> = {}): SampleItem {
  return {
    id: 's_1',
    code: '#S01',
    title: 'Sample 1',
    category: 'Skill',
    aspect: '9:16',
    duration: 2.5,
    software: '60fps',
    desc: '',
    likes: 0,
    isNew: true,
    isDemo: false,
    scene: 'lanterns',
    codeType: 'none',
    locked: false,
    ...overrides,
  };
}

describe('cloudinaryUpload pure helpers', () => {
  it('validates and sanitizes cloudName and uploadPreset slugs', () => {
    assert.deepEqual(sanitizeCloudinaryConfig('  my_cloud-1  ', ' vdc_unsigned '), {
      cloudName: 'my_cloud-1',
      uploadPreset: 'vdc_unsigned',
    });
    assert.equal(isCloudinaryConfigured('my_cloud', 'vdc_unsigned'), true);
    assert.equal(isCloudinaryConfigured('https://bad.url/x', 'vdc_unsigned'), false);
    assert.equal(isCloudinaryConfigured('my_cloud', ''), false);
  });

  it('builds valid Cloudinary upload endpoints', () => {
    assert.equal(
      buildCloudinaryUploadUrl('demo_cloud', 'video'),
      'https://api.cloudinary.com/v1_1/demo_cloud/video/upload'
    );
    assert.equal(
      buildCloudinaryUploadUrl('demo_cloud', 'image'),
      'https://api.cloudinary.com/v1_1/demo_cloud/image/upload'
    );
    assert.throws(() => buildCloudinaryUploadUrl('bad cloud!', 'video'));
  });

  it('derives lightweight JPEG video poster URLs from Cloudinary video URLs', () => {
    assert.equal(
      deriveCloudinaryVideoPosterUrl(
        'https://res.cloudinary.com/demo/video/upload/v1700000000/vdc/clip.mp4'
      ),
      'https://res.cloudinary.com/demo/video/upload/so_0,f_jpg,q_auto,w_480/v1700000000/vdc/clip.jpg'
    );
    assert.equal(
      deriveCloudinaryVideoPosterUrl('https://files.catbox.moe/abc.mp4'),
      ''
    );
  });

  it('derives lightweight H.264 preview URLs for Cloudinary raw videos and bypasses transforms when cloud quota/strict mode fails', () => {
    resetCloudinaryTransformBypassForTests();
    const rawUrl =
      'https://res.cloudinary.com/demo/video/upload/v1700000000/vdc/clip.mp4';
    assert.equal(extractCloudinaryCloudName(rawUrl), 'demo');
    assert.equal(isCloudinaryVideoTransformBypassed(rawUrl), false);
    assert.equal(
      deriveCloudinaryOptimizedVideoUrl(rawUrl),
      'https://res.cloudinary.com/demo/video/upload/c_limit,w_360,q_auto:eco,f_mp4/v1700000000/vdc/clip.mp4'
    );

    // Once marked failed, subsequent calls on that cloud return the raw video URL directly
    markCloudinaryVideoTransformFailed(rawUrl);
    assert.equal(isCloudinaryVideoTransformBypassed(rawUrl), true);
    assert.equal(deriveCloudinaryOptimizedVideoUrl(rawUrl, 320), rawUrl);

    // Other clouds still get optimized preview URLs
    assert.equal(
      deriveCloudinaryOptimizedVideoUrl(
        'https://res.cloudinary.com/other_cloud/video/upload/v1700000000/vdc/clip.mp4',
        320
      ),
      'https://res.cloudinary.com/other_cloud/video/upload/c_limit,w_320,q_auto:eco,f_mp4/v1700000000/vdc/clip.mp4'
    );
    resetCloudinaryTransformBypassForTests();

    // Already transformed URL is left untouched
    assert.equal(
      deriveCloudinaryOptimizedVideoUrl(
        'https://res.cloudinary.com/demo/video/upload/q_auto/v1700000000/vdc/clip.mp4'
      ),
      'https://res.cloudinary.com/demo/video/upload/q_auto/v1700000000/vdc/clip.mp4'
    );
    // Audio files and external URLs remain unchanged
    assert.equal(
      deriveCloudinaryOptimizedVideoUrl(
        'https://res.cloudinary.com/demo/video/upload/v1700000000/vdc/song.mp3'
      ),
      'https://res.cloudinary.com/demo/video/upload/v1700000000/vdc/song.mp3'
    );
    assert.equal(
      deriveCloudinaryOptimizedVideoUrl('https://files.catbox.moe/abc.mp4'),
      'https://files.catbox.moe/abc.mp4'
    );

    // Converts Cloudinary .mp4 / .mov music videos into pure audio/mpeg f_mp3 streams for iOS Safari <audio>
    assert.equal(
      deriveCloudinaryAudioStreamUrl(
        'https://res.cloudinary.com/i712k4br/video/upload/v1798605614/van_diep_cac/music/hhmamnbykwbwpb5ryoei.mp4'
      ),
      'https://res.cloudinary.com/i712k4br/video/upload/f_mp3/v1798605614/van_diep_cac/music/hhmamnbykwbwpb5ryoei.mp3'
    );
    assert.equal(
      deriveCloudinaryAudioStreamUrl(
        'https://res.cloudinary.com/i712k4br/video/upload/v1798605614/van_diep_cac/music/track.MOV'
      ),
      'https://res.cloudinary.com/i712k4br/video/upload/f_mp3/v1798605614/van_diep_cac/music/track.mp3'
    );
    // Already pure audio extensions or already-transformed f_mp3 URLs stay untouched
    assert.equal(
      deriveCloudinaryAudioStreamUrl(
        'https://res.cloudinary.com/i712k4br/video/upload/f_mp3/v1798605614/van_diep_cac/music/hhmamnbykwbwpb5ryoei.mp3'
      ),
      'https://res.cloudinary.com/i712k4br/video/upload/f_mp3/v1798605614/van_diep_cac/music/hhmamnbykwbwpb5ryoei.mp3'
    );
    assert.equal(
      deriveCloudinaryAudioStreamUrl(
        'https://res.cloudinary.com/i712k4br/video/upload/v1798605614/van_diep_cac/music/native.mp3'
      ),
      'https://res.cloudinary.com/i712k4br/video/upload/v1798605614/van_diep_cac/music/native.mp3'
    );
  });

  it('selects non-demo samples that still need cloud sync or media upload', () => {
    const samples: SampleItem[] = [
      makeSample({ id: 'demo_1', isDemo: true, isCloudSynced: false }),
      makeSample({
        id: 'synced_ok',
        isCloudSynced: true,
        videoUrl: 'https://res.cloudinary.com/x/video/upload/a.mp4',
      }),
      makeSample({
        id: 'local_only_video',
        isCloudSynced: false,
        hasIdbVideo: true,
      }),
      makeSample({
        id: 'synced_missing_video',
        isCloudSynced: true,
        hasIdbVideo: true,
        videoUrl: '',
      }),
      makeSample({
        id: 'synced_missing_qr',
        isCloudSynced: true,
        codeType: 'skill_qr',
        videoUrl: 'https://res.cloudinary.com/x/video/upload/b.mp4',
        qrKeys: ['qr_1'],
        qrUrls: [],
      }),
    ];

    const pending = selectLocalSamplesNeedingCloudSync(samples);
    assert.deepEqual(
      pending.map((s) => s.id),
      ['local_only_video', 'synced_missing_video', 'synced_missing_qr']
    );
  });

  it('infers proper upload file extension from filename or blob mime', () => {
    assert.equal(
      inferUploadFileExtension(new Blob(['x'], { type: 'video/mp4' }), 'video', 'mix_144p.mp4'),
      'mp4'
    );
    assert.equal(
      inferUploadFileExtension(new Blob(['x'], { type: 'audio/mp4' }), 'video', 'track.m4a'),
      'm4a'
    );
    assert.equal(
      inferUploadFileExtension(new Blob(['x'], { type: 'audio/mpeg' }), 'video'),
      'mp3'
    );
    assert.equal(
      inferUploadFileExtension(new Blob(['x'], { type: 'image/png' }), 'image'),
      'png'
    );
  });

  it('maps common Cloudinary error responses to clear Vietnamese messages', () => {
    assert.match(
      formatCloudinaryErrorMessage(400, 'Empty file'),
      /rỗng \(0 KB\)/
    );
    assert.match(
      formatCloudinaryErrorMessage(400, 'Upload preset must be whitelisted for unsigned uploads'),
      /Unsigned/
    );
    assert.match(
      formatCloudinaryErrorMessage(400, 'Upload preset not found'),
      /Upload Preset/
    );
    assert.match(
      formatCloudinaryErrorMessage(401, 'Invalid cloud_name'),
      /Cloud Name/
    );
  });

  it('rejects empty blobs before attempting network upload', async () => {
    await assert.rejects(
      () =>
        uploadBlobToCloudinary(new Blob([]), {
          cloudName: 'demo_cloud',
          uploadPreset: 'vdc_unsigned',
          resourceType: 'video',
          fileName: 'empty.mp4',
        }),
      /rỗng \(0 KB\)/
    );
  });

  it('rejects blobs exceeding the 100MB Cloudinary free limit', async () => {
    const fakeHugeBlob = {
      size: MAX_CLOUDINARY_FREE_BYTES + 1,
      type: 'video/mp4',
      slice: () => new Blob([]),
    } as unknown as Blob;
    await assert.rejects(
      () =>
        uploadBlobToCloudinary(fakeHugeBlob, {
          cloudName: 'demo_cloud',
          uploadPreset: 'vdc_unsigned',
          resourceType: 'video',
        }),
      /100MB/
    );
  });

  it('strips Cloudinary transformations and identifies samples on old clouds for migration', () => {
    assert.equal(
      stripCloudinaryTransformations(
        'https://res.cloudinary.com/old_cloud/video/upload/c_limit,w_320,q_auto:good,f_mp4/v1700000000/van_diep_cac/samples/clip.mp4'
      ),
      'https://res.cloudinary.com/old_cloud/video/upload/v1700000000/van_diep_cac/samples/clip.mp4'
    );
    assert.equal(
      isDerivedCloudinaryVideoPosterUrl(
        'https://res.cloudinary.com/old_cloud/video/upload/so_0,f_jpg,q_auto,w_480/v1700000000/clip.jpg'
      ),
      true
    );
    assert.equal(
      isDerivedCloudinaryVideoPosterUrl(
        'https://res.cloudinary.com/old_cloud/image/upload/v1700000000/thumb.jpg'
      ),
      false
    );
    assert.equal(
      isCloudinaryUrlOnDifferentCloud(
        'https://res.cloudinary.com/wz1q571j/video/upload/v1/a.mp4',
        'new_cloud_2'
      ),
      true
    );
    assert.equal(
      isCloudinaryUrlOnDifferentCloud(
        'https://res.cloudinary.com/new_cloud_2/video/upload/v1/a.mp4',
        'NEW_CLOUD_2'
      ),
      false
    );

    const list: SampleItem[] = [
      makeSample({
        id: 'on_old_cloud',
        videoUrl: 'https://res.cloudinary.com/wz1q571j/video/upload/v1/a.mp4',
      }),
      makeSample({
        id: 'already_new',
        videoUrl: 'https://res.cloudinary.com/new_cloud_2/video/upload/v1/b.mp4',
        thumbUrl:
          'https://res.cloudinary.com/new_cloud_2/video/upload/so_0,f_jpg/v1/b.jpg',
      }),
      makeSample({
        id: 'old_qr_only',
        videoUrl: 'https://res.cloudinary.com/new_cloud_2/video/upload/v1/c.mp4',
        qrUrls: ['https://res.cloudinary.com/wz1q571j/image/upload/v1/qr.png'],
      }),
    ];

    assert.deepEqual(
      selectSamplesOnOtherClouds(list, 'new_cloud_2').map((s) => s.id),
      ['on_old_cloud', 'old_qr_only']
    );
    assert.equal(
      pollHasVideosOnOtherClouds(
        {
          leftVideoUrl:
            'https://res.cloudinary.com/wz1q571j/video/upload/v1/poll1.mp4',
        },
        'new_cloud_2'
      ),
      true
    );
  });

  it('migrates remote URLs directly cloud-to-cloud without client blob download when allowed', async () => {
    const origFetch = globalThis.fetch;
    const calls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push(url);
      const body = init?.body as FormData;
      assert.equal(
        body.get('file'),
        'https://res.cloudinary.com/old_cloud/video/upload/v1700/vdc/clip.mp4'
      );
      return new Response(
        JSON.stringify({
          secure_url:
            'https://res.cloudinary.com/new_cloud/video/upload/v1800/vdc/clip.mp4',
          duration: 3.45,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }) as typeof fetch;

    try {
      const res = await migrateRemoteUrlToCloudinary(
        'https://res.cloudinary.com/old_cloud/video/upload/c_limit,w_320/v1700/vdc/clip.mp4',
        {
          cloudName: 'new_cloud',
          uploadPreset: 'unsigned_preset',
          resourceType: 'video',
          folder: 'van_diep_cac/samples',
        }
      );
      assert.equal(calls.length, 1);
      assert.equal(
        res.secureUrl,
        'https://res.cloudinary.com/new_cloud/video/upload/v1800/vdc/clip.mp4'
      );
      assert.equal(res.duration, 3.45);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('surfaces explicit Verify Email / disabled cloud guidance when old cloud returns x-cld-error is disabled', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('api.cloudinary.com')) {
        return new Response(
          JSON.stringify({ error: { message: 'Error in loading remote URL 401' } }),
          { status: 400, headers: { 'content-type': 'application/json' } }
        );
      }
      return new Response('{}', {
        status: 401,
        headers: { 'x-cld-error': 'cloud_name wz1q571j is disabled' },
      });
    }) as typeof fetch;

    try {
      await assert.rejects(
        () =>
          migrateRemoteUrlToCloudinary(
            'https://res.cloudinary.com/wz1q571j/video/upload/v1798/vdc/clip.mp4',
            {
              cloudName: 'i712k4br',
              uploadPreset: 'van_diep_cac',
              resourceType: 'video',
            }
          ),
        /wz1q571j.*is disabled.*Verify Email/
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('auto-matches mixed iPhone Album video batches (NFD/NFC names, duplicate titles, custom titles) and skips unrelated clips', () => {
    // iOS NFD decomposed string vs NFC composed string
    const nfdFileName = 'Te\u0302n Du\u031B\u0323 a\u0301n 126.MP4';
    const nfcTitle = 'Tên Dự án 126';
    assert.equal(
      normalizeVideoMatchName(nfdFileName),
      normalizeVideoMatchName(nfcTitle)
    );

    const targets: SampleItem[] = [
      makeSample({
        id: 's_11',
        code: '#S11',
        title: 'Phần tử mới 59',
        duration: 0.98,
      }),
      makeSample({
        id: 's_12',
        code: '#S12',
        title: 'Phần tử mới 59',
        duration: 1.48,
      }),
      makeSample({
        id: 's_74',
        code: '#S74',
        title: 'Pha\u0302\u0300n tu\u031B\u0309 mo\u031B\u0301i 134',
        duration: 1.65,
      }),
      makeSample({
        id: 's_83',
        code: '#S83',
        title: 'skill cieng',
        duration: 3.48,
      }),
      makeSample({
        id: 's_89',
        code: '#S89',
        title: 'Hai Thế Giới || id: @00.nqh',
        duration: 27.23,
      }),
      makeSample({
        id: 's_91',
        code: '#S91',
        title: nfcTitle,
        duration: 1.03,
      }),
      makeSample({
        id: 's_unmatched_short',
        code: '#S40',
        title: 'Phần tử mới 110',
        duration: 1.52,
      }),
    ];

    const candidates = [
      // Unrelated TikTok / camera roll videos mixed into user's swipe selection
      { index: 0, fileName: 'IMG_4021.MOV', duration: 14.6 },
      { index: 1, fileName: 'RPReplay_Final171000.mp4', duration: 8.2 },
      // Unreleased Alight Motion draft with close duration to #S40 (1.52s) — MUST NOT false-match #S40!
      { index: 2, fileName: 'Phần tử mới 999.mp4', duration: 1.51 },
      // Duplicate-titled Alight Motion exports in reverse order — must disambiguate by duration
      { index: 3, fileName: 'Phần tử mới 59 (1).mp4', duration: 1.49 },
      { index: 4, fileName: 'Phần tử mới 59.mp4', duration: 0.97 },
      // Custom-renamed samples matched by unique exact duration fingerprint
      { index: 5, fileName: 'IMG_8899.MP4', duration: 27.24 },
      { index: 6, fileName: 'Tên Dự án 310.mp4', duration: 3.48 },
      // NFD filename matching NFC sample #S91 & #S74
      { index: 7, fileName: nfdFileName, duration: 1.03 },
      { index: 8, fileName: 'Phần tử mới 134.mp4', duration: 1.65 },
    ];

    const result = matchBatchVideoFilesToSamples(candidates, targets);
    // Should match 6 real samples in newest-first order (#S91 -> #S89 -> #S83 -> #S74 -> #S12 -> #S11) and skip 3 unrelated clips
    assert.equal(result.skippedCount, 3);
    assert.deepEqual(
      result.matches.map((m) => ({
        code: m.sample.code,
        candIdx: m.candidateIndex,
        reason: m.reason,
      })),
      [
        { code: '#S91', candIdx: 7, reason: 'name_and_duration' },
        { code: '#S89', candIdx: 5, reason: 'unique_duration' },
        { code: '#S83', candIdx: 6, reason: 'unique_duration' },
        { code: '#S74', candIdx: 8, reason: 'name_and_duration' },
        { code: '#S12', candIdx: 3, reason: 'name_and_duration' },
        { code: '#S11', candIdx: 4, reason: 'name_and_duration' },
      ]
    );
  });
});
