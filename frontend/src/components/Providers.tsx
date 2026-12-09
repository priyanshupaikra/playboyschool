'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { createContext, useContext, useEffect, useState } from 'react';

export type ThemeMode = 'light' | 'dark' | 'system';

interface ThemeContextValue {
  theme: ThemeMode;
  dark: boolean;
  setTheme: (mode: ThemeMode) => void;
  toggleDark: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'light',
  dark: false,
  setTheme: () => undefined,
  toggleDark: () => undefined,
});

export function useTheme() {
  return useContext(ThemeContext);
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            retry: 1,
          },
        },
      }),
  );

  const [theme, setThemeState] = useState<ThemeMode>('light');
  const [dark, setDark] = useState(false);

  const applyTheme = (mode: ThemeMode) => {
    const prefersDark =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    const isDark = mode === 'dark' || (mode === 'system' && prefersDark);
    setDark(isDark);
    document.documentElement.classList.toggle('dark', isDark);
  };

  useEffect(() => {
    const saved = window.localStorage.getItem('xorbay_theme') as ThemeMode | null;
    const initial: ThemeMode =
      saved === 'dark' || saved === 'light' || saved === 'system' ? saved : 'light';
    setThemeState(initial);
    applyTheme(initial);

    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      const current = (window.localStorage.getItem('xorbay_theme') as ThemeMode | null) ?? 'light';
      if (current === 'system') applyTheme('system');
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }
  }, []);

  const setTheme = (mode: ThemeMode) => {
    setThemeState(mode);
    window.localStorage.setItem('xorbay_theme', mode);
    applyTheme(mode);
  };

  const toggleDark = () => {
    setTheme(dark ? 'light' : 'dark');
  };

  return (
    <ThemeContext.Provider value={{ theme, dark, setTheme, toggleDark }}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </ThemeContext.Provider>
  );
}
