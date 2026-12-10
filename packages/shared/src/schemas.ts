import { z } from "zod";

export const emailSchema = z.string().trim().toLowerCase().email().max(254);
/** 10–128 chars, at least one letter and one digit. */
export const passwordSchema = z.string().min(10, "At least 10 characters").max(128)
  .regex(/[A-Za-z]/, "Include a letter").regex(/\d/, "Include a number");

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: emailSchema,
  password: passwordSchema,
  phone: z.string().trim().regex(/^\+?[0-9 ]{7,16}$/, "Invalid phone number").optional(),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1).max(128) });
export type LoginInput = z.infer<typeof loginSchema>;

export const SPORTS = ["CRICKET", "FOOTBALL", "OTHER"] as const;
export const eventsQuerySchema = z.object({
  sport: z.enum(SPORTS).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  minPrice: z.coerce.number().int().min(0).optional(), // paise
  maxPrice: z.coerce.number().int().min(0).optional(), // paise
  q: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
export type EventsQuery = z.infer<typeof eventsQuerySchema>;

export const SEAT_CATEGORIES = ["GENERAL", "UPPER", "LOWER", "PREMIUM", "VIP", "HOSPITALITY"] as const;
export type SeatCategory = (typeof SEAT_CATEGORIES)[number];
export const SEAT_CATEGORY_LABEL: Record<SeatCategory, string> = {
  GENERAL: "General", UPPER: "Upper Stand", LOWER: "Lower Stand", PREMIUM: "Premium", VIP: "VIP", HOSPITALITY: "Hospitality",
};
