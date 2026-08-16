import type { InspectionAnalysis } from "./gemini.service.js";
export type InspectionDecision = "PASS" | "REVIEW";
export interface InspectionDecisionResult {
    decision: InspectionDecision;
    reasons: string[];
}
export declare function decideInspection(analysis: InspectionAnalysis): InspectionDecisionResult;
//# sourceMappingURL=inspection-decision.service.d.ts.map