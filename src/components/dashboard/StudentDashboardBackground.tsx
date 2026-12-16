import React from 'react';

export const StudentDashboardBackground: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none overflow-hidden z-0 select-none"
    >
      {/* Upper-left pale icy-blue ambient glow + feathered Welcome-style bubble */}
      <div className="absolute -top-28 -left-28 w-64 h-64 md:-top-32 md:-left-28 md:w-[500px] md:h-[500px] rounded-full bg-[radial-gradient(circle,rgba(234,243,255,0.72)_0%,rgba(220,234,255,0.36)_46%,transparent_74%)] blur-2xl" />
      <div className="absolute -top-24 -left-20 w-52 h-52 md:-top-28 md:-left-24 md:w-[440px] md:h-[440px] rounded-full bg-[radial-gradient(circle_at_35%_32%,rgba(255,255,255,0.92)_0%,rgba(220,234,255,0.72)_46%,rgba(234,243,255,0.58)_72%,rgba(220,234,255,0.28)_88%,transparent_100%)] shadow-[inset_0_0_40px_rgba(255,255,255,0.9)] blur-[4px] opacity-80 md:opacity-95" />

      {/* Upper-right pale lavender & soft purple ambient glow + feathered bubble */}
      <div className="absolute -top-24 -right-24 w-60 h-60 md:-top-28 md:-right-24 md:w-[460px] md:h-[460px] rounded-full bg-[radial-gradient(circle,rgba(241,235,255,0.74)_0%,rgba(237,231,255,0.38)_48%,transparent_75%)] blur-2xl" />
      <div className="absolute -top-16 -right-16 w-44 h-44 md:-top-20 md:-right-20 md:w-[360px] md:h-[360px] rounded-full bg-[radial-gradient(circle_at_34%_32%,rgba(255,255,255,0.92)_0%,rgba(237,231,255,0.74)_48%,rgba(241,235,255,0.54)_74%,rgba(237,231,255,0.26)_89%,transparent_100%)] shadow-[inset_0_0_36px_rgba(255,255,255,0.9)] blur-[4px] opacity-80 md:opacity-95" />

      {/* Mid-left floating pastel blue-lavender bubble */}
      <div className="absolute top-[42%] -left-14 sm:-left-10 md:-left-6 w-32 h-32 sm:w-44 sm:h-44 md:w-[190px] md:h-[190px] rounded-full bg-[radial-gradient(circle_at_32%_30%,rgba(255,255,255,0.95)_0%,rgba(220,234,255,0.68)_50%,rgba(241,235,255,0.46)_78%,transparent_100%)] shadow-[inset_0_0_24px_rgba(255,255,255,0.95)] blur-[3px] opacity-65 md:opacity-90" />

      {/* Mid-right delicate periwinkle-lavender bubble */}
      <div className="hidden sm:block absolute top-[32%] -right-8 md:-right-4 w-32 h-32 md:w-[140px] md:h-[140px] rounded-full bg-[radial-gradient(circle_at_32%_30%,rgba(255,255,255,0.95)_0%,rgba(237,231,255,0.70)_50%,rgba(220,234,255,0.45)_78%,transparent_100%)] shadow-[inset_0_0_22px_rgba(255,255,255,0.95)] blur-[3px] opacity-75 md:opacity-90" />

      {/* Faint secondary overlapping bubbles for subtle Welcome Page depth */}
      <div className="hidden md:block absolute top-[20%] left-[3%] w-[86px] h-[86px] rounded-full bg-[radial-gradient(circle_at_32%_30%,rgba(255,255,255,0.96)_0%,rgba(234,243,255,0.64)_54%,rgba(220,234,255,0.32)_82%,transparent_100%)] shadow-[inset_0_0_16px_rgba(255,255,255,0.95)] blur-[2px] opacity-80" />
      <div className="hidden md:block absolute bottom-[22%] right-[3%] w-[100px] h-[100px] rounded-full bg-[radial-gradient(circle_at_32%_30%,rgba(255,255,255,0.96)_0%,rgba(220,234,255,0.64)_52%,rgba(241,235,255,0.36)_82%,transparent_100%)] shadow-[inset_0_0_18px_rgba(255,255,255,0.95)] blur-[2px] opacity-80" />

      {/* Lower-left soft icy-blue ambient glow + feathered bubble */}
      <div className="absolute -bottom-24 -left-16 w-56 h-56 md:-bottom-28 md:left-0 md:w-[420px] md:h-[420px] rounded-full bg-[radial-gradient(circle,rgba(220,234,255,0.68)_0%,rgba(234,243,255,0.36)_48%,transparent_74%)] blur-2xl" />
      <div className="absolute -bottom-20 -left-10 w-44 h-44 md:-bottom-24 md:left-[2%] md:w-[300px] md:h-[300px] rounded-full bg-[radial-gradient(circle_at_35%_32%,rgba(255,255,255,0.94)_0%,rgba(220,234,255,0.74)_48%,rgba(234,243,255,0.52)_76%,rgba(220,234,255,0.22)_90%,transparent_100%)] shadow-[inset_0_0_32px_rgba(255,255,255,0.9)] blur-[4px] opacity-75 md:opacity-95" />

      {/* Lower-right larger subtle lavender & soft purple ambient glow + feathered bubble */}
      <div className="absolute -bottom-28 -right-24 w-68 h-68 md:-bottom-36 md:-right-24 md:w-[540px] md:h-[540px] rounded-full bg-[radial-gradient(circle,rgba(237,231,255,0.74)_0%,rgba(241,235,255,0.40)_48%,transparent_75%)] blur-2xl" />
      <div className="absolute -bottom-24 -right-16 w-52 h-52 md:-bottom-32 md:-right-20 md:w-[440px] md:h-[440px] rounded-full bg-[radial-gradient(circle_at_35%_32%,rgba(255,255,255,0.92)_0%,rgba(241,235,255,0.72)_46%,rgba(220,234,255,0.54)_74%,rgba(237,231,255,0.26)_89%,transparent_100%)] shadow-[inset_0_0_40px_rgba(255,255,255,0.9)] blur-[4px] opacity-80 md:opacity-95" />
    </div>
  );
};
