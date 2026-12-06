'use client';

import React, { useState } from 'react';
import { apiFetch, getSession } from '../lib/api';
import { Icon } from './Icon';

type AudienceKey = 'BRANCH_ADMIN' | 'TEACHER' | 'PARENT' | 'STUDENT';

interface BroadcastComposerProps {
  roleScope: 'ADMIN' | 'SUPER_ADMIN';
  onSent?: (message: string) => void;
}

const AUDIENCE_META: Record<
  AudienceKey,
  { label: string; icon: string; sampleGreeting: string }
> = {
  BRANCH_ADMIN: {
    label: 'School Admins',
    icon: 'admin_panel_settings',
    sampleGreeting: 'Center Director',
  },
  TEACHER: {
    label: 'Teachers / Staff',
    icon: 'school',
    sampleGreeting: 'Anjali Verma',
  },
  PARENT: {
    label: 'Parents / Guardians',
    icon: 'family_restroom',
    sampleGreeting: 'Sonal Yadav',
  },
  STUDENT: {
    label: 'Students',
    icon: 'child_care',
    sampleGreeting: 'Samarth Yadav',
  },
};

export function BroadcastComposer({ roleScope, onSent }: BroadcastComposerProps) {
  const availableAudiences: AudienceKey[] =
    roleScope === 'SUPER_ADMIN'
      ? ['BRANCH_ADMIN', 'TEACHER', 'STUDENT', 'PARENT']
      : ['TEACHER', 'PARENT', 'STUDENT'];

  const [mode, setMode] = useState<'GROUP' | 'DIRECT'>('GROUP');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [selectedAudiences, setSelectedAudiences] = useState<AudienceKey[]>([
    availableAudiences[0],
  ]);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [webPush, setWebPush] = useState(true);
  const [scheduleLater, setScheduleLater] = useState(false);
  const [scheduledAt, setScheduledAt] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const toggleAudience = (key: AudienceKey) => {
    setSelectedAudiences((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const sessionName = getSession().fullName || (roleScope === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin');
  const primaryAudience = selectedAudiences[0] ?? availableAudiences[0];
  const sampleRecipient =
    mode === 'DIRECT' && recipientEmail
      ? recipientEmail
      : AUDIENCE_META[primaryAudience].sampleGreeting;

  const canSend =
    title.trim().length > 0 &&
    body.trim().length > 0 &&
    (mode === 'DIRECT' ? recipientEmail.trim().length > 0 : selectedAudiences.length > 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSend) return;
    setSending(true);
    setFeedback(null);
    try {
      const channels: Array<'IN_APP' | 'WEB_PUSH'> = webPush ? ['IN_APP', 'WEB_PUSH'] : ['IN_APP'];
      await apiFetch('/broadcasts', {
        method: 'POST',
        roleOverride: roleScope === 'SUPER_ADMIN' ? 'HQ_SUPER_ADMIN' : 'BRANCH_ADMIN',
        body: JSON.stringify({
          mode,
          title: title.trim(),
          body: body.trim(),
          audiences: mode === 'GROUP' ? selectedAudiences : [],
          ...(mode === 'DIRECT' ? { recipient_email: recipientEmail.trim() } : {}),
          channels,
          ...(scheduleLater && scheduledAt ? { scheduled_at: scheduledAt } : {}),
        }),
      });
      const msg = scheduleLater ? 'Broadcast scheduled!' : 'Broadcast sent now!';
      setFeedback({ type: 'ok', text: msg });
      setTitle('');
      setBody('');
      setRecipientEmail('');
      onSent?.(msg);
    } catch {
      setFeedback({ type: 'err', text: 'Could not send broadcast. Please try again.' });
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-600 text-white">
          <Icon name="campaign" size={24} />
        </span>
        <div>
          <h1 className="google-sans-flex text-2xl font-normal">Broadcast Message</h1>
          <p className="text-xs text-gemini-muted">
            Send targeted notifications globally or directly to individuals.
          </p>
        </div>
      </div>

      {/* Mode Toggle: Group Broadcast | Direct Message */}
      <div className="grid grid-cols-2 gap-1.5 rounded-3xl border border-gemini-border bg-gemini-surfaceAlt p-1.5">
        <button
          type="button"
          onClick={() => setMode('GROUP')}
          className={`flex min-h-[42px] items-center justify-center gap-2 rounded-2xl text-sm font-medium transition ${
            mode === 'GROUP'
              ? 'bg-gemini-elevated text-gemini-primary shadow-sm'
              : 'text-gemini-muted hover:text-gemini-text'
          }`}
        >
          <Icon name="groups" size={18} />
          <span>Group Broadcast</span>
        </button>
        <button
          type="button"
          onClick={() => setMode('DIRECT')}
          className={`flex min-h-[42px] items-center justify-center gap-2 rounded-2xl text-sm font-medium transition ${
            mode === 'DIRECT'
              ? 'bg-gemini-elevated text-gemini-primary shadow-sm'
              : 'text-gemini-muted hover:text-gemini-text'
          }`}
        >
          <Icon name="person" size={18} />
          <span>Direct Message</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl px-4 py-3 text-sm font-medium ${
            feedback.type === 'err'
              ? 'bg-allergy text-white'
              : 'bg-gemini-pill text-gemini-pillText'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* 1. Compose Message + Live Notification Preview */}
      <section className="rounded-3xl border border-gemini-border bg-gemini-surfaceAlt p-5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gemini-primary text-xs font-semibold text-white dark:text-black">
            1
          </span>
          <h2 className="text-base font-medium">Compose Message</h2>
        </div>

        <div className="mt-4 space-y-3">
          <div>
            <label className="text-[11px] font-medium uppercase tracking-wider text-gemini-muted">
              Title / Subject
            </label>
            <input
              required
              maxLength={120}
              placeholder="e.g. Important Notice — School Closed Tomorrow"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1.5 w-full rounded-2xl border border-gemini-border bg-gemini-bg px-4 py-2.5 text-sm focus:border-gemini-primary focus:outline-none"
            />
          </div>

          <div>
            <label className="text-[11px] font-medium uppercase tracking-wider text-gemini-muted">
              Message Body
            </label>
            <textarea
              required
              rows={4}
              maxLength={500}
              placeholder="Write your message here. Be clear and concise..."
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="mt-1.5 w-full rounded-2xl border border-gemini-border bg-gemini-bg px-4 py-2.5 text-sm focus:border-gemini-primary focus:outline-none"
            />
            <div className="mt-1 text-right font-mono text-[11px] text-gemini-muted">
              {body.length}/500
            </div>
          </div>

          {/* Notification Preview */}
          <div className="rounded-3xl border border-gemini-border bg-gemini-surface p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-medium text-gemini-primary">
                <Icon name="notifications" size={16} />
                <span>Notification Preview</span>
              </span>
              <span className="text-gemini-muted">Sample rendering</span>
            </div>

            <div className="mt-3 rounded-2xl border border-gemini-border bg-gemini-elevated p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-gemini-primary">
                {mode === 'DIRECT'
                  ? 'DIRECT MESSAGE'
                  : selectedAudiences.map((a) => AUDIENCE_META[a].label).join(' · ') || 'AUDIENCE'}
              </div>
              <div className="mt-1 font-medium">
                {title.trim() || 'Your notification title'}
              </div>
              <div className="mt-2 whitespace-pre-line text-xs text-gemini-muted">
                Hello {sampleRecipient},{'\n'}
                {body.trim() || 'Your message will appear here.'}
              </div>
              <div className="mt-3 border-t border-gemini-border pt-2 text-[11px] text-gemini-muted">
                Sent by {sessionName} · Xorbay Play
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Select Audiences / Direct Recipient */}
      <section className="rounded-3xl border border-gemini-border bg-gemini-surfaceAlt p-5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gemini-primary text-xs font-semibold text-white dark:text-black">
            2
          </span>
          <h2 className="text-base font-medium">
            {mode === 'GROUP' ? 'Select Audiences' : 'Select Recipient'}
          </h2>
        </div>

        {mode === 'GROUP' ? (
          <>
            <p className="mt-1 text-xs text-gemini-muted">
              You can select multiple targets. Duplicate recipients will be automatically merged.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {availableAudiences.map((key) => {
                const active = selectedAudiences.includes(key);
                const meta = AUDIENCE_META[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleAudience(key)}
                    className={`flex min-h-[64px] items-center justify-between rounded-2xl border px-4 py-3 text-left transition ${
                      active
                        ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30'
                        : 'border-gemini-border bg-gemini-bg hover:bg-gemini-hover'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                          active
                            ? 'bg-emerald-600 text-white'
                            : 'bg-gemini-surface text-gemini-muted'
                        }`}
                      >
                        <Icon name={meta.icon} size={18} />
                      </span>
                      <span className="text-sm font-medium">{meta.label}</span>
                    </span>
                    <Icon
                      name={active ? 'check_circle' : 'check_box_outline_blank'}
                      size={20}
                      className={active ? 'text-emerald-600' : 'text-gemini-muted'}
                      filled={active}
                    />
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <div className="mt-3">
            <input
              type="email"
              required
              placeholder="Recipient Email (e.g. teacher@xorbay.com or sonal@gmail.com)"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              className="w-full rounded-2xl border border-gemini-border bg-gemini-bg px-4 py-3 text-sm focus:border-gemini-primary focus:outline-none"
            />
          </div>
        )}
      </section>

      {/* 3. Channels & 4. Scheduling */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-3xl border border-gemini-border bg-gemini-surfaceAlt p-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gemini-primary text-xs font-semibold text-white dark:text-black">
              3
            </span>
            <h2 className="text-base font-medium">Channels</h2>
          </div>

          <div className="mt-4 space-y-2.5">
            <div className="flex items-center justify-between rounded-2xl border border-gemini-primary/50 bg-gemini-bg px-4 py-3">
              <span className="flex items-center gap-2.5 text-sm font-medium text-gemini-primary">
                <Icon name="notifications" size={18} />
                <span>In-App Bell</span>
              </span>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                MANDATORY
              </span>
            </div>

            <button
              type="button"
              onClick={() => setWebPush((v) => !v)}
              className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 transition ${
                webPush
                  ? 'border-rose-400 bg-rose-50/60 dark:bg-rose-950/20'
                  : 'border-gemini-border bg-gemini-bg'
              }`}
            >
              <span className="flex items-center gap-2.5 text-sm font-medium">
                <Icon name="notifications_active" size={18} className="text-rose-500" />
                <span>Web Push</span>
              </span>
              <Icon
                name={webPush ? 'toggle_on' : 'toggle_off'}
                size={28}
                className={webPush ? 'text-rose-500' : 'text-gemini-muted'}
                filled={webPush}
              />
            </button>

            {['Email', 'SMS', 'WhatsApp'].map((ch) => (
              <div
                key={ch}
                className="flex items-center justify-between rounded-2xl border border-gemini-border bg-gemini-bg/50 px-4 py-2.5 opacity-60"
              >
                <span className="text-sm text-gemini-muted">{ch}</span>
                <span className="rounded-full bg-gemini-surface px-2.5 py-0.5 text-[10px] font-medium text-gemini-muted">
                  COMING SOON
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-3xl border border-gemini-border bg-gemini-surfaceAlt p-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gemini-primary text-xs font-semibold text-white dark:text-black">
              4
            </span>
            <h2 className="text-base font-medium">Scheduling</h2>
          </div>

          <div className="mt-4 space-y-3">
            <button
              type="button"
              onClick={() => setScheduleLater((v) => !v)}
              className="flex w-full items-center justify-between rounded-2xl border border-gemini-border bg-gemini-bg px-4 py-3"
            >
              <span className="flex items-center gap-2.5 text-sm font-medium">
                <Icon name="schedule" size={18} />
                <span>Schedule for later</span>
              </span>
              <Icon
                name={scheduleLater ? 'toggle_on' : 'toggle_off'}
                size={28}
                className={scheduleLater ? 'text-gemini-primary' : 'text-gemini-muted'}
                filled={scheduleLater}
              />
            </button>

            {scheduleLater && (
              <input
                type="datetime-local"
                required
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="w-full rounded-2xl border border-gemini-border bg-gemini-bg px-4 py-2.5 font-mono text-sm focus:outline-none"
              />
            )}
          </div>
        </section>
      </div>

      {/* Submit */}
      <button
        type="submit"
        disabled={!canSend || sending}
        className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gemini-pill text-sm font-medium text-gemini-pillText transition hover:opacity-90 disabled:opacity-50"
      >
        <Icon name="send" size={18} />
        <span>
          {sending ? 'Sending...' : scheduleLater ? 'Schedule Message' : 'Send Message Now'}
        </span>
      </button>
    </form>
  );
}
