import { useState, useEffect } from 'react';
import { calculatePasswordStrength } from './common/PasswordStrengthMeter';
import PasswordField, { confirmLabels } from './common/PasswordField';
import TextField from './auth/TextField';
import { goTo } from '../utils/navigate';
import CharCount from './common/CharCount';
import { LIMITS, EMAIL_RE } from '../data/limits';
import {
  Check,
  Loader2
} from 'lucide-react';
import AuthLayout from './auth/AuthLayout';
import Toast from './common/Toast';
import EmailCodeStep from './auth/EmailCodeStep';
import TwoFactorView from './auth/TwoFactorView';
import GoogleCallbackView from './auth/GoogleCallbackView';
import ForgotPasswordView from './auth/ForgotPasswordView';
import ForgotPasswordResetView from './auth/ForgotPasswordResetView';
import { login, register, verifyCode, sendVerificationCode, verifyResetCode, requestPasswordReset } from '../services/auth';

// /verify-email carries the address in the URL (ADD-06) so a hard refresh
// stays on the page instead of bouncing to /signup. The reset proof never does.
const emailFromUrl = () => new URLSearchParams(window.location.search).get('email') || '';

export default function AuthView({ onLoginSuccess, isAuthenticated = false }) {
  // Determine current path from window.location or fallback to /login
  const [currentPath, setCurrentPath] = useState(() => {
    const p = window.location.pathname;
    if (
      p === '/signup' ||
      p === '/login/2fa' ||
      p === '/verify-email' ||
      p === '/forgot-password' ||
      p === '/forgot-password/verify' ||
      p === '/forgot-password/reset' ||
      p === '/auth/callback'
    ) {
      return p;
    }
    return p === '/signin' ? '/signin' : '/login';
  });

  // Transient router state (not persisted across hard page refreshes)
  const [routeState, setRouteState] = useState(null);

  // Router navigation helper
  const navigate = (path, options = {}) => {
    const { state = null, replace = false } = options;
    setRouteState(state);
    setCurrentPath(path.split('?')[0]);

    if (replace) {
      window.history.replaceState({ ...(state || {}), app: true }, '', path);
    } else {
      window.history.pushState({ ...(state || {}), app: true }, '', path);
    }
  };

  // Sync state on browser back/forward navigation
  useEffect(() => {
    const handlePopState = (e) => {
      setCurrentPath(window.location.pathname);
      setRouteState(e.state || null);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleLegalClick = (e, path) => {
    e.preventDefault();
    goTo(path);
  };

  // Login Form State
  const [loginEmail, setLoginEmail] = useState(() => routeState?.email || '');
  const [loginPassword, setLoginPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [isLoginLoading, setIsLoginLoading] = useState(false);
  const [loginErrors, setLoginErrors] = useState({});

  // Automatically prefill email in Login form when provided via navigation state
  useEffect(() => {
    if ((currentPath === '/signin' || currentPath === '/login') && routeState?.email) {
      setLoginEmail(routeState.email);
    }
  }, [currentPath, routeState]);

  // One toast for every auth screen. Screens raise it via onToast, or hand it
  // over in navigation state when they navigate away on success (password reset).
  // `notice` is why Settings signed the person out (password changed, 2FA off).
  const [toast, setToast] = useState(() => window.history.state?.notice || null);
  useEffect(() => {
    // Once: a refresh does not bring it back.
    if (window.history.state?.notice) window.history.replaceState({ app: true }, '');
  }, []);
  useEffect(() => {
    if (routeState?.toast) setToast(routeState.toast);
  }, [routeState]);

  // Sign Up Form State
  const [signUpName, setSignUpName] = useState('');
  const [signUpEmail, setSignUpEmail] = useState('');
  const [signUpPassword, setSignUpPassword] = useState('');
  const [signUpConfirmPassword, setSignUpConfirmPassword] = useState('');
  const [isSignUpLoading, setIsSignUpLoading] = useState(false);
  // What the server refused: { name | email | password | form: text }
  const [signUpErrors, setSignUpErrors] = useState({});
  const clearSignUpError = (field) => {
    if (signUpErrors[field]) setSignUpErrors((prev) => ({ ...prev, [field]: undefined }));
  };
  const [hasAttemptedSignUp, setHasAttemptedSignUp] = useState(false);

  // Form Field Validation Logic
  // Errors show only after Create Account is pressed (AUTH-05), like login.
  // Typing or skipping a field never paints it red on its own.
  const isNameValid = signUpName.trim().length >= LIMITS.NAME_MIN;
  const nameHasError = hasAttemptedSignUp && !isNameValid;

  const isEmailValid = EMAIL_RE.test(signUpEmail.trim());
  const emailHasError = hasAttemptedSignUp && !isEmailValid;
  const showEmailSuccess = signUpEmail.length > 0 && isEmailValid;

  // Password Validation
  const { isValid: isPasswordValid } = calculatePasswordStrength(signUpPassword);
  const passwordHasError = hasAttemptedSignUp && !isPasswordValid;

  // Password Match Validation
  const doPasswordsMatch = signUpConfirmPassword.length > 0 && signUpConfirmPassword === signUpPassword;
  const confirmHasError = hasAttemptedSignUp && !doPasswordsMatch;

  // Total Form Validity
  const isSignUpValid = isNameValid && isEmailValid && isPasswordValid && doPasswordsMatch;

  // Validate every field before returning (AUTH-02): both errors show at once.
  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    if (isLoginLoading) return;
    const errors = {};
    if (!EMAIL_RE.test(loginEmail.trim())) errors.email = 'Enter a valid email address.';
    if (!loginPassword) errors.password = 'Enter your password.';
    setLoginErrors(errors);
    if (Object.keys(errors).length) return;

    setIsLoginLoading(true);
    try {
      const result = await login(loginEmail, loginPassword, rememberMe);
      // Password accepted, second factor pending: the session starts only
      // after the code (contract §3.2). The challenge rides in navigation
      // state — a refresh on /login/2fa goes back to sign-in.
      if (result.twoFactorRequired) {
        setIsLoginLoading(false);
        setLoginPassword('');
        navigate('/login/2fa', { state: { challengeId: result.challengeId, email: loginEmail.trim() } });
        return;
      }
      if (onLoginSuccess) onLoginSuccess(result.user);
    } catch (err) {
      setIsLoginLoading(false);
      setLoginErrors({ [err.field || 'form']: err.message });
    }
  };

  // Leaves the app for Google; the backend sends the browser back to
  // /auth/callback. Sign-in and sign-up share it (AUTH-06).
  const handleGoogle = () => {
    window.location.href = '/api/auth/oauth/google/authorize?intent=login';
  };

  const handleSignUpSubmit = async (e) => {
    e.preventDefault();
    setHasAttemptedSignUp(true);
    if (!isSignUpValid || isSignUpLoading) return;

    setIsSignUpLoading(true);
    setSignUpErrors({});
    try {
      await register({ name: signUpName, email: signUpEmail, password: signUpPassword });
    } catch (err) {
      setIsSignUpLoading(false);
      // Under the field the server names (a taken address); under the button
      // when it names none (too many tries, no connection).
      setSignUpErrors({ [err.field || 'form']: err.message });
      return;
    }
    setIsSignUpLoading(false);
    const email = signUpEmail.trim();
    navigate('/verify-email?email=' + encodeURIComponent(email), { state: { email } });
  };

  // Under both forms: the divider, Google and the legal line. The sign-up form is taller,
  // so its copy is a little tighter.
  const renderAlternatives = (googleTitle, compact = false) => (
    <>
      {/* Horizontal Line Split */}
      <div className="flex items-center gap-3 py-0.5 my-0.5 select-none">
        <div className="flex-1 h-[1px] bg-[var(--border)]" />
        <span className={`${compact ? 'text-[11px]' : 'text-xs'} text-[var(--text-muted)] font-medium px-1`}>
          Or continue with
        </span>
        <div className="flex-1 h-[1px] bg-[var(--border)]" />
      </div>

      {/* OAuth — Google only */}
      <div className={`pt-0.5 ${compact ? 'pb-0.5' : 'pb-1'}`}>
        <button
          type="button"
          onClick={handleGoogle}
          title={googleTitle}
          className={`w-full h-12 ${compact ? '' : 'sm:h-13'} rounded-2xl bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] border border-[var(--border)] hover:border-[var(--border-strong)] transition-all flex items-center justify-center gap-2.5 transform hover:-translate-y-0.5 active:scale-[0.99] text-[var(--text-primary)] cursor-pointer`}
        >
          <img src="/assets/icons/google.svg" alt="" aria-hidden="true" className="w-5 h-5" />
          <span className="text-sm font-semibold">Continue with Google</span>
        </button>
      </div>

      {/* Privacy Policy & Terms of Use Text */}
      <p className="text-[11px] text-[var(--text-muted)] text-center leading-relaxed pt-0.5">
        By continuing, you agree to our{' '}
        <a
          href="/terms"
          onClick={(e) => handleLegalClick(e, '/terms')}
          className="text-[var(--accent)] hover:underline font-medium"
        >
          Terms of Service
        </a>{' '}
        and{' '}
        <a
          href="/privacy"
          onClick={(e) => handleLegalClick(e, '/privacy')}
          className="text-[var(--accent)] hover:underline font-medium"
        >
          Privacy Policy
        </a>
        .
      </p>
    </>
  );

  // 1. Sign In Form JSX
  const renderSignInForm = () => (
    <form onSubmit={handleLoginSubmit} noValidate className="space-y-3.5 text-xs font-sans">
      {/* Email */}
      <TextField
        id="loginEmail"
        label="Email"
        type="email"
        autoComplete="email"
        maxLength={LIMITS.EMAIL_MAX}
        placeholder="you@example.com"
        value={loginEmail}
        error={loginErrors.email}
        onChange={(e) => {
          setLoginEmail(e.target.value);
          if (loginErrors.email) setLoginErrors((prev) => ({ ...prev, email: undefined }));
        }}
      />

      {/* Password — signing in, so no rules panel */}
      <div className="text-left">
        <PasswordField
          id="loginPassword"
          label="Password"
          size="auth"
          value={loginPassword}
          onChange={(val) => {
            setLoginPassword(val);
            if (loginErrors.password) setLoginErrors((prev) => ({ ...prev, password: undefined }));
          }}
          placeholder="Enter your password"
          autoComplete="current-password"
          hasError={Boolean(loginErrors.password)}
          error={loginErrors.password}
        />
      </div>

      {/* Remember Me & Forgot Password? */}
      <div className="flex items-center justify-between pt-0.5 text-xs font-sans">
        <label className="flex items-center gap-2 cursor-pointer select-none text-[var(--text-muted)] group">
          <input
            type="checkbox"
            name="rememberMe"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            className="sr-only peer"
          />
          <div className={`w-4 h-4 rounded-[4px] flex items-center justify-center transition-all peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--accent)] peer-focus-visible:ring-offset-1 ${
            rememberMe
              ? 'bg-[var(--btn-primary-bg)] border-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
              : 'bg-transparent border border-[var(--border)] group-hover:border-[var(--border-strong)]'
          }`}>
            {rememberMe && <Check size={11} className="stroke-[3]" />}
          </div>
          <span className="text-xs text-[var(--text-muted)] font-medium">Remember me</span>
        </label>

        <button
          type="button"
          onClick={() => navigate('/forgot-password')}
          className="text-xs font-bold text-[var(--accent)] hover:underline cursor-pointer"
        >
          Forgot Password?
        </button>
      </div>

      {/* Sign In Primary Button */}
      <button
        type="submit"
        disabled={isLoginLoading}
        className="w-full py-3 rounded-xl bg-[var(--btn-primary-bg)] hover:opacity-90 disabled:bg-[var(--btn-disabled-bg)] disabled:text-[var(--btn-disabled-text)] disabled:border-[var(--btn-disabled-bg)] disabled:cursor-not-allowed text-[var(--btn-primary-text)] border border-[var(--btn-primary-bg)] text-xs sm:text-sm font-semibold tracking-wide transition-all transform hover:-translate-y-0.5 mt-1 flex items-center justify-center gap-2 cursor-pointer shadow-sm"
      >
        {isLoginLoading ? (
          <>
            <Loader2 size={16} className="animate-spin" />
            <span>Signing in...</span>
          </>
        ) : (
          <span>Sign In</span>
        )}
      </button>
      {loginErrors.form && (
        <p role="alert" className="text-xs text-[var(--danger)] text-center font-medium animate-in fade-in">
          {loginErrors.form}
        </p>
      )}

      {renderAlternatives('Sign in with Google')}
    </form>
  );

  // 2. Sign Up Form JSX
  const renderSignUpForm = () => (
    <form onSubmit={handleSignUpSubmit} className="space-y-2.5 text-xs text-left font-sans">
      {/* Full Name */}
      <TextField
        id="signUpName"
        label={
          <>
            Full Name {nameHasError && <span className="text-[var(--danger)] ml-0.5 font-bold select-none">*</span>}
          </>
        }
        headerRight={
          nameHasError ? (
            <span className="text-[10px] text-[var(--danger)] font-medium animate-in fade-in">
              Name must be at least {LIMITS.NAME_MIN} characters
            </span>
          ) : (
            <CharCount value={signUpName} max={LIMITS.NAME_MAX} quiet />
          )
        }
        type="text"
        maxLength={LIMITS.NAME_MAX}
        placeholder="Your full name"
        value={signUpName}
        invalid={nameHasError}
        error={signUpErrors.name}
        onChange={(e) => {
          setSignUpName(e.target.value);
          clearSignUpError('name');
        }}
      />

      {/* Email Address */}
      <TextField
        id="signUpEmail"
        label={
          <>
            Email Address {emailHasError && <span className="text-[var(--danger)] ml-0.5 font-bold select-none">*</span>}
          </>
        }
        headerRight={
          emailHasError && (
            <span className="text-[10px] text-[var(--danger)] font-medium animate-in fade-in">
              Invalid email address
            </span>
          )
        }
        type="email"
        maxLength={LIMITS.EMAIL_MAX}
        placeholder="you@university.edu"
        value={signUpEmail}
        invalid={emailHasError}
        error={signUpErrors.email}
        success={showEmailSuccess && !signUpErrors.email}
        onChange={(e) => {
          setSignUpEmail(e.target.value);
          clearSignUpError('email');
        }}
      />

      {/* Password */}
      <PasswordField
        id="signUpPassword"
        size="auth"
        label={
          <>
            Password {passwordHasError && <span className="text-[var(--danger)] ml-0.5 font-bold select-none">*</span>}
          </>
        }
        headerRight={
          passwordHasError ? (
            <span className="text-[10px] text-[var(--danger)] font-medium animate-in fade-in">
              Password requirements not met
            </span>
          ) : null
        }
        value={signUpPassword}
        onChange={(val) => {
          setSignUpPassword(val);
          clearSignUpError('password');
        }}
        placeholder="At least 8 characters"
        autoComplete="new-password"
        hasError={passwordHasError || Boolean(signUpErrors.password)}
        error={signUpErrors.password}
        showStrength
        showRules
      />

      {/* Confirm Password */}
      <PasswordField
        id="signUpConfirmPassword"
        size="auth"
        {...confirmLabels(confirmHasError, doPasswordsMatch)}
        value={signUpConfirmPassword}
        onChange={setSignUpConfirmPassword}
        placeholder="Re-enter your password"
        autoComplete="new-password"
        hasError={confirmHasError}
        isMatch={doPasswordsMatch}
      />

      {/* Create Account Button */}
      <button
        type="submit"
        disabled={isSignUpLoading}
        className="w-full py-3 rounded-xl bg-[var(--btn-primary-bg)] hover:opacity-90 disabled:opacity-60 disabled:cursor-not-allowed text-[var(--btn-primary-text)] border border-[var(--btn-primary-bg)] text-xs sm:text-sm font-semibold tracking-wide transition-all transform hover:-translate-y-0.5 active:translate-y-0 mt-2 flex items-center justify-center gap-2 cursor-pointer shadow-sm"
      >
        {isSignUpLoading ? (
          <>
            <Loader2 size={15} className="animate-spin" />
            <span>Creating Account...</span>
          </>
        ) : (
          <span>Create Account</span>
        )}
      </button>
      {signUpErrors.form && (
        <p role="alert" className="text-xs text-[var(--danger)] text-center font-medium animate-in fade-in">
          {signUpErrors.form}
        </p>
      )}

      {renderAlternatives('Sign up with Google', true)}
    </form>
  );

  // 3. Configure the active screen props and children
  let heroHeadline = 'GET EVERYTHING YOU WANT';
  let title = 'Welcome Back';
  let subtitle = 'Enter your email and password to access your account';
  let onBack = null;
  let footer = (
    <p>
      Don't have an account?{' '}
      <button
        type="button"
        onClick={() => navigate('/signup')}
        className="font-bold text-[var(--accent)] hover:underline ml-1 cursor-pointer"
      >
        Sign Up
      </button>
    </p>
  );
  let content = renderSignInForm();

  if (currentPath === '/signup') {
    heroHeadline = 'JOIN THE NEXT GENERATION';
    title = 'Create an Account';
    subtitle = 'Join Halaqa and accelerate your collaborative workflow';
    onBack = null;
    footer = (
      <p>
        Already have an account?{' '}
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="font-bold text-[var(--accent)] hover:underline ml-1 cursor-pointer"
        >
          Sign In
        </button>
      </p>
    );
    content = renderSignUpForm();
  } else if (currentPath === '/login/2fa') {
    heroHeadline = 'GET EVERYTHING YOU WANT';
    title = 'Two-step verification';
    subtitle = 'Enter the 6-digit code from your authenticator app to finish signing in.';
    onBack = () => navigate('/login');
    footer = null;
    content = (
      <TwoFactorView
        key={currentPath}
        challengeId={routeState?.challengeId}
        onNavigate={navigate}
        onLoginSuccess={(user) => {
          if (onLoginSuccess) onLoginSuccess(user);
        }}
      />
    );
  } else if (currentPath === '/auth/callback') {
    // Back from Google (F-06): only a spinner while the address is read.
    heroHeadline = 'GET EVERYTHING YOU WANT';
    title = 'Signing you in';
    subtitle = 'One moment while Google hands you over.';
    onBack = null;
    footer = null;
    content = (
      <GoogleCallbackView
        key={currentPath}
        onNavigate={navigate}
        isAuthenticated={isAuthenticated}
        onLoginSuccess={(user) => {
          if (onLoginSuccess) onLoginSuccess(user);
        }}
      />
    );
  } else if (currentPath === '/verify-email') {
    const verifyEmail = routeState?.email || emailFromUrl();
    heroHeadline = 'JOIN THE NEXT GENERATION';
    title = 'Verify your email';
    subtitle = (
      <>
        We sent a 6-digit code to{' '}
        <strong className="font-semibold text-[var(--text-primary)] not-italic">
          {verifyEmail}
        </strong>
      </>
    );
    onBack = null;
    footer = null;
    content = (
      <EmailCodeStep
        key={currentPath}
        email={verifyEmail}
        verify={verifyCode}
        resend={sendVerificationCode}
        onVerified={({ user }) => onLoginSuccess?.(user)}
        backPath="/signup"
        onNavigate={navigate}
        onToast={setToast}
      >
        <div className="text-center font-sans text-xs pt-1">
          <span className="text-[var(--text-muted)]">Wrong email? </span>
          <button
            type="button"
            onClick={() => navigate('/signup')}
            className="text-[var(--accent)] font-medium hover:underline focus:outline-none focus:underline cursor-pointer"
          >
            Go back
          </button>
        </div>
      </EmailCodeStep>
    );
  } else if (currentPath === '/forgot-password') {
    heroHeadline = 'GET EVERYTHING YOU WANT';
    title = 'Forgot your password?';
    subtitle = "Enter your email and we'll send you a reset code.";
    onBack = () => navigate('/login');
    footer = (
      <p>
        Remembered it?{' '}
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="font-bold text-[var(--accent)] hover:underline ml-1 cursor-pointer"
        >
          Sign In
        </button>
      </p>
    );
    content = <ForgotPasswordView key={currentPath} onNavigate={navigate} />;
  } else if (currentPath === '/forgot-password/verify') {
    heroHeadline = 'GET EVERYTHING YOU WANT';
    title = 'Check your email';
    subtitle = (
      <>
        We sent a 6-digit code to{' '}
        <strong className="font-semibold text-[var(--text-primary)] not-italic">
          {routeState?.email}
        </strong>
      </>
    );
    onBack = () => navigate('/forgot-password');
    footer = null;
    content = (
      <EmailCodeStep
        key={currentPath}
        email={routeState?.email}
        verify={verifyResetCode}
        resend={requestPasswordReset}
        onVerified={({ resetToken }) =>
          navigate('/forgot-password/reset', { state: { resetToken, email: routeState?.email } })
        }
        backPath="/forgot-password"
        onNavigate={navigate}
        onToast={setToast}
      />
    );
  } else if (currentPath === '/forgot-password/reset') {
    heroHeadline = 'GET EVERYTHING YOU WANT';
    title = 'Set a new password';
    subtitle = "Choose a password you haven't used before.";
    onBack = () => navigate('/forgot-password');
    footer = null;
    content = (
      <ForgotPasswordResetView
        key={currentPath}
        resetToken={routeState?.resetToken}
        email={routeState?.email}
        onNavigate={navigate}
      />
    );
  }

  // Persistent single AuthLayout ensures video on the right NEVER reloads or flashes black
  return (
    <>
      <AuthLayout
        heroHeadline={heroHeadline}
        title={title}
        subtitle={subtitle}
        onBack={onBack}
        footer={footer}
      >
        {content}
        <Toast prominent duration={4000} message={toast} onClose={() => setToast(null)} />
      </AuthLayout>
    </>
  );
}
