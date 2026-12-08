import { z } from 'zod';

export const LoginSchema = z
  .object({
    email: z.string().email().optional(),
    phone: z.string().min(6).optional(),
    password: z.string().min(4).optional(),
    otp: z.string().min(4).max(8).optional(),
    branch_id: z.string().uuid().optional(),
  })
  .refine((d) => Boolean(d.email || d.phone), {
    message: 'Either email or phone is required.',
  });

export const RefreshSchema = z.object({
  refresh_token: z.string().min(16),
});

export const OtpSchema = z
  .object({
    email: z.string().email().optional(),
    phone: z.string().min(6).optional(),
    code: z.string().min(4).max(8).optional(),
  })
  .refine((d) => Boolean(d.email || d.phone), {
    message: 'Either email or phone is required.',
  });

export const AcceptInviteSchema = z
  .object({
    email: z.string().email().optional(),
    phone: z.string().min(6).optional(),
    full_name: z.string().min(1),
    password: z.string().min(6),
    pin: z.string().regex(/^\d{4,6}$/).optional(),
    invite_token: z.string().optional(),
  })
  .refine((d) => Boolean(d.email || d.phone), {
    message: 'Either email or phone is required.',
  });

export const StaffPinSchema = z.object({
  pin: z.string().regex(/^\d{4,6}$/),
  device_id: z.string().min(1),
});

export const UpdateMeSchema = z.object({
  full_name: z.string().min(1).optional(),
  phone: z.string().min(6).optional(),
  email: z.string().email().optional(),
});

export const RegisterDeviceSchema = z.object({
  device_id: z.string().min(1),
  platform: z.enum(['ios', 'android', 'web', 'kiosk']),
  push_token: z.string().min(1).optional(),
});

export const ChangePasswordSchema = z.object({
  current_password: z.string().min(1).optional(),
  new_password: z.string().min(6, 'Password must be at least 6 characters.'),
});
