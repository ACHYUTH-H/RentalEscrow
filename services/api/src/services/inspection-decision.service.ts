import type { InspectionAnalysis } from "./gemini.service.js";

export type InspectionDecision =
  | "PASS"
  | "REVIEW";

export interface InspectionDecisionResult {
  decision: InspectionDecision;
  reasons: string[];
}

export function decideInspection(
  analysis: InspectionAnalysis,
): InspectionDecisionResult {
  const reasons: string[] = [];

  if (!analysis.inspectionValid) {
    reasons.push(
      "The video does not provide sufficient evidence for inspection",
    );
  }

  if (!analysis.equipmentVisible) {
    reasons.push(
      "The physical rental equipment is not sufficiently visible",
    );
  }

  if (analysis.confidence < 0.8) {
    reasons.push(
      "AI inspection confidence is below the required threshold",
    );
  }

  if (analysis.conditionScore < 70) {
    reasons.push(
      "Condition score is below the minimum acceptable threshold",
    );
  }

  if (analysis.damageScore > 30) {
    reasons.push(
      "Damage score exceeds the maximum acceptable threshold",
    );
  }

  return {
    decision:
      reasons.length === 0
        ? "PASS"
        : "REVIEW",
    reasons,
  };
}