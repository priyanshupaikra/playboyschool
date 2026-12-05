export default function TeacherAppPage() {
  return (
    <main className="mx-auto max-w-4xl p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Teacher &amp; Staff App (/teacher)</h1>
        <span className="rounded-full bg-success/10 px-3 py-1 text-xs font-semibold text-success">
          Synced
        </span>
      </div>
      <p className="mt-2 text-sm text-slate-600">
        Roles: TEACHER, STAFF — Room roster, 1-tap check-in, &lt;10s batch activity logger, immutable #DC2626 allergy badges, offline outbox.
      </p>
    </main>
  );
}
