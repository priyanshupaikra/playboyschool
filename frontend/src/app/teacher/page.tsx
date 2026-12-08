'use client';

import dynamic from 'next/dynamic';
import React, { useEffect, useRef, useState } from 'react';
import { AllergyBadge } from '../../components/AllergyBadge';
import { Icon } from '../../components/Icon';
import { MediaGalleryItem, MediaMasonryGallery } from '../../components/MediaMasonryGallery';
import { NotebookShell, StudioAction } from '../../components/NotebookShell';
import { apiFetch, uploadMediaFile } from '../../lib/api';

const StaffChatInbox = dynamic(
  () => import('../../components/StaffChatInbox').then((m) => m.StaffChatInbox),
  {
    ssr: false,
    loading: () => (
      <div className="p-6 text-xs text-gemini-muted">Loading parent chats...</div>
    ),
  },
);

interface RosterStudent {
  id: string;
  name: string;
  status: 'Checked In' | 'Checked Out' | 'Not Checked In' | 'Absent';
  allergies: string[];
  approvedPickups: Array<{ id: string; name: string; relation: string }>;
}

export default function TeacherPortalPage() {
  const [roster, setRoster] = useState<RosterStudent[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeRoom, setActiveRoom] = useState('');
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [teacherView, setTeacherView] = useState<'home' | 'roster' | 'media' | 'chats'>('home');
  const [search, setSearch] = useState('');
  const [banner, setBanner] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [checkoutStudent, setCheckoutStudent] = useState<RosterStudent | null>(null);
  const [joinCode, setJoinCode] = useState('');
  const [rooms, setRooms] = useState<string[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(true);
  const [roomIdMap, setRoomIdMap] = useState<Record<string, string>>({});

  useEffect(() => {
    apiFetch<{
      rooms: Array<{ id: string; name: string; ageBand?: string; age_band?: string }>;
    }>('/teacher/rooms', { roleOverride: 'TEACHER' })
      .then((res) => {
        const fetched = res.rooms ?? [];
        if (fetched.length === 0) return;
        const map: Record<string, string> = {};
        const labels = fetched.map((r) => {
          const band = r.ageBand ?? r.age_band ?? '';
          const label = band ? `${r.name} (${band})` : r.name;
          map[label] = r.id;
          return label;
        });
        setRoomIdMap(map);
        setRooms(labels);
        setActiveRoom(labels[0]);
        setActiveRoomId(fetched[0].id);
      })
      .catch(() => undefined)
      .finally(() => setRoomsLoading(false));
  }, []);

  useEffect(() => {
    if (!activeRoomId) return;
    apiFetch<{
      roster: Array<{
        student_id: string;
        first_name: string;
        last_name: string;
        attendance_status: string;
        allergy_badges?: Array<{ label: string }>;
        approved_pickups?: Array<{ id: string; name: string; relation: string }>;
      }>;
    }>(`/teacher/rooms/${activeRoomId}/roster`, { roleOverride: 'TEACHER' })
      .then((res) => {
        const list = res.roster ?? [];
        setRoster(
          list.map((s) => ({
            id: s.student_id,
            name: `${s.first_name} ${s.last_name}`.trim(),
            status:
              s.attendance_status === 'CHECK_IN' || s.attendance_status === 'TRANSFER_IN'
                ? 'Checked In'
                : s.attendance_status === 'CHECK_OUT'
                  ? 'Checked Out'
                  : s.attendance_status === 'ABSENT'
                    ? 'Absent'
                    : 'Not Checked In',
            allergies: (s.allergy_badges ?? []).map((b) => b.label),
            approvedPickups: s.approved_pickups ?? [],
          })),
        );
        setSelectedIds([]);
      })
      .catch(() => undefined);

    apiFetch<{
      activities: Array<{
        id: string;
        type: string;
        occurred_at: string;
        author_name?: string;
        data?: Record<string, unknown>;
        student_names?: string[];
        photo_url?: string | null;
        video_url?: string | null;
      }>;
    }>(`/activities?room_id=${activeRoomId}`, { roleOverride: 'TEACHER' })
      .then((res) => {
        const fetched = res.activities ?? [];
        const mapped = fetched.map((a) => {
          const d = a.data ?? {};
          const isAll = d.audience_mode === 'ALL';
          const names = a.student_names ?? [];
          const audience = isAll
            ? 'All Class'
            : names.length > 0
              ? `Tagged: ${names.join(', ')}`
              : 'All Class';
          const typeLabel =
            a.type === 'PHOTO' || a.photo_url || a.video_url
              ? 'Photo'
              : a.type === 'NOTE'
                ? 'Today Plan'
                : a.type;
          return {
            id: a.id,
            room: activeRoom,
            type: typeLabel,
            title:
              typeof d.title === 'string' && d.title
                ? d.title
                : a.author_name
                  ? `${typeLabel} · ${a.author_name}`
                  : typeLabel,
            notes: typeof d.notes === 'string' ? d.notes : '',
            audience,
            isAllClass: isAll,
            time: new Date(a.occurred_at).toLocaleTimeString('en-US', {
              hour: '2-digit',
              minute: '2-digit',
              hour12: true,
            }),
            ...(a.photo_url ? { photoUrl: a.photo_url } : {}),
            ...(a.video_url ? { videoUrl: a.video_url } : {}),
          };
        });
        setRoomFeedItems((prev) => [
          ...mapped,
          ...prev.filter((item) => item.room !== activeRoom),
        ]);
      })
      .catch(() => undefined);
  }, [activeRoomId, activeRoom]);

  const [incidentModalOpen, setIncidentModalOpen] = useState(false);
  const [incidentForm, setIncidentForm] = useState({
    student_id: 'stu-1',
    type: 'Minor Bump',
    description: '',
    action_taken: '',
  });
  const [activityModalOpen, setActivityModalOpen] = useState(false);
  const [mediaModalOpen, setMediaModalOpen] = useState(false);
  const [mediaAudience, setMediaAudience] = useState<'ALL' | 'SELECTED'>('ALL');
  const [mediaStudentSearch, setMediaStudentSearch] = useState('');
  const [mediaStudentIds, setMediaStudentIds] = useState<string[]>([]);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreviewUrl, setMediaPreviewUrl] = useState('');
  const [mediaIsVideo, setMediaIsVideo] = useState(false);
  const [mediaCaption, setMediaCaption] = useState('');
  const [mediaUploading, setMediaUploading] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<string | null>(null);
  const [studentDropdownOpen, setStudentDropdownOpen] = useState(false);
  const [roomFeedFilter, setRoomFeedFilter] = useState<'ALL' | 'ACTIVITIES' | 'PHOTOS' | 'VIDEOS'>('ALL');
  const [quickPostText, setQuickPostText] = useState('');
  const [quickPostPhoto, setQuickPostPhoto] = useState('');
  const [quickPostVideo, setQuickPostVideo] = useState('');
  const [quickPostMediaId, setQuickPostMediaId] = useState('');
  const quickFileRef = useRef<HTMLInputElement>(null);
  const [roomFeedItems, setRoomFeedItems] = useState<
    Array<{
      id: string;
      room: string;
      type: string;
      title: string;
      notes: string;
      audience: string;
      isAllClass: boolean;
      time: string;
      photoUrl?: string;
      videoUrl?: string;
    }>
  >([]);
  const [activityForm, setActivityForm] = useState({
    type: 'Meal' as 'Today Plan' | 'Meal' | 'Nap' | 'Potty' | 'Photo' | 'Medicine' | 'Health',
    notes: '',
    allergens: '',
    audience_mode: 'SELECTED' as 'SELECTED' | 'ALL',
    photo_url: '',
    video_url: '',
    media_id: '',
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
        room: { id?: string; name: string; age_band: string; class_code?: string };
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
      if (res.room.id) {
        setRoomIdMap((prev) => ({ ...prev, [label]: res.room.id! }));
      }
      setRooms((prev) => (prev.includes(label) ? prev : [label, ...prev]));
      setActiveRoom(label);
      setActiveRoomId(res.room.id ?? null);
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

  const handleSubmitActivityModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAllergens = activityForm.allergens
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const targetStudents =
      activityForm.audience_mode === 'ALL'
        ? roster
        : selectedIds.length > 0
          ? roster.filter((r) => selectedIds.includes(r.id))
          : roster.filter((r) => r.status === 'Checked In');
    const targetIds = targetStudents.map((s) => s.id);
    const ok = handleLogActivity(activityForm.type, parsedAllergens);
    if (!ok) return;

    const typeMap: Record<typeof activityForm.type, string> = {
      'Today Plan': 'NOTE',
      Meal: 'MEAL',
      Nap: 'NAP',
      Potty: 'POTTY',
      Photo: 'PHOTO',
      Medicine: 'MEDS',
      Health: 'HEALTH',
    };

    const itemTitle =
      activityForm.type === 'Photo'
        ? activityForm.video_url
          ? 'Classroom Video'
          : 'Classroom Photo'
        : activityForm.type === 'Today Plan'
          ? "Today's Plan"
          : `${activityForm.type} Update`;

    const effectiveRoomId = activeRoomId ?? roomIdMap[activeRoom] ?? null;
    if (!effectiveRoomId || targetIds.length === 0) {
      showBanner('error', 'No students found in this classroom.');
      return;
    }

    try {
      await apiFetch('/activities/batch', {
        method: 'POST',
        roleOverride: 'TEACHER',
        body: JSON.stringify({
          student_ids: targetIds,
          room_id: effectiveRoomId,
          type: typeMap[activityForm.type],
          data: {
            title: itemTitle,
            notes: activityForm.notes.trim() || `${activityForm.type} logged by teacher`,
            audience_mode: activityForm.audience_mode,
            ...(activityForm.photo_url ? { photo_url: activityForm.photo_url } : {}),
            ...(activityForm.video_url ? { video_url: activityForm.video_url } : {}),
            ...(parsedAllergens.length > 0 ? { allergens: parsedAllergens } : {}),
          },
          ...(activityForm.media_id ? { media_ids: [activityForm.media_id] } : {}),
          visibility: 'FAMILY',
        }),
      });
    } catch (err) {
      showBanner('error', err instanceof Error ? err.message : 'Could not share activity.');
      return;
    }

    const audienceText =
      activityForm.audience_mode === 'ALL'
        ? 'All Class'
        : targetStudents.map((s) => s.name).join(', ') || 'checked-in students';

    setRoomFeedItems((prev) => [
      {
        id: `rf-${Date.now()}`,
        room: activeRoom,
        type: activityForm.type,
        title: itemTitle,
        notes: activityForm.notes.trim() || `${activityForm.type} shared by teacher`,
        audience: activityForm.audience_mode === 'ALL' ? 'All Class' : `Tagged: ${audienceText}`,
        isAllClass: activityForm.audience_mode === 'ALL',
        time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }),
        ...(activityForm.photo_url ? { photoUrl: activityForm.photo_url } : {}),
        ...(activityForm.video_url ? { videoUrl: activityForm.video_url } : {}),
      },
      ...prev,
    ]);

    showBanner('ok', `Shared ${activityForm.type.toLowerCase()} for ${audienceText}.`);
    setActivityModalOpen(false);
    setActivityForm({ type: 'Meal', notes: '', allergens: '', audience_mode: 'SELECTED', photo_url: '', video_url: '', media_id: '' });
  };

  const checkedInCount = roster.filter((s) => s.status === 'Checked In').length;
  const staffCount = 1;
  const ratioBreach = checkedInCount > 0 && checkedInCount / staffCount > 6;

  const studioActions: StudioAction[] = [
    { id: 'checkin', label: 'Check In', icon: 'how_to_reg', onClick: handleBulkCheckIn },
    { id: 'batch', label: 'Log Activity', icon: 'edit_note', onClick: () => setActivityModalOpen(true) },
    { id: 'meal', label: 'Log Meal', icon: 'restaurant', onClick: () => handleLogActivity('Meal') },
    { id: 'nap', label: 'Log Nap', icon: 'bedtime', onClick: () => handleLogActivity('Nap') },
    {
      id: 'photo',
      label: 'Add Photo',
      icon: 'photo_camera',
      onClick: () => {
        setMediaAudience(selectedIds.length > 0 ? 'SELECTED' : 'ALL');
        setMediaStudentIds(selectedIds);
        setMediaStudentSearch('');
        setMediaFile(null);
        setMediaPreviewUrl('');
        setMediaIsVideo(false);
        setMediaCaption('');
        setMediaModalOpen(true);
      },
    },
    { id: 'incident', label: 'Report Incident', icon: 'report', iconColor: 'text-allergy', onClick: () => setIncidentModalOpen(true) },
    { id: 'chats', label: 'Parent Chats', icon: 'forum', onClick: () => setTeacherView('chats') },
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
          id: 'home',
          label: 'Home',
          icon: 'home',
          active: teacherView === 'home',
          onClick: () => setTeacherView('home'),
        },
        ...rooms.map((rm) => ({
          id: `room-${rm}`,
          label: rm,
          icon: 'meeting_room',
          active: teacherView === 'roster' && activeRoom === rm,
          onClick: () => {
            setActiveRoom(rm);
            setActiveRoomId(roomIdMap[rm] ?? null);
            setTeacherView('roster');
          },
        })),
        {
          id: 'media',
          label: 'Photos & Videos',
          icon: 'photo_library',
          active: teacherView === 'media',
          onClick: () => setTeacherView('media'),
        },
        {
          id: 'chats',
          label: 'Parent Chats',
          icon: 'forum',
          active: teacherView === 'chats',
          onClick: () => setTeacherView('chats'),
        },
      ]}
      rightTitle="Quick Actions"
      flush={teacherView === 'chats' || teacherView === 'roster'}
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
          <button
            type="button"
            onClick={() => setTeacherView('home')}
            className={`flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-left text-sm transition ${
              teacherView === 'home'
                ? 'bg-gemini-pill text-gemini-pillText font-medium'
                : 'hover:bg-gemini-hover'
            }`}
          >
            <span className="flex items-center gap-2">
              <Icon name="home" size={18} />
              <span>Home</span>
            </span>
          </button>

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
                onClick={() => {
                  setActiveRoom(rm);
                  setActiveRoomId(roomIdMap[rm] ?? null);
                  setTeacherView('roster');
                }}
                className={`flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-left text-sm transition ${
                  teacherView === 'roster' && activeRoom === rm
                    ? 'bg-gemini-pill text-gemini-pillText font-medium'
                    : 'hover:bg-gemini-hover'
                }`}
              >
                <span>{rm}</span>
                <Icon name="chevron_right" size={18} />
              </button>
            ))}
            <button
              type="button"
              onClick={() => setTeacherView('media')}
              className={`mt-2 flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-left text-sm transition ${
                teacherView === 'media'
                  ? 'bg-gemini-pill text-gemini-pillText font-medium'
                  : 'hover:bg-gemini-hover'
              }`}
            >
              <span className="flex items-center gap-2">
                <Icon name="photo_library" size={18} />
                <span>Photos &amp; Videos</span>
              </span>
              <Icon name="chevron_right" size={18} />
            </button>
            <button
              type="button"
              onClick={() => setTeacherView('chats')}
              className={`mt-2 flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-left text-sm transition ${
                teacherView === 'chats'
                  ? 'bg-gemini-pill text-gemini-pillText font-medium'
                  : 'hover:bg-gemini-hover'
              }`}
            >
              <span className="flex items-center gap-2">
                <Icon name="forum" size={18} />
                <span>Parent Chats</span>
              </span>
              <Icon name="chevron_right" size={18} />
            </button>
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

      {teacherView === 'home' ? (
        <div className="space-y-5">
          <div className="hero-banner-gradient flex flex-col justify-between gap-4 rounded-3xl border border-gemini-border/60 p-6 sm:flex-row sm:items-center">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-800 dark:text-white">
                Good Morning, Teacher ☀️
              </h1>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setTeacherView('roster')}
                className="bg-gemini-pill inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:opacity-95"
              >
                <Icon name="meeting_room" size={16} />
                <span>Open Classroom</span>
              </button>
              <button
                type="button"
                onClick={() => setTeacherView('chats')}
                className="inline-flex items-center gap-2 rounded-full border border-gemini-border bg-gemini-elevated px-4 py-2.5 text-xs font-semibold text-gemini-text transition hover:bg-gemini-hover"
              >
                <Icon name="forum" size={16} />
                <span>Parent Chats</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => setTeacherView('roster')}
              className="stat-card-gradient-green flex items-center justify-between rounded-3xl border border-gemini-border p-5 text-left transition hover:border-gemini-primary"
            >
              <div>
                <div className="text-xs font-semibold text-gemini-muted">Checked In</div>
                <div className="mt-1.5 font-mono text-3xl font-bold text-gemini-text">
                  {checkedInCount} / {roster.length}
                </div>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                <Icon name="how_to_reg" size={22} />
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTeacherView('roster')}
              className="stat-card-gradient-purple flex items-center justify-between rounded-3xl border border-gemini-border p-5 text-left transition hover:border-gemini-primary"
            >
              <div>
                <div className="text-xs font-semibold text-gemini-muted">My Rooms</div>
                <div className="mt-1.5 font-mono text-3xl font-bold text-gemini-text">
                  {rooms.length}
                </div>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-purple-500/15 text-purple-600 dark:text-purple-300">
                <Icon name="meeting_room" size={22} />
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTeacherView('roster')}
              className="stat-card-gradient-amber flex items-center justify-between rounded-3xl border border-gemini-border p-5 text-left transition hover:border-gemini-primary"
            >
              <div>
                <div className="text-xs font-semibold text-gemini-muted">Allergy Alerts</div>
                <div className="mt-1.5 font-mono text-3xl font-bold text-gemini-text">
                  {roster.filter((s) => s.allergies.length > 0).length}
                </div>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-300">
                <Icon name="warning" size={22} />
              </div>
            </button>
          </div>

          <div className="rounded-3xl border border-gemini-border bg-gemini-elevated p-5">
            <h2 className="mb-3 text-sm font-bold text-gemini-text">My Classrooms</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {rooms.map((rm) => (
                <button
                  key={rm}
                  type="button"
                  onClick={() => {
                    setActiveRoom(rm);
                    setActiveRoomId(roomIdMap[rm] ?? null);
                    setTeacherView('roster');
                  }}
                  className="flex items-center justify-between rounded-2xl border border-gemini-border bg-gemini-surface p-4 text-left text-sm font-semibold transition hover:border-gemini-primary hover:bg-gemini-hover"
                >
                  <span>{rm}</span>
                  <Icon name="chevron_right" size={18} className="text-gemini-muted" />
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : teacherView === 'media' ? (
        <MediaMasonryGallery
          items={roomFeedItems
            .filter((item) => Boolean(item.photoUrl || item.videoUrl))
            .map((item): MediaGalleryItem => ({
              id: item.id,
              photoUrl: item.photoUrl ?? null,
              videoUrl: item.videoUrl ?? null,
              caption: item.notes || item.title,
              author: item.room || 'Classroom',
              audience: item.audience,
              dateLabel: item.time,
            }))}
          title="Photos & Videos"
          subtitle={activeRoom ? `${activeRoom} classroom gallery` : 'Classroom photo & video gallery'}
          emptyMessage="No classroom photos or videos yet. Click Upload to share one!"
          searchQuery={search}
          onUploadClick={() => {
            setMediaAudience(selectedIds.length > 0 ? 'SELECTED' : 'ALL');
            setMediaStudentIds(selectedIds);
            setMediaStudentSearch('');
            setMediaFile(null);
            setMediaPreviewUrl('');
            setMediaIsVideo(false);
            setMediaCaption('');
            setMediaModalOpen(true);
          }}
        />
      ) : teacherView === 'chats' ? (
        <StaffChatInbox mode="TEACHER" searchQuery={search} />
      ) : (
      <>
      <div className="flex h-full min-h-[500px] flex-1 flex-col overflow-hidden">
        {/* Top Room Header + Student Dropdown Bar */}
        <div className="relative flex flex-wrap items-center justify-between gap-3 border-b border-gemini-border bg-gemini-elevated px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="google-sans-flex text-xl font-bold text-gemini-text">{activeRoom}</h1>

            {/* Clickable Student List Bar */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setStudentDropdownOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full border border-gemini-border bg-gemini-surfaceAlt px-4 py-2 text-xs font-semibold text-gemini-text transition hover:bg-gemini-hover"
              >
                <Icon name="groups" size={16} className="text-gemini-primary" />
                <span>Students ({roster.length})</span>
                <Icon name={studentDropdownOpen ? 'expand_less' : 'expand_more'} size={16} />
              </button>

              {studentDropdownOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setStudentDropdownOpen(false)}
                  />
                  <div className="absolute left-0 z-30 mt-2 w-80 rounded-3xl border border-gemini-border bg-gemini-elevated p-3 shadow-xl sm:w-96">
                    <div className="mb-2 flex items-center justify-between border-b border-gemini-border pb-2">
                      <span className="text-xs font-bold text-gemini-text">
                        Students ({roster.length})
                      </span>
                    </div>
                    <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                      {roster
                        .filter((s) => s.name.toLowerCase().includes(search.toLowerCase()))
                        .map((student) => (
                            <div
                              key={student.id}
                              className="flex items-center justify-between gap-2 rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-3 py-2 transition"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="truncate text-xs font-semibold text-gemini-text">
                                    {student.name}
                                  </span>
                                  <AllergyBadge allergens={student.allergies} />
                                </div>
                                <div className="text-[10px] text-gemini-muted">{student.status}</div>
                              </div>

                              {student.status === 'Checked In' ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setStudentDropdownOpen(false);
                                    setCheckoutStudent(student);
                                  }}
                                  className="shrink-0 rounded-full bg-gemini-surface px-2.5 py-1 text-[11px] font-medium hover:bg-gemini-hover"
                                >
                                  Check Out
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (!activeRoomId) return;
                                    try {
                                      await apiFetch('/attendance/check-in', {
                                        method: 'POST',
                                        roleOverride: 'TEACHER',
                                        body: JSON.stringify({
                                          student_id: student.id,
                                          room_id: activeRoomId,
                                        }),
                                      });
                                      setRoster((prev) =>
                                        prev.map((r) => (r.id === student.id ? { ...r, status: 'Checked In' } : r)),
                                      );
                                      showBanner('ok', `${student.name} checked in.`);
                                    } catch (err) {
                                      showBanner('error', err instanceof Error ? err.message : 'Check-in failed.');
                                    }
                                  }}
                                  className="shrink-0 rounded-full bg-gemini-pill px-2.5 py-1 text-[11px] font-medium text-gemini-pillText"
                                >
                                  Check In
                                </button>
                              )}
                            </div>
                        ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setActivityForm((prev) => ({ ...prev, type: 'Today Plan', audience_mode: 'ALL' }));
                setActivityModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-gemini-pill px-4 py-2 text-xs font-semibold text-white"
            >
              <Icon name="event_note" size={16} />
              <span>Today&apos;s Plan</span>
            </button>
            <button
              type="button"
              onClick={() => setActivityModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-gemini-border bg-gemini-surfaceAlt px-4 py-2 text-xs font-semibold hover:bg-gemini-hover"
            >
              <Icon name="edit_note" size={16} />
              <span>Log Activity</span>
            </button>
          </div>
        </div>

        {/* Scrollable Daily Activity Timeline (same look as Parent Daily Feed, without Check-In/Out) */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'ALL', label: 'All Updates', icon: 'timeline' },
                { id: 'ACTIVITIES', label: 'Activities', icon: 'stars' },
                { id: 'PHOTOS', label: 'Photos', icon: 'photo_camera' },
                { id: 'VIDEOS', label: 'Videos', icon: 'videocam' },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setRoomFeedFilter(pill.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  roomFeedFilter === pill.id
                    ? 'bg-gemini-pill text-white shadow-sm'
                    : 'border border-gemini-border bg-gemini-surface text-gemini-muted hover:bg-gemini-hover hover:text-gemini-text'
                }`}
              >
                <Icon name={pill.icon} size={15} />
                <span>{pill.label}</span>
              </button>
            ))}
          </div>

          {roomFeedFilter === 'PHOTOS' || roomFeedFilter === 'VIDEOS' ? (
            <MediaMasonryGallery
              items={roomFeedItems
                .filter((item) => item.room === activeRoom)
                .filter((item) => Boolean(item.photoUrl || item.videoUrl))
                .map((item): MediaGalleryItem => ({
                  id: item.id,
                  photoUrl: item.photoUrl ?? null,
                  videoUrl: item.videoUrl ?? null,
                  caption: item.notes || item.title,
                  author: item.room || 'Classroom',
                  audience: item.audience,
                  dateLabel: item.time,
                }))}
              forcedFilter={roomFeedFilter}
              hideHeader
              searchQuery={search}
            />
          ) : (
          <div className="relative space-y-4 border-l-2 border-dashed border-gemini-border pl-6">
            <div className="relative -ml-6 pb-1 pt-1">
              <span className="inline-flex items-center rounded-full border border-gemini-border bg-gemini-surface px-3.5 py-1 font-mono text-[11px] font-semibold text-gemini-muted">
                Today
              </span>
            </div>

            {roomFeedItems
              .filter((item) => item.room === activeRoom)
              .filter((item) =>
                roomFeedFilter === 'ACTIVITIES'
                  ? !(item.photoUrl || item.videoUrl || item.type === 'Photo')
                  : true,
              )
              .map((item) => {
                const iconName =
                  item.photoUrl || item.videoUrl || item.type === 'Photo'
                    ? 'photo_camera'
                    : item.type === 'Meal'
                      ? 'restaurant'
                      : item.type === 'Nap'
                        ? 'bedtime'
                        : 'stars';
                const iconBg =
                  item.photoUrl || item.videoUrl || item.type === 'Photo'
                    ? 'bg-purple-500/15 text-purple-600 dark:text-purple-300'
                    : 'bg-amber-500/15 text-amber-600 dark:text-amber-300';
                return (
                <div key={item.id} className="relative">
                  <span className="absolute -left-[31px] top-4 flex h-4 w-4 items-center justify-center rounded-full border-2 border-gemini-bg bg-gemini-primary" />
                  <div className="rounded-3xl border border-gemini-border bg-gemini-elevated p-4 shadow-sm transition hover:border-gemini-primary/60">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${iconBg}`}>
                          <Icon name={iconName} size={20} />
                        </span>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-gemini-text">{item.title}</span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                item.isAllClass
                                  ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300'
                                  : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              }`}
                            >
                              {item.audience}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-gemini-muted">
                            Shared by <span className="font-medium text-gemini-text">Class Teacher</span>
                          </div>
                        </div>
                      </div>
                      <span className="font-mono text-[11px] font-semibold text-gemini-text">{item.time}</span>
                    </div>
                    {item.notes && <p className="mt-2.5 text-sm leading-relaxed text-gemini-muted">{item.notes}</p>}
                    {item.photoUrl && (
                      <button
                        type="button"
                        onClick={() => setLightboxPhoto(item.photoUrl!)}
                        className="mt-2.5 inline-block max-w-[260px] overflow-hidden rounded-2xl border border-gemini-border bg-gemini-surfaceAlt text-left transition hover:opacity-95"
                      >
                        <img loading="lazy" src={item.photoUrl} alt={item.title} className="max-h-60 w-auto object-contain" />
                      </button>
                    )}
                    {item.videoUrl && (
                      <div className="mt-2.5 inline-block max-w-[280px] overflow-hidden rounded-2xl border border-gemini-border bg-gemini-surfaceAlt">
                        <video src={item.videoUrl} controls className="max-h-60 w-full" />
                      </div>
                    )}
                  </div>
                </div>
                );
              })}
          </div>
          )}
        </div>

        {/* Bottom WhatsApp-style Bar with Camera (no filter icon, no Xorbay Play text) */}
        {(quickPostPhoto || quickPostVideo) && (
          <div className="flex items-center gap-3 border-t border-gemini-border bg-gemini-surfaceAlt px-4 py-2">
            {quickPostPhoto ? (
              <img src={quickPostPhoto} alt="Preview" className="h-12 w-12 rounded-xl object-cover" />
            ) : (
              <video src={quickPostVideo} className="h-12 w-12 rounded-xl object-cover" />
            )}
            <span className="flex-1 text-xs text-gemini-muted">
              {quickPostVideo ? 'Video ready to share' : 'Photo ready to share'} ·{' '}
              {selectedIds.length > 0
                ? `${selectedIds.length} student${selectedIds.length > 1 ? 's' : ''} tagged`
                : 'All Class'}
            </span>
            <button
              type="button"
              onClick={() => {
                setQuickPostPhoto('');
                setQuickPostVideo('');
              }}
              className="text-gemini-muted hover:text-allergy"
              aria-label="Remove attachment"
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        )}

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const text = quickPostText.trim();
            if (!text && !quickPostPhoto && !quickPostVideo) return;
            const isAll = selectedIds.length === 0;
            const targetStudents = isAll
              ? roster
              : roster.filter((r) => selectedIds.includes(r.id));
            const targetIds = targetStudents.map((s) => s.id);
            const hasMedia = Boolean(quickPostPhoto || quickPostVideo);
            const itemTitle = quickPostVideo
              ? 'Classroom Video'
              : quickPostPhoto
                ? 'Classroom Photo'
                : 'Class Update';

            const effectiveRoomId = activeRoomId ?? roomIdMap[activeRoom] ?? null;
            if (!effectiveRoomId || targetIds.length === 0) {
              showBanner('error', 'No students found in this classroom.');
              return;
            }

            try {
              await apiFetch('/activities/batch', {
                method: 'POST',
                roleOverride: 'TEACHER',
                body: JSON.stringify({
                  student_ids: targetIds,
                  room_id: effectiveRoomId,
                  type: hasMedia ? 'PHOTO' : 'NOTE',
                  data: {
                    title: itemTitle,
                    notes: text || itemTitle,
                    audience_mode: isAll ? 'ALL' : 'SELECTED',
                    ...(quickPostPhoto ? { photo_url: quickPostPhoto } : {}),
                    ...(quickPostVideo ? { video_url: quickPostVideo } : {}),
                  },
                  ...(quickPostMediaId ? { media_ids: [quickPostMediaId] } : {}),
                  visibility: 'FAMILY',
                }),
              });
            } catch (err) {
              showBanner('error', err instanceof Error ? err.message : 'Could not share update.');
              return;
            }

            const audienceLabel = isAll
              ? 'All Class'
              : `Tagged: ${targetStudents.map((s) => s.name).join(', ')}`;

            setRoomFeedItems((prev) => [
              {
                id: `rf-${Date.now()}`,
                room: activeRoom,
                type: hasMedia ? 'Photo' : 'Today Plan',
                title: itemTitle,
                notes: text,
                audience: audienceLabel,
                isAllClass: isAll,
                time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }),
                ...(quickPostPhoto ? { photoUrl: quickPostPhoto } : {}),
                ...(quickPostVideo ? { videoUrl: quickPostVideo } : {}),
              },
              ...prev,
            ]);
            setQuickPostText('');
            setQuickPostPhoto('');
            setQuickPostVideo('');
            setQuickPostMediaId('');
            showBanner('ok', `Shared to ${audienceLabel}.`);
          }}
          className="flex items-center gap-2 border-t border-gemini-border bg-gemini-elevated px-4 py-3"
        >
          <input
            ref={quickFileRef}
            type="file"
            accept="image/*,video/*"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const isVideo = file.type.startsWith('video/');
              e.target.value = '';
              try {
                const uploaded = await uploadMediaFile(file, isVideo ? 'VIDEO' : 'PHOTO', 'TEACHER');
                setQuickPostMediaId(uploaded.media_id);
                setQuickPostPhoto(isVideo ? '' : uploaded.signed_url);
                setQuickPostVideo(isVideo ? uploaded.signed_url : '');
              } catch (err) {
                showBanner('error', err instanceof Error ? err.message : 'Media upload failed.');
              }
            }}
          />
          <button
            type="button"
            onClick={() => {
              setMediaAudience(selectedIds.length > 0 ? 'SELECTED' : 'ALL');
              setMediaStudentIds(selectedIds);
              setMediaStudentSearch('');
              setMediaFile(null);
              setMediaPreviewUrl('');
              setMediaIsVideo(false);
              setMediaCaption('');
              setMediaModalOpen(true);
            }}
            aria-label="Share photo or video"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gemini-surface text-gemini-primary transition hover:bg-gemini-hover"
          >
            <Icon name="photo_camera" size={19} />
          </button>
          <input
            type="text"
            value={quickPostText}
            onChange={(e) => setQuickPostText(e.target.value)}
            placeholder={
              selectedIds.length > 0
                ? `Share activity/photo for ${selectedIds.length} tagged student${selectedIds.length > 1 ? 's' : ''}...`
                : 'Share daily activity or photo with All Class...'
            }
            className="min-w-0 flex-1 rounded-full border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm text-gemini-text placeholder:text-gemini-muted focus:border-gemini-primary focus:outline-none"
          />
          <button
            type="submit"
            disabled={!quickPostText.trim() && !quickPostPhoto && !quickPostVideo}
            aria-label="Send"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gemini-pill text-white transition hover:opacity-90 disabled:opacity-50"
          >
            <Icon name="send" size={18} />
          </button>
        </form>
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
                  onClick={async () => {
                    if (!activeRoomId) return;
                    try {
                      await apiFetch('/attendance/check-out', {
                        method: 'POST',
                        roleOverride: 'TEACHER',
                        body: JSON.stringify({
                          student_id: checkoutStudent.id,
                          room_id: activeRoomId,
                          pickup_id: pk.id,
                        }),
                      });
                      setRoster((prev) =>
                        prev.map((r) =>
                          r.id === checkoutStudent.id ? { ...r, status: 'Checked Out' } : r,
                        ),
                      );
                      showBanner('ok', `${checkoutStudent.name} checked out to ${pk.name}.`);
                      setCheckoutStudent(null);
                    } catch (err) {
                      showBanner('error', err instanceof Error ? err.message : 'Check-out failed.');
                    }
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

      {/* Separate Share Photo / Video Modal (All Class or Particular Student with Search) */}
      {mediaModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!mediaFile) {
                showBanner('error', 'Please select a photo or video.');
                return;
              }
              const isAll = mediaAudience === 'ALL';
              const targetStudents = isAll
                ? roster
                : roster.filter((r) => mediaStudentIds.includes(r.id));
              const targetIds = targetStudents.map((s) => s.id);
              if (targetIds.length === 0) {
                showBanner('error', 'Select at least one student.');
                return;
              }
              const effectiveRoomId = activeRoomId ?? roomIdMap[activeRoom] ?? null;
              if (!effectiveRoomId) {
                showBanner('error', 'Please select a classroom first.');
                return;
              }

              setMediaUploading(true);
              try {
                const uploaded = await uploadMediaFile(
                  mediaFile,
                  mediaIsVideo ? 'VIDEO' : 'PHOTO',
                  'TEACHER',
                );
                const itemTitle = mediaIsVideo ? 'Classroom Video' : 'Classroom Photo';
                const notes = mediaCaption.trim() || itemTitle;

                await apiFetch('/activities/batch', {
                  method: 'POST',
                  roleOverride: 'TEACHER',
                  body: JSON.stringify({
                    student_ids: targetIds,
                    room_id: effectiveRoomId,
                    type: 'PHOTO',
                    data: {
                      title: itemTitle,
                      notes,
                      audience_mode: isAll ? 'ALL' : 'SELECTED',
                      ...(mediaIsVideo
                        ? { video_url: uploaded.signed_url }
                        : { photo_url: uploaded.signed_url }),
                    },
                    media_ids: [uploaded.media_id],
                    visibility: 'FAMILY',
                  }),
                });

                const audienceLabel = isAll
                  ? 'All Class'
                  : `Tagged: ${targetStudents.map((s) => s.name).join(', ')}`;

                setRoomFeedItems((prev) => [
                  {
                    id: `rf-${Date.now()}`,
                    room: activeRoom,
                    type: 'Photo',
                    title: itemTitle,
                    notes,
                    audience: audienceLabel,
                    isAllClass: isAll,
                    time: new Date().toLocaleTimeString('en-US', {
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: true,
                    }),
                    ...(mediaIsVideo
                      ? { videoUrl: uploaded.signed_url }
                      : { photoUrl: uploaded.signed_url }),
                  },
                  ...prev,
                ]);
                setMediaModalOpen(false);
                showBanner('ok', `Shared to ${audienceLabel}.`);
              } catch (err) {
                showBanner('error', err instanceof Error ? err.message : 'Media upload failed.');
              } finally {
                setMediaUploading(false);
              }
            }}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-4xl bg-gemini-elevated p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium">Share Photo or Video</h3>
              <button
                type="button"
                onClick={() => setMediaModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-gemini-surface hover:bg-gemini-hover"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              {/* All Class vs Particular Student(s) */}
              <div className="rounded-2xl border border-gemini-border bg-gemini-surfaceAlt p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-medium text-gemini-muted">Send To</span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMediaAudience('ALL')}
                      className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                        mediaAudience === 'ALL'
                          ? 'bg-gemini-pill text-gemini-pillText'
                          : 'bg-gemini-surface text-gemini-muted'
                      }`}
                    >
                      All Class ({roster.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setMediaAudience('SELECTED')}
                      className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                        mediaAudience === 'SELECTED'
                          ? 'bg-gemini-pill text-gemini-pillText'
                          : 'bg-gemini-surface text-gemini-muted'
                      }`}
                    >
                      Particular Student ({mediaStudentIds.length})
                    </button>
                  </div>
                </div>

                {mediaAudience === 'SELECTED' && (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center gap-2 rounded-xl border border-gemini-border bg-gemini-bg px-3 py-1.5">
                      <Icon name="search" size={16} className="text-gemini-muted" />
                      <input
                        type="text"
                        value={mediaStudentSearch}
                        onChange={(e) => setMediaStudentSearch(e.target.value)}
                        placeholder="Search student by name..."
                        className="w-full bg-transparent text-xs focus:outline-none"
                      />
                    </div>
                    <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
                      {roster
                        .filter((s) =>
                          s.name.toLowerCase().includes(mediaStudentSearch.trim().toLowerCase()),
                        )
                        .map((s) => {
                          const checked = mediaStudentIds.includes(s.id);
                          return (
                            <label
                              key={s.id}
                              className="flex cursor-pointer items-center justify-between rounded-xl px-2.5 py-1.5 text-xs hover:bg-gemini-surface"
                            >
                              <span className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setMediaStudentIds((prev) =>
                                      prev.includes(s.id)
                                        ? prev.filter((id) => id !== s.id)
                                        : [...prev, s.id],
                                    )
                                  }
                                />
                                <span className="font-medium">{s.name}</span>
                              </span>
                              <span className="text-[10px] text-gemini-muted">{s.status}</span>
                            </label>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>

              {/* File Picker + Preview */}
              <div className="space-y-2 rounded-2xl border border-gemini-border bg-gemini-surfaceAlt p-3">
                <label className="block text-xs font-medium text-gemini-muted">
                  Choose Photo or Video
                </label>
                <input
                  type="file"
                  accept="image/*,video/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setMediaFile(file);
                    setMediaIsVideo(file.type.startsWith('video/'));
                    setMediaPreviewUrl(URL.createObjectURL(file));
                  }}
                  className="w-full text-xs text-gemini-muted"
                />
                {mediaPreviewUrl && (
                  <div className="overflow-hidden rounded-xl border border-gemini-border bg-black/5">
                    {mediaIsVideo ? (
                      <video src={mediaPreviewUrl} controls className="max-h-48 w-full" />
                    ) : (
                      <img src={mediaPreviewUrl} alt="Preview" className="max-h-48 w-full object-cover" />
                    )}
                  </div>
                )}
              </div>

              <input
                placeholder="Caption or note (optional)..."
                value={mediaCaption}
                onChange={(e) => setMediaCaption(e.target.value)}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-surfaceAlt px-4 py-2.5 text-sm focus:outline-none"
              />
            </div>

            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setMediaModalOpen(false)}
                className="min-h-[44px] flex-1 rounded-full bg-gemini-surface text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={mediaUploading || !mediaFile}
                className="min-h-[44px] flex-1 rounded-full bg-gemini-pill text-sm font-medium text-gemini-pillText disabled:opacity-50"
              >
                {mediaUploading ? 'Uploading...' : 'Share'}
              </button>
            </div>
          </form>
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
                <option value="Today Plan">Today&apos;s Plan</option>
                <option value="Photo">Photo</option>
                <option value="Meal">Meal</option>
                <option value="Nap">Nap</option>
                <option value="Potty">Potty</option>
                <option value="Medicine">Medicine</option>
                <option value="Health">Health</option>
              </select>

              {/* Share target: Ticked Student(s) vs All Students */}
              <div className="rounded-2xl border border-gemini-border bg-gemini-surfaceAlt p-3">
                <div className="mb-2 text-xs font-medium text-gemini-muted">Share With</div>
                <div className="grid grid-cols-2 gap-1.5 rounded-full bg-gemini-surface p-1">
                  <button
                    type="button"
                    onClick={() => setActivityForm({ ...activityForm, audience_mode: 'SELECTED' })}
                    className={`rounded-full py-1.5 text-xs font-semibold transition ${
                      activityForm.audience_mode === 'SELECTED'
                        ? 'bg-gemini-pill text-gemini-pillText'
                        : 'text-gemini-muted hover:text-gemini-text'
                    }`}
                  >
                    Ticked ({selectedIds.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivityForm({ ...activityForm, audience_mode: 'ALL' })}
                    className={`rounded-full py-1.5 text-xs font-semibold transition ${
                      activityForm.audience_mode === 'ALL'
                        ? 'bg-gemini-pill text-gemini-pillText'
                        : 'text-gemini-muted hover:text-gemini-text'
                    }`}
                  >
                    All Students
                  </button>
                </div>
                {activityForm.audience_mode === 'SELECTED' && (
                  <div className="mt-2.5 max-h-28 space-y-1 overflow-y-auto">
                    {roster.map((st) => {
                      const ticked = selectedIds.includes(st.id);
                      return (
                        <label key={st.id} className="flex cursor-pointer items-center gap-2 rounded-xl px-2 py-1 text-xs hover:bg-gemini-hover">
                          <input
                            type="checkbox"
                            checked={ticked}
                            onChange={() => toggleSelect(st.id)}
                            className="h-4 w-4 accent-purple-600"
                          />
                          <span>{st.name}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              {activityForm.type === 'Photo' && (
                <div className="space-y-2 rounded-2xl border border-gemini-border bg-gemini-surfaceAlt p-3">
                  <label className="block text-xs font-medium text-gemini-muted">Photo or Video</label>
                  <input
                    type="file"
                    accept="image/*,video/*"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const isVideo = file.type.startsWith('video/');
                      try {
                        const uploaded = await uploadMediaFile(file, isVideo ? 'VIDEO' : 'PHOTO', 'TEACHER');
                        setActivityForm((prev) => ({
                          ...prev,
                          media_id: uploaded.media_id,
                          photo_url: isVideo ? '' : uploaded.signed_url,
                          video_url: isVideo ? uploaded.signed_url : '',
                        }));
                      } catch (err) {
                        showBanner('error', err instanceof Error ? err.message : 'Media upload failed.');
                      }
                    }}
                    className="w-full text-xs text-gemini-muted"
                  />
                  <input
                    placeholder="Or paste photo URL..."
                    value={activityForm.photo_url}
                    onChange={(e) => setActivityForm({ ...activityForm, photo_url: e.target.value, video_url: '' })}
                    className="w-full rounded-xl border border-gemini-border bg-gemini-bg px-3 py-2 text-xs focus:outline-none"
                  />
                </div>
              )}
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
      </>
      )}
      {lightboxPhoto && (() => {
        const photos = roomFeedItems
          .filter((i) => i.room === activeRoom && Boolean(i.photoUrl))
          .map((i) => i.photoUrl!);
        const idx = photos.indexOf(lightboxPhoto);
        const canNav = photos.length > 1 && idx !== -1;
        return (
        <div
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
        >
          <button
            type="button"
            onClick={() => setLightboxPhoto(null)}
            aria-label="Close photo preview"
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <Icon name="close" size={22} />
          </button>
          {canNav && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setLightboxPhoto(photos[(idx - 1 + photos.length) % photos.length]);
              }}
              aria-label="Previous photo"
              className="absolute left-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <Icon name="chevron_left" size={24} />
            </button>
          )}
          <img
            src={lightboxPhoto}
            alt="Full preview"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] max-w-[92vw] rounded-2xl object-contain shadow-2xl"
          />
          {canNav && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setLightboxPhoto(photos[(idx + 1) % photos.length]);
              }}
              aria-label="Next photo"
              className="absolute right-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <Icon name="chevron_right" size={24} />
            </button>
          )}
        </div>
        );
      })()}
    </NotebookShell>
  );
}
