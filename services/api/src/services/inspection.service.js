import { InspectionType } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
export async function createInspection(input) {
    return prisma.$transaction(async (tx) => {
        const item = await tx.item.findUnique({
            where: {
                id: input.itemId,
            },
        });
        if (!item) {
            throw new Error("Item not found");
        }
        if (item.status !== "DRAFT") {
            throw new Error("Initial inspection can only be created for draft items");
        }
        const inspection = await tx.inspection.create({
            data: {
                itemId: input.itemId,
                type: input.type,
                videoPath: input.videoPath,
            },
        });
        await tx.item.update({
            where: {
                id: input.itemId,
            },
            data: {
                status: "PENDING_INSPECTION",
            },
        });
        return inspection;
    });
}
export async function getInspectionById(inspectionId) {
    return prisma.inspection.findUnique({
        where: {
            id: inspectionId,
        },
        include: {
            item: true,
            rental: true,
        },
    });
}
//# sourceMappingURL=inspection.service.js.map