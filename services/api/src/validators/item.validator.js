import { z } from "zod";
export const createItemSchema = z.object({
    title: z
        .string()
        .trim()
        .min(3, "Title must be at least 3 characters")
        .max(150, "Title must be at most 150 characters"),
    description: z
        .string()
        .trim()
        .min(10, "Description must be at least 10 characters")
        .max(5000, "Description must be at most 5000 characters"),
    category: z
        .string()
        .trim()
        .min(2, "Category is required")
        .max(100, "Category must be at most 100 characters"),
    brand: z
        .string()
        .trim()
        .max(100, "Brand must be at most 100 characters")
        .optional(),
    model: z
        .string()
        .trim()
        .max(100, "Model must be at most 100 characters")
        .optional(),
    pricePerDay: z.coerce
        .number()
        .positive("pricePerDay must be greater than 0"),
    depositAmount: z.coerce
        .number()
        .positive("depositAmount must be greater than 0"),
    location: z
        .string()
        .trim()
        .max(255, "Location must be at most 255 characters")
        .optional(),
});
export const updateItemSchema = createItemSchema.partial();
//# sourceMappingURL=item.validator.js.map