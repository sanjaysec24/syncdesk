import React from 'react';

export const AuthBrandingHeader: React.FC = () => {
  return (
    <div className="flex items-center justify-center gap-2.5 min-[375px]:gap-3.5 sm:gap-5 px-1">
      <img
        src="/sd.webp"
        alt="Sync Desk"
        width={1578}
        height={344}
        decoding="async"
        className="h-6 min-[375px]:h-7 sm:h-9 w-auto object-contain shrink-0"
      />

      <div
        className="w-px h-5 min-[375px]:h-6 sm:h-7 bg-slate-200 shrink-0"
        aria-hidden="true"
      />

      <img
        src="/sec.webp"
        alt="Saveetha Engineering College"
        width={2406}
        height={551}
        decoding="async"
        className="h-5 min-[375px]:h-6 sm:h-8 w-auto object-contain shrink-0"
      />

      <div
        className="w-px h-5 min-[375px]:h-6 sm:h-7 bg-slate-200 shrink-0"
        aria-hidden="true"
      />

      <img
        src="/il.webp"
        alt="AICTE Idea Lab"
        width={821}
        height={1277}
        decoding="async"
        className="h-7 min-[375px]:h-8 sm:h-11 w-auto object-contain shrink-0"
      />
    </div>
  );
};
