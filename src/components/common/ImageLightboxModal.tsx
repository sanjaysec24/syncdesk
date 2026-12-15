import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { isSafeImageUrl, optimizeCloudinaryImageUrl } from '../../utils/cloudinaryMedia';

interface ImageLightboxModalProps {
  imageUrl: string | null;
  alt?: string;
  onClose: () => void;
}

export const ImageLightboxModal: React.FC<ImageLightboxModalProps> = ({
  imageUrl,
  alt = 'Full size attachment preview',
  onClose
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [imageUrl]);

  useEffect(() => {
    if (!imageUrl) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [imageUrl, onClose]);

  if (!imageUrl || !isSafeImageUrl(imageUrl)) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4 font-['Plus_Jakarta_Sans',sans-serif]"
      role="dialog"
      aria-modal="true"
      aria-label="Image preview"
      onClick={onClose}
    >
      <button
        type="button"
        onClick={onClose}
        className="fixed top-4 right-4 p-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer transition-colors"
        aria-label="Close image preview"
      >
        <X className="w-6 h-6" />
      </button>

      {failed ? (
        <div
          className="bg-white rounded-2xl p-6 max-w-sm text-center space-y-3 shadow-2xl"
          onClick={e => e.stopPropagation()}
        >
          <p className="text-sm font-bold text-[#14264B]">Unable to load image</p>
          <p className="text-xs text-slate-500">
            The image URL could not be reached or is no longer available.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-bold cursor-pointer"
          >
            Close
          </button>
        </div>
      ) : (
        <img
          src={optimizeCloudinaryImageUrl(imageUrl)}
          alt={alt}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="max-w-full max-h-[88vh] rounded-2xl shadow-2xl object-contain"
          onClick={e => e.stopPropagation()}
        />
      )}
    </div>
  );
};
