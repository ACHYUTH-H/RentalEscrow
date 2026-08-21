import type { AuthenticatedRequest } from "../middlewares/auth.middleware.js";
import type { Response } from "express";

import {
  createRental,
  acceptRental,
  pickupRental,
  markRentalReturned,
  listRentalsForUser,
  getRentalById,
} from "../services/rental.service.js";
import { cancelRentalWithRefundIfNeeded } from "../services/cancellation.service.js";
import { emitToRental } from "../lib/realtime.js";
import { createItemImageSignedUrl } from "../services/storage.service.js";

/**
 * Only the first image needs a signed URL for a card/detail
 * thumbnail — signing every image on every rental in a list would be
 * a lot of unnecessary Storage round-trips.
 */
async function withItemThumbnail<
  T extends { item: { images: { storagePath: string }[] } | null },
>(rental: T): Promise<T> {
  if (!rental.item || rental.item.images.length === 0) {
    return rental;
  }

  const [firstImage, ...restImages] = rental.item.images;

  const signedUrl = await createItemImageSignedUrl(
    firstImage!.storagePath,
  ).catch(() => undefined);

  return {
    ...rental,
    item: {
      ...rental.item,
      images: [{ ...firstImage, signedUrl }, ...restImages],
    },
  };
}

export async function listRentalsController(
  req: AuthenticatedRequest,
  res: Response,
) {
  if (!req.user) {
    return res.status(401).json({
      message: "Authentication required",
    });
  }

  const { asRenter, asOwner } = await listRentalsForUser(
    req.user.id,
  );

  const [asRenterWithThumbnails, asOwnerWithThumbnails] =
    await Promise.all([
      Promise.all(asRenter.map(withItemThumbnail)),
      Promise.all(asOwner.map(withItemThumbnail)),
    ]);

  return res.status(200).json({
    asRenter: asRenterWithThumbnails,
    asOwner: asOwnerWithThumbnails,
  });
}

export async function getRentalController(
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

    const rental = await getRentalById(id, req.user.id);
    const rentalWithThumbnail = await withItemThumbnail(rental);

    return res.status(200).json({ rental: rentalWithThumbnail });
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

    console.error("Get rental error:", error);

    return res.status(500).json({
      message: "Unable to fetch rental",
    });
  }
}

export async function createRentalController(
  req: AuthenticatedRequest,
  res: Response,
) {
  try {
    if (!req.user) {
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    if (req.user.role !== "RENTER") {
      return res.status(403).json({
        message: "Only renters can create rental requests",
      });
    }

    const {
      itemId,
      startDate,
      endDate,
    } = req.body;

    if (!itemId || !startDate || !endDate) {
      return res.status(400).json({
        message:
          "itemId, startDate and endDate are required",
      });
    }

    const parsedStartDate =
      new Date(startDate);

    const parsedEndDate =
      new Date(endDate);

    if (
      Number.isNaN(parsedStartDate.getTime()) ||
      Number.isNaN(parsedEndDate.getTime())
    ) {
      return res.status(400).json({
        message:
          "startDate and endDate must be valid dates",
      });
    }

    const rental = await createRental({
      itemId,
      renterId: req.user.id,
      startDate: parsedStartDate,
      endDate: parsedEndDate,
    });

    emitToRental(rental.id, "rental:status", {
      rentalId: rental.id,
      status: rental.status,
    });

    return res.status(201).json({
      message: "Rental request created successfully",
      rental,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "ITEM_NOT_FOUND") {
        return res.status(404).json({
          message: "Item not found",
        });
      }

      if (
        error.message ===
        "ITEM_NOT_AVAILABLE"
      ) {
        return res.status(409).json({
          message: "Item is not available for rental",
        });
      }

      if (
        error.message ===
        "OWNER_CANNOT_RENT_OWN_ITEM"
      ) {
        return res.status(403).json({
          message:
            "Owners cannot rent their own items",
        });
      }

      if (
        error.message ===
        "ITEM_ALREADY_BOOKED"
      ) {
        return res.status(409).json({
          message:
            "Item is already booked for the requested period",
        });
      }

      if (
        error.message ===
        "INVALID_DATE_RANGE"
      ) {
        return res.status(400).json({
          message:
            "endDate must be after startDate",
        });
      }
    }

    console.error("Create rental error:", error);

    return res.status(500).json({
      message: "Unable to create rental request",
    });
  }
}

export async function acceptRentalController(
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
          "Only owners can accept rental requests",
      });
    }

    const { id } = req.params;

    if (typeof id !== "string") {
      return res.status(400).json({
        message: "Invalid rental ID",
      });
    }

    const rental = await acceptRental(
      id,
      req.user.id,
    );

    emitToRental(rental.id, "rental:status", {
      rentalId: rental.id,
      status: rental.status,
    });

    return res.status(200).json({
      message: "Rental request accepted successfully",
      rental,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "RENTAL_NOT_FOUND") {
        return res.status(404).json({
          message: "Rental not found",
        });
      }

      if (error.message === "NOT_RENTAL_OWNER") {
        return res.status(403).json({
          message:
            "You do not own the item associated with this rental",
        });
      }

      if (error.message === "RENTAL_NOT_REQUESTED") {
        return res.status(409).json({
          message:
            "Only requested rentals can be accepted",
        });
      }
    }

    console.error("Accept rental error:", error);

    return res.status(500).json({
      message: "Unable to accept rental request",
    });
  }
}

export async function pickupRentalController(
  req: AuthenticatedRequest,
  res: Response,
) {
  try {
    if (!req.user) {
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    if (req.user.role !== "RENTER") {
      return res.status(403).json({
        message: "Only renters can confirm pickup",
      });
    }

    const { id } = req.params;

    if (typeof id !== "string") {
      return res.status(400).json({
        message: "Invalid rental ID",
      });
    }

    const rental = await pickupRental(id, req.user.id);

    emitToRental(rental.id, "rental:status", {
      rentalId: rental.id,
      status: rental.status,
    });

    return res.status(200).json({
      message: "Pickup confirmed successfully",
      rental,
    });
  } catch (error) {
    if (error instanceof Error) {
      switch (error.message) {
        case "RENTAL_NOT_FOUND":
          return res.status(404).json({
            message: "Rental not found",
          });

        case "NOT_RENTAL_RENTER":
          return res.status(403).json({
            message:
              "You are not the renter for this rental",
          });

        case "RENTAL_NOT_PAYMENT_HELD":
          return res.status(409).json({
            message:
              "Pickup can only be confirmed once payment is held in escrow",
          });
      }
    }

    console.error("Pickup rental error:", error);

    return res.status(500).json({
      message: "Unable to confirm pickup",
    });
  }
}

export async function markRentalReturnedController(
  req: AuthenticatedRequest,
  res: Response,
) {
  try {
    if (!req.user) {
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    if (req.user.role !== "RENTER") {
      return res.status(403).json({
        message: "Only renters can mark an item returned",
      });
    }

    const { id } = req.params;

    if (typeof id !== "string") {
      return res.status(400).json({
        message: "Invalid rental ID",
      });
    }

    const rental = await markRentalReturned(
      id,
      req.user.id,
    );

    emitToRental(rental.id, "rental:status", {
      rentalId: rental.id,
      status: rental.status,
    });

    return res.status(200).json({
      message: "Item marked as returned successfully",
      rental,
    });
  } catch (error) {
    if (error instanceof Error) {
      switch (error.message) {
        case "RENTAL_NOT_FOUND":
          return res.status(404).json({
            message: "Rental not found",
          });

        case "NOT_RENTAL_RENTER":
          return res.status(403).json({
            message:
              "You are not the renter for this rental",
          });

        case "RENTAL_NOT_PICKED_UP":
          return res.status(409).json({
            message:
              "Only picked-up rentals can be marked as returned",
          });
      }
    }

    console.error("Mark rental returned error:", error);

    return res.status(500).json({
      message: "Unable to mark item as returned",
    });
  }
}

export async function cancelRentalController(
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

    const result = await cancelRentalWithRefundIfNeeded(
      id,
      req.user.id,
    );

    emitToRental(result.rental.id, "rental:status", {
      rentalId: result.rental.id,
      status: result.rental.status,
    });

    return res.status(200).json({
      message: result.payment
        ? result.alreadyRefunded
          ? "Rental cancelled — payment was already refunded"
          : "Rental cancelled and payment refunded"
        : "Rental cancelled successfully",
      rental: result.rental,
      payment: result.payment,
    });
  } catch (error) {
    if (error instanceof Error) {
      switch (error.message) {
        case "RENTAL_NOT_FOUND":
          return res.status(404).json({
            message: "Rental not found",
          });

        case "NOT_RENTAL_PARTICIPANT":
          return res.status(403).json({
            message:
              "You are not a participant in this rental",
          });

        case "RENTAL_NOT_CANCELLABLE":
          return res.status(409).json({
            message:
              "This rental can no longer be cancelled",
          });

        case "PAYMENT_NOT_CAPTURED":
          return res.status(409).json({
            message:
              "No captured payment was found to refund for this rental",
          });

        case "PAYMENT_NOT_CHARGED":
          return res.status(409).json({
            message:
              "The captured payment has no provider payment ID to refund against",
          });
      }
    }

    console.error("Cancel rental error:", error);

    return res.status(500).json({
      message: "Unable to cancel rental",
    });
  }
}