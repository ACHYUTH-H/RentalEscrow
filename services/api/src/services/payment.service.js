import { PaymentProvider, PaymentStatus, PaymentType, RentalStatus, } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { razorpay } from "../lib/razorpay.js";
import crypto from "node:crypto";
export async function processRazorpayWebhook(rawBody, signature, eventId) {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!webhookSecret) {
        throw new Error("RAZORPAY_WEBHOOK_SECRET is not configured");
    }
    const expectedSignature = crypto
        .createHmac("sha256", webhookSecret)
        .update(rawBody)
        .digest("hex");
    const expectedBuffer = Buffer.from(expectedSignature);
    const receivedBuffer = Buffer.from(signature);
    if (expectedBuffer.length !==
        receivedBuffer.length ||
        !crypto.timingSafeEqual(expectedBuffer, receivedBuffer)) {
        throw new Error("INVALID_WEBHOOK_SIGNATURE");
    }
    let payload;
    try {
        payload = JSON.parse(rawBody.toString("utf8"));
    }
    catch {
        throw new Error("INVALID_WEBHOOK_PAYLOAD");
    }
    const eventType = payload.event;
    if (!eventType) {
        throw new Error("INVALID_WEBHOOK_PAYLOAD");
    }
    /*
     * Idempotency:
     *
     * Razorpay can deliver the same webhook more
     * than once. The event ID lets us recognize
     * that exact delivery.
     */
    const existingEvent = await prisma.paymentEvent.findFirst({
        where: {
            eventType: `razorpay:${eventId}`,
        },
    });
    if (existingEvent) {
        return {
            alreadyProcessed: true,
        };
    }
    /*
     * We currently care about payment.captured.
     * Other Razorpay events can be recorded without
     * changing escrow state.
     */
    if (eventType !== "payment.captured") {
        return prisma.paymentEvent.create({
            data: {
                paymentId: payload.payload?.payment?.entity
                    ?.id ?? "UNKNOWN",
                eventType: `razorpay:${eventId}`,
                payload,
            },
        });
    }
    const paymentEntity = payload.payload?.payment?.entity;
    if (!paymentEntity) {
        throw new Error("INVALID_WEBHOOK_PAYLOAD");
    }
    const razorpayOrderId = paymentEntity.order_id;
    const razorpayPaymentId = paymentEntity.id;
    if (!razorpayOrderId ||
        !razorpayPaymentId) {
        throw new Error("INVALID_WEBHOOK_PAYLOAD");
    }
    const payment = await prisma.payment.findFirst({
        where: {
            provider: PaymentProvider.RAZORPAY,
            providerOrderId: razorpayOrderId,
        },
    });
    if (!payment) {
        throw new Error("PAYMENT_NOT_FOUND");
    }
    return prisma.$transaction(async (tx) => {
        const alreadyRecorded = await tx.paymentEvent.findFirst({
            where: {
                eventType: `razorpay:${eventId}`,
            },
        });
        if (alreadyRecorded) {
            return {
                alreadyProcessed: true,
            };
        }
        const updatedPayment = await tx.payment.update({
            where: {
                id: payment.id,
            },
            data: {
                providerPaymentId: razorpayPaymentId,
                status: PaymentStatus.CAPTURED,
            },
        });
        await tx.paymentEvent.create({
            data: {
                paymentId: payment.id,
                eventType: `razorpay:${eventId}`,
                payload,
            },
        });
        await tx.rental.update({
            where: {
                id: payment.rentalId,
            },
            data: {
                status: RentalStatus.PAYMENT_HELD,
            },
        });
        await tx.rentalStatusHistory.create({
            data: {
                rentalId: payment.rentalId,
                status: RentalStatus.PAYMENT_HELD,
                note: "Rental payment captured by Razorpay",
            },
        });
        return {
            alreadyProcessed: false,
            payment: updatedPayment,
        };
    });
}
export async function createRentalPaymentOrder(rentalId, renterId) {
    const rental = await prisma.rental.findUnique({
        where: {
            id: rentalId,
        },
        include: {
            item: true,
        },
    });
    if (!rental) {
        throw new Error("RENTAL_NOT_FOUND");
    }
    if (rental.renterId !== renterId) {
        throw new Error("NOT_RENTAL_RENTER");
    }
    if (rental.status !== RentalStatus.ACCEPTED) {
        throw new Error("RENTAL_NOT_ACCEPTED");
    }
    const existingPayment = await prisma.payment.findFirst({
        where: {
            rentalId,
            type: PaymentType.RENTAL,
            status: {
                in: [
                    PaymentStatus.CREATED,
                    PaymentStatus.AUTHORIZED,
                    PaymentStatus.CAPTURED,
                ],
            },
        },
    });
    if (existingPayment) {
        return {
            payment: existingPayment,
            orderId: existingPayment.providerOrderId,
            alreadyExists: true,
        };
    }
    const start = rental.startDate.getTime();
    const end = rental.endDate.getTime();
    const days = Math.ceil((end - start) /
        (1000 * 60 * 60 * 24));
    if (days <= 0) {
        throw new Error("INVALID_RENTAL_DATES");
    }
    const rentalAmount = Number(rental.item.pricePerDay) * days;
    const amountInPaise = Math.round(rentalAmount * 100);
    const order = await razorpay.orders.create({
        amount: amountInPaise,
        currency: "INR",
        receipt: rentalId,
        notes: {
            rentalId,
            paymentType: PaymentType.RENTAL,
        },
    });
    const payment = await prisma.payment.create({
        data: {
            rentalId,
            provider: PaymentProvider.RAZORPAY,
            type: PaymentType.RENTAL,
            providerOrderId: order.id,
            amount: rentalAmount,
            currency: "INR",
            status: PaymentStatus.CREATED,
        },
    });
    return {
        payment,
        orderId: order.id,
        amount: amountInPaise,
        currency: "INR",
        alreadyExists: false,
    };
}
export async function verifyRentalPayment(rentalId, renterId, razorpayPaymentId, razorpayOrderId, razorpaySignature) {
    const rental = await prisma.rental.findUnique({
        where: {
            id: rentalId,
        },
    });
    if (!rental) {
        throw new Error("RENTAL_NOT_FOUND");
    }
    if (rental.renterId !== renterId) {
        throw new Error("NOT_RENTAL_RENTER");
    }
    if (rental.status !== RentalStatus.ACCEPTED) {
        throw new Error("RENTAL_NOT_ACCEPTED");
    }
    const payment = await prisma.payment.findFirst({
        where: {
            rentalId,
            type: PaymentType.RENTAL,
            provider: PaymentProvider.RAZORPAY,
        },
    });
    if (!payment) {
        throw new Error("PAYMENT_NOT_FOUND");
    }
    if (!payment.providerOrderId) {
        throw new Error("PAYMENT_ORDER_NOT_FOUND");
    }
    // IMPORTANT:
    // Use the order ID stored in our database.
    // Do not trust the order ID supplied by the client.
    if (payment.providerOrderId !== razorpayOrderId) {
        throw new Error("PAYMENT_ORDER_MISMATCH");
    }
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keySecret) {
        throw new Error("RAZORPAY_KEY_SECRET is not configured");
    }
    const generatedSignature = crypto
        .createHmac("sha256", keySecret)
        .update(`${payment.providerOrderId}|${razorpayPaymentId}`)
        .digest("hex");
    const signaturesMatch = crypto.timingSafeEqual(Buffer.from(generatedSignature), Buffer.from(razorpaySignature));
    if (!signaturesMatch) {
        throw new Error("INVALID_PAYMENT_SIGNATURE");
    }
    const result = await prisma.$transaction(async (tx) => {
        const updatedPayment = await tx.payment.update({
            where: {
                id: payment.id,
            },
            data: {
                providerPaymentId: razorpayPaymentId,
                status: PaymentStatus.AUTHORIZED,
            },
        });
        await tx.paymentEvent.create({
            data: {
                paymentId: payment.id,
                eventType: "payment.signature_verified",
                payload: {
                    razorpayPaymentId,
                    razorpayOrderId: payment.providerOrderId,
                },
            },
        });
        return updatedPayment;
    });
    return result;
}
//# sourceMappingURL=payment.service.js.map