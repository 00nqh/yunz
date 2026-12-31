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
  | 'vipPrompt'
  | 'paymentCheckout';

export type StudioTabType =
  | 'upload'
  | 'manage'
  | 'event'
  | 'poll'
  | 'music'
  | 'orders'
  | 'settings';

export type PavilionEventMode = 'share_code' | 'bulk_discount' | 'both';

export type PavilionEventDiscountScope =
  | 'flat_price'
  | 'exact_price'
  | 'min_price'
  | 'amount_off';

export type SampleDiscountBucket = 'skill' | 'intro' | 'pj';

export interface PavilionEvent {
  eventId: string;
  enabled: boolean;
  title: string;
  description: string;
  startAtMs: number;
  endAtMs: number;
  mode: PavilionEventMode;
  hideWhenEnded: boolean;
  skillDiscountEnabled: boolean;
  discountMinQty: number;
  discountFromPriceK: number;
  discountToPriceK: number;
  discountScope: PavilionEventDiscountScope;
  introDiscountEnabled: boolean;
  introDiscountMinQty: number;
  introDiscountFromPriceK: number;
  introDiscountToPriceK: number;
  introDiscountScope: PavilionEventDiscountScope;
  pjDiscountEnabled: boolean;
  pjDiscountMinQty: number;
  pjDiscountFromPriceK: number;
  pjDiscountToPriceK: number;
  pjDiscountScope: PavilionEventDiscountScope;
  shareLabel: string;
  sharePreviewVideoUrl: string;
  hasShareReward: boolean;
}

export interface PavilionEventReward {
  eventId: string;
  qrUrls: string[];
  drvUrl: string;
  note: string;
}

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
  // Public VietQR bank receiving info (never store SePay API key here!)
  bankCode?: string;
  bankAccountNo?: string;
  bankAccountName?: string;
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
  /** Public indicator that this sample has secret delivery assets configured in /sampleVault/{sampleId} */
  hasAutoDelivery?: boolean;
  isCloudSynced?: boolean;
  createdAtMs?: number;
}

export interface SampleVaultSecret {
  sampleId: string;
  qrUrls: string[];
  drvUrl: string;
  deliveryNote: string;
  updatedAtMs?: number;
}

export interface DeliveredCodeItem {
  sampleId: string;
  code: string;
  title: string;
  qrUrls: string[];
  drvUrl: string;
  deliveryNote: string;
}

export type PaymentSessionStatus = 'pending' | 'paid' | 'expired' | 'rejected_zalopay';

export interface PaymentSession {
  id: string;
  orderId: string;
  ticketId: string;
  paymentCode: string;
  amountVnd: number;
  paidAmountVnd: number;
  status: PaymentSessionStatus;
  sampleIds: string[];
  itemLabels: string[];
  sepayTxId: string;
  deliveredItems: DeliveredCodeItem[];
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface SavedPaymentReceipt {
  sessionId: string;
  paymentCode: string;
  ticketId: string;
  amountVnd: number;
  itemLabels: string[];
  status: PaymentSessionStatus;
  savedAtMs: number;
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
  enabled?: boolean;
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
  paymentSessionId?: string;
  paymentCode?: string;
  amountVnd?: number;
  sampleIds?: string[];
  /** Customer-declared sender bank/wallet & account holder name */
  payerTransferInfo?: string;
  /** Verified incoming transfer details written by SePay webhook or Admin */
  paidAmountVnd?: number;
  transferDate?: string;
  transferGateway?: string;
  transferContent?: string;
  transferDescription?: string;
  transferRef?: string;
  transferMethod?: string;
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
  fallbackSrc?: string;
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
