import { FacultyOnboardingStep, Role, User } from '../types';

export const MAX_PROFILE_TAGS = 25;
export const MAX_BIO_LENGTH = 1500;

export function extractGithubUsername(rawValue?: string): string {
  const trimmed = (rawValue || '').trim();
  if (!trimmed) return '';

  // Handle pasted GitHub URLs like https://github.com/username or github.com/username
  const urlCandidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^(?:www\.)?github\.com\//i.test(trimmed)
      ? `https://${trimmed}`
      : null;

  if (urlCandidate) {
    try {
      const parsed = new URL(urlCandidate);
      if (parsed.hostname.toLowerCase().endsWith('github.com')) {
        const firstSegment = parsed.pathname
          .split('/')
          .map(s => s.trim())
          .filter(Boolean)[0];
        if (firstSegment) {
          return firstSegment.replace(/^@+/, '');
        }
        return '';
      }
    } catch {
      // Fallback to raw username cleaning below
    }
  }

  return trimmed.replace(/^@+/, '').replace(/\/+$/, '').trim();
}

export function isValidGithubUsername(rawUsername: string): boolean {
  const cleaned = extractGithubUsername(rawUsername);
  if (!cleaned) return true;
  return /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(cleaned);
}

export function buildGithubProfileUrl(rawUsername: string): string | undefined {
  const cleaned = extractGithubUsername(rawUsername);
  if (!cleaned) return undefined;
  return `https://github.com/${cleaned}`;
}

export function isValidPhoneNumber(rawPhone: string): boolean {
  const trimmed = rawPhone.trim();
  if (!trimmed) return true;
  return /^[+\d\s()-]{7,20}$/.test(trimmed);
}

export function isValidLinkedinProfileUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    return host === 'linkedin.com' || host.endsWith('.linkedin.com');
  } catch {
    return false;
  }
}

export function addProfileTag(
  existing: string[],
  rawInput: string,
  maxTags: number = MAX_PROFILE_TAGS
): string[] {
  const parts = rawInput
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);

  if (parts.length === 0) return existing;

  const next = [...existing];
  for (const part of parts) {
    if (next.length >= maxTags) break;
    const alreadyExists = next.some(tag => tag.toLowerCase() === part.toLowerCase());
    if (!alreadyExists) {
      next.push(part);
    }
  }
  return next;
}

export function removeProfileTag(existing: string[], indexToRemove: number): string[] {
  return existing.filter((_, idx) => idx !== indexToRemove);
}

export function resolveWhatsappValue(
  whatsappInput: string,
  phoneInput: string,
  sameAsPhone: boolean
): string {
  return sameAsPhone ? phoneInput.trim() : whatsappInput.trim();
}

import { isValidFullNameInput, sanitizeFullNameInput } from './userDisplayName';

export interface ProfileCompletionFormInput {
  fullName?: string;
  role: Role;
  phone: string;
  whatsappNumber: string;
  sameAsPhone: boolean;
  linkedinUrl: string;
  githubUsername: string;
  bio: string;
  skills: string[];
  interests: string[];
  areasOfExpertise: string[];
  emailVerified?: boolean;
  existingUser?: Partial<User>;
}

export function buildProfileDraftPayload(input: ProfileCompletionFormInput): Partial<User> {
  const cleanFullName = sanitizeFullNameInput(input.fullName);
  const cleanPhone = input.phone.trim();
  const cleanWhatsapp = resolveWhatsappValue(input.whatsappNumber, input.phone, input.sameAsPhone);
  const cleanLinkedin = input.linkedinUrl.trim();
  const cleanGithubUrl = buildGithubProfileUrl(input.githubUsername);
  const cleanBio = input.bio.trim();

  const payload: Partial<User> = {};

  if (cleanFullName && isValidFullNameInput(cleanFullName)) {
    payload.fullName = cleanFullName;
    payload.name = cleanFullName;
  }
  if (cleanPhone && isValidPhoneNumber(cleanPhone)) {
    payload.phone = cleanPhone;
  }
  if (cleanWhatsapp && isValidPhoneNumber(cleanWhatsapp)) {
    payload.whatsappNumber = cleanWhatsapp;
  }
  if (cleanLinkedin && isValidLinkedinProfileUrl(cleanLinkedin)) {
    payload.linkedinUrl = cleanLinkedin;
  }
  if (cleanGithubUrl && isValidGithubUsername(input.githubUsername)) {
    payload.githubUrl = cleanGithubUrl;
  }
  if (cleanBio && cleanBio.length <= MAX_BIO_LENGTH) {
    payload.bio = cleanBio;
  }

  if (input.role === 'student') {
    if (input.skills.length > 0) {
      payload.skills = input.skills.slice(0, MAX_PROFILE_TAGS);
    }
    if (input.interests.length > 0) {
      payload.interests = input.interests.slice(0, MAX_PROFILE_TAGS);
    }
  } else if (input.role === 'faculty') {
    if (input.areasOfExpertise.length > 0) {
      payload.areasOfExpertise = input.areasOfExpertise.slice(0, MAX_PROFILE_TAGS);
    }
    if (input.interests.length > 0) {
      payload.interests = input.interests.slice(0, MAX_PROFILE_TAGS);
    }
  }

  // Only persist onboarding checkpoint fields if there is valid draft data to save
  if (Object.keys(payload).length === 0) {
    return {};
  }

  const alreadyProfileCompleted = input.existingUser?.profileCompleted === true;
  if (!alreadyProfileCompleted) {
    payload.profileCompleted = false;
    payload.onboardingStep = 'profile_completion';
    if (input.role === 'faculty') {
      payload.currentOnboardingStep = 'PROFILE_COMPLETE';
    }
  }

  return payload;
}

export function buildProfileCompletionPayload(input: ProfileCompletionFormInput): Partial<User> {
  const cleanFullName = sanitizeFullNameInput(input.fullName);
  const cleanPhone = input.phone.trim();
  const cleanWhatsapp = resolveWhatsappValue(input.whatsappNumber, input.phone, input.sameAsPhone);
  const cleanLinkedin = input.linkedinUrl.trim();
  const cleanGithubUrl = buildGithubProfileUrl(input.githubUsername);
  const cleanBio = input.bio.trim();

  const payload: Partial<User> = {
    profileCompleted: true
  };

  if (cleanFullName && isValidFullNameInput(cleanFullName)) {
    payload.fullName = cleanFullName;
    payload.name = cleanFullName;
  }
  if (cleanPhone) {
    payload.phone = cleanPhone;
  }
  if (cleanWhatsapp) {
    payload.whatsappNumber = cleanWhatsapp;
  }
  if (cleanLinkedin) {
    payload.linkedinUrl = cleanLinkedin;
  }
  if (cleanGithubUrl) {
    payload.githubUrl = cleanGithubUrl;
  }
  if (cleanBio) {
    payload.bio = cleanBio;
  }

  if (input.emailVerified === true) {
    payload.emailVerified = true;
  }

  if (input.role === 'student') {
    if (input.skills.length > 0) {
      payload.skills = input.skills.slice(0, MAX_PROFILE_TAGS);
    }
    if (input.interests.length > 0) {
      payload.interests = input.interests.slice(0, MAX_PROFILE_TAGS);
    }
    payload.onboardingStep =
      input.existingUser?.onboardingCompleted || input.existingUser?.timetableCompleted
        ? 'completed'
        : 'timetable_setup';
  } else if (input.role === 'faculty') {
    if (input.areasOfExpertise.length > 0) {
      payload.areasOfExpertise = input.areasOfExpertise.slice(0, MAX_PROFILE_TAGS);
    }
    if (input.interests.length > 0) {
      payload.interests = input.interests.slice(0, MAX_PROFILE_TAGS);
    }

    const nextStep: FacultyOnboardingStep = input.existingUser?.onboardingCompleted
      ? 'DASHBOARD'
      : input.existingUser?.timetableCompleted
        ? 'AVAILABLE_DESKS'
        : 'TIMETABLE';

    payload.currentOnboardingStep = nextStep;
    payload.onboardingStep =
      nextStep === 'DASHBOARD'
        ? 'completed'
        : nextStep === 'AVAILABLE_DESKS'
          ? 'desk_discovery'
          : 'timetable_setup';
  }

  return payload;
}
