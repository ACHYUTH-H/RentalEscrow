import { Router, type Router as ExpressRouter } from "express";

import { requireAuth } from "../middlewares/auth.middleware.js";
import { evaluateRentalDamageController } from "../controllers/ai.controller.js";

const router: ExpressRouter = Router();

router.post(
  "/rentals/:id/ai/evaluate-damage",
  requireAuth,
  evaluateRentalDamageController,
);

export default router;
