import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { AuthBrandingHeader } from '../components/branding/AuthBrandingHeader';
import { PureBlissBackground } from '../components/welcome/PureBlissBackground';
import { BackButton } from '../components/common/BackButton';
import { GenderSelectorField } from '../components/common/GenderSelectorField';
import { UserGender } from '../types';
import { User, Mail, Lock, Eye, EyeOff, ArrowRight, GraduationCap } from 'lucide-react';
import { isValidFullNameInput, sanitizeFullNameInput } from '../utils/userDisplayName';

const STUDENT_DEPARTMENTS = [
  'Computer Science & Engineering (CSE)',
  'CSE (Cyber Security)',
  'CSE (Internet of Things)',
  'Artificial Intelligence & Data Science',
  'Artificial Intelligence & Machine Learning',
  'Information Technology',
  'Electronics & Communication Engineering',
  'Electrical & Electronics Engineering',
  'Electronics & Instrumentation Engineering',
  'Mechanical Engineering',
  'Agricultural Engineering',
  'Bio Medical Engineering',
  'Chemical Engineering',
  'Medical Electronics'
] as const;

export const StudentRegisterPage: React.FC = () => {
  const { register } = useApp();
  const navigate = useNavigate();

  const [regNumber, setRegNumber] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [residentialStatus, setResidentialStatus] = useState('');
  const [gender, setGender] = useState<UserGender | ''>('');
  const [departmentError, setDepartmentError] = useState('');
  const [academicYearError, setAcademicYearError] = useState('');
  const [residentialStatusError, setResidentialStatusError] = useState('');
  const [genderError, setGenderError] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setDepartmentError('');
    setAcademicYearError('');
    setResidentialStatusError('');
    setGenderError('');

    const missingDept = !department.trim();
    const missingYear = !academicYear.trim();
    const missingResidential = !residentialStatus.trim();
    const missingGender = !gender;

    if (missingDept) {
      setDepartmentError('Please select your department.');
    }
    if (missingYear) {
      setAcademicYearError('Please select your academic year.');
    }
    if (missingResidential) {
      setResidentialStatusError('Please select your residential status.');
    }
    if (missingGender) {
      setGenderError('Please select your gender.');
    }

    if (!regNumber || !fullName.trim() || !email || !password || !confirmPassword) {
      setError('Please fill in all required fields.');
      return;
    }

    const cleanFullName = sanitizeFullNameInput(fullName);
    if (!isValidFullNameInput(cleanFullName)) {
      setError('Please enter your actual full name rather than an email address or placeholder.');
      return;
    }

    if (missingDept || missingYear || missingResidential || missingGender) {
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      await register(regNumber, email, password, cleanFullName, 'student', {
        fullName: cleanFullName,
        department,
        year: academicYear,
        residentialStatus,
        gender
      });
      navigate('/verify-email');
    } catch (err: any) {
      setError(err.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFFFFF] flex flex-col justify-between p-4 sm:p-6 lg:p-8 relative overflow-x-hidden font-['Plus_Jakarta_Sans',sans-serif]">
      <PureBlissBackground />

      <main className="max-w-[520px] w-full mx-auto my-auto py-4 sm:py-6 relative z-10">
        <div className="mb-6 sm:mb-7">
          <AuthBrandingHeader />
        </div>

        <div className="space-y-4">
          <BackButton fallbackPath="/login/student" />

        <div className="bg-white rounded-[28px] shadow-xl shadow-indigo-950/10 border border-slate-100 p-8 sm:p-10 space-y-6">
          
          <div className="text-center space-y-2">
            <span className="inline-block px-3 py-1 rounded-full bg-blue-50 text-blue-600 font-extrabold text-[10px] uppercase tracking-wider border border-blue-100 flex items-center justify-center gap-1 w-max mx-auto">
              <GraduationCap className="w-3.5 h-3.5" /> STUDENT REGISTRATION
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-[#14264B] tracking-tight">
              Create Student Account
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 font-medium">
              Join Sync Desk with your registration credentials
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
              {error}
            </div>
          )}

          <form onSubmit={handleRegister} className="space-y-4">
            <div className="space-y-1">
              <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider px-1">
                Registration Number
              </label>
              <div className="relative">
                <User className="absolute left-4 top-3.5 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={regNumber}
                  onChange={e => setRegNumber(e.target.value)}
                  placeholder="e.g. 212224230241"
                  required
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3.5 pl-11 pr-4 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider px-1">
                Full Name
              </label>
              <div className="relative">
                <User className="absolute left-4 top-3.5 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  placeholder="e.g. Iniyazh S"
                  required
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3.5 pl-11 pr-4 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <div className="space-y-1">
                <label
                  htmlFor="student-department"
                  className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider px-1"
                >
                  Department
                </label>
                <select
                  id="student-department"
                  value={department}
                  onChange={e => {
                    setDepartment(e.target.value);
                    if (e.target.value) setDepartmentError('');
                  }}
                  aria-required="true"
                  aria-invalid={Boolean(departmentError)}
                  className={`w-full bg-slate-50 border rounded-2xl py-3.5 px-4 text-sm font-medium focus:outline-none focus:ring-2 cursor-pointer truncate ${
                    department ? 'text-slate-900' : 'text-slate-400'
                  } ${
                    departmentError
                      ? 'border-rose-300 focus:ring-rose-500/20 focus:border-rose-500'
                      : 'border-slate-200 focus:ring-blue-500/20 focus:border-[#2563EB]'
                  }`}
                >
                  <option value="" disabled className="text-slate-400">
                    Select Department
                  </option>
                  {STUDENT_DEPARTMENTS.map(dept => (
                    <option key={dept} value={dept} className="text-slate-900">
                      {dept}
                    </option>
                  ))}
                </select>
                {departmentError && (
                  <p role="alert" className="text-[11px] font-semibold text-rose-600 px-1 pt-0.5">
                    {departmentError}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="student-academic-year"
                  className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider px-1"
                >
                  Academic Year
                </label>
                <select
                  id="student-academic-year"
                  value={academicYear}
                  onChange={e => {
                    setAcademicYear(e.target.value);
                    if (e.target.value) setAcademicYearError('');
                  }}
                  aria-required="true"
                  aria-invalid={Boolean(academicYearError)}
                  className={`w-full bg-slate-50 border rounded-2xl py-3.5 px-4 text-sm font-medium focus:outline-none focus:ring-2 cursor-pointer truncate ${
                    academicYear ? 'text-slate-900' : 'text-slate-400'
                  } ${
                    academicYearError
                      ? 'border-rose-300 focus:ring-rose-500/20 focus:border-rose-500'
                      : 'border-slate-200 focus:ring-blue-500/20 focus:border-[#2563EB]'
                  }`}
                >
                  <option value="" disabled className="text-slate-400">
                    Select Academic Year
                  </option>
                  <option value="1st Year" className="text-slate-900">1st Year</option>
                  <option value="2nd Year" className="text-slate-900">2nd Year</option>
                  <option value="3rd Year" className="text-slate-900">3rd Year</option>
                  <option value="Final Year" className="text-slate-900">Final Year</option>
                </select>
                {academicYearError && (
                  <p role="alert" className="text-[11px] font-semibold text-rose-600 px-1 pt-0.5">
                    {academicYearError}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="student-residential-status"
                className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider px-1"
              >
                Residential Status
              </label>
              <select
                id="student-residential-status"
                value={residentialStatus}
                onChange={e => {
                  setResidentialStatus(e.target.value);
                  if (e.target.value) setResidentialStatusError('');
                }}
                aria-required="true"
                aria-invalid={Boolean(residentialStatusError)}
                className={`w-full bg-slate-50 border rounded-2xl py-3.5 px-4 text-sm font-medium focus:outline-none focus:ring-2 cursor-pointer truncate ${
                  residentialStatus ? 'text-slate-900' : 'text-slate-400'
                } ${
                  residentialStatusError
                    ? 'border-rose-300 focus:ring-rose-500/20 focus:border-rose-500'
                    : 'border-slate-200 focus:ring-blue-500/20 focus:border-[#2563EB]'
                }`}
              >
                <option value="" disabled className="text-slate-400">
                  Select Residential Status
                </option>
                <option value="Dayscholar" className="text-slate-900">Dayscholar</option>
                <option value="Hosteler" className="text-slate-900">Hosteler</option>
              </select>
              {residentialStatusError && (
                <p role="alert" className="text-[11px] font-semibold text-rose-600 px-1 pt-0.5">
                  {residentialStatusError}
                </p>
              )}
            </div>

            <GenderSelectorField
              idPrefix="student-register-gender"
              value={gender}
              onChange={selected => {
                setGender(selected);
                setGenderError('');
              }}
              error={genderError}
            />

            <div className="space-y-1">
              <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider px-1">
                Email Address (Verification & Recovery)
              </label>
              <div className="relative">
                <Mail className="absolute left-4 top-3.5 w-4 h-4 text-slate-400" />
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="e.g. user@gmail.com"
                  required
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3.5 pl-11 pr-4 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider px-1">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-4 top-3.5 w-4 h-4 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Create password"
                  required
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3.5 pl-11 pr-12 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-3.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-extrabold text-slate-600 uppercase tracking-wider px-1">
                Confirm Password
              </label>
              <div className="relative">
                <Lock className="absolute left-4 top-3.5 w-4 h-4 text-slate-400" />
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  placeholder="Confirm password"
                  required
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3.5 pl-11 pr-12 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-4 top-3.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#2563EB] to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-sm shadow-lg shadow-blue-600/25 transition-all flex items-center justify-center gap-2 cursor-pointer mt-2"
            >
              {loading ? (
                <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
              ) : (
                <>
                  <span>Create Student Account</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="text-center pt-2 text-xs font-semibold text-slate-500">
            Already have a student account?{' '}
            <button onClick={() => navigate('/login/student')} className="text-[#2563EB] font-bold hover:underline cursor-pointer">
              Sign In
            </button>
          </div>

        </div>
        </div>
      </main>

      <footer className="max-w-[1120px] w-full mx-auto text-center text-xs text-slate-500 py-4 mt-auto relative z-10">
        Saveetha Engineering College • AICTE Idea Lab • Sync Desk Platform
      </footer>
    </div>
  );
};
