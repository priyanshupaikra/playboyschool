'use client';

import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { Icon } from '../../components/Icon';
import { useTheme } from '../../components/Providers';
import { apiFetch, PortalRole, setSession } from '../../lib/api';

function decodeJwtPayload(token: string): {
  sub?: string;
  org_id?: string;
  branch_id?: string;
  role?: PortalRole;
} {
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(base64));
  } catch {
    return {};
  }
}

export default function LoginPage() {
  const router = useRouter();
  const { dark, toggleDark } = useTheme();
  const [mode, setMode] = useState<'ADMIN' | 'TEACHER_STAFF' | 'PARENT'>('TEACHER_STAFF');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // OTP Login state
  const [otpOpen, setOtpOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpInfo, setOtpInfo] = useState<string | null>(null);

  const finishAuth = async (accessToken: string, refreshToken?: string) => {
    const claims = decodeJwtPayload(accessToken);
    const role = claims.role ?? 'PARENT';

    setSession({
      token: accessToken,
      ...(refreshToken ? { refreshToken } : {}),
      userId: claims.sub,
      orgId: claims.org_id,
      branchId: claims.branch_id,
      role,
    });

    try {
      const me = await apiFetch<{
        user?: { fullName?: string };
        parent_relation?: 'FATHER' | 'MOTHER' | 'GUARDIAN' | null;
      }>('/me');
      setSession({
        ...(me?.user?.fullName ? { fullName: me.user.fullName } : {}),
        ...(me?.parent_relation ? { parentRelation: me.parent_relation } : {}),
      });
    } catch {
      // Ignore if /me fails
    }

    if (role === 'HQ_SUPER_ADMIN') {
      router.push('/super-admin');
    } else if (role === 'BRANCH_ADMIN' || role === 'ACCOUNTANT') {
      router.push('/admin');
    } else if (role === 'TEACHER' || role === 'STAFF') {
      router.push('/teacher');
    } else {
      router.push('/family');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ access_token: string; refresh_token?: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password }),
      });
      await finishAuth(res.access_token, res.refresh_token);
    } catch {
      setError('Invalid email or password. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setOtpInfo(null);
    setLoading(true);
    try {
      await apiFetch<{ status: string }>('/auth/otp', {
        method: 'POST',
        body: JSON.stringify({ phone: phone.trim() }),
      });
      setOtpSent(true);
      setOtpInfo(`OTP sent to ${phone.trim()}.`);
    } catch (err) {
      setOtpSent(false);
      setError(err instanceof Error ? err.message : 'This phone number is not registered.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ access_token: string; refresh_token?: string }>('/auth/otp', {
        method: 'POST',
        body: JSON.stringify({ phone: phone.trim(), code: otpCode.trim() }),
      });
      await finishAuth(res.access_token, res.refresh_token);
    } catch {
      setError('Invalid or expired OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-gemini-bg p-4 text-gemini-text">
      <button
        type="button"
        onClick={toggleDark}
        className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-gemini-surface text-gemini-muted transition hover:bg-gemini-hover"
        aria-label="Toggle theme"
      >
        <Icon name={dark ? 'light_mode' : 'dark_mode'} size={20} />
      </button>

      {!otpOpen ? (
      <div className="w-full max-w-md rounded-4xl border border-gemini-border bg-gemini-surfaceAlt p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gemini-surface">
            <Icon name="graphic_eq" className="text-gemini-primary" size={22} />
          </span>
          <div>
            <h1 className="google-sans-flex text-xl font-medium">Xorbay Play</h1>
            <p className="text-xs text-gemini-muted">Sign in to your account</p>
          </div>
        </div>

        {/* 3-Option Toggle: Admin | Teacher / Staff | Parent */}
        <div className="mt-5 grid grid-cols-3 gap-1 rounded-full bg-gemini-surface p-1">
          <button
            type="button"
            onClick={() => {
              setMode('ADMIN');
              setOtpOpen(false);
              setError(null);
              setOtpInfo(null);
            }}
            className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-full px-2 text-xs font-medium transition ${
              mode === 'ADMIN'
                ? 'bg-gemini-pill text-gemini-pillText shadow-sm'
                : 'text-gemini-muted hover:text-gemini-text'
            }`}
          >
            <Icon name="admin_panel_settings" size={16} />
            <span>Admin</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('TEACHER_STAFF');
              setError(null);
            }}
            className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-full px-2 text-xs font-medium transition ${
              mode === 'TEACHER_STAFF'
                ? 'bg-gemini-pill text-gemini-pillText shadow-sm'
                : 'text-gemini-muted hover:text-gemini-text'
            }`}
          >
            <Icon name="school" size={16} />
            <span>Teacher / Staff</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('PARENT');
              setError(null);
            }}
            className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-full px-2 text-xs font-medium transition ${
              mode === 'PARENT'
                ? 'bg-gemini-pill text-gemini-pillText shadow-sm'
                : 'text-gemini-muted hover:text-gemini-text'
            }`}
          >
            <Icon name="family_restroom" size={16} />
            <span>Parent</span>
          </button>
        </div>

        {error && !otpOpen && (
          <div className="mt-4 rounded-2xl bg-red-50 px-4 py-2.5 text-xs text-allergy dark:bg-red-950/40">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="mt-4 space-y-3">
          <input
            type="email"
            required
            placeholder={
              mode === 'ADMIN'
                ? 'admin@xorbay.com'
                : mode === 'TEACHER_STAFF'
                  ? 'teacher@xorbay.com'
                  : 'parent@gmail.com'
            }
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-2xl border border-gemini-border bg-gemini-bg px-4 py-3 text-sm focus:border-gemini-primary focus:outline-none"
          />
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              required
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-2xl border border-gemini-border bg-gemini-bg py-3 pl-4 pr-11 text-sm focus:border-gemini-primary focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gemini-muted transition hover:text-gemini-text"
            >
              <Icon name={showPassword ? 'visibility_off' : 'visibility'} size={18} />
            </button>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="min-h-[48px] w-full rounded-full bg-gemini-pill text-sm font-medium text-gemini-pillText transition hover:opacity-90 disabled:opacity-60"
          >
            {loading && !otpOpen ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        {mode !== 'ADMIN' && (
          <>
            {/* Divider */}
            <div className="my-4 flex items-center gap-3">
              <div className="h-px flex-1 bg-gemini-border" />
              <span className="text-xs text-gemini-muted">or</span>
              <div className="h-px flex-1 bg-gemini-border" />
            </div>

            {/* Continue with OTP */}
            <div>
              <button
                type="button"
                onClick={() => {
                  setOtpOpen(true);
                  setError(null);
                  setOtpInfo(null);
                }}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-gemini-border bg-gemini-bg text-xs font-medium text-gemini-text transition hover:bg-gemini-hover"
              >
                <Icon name="sms" size={16} />
                <span>Continue with OTP</span>
              </button>
            </div>
          </>
        )}
      </div>
      ) : (
        /* Standalone Login with OTP Card (no overlap) */
        <div className="w-full max-w-md rounded-4xl border border-gemini-border bg-gemini-surfaceAlt p-6 sm:p-8">
          <div className="flex items-center justify-between border-b border-gemini-border pb-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gemini-surface text-gemini-primary">
                <Icon name="sms" size={20} />
              </div>
              <div>
                <h2 className="text-base font-bold text-gemini-text">Login with OTP</h2>
                <p className="text-xs text-gemini-muted">
                  {otpSent ? 'Enter the 6-digit code sent to your phone' : 'Enter your registered phone number'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setOtpOpen(false);
                setError(null);
              }}
              aria-label="Back to sign in"
              className="flex h-8 w-8 items-center justify-center rounded-full text-gemini-muted hover:bg-gemini-hover hover:text-gemini-text"
            >
              <Icon name="close" size={18} />
            </button>
          </div>

          {error && (
            <div className="mt-4 rounded-2xl bg-red-50 px-4 py-2.5 text-xs text-allergy dark:bg-red-950/40">
              {error}
            </div>
          )}

          {otpInfo && (
            <div className="mt-4 rounded-2xl bg-gemini-pill px-4 py-2.5 text-xs text-gemini-pillText">
              {otpInfo}
            </div>
          )}

          {!otpSent ? (
            <form onSubmit={handleSendOtp} className="mt-4 space-y-3">
              <input
                type="tel"
                required
                autoFocus
                placeholder="+91 89447XXXXX"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-bg px-4 py-3 font-mono text-sm focus:border-gemini-primary focus:outline-none"
              />
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setOtpOpen(false);
                    setError(null);
                  }}
                  className="min-h-[44px] flex-1 rounded-full border border-gemini-border bg-gemini-bg text-xs font-semibold text-gemini-text hover:bg-gemini-hover"
                >
                  Back to Sign in
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="min-h-[44px] flex-1 rounded-full bg-gemini-pill text-xs font-semibold text-gemini-pillText transition hover:opacity-90 disabled:opacity-60"
                >
                  {loading ? 'Sending...' : 'Send OTP'}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="mt-4 space-y-3">
              <input
                type="text"
                required
                autoFocus
                placeholder="Enter 6-digit OTP"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-bg px-4 py-3 text-center font-mono text-base tracking-widest focus:border-gemini-primary focus:outline-none"
              />
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setOtpSent(false);
                    setOtpCode('');
                    setOtpInfo(null);
                    setError(null);
                  }}
                  className="min-h-[44px] flex-1 rounded-full border border-gemini-border bg-gemini-bg text-xs font-semibold text-gemini-text hover:bg-gemini-hover"
                >
                  Change Phone
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="min-h-[44px] flex-1 rounded-full bg-gemini-pill text-xs font-semibold text-gemini-pillText transition hover:opacity-90 disabled:opacity-60"
                >
                  {loading ? 'Verifying...' : 'Verify & Sign in'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
