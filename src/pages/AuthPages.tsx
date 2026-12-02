import React, { useState } from 'react';
import { ArrowLeft, KeyRound, ShieldCheck, UserCheck } from 'lucide-react';
import { ApiError, apiRequest } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Link, useRouter } from '../lib/router';
import { Field, INPUT_CLS, LibraryLogoMark } from '../components/shared/Bits';

function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  const { libraryName } = useAuth();
  return (
    <div className="min-h-screen bg-cream flex flex-col justify-center px-4 py-12">
      <div className="max-w-md w-full mx-auto">
        <div className="mb-6 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <LibraryLogoMark name={libraryName} size="sm" />
            <span className="font-heading text-base font-semibold text-forest">{libraryName}</span>
          </Link>
          <Link
            to="/"
            className="text-xs font-medium text-muted-foreground hover:text-forest inline-flex items-center gap-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Website
          </Link>
        </div>

        <div className="rounded-2xl border border-border bg-white p-7 shadow-lift">
          <h1 className="font-heading text-2xl font-semibold text-forest">{title}</h1>
          <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { login, setupOwner, needsOwnerSetup } = useAuth();
  const { navigate } = useRouter();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('Library Owner');
  const [mfaRequired, setMfaRequired] = useState(false);
  const [mfaCode, setMfaCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await login({ email, password, mfaCode: mfaRequired ? mfaCode : undefined });
      if (res.mfaRequired) {
        setMfaRequired(true);
      } else if (res.user) {
        navigate(res.user.isStaff ? '/admin' : '/student');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  const handleClaimOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await setupOwner({ email, fullName, password });
      navigate('/admin');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to initialize owner account.');
    } finally {
      setLoading(false);
    }
  };

  if (needsOwnerSetup) {
    return (
      <AuthShell
        title="Claim Owner Account"
        subtitle="First-run setup: create the Library Owner credentials to unlock the Admin Panel. This form locks permanently once claimed."
      >
        <div className="mb-5 rounded-xl bg-accent/50 border border-sage/60 p-3.5 flex items-start gap-2.5 text-xs text-forest">
          <ShieldCheck className="w-4 h-4 text-moss shrink-0 mt-0.5" />
          <span>
            No Owner account is configured yet. Choose an email and password below to become the
            library Owner (or configure <code>ADMIN_OWNER_EMAIL</code> /{' '}
            <code>ADMIN_OWNER_PASSWORD</code> in environment secrets).
          </span>
        </div>

        <form onSubmit={handleClaimOwner} className="space-y-4">
          <Field label="Owner Name" htmlFor="owner-name" required>
            <input
              id="owner-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              className={INPUT_CLS}
            />
          </Field>
          <Field label="Owner Email" htmlFor="owner-email" required>
            <input
              id="owner-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="owner@libroflow.edu.in"
              required
              className={INPUT_CLS}
            />
          </Field>
          <Field label="Password" htmlFor="owner-password" required hint="Minimum 6 characters">
            <input
              id="owner-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              className={INPUT_CLS}
            />
          </Field>

          {error && (
            <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-10 rounded-lg bg-moss text-white text-sm font-semibold hover:bg-forest transition-colors disabled:opacity-60"
          >
            {loading ? 'Creating Owner Account...' : 'Create Owner Account & Enter Admin'}
          </button>
        </form>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Sign in to LibroFlow"
      subtitle="Access the Library Admin Panel or your Student Portal."
    >
      <form onSubmit={handleLogin} className="space-y-4">
        <Field label="Email Address" htmlFor="login-email" required>
          <input
            id="login-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            required
            className={INPUT_CLS}
          />
        </Field>
        <Field label="Password" htmlFor="login-password" required>
          <input
            id="login-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className={INPUT_CLS}
          />
        </Field>

        {mfaRequired && (
          <Field label="6-Digit MFA Code" htmlFor="login-mfa" required>
            <input
              id="login-mfa"
              type="text"
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value)}
              placeholder="123456"
              required
              className={INPUT_CLS}
            />
          </Field>
        )}

        {error && (
          <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full h-10 rounded-lg bg-moss text-white text-sm font-semibold hover:bg-forest transition-colors disabled:opacity-60"
        >
          {loading ? 'Signing in...' : 'Sign in'}
        </button>

        <div className="pt-4 border-t border-border flex flex-col gap-2 text-xs text-muted-foreground">
          <div className="flex items-center justify-between">
            <Link to="/register" className="text-forest font-medium hover:text-moss">
              Invited student? Activate account
            </Link>
            <Link to="/forgot-password" className="hover:text-forest">
              Forgot password?
            </Link>
          </div>
          <p className="pt-1">
            New to the library?{' '}
            <Link to="/apply" className="text-moss font-semibold hover:underline">
              Apply for Membership
            </Link>
          </p>
        </div>
      </form>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const { navigate } = useRouter();

  const [libraryId, setLibraryId] = useState('');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [lookupMsg, setLookupMsg] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleResolveLibraryId = async () => {
    setLookupMsg('');
    if (!libraryId.trim()) return;
    try {
      const res = await apiRequest<{ email: string | null; fullName?: string }>(
        '/api/public/resolve-library-id',
        { method: 'POST', body: { libraryId } }
      );
      if (res.email) {
        setEmail(res.email);
        if (res.fullName) setFullName(res.fullName);
        setLookupMsg(`Found invitation for ${res.email}`);
      } else {
        setLookupMsg('No student found for that Library ID.');
      }
    } catch {
      setLookupMsg('Unable to look up Library ID.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await register({ email, fullName, password });
      navigate(user.isStaff ? '/portal' : '/student');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Activation failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Activate Your Account"
      subtitle="Invited students and staff can activate portal access using their Library ID or invited email."
    >
      <div className="mb-5 rounded-xl bg-cream border border-border p-3.5 space-y-2">
        <label htmlFor="reg-libid" className="block text-xs font-semibold text-forest">
          Have a Library ID? Look up your invited email
        </label>
        <div className="flex gap-2">
          <input
            id="reg-libid"
            type="text"
            value={libraryId}
            onChange={(e) => setLibraryId(e.target.value)}
            placeholder="e.g. LIB-001"
            className={INPUT_CLS}
          />
          <button
            type="button"
            onClick={handleResolveLibraryId}
            className="h-10 px-3.5 rounded-lg border border-border bg-white text-xs font-medium text-forest hover:bg-muted whitespace-nowrap shrink-0"
          >
            Look up
          </button>
        </div>
        {lookupMsg && <p className="text-xs text-moss font-medium">{lookupMsg}</p>}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Invited Email" htmlFor="reg-email" required>
          <input
            id="reg-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className={INPUT_CLS}
          />
        </Field>
        <Field label="Full Name" htmlFor="reg-name" required>
          <input
            id="reg-name"
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
            className={INPUT_CLS}
          />
        </Field>
        <Field label="Create Password" htmlFor="reg-password" required hint="Minimum 6 characters">
          <input
            id="reg-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
            className={INPUT_CLS}
          />
        </Field>

        {error && (
          <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full h-10 rounded-lg bg-moss text-white text-sm font-semibold hover:bg-forest transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2"
        >
          <UserCheck className="w-4 h-4" />
          {loading ? 'Activating...' : 'Activate Account'}
        </button>

        <p className="text-xs text-muted-foreground text-center pt-2">
          Already activated?{' '}
          <Link to="/login" className="text-forest font-medium hover:underline">
            Sign in
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: { email },
      });
      setMessage(res.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Reset Password"
      subtitle="Enter your account email to request a password reset code."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Email Address" htmlFor="fp-email" required>
          <input
            id="fp-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className={INPUT_CLS}
          />
        </Field>
        {message && (
          <p className="text-xs text-forest bg-accent/50 border border-sage/60 rounded-lg p-3">
            {message}
          </p>
        )}
        <button
          type="submit"
          disabled={loading}
          className="w-full h-10 rounded-lg bg-moss text-white text-sm font-semibold hover:bg-forest transition-colors"
        >
          {loading ? 'Requesting...' : 'Send Reset Instructions'}
        </button>
        <div className="flex justify-between text-xs text-muted-foreground pt-2">
          <Link to="/login" className="hover:text-forest">
            Back to Sign in
          </Link>
          <Link to="/reset-password" className="text-forest font-medium hover:underline">
            Have a code? Reset now
          </Link>
        </div>
      </form>
    </AuthShell>
  );
}

export function ResetPasswordPage() {
  const { navigate } = useRouter();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/api/auth/reset-password', {
        method: 'POST',
        body: { email, code, newPassword },
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Reset failed.');
    }
  };

  return (
    <AuthShell title="Set New Password" subtitle="Enter your reset code and choose a new password.">
      {done ? (
        <div className="space-y-4">
          <p className="text-sm text-forest">Your password has been updated.</p>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="w-full h-10 rounded-lg bg-moss text-white text-sm font-semibold hover:bg-forest"
          >
            Continue to Sign in
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <Field label="Email" htmlFor="rp-email" required>
            <input
              id="rp-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className={INPUT_CLS}
            />
          </Field>
          <Field label="Reset Code" htmlFor="rp-code" required>
            <input
              id="rp-code"
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
              className={INPUT_CLS}
            />
          </Field>
          <Field label="New Password" htmlFor="rp-pass" required>
            <input
              id="rp-pass"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              minLength={6}
              className={INPUT_CLS}
            />
          </Field>
          {error && <p className="text-xs text-red-700">{error}</p>}
          <button
            type="submit"
            className="w-full h-10 rounded-lg bg-moss text-white text-sm font-semibold hover:bg-forest inline-flex items-center justify-center gap-2"
          >
            <KeyRound className="w-4 h-4" />
            Update Password
          </button>
        </form>
      )}
    </AuthShell>
  );
}
