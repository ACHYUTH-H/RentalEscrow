import { jest } from "@jest/globals";
import {
  prismaMock,
  resetPrismaMock,
} from "./mocks/prismaMock.js";

const transferMock = jest.fn(async () => ({
  entity: "collection",
  count: 1,
  items: [{ id: "trf_test123" }],
}));

jest.unstable_mockModule("../lib/prisma.js", () => ({
  prisma: prismaMock,
}));

jest.unstable_mockModule("../lib/razorpay.js", () => ({
  razorpay: {
    payments: {
      transfer: transferMock,
    },
  },
}));

const {
  payoutsEnabled,
  createPendingTransferWithinTransaction,
  initiateTransfer,
  applyTransferWebhookEvent,
  linkPayoutAccount,
} = await import("../services/payout.service.js");

const RENTAL_ID = "rental-1";
const PAYMENT_ID = "payment-1";
const OWNER_ID = "owner-1";
const TRANSFER_ID = "transfer-1";

const ORIGINAL_ENV = process.env.RAZORPAY_PAYOUTS_ENABLED;

beforeEach(() => {
  resetPrismaMock();
  transferMock.mockClear();
});

afterEach(() => {
  if (ORIGINAL_ENV === undefined) {
    delete process.env.RAZORPAY_PAYOUTS_ENABLED;
  } else {
    process.env.RAZORPAY_PAYOUTS_ENABLED = ORIGINAL_ENV;
  }
});

describe("payoutsEnabled", () => {
  it("defaults to disabled", () => {
    delete process.env.RAZORPAY_PAYOUTS_ENABLED;
    expect(payoutsEnabled()).toBe(false);
  });

  it("is enabled only by the exact string 'true'", () => {
    process.env.RAZORPAY_PAYOUTS_ENABLED = "true";
    expect(payoutsEnabled()).toBe(true);

    process.env.RAZORPAY_PAYOUTS_ENABLED = "1";
    expect(payoutsEnabled()).toBe(false);
  });
});

describe("createPendingTransferWithinTransaction", () => {
  it("does not create a transfer for a non-positive amount", async () => {
    const result = await createPendingTransferWithinTransaction(
      prismaMock,
      {
        rentalId: RENTAL_ID,
        paymentId: PAYMENT_ID,
        recipientId: OWNER_ID,
        amount: 0,
      },
    );

    expect(result).toBeNull();
    expect(prismaMock.transfer.create).not.toHaveBeenCalled();
  });

  it("creates a PENDING transfer for a positive amount", async () => {
    prismaMock.transfer.create.mockResolvedValue({
      id: TRANSFER_ID,
      status: "PENDING",
    } as never);

    const result = await createPendingTransferWithinTransaction(
      prismaMock,
      {
        rentalId: RENTAL_ID,
        paymentId: PAYMENT_ID,
        recipientId: OWNER_ID,
        amount: 250,
      },
    );

    expect(result?.status).toBe("PENDING");
    expect(prismaMock.transfer.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        rentalId: RENTAL_ID,
        amount: 250,
        status: "PENDING",
      }),
    });
  });
});

describe("initiateTransfer", () => {
  it("rejects a transfer that is not PENDING", async () => {
    prismaMock.transfer.findUnique.mockResolvedValue({
      id: TRANSFER_ID,
      status: "PROCESSING",
      recipient: {},
      payment: {},
    } as never);

    await expect(
      initiateTransfer(TRANSFER_ID),
    ).rejects.toThrow("TRANSFER_NOT_PENDING");
  });

  it("fails fast when the owner has no linked Route account", async () => {
    prismaMock.transfer.findUnique.mockResolvedValue({
      id: TRANSFER_ID,
      status: "PENDING",
      amount: 250,
      recipient: { razorpayLinkedAccountId: null },
      payment: { providerPaymentId: "pay_test123" },
    } as never);
    prismaMock.transfer.update.mockResolvedValue({
      id: TRANSFER_ID,
      status: "FAILED",
    } as never);

    const result = await initiateTransfer(TRANSFER_ID);

    expect(transferMock).not.toHaveBeenCalled();
    expect(prismaMock.transfer.update).toHaveBeenCalledWith({
      where: { id: TRANSFER_ID },
      data: expect.objectContaining({
        status: "FAILED",
        failureReason: expect.stringContaining("linked"),
      }),
    });
    expect(result.status).toBe("FAILED");
  });

  it("submits the transfer to Razorpay and moves to PROCESSING", async () => {
    prismaMock.transfer.findUnique.mockResolvedValue({
      id: TRANSFER_ID,
      status: "PENDING",
      amount: 250,
      rentalId: RENTAL_ID,
      recipient: { razorpayLinkedAccountId: "acc_test123" },
      payment: { providerPaymentId: "pay_test123" },
    } as never);
    prismaMock.transfer.update.mockResolvedValue({
      id: TRANSFER_ID,
      status: "PROCESSING",
      providerTransferId: "trf_test123",
    } as never);

    const result = await initiateTransfer(TRANSFER_ID);

    expect(transferMock).toHaveBeenCalledWith(
      "pay_test123",
      {
        transfers: [
          expect.objectContaining({
            account: "acc_test123",
            amount: 25000,
            currency: "INR",
          }),
        ],
      },
    );
    expect(result.status).toBe("PROCESSING");
    expect(prismaMock.transfer.update).toHaveBeenCalledWith({
      where: { id: TRANSFER_ID },
      data: {
        status: "PROCESSING",
        providerTransferId: "trf_test123",
      },
    });
  });

  it("marks the transfer FAILED when the Razorpay call throws", async () => {
    transferMock.mockImplementationOnce(async () => {
      throw new Error("network error");
    });
    prismaMock.transfer.findUnique.mockResolvedValue({
      id: TRANSFER_ID,
      status: "PENDING",
      amount: 250,
      recipient: { razorpayLinkedAccountId: "acc_test123" },
      payment: { providerPaymentId: "pay_test123" },
    } as never);
    prismaMock.transfer.update.mockResolvedValue({
      id: TRANSFER_ID,
      status: "FAILED",
      failureReason: "network error",
    } as never);

    const result = await initiateTransfer(TRANSFER_ID);

    expect(result.status).toBe("FAILED");
    expect(prismaMock.transfer.update).toHaveBeenCalledWith({
      where: { id: TRANSFER_ID },
      data: {
        status: "FAILED",
        failureReason: "network error",
      },
    });
  });
});

describe("applyTransferWebhookEvent", () => {
  it("throws when no transfer matches the provider transfer ID", async () => {
    prismaMock.transfer.findFirst.mockResolvedValue(null);

    await expect(
      applyTransferWebhookEvent("trf_unknown", "processed"),
    ).rejects.toThrow("TRANSFER_NOT_FOUND");
  });

  it("maps processed/failed/reversed to the right TransferStatus", async () => {
    prismaMock.transfer.findFirst.mockResolvedValue({
      id: TRANSFER_ID,
    } as never);
    prismaMock.transfer.update.mockResolvedValue({
      id: TRANSFER_ID,
      status: "PROCESSED",
    } as never);

    await applyTransferWebhookEvent("trf_test123", "processed");

    expect(prismaMock.transfer.update).toHaveBeenCalledWith({
      where: { id: TRANSFER_ID },
      data: { status: "PROCESSED", failureReason: null },
    });
  });
});

describe("linkPayoutAccount", () => {
  it("rejects a non-owner", async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: OWNER_ID,
      role: "RENTER",
    } as never);

    await expect(
      linkPayoutAccount(OWNER_ID, "acc_test123"),
    ).rejects.toThrow("NOT_AN_OWNER");
  });

  it("stores the linked account ID for an owner", async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: OWNER_ID,
      role: "OWNER",
    } as never);
    prismaMock.user.update.mockResolvedValue({
      id: OWNER_ID,
      razorpayLinkedAccountId: "acc_test123",
    } as never);

    const user = await linkPayoutAccount(
      OWNER_ID,
      "acc_test123",
    );

    expect(user.razorpayLinkedAccountId).toBe("acc_test123");
  });
});
