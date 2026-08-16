import { InspectionType } from "@prisma/client";
interface CreateInspectionInput {
    itemId: string;
    type: InspectionType;
    videoPath: string;
}
export declare function createInspection(input: CreateInspectionInput): Promise<{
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
}>;
export declare function getInspectionById(inspectionId: string): Promise<({
    item: {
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
    };
    rental: {
        id: string;
        itemId: string;
        createdAt: Date;
        updatedAt: Date;
        status: import("@prisma/client").$Enums.RentalStatus;
        ownerId: string;
        renterId: string;
        startDate: Date;
        endDate: Date;
        pickupLocation: string | null;
        returnLocation: string | null;
    } | null;
} & {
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
}) | null>;
export {};
//# sourceMappingURL=inspection.service.d.ts.map