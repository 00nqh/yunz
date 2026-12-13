import { MAX_CONCURRENT_VIDEOS } from '../constants';

interface VideoSlotEntry {
  id: string;
  order: number;
  visible: boolean;
  ratio: number;
  onChange: (active: boolean) => void;
  active: boolean;
}

/**
 * Coordinates visible video viewports so at most `maxConcurrent` (default 3)
 * videos are actively mounted/playing at once, preventing iOS Safari hardware
 * decoder exhaustion and RAM crashes.
 */
export class VideoPlaybackCoordinator {
  private readonly maxConcurrent: number;
  private entries = new Map<string, VideoSlotEntry>();
  private nextOrder = 1;
  private pageHidden = false;

  constructor(maxConcurrent = MAX_CONCURRENT_VIDEOS) {
    this.maxConcurrent = Math.max(1, maxConcurrent);
  }

  register(id: string, onChange: (active: boolean) => void): void {
    if (this.entries.has(id)) {
      const existing = this.entries.get(id)!;
      existing.onChange = onChange;
      return;
    }
    this.entries.set(id, {
      id,
      order: this.nextOrder++,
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

  getActiveIds(): string[] {
    const active: string[] = [];
    this.entries.forEach((e) => {
      if (e.active) active.push(e.id);
    });
    return active;
  }

  private recompute(): void {
    const allowed = new Set<string>();
    if (!this.pageHidden) {
      const candidates = Array.from(this.entries.values())
        .filter((e) => e.visible)
        .sort((a, b) => {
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

export const sharedVideoCoordinator = new VideoPlaybackCoordinator(
  MAX_CONCURRENT_VIDEOS
);

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    sharedVideoCoordinator.setPageHidden(document.hidden);
  });
}
