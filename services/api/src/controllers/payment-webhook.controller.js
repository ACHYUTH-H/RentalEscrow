import { processRazorpayWebhook, } from "../services/payment.service.js";
export async function handleRazorpayWebhookController(req, res) {
    try {
        if (!Buffer.isBuffer(req.body)) {
            return res.status(400).json({
                message: "Invalid webhook body",
            });
        }
        const signature = req.headers["x-razorpay-signature"];
        const eventId = req.headers["x-razorpay-event-id"];
        if (typeof signature !== "string") {
            return res.status(400).json({
                message: "Missing Razorpay webhook signature",
            });
        }
        if (typeof eventId !== "string") {
            return res.status(400).json({
                message: "Missing Razorpay event ID",
            });
        }
        const result = await processRazorpayWebhook(req.body, signature, eventId);
        return res.status(200).json({
            message: "Webhook processed successfully",
            result,
        });
    }
    catch (error) {
        if (error instanceof Error) {
            if (error.message ===
                "INVALID_WEBHOOK_SIGNATURE") {
                return res.status(400).json({
                    message: "Invalid webhook signature",
                });
            }
            if (error.message ===
                "INVALID_WEBHOOK_PAYLOAD") {
                return res.status(400).json({
                    message: "Invalid webhook payload",
                });
            }
            if (error.message ===
                "PAYMENT_NOT_FOUND") {
                return res.status(404).json({
                    message: "Payment not found",
                });
            }
        }
        console.error("Razorpay webhook error:", error);
        return res.status(500).json({
            message: "Unable to process webhook",
        });
    }
}
//# sourceMappingURL=payment-webhook.controller.js.map