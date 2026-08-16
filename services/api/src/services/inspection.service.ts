import { InspectionType } from "@prisma/client";
import { prisma } from "../lib/prisma.js";

interface CreateInspectionInput {
  itemId: string;
  type: InspectionType;
  videoPath: string;
}

export async function createInspection(
  input: CreateInspectionInput,
) {
  return prisma.inspection.create({
    data: {
      itemId: input.itemId,
      type: input.type,
      videoPath: input.videoPath,
    },
  });
}

export async function getInspectionById(
  inspectionId: string,
) {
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