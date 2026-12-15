import {
  DEFAULT_SETTINGS,
  INPUT_CODE_STYLES,
  ORDER_SERVICES,
  ORDER_STYLES,
} from '../constants';
import type {
  OrderServiceId,
  OrderTicket,
  PavilionSettings,
  SampleItem,
} from '../types';

export function hashSecretPin(pin: string): string {
  const str = `vdc_salt_${String(pin).trim()}`;
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `h_${(h >>> 0).toString(16)}`;
}

export function normalizeSettings(
  saved: Partial<PavilionSettings>
): PavilionSettings {
  const merged: PavilionSettings = { ...DEFAULT_SETTINGS, ...saved };
  if (
    merged.splashSubtitle === 'TÀNG ẢNH LƯU QUANG • 1~5S' ||
    merged.splashSubtitle === 'Tàng Ảnh Lưu Quang • 1~5s'
  ) {
    merged.splashSubtitle = 'Tàng Ảnh Lưu Quang';
  }
  if (merged.subQuote === 'Tàng Ảnh Các • Lưu giữ nhịp điệu 1~5s') {
    merged.subQuote = 'Tàng Ảnh Các';
  }
  return merged;
}

export const PRIVACY_FEE_K = 10;

export function doesOrderServiceHavePrivacy(
  serviceId: OrderServiceId
): boolean {
  return serviceId !== 'edit_req' && serviceId !== 'input_code';
}

export function calculateOrderEstimate(
  serviceId: OrderServiceId,
  rawQty: number,
  includePrivacyFee = false
): { serviceName: string; priceDisplay: string; qty: number } {
  const srv =
    ORDER_SERVICES.find((x) => x.id === serviceId) || ORDER_SERVICES[0];
  const qty = Math.max(1, Number(rawQty) || 1);
  const privacyK =
    doesOrderServiceHavePrivacy(serviceId) && includePrivacyFee
      ? PRIVACY_FEE_K
      : 0;
  const minTotal = srv.minPrice * qty + privacyK;
  const maxTotal = srv.maxPrice * qty + privacyK;
  return {
    serviceName: srv.name,
    qty,
    priceDisplay:
      minTotal === maxTotal ? `${minTotal}k` : `${minTotal}–${maxTotal}k`,
  };
}

export function sanitizeSamplePrice(raw: unknown): number {
  const cleaned =
    typeof raw === 'string'
      ? raw.trim().replace(/k$/i, '').replace(/[^\d.]/g, '')
      : raw;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(100000, Math.floor(num));
}

export function formatSamplePrice(price?: number): string {
  const safe = sanitizeSamplePrice(price);
  return safe > 0 ? `${safe}k` : 'Chưa nhập giá';
}

export function formatOrderSkillLabel(sample: SampleItem): string {
  const safePrice = sanitizeSamplePrice(sample.price);
  return safePrice > 0
    ? `${sample.code} (${sample.title}) • ${safePrice}k`
    : `${sample.code} (${sample.title})`;
}

export function calculateSkillShopEstimate(
  selected: SampleItem[],
  includePrivacyFee = false
): string {
  const privacyK = includePrivacyFee ? PRIVACY_FEE_K : 0;
  if (!Array.isArray(selected) || selected.length === 0) {
    return privacyK > 0 ? `${privacyK}.000đ (Phí Privacy)` : '0đ';
  }
  let knownTotal = 0;
  let unpricedCount = 0;
  for (const item of selected) {
    const customPrice = sanitizeSamplePrice(item.price);
    if (customPrice > 0) {
      knownTotal += customPrice;
    } else {
      unpricedCount += 1;
    }
  }
  const totalWithPrivacy = knownTotal + privacyK;
  if (unpricedCount === 0) return `${totalWithPrivacy}k`;
  if (totalWithPrivacy > 0) {
    return `${totalWithPrivacy}k + ${unpricedCount} mẫu chưa có giá`;
  }
  return 'Chưa có giá';
}

export interface ResolvedOrderSkill {
  rawLabel: string;
  code: string;
  title: string;
  priceLabel: string;
  sample?: SampleItem;
}

export function resolveOrderSelectedSkills(
  orderCodes: string[] | undefined,
  samples: SampleItem[]
): ResolvedOrderSkill[] {
  if (!Array.isArray(orderCodes) || orderCodes.length === 0) return [];
  const sampleByCode = new Map<string, SampleItem>();
  for (const s of samples) {
    const key = String(s.code || '').trim().toUpperCase();
    if (key && !sampleByCode.has(key)) {
      sampleByCode.set(key, s);
    }
  }

  return orderCodes
    .map((raw) => String(raw || '').trim())
    .filter((raw) => raw.length > 0)
    .map((rawLabel) => {
      const codeMatch = rawLabel.match(/#[A-Za-z]*\d+/);
      const code = codeMatch ? codeMatch[0].toUpperCase() : '';
      const matchedSample = code ? sampleByCode.get(code) : undefined;

      const titleMatch = rawLabel.match(/\(([^)]+)\)/);
      const extractedTitle = titleMatch ? titleMatch[1].trim() : '';
      const title =
        extractedTitle ||
        matchedSample?.title ||
        rawLabel.replace(/^#[A-Za-z]*\d+\s*/, '').trim() ||
        rawLabel;

      const inlinePriceMatch = rawLabel.match(/[•\-]\s*(\d+)\s*k\b/i);
      const inlinePrice = inlinePriceMatch
        ? sanitizeSamplePrice(inlinePriceMatch[1])
        : 0;
      const priceLabel =
        inlinePrice > 0
          ? `${inlinePrice}k`
          : formatSamplePrice(matchedSample?.price);

      return {
        rawLabel,
        code: code || matchedSample?.code || 'Skill',
        title,
        priceLabel,
        sample: matchedSample,
      };
    });
}

export function resolveOrderStyle(
  orderService: OrderServiceId,
  orderStyle: string
): string {
  if (orderService === 'remake_skill') {
    return 'Theo skill yêu cầu';
  }
  if (orderService === 'input_code') {
    return INPUT_CODE_STYLES.includes(orderStyle)
      ? orderStyle
      : INPUT_CODE_STYLES[0];
  }
  return ORDER_STYLES.includes(orderStyle) ? orderStyle : ORDER_STYLES[0];
}

export function isValidTiktokAccountUrl(raw: string): boolean {
  const clean = String(raw || '').trim();
  if (!clean || clean.length > 500 || /\s/.test(clean)) return false;
  try {
    const parsed = new URL(clean);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    const isTiktokDomain =
      host === 'tiktok.com' ||
      (host.endsWith('.tiktok.com') &&
        /^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.tiktok\.com$/.test(host));
    if (!isTiktokDomain) return false;
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    return cleanPath.length > 1;
  } catch {
    return false;
  }
}

export function composeJadeOrderIdea(
  musicLink: string,
  extraNote?: string
): string {
  const cleanMusic = String(musicLink || '').trim();
  const cleanNote = String(extraNote || '').trim();
  if (!cleanNote) return cleanMusic;
  return `Link nhạc: ${cleanMusic}\nGhi chú: ${cleanNote}`;
}

export function containsZaloPayMention(raw: string): boolean {
  const clean = String(raw || '').trim();
  if (!clean) return false;
  return /(?:zalopay|zalo[\s._-]*pay|\bzlp\b)/i.test(clean);
}

export interface JadeOrderValidationInput {
  serviceId?: OrderServiceId;
  clientName: string;
  clientContact: string;
  payerTransferInfo?: string;
  musicIdea: string;
  needPrivacy: boolean;
  agreedRules: boolean;
}

export function validateJadeOrder(
  input: JadeOrderValidationInput
): string | null {
  const cleanName = input.clientName.trim();
  const cleanContact = input.clientContact.trim();
  const cleanPayerTransfer = String(input.payerTransferInfo || '').trim();
  const cleanIdea = input.musicIdea.trim();

  if (!cleanName || !/@\S+/.test(cleanName)) {
    return '⚠️ Mục Tên / @username * bắt buộc phải điền kèm @username (VD: Vân / @vandiep)!';
  }
  if (!cleanContact || !isValidTiktokAccountUrl(cleanContact)) {
    return '⚠️ Mục Liên kết tài khoản TikTok * bắt buộc phải có dạng liên kết TikTok (ví dụ: https://www.tiktok.com/@username)!';
  }
  if (!cleanPayerTransfer) {
    return '⚠️ Vui lòng điền Thông tin chuyển khoản * (Ngân hàng / MoMo & Tên chủ TK) để lưu vào đơn!';
  }
  if (containsZaloPayMention(cleanPayerTransfer)) {
    return '🚫 Không chấp nhận chuyển khoản bằng ZaloPay! Vui lòng dùng App Ngân Hàng hoặc MoMo.';
  }
  if (!cleanIdea) {
    return '⚠️ Vui lòng dán link nhạc ở mục Dán link nhạc *!';
  }
  const requiresPrivacy = doesOrderServiceHavePrivacy(
    input.serviceId ?? 'remake_skill'
  );
  if (requiresPrivacy && !input.needPrivacy) {
    return '⚠️ Bắt buộc phải tích chọn mục "+Phí Privacy chống leak (+10k)" trước khi tạo đơn!';
  }
  if (!input.agreedRules) {
    return '⚠️ Vui lòng chạm Đóng Ấn Chu Sa cam kết quy tắc trước khi tạo đơn!';
  }
  return null;
}

export interface SkillShopValidationInput {
  selectedCount: number;
  clientName: string;
  clientContact: string;
  payerTransferInfo?: string;
  needPrivacy: boolean;
  agreedRules: boolean;
}

export function validateSkillShopOrder(
  input: SkillShopValidationInput
): string | null {
  if (input.selectedCount === 0) {
    return '⚠️ Hãy chọn ít nhất 1 mẫu skill (mỗi skill tối đa 1)!';
  }
  const cleanName = input.clientName.trim();
  const cleanContact = input.clientContact.trim();
  const cleanPayerTransfer = String(input.payerTransferInfo || '').trim();
  if (!cleanName || !/@\S+/.test(cleanName)) {
    return '⚠️ Mục Tên / @username * bắt buộc phải điền kèm @username (VD: Vân / @vandiep)!';
  }
  if (!cleanContact || !isValidTiktokAccountUrl(cleanContact)) {
    return '⚠️ Dòng thứ 2 bắt buộc phải dán đúng liên kết tài khoản TikTok (ví dụ: https://www.tiktok.com/@username)!';
  }
  if (!cleanPayerTransfer) {
    return '⚠️ Vui lòng điền Thông tin chuyển khoản * (Ngân hàng / MoMo & Tên chủ TK) để lưu vào đơn!';
  }
  if (containsZaloPayMention(cleanPayerTransfer)) {
    return '🚫 Không chấp nhận chuyển khoản bằng ZaloPay! Vui lòng dùng App Ngân Hàng hoặc MoMo.';
  }
  if (!input.needPrivacy) {
    return '⚠️ Bắt buộc phải tích chọn mục "+Phí Privacy chống leak (+10k)" trước khi thanh toán!';
  }
  if (!input.agreedRules) {
    return '⚠️ Hãy chạm Đóng Ấn Chu Sa xác nhận quy tắc giao dịch!';
  }
  return null;
}

export function calculatePollPercentages(
  leftVotes: number,
  rightVotes: number
): { total: number; leftPercent: number; rightPercent: number } {
  const left = Math.max(0, Number(leftVotes) || 0);
  const right = Math.max(0, Number(rightVotes) || 0);
  const total = left + right;
  const leftPercent = total > 0 ? Math.round((left / total) * 100) : 50;
  const rightPercent = total > 0 ? 100 - leftPercent : 50;
  return { total, leftPercent, rightPercent };
}

export function isShowcaseSample(sample: SampleItem): boolean {
  const mode = sample.codeType || (sample.locked ? 'vip_locked' : 'none');
  return mode === 'none' || mode === 'vip_locked';
}

export function normalizeSampleCategoryForFilter(category: string): string {
  const clean = String(category || '').trim().toLowerCase();
  if (clean === 'múa skill') return 'skill';
  if (clean === 'coloring') return 'màu';
  return clean;
}

export function isShowcaseCodeSample(sample: SampleItem): boolean {
  if (!isShowcaseSample(sample)) return false;
  return normalizeSampleCategoryForFilter(sample.category) === 'code';
}

export function matchesSampleCategory(
  sampleCategory: string,
  filterCategory: string
): boolean {
  if (filterCategory === 'Tất cả') return true;
  return (
    normalizeSampleCategoryForFilter(sampleCategory) ===
    normalizeSampleCategoryForFilter(filterCategory)
  );
}

export const NEW_CODES_MAX_ITEMS = 6;

export function filterSamples(
  samples: SampleItem[],
  activeTag: string,
  searchQuery: string
): SampleItem[] {
  const q = searchQuery.trim().toLowerCase();
  const isNewCodesFilter =
    activeTag === '🌟 Code mới ra lò' || activeTag === '🌟 Mới ra lò';

  const matchesQuery = (s: SampleItem) => {
    if (!q) return true;
    const hay =
      `${s.code} ${s.title} ${s.category} ${s.software} ${s.desc}`.toLowerCase();
    return hay.includes(q);
  };

  if (isNewCodesFilter) {
    const topNewItems = samples
      .filter((s) => isShowcaseSample(s) && (s.isNew || isShowcaseCodeSample(s)))
      .slice(0, NEW_CODES_MAX_ITEMS);
    return topNewItems.filter(matchesQuery);
  }

  return samples.filter((s) => {
    if (!isShowcaseSample(s)) return false;
    if (activeTag === '🔒' && !s.locked) return false;
    if (
      activeTag !== 'Tất cả' &&
      activeTag !== '🔒' &&
      !matchesSampleCategory(s.category, activeTag)
    ) {
      return false;
    }
    return matchesQuery(s);
  });
}

export function lookupOrders(
  orders: OrderTicket[],
  query: string
): OrderTicket[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return orders.filter(
    (ord) =>
      String(ord.ticketId || '')
        .toLowerCase()
        .includes(q) ||
      String(ord.client || '')
        .toLowerCase()
        .includes(q)
  );
}

export function validateVipPasscode(
  inputPin: string,
  globalPasscode: string,
  samplePin?: string
): 'global' | 'sample' | null {
  const clean = inputPin.trim().toLowerCase();
  if (!clean) return null;
  const globalPass = String(globalPasscode || 'HOATHANH')
    .trim()
    .toLowerCase();
  const specificPass = String(samplePin || '')
    .trim()
    .toLowerCase();
  if (clean === globalPass) return 'global';
  if (specificPass && clean === specificPass) return 'sample';
  return null;
}

export interface GuideBlock {
  type: 'heading' | 'quote' | 'text';
  text: string;
}

export function parseGuideBlocks(rawText: string): GuideBlock[] {
  return String(rawText || '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .map((t) => {
      if (t.startsWith('#')) {
        return { type: 'heading', text: t };
      }
      if (t.startsWith('|')) {
        return { type: 'quote', text: t.slice(1).trim() };
      }
      return { type: 'text', text: t };
    });
}

export interface PaginatedSlice<T> {
  visibleItems: T[];
  hasMore: boolean;
  remainingCount: number;
  nextVisibleCount: number;
}

export function paginateSamples<T>(
  items: T[],
  visibleCount: number,
  pageSize = 6
): PaginatedSlice<T> {
  const safePageSize = Math.max(1, Math.floor(pageSize));
  const safeLimit = Math.max(safePageSize, Math.floor(visibleCount) || safePageSize);
  const visibleItems = items.slice(0, safeLimit);
  const remainingCount = Math.max(0, items.length - visibleItems.length);
  return {
    visibleItems,
    hasMore: remainingCount > 0,
    remainingCount,
    nextVisibleCount: safeLimit + safePageSize,
  };
}

export function isValidExternalVideoUrl(rawUrl: string): boolean {
  const clean = String(rawUrl || '').trim();
  if (!clean) return false;
  if (/^data:/i.test(clean) || /^javascript:/i.test(clean)) return false;
  try {
    const parsed = new URL(clean);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeSamplesForStorage(samples: SampleItem[]): SampleItem[] {
  return samples.map((s) => {
    if (s.videoUrl && /^data:/i.test(s.videoUrl.trim())) {
      const { videoUrl: _dropped, ...rest } = s;
      return rest;
    }
    return s;
  });
}

export function getBackdropParticleCount(
  viewportWidth: number,
  splashLanterns: boolean,
  dense: boolean
): number {
  const isMobile = viewportWidth < 768;
  if (splashLanterns) {
    return isMobile ? 65 : 220;
  }
  if (isMobile) {
    return dense ? 12 : 8;
  }
  return dense ? 28 : 18;
}

export function extractSampleTimestampFromId(id: string): number {
  const match = String(id || '').match(/(\d{13})/);
  if (!match) return 0;
  const num = Number(match[1]);
  return Number.isFinite(num) ? num : 0;
}

export function extractSampleCodeNumber(code: string): number {
  const match = String(code || '').match(/(\d+)/);
  if (!match) return 0;
  const num = Number(match[1]);
  return Number.isFinite(num) ? num : 0;
}

export function sortSamplesNewestFirst(samples: SampleItem[]): SampleItem[] {
  return [...samples].sort((a, b) => {
    const aDemo = Boolean(a.isDemo);
    const bDemo = Boolean(b.isDemo);
    if (aDemo !== bDemo) {
      return aDemo ? 1 : -1;
    }
    if (aDemo && bDemo) {
      return extractSampleCodeNumber(a.code) - extractSampleCodeNumber(b.code);
    }

    const aIdTs = extractSampleTimestampFromId(a.id);
    const bIdTs = extractSampleTimestampFromId(b.id);
    const aTime = aIdTs || a.createdAtMs || 0;
    const bTime = bIdTs || b.createdAtMs || 0;
    if (bTime !== aTime) {
      return bTime - aTime;
    }

    const codeDiff =
      extractSampleCodeNumber(b.code) - extractSampleCodeNumber(a.code);
    if (codeDiff !== 0) {
      return codeDiff;
    }

    return (b.createdAtMs || 0) - (a.createdAtMs || 0);
  });
}

export function getNextSampleCode(samples: SampleItem[]): string {
  const maxCode = samples.reduce(
    (max, s) => Math.max(max, extractSampleCodeNumber(s.code)),
    samples.length
  );
  return `#S${String(maxCode + 1).padStart(2, '0')}`;
}

export const DAILY_FORTUNE_LIMIT = 2;
export const FORTUNE_WIN_PROBABILITY = 0.35;

export interface FortuneDailyState {
  dateKey: string;
  count: number;
  lastSampleId?: string;
}

export interface FortuneMissBlessing {
  title: string;
  seal: string;
  verse: string;
  tip: string;
}

export const FORTUNE_MISS_BLESSINGS: readonly FortuneMissBlessing[] = [
  {
    title: 'Quẻ Vân Du — Chưa Hữu Duyên',
    seal: 'BÌNH AN',
    verse: '“Mây nhẹ lướt qua thềm ngọc các, duyên lành còn đợi một làn hương.”',
    tip: 'Lần gieo này chưa rơi ra code — chúc đạo hữu lượt sau Đại Cát nhé!',
  },
  {
    title: 'Quẻ Minh Nguyệt — Tĩnh Tâm',
    seal: 'TĨNH TÂM',
    verse: '“Trăng sáng soi gương hồ lặng sóng, giữ lòng thong thả ắt gặp duyên.”',
    tip: 'Code lần này vẫn còn ẩn trong ống xăm, thử lại vận may ở lượt kế nhé!',
  },
  {
    title: 'Quẻ Thanh Phong — Đợi Duyên',
    seal: 'HỮU DUYÊN',
    verse: '“Gió mát đưa hương hoa điệp trắng, kỳ ngộ còn chờ lúc nở hoa.”',
    tip: 'Chưa trúng code lần này, đạo hữu có thể thử lại hoặc ghé Tàng Ảnh chọn mẫu!',
  },
  {
    title: 'Quẻ Lưu Quang — Tiểu Cát',
    seal: 'TIỂU CÁT',
    verse: '“Một thoáng lưu quang chưa kịp nắm, ngàn đèn phía trước vẫn lung linh.”',
    tip: 'Tiếc quá, lần lắc này chưa ra code — hẹn đạo hữu may mắn hơn nhé!',
  },
  {
    title: 'Quẻ Hoa Điệp — An Nhiên',
    seal: 'AN NHIÊN',
    verse: '“Ngân điệp lượn quanh rèm trúc biếc, hôm nay thưởng cảnh mai đón lộc.”',
    tip: 'Ống xăm rơi ra quẻ bình an — chúc đạo hữu lượt gieo sau hữu duyên trúng code nhé!',
  },
];

export type FortuneRollOutcome =
  | { won: true; sample: SampleItem }
  | { won: false; blessing: FortuneMissBlessing };

/**
 * Rolls a fortune draw with an exact `winRate` chance (default 35%) of dropping a code.
 * Pure & deterministic when `winRoll` and `pickRoll` (in [0, 1)) are supplied for testing.
 */
export function rollFortuneOutcome(
  pool: SampleItem[],
  winRoll = Math.random(),
  pickRoll = Math.random(),
  winRate = FORTUNE_WIN_PROBABILITY
): FortuneRollOutcome {
  const safePick = Math.min(0.999999, Math.max(0, Number(pickRoll) || 0));
  if (pool.length === 0 || winRoll >= winRate) {
    const blessingIdx = Math.floor(safePick * FORTUNE_MISS_BLESSINGS.length);
    return {
      won: false,
      blessing: FORTUNE_MISS_BLESSINGS[blessingIdx] || FORTUNE_MISS_BLESSINGS[0],
    };
  }
  const sampleIdx = Math.floor(safePick * pool.length);
  return {
    won: true,
    sample: pool[sampleIdx] || pool[0],
  };
}

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getRemainingFortuneDraws(
  state: Partial<FortuneDailyState> | null | undefined,
  todayKey: string,
  maxPerDay = DAILY_FORTUNE_LIMIT
): number {
  const safeMax = Math.max(1, Math.floor(maxPerDay));
  if (!state || state.dateKey !== todayKey) {
    return safeMax;
  }
  const used = Math.max(0, Math.floor(Number(state.count) || 0));
  return Math.max(0, safeMax - used);
}

export function consumeFortuneDraw(
  state: Partial<FortuneDailyState> | null | undefined,
  todayKey: string,
  sampleId?: string,
  maxPerDay = DAILY_FORTUNE_LIMIT
): {
  allowed: boolean;
  nextState: FortuneDailyState;
  remaining: number;
} {
  const safeMax = Math.max(1, Math.floor(maxPerDay));
  const sameDay = Boolean(state && state.dateKey === todayKey);
  const used = sameDay
    ? Math.max(0, Math.floor(Number(state?.count) || 0))
    : 0;
  const prevTodaySampleId = sameDay ? state?.lastSampleId : undefined;
  if (used >= safeMax) {
    return {
      allowed: false,
      nextState: {
        dateKey: todayKey,
        count: used,
        lastSampleId: prevTodaySampleId,
      },
      remaining: 0,
    };
  }
  const nextCount = used + 1;
  return {
    allowed: true,
    nextState: {
      dateKey: todayKey,
      count: nextCount,
      lastSampleId: sampleId || prevTodaySampleId,
    },
    remaining: Math.max(0, safeMax - nextCount),
  };
}


