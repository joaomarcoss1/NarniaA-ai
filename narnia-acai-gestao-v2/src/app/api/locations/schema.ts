import { z } from "zod";

export const locationSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(160).nullable().optional(),
});