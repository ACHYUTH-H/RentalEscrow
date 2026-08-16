interface CreateItemInput {
    ownerId: string;
    title: string;
    description: string;
    category: string;
    brand?: string;
    model?: string;
    pricePerDay: number;
    depositAmount: number;
    location?: string;
}
export declare function createItem(input: CreateItemInput): Promise<{
    id: string;
    createdAt: Date;
    updatedAt: Date;
    title: string;
    description: string;
    category: string;
    brand: string | null;
    model: string | null;
    pricePerDay: import("@prisma/client/runtime/client").Decimal;
    depositAmount: import("@prisma/client/runtime/client").Decimal;
    conditionScore: import("@prisma/client/runtime/client").Decimal | null;
    conditionReport: import("@prisma/client/runtime/client").JsonValue | null;
    serialNumber: string | null;
    status: import("@prisma/client").$Enums.ItemStatus;
    location: string | null;
    ownerId: string;
}>;
export declare function listAvailableItems(): Promise<({
    images: {
        id: string;
        itemId: string;
        storagePath: string;
        sortOrder: number;
        createdAt: Date;
    }[];
} & {
    id: string;
    createdAt: Date;
    updatedAt: Date;
    title: string;
    description: string;
    category: string;
    brand: string | null;
    model: string | null;
    pricePerDay: import("@prisma/client/runtime/client").Decimal;
    depositAmount: import("@prisma/client/runtime/client").Decimal;
    conditionScore: import("@prisma/client/runtime/client").Decimal | null;
    conditionReport: import("@prisma/client/runtime/client").JsonValue | null;
    serialNumber: string | null;
    status: import("@prisma/client").$Enums.ItemStatus;
    location: string | null;
    ownerId: string;
})[]>;
export declare function getItemById(itemId: string): Promise<({
    inspections: {
        id: string;
        itemId: string;
        createdAt: Date;
        conditionScore: import("@prisma/client/runtime/client").Decimal | null;
        serialNumber: string | null;
        type: import("@prisma/client").$Enums.InspectionType;
        analysis: import("@prisma/client/runtime/client").JsonValue | null;
        damageScore: import("@prisma/client/runtime/client").Decimal | null;
        reportPath: string | null;
        videoPath: string | null;
        rentalId: string | null;
    }[];
    images: {
        id: string;
        itemId: string;
        storagePath: string;
        sortOrder: number;
        createdAt: Date;
    }[];
} & {
    id: string;
    createdAt: Date;
    updatedAt: Date;
    title: string;
    description: string;
    category: string;
    brand: string | null;
    model: string | null;
    pricePerDay: import("@prisma/client/runtime/client").Decimal;
    depositAmount: import("@prisma/client/runtime/client").Decimal;
    conditionScore: import("@prisma/client/runtime/client").Decimal | null;
    conditionReport: import("@prisma/client/runtime/client").JsonValue | null;
    serialNumber: string | null;
    status: import("@prisma/client").$Enums.ItemStatus;
    location: string | null;
    ownerId: string;
}) | null>;
interface UpdateItemInput {
    title?: string;
    description?: string;
    category?: string;
    brand?: string | null;
    model?: string | null;
    pricePerDay?: number;
    depositAmount?: number;
    location?: string | null;
}
export declare function updateItem(itemId: string, ownerId: string, input: UpdateItemInput): Promise<{
    id: string;
    createdAt: Date;
    updatedAt: Date;
    title: string;
    description: string;
    category: string;
    brand: string | null;
    model: string | null;
    pricePerDay: import("@prisma/client/runtime/client").Decimal;
    depositAmount: import("@prisma/client/runtime/client").Decimal;
    conditionScore: import("@prisma/client/runtime/client").Decimal | null;
    conditionReport: import("@prisma/client/runtime/client").JsonValue | null;
    serialNumber: string | null;
    status: import("@prisma/client").$Enums.ItemStatus;
    location: string | null;
    ownerId: string;
}>;
export declare function deleteItem(itemId: string, ownerId: string): Promise<{
    id: string;
    createdAt: Date;
    updatedAt: Date;
    title: string;
    description: string;
    category: string;
    brand: string | null;
    model: string | null;
    pricePerDay: import("@prisma/client/runtime/client").Decimal;
    depositAmount: import("@prisma/client/runtime/client").Decimal;
    conditionScore: import("@prisma/client/runtime/client").Decimal | null;
    conditionReport: import("@prisma/client/runtime/client").JsonValue | null;
    serialNumber: string | null;
    status: import("@prisma/client").$Enums.ItemStatus;
    location: string | null;
    ownerId: string;
}>;
export declare function createItemImage(itemId: string, storagePath: string): Promise<{
    id: string;
    itemId: string;
    storagePath: string;
    sortOrder: number;
    createdAt: Date;
}>;
export declare function listItemImages(itemId: string): Promise<{
    id: string;
    itemId: string;
    storagePath: string;
    sortOrder: number;
    createdAt: Date;
}[]>;
export {};
//# sourceMappingURL=item.service.d.ts.map