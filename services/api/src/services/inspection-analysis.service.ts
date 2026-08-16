import type { InspectionAnalysis } from "./gemini.service.js";

export function validateInspectionAnalysis(
  analysis: InspectionAnalysis,
) {

if (
  typeof analysis.inspectionValid !== "boolean"
) {
  throw new Error(
    "Invalid inspection validity",
  );
}

if (
  typeof analysis.equipmentVisible !== "boolean"
) {
  throw new Error(
    "Invalid equipment visibility",
  );
}

if (
  analysis.inspectionValid &&
  !analysis.equipmentVisible
) {
  throw new Error(
    "Inspection cannot be valid when equipment is not visible",
  );
}
  if (
    !Number.isFinite(analysis.conditionScore) ||
    analysis.conditionScore < 0 ||
    analysis.conditionScore > 100
  ) {
    throw new Error("Invalid condition score");
  }

  if (
    !Number.isFinite(analysis.damageScore) ||
    analysis.damageScore < 0 ||
    analysis.damageScore > 100
  ) {
    throw new Error("Invalid damage score");
  }

  if (
    !Number.isFinite(analysis.confidence) ||
    analysis.confidence < 0 ||
    analysis.confidence > 1
  ) {
    throw new Error("Invalid confidence score");
  }

  if (!Array.isArray(analysis.damages)) {
    throw new Error("Invalid damages field");
  }

  for (const damage of analysis.damages) {
    if (
      !damage.type ||
      !damage.location ||
      !["minor", "moderate", "severe"].includes(
        damage.severity,
      )
    ) {
      throw new Error("Invalid damage entry");
    }
  }

  if (
    analysis.damageDetected !==
    (analysis.damages.length > 0)
  ) {
    throw new Error(
      "Damage detection does not match damage entries",
    );
  }

  if (!analysis.summary) {
    throw new Error("Inspection summary is required");
  }

  return analysis;
}