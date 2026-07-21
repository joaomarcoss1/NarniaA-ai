import { NextResponse } from "next/server";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";
import { getSettings } from "@/lib/settings";
import {
  createPdfKit,
  drawFooter,
  drawInfoCard,
  drawPremiumHeader,
  drawSectionTitle,
  drawTextBlock,
  embedLogo,
  fitFontSize,
  pdfColors,
  wrapText,
} from "@/lib/pdf";

export const runtime = "nodejs";

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const LEFT = 42;
const RIGHT = PAGE_WIDTH - 42;
const CONTENT_WIDTH = RIGHT - LEFT;
const SAFE_BOTTOM = 58;

const paymentLabels: Record<string, string> = {
  pix: "Pix",
  cash: "Dinheiro",
  debit: "Cartão de débito",
  credit: "Cartão de crédito",
  other: "Outro",
};

const money = (value: number | string | null | undefined) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(value || 0));

const dateTime = (value: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Fortaleza",
  }).format(new Date(value));

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireUser("sales:view");
    const { id } = await context.params;

    const { data: sale, error } = await adminDb()
      .from("sales")
      .select(`
        id, sold_at, status, is_deleted, deleted_at, deletion_reason, gross_amount, discount_amount, delivery_fee, net_amount,
        payment_method, notes, customer_name, customer_phone, fulfillment_type, delivery_address,
        amount_received, change_amount, cancelled_at, cancellation_reason,
        stock_locations(name),
        app_users!sales_created_by_fkey(display_name),
        cancelled_user:app_users!sales_cancelled_by_fkey(display_name),
        deleted_user:app_users!sales_deleted_by_fkey(display_name),
        sale_items(id, quantity, unit_price, subtotal, products(name, size_label, flavor))
      `)
      .eq("id", id)
      .single();

    if (error || !sale) throw new Error("Venda não encontrada");

    const items = Array.isArray(sale.sale_items) ? sale.sale_items : [];
    const settings = await getSettings();
    const kit = await createPdfKit();
    const orderCode = sale.id.slice(0, 8).toUpperCase();
    kit.doc.setTitle(`Comprovante Nárnia Açaí - ${orderCode}`);
    const logo = await embedLogo(kit.doc);

    let pageNumber = 0;
    let page = kit.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    let y = 0;

    const newPage = (continuation = false) => {
      pageNumber += 1;
      if (pageNumber > 1) page = kit.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      y = drawPremiumHeader(
        page,
        kit,
        logo,
        continuation
          ? `${sale.is_deleted ? "LANÇAMENTO EXCLUÍDO" : sale.status === "cancelled" ? "VENDA CANCELADA" : "COMPROVANTE DE VENDA"} - CONTINUAÇÃO`
          : sale.is_deleted ? "LANÇAMENTO EXCLUÍDO" : sale.status === "cancelled" ? "VENDA CANCELADA" : "COMPROVANTE DE VENDA",
        `${settings.company.name} • Pedido #${orderCode}`,
      );
    };

    const ensureSpace = (needed: number, continuation = true) => {
      if (y - needed < SAFE_BOTTOM) newPage(continuation);
    };

    newPage(false);

    if (sale.is_deleted || sale.status === "cancelled") {
      page.drawRectangle({ x: LEFT, y: y - 48, width: CONTENT_WIDTH, height: 48, color: pdfColors.LIGHT, borderColor: pdfColors.GOLD, borderWidth: 1.5 });
      page.drawText(sale.is_deleted ? "LANÇAMENTO EXCLUÍDO" : "VENDA CANCELADA", { x: LEFT + 16, y: y - 20, size: 14, font: kit.bold, color: pdfColors.PURPLE });
      const actionUser = sale.is_deleted
        ? (Array.isArray(sale.deleted_user) ? sale.deleted_user[0] : sale.deleted_user)?.display_name || "Administrador"
        : (Array.isArray(sale.cancelled_user) ? sale.cancelled_user[0] : sale.cancelled_user)?.display_name || "Administrador";
      const actionDate = sale.is_deleted ? sale.deleted_at : sale.cancelled_at;
      const actionReason = sale.is_deleted ? sale.deletion_reason : sale.cancellation_reason;
      const actionText = `${actionDate ? dateTime(actionDate) : ""} • ${actionUser} • ${actionReason || "Sem motivo informado"}`;
      page.drawText(actionText.slice(0, 100), { x: LEFT + 16, y: y - 37, size: 8, font: kit.regular, color: pdfColors.MUTED });
      y -= 66;
    }

    const companyLine = [settings.company.phone, settings.company.address, settings.company.document].filter(Boolean).join(" • ");
    if (companyLine) {
      y = drawTextBlock(page, companyLine, LEFT, y, CONTENT_WIDTH, kit.regular, 8.5, 12, pdfColors.MUTED, 2) - 10;
    }

    const gap = 14;
    const cardWidth = (CONTENT_WIDTH - gap) / 2;
    drawInfoCard(page, kit, LEFT, y, cardWidth, "Data e hora", dateTime(sale.sold_at));
    drawInfoCard(
      page,
      kit,
      LEFT + cardWidth + gap,
      y,
      cardWidth,
      "Atendimento",
      (Array.isArray(sale.app_users) ? sale.app_users[0] : sale.app_users)?.display_name || "Equipe Nárnia",
    );
    y -= 72;

    drawInfoCard(page, kit, LEFT, y, cardWidth, "Cliente", [sale.customer_name || "Consumidor", sale.customer_phone].filter(Boolean).join(" • "));
    drawInfoCard(
      page,
      kit,
      LEFT + cardWidth + gap,
      y,
      cardWidth,
      "Modalidade",
      sale.fulfillment_type === "delivery" ? "Entrega" : "Retirada",
    );
    y -= 76;

    if (sale.fulfillment_type === "delivery" && sale.delivery_address) {
      const addressLines = wrapText(sale.delivery_address, kit.regular, 10, CONTENT_WIDTH - 16);
      const needed = 34 + addressLines.length * 14;
      ensureSpace(needed);
      y = drawSectionTitle(page, kit, "Endereço de entrega", y, LEFT, CONTENT_WIDTH);
      y = drawTextBlock(page, sale.delivery_address, LEFT + 12, y, CONTENT_WIDTH - 12, kit.regular, 10, 14);
      y -= 10;
    }

    ensureSpace(48);
    y = drawSectionTitle(page, kit, "Itens do pedido", y, LEFT, CONTENT_WIDTH);

    for (const item of items) {
      const product = item.products as { name?: string; size_label?: string | null; flavor?: string | null } | null;
      const descriptor = [product?.flavor, product?.size_label].filter(Boolean).join(" • ");
      const itemName = product?.name || "Produto";
      const amount = money(item.subtotal);
      const nameWidth = CONTENT_WIDTH - 130;
      const nameLines = wrapText(itemName, kit.bold, 10.5, nameWidth);
      const descriptorLines = descriptor ? wrapText(descriptor, kit.regular, 8.2, nameWidth) : [];
      const rowHeight = Math.max(
        52,
        18 + nameLines.length * 13 + descriptorLines.length * 11 + 15,
      );

      ensureSpace(rowHeight + 8);

      nameLines.forEach((line, index) => {
        page.drawText(line, {
          x: LEFT + 12,
          y: y - index * 13,
          size: 10.5,
          font: kit.bold,
          color: pdfColors.TEXT,
        });
      });

      const amountSize = fitFontSize(amount, kit.bold, 112, 11, 8);
      page.drawText(amount, {
        x: RIGHT - kit.bold.widthOfTextAtSize(amount, amountSize),
        y,
        size: amountSize,
        font: kit.bold,
        color: pdfColors.TEXT,
      });

      let rowY = y - nameLines.length * 13 - 1;
      descriptorLines.forEach((line, index) => {
        page.drawText(line, {
          x: LEFT + 12,
          y: rowY - index * 11,
          size: 8.2,
          font: kit.regular,
          color: pdfColors.MUTED,
        });
      });
      rowY -= descriptorLines.length * 11 + 2;

      const qty = `${Number(item.quantity).toLocaleString("pt-BR")} × ${money(item.unit_price)}`;
      page.drawText(qty, {
        x: LEFT + 12,
        y: rowY,
        size: 8.7,
        font: kit.regular,
        color: pdfColors.MUTED,
      });

      y -= rowHeight;
      page.drawLine({
        start: { x: LEFT + 12, y: y + 9 },
        end: { x: RIGHT, y: y + 9 },
        color: pdfColors.BORDER,
        thickness: 0.7,
      });
    }

    ensureSpace(112);
    y -= 4;
    const summaryLeft = PAGE_WIDTH - 250;
    const summaryRight = RIGHT;
    const summary = [
      ["Subtotal", money(sale.gross_amount)],
      ["Desconto", money(sale.discount_amount)],
      ["Taxa de entrega", money(sale.delivery_fee)],
      ["TOTAL", money(sale.net_amount)],
    ];

    for (const [label, value] of summary) {
      const isTotal = label === "TOTAL";
      const labelSize = isTotal ? 13 : 9.5;
      const valueSize = fitFontSize(value, kit.bold, 130, isTotal ? 16 : 10, 8);
      page.drawText(label, {
        x: summaryLeft,
        y,
        size: labelSize,
        font: isTotal ? kit.bold : kit.regular,
        color: isTotal ? pdfColors.PURPLE : pdfColors.MUTED,
      });
      page.drawText(value, {
        x: summaryRight - kit.bold.widthOfTextAtSize(value, valueSize),
        y,
        size: valueSize,
        font: kit.bold,
        color: isTotal ? pdfColors.GOLD : pdfColors.TEXT,
      });
      y -= isTotal ? 28 : 20;
    }

    ensureSpace(80);
    y -= 3;
    page.drawRectangle({ x: LEFT, y: y - 58, width: CONTENT_WIDTH, height: 58, color: pdfColors.PURPLE });
    page.drawText("FORMA DE PAGAMENTO", {
      x: LEFT + 20,
      y: y - 21,
      size: 8,
      font: kit.bold,
      color: pdfColors.WHITE,
    });
    const payment = paymentLabels[sale.payment_method] || sale.payment_method || "Não informado";
    const paymentSize = fitFontSize(payment, kit.bold, CONTENT_WIDTH - 40, 13, 9);
    page.drawText(payment, {
      x: LEFT + 20,
      y: y - 43,
      size: paymentSize,
      font: kit.bold,
      color: pdfColors.WHITE,
    });
    y -= 78;

    if (sale.payment_method === "cash" && sale.amount_received != null) {
      ensureSpace(52);
      drawInfoCard(page, kit, LEFT, y, cardWidth, "Valor recebido", money(sale.amount_received));
      drawInfoCard(page, kit, LEFT + cardWidth + gap, y, cardWidth, "Troco", money(sale.change_amount));
      y -= 72;
    }

    if (sale.notes) {
      const noteLines = wrapText(sale.notes, kit.regular, 9.5, CONTENT_WIDTH - 12);
      ensureSpace(35 + noteLines.length * 13);
      y = drawSectionTitle(page, kit, "Observações", y, LEFT, CONTENT_WIDTH);
      y = drawTextBlock(page, sale.notes, LEFT + 12, y, CONTENT_WIDTH - 12, kit.regular, 9.5, 13);
    }

    ensureSpace(55);
    y -= 12;
    page.drawText(settings.company.receipt_message || "Obrigado pela preferência!", { x: LEFT, y, size: 10, font: kit.bold, color: pdfColors.PURPLE });
    page.drawText("Comprovante não fiscal.", { x: LEFT, y: y - 18, size: 8, font: kit.regular, color: pdfColors.MUTED });

    const pages = kit.doc.getPages();
    pages.forEach((pdfPage, index) => drawFooter(pdfPage, kit, index + 1, pages.length, `${settings.company.name} • Comprovante não fiscal`));
    const bytes = await kit.doc.save();
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `inline; filename="comprovante-narnia-${sale.id.slice(0, 8)}.pdf"`,
        "cache-control": "private, no-store",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado";
    const status = message === "UNAUTHORIZED" ? 401 : message === "FORBIDDEN" ? 403 : /não encontrada/i.test(message) ? 404 : 500;
    if (status === 500) console.error("[receipt]", error);
    return NextResponse.json({ error: status === 500 ? "Não foi possível gerar o comprovante." : message }, { status });
  }
}
