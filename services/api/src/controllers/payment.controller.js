import { createRentalPaymentOrder, verifyRentalPayment, } from "../services/payment.service.js";
export async function createRentalPaymentOrderController(req, res) {
    try {
        if (!req.user) {
            return res.status(401).json({
                message: "Authentication required",
            });
        }
        if (req.user.role !== "RENTER") {
            return res.status(403).json({
                message: "Only renters can create rental payments",
            });
        }
        const { id } = req.params;
        if (typeof id !== "string") {
            return res.status(400).json({
                message: "Invalid rental ID",
            });
        }
        const result = await createRentalPaymentOrder(id, req.user.id);
        return res.status(201).json({
            message: result.alreadyExists
                ? "Payment order already exists"
                : "Payment order created successfully",
            payment: result.payment,
            orderId: result.orderId,
            amount: result.amount,
            currency: result.currency,
        });
    }
    catch (error) {
        if (error instanceof Error) {
            if (error.message === "RENTAL_NOT_FOUND") {
                return res.status(404).json({
                    message: "Rental not found",
                });
            }
            if (error.message === "NOT_RENTAL_Renter") {
                return res.status(403).json({
                    message: "You are not the renter for this rental",
                });
            }
            if (error.message ===
                "RENTAL_NOT_ACCEPTED") {
                return res.status(409).json({
                    message: "Rental must be accepted before payment",
                });
            }
            if (error.message ===
                "INVALID_RENTAL_DATES") {
                return res.status(400).json({
                    message: "Rental dates are invalid",
                });
            }
        }
        console.error("Create rental payment order error:", error);
        return res.status(500).json({
            message: "Unable to create payment order",
        });
    }
}
export async function verifyRentalPaymentController(req, res) {
    try {
        if (!req.user) {
            return res.status(401).json({
                message: "Authentication required",
            });
        }
        if (req.user.role !== "RENTER") {
            return res.status(403).json({
                message: "Only renters can verify rental payments",
            });
        }
        const { id } = req.params;
        if (typeof id !== "string") {
            return res.status(400).json({
                message: "Invalid rental ID",
            });
        }
        const { razorpay_payment_id, razorpay_order_id, razorpay_signature, } = req.body;
        if (!razorpay_payment_id ||
            !razorpay_order_id ||
            !razorpay_signature) {
            return res.status(400).json({
                message: "razorpay_payment_id, razorpay_order_id and razorpay_signature are required",
            });
        }
        const payment = await verifyRentalPayment(id, req.user.id, razorpay_payment_id, razorpay_order_id, razorpay_signature);
        return res.status(200).json({
            message: "Payment signature verified successfully",
            payment,
        });
    }
    catch (error) {
        if (error instanceof Error) {
            switch (error.message) {
                case "RENTAL_NOT_FOUND":
                    return res.status(404).json({
                        message: "Rental not found",
                    });
                case "NOT_RENTAL_RENTER":
                    return res.status(403).json({
                        message: "You are not the renter for this rental",
                    });
                case "RENTAL_NOT_ACCEPTED":
                    return res.status(409).json({
                        message: "Rental must be accepted before payment",
                    });
                case "PAYMENT_NOT_FOUND":
                    return res.status(404).json({
                        message: "Payment not found",
                    });
                case "PAYMENT_ORDER_NOT_FOUND":
                    return res.status(409).json({
                        message: "Payment order has not been created",
                    });
                case "PAYMENT_ORDER_MISMATCH":
                    return res.status(400).json({
                        message: "Payment order does not match rental",
                    });
                case "INVALID_PAYMENT_SIGNATURE":
                    return res.status(400).json({
                        message: "Invalid payment signature",
                    });
            }
        }
        console.error("Verify rental payment error:", error);
        return res.status(500).json({
            message: "Unable to verify rental payment",
        });
    }
}
//# sourceMappingURL=payment.controller.js.map