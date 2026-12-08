export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ||
  (typeof window !== 'undefined'
    ? `${window.location.protocol}//${window.location.hostname}:3000/api/v1`
    : 'http://localhost:3000/api/v1');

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
  refreshToken?: string;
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

let inFlightRefresh: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  if (inFlightRefresh) return inFlightRefresh;

  const session = getSession();
  if (!session.refreshToken) return null;

  inFlightRefresh = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: session.refreshToken }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { access_token?: string; refresh_token?: string };
      if (!data.access_token) return null;
      setSession({
        token: data.access_token,
        ...(data.refresh_token ? { refreshToken: data.refresh_token } : {}),
      });
      return data.access_token;
    } catch {
      return null;
    } finally {
      inFlightRefresh = null;
    }
  })();

  return inFlightRefresh;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { roleOverride?: PortalRole } = {},
): Promise<T> {
  const session = getSession();
  const buildHeaders = (tokenOverride?: string) => {
    const headers = new Headers(options.headers);
    if (options.body !== undefined) {
      headers.set('Content-Type', 'application/json');
    }
    const activeToken = tokenOverride ?? session.token;
    if (activeToken) {
      headers.set('Authorization', `Bearer ${activeToken}`);
    } else {
      headers.set('x-org-id', session.orgId);
      headers.set('x-branch-id', session.branchId);
      headers.set('x-user-id', session.userId);
      headers.set('x-role', options.roleOverride ?? session.role);
    }
    return headers;
  };

  let res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: buildHeaders(),
  });

  if (
    res.status === 401 &&
    session.token &&
    !path.startsWith('/auth/refresh') &&
    !path.startsWith('/auth/login') &&
    typeof window !== 'undefined'
  ) {
    const nextToken = await refreshAccessToken();
    if (nextToken) {
      res = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers: buildHeaders(nextToken),
      });
    }
  }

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

export async function uploadMediaFile(
  file: File,
  kind?: 'PHOTO' | 'VIDEO' | 'DOCUMENT',
  roleOverride?: PortalRole,
): Promise<{ media_id: string; signed_url: string }> {
  const inferredKind: 'PHOTO' | 'VIDEO' | 'DOCUMENT' =
    kind ??
    (file.type.startsWith('video/')
      ? 'VIDEO'
      : file.type === 'application/pdf'
        ? 'DOCUMENT'
        : 'PHOTO');

  const contentType =
    file.type ||
    (inferredKind === 'VIDEO'
      ? 'video/mp4'
      : inferredKind === 'DOCUMENT'
        ? 'application/pdf'
        : 'image/jpeg');

  const init = await apiFetch<{
    media_id: string;
    upload_url: string;
    expires_in_seconds: number;
  }>('/media/upload-url', {
    method: 'POST',
    roleOverride,
    body: JSON.stringify({
      filename: file.name,
      kind: inferredKind,
      content_type: contentType,
    }),
  });

  const putRes = await fetch(init.upload_url, {
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    body: file,
  });

  if (!putRes.ok) {
    throw new Error(`Media upload failed (${putRes.status}).`);
  }

  const completed = await apiFetch<{
    media_id: string;
    status: string;
    signed_url: string;
  }>(`/media/${init.media_id}/complete`, {
    method: 'POST',
    roleOverride,
    body: JSON.stringify({}),
  });

  return {
    media_id: completed.media_id,
    signed_url: completed.signed_url,
  };
}
