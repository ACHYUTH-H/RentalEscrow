import { GoogleGenAI } from "@google/genai";
import { InspectionType, RentalStatus } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { downloadInspectionVideo } from "./storage.service.js";

const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
  throw new Error("GEMINI_API_KEY is not configured");
}

const ai = new GoogleGenAI({
  apiKey,
});

async function sleep(ms: number) {
  await new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export interface DamageAnomaly {
  description: string;
  severity: "minor" | "moderate" | "severe";
  location: string;
  presentAtPickup: boolean;
}

export interface DamageEvaluation {
  damageDetected: boolean;
  severityScore: number;
  anomalies: DamageAnomaly[];
  affectedAreas: string[];
  summary: string;
  confidence: number;
  recommendedWithholdPercent: number;
}

interface EvidencePart {
  label: "pickup" | "return";
  mimeType: string;
  base64Data: string;
}

/**
 * Compares pickup-condition evidence against return-condition evidence
 * with Gemini multimodal vision and returns a structured damage
 * assessment. This is advisory only: the dollar amount it recommends
 * withholding is computed by the caller from
 * recommendedWithholdPercent against the actual captured payment
 * amount — we never let the model state a currency figure directly,
 * since it has no reliable knowledge of the real escrow amount.
 */
export async function analyzeDamageComparison(
  evidence: EvidencePart[],
): Promise<DamageEvaluation> {
  const MAX_ATTEMPTS = 4;

  const pickupParts = evidence.filter(
    (item) => item.label === "pickup",
  );
  const returnParts = evidence.filter(
    (item) => item.label === "return",
  );

  if (pickupParts.length === 0 || returnParts.length === 0) {
    throw new Error(
      "Both pickup and return evidence are required for comparison",
    );
  }

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [
          {
            text: "The following media is the PICKUP (before-rental) condition evidence:",
          },
          ...pickupParts.map((part) => ({
            inlineData: {
              mimeType: part.mimeType,
              data: part.base64Data,
            },
          })),
          {
            text: "The following media is the RETURN (after-rental) condition evidence:",
          },
          ...returnParts.map((part) => ({
            inlineData: {
              mimeType: part.mimeType,
              data: part.base64Data,
            },
          })),
          {
            text: `
You are comparing the pickup condition of a rented item against its
return condition to detect damage that occurred during the rental.

Only count damage that is visible at return but NOT visible at
pickup as attributable to the rental. Pre-existing wear or damage
visible at pickup must be marked presentAtPickup = true and excluded
from the severity/withholding recommendation.

Return ONLY valid JSON using exactly this structure:

{
  "damageDetected": boolean,
  "severityScore": number,
  "anomalies": [
    {
      "description": string,
      "severity": "minor" | "moderate" | "severe",
      "location": string,
      "presentAtPickup": boolean
    }
  ],
  "affectedAreas": string[],
  "summary": string,
  "confidence": number,
  "recommendedWithholdPercent": number
}

Rules:
- severityScore: 0 (no new damage) to 100 (item destroyed/unusable), considering only new damage.
- confidence: 0 to 1.
- recommendedWithholdPercent: 0 to 100, the percentage of the total
  rental payment you believe is fair to withhold from the renter's
  refund to cover repair/replacement of NEW damage only. 0 if no new
  damage. Be conservative — only recommend withholding for damage you
  can clearly see is new.
- Do not invent damage that isn't visible in the evidence.
            `,
          },
        ],
      });

      const text = response.text;

      if (!text) {
        throw new Error("Gemini returned an empty response");
      }

      const cleaned = text
        .replace(/^```json\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();

      let parsed: DamageEvaluation;

      try {
        parsed = JSON.parse(cleaned);
      } catch {
        throw new Error("Gemini returned invalid JSON");
      }

      return validateDamageEvaluation(parsed);
    } catch (error) {
      if (attempt === MAX_ATTEMPTS) {
        throw error;
      }

      const delay = 1000 * Math.pow(2, attempt - 1);

      console.warn(
        `Gemini damage comparison attempt ${attempt} failed. Retrying in ${delay}ms...`,
      );

      await sleep(delay);
    }
  }

  throw new Error(
    "Failed to analyze damage comparison after maximum retry attempts",
  );
}

function validateDamageEvaluation(
  analysis: DamageEvaluation,
): DamageEvaluation {
  if (typeof analysis.damageDetected !== "boolean") {
    throw new Error("Invalid damageDetected field");
  }

  if (
    !Number.isFinite(analysis.severityScore) ||
    analysis.severityScore < 0 ||
    analysis.severityScore > 100
  ) {
    throw new Error("Invalid severityScore field");
  }

  if (
    !Number.isFinite(analysis.confidence) ||
    analysis.confidence < 0 ||
    analysis.confidence > 1
  ) {
    throw new Error("Invalid confidence field");
  }

  if (
    !Number.isFinite(analysis.recommendedWithholdPercent) ||
    analysis.recommendedWithholdPercent < 0 ||
    analysis.recommendedWithholdPercent > 100
  ) {
    throw new Error("Invalid recommendedWithholdPercent field");
  }

  if (!Array.isArray(analysis.anomalies)) {
    throw new Error("Invalid anomalies field");
  }

  for (const anomaly of analysis.anomalies) {
    if (
      !anomaly.description ||
      !anomaly.location ||
      typeof anomaly.presentAtPickup !== "boolean" ||
      !["minor", "moderate", "severe"].includes(
        anomaly.severity,
      )
    ) {
      throw new Error("Invalid anomaly entry");
    }
  }

  if (!Array.isArray(analysis.affectedAreas)) {
    throw new Error("Invalid affectedAreas field");
  }

  if (!analysis.summary) {
    throw new Error("Damage comparison summary is required");
  }

  return analysis;
}

function getMimeTypeFromPath(path: string) {
  const extension = path.split(".").pop()?.toLowerCase();

  switch (extension) {
    case "mp4":
      return "video/mp4";
    case "mov":
      return "video/quicktime";
    case "webm":
      return "video/webm";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "png":
      return "image/png";
    case "webp":
      return "image/webp";
    default:
      return null;
  }
}

/**
 * Fetches return-inspection evidence for the AI comparison. Only
 * URLs on our own Supabase storage host are fetched server-side —
 * evidenceUrls come from the owner's request body, so blindly
 * fetching arbitrary URLs from the backend would be an SSRF vector.
 */
async function fetchTrustedEvidence(
  url: string,
): Promise<EvidencePart> {
  const supabaseUrl = process.env.SUPABASE_URL;

  if (!supabaseUrl) {
    throw new Error("SUPABASE_URL is not configured");
  }

  const trustedOrigin = new URL(supabaseUrl).origin;
  const requestedOrigin = new URL(url).origin;

  if (requestedOrigin !== trustedOrigin) {
    throw new Error(
      `UNTRUSTED_EVIDENCE_URL: ${requestedOrigin}`,
    );
  }

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(
      `Unable to download evidence at ${url}: ${response.status}`,
    );
  }

  const mimeType =
    response.headers.get("content-type") ??
    getMimeTypeFromPath(url) ??
    "application/octet-stream";

  const buffer = Buffer.from(await response.arrayBuffer());

  return {
    label: "return",
    mimeType,
    base64Data: buffer.toString("base64"),
  };
}

/**
 * Orchestrates the full POST /rentals/:id/ai/evaluate-damage flow:
 * loads the rental's initial and return inspections, pulls their
 * visual evidence, runs the Gemini comparison, converts the model's
 * recommended percentage into an actual dollar figure using the
 * rental's real captured payment amount, and — when an active damage
 * claim exists — persists the assessment onto it as advisory data.
 */
export async function evaluateRentalDamage(
  rentalId: string,
  ownerId: string,
) {
  const rental = await prisma.rental.findUnique({
    where: {
      id: rentalId,
    },
    include: {
      payments: true,
      damageClaims: true,
    },
  });

  if (!rental) {
    throw new Error("RENTAL_NOT_FOUND");
  }

  if (rental.ownerId !== ownerId) {
    throw new Error("NOT_RENTAL_OWNER");
  }

  if (
    rental.status !== RentalStatus.RETURNED &&
    rental.status !== RentalStatus.COMPLETED
  ) {
    throw new Error("RENTAL_NOT_RETURNED");
  }

  const initialInspection = await prisma.inspection.findFirst({
    where: {
      itemId: rental.itemId,
      type: InspectionType.INITIAL,
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  if (!initialInspection?.videoPath) {
    throw new Error("INITIAL_INSPECTION_NOT_FOUND");
  }

  const returnInspection = await prisma.inspection.findFirst({
    where: {
      rentalId: rental.id,
      type: InspectionType.RETURN,
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  if (!returnInspection) {
    throw new Error("RETURN_INSPECTION_NOT_FOUND");
  }

  if (returnInspection.evidenceUrls.length === 0) {
    throw new Error("RETURN_EVIDENCE_NOT_FOUND");
  }

  const pickupVideoBuffer = await downloadInspectionVideo(
    initialInspection.videoPath,
  );

  const pickupMimeType =
    getMimeTypeFromPath(initialInspection.videoPath) ??
    "video/mp4";

  const pickupEvidence: EvidencePart = {
    label: "pickup",
    mimeType: pickupMimeType,
    base64Data: pickupVideoBuffer.toString("base64"),
  };

  const returnEvidence = await Promise.all(
    returnInspection.evidenceUrls.map((url) =>
      fetchTrustedEvidence(url),
    ),
  );

  const evaluation = await analyzeDamageComparison([
    pickupEvidence,
    ...returnEvidence,
  ]);

  const rentalPayment = rental.payments.find(
    (payment) => payment.type === "RENTAL",
  );

  const totalEscrow = rentalPayment
    ? Number(rentalPayment.amount)
    : null;

  const recommendedWithholdAmount =
    totalEscrow !== null
      ? Math.round(
          totalEscrow *
            (evaluation.recommendedWithholdPercent / 100) *
            100,
        ) / 100
      : null;

  const activeClaim = rental.damageClaims.find((claim) =>
    ["OPEN", "UNDER_REVIEW", "APPROVED"].includes(
      claim.status,
    ),
  );

  if (activeClaim) {
    await prisma.damageClaim.update({
      where: {
        id: activeClaim.id,
      },
      data: {
        aiAssessment: JSON.parse(
          JSON.stringify({
            ...evaluation,
            recommendedWithholdAmount,
            evaluatedAt: new Date().toISOString(),
          }),
        ),
        severity:
          activeClaim.severity ?? evaluation.severityScore,
      },
    });
  }

  return {
    evaluation,
    recommendedWithholdAmount,
    totalEscrow,
    damageClaimId: activeClaim?.id ?? null,
  };
}
