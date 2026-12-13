export type ThemeMode = 'crimson' | 'jade';

export type SampleScene = 'lanterns' | 'moonlake' | 'redthread' | 'lotus' | 'crimson';

export type SampleCodeType = 'none' | 'skill_qr' | 'idea_qr' | 'long_drv' | 'vip_locked';

export type OrderServiceId = 'edit_req' | 'input_code' | 'remake_skill';

export type AspectRatioOption = '9:16' | '16:9' | '4:3';

export type ActiveModalType =
  | null
  | 'newSamples'
  | 'guestbook'
  | 'orderGuide'
  | 'skillShop'
  | 'fortuneSlip'
  | 'vipPrompt';

export type StudioTabType = 'upload' | 'manage' | 'poll' | 'music' | 'orders' | 'settings';

export type GuestbookTabType = 'notes' | 'top' | 'lookup';

export interface PavilionSettings {
  splashTitle: string;
  splashSubtitle: string;
  splashQuote: string;
  pavilionName: string;
  subQuote: string;
  marqueeText: string;
  vipPasscode: string;
  customMp3Url: string;
  discordWebhook: string;
  cloudinaryCloudName?: string;
  cloudinaryUploadPreset?: string;
  socialDiscord: string;
  socialFacebook: string;
  socialTiktok: string;
  tradeNotice: string;
  priceReference: string;
}

export interface SampleItem {
  id: string;
  code: string;
  title: string;
  category: string;
  aspect: AspectRatioOption | string;
  duration: number;
  software: string;
  desc: string;
  likes: number;
  price?: number;
  isNew: boolean;
  isDemo: boolean;
  scene: SampleScene;
  codeType: SampleCodeType;
  locked: boolean;
  hasIdbVideo?: boolean;
  hasIdbThumb?: boolean;
  videoUrl?: string;
  thumbUrl?: string;
  qrKeys?: string[];
  qrUrls?: string[];
  drvUrl?: string;
  vipPin?: string;
  isCloudSynced?: boolean;
  createdAtMs?: number;
}

export interface QrAsset {
  url: string;
  name: string;
}

export interface SkillPoll {
  pollId: string;
  title: string;
  subtitle: string;
  leftName: string;
  rightName: string;
  leftVotes: number;
  rightVotes: number;
  leftScene: SampleScene;
  rightScene: SampleScene;
  leftDuration: number;
  rightDuration: number;
  leftAspect: string;
  rightAspect: string;
  leftHasCustomVideo: boolean;
  rightHasCustomVideo: boolean;
  leftHasCustomThumb?: boolean;
  rightHasCustomThumb?: boolean;
  leftVideoUrl?: string;
  rightVideoUrl?: string;
}

export interface OrderServiceOption {
  id: OrderServiceId;
  icon: string;
  name: string;
  unitLabel: string;
  minPrice: number;
  maxPrice: number;
}

export interface OrderTicket {
  id?: string;
  ticketId: string;
  date: string;
  client: string;
  contact: string;
  serviceName: string;
  qty: number;
  vibe: string;
  aspect: string;
  codes: string[];
  needPrivacy: boolean;
  idea: string;
  priceDisplay: string;
  status?: 'pending' | 'completed' | 'cancelled';
  createdAtMs?: number;
}

export interface GuestNote {
  id: string;
  author: string;
  text: string;
  time: string;
  createdAtMs?: number;
}

export interface CustomTrackRecord {
  id: string;
  name: string;
  hasIdbBlob: boolean;
  externalUrl: string;
  isCloudSynced?: boolean;
  createdAtMs?: number;
}

export interface PlayableTrack {
  id: string;
  name: string;
  type: 'audio' | 'synth';
  src?: string;
  notes?: number[];
}

export interface ThemeConfig {
  name: string;
  pageBg: string;
  cardBg: string;
  subCardBg: string;
  primaryBtn: string;
  pillActive: string;
  accentText: string;
  emblem: string;
}
