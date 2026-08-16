import { ItemStatus } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
export async function createItem(input) {
    const item = await prisma.item.create({
        data: {
            ownerId: input.ownerId,
            title: input.title,
            description: input.description,
            category: input.category,
            brand: input.brand ?? null,
            model: input.model ?? null,
            pricePerDay: input.pricePerDay,
            depositAmount: input.depositAmount,
            status: ItemStatus.DRAFT,
            location: input.location ?? null,
        },
    });
    return item;
}
export async function listAvailableItems() {
    return prisma.item.findMany({
        where: {
            status: ItemStatus.AVAILABLE,
        },
        orderBy: {
            createdAt: "desc",
        },
        include: {
            images: true,
        },
    });
}
export async function getItemById(itemId) {
    return prisma.item.findUnique({
        where: {
            id: itemId,
        },
        include: {
            images: true,
            inspections: true,
        },
    });
}
export async function updateItem(itemId, ownerId, input) {
    const item = await prisma.item.findUnique({
        where: {
            id: itemId,
        },
    });
    if (!item) {
        throw new Error("ITEM_NOT_FOUND");
    }
    if (item.ownerId !== ownerId) {
        throw new Error("NOT_ITEM_OWNER");
    }
    return prisma.item.update({
        where: {
            id: itemId,
        },
        data: input,
    });
}
export async function deleteItem(itemId, ownerId) {
    const item = await prisma.item.findUnique({
        where: {
            id: itemId,
        },
    });
    if (!item) {
        throw new Error("ITEM_NOT_FOUND");
    }
    if (item.ownerId !== ownerId) {
        throw new Error("NOT_ITEM_OWNER");
    }
    return prisma.item.delete({
        where: {
            id: itemId,
        },
    });
}
export async function createItemImage(itemId, storagePath) {
    return prisma.itemImage.create({
        data: {
            itemId,
            storagePath,
        },
    });
}
export async function listItemImages(itemId) {
    return prisma.itemImage.findMany({
        where: {
            itemId,
        },
        orderBy: {
            sortOrder: "asc",
        },
    });
}
//# sourceMappingURL=item.service.js.map