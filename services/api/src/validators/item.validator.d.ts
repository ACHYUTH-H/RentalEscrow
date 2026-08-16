import { z } from "zod";
export declare const createItemSchema: z.ZodObject<{
    title: z.ZodString;
    description: z.ZodString;
    category: z.ZodString;
    brand: z.ZodOptional<z.ZodString>;
    model: z.ZodOptional<z.ZodString>;
    pricePerDay: z.ZodCoercedNumber<unknown>;
    depositAmount: z.ZodCoercedNumber<unknown>;
    location: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const updateItemSchema: z.ZodObject<{
    title: z.ZodOptional<z.ZodString>;
    description: z.ZodOptional<z.ZodString>;
    category: z.ZodOptional<z.ZodString>;
    brand: z.ZodOptional<z.ZodOptional<z.ZodString>>;
    model: z.ZodOptional<z.ZodOptional<z.ZodString>>;
    pricePerDay: z.ZodOptional<z.ZodCoercedNumber<unknown>>;
    depositAmount: z.ZodOptional<z.ZodCoercedNumber<unknown>>;
    location: z.ZodOptional<z.ZodOptional<z.ZodString>>;
}, z.core.$strip>;
export type CreateItemInput = z.infer<typeof createItemSchema>;
export type UpdateItemInput = z.infer<typeof updateItemSchema>;
//# sourceMappingURL=item.validator.d.ts.map