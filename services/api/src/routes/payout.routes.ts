import { Router, type Router as ExpressRouter } from "express";

import { requireAuth } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";

import {
  linkPayoutAccountController,
  processTransferController,
  listRentalTransfersController,
} from "../controllers/payout.controller.js";

import { linkPayoutAccountSchema } from "../validators/payout.validator.js";

const router: ExpressRouter = Router();

router.patch(
  "/users/me/payout-account",
  requireAuth,
  validate(linkPayoutAccountSchema),
  linkPayoutAccountController,
);

router.post(
  "/transfers/:id/process",
  requireAuth,
  processTransferController,
);

router.get(
  "/rentals/:id/transfers",
  requireAuth,
  listRentalTransfersController,
);

export default router;
