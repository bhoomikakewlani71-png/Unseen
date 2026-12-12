import type { EmailOtpType } from '@supabase/supabase-js';

export const MIN_PASSWORD_LENGTH = 8;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Normalizes email addresses consistently across registration, login, resend, and recovery.
 * Passwords must NEVER be trimmed or altered.
 */
export function normalizeEmail(rawEmail: string): string {
  return rawEmail.trim().toLowerCase();
}

export function isValidEmailFormat(rawEmail: string): boolean {
  const normalized = normalizeEmail(rawEmail);
  return EMAIL_PATTERN.test(normalized);
}

export function validateRegistrationPassword(
  password: string,
  confirmPassword: string
): { valid: boolean; message?: string; code?: 'WEAK_PASSWORD' | 'PASSWORD_MISMATCH' } {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return {
      valid: false,
      code: 'WEAK_PASSWORD',
      message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`,
    };
  }

  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return {
      valid: false,
      code: 'WEAK_PASSWORD',
      message: 'Password must include at least one letter and one number.',
    };
  }

  if (password !== confirmPassword) {
    return {
      valid: false,
      code: 'PASSWORD_MISMATCH',
      message: 'Password and confirm password do not match.',
    };
  }

  return { valid: true };
}

export interface AuthCallbackParams {
  error?: string;
  errorCode?: string;
  errorDescription?: string;
  type?: string;
  code?: string;
  tokenHash?: string;
  hasHashTokens: boolean;
}

export function parseAuthCallbackUrl(
  search: string = typeof window !== 'undefined' ? window.location.search : '',
  hash: string = typeof window !== 'undefined' ? window.location.hash : ''
): AuthCallbackParams {
  const queryParams = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
  const cleanHash = hash.startsWith('#') ? hash.slice(1) : hash;
  const hashParams = new URLSearchParams(cleanHash);

  const error = queryParams.get('error') || hashParams.get('error') || undefined;
  const errorCode =
    queryParams.get('error_code') || hashParams.get('error_code') || undefined;
  const errorDescription =
    queryParams.get('error_description') ||
    hashParams.get('error_description') ||
    undefined;

  const type = queryParams.get('type') || hashParams.get('type') || undefined;
  const code = queryParams.get('code') || undefined;
  const tokenHash = queryParams.get('token_hash') || undefined;
  const hasHashTokens = Boolean(
    hashParams.get('access_token') || hashParams.get('refresh_token')
  );

  return {
    error,
    errorCode,
    errorDescription,
    type,
    code,
    tokenHash,
    hasHashTokens,
  };
}

export function isValidEmailOtpType(value?: string): value is EmailOtpType {
  return (
    value === 'signup' ||
    value === 'recovery' ||
    value === 'invite' ||
    value === 'magiclink' ||
    value === 'email_change' ||
    value === 'email'
  );
}

export function clearAuthParamsFromUrl(): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  const authKeys = [
    'code',
    'token_hash',
    'type',
    'error',
    'error_code',
    'error_description',
  ];
  let changed = false;
  for (const key of authKeys) {
    if (url.searchParams.has(key)) {
      url.searchParams.delete(key);
      changed = true;
    }
  }
  if (
    url.hash &&
    (url.hash.includes('access_token=') ||
      url.hash.includes('refresh_token=') ||
      url.hash.includes('error=') ||
      url.hash.includes('error_code=') ||
      url.hash.includes('type='))
  ) {
    url.hash = '';
    changed = true;
  }
  if (changed) {
    window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
  }
}

export function getAuthRedirectUrl(): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}/`;
}
