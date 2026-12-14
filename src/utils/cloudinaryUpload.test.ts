import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_CLOUDINARY_FREE_BYTES,
  buildCloudinaryUploadUrl,
  deriveCloudinaryOptimizedVideoUrl,
  deriveCloudinaryVideoPosterUrl,
  formatCloudinaryErrorMessage,
  inferUploadFileExtension,
  isCloudinaryConfigured,
  sanitizeCloudinaryConfig,
  selectLocalSamplesNeedingCloudSync,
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

  it('derives lightweight H.264 preview URLs for Cloudinary raw videos and preserves audio/external URLs', () => {
    assert.equal(
      deriveCloudinaryOptimizedVideoUrl(
        'https://res.cloudinary.com/demo/video/upload/v1700000000/vdc/clip.mp4',
        480
      ),
      'https://res.cloudinary.com/demo/video/upload/c_limit,w_480,q_auto:good,f_mp4/v1700000000/vdc/clip.mp4'
    );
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
});
