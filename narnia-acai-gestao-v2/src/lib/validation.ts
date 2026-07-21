import { z } from "zod";

export const pinSchema = z.string().regex(/^\d{4,6}$/, "O PIN deve ter de 4 a 6 números.");

export const locationSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(160).nullable().optional(),
  address: z.string().trim().max(240).nullable().optional(),
});

export const productSchema = z.object({
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().max(80).nullable().optional(),
  flavor: z.string().trim().max(80).nullable().optional(),
  size_label: z.string().trim().max(40).nullable().optional(),
  unit: z.string().trim().min(1).max(20).default("unit"),
  internal_code: z.string().trim().max(40).nullable().optional(),
  barcode: z.string().trim().max(80).nullable().optional(),
  current_cost: z.coerce.number().finite().min(0),
  sale_price: z.coerce.number().finite().min(0),
  default_min_stock: z.coerce.number().finite().min(0).default(0),
  image_url: z.string().url().nullable().optional().or(z.literal("")),
  notes: z.string().trim().max(500).nullable().optional(),
});

export const expenseSchema = z.object({
  description: z.string().trim().min(2).max(180),
  category: z.string().trim().min(2).max(80).default("Outros"),
  amount: z.coerce.number().positive(),
  payment_method: z.enum(["pix", "cash", "debit", "credit", "transfer", "other"]).default("other"),
  expense_date: z.string().datetime().optional(),
  stock_location_id: z.string().uuid().nullable().optional().or(z.literal("")),
  supplier: z.string().trim().max(120).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  receipt_url: z.string().url().nullable().optional().or(z.literal("")),
});

export const settingsSchema = z.object({
  company: z.object({
    name: z.string().trim().min(2).max(120),
    phone: z.string().trim().max(30).default(""),
    address: z.string().trim().max(240).default(""),
    document: z.string().trim().max(40).default(""),
    receipt_message: z.string().trim().max(240).default("Obrigado pela preferência!"),
  }),
  operation: z.object({
    timezone: z.string().trim().min(3).default("America/Fortaleza"),
    currency: z.string().trim().length(3).default("BRL"),
    operator_discount_limit: z.coerce.number().min(0).max(100).default(10),
    default_delivery_fee: z.coerce.number().min(0).default(0),
    default_min_stock: z.coerce.number().min(0).default(0),
  }),
  security: z.object({
    session_hours: z.coerce.number().int().min(1).max(72).default(12),
    max_login_attempts: z.coerce.number().int().min(3).max(20).default(5),
    lock_minutes: z.coerce.number().int().min(1).max(120).default(15),
  }),
});

export type AppSettings = z.infer<typeof settingsSchema>;
