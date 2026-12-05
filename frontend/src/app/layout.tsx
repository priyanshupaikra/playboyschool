import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Xorbay Play School',
  description: 'All-in-one Play School Management & Family Engagement Platform',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
