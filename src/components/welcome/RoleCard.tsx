import React from 'react';

interface RoleCardProps {
  role: 'admin' | 'student' | 'faculty';
  title?: string;
  description?: string;
  onClick: () => void;
  compact?: boolean;
  disabled?: boolean;
  className?: string;
}

export const RoleCard: React.FC<RoleCardProps> = ({
  role,
  onClick,
  disabled = false,
  className = ''
}) => {
  const illustration = role === 'student' ? '/stu.webp' : role === 'faculty' ? '/fac.webp' : '';

  if (!illustration) return null;

  const accessibleLabel =
    role === 'student'
      ? 'Student – Join a desk and submit your timetable'
      : 'Faculty – Join a desk and submit your timetable';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={accessibleLabel}
      className={`group relative flex items-center justify-center p-0 m-0 bg-transparent border-0 cursor-pointer rounded-3xl transition-transform duration-300 ease-out hover:scale-105 active:scale-95 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-500/30 motion-reduce:transition-none motion-reduce:hover:scale-100 disabled:opacity-80 disabled:pointer-events-none select-none ${className}`}
    >
      <img
        src={illustration}
        alt={accessibleLabel}
        width={1536}
        height={1024}
        loading="eager"
        decoding="async"
        className="w-full max-w-[340px] sm:max-w-[420px] md:max-w-[460px] lg:max-w-[500px] h-auto max-h-[220px] sm:max-h-[260px] md:max-h-[285px] lg:max-h-[315px] object-contain drop-shadow-md group-hover:drop-shadow-xl transition-all duration-300 select-none pointer-events-none"
      />
    </button>
  );
};

