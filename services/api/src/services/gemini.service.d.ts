export interface InspectionAnalysis {
    inspectionValid: boolean;
    equipmentVisible: boolean;
    conditionScore: number;
    damageScore: number;
    serialNumber: string | null;
    damageDetected: boolean;
    damages: Array<{
        type: string;
        severity: "minor" | "moderate" | "severe";
        location: string;
    }>;
    summary: string;
    confidence: number;
}
export declare function analyzeInspectionVideo(videoBase64: string, mimeType: string): Promise<InspectionAnalysis>;
//# sourceMappingURL=gemini.service.d.ts.map