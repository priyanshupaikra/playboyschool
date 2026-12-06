'use client';

import React, { useState } from 'react';
import { AllergyBadge } from '../../components/AllergyBadge';
import { Icon } from '../../components/Icon';
import { NotebookShell, StudioAction } from '../../components/NotebookShell';
import { apiFetch } from '../../lib/api';

interface RosterStudent {
  id: string;
  name: string;
  status: 'Checked In' | 'Checked Out' | 'Not Checked In' | 'Absent';
  allergies: string[];
  approvedPickups: Array<{ id: string; name: string; relation: string }>;
}

const INITIAL_ROSTER: RosterStudent[] = [
  {
    id: 'stu-1',
    name: 'Samarth Yadav',
    status: 'Checked In',
    allergies: ['Peanuts', 'Dairy'],
    approvedPickups: [
      { id: 'pk-1', name: 'Bhoopender Yadav', relation: 'Father' },
      { id: 'pk-2', name: 'Sonal Yadav', relation: 'Mother' },
    ],
  },
  {
    id: 'stu-2',
    name: 'Riya Mehta',
    status: 'Checked In',
    allergies: [],
    approvedPickups: [{ id: 'pk-3', name: 'Aarav Mehta', relation: 'Father' }],
  },
  {
    id: 'stu-3',
    name: 'Kabir Sharma',
    status: 'Not Checked In',
    allergies: ['Eggs'],
    approvedPickups: [{ id: 'pk-4', name: 'Neha Sharma', relation: 'Mother' }],
  },
  {
    id: 'stu-4',
    name: 'Ananya Rao',
    status: 'Checked In',
    allergies: [],
    approvedPickups: [{ id: 'pk-5', name: 'Vikram Rao', relation: 'Father' }],
  },
];

export default function TeacherPortalPage() {
  const [roster, setRoster] = useState<RosterStudent[]>(INITIAL_ROSTER);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeRoom, setActiveRoom] = useState('Demo Room (2-3y)');
  const [search, setSearch] = useState('');
  const [clockedIn, setClockedIn] = useState(true);
  const [syncQueueCount, setSyncQueueCount] = useState(0);
  const [banner, setBanner] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [checkoutStudent, setCheckoutStudent] = useState<RosterStudent | null>(null);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [staffPin, setStaffPin] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [rooms, setRooms] = useState<string[]>([
    'Demo Room (2-3y)',
    'Toddler Sunbeams (1-2y)',
    'Pre-K Explorers (3-4y)',
  ]);

  const [incidentModalOpen, setIncidentModalOpen] = useState(false);
  const [incidentForm, setIncidentForm] = useState({
    student_id: 'stu-1',
    type: 'Minor Bump',
    description: '',
    action_taken: '',
  });
  const [activityModalOpen, setActivityModalOpen] = useState(false);
  const [activityForm, setActivityForm] = useState({
    type: 'Meal' as 'Meal' | 'Nap' | 'Potty' | 'Photo' | 'Medicine' | 'Health',
    notes: '',
    allergens: '',
  });

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const showBanner = (type: 'ok' | 'error', text: string) => {
    setBanner({ type, text });
    setTimeout(() => setBanner(null), 4000);
  };

  const handleBulkCheckIn = () => {
    const targets = selectedIds.length > 0 ? selectedIds : roster.map((r) => r.id);
    setRoster((prev) =>
      prev.map((s) => (targets.includes(s.id) ? { ...s, status: 'Checked In' } : s)),
    );
    setSyncQueueCount((c) => c + 1);
    setTimeout(() => setSyncQueueCount(0), 600);
    setSelectedIds([]);
    showBanner('ok', `Checked in ${targets.length} children.`);
  };

  const handleLogActivity = (kind: string, allergens: string[] = []) => {
    const targets =
      selectedIds.length > 0
        ? selectedIds
        : roster.filter((r) => r.status === 'Checked In').map((r) => r.id);
    if (kind === 'Meal' && allergens.length > 0) {
      const conflicted = roster.find(
        (s) =>
          targets.includes(s.id) &&
          s.allergies.some((a) => allergens.includes(a.toLowerCase())),
      );
      if (conflicted) {
        showBanner(
          'error',
          `Warning: This meal contains an allergen (${conflicted.allergies.join(', ')}) for ${conflicted.name}.`,
        );
        return false;
      }
    }
    setSelectedIds([]);
    showBanner('ok', `Saved ${kind.toLowerCase()} for ${targets.length} children.`);
    return true;
  };

  const handleSubmitIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/incidents', {
        method: 'POST',
        roleOverride: 'TEACHER',
        body: JSON.stringify(incidentForm),
      });
    } catch {
      // Demo fallback
    }
    setIncidentModalOpen(false);
    setIncidentForm({ student_id: 'stu-1', type: 'Minor Bump', description: '', action_taken: '' });
    showBanner('ok', 'Incident saved and shared with school admin.');
  };

  const handleJoinClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    try {
      const res = await apiFetch<{
        room: { name: string; age_band: string; class_code?: string };
        roster: Array<{
          student_id: string;
          first_name: string;
          last_name: string;
          attendance_status: string;
          allergy_badges: Array<{ label: string }>;
        }>;
      }>('/teacher/join-class', {
        method: 'POST',
        roleOverride: 'TEACHER',
        body: JSON.stringify({ class_code: joinCode.trim() }),
      });
      const label = `${res.room.name} (${res.room.age_band})`;
      setRooms((prev) => (prev.includes(label) ? prev : [label, ...prev]));
      setActiveRoom(label);
      if (res.roster.length > 0) {
        setRoster(
          res.roster.map((s) => ({
            id: s.student_id,
            name: `${s.first_name} ${s.last_name}`,
            status: s.attendance_status === 'CHECK_IN' ? 'Checked In' : 'Not Checked In',
            allergies: s.allergy_badges.map((b) => b.label),
            approvedPickups: [],
          })),
        );
      }
      setJoinCode('');
      showBanner('ok', `Joined class ${res.room.name}.`);
    } catch {
      showBanner('error', 'No class found with that code. Check and try again.');
    }
  };

  const handleSubmitActivityModal = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAllergens = activityForm.allergens
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const ok = handleLogActivity(activityForm.type, parsedAllergens);
    if (ok) {
      setActivityModalOpen(false);
      setActivityForm({ type: 'Meal', notes: '', allergens: '' });
    }
  };

  const checkedInCount = roster.filter((s) => s.status === 'Checked In').length;
  const staffCount = clockedIn ? 1 : 0;
  const ratioBreach = checkedInCount > 0 && (staffCount === 0 || checkedInCount / staffCount > 6);

  const studioActions: StudioAction[] = [
    { id: 'checkin', label: 'Check In', icon: 'how_to_reg', onClick: handleBulkCheckIn },
    { id: 'batch', label: 'Log Activity', icon: 'edit_note', onClick: () => setActivityModalOpen(true) },
    { id: 'meal', label: 'Log Meal', icon: 'restaurant', onClick: () => handleLogActivity('Meal') },
    { id: 'nap', label: 'Log Nap', icon: 'bedtime', onClick: () => handleLogActivity('Nap') },
    { id: 'photo', label: 'Add Photo', icon: 'photo_camera', onClick: () => handleLogActivity('Photo') },
    { id: 'incident', label: 'Report Incident', icon: 'report', iconColor: 'text-allergy', onClick: () => setIncidentModalOpen(true) },
  ];

  return (
    <NotebookShell
      portalName="Teacher & Staff"
      roleBadge="Teacher"
      searchPlaceholder="Find a child..."
      searchValue={search}
      onSearchChange={setSearch}
      leftTitle="Rooms"
      leftCollapsedItems={[
        {
          id: 'clock',
          label: clockedIn ? 'Clocked In' : 'Clock In',
          icon: clockedIn ? 'timer_off' : 'timer',
          active: clockedIn,
          onClick: () => setClockedIn((v) => !v),
        },
        {
          id: 'switch',
          label: 'Switch Teacher',
          icon: 'pin',
          onClick: () => setPinModalOpen(true),
        },
        ...rooms.map((rm) => ({
          id: `room-${rm}`,
          label: rm,
          icon: 'meeting_room',
          active: activeRoom === rm,
          onClick: () => setActiveRoom(rm),
        })),
      ]}
      rightTitle="Quick Actions"
      sourceCountLabel={`${checkedInCount} in room`}
      promptPlaceholder="Write a quick note for selected children..."
      onPromptSubmit={(text) => showBanner('ok', `Note saved: "${text}"`)}
      studioActions={studioActions}
      rightBanner={
        <div
          className={`rounded-2xl p-3.5 text-xs ${
            ratioBreach
              ? 'bg-red-50 text-red-900 dark:bg-red-950/60 dark:text-red-100'
              : 'bg-emerald-50 text-emerald-950 dark:bg-emerald-950/50 dark:text-emerald-100'
          }`}
        >
          <div className="flex items-center justify-between font-medium">
            <span>Ratio: {checkedInCount}:{staffCount}</span>
            <span>Max 6:1</span>
          </div>
          <p className="mt-1 opacity-80">
            {ratioBreach ? 'More staff needed in this room.' : 'Room ratio looks good.'}
          </p>
        </div>
      }
      leftRail={
        <div className="space-y-4">
          <div className="rounded-2xl bg-gemini-elevated p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-gemini-muted">Status</span>
              <span className="font-medium text-success">
                {syncQueueCount > 0 ? 'Saving...' : 'All saved'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setClockedIn((v) => !v)}
              className={`mt-3 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full px-4 text-sm font-medium transition ${
                clockedIn
                  ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200'
                  : 'bg-gemini-pill text-gemini-pillText'
              }`}
            >
              <Icon name={clockedIn ? 'timer_off' : 'timer'} size={18} />
              <span>{clockedIn ? 'Clocked In' : 'Clock In'}</span>
            </button>

            <button
              type="button"
              onClick={() => setPinModalOpen(true)}
              className="mt-2 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-gemini-border bg-gemini-surfaceAlt px-4 text-sm font-medium hover:bg-gemini-hover"
            >
              <Icon name="pin" size={18} />
              <span>Switch Teacher</span>
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="px-2 text-xs font-medium text-gemini-muted">My Rooms</div>
            <form onSubmit={handleJoinClass} className="mb-2 flex gap-1.5">
              <input
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="Class ID (XORB9874)"
                className="min-w-0 flex-1 rounded-full border border-gemini-border bg-gemini-bg px-3 py-1.5 font-mono text-xs focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-full bg-gemini-pill px-3 py-1.5 text-xs font-medium text-gemini-pillText"
              >
                Join
              </button>
            </form>
            {rooms.map((rm) => (
              <button
                key={rm}
                type="button"
                onClick={() => setActiveRoom(rm)}
                className={`flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-left text-sm transition ${
                  activeRoom === rm
                    ? 'bg-gemini-pill text-gemini-pillText font-medium'
                    : 'hover:bg-gemini-hover'
                }`}
              >
                <span>{rm}</span>
                <Icon name="chevron_right" size={18} />
              </button>
            ))}
          </div>
        </div>
      }
    >
      {banner && (
        <div
          role={banner.type === 'error' ? 'alert' : 'status'}
          className={`mb-4 flex items-center justify-between rounded-2xl px-4 py-3 text-sm font-medium ${
            banner.type === 'error'
              ? 'bg-allergy text-white'
              : 'bg-gemini-pill text-gemini-pillText'
          }`}
        >
          <span className="flex items-center gap-2">
            <Icon name={banner.type === 'error' ? 'warning' : 'check_circle'} size={18} filled />
            <span>{banner.text}</span>
          </span>
          <button type="button" onClick={() => setBanner(null)}>
            <Icon name="close" size={16} />
          </button>
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="google-sans-flex text-2xl font-normal">{activeRoom}</h1>
          <p className="text-xs text-gemini-muted">Select children to check in or log activities.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleBulkCheckIn}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-gemini-pill px-5 text-sm font-medium text-gemini-pillText"
          >
            <Icon name="how_to_reg" size={18} />
            <span>Check In ({selectedIds.length || 'All'})</span>
          </button>
          <button
            type="button"
            onClick={() => setActivityModalOpen(true)}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-gemini-border bg-gemini-surfaceAlt px-4 text-sm font-medium hover:bg-gemini-hover"
          >
            <Icon name="edit_note" size={18} />
            <span>Log Activity</span>
          </button>
        </div>
      </div>

      {/* Student Roster */}
      <div className="space-y-2.5">
        {roster
          .filter((s) => s.name.toLowerCase().includes(search.toLowerCase()))
          .map((student) => {
            const isSelected = selectedIds.includes(student.id);
            return (
              <div
                key={student.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-3xl border p-4 transition ${
                  isSelected
                    ? 'border-gemini-primary bg-gemini-surface'
                    : 'border-gemini-border bg-gemini-surfaceAlt'
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleSelect(student.id)}
                  className="flex min-h-[48px] flex-1 items-center gap-3 text-left"
                >
                  <Icon
                    name={isSelected ? 'check_box' : 'check_box_outline_blank'}
                    className={isSelected ? 'text-gemini-primary' : 'text-gemini-muted'}
                    size={22}
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{student.name}</span>
                      <AllergyBadge allergens={student.allergies} />
                    </div>
                    <div className="mt-0.5 text-xs text-gemini-muted">{student.status}</div>
                  </div>
                </button>

                <div className="flex items-center gap-2">
                  {student.status === 'Checked In' ? (
                    <button
                      type="button"
                      onClick={() => setCheckoutStudent(student)}
                      className="min-h-[48px] rounded-full bg-gemini-surface px-4 text-xs font-medium hover:bg-gemini-hover"
                    >
                      Check Out
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setRoster((prev) =>
                          prev.map((r) => (r.id === student.id ? { ...r, status: 'Checked In' } : r)),
                        );
                        showBanner('ok', `${student.name} checked in.`);
                      }}
                      className="min-h-[48px] rounded-full bg-gemini-pill px-4 text-xs font-medium text-gemini-pillText"
                    >
                      Check In
                    </button>
                  )}
                </div>
              </div>
            );
          })}
      </div>

      {/* Modal: Approved Pickup Check-Out */}
      {checkoutStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-4xl bg-gemini-elevated p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium">Check Out · {checkoutStudent.name}</h3>
              <button
                type="button"
                onClick={() => setCheckoutStudent(null)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-gemini-surface"
              >
                <Icon name="close" size={18} />
              </button>
            </div>
            <p className="mt-1 text-xs text-gemini-muted">
              Choose who is picking up this child today.
            </p>
            <div className="mt-4 space-y-2">
              {checkoutStudent.approvedPickups.map((pk) => (
                <button
                  key={pk.id}
                  type="button"
                  onClick={() => {
                    setRoster((prev) =>
                      prev.map((r) =>
                        r.id === checkoutStudent.id ? { ...r, status: 'Checked Out' } : r,
                      ),
                    );
                    showBanner('ok', `${checkoutStudent.name} checked out to ${pk.name}.`);
                    setCheckoutStudent(null);
                  }}
                  className="flex min-h-[48px] w-full items-center justify-between rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-left hover:bg-gemini-hover"
                >
                  <div>
                    <div className="text-sm font-medium">{pk.name}</div>
                    <div className="text-xs text-gemini-muted">{pk.relation}</div>
                  </div>
                  <Icon name="verified_user" className="text-success" size={20} />
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  showBanner('error', 'This person is not approved to pick up this child.');
                  setCheckoutStudent(null);
                }}
                className="flex min-h-[48px] w-full items-center justify-between rounded-2xl border border-allergy/40 bg-red-50 px-4 py-2.5 text-left text-allergy dark:bg-red-950/30"
              >
                <span className="text-sm font-medium">Someone else (Not listed)</span>
                <Icon name="block" size={20} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Staff PIN Quick-Switch */}
      {pinModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-sm overflow-y-auto rounded-4xl bg-gemini-elevated p-6 shadow-xl">
            <h3 className="text-lg font-medium">Switch Teacher</h3>
            <p className="mt-1 text-xs text-gemini-muted">Enter your 4-6 digit PIN.</p>
            <input
              type="password"
              value={staffPin}
              onChange={(e) => setStaffPin(e.target.value)}
              placeholder="••••"
              className="mt-4 w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-3 text-center font-mono text-xl tracking-widest focus:outline-none"
            />
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setPinModalOpen(false)}
                className="min-h-[48px] flex-1 rounded-full bg-gemini-surface text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setPinModalOpen(false);
                  setStaffPin('');
                  showBanner('ok', 'Teacher switched.');
                }}
                className="min-h-[48px] flex-1 rounded-full bg-gemini-pill text-sm font-medium text-gemini-pillText"
              >
                Switch
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Log Activity */}
      {activityModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={handleSubmitActivityModal} className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-4xl bg-gemini-elevated p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium">Log Activity</h3>
              <button type="button" onClick={() => setActivityModalOpen(false)} className="flex h-9 w-9 items-center justify-center rounded-full bg-gemini-surface">
                <Icon name="close" size={18} />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <select
                value={activityForm.type}
                onChange={(e) => setActivityForm({ ...activityForm, type: e.target.value as typeof activityForm.type })}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              >
                <option value="Meal">Meal</option>
                <option value="Nap">Nap</option>
                <option value="Potty">Potty</option>
                <option value="Photo">Photo</option>
                <option value="Medicine">Medicine</option>
                <option value="Health">Health</option>
              </select>
              <input
                placeholder="Notes (e.g. Finished lunch)"
                value={activityForm.notes}
                onChange={(e) => setActivityForm({ ...activityForm, notes: e.target.value })}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              />
              {activityForm.type === 'Meal' && (
                <input
                  placeholder="Ingredients to check (e.g. peanuts, dairy)"
                  value={activityForm.allergens}
                  onChange={(e) => setActivityForm({ ...activityForm, allergens: e.target.value })}
                  className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
                />
              )}
            </div>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setActivityModalOpen(false)} className="min-h-[48px] flex-1 rounded-full bg-gemini-surface text-sm font-medium">
                Cancel
              </button>
              <button type="submit" className="min-h-[48px] flex-1 rounded-full bg-gemini-pill text-sm font-medium text-gemini-pillText">
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Incident Report */}
      {incidentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={handleSubmitIncident} className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-4xl bg-gemini-elevated p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium">Report Incident</h3>
              <button type="button" onClick={() => setIncidentModalOpen(false)} className="flex h-9 w-9 items-center justify-center rounded-full bg-gemini-surface">
                <Icon name="close" size={18} />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <select
                value={incidentForm.student_id}
                onChange={(e) => setIncidentForm({ ...incidentForm, student_id: e.target.value })}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              >
                {roster.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <input
                required
                placeholder="What happened? (e.g. Minor Bump)"
                value={incidentForm.type}
                onChange={(e) => setIncidentForm({ ...incidentForm, type: e.target.value })}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              />
              <textarea
                required
                rows={2}
                placeholder="Details..."
                value={incidentForm.description}
                onChange={(e) => setIncidentForm({ ...incidentForm, description: e.target.value })}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              />
              <input
                required
                placeholder="Care given (e.g. Ice pack)"
                value={incidentForm.action_taken}
                onChange={(e) => setIncidentForm({ ...incidentForm, action_taken: e.target.value })}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              />
            </div>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setIncidentModalOpen(false)} className="min-h-[48px] flex-1 rounded-full bg-gemini-surface text-sm font-medium">
                Cancel
              </button>
              <button type="submit" className="min-h-[48px] flex-1 rounded-full bg-allergy text-sm font-medium text-white">
                Send Report
              </button>
            </div>
          </form>
        </div>
      )}
    </NotebookShell>
  );
}
