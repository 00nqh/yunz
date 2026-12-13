import test from 'node:test';
import assert from 'node:assert/strict';
import { VideoPlaybackCoordinator } from './videoPlaybackManager';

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
