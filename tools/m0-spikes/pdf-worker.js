importScripts('/node_modules/pdf-lib/dist/pdf-lib.min.js');
self.onmessage = async ({ data }) => {
  const { count, imageBytes } = data;
  const started = performance.now();
  try {
    const { PDFDocument, rgb } = PDFLib;
    const pdf = await PDFDocument.create();
    const mmToPt = (mm) => mm / 25.4 * 72;
    const pageWidth = mmToPt(210);
    const pageHeight = mmToPt(297);
    const cardWidth = mmToPt(63);
    const cardHeight = mmToPt(88);
    const gap = mmToPt(2);
    const marginX = mmToPt(8.5);
    const marginY = mmToPt(14.5);
    const pages = Math.ceil(count / 9);
    for (let pageIndex = 0; pageIndex < pages; pageIndex += 1) {
      const page = pdf.addPage([pageWidth, pageHeight]);
      const firstCard = pageIndex * 9;
      const onPage = Math.min(9, count - firstCard);
      for (let localIndex = 0; localIndex < onPage; localIndex += 1) {
        const col = localIndex % 3;
        const row = Math.floor(localIndex / 3);
        const x = marginX + col * (cardWidth + gap);
        const y = pageHeight - marginY - cardHeight - row * (cardHeight + gap);
        const jpeg = await pdf.embedJpg(imageBytes);
        page.drawImage(jpeg, { x, y, width: cardWidth, height: cardHeight });
      }
      page.drawText('PROXY - PLAYTEST ONLY - NOT FOR SALE', {
        x: mmToPt(5), y: mmToPt(3), size: 6, color: rgb(0.35, 0.35, 0.35),
      });
    }
    const bytes = await pdf.save({ useObjectStreams: true });
    const totalWidthMm = 3 * 63 + 2 * 2 + 2 * 8.5;
    const totalHeightMm = 3 * 88 + 2 * 2 + 2 * 14.5;
    self.postMessage({
      count, durationMs: Math.round(performance.now() - started), pages,
      pdfBytes: bytes.byteLength,
      a4LayoutFits: totalWidthMm <= 210 && totalHeightMm <= 297,
      occupiedMm: { width: totalWidthMm, height: totalHeightMm },
    });
  } catch (error) {
    self.postMessage({ count, error: `${error.name}: ${error.message}` });
  }
};
