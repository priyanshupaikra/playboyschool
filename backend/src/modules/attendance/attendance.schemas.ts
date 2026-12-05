import { z } from 'zod';

export const CheckInSchema = z.object({
  student_ids: z.array(z.string().uuid()).min(1).optional(),
  student_id: z.string().uuid().optional(),
  room_id: z.string().uuid(),
  occurred_at: z.string().datetime().optional(),
  device_id: z.string().optional(),
  health_note: z.record(z.unknown()).optional(),
  client_event_id: z.string().uuid().optional(),
}).refine((d) => Boolean(d.student_id || (d.student_ids && d.student_ids.length > 0)), {
  message: 'student_id or student_ids is required.',
});

export const CheckOutSchema = z.object({
  student_id: z.string().uuid(),
  room_id: z.string().uuid(),
  pickup_id: z.string().uuid(),
  occurred_at: z.string().datetime().optional(),
  device_id: z.string().optional(),
  client_event_id: z.string().uuid().optional(),
});

export const TransferSchema = z.object({
  student_id: z.string().uuid(),
  from_room_id: z.string().uuid(),
  to_room_id: z.string().uuid(),
  occurred_at: z.string().datetime().optional(),
  device_id: z.string().optional(),
  client_event_id: z.string().uuid().optional(),
});

export const AbsentSchema = z.object({
  student_id: z.string().uuid(),
  room_id: z.string().uuid(),
  reason: z.string().min(1),
  occurred_at: z.string().datetime().optional(),
  client_event_id: z.string().uuid().optional(),
});

export const VerifyPickupSchema = z.object({
  student_id: z.string().uuid(),
  pickup_id: z.string().uuid().optional(),
  pin: z.string().optional(),
  qr_code: z.string().optional(),
});

export const TeacherSyncEventSchema = z.object({
  client_event_id: z.string().uuid(),
  kind: z.enum(['CHECK_IN', 'CHECK_OUT', 'TRANSFER', 'ABSENT', 'ACTIVITY']),
  payload: z.record(z.unknown()),
  occurred_at: z.string().datetime().optional(),
});

export const TeacherSyncSchema = z.object({
  events: z.array(TeacherSyncEventSchema).min(1).max(100),
});
