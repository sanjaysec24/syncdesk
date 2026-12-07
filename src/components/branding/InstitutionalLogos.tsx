import React from 'react';

interface InstitutionalLogosProps {
  compact?: boolean;
}

export const InstitutionalLogos: React.FC<InstitutionalLogosProps> = ({ compact = false }) => {
  return (
    <div className={`flex items-center ${compact ? 'gap-2 sm:gap-3.5' : 'gap-4 sm:gap-6'}`}>
      {/* Sync Desk Logo Image Only */}
      <img
        src="/mainlogo.png"
        alt="Sync Desk"
        className={`${compact ? 'h-6 sm:h-8' : 'h-10 sm:h-12'} w-auto object-contain max-w-[110px] sm:max-w-[165px]`}
      />

      <div className={`w-[1px] bg-slate-300 shrink-0 ${compact ? 'h-5 sm:h-6' : 'h-8'}`}></div>

      {/* Saveetha Engineering College Logo Image Only */}
      <img
        src="/sec.png"
        alt="Saveetha Engineering College"
        className={`${compact ? 'h-5 sm:h-7' : 'h-9 sm:h-11'} w-auto object-contain max-w-[84px] sm:max-w-[135px]`}
      />

      <div className={`w-[1px] bg-slate-300 shrink-0 ${compact ? 'h-5 sm:h-6' : 'h-8'}`}></div>

      {/* IDEA Lab Logo Image Only */}
      <img
        src="/idea.png"
        alt="IDEA Lab"
        className={`${compact ? 'h-5 sm:h-7' : 'h-9 sm:h-11'} w-auto object-contain max-w-[72px] sm:max-w-[115px]`}
      />
    </div>
  );
};
