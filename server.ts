import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { ExtractedDocumentSchema } from "./src/types/domain.ts";
import {
  EXTRACTION_JSON_SCHEMA,
  EXTRACTION_SYSTEM_PROMPT,
  EXTRACTION_USER_PROMPT,
} from "./src/lib/ai/extractionSchema.ts";
import { validateFiscalMath } from "./src/lib/reconciliation/fiscal.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const ExtractRequestSchema = z.object({
  base64Data: z.string().min(16).max(16_000_000),
  mimeType: z.string().refine((m) => ALLOWED_MIME_TYPES.has(m), {
    message: "Tipo de archivo no soportado. Usa PDF, JPG, PNG o WebP.",
  }),
  fileName: z.string().max(260).optional(),
});

const PRIMARY_MODEL = "gemini-helium";

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error(
      "GEMINI_API_KEY no está configurada en el servidor. Configúrala en Settings > Secrets."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

async function runExtractionPass(params: {
  ai: GoogleGenAI;
  base64Data: string;
  mimeType: string;
  thinkingLevel: "low" | "high";
}) {
  const { ai, base64Data, mimeType, thinkingLevel } = params;
  const isPdf = mimeType === "application/pdf";
  const mediaBlock = isPdf
    ? { type: "document" as const, mime_type: mimeType, data: base64Data }
    : { type: "image" as const, mime_type: mimeType, data: base64Data };

  const interaction = await ai.interactions.create({
    model: PRIMARY_MODEL,
    store: false,
    system_instruction: EXTRACTION_SYSTEM_PROMPT,
    input: [mediaBlock, { type: "text", text: EXTRACTION_USER_PROMPT }],
    generation_config: { thinking_level: thinkingLevel },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: EXTRACTION_JSON_SCHEMA as unknown as Record<string, unknown>,
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error("Gemini no devolvió contenido estructurado para el documento.");
  }

  const parsedJson: unknown = JSON.parse(rawText);
  return ExtractedDocumentSchema.parse(parsedJson);
}

function countMathIssues(extracted: z.infer<typeof ExtractedDocumentSchema>): number {
  const report = validateFiscalMath({
    docType: extracted.doc_type,
    totalAmount: extracted.total_amount,
    taxBreakdown: extracted.tax_breakdown,
    globalDiscountAmount: extracted.global_discount_amount,
    shippingOrChargesAmount: extracted.shipping_or_charges_amount,
    withholdingAmount: extracted.withholding_amount,
    lines: extracted.lines.map((l) => ({
      description: l.description,
      quantity: l.quantity,
      unitPrice: l.unit_price,
      discountPct: l.discount_pct,
      lineTotal: l.line_total,
    })),
  });
  return report.lineMismatches.length + (report.headerMismatch ? 1 : 0);
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: "18mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY"
      ),
      model: PRIMARY_MODEL,
    });
  });

  app.post("/api/extract", async (req, res) => {
    const startedAt = Date.now();
    try {
      const parsedReq = ExtractRequestSchema.safeParse(req.body);
      if (!parsedReq.success) {
        return res.status(400).json({
          ok: false,
          error: parsedReq.error.issues[0]?.message ?? "Solicitud de extracción inválida.",
        });
      }

      const ai = getGeminiClient();
      const { base64Data, mimeType } = parsedReq.data;

      let extracted = await runExtractionPass({
        ai,
        base64Data,
        mimeType,
        thinkingLevel: "low",
      });
      let retried = false;
      let issues = countMathIssues(extracted);

      // Single high-reasoning retry only when an invoice has an arithmetic mismatch
      if (extracted.doc_type === "factura" && issues > 0) {
        retried = true;
        try {
          const retryExtracted = await runExtractionPass({
            ai,
            base64Data,
            mimeType,
            thinkingLevel: "high",
          });
          const retryIssues = countMathIssues(retryExtracted);
          if (retryIssues < issues) {
            extracted = retryExtracted;
            issues = retryIssues;
          }
        } catch {
          // Preserve first validated extraction if high-thinking retry fails
        }
      }

      return res.json({
        ok: true,
        extracted,
        modelUsed: PRIMARY_MODEL,
        retried,
        mathBalanced: issues === 0,
        latencyMs: Date.now() - startedAt,
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Error inesperado al extraer el documento con IA.";
      const status = message.includes("GEMINI_API_KEY") ? 503 : 500;
      return res.status(status).json({ ok: false, error: message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`PunteIA server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
