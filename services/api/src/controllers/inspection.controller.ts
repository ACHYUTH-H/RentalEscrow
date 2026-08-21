import { randomUUID } from "node:crypto";
import type { Response } from "express";
import type { AuthenticatedRequest } from "../middlewares/auth.middleware.js";

import { prisma } from "../lib/prisma.js";

import {
  createInspection,
  createReturnInspection,
  listInspectionsForRental,
} from "../services/inspection.service.js";

import {
  uploadInspectionVideo,
  deleteInspectionVideo,
} from "../services/storage.service.js";
import { emitToRental } from "../lib/realtime.js";
import type { CreateReturnInspectionInput } from "../validators/inspection.validator.js";

export async function createInitialInspectionController(
  req: AuthenticatedRequest,
  res: Response,
) {
  let uploadedVideoPath: string | null = null;

  try {
    if (!req.user) {
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    if (req.user.role !== "OWNER") {
      return res.status(403).json({
        message: "Only owners can create inspections",
      });
    }

    const { id } = req.params;

    if (typeof id !== "string") {
      return res.status(400).json({
        message: "Invalid item ID",
      });
    }

    const item = await prisma.item.findUnique({
      where: {
        id,
      },
    });

    if (!item) {
      return res.status(404).json({
        message: "Item not found",
      });
    }

    if (item.ownerId !== req.user.id) {
      return res.status(403).json({
        message: "You do not own this item",
      });
    }

    if (item.status !== "DRAFT") {
      return res.status(400).json({
        message:
          "Initial inspection can only be created for draft items",
      });
    }

    if (!req.file) {
      return res.status(400).json({
        message: "Inspection video is required",
      });
    }

    const extension =
      req.file.originalname
        .split(".")
        .pop()
        ?.toLowerCase() || "mp4";

    const videoPath =
      `${req.user.id}/${id}/${randomUUID()}.${extension}`;

    uploadedVideoPath = videoPath;

    await uploadInspectionVideo(
      req.file.buffer,
      videoPath,
      req.file.mimetype,
    );

    const inspection = await createInspection({
      itemId: id,
      type: "INITIAL",
      videoPath,
    });

    return res.status(201).json({
      message: "Initial inspection created successfully",
      inspection,
    });
  } catch (error) {
    console.error(
      "Create initial inspection error:",
      error,
    );

    if (uploadedVideoPath) {
      try {
        await deleteInspectionVideo(
          uploadedVideoPath,
        );
      } catch (cleanupError) {
        console.error(
          "Inspection video cleanup failed:",
          cleanupError,
        );
      }
    }

    return res.status(500).json({
      message: "Unable to create initial inspection",
    });
  }
}

export async function createReturnInspectionController(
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
          "Only owners can submit a return inspection",
      });
    }

    const { id } = req.params;

    if (typeof id !== "string") {
      return res.status(400).json({
        message: "Invalid rental ID",
      });
    }

    const body = req.body as CreateReturnInspectionInput;

    const result = await createReturnInspection({
      rentalId: id,
      ownerId: req.user.id,
      conditionScore: body.conditionScore,
      damageDetected: body.damageDetected,
      evidenceUrls: body.evidenceUrls,
      notes: body.notes,
    });

    if (result.rental) {
      emitToRental(id, "rental:status", {
        rentalId: id,
        status: result.rental.status,
      });
    }

    if (result.damageClaim) {
      emitToRental(id, "rental:damage-claim", {
        rentalId: id,
        damageClaim: result.damageClaim,
      });
    }

    return res.status(201).json({
      message: result.damageClaim
        ? "Return inspection recorded — damage detected, a claim has been opened and escrow is held pending resolution"
        : "Return inspection recorded — no damage detected, rental completed and escrow release recorded",
      inspection: result.inspection,
      rental: result.rental,
      payment: result.payment,
      damageClaim: result.damageClaim,
      transfer: result.transfer,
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
              "A return inspection can only be submitted once the item has been returned",
          });

        case "RETURN_INSPECTION_ALREADY_EXISTS":
          return res.status(409).json({
            message:
              "A return inspection has already been submitted for this rental",
          });

        case "PAYMENT_NOT_CAPTURED":
          return res.status(409).json({
            message:
              "No captured payment was found to release for this rental",
          });
      }
    }

    console.error(
      "Create return inspection error:",
      error,
    );

    return res.status(500).json({
      message: "Unable to record return inspection",
    });
  }
}

export async function listRentalInspectionsController(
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

    const inspections = await listInspectionsForRental(
      id,
      req.user.id,
    );

    return res.status(200).json({
      inspections,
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

    console.error(
      "List rental inspections error:",
      error,
    );

    return res.status(500).json({
      message: "Unable to list rental inspections",
    });
  }
}