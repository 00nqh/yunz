import React, { useMemo } from 'react';
import { Check, RefreshCw, Trash2, Upload } from 'lucide-react';
import type { SampleItem } from '../types';
import type { QrBatchStagedMatch } from '../utils/qrBatchMatch';
import { parseSampleCodeNumber } from '../utils/qrBatchMatch';
import type { ScannedQrImageFile } from '../utils/qrImageScanner';

export interface StagedQrReviewRow {
  scan: ScannedQrImageFile;
  match: QrBatchStagedMatch;
}

export interface BulkQrRecoveryPanelProps {
  activeCloudName: string;
  cloudinaryConfigured: boolean;
  samples: SampleItem[];
  samplesNeedingQr: SampleItem[];
  scanningQrBatch: boolean;
  uploadingQrBatch: boolean;
  qrBatchProgress: {
    current: number;
    total: number;
    label: string;
  } | null;
  stagedRows: StagedQrReviewRow[];
  skippedNonQrCount: number;
  skippedDuplicateCount: number;
  onPickBatchQrFiles: (files: File[]) => void;
  onChangeRowSample: (candidateId: string, sampleId: string) => void;
  onRemoveStagedRow: (candidateId: string) => void;
  onAutoFillOrder: (direction: 'newest_first' | 'oldest_first') => void;
  onConfirmUploadStagedQrs: () => void;
  onClearStagedQrs: () => void;
  onCancelQrBatch: () => void;
  onOpenCloudinarySettings: () => void;
}

export function BulkQrRecoveryPanel({
  activeCloudName,
  cloudinaryConfigured,
  samples,
  samplesNeedingQr,
  scanningQrBatch,
  uploadingQrBatch,
  qrBatchProgress,
  stagedRows,
  skippedNonQrCount,
  skippedDuplicateCount,
  onPickBatchQrFiles,
  onChangeRowSample,
  onRemoveStagedRow,
  onAutoFillOrder,
  onConfirmUploadStagedQrs,
  onClearStagedQrs,
  onCancelQrBatch,
  onOpenCloudinarySettings,
}: BulkQrRecoveryPanelProps) {
  const realSamplesSorted = useMemo(
    () =>
      [...samples]
        .filter((s) => !s.isDemo)
        .sort(
          (a, b) => parseSampleCodeNumber(b.code) - parseSampleCodeNumber(a.code)
        ),
    [samples]
  );

  const needingIds = useMemo(
    () => new Set(samplesNeedingQr.map((s) => s.id)),
    [samplesNeedingQr]
  );

  const assignedRows = useMemo(
    () => stagedRows.filter((r) => Boolean(r.match.matchedSampleId)),
    [stagedRows]
  );

  const [expandedId, setExpandedId] = React.useState<string | null>(null);
  const unassignedCount = stagedRows.length - assignedRows.length;
  const isBusy = scanningQrBatch || uploadingQrBatch;

  return (
    <div className="rounded-2xl p-3 bg-purple-950/55 border border-purple-400/40 space-y-2.5 text-xs">
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-0.5">
          <p className="font-bold text-purple-200">
            📷 Up Lại Hàng Loạt Ảnh Mã QR Sang Cloud Mới
            {activeCloudName ? ` (${activeCloudName})` : ''}
          </p>
          <p className="text-[11px] text-slate-200 leading-relaxed">
            {samplesNeedingQr.length > 0 ? (
              <>
                Phát hiện <strong className="text-amber-200">{samplesNeedingQr.length}</strong>{' '}
                mẫu đang có ảnh QR ở Cloud cũ (hoặc bị mất ảnh QR). Tải lại ở đây sẽ tự
                khôi phục cả <strong>Kho Code Tự Giao</strong>, <strong>Gieo Quẻ</strong>{' '}
                lẫn <strong>Code đã mua</strong> của khách trước đó!
              </>
            ) : (
              <>
                Tất cả mẫu hiện đã có ảnh QR trên Cloud mới. Bạn vẫn có thể chọn nhiều
                ảnh QR từ Album bất cứ lúc nào để cập nhật hàng loạt.
              </>
            )}
          </p>
        </div>
      </div>

      <div className="rounded-xl p-2 bg-black/40 border border-purple-300/25 text-[11px] text-purple-100 leading-relaxed">
        📱 <strong>Mẹo iPhone lọc QR 1 giây:</strong> Mở Thư viện ảnh &rarr; bấm ô{' '}
        <strong>Tìm kiếm</strong> gõ chữ <strong>QR</strong> (iPhone tự lọc riêng toàn bộ
        ảnh có mã QR!), hoặc cứ vuốt chọn cả cụm lẫn ảnh thường — web sẽ{' '}
        <strong>tự quét bỏ ảnh thường không phải QR</strong> &amp; đọc tên dự án trên thẻ
        Alight Motion để ghép mẫu!
      </div>

      {!cloudinaryConfigured ? (
        <button
          type="button"
          onClick={onOpenCloudinarySettings}
          className="w-full py-2.5 rounded-full bg-purple-600 hover:bg-purple-500 text-white font-bold cursor-pointer"
        >
          ⚙️ Mở Tuỳ Chỉnh Cài Cloud Mới Trước
        </button>
      ) : isBusy ? (
        <div className="space-y-2">
          {qrBatchProgress && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-purple-200 gap-2">
                <span className="truncate">{qrBatchProgress.label}</span>
                <span className="shrink-0 font-mono">
                  {qrBatchProgress.current}/{Math.max(1, qrBatchProgress.total)}
                </span>
              </div>
              <div className="h-2 rounded-full bg-black/50 overflow-hidden">
                <div
                  className="h-full bg-purple-400 transition-all duration-300"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round(
                        (qrBatchProgress.current /
                          Math.max(1, qrBatchProgress.total)) *
                          100
                      )
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={onCancelQrBatch}
            className="w-full py-2 rounded-full bg-amber-600/85 text-white font-bold cursor-pointer"
          >
            ⏸ Dừng Lại (Các mã QR đã tải xong vẫn được giữ nguyên)
          </button>
        </div>
      ) : (
        <label className="block w-full py-2.5 px-3 rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-600 hover:from-purple-500 hover:to-fuchsia-500 text-white text-center font-bold cursor-pointer shadow-lg">
          <span className="inline-flex items-center justify-center gap-1.5">
            <Upload className="w-3.5 h-3.5" />
            <span>
              ⚡ Chọn Nhiều Ảnh QR Từ Album — Tự Lọc &amp; Ghép Mẫu
              {samplesNeedingQr.length > 0
                ? ` (${samplesNeedingQr.length} mẫu cần QR)`
                : ''}
            </span>
          </span>
          <input
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              const picked = Array.from(e.target.files || []);
              e.target.value = '';
              if (picked.length > 0) {
                onPickBatchQrFiles(picked);
              }
            }}
          />
        </label>
      )}

      {/* BẢNG XEM TRƯỚC & KIỂM TRA GHÉP MẪU TRƯỚC KHI ĐẨY LÊN KHO */}
      {stagedRows.length > 0 && !isBusy && (
        <div className="rounded-2xl p-2.5 bg-black/55 border border-purple-300/35 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="text-[11px] space-y-0.5">
              <p className="font-bold text-emerald-200">
                ✓ Tìm thấy {stagedRows.length} ảnh Mã QR hợp lệ (đã ghép{' '}
                {assignedRows.length}/{stagedRows.length})
              </p>
              {(skippedNonQrCount > 0 || skippedDuplicateCount > 0) && (
                <p className="text-[10px] text-slate-300">
                  {skippedNonQrCount > 0
                    ? `🗑️ Tự bỏ qua ${skippedNonQrCount} ảnh thường không có QR`
                    : ''}
                  {skippedNonQrCount > 0 && skippedDuplicateCount > 0 ? ' • ' : ''}
                  {skippedDuplicateCount > 0
                    ? `♻️ Bỏ ${skippedDuplicateCount} ảnh QR bị chọn trùng`
                    : ''}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClearStagedQrs}
              className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[10px] text-slate-200 cursor-pointer"
            >
              Xoá danh sách chờ
            </button>
          </div>

          {unassignedCount > 0 && (
            <div className="rounded-xl p-2 bg-amber-950/45 border border-amber-400/30 space-y-1.5">
              <p className="text-[10px] text-amber-100 leading-snug">
                💡 Có <strong>{unassignedCount}</strong> ảnh QR không in sẵn tên trùng
                khớp. Bạn có thể chọn mẫu ở khung bên phải từng ảnh, hoặc nếu chọn theo
                đúng thứ tự trong Album thì bấm điền nhanh:
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onAutoFillOrder('newest_first')}
                  className="py-1.5 px-2 rounded-full bg-amber-600/40 hover:bg-amber-600/60 border border-amber-300/40 text-[10px] text-amber-100 font-semibold cursor-pointer flex items-center justify-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Điền #S mới &rarr; cũ</span>
                </button>
                <button
                  type="button"
                  onClick={() => onAutoFillOrder('oldest_first')}
                  className="py-1.5 px-2 rounded-full bg-amber-600/40 hover:bg-amber-600/60 border border-amber-300/40 text-[10px] text-amber-100 font-semibold cursor-pointer flex items-center justify-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Điền #S cũ &rarr; mới</span>
                </button>
              </div>
            </div>
          )}

          {assignedRows.length > 0 && (
            <button
              type="button"
              onClick={onConfirmUploadStagedQrs}
              className="w-full py-2.5 px-3 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer shadow flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>
                ☁️ Xác Nhận Tải &amp; Gắn {assignedRows.length} Ảnh QR Lên Cloud Mới
              </span>
            </button>
          )}

          <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
            {stagedRows.map(({ scan, match }, idx) => {
              const reasonLabel =
                match.reason === 'code_match'
                  ? '✓ Khớp mã #S'
                  : match.reason === 'filename_match'
                  ? '✓ Khớp tên file'
                  : match.reason === 'ocr_title_match'
                  ? '✓ Đọc tên trên thẻ QR'
                  : match.reason === 'manual_order'
                  ? '🔢 Ghép theo thứ tự'
                  : '❓ Chưa chọn mẫu';
              const isExpanded = expandedId === scan.id;

              return (
                <div
                  key={scan.id}
                  className={`rounded-xl p-2 border space-y-1.5 ${
                    match.matchedSampleId
                      ? 'bg-emerald-950/30 border-emerald-400/35'
                      : 'bg-amber-950/30 border-amber-400/35'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={`Phóng to hoặc thu nhỏ ảnh QR ${idx + 1}`}
                      aria-expanded={isExpanded}
                      onClick={() =>
                        setExpandedId((prev) => (prev === scan.id ? null : scan.id))
                      }
                      title="Chạm để phóng to xem rõ chữ trên thẻ QR"
                      className="w-12 h-12 rounded-lg bg-white overflow-hidden shrink-0 border border-white/20 flex items-center justify-center cursor-pointer"
                    >
                      <img
                        src={scan.previewUrl}
                        alt={`Ảnh QR ${idx + 1}`}
                        className="w-full h-full object-contain"
                      />
                    </button>

                    <div className="min-w-0 flex-1 space-y-1">
                      {scan.headerCropDataUrl && (
                        <img
                          src={scan.headerCropDataUrl}
                          alt={`Tiêu đề trên thẻ QR ${idx + 1}`}
                          className="h-7 w-full object-contain object-left rounded bg-white px-1"
                        />
                      )}
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`text-[10px] font-semibold ${
                            match.matchedSampleId
                              ? 'text-emerald-300'
                              : 'text-amber-200'
                          }`}
                        >
                          {reasonLabel}
                          {match.printedDurationSec
                            ? ` • ${match.printedDurationSec}s`
                            : ''}
                        </span>
                        <span className="text-[10px] text-slate-400 truncate max-w-[130px]">
                          {match.detectedTitleHint || scan.file.name}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      aria-label={`Bỏ ảnh QR ${idx + 1} khỏi danh sách`}
                      onClick={() => onRemoveStagedRow(scan.id)}
                      className="w-7 h-7 rounded-full bg-rose-500/20 text-rose-300 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="rounded-xl bg-white p-1.5 border border-purple-300/40">
                      <img
                        src={scan.previewUrl}
                        alt={`Xem rõ thẻ QR ${idx + 1}`}
                        className="w-full max-h-60 object-contain mx-auto"
                      />
                    </div>
                  )}

                  <select
                    aria-label={`Chọn mẫu gắn cho ảnh QR ${idx + 1}`}
                    value={match.matchedSampleId}
                    onChange={(e) => onChangeRowSample(scan.id, e.target.value)}
                    className="w-full rounded-full px-3 py-1.5 bg-black/65 border border-white/20 text-[11px] text-white outline-none"
                  >
                    <option value="" className="bg-slate-900">
                      -- Chọn mẫu để gắn ảnh QR này --
                    </option>
                    {realSamplesSorted.map((s) => {
                      const needs = needingIds.has(s.id);
                      return (
                        <option key={s.id} value={s.id} className="bg-slate-900">
                          {needs ? '⚠️ ' : '✓ '}
                          {s.code} • {s.title} ({Math.round((s.duration || 0) * 10) / 10}s)
                        </option>
                      );
                    })}
                  </select>
                </div>
              );
            })}
          </div>

          {assignedRows.length > 0 && stagedRows.length > 4 && (
            <button
              type="button"
              onClick={onConfirmUploadStagedQrs}
              className="w-full py-2.5 px-3 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer shadow flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>
                ☁️ Xác Nhận Tải &amp; Gắn {assignedRows.length} Ảnh QR Lên Cloud Mới
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
