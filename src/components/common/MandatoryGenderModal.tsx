import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { auth } from '../../lib/firebase';
import { useApp } from '../../context/AppContext';
import { UserGender } from '../../types';
import { isValidUserGender, shouldShowGenderSelectionModal } from '../../utils/userGender';

interface MandatoryGenderModalViewProps {
  selectedGender: UserGender | '';
  onSelectGender: (gender: UserGender) => void;
  saving: boolean;
  error: string;
  onSave: () => void;
}

const MODAL_GENDER_OPTIONS: Array<{
  value: UserGender;
  label: string;
  selectedCardClasses: string;
  selectedRadioRingClasses: string;
  selectedRadioDotClasses: string;
  selectedTextClasses: string;
}> = [
  {
    value: 'male',
    label: 'Male',
    selectedCardClasses:
      'border-[#2563EB] bg-[#EFF6FF]/65 ring-1 ring-[#2563EB]/25',
    selectedRadioRingClasses: 'border-[#2563EB]',
    selectedRadioDotClasses: 'bg-[#2563EB]',
    selectedTextClasses: 'text-[#14264B]'
  },
  {
    value: 'female',
    label: 'Female',
    selectedCardClasses:
      'border-[#7C3AED] bg-[#F5F3FF]/80 ring-1 ring-[#7C3AED]/25',
    selectedRadioRingClasses: 'border-[#7C3AED]',
    selectedRadioDotClasses: 'bg-[#7C3AED]',
    selectedTextClasses: 'text-[#4C1D95]'
  }
];

export const MandatoryGenderModalView: React.FC<MandatoryGenderModalViewProps> = ({
  selectedGender,
  onSelectGender,
  saving,
  error,
  onSave
}) => {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave();
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 font-['Plus_Jakarta_Sans',sans-serif]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mandatory-gender-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs"
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-[420px] rounded-2xl bg-white border border-slate-200/80 shadow-[0_20px_50px_rgba(15,23,42,0.16)] p-6 sm:p-7 space-y-5">
        <h2
          id="mandatory-gender-modal-title"
          className="text-lg sm:text-[19px] font-extrabold text-[#14264B] tracking-tight leading-snug text-center"
        >
          Welcome! How would you like to personalize your experience?
        </h2>

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-700 text-center"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div
            role="radiogroup"
            aria-labelledby="mandatory-gender-modal-title"
            aria-required="true"
            className="grid grid-cols-2 gap-3"
          >
            {MODAL_GENDER_OPTIONS.map(option => {
              const isSelected = selectedGender === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  disabled={saving}
                  onClick={() => onSelectGender(option.value)}
                  className={`flex items-center justify-between gap-2.5 px-4 py-3 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                    isSelected
                      ? option.selectedCardClasses
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                  }`}
                >
                  <span
                    className={`text-sm font-bold leading-none ${
                      isSelected ? option.selectedTextClasses : 'text-slate-800'
                    }`}
                  >
                    {option.label}
                  </span>

                  <span
                    aria-hidden="true"
                    className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                      isSelected
                        ? option.selectedRadioRingClasses
                        : 'border-slate-300 bg-white'
                    }`}
                  >
                    {isSelected && (
                      <span
                        className={`w-2 h-2 rounded-full ${option.selectedRadioDotClasses}`}
                      />
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex justify-center">
            <button
              type="submit"
              disabled={!selectedGender || saving}
              className={`min-w-[140px] py-2.5 px-6 rounded-xl font-bold text-sm text-white transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
                selectedGender === 'female'
                  ? 'bg-[#7C3AED] hover:bg-[#6D28D9] shadow-sm focus-visible:ring-[#7C3AED]'
                  : 'bg-[#2563EB] hover:bg-blue-700 shadow-sm focus-visible:ring-[#2563EB]'
              }`}
            >
              {saving ? 'Saving...' : 'Continue'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const MandatoryGenderModal: React.FC = () => {
  const {
    currentUser,
    isAuthenticated,
    loadingAuth,
    authProfileError,
    verifiedAdminTier,
    updateUserProfile
  } = useApp();
  const location = useLocation();

  const [selectedGender, setSelectedGender] = useState<UserGender | ''>('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const shouldShow =
    Boolean(auth.currentUser) &&
    shouldShowGenderSelectionModal({
      isAuthenticated,
      loadingAuth,
      authProfileError,
      verifiedAdminTier,
      user: currentUser,
      pathname: location.pathname
    });

  useEffect(() => {
    if (!shouldShow) {
      setSelectedGender('');
      setError('');
      setSaving(false);
    }
  }, [shouldShow]);

  if (!shouldShow) {
    return null;
  }

  const handleSave = async () => {
    if (!selectedGender) {
      setError('Please select Male or Female to continue.');
      return;
    }
    if (isValidUserGender(currentUser.gender)) {
      return;
    }

    setSaving(true);
    setError('');
    try {
      await updateUserProfile(
        { gender: selectedGender },
        { throwOnError: true, preserveProfileCompleted: true }
      );
    } catch (err: any) {
      setError(
        err?.message || 'Unable to save your preference right now. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <MandatoryGenderModalView
      selectedGender={selectedGender}
      onSelectGender={gender => {
        setSelectedGender(gender);
        if (error) setError('');
      }}
      saving={saving}
      error={error}
      onSave={handleSave}
    />
  );
};
