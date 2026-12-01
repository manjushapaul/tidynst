export class PdfReadError extends Error {
  override name = "PdfReadError";
}

export const PDF_IMPORT_MAX_PAGES = 200;
export const PDF_IMPORT_MAX_TEXT_CHARS = 2_000_000;

/** Extracts selectable text from a PDF in reading lines; image-only scans have no importable text. */
export async function pdfParagraphs(bytes: Uint8Array): Promise<string[]> {
  if (Buffer.from(bytes.buffer, bytes.byteOffset, Math.min(bytes.byteLength, 5)).toString() !== "%PDF-") {
    throw new PdfReadError("This is not a PDF document.");
  }

  // PDF.js otherwise imports its worker through a runtime-generated path. That file
  // can be omitted from a traced serverless route bundle, so load it explicitly.
  await import("pdfjs-dist/legacy/build/pdf.worker.mjs");
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({
    data: new Uint8Array(bytes),
    stopAtErrors: true,
    useSystemFonts: true,
  });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > PDF_IMPORT_MAX_PAGES) {
      throw new PdfReadError(`PDFs can have at most ${PDF_IMPORT_MAX_PAGES} pages.`);
    }

    const paragraphs: string[] = [];
    let extractedChars = 0;
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const { items } = await page.getTextContent();
      let line = "";
      let previousXEnd: number | null = null;
      let previousY: number | null = null;
      const flushLine = () => {
        if (line.trim()) paragraphs.push(line.trim());
        extractedChars += line.length;
        line = "";
        previousXEnd = null;
        previousY = null;
      };
      for (const item of items) {
        if (!("str" in item)) continue;
        const currentX = item.transform[4] ?? null;
        const currentY = item.transform[5] ?? null;
        const lineTolerance = Math.max(2, item.height * 0.35);
        if (
          line &&
          currentY !== null &&
          previousY !== null &&
          Math.abs(currentY - previousY) >= lineTolerance
        ) {
          flushLine();
        }
        if (
          line &&
          currentX !== null &&
          currentY !== null &&
          previousXEnd !== null &&
          previousY !== null &&
          currentX - previousXEnd > 1
        ) {
          line += " ";
        }
        line += item.str;
        if (currentX !== null) previousXEnd = currentX + (item.width || 0);
        if (currentY !== null) previousY = currentY;
        if (item.hasEOL) {
          flushLine();
        }
        if (extractedChars + line.length > PDF_IMPORT_MAX_TEXT_CHARS) {
          throw new PdfReadError("The PDF contains too much text to import.");
        }
      }
      flushLine();
      page.cleanup();
    }
    if (!paragraphs.some((paragraph) => paragraph.trim())) {
      throw new PdfReadError("No selectable text was found. Scanned or image-only PDFs cannot be imported.");
    }
    return paragraphs;
  } catch (error) {
    if (error instanceof PdfReadError) throw error;
    throw new PdfReadError("The PDF could not be read. Save it again as a standard PDF and retry.");
  } finally {
    await task.destroy();
  }
}
