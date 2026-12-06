'use client';

import React, { useEffect, useState } from 'react';
import { AllergyBadge } from '../../components/AllergyBadge';
import { Icon } from '../../components/Icon';
import { NotebookShell, StudioAction } from '../../components/NotebookShell';
import { apiFetch, getSession } from '../../lib/api';

type FamilyTab = 'feed' | 'billing' | 'chat' | 'safety' | 'learning';
type FamilyModal = null | 'absence' | 'pickup' | 'pay' | 'allergy' | 'link';

const DEMO_FEED = [
  {
    id: 'f1',
    time: '10:30 AM',
    title: 'Morning Fruit & Oats Bowl',
    detail: 'Finished 100% · Safe for allergies',
    icon: 'restaurant',
  },
  {
    id: 'f2',
    time: '11:45 AM',
    title: 'Block Tower (8 blocks)',
    detail: 'Shared by Ms. Anjali Verma',
    icon: 'stars',
  },
  {
    id: 'f3',
    time: '1:15 PM',
    title: 'Afternoon Nap · 1h 20m',
    detail: '1:15 PM to 2:35 PM',
    icon: 'bedtime',
  },
];

const DEMO_THREADS = [
  { id: 't1', kind: 'Teacher', title: 'Demo Room Teachers', last: 'Samarth loved painting today!' },
  { id: 't2', kind: 'Staff', title: 'Front Desk', last: 'Bus arrived on time.' },
  { id: 't3', kind: 'Admin', title: 'School Director', last: 'Winter carnival RSVP is open.' },
];

export default function FamilyPortalPage() {
  const [tab, setTab] = useState<FamilyTab>('feed');
  const [modal, setModal] = useState<FamilyModal>(null);
  const [search, setSearch] = useState('');
  const [autopay, setAutopay] = useState(true);
  const [allergens, setAllergens] = useState<string[]>(['Peanuts', 'Dairy']);
  const [pickups, setPickups] = useState([
    { id: 'pk-1', fullName: 'Bhoopender Yadav', relation: 'Father', isOneTime: false },
    { id: 'pk-2', fullName: 'Sonal Yadav', relation: 'Mother', isOneTime: false },
  ]);
  const [checkinPin, setCheckinPin] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [activeChannel, setActiveChannel] = useState<'Teacher' | 'Staff' | 'Admin'>('Teacher');
  const [chatMessages, setChatMessages] = useState<Array<{ id: string; sender: string; body: string }>>([
    { id: 'm1', sender: 'Ms. Anjali Verma', body: 'Good morning! Samarth settled in happily.' },
  ]);

  const [absenceForm, setAbsenceForm] = useState({ date: new Date().toISOString().slice(0, 10), reason: 'Family travel' });
  const [pickupForm, setPickupForm] = useState({ full_name: '', relation: '', is_one_time: false });
  const [newAllergen, setNewAllergen] = useState('');
  const [payProvider, setPayProvider] = useState<'razorpay' | 'stripe'>('razorpay');
  const [relationLabel, setRelationLabel] = useState<'Father' | 'Mother' | 'Guardian'>('Parent' as never);
  const [linkCode, setLinkCode] = useState('');
  const [linkRelation, setLinkRelation] = useState<'FATHER' | 'MOTHER' | 'GUARDIAN'>('FATHER');

  useEffect(() => {
    const rel = getSession().parentRelation;
    if (rel === 'FATHER') {
      setRelationLabel('Father');
      setLinkRelation('FATHER');
    } else if (rel === 'MOTHER') {
      setRelationLabel('Mother');
      setLinkRelation('MOTHER');
    } else {
      setRelationLabel('Guardian');
      setLinkRelation('GUARDIAN');
    }
  }, []);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const handleReportAbsence = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/family/absences', {
        method: 'POST',
        roleOverride: 'PARENT',
        body: JSON.stringify({
          student_id: '00000000-0000-0000-0000-000000000010',
          ...absenceForm,
        }),
      });
    } catch {
      // Demo fallback
    }
    setModal(null);
    notify(`Absence reported for ${absenceForm.date}.`);
  };

  const handleAddPickup = async (e: React.FormEvent) => {
    e.preventDefault();
    setPickups((prev) => [
      ...prev,
      {
        id: `pk-${Date.now()}`,
        fullName: pickupForm.full_name,
        relation: pickupForm.relation,
        isOneTime: pickupForm.is_one_time,
      },
    ]);
    setPickupForm({ full_name: '', relation: '', is_one_time: false });
    setModal(null);
    setTab('safety');
    notify('Pickup person added.');
  };

  const handleSaveAllergy = (e: React.FormEvent) => {
    e.preventDefault();
    if (newAllergen.trim() && !allergens.includes(newAllergen.trim())) {
      setAllergens((prev) => [...prev, newAllergen.trim()]);
    }
    setNewAllergen('');
    setModal(null);
    notify('Allergies updated.');
  };

  const handlePayInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    setModal(null);
    notify('Payment complete. Thank you!');
  };

  const handleLinkStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ status: string; student_name: string }>('/family/link-student', {
        method: 'POST',
        roleOverride: 'PARENT',
        body: JSON.stringify({ student_code: linkCode.trim(), relation: linkRelation }),
      });
      setModal(null);
      setLinkCode('');
      notify(
        res.status === 'ALREADY_APPROVED'
          ? `${res.student_name} is already linked.`
          : `Request sent to school admin to confirm ${res.student_name}.`,
      );
    } catch {
      notify('No student found with that Student ID.');
    }
  };

  const studioActions: StudioAction[] = [
    {
      id: 'qr',
      label: 'Check-In Code',
      icon: 'qr_code_2',
      onClick: () => {
        setCheckinPin('482910');
        setTab('safety');
        notify('Check-in PIN ready.');
      },
    },
    { id: 'absence', label: 'Report Absence', icon: 'event_busy', onClick: () => setModal('absence') },
    { id: 'link', label: 'Verify Student ID', icon: 'verified_user', onClick: () => setModal('link') },
    { id: 'pickup', label: 'Add Pickup', icon: 'person_add', onClick: () => setModal('pickup') },
    { id: 'pay', label: 'Pay Fees', icon: 'payments', onClick: () => setModal('pay') },
    { id: 'allergy', label: 'Allergies', icon: 'medical_information', iconColor: 'text-allergy', onClick: () => setModal('allergy') },
    { id: 'chat', label: 'Chat', icon: 'chat', onClick: () => setTab('chat') },
  ];

  const navItems: Array<{ id: FamilyTab; label: string; icon: string }> = [
    { id: 'feed', label: 'Daily Feed', icon: 'dynamic_feed' },
    { id: 'billing', label: 'Fees & Autopay', icon: 'account_balance_wallet' },
    { id: 'chat', label: 'Messages', icon: 'forum' },
    { id: 'safety', label: 'Allergies & Pickups', icon: 'shield_person' },
    { id: 'learning', label: 'Menu & Plan', icon: 'menu_book' },
  ];

  return (
    <NotebookShell
      portalName="Family Portal"
      roleBadge="Parent"
      searchPlaceholder="Search updates..."
      searchValue={search}
      onSearchChange={setSearch}
      leftTitle="My Children"
      leftCollapsedItems={[
        { id: 'link', label: 'Link Child by ID', icon: 'person_add', onClick: () => setModal('link') },
        ...navItems.map((item) => ({
          id: item.id,
          label: item.label,
          icon: item.icon,
          active: tab === item.id,
          onClick: () => setTab(item.id),
        })),
      ]}
      rightTitle="Quick Actions"
      sourceCountLabel="Samarth Yadav"
      promptPlaceholder="Send a message to teachers..."
      onPromptSubmit={(text) => {
        setChatMessages((prev) => [...prev, { id: String(Date.now()), sender: 'You', body: text }]);
        setTab('chat');
      }}
      studioActions={studioActions}
      rightBanner={
        <div className="rounded-2xl bg-amber-50 p-3.5 text-xs text-amber-950 dark:bg-amber-950/50 dark:text-amber-100">
          <div className="font-medium">Samarth Yadav · Checked In</div>
          <p className="mt-1 opacity-80">Demo Room since 08:42 AM</p>
        </div>
      }
      leftRail={
        <div className="space-y-4">
          <div className="rounded-2xl bg-gemini-elevated p-3.5">
            <div className="flex items-center justify-between">
              <span className="font-medium">Samarth Yadav</span>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                In Room
              </span>
            </div>
            <div className="mt-1 text-xs text-gemini-muted">Demo Room · {relationLabel}</div>
            <div className="mt-2">
              <AllergyBadge allergens={allergens} />
            </div>
            <button
              type="button"
              onClick={() => setModal('link')}
              className="mt-3 w-full rounded-full bg-gemini-surface py-2 text-xs font-medium hover:bg-gemini-hover"
            >
              + Link Child by ID
            </button>
          </div>

          <div className="space-y-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-2xl px-3.5 text-left text-sm transition ${
                  tab === item.id
                    ? 'bg-gemini-pill text-gemini-pillText font-medium'
                    : 'hover:bg-gemini-hover'
                }`}
              >
                <Icon name={item.icon} size={18} />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </div>
      }
    >
      {toast && (
        <div className="mb-4 flex items-center justify-between rounded-2xl bg-gemini-pill px-4 py-2.5 text-sm text-gemini-pillText">
          <span className="flex items-center gap-2">
            <Icon name="check_circle" size={18} filled />
            <span>{toast}</span>
          </span>
          <button type="button" onClick={() => setToast(null)}>
            <Icon name="close" size={16} />
          </button>
        </div>
      )}

      {tab === 'feed' && (
        <div className="space-y-4">
          <h1 className="google-sans-flex text-2xl font-normal">Today&apos;s Feed</h1>
          <div className="space-y-3">
            {DEMO_FEED.filter((f) => f.title.toLowerCase().includes(search.toLowerCase())).map((item) => (
              <div
                key={item.id}
                className="flex items-start gap-4 rounded-3xl border border-gemini-border bg-gemini-surfaceAlt p-4"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gemini-surface text-gemini-primary">
                  <Icon name={item.icon} size={22} />
                </span>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{item.title}</span>
                    <span className="font-mono text-xs text-gemini-muted">{item.time}</span>
                  </div>
                  <p className="mt-1 text-sm text-gemini-muted">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'billing' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="google-sans-flex text-2xl font-normal">Fees & Autopay</h1>
            <button
              type="button"
              onClick={() => setModal('pay')}
              className="rounded-full bg-gemini-pill px-4 py-2 text-xs font-medium text-gemini-pillText"
            >
              Pay Fees
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-3xl bg-gemini-surface p-5">
              <div className="text-xs text-gemini-muted">Balance Due</div>
              <div className="mt-2 font-mono text-2xl font-medium">₹0.00</div>
            </div>
            <div className="rounded-3xl bg-gemini-surface p-5">
              <div className="text-xs text-gemini-muted">Next Due Date</div>
              <div className="mt-2 font-mono text-2xl font-medium">2027-01-01</div>
            </div>
            <div className="rounded-3xl bg-gemini-surface p-5">
              <div className="text-xs text-gemini-muted">Autopay</div>
              <button
                type="button"
                onClick={() => setAutopay((v) => !v)}
                className="mt-2 rounded-full bg-gemini-pill px-4 py-1.5 text-xs font-medium text-gemini-pillText"
              >
                {autopay ? 'On' : 'Turn On'}
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'chat' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="google-sans-flex text-2xl font-normal">Messages</h1>
            <div className="flex gap-1.5 rounded-full bg-gemini-surface p-1">
              {(['Teacher', 'Staff', 'Admin'] as const).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setActiveChannel(ch)}
                  className={`rounded-full px-3.5 py-1 text-xs font-medium transition ${
                    activeChannel === ch
                      ? 'bg-gemini-pill text-gemini-pillText'
                      : 'text-gemini-muted hover:text-gemini-text'
                  }`}
                >
                  {ch}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            {DEMO_THREADS.filter((t) => t.kind === activeChannel).map((t) => (
              <div key={t.id} className="rounded-2xl bg-gemini-surface p-3.5 text-sm">
                <div className="font-medium">{t.title}</div>
                <div className="text-xs text-gemini-muted">{t.last}</div>
              </div>
            ))}
          </div>

          <div className="space-y-2 rounded-3xl border border-gemini-border bg-gemini-surfaceAlt p-4">
            {chatMessages.map((m) => (
              <div key={m.id} className="rounded-2xl bg-gemini-elevated p-3 text-sm">
                <div className="text-xs font-medium text-gemini-primary">{m.sender}</div>
                <div className="mt-0.5">{m.body}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'safety' && (
        <div className="space-y-4">
          <h1 className="google-sans-flex text-2xl font-normal">Allergies & Pickups</h1>

          {checkinPin && (
            <div className="rounded-3xl bg-gemini-pill p-5 text-gemini-pillText">
              <div className="text-xs font-medium">Check-In PIN (Valid 5 mins)</div>
              <div className="mt-1 font-mono text-3xl font-semibold tracking-widest">
                {checkinPin}
              </div>
            </div>
          )}

          <div className="rounded-3xl border border-gemini-border bg-gemini-surfaceAlt p-5">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-medium">Allergies</div>
                <div className="mt-1">
                  <AllergyBadge allergens={allergens} />
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModal('allergy')}
                className="min-h-[44px] rounded-full bg-gemini-surface px-4 text-xs font-medium hover:bg-gemini-hover"
              >
                Edit
              </button>
            </div>
          </div>

          <div className="rounded-3xl border border-gemini-border bg-gemini-surfaceAlt p-5">
            <div className="flex items-center justify-between">
              <div className="font-medium">Approved Pickups</div>
              <button
                type="button"
                onClick={() => setModal('pickup')}
                className="min-h-[44px] rounded-full bg-gemini-pill px-4 text-xs font-medium text-gemini-pillText"
              >
                + Add
              </button>
            </div>
            <div className="mt-3 space-y-2">
              {pickups.map((pk) => (
                <div key={pk.id} className="flex items-center justify-between rounded-2xl bg-gemini-elevated px-4 py-2.5 text-sm">
                  <div>
                    <span className="font-medium">{pk.fullName}</span>{' '}
                    <span className="text-xs text-gemini-muted">({pk.relation})</span>
                  </div>
                  {pk.isOneTime && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                      Today Only
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'learning' && (
        <div className="space-y-4">
          <h1 className="google-sans-flex text-2xl font-normal">Menu & Weekly Plan</h1>
          <div className="rounded-3xl border border-gemini-border bg-gemini-surfaceAlt p-5 text-sm">
            <div className="font-medium">This Week: Colours & Shapes</div>
            <p className="mt-1 text-gemini-muted">
              Peanut and dairy items are automatically flagged for Samarth.
            </p>
          </div>
        </div>
      )}

      {/* Modal: Report Absence */}
      {modal === 'absence' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={handleReportAbsence} className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-4xl bg-gemini-elevated p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium">Report Absence</h3>
              <button type="button" onClick={() => setModal(null)} className="flex h-9 w-9 items-center justify-center rounded-full bg-gemini-surface">
                <Icon name="close" size={18} />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <input
                type="date"
                required
                value={absenceForm.date}
                onChange={(e) => setAbsenceForm({ ...absenceForm, date: e.target.value })}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 font-mono text-sm focus:outline-none"
              />
              <input
                required
                placeholder="Reason"
                value={absenceForm.reason}
                onChange={(e) => setAbsenceForm({ ...absenceForm, reason: e.target.value })}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              />
            </div>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setModal(null)} className="min-h-[48px] flex-1 rounded-full bg-gemini-surface text-sm font-medium">
                Cancel
              </button>
              <button type="submit" className="min-h-[48px] flex-1 rounded-full bg-gemini-pill text-sm font-medium text-gemini-pillText">
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Add Pickup */}
      {modal === 'pickup' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={handleAddPickup} className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-4xl bg-gemini-elevated p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium">Add Pickup Person</h3>
              <button type="button" onClick={() => setModal(null)} className="flex h-9 w-9 items-center justify-center rounded-full bg-gemini-surface">
                <Icon name="close" size={18} />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <input
                required
                placeholder="Full Name"
                value={pickupForm.full_name}
                onChange={(e) => setPickupForm({ ...pickupForm, full_name: e.target.value })}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              />
              <input
                required
                placeholder="Relation (e.g. Grandmother)"
                value={pickupForm.relation}
                onChange={(e) => setPickupForm({ ...pickupForm, relation: e.target.value })}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              />
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={pickupForm.is_one_time}
                  onChange={(e) => setPickupForm({ ...pickupForm, is_one_time: e.target.checked })}
                />
                <span>For today only</span>
              </label>
            </div>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setModal(null)} className="min-h-[48px] flex-1 rounded-full bg-gemini-surface text-sm font-medium">
                Cancel
              </button>
              <button type="submit" className="min-h-[48px] flex-1 rounded-full bg-gemini-pill text-sm font-medium text-gemini-pillText">
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Allergies */}
      {modal === 'allergy' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={handleSaveAllergy} className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-4xl bg-gemini-elevated p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium">Add Allergy</h3>
              <button type="button" onClick={() => setModal(null)} className="flex h-9 w-9 items-center justify-center rounded-full bg-gemini-surface">
                <Icon name="close" size={18} />
              </button>
            </div>
            <p className="mt-1 text-xs text-gemini-muted">
              Teachers will see this immediately on classroom screens.
            </p>
            <div className="mt-4 space-y-3">
              <input
                required
                placeholder="Allergy (e.g. Soy, Shellfish)"
                value={newAllergen}
                onChange={(e) => setNewAllergen(e.target.value)}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              />
            </div>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setModal(null)} className="min-h-[48px] flex-1 rounded-full bg-gemini-surface text-sm font-medium">
                Cancel
              </button>
              <button type="submit" className="min-h-[48px] flex-1 rounded-full bg-allergy text-sm font-medium text-white">
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Verify Student ID */}
      {modal === 'link' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={handleLinkStudent} className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-4xl bg-gemini-elevated p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium">Verify Student ID</h3>
              <button type="button" onClick={() => setModal(null)} className="flex h-9 w-9 items-center justify-center rounded-full bg-gemini-surface">
                <Icon name="close" size={18} />
              </button>
            </div>
            <p className="mt-1 text-xs text-gemini-muted">
              Enter your child&apos;s Student ID. A confirmation request will be sent to the school admin.
            </p>
            <div className="mt-4 space-y-3">
              <input
                required
                placeholder="Student ID (e.g. STU1001)"
                value={linkCode}
                onChange={(e) => setLinkCode(e.target.value.toUpperCase())}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 font-mono text-sm focus:outline-none"
              />
              <div className="grid grid-cols-3 gap-1.5 rounded-full bg-gemini-surface p-1">
                {(['FATHER', 'MOTHER', 'GUARDIAN'] as const).map((rel) => (
                  <button
                    key={rel}
                    type="button"
                    onClick={() => setLinkRelation(rel)}
                    className={`min-h-[36px] rounded-full text-xs font-medium transition ${
                      linkRelation === rel ? 'bg-gemini-pill text-gemini-pillText' : 'text-gemini-muted'
                    }`}
                  >
                    {rel === 'FATHER' ? 'Father' : rel === 'MOTHER' ? 'Mother' : 'Guardian'}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setModal(null)} className="min-h-[48px] flex-1 rounded-full bg-gemini-surface text-sm font-medium">
                Cancel
              </button>
              <button type="submit" className="min-h-[48px] flex-1 rounded-full bg-gemini-pill text-sm font-medium text-gemini-pillText">
                Send Request
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Pay Fees */}
      {modal === 'pay' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={handlePayInvoice} className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-4xl bg-gemini-elevated p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium">Pay Fees</h3>
              <button type="button" onClick={() => setModal(null)} className="flex h-9 w-9 items-center justify-center rounded-full bg-gemini-surface">
                <Icon name="close" size={18} />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <select
                value={payProvider}
                onChange={(e) => setPayProvider(e.target.value as 'razorpay' | 'stripe')}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              >
                <option value="razorpay">UPI / Saved Card</option>
                <option value="stripe">International Card</option>
              </select>
            </div>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setModal(null)} className="min-h-[48px] flex-1 rounded-full bg-gemini-surface text-sm font-medium">
                Cancel
              </button>
              <button type="submit" className="min-h-[48px] flex-1 rounded-full bg-gemini-pill text-sm font-medium text-gemini-pillText">
                Pay ₹14,500.00
              </button>
            </div>
          </form>
        </div>
      )}
    </NotebookShell>
  );
}
