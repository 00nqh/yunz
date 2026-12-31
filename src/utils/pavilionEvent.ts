import { DEFAULT_EVENT } from '../constants';
import type {
  PavilionEvent,
  PavilionEventDiscountScope,
  PavilionEventMode,
  SampleDiscountBucket,
  SampleItem,
} from '../types';
import { sanitizeSamplePrice } from './logic';

export const PRIVACY_FEE_K = 10;
export const PRIVACY_FEE_VND = 10000;
export const MAX_CHECKOUT_VND = 50000000;

export type EventLifecycleStatus = 'disabled' | 'upcoming' | 'active' | 'ended';

export function isValidEventMode(val: unknown): val is PavilionEventMode {
  return val === 'share_code' || val === 'bulk_discount' || val === 'both';
}

export function isValidEventDiscountScope(
  val: unknown
): val is PavilionEventDiscountScope {
  return (
    val === 'flat_price' ||
    val === 'exact_price' ||
    val === 'min_price' ||
    val === 'amount_off'
  );
}

export function classifySampleDiscountBucket(
  category?: string | null
): SampleDiscountBucket {
  const c = String(category || '')
    .trim()
    .toLowerCase();
  if (c === 'pj' || c === 'project') return 'pj';
  if (c === 'intro') return 'intro';
  return 'skill';
}

export interface SampleDiscountQtyContext {
  totalSelectedQty: number;
  introSelectedQty: number;
  pjSelectedQty: number;
}

export function countSelectedSamplesByBucket(
  samples: ReadonlyArray<{ category?: string | null }>
): SampleDiscountQtyContext {
  const list = Array.isArray(samples) ? samples : [];
  let introSelectedQty = 0;
  let pjSelectedQty = 0;
  for (const s of list) {
    const bucket = classifySampleDiscountBucket(s.category);
    if (bucket === 'intro') introSelectedQty += 1;
    else if (bucket === 'pj') pjSelectedQty += 1;
  }
  return {
    totalSelectedQty: list.length,
    introSelectedQty,
    pjSelectedQty,
  };
}

function clampMinQty(raw: unknown, fallback: number): number {
  return Math.min(30, Math.max(1, Math.floor(Number(raw) || fallback)));
}

function clampPriceK(raw: unknown, fallback: number): number {
  return Math.min(100000, Math.max(1, Math.floor(Number(raw) || fallback)));
}

export function normalizePavilionEvent(
  raw?: Partial<PavilionEvent> | null
): PavilionEvent {
  const base = DEFAULT_EVENT;
  if (!raw || typeof raw !== 'object') {
    return { ...base };
  }
  const startAtMs =
    Number.isFinite(Number(raw.startAtMs)) && Number(raw.startAtMs) > 0
      ? Math.floor(Number(raw.startAtMs))
      : base.startAtMs;
  const rawEndMs =
    Number.isFinite(Number(raw.endAtMs)) && Number(raw.endAtMs) > 0
      ? Math.floor(Number(raw.endAtMs))
      : base.endAtMs;
  const endAtMs = Math.max(startAtMs, rawEndMs);

  return {
    eventId:
      typeof raw.eventId === 'string' &&
      /^[a-zA-Z0-9_-]{1,128}$/.test(raw.eventId.trim())
        ? raw.eventId.trim()
        : base.eventId,
    enabled: Boolean(raw.enabled),
    title:
      typeof raw.title === 'string' && raw.title.trim().length > 0
        ? raw.title.trim().slice(0, 140)
        : base.title,
    description:
      typeof raw.description === 'string'
        ? raw.description.trim().slice(0, 600)
        : base.description,
    startAtMs,
    endAtMs,
    mode: isValidEventMode(raw.mode) ? raw.mode : base.mode,
    hideWhenEnded:
      typeof raw.hideWhenEnded === 'boolean'
        ? raw.hideWhenEnded
        : base.hideWhenEnded,
    skillDiscountEnabled:
      typeof raw.skillDiscountEnabled === 'boolean'
        ? raw.skillDiscountEnabled
        : base.skillDiscountEnabled,
    discountMinQty: clampMinQty(raw.discountMinQty, base.discountMinQty),
    discountFromPriceK: clampPriceK(
      raw.discountFromPriceK,
      base.discountFromPriceK
    ),
    discountToPriceK: clampPriceK(raw.discountToPriceK, base.discountToPriceK),
    discountScope: isValidEventDiscountScope(raw.discountScope)
      ? raw.discountScope
      : base.discountScope,
    introDiscountEnabled:
      typeof raw.introDiscountEnabled === 'boolean'
        ? raw.introDiscountEnabled
        : base.introDiscountEnabled,
    introDiscountMinQty: clampMinQty(
      raw.introDiscountMinQty,
      base.introDiscountMinQty
    ),
    introDiscountFromPriceK: clampPriceK(
      raw.introDiscountFromPriceK,
      base.introDiscountFromPriceK
    ),
    introDiscountToPriceK: clampPriceK(
      raw.introDiscountToPriceK,
      base.introDiscountToPriceK
    ),
    introDiscountScope: isValidEventDiscountScope(raw.introDiscountScope)
      ? raw.introDiscountScope
      : base.introDiscountScope,
    pjDiscountEnabled:
      typeof raw.pjDiscountEnabled === 'boolean'
        ? raw.pjDiscountEnabled
        : base.pjDiscountEnabled,
    pjDiscountMinQty: clampMinQty(raw.pjDiscountMinQty, base.pjDiscountMinQty),
    pjDiscountFromPriceK: clampPriceK(
      raw.pjDiscountFromPriceK,
      base.pjDiscountFromPriceK
    ),
    pjDiscountToPriceK: clampPriceK(
      raw.pjDiscountToPriceK,
      base.pjDiscountToPriceK
    ),
    pjDiscountScope: isValidEventDiscountScope(raw.pjDiscountScope)
      ? raw.pjDiscountScope
      : base.pjDiscountScope,
    shareLabel:
      typeof raw.shareLabel === 'string'
        ? raw.shareLabel.trim().slice(0, 140)
        : base.shareLabel,
    sharePreviewVideoUrl:
      typeof raw.sharePreviewVideoUrl === 'string' &&
      /^https?:\/\//i.test(raw.sharePreviewVideoUrl.trim())
        ? raw.sharePreviewVideoUrl.trim().slice(0, 1500)
        : '',
    hasShareReward: Boolean(raw.hasShareReward),
  };
}

export function getEventLifecycleStatus(
  event: PavilionEvent | null | undefined,
  nowMs: number = Date.now()
): EventLifecycleStatus {
  if (!event || !event.enabled) return 'disabled';
  const start = Number(event.startAtMs) || 0;
  const end = Number(event.endAtMs) || 0;
  if (start <= 0 || end < start) return 'disabled';
  if (nowMs < start) return 'upcoming';
  if (nowMs > end) return 'ended';
  return 'active';
}

export function isEventActiveAt(
  event: PavilionEvent | null | undefined,
  nowMs: number = Date.now()
): boolean {
  return getEventLifecycleStatus(event, nowMs) === 'active';
}

export function shouldDisplayEventOnStorefront(
  event: PavilionEvent | null | undefined,
  nowMs: number = Date.now()
): boolean {
  const status = getEventLifecycleStatus(event, nowMs);
  if (status === 'disabled') return false;
  if (status === 'ended' && event?.hideWhenEnded) return false;
  return true;
}

export function eventHasShareCode(
  event: Pick<PavilionEvent, 'mode'> | null | undefined
): boolean {
  if (!event) return false;
  return event.mode === 'share_code' || event.mode === 'both';
}

export function eventHasBulkDiscount(
  event: Pick<PavilionEvent, 'mode'> | null | undefined
): boolean {
  if (!event) return false;
  return event.mode === 'bulk_discount' || event.mode === 'both';
}

export function isDiscountTierConfiguredValidly(
  enabled: boolean | undefined,
  minQty: unknown,
  fromPriceK: unknown,
  toPriceK: unknown,
  scope: PavilionEventDiscountScope | undefined
): boolean {
  if (!enabled) return false;
  const mq = Math.floor(Number(minQty) || 0);
  const tk = Math.floor(Number(toPriceK) || 0);
  if (mq < 1 || mq > 30 || tk < 1) return false;
  if (scope === 'flat_price') return true;
  const fk = Math.floor(Number(fromPriceK) || 0);
  if (fk < 1) return false;
  if (scope === 'amount_off') return true;
  return tk < fk;
}

export function isEventDiscountConfiguredValidly(
  event:
    | (Pick<PavilionEvent, 'mode' | 'discountMinQty' | 'discountToPriceK'> &
        Partial<PavilionEvent>)
    | null
    | undefined
): boolean {
  if (!event || !eventHasBulkDiscount(event)) return false;
  const skillOk = isDiscountTierConfiguredValidly(
    event.skillDiscountEnabled !== false,
    event.discountMinQty,
    event.discountFromPriceK,
    event.discountToPriceK,
    event.discountScope || 'flat_price'
  );
  const introOk = isDiscountTierConfiguredValidly(
    Boolean(event.introDiscountEnabled),
    event.introDiscountMinQty,
    event.introDiscountFromPriceK,
    event.introDiscountToPriceK,
    event.introDiscountScope || 'flat_price'
  );
  const pjOk = isDiscountTierConfiguredValidly(
    Boolean(event.pjDiscountEnabled),
    event.pjDiscountMinQty,
    event.pjDiscountFromPriceK,
    event.pjDiscountToPriceK,
    event.pjDiscountScope || 'flat_price'
  );
  return skillOk || introOk || pjOk;
}

export function isEventDiscountActiveAt(
  event: PavilionEvent | null | undefined,
  nowMs: number = Date.now()
): boolean {
  return (
    isEventActiveAt(event, nowMs) && isEventDiscountConfiguredValidly(event)
  );
}

export function computeTierEffectivePriceK(
  originalK: number,
  qualifyingQty: number,
  minQty: number,
  fromPriceK: number,
  toPriceK: number,
  scope: PavilionEventDiscountScope
): number {
  if (originalK <= 0) return 0;
  const safeMinQty = Math.max(1, Math.floor(Number(minQty) || 1));
  if (qualifyingQty < safeMinQty) return originalK;

  const toK = Math.floor(Number(toPriceK) || 0);
  if (toK < 1) return originalK;

  if (scope === 'flat_price') {
    return originalK > toK ? toK : originalK;
  }

  const fromK = Math.floor(Number(fromPriceK) || 0);
  if (fromK < 1) return originalK;

  if (scope === 'amount_off') {
    if (originalK >= fromK && originalK > toK) {
      return originalK - toK;
    }
    return originalK;
  }

  if (toK >= fromK) return originalK;
  if (scope === 'min_price') {
    return originalK >= fromK ? Math.min(originalK, toK) : originalK;
  }
  return originalK === fromK ? toK : originalK;
}

/**
 * Calculates the effective price (in thousands of VND, `k`) of a single sample
 * routed strictly by category bucket (`pj` -> Pj rule only, `intro` -> Intro rule only,
 * `skill` / `màu` / `code` -> Skill rule only).
 * A `Pj` or `Intro` sample NEVER falls through to the cheap `Skill` rule even if Pj/Intro
 * discount is disabled or Skill uses `min_price` scope.
 */
export function calculateSampleEffectivePriceK(
  rawOriginalPriceK: number | undefined,
  qtyOrContext: number | SampleDiscountQtyContext,
  event?: PavilionEvent | null,
  nowMs: number = Date.now(),
  category?: string | null
): number {
  const originalK = sanitizeSamplePrice(rawOriginalPriceK);
  if (originalK <= 0) return 0;
  if (!event || !isEventDiscountActiveAt(event, nowMs)) {
    return originalK;
  }

  const ctx: SampleDiscountQtyContext =
    typeof qtyOrContext === 'number'
      ? {
          totalSelectedQty: qtyOrContext,
          introSelectedQty: qtyOrContext,
          pjSelectedQty: qtyOrContext,
        }
      : qtyOrContext;

  const bucket = classifySampleDiscountBucket(category);

  if (bucket === 'pj') {
    const pjScope = event.pjDiscountScope || 'flat_price';
    if (
      !isDiscountTierConfiguredValidly(
        Boolean(event.pjDiscountEnabled),
        event.pjDiscountMinQty,
        event.pjDiscountFromPriceK,
        event.pjDiscountToPriceK,
        pjScope
      )
    ) {
      return originalK;
    }
    return computeTierEffectivePriceK(
      originalK,
      ctx.pjSelectedQty,
      event.pjDiscountMinQty,
      event.pjDiscountFromPriceK,
      event.pjDiscountToPriceK,
      pjScope
    );
  }

  if (bucket === 'intro') {
    const introScope = event.introDiscountScope || 'flat_price';
    if (
      !isDiscountTierConfiguredValidly(
        Boolean(event.introDiscountEnabled),
        event.introDiscountMinQty,
        event.introDiscountFromPriceK,
        event.introDiscountToPriceK,
        introScope
      )
    ) {
      return originalK;
    }
    return computeTierEffectivePriceK(
      originalK,
      ctx.introSelectedQty,
      event.introDiscountMinQty,
      event.introDiscountFromPriceK,
      event.introDiscountToPriceK,
      introScope
    );
  }

  // Regular 'skill' | 'màu' | 'code' bucket
  const skillScope = event.discountScope || 'flat_price';
  if (
    !isDiscountTierConfiguredValidly(
      event.skillDiscountEnabled !== false,
      event.discountMinQty,
      event.discountFromPriceK,
      event.discountToPriceK,
      skillScope
    )
  ) {
    return originalK;
  }
  return computeTierEffectivePriceK(
    originalK,
    ctx.totalSelectedQty,
    event.discountMinQty,
    event.discountFromPriceK,
    event.discountToPriceK,
    skillScope
  );
}

export interface CheckoutItemPricing<
  T extends Pick<SampleItem, 'price'> & { category?: string }
> {
  sample: T;
  bucket: SampleDiscountBucket;
  originalPriceK: number;
  effectivePriceK: number;
  isDiscounted: boolean;
}

export interface CheckoutPricingBreakdown<
  T extends Pick<SampleItem, 'price'> & { category?: string }
> {
  items: CheckoutItemPricing<T>[];
  qtyContext: SampleDiscountQtyContext;
  unpricedCount: number;
  originalSubtotalK: number;
  effectiveSubtotalK: number;
  savedK: number;
  savedVnd: number;
  discountedItemCount: number;
  discountedByBucket: Record<SampleDiscountBucket, number>;
  discountApplied: boolean;
  eventDiscountActiveNow: boolean;
  remainingQtyForDiscount: number;
  exactTotalVnd: number;
  originalTotalVnd: number;
  estimateText: string;
}

export function calculateCheckoutPricingBreakdown<
  T extends Pick<SampleItem, 'price'> & { category?: string }
>(
  selectedSamples: ReadonlyArray<T>,
  includePrivacyFee = false,
  event?: PavilionEvent | null,
  nowMs: number = Date.now()
): CheckoutPricingBreakdown<T> {
  const safeList = Array.isArray(selectedSamples) ? selectedSamples : [];
  const qtyContext = countSelectedSamplesByBucket(safeList);
  const totalSelectedQty = qtyContext.totalSelectedQty;
  const eventDiscountActiveNow = isEventDiscountActiveAt(event, nowMs);

  let remainingQtyForDiscount = 0;
  if (event && eventDiscountActiveNow) {
    const candidates: number[] = [];
    if (event.skillDiscountEnabled !== false) {
      const minSkill = Math.max(1, Math.floor(Number(event.discountMinQty) || 1));
      candidates.push(Math.max(0, minSkill - totalSelectedQty));
    }
    if (event.introDiscountEnabled) {
      const minIntro = Math.max(
        1,
        Math.floor(Number(event.introDiscountMinQty) || 1)
      );
      candidates.push(Math.max(0, minIntro - qtyContext.introSelectedQty));
    }
    if (event.pjDiscountEnabled) {
      const minPj = Math.max(
        1,
        Math.floor(Number(event.pjDiscountMinQty) || 1)
      );
      candidates.push(Math.max(0, minPj - qtyContext.pjSelectedQty));
    }
    const positiveCandidates = candidates.filter((n) => n > 0);
    if (candidates.some((n) => n === 0)) {
      remainingQtyForDiscount = 0;
    } else if (positiveCandidates.length > 0) {
      remainingQtyForDiscount = Math.min(...positiveCandidates);
    }
  }

  let unpricedCount = 0;
  let originalSubtotalK = 0;
  let effectiveSubtotalK = 0;
  let discountedItemCount = 0;
  const discountedByBucket: Record<SampleDiscountBucket, number> = {
    skill: 0,
    intro: 0,
    pj: 0,
  };

  const items: CheckoutItemPricing<T>[] = safeList.map((sample) => {
    const bucket = classifySampleDiscountBucket(sample.category);
    const originalPriceK = sanitizeSamplePrice(sample.price);
    if (originalPriceK <= 0) {
      unpricedCount += 1;
      return {
        sample,
        bucket,
        originalPriceK: 0,
        effectivePriceK: 0,
        isDiscounted: false,
      };
    }
    const effectivePriceK = calculateSampleEffectivePriceK(
      originalPriceK,
      qtyContext,
      event,
      nowMs,
      sample.category
    );
    const isDiscounted = effectivePriceK < originalPriceK;
    if (isDiscounted) {
      discountedItemCount += 1;
      discountedByBucket[bucket] += 1;
    }
    originalSubtotalK += originalPriceK;
    effectiveSubtotalK += effectivePriceK;
    return {
      sample,
      bucket,
      originalPriceK,
      effectivePriceK,
      isDiscounted,
    };
  });

  const savedK = Math.max(0, originalSubtotalK - effectiveSubtotalK);
  const savedVnd = savedK * 1000;
  const privacyK = includePrivacyFee ? PRIVACY_FEE_K : 0;
  const privacyVnd = includePrivacyFee ? PRIVACY_FEE_VND : 0;

  const canComputeExact = totalSelectedQty > 0 && unpricedCount === 0;
  const exactTotalVnd = canComputeExact
    ? Math.min(
        MAX_CHECKOUT_VND,
        Math.max(0, effectiveSubtotalK * 1000 + privacyVnd)
      )
    : 0;
  const originalTotalVnd = canComputeExact
    ? Math.min(
        MAX_CHECKOUT_VND,
        Math.max(0, originalSubtotalK * 1000 + privacyVnd)
      )
    : 0;

  let estimateText = 'Chưa có giá';
  if (totalSelectedQty === 0) {
    estimateText = privacyK > 0 ? `${privacyK}.000đ (Phí Privacy)` : '0đ';
  } else {
    const totalWithPrivacyK = effectiveSubtotalK + privacyK;
    if (unpricedCount === 0) {
      estimateText = `${totalWithPrivacyK}k`;
    } else if (totalWithPrivacyK > 0) {
      estimateText = `${totalWithPrivacyK}k + ${unpricedCount} mẫu chưa có giá`;
    }
  }

  return {
    items,
    qtyContext,
    unpricedCount,
    originalSubtotalK,
    effectiveSubtotalK,
    savedK,
    savedVnd,
    discountedItemCount,
    discountedByBucket,
    discountApplied: savedK > 0,
    eventDiscountActiveNow,
    remainingQtyForDiscount,
    exactTotalVnd,
    originalTotalVnd,
    estimateText,
  };
}

export function formatOrderSkillLabelWithEvent(
  sample: Pick<SampleItem, 'code' | 'title' | 'price'>,
  effectivePriceK: number,
  originalPriceK: number
): string {
  if (effectivePriceK > 0 && effectivePriceK < originalPriceK) {
    return `${sample.code} (${sample.title}) • ${effectivePriceK}k (gốc ${originalPriceK}k - Sự kiện)`;
  }
  if (originalPriceK > 0) {
    return `${sample.code} (${sample.title}) • ${originalPriceK}k`;
  }
  return `${sample.code} (${sample.title})`;
}

export interface EventDiscountRuleSummaryItem {
  bucket: SampleDiscountBucket;
  categoryLabel: string;
  ruleText: string;
}

export function describeSingleTierRuleVi(
  bucket: SampleDiscountBucket,
  rawMinQty: number,
  rawFromPriceK: number,
  rawToPriceK: number,
  scope: PavilionEventDiscountScope
): string {
  const minQty = Math.max(1, Math.floor(Number(rawMinQty) || 1));
  const fromK = Math.max(1, Math.floor(Number(rawFromPriceK) || 1));
  const toK = Math.max(1, Math.floor(Number(rawToPriceK) || 1));

  if (bucket === 'pj') {
    if (scope === 'flat_price') {
      return minQty <= 1
        ? `Mua từ 1 Pj → giảm đồng giá còn ${toK}k/mẫu`
        : `Mua từ ${minQty} Pj trở lên → giảm đồng giá còn ${toK}k/mẫu`;
    }
    const qtyPrefix =
      minQty <= 1 ? 'Riêng mục Pj (mua từ 1 Pj)' : `Riêng mục Pj (mua từ ${minQty} Pj)`;
    if (scope === 'amount_off') {
      return `${qtyPrefix} → Pj từ ${fromK}k trở lên giảm trực tiếp -${toK}k/mẫu`;
    }
    if (scope === 'min_price') {
      return `${qtyPrefix} → Pj từ ${fromK}k trở lên giảm còn ${toK}k/mẫu`;
    }
    return `${qtyPrefix} → Pj ${fromK}k giảm còn ${toK}k/mẫu`;
  }

  if (bucket === 'intro') {
    if (scope === 'flat_price') {
      return minQty <= 1
        ? `Mua từ 1 Intro → giảm đồng giá còn ${toK}k/mẫu`
        : `Mua từ ${minQty} Intro trở lên → giảm đồng giá còn ${toK}k/mẫu`;
    }
    const qtyPrefix =
      minQty <= 1
        ? 'Riêng mục Intro (mua từ 1 Intro)'
        : `Riêng mục Intro (mua từ ${minQty} Intro)`;
    if (scope === 'amount_off') {
      return `${qtyPrefix} → Intro từ ${fromK}k trở lên giảm trực tiếp -${toK}k/mẫu`;
    }
    if (scope === 'min_price') {
      return `${qtyPrefix} → Intro từ ${fromK}k trở lên giảm còn ${toK}k/mẫu`;
    }
    return `${qtyPrefix} → Intro ${fromK}k giảm còn ${toK}k/mẫu`;
  }

  if (scope === 'flat_price') {
    return minQty <= 1
      ? `Mọi code Skill/Màu → giảm đồng giá còn ${toK}k/code`
      : `Mua từ ${minQty} code trở lên → giảm đồng giá còn ${toK}k/code`;
  }
  if (scope === 'amount_off') {
    return `Mua từ ${minQty} code trở lên → code Skill/Màu từ ${fromK}k trở lên giảm trực tiếp -${toK}k/code`;
  }
  if (scope === 'min_price') {
    return `Mua từ ${minQty} code trở lên → các code từ ${fromK}k trở lên giảm còn ${toK}k/code`;
  }
  return `Mua từ ${minQty} code trở lên → code ${fromK}k giảm còn ${toK}k/code`;
}

export function describeEventDiscountRulesListVi(
  event: Pick<PavilionEvent, 'discountMinQty' | 'discountToPriceK'> &
    Partial<PavilionEvent>
): EventDiscountRuleSummaryItem[] {
  const list: EventDiscountRuleSummaryItem[] = [];

  if (event.skillDiscountEnabled !== false) {
    list.push({
      bucket: 'skill',
      categoryLabel: 'Skill / Màu',
      ruleText: describeSingleTierRuleVi(
        'skill',
        event.discountMinQty,
        event.discountFromPriceK ?? 7,
        event.discountToPriceK,
        event.discountScope || 'flat_price'
      ),
    });
  }

  if (event.introDiscountEnabled) {
    list.push({
      bucket: 'intro',
      categoryLabel: 'Intro',
      ruleText: describeSingleTierRuleVi(
        'intro',
        event.introDiscountMinQty ?? 1,
        event.introDiscountFromPriceK ?? 20,
        event.introDiscountToPriceK ?? 15,
        event.introDiscountScope || 'flat_price'
      ),
    });
  }

  if (event.pjDiscountEnabled) {
    list.push({
      bucket: 'pj',
      categoryLabel: 'Pj',
      ruleText: describeSingleTierRuleVi(
        'pj',
        event.pjDiscountMinQty ?? 1,
        event.pjDiscountFromPriceK ?? 45,
        event.pjDiscountToPriceK ?? 35,
        event.pjDiscountScope || 'flat_price'
      ),
    });
  }

  return list;
}

export function describeEventDiscountRuleVi(
  event: Pick<PavilionEvent, 'discountMinQty' | 'discountToPriceK'> &
    Partial<PavilionEvent>
): string {
  const rules = describeEventDiscountRulesListVi(event);
  if (rules.length === 0) {
    return describeSingleTierRuleVi(
      'skill',
      event.discountMinQty,
      event.discountFromPriceK ?? 7,
      event.discountToPriceK,
      event.discountScope || 'flat_price'
    );
  }
  return rules.map((r) => r.ruleText).join(' • ');
}

export function toDatetimeLocalInputValue(ms: number): string {
  const safeMs = Number.isFinite(ms) && ms > 0 ? ms : Date.now();
  const d = new Date(safeMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function parseDatetimeLocalToMs(
  raw: string,
  endOfMinute = false
): number {
  const clean = String(raw || '').trim();
  if (!clean) return 0;
  const d = new Date(clean);
  const ts = d.getTime();
  if (!Number.isFinite(ts) || ts <= 0) return 0;
  if (endOfMinute && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(clean)) {
    d.setSeconds(59, 999);
    return d.getTime();
  }
  return ts;
}

export function formatEventDateTimeVi(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function formatEventWindowSummaryVi(
  startAtMs: number,
  endAtMs: number
): string {
  if (!Number.isFinite(startAtMs) || !Number.isFinite(endAtMs) || startAtMs <= 0) {
    return '';
  }
  const s = new Date(startAtMs);
  const e = new Date(endAtMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  const sDate = `${pad(s.getDate())}/${pad(s.getMonth() + 1)}/${s.getFullYear()}`;
  const eDate = `${pad(e.getDate())}/${pad(e.getMonth() + 1)}/${e.getFullYear()}`;
  const sTime = `${pad(s.getHours())}:${pad(s.getMinutes())}`;
  const eTime = `${pad(e.getHours())}:${pad(e.getMinutes())}`;
  if (sDate === eDate) {
    return `Ngày ${sDate} (${sTime} – ${eTime})`;
  }
  return `${sDate} ${sTime} – ${eDate} ${eTime}`;
}

export function formatCountdownVi(targetMs: number, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) {
    return `${days} ngày ${pad(hours)} giờ ${pad(mins)} phút`;
  }
  if (hours > 0) {
    return `${pad(hours)} giờ ${pad(mins)} phút ${pad(secs)} giây`;
  }
  return `${pad(mins)} phút ${pad(secs)} giây`;
}

export interface EventDraftValidationInput {
  title: string;
  startAtMs: number;
  endAtMs: number;
  mode: PavilionEventMode;
  skillDiscountEnabled?: boolean;
  discountMinQty: number;
  discountFromPriceK?: number;
  discountToPriceK: number;
  discountScope?: PavilionEventDiscountScope;
  introDiscountEnabled?: boolean;
  introDiscountMinQty?: number;
  introDiscountFromPriceK?: number;
  introDiscountToPriceK?: number;
  introDiscountScope?: PavilionEventDiscountScope;
  pjDiscountEnabled?: boolean;
  pjDiscountMinQty?: number;
  pjDiscountFromPriceK?: number;
  pjDiscountToPriceK?: number;
  pjDiscountScope?: PavilionEventDiscountScope;
  hasAnyShareAsset: boolean;
}

function validateSingleTierDraft(
  label: string,
  minQty: number,
  fromPriceK: number,
  toPriceK: number,
  scope: PavilionEventDiscountScope
): string | null {
  if (
    !Number.isFinite(minQty) ||
    Math.floor(minQty) < 1 ||
    Math.floor(minQty) > 30
  ) {
    return `⚠️ [${label}] Số lượng mua tối thiểu phải từ 1 đến 30 mẫu!`;
  }
  const toK = Math.floor(Number(toPriceK) || 0);
  if (toK < 1 || toK > 100000) {
    return `⚠️ [${label}] Mức giá giảm còn phải từ 1k trở lên!`;
  }
  if (scope === 'flat_price') {
    return null;
  }
  const fromK = Math.floor(Number(fromPriceK) || 0);
  if (fromK < 1) {
    return `⚠️ [${label}] Mức giá gốc và mức giảm phải lớn hơn hoặc bằng 1k!`;
  }
  if (scope !== 'amount_off' && toK >= fromK) {
    return `⚠️ [${label}] Giá sau giảm (${toK}k) phải nhỏ hơn giá gốc (${fromK}k)!`;
  }
  return null;
}

export function validateAdminEventDraft(
  input: EventDraftValidationInput
): string | null {
  if (!input.title.trim()) {
    return '⚠️ Vui lòng nhập Tên sự kiện!';
  }
  if (!Number.isFinite(input.startAtMs) || input.startAtMs <= 0) {
    return '⚠️ Vui lòng chọn Thời gian bắt đầu sự kiện hợp lệ!';
  }
  if (!Number.isFinite(input.endAtMs) || input.endAtMs <= 0) {
    return '⚠️ Vui lòng chọn Thời gian kết thúc sự kiện hợp lệ!';
  }
  if (input.endAtMs <= input.startAtMs) {
    return '⚠️ Thời gian kết thúc phải sau thời gian bắt đầu sự kiện!';
  }
  if (input.mode === 'bulk_discount' || input.mode === 'both') {
    const skillOn = input.skillDiscountEnabled !== false;
    const introOn = Boolean(input.introDiscountEnabled);
    const pjOn = Boolean(input.pjDiscountEnabled);

    if (!skillOn && !introOn && !pjOn) {
      return '⚠️ Vui lòng bật ít nhất 1 mục giảm giá (Code Skill/Màu, Intro hoặc Pj)!';
    }

    if (skillOn) {
      const err = validateSingleTierDraft(
        'Code Skill / Màu',
        input.discountMinQty,
        input.discountFromPriceK ?? 0,
        input.discountToPriceK,
        input.discountScope || 'flat_price'
      );
      if (err) return err;
    }

    if (introOn) {
      const err = validateSingleTierDraft(
        'Mục Intro',
        input.introDiscountMinQty ?? 1,
        input.introDiscountFromPriceK ?? 0,
        input.introDiscountToPriceK ?? 0,
        input.introDiscountScope || 'flat_price'
      );
      if (err) return err;
    }

    if (pjOn) {
      const err = validateSingleTierDraft(
        'Mục Pj',
        input.pjDiscountMinQty ?? 1,
        input.pjDiscountFromPriceK ?? 0,
        input.pjDiscountToPriceK ?? 0,
        input.pjDiscountScope || 'flat_price'
      );
      if (err) return err;
    }
  }
  if (
    (input.mode === 'share_code' || input.mode === 'both') &&
    !input.hasAnyShareAsset
  ) {
    return '⚠️ Chế độ Share Code cần có ít nhất 1 ảnh QR, link Drive/quà hoặc ghi chú code để phát trong sự kiện!';
  }
  return null;
}
