import { prisma } from "../lib/prisma.js";
import { processInspection } from "../services/inspection-processing.service.js";
export async function analyzeInspectionController(req, res) {
    try {
        if (!req.user) {
            return res.status(401).json({
                message: "Authentication required",
            });
        }
        if (req.user.role !== "OWNER") {
            return res.status(403).json({
                message: "Only owners can analyze inspections",
            });
        }
        const { id } = req.params;
        if (typeof id !== "string") {
            return res.status(400).json({
                message: "Invalid inspection ID",
            });
        }
        const inspection = await prisma.inspection.findUnique({
            where: {
                id,
            },
            include: {
                item: true,
            },
        });
        if (!inspection) {
            return res.status(404).json({
                message: "Inspection not found",
            });
        }
        if (inspection.item.ownerId !==
            req.user.id) {
            return res.status(403).json({
                message: "You do not own this item",
            });
        }
        if (inspection.type !== "INITIAL") {
            return res.status(400).json({
                message: "Only initial inspections can be analyzed here",
            });
        }
        if (inspection.item.status !==
            "PENDING_INSPECTION") {
            return res.status(400).json({
                message: "Item must be pending inspection before analysis",
            });
        }
        const result = await processInspection(id);
        return res.status(200).json({
            message: "Inspection analyzed successfully",
            inspection: result.inspection,
            decision: result.decision,
        });
    }
    catch (error) {
        console.error("Analyze inspection error:", error);
        return res.status(500).json({
            message: error instanceof Error
                ? error.message
                : "Unable to analyze inspection",
        });
    }
}
//# sourceMappingURL=inspection-analysis.controller.js.map