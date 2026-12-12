import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { normalizeEmail } from '../lib/authHelpers';
import { FloralCornerStem, FloralSprig } from './FloralMotif';

type AuthView = 'login' | 'register' | 'forgot' | 'recovery';

export function AuthGate() {
  const {
    isRecoveryMode,
    pendingConfirmationEmail,
    banner,
    configError,
    clearBanner,
    signIn,
    signUp,
    resendConfirmation,
    requestPasswordReset,
    updatePassword,
    signOut,
  } = useAuth();

  const [view, setView] = useState<AuthView>(isRecoveryMode ? 'recovery' : 'login');

  // Shared email field for continuity across tabs (password is never carried across forms)
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'error' | 'success' | 'info';
    text: string;
  } | null>(null);
  const [showResendBox, setShowResendBox] = useState(false);
  const [guideStep, setGuideStep] = useState(0);

  const onboardingSteps = [
    {
      num: '01.',
      title: 'Create or sign in to your account',
      detail:
        'New visitors should open the Create Account tab on the right to register with their email and a strong password. Returning members can sign in right away.',
      actionLabel: 'Open Create Account',
      targetView: 'register' as AuthView,
    },
    {
      num: '02.',
      title: 'Confirm your email link',
      detail:
        'After registering, open the verification link sent to your inbox so your account becomes active.',
      actionLabel: 'Open Sign In',
      targetView: 'login' as AuthView,
    },
    {
      num: '03.',
      title: 'Follow the guided workspace inside',
      detail:
        'Once signed in, your Home guide walks you straight to Explore Safety, Journey Planner, the live Dashboard, and Share Feedback.',
      actionLabel: 'Go to Sign In',
      targetView: 'login' as AuthView,
    },
  ];

  useEffect(() => {
    if (isRecoveryMode) {
      setView('recovery');
      setPassword('');
      setConfirmPassword('');
      setStatusMessage(null);
    }
  }, [isRecoveryMode]);

  useEffect(() => {
    if (pendingConfirmationEmail) {
      setEmail((prev) => prev || pendingConfirmationEmail);
      setShowResendBox(true);
    }
  }, [pendingConfirmationEmail]);

  useEffect(() => {
    if (banner?.needsConfirmationEmail) {
      setShowResendBox(true);
    }
  }, [banner]);

  function switchView(nextView: AuthView) {
    setView(nextView);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setStatusMessage(null);
    clearBanner();
  }

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatusMessage(null);
    clearBanner();
    setSubmitting(true);

    const result = await signIn(email, password);
    setSubmitting(false);

    if (!result.ok && result.error) {
      setStatusMessage({ type: 'error', text: result.error.message });
      if (result.error.needsEmailConfirmation) {
        setShowResendBox(true);
      }
    }
  }

  async function handleRegisterSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatusMessage(null);
    clearBanner();
    setSubmitting(true);

    const result = await signUp(email, password, confirmPassword);
    setSubmitting(false);

    if (!result.ok && result.error) {
      setStatusMessage({ type: 'error', text: result.error.message });
      if (result.error.needsEmailConfirmation) {
        setShowResendBox(true);
      }
      return;
    }

    if (result.requiresEmailConfirmation) {
      setPassword('');
      setConfirmPassword('');
      setShowResendBox(true);
      setStatusMessage({
        type: 'success',
        text:
          result.message ||
          'Account created! Please check your email and verify your account before signing in.',
      });
    }
  }

  async function handleForgotSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatusMessage(null);
    clearBanner();
    setSubmitting(true);

    const result = await requestPasswordReset(email);
    setSubmitting(false);

    if (!result.ok && result.error) {
      setStatusMessage({ type: 'error', text: result.error.message });
      return;
    }

    setStatusMessage({
      type: 'success',
      text:
        result.message ||
        'Password recovery email sent. Please open the link in your email.',
    });
  }

  async function handleUpdatePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatusMessage(null);
    clearBanner();
    setSubmitting(true);

    const result = await updatePassword(password, confirmPassword);
    setSubmitting(false);

    if (!result.ok && result.error) {
      setStatusMessage({ type: 'error', text: result.error.message });
      return;
    }

    setPassword('');
    setConfirmPassword('');
    setStatusMessage({
      type: 'success',
      text: result.message || 'Password updated successfully.',
    });
  }

  async function handleResendConfirmation() {
    const targetEmail = normalizeEmail(email || pendingConfirmationEmail);
    setStatusMessage(null);
    setResending(true);

    const result = await resendConfirmation(targetEmail);
    setResending(false);

    if (!result.ok && result.error) {
      setStatusMessage({ type: 'error', text: result.error.message });
      return;
    }

    setStatusMessage({
      type: 'success',
      text:
        result.message ||
        'A fresh confirmation email has been sent. Please check your inbox.',
    });
  }

  return (
    <div className="auth-shell">
      <header className="site-header auth-header">
        <span className="brand" aria-label="UNSEEN">
          UNSEEN<span>.</span>
        </span>
      </header>

      <main className="auth-main">
        <FloralCornerStem className="auth-floral-accent" />
        <div className="auth-layout">
          <div className="auth-intro">
            <FloralSprig className="intro-floral-sprig" />
            <p className="eyebrow">Welcome to UNSEEN</p>
            <h1>
              Your Journey.
              <br />
              Your Experience.
              <br />
              <em>Our Insight.</em>
            </h1>
            <p className="auth-lead">
              Start in three quick steps. Select any step below to see what to do
              first, or use the panel on the right to sign in or create your account.
            </p>

            <div className="auth-guide-box" aria-label="Getting started steps">
              <div className="auth-guide-steps" role="tablist" aria-label="Onboarding steps">
                {onboardingSteps.map((step, idx) => (
                  <button
                    key={step.num}
                    type="button"
                    role="tab"
                    aria-selected={guideStep === idx}
                    className={`auth-guide-step ${guideStep === idx ? 'active' : ''}`}
                    onClick={() => setGuideStep(idx)}
                  >
                    <span className="tabular-nums">{step.num}</span>
                    <span>{step.title}</span>
                  </button>
                ))}
              </div>

              <div className="auth-guide-detail">
                <p>{onboardingSteps[guideStep].detail}</p>
                {view !== 'recovery' && (
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => switchView(onboardingSteps[guideStep].targetView)}
                  >
                    {onboardingSteps[guideStep].actionLabel} →
                  </button>
                )}
              </div>
            </div>

            <div className="auth-trust-note">
              <ShieldCheck size={18} aria-hidden="true" />
              <span>
                Your account credentials are encrypted and managed securely, and kept
                completely separate from anonymous journey feedback.
              </span>
            </div>
          </div>

          <section className="auth-card" aria-label="Account authentication">
            {view !== 'recovery' && (
              <div className="auth-tabs" role="tablist" aria-label="Authentication options">
                <button
                  type="button"
                  role="tab"
                  aria-selected={view === 'login'}
                  className={`auth-tab ${view === 'login' ? 'active' : ''}`}
                  onClick={() => switchView('login')}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={view === 'register'}
                  className={`auth-tab ${view === 'register' ? 'active' : ''}`}
                  onClick={() => switchView('register')}
                >
                  Create Account
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={view === 'forgot'}
                  className={`auth-tab ${view === 'forgot' ? 'active' : ''}`}
                  onClick={() => switchView('forgot')}
                >
                  Forgot Password
                </button>
              </div>
            )}

            {configError && (
              <div className="auth-alert auth-alert-error" role="alert">
                {configError}
              </div>
            )}

            {banner && !configError && (
              <div className={`auth-alert auth-alert-${banner.type}`} role="status">
                {banner.text}
              </div>
            )}

            {statusMessage && (
              <div
                className={`auth-alert auth-alert-${statusMessage.type}`}
                role={statusMessage.type === 'error' ? 'alert' : 'status'}
                aria-live="polite"
              >
                {statusMessage.text}
              </div>
            )}

            {view === 'login' && (
              <form className="auth-form" onSubmit={handleLoginSubmit} noValidate>
                <div className="auth-form-header">
                  <h2>Welcome back</h2>
                  <p>Sign in with your registered email and password.</p>
                </div>

                <div className="field">
                  <label htmlFor="login-email">Email address</label>
                  <div className="input-with-icon">
                    <Mail size={16} aria-hidden="true" />
                    <input
                      id="login-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                    />
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="login-password">Password</label>
                  <div className="input-with-icon">
                    <Lock size={16} aria-hidden="true" />
                    <input
                      id="login-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                    />
                    <button
                      type="button"
                      className="icon-toggle"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((prev) => !prev)}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <button
                  className="button button-primary submit-button"
                  type="submit"
                  disabled={submitting || Boolean(configError)}
                >
                  {submitting ? 'Signing in...' : 'Sign In'}
                </button>
              </form>
            )}

            {view === 'register' && (
              <form className="auth-form" onSubmit={handleRegisterSubmit} noValidate>
                <div className="auth-form-header">
                  <h2>Create your account</h2>
                  <p>Register independently with your own email address.</p>
                </div>

                <div className="field">
                  <label htmlFor="register-email">Email address</label>
                  <div className="input-with-icon">
                    <Mail size={16} aria-hidden="true" />
                    <input
                      id="register-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                    />
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="register-password">Password</label>
                  <div className="input-with-icon">
                    <Lock size={16} aria-hidden="true" />
                    <input
                      id="register-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 8 characters with letters & numbers"
                    />
                    <button
                      type="button"
                      className="icon-toggle"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((prev) => !prev)}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="register-confirm-password">Confirm password</label>
                  <div className="input-with-icon">
                    <Lock size={16} aria-hidden="true" />
                    <input
                      id="register-confirm-password"
                      name="confirmPassword"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                    />
                    <button
                      type="button"
                      className="icon-toggle"
                      aria-label={
                        showConfirmPassword
                          ? 'Hide confirm password'
                          : 'Show confirm password'
                      }
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                    >
                      {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <button
                  className="button button-primary submit-button"
                  type="submit"
                  disabled={submitting || Boolean(configError)}
                >
                  {submitting ? 'Creating account...' : 'Create Account'}
                </button>
              </form>
            )}

            {view === 'forgot' && (
              <form className="auth-form" onSubmit={handleForgotSubmit} noValidate>
                <div className="auth-form-header">
                  <h2>Reset your password</h2>
                  <p>
                    Enter your registered email address and we will send you a password
                    recovery link.
                  </p>
                </div>

                <div className="field">
                  <label htmlFor="forgot-email">Registered email address</label>
                  <div className="input-with-icon">
                    <Mail size={16} aria-hidden="true" />
                    <input
                      id="forgot-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                    />
                  </div>
                </div>

                <button
                  className="button button-primary submit-button"
                  type="submit"
                  disabled={submitting || Boolean(configError)}
                >
                  {submitting ? 'Sending recovery link...' : 'Send Reset Link'}
                </button>

                <div className="auth-links-row">
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => switchView('login')}
                  >
                    Back to Sign In
                  </button>
                </div>
              </form>
            )}

            {view === 'recovery' && (
              <form
                className="auth-form"
                onSubmit={handleUpdatePasswordSubmit}
                noValidate
              >
                <div className="auth-form-header">
                  <h2>Set a new password</h2>
                  <p>
                    Choose a strong new password for your UNSEEN account. You will use
                    this password on your next sign in.
                  </p>
                </div>

                <div className="field">
                  <label htmlFor="new-password">New password</label>
                  <div className="input-with-icon">
                    <Lock size={16} aria-hidden="true" />
                    <input
                      id="new-password"
                      name="newPassword"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 8 characters with letters & numbers"
                    />
                    <button
                      type="button"
                      className="icon-toggle"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPassword((prev) => !prev)}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="confirm-new-password">Confirm new password</label>
                  <div className="input-with-icon">
                    <Lock size={16} aria-hidden="true" />
                    <input
                      id="confirm-new-password"
                      name="confirmNewPassword"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your new password"
                    />
                    <button
                      type="button"
                      className="icon-toggle"
                      aria-label={
                        showConfirmPassword
                          ? 'Hide confirm password'
                          : 'Show confirm password'
                      }
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                    >
                      {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <button
                  className="button button-primary submit-button"
                  type="submit"
                  disabled={submitting || Boolean(configError)}
                >
                  {submitting ? 'Updating password...' : 'Update Password'}
                </button>

                <div className="auth-links-row">
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => signOut()}
                  >
                    Cancel and return to Sign In
                  </button>
                </div>
              </form>
            )}

            {showResendBox && view !== 'recovery' && (
              <div className="resend-box">
                <div className="resend-copy">
                  <strong>Didn&apos;t receive your confirmation email?</strong>
                  <p>
                    Enter your email address above and send a fresh verification link.
                  </p>
                </div>
                <button
                  type="button"
                  className="button button-outline resend-button"
                  onClick={handleResendConfirmation}
                  disabled={resending || Boolean(configError)}
                >
                  <RefreshCw
                    size={15}
                    className={resending ? 'spin' : ''}
                    aria-hidden="true"
                  />
                  <span>
                    {resending ? 'Sending...' : 'Resend Confirmation Email'}
                  </span>
                </button>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
