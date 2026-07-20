import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

const PURPLE = rgb(44 / 255, 21 / 255, 51 / 255);
const MID_PURPLE = rgb(119 / 255, 71 / 255, 131 / 255);
const GOLD = rgb(197 / 255, 154 / 255, 47 / 255);
const LIGHT = rgb(248 / 255, 243 / 255, 250 / 255);
const TEXT = rgb(38 / 255, 27 / 255, 41 / 255);
const MUTED = rgb(106 / 255, 88 / 255, 111 / 255);
const WHITE = rgb(1, 1, 1);

export type PdfKit = {
  doc: PDFDocument;
  regular: PDFFont;
  bold: PDFFont;
  title: PDFFont;
};

export async function createPdfKit(): Promise<PdfKit> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const title = await doc.embedFont(StandardFonts.TimesRomanBold);
  doc.setCreator("Nárnia Açaí Gestão");
  doc.setProducer("Nárnia Açaí Gestão");
  return { doc, regular, bold, title };
}

export async function embedLogo(doc: PDFDocument) {
  const logoPath = path.join(process.cwd(), "public", "brand", "narnia-acai-logo.png");
  try {
    const bytes = await fs.readFile(logoPath);
    return await doc.embedPng(bytes);
  } catch {
    const iconPath = path.join(process.cwd(), "public", "brand", "narnia-acai-icon.png");
    const bytes = await fs.readFile(iconPath);
    return await doc.embedPng(bytes);
  }
}

export function drawPremiumHeader(
  page: PDFPage,
  kit: PdfKit,
  logo: Awaited<ReturnType<typeof embedLogo>>,
  title: string,
  subtitle: string,
) {
  const { width, height } = page.getSize();
  page.drawRectangle({ x: 0, y: height - 126, width, height: 126, color: PURPLE });
  page.drawRectangle({ x: 0, y: height - 132, width, height: 6, color: GOLD });

  const logoDims = logo.scale(0.22);
  const maxW = 145;
  const factor = Math.min(1, maxW / logoDims.width);
  page.drawImage(logo, {
    x: 34,
    y: height - 106,
    width: logoDims.width * factor,
    height: logoDims.height * factor,
  });

  const textX = Math.min(176, width * 0.42);
  const textWidth = Math.max(150, width - textX - 28);
  let titleSize = 21;
  while (titleSize > 13 && kit.title.widthOfTextAtSize(title, titleSize) > textWidth) {
    titleSize -= 0.5;
  }
  const titleLines = wrapText(title, kit.title, titleSize, textWidth).slice(0, 2);
  titleLines.forEach((line, index) => {
    page.drawText(line, {
      x: textX,
      y: height - 58 - index * (titleSize + 2),
      size: titleSize,
      font: kit.title,
      color: WHITE,
    });
  });
  page.drawText(subtitle, {
    x: textX,
    y: height - 99,
    size: 9.5,
    font: kit.regular,
    color: rgb(0.91, 0.86, 0.93),
  });
}

export function wrapText(text: string, font: PDFFont, size: number, maxWidth: number) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= maxWidth) current = next;
    else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

export function drawTextBlock(
  page: PDFPage,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  font: PDFFont,
  size = 10,
  lineHeight = 14,
  color = TEXT,
) {
  const lines = wrapText(text, font, size, maxWidth);
  lines.forEach((line, index) => {
    page.drawText(line, { x, y: y - index * lineHeight, size, font, color });
  });
  return y - lines.length * lineHeight;
}

export function drawSectionTitle(page: PDFPage, kit: PdfKit, title: string, y: number) {
  page.drawRectangle({ x: 34, y: y - 5, width: 5, height: 18, color: GOLD });
  page.drawText(title, { x: 47, y, size: 13, font: kit.bold, color: PURPLE });
  return y - 23;
}

export function drawInfoCard(
  page: PDFPage,
  kit: PdfKit,
  x: number,
  y: number,
  width: number,
  label: string,
  value: string,
) {
  page.drawRectangle({
    x, y: y - 48, width, height: 48,
    color: LIGHT,
    borderColor: rgb(0.91, 0.86, 0.93),
    borderWidth: 0.7,
  });
  page.drawText(label.toUpperCase(), { x: x + 12, y: y - 16, size: 7.5, font: kit.bold, color: MID_PURPLE });
  const safeValue = value.length > 28 ? `${value.slice(0, 27)}…` : value;
  page.drawText(safeValue, { x: x + 12, y: y - 34, size: 11, font: kit.bold, color: TEXT });
}

export function drawFooter(page: PDFPage, kit: PdfKit, pageNumber?: number) {
  const { width } = page.getSize();
  page.drawLine({ start: { x: 34, y: 34 }, end: { x: width - 34, y: 34 }, color: rgb(0.9, 0.86, 0.91), thickness: 0.7 });
  page.drawText("Nárnia Açaí • Qualidade, carinho e sabor em cada pedido", {
    x: 34, y: 20, size: 7.5, font: kit.regular, color: MUTED,
  });
  if (pageNumber) {
    const text = `Página ${pageNumber}`;
    page.drawText(text, {
      x: width - 34 - kit.regular.widthOfTextAtSize(text, 7.5),
      y: 20, size: 7.5, font: kit.regular, color: MUTED,
    });
  }
}

export const pdfColors = { PURPLE, MID_PURPLE, GOLD, LIGHT, TEXT, MUTED, WHITE };
