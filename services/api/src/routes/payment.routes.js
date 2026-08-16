import { Router, } from "express";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { createRentalPaymentOrderController, verifyRentalPaymentController, } from "../controllers/payment.controller.js";
const router = Router();
router.post("/rentals/:id/order", requireAuth, createRentalPaymentOrderController);
export default router;
//# sourceMappingURL=payment.routes.js.map