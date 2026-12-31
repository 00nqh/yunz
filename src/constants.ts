import type {
  GuestNote,
  OrderServiceOption,
  PavilionEvent,
  PavilionSettings,
  SampleItem,
  SkillPoll,
  ThemeConfig,
  ThemeMode,
} from './types';

export const SHOWCASE_PAGE_SIZE = 6;
export const MAX_CONCURRENT_VIDEOS = 8;

export const NEW_CODES_FILTER_TAG = '🌟 Code mới ra lò';

export const FILTER_TAGS: readonly string[] = [
  'Tất cả',
  NEW_CODES_FILTER_TAG,
  'Skill',
  'Intro',
  'Màu',
  'Pj',
  '🔒',
];

export const SKILL_SHOP_CATEGORIES: readonly string[] = [
  'Tất cả',
  'Skill',
  'Intro',
  'Màu',
  'Pj',
];

export const SAMPLE_CATEGORIES: readonly string[] = [
  'Skill',
  'Intro',
  'Màu',
  'Code',
  'Pj',
];

export const ORDER_SERVICES: readonly OrderServiceOption[] = [
  {
    id: 'edit_req',
    icon: '🎬',
    name: 'Edit theo yêu cầu',
    unitLabel: '35k/video',
    minPrice: 35,
    maxPrice: 35,
  },
  {
    id: 'input_code',
    icon: '🏮',
    name: 'Nhập code',
    unitLabel: '15k/video',
    minPrice: 15,
    maxPrice: 15,
  },
  {
    id: 'remake_skill',
    icon: '🦋',
    name: 'Remake skill',
    unitLabel: '5~7k/skill',
    minPrice: 5,
    maxPrice: 7,
  },
];

export const ORDER_STYLES: readonly string[] = [
  'Múa text',
  'Múa skill',
  'Múa ảnh',
  'Chỉ text',
];

export const INPUT_CODE_STYLES: readonly string[] = [
  'Code có sẵn',
  'Code trong trang',
];

export const DEFAULT_SETTINGS: PavilionSettings = {
  splashTitle: 'Vân Điệp Các',
  splashSubtitle: 'Tàng Ảnh Lưu Quang',
  splashQuote:
    '“Ba ngàn minh đăng nâng giấc mộng, một thoáng ngân điệp hoá lưu quang.”',
  pavilionName: 'Vân Điệp Các',
  subQuote: 'Tàng Ảnh Các',
  marqueeText:
    '🏮 Chào mừng đạo hữu ghé Vân Điệp Các • Nhận Thĩnh Mẫu 1~2 ngày • Không cọc & Không dùng Zalopay 🦋',
  vipPasscode: 'HOATHANH',
  customMp3Url: '',
  discordWebhook: '',
  socialDiscord: '#',
  socialFacebook: '#',
  socialTiktok: '#',
  tradeNotice:
    '# Quy tắc giao dịch\n| Thanh toán chuyển khoản đủ 100% sau khi chốt đơn (Không nhận cọc, không dùng Zalopay).\n| Tài khoản dưới 500~800 follow vui lòng tích thêm phụ phí Privacy chống leak.\n| Thời gian trả đơn trung bình 1~2 ngày (nhạc khó tối đa 4 ngày).',
  priceReference:
    '# Edit theo yêu cầu: ~35k\n| Dựng theo nhạc & phong cách riêng (Múa skill, Múa text, Múa ảnh, Chỉ text).\n# Mua lẻ Skill trưng bày: 5–7k / mẫu\n| Chọn trực tiếp tại Tàng Ảnh (mỗi mẫu tối đa 1).\n# ID Nhạc dài / Project riêng: 45–75k\n| Tuỳ độ phức tạp của beat và hiệu ứng.',
  bankCode: '',
  bankAccountNo: '',
  bankAccountName: '',
};

export const DEFAULT_POLL: SkillPoll = {
  pollId: 'poll_default_v3',
  title: 'Đài Bình Chọn Skill',
  subtitle: 'Chạm trực tiếp vào video bạn thích (mỗi người duy nhất 1 lần)',
  leftName: 'Thượng Nguyên Lưu Quang',
  rightName: 'Hàn Ngọc Phân Ảnh',
  leftVotes: 18,
  rightVotes: 15,
  leftScene: 'lanterns',
  rightScene: 'moonlake',
  leftDuration: 2.8,
  rightDuration: 3.2,
  leftAspect: '9:16',
  rightAspect: '9:16',
  leftHasCustomVideo: false,
  rightHasCustomVideo: false,
  enabled: true,
};

export const DEFAULT_EVENT: PavilionEvent = {
  eventId: 'evt_default_v1',
  enabled: false,
  title: 'Sự Kiện Lưu Quang Đặc Biệt',
  description: 'Ưu đãi giới hạn dành cho đạo hữu ghé Vân Điệp Các trong khung giờ sự kiện.',
  startAtMs: 1798675200000,
  endAtMs: 1798934399999,
  mode: 'bulk_discount',
  hideWhenEnded: true,
  skillDiscountEnabled: true,
  discountMinQty: 3,
  discountFromPriceK: 7,
  discountToPriceK: 5,
  discountScope: 'flat_price',
  introDiscountEnabled: false,
  introDiscountMinQty: 1,
  introDiscountFromPriceK: 20,
  introDiscountToPriceK: 15,
  introDiscountScope: 'flat_price',
  pjDiscountEnabled: false,
  pjDiscountMinQty: 1,
  pjDiscountFromPriceK: 45,
  pjDiscountToPriceK: 35,
  pjDiscountScope: 'flat_price',
  shareLabel: 'Code Quà Tặng Sự Kiện',
  sharePreviewVideoUrl: '',
  hasShareReward: false,
};

export const INITIAL_DEMO_SAMPLES: SampleItem[] = [
  {
    id: 'demo_1',
    code: '#S01',
    title: 'Thượng Nguyên Minh Đăng',
    category: 'Skill',
    aspect: '9:16',
    duration: 3.2,
    software: 'After Effects • 60fps',
    desc: 'Skill chuyển cảnh lồng đèn cổ phong mượt 60fps.',
    likes: 24,
    isNew: true,
    isDemo: true,
    scene: 'lanterns',
    codeType: 'none',
    locked: false,
  },
  {
    id: 'demo_2',
    code: '#S02',
    title: 'Hàn Giang Tuyết Nguyệt',
    category: 'Intro',
    aspect: '9:16',
    duration: 2.8,
    software: 'After Effects • 60fps',
    desc: 'Nhịp tách khung trăng nước Hàn Ngọc.',
    likes: 19,
    isNew: true,
    isDemo: true,
    scene: 'moonlake',
    codeType: 'none',
    locked: false,
  },
  {
    id: 'demo_3',
    code: '#S03',
    title: 'Hồng Tuyến Lưu Âm',
    category: 'Pj',
    aspect: '9:16',
    duration: 3.5,
    software: 'Alight Motion • 60fps',
    desc: 'Múa chữ chỉ đỏ bắt nhịp trống cổ phong.',
    likes: 31,
    isNew: true,
    isDemo: true,
    scene: 'redthread',
    codeType: 'none',
    locked: false,
  },
  {
    id: 'demo_4',
    code: '#S04',
    title: 'Liên Hoa Tịnh Thủy',
    category: 'Skill',
    aspect: '9:16',
    duration: 3.0,
    software: 'After Effects • 60fps',
    desc: 'Gợn sóng sen nở mượt cho ảnh art.',
    likes: 16,
    isNew: false,
    isDemo: true,
    scene: 'lotus',
    codeType: 'none',
    locked: false,
  },
  {
    id: 'demo_5',
    code: '#S05',
    title: 'Huyết Điệp Chiêu Dương',
    category: 'Màu',
    aspect: '9:16',
    duration: 2.6,
    software: 'After Effects • CC',
    desc: 'Tone đỏ thẫm hoàng kim đặc trưng Hồng Đăng Dạ.',
    likes: 27,
    isNew: false,
    isDemo: true,
    scene: 'crimson',
    codeType: 'none',
    locked: false,
  },
  {
    id: 'demo_6',
    code: '#S06',
    title: 'Mật Các Tuyệt Kỹ',
    category: 'Skill',
    aspect: '9:16',
    duration: 4.0,
    software: 'After Effects • VIP',
    desc: 'Mẫu phong ấn dành riêng khách có mật lệnh.',
    likes: 42,
    isNew: false,
    isDemo: true,
    scene: 'crimson',
    codeType: 'vip_locked',
    locked: true,
  },
];

export const INITIAL_GUEST_NOTES: GuestNote[] = [
  {
    id: 'gn_1',
    author: 'Đạo hữu ghé ngang',
    text: 'Mấy mẫu velocity bên các mượt xỉu luôn á, hóng ra thêm mẫu cổ phong mới 🏮',
    time: 'Hôm nay',
  },
  {
    id: 'gn_2',
    author: '@linhnhi.edit',
    text: 'Màu Hàn Ngọc Các dịu mắt thật sự, chúc Chủ Các đông khách thĩnh mẫu nha!',
    time: 'Hôm qua',
  },
];

export function getThemeConfig(themeMode: ThemeMode): ThemeConfig {
  if (themeMode === 'jade') {
    return {
      name: '🪷 Hàn Ngọc Các',
      pageBg: 'bg-gradient-to-b from-[#07161f] via-[#0c2330] to-[#07131c]',
      cardBg: 'bg-[#0e2431]/90 border-[#7fd2e6]/30',
      subCardBg: 'bg-[#081822]/80 border-[#7fd2e6]/20',
      primaryBtn:
        'bg-gradient-to-r from-[#2c7da0] to-[#489fb5] text-white border border-[#b8f2ff]/40 shadow-[0_6px_20px_rgba(44,125,160,0.4)]',
      pillActive: 'bg-[#2c7da0] text-white border-[#a8ecff]',
      accentText: 'text-[#9be7f7]',
      emblem: '🪷',
    };
  }
  return {
    name: '🏮 Hồng Đăng Dạ',
    pageBg: 'bg-gradient-to-b from-[#140b14] via-[#1f101b] to-[#120910]',
    cardBg: 'bg-[#21121d]/90 border-[#e6be70]/30',
    subCardBg: 'bg-[#150b13]/80 border-[#e6be70]/20',
    primaryBtn:
      'bg-gradient-to-r from-[#b83343] to-[#d95362] text-white border border-[#f5d48f]/45 shadow-[0_6px_20px_rgba(200,62,77,0.4)]',
    pillActive: 'bg-[#c83e4d] text-white border-[#e6be70]',
    accentText: 'text-[#e6be70]',
    emblem: '🦋',
  };
}
