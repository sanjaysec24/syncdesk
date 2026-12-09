import React from 'react';

interface WorkspaceIntroProps {
  title: string;
  userName?: string | null;
  subtitle: string;
}

export const WorkspaceIntro: React.FC<WorkspaceIntroProps> = ({
  title,
  userName,
  subtitle
}) => {
  const cleanName = (userName || '').trim();

  return (
    <section aria-labelledby="workspace-intro-heading" className="pt-2 pb-1 space-y-2.5 max-w-3xl">
      <h1
        id="workspace-intro-heading"
        className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#14264B] leading-[1.15] [text-wrap:balance]"
      >
        {title}
      </h1>

      {cleanName && (
        <p className="text-base sm:text-lg font-semibold text-slate-600 leading-snug">
          Hi,{' '}
          <span className="text-xl sm:text-2xl font-extrabold text-[#14264B] tracking-tight">
            {cleanName}
          </span>
          !
        </p>
      )}

      <p className="text-sm sm:text-base text-slate-500 font-medium leading-relaxed max-w-2xl">
        {subtitle}
      </p>
    </section>
  );
};
