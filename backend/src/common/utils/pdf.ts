import PdfPrinter from 'pdfmake';
import type { TDocumentDefinitions } from 'pdfmake/interfaces';

// Standard PDF (AFM) fonts require no embedded files — supported via pdfkit.
const printer = new PdfPrinter({
  Helvetica: {
    normal: 'Helvetica',
    bold: 'Helvetica-Bold',
    italics: 'Helvetica-Oblique',
    bolditalics: 'Helvetica-BoldOblique',
  },
});

/**
 * Renders a pdfmake document definition to a PDF Buffer.
 */
export function renderPdf(docDefinition: TDocumentDefinitions): Promise<Buffer> {
  const withDefaults: TDocumentDefinitions = {
    defaultStyle: { font: 'Helvetica', fontSize: 10 },
    ...docDefinition,
  };
  return new Promise((resolve, reject) => {
    try {
      const doc = printer.createPdfKitDocument(withDefaults);
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
      doc.end();
    } catch (err) {
      reject(err as Error);
    }
  });
}
