'use client';

import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { Icon } from '../../components/Icon';
import { apiFetch, PortalRole, setSession } from '../../lib/api';

type LoginPortalMode = 'SUPER_ADMIN' | 'ADMIN' | 'TEACHER_STAFF' | 'PARENT';

const MODE_OPTIONS: Array<{
  id: LoginPortalMode;
  label: string;
  icon: string;
  placeholderEmail: string;
}> = [
  { id: 'SUPER_ADMIN', label: 'Super Admin', icon: 'shield', placeholderEmail: 'superadmin@xorbay.local' },
  { id: 'ADMIN', label: 'Admin', icon: 'admin_panel_settings', placeholderEmail: 'admin@xorbay.local' },
  { id: 'TEACHER_STAFF', label: 'Teacher / Staff', icon: 'school', placeholderEmail: 'teacher@xorbay.local' },
  { id: 'PARENT', label: 'Parent', icon: 'family_restroom', placeholderEmail: 'parent1@xorbay.local' },
];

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
  const [mode, setMode] = useState<LoginPortalMode>('TEACHER_STAFF');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const activeOption = MODE_OPTIONS.find((o) => o.id === mode)!;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ access_token: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      const claims = decodeJwtPayload(res.access_token);
      const role = claims.role ?? 'PARENT';

      const isSuperAdminRole = role === 'HQ_SUPER_ADMIN';
      const isAdminRole = role === 'BRANCH_ADMIN' || role === 'ACCOUNTANT';
      const isStaffRole = role === 'TEACHER' || role === 'STAFF';
      const isParentRole = role === 'PARENT' || role === 'STUDENT';

      if (
        (mode === 'SUPER_ADMIN' && !isSuperAdminRole) ||
        (mode === 'ADMIN' && !isAdminRole) ||
        (mode === 'TEACHER_STAFF' && !isStaffRole) ||
        (mode === 'PARENT' && !isParentRole)
      ) {
        setError(`This account is not a ${activeOption.label} account. Please switch the toggle above.`);
        setLoading(false);
        return;
      }

      setSession({
        token: res.access_token,
        userId: claims.sub,
        orgId: claims.org_id,
        branchId: claims.branch_id,
        role,
      });

      try {
        const me = await apiFetch<{ user?: { fullName?: string } }>('/me');
        if (me?.user?.fullName) {
          setSession({ fullName: me.user.fullName });
        }
      } catch {
        // Keep default if /me fails
      }

      if (isSuperAdminRole) {
        router.push('/super-admin');
      } else if (isAdminRole) {
        router.push('/admin');
      } else if (isStaffRole) {
        router.push('/teacher');
      } else {
        router.push('/family');
      }
    } catch {
      setError('Invalid email or password. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gemini-bg p-4 text-gemini-text">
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

        {/* Segmented Role Toggle */}
        <div className="mt-5 grid grid-cols-2 gap-1 rounded-3xl bg-gemini-surface p-1 sm:grid-cols-4 sm:rounded-full">
          {MODE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setMode(opt.id);
                setError(null);
              }}
              className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-full px-2 text-xs font-medium transition ${
                mode === opt.id
                  ? 'bg-gemini-pill text-gemini-pillText shadow-sm'
                  : 'text-gemini-muted hover:text-gemini-text'
              }`}
            >
              <Icon name={opt.icon} size={16} />
              <span className="truncate">{opt.label}</span>
            </button>
          ))}
        </div>

        {error && (
          <div className="mt-4 rounded-2xl bg-red-50 px-4 py-2.5 text-xs text-allergy dark:bg-red-950/40">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="mt-4 space-y-3">
          <input
            type="email"
            required
            placeholder={activeOption.placeholderEmail}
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
            {loading ? 'Signing in...' : `Sign in as ${activeOption.label}`}
          </button>
        </form>
      </div>
    </div>
  );
}
