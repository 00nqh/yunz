import jsQR from 'jsqr';
import {
  isGenericCameraRollName,
  normalizeVideoMatchName,
} from './cloudinaryUpload';
import { extractExplicitSampleCode } from './qrBatchMatch';

export interface ScannedQrImageFile {
  id: string;
  file: File;
  previewUrl: string;
  headerCropDataUrl: string;
  isQrDetected: boolean;
  qrData: string;
  ocrText: string;
  lastModifiedMs: number;
}

interface LoadedCanvasImage {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  previewUrl: string;
}

async function loadImageOntoCanvas(
  file: File,
  maxDim = 820
): Promise<LoadedCanvasImage | null> {
  const previewUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      const timer = window.setTimeout(() => {
        reject(new Error('IMAGE_TIMEOUT'));
      }, 6000);
      el.onload = () => {
        window.clearTimeout(timer);
        resolve(el);
      };
      el.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('IMAGE_LOAD_ERROR'));
      };
      el.src = previewUrl;
    });

    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    if (!natW || !natH) {
      URL.revokeObjectURL(previewUrl);
      return null;
    }

    const scale = Math.min(1, maxDim / Math.max(natW, natH));
    const width = Math.max(32, Math.round(natW * scale));
    const height = Math.max(32, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      URL.revokeObjectURL(previewUrl);
      return null;
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    return { canvas, ctx, width, height, previewUrl };
  } catch {
    URL.revokeObjectURL(previewUrl);
    return null;
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    const timer = window.setTimeout(() => resolve(fallback), ms);
    promise
      .then((val) => {
        window.clearTimeout(timer);
        resolve(val);
      })
      .catch(() => {
        window.clearTimeout(timer);
        resolve(fallback);
      });
  });
}

/**
 * Scans a batch of Album image files:
 * 1. Uses pure-JS `jsQR` (~8ms/image) to filter out non-QR photos (anime art, selfies, wallpapers)
 *    and locate the exact QR square coordinates inside each card.
 * 2. Generates a crisp cropped header thumbnail so Chủ Các can read the Alight Motion title right in the review row.
 * 3. For generic iOS Camera Roll filenames (`IMG_xxxx.PNG`), masks out the QR square with white `#FFFFFF`
 *    and runs `tesseract.js` (`vie+eng`) on the clean surrounding title/duration text.
 */
export async function scanAlbumQrImageFiles(
  files: File[],
  options?: {
    enableOcrForGenericNames?: boolean;
    onProgress?: (current: number, total: number, phaseLabel: string) => void;
    shouldAbort?: () => boolean;
  }
): Promise<ScannedQrImageFile[]> {
  const results: ScannedQrImageFile[] = [];
  const needOcrIndices: Array<{
    resultIdx: number;
    maskedDataUrl: string;
  }> = [];

  for (let i = 0; i < files.length; i++) {
    if (options?.shouldAbort?.()) break;
    const file = files[i];
    options?.onProgress?.(
      i + 1,
      files.length,
      `Đang lọc mã QR từ Album (${i + 1}/${files.length})...`
    );

    const loaded = await loadImageOntoCanvas(file, 820);
    if (!loaded) continue;

    const { canvas, ctx, width, height, previewUrl } = loaded;
    const imageData = ctx.getImageData(0, 0, width, height);
    let qr = jsQR(imageData.data, width, height, {
      inversionAttempts: 'attemptBoth',
    });

    // Retry once on center/padded scale if very dense Alight Motion QR wasn't caught on full frame
    if (!qr && (width > 500 || height > 500)) {
      const subY = Math.round(height * 0.14);
      const subH = Math.max(64, Math.round(height * 0.78));
      const subData = ctx.getImageData(0, subY, width, Math.min(subH, height - subY));
      qr = jsQR(subData.data, subData.width, subData.height, {
        inversionAttempts: 'attemptBoth',
      });
      if (qr) {
        qr.location.topLeftCorner.y += subY;
        qr.location.topRightCorner.y += subY;
        qr.location.bottomLeftCorner.y += subY;
        qr.location.bottomRightCorner.y += subY;
      }
    }

    const id = `qr_cand_${Date.now()}_${i}`;
    if (!qr) {
      URL.revokeObjectURL(previewUrl);
      results.push({
        id,
        file,
        previewUrl: '',
        headerCropDataUrl: '',
        isQrDetected: false,
        qrData: '',
        ocrText: '',
        lastModifiedMs: file.lastModified || 0,
      });
      continue;
    }

    const minX = Math.max(
      0,
      Math.floor(
        Math.min(qr.location.topLeftCorner.x, qr.location.bottomLeftCorner.x)
      ) - 10
    );
    const maxX = Math.min(
      width,
      Math.ceil(
        Math.max(qr.location.topRightCorner.x, qr.location.bottomRightCorner.x)
      ) + 10
    );
    const minY = Math.max(
      0,
      Math.floor(
        Math.min(qr.location.topLeftCorner.y, qr.location.topRightCorner.y)
      ) - 10
    );
    const maxY = Math.min(
      height,
      Math.ceil(
        Math.max(
          qr.location.bottomLeftCorner.y,
          qr.location.bottomRightCorner.y
        )
      ) + 10
    );

    // Build a readable header strip thumbnail (top portion above QR if present, else top 32% of card)
    let headerCropDataUrl = '';
    try {
      const cropH = minY >= 44 ? Math.min(height, minY + 6) : Math.min(height, Math.round(height * 0.32));
      if (cropH >= 28) {
        const headerCanvas = document.createElement('canvas');
        headerCanvas.width = width;
        headerCanvas.height = cropH;
        const hCtx = headerCanvas.getContext('2d');
        if (hCtx) {
          hCtx.fillStyle = '#FFFFFF';
          hCtx.fillRect(0, 0, width, cropH);
          hCtx.drawImage(canvas, 0, 0, width, cropH, 0, 0, width, cropH);
          headerCropDataUrl = headerCanvas.toDataURL('image/jpeg', 0.82);
        }
      }
    } catch {
      headerCropDataUrl = '';
    }

    const normName = normalizeVideoMatchName(file.name);
    const nameWithoutExt = file.name.replace(/\.[a-z0-9]{2,5}$/i, '');
    const hasUsefulFilename =
      Boolean(extractExplicitSampleCode(nameWithoutExt)) ||
      (Boolean(normName) && !isGenericCameraRollName(normName));

    // Check if there is meaningful margin above or below the QR square containing text
    const hasTextMarginAroundQr = minY >= 36 || height - maxY >= 36;
    let maskedDataUrl = '';
    if (
      options?.enableOcrForGenericNames !== false &&
      !hasUsefulFilename &&
      hasTextMarginAroundQr
    ) {
      try {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(minX, minY, Math.max(1, maxX - minX), Math.max(1, maxY - minY));
        maskedDataUrl = canvas.toDataURL('image/jpeg', 0.85);
      } catch {
        maskedDataUrl = '';
      }
    }

    const resultIdx = results.length;
    results.push({
      id,
      file,
      previewUrl,
      headerCropDataUrl,
      isQrDetected: true,
      qrData: qr.data || '',
      ocrText: '',
      lastModifiedMs: file.lastModified || 0,
    });

    if (maskedDataUrl) {
      needOcrIndices.push({ resultIdx, maskedDataUrl });
    }
  }

  // Run OCR pass ONLY on generic-named QR cards (e.g. IMG_xxxx.PNG) that have header/footer text
  if (needOcrIndices.length > 0 && !options?.shouldAbort?.()) {
    interface OcrRecognizeResult {
      data?: { text?: string };
    }
    interface OcrWorkerHandle {
      recognize: (image: string) => Promise<OcrRecognizeResult>;
      terminate: () => Promise<unknown>;
    }
    let worker: OcrWorkerHandle | null = null;

    try {
      options?.onProgress?.(
        0,
        needOcrIndices.length,
        `Đang đọc tên dự án trên ${needOcrIndices.length} ảnh QR...`
      );
      const Tesseract = await withTimeout(
        import('tesseract.js'),
        6000,
        null
      );
      if (Tesseract && typeof Tesseract.createWorker === 'function') {
        const created = await withTimeout(
          Tesseract.createWorker(['vie', 'eng']) as unknown as Promise<OcrWorkerHandle | null>,
          8000,
          null
        );
        worker = created;
      }

      if (worker) {
        const activeWorker: OcrWorkerHandle = worker;
        for (let k = 0; k < needOcrIndices.length; k++) {
          if (options?.shouldAbort?.()) break;
          const { resultIdx, maskedDataUrl } = needOcrIndices[k];
          options?.onProgress?.(
            k + 1,
            needOcrIndices.length,
            `Đang nhận diện tên mẫu trên ảnh QR (${k + 1}/${needOcrIndices.length})...`
          );
          const rec = await withTimeout<OcrRecognizeResult | null>(
            activeWorker.recognize(maskedDataUrl),
            4500,
            null
          );
          const text = rec?.data?.text ? String(rec.data.text).trim() : '';
          if (text) {
            results[resultIdx].ocrText = text;
          }
        }
      }
    } catch {
      // Graceful fallback: manual dropdowns & sequential auto-fill remain available
    } finally {
      if (worker) {
        await worker.terminate().catch(() => {});
      }
    }
  }

  return results;
}

export function revokeScannedQrPreviews(items: ReadonlyArray<ScannedQrImageFile>): void {
  for (const it of items) {
    if (it.previewUrl) {
      try {
        URL.revokeObjectURL(it.previewUrl);
      } catch {
        // Ignore
      }
    }
  }
}
