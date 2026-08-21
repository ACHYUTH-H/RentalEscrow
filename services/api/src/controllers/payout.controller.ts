import type { Response } from "express";
import type { AuthenticatedRequest } from "../middlewares/auth.middleware.js";

import {
  linkPayoutAccount,
  initiateTransfer,
  listTransfersForRental,
} from "../services/payout.service.js";
import type { LinkPayoutAccountInput } from "../validators/payout.validator.js";

export async function linkPayoutAccountController(
  req: AuthenticatedRequest,
  res: Response,
) {
  try {
    if (!req.user) {
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    const body = req.body as LinkPayoutAccountInput;

    const user = await linkPayoutAccount(
      req.user.id,
      body.razorpayLinkedAccountId,
    );

    return res.status(200).json({
      message: "Payout account linked",
      user,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "USER_NOT_FOUND") {
        return res.status(404).json({
          message: "User not found",
        });
      }

      if (error.message === "NOT_AN_OWNER") {
        return res.status(403).json({
          message:
            "Only owner accounts can link a payout account",
        });
      }
    }

    console.error("Link payout account error:", error);

    return res.status(500).json({
      message: "Unable to link payout account",
    });
  }
}

export async function processTransferController(
  req: AuthenticatedRequest,
  res: Response,
) {
  try {
    if (!req.user) {
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    if (
      req.user.role !== "OWNER" &&
      req.user.role !== "ADMIN"
    ) {
      return res.status(403).json({
        message:
          "Only the owner or an admin can process a transfer",
      });
    }

    const { id } = req.params;

    if (typeof id !== "string") {
      return res.status(400).json({
        message: "Invalid transfer ID",
      });
    }

    const transfer = await initiateTransfer(id);

    return res.status(200).json({
      message: "Transfer submitted to Razorpay",
      transfer,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "TRANSFER_NOT_FOUND") {
        return res.status(404).json({
          message: "Transfer not found",
        });
      }

      if (error.message === "TRANSFER_NOT_PENDING") {
        return res.status(409).json({
          message:
            "This transfer has already been submitted or resolved",
        });
      }
    }

    console.error("Process transfer error:", error);

    return res.status(500).json({
      message: "Unable to process transfer",
    });
  }
}

export async function listRentalTransfersController(
  req: AuthenticatedRequest,
  res: Response,
) {
  try {
    if (!req.user) {
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    const { id } = req.params;

    if (typeof id !== "string") {
      return res.status(400).json({
        message: "Invalid rental ID",
      });
    }

    const transfers = await listTransfersForRental(
      id,
      req.user.id,
    );

    return res.status(200).json({
      transfers,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "RENTAL_NOT_FOUND") {
        return res.status(404).json({
          message: "Rental not found",
        });
      }

      if (error.message === "NOT_RENTAL_PARTICIPANT") {
        return res.status(403).json({
          message:
            "You are not a participant in this rental",
        });
      }
    }

    console.error("List rental transfers error:", error);

    return res.status(500).json({
      message: "Unable to list transfers",
    });
  }
}
