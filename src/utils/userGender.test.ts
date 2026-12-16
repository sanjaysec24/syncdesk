import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatUserGenderLabel,
  getStudentWelcomeTheme,
  isValidUserGender,
  normalizeUserGender,
  shouldShowGenderSelectionModal
} from './userGender';

describe('userGender utilities', () => {
  it('normalizes valid male and female values and rejects missing/invalid values', () => {
    assert.equal(normalizeUserGender('male'), 'male');
    assert.equal(normalizeUserGender('  MALE '), 'male');
    assert.equal(normalizeUserGender('Female'), 'female');
    assert.equal(normalizeUserGender('  female\n'), 'female');
    assert.equal(normalizeUserGender(''), null);
    assert.equal(normalizeUserGender(undefined), null);
    assert.equal(normalizeUserGender(null), null);
    assert.equal(normalizeUserGender('other'), null);

    assert.equal(isValidUserGender('male'), true);
    assert.equal(isValidUserGender('female'), true);
    assert.equal(isValidUserGender(''), false);
    assert.equal(isValidUserGender(undefined), false);

    assert.equal(formatUserGenderLabel('male'), 'Male');
    assert.equal(formatUserGenderLabel('female'), 'Female');
    assert.equal(formatUserGenderLabel(undefined), 'Not specified');
  });

  it('shows mandatory gender selection modal only for authenticated student/faculty missing gender on app routes', () => {
    assert.equal(
      shouldShowGenderSelectionModal({
        isAuthenticated: true,
        loadingAuth: false,
        authProfileError: null,
        verifiedAdminTier: null,
        user: { id: 'u1', role: 'student' },
        pathname: '/student/dashboard'
      }),
      true
    );

    assert.equal(
      shouldShowGenderSelectionModal({
        isAuthenticated: true,
        loadingAuth: false,
        authProfileError: null,
        verifiedAdminTier: null,
        user: { id: 'u2', role: 'faculty', gender: undefined },
        pathname: '/faculty'
      }),
      true
    );

    // Existing user WITH gender must NOT see modal
    assert.equal(
      shouldShowGenderSelectionModal({
        isAuthenticated: true,
        loadingAuth: false,
        authProfileError: null,
        verifiedAdminTier: null,
        user: { id: 'u3', role: 'student', gender: 'female' },
        pathname: '/student/dashboard'
      }),
      false
    );

    // Admin users must NEVER see modal
    assert.equal(
      shouldShowGenderSelectionModal({
        isAuthenticated: true,
        loadingAuth: false,
        authProfileError: null,
        verifiedAdminTier: 'super_admin',
        user: { id: 'a1', role: 'admin' },
        pathname: '/admin/dashboard'
      }),
      false
    );

    assert.equal(
      shouldShowGenderSelectionModal({
        isAuthenticated: true,
        loadingAuth: false,
        authProfileError: null,
        verifiedAdminTier: null,
        user: { id: 'a2', role: 'admin' },
        pathname: '/admin/dashboard'
      }),
      false
    );

    // Public/auth/verification pages must NOT show modal
    assert.equal(
      shouldShowGenderSelectionModal({
        isAuthenticated: true,
        loadingAuth: false,
        authProfileError: null,
        verifiedAdminTier: null,
        user: { id: 'u4', role: 'student' },
        pathname: '/verify-email'
      }),
      false
    );

    // Loading or unauthenticated states must NOT show modal
    assert.equal(
      shouldShowGenderSelectionModal({
        isAuthenticated: true,
        loadingAuth: true,
        authProfileError: null,
        verifiedAdminTier: null,
        user: { id: 'u5', role: 'student' },
        pathname: '/student/dashboard'
      }),
      false
    );
  });

  it('resolves male, female, and neutral loading welcome hero themes without flashing male artwork prematurely', () => {
    const maleTheme = getStudentWelcomeTheme('male');
    assert.equal(maleTheme.gender, 'male');
    assert.equal(maleTheme.desktopImage, '/mm.webp');
    assert.equal(maleTheme.mobileImage, '/mm2.webp');
    assert.match(maleTheme.primaryButtonClasses, /#2563EB/);

    const femaleTheme = getStudentWelcomeTheme('female');
    assert.equal(femaleTheme.gender, 'female');
    assert.equal(femaleTheme.desktopImage, '/fm.webp');
    assert.equal(femaleTheme.mobileImage, '/fm2.webp');
    assert.match(femaleTheme.primaryButtonClasses, /#7C3AED/);
    assert.match(femaleTheme.primaryButtonClasses, /#6D28D9/);

    const missingTheme = getStudentWelcomeTheme(undefined);
    assert.equal(missingTheme.gender, null);
    assert.equal(missingTheme.desktopImage, null);
    assert.equal(missingTheme.mobileImage, null);

    const loadingFemaleTheme = getStudentWelcomeTheme('female', true);
    assert.equal(loadingFemaleTheme.gender, null);
    assert.equal(loadingFemaleTheme.desktopImage, null);
    assert.equal(loadingFemaleTheme.mobileImage, null);
  });
});
