import {
  Router,
  type Router as ExpressRouter,
} from "express";

import { requireAuth } from "../middlewares/auth.middleware.js";

import {
  createRentalController,
  acceptRentalController,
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
export default router;