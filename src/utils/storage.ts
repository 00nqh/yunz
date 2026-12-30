import type { AspectRatioOption, OrderTicket } from '../types';

export function safeGetStorage<T>(key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function safeSetStorage(key: string, value: unknown): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Bỏ qua khi trình duyệt nhúng giới hạn dung lượng
  }
}

const IDB_NAME = 'VanDiepCacMediaDB_v3';
const IDB_STORE = 'media_blobs';
const memoryBlobFallback = new Map<string, Blob>();

function openMediaDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    try {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('No IDB'));
        return;
      }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    } catch (err) {
      reject(err);
    }
  });
}

export async function saveMediaBlob(key: string, blob: Blob): Promise<void> {
  try {
    const db = await openMediaDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(blob, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    // Xoá bản RAM fallback nếu đã lưu thành công vào IndexedDB để tránh tràn RAM trên Safari
    memoryBlobFallback.delete(key);
  } catch {
    // Chỉ dùng bộ nhớ tạm khi trình duyệt chặn hoàn toàn IndexedDB
    memoryBlobFallback.set(key, blob);
  }
}

export async function loadMediaBlob(key: string): Promise<Blob | null> {
  try {
    const db = await openMediaDB();
    const fromDb = await new Promise<Blob | null>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve((req.result as Blob | undefined) || null);
      req.onerror = () => resolve(null);
    });
    if (fromDb) return fromDb;
  } catch {
    // Thử fallback RAM nếu IndexedDB không khả dụng
  }
  return memoryBlobFallback.get(key) || null;
}

export async function deleteMediaBlob(key: string): Promise<void> {
  memoryBlobFallback.delete(key);
  try {
    const db = await openMediaDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Bỏ qua
  }
}

export function safeRevokeObjectUrl(url: string | null | undefined): void {
  if (!url || !url.startsWith('blob:')) return;
  try {
    URL.revokeObjectURL(url);
  } catch {
    // Bỏ qua
  }
}

export function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels || 1);
  const sampleRate = buffer.sampleRate || 44100;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

type AudioContextConstructor = typeof AudioContext;

export function getAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: AudioContextConstructor;
    webkitAudioContext?: AudioContextConstructor;
  };
  return w.AudioContext || w.webkitAudioContext || null;
}

const MAX_LOCAL_WAV_DECODE_BYTES = 15 * 1024 * 1024;

export async function extractPureAudioBlob(fileOrBlob: Blob): Promise<Blob> {
  if (!fileOrBlob || fileOrBlob.size <= 0) return fileOrBlob;
  const mime = String(fileOrBlob.type || '').toLowerCase();
  if (mime.startsWith('audio/')) return fileOrBlob;
  if (fileOrBlob.size > MAX_LOCAL_WAV_DECODE_BYTES) return fileOrBlob;
  try {
    const AudioCtx = getAudioContextConstructor();
    if (!AudioCtx) return fileOrBlob;
    const ctx = new AudioCtx();
    const arrBuf = await fileOrBlob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrBuf);
    const wavBlob = audioBufferToWavBlob(decoded);
    if (ctx.close) {
      void ctx.close();
    }
    return wavBlob.size > 44 ? wavBlob : fileOrBlob;
  } catch {
    return fileOrBlob;
  }
}

function captureFrameAsJpegBlob(
  videoEl: HTMLVideoElement,
  maxWidth = 270,
  maxHeight = 480
): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      const vw = videoEl.videoWidth || 270;
      const vh = videoEl.videoHeight || 480;
      const scale = Math.min(1, maxWidth / vw, maxHeight / vh);
      const w = Math.max(1, Math.round(vw * scale));
      const h = Math.max(1, Math.round(vh * scale));
      const cvs = document.createElement('canvas');
      cvs.width = w;
      cvs.height = h;
      const ctx = cvs.getContext('2d');
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.drawImage(videoEl, 0, 0, w, h);
      cvs.toBlob((blob) => resolve(blob), 'image/jpeg', 0.72);
    } catch {
      resolve(null);
    }
  });
}

export interface ProbedVideoResult {
  duration: number;
  aspect: AspectRatioOption;
  url: string;
  thumbnailBlob: Blob | null;
}

export function probeVideoMetadataFast(
  file: File
): Promise<{ duration: number; aspect: AspectRatioOption }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.playsInline = true;
    v.src = url;

    let settled = false;
    const finish = (duration: number, aspect: AspectRatioOption) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      v.onloadedmetadata = null;
      v.onerror = null;
      v.pause();
      v.removeAttribute('src');
      v.load();
      safeRevokeObjectUrl(url);
      resolve({ duration, aspect });
    };

    const timer = setTimeout(() => finish(0, '9:16'), 3500);

    v.onloadedmetadata = () => {
      const dur =
        Number.isFinite(v.duration) && v.duration > 0
          ? Number(v.duration.toFixed(2))
          : 0;
      const ratio = (v.videoWidth || 1080) / (v.videoHeight || 1920);
      const aspect: AspectRatioOption =
        ratio > 1.5 ? '16:9' : ratio > 1.05 ? '4:3' : '9:16';
      finish(dur, aspect);
    };

    v.onerror = () => finish(0, '9:16');
  });
}

export function probeAlbumVideo(file: File): Promise<ProbedVideoResult> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.playsInline = true;
    v.src = url;

    let settled = false;
    let duration = 3.0;
    let aspect: AspectRatioOption = '9:16';

    const finish = (thumbnailBlob: Blob | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      v.onloadedmetadata = null;
      v.onloadeddata = null;
      v.onseeked = null;
      v.onerror = null;
      v.pause();
      v.removeAttribute('src');
      v.load();
      resolve({ duration, aspect, url, thumbnailBlob });
    };

    const timer = setTimeout(() => finish(null), 5000);

    v.onloadedmetadata = () => {
      duration =
        Number.isFinite(v.duration) && v.duration > 0
          ? Number(v.duration.toFixed(2))
          : 3.0;
      const ratio = (v.videoWidth || 1080) / (v.videoHeight || 1920);
      aspect = ratio > 1.5 ? '16:9' : ratio > 1.05 ? '4:3' : '9:16';

      // Tua nhẹ đến khung hình đầu tiên (~0.08s) để chụp ảnh bìa JPEG nhẹ
      try {
        v.currentTime = Math.min(0.08, Math.max(0, duration * 0.05));
      } catch {
        void captureFrameAsJpegBlob(v).then(finish);
      }
    };

    v.onseeked = () => {
      void captureFrameAsJpegBlob(v).then(finish);
    };

    v.onloadeddata = () => {
      if (v.readyState >= 2 && v.currentTime === 0) {
        void captureFrameAsJpegBlob(v).then((blob) => {
          if (blob) finish(blob);
        });
      }
    };

    v.onerror = () => {
      finish(null);
    };
  });
}

export function downloadOrderTicketPng(
  mintedTicket: OrderTicket,
  pavilionName: string,
  onSuccessToast: (msg: string) => void
): void {
  const cvs = document.createElement('canvas');
  cvs.width = 760;
  cvs.height = 960;
  const ctx = cvs.getContext('2d');
  if (!ctx) return;

  const bg = ctx.createLinearGradient(0, 0, 0, cvs.height);
  bg.addColorStop(0, '#1e0f1c');
  bg.addColorStop(1, '#110811');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, cvs.width, cvs.height);

  ctx.strokeStyle = '#e6be70';
  ctx.lineWidth = 4;
  ctx.strokeRect(28, 28, cvs.width - 56, cvs.height - 56);
  ctx.strokeStyle = 'rgba(230, 190, 112, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(40, 40, cvs.width - 80, cvs.height - 80);

  ctx.fillStyle = '#e6be70';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    `${pavilionName.toUpperCase()} • NGỌC GIẢN THĨNH MẪU`,
    cvs.width / 2,
    95
  );

  ctx.fillStyle = '#fff6e5';
  ctx.font = 'bold 38px serif';
  ctx.fillText(`THIỆP ĐẶT ĐƠN ${mintedTicket.ticketId}`, cvs.width / 2, 148);

  ctx.fillStyle = '#cbb89d';
  ctx.font = '16px sans-serif';
  ctx.fillText(`Thời khắc khắc ấn: ${mintedTicket.date}`, cvs.width / 2, 182);

  ctx.textAlign = 'left';
  let y = 240;
  const drawRow = (label: string, val: string, highlight = false) => {
    ctx.fillStyle = '#bfa88e';
    ctx.font = '18px sans-serif';
    ctx.fillText(label, 72, y);
    ctx.fillStyle = highlight ? '#fde68a' : '#ffffff';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(String(val), 285, y);
    y += 46;
  };

  drawRow('Tên / @username:', mintedTicket.client);
  const displayContact =
    mintedTicket.contact.length > 36
      ? `${mintedTicket.contact.slice(0, 35)}…`
      : mintedTicket.contact;
  drawRow('Liên kết TikTok:', displayContact, true);
  if (mintedTicket.payerTransferInfo) {
    const displayTransfer =
      mintedTicket.payerTransferInfo.length > 36
        ? `${mintedTicket.payerTransferInfo.slice(0, 35)}…`
        : mintedTicket.payerTransferInfo;
    drawRow('Thông tin CK:', displayTransfer, true);
  }
  drawRow('Hạng mục:', `${mintedTicket.serviceName} (x${mintedTicket.qty})`);
  drawRow('Hình thức dựng:', `${mintedTicket.vibe} • Khung ${mintedTicket.aspect}`);
  drawRow(
    'Mẫu đính kèm:',
    mintedTicket.codes.length > 0
      ? mintedTicket.codes.join(', ').slice(0, 34)
      : 'Không có'
  );
  if (mintedTicket.needPrivacy) {
    drawRow('Phí Privacy (+10k):', 'Đã cộng +10.000đ');
  }

  y += 12;
  ctx.fillStyle = '#e6be70';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('Link nhạc & Mô tả yêu cầu:', 72, y);
  y += 34;

  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.fillRect(72, y - 24, cvs.width - 144, 155);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '18px sans-serif';
  const words = mintedTicket.idea.split(' ');
  let line = '';
  let ly = y + 8;
  for (let i = 0; i < words.length; i++) {
    const testLine = line + words[i] + ' ';
    if (ctx.measureText(testLine).width > cvs.width - 180 && i > 0) {
      ctx.fillText(line, 90, ly);
      line = words[i] + ' ';
      ly += 28;
      if (ly > y + 115) break;
    } else {
      line = testLine;
    }
  }
  ctx.fillText(line, 90, ly);

  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(`Tạm tính: ~${mintedTicket.priceDisplay}`, 72, 815);

  ctx.fillStyle = '#b9fbc0';
  ctx.font = '16px sans-serif';
  ctx.fillText(
    '✓ Đã cam kết chuyển khoản đủ (không cọc) & Không dùng Zalopay',
    72,
    858
  );

  ctx.save();
  ctx.translate(cvs.width - 145, 795);
  ctx.rotate(-0.18);
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 54, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(220, 38, 38, 0.22)';
  ctx.fill();
  ctx.fillStyle = '#fecaca';
  ctx.font = 'bold 20px serif';
  ctx.textAlign = 'center';
  ctx.fillText('ẤN TÍN', 0, -4);
  ctx.fillText('THĨNH MẪU', 0, 22);
  ctx.restore();

  cvs.toBlob(async (blob) => {
    if (!blob) return;
    const fileName = `Thiep_Thinh_Mau_${mintedTicket.ticketId.replace('#', '')}.png`;
    const file = new File([blob], fileName, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          title: `Thiệp Thĩnh Mẫu ${mintedTicket.ticketId}`,
          files: [file],
        });
        return;
      } catch {
        // Chuyển sang tải xuống trực tiếp
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => safeRevokeObjectUrl(url), 1500);
    onSuccessToast('🖼️ Đã tải Thiệp Ảnh (.PNG) về máy!');
  }, 'image/png');
}
