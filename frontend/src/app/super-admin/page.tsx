'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useState } from 'react';
import { Icon } from '../../components/Icon';
import { NotebookShell, StudioAction } from '../../components/NotebookShell';
import { apiFetch, PortalRole } from '../../lib/api';

type SuperTab = 'overview' | 'schools' | 'users' | 'audit';
type SuperModal = null | 'onboard' | 'branch' | 'user';

interface OverviewResponse {
  kpis: {
    organizations: number;
    branches: number;
    users: number;
    students: number;
    rooms: number;
    invoices: number;
  };
}

interface SchoolItem {
  id: string;
  name: string;
  region_pack: string;
  timezone: string;
  currency: string;
  branches: Array<{
    id: string;
    name: string;
    room_count: number;
    student_count: number;
    staff_and_member_count: number;
    rooms: Array<{ id: string; name: string; age_band: string; capacity: number; max_ratio: number }>;
  }>;
}

interface UserItem {
  id: string;
  full_name: string;
  email: string | null;
  memberships: Array<{ role: string; organization: string; branch: string }>;
}

interface AuditItem {
  id: string;
  action: string;
  entityType: string;
  actorRole: string;
  createdAt: string;
}

export default function SuperAdminPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<SuperTab>('overview');
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState<SuperModal>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Dynamic 4-Step Play School Onboarding State
  const [onboardStep, setOnboardStep] = useState<1 | 2 | 3 | 4>(1);
  const [onboardForm, setOnboardForm] = useState({
    school_name: '',
    region_pack: 'IN' as 'IN' | 'US' | 'UK' | 'AE',
    timezone: 'Asia/Kolkata',
    currency: 'INR',
    branch_name: 'Main Campus',
    quiet_hours_start: '21:00',
    quiet_hours_end: '07:00',
    rooms: [
      { name: 'Infant Care', age_band: '0-1y', capacity: 8, max_ratio: 3 },
      { name: 'Toddler Room', age_band: '1-3y', capacity: 12, max_ratio: 6 },
    ],
    admin_name: '',
    admin_email: '',
    admin_password: '',
  });

  const [branchTargetOrgId, setBranchTargetOrgId] = useState<string>('');
  const [branchName, setBranchName] = useState('');
  const [userForm, setUserForm] = useState({
    full_name: '',
    email: '',
    password: '',
    organization_id: '',
    branch_id: '',
    role: 'BRANCH_ADMIN' as PortalRole,
    pin: '',
  });

  const overviewQuery = useQuery({
    queryKey: ['super-admin-overview'],
    queryFn: () => apiFetch<OverviewResponse>('/super-admin/overview', { roleOverride: 'HQ_SUPER_ADMIN' }),
    retry: false,
  });

  const schoolsQuery = useQuery({
    queryKey: ['super-admin-schools'],
    queryFn: () => apiFetch<{ schools: SchoolItem[] }>('/super-admin/schools', { roleOverride: 'HQ_SUPER_ADMIN' }),
    retry: false,
  });

  const usersQuery = useQuery({
    queryKey: ['super-admin-users'],
    queryFn: () => apiFetch<{ users: UserItem[] }>('/super-admin/users', { roleOverride: 'HQ_SUPER_ADMIN' }),
    retry: false,
  });

  const auditQuery = useQuery({
    queryKey: ['super-admin-audit'],
    queryFn: () => apiFetch<{ logs: AuditItem[] }>('/super-admin/audit', { roleOverride: 'HQ_SUPER_ADMIN' }),
    retry: false,
  });

  const notify = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['super-admin-overview'] });
    queryClient.invalidateQueries({ queryKey: ['super-admin-schools'] });
    queryClient.invalidateQueries({ queryKey: ['super-admin-users'] });
    queryClient.invalidateQueries({ queryKey: ['super-admin-audit'] });
  };

  const schools = schoolsQuery.data?.schools ?? [];
  const users = usersQuery.data?.users ?? [];
  const logs = auditQuery.data?.logs ?? [];
  const kpis = overviewQuery.data?.kpis ?? {
    organizations: schools.length,
    branches: 0,
    users: users.length,
    students: 0,
    rooms: 0,
    invoices: 0,
  };

  const handleOnboardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/super-admin/onboard', {
        method: 'POST',
        roleOverride: 'HQ_SUPER_ADMIN',
        body: JSON.stringify(onboardForm),
      });
      setModal(null);
      setOnboardStep(1);
      setOnboardForm({
        school_name: '',
        region_pack: 'IN',
        timezone: 'Asia/Kolkata',
        currency: 'INR',
        branch_name: 'Main Campus',
        quiet_hours_start: '21:00',
        quiet_hours_end: '07:00',
        rooms: [{ name: 'Toddler Room', age_band: '1-3y', capacity: 12, max_ratio: 6 }],
        admin_name: '',
        admin_email: '',
        admin_password: '',
      });
      refreshAll();
      setTab('schools');
      notify('ok', 'New play school onboarded and ready!');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not onboard play school.');
    }
  };

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(`/super-admin/schools/${branchTargetOrgId}/branches`, {
        method: 'POST',
        roleOverride: 'HQ_SUPER_ADMIN',
        body: JSON.stringify({ name: branchName, quick_scan: true }),
      });
      setModal(null);
      setBranchName('');
      refreshAll();
      notify('ok', 'Branch added.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not add branch.');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/super-admin/users', {
        method: 'POST',
        roleOverride: 'HQ_SUPER_ADMIN',
        body: JSON.stringify({
          full_name: userForm.full_name,
          email: userForm.email,
          password: userForm.password,
          organization_id: userForm.organization_id || schools[0]?.id,
          branch_id: userForm.branch_id || undefined,
          role: userForm.role,
          pin: userForm.pin || undefined,
        }),
      });
      setModal(null);
      setUserForm({
        full_name: '',
        email: '',
        password: '',
        organization_id: '',
        branch_id: '',
        role: 'BRANCH_ADMIN',
        pin: '',
      });
      refreshAll();
      setTab('users');
      notify('ok', 'User created.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Could not create user.');
    }
  };

  const studioActions: StudioAction[] = [
    {
      id: 'onboard',
      label: 'Onboard School',
      icon: 'domain_add',
      onClick: () => {
        setOnboardStep(1);
        setModal('onboard');
      },
    },
    {
      id: 'branch',
      label: 'Add Branch',
      icon: 'add_business',
      onClick: () => {
        setBranchTargetOrgId(schools[0]?.id ?? '');
        setModal('branch');
      },
    },
    {
      id: 'user',
      label: 'Create User',
      icon: 'person_add',
      onClick: () => {
        setUserForm((f) => ({ ...f, organization_id: schools[0]?.id ?? '' }));
        setModal('user');
      },
    },
    { id: 'refresh', label: 'Refresh Data', icon: 'refresh', onClick: refreshAll },
  ];

  const navItems: Array<{ id: SuperTab; label: string; icon: string; count?: number }> = [
    { id: 'overview', label: 'Overview', icon: 'dashboard' },
    { id: 'schools', label: 'Play Schools', icon: 'apartment', count: schools.length },
    { id: 'users', label: 'Users & Roles', icon: 'group', count: users.length },
    { id: 'audit', label: 'Activity Log', icon: 'history', count: logs.length },
  ];

  return (
    <NotebookShell
      portalName="Super Admin"
      roleBadge="Super Admin"
      searchPlaceholder="Search schools, branches, or users..."
      searchValue={search}
      onSearchChange={setSearch}
      leftTitle="Platform"
      rightTitle="Quick Actions"
      sourceCountLabel={`${kpis.organizations} schools · ${kpis.branches} branches`}
      studioActions={studioActions}
      rightBanner={
        <div className="rounded-2xl bg-blue-50 p-3.5 text-xs text-blue-950 dark:bg-blue-950/50 dark:text-blue-100">
          <div className="font-medium">Global Control</div>
          <p className="mt-1 opacity-80">
            Manage all play schools, branches, onboarding, and users from one place.
          </p>
        </div>
      }
      leftRail={
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => {
              setOnboardStep(1);
              setModal('onboard');
            }}
            className="mb-3 flex w-full items-center justify-center gap-2 rounded-full bg-gemini-pill px-4 py-2.5 text-sm font-medium text-gemini-pillText transition hover:opacity-90"
          >
            <Icon name="domain_add" size={18} />
            <span>Onboard School</span>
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
      {toast && (
        <div
          className={`mb-4 flex items-center justify-between rounded-2xl px-4 py-2.5 text-sm ${
            toast.type === 'err'
              ? 'bg-allergy text-white'
              : 'bg-gemini-pill text-gemini-pillText'
          }`}
        >
          <span className="flex items-center gap-2">
            <Icon name={toast.type === 'err' ? 'warning' : 'check_circle'} size={18} filled />
            <span>{toast.text}</span>
          </span>
          <button type="button" onClick={() => setToast(null)}>
            <Icon name="close" size={16} />
          </button>
        </div>
      )}

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="google-sans-flex text-2xl font-normal">Platform Overview</h1>
              <p className="mt-1 text-sm text-gemini-muted">
                Live numbers across all onboarded play schools.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setOnboardStep(1);
                setModal('onboard');
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-gemini-pill px-5 text-sm font-medium text-gemini-pillText"
            >
              <Icon name="add" size={18} />
              <span>Onboard Play School</span>
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { label: 'Play Schools', value: kpis.organizations, icon: 'apartment' },
              { label: 'Branches', value: kpis.branches, icon: 'store' },
              { label: 'Classrooms', value: kpis.rooms, icon: 'meeting_room' },
              { label: 'Students', value: kpis.students, icon: 'child_care' },
              { label: 'Total Users', value: kpis.users, icon: 'group' },
              { label: 'Invoices', value: kpis.invoices, icon: 'receipt_long' },
            ].map((stat) => (
              <div key={stat.label} className="rounded-3xl bg-gemini-surface p-5">
                <div className="flex items-center justify-between text-xs text-gemini-muted">
                  <span>{stat.label}</span>
                  <Icon name={stat.icon} size={18} className="text-gemini-primary" />
                </div>
                <div className="mt-2 font-mono text-3xl font-medium">{stat.value}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'schools' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="google-sans-flex text-2xl font-normal">Play Schools & Branches</h1>
            <button
              type="button"
              onClick={() => {
                setOnboardStep(1);
                setModal('onboard');
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-gemini-pill px-4 py-2 text-sm font-medium text-gemini-pillText"
            >
              <Icon name="domain_add" size={18} />
              <span>Onboard School</span>
            </button>
          </div>

          <div className="space-y-4">
            {schools
              .filter((s) => s.name.toLowerCase().includes(search.toLowerCase()))
              .map((school) => (
                <div
                  key={school.id}
                  className="rounded-3xl border border-gemini-border bg-gemini-surfaceAlt p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-lg font-medium">{school.name}</div>
                      <div className="text-xs text-gemini-muted">
                        {school.region_pack} · {school.timezone} · {school.currency}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setBranchTargetOrgId(school.id);
                        setModal('branch');
                      }}
                      className="rounded-full bg-gemini-surface px-4 py-2 text-xs font-medium hover:bg-gemini-hover"
                    >
                      + Add Branch
                    </button>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {school.branches.map((branch) => (
                      <div key={branch.id} className="rounded-2xl bg-gemini-elevated p-4">
                        <div className="font-medium">{branch.name}</div>
                        <div className="mt-1 text-xs text-gemini-muted">
                          {branch.room_count} rooms · {branch.student_count} students ·{' '}
                          {branch.staff_and_member_count} members
                        </div>
                        {branch.rooms.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {branch.rooms.map((r) => (
                              <span
                                key={r.id}
                                className="rounded-full bg-gemini-surface px-2.5 py-0.5 text-[11px]"
                              >
                                {r.name} ({r.age_band})
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="google-sans-flex text-2xl font-normal">All Users</h1>
            <button
              type="button"
              onClick={() => {
                setUserForm((f) => ({ ...f, organization_id: schools[0]?.id ?? '' }));
                setModal('user');
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-gemini-pill px-4 py-2 text-sm font-medium text-gemini-pillText"
            >
              <Icon name="person_add" size={18} />
              <span>Create User</span>
            </button>
          </div>
          <div className="space-y-2.5">
            {users
              .filter(
                (u) =>
                  u.full_name.toLowerCase().includes(search.toLowerCase()) ||
                  (u.email ?? '').toLowerCase().includes(search.toLowerCase()),
              )
              .map((u) => (
                <div
                  key={u.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-gemini-border bg-gemini-surfaceAlt p-4"
                >
                  <div>
                    <div className="font-medium">{u.full_name}</div>
                    <div className="text-xs text-gemini-muted">{u.email ?? 'No email'}</div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {u.memberships.map((m, idx) => (
                      <span
                        key={idx}
                        className="rounded-full bg-gemini-surface px-3 py-1 text-xs"
                      >
                        {m.role.replace(/_/g, ' ')} · {m.organization}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="space-y-4">
          <h1 className="google-sans-flex text-2xl font-normal">Platform Activity Log</h1>
          <div className="space-y-2">
            {logs.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-3 text-sm"
              >
                <div>
                  <span className="font-medium">{log.action.replace(/_/g, ' ')}</span>
                  <span className="ml-2 text-xs text-gemini-muted">({log.entityType})</span>
                </div>
                <span className="font-mono text-xs text-gemini-muted">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Dynamic 4-Step Play School Onboarding Wizard */}
      {modal === 'onboard' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleOnboardSubmit}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-4xl bg-gemini-elevated p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-medium">Onboard Play School</h3>
                <p className="text-xs text-gemini-muted">Step {onboardStep} of 4</p>
              </div>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-gemini-surface"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            {/* Step Indicator */}
            <div className="mt-4 grid grid-cols-4 gap-1.5">
              {[1, 2, 3, 4].map((step) => (
                <div
                  key={step}
                  className={`h-1.5 rounded-full ${
                    step <= onboardStep ? 'bg-gemini-primary' : 'bg-gemini-surface'
                  }`}
                />
              ))}
            </div>

            {onboardStep === 1 && (
              <div className="mt-5 space-y-3">
                <div className="text-sm font-medium">1. School Details</div>
                <input
                  required
                  placeholder="Play School Name (e.g. Little Stars)"
                  value={onboardForm.school_name}
                  onChange={(e) => setOnboardForm({ ...onboardForm, school_name: e.target.value })}
                  className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
                />
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={onboardForm.region_pack}
                    onChange={(e) =>
                      setOnboardForm({
                        ...onboardForm,
                        region_pack: e.target.value as 'IN' | 'US' | 'UK' | 'AE',
                      })
                    }
                    className="rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-3 py-2.5 text-sm focus:outline-none"
                  >
                    <option value="IN">India (IN)</option>
                    <option value="US">USA (US)</option>
                    <option value="UK">UK</option>
                    <option value="AE">UAE (AE)</option>
                  </select>
                  <input
                    required
                    placeholder="Timezone"
                    value={onboardForm.timezone}
                    onChange={(e) => setOnboardForm({ ...onboardForm, timezone: e.target.value })}
                    className="rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-3 py-2.5 text-sm focus:outline-none"
                  />
                  <input
                    required
                    placeholder="Currency"
                    maxLength={3}
                    value={onboardForm.currency}
                    onChange={(e) =>
                      setOnboardForm({ ...onboardForm, currency: e.target.value.toUpperCase() })
                    }
                    className="rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-3 py-2.5 font-mono text-sm focus:outline-none"
                  />
                </div>
              </div>
            )}

            {onboardStep === 2 && (
              <div className="mt-5 space-y-3">
                <div className="text-sm font-medium">2. First Branch & Quiet Hours</div>
                <input
                  required
                  placeholder="Branch Name (e.g. Main Campus)"
                  value={onboardForm.branch_name}
                  onChange={(e) => setOnboardForm({ ...onboardForm, branch_name: e.target.value })}
                  className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs text-gemini-muted">Quiet Hours Start</label>
                    <input
                      type="time"
                      value={onboardForm.quiet_hours_start}
                      onChange={(e) =>
                        setOnboardForm({ ...onboardForm, quiet_hours_start: e.target.value })
                      }
                      className="mt-1 w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-3 py-2 text-sm focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-gemini-muted">Quiet Hours End</label>
                    <input
                      type="time"
                      value={onboardForm.quiet_hours_end}
                      onChange={(e) =>
                        setOnboardForm({ ...onboardForm, quiet_hours_end: e.target.value })
                      }
                      className="mt-1 w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-3 py-2 text-sm focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            )}

            {onboardStep === 3 && (
              <div className="mt-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-medium">3. Classrooms & Ratios</div>
                  <button
                    type="button"
                    onClick={() =>
                      setOnboardForm({
                        ...onboardForm,
                        rooms: [
                          ...onboardForm.rooms,
                          { name: '', age_band: '2-3y', capacity: 12, max_ratio: 6 },
                        ],
                      })
                    }
                    className="rounded-full bg-gemini-surface px-3 py-1 text-xs font-medium hover:bg-gemini-hover"
                  >
                    + Add Room
                  </button>
                </div>
                <div className="space-y-2.5">
                  {onboardForm.rooms.map((room, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-12 items-center gap-2 rounded-2xl bg-gemini-surfaceAlt p-2.5"
                    >
                      <input
                        required
                        placeholder="Room Name"
                        value={room.name}
                        onChange={(e) => {
                          const next = [...onboardForm.rooms];
                          next[idx].name = e.target.value;
                          setOnboardForm({ ...onboardForm, rooms: next });
                        }}
                        className="col-span-5 rounded-xl border border-gemini-border bg-gemini-bg px-2.5 py-1.5 text-xs focus:outline-none"
                      />
                      <input
                        required
                        placeholder="Age"
                        value={room.age_band}
                        onChange={(e) => {
                          const next = [...onboardForm.rooms];
                          next[idx].age_band = e.target.value;
                          setOnboardForm({ ...onboardForm, rooms: next });
                        }}
                        className="col-span-3 rounded-xl border border-gemini-border bg-gemini-bg px-2.5 py-1.5 text-xs focus:outline-none"
                      />
                      <input
                        required
                        type="number"
                        min={1}
                        title="Max Ratio"
                        value={room.max_ratio}
                        onChange={(e) => {
                          const next = [...onboardForm.rooms];
                          next[idx].max_ratio = Number(e.target.value) || 1;
                          setOnboardForm({ ...onboardForm, rooms: next });
                        }}
                        className="col-span-3 rounded-xl border border-gemini-border bg-gemini-bg px-2.5 py-1.5 font-mono text-xs focus:outline-none"
                      />
                      {onboardForm.rooms.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const next = onboardForm.rooms.filter((_, i) => i !== idx);
                            setOnboardForm({ ...onboardForm, rooms: next });
                          }}
                          className="col-span-1 flex justify-center text-allergy"
                        >
                          <Icon name="delete" size={16} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {onboardStep === 4 && (
              <div className="mt-5 space-y-3">
                <div className="text-sm font-medium">4. School Admin Account</div>
                <input
                  required
                  placeholder="Director Full Name"
                  value={onboardForm.admin_name}
                  onChange={(e) => setOnboardForm({ ...onboardForm, admin_name: e.target.value })}
                  className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
                />
                <input
                  required
                  type="email"
                  placeholder="Director Email"
                  value={onboardForm.admin_email}
                  onChange={(e) => setOnboardForm({ ...onboardForm, admin_email: e.target.value })}
                  className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
                />
                <input
                  required
                  type="password"
                  minLength={6}
                  placeholder="Initial Password (min 6 chars)"
                  value={onboardForm.admin_password}
                  onChange={(e) =>
                    setOnboardForm({ ...onboardForm, admin_password: e.target.value })
                  }
                  className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
                />
              </div>
            )}

            <div className="mt-6 flex gap-2">
              {onboardStep > 1 ? (
                <button
                  type="button"
                  onClick={() => setOnboardStep((s) => (s - 1) as 1 | 2 | 3 | 4)}
                  className="min-h-[44px] flex-1 rounded-full bg-gemini-surface text-sm font-medium"
                >
                  Back
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setModal(null)}
                  className="min-h-[44px] flex-1 rounded-full bg-gemini-surface text-sm font-medium"
                >
                  Cancel
                </button>
              )}

              {onboardStep < 4 ? (
                <button
                  type="button"
                  onClick={() => setOnboardStep((s) => (s + 1) as 1 | 2 | 3 | 4)}
                  className="min-h-[44px] flex-1 rounded-full bg-gemini-pill text-sm font-medium text-gemini-pillText"
                >
                  Next
                </button>
              ) : (
                <button
                  type="submit"
                  className="min-h-[44px] flex-1 rounded-full bg-gemini-primary text-sm font-medium text-white dark:text-black"
                >
                  Launch School
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Modal: Add Branch */}
      {modal === 'branch' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleAddBranch}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-4xl bg-gemini-elevated p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium">Add Branch</h3>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-gemini-surface"
              >
                <Icon name="close" size={18} />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <select
                required
                value={branchTargetOrgId}
                onChange={(e) => setBranchTargetOrgId(e.target.value)}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              >
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <input
                required
                placeholder="Branch Name"
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              />
            </div>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setModal(null)}
                className="min-h-[44px] flex-1 rounded-full bg-gemini-surface text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] flex-1 rounded-full bg-gemini-pill text-sm font-medium text-gemini-pillText"
              >
                Save Branch
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Create User */}
      {modal === 'user' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleCreateUser}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-4xl bg-gemini-elevated p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium">Create User</h3>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-gemini-surface"
              >
                <Icon name="close" size={18} />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <input
                required
                placeholder="Full Name"
                value={userForm.full_name}
                onChange={(e) => setUserForm({ ...userForm, full_name: e.target.value })}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              />
              <input
                required
                type="email"
                placeholder="Email"
                value={userForm.email}
                onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              />
              <input
                required
                type="password"
                minLength={6}
                placeholder="Password"
                value={userForm.password}
                onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              />
              <select
                value={userForm.organization_id}
                onChange={(e) => setUserForm({ ...userForm, organization_id: e.target.value })}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              >
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                value={userForm.role}
                onChange={(e) => setUserForm({ ...userForm, role: e.target.value as PortalRole })}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              >
                <option value="BRANCH_ADMIN">School Admin</option>
                <option value="TEACHER">Teacher</option>
                <option value="STAFF">Staff</option>
                <option value="PARENT">Parent</option>
                <option value="HQ_SUPER_ADMIN">Super Admin</option>
              </select>
            </div>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setModal(null)}
                className="min-h-[44px] flex-1 rounded-full bg-gemini-surface text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] flex-1 rounded-full bg-gemini-pill text-sm font-medium text-gemini-pillText"
              >
                Create
              </button>
            </div>
          </form>
        </div>
      )}
    </NotebookShell>
  );
}
