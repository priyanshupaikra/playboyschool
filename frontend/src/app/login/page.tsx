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
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // OTP Login state
  const [otpOpen, setOtpOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpInfo, setOtpInfo] = useState<string | null>(null);

  const finishAuth = async (accessToken: string) => {
    const claims = decodeJwtPayload(accessToken);
    const role = claims.role ?? 'PARENT';

    setSession({
      token: accessToken,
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
      const res = await apiFetch<{ access_token: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password }),
      });
      await finishAuth(res.access_token);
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
      const res = await apiFetch<{ status: string; dev_otp?: string }>('/auth/otp', {
        method: 'POST',
        body: JSON.stringify({ phone: phone.trim() }),
      });
      setOtpSent(true);
      setOtpInfo(
        res.dev_otp
          ? `OTP sent to ${phone.trim()} (Dev code: ${res.dev_otp})`
          : `OTP sent to ${phone.trim()}.`,
      );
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
      const res = await apiFetch<{ access_token: string }>('/auth/otp', {
        method: 'POST',
        body: JSON.stringify({ phone: phone.trim(), code: otpCode.trim() }),
      });
      await finishAuth(res.access_token);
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
          <input
            type="password"
            required
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-2xl border border-gemini-border bg-gemini-bg px-4 py-3 text-sm focus:border-gemini-primary focus:outline-none"
          />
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
                  setOtpOpen((v) => !v);
                  setError(null);
                  setOtpInfo(null);
                }}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-gemini-border bg-gemini-bg text-xs font-medium text-gemini-text transition hover:bg-gemini-hover"
              >
                <Icon name="sms" size={16} />
                <span>Continue with OTP</span>
              </button>

              {otpOpen && (
                <div className="mt-4 rounded-3xl border border-gemini-border bg-gemini-bg p-4">
                  <div className="text-xs font-medium text-gemini-muted">Login with OTP</div>
                  {!otpSent ? (
                    <form onSubmit={handleSendOtp} className="mt-3 space-y-2.5">
                      <input
                        type="tel"
                        required
                        placeholder="Registered phone (e.g. +919876543210)"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 font-mono text-sm focus:border-gemini-primary focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={loading}
                        className="min-h-[44px] w-full rounded-full bg-gemini-surface text-xs font-medium hover:bg-gemini-hover disabled:opacity-60"
                      >
                        {loading ? 'Sending...' : 'Send OTP'}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleVerifyOtp} className="mt-3 space-y-2.5">
                      <input
                        type="text"
                        required
                        placeholder="Enter 6-digit OTP"
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-center font-mono text-base tracking-widest focus:border-gemini-primary focus:outline-none"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setOtpSent(false);
                            setOtpCode('');
                            setOtpInfo(null);
                          }}
                          className="min-h-[44px] flex-1 rounded-full bg-gemini-surface text-xs font-medium"
                        >
                          Change Phone
                        </button>
                        <button
                          type="submit"
                          disabled={loading}
                          className="min-h-[44px] flex-1 rounded-full bg-gemini-pill text-xs font-medium text-gemini-pillText disabled:opacity-60"
                        >
                          Verify & Sign in
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
