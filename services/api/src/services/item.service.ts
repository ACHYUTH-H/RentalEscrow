import { ItemStatus } from "@prisma/client";
import { prisma } from "../lib/prisma.js";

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

export async function createItem(input: CreateItemInput) {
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

export async function getItemById(itemId: string) {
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

export async function updateItem(
  itemId: string,
  ownerId: string,
  input: UpdateItemInput,
) {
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

export async function deleteItem(
  itemId: string,
  ownerId: string,
) {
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

export async function createItemImage(
  itemId: string,
  storagePath: string,
) {
  return prisma.itemImage.create({
    data: {
      itemId,
      storagePath,
    },
  });
}	

export async function listItemImages(itemId: string) {
  return prisma.itemImage.findMany({
    where: {
      itemId,
    },
    orderBy: {
      sortOrder: "asc",
    },
  });
}