import {
  Router,
  type Router as ExpressRouter,
} from "express";

import { requireAuth } from "../middlewares/auth.middleware.js";
import { paymentRateLimiter } from "../middlewares/rate-limit.middleware.js";

import {
  createRentalPaymentOrderController,
  verifyRentalPaymentController,
} from "../controllers/payment.controller.js";

const router: ExpressRouter = Router();

router.post(
  "/rentals/:id/order",
  requireAuth,
  paymentRateLimiter,
  createRentalPaymentOrderController,
);

router.post(
  "/rentals/:id/verify",
  requireAuth,
  paymentRateLimiter,
  verifyRentalPaymentController,
);

export default router;