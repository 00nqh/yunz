import type { SampleItem, SampleVaultSecret } from '../types';
import {
  isCloudinaryUrlOnDifferentCloud,
  isGenericCameraRollName,
  normalizeVideoMatchName,
  stripDuplicateCopySuffix,
} from './cloudinaryUpload';

export type SampleQrCloudState =
  | 'old_cloud'
  | 'missing_qr'
  | 'ready'
  | 'no_qr';

export interface SampleQrStatusInfo {
  state: SampleQrCloudState;
  qrCount: number;
  needsQrRecovery: boolean;
  isPublicQrMode: boolean;
}

export function getSampleQrCloudStatus(
  sample: SampleItem,
  vaultSecret: SampleVaultSecret | undefined,
  activeCloudName?: string
): SampleQrStatusInfo {
  const isPublicQrMode =
    sample.codeType === 'skill_qr' || sample.codeType === 'idea_qr';
  const publicQrUrls = Array.isArray(sample.qrUrls)
    ? sample.qrUrls.filter((u) => typeof u === 'string' && u.trim().length > 0)
    : [];
  const vaultQrUrls = Array.isArray(vaultSecret?.qrUrls)
    ? vaultSecret!.qrUrls.filter((u) => typeof u === 'string' && u.trim().length > 0)
    : [];
  const allQrUrls = [...publicQrUrls, ...vaultQrUrls];

  if (
    activeCloudName &&
    allQrUrls.some((u) => isCloudinaryUrlOnDifferentCloud(u, activeCloudName))
  ) {
    return {
      state: 'old_cloud',
      qrCount: vaultQrUrls.length || publicQrUrls.length,
      needsQrRecovery: true,
      isPublicQrMode,
    };
  }

  if (allQrUrls.length > 0) {
    return {
      state: 'ready',
      qrCount: vaultQrUrls.length || publicQrUrls.length,
      needsQrRecovery: false,
      isPublicQrMode,
    };
  }

  const hasVaultNonQrAsset = Boolean(
    (vaultSecret?.drvUrl && vaultSecret.drvUrl.trim()) ||
      (vaultSecret?.deliveryNote && vaultSecret.deliveryNote.trim())
  );
  const expectsQr =
    isPublicQrMode ||
    (Boolean(sample.hasAutoDelivery) && !hasVaultNonQrAsset) ||
    (Boolean(sample.price && sample.price > 0) &&
      sample.codeType !== 'long_drv' &&
      !hasVaultNonQrAsset);

  if (expectsQr && !sample.isDemo) {
    return {
      state: 'missing_qr',
      qrCount: 0,
      needsQrRecovery: true,
      isPublicQrMode,
    };
  }

  return {
    state: 'no_qr',
    qrCount: 0,
    needsQrRecovery: false,
    isPublicQrMode,
  };
}

export function selectSamplesNeedingQrRecovery(
  samples: SampleItem[],
  vaultBySampleId: Record<string, SampleVaultSecret>,
  activeCloudName?: string
): SampleItem[] {
  return samples.filter((s) => {
    if (s.isDemo) return false;
    return getSampleQrCloudStatus(s, vaultBySampleId[s.id], activeCloudName)
      .needsQrRecovery;
  });
}

export function stripVietnameseDiacritics(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFC');
}

/**
 * Strips creator credit suffixes appended on the web (e.g. "Khuê Mộc Lang || id: @00.nqh" -> "Khuê Mộc Lang")
 * so Alight Motion project names printed on QR cards or filenames match cleanly.
 */
export function extractBaseSampleTitle(rawTitle?: string): string {
  const full = String(rawTitle || '').trim();
  if (!full) return '';
  const beforePipe = full.split(/\s*(?:\|\||\|)\s*/)[0]?.trim() || full;
  const beforeIdTag = beforePipe
    .replace(/\s*[•\-–]\s*id\s*:\s*@?\S+.*$/i, '')
    .trim();
  return beforeIdTag || full;
}

export function extractNumberTokens(text: string): string[] {
  const matches = String(text || '').match(/\d+/g);
  return matches ? matches.map((n) => String(Number(n))) : [];
}

function sameNumberTokens(a: string, b: string): boolean {
  const na = extractNumberTokens(a);
  const nb = extractNumberTokens(b);
  if (na.length !== nb.length) return false;
  for (let i = 0; i < na.length; i++) {
    if (na[i] !== nb[i]) return false;
  }
  return true;
}

function normalizeAsciiSearch(text: string): string {
  return stripVietnameseDiacritics(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripQrFilenameDecorations(normName: string): string {
  return stripDuplicateCopySuffix(normName)
    .replace(/(?:[\s_-]+(?:qr|code|ma\s*qr|part|trang|page)?[\s_-]*\d+)?$/i, (m) => {
      // Only strip trailing "_qr", "_qr_1", "-qr2" decorations, NEVER strip project number like "Dự án 126"
      if (/(?:qr|code|part|trang|page)/i.test(m)) {
        return '';
      }
      return m;
    })
    .replace(/[\s_-]+(?:qr|qrcode)$/i, '')
    .trim();
}

/**
 * Parses zero-padded Alight Motion printed duration (e.g. "00:17", "00:27", "01:05")
 * while ignoring aspect ratios like "9:16", "16:9", "4:3" and resolutions like "1080x1920".
 */
export function parsePrintedDurationSeconds(ocrText?: string): number | null {
  const raw = String(ocrText || '');
  if (!raw) return null;
  const match = raw.match(/\b(0\d):([0-5]\d)\b/);
  if (!match) return null;
  const mins = Number(match[1]);
  const secs = Number(match[2]);
  const total = mins * 60 + secs;
  return total > 0 && total <= 600 ? total : null;
}

export function extractExplicitSampleCode(text?: string): string {
  const raw = String(text || '');
  if (!raw) return '';
  // Matches "#S91", "S91", "#s04" when bounded (not inside random words/hashes)
  const hashMatch = raw.match(/(?:^|[\s([\-_])#?s(\d{1,4})(?=$|[\s)\]\-_.,])/i);
  if (!hashMatch) return '';
  const num = Number(hashMatch[1]);
  if (!Number.isFinite(num) || num <= 0) return '';
  return `#S${num < 10 ? `0${num}` : String(num)}`;
}

export function parseSampleCodeNumber(code?: string): number {
  const m = String(code || '').match(/(\d+)/);
  return m ? Number(m[1]) : 0;
}

export type QrMatchReason =
  | 'code_match'
  | 'filename_match'
  | 'ocr_title_match'
  | 'manual_order'
  | 'unmatched';

export interface QrBatchCandidateInput {
  id: string;
  fileName: string;
  isQrDetected: boolean;
  qrData: string;
  ocrText?: string;
  lastModifiedMs?: number;
}

export interface QrBatchStagedMatch {
  candidateId: string;
  matchedSampleId: string;
  reason: QrMatchReason;
  detectedTitleHint: string;
  printedDurationSec: number | null;
}

export interface QrBatchMatchResult {
  staged: QrBatchStagedMatch[];
  skippedNonQrIds: string[];
  skippedDuplicateIds: string[];
}

const OCR_NOISE_LINE_REGEX =
  /^(?:alight\s*motion|alight\s*creative|project\s*package|scan\s*qr|1080\s*x\s*1920|1920\s*x\s*1080|720\s*x\s*1280|\d+\s*fps|\d+(?:[.,]\d+)?\s*(?:mb|kb))$/i;

export function extractLikelyOcrTitleLines(ocrText?: string): string[] {
  const raw = String(ocrText || '');
  if (!raw.trim()) return [];
  return raw
    .split(/[\r\n]+/)
    .map((line) =>
      line
        .replace(/[|•·~`^*_=+<>[\]{}\\]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter((line) => {
      if (line.length < 2 || line.length > 140) return false;
      if (OCR_NOISE_LINE_REGEX.test(line)) return false;
      // Ignore pure specs line like "1080x1920 60fps 00:17 1.4MB"
      if (/\b\d{3,4}\s*x\s*\d{3,4}\b/i.test(line) || /\b\d{2}\s*fps\b/i.test(line)) {
        return false;
      }
      const alphaNum = stripVietnameseDiacritics(line).replace(/[^a-zA-Z0-9]/g, '');
      return alphaNum.length >= 2;
    });
}

function computeTitleMatchScore(candidateLine: string, sample: SampleItem): number {
  const cNfc = normalizeVideoMatchName(candidateLine);
  const cClean = stripQrFilenameDecorations(cNfc);
  if (!cClean) return 0;

  const fullNfc = normalizeVideoMatchName(sample.title);
  const baseNfc = normalizeVideoMatchName(extractBaseSampleTitle(sample.title));

  // Strict number guard: if the sample base title has numbers (e.g. "Tên Dự án 126", "Phần tử mới 134")
  // or candidate line has numbers, their number tokens MUST match so #134 never matches #131.
  const cAscii = normalizeAsciiSearch(cClean);
  const fullAscii = normalizeAsciiSearch(fullNfc);
  const baseAscii = normalizeAsciiSearch(baseNfc);

  for (const [targetNfc, targetAscii] of [
    [fullNfc, fullAscii],
    [baseNfc, baseAscii],
  ] as const) {
    if (!targetAscii) continue;
    if (!sameNumberTokens(cAscii, targetAscii)) continue;

    if (cClean === targetNfc) return 1.0;
    if (cAscii === targetAscii) return 0.96;

    // Substring containment when OCR includes a small prefix/icon artifact (e.g. "AM Khuê Mộc Lang")
    if (
      targetAscii.length >= 6 &&
      (cAscii.includes(targetAscii) || targetAscii.includes(cAscii))
    ) {
      const lenRatio =
        Math.min(cAscii.length, targetAscii.length) /
        Math.max(cAscii.length, targetAscii.length);
      if (lenRatio >= 0.72) {
        return 0.88 * lenRatio + 0.08;
      }
    }

    // Token overlap similarity for multi-word titles
    const cTokens = cAscii.split(' ').filter((t) => t.length > 0);
    const tTokens = targetAscii.split(' ').filter((t) => t.length > 0);
    if (tTokens.length >= 2 && cTokens.length >= 2) {
      const tSet = new Set(tTokens);
      let hit = 0;
      for (const tok of cTokens) {
        if (tSet.has(tok)) {
          hit += 1;
        } else if (
          tok.length >= 4 &&
          tTokens.some(
            (tt) =>
              tt.length >= 4 &&
              (tt.startsWith(tok.slice(0, -1)) || tok.startsWith(tt.slice(0, -1)))
          )
        ) {
          hit += 0.75;
        }
      }
      const denom = Math.max(cTokens.length, tTokens.length);
      const ratio = hit / denom;
      if (ratio >= 0.8) {
        return 0.8 + ratio * 0.14;
      }
    }
  }

  return 0;
}

function pickBestAmongTiedSamples(
  tied: SampleItem[],
  assignedSampleIds: Set<string>,
  preferredIds: Set<string>,
  printedDurationSec: number | null,
  lastModifiedMs?: number
): SampleItem {
  const sorted = [...tied].sort((a, b) => {
    // 1. Prefer samples needing QR recovery that haven't been assigned yet in this batch
    const aNeedUnassigned = preferredIds.has(a.id) && !assignedSampleIds.has(a.id);
    const bNeedUnassigned = preferredIds.has(b.id) && !assignedSampleIds.has(b.id);
    if (aNeedUnassigned !== bNeedUnassigned) return aNeedUnassigned ? -1 : 1;

    const aUnassigned = !assignedSampleIds.has(a.id);
    const bUnassigned = !assignedSampleIds.has(b.id);
    if (aUnassigned !== bUnassigned) return aUnassigned ? -1 : 1;

    // 2. Printed MM:SS duration tie-breaker (±1.2s)
    if (printedDurationSec !== null && printedDurationSec > 0) {
      const aDurDiff = Math.abs((Number(a.duration) || 0) - printedDurationSec);
      const bDurDiff = Math.abs((Number(b.duration) || 0) - printedDurationSec);
      const aClose = aDurDiff <= 1.25;
      const bClose = bDurDiff <= 1.25;
      if (aClose !== bClose) return aClose ? -1 : 1;
      if (aClose && bClose && Math.abs(aDurDiff - bDurDiff) > 0.25) {
        return aDurDiff - bDurDiff;
      }
    }

    // 3. File timestamp proximity tie-breaker against sample.createdAtMs
    if (
      lastModifiedMs &&
      lastModifiedMs > 1_000_000_000_000 &&
      a.createdAtMs &&
      b.createdAtMs
    ) {
      const aTimeDiff = Math.abs(a.createdAtMs - lastModifiedMs);
      const bTimeDiff = Math.abs(b.createdAtMs - lastModifiedMs);
      if (Math.abs(aTimeDiff - bTimeDiff) > 30_000) {
        return aTimeDiff - bTimeDiff;
      }
    }

    // 4. Newest #Sxx code first
    return parseSampleCodeNumber(b.code) - parseSampleCodeNumber(a.code);
  });

  return sorted[0];
}

export function matchBatchQrCandidatesToSamples(
  candidates: QrBatchCandidateInput[],
  allSamples: SampleItem[],
  preferredRecoverySampleIds?: ReadonlySet<string>
): QrBatchMatchResult {
  const realSamples = allSamples.filter((s) => !s.isDemo);
  const preferredIds =
    preferredRecoverySampleIds && preferredRecoverySampleIds.size > 0
      ? new Set(preferredRecoverySampleIds)
      : new Set(realSamples.map((s) => s.id));

  const sampleByCodeNum = new Map<number, SampleItem>();
  for (const s of realSamples) {
    const num = parseSampleCodeNumber(s.code);
    if (num > 0 && !sampleByCodeNum.has(num)) {
      sampleByCodeNum.set(num, s);
    }
  }

  const skippedNonQrIds: string[] = [];
  const skippedDuplicateIds: string[] = [];
  const seenQrPayloads = new Set<string>();
  const validCandidates: QrBatchCandidateInput[] = [];

  for (const cand of candidates) {
    if (!cand.isQrDetected) {
      skippedNonQrIds.push(cand.id);
      continue;
    }
    const cleanPayload = String(cand.qrData || '').trim();
    if (cleanPayload) {
      if (seenQrPayloads.has(cleanPayload)) {
        skippedDuplicateIds.push(cand.id);
        continue;
      }
      seenQrPayloads.add(cleanPayload);
    }
    validCandidates.push(cand);
  }

  const assignedSampleIds = new Set<string>();
  const stagedById = new Map<string, QrBatchStagedMatch>();

  // Pass 1: Explicit #Sxx sample code in filename or OCR text (supports multi-QR per sample e.g. S90_1.png, S90_2.png)
  for (const cand of validCandidates) {
    const nameWithoutExt = cand.fileName.replace(/\.[a-z0-9]{2,5}$/i, '');
    const codeFromName = extractExplicitSampleCode(nameWithoutExt);
    const codeFromOcr = !codeFromName
      ? extractExplicitSampleCode(cand.ocrText)
      : '';
    const explicitCode = codeFromName || codeFromOcr;
    if (!explicitCode) continue;

    const codeNum = parseSampleCodeNumber(explicitCode);
    const found = sampleByCodeNum.get(codeNum);
    if (found) {
      assignedSampleIds.add(found.id);
      const ocrLines = extractLikelyOcrTitleLines(cand.ocrText);
      stagedById.set(cand.id, {
        candidateId: cand.id,
        matchedSampleId: found.id,
        reason: 'code_match',
        detectedTitleHint: ocrLines[0] || explicitCode,
        printedDurationSec: parsePrintedDurationSeconds(cand.ocrText),
      });
    }
  }

  // Pass 2: Filename title match for non-generic filenames
  for (const cand of validCandidates) {
    if (stagedById.has(cand.id)) continue;
    const normName = normalizeVideoMatchName(cand.fileName);
    if (!normName || isGenericCameraRollName(normName)) continue;

    const printedDur = parsePrintedDurationSeconds(cand.ocrText);
    let bestScore = 0;
    let bestSamples: SampleItem[] = [];

    for (const sample of realSamples) {
      const score = computeTitleMatchScore(normName, sample);
      if (score < 0.84) continue;
      if (score > bestScore + 0.02) {
        bestScore = score;
        bestSamples = [sample];
      } else if (Math.abs(score - bestScore) <= 0.02) {
        bestSamples.push(sample);
      }
    }

    if (bestSamples.length > 0) {
      const chosen = pickBestAmongTiedSamples(
        bestSamples,
        assignedSampleIds,
        preferredIds,
        printedDur,
        cand.lastModifiedMs
      );
      assignedSampleIds.add(chosen.id);
      stagedById.set(cand.id, {
        candidateId: cand.id,
        matchedSampleId: chosen.id,
        reason: 'filename_match',
        detectedTitleHint: cand.fileName.replace(/\.[a-z0-9]{2,5}$/i, ''),
        printedDurationSec: printedDur,
      });
    }
  }

  // Pass 3: OCR title match from Alight Motion QR card header/footer text
  for (const cand of validCandidates) {
    if (stagedById.has(cand.id)) continue;
    const ocrLines = extractLikelyOcrTitleLines(cand.ocrText);
    const printedDur = parsePrintedDurationSeconds(cand.ocrText);

    let bestScore = 0;
    let bestSamples: SampleItem[] = [];
    let bestLine = ocrLines[0] || '';

    for (const line of ocrLines) {
      for (const sample of realSamples) {
        const score = computeTitleMatchScore(line, sample);
        if (score < 0.84) continue;
        if (score > bestScore + 0.02) {
          bestScore = score;
          bestSamples = [sample];
          bestLine = line;
        } else if (Math.abs(score - bestScore) <= 0.02) {
          if (!bestSamples.some((s) => s.id === sample.id)) {
            bestSamples.push(sample);
          }
        }
      }
    }

    if (bestSamples.length > 0) {
      const chosen = pickBestAmongTiedSamples(
        bestSamples,
        assignedSampleIds,
        preferredIds,
        printedDur,
        cand.lastModifiedMs
      );
      assignedSampleIds.add(chosen.id);
      stagedById.set(cand.id, {
        candidateId: cand.id,
        matchedSampleId: chosen.id,
        reason: 'ocr_title_match',
        detectedTitleHint: bestLine,
        printedDurationSec: printedDur,
      });
    }
  }

  // Preserve user selection order for staged display, marking remaining valid QRs as unmatched for quick review
  const staged: QrBatchStagedMatch[] = validCandidates.map((cand) => {
    const existing = stagedById.get(cand.id);
    if (existing) return existing;
    const ocrLines = extractLikelyOcrTitleLines(cand.ocrText);
    return {
      candidateId: cand.id,
      matchedSampleId: '',
      reason: 'unmatched',
      detectedTitleHint: ocrLines[0] || '',
      printedDurationSec: parsePrintedDurationSeconds(cand.ocrText),
    };
  });

  return {
    staged,
    skippedNonQrIds,
    skippedDuplicateIds,
  };
}

/**
 * Sequential helper for 1-tap auto-assigning remaining unmatched QR cards
 * in either newest-first (#S91 -> #S01) or oldest-first (#S01 -> #S91) order
 * across samples that still need QR recovery and aren't yet assigned in the batch.
 */
export function autoFillUnmatchedQrItemsInOrder(
  staged: QrBatchStagedMatch[],
  samplesNeedingQr: SampleItem[],
  direction: 'newest_first' | 'oldest_first'
): QrBatchStagedMatch[] {
  const alreadyAssigned = new Set(
    staged.map((s) => s.matchedSampleId).filter((id) => id.length > 0)
  );
  const pool = [...samplesNeedingQr]
    .filter((s) => !s.isDemo && !alreadyAssigned.has(s.id))
    .sort((a, b) =>
      direction === 'newest_first'
        ? parseSampleCodeNumber(b.code) - parseSampleCodeNumber(a.code)
        : parseSampleCodeNumber(a.code) - parseSampleCodeNumber(b.code)
    );

  let poolIdx = 0;
  return staged.map((item) => {
    if (item.matchedSampleId || poolIdx >= pool.length) {
      return item;
    }
    const target = pool[poolIdx];
    poolIdx += 1;
    return {
      ...item,
      matchedSampleId: target.id,
      reason: 'manual_order',
    };
  });
}
