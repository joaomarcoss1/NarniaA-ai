import { z } from "zod";

export const productSchema = z.object({
  name: z.string().trim().min(2).max(120),
  flavor: z.string().trim().max(80).nullable().optional(),
  size_label: z.string().trim().max(40).nullable().optional(),
  current_cost: z.coerce.number().finite().min(0),
  sale_price: z.coerce.number().finite().min(0),
  default_min_stock: z.coerce.number().finite().min(0).default(0),
});