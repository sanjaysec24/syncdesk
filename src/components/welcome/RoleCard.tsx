import React from 'react';
import { GraduationCap, Users, User, ArrowRight } from 'lucide-react';

interface RoleCardProps {
  role: 'admin' | 'student' | 'faculty';
  title: string;
  description: string;
  onClick: () => void;
  compact?: boolean;
  disabled?: boolean;
  className?: string;
}

export const RoleCard: React.FC<RoleCardProps> = ({
  role,
  title,
  description,
  onClick,
  compact = false,
  disabled = false,
  className = ''
}) => {
  const getCardTheme = () => {
    switch (role) {
      case 'student':
        return {
          bg: 'bg-[#DDF3E8]',
          border: 'border-[#16845B]/15',
          hoverBorder: 'hover:border-[#16845B]/55',
          focusRing: 'focus-visible:ring-[#16845B]',
          iconColor: 'text-[#16845B]',
          arrowStyle:
            'bg-[#16845B]/12 text-[#16845B] group-hover:bg-[#16845B] group-hover:text-white',
          Icon: Users
        };
      case 'faculty':
        return {
          bg: 'bg-[#F7E1E8]',
          border: 'border-[#B54768]/15',
          hoverBorder: 'hover:border-[#B54768]/55',
          focusRing: 'focus-visible:ring-[#B54768]',
          iconColor: 'text-[#B54768]',
          arrowStyle:
            'bg-[#B54768]/12 text-[#B54768] group-hover:bg-[#B54768] group-hover:text-white',
          Icon: User
        };
      case 'admin':
        return {
          bg: 'bg-[#F3EBD8]',
          border: 'border-[#96712E]/15',
          hoverBorder: 'hover:border-[#96712E]/55',
          focusRing: 'focus-visible:ring-[#96712E]',
          iconColor: 'text-[#96712E]',
          arrowStyle:
            'bg-[#96712E]/12 text-[#96712E] group-hover:bg-[#96712E] group-hover:text-white',
          Icon: GraduationCap
        };
    }
  };

  const theme = getCardTheme();
  const IconComponent = theme.Icon;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`group relative w-full h-full text-left ${theme.bg} border ${theme.border} ${theme.hoverBorder} rounded-3xl ${
        compact ? 'p-4' : 'p-6 sm:p-7'
      } shadow-[0_4px_16px_rgba(20,38,75,0.04)] hover:shadow-[0_14px_30px_rgba(20,38,75,0.09)] transition-all duration-300 ease-out cursor-pointer hover:-translate-y-1.5 active:translate-y-0 active:scale-[0.985] focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${theme.focusRing} motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100 flex flex-col justify-between disabled:opacity-80 disabled:pointer-events-none ${className}`}
    >
      <div className="space-y-4 w-full">
        {/* Icon & Arrow */}
        <div className="flex items-center justify-between">
          <div className={`w-12 h-12 rounded-2xl bg-white shadow-xs flex items-center justify-center ${theme.iconColor}`}>
            <IconComponent className="w-6 h-6" />
          </div>

          <div
            className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300 ease-out ${theme.arrowStyle} group-hover:translate-x-1 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0`}
          >
            <ArrowRight className="w-4 h-4" />
          </div>
        </div>

        {/* Title & Description */}
        <div>
          <h3 className={`font-extrabold text-[#14264B] tracking-tight ${compact ? 'text-base' : 'text-xl'}`}>
            {title}
          </h3>
          <p className={`text-[#14264B]/75 font-medium leading-relaxed mt-1.5 ${compact ? 'text-xs' : 'text-xs sm:text-sm'}`}>
            {description}
          </p>
        </div>
      </div>
    </button>
  );
};
