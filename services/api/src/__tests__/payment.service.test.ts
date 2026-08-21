import { jest } from "@jest/globals";
import crypto from "node:crypto";
import {
  prismaMock,
  resetPrismaMock,
} from "./mocks/prismaMock.js";

jest.unstable_mockModule("../lib/prisma.js", () => ({
  prisma: prismaMock,
}));

jest.unstable_mockModule("../lib/razorpay.js", () => ({
  razorpay: {},
}));

const { processRazorpayWebhook } = await import(
  "../services/payment.service.js"
);

function signedBody(payload: unknown) {
  const rawBody = Buffer.from(JSON.stringify(payload));
  const signature = crypto
    .createHmac(
      "sha256",
      process.env.RAZORPAY_WEBHOOK_SECRET as string,
    )
    .update(rawBody)
    .digest("hex");

  return { rawBody, signature };
}

beforeEach(() => {
  resetPrismaMock();
});

describe("processRazorpayWebhook — transfer events", () => {
  it("applies a transfer.processed event to the matching Transfer row", async () => {
    const { rawBody, signature } = signedBody({
      event: "transfer.processed",
      payload: {
        transfer: {
          entity: { id: "trf_test123" },
        },
      },
    });

    prismaMock.paymentEvent.findFirst.mockResolvedValue(null);
    prismaMock.transfer.findFirst.mockResolvedValue({
      id: "transfer-1",
      paymentId: "payment-1",
    } as never);
    prismaMock.transfer.update.mockResolvedValue({
      id: "transfer-1",
      paymentId: "payment-1",
      status: "PROCESSED",
    } as never);

    const result = await processRazorpayWebhook(
      rawBody,
      signature,
      "evt_transfer_1",
    );

    expect(prismaMock.transfer.update).toHaveBeenCalledWith({
      where: { id: "transfer-1" },
      data: { status: "PROCESSED", failureReason: null },
    });
    expect(prismaMock.paymentEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        paymentId: "payment-1",
        eventType: "razorpay:evt_transfer_1",
      }),
    });
    expect(result).toEqual(
      expect.objectContaining({ alreadyProcessed: false }),
    );
  });

  it("rejects a transfer webhook with no resolvable transfer entity", async () => {
    const { rawBody, signature } = signedBody({
      event: "transfer.failed",
      payload: {},
    });

    prismaMock.paymentEvent.findFirst.mockResolvedValue(null);

    await expect(
      processRazorpayWebhook(rawBody, signature, "evt_transfer_2"),
    ).rejects.toThrow("INVALID_WEBHOOK_PAYLOAD");
  });
});

describe("processRazorpayWebhook — generic fallback safety", () => {
  it("does not insert a PaymentEvent when the event can't be tied to a real payment", async () => {
    const { rawBody, signature } = signedBody({
      event: "payment.failed",
      payload: {
        payment: {
          entity: { id: "pay_unknown" },
        },
      },
    });

    prismaMock.paymentEvent.findFirst.mockResolvedValue(null);
    prismaMock.payment.findFirst.mockResolvedValue(null);

    const result = await processRazorpayWebhook(
      rawBody,
      signature,
      "evt_generic_1",
    );

    expect(prismaMock.paymentEvent.create).not.toHaveBeenCalled();
    expect(result).toEqual({
      alreadyProcessed: false,
      recorded: false,
    });
  });

  it("records a generic event once it resolves to a real payment", async () => {
    const { rawBody, signature } = signedBody({
      event: "payment.failed",
      payload: {
        payment: {
          entity: { id: "pay_test123" },
        },
      },
    });

    prismaMock.paymentEvent.findFirst.mockResolvedValue(null);
    prismaMock.payment.findFirst.mockResolvedValue({
      id: "payment-1",
    } as never);
    prismaMock.paymentEvent.create.mockResolvedValue({
      id: "event-1",
    } as never);

    await processRazorpayWebhook(
      rawBody,
      signature,
      "evt_generic_2",
    );

    expect(prismaMock.paymentEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        paymentId: "payment-1",
        eventType: "razorpay:evt_generic_2",
      }),
    });
  });
});
