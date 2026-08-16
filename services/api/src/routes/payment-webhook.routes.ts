import {
  Router,
  type Router as ExpressRouter,
} from "express";

import {
  handleRazorpayWebhookController,
} from "../controllers/payment-webhook.controller.js";

const router: ExpressRouter = Router();

router.post(
  "/",
  handleRazorpayWebhookController,
);

export default router;