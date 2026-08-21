import { z } from "zod";

export const createReturnInspectionSchema = z.object({
  conditionScore: z.coerce
    .number()
    .min(0, "conditionScore must be between 0 and 100")
    .max(100, "conditionScore must be between 0 and 100"),

  damageDetected: z.coerce.boolean(),

  evidenceUrls: z
    .array(z.string().url("Each evidence URL must be a valid URL"))
    .max(20, "At most 20 evidence URLs are allowed")
    .default([]),

  notes: z
    .string()
    .trim()
    .max(2000, "notes must be at most 2000 characters")
    .optional(),
});

export type CreateReturnInspectionInput = z.infer<
  typeof createReturnInspectionSchema
>;
