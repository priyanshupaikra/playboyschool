import { z } from 'zod';

export const CreateTuitionPlanSchema = z.object({
  name: z.string().min(1),
  frequency: z.enum(['WEEKLY', 'MONTHLY', 'TERM', 'ANNUAL']).default('MONTHLY'),
  amount_minor: z.number().int().positive(),
  currency: z.string().length(3).default('INR'),
});

export const ImportRatesSchema = z.object({
  csv: z.string().min(1),
});

export const CreateChargeSchema = z.object({
  student_id: z.string().uuid(),
  payer_id: z.string().uuid(),
  description: z.string().min(1),
  amount_minor: z.number().int().positive(),
  currency: z.string().length(3).default('INR'),
  due_date: z.string().optional(),
});

export const AttendanceChargesSchema = z.object({
  student_id: z.string().uuid(),
  payer_id: z.string().uuid(),
  overtime_minutes: z.number().int().positive(),
  rate_per_minute_minor: z.number().int().positive().default(1000),
  currency: z.string().length(3).default('INR'),
});

export const LateFeeSchema = z.object({
  invoice_id: z.string().uuid(),
  amount_minor: z.number().int().positive(),
  reason: z.string().default('Late payment fee'),
});

export const AutopayConfigSchema = z.object({
  invoice_id: z.string().uuid().optional(),
  trigger_now: z.boolean().default(false),
});
