import React from 'react';

interface InstitutionalLogosProps {
  compact?: boolean;
}

export const InstitutionalLogos: React.FC<InstitutionalLogosProps> = ({ compact = false }) => {
  return (
    <div className={`flex items-center ${compact ? 'gap-1.5 min-[360px]:gap-2 sm:gap-3.5' : 'gap-4 sm:gap-6'} min-w-0`}>
      {/* Sync Desk Official Logo */}
      <img
        src="/sd.png"
        alt="Sync Desk"
        className={`${compact ? 'h-3.5 min-[360px]:h-5 sm:h-7' : 'h-10 sm:h-12'} w-auto object-contain shrink-0`}
      />

      <div className={`w-px bg-slate-200 shrink-0 ${compact ? 'h-3.5 min-[360px]:h-4 sm:h-6' : 'h-8'}`} aria-hidden="true" />

      {/* Saveetha Engineering College Official Logo */}
      <img
        src="/sec.png"
        alt="Saveetha Engineering College"
        className={`${compact ? 'h-3.5 min-[360px]:h-5 sm:h-6' : 'h-9 sm:h-11'} w-auto object-contain shrink-0`}
      />

      <div className={`w-px bg-slate-200 shrink-0 ${compact ? 'h-3.5 min-[360px]:h-4 sm:h-6' : 'h-8'}`} aria-hidden="true" />

      {/* AICTE Idea Lab Official Logo */}
      <img
        src="/il.png"
        alt="AICTE Idea Lab"
        className={`${compact ? 'h-[18px] min-[360px]:h-6 sm:h-8' : 'h-12 sm:h-14'} w-auto object-contain shrink-0`}
      />
    </div>
  );
};
