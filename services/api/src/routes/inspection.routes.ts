import { Router } from "express";
import type { Router as ExpressRouter } from "express";

import {
  createInitialInspectionController,
  createReturnInspectionController,
  listRentalInspectionsController,
} from "../controllers/inspection.controller.js";

import { requireAuth } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { uploadVideo } from "../middlewares/upload.middleware.js";
import { createReturnInspectionSchema } from "../validators/inspection.validator.js";
import {
  analyzeInspectionController,
} from "../controllers/inspection-analysis.controller.js";
const router: ExpressRouter = Router();

router.post(
  "/items/:id/inspection",
  requireAuth,
  uploadVideo.single("video"),
  createInitialInspectionController,
);
router.post(
  "/inspections/:id/analyze",
  requireAuth,
  analyzeInspectionController,
);
router.post(
  "/rentals/:id/inspections/return",
  requireAuth,
  validate(createReturnInspectionSchema),
  createReturnInspectionController,
);
router.get(
  "/rentals/:id/inspections",
  requireAuth,
  listRentalInspectionsController,
);

export default router;