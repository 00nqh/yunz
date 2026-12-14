import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VideoPlaybackCoordinator,
  getRecommendedConcurrentVideos,
} from './videoPlaybackManager';

test('VideoPlaybackCoordinator caps concurrent active videos at 3 and promotes waiting visible slots', () => {
  const coord = new VideoPlaybackCoordinator(3);
  const states: Record<string, boolean> = {};

  ['v1', 'v2', 'v3', 'v4', 'v5'].forEach((id) => {
    states[id] = false;
    coord.register(id, (active) => {
      states[id] = active;
    });
  });

  // All 5 visible with equal ratio -> only first 3 active
  ['v1', 'v2', 'v3', 'v4', 'v5'].forEach((id) => coord.setVisibility(id, true, 0.8));
  assert.deepEqual(coord.getActiveIds(), ['v1', 'v2', 'v3']);
  assert.equal(states.v1, true);
  assert.equal(states.v3, true);
  assert.equal(states.v4, false);
  assert.equal(states.v5, false);

  // Scroll v1 out of view -> v1 pauses immediately and v4 gets promoted
  coord.setVisibility('v1', false, 0);
  assert.equal(states.v1, false);
  assert.deepEqual(coord.getActiveIds(), ['v2', 'v3', 'v4']);
  assert.equal(states.v4, true);

  // Page hidden -> all pause
  coord.setPageHidden(true);
  assert.deepEqual(coord.getActiveIds(), []);
  assert.equal(states.v2, false);

  // Page visible again -> resumes top 3 visible
  coord.setPageHidden(false);
  assert.deepEqual(coord.getActiveIds(), ['v2', 'v3', 'v4']);

  // Unregister v2 -> promotes v5
  coord.unregister('v2');
  assert.deepEqual(coord.getActiveIds(), ['v3', 'v4', 'v5']);
});

test('VideoPlaybackCoordinator suspends background page videos when modal opens and enforces mobile 1-video cap', () => {
  assert.equal(getRecommendedConcurrentVideos(390), 1);
  assert.equal(getRecommendedConcurrentVideos(1280), 3);

  const coord = new VideoPlaybackCoordinator(1);
  const active: Record<string, boolean> = {};

  coord.register('page1', (a) => { active.page1 = a; }, 'page');
  coord.register('modal1', (a) => { active.modal1 = a; }, 'modal');

  coord.setVisibility('page1', true, 0.9);
  assert.deepEqual(coord.getActiveIds(), ['page1']);

  // Modal opens: suspend page background videos so only modal video runs
  coord.setBackgroundSuspended(true);
  assert.deepEqual(coord.getActiveIds(), []);

  coord.setVisibility('modal1', true, 0.8);
  assert.deepEqual(coord.getActiveIds(), ['modal1']);

  // Admin modal opens: suspend ALL decoders
  coord.setAllSuspended(true);
  assert.deepEqual(coord.getActiveIds(), []);

  // Close all modals: page video resumes cleanly
  coord.setAllSuspended(false);
  coord.setBackgroundSuspended(false);
  coord.unregister('modal1');
  assert.deepEqual(coord.getActiveIds(), ['page1']);
});
