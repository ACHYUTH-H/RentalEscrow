import type { Response } from "express";
import type { AuthenticatedRequest } from "../middlewares/auth.middleware.js";

import { evaluateRentalDamage } from "../services/ai.service.js";

export async function evaluateRentalDamageController(
  req: AuthenticatedRequest,
  res: Response,
) {
  try {
    if (!req.user) {
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    if (req.user.role !== "OWNER") {
      return res.status(403).json({
        message:
          "Only owners can request an AI damage evaluation",
      });
    }

    const { id } = req.params;

    if (typeof id !== "string") {
      return res.status(400).json({
        message: "Invalid rental ID",
      });
    }

    const result = await evaluateRentalDamage(
      id,
      req.user.id,
    );

    return res.status(200).json({
      message: "Damage evaluation complete",
      ...result,
    });
  } catch (error) {
    if (error instanceof Error) {
      switch (error.message) {
        case "RENTAL_NOT_FOUND":
          return res.status(404).json({
            message: "Rental not found",
          });

        case "NOT_RENTAL_OWNER":
          return res.status(403).json({
            message:
              "You do not own the item associated with this rental",
          });

        case "RENTAL_NOT_RETURNED":
          return res.status(409).json({
            message:
              "The item must have been returned before it can be evaluated",
          });

        case "INITIAL_INSPECTION_NOT_FOUND":
          return res.status(409).json({
            message:
              "No initial (pickup) inspection video was found for this item",
          });

        case "RETURN_INSPECTION_NOT_FOUND":
          return res.status(409).json({
            message:
              "No return inspection was found for this rental",
          });

        case "RETURN_EVIDENCE_NOT_FOUND":
          return res.status(409).json({
            message:
              "The return inspection has no evidence to compare",
          });
      }

      if (
        error.message.startsWith("UNTRUSTED_EVIDENCE_URL")
      ) {
        return res.status(400).json({
          message:
            "Return evidence must be hosted on this platform's storage",
        });
      }
    }

    console.error(
      "Evaluate rental damage error:",
      error,
    );

    return res.status(500).json({
      message: "Unable to evaluate rental damage",
    });
  }
}
