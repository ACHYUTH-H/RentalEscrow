import { jest } from "@jest/globals";
import request from "supertest";
import crypto from "node:crypto";
import {
  prismaMock,
  resetPrismaMock,
} from "./mocks/prismaMock.js";

const OWNER_ID = "owner-1";
const RENTER_ID = "renter-1";
const ITEM_ID = "item-1";
const RENTAL_ID = "rental-1";

const TOKEN_TO_USER_ID: Record<string, string> = {
  "owner-token": OWNER_ID,
  "renter-token": RENTER_ID,
};

jest.unstable_mockModule("../lib/prisma.js", () => ({
  prisma: prismaMock,
}));

jest.unstable_mockModule("../lib/supabase.js", () => ({
  supabaseAdmin: {
    auth: {
      getUser: async (token: string) => {
        const id = TOKEN_TO_USER_ID[token];

        if (!id) {
          return {
            data: { user: null },
            error: new Error("invalid token"),
          };
        }

        return {
          data: { user: { id } },
          error: null,
        };
      },
    },
  },
}));

jest.unstable_mockModule("../lib/razorpay.js", () => ({
  razorpay: {
    orders: {
      create: async () => ({ id: "order_test123" }),
    },
  },
}));

const { default: app } = await import("../app.js");

function mockAuthenticatedUser(
  id: string,
  role: "RENTER" | "OWNER",
) {
  prismaMock.user.findUnique.mockImplementation((async (args: {
    where: { id: string };
  }) => {
    if (args.where.id !== id) {
      return null;
    }

    return {
      id,
      email: `${id}@example.com`,
      role,
    };
  }) as never);
}

describe("full rental lifecycle over HTTP", () => {
  beforeEach(() => {
    resetPrismaMock();
  });

  it("walks REQUESTED -> ACCEPTED -> PAYMENT_HELD (via webhook) -> PICKED_UP -> RETURNED", async () => {
    // 1. Renter creates the rental request.
    mockAuthenticatedUser(RENTER_ID, "RENTER");
    prismaMock.item.findUnique.mockResolvedValue({
      id: ITEM_ID,
      ownerId: OWNER_ID,
      status: "AVAILABLE",
      pricePerDay: 100,
    } as never);
    prismaMock.rental.findFirst.mockResolvedValue(null);
    prismaMock.rental.create.mockResolvedValue({
      id: RENTAL_ID,
      itemId: ITEM_ID,
      ownerId: OWNER_ID,
      renterId: RENTER_ID,
      status: "REQUESTED",
    } as never);

    const createResponse = await request(app)
      .post("/rentals")
      .set("Authorization", "Bearer renter-token")
      .send({
        itemId: ITEM_ID,
        startDate: "2026-01-01",
        endDate: "2026-01-05",
      });

    expect(createResponse.status).toBe(201);
    expect(createResponse.body.rental.status).toBe("REQUESTED");

    // 2. Owner accepts.
    mockAuthenticatedUser(OWNER_ID, "OWNER");
    prismaMock.rental.findUnique.mockResolvedValue({
      id: RENTAL_ID,
      itemId: ITEM_ID,
      ownerId: OWNER_ID,
      renterId: RENTER_ID,
      status: "REQUESTED",
      item: { id: ITEM_ID },
    } as never);
    prismaMock.rental.update.mockResolvedValue({
      id: RENTAL_ID,
      status: "ACCEPTED",
    } as never);

    const acceptResponse = await request(app)
      .patch(`/rentals/${RENTAL_ID}/accept`)
      .set("Authorization", "Bearer owner-token")
      .send();

    expect(acceptResponse.status).toBe(200);
    expect(acceptResponse.body.rental.status).toBe("ACCEPTED");

    // 3. Razorpay webhook reports payment.captured -> PAYMENT_HELD.
    const webhookPayload = {
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_test123",
            order_id: "order_test123",
          },
        },
      },
    };
    const rawBody = Buffer.from(JSON.stringify(webhookPayload));
    const signature = crypto
      .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET as string)
      .update(rawBody)
      .digest("hex");

    prismaMock.paymentEvent.findFirst.mockResolvedValue(null);
    prismaMock.payment.findFirst.mockResolvedValue({
      id: "payment-1",
      rentalId: RENTAL_ID,
      providerOrderId: "order_test123",
    } as never);
    prismaMock.payment.update.mockResolvedValue({
      id: "payment-1",
      status: "CAPTURED",
    } as never);
    prismaMock.rental.update.mockResolvedValue({
      id: RENTAL_ID,
      status: "PAYMENT_HELD",
    } as never);

    // supertest/superagent's own JSON serializer would otherwise
    // stringify a Buffer payload (corrupting the exact bytes the
    // signature was computed over), so send the identical text as a
    // string instead — it still arrives as a raw Buffer server-side
    // via express.raw().
    const webhookResponse = await request(app)
      .post("/payments/webhook")
      .set("x-razorpay-signature", signature)
      .set("x-razorpay-event-id", "evt_test123")
      .set("Content-Type", "application/json")
      .send(rawBody.toString("utf8"));

    expect(webhookResponse.status).toBe(200);
    expect(prismaMock.rental.update).toHaveBeenCalledWith({
      where: { id: RENTAL_ID },
      data: { status: "PAYMENT_HELD" },
    });

    // 4. Renter confirms pickup.
    mockAuthenticatedUser(RENTER_ID, "RENTER");
    prismaMock.rental.findUnique.mockResolvedValue({
      id: RENTAL_ID,
      renterId: RENTER_ID,
      status: "PAYMENT_HELD",
    } as never);
    prismaMock.rental.update.mockResolvedValue({
      id: RENTAL_ID,
      status: "PICKED_UP",
    } as never);

    const pickupResponse = await request(app)
      .patch(`/rentals/${RENTAL_ID}/pickup`)
      .set("Authorization", "Bearer renter-token")
      .send();

    expect(pickupResponse.status).toBe(200);
    expect(pickupResponse.body.rental.status).toBe("PICKED_UP");

    // 5. Renter marks the item returned.
    prismaMock.rental.findUnique.mockResolvedValue({
      id: RENTAL_ID,
      renterId: RENTER_ID,
      status: "PICKED_UP",
    } as never);
    prismaMock.rental.update.mockResolvedValue({
      id: RENTAL_ID,
      status: "RETURNED",
    } as never);

    const returnResponse = await request(app)
      .patch(`/rentals/${RENTAL_ID}/return`)
      .set("Authorization", "Bearer renter-token")
      .send();

    expect(returnResponse.status).toBe(200);
    expect(returnResponse.body.rental.status).toBe("RETURNED");
  });

  it("rejects pickup by someone who is not the renter", async () => {
    mockAuthenticatedUser(OWNER_ID, "OWNER");
    prismaMock.rental.findUnique.mockResolvedValue({
      id: RENTAL_ID,
      renterId: RENTER_ID,
      status: "PAYMENT_HELD",
    } as never);

    const response = await request(app)
      .patch(`/rentals/${RENTAL_ID}/pickup`)
      .set("Authorization", "Bearer owner-token")
      .send();

    expect(response.status).toBe(403);
  });

  it("rejects unauthenticated requests", async () => {
    const response = await request(app)
      .post("/rentals")
      .send({ itemId: ITEM_ID });

    expect(response.status).toBe(401);
  });
});
