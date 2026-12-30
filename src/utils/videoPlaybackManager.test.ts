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

test('VideoPlaybackCoordinator allows 8 concurrent videos (all 6 showcase + 2 poll) on mobile & desktop and suspends background page videos when modal opens', () => {
  assert.equal(getRecommendedConcurrentVideos(390), 8);
  assert.equal(getRecommendedConcurrentVideos(1280), 8);

  const coord = new VideoPlaybackCoordinator(3);
  const active: Record<string, boolean> = {};

  ['page1', 'page2', 'page3', 'page4'].forEach((id) => {
    coord.register(id, (a) => { active[id] = a; }, 'page');
  });
  coord.register('modal1', (a) => { active.modal1 = a; }, 'modal');

  ['page1', 'page2', 'page3', 'page4'].forEach((id) => coord.setVisibility(id, true, 0.9));
  assert.deepEqual(coord.getActiveIds(), ['page1', 'page2', 'page3']);

  // Modal opens: suspend page background videos so only modal video runs
  coord.setBackgroundSuspended(true);
  assert.deepEqual(coord.getActiveIds(), []);

  coord.setVisibility('modal1', true, 0.8);
  assert.deepEqual(coord.getActiveIds(), ['modal1']);

  // Admin modal opens: suspend ALL decoders
  coord.setAllSuspended(true);
  assert.deepEqual(coord.getActiveIds(), []);

  // Close all modals: top 3 page videos resume cleanly
  coord.setAllSuspended(false);
  coord.setBackgroundSuspended(false);
  coord.unregister('modal1');
  assert.deepEqual(coord.getActiveIds(), ['page1', 'page2', 'page3']);

  // Showcase row (priority 2) wins all 3 slots over poll cards (priority 1) when strongly visible
  const coord2 = new VideoPlaybackCoordinator(3);
  coord2.register('pollLeft', () => {}, 'page', 1);
  coord2.register('pollRight', () => {}, 'page', 1);
  coord2.register('show1', () => {}, 'page', 2);
  coord2.register('show2', () => {}, 'page', 2);
  coord2.register('show3', () => {}, 'page', 2);

  // Initially only poll is strongly visible -> both poll videos play
  coord2.setVisibility('pollLeft', true, 0.9);
  coord2.setVisibility('pollRight', true, 0.9);
  coord2.setVisibility('show1', true, 0.2);
  assert.deepEqual(coord2.getActiveIds(), ['pollLeft', 'pollRight', 'show1']);

  // Once the first 3 showcase videos are strongly visible (>= 0.5) -> all 3 showcase videos play
  coord2.setVisibility('show1', true, 0.9);
  coord2.setVisibility('show2', true, 0.9);
  coord2.setVisibility('show3', true, 0.9);
  assert.deepEqual(coord2.getActiveIds(), ['show1', 'show2', 'show3']);
});
