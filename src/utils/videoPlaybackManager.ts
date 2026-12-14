import { MAX_CONCURRENT_VIDEOS } from '../constants';

export type VideoSlotScope = 'page' | 'modal';

interface VideoSlotEntry {
  id: string;
  order: number;
  scope: VideoSlotScope;
  priority: number;
  visible: boolean;
  ratio: number;
  onChange: (active: boolean) => void;
  active: boolean;
}

export function getRecommendedConcurrentVideos(_viewportWidth?: number): number {
  // Allow up to 6 concurrent lightweight preview videos (2 visible 3-column rows)
  // on both mobile and desktop; mobile uses compact 320px H.264 preview streams
  // and suspends background decoders whenever modals open to stay safe on iOS Safari.
  return MAX_CONCURRENT_VIDEOS;
}

/**
 * Coordinates visible video viewports so at most `maxConcurrent` (6) videos
 * are actively mounted/playing at once, and immediately releases background
 * decoders whenever a modal or Admin studio opens.
 */
export class VideoPlaybackCoordinator {
  private maxConcurrent: number;
  private entries = new Map<string, VideoSlotEntry>();
  private nextOrder = 1;
  private pageHidden = false;
  private backgroundSuspended = false;
  private allSuspended = false;

  constructor(maxConcurrent = MAX_CONCURRENT_VIDEOS) {
    this.maxConcurrent = Math.max(1, maxConcurrent);
  }

  setMaxConcurrent(nextMax: number): void {
    const safe = Math.max(1, Math.floor(nextMax));
    if (this.maxConcurrent === safe) return;
    this.maxConcurrent = safe;
    this.recompute();
  }

  register(
    id: string,
    onChange: (active: boolean) => void,
    scope: VideoSlotScope = 'page',
    priority = 1
  ): void {
    if (this.entries.has(id)) {
      const existing = this.entries.get(id)!;
      existing.onChange = onChange;
      existing.scope = scope;
      existing.priority = priority;
      return;
    }
    this.entries.set(id, {
      id,
      order: this.nextOrder++,
      scope,
      priority,
      visible: false,
      ratio: 0,
      onChange,
      active: false,
    });
  }

  unregister(id: string): void {
    if (!this.entries.has(id)) return;
    this.entries.delete(id);
    this.recompute();
  }

  setVisibility(id: string, visible: boolean, ratio = visible ? 1 : 0): void {
    const entry = this.entries.get(id);
    if (!entry) return;
    const normalizedRatio = visible ? Math.max(0.01, ratio) : 0;
    if (entry.visible === visible && Math.abs(entry.ratio - normalizedRatio) < 0.05) {
      return;
    }
    entry.visible = visible;
    entry.ratio = normalizedRatio;
    this.recompute();
  }

  setPageHidden(hidden: boolean): void {
    if (this.pageHidden === hidden) return;
    this.pageHidden = hidden;
    this.recompute();
  }

  setBackgroundSuspended(suspended: boolean): void {
    if (this.backgroundSuspended === suspended) return;
    this.backgroundSuspended = suspended;
    this.recompute();
  }

  setAllSuspended(suspended: boolean): void {
    if (this.allSuspended === suspended) return;
    this.allSuspended = suspended;
    this.recompute();
  }

  getActiveIds(): string[] {
    const active: string[] = [];
    this.entries.forEach((e) => {
      if (e.active) active.push(e.id);
    });
    return active;
  }

  private recompute(): void {
    const allowed = new Set<string>();
    if (!this.pageHidden && !this.allSuspended) {
      const candidates = Array.from(this.entries.values())
        .filter((e) => {
          if (!e.visible) return false;
          if (this.backgroundSuspended && e.scope === 'page') return false;
          return true;
        })
        .sort((a, b) => {
          if (a.scope !== b.scope) {
            return a.scope === 'modal' ? -1 : 1;
          }
          const aStrong = a.ratio >= 0.5 ? 1 : 0;
          const bStrong = b.ratio >= 0.5 ? 1 : 0;
          if (aStrong !== bStrong) {
            return bStrong - aStrong;
          }
          if (a.priority !== b.priority) {
            return b.priority - a.priority;
          }
          if (Math.abs(b.ratio - a.ratio) > 0.15) {
            return b.ratio - a.ratio;
          }
          return a.order - b.order;
        })
        .slice(0, this.maxConcurrent);
      candidates.forEach((c) => allowed.add(c.id));
    }

    // First deactivate slots that lost permission so decoders release immediately
    this.entries.forEach((entry) => {
      if (entry.active && !allowed.has(entry.id)) {
        entry.active = false;
        entry.onChange(false);
      }
    });

    // Then activate newly granted slots
    this.entries.forEach((entry) => {
      if (!entry.active && allowed.has(entry.id)) {
        entry.active = true;
        entry.onChange(true);
      }
    });
  }
}

const initialConcurrency =
  typeof window !== 'undefined'
    ? getRecommendedConcurrentVideos(window.innerWidth)
    : MAX_CONCURRENT_VIDEOS;

export const sharedVideoCoordinator = new VideoPlaybackCoordinator(
  initialConcurrency
);

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    sharedVideoCoordinator.setPageHidden(document.hidden);
  });
}

if (typeof window !== 'undefined') {
  window.addEventListener('resize', () => {
    sharedVideoCoordinator.setMaxConcurrent(
      getRecommendedConcurrentVideos(window.innerWidth)
    );
  });
}
