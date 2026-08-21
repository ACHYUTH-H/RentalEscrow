import { z } from "zod";

export const linkPayoutAccountSchema = z.object({
  razorpayLinkedAccountId: z
    .string()
    .trim()
    .min(1, "razorpayLinkedAccountId is required")
    .regex(
      /^acc_/,
      "razorpayLinkedAccountId must be a Razorpay linked account ID (starts with acc_)",
    ),
});

export type LinkPayoutAccountInput = z.infer<
  typeof linkPayoutAccountSchema
>;
