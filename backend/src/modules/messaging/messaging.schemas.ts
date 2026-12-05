import { z } from 'zod';

export const CreateThreadSchema = z.object({
  kind: z.enum(['TEACHER', 'STAFF', 'ADMIN']),
  student_id: z.string().uuid().optional(),
  family_id: z.string().uuid().optional(),
});

export const SendMessageSchema = z.object({
  topic: z.string().default('General'),
  body: z.string().min(1),
  is_urgent: z.boolean().default(false),
});

export const AnnouncementSchema = z.object({
  title: z.string().min(1),
  body: z.string().min(1),
  audience_scope: z.enum(['BRANCH', 'ROOM']).default('BRANCH'),
  room_id: z.string().uuid().optional(),
});

export const NewsletterSchema = z.object({
  title: z.string().min(1),
  body: z.string().min(1),
  channels: z.array(z.enum(['EMAIL', 'WHATSAPP', 'APP'])).default(['APP', 'EMAIL']),
});

export const QuietHoursSchema = z.object({
  start: z.string().regex(/^\d{2}:\d{2}$/),
  end: z.string().regex(/^\d{2}:\d{2}$/),
});
