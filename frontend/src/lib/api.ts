export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api/v1';

export type PortalRole =
  | 'HQ_SUPER_ADMIN'
  | 'BRANCH_ADMIN'
  | 'TEACHER'
  | 'STAFF'
  | 'ACCOUNTANT'
  | 'PARENT'
  | 'STUDENT';

export interface DevSession {
  orgId: string;
  branchId: string;
  userId: string;
  role: PortalRole;
  fullName?: string;
  parentRelation?: 'FATHER' | 'MOTHER' | 'GUARDIAN';
  token?: string;
}

const DEFAULT_SESSION: DevSession = {
  orgId: '00000000-0000-0000-0000-000000000001',
  branchId: '00000000-0000-0000-0000-000000000002',
  userId: '00000000-0000-0000-0000-000000000003',
  role: 'BRANCH_ADMIN',
};

export function getSession(): DevSession {
  if (typeof window === 'undefined') return DEFAULT_SESSION;
  try {
    const raw = window.localStorage.getItem('xorbay_session');
    return raw ? { ...DEFAULT_SESSION, ...JSON.parse(raw) } : DEFAULT_SESSION;
  } catch {
    return DEFAULT_SESSION;
  }
}

export function setSession(patch: Partial<DevSession>) {
  if (typeof window === 'undefined') return;
  const next = { ...getSession(), ...patch };
  window.localStorage.setItem('xorbay_session', JSON.stringify(next));
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { roleOverride?: PortalRole } = {},
): Promise<T> {
  const session = getSession();
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');

  if (session.token) {
    headers.set('Authorization', `Bearer ${session.token}`);
  } else {
    headers.set('x-org-id', session.orgId);
    headers.set('x-branch-id', session.branchId);
    headers.set('x-user-id', session.userId);
    headers.set('x-role', options.roleOverride ?? session.role);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    if (res.status === 401 && session.token && typeof window !== 'undefined') {
      window.localStorage.removeItem('xorbay_session');
      if (!window.location.pathname.startsWith('/login')) {
        window.location.href = '/login';
      }
      throw new Error('Session expired. Please sign in again.');
    }
    const body = await res.json().catch(() => ({}));
    throw new Error(body?.error?.message || 'Something went wrong. Please try again.');
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}
