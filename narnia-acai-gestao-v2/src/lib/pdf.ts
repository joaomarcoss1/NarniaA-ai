import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb, type PDFImage, type PDFFont, type PDFPage } from "pdf-lib";

const PURPLE = rgb(44 / 255, 21 / 255, 51 / 255);
const MID_PURPLE = rgb(119 / 255, 71 / 255, 131 / 255);
const GOLD = rgb(197 / 255, 154 / 255, 47 / 255);
const LIGHT = rgb(248 / 255, 243 / 255, 250 / 255);
const TEXT = rgb(38 / 255, 27 / 255, 41 / 255);
const MUTED = rgb(106 / 255, 88 / 255, 111 / 255);
const WHITE = rgb(1, 1, 1);
const BORDER = rgb(0.9, 0.86, 0.91);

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
  const title = await doc.embedFont(StandardFonts.HelveticaBold);
  doc.setCreator("Nárnia Açaí Gestão");
  doc.setProducer("Nárnia Açaí Gestão");
  return { doc, regular, bold, title };
}

export async function embedLogo(doc: PDFDocument) {
  const candidates = [
    path.join(process.cwd(), "public", "brand", "narnia-acai-logo.png"),
    path.join(process.cwd(), "public", "brand", "narnia-acai-icon.png"),
  ];
  let lastError: unknown;
  for (const file of candidates) {
    try {
      return await doc.embedPng(await fs.readFile(file));
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Logo não encontrada.");
}

export function fitFontSize(
  text: string,
  font: PDFFont,
  maxWidth: number,
  preferred: number,
  minimum = 7,
) {
  let size = preferred;
  while (size > minimum && font.widthOfTextAtSize(String(text), size) > maxWidth) size -= 0.5;
  return size;
}

export function drawImageContain(
  page: PDFPage,
  image: PDFImage,
  box: { x: number; y: number; width: number; height: number; padding?: number },
) {
  const padding = box.padding ?? 0;
  const availableWidth = Math.max(1, box.width - padding * 2);
  const availableHeight = Math.max(1, box.height - padding * 2);
  const scale = Math.min(availableWidth / image.width, availableHeight / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  page.drawImage(image, {
    x: box.x + (box.width - width) / 2,
    y: box.y + (box.height - height) / 2,
    width,
    height,
  });
}

export function drawPremiumHeader(
  page: PDFPage,
  kit: PdfKit,
  logo: Awaited<ReturnType<typeof embedLogo>>,
  title: string,
  subtitle: string,
) {
  const { width, height } = page.getSize();
  const headerHeight = 142;
  const headerBottom = height - headerHeight;

  page.drawRectangle({ x: 0, y: headerBottom, width, height: headerHeight, color: PURPLE });
  page.drawRectangle({ x: 0, y: headerBottom - 5, width, height: 5, color: GOLD });

  const margin = 28;
  const logoBoxWidth = Math.min(150, width * 0.29);
  const logoBox = {
    x: margin,
    y: headerBottom + 14,
    width: logoBoxWidth,
    height: headerHeight - 28,
    padding: 5,
  };
  drawImageContain(page, logo, logoBox);

  const textX = logoBox.x + logoBox.width + 28;
  const textRight = width - margin;
  const textWidth = Math.max(120, textRight - textX);
  const titleSize = fitFontSize(title, kit.title, textWidth, width >= 500 ? 25 : 20, 11);
  const titleLines = wrapText(title, kit.title, titleSize, textWidth).slice(0, 2);
  const lineHeight = titleSize + 3;
  const blockHeight = titleLines.length * lineHeight + 22;
  const blockTop = headerBottom + (headerHeight + blockHeight) / 2 - lineHeight;

  titleLines.forEach((line, index) => {
    page.drawText(line, {
      x: textX,
      y: blockTop - index * lineHeight,
      size: titleSize,
      font: kit.title,
      color: WHITE,
    });
  });

  const subtitleSize = fitFontSize(subtitle, kit.regular, textWidth, 10, 7);
  page.drawText(subtitle, {
    x: textX,
    y: blockTop - titleLines.length * lineHeight - 4,
    size: subtitleSize,
    font: kit.regular,
    color: rgb(0.91, 0.86, 0.93),
  });

  return headerBottom - 28;
}

export function wrapText(text: string, font: PDFFont, size: number, maxWidth: number) {
  const value = String(text || "").trim();
  if (!value) return [""];

  const words = value.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";

  const pushLongWord = (word: string) => {
    let part = "";
    for (const char of word) {
      const next = part + char;
      if (part && font.widthOfTextAtSize(next, size) > maxWidth) {
        lines.push(part);
        part = char;
      } else {
        part = next;
      }
    }
    return part;
  };

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= maxWidth) {
      current = next;
      continue;
    }
    if (current) lines.push(current);
    current = font.widthOfTextAtSize(word, size) <= maxWidth ? word : pushLongWord(word);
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
  maxLines?: number,
) {
  const allLines = wrapText(text, font, size, maxWidth);
  const lines = typeof maxLines === "number" ? allLines.slice(0, maxLines) : allLines;
  if (typeof maxLines === "number" && allLines.length > maxLines && lines.length) {
    let last = lines[lines.length - 1];
    while (last && font.widthOfTextAtSize(`${last}…`, size) > maxWidth) last = last.slice(0, -1);
    lines[lines.length - 1] = `${last}…`;
  }
  lines.forEach((line, index) => {
    page.drawText(line, { x, y: y - index * lineHeight, size, font, color });
  });
  return y - lines.length * lineHeight;
}

export function drawSectionTitle(page: PDFPage, kit: PdfKit, title: string, y: number, x = 34, maxWidth?: number) {
  const available = maxWidth ?? page.getWidth() - x - 34;
  page.drawRectangle({ x, y: y - 5, width: 5, height: 19, color: GOLD });
  const size = fitFontSize(title, kit.bold, available - 14, 13, 9);
  page.drawText(title, { x: x + 13, y, size, font: kit.bold, color: PURPLE });
  return y - 25;
}

export function drawInfoCard(
  page: PDFPage,
  kit: PdfKit,
  x: number,
  y: number,
  width: number,
  label: string,
  value: string,
  height = 56,
) {
  page.drawRectangle({
    x,
    y: y - height,
    width,
    height,
    color: LIGHT,
    borderColor: BORDER,
    borderWidth: 0.7,
  });

  const innerWidth = width - 24;
  const labelSize = fitFontSize(label.toUpperCase(), kit.bold, innerWidth, 7.5, 6);
  page.drawText(label.toUpperCase(), {
    x: x + 12,
    y: y - 17,
    size: labelSize,
    font: kit.bold,
    color: MID_PURPLE,
  });

  const valueSize = fitFontSize(value, kit.bold, innerWidth, 11, 8);
  const lines = wrapText(value, kit.bold, valueSize, innerWidth).slice(0, 2);
  lines.forEach((line, index) => {
    page.drawText(line, {
      x: x + 12,
      y: y - 37 - index * 12,
      size: valueSize,
      font: kit.bold,
      color: TEXT,
    });
  });
}

export function drawFooter(page: PDFPage, kit: PdfKit, pageNumber?: number, totalPages?: number, footerText = "Nárnia Açaí • Comprovante não fiscal") {
  const { width } = page.getSize();
  page.drawLine({
    start: { x: 34, y: 35 },
    end: { x: width - 34, y: 35 },
    color: BORDER,
    thickness: 0.7,
  });
  const size = fitFontSize(footerText, kit.regular, width - 140, 7.5, 6);
  page.drawText(footerText, { x: 34, y: 20, size, font: kit.regular, color: MUTED });
  if (pageNumber) {
    const text = totalPages ? `Página ${pageNumber} de ${totalPages}` : `Página ${pageNumber}`;
    page.drawText(text, {
      x: width - 34 - kit.regular.widthOfTextAtSize(text, 7.5),
      y: 20,
      size: 7.5,
      font: kit.regular,
      color: MUTED,
    });
  }
}

export const pdfColors = { PURPLE, MID_PURPLE, GOLD, LIGHT, TEXT, MUTED, WHITE, BORDER };
