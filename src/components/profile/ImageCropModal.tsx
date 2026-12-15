import React, { useEffect, useRef, useState } from 'react';
import { Check, Move, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';

interface ImageCropModalProps {
  isOpen: boolean;
  mode: 'avatar' | 'cover';
  imageSrc: string;
  fileName: string;
  uploading: boolean;
  progress: number;
  error?: string;
  onCancel: () => void;
  onConfirm: (blob: Blob, fileName: string) => Promise<void>;
}

export const ImageCropModal: React.FC<ImageCropModalProps> = ({
  isOpen,
  mode,
  imageSrc,
  fileName,
  uploading,
  progress,
  error,
  onCancel,
  onConfirm
}) => {
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0); // -100 to 100 (% of max pan)
  const [offsetY, setOffsetY] = useState(0); // -100 to 100 (% of max pan)
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [localError, setLocalError] = useState('');
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; startX: number; startY: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!isOpen || !imageSrc) return;
    setZoom(1);
    setOffsetX(0);
    setOffsetY(0);
    setLocalError('');
    setNaturalSize(null);

    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
    };
    img.src = imageSrc;
  }, [isOpen, imageSrc]);

  if (!isOpen) return null;

  const isAvatar = mode === 'avatar';
  const targetWidth = isAvatar ? 512 : 1440;
  const targetHeight = isAvatar ? 512 : 420;
  const targetAspect = targetWidth / targetHeight;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (uploading) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      startX: offsetX,
      startY: offsetY
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const dx = ((e.clientX - dragStartRef.current.x) / Math.max(rect.width * 0.4, 1)) * 100;
    const dy = ((e.clientY - dragStartRef.current.y) / Math.max(rect.height * 0.4, 1)) * 100;
    setOffsetX(Math.max(-100, Math.min(100, Math.round(dragStartRef.current.startX + dx))));
    setOffsetY(Math.max(-100, Math.min(100, Math.round(dragStartRef.current.startY + dy))));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if capture already released
      }
    }
    setDragging(false);
    dragStartRef.current = null;
  };

  const handleReset = () => {
    setZoom(1);
    setOffsetX(0);
    setOffsetY(0);
  };

  const handleApplyCrop = async () => {
    const img = imgRef.current;
    if (!img || !naturalSize) return;
    setLocalError('');

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setLocalError('Unable to initialize image cropper.');
      return;
    }

    // Cover-fit scale calculation matching the visual preview
    const imgAspect = naturalSize.w / naturalSize.h;
    let baseDrawW: number;
    let baseDrawH: number;

    if (imgAspect > targetAspect) {
      baseDrawH = targetHeight;
      baseDrawW = baseDrawH * imgAspect;
    } else {
      baseDrawW = targetWidth;
      baseDrawH = baseDrawW / imgAspect;
    }

    const drawW = baseDrawW * zoom;
    const drawH = baseDrawH * zoom;
    const maxPanX = Math.max(0, (drawW - targetWidth) / 2);
    const maxPanY = Math.max(0, (drawH - targetHeight) / 2);

    const drawX = (targetWidth - drawW) / 2 + (offsetX / 100) * maxPanX;
    const drawY = (targetHeight - drawH) / 2 + (offsetY / 100) * maxPanY;

    ctx.clearRect(0, 0, targetWidth, targetHeight);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, drawX, drawY, drawW, drawH);

    const blob = await new Promise<Blob | null>(resolve =>
      canvas.toBlob(resolve, 'image/webp', 0.88)
    );
    if (!blob || blob.size <= 0 || blob.type !== 'image/webp') {
      setLocalError('Unable to encode cropped image as WebP. Please try a different browser.');
      return;
    }

    const cleanBase = fileName.replace(/\.[^/.]+$/, '') || (isAvatar ? 'avatar' : 'cover');
    await onConfirm(blob, `${cleanBase}.webp`);
  };

  // Compute preview CSS transform values matching canvas math
  const computePreviewImageStyle = (): React.CSSProperties => {
    if (!naturalSize) return {};
    const imgAspect = naturalSize.w / naturalSize.h;
    const widthLarger = imgAspect > targetAspect;
    return {
      width: widthLarger ? `${imgAspect / targetAspect * 100}%` : '100%',
      height: widthLarger ? '100%' : `${(targetAspect / imgAspect) * 100}%`,
      maxWidth: 'none',
      maxHeight: 'none',
      transform: `translate(${offsetX * 0.25 * zoom}%, ${offsetY * 0.25 * zoom}%) scale(${zoom})`,
      transformOrigin: 'center center'
    };
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs font-['Plus_Jakarta_Sans',sans-serif]"
      role="dialog"
      aria-modal="true"
      aria-label={isAvatar ? 'Adjust profile photo' : 'Adjust cover banner'}
    >
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <div>
            <h3 className="text-base font-extrabold text-[#14264B]">
              {isAvatar ? 'Preview & Crop Profile Photo' : 'Preview & Reposition Cover Banner'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Drag the image or use the sliders to position and zoom before saving.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={uploading}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Interactive Preview Stage */}
          <div className="flex justify-center bg-slate-100 rounded-2xl p-4 border border-slate-200/80">
            <div
              ref={containerRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={`relative overflow-hidden bg-slate-200 select-none touch-none flex items-center justify-center ${
                dragging ? 'cursor-grabbing' : 'cursor-grab'
              } ${
                isAvatar
                  ? 'w-56 h-56 rounded-full ring-4 ring-white shadow-lg'
                  : 'w-full aspect-[24/7] rounded-xl ring-2 ring-white shadow-md'
              }`}
            >
              <img
                src={imageSrc}
                alt="Preview"
                draggable={false}
                style={computePreviewImageStyle()}
                className="pointer-events-none select-none"
              />
              <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-md bg-slate-900/70 text-white text-[11px] font-medium flex items-center gap-1.5 pointer-events-none whitespace-nowrap">
                <Move className="w-3 h-3" />
                <span>Drag to reposition</span>
              </div>
            </div>
          </div>

          {/* Zoom & Position Sliders */}
          <div className="space-y-3 bg-slate-50 rounded-2xl p-4 border border-slate-200/70">
            <div className="flex items-center gap-3">
              <ZoomOut className="w-4 h-4 text-slate-500 shrink-0" />
              <label className="text-xs font-semibold text-slate-700 w-16 shrink-0" htmlFor="crop-zoom">
                Zoom
              </label>
              <input
                id="crop-zoom"
                type="range"
                min={1}
                max={2.4}
                step={0.05}
                value={zoom}
                onChange={e => setZoom(parseFloat(e.target.value))}
                disabled={uploading}
                className="flex-1 accent-[#2563EB] cursor-pointer"
              />
              <ZoomIn className="w-4 h-4 text-slate-500 shrink-0" />
              <span className="text-xs font-mono tabular-nums text-slate-600 w-11 text-right">
                {zoom.toFixed(1)}x
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex items-center gap-2">
                <label className="text-xs font-medium text-slate-600 w-20 shrink-0" htmlFor="crop-x">
                  Horizontal
                </label>
                <input
                  id="crop-x"
                  type="range"
                  min={-100}
                  max={100}
                  step={2}
                  value={offsetX}
                  onChange={e => setOffsetX(parseInt(e.target.value, 10))}
                  disabled={uploading}
                  className="flex-1 accent-[#2563EB] cursor-pointer"
                />
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs font-medium text-slate-600 w-20 shrink-0" htmlFor="crop-y">
                  Vertical
                </label>
                <input
                  id="crop-y"
                  type="range"
                  min={-100}
                  max={100}
                  step={2}
                  value={offsetY}
                  onChange={e => setOffsetY(parseInt(e.target.value, 10))}
                  disabled={uploading}
                  className="flex-1 accent-[#2563EB] cursor-pointer"
                />
              </div>
            </div>
          </div>

          {uploading && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[#2563EB]">
                <span>Uploading image to Cloudinary...</span>
                <span className="tabular-nums">{progress}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-blue-100 overflow-hidden">
                <div
                  className="h-full bg-[#2563EB] transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {(error || localError) && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {error || localError}
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={handleReset}
              disabled={uploading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onCancel}
                disabled={uploading}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApplyCrop}
                disabled={uploading || !naturalSize}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
              >
                <Check className="w-4 h-4" />
                <span>{uploading ? 'Saving...' : 'Save Photo'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
