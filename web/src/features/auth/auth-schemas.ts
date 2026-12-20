// Client-side form rules. They mirror the API's DTOs for fast feedback; the API still checks everything.
import { z } from 'zod';

export const passwordSchema = z
  .string()
  .min(8, 'Use at least 8 characters')
  .max(72, 'Use at most 72 characters')
  .regex(/[A-Za-z]/, 'Add at least one letter')
  .regex(/\d/, 'Add at least one number');

export const nameSchema = z.string().trim().min(2, 'At least 2 characters').max(80, 'At most 80 characters');
export const emailSchema = z.string().trim().email('Enter a valid email address');
