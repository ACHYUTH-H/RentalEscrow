import type { Response } from "express";
import type { AuthenticatedRequest } from "../middlewares/auth.middleware.js";

import {
  initiateDamageClaim,
  resolveDamageClaim,
  getDamageClaimById,
  listDamageClaimsForRental,
} from "../services/damage-claim.service.js";
import type {
  InitiateDamageClaimInput,
  ResolveDamageClaimInput,
} from "../validators/damage-claim.validator.js";
import { emitToRental } from "../lib/realtime.js";

export async function initiateDamageClaimController(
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
        message: "Only owners can file a damage claim",
      });
    }

    const { id } = req.params;

    if (typeof id !== "string") {
      return res.status(400).json({
        message: "Invalid rental ID",
      });
    }

    const body = req.body as InitiateDamageClaimInput;

    const damageClaim = await initiateDamageClaim({
      rentalId: id,
      ownerId: req.user.id,
      severity: body.severity,
      estimatedCost: body.estimatedCost,
      description: body.description,
    });

    return res.status(201).json({
      message: "Damage claim recorded",
      damageClaim,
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
              "A damage claim can only be filed once the item has been returned",
          });
      }
    }

    console.error("Initiate damage claim error:", error);

    return res.status(500).json({
      message: "Unable to file damage claim",
    });
  }
}

export async function resolveDamageClaimController(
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
          "Only the owner or an admin can resolve a damage claim",
      });
    }

    const { id } = req.params;

    if (typeof id !== "string") {
      return res.status(400).json({
        message: "Invalid damage claim ID",
      });
    }

    const body = req.body as ResolveDamageClaimInput;
    const resolverRole = req.user.role as "OWNER" | "ADMIN";

    const result = await resolveDamageClaim({
      claimId: id,
      resolverId: req.user.id,
      resolverRole,
      resolutionType: body.resolutionType,
      withheldAmount: body.withheldAmount,
      notes: body.notes,
    });

    emitToRental(
      result.damageClaim.rentalId,
      "rental:damage-claim",
      {
        rentalId: result.damageClaim.rentalId,
        damageClaim: result.damageClaim,
      },
    );
    emitToRental(
      result.damageClaim.rentalId,
      "rental:status",
      {
        rentalId: result.damageClaim.rentalId,
        status: result.rental.status,
      },
    );

    return res.status(200).json({
      message: "Damage claim resolved",
      damageClaim: result.damageClaim,
      payment: result.payment,
      rental: result.rental,
      settlement: result.settlement,
      transfer: result.transfer,
    });
  } catch (error) {
    if (error instanceof Error) {
      switch (error.message) {
        case "DAMAGE_CLAIM_NOT_FOUND":
          return res.status(404).json({
            message: "Damage claim not found",
          });

        case "DAMAGE_CLAIM_NOT_ACTIVE":
          return res.status(409).json({
            message:
              "This damage claim has already been resolved",
          });

        case "NOT_RENTAL_OWNER":
          return res.status(403).json({
            message:
              "You do not own the item associated with this rental",
          });

        case "RENTAL_NOT_RETURNED":
          return res.status(409).json({
            message:
              "The rental is not in a state that can be resolved",
          });

        case "PAYMENT_NOT_CAPTURED":
          return res.status(409).json({
            message:
              "No captured payment was found to settle for this rental",
          });

        case "PAYMENT_NOT_CHARGED":
          return res.status(409).json({
            message:
              "The captured payment has no provider payment ID to refund against",
          });

        case "INVALID_WITHHELD_AMOUNT":
          return res.status(400).json({
            message:
              "withheldAmount must be greater than 0 and less than the total escrow amount",
          });
      }
    }

    console.error("Resolve damage claim error:", error);

    return res.status(500).json({
      message: "Unable to resolve damage claim",
    });
  }
}

export async function getDamageClaimController(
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
        message: "Invalid damage claim ID",
      });
    }

    const damageClaim = await getDamageClaimById(
      id,
      req.user.id,
    );

    return res.status(200).json({
      damageClaim,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "DAMAGE_CLAIM_NOT_FOUND") {
        return res.status(404).json({
          message: "Damage claim not found",
        });
      }

      if (error.message === "NOT_RENTAL_PARTICIPANT") {
        return res.status(403).json({
          message:
            "You are not a participant in this rental",
        });
      }
    }

    console.error("Get damage claim error:", error);

    return res.status(500).json({
      message: "Unable to fetch damage claim",
    });
  }
}

export async function listDamageClaimsController(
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

    const damageClaims = await listDamageClaimsForRental(
      id,
      req.user.id,
    );

    return res.status(200).json({
      damageClaims,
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

    console.error("List damage claims error:", error);

    return res.status(500).json({
      message: "Unable to list damage claims",
    });
  }
}
