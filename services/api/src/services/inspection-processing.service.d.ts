export declare function processInspection(inspectionId: string): Promise<{
    inspection: {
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
    };
    decision: import("./inspection-decision.service.js").InspectionDecisionResult;
}>;
//# sourceMappingURL=inspection-processing.service.d.ts.map