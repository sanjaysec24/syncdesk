import React from 'react';

interface WorkspaceIntroProps {
  title: string;
  userName?: string | null;
  subtitle: string;
  compactMobile?: boolean;
}

export const WorkspaceIntro: React.FC<WorkspaceIntroProps> = ({
  title,
  userName,
  subtitle,
  compactMobile = false
}) => {
  const cleanName = (userName || '').trim();

  return (
    <section
      aria-labelledby="workspace-intro-heading"
      className={
        compactMobile
          ? 'pt-2.5 pb-1 sm:pt-2 sm:pb-1 space-y-2 sm:space-y-2.5 max-w-3xl'
          : 'pt-2 pb-1 space-y-2.5 max-w-3xl'
      }
    >
      <h1
        id="workspace-intro-heading"
        className={
          compactMobile
            ? 'text-2xl sm:text-4xl font-extrabold tracking-tight text-[#14264B] leading-[1.15] [text-wrap:balance]'
            : 'text-3xl sm:text-4xl font-extrabold tracking-tight text-[#14264B] leading-[1.15] [text-wrap:balance]'
        }
      >
        {title}
      </h1>

      {cleanName && (
        <p
          className={
            compactMobile
              ? 'text-sm sm:text-lg font-semibold text-slate-600 leading-tight sm:leading-snug line-clamp-1 sm:line-clamp-none'
              : 'text-base sm:text-lg font-semibold text-slate-600 leading-snug'
          }
        >
          Hi,{' '}
          <span
            className={
              compactMobile
                ? 'text-lg sm:text-2xl font-extrabold text-[#14264B] tracking-tight'
                : 'text-xl sm:text-2xl font-extrabold text-[#14264B] tracking-tight'
            }
          >
            {cleanName}
          </span>
          !
        </p>
      )}

      <p
        className={
          compactMobile
            ? 'text-sm sm:text-base text-slate-500 font-medium leading-snug sm:leading-relaxed line-clamp-2 sm:line-clamp-none max-w-2xl'
            : 'text-sm sm:text-base text-slate-500 font-medium leading-relaxed max-w-2xl'
        }
      >
        {subtitle}
      </p>
    </section>
  );
};
