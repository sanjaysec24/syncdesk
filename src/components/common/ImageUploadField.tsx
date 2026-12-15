import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ImageIcon, RefreshCw, Trash2, Upload } from 'lucide-react';
import {
  CLOUDINARY_IMAGE_ACCEPT,
  cloudinaryService,
  createLocalPreviewUrl,
  isSafeImageUrl,
  optimizeCloudinaryImageUrl,
  revokeLocalPreviewUrl,
  validateCloudinaryImageFile
} from '../../services/cloudinaryService';

export interface ImageUploadValue {
  url: string;
  publicId?: string;
}

interface ImageUploadFieldProps {
  label: string;
  helperText?: string;
  variant: 'thumbnail' | 'cover';
  folder: string;
  value: ImageUploadValue;
  disabled?: boolean;
  allowCustomUrl?: boolean;
  urlPlaceholder?: string;
  presetAction?: { label: string; url: string };
  fallbackNode?: React.ReactNode;
  onChange: (next: ImageUploadValue) => void;
  onUploadStateChange?: (uploading: boolean) => void;
}

export const ImageUploadField: React.FC<ImageUploadFieldProps> = ({
  label,
  helperText,
  variant,
  folder,
  value,
  disabled = false,
  allowCustomUrl = true,
  urlPlaceholder = 'Optional https:// image URL',
  presetAction,
  fallbackNode,
  onChange,
  onUploadStateChange
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [localPreviewUrl, setLocalPreviewUrl] = useState('');
  const [imgBroken, setImgBroken] = useState(false);

  const displayedUrl = localPreviewUrl || optimizeCloudinaryImageUrl((value.url || '').trim());
  const hasValidPreview = Boolean(displayedUrl && isSafeImageUrl(displayedUrl) && !imgBroken);

  useEffect(() => {
    setImgBroken(false);
  }, [displayedUrl]);

  useEffect(() => {
    return () => {
      revokeLocalPreviewUrl(localPreviewUrl);
    };
  }, [localPreviewUrl]);

  const setBusy = (busy: boolean) => {
    setUploading(busy);
    onUploadStateChange?.(busy);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || uploading || disabled) return;

    const validationError = validateCloudinaryImageFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }

    setError('');
    const preview = createLocalPreviewUrl(file);
    setLocalPreviewUrl(prev => {
      revokeLocalPreviewUrl(prev);
      return preview;
    });

    setBusy(true);
    setProgress(0);
    try {
      const result = await cloudinaryService.uploadImage(file, {
        folder,
        previousPublicId: value.publicId,
        onProgress: pct => setProgress(pct)
      });
      onChange({
        url: result.secureUrl,
        publicId: result.publicId
      });
    } catch (err: any) {
      setError(err?.message || 'Unable to upload image to Cloudinary.');
    } finally {
      setLocalPreviewUrl(prev => {
        revokeLocalPreviewUrl(prev);
        return '';
      });
      setBusy(false);
      setProgress(null);
    }
  };

  const handleClear = () => {
    if (uploading || disabled) return;
    setError('');
    setLocalPreviewUrl(prev => {
      revokeLocalPreviewUrl(prev);
      return '';
    });
    onChange({ url: '', publicId: '' });
  };

  return (
    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="block text-xs font-extrabold text-slate-700 uppercase tracking-wider">
            {label}
          </span>
          {helperText && (
            <p className="text-[11px] text-slate-500 mt-0.5">{helperText}</p>
          )}
        </div>
        {displayedUrl && !uploading && (
          <button
            type="button"
            disabled={disabled}
            onClick={handleClear}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-600 border border-slate-200 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 shrink-0"
          >
            <Trash2 className="w-3 h-3" />
            <span>Remove</span>
          </button>
        )}
      </div>

      {variant === 'cover' ? (
        <div className="relative h-28 sm:h-32 w-full rounded-xl overflow-hidden border border-slate-200 bg-gradient-to-r from-[#14264B] via-[#1E3A8A] to-[#2563EB]">
          {hasValidPreview ? (
            <img
              src={displayedUrl}
              alt={`${label} preview`}
              referrerPolicy="no-referrer"
              onError={() => setImgBroken(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            fallbackNode || (
              <div className="w-full h-full flex flex-col items-center justify-center text-white/85 gap-1 px-4 text-center">
                <ImageIcon className="w-6 h-6 opacity-80" />
                <span className="text-[11px] font-semibold">
                  Default banner gradient (optional 16:5 cover image)
                </span>
              </div>
            )
          )}
          {uploading && (
            <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-[1px] flex flex-col items-center justify-center gap-1.5 text-white">
              <RefreshCw className="w-5 h-5 animate-spin" />
              <span className="text-xs font-bold tabular-nums">
                Uploading {progress ?? 0}%
              </span>
            </div>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-3">
          {hasValidPreview ? (
            <img
              src={displayedUrl}
              alt={`${label} preview`}
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgBroken(true)}
              className="w-14 h-14 rounded-xl object-cover border border-slate-200 bg-white shrink-0"
            />
          ) : (
            fallbackNode || (
              <div className="w-14 h-14 rounded-xl bg-blue-50 border border-blue-100 text-[#2563EB] flex items-center justify-center shrink-0">
                <ImageIcon className="w-6 h-6" />
              </div>
            )
          )}

          <div className="flex-1 min-w-0 text-[11px] text-slate-500">
            <div className="font-semibold text-slate-700">
              {hasValidPreview ? 'Image ready' : 'Using default icon'}
            </div>
            <div>JPEG, JPG, PNG, or WebP up to 5 MB</div>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-2">
        {allowCustomUrl && (
          <input
            type="text"
            value={value.url}
            disabled={uploading || disabled}
            onChange={e => {
              setError('');
              onChange({
                url: e.target.value,
                publicId: ''
              });
            }}
            placeholder={urlPlaceholder}
            className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB] disabled:opacity-60"
          />
        )}

        <input
          ref={inputRef}
          type="file"
          accept={CLOUDINARY_IMAGE_ACCEPT}
          onChange={handleFileChange}
          className="hidden"
        />

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={uploading || disabled}
            onClick={() => inputRef.current?.click()}
            className="px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#2563EB] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>
              {uploading
                ? `Uploading ${progress ?? 0}%`
                : displayedUrl
                ? 'Replace Image'
                : 'Upload Image'}
            </span>
          </button>

          {presetAction && (
            <button
              type="button"
              disabled={uploading || disabled}
              onClick={() => {
                setError('');
                onChange({ url: presetAction.url, publicId: '' });
              }}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {presetAction.label}
            </button>
          )}
        </div>
      </div>

      {uploading && (
        <div className="w-full h-1.5 rounded-full bg-blue-100 overflow-hidden">
          <div
            className="h-full bg-[#2563EB] transition-all duration-150"
            style={{ width: `${progress ?? 10}%` }}
          />
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold flex items-center gap-1.5"
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
};
