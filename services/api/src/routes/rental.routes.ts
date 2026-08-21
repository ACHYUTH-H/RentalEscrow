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
  cancelRentalController,
  listRentalsController,
  getRentalController,
} from "../controllers/rental.controller.js";

const router: ExpressRouter = Router();

router.get(
  "/",
  requireAuth,
  listRentalsController,
);

router.get(
  "/:id",
  requireAuth,
  getRentalController,
);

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

router.post(
  "/:id/cancel",
  requireAuth,
  cancelRentalController,
);

export default router;