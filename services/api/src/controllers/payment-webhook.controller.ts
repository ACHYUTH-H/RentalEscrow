import type { Request, Response } from "express";

import {
  processRazorpayWebhook,
} from "../services/payment.service.js";
import { emitToRental } from "../lib/realtime.js";

export async function handleRazorpayWebhookController(
  req: Request,
  res: Response,
) {
  try {
    if (!Buffer.isBuffer(req.body)) {
      return res.status(400).json({
        message: "Invalid webhook body",
      });
    }

    const signature =
      req.headers["x-razorpay-signature"];

    const eventId =
      req.headers["x-razorpay-event-id"];

    if (
      typeof signature !== "string"
    ) {
      return res.status(400).json({
        message:
          "Missing Razorpay webhook signature",
      });
    }

    if (
      typeof eventId !== "string"
    ) {
      return res.status(400).json({
        message:
          "Missing Razorpay event ID",
      });
    }

    const result =
      await processRazorpayWebhook(
        req.body,
        signature,
        eventId,
      );

    if (
      "payment" in result &&
      result.payment &&
      "rentalId" in result.payment
    ) {
      emitToRental(
        result.payment.rentalId,
        "rental:status",
        {
          rentalId: result.payment.rentalId,
          status: "PAYMENT_HELD",
        },
      );
    }

    return res.status(200).json({
      message: "Webhook processed successfully",
      result,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (
        error.message ===
        "INVALID_WEBHOOK_SIGNATURE"
      ) {
        return res.status(400).json({
          message:
            "Invalid webhook signature",
        });
      }

      if (
        error.message ===
        "INVALID_WEBHOOK_PAYLOAD"
      ) {
        return res.status(400).json({
          message:
            "Invalid webhook payload",
        });
      }

      if (
        error.message ===
        "PAYMENT_NOT_FOUND"
      ) {
        return res.status(404).json({
          message: "Payment not found",
        });
      }
    }

    console.error(
      "Razorpay webhook error:",
      error,
    );

    return res.status(500).json({
      message: "Unable to process webhook",
    });
  }
}