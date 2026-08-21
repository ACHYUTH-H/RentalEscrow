import { z } from "zod";

export const initiateDamageClaimSchema = z.object({
  severity: z.coerce
    .number()
    .min(0, "severity must be between 0 and 100")
    .max(100, "severity must be between 0 and 100")
    .optional(),

  estimatedCost: z.coerce
    .number()
    .positive("estimatedCost must be greater than 0")
    .optional(),

  description: z
    .string()
    .trim()
    .max(2000, "description must be at most 2000 characters")
    .optional(),
});

export type InitiateDamageClaimInput = z.infer<
  typeof initiateDamageClaimSchema
>;

export const resolveDamageClaimSchema = z
  .object({
    resolutionType: z.enum([
      "RELEASE_FULL",
      "WITHHOLD_PARTIAL",
      "WITHHOLD_FULL",
      "REFUND_RENTER",
    ]),

    withheldAmount: z.coerce
      .number()
      .positive("withheldAmount must be greater than 0")
      .optional(),

    notes: z
      .string()
      .trim()
      .max(2000, "notes must be at most 2000 characters")
      .optional(),
  })
  .refine(
    (data) =>
      data.resolutionType !== "WITHHOLD_PARTIAL" ||
      data.withheldAmount !== undefined,
    {
      message:
        "withheldAmount is required when resolutionType is WITHHOLD_PARTIAL",
      path: ["withheldAmount"],
    },
  );

export type ResolveDamageClaimInput = z.infer<
  typeof resolveDamageClaimSchema
>;
