import { Router } from "express";
import { createInitialInspectionController, } from "../controllers/inspection.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { uploadVideo } from "../middlewares/upload.middleware.js";
import { analyzeInspectionController, } from "../controllers/inspection-analysis.controller.js";
const router = Router();
router.post("/items/:id/inspection", requireAuth, uploadVideo.single("video"), createInitialInspectionController);
router.post("/inspections/:id/analyze", requireAuth, analyzeInspectionController);
export default router;
//# sourceMappingURL=inspection.routes.js.map