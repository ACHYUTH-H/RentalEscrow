import { randomUUID } from "node:crypto";
import { prisma } from "../lib/prisma.js";
import { createInspection, } from "../services/inspection.service.js";
import { uploadInspectionVideo, deleteInspectionVideo, } from "../services/storage.service.js";
export async function createInitialInspectionController(req, res) {
    let uploadedVideoPath = null;
    try {
        if (!req.user) {
            return res.status(401).json({
                message: "Authentication required",
            });
        }
        if (req.user.role !== "OWNER") {
            return res.status(403).json({
                message: "Only owners can create inspections",
            });
        }
        const { id } = req.params;
        if (typeof id !== "string") {
            return res.status(400).json({
                message: "Invalid item ID",
            });
        }
        const item = await prisma.item.findUnique({
            where: {
                id,
            },
        });
        if (!item) {
            return res.status(404).json({
                message: "Item not found",
            });
        }
        if (item.ownerId !== req.user.id) {
            return res.status(403).json({
                message: "You do not own this item",
            });
        }
        if (item.status !== "DRAFT") {
            return res.status(400).json({
                message: "Initial inspection can only be created for draft items",
            });
        }
        if (!req.file) {
            return res.status(400).json({
                message: "Inspection video is required",
            });
        }
        const extension = req.file.originalname
            .split(".")
            .pop()
            ?.toLowerCase() || "mp4";
        const videoPath = `${req.user.id}/${id}/${randomUUID()}.${extension}`;
        uploadedVideoPath = videoPath;
        await uploadInspectionVideo(req.file.buffer, videoPath, req.file.mimetype);
        const inspection = await createInspection({
            itemId: id,
            type: "INITIAL",
            videoPath,
        });
        return res.status(201).json({
            message: "Initial inspection created successfully",
            inspection,
        });
    }
    catch (error) {
        console.error("Create initial inspection error:", error);
        if (uploadedVideoPath) {
            try {
                await deleteInspectionVideo(uploadedVideoPath);
            }
            catch (cleanupError) {
                console.error("Inspection video cleanup failed:", cleanupError);
            }
        }
        return res.status(500).json({
            message: "Unable to create initial inspection",
        });
    }
}
//# sourceMappingURL=inspection.controller.js.map