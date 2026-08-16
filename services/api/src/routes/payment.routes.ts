import {
  Router,
  type Router as ExpressRouter,
} from "express";

import { requireAuth } from "../middlewares/auth.middleware.js";

import {
  createRentalPaymentOrderController,
  verifyRentalPaymentController,
} from "../controllers/payment.controller.js";

const router: ExpressRouter = Router();

router.post(
  "/rentals/:id/order",
  requireAuth,
  createRentalPaymentOrderController,
);

export default router;