import React from 'react';

export const PureBlissBackground: React.FC = () => {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none z-0" aria-hidden="true">
      {/* Top-left large partially cropped pastel blue & periwinkle bubble */}
      <div className="absolute -top-32 -left-24 w-[440px] h-[440px] rounded-full bg-[radial-gradient(circle_at_35%_32%,rgba(255,255,255,0.92)_0%,rgba(220,235,255,0.72)_46%,rgba(224,231,255,0.58)_72%,rgba(220,235,255,0.28)_88%,transparent_100%)] shadow-[inset_0_0_40px_rgba(255,255,255,0.9)] blur-[4px]" />

      {/* Top-right medium partially cropped pale lavender bubble */}
      <div className="absolute -top-20 -right-20 w-[360px] h-[360px] rounded-full bg-[radial-gradient(circle_at_34%_32%,rgba(255,255,255,0.92)_0%,rgba(233,223,255,0.74)_48%,rgba(224,231,255,0.54)_74%,rgba(233,223,255,0.26)_89%,transparent_100%)] shadow-[inset_0_0_36px_rgba(255,255,255,0.9)] blur-[4px]" />

      {/* Mid-left smaller floating pastel blue-lavender bubble */}
      <div className="absolute top-[42%] -left-10 sm:left-[4%] w-[160px] h-[160px] sm:w-[190px] sm:h-[190px] rounded-full bg-[radial-gradient(circle_at_32%_30%,rgba(255,255,255,0.95)_0%,rgba(220,235,255,0.68)_50%,rgba(233,223,255,0.46)_78%,transparent_100%)] shadow-[inset_0_0_24px_rgba(255,255,255,0.95)] blur-[3px]" />

      {/* Mid-right smaller delicate periwinkle-lavender bubble */}
      <div className="hidden sm:block absolute top-[32%] right-[5%] w-[135px] h-[135px] rounded-full bg-[radial-gradient(circle_at_32%_30%,rgba(255,255,255,0.95)_0%,rgba(233,223,255,0.70)_50%,rgba(220,235,255,0.45)_78%,transparent_100%)] shadow-[inset_0_0_22px_rgba(255,255,255,0.95)] blur-[3px]" />

      {/* Upper-left tiny floating accent bubble */}
      <div className="hidden md:block absolute top-[20%] left-[16%] w-[84px] h-[84px] rounded-full bg-[radial-gradient(circle_at_32%_30%,rgba(255,255,255,0.96)_0%,rgba(224,231,255,0.66)_54%,rgba(220,235,255,0.34)_82%,transparent_100%)] shadow-[inset_0_0_16px_rgba(255,255,255,0.95)] blur-[2px]" />

      {/* Bottom-right large partially cropped pastel lavender-periwinkle bubble */}
      <div className="absolute -bottom-32 -right-20 w-[440px] h-[440px] rounded-full bg-[radial-gradient(circle_at_35%_32%,rgba(255,255,255,0.92)_0%,rgba(233,223,255,0.72)_46%,rgba(220,235,255,0.56)_74%,rgba(224,231,255,0.28)_89%,transparent_100%)] shadow-[inset_0_0_40px_rgba(255,255,255,0.9)] blur-[4px]" />

      {/* Bottom-left medium partially cropped pastel blue bubble */}
      <div className="absolute -bottom-24 left-[6%] w-[290px] h-[290px] rounded-full bg-[radial-gradient(circle_at_35%_32%,rgba(255,255,255,0.94)_0%,rgba(220,235,255,0.74)_48%,rgba(224,231,255,0.52)_76%,rgba(220,235,255,0.22)_90%,transparent_100%)] shadow-[inset_0_0_32px_rgba(255,255,255,0.9)] blur-[4px]" />

      {/* Lower-right small floating soft blue bubble */}
      <div className="hidden md:block absolute bottom-[18%] right-[19%] w-[104px] h-[104px] rounded-full bg-[radial-gradient(circle_at_32%_30%,rgba(255,255,255,0.96)_0%,rgba(220,235,255,0.68)_52%,rgba(233,223,255,0.38)_82%,transparent_100%)] shadow-[inset_0_0_18px_rgba(255,255,255,0.95)] blur-[2px]" />
    </div>
  );
};
