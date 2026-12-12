import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { mapSupabaseAuthError, type MappedAuthError } from '../lib/authErrors';
import {
  clearAuthParamsFromUrl,
  getAuthRedirectUrl,
  isValidEmailFormat,
  isValidEmailOtpType,
  normalizeEmail,
  parseAuthCallbackUrl,
  validateRegistrationPassword,
} from '../lib/authHelpers';
import { supabase, supabaseConfigStatus } from '../lib/supabaseClient';

export interface AuthActionResult {
  ok: boolean;
  message?: string;
  error?: MappedAuthError;
  requiresEmailConfirmation?: boolean;
  email?: string;
}

export interface AuthBanner {
  type: 'info' | 'success' | 'error';
  text: string;
  needsConfirmationEmail?: boolean;
}

interface AuthContextValue {
  initializing: boolean;
  session: Session | null;
  user: User | null;
  isRecoveryMode: boolean;
  pendingConfirmationEmail: string;
  banner: AuthBanner | null;
  configError: string | null;
  clearBanner: () => void;
  setPendingConfirmationEmail: (email: string) => void;
  signIn: (email: string, password: string) => Promise<AuthActionResult>;
  signUp: (
    email: string,
    password: string,
    confirmPassword: string
  ) => Promise<AuthActionResult>;
  resendConfirmation: (email: string) => Promise<AuthActionResult>;
  requestPasswordReset: (email: string) => Promise<AuthActionResult>;
  updatePassword: (
    newPassword: string,
    confirmPassword: string
  ) => Promise<AuthActionResult>;
  signOut: () => Promise<void>;
  exitRecoveryMode: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [initializing, setInitializing] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isRecoveryMode, setIsRecoveryMode] = useState(false);
  const [pendingConfirmationEmail, setPendingConfirmationEmail] = useState('');
  const [banner, setBanner] = useState<AuthBanner | null>(null);

  const configError = supabaseConfigStatus.isValid
    ? null
    : supabaseConfigStatus.errorMessage ||
      'Authentication service is currently unavailable.';

  const clearBanner = useCallback(() => {
    setBanner(null);
  }, []);

  const exitRecoveryMode = useCallback(() => {
    setIsRecoveryMode(false);
  }, []);

  useEffect(() => {
    let active = true;

    if (!supabase) {
      setInitializing(false);
      return;
    }

    const client = supabase;
    const callbackParams = parseAuthCallbackUrl();
    const isRecoveryCallback = callbackParams.type === 'recovery';
    const isEmailAuthCallback = Boolean(
      callbackParams.code ||
        callbackParams.hasHashTokens ||
        callbackParams.tokenHash
    );

    const { data: authListener } = client.auth.onAuthStateChange(
      (event, nextSession) => {
        if (!active) return;

        if (event === 'PASSWORD_RECOVERY') {
          setIsRecoveryMode(true);
          setSession(nextSession);
          setUser(nextSession?.user ?? null);
          setBanner({
            type: 'info',
            text: 'Create a new password for your UNSEEN account below.',
          });
          clearAuthParamsFromUrl();
          return;
        }

        if (event === 'SIGNED_IN') {
          setSession(nextSession);
          setUser(nextSession?.user ?? null);

          if (isRecoveryCallback) {
            setIsRecoveryMode(true);
            setBanner({
              type: 'info',
              text: 'Recovery link verified. Please enter your new password below.',
            });
            clearAuthParamsFromUrl();
          } else if (isEmailAuthCallback && nextSession?.user?.email_confirmed_at) {
            setBanner({
              type: 'success',
              text: 'Your email address has been confirmed and you are now signed in.',
            });
            clearAuthParamsFromUrl();
          }
          return;
        }

        if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
          setSession(nextSession);
          setUser(nextSession?.user ?? null);
          return;
        }

        if (event === 'SIGNED_OUT') {
          setSession(null);
          setUser(null);
          setIsRecoveryMode(false);
        }
      }
    );

    async function bootstrapSession() {
      try {
        // 1. Handle explicit URL error parameters (e.g. expired or already-used email links)
        if (callbackParams.error || callbackParams.errorCode) {
          const mapped = mapSupabaseAuthError({
            code: callbackParams.errorCode,
            message: callbackParams.errorDescription || callbackParams.error,
          });
          if (active) {
            setBanner({
              type: 'error',
              text: mapped.message,
              needsConfirmationEmail: mapped.code === 'EXPIRED_LINK',
            });
          }
          clearAuthParamsFromUrl();
        }

        // 2. Handle token_hash OTP links when using custom email templates
        if (callbackParams.tokenHash && isValidEmailOtpType(callbackParams.type)) {
          const { data: otpData, error: otpError } = await client.auth.verifyOtp({
            token_hash: callbackParams.tokenHash,
            type: callbackParams.type,
          });
          clearAuthParamsFromUrl();

          if (otpError) {
            const mapped = mapSupabaseAuthError(otpError);
            if (active) {
              setBanner({
                type: 'error',
                text: mapped.message,
                needsConfirmationEmail: mapped.code === 'EXPIRED_LINK',
              });
            }
          } else if (otpData.session && active) {
            setSession(otpData.session);
            setUser(otpData.user ?? otpData.session.user);
            if (callbackParams.type === 'recovery') {
              setIsRecoveryMode(true);
              setBanner({
                type: 'info',
                text: 'Recovery link verified. Please set a new password below.',
              });
            } else if (otpData.session.user?.email_confirmed_at) {
              setBanner({
                type: 'success',
                text: 'Email confirmed successfully. Welcome to UNSEEN.',
              });
            }
          }
        }

        // 3. Read current Supabase session (handles detectSessionInUrl PKCE/hash + page reload persistence)
        const { data: sessionData, error: sessionError } =
          await client.auth.getSession();

        if (!active) return;

        if (sessionError) {
          const mapped = mapSupabaseAuthError(sessionError);
          setBanner({
            type: 'error',
            text: mapped.message,
            needsConfirmationEmail: mapped.code === 'EXPIRED_LINK',
          });
          clearAuthParamsFromUrl();
        } else if (sessionData.session) {
          // If coming back from an email link, verify the user state directly with Supabase
          if (isEmailAuthCallback) {
            const { data: userData, error: userError } = await client.auth.getUser();
            if (!active) return;

            if (userError || !userData.user) {
              const mapped = mapSupabaseAuthError(
                userError || { code: 'otp_expired', message: 'Link verification failed.' }
              );
              setBanner({
                type: 'error',
                text: mapped.message,
                needsConfirmationEmail: true,
              });
              setSession(null);
              setUser(null);
            } else {
              setSession(sessionData.session);
              setUser(userData.user);
              if (isRecoveryCallback) {
                setIsRecoveryMode(true);
                setBanner({
                  type: 'info',
                  text: 'Recovery link verified. Please create your new password below.',
                });
              } else if (userData.user.email_confirmed_at) {
                setBanner({
                  type: 'success',
                  text: 'Your email has been verified and your account is active.',
                });
              }
            }
            clearAuthParamsFromUrl();
          } else {
            setSession(sessionData.session);
            setUser(sessionData.session.user);
          }
        } else {
          setSession(null);
          setUser(null);
        }
      } catch (err) {
        if (!active) return;
        const mapped = mapSupabaseAuthError(err);
        setBanner({ type: 'error', text: mapped.message });
      } finally {
        if (active) {
          setInitializing(false);
        }
      }
    }

    bootstrapSession();

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(
    async (rawEmail: string, password: string): Promise<AuthActionResult> => {
      if (!supabase) {
        return {
          ok: false,
          error: mapSupabaseAuthError({
            code: 'config_error',
            message: configError || 'Supabase configuration is missing.',
          }),
        };
      }

      const email = normalizeEmail(rawEmail);
      if (!isValidEmailFormat(email)) {
        return {
          ok: false,
          error: {
            code: 'INVALID_EMAIL',
            message: 'Please enter a valid email address.',
          },
        };
      }

      if (!password) {
        return {
          ok: false,
          error: {
            code: 'INVALID_CREDENTIALS',
            message: 'Please enter your password.',
          },
        };
      }

      try {
        // Password is passed verbatim without trimming or alteration
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) {
          const mapped = mapSupabaseAuthError(error);
          if (mapped.needsEmailConfirmation) {
            setPendingConfirmationEmail(email);
          }
          return { ok: false, error: mapped };
        }

        if (!data.session || !data.user) {
          return {
            ok: false,
            error: {
              code: 'EMAIL_NOT_CONFIRMED',
              message:
                'Sign in could not be completed. Please confirm your email address first.',
              needsEmailConfirmation: true,
            },
          };
        }

        setPendingConfirmationEmail('');
        setSession(data.session);
        setUser(data.user);
        setBanner(null);

        return { ok: true, email };
      } catch (err) {
        return { ok: false, error: mapSupabaseAuthError(err) };
      }
    },
    [configError]
  );

  const signUp = useCallback(
    async (
      rawEmail: string,
      password: string,
      confirmPassword: string
    ): Promise<AuthActionResult> => {
      if (!supabase) {
        return {
          ok: false,
          error: mapSupabaseAuthError({
            code: 'config_error',
            message: configError || 'Supabase configuration is missing.',
          }),
        };
      }

      const email = normalizeEmail(rawEmail);
      if (!isValidEmailFormat(email)) {
        return {
          ok: false,
          error: {
            code: 'INVALID_EMAIL',
            message: 'Please enter a valid email address.',
          },
        };
      }

      const pwCheck = validateRegistrationPassword(password, confirmPassword);
      if (!pwCheck.valid) {
        return {
          ok: false,
          error: {
            code: pwCheck.code || 'WEAK_PASSWORD',
            message: pwCheck.message || 'Password validation failed.',
          },
        };
      }

      try {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: getAuthRedirectUrl(),
          },
        });

        if (error) {
          return { ok: false, error: mapSupabaseAuthError(error) };
        }

        // Supabase returns empty identities array for duplicate confirmed email when obfuscation is enabled
        if (
          data.user &&
          Array.isArray(data.user.identities) &&
          data.user.identities.length === 0
        ) {
          return {
            ok: false,
            error: {
              code: 'USER_ALREADY_REGISTERED',
              message:
                'An account with this email address is already registered. Please sign in or use Forgot Password if needed.',
            },
          };
        }

        // Detect pre-existing unconfirmed account (created earlier, so signUp did not set a new password)
        const createdAtMs = data.user?.created_at
          ? Date.parse(data.user.created_at)
          : NaN;
        const isExistingUnconfirmed =
          Boolean(data.user) &&
          !data.session &&
          !Number.isNaN(createdAtMs) &&
          Date.now() - createdAtMs > 30_000;

        if (isExistingUnconfirmed) {
          setPendingConfirmationEmail(email);
          return {
            ok: false,
            error: {
              code: 'USER_ALREADY_REGISTERED',
              message:
                'An unconfirmed account with this email already exists from an earlier attempt. Check your inbox (or click Resend Confirmation Email below) to confirm it, or use Forgot Password if you need a new password.',
              needsEmailConfirmation: true,
            },
          };
        }

        // Email confirmation is required: session is null
        if (!data.session) {
          setPendingConfirmationEmail(email);
          return {
            ok: true,
            requiresEmailConfirmation: true,
            email,
            message:
              'Account created! A confirmation email has been sent. Please verify your email before signing in.',
          };
        }

        setSession(data.session);
        setUser(data.user);
        setPendingConfirmationEmail('');
        return {
          ok: true,
          requiresEmailConfirmation: false,
          email,
          message: 'Account created and signed in.',
        };
      } catch (err) {
        return { ok: false, error: mapSupabaseAuthError(err) };
      }
    },
    [configError]
  );

  const resendConfirmation = useCallback(
    async (rawEmail: string): Promise<AuthActionResult> => {
      if (!supabase) {
        return {
          ok: false,
          error: mapSupabaseAuthError({
            code: 'config_error',
            message: configError || 'Supabase configuration is missing.',
          }),
        };
      }

      const email = normalizeEmail(rawEmail);
      if (!isValidEmailFormat(email)) {
        return {
          ok: false,
          error: {
            code: 'INVALID_EMAIL',
            message: 'Please enter a valid email address to resend confirmation.',
          },
        };
      }

      try {
        const { error } = await supabase.auth.resend({
          type: 'signup',
          email,
          options: {
            emailRedirectTo: getAuthRedirectUrl(),
          },
        });

        if (error) {
          return { ok: false, error: mapSupabaseAuthError(error) };
        }

        setPendingConfirmationEmail(email);
        return {
          ok: true,
          email,
          message: `A new confirmation email has been sent to ${email}. Please check your inbox and spam folder.`,
        };
      } catch (err) {
        return { ok: false, error: mapSupabaseAuthError(err) };
      }
    },
    [configError]
  );

  const requestPasswordReset = useCallback(
    async (rawEmail: string): Promise<AuthActionResult> => {
      if (!supabase) {
        return {
          ok: false,
          error: mapSupabaseAuthError({
            code: 'config_error',
            message: configError || 'Supabase configuration is missing.',
          }),
        };
      }

      const email = normalizeEmail(rawEmail);
      if (!isValidEmailFormat(email)) {
        return {
          ok: false,
          error: {
            code: 'INVALID_EMAIL',
            message: 'Please enter a valid registered email address.',
          },
        };
      }

      try {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: getAuthRedirectUrl(),
        });

        if (error) {
          return { ok: false, error: mapSupabaseAuthError(error) };
        }

        return {
          ok: true,
          email,
          message: `Password recovery instructions have been sent to ${email}. Open the link in your email to set a new password.`,
        };
      } catch (err) {
        return { ok: false, error: mapSupabaseAuthError(err) };
      }
    },
    [configError]
  );

  const updatePassword = useCallback(
    async (
      newPassword: string,
      confirmPassword: string
    ): Promise<AuthActionResult> => {
      if (!supabase) {
        return {
          ok: false,
          error: mapSupabaseAuthError({
            code: 'config_error',
            message: configError || 'Supabase configuration is missing.',
          }),
        };
      }

      const pwCheck = validateRegistrationPassword(newPassword, confirmPassword);
      if (!pwCheck.valid) {
        return {
          ok: false,
          error: {
            code: pwCheck.code || 'WEAK_PASSWORD',
            message: pwCheck.message || 'Password validation failed.',
          },
        };
      }

      try {
        const { data, error } = await supabase.auth.updateUser({
          password: newPassword,
        });

        if (error) {
          return { ok: false, error: mapSupabaseAuthError(error) };
        }

        const { data: refreshed } = await supabase.auth.getSession();
        setSession(refreshed.session);
        setUser(data.user ?? refreshed.session?.user ?? null);
        setIsRecoveryMode(false);
        setBanner({
          type: 'success',
          text: 'Your password has been updated successfully.',
        });

        return {
          ok: true,
          message: 'Your password has been updated. You can now continue using UNSEEN.',
        };
      } catch (err) {
        return { ok: false, error: mapSupabaseAuthError(err) };
      }
    },
    [configError]
  );

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
    setIsRecoveryMode(false);
    setBanner({
      type: 'info',
      text: 'You have been signed out safely.',
    });
  }, []);

  return (
    <AuthContext.Provider
      value={{
        initializing,
        session,
        user,
        isRecoveryMode,
        pendingConfirmationEmail,
        banner,
        configError,
        clearBanner,
        setPendingConfirmationEmail,
        signIn,
        signUp,
        resendConfirmation,
        requestPasswordReset,
        updatePassword,
        signOut,
        exitRecoveryMode,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
