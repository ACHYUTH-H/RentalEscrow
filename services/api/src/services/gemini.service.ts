import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
  throw new Error("GEMINI_API_KEY is not configured");
}

async function sleep(ms: number) {
  await new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

const ai = new GoogleGenAI({
  apiKey,
});

export interface InspectionAnalysis {
  inspectionValid: boolean;
  equipmentVisible: boolean;
  conditionScore: number;
  damageScore: number;
  serialNumber: string | null;
  damageDetected: boolean;
  damages: Array<{
    type: string;
    severity: "minor" | "moderate" | "severe";
    location: string;
  }>;
  summary: string;
  confidence: number;
}

export async function analyzeInspectionVideo(
  videoBase64: string,
  mimeType: string,
): Promise<InspectionAnalysis> {
  const MAX_ATTEMPTS = 4;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [
          {
            inlineData: {
              mimeType,
              data: videoBase64,
            },
          },
          {
            text: `
You are performing a rental equipment condition inspection.

Analyze the uploaded inspection video and return ONLY valid JSON.

Determine:

1. Overall condition score from 0 to 100.
2. Damage score from 0 to 100, where 0 means no visible damage.
3. Visible serial number, if readable.
4. Whether visible damage exists.
5. Every visible damage item.
6. Severity of each damage:
   - minor
   - moderate
   - severe
7. Location of each damage.
8. A concise inspection summary.
9. Your confidence from 0 to 1.

Determine first whether the video actually shows the physical rental equipment.

Set:

- inspectionValid = true only if the physical rental equipment is sufficiently visible to perform a meaningful condition inspection.
- inspectionValid = false if the video shows a website, unrelated object, empty scene, packaging only, or otherwise does not provide enough visual evidence.
- equipmentVisible = true only when the physical rental equipment is visibly present.

Do not invent information that cannot be observed.

Use exactly this JSON structure:

{
  "inspectionValid": boolean,
  "equipmentVisible": boolean,
  "conditionScore": number,
  "damageScore": number,
  "serialNumber": string | null,
  "damageDetected": boolean,
  "damages": [
    {
      "type": string,
      "severity": "minor" | "moderate" | "severe",
      "location": string
    }
  ],
  "summary": string,
  "confidence": number
}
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

      let parsed: InspectionAnalysis;

      try {
        parsed = JSON.parse(cleaned);
      } catch {
        throw new Error("Gemini returned invalid JSON");
      }

      return parsed;
    } catch (error) {
      if (attempt === MAX_ATTEMPTS) {
        throw error;
      }

      const delay = 1000 * Math.pow(2, attempt - 1);

      console.warn(
        `Gemini attempt ${attempt} failed. Retrying in ${delay}ms...`,
      );

      await sleep(delay);
    }
  }

  throw new Error("Failed to analyze inspection video after maximum retry attempts");
}