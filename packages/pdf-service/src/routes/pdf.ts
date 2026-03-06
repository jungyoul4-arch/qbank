import type { FastifyInstance } from "fastify";
import { renderPdf } from "../renderer.js";
import {
  buildWorksheetHtml,
  buildSolutionHtml,
  buildAnswerKeyHtml,
  type PdfInput,
} from "../templates.js";

export async function pdfRoutes(app: FastifyInstance) {
  app.post<{ Body: PdfInput }>("/generate-pdf", async (request, reply) => {
    const input = request.body;

    if (!input || !input.items || input.items.length === 0) {
      return reply.status(400).send({ error: "문제 데이터가 필요합니다" });
    }

    const format = input.format ?? "A4";

    // Build 3 HTMLs
    const worksheetHtml = buildWorksheetHtml(input);
    const solutionHtml = buildSolutionHtml(input);
    const answerKeyHtml = buildAnswerKeyHtml(input);

    // Render 3 PDFs in parallel
    const [worksheetPdf, solutionPdf, answerKeyPdf] = await Promise.all([
      renderPdf(worksheetHtml, { format }),
      renderPdf(solutionHtml, { format }),
      renderPdf(answerKeyHtml, { format }),
    ]);

    return reply.send({
      worksheet: worksheetPdf.toString("base64"),
      solution: solutionPdf.toString("base64"),
      answer_key: answerKeyPdf.toString("base64"),
    });
  });
}
