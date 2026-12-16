import React from 'react';
import { Check } from 'lucide-react';
import { UserGender } from '../../types';

interface GenderSelectorFieldProps {
  value: UserGender | '';
  onChange: (gender: UserGender) => void;
  error?: string;
  label?: string;
  required?: boolean;
  disabled?: boolean;
  size?: 'default' | 'compact';
  idPrefix?: string;
}

const GENDER_OPTIONS: Array<{
  value: UserGender;
  label: string;
  subtitle: string;
  selectedCardClasses: string;
  selectedIconBoxClasses: string;
  selectedCheckClasses: string;
  selectedLabelClasses: string;
}> = [
  {
    value: 'male',
    label: 'Male',
    subtitle: 'Blue theme',
    selectedCardClasses:
      'border-[#2563EB] bg-[#EEF4FF]/90 ring-2 ring-[#2563EB]/20 shadow-xs',
    selectedIconBoxClasses: 'bg-[#2563EB] text-white',
    selectedCheckClasses: 'bg-[#2563EB] text-white',
    selectedLabelClasses: 'text-[#14264B]'
  },
  {
    value: 'female',
    label: 'Female',
    subtitle: 'Purple theme',
    selectedCardClasses:
      'border-[#7C3AED] bg-[#F3E8FF]/85 ring-2 ring-[#7C3AED]/20 shadow-xs',
    selectedIconBoxClasses: 'bg-[#7C3AED] text-white',
    selectedCheckClasses: 'bg-[#7C3AED] text-white',
    selectedLabelClasses: 'text-[#4C1D95]'
  }
];

export const GenderSelectorField: React.FC<GenderSelectorFieldProps> = ({
  value,
  onChange,
  error,
  label = 'Gender',
  required = true,
  disabled = false,
  size = 'default',
  idPrefix = 'gender'
}) => {
  const isCompact = size === 'compact';
  const labelId = `${idPrefix}-label`;
  const errorId = `${idPrefix}-error`;

  return (
    <div className="space-y-1.5">
      {label && (
        <div className="flex items-center justify-between px-1">
          <span
            id={labelId}
            className={
              isCompact
                ? 'text-xs font-semibold text-slate-700'
                : 'text-[11px] font-extrabold text-slate-600 uppercase tracking-wider'
            }
          >
            {label}
            {required && <span className="text-rose-500 ml-0.5">*</span>}
          </span>
        </div>
      )}

      <div
        role="radiogroup"
        aria-labelledby={label ? labelId : undefined}
        aria-label={label ? undefined : 'Gender'}
        aria-required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        className="grid grid-cols-2 gap-2.5"
      >
        {GENDER_OPTIONS.map(option => {
          const isSelected = value === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled}
              onClick={() => onChange(option.value)}
              className={`group relative flex items-center justify-between gap-2.5 text-left rounded-2xl border transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                isCompact ? 'px-3 py-2.5' : 'px-3.5 py-3'
              } ${
                isSelected
                  ? option.selectedCardClasses
                  : error
                  ? 'border-rose-300 bg-rose-50/30 hover:bg-slate-50 hover:border-slate-300'
                  : 'border-slate-200 bg-slate-50 hover:bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  aria-hidden="true"
                  className={`shrink-0 rounded-xl flex items-center justify-center font-bold transition-colors ${
                    isCompact ? 'w-7 h-7 text-xs' : 'w-8 h-8 text-sm'
                  } ${
                    isSelected
                      ? option.selectedIconBoxClasses
                      : 'bg-white border border-slate-200 text-slate-500 group-hover:text-slate-700'
                  }`}
                >
                  {option.value === 'male' ? '♂' : '♀'}
                </span>
                <div className="min-w-0">
                  <div
                    className={`font-bold leading-tight truncate ${
                      isCompact ? 'text-xs' : 'text-sm'
                    } ${isSelected ? option.selectedLabelClasses : 'text-slate-800'}`}
                  >
                    {option.label}
                  </div>
                  {!isCompact && (
                    <div className="text-[11px] font-medium text-slate-500 truncate mt-0.5">
                      {option.subtitle}
                    </div>
                  )}
                </div>
              </div>

              <span
                aria-hidden="true"
                className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                  isSelected
                    ? option.selectedCheckClasses
                    : 'border border-slate-300 bg-white text-transparent'
                }`}
              >
                <Check className="w-3 h-3 stroke-[3]" />
              </span>
            </button>
          );
        })}
      </div>

      {error && (
        <p id={errorId} role="alert" className="text-[11px] font-semibold text-rose-600 px-1 pt-0.5">
          {error}
        </p>
      )}
    </div>
  );
};
