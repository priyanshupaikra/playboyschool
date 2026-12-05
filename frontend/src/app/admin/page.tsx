'use client';

import { useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
import { Icon } from '../../components/Icon';
import { NotebookShell, StudioAction } from '../../components/NotebookShell';
import { apiFetch } from '../../lib/api';

type AdminTab = 'overview' | 'admissions' | 'billing' | 'workforce' | 'incidents';
type AdminModal = null | 'inquiry' | 'charge' | 'announcement' | 'staff';

interface RatioRow {
  room_id: string;
  room_name: string;
  children: number;
  staff_qualified: number;
  ratio: number;
  max_ratio: number;
  breach: boolean;
}

const DEMO_RATIOS: RatioRow[] = [
  { room_id: 'r1', room_name: 'Demo Room (2-3y)', children: 8, staff_qualified: 2, ratio: 4, max_ratio: 6, breach: false },
  { room_id: 'r2', room_name: 'Toddler Sunbeams (1-2y)', children: 9, staff_qualified: 2, ratio: 4.5, max_ratio: 4, breach: true },
  { room_id: 'r3', room_name: 'Pre-K Explorers (3-4y)', children: 14, staff_qualified: 2, ratio: 7, max_ratio: 8, breach: false },
];

const INITIAL_INQUIRIES = [
  { id: 'inq-1', parentName: 'Aarav Mehta', studentName: 'Riya Mehta', stage: 'New Inquiry', siblingEnrolled: true },
  { id: 'inq-2', parentName: 'Neha Sharma', studentName: 'Kabir Sharma', stage: 'Tour Scheduled', siblingEnrolled: false },
  { id: 'inq-3', parentName: 'Vikram Rao', studentName: 'Ananya Rao', stage: 'Waitlisted', siblingEnrolled: true },
  { id: 'inq-4', parentName: 'Priya Nair', studentName: 'Dev Nair', stage: 'Offer Sent', siblingEnrolled: false },
];

const INITIAL_INVOICES = [
  { id: 'INV-101', student_id: 'Samarth Yadav', status: 'Paid', total_minor: 1450000, currency: 'INR', due_date: '2026-12-01' },
  { id: 'INV-102', student_id: 'Riya Mehta', status: 'Due', total_minor: 1450000, currency: 'INR', due_date: '2026-12-10' },
  { id: 'INV-103', student_id: 'Kabir Sharma', status: 'Overdue', total_minor: 1620000, currency: 'INR', due_date: '2026-11-28' },
];

const INITIAL_STAFF = [
  { id: 'st-1', fullName: 'Anjali Verma', role: 'Teacher', status: 'Clocked In', room: 'Demo Room', credentialAlert: 'Valid' },
  { id: 'st-2', fullName: 'Rohan Kapoor', role: 'Teacher', status: 'Clocked In', room: 'Toddler Sunbeams', credentialAlert: '15 days left' },
  { id: 'st-3', fullName: 'Meera Joshi', role: 'Staff', status: 'Off Shift', room: 'Pre-K Explorers', credentialAlert: '7 days left' },
];

function formatLabel(value: string) {
  return value
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function AdminPortalPage() {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState<AdminModal>(null);
  const [actionToast, setActionToast] = useState<string | null>(null);

  const [localInquiries, setLocalInquiries] = useState(INITIAL_INQUIRIES);
  const [localInvoices, setLocalInvoices] = useState(INITIAL_INVOICES);
  const [localStaff, setLocalStaff] = useState(INITIAL_STAFF);

  const [inqForm, setInqForm] = useState({ parent_name: '', parent_email: '', student_name: '', sibling_enrolled: false });
  const [chargeForm, setChargeForm] = useState({ student_label: 'Samarth Yadav', description: 'Monthly Tuition', amount_inr: '14500' });
  const [annForm, setAnnForm] = useState({ title: '', body: '', audience_scope: 'BRANCH' as 'BRANCH' | 'ROOM' });
  const [staffForm, setStaffForm] = useState({ full_name: '', email: '', role: 'TEACHER' as 'TEACHER' | 'STAFF' | 'BRANCH_ADMIN' | 'ACCOUNTANT', pin: '1234' });

  const ratiosQuery = useQuery({
    queryKey: ['admin-ratios'],
    queryFn: () => apiFetch<{ rooms: RatioRow[] }>('/admin/ratios', { roleOverride: 'BRANCH_ADMIN' }),
    retry: false,
  });

  const admissionsQuery = useQuery({
    queryKey: ['admissions-dashboard'],
    queryFn: () =>
      apiFetch<{ applicants: typeof INITIAL_INQUIRIES }>('/admissions/dashboard', {
        roleOverride: 'BRANCH_ADMIN',
      }),
    retry: false,
  });

  const invoicesQuery = useQuery({
    queryKey: ['billing-invoices'],
    queryFn: () =>
      apiFetch<{ items: typeof INITIAL_INVOICES }>('/billing/invoices', {
        roleOverride: 'BRANCH_ADMIN',
      }),
    retry: false,
  });

  const ratios = ratiosQuery.data?.rooms ?? DEMO_RATIOS;
  const inquiries = admissionsQuery.data?.applicants ?? localInquiries;
  const invoices = invoicesQuery.data?.items ?? localInvoices;

  const notify = (msg: string) => {
    setActionToast(msg);
    setTimeout(() => setActionToast(null), 3500);
  };

  const handleCreateInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/admissions/inquiries', {
        method: 'POST',
        roleOverride: 'BRANCH_ADMIN',
        body: JSON.stringify(inqForm),
      });
    } catch {
      // Demo fallback
    }
    setLocalInquiries((prev) => [
      {
        id: `inq-${Date.now()}`,
        parentName: inqForm.parent_name,
        studentName: inqForm.student_name,
        stage: 'New Inquiry',
        siblingEnrolled: inqForm.sibling_enrolled,
      },
      ...prev,
    ]);
    setInqForm({ parent_name: '', parent_email: '', student_name: '', sibling_enrolled: false });
    setModal(null);
    setTab('admissions');
    notify('Inquiry added.');
  };

  const handleCreateCharge = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountMinor = Math.round(Number(chargeForm.amount_inr) * 100) || 0;
    try {
      await apiFetch('/billing/charges', {
        method: 'POST',
        roleOverride: 'BRANCH_ADMIN',
        headers: { 'Idempotency-Key': `chg-${Date.now()}` },
        body: JSON.stringify({
          student_id: '00000000-0000-0000-0000-000000000010',
          payer_id: '00000000-0000-0000-0000-000000000011',
          description: chargeForm.description,
          amount_minor: amountMinor,
          currency: 'INR',
        }),
      });
    } catch {
      // Demo fallback
    }
    setLocalInvoices((prev) => [
      {
        id: `INV-${Math.floor(100 + Math.random() * 900)}`,
        student_id: chargeForm.student_label,
        status: 'Due',
        total_minor: amountMinor,
        currency: 'INR',
        due_date: new Date().toISOString().slice(0, 10),
      },
      ...prev,
    ]);
    setModal(null);
    setTab('billing');
    notify(`Charge of ₹${chargeForm.amount_inr} added.`);
  };

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/announcements', {
        method: 'POST',
        roleOverride: 'BRANCH_ADMIN',
        body: JSON.stringify(annForm),
      });
    } catch {
      // Demo fallback
    }
    setAnnForm({ title: '', body: '', audience_scope: 'BRANCH' });
    setModal(null);
    notify('Announcement sent to families.');
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/staff', {
        method: 'POST',
        roleOverride: 'BRANCH_ADMIN',
        body: JSON.stringify({
          full_name: staffForm.full_name,
          email: staffForm.email || undefined,
          role: staffForm.role,
          pin: staffForm.pin,
        }),
      });
    } catch {
      // Demo fallback
    }
    setLocalStaff((prev) => [
      {
        id: `st-${Date.now()}`,
        fullName: staffForm.full_name,
        role: formatLabel(staffForm.role),
        status: 'Off Shift',
        room: 'Unassigned',
        credentialAlert: 'Valid',
      },
      ...prev,
    ]);
    setStaffForm({ full_name: '', email: '', role: 'TEACHER', pin: '1234' });
    setModal(null);
    setTab('workforce');
    notify(`Added ${staffForm.full_name}.`);
  };

  const studioActions: StudioAction[] = [
    { id: 'ratio', label: 'Live Ratios', icon: 'monitoring', onClick: () => setTab('overview') },
    { id: 'admit', label: 'New Inquiry', icon: 'person_add', onClick: () => setModal('inquiry') },
    { id: 'charge', label: 'Add Charge', icon: 'receipt_long', onClick: () => setModal('charge') },
    { id: 'staff', label: 'Add Staff', icon: 'badge', onClick: () => setModal('staff') },
    { id: 'announce', label: 'Announcement', icon: 'campaign', onClick: () => setModal('announcement') },
    { id: 'autopay', label: 'Run Autopay', icon: 'autorenew', onClick: () => notify('Autopay scheduled for due invoices.') },
  ];

  const navItems: Array<{ id: AdminTab; label: string; icon: string; count?: number }> = [
    { id: 'overview', label: 'Live Ratios', icon: 'dashboard', count: ratios.length },
    { id: 'admissions', label: 'Admissions', icon: 'assignment_ind', count: inquiries.length },
    { id: 'billing', label: 'Billing', icon: 'payments', count: invoices.length },
    { id: 'workforce', label: 'Staff', icon: 'badge', count: localStaff.length },
    { id: 'incidents', label: 'Safety', icon: 'health_and_safety' },
  ];

  return (
    <NotebookShell
      portalName="Admin Portal"
      roleBadge="Admin"
      searchPlaceholder="Search rooms, students, or invoices..."
      searchValue={search}
      onSearchChange={setSearch}
      leftTitle="Menu"
      rightTitle="Quick Actions"
      sourceCountLabel={`${ratios.length} rooms`}
      promptPlaceholder="Type a quick note or search..."
      onPromptSubmit={(q) => notify(`Done: "${q}"`)}
      studioActions={studioActions}
      rightBanner={
        <div className="rounded-2xl bg-blue-50 p-3.5 text-xs text-blue-950 dark:bg-blue-950/50 dark:text-blue-100">
          <div className="font-medium">Main Campus</div>
          <p className="mt-1 opacity-80">All classrooms and records are up to date.</p>
        </div>
      }
      leftRail={
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setModal('inquiry')}
            className="mb-3 flex w-full items-center justify-center gap-2 rounded-full border border-gemini-border bg-gemini-elevated px-4 py-2.5 text-sm font-medium transition hover:bg-gemini-hover"
          >
            <Icon name="add" size={18} />
            <span>New Inquiry</span>
          </button>

          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-left text-sm transition ${
                tab === item.id
                  ? 'bg-gemini-pill text-gemini-pillText font-medium'
                  : 'text-gemini-text hover:bg-gemini-hover'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon name={item.icon} size={18} />
                <span>{item.label}</span>
              </span>
              {item.count !== undefined && (
                <span className="font-mono text-xs opacity-75">{item.count}</span>
              )}
            </button>
          ))}
        </div>
      }
    >
      {actionToast && (
        <div className="mb-4 flex items-center justify-between rounded-2xl bg-gemini-pill px-4 py-2.5 text-sm text-gemini-pillText">
          <span className="flex items-center gap-2">
            <Icon name="check_circle" size={18} filled />
            <span>{actionToast}</span>
          </span>
          <button type="button" onClick={() => setActionToast(null)}>
            <Icon name="close" size={16} />
          </button>
        </div>
      )}

      {tab === 'overview' && (
        <div className="space-y-6">
          <div>
            <h1 className="google-sans-flex text-2xl font-normal">Live Center Pulse</h1>
            <p className="mt-1 text-sm text-gemini-muted">
              Children and staff currently in each room.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-3xl bg-gemini-surface p-5">
              <div className="text-xs text-gemini-muted">Children Present</div>
              <div className="mt-2 font-mono text-3xl font-medium">
                {ratios.reduce((s, r) => s + r.children, 0)}
              </div>
            </div>
            <div className="rounded-3xl bg-gemini-surface p-5">
              <div className="text-xs text-gemini-muted">Staff On Duty</div>
              <div className="mt-2 font-mono text-3xl font-medium">
                {ratios.reduce((s, r) => s + r.staff_qualified, 0)}
              </div>
            </div>
            <div className="rounded-3xl bg-gemini-surface p-5">
              <div className="text-xs text-gemini-muted">Needs Attention</div>
              <div className="mt-2 font-mono text-3xl font-medium text-allergy">
                {ratios.filter((r) => r.breach).length}
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-medium text-gemini-muted">Rooms</h2>
            {ratios
              .filter((r) => r.room_name.toLowerCase().includes(search.toLowerCase()))
              .map((room) => (
                <div
                  key={room.room_id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-gemini-border bg-gemini-surfaceAlt p-4"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gemini-surface text-gemini-primary">
                      <Icon name="meeting_room" size={20} />
                    </span>
                    <div>
                      <div className="font-medium">{room.room_name}</div>
                      <div className="text-xs text-gemini-muted">
                        {room.children} children · {room.staff_qualified} staff
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sm">
                      {room.ratio}:1 <span className="text-gemini-muted">/ {room.max_ratio}:1</span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium ${
                        room.breach
                          ? 'bg-allergy text-white'
                          : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                      }`}
                    >
                      <Icon name={room.breach ? 'warning' : 'check_circle'} size={14} filled />
                      <span>{room.breach ? 'Over Limit' : 'Okay'}</span>
                    </span>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {tab === 'admissions' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="google-sans-flex text-2xl font-normal">Admissions</h1>
            <button
              type="button"
              onClick={() => setModal('inquiry')}
              className="inline-flex items-center gap-1.5 rounded-full bg-gemini-pill px-4 py-2 text-sm font-medium text-gemini-pillText"
            >
              <Icon name="add" size={18} />
              <span>Add Inquiry</span>
            </button>
          </div>
          <div className="space-y-2.5">
            {inquiries.map((inq) => (
              <div
                key={inq.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-gemini-border bg-gemini-surfaceAlt p-4"
              >
                <div>
                  <div className="flex items-center gap-2 font-medium">
                    <span>{inq.studentName}</span>
                    {inq.siblingEnrolled && (
                      <span className="rounded-full bg-gemini-pill px-2.5 py-0.5 text-[11px] text-gemini-pillText">
                        Sibling Priority
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-gemini-muted">Parent: {inq.parentName}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-gemini-surface px-3 py-1 text-xs">
                    {formatLabel(inq.stage)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setLocalInquiries((prev) =>
                        prev.map((x) => (x.id === inq.id ? { ...x, stage: 'Enrolled' } : x)),
                      );
                      notify(`${inq.studentName} is now enrolled.`);
                    }}
                    className="rounded-full bg-gemini-primary px-3.5 py-1.5 text-xs font-medium text-white dark:text-black"
                  >
                    Enroll
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'billing' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="google-sans-flex text-2xl font-normal">Billing</h1>
            <button
              type="button"
              onClick={() => setModal('charge')}
              className="inline-flex items-center gap-1.5 rounded-full bg-gemini-pill px-4 py-2 text-sm font-medium text-gemini-pillText"
            >
              <Icon name="add" size={18} />
              <span>Add Charge</span>
            </button>
          </div>
          <div className="space-y-2.5">
            {invoices.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-gemini-border bg-gemini-surfaceAlt p-4"
              >
                <div>
                  <div className="font-medium">{inv.student_id}</div>
                  <div className="text-xs text-gemini-muted">
                    {inv.id} · Due {inv.due_date}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm font-medium">
                    ₹{(inv.total_minor / 100).toLocaleString('en-IN')}
                  </span>
                  <span className="rounded-full bg-gemini-surface px-3 py-1 text-xs">
                    {formatLabel(inv.status)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'workforce' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="google-sans-flex text-2xl font-normal">Staff</h1>
            <button
              type="button"
              onClick={() => setModal('staff')}
              className="inline-flex items-center gap-1.5 rounded-full bg-gemini-pill px-4 py-2 text-sm font-medium text-gemini-pillText"
            >
              <Icon name="person_add" size={18} />
              <span>Add Staff</span>
            </button>
          </div>
          <div className="space-y-2.5">
            {localStaff.map((st) => (
              <div
                key={st.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-gemini-border bg-gemini-surfaceAlt p-4"
              >
                <div>
                  <div className="font-medium">{st.fullName}</div>
                  <div className="text-xs text-gemini-muted">
                    {st.role} · {st.room}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-gemini-surface px-3 py-1 text-xs">
                    {st.status}
                  </span>
                  <span
                    className={`rounded-full px-3 py-1 text-xs ${
                      st.credentialAlert === 'Valid'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                    }`}
                  >
                    {st.credentialAlert}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'incidents' && (
        <div className="space-y-4">
          <h1 className="google-sans-flex text-2xl font-normal">Safety & Incidents</h1>
          <div className="rounded-3xl bg-gemini-surface p-6 text-sm text-gemini-muted">
            No open incidents for today.
          </div>
        </div>
      )}

      {/* Modal: New Inquiry */}
      {modal === 'inquiry' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={handleCreateInquiry} className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-4xl bg-gemini-elevated p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium">New Inquiry</h3>
              <button type="button" onClick={() => setModal(null)} className="flex h-9 w-9 items-center justify-center rounded-full bg-gemini-surface">
                <Icon name="close" size={18} />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <input
                required
                placeholder="Parent Name"
                value={inqForm.parent_name}
                onChange={(e) => setInqForm({ ...inqForm, parent_name: e.target.value })}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              />
              <input
                required
                type="email"
                placeholder="Parent Email"
                value={inqForm.parent_email}
                onChange={(e) => setInqForm({ ...inqForm, parent_email: e.target.value })}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              />
              <input
                required
                placeholder="Child Name"
                value={inqForm.student_name}
                onChange={(e) => setInqForm({ ...inqForm, student_name: e.target.value })}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              />
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={inqForm.sibling_enrolled}
                  onChange={(e) => setInqForm({ ...inqForm, sibling_enrolled: e.target.checked })}
                />
                <span>Has a sibling here</span>
              </label>
            </div>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setModal(null)} className="flex-1 rounded-full bg-gemini-surface py-2.5 text-sm font-medium">
                Cancel
              </button>
              <button type="submit" className="flex-1 rounded-full bg-gemini-pill py-2.5 text-sm font-medium text-gemini-pillText">
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Add Charge */}
      {modal === 'charge' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={handleCreateCharge} className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-4xl bg-gemini-elevated p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium">Add Charge</h3>
              <button type="button" onClick={() => setModal(null)} className="flex h-9 w-9 items-center justify-center rounded-full bg-gemini-surface">
                <Icon name="close" size={18} />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <input
                required
                placeholder="Child Name"
                value={chargeForm.student_label}
                onChange={(e) => setChargeForm({ ...chargeForm, student_label: e.target.value })}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              />
              <input
                required
                placeholder="Description"
                value={chargeForm.description}
                onChange={(e) => setChargeForm({ ...chargeForm, description: e.target.value })}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              />
              <input
                required
                type="number"
                min="1"
                placeholder="Amount (INR)"
                value={chargeForm.amount_inr}
                onChange={(e) => setChargeForm({ ...chargeForm, amount_inr: e.target.value })}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 font-mono text-sm focus:outline-none"
              />
            </div>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setModal(null)} className="flex-1 rounded-full bg-gemini-surface py-2.5 text-sm font-medium">
                Cancel
              </button>
              <button type="submit" className="flex-1 rounded-full bg-gemini-pill py-2.5 text-sm font-medium text-gemini-pillText">
                Add Charge
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Announcement */}
      {modal === 'announcement' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={handlePostAnnouncement} className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-4xl bg-gemini-elevated p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium">Send Announcement</h3>
              <button type="button" onClick={() => setModal(null)} className="flex h-9 w-9 items-center justify-center rounded-full bg-gemini-surface">
                <Icon name="close" size={18} />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <input
                required
                placeholder="Title"
                value={annForm.title}
                onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              />
              <textarea
                required
                rows={3}
                placeholder="Message to families..."
                value={annForm.body}
                onChange={(e) => setAnnForm({ ...annForm, body: e.target.value })}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              />
            </div>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setModal(null)} className="flex-1 rounded-full bg-gemini-surface py-2.5 text-sm font-medium">
                Cancel
              </button>
              <button type="submit" className="flex-1 rounded-full bg-gemini-pill py-2.5 text-sm font-medium text-gemini-pillText">
                Send
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Add Staff */}
      {modal === 'staff' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={handleAddStaff} className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-4xl bg-gemini-elevated p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium">Add Staff</h3>
              <button type="button" onClick={() => setModal(null)} className="flex h-9 w-9 items-center justify-center rounded-full bg-gemini-surface">
                <Icon name="close" size={18} />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <input
                required
                placeholder="Full Name"
                value={staffForm.full_name}
                onChange={(e) => setStaffForm({ ...staffForm, full_name: e.target.value })}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              />
              <input
                type="email"
                placeholder="Email"
                value={staffForm.email}
                onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              />
              <select
                value={staffForm.role}
                onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value as typeof staffForm.role })}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              >
                <option value="TEACHER">Teacher</option>
                <option value="STAFF">Staff</option>
                <option value="BRANCH_ADMIN">Branch Admin</option>
                <option value="ACCOUNTANT">Accountant</option>
              </select>
              <input
                required
                placeholder="4-6 digit PIN"
                value={staffForm.pin}
                onChange={(e) => setStaffForm({ ...staffForm, pin: e.target.value })}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 font-mono text-sm focus:outline-none"
              />
            </div>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setModal(null)} className="flex-1 rounded-full bg-gemini-surface py-2.5 text-sm font-medium">
                Cancel
              </button>
              <button type="submit" className="flex-1 rounded-full bg-gemini-pill py-2.5 text-sm font-medium text-gemini-pillText">
                Save
              </button>
            </div>
          </form>
        </div>
      )}
    </NotebookShell>
  );
}
