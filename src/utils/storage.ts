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
  memoryBlobFallback.set(key, blob);
  try {
    const db = await openMediaDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(blob, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Dùng bộ nhớ tạm khi trình duyệt chặn IndexedDB
  }
}

export async function loadMediaBlob(key: string): Promise<Blob | null> {
  if (memoryBlobFallback.has(key)) {
    return memoryBlobFallback.get(key) || null;
  }
  try {
    const db = await openMediaDB();
    return await new Promise<Blob | null>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve((req.result as Blob | undefined) || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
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

export async function extractPureAudioBlob(fileOrBlob: Blob): Promise<Blob> {
  const mime = String(fileOrBlob?.type || '').toLowerCase();
  if (mime.startsWith('audio/')) return fileOrBlob;
  try {
    const AudioCtx = getAudioContextConstructor();
    if (!AudioCtx) return new Blob([fileOrBlob], { type: 'audio/mp4' });
    const ctx = new AudioCtx();
    const arrBuf = await fileOrBlob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrBuf);
    const wavBlob = audioBufferToWavBlob(decoded);
    if (ctx.close) {
      void ctx.close();
    }
    return wavBlob;
  } catch {
    return new Blob([fileOrBlob], { type: 'audio/mp4' });
  }
}

export function probeAlbumVideo(
  file: File
): Promise<{ duration: number; aspect: AspectRatioOption; url: string }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.src = url;
    const timer = setTimeout(
      () => resolve({ duration: 3.0, aspect: '9:16', url }),
      4500
    );
    v.onloadedmetadata = () => {
      clearTimeout(timer);
      const dur =
        Number.isFinite(v.duration) && v.duration > 0
          ? Number(v.duration.toFixed(2))
          : 3.0;
      const ratio = (v.videoWidth || 1080) / (v.videoHeight || 1920);
      const aspect: AspectRatioOption =
        ratio > 1.5 ? '16:9' : ratio > 1.05 ? '4:3' : '9:16';
      resolve({ duration: dur, aspect, url });
    };
    v.onerror = () => {
      clearTimeout(timer);
      resolve({ duration: 3.0, aspect: '9:16', url });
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
  let y = 248;
  const drawRow = (label: string, val: string, highlight = false) => {
    ctx.fillStyle = '#bfa88e';
    ctx.font = '18px sans-serif';
    ctx.fillText(label, 72, y);
    ctx.fillStyle = highlight ? '#fde68a' : '#ffffff';
    ctx.font = 'bold 21px sans-serif';
    ctx.fillText(String(val), 285, y);
    y += 52;
  };

  drawRow('Tên / @username:', mintedTicket.client);
  drawRow('Tik / FB / Dis:', mintedTicket.contact, true);
  drawRow('Hạng mục:', `${mintedTicket.serviceName} (x${mintedTicket.qty})`);
  drawRow('Hình thức dựng:', `${mintedTicket.vibe} • Khung ${mintedTicket.aspect}`);
  drawRow(
    'Mẫu đính kèm:',
    mintedTicket.codes.length > 0
      ? mintedTicket.codes.join(', ').slice(0, 34)
      : 'Không có'
  );
  drawRow('Privacy (<800 fl):', mintedTicket.needPrivacy ? 'Có đăng ký' : 'Không');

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
    onSuccessToast('🖼️ Đã tải Thiệp Ảnh (.PNG) về máy!');
  }, 'image/png');
}
