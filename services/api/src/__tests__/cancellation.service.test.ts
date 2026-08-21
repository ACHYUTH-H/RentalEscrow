import { jest } from "@jest/globals";
import {
  prismaMock,
  resetPrismaMock,
} from "./mocks/prismaMock.js";

const refundMock = jest.fn(async () => ({ id: "rfnd_test123" }));

jest.unstable_mockModule("../lib/prisma.js", () => ({
  prisma: prismaMock,
}));

jest.unstable_mockModule("../lib/razorpay.js", () => ({
  razorpay: {
    payments: {
      refund: refundMock,
    },
  },
}));

const { cancelRentalWithRefundIfNeeded } = await import(
  "../services/cancellation.service.js"
);

const ITEM_ID = "item-1";
const OWNER_ID = "owner-1";
const RENTER_ID = "renter-1";
const RENTAL_ID = "rental-1";

function baseRental(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: RENTAL_ID,
    itemId: ITEM_ID,
    ownerId: OWNER_ID,
    renterId: RENTER_ID,
    status: "REQUESTED",
    item: { id: ITEM_ID },
    ...overrides,
  };
}

beforeEach(() => {
  resetPrismaMock();
  refundMock.mockClear();
});

describe("cancelRentalWithRefundIfNeeded", () => {
  it("cancels a REQUESTED rental with no refund involved", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental() as never,
    );
    prismaMock.rental.update.mockResolvedValue(
      baseRental({ status: "CANCELLED" }) as never,
    );

    const result = await cancelRentalWithRefundIfNeeded(
      RENTAL_ID,
      RENTER_ID,
    );

    expect(result.rental.status).toBe("CANCELLED");
    expect(result.payment).toBeNull();
    expect(refundMock).not.toHaveBeenCalled();
  });

  it("issues a full Razorpay refund when cancelling a PAYMENT_HELD rental", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental({ status: "PAYMENT_HELD" }) as never,
    );
    prismaMock.payment.findFirst.mockResolvedValue({
      id: "payment-1",
      status: "CAPTURED",
      amount: 400,
      providerPaymentId: "pay_test123",
    } as never);
    prismaMock.payment.update.mockResolvedValue({
      id: "payment-1",
      status: "REFUNDED",
    } as never);
    prismaMock.rental.update.mockResolvedValue(
      baseRental({ status: "CANCELLED" }) as never,
    );

    const result = await cancelRentalWithRefundIfNeeded(
      RENTAL_ID,
      OWNER_ID,
    );

    expect(refundMock).toHaveBeenCalledWith(
      "pay_test123",
      expect.objectContaining({ amount: 40000 }),
    );
    expect(result.payment?.status).toBe("REFUNDED");
    expect(result.alreadyRefunded).toBe(false);
    expect(result.rental.status).toBe("CANCELLED");
    expect(prismaMock.rentalStatusHistory.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        status: "CANCELLED",
        note: "Rental cancelled by owner",
      }),
    });
  });

  it("does not double-refund a rental whose payment was already refunded", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental({ status: "PAYMENT_HELD" }) as never,
    );
    prismaMock.payment.findFirst.mockResolvedValue({
      id: "payment-1",
      status: "REFUNDED",
      amount: 400,
      providerPaymentId: "pay_test123",
    } as never);
    prismaMock.rental.update.mockResolvedValue(
      baseRental({ status: "CANCELLED" }) as never,
    );

    const result = await cancelRentalWithRefundIfNeeded(
      RENTAL_ID,
      RENTER_ID,
    );

    expect(refundMock).not.toHaveBeenCalled();
    expect(result.alreadyRefunded).toBe(true);
  });

  it("rejects cancelling a rental that has already been picked up", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental({ status: "PICKED_UP" }) as never,
    );

    await expect(
      cancelRentalWithRefundIfNeeded(RENTAL_ID, RENTER_ID),
    ).rejects.toThrow("RENTAL_NOT_CANCELLABLE");

    expect(refundMock).not.toHaveBeenCalled();
    expect(prismaMock.rental.update).not.toHaveBeenCalled();
  });
});
