import Link from 'next/link';

const portals = [
  {
    href: '/admin',
    title: 'School & Admin Portal',
    roles: 'HQ_SUPER_ADMIN · BRANCH_ADMIN · ACCOUNTANT',
    desc: 'Admissions, live room ratios, tuition billing, autopay, staff & payroll.',
  },
  {
    href: '/teacher',
    title: 'Teacher & Staff App',
    roles: 'TEACHER · STAFF',
    desc: '1-tap check-in, <=3-tap batch activities, offline sync & allergy badges.',
  },
  {
    href: '/family',
    title: 'Parent & Student Portal',
    roles: 'PARENT · STUDENT',
    desc: 'Central story feed, daily activity, 3 chat channels, gallery & autopay.',
  },
  {
    href: '/kiosk',
    title: 'Check-In Kiosk',
    roles: 'SHARED TABLET',
    desc: 'Contactless QR/PIN check-in & check-out with authorized pickup verification.',
  },
];

export default function HomePage() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <h1 className="text-3xl font-bold text-slate-900">Xorbay Play School</h1>
      <p className="mt-2 text-slate-600">Select a role portal to continue:</p>
      <div className="mt-8 grid gap-6 sm:grid-cols-2">
        {portals.map((p) => (
          <Link
            key={p.href}
            href={p.href}
            className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-brand"
          >
            <div className="text-xs font-semibold uppercase tracking-wide text-brand">{p.roles}</div>
            <h2 className="mt-1 text-xl font-semibold text-slate-900">{p.title}</h2>
            <p className="mt-2 text-sm text-slate-600">{p.desc}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}
