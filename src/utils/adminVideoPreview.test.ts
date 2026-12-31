import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveAdminPreviewMediaSources } from './adminVideoPreview';
import {
  markCloudinaryVideoTransformFailed,
  resetCloudinaryTransformBypassForTests,
} from './cloudinaryUpload';

test('prioritizes newly picked Album blob URL without stale cloud poster', () => {
  resetCloudinaryTransformBypassForTests();
  const res = resolveAdminPreviewMediaSources({
    blobPreviewUrl: 'blob:https://00nqh.github.io/local-album-1',
    externalVideoUrl:
      'https://res.cloudinary.com/i712k4br/video/upload/v1740000000/van_diep_cac/samples/s1.mov',
    posterThumbUrl: 'https://res.cloudinary.com/i712k4br/image/upload/old.jpg',
  });

  assert.equal(res.activeVideoSrc, 'blob:https://00nqh.github.io/local-album-1');
  assert.equal(res.posterSrc, '');
  assert.equal(res.canFallbackToRawExternal, false);
  assert.equal(res.hasAnySource, true);
});

test('derives optimized f_mp4 H.264 stream and JPEG poster for Cloudinary video URLs', () => {
  resetCloudinaryTransformBypassForTests();
  const raw =
    'https://res.cloudinary.com/i712k4br/video/upload/v1740000000/van_diep_cac/samples/skill_cieng.mov';
  const res = resolveAdminPreviewMediaSources({
    externalVideoUrl: raw,
  });

  assert.equal(
    res.activeVideoSrc,
    'https://res.cloudinary.com/i712k4br/video/upload/c_limit,w_360,q_auto:eco,f_mp4/v1740000000/van_diep_cac/samples/skill_cieng.mov'
  );
  assert.equal(
    res.posterSrc,
    'https://res.cloudinary.com/i712k4br/video/upload/so_0,f_jpg,q_auto,w_480/v1740000000/van_diep_cac/samples/skill_cieng.jpg'
  );
  assert.equal(res.canFallbackToRawExternal, true);
});

test('falls back to raw external URL when transform fallback is active or cloud is bypassed', () => {
  resetCloudinaryTransformBypassForTests();
  const raw =
    'https://res.cloudinary.com/i712k4br/video/upload/v1740000000/van_diep_cac/samples/skill_cieng.mp4';

  const fallbackRes = resolveAdminPreviewMediaSources({
    externalVideoUrl: raw,
    useRawExternalFallback: true,
  });
  assert.equal(fallbackRes.activeVideoSrc, raw);
  assert.equal(fallbackRes.canFallbackToRawExternal, false);

  markCloudinaryVideoTransformFailed(raw);
  const bypassedRes = resolveAdminPreviewMediaSources({
    externalVideoUrl: raw,
  });
  assert.equal(bypassedRes.activeVideoSrc, raw);
  assert.equal(bypassedRes.posterSrc, '');
  resetCloudinaryTransformBypassForTests();
});

test('falls back to IndexedDB blob URL when external URL is absent or fails', () => {
  resetCloudinaryTransformBypassForTests();
  const res = resolveAdminPreviewMediaSources({
    externalVideoUrl: 'https://example.com/broken.mp4',
    rawExternalFailed: true,
    idbVideoBlobUrl: 'blob:https://00nqh.github.io/idb-video-1',
    idbThumbBlobUrl: 'blob:https://00nqh.github.io/idb-thumb-1',
  });

  assert.equal(res.activeVideoSrc, 'blob:https://00nqh.github.io/idb-video-1');
  assert.equal(res.posterSrc, 'blob:https://00nqh.github.io/idb-thumb-1');
  assert.equal(res.hasAnySource, true);
});
