import { createRental, acceptRental, } from "../services/rental.service.js";
export async function createRentalController(req, res) {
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
        const { itemId, startDate, endDate, } = req.body;
        if (!itemId || !startDate || !endDate) {
            return res.status(400).json({
                message: "itemId, startDate and endDate are required",
            });
        }
        const parsedStartDate = new Date(startDate);
        const parsedEndDate = new Date(endDate);
        if (Number.isNaN(parsedStartDate.getTime()) ||
            Number.isNaN(parsedEndDate.getTime())) {
            return res.status(400).json({
                message: "startDate and endDate must be valid dates",
            });
        }
        const rental = await createRental({
            itemId,
            renterId: req.user.id,
            startDate: parsedStartDate,
            endDate: parsedEndDate,
        });
        return res.status(201).json({
            message: "Rental request created successfully",
            rental,
        });
    }
    catch (error) {
        if (error instanceof Error) {
            if (error.message === "ITEM_NOT_FOUND") {
                return res.status(404).json({
                    message: "Item not found",
                });
            }
            if (error.message ===
                "ITEM_NOT_AVAILABLE") {
                return res.status(409).json({
                    message: "Item is not available for rental",
                });
            }
            if (error.message ===
                "OWNER_CANNOT_RENT_OWN_ITEM") {
                return res.status(403).json({
                    message: "Owners cannot rent their own items",
                });
            }
            if (error.message ===
                "ITEM_ALREADY_BOOKED") {
                return res.status(409).json({
                    message: "Item is already booked for the requested period",
                });
            }
            if (error.message ===
                "INVALID_DATE_RANGE") {
                return res.status(400).json({
                    message: "endDate must be after startDate",
                });
            }
        }
        console.error("Create rental error:", error);
        return res.status(500).json({
            message: "Unable to create rental request",
        });
    }
}
export async function acceptRentalController(req, res) {
    try {
        if (!req.user) {
            return res.status(401).json({
                message: "Authentication required",
            });
        }
        if (req.user.role !== "OWNER") {
            return res.status(403).json({
                message: "Only owners can accept rental requests",
            });
        }
        const { id } = req.params;
        if (typeof id !== "string") {
            return res.status(400).json({
                message: "Invalid rental ID",
            });
        }
        const rental = await acceptRental(id, req.user.id);
        return res.status(200).json({
            message: "Rental request accepted successfully",
            rental,
        });
    }
    catch (error) {
        if (error instanceof Error) {
            if (error.message === "RENTAL_NOT_FOUND") {
                return res.status(404).json({
                    message: "Rental not found",
                });
            }
            if (error.message === "NOT_RENTAL_OWNER") {
                return res.status(403).json({
                    message: "You do not own the item associated with this rental",
                });
            }
            if (error.message === "RENTAL_NOT_REQUESTED") {
                return res.status(409).json({
                    message: "Only requested rentals can be accepted",
                });
            }
        }
        console.error("Accept rental error:", error);
        return res.status(500).json({
            message: "Unable to accept rental request",
        });
    }
}
//# sourceMappingURL=rental.controller.js.map