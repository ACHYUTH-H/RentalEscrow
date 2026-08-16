import { prisma } from "../lib/prisma.js";
import {
  downloadInspectionVideo,
} from "./storage.service.js";
import {
  analyzeInspectionVideo,
} from "./gemini.service.js";
import {
  validateInspectionAnalysis,
} from "./inspection-analysis.service.js";
import {
  decideInspection,
} from "./inspection-decision.service.js";

export async function processInspection(
  inspectionId: string,
) {
  const inspection = await prisma.inspection.findUnique({
    where: {
      id: inspectionId,
    },
  });

  if (!inspection) {
    throw new Error("Inspection not found");
  }

  if (inspection.type !== "INITIAL") {
    throw new Error(
      "Only initial inspections are supported right now",
    );
  }

  if (!inspection.videoPath) {
    throw new Error(
      "Inspection does not have a video",
    );
  }

  const videoBuffer =
    await downloadInspectionVideo(
      inspection.videoPath,
    );

  const base64Video =
    videoBuffer.toString("base64");

  const mimeType = getVideoMimeType(
    inspection.videoPath,
  );

  const rawAnalysis =
    await analyzeInspectionVideo(
      base64Video,
      mimeType,
    );

  const analysis =
    validateInspectionAnalysis(
      rawAnalysis,
    );

  const decision =
    decideInspection(analysis);

  const result = await prisma.$transaction(
    async (tx) => {
      const updatedInspection =
        await tx.inspection.update({
          where: {
            id: inspection.id,
          },
          data: {
            conditionScore:
              analysis.conditionScore,
            damageScore:
              analysis.damageScore,
            serialNumber:
              analysis.serialNumber,
            analysis: JSON.parse(
              JSON.stringify(analysis),
            ),
          },
        });

      if (decision.decision === "PASS") {
        await tx.item.update({
          where: {
            id: inspection.itemId,
          },
          data: {
            status: "AVAILABLE",
          },
        });
      }

      return updatedInspection;
    },
  );

  return {
    inspection: result,
    decision,
  };
}

function getVideoMimeType(
  videoPath: string,
) {
  const extension =
    videoPath
      .split(".")
      .pop()
      ?.toLowerCase();

  switch (extension) {
    case "mp4":
      return "video/mp4";

    case "mov":
      return "video/quicktime";

    case "webm":
      return "video/webm";

    default:
      throw new Error(
        `Unsupported video format: ${extension}`,
      );
  }
}