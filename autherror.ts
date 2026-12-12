export type AuthErrorCode =
  | 'INVALID_CREDENTIALS'
  | 'EMAIL_NOT_CONFIRMED'
  | 'USER_ALREADY_REGISTERED'
  | 'INVALID_EMAIL'
  | 'WEAK_PASSWORD'
  | 'PASSWORD_MISMATCH'
  | 'NETWORK_ERROR'
  | 'CONFIG_ERROR'
  | 'EXPIRED_LINK'
  | 'RATE_LIMITED'
  | 'SAME_PASSWORD'
  | 'UNKNOWN_AUTH_ERROR';

export interface MappedAuthError {
  code: AuthErrorCode;
  message: string;
  needsEmailConfirmation?: boolean;
}

interface SupabaseLikeError {
  message?: string;
  code?: string;
  status?: number;
  name?: string;
}

const SENSITIVE_TOKEN_PATTERNS = [
  /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g,
  /sb_secret_[A-Za-z0-9_-]+/g,
  /sb_publishable_[A-Za-z0-9_-]+/g,
];

export function sanitizeErrorText(text: string): string {
  let clean = text;
  for (const pattern of SENSITIVE_TOKEN_PATTERNS) {
    clean = clean.replace(pattern, '[REDACTED]');
  }
  return clean;
}

export function mapSupabaseAuthError(error: unknown): MappedAuthError {
  if (!error) {
    return {
      code: 'UNKNOWN_AUTH_ERROR',
      message: 'An unexpected authentication error occurred. Please try again.',
    };
  }

  const errObj: SupabaseLikeError =
    typeof error === 'object' && error !== null
      ? (error as SupabaseLikeError)
      : { message: String(error) };

  const rawCode = (errObj.code || '').toLowerCase();
  const rawMessage = (errObj.message || '').toLowerCase();
  const rawName = (errObj.name || '').toLowerCase();
  const status = typeof errObj.status === 'number' ? errObj.status : undefined;

  // 1. Configuration / invalid API key / wrong project URL
  if (
    rawCode === 'config_error' ||
    rawMessage.includes('invalid api key') ||
    rawMessage.includes('no api key found') ||
    rawMessage.includes('supabase configuration') ||
    rawMessage.includes('invalid project url') ||
    status === 401
  ) {
    return {
      code: 'CONFIG_ERROR',
      message:
        'Authentication service configuration is currently unavailable. Please try again later.',
    };
  }

  // 2. Network / connectivity failure
  if (
    rawName === 'authretryablefetcherror' ||
    rawMessage.includes('failed to fetch') ||
    rawMessage.includes('networkerror') ||
    rawMessage.includes('network request failed') ||
    rawMessage.includes('load failed') ||
    rawMessage.includes('err_name_not_resolved') ||
    status === 0
  ) {
    return {
      code: 'NETWORK_ERROR',
      message:
        'Network or connection failure while reaching authentication services. Please check your internet connection and try again.',
    };
  }

  // 3. Email not confirmed
  if (
    rawCode === 'email_not_confirmed' ||
    rawMessage.includes('email not confirmed') ||
    rawMessage.includes('confirm your email')
  ) {
    return {
      code: 'EMAIL_NOT_CONFIRMED',
      message:
        'Your email address is not confirmed yet. Please open the verification link sent to your inbox or resend a confirmation email below.',
      needsEmailConfirmation: true,
    };
  }

  // 4. Duplicate registration / already registered
  if (
    rawCode === 'user_already_exists' ||
    rawCode === 'email_exists' ||
    rawMessage.includes('already registered') ||
    rawMessage.includes('already been registered') ||
    rawMessage.includes('user already exists')
  ) {
    return {
      code: 'USER_ALREADY_REGISTERED',
      message:
        'An account with this email address is already registered. Please sign in or use Forgot Password to reset your password.',
    };
  }

  // 5. Expired / invalid / already-used confirmation or recovery link
  if (
    rawCode === 'otp_expired' ||
    rawCode === 'flow_state_expired' ||
    rawCode === 'flow_state_not_found' ||
    rawCode === 'bad_code_verifier' ||
    rawMessage.includes('expired') ||
    rawMessage.includes('otp') ||
    rawMessage.includes('token has expired') ||
    rawMessage.includes('invalid flow state') ||
    rawMessage.includes('email link is invalid') ||
    rawMessage.includes('code verifier')
  ) {
    return {
      code: 'EXPIRED_LINK',
      message:
        'This verification or password reset link has expired, is invalid, or has already been used. Please request a new email.',
    };
  }

  // 6. Invalid email format
  if (
    rawCode === 'email_address_invalid' ||
    rawMessage.includes('invalid email') ||
    rawMessage.includes('unable to validate email address')
  ) {
    return {
      code: 'INVALID_EMAIL',
      message: 'Please enter a valid email address (for example, name@example.com).',
    };
  }

  // 7. Weak password
  if (
    rawCode === 'weak_password' ||
    rawMessage.includes('password should be at least') ||
    rawMessage.includes('weak password') ||
    rawMessage.includes('password is too short')
  ) {
    return {
      code: 'WEAK_PASSWORD',
      message:
        'Your password does not meet security requirements. Use at least 8 characters with a mix of letters and numbers.',
    };
  }

  // 8. Same password during password update
  if (
    rawCode === 'same_password' ||
    rawMessage.includes('new password should be different')
  ) {
    return {
      code: 'SAME_PASSWORD',
      message: 'Your new password must be different from your current password.',
    };
  }

  // 9. Rate limit
  if (
    rawCode === 'over_email_send_rate_limit' ||
    rawCode === 'over_request_rate_limit' ||
    status === 429 ||
    rawMessage.includes('rate limit') ||
    rawMessage.includes('too many requests') ||
    rawMessage.includes('security purposes')
  ) {
    return {
      code: 'RATE_LIMITED',
      message: 'Too many requests were sent recently. Please wait a moment before trying again.',
    };
  }

  // 10. Incorrect email or password
  if (
    rawCode === 'invalid_credentials' ||
    rawCode === 'invalid_grant' ||
    rawMessage.includes('invalid login credentials') ||
    rawMessage.includes('invalid credentials')
  ) {
    return {
      code: 'INVALID_CREDENTIALS',
      message:
        'Incorrect email or password. If you registered earlier with a different password or have not confirmed your email yet, use Forgot Password or Resend Confirmation Email below.',
    };
  }

  // 11. Other authentication errors (sanitized)
  const fallback = errObj.message
    ? sanitizeErrorText(errObj.message)
    : 'Authentication failed. Please try again.';

  return {
    code: 'UNKNOWN_AUTH_ERROR',
    message: fallback,
  };
}
