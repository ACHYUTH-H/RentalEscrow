import { Router, type Router as ExpressRouter } from "express";

import { requireAuth } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";

import {
  initiateDamageClaimController,
  resolveDamageClaimController,
  getDamageClaimController,
  listDamageClaimsController,
} from "../controllers/damage-claim.controller.js";

import {
  initiateDamageClaimSchema,
  resolveDamageClaimSchema,
} from "../validators/damage-claim.validator.js";

const router: ExpressRouter = Router();

router.post(
  "/rentals/:id/damage-claims",
  requireAuth,
  validate(initiateDamageClaimSchema),
  initiateDamageClaimController,
);

router.get(
  "/rentals/:id/damage-claims",
  requireAuth,
  listDamageClaimsController,
);

router.get(
  "/damage-claims/:id",
  requireAuth,
  getDamageClaimController,
);

router.patch(
  "/damage-claims/:id/resolve",
  requireAuth,
  validate(resolveDamageClaimSchema),
  resolveDamageClaimController,
);

export default router;
