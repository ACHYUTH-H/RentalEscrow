import { Router, } from "express";
import { handleRazorpayWebhookController, } from "../controllers/payment-webhook.controller.js";
const router = Router();
router.post("/", handleRazorpayWebhookController);
export default router;
//# sourceMappingURL=payment-webhook.routes.js.map