import { jest } from "@jest/globals";
import {
  prismaMock,
  resetPrismaMock,
} from "./mocks/prismaMock.js";

const generateContentMock = jest.fn(async () => ({
  text: "",
}));

jest.unstable_mockModule("../lib/prisma.js", () => ({
  prisma: prismaMock,
}));

jest.unstable_mockModule("@google/genai", () => ({
  GoogleGenAI: jest.fn().mockImplementation(() => ({
    models: {
      generateContent: generateContentMock,
    },
  })),
}));

const downloadInspectionVideoMock = jest.fn(async () =>
  Buffer.from("fake-pickup-video-bytes"),
);

jest.unstable_mockModule("../services/storage.service.js", () => ({
  downloadInspectionVideo: downloadInspectionVideoMock,
}));

const { analyzeDamageComparison, evaluateRentalDamage } =
  await import("../services/ai.service.js");

const OWNER_ID = "owner-1";
const RENTAL_ID = "rental-1";
const ITEM_ID = "item-1";

function validGeminiResponse(
  overrides: Partial<Record<string, unknown>> = {},
) {
  return {
    text: JSON.stringify({
      damageDetected: true,
      severityScore: 40,
      anomalies: [
        {
          description: "Scratch on the left panel",
          severity: "moderate",
          location: "left panel",
          presentAtPickup: false,
        },
      ],
      affectedAreas: ["left panel"],
      summary: "New moderate scratch on the left panel.",
      confidence: 0.9,
      recommendedWithholdPercent: 20,
      ...overrides,
    }),
  };
}

beforeEach(() => {
  resetPrismaMock();
  generateContentMock.mockReset();
  downloadInspectionVideoMock.mockClear();
  globalThis.fetch = jest.fn(async () => ({
    ok: true,
    headers: { get: () => "image/jpeg" },
    arrayBuffer: async () =>
      new TextEncoder().encode("fake-return-photo-bytes").buffer,
  })) as unknown as typeof fetch;
});

describe("analyzeDamageComparison", () => {
  it("requires both pickup and return evidence", async () => {
    await expect(
      analyzeDamageComparison([
        { label: "pickup", mimeType: "image/jpeg", base64Data: "x" },
      ]),
    ).rejects.toThrow(
      "Both pickup and return evidence are required for comparison",
    );
  });

  it("parses a valid Gemini response into a DamageEvaluation", async () => {
    generateContentMock.mockResolvedValue(validGeminiResponse());

    const result = await analyzeDamageComparison([
      { label: "pickup", mimeType: "video/mp4", base64Data: "abc" },
      { label: "return", mimeType: "image/jpeg", base64Data: "def" },
    ]);

    expect(result.damageDetected).toBe(true);
    expect(result.severityScore).toBe(40);
    expect(result.recommendedWithholdPercent).toBe(20);
    expect(generateContentMock).toHaveBeenCalledTimes(1);
  });

  it("retries once on malformed JSON and succeeds on the next attempt", async () => {
    generateContentMock
      .mockResolvedValueOnce({ text: "not json" })
      .mockResolvedValueOnce(validGeminiResponse());

    const result = await analyzeDamageComparison([
      { label: "pickup", mimeType: "video/mp4", base64Data: "abc" },
      { label: "return", mimeType: "image/jpeg", base64Data: "def" },
    ]);

    expect(result.damageDetected).toBe(true);
    expect(generateContentMock).toHaveBeenCalledTimes(2);
  });

  it(
    "rejects a response with an out-of-range severityScore",
    async () => {
      generateContentMock.mockResolvedValue(
        validGeminiResponse({ severityScore: 150 }),
      );

      // Validation failures go through the same retry-with-backoff
      // path as transient API errors (consistent with the existing
      // gemini.service.ts convention), so all 4 attempts run before
      // this throws — needs a longer-than-default test timeout.
      await expect(
        analyzeDamageComparison([
          { label: "pickup", mimeType: "video/mp4", base64Data: "abc" },
          { label: "return", mimeType: "image/jpeg", base64Data: "def" },
        ]),
      ).rejects.toThrow();
    },
    15000,
  );
});

describe("evaluateRentalDamage", () => {
  function baseRental(overrides: Partial<Record<string, unknown>> = {}) {
    return {
      id: RENTAL_ID,
      itemId: ITEM_ID,
      ownerId: OWNER_ID,
      status: "RETURNED",
      payments: [
        { type: "RENTAL", amount: 1000, status: "CAPTURED" },
      ],
      damageClaims: [
        { id: "claim-1", status: "OPEN", severity: null },
      ],
      ...overrides,
    };
  }

  it("rejects a non-owner", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental() as never,
    );

    await expect(
      evaluateRentalDamage(RENTAL_ID, "someone-else"),
    ).rejects.toThrow("NOT_RENTAL_OWNER");
  });

  it("rejects a rental that has not been returned", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental({ status: "PICKED_UP" }) as never,
    );

    await expect(
      evaluateRentalDamage(RENTAL_ID, OWNER_ID),
    ).rejects.toThrow("RENTAL_NOT_RETURNED");
  });

  it("rejects when there is no initial inspection video", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental() as never,
    );
    prismaMock.inspection.findFirst.mockResolvedValueOnce(null);

    await expect(
      evaluateRentalDamage(RENTAL_ID, OWNER_ID),
    ).rejects.toThrow("INITIAL_INSPECTION_NOT_FOUND");
  });

  it("rejects an evidence URL that isn't on our storage host", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental() as never,
    );
    prismaMock.inspection.findFirst
      .mockResolvedValueOnce({
        videoPath: "owner-1/item-1/pickup.mp4",
      } as never)
      .mockResolvedValueOnce({
        evidenceUrls: ["https://evil.example.com/photo.jpg"],
      } as never);

    await expect(
      evaluateRentalDamage(RENTAL_ID, OWNER_ID),
    ).rejects.toThrow("UNTRUSTED_EVIDENCE_URL");
  });

  it("evaluates damage, computes the withhold amount, and persists it to the active claim", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental() as never,
    );
    prismaMock.inspection.findFirst
      .mockResolvedValueOnce({
        videoPath: "owner-1/item-1/pickup.mp4",
      } as never)
      .mockResolvedValueOnce({
        evidenceUrls: [
          "https://dummy.supabase.co/storage/v1/return-photo.jpg",
        ],
      } as never);
    generateContentMock.mockResolvedValue(validGeminiResponse());
    prismaMock.damageClaim.update.mockResolvedValue({
      id: "claim-1",
    } as never);

    const result = await evaluateRentalDamage(
      RENTAL_ID,
      OWNER_ID,
    );

    expect(downloadInspectionVideoMock).toHaveBeenCalledWith(
      "owner-1/item-1/pickup.mp4",
    );
    expect(result.evaluation.recommendedWithholdPercent).toBe(20);
    // 20% of the 1000 captured RENTAL payment
    expect(result.recommendedWithholdAmount).toBe(200);
    expect(result.damageClaimId).toBe("claim-1");
    expect(prismaMock.damageClaim.update).toHaveBeenCalledWith({
      where: { id: "claim-1" },
      data: expect.objectContaining({
        severity: 40,
      }),
    });
  });
});
