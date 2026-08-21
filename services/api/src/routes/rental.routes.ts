import {
  Router,
  type Router as ExpressRouter,
} from "express";

import { requireAuth } from "../middlewares/auth.middleware.js";

import {
  createRentalController,
  acceptRentalController,
  pickupRentalController,
  markRentalReturnedController,
} from "../controllers/rental.controller.js";

const router: ExpressRouter = Router();

router.post(
  "/",
  requireAuth,
  createRentalController,
);

router.patch(
  "/:id/accept",
  requireAuth,
  acceptRentalController,
);

router.patch(
  "/:id/pickup",
  requireAuth,
  pickupRentalController,
);

router.patch(
  "/:id/return",
  requireAuth,
  markRentalReturnedController,
);

export default router;