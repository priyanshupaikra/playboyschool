'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { getSession } from '../lib/api';

export default function HomePage() {
  const router = useRouter();

  useEffect(() => {
    const session = getSession();
    if (!session.token) {
      router.replace('/login');
      return;
    }
    if (session.role === 'HQ_SUPER_ADMIN') {
      router.replace('/super-admin');
    } else if (session.role === 'BRANCH_ADMIN' || session.role === 'ACCOUNTANT') {
      router.replace('/admin');
    } else if (session.role === 'TEACHER' || session.role === 'STAFF') {
      router.replace('/teacher');
    } else {
      router.replace('/family');
    }
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-gemini-bg text-sm text-gemini-muted">
      Loading...
    </div>
  );
}
