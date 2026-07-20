import { NextResponse } from "next/server";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";
import {
  createPdfKit, drawFooter, drawInfoCard, drawPremiumHeader,
  drawSectionTitle, drawTextBlock, embedLogo, pdfColors,
} from "@/lib/pdf";

export const runtime = "nodejs";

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
        id, sold_at, status, gross_amount, discount_amount, net_amount,
        payment_method, notes, customer_name, fulfillment_type, delivery_address,
        stock_locations(name),
        app_users!sales_created_by_fkey(display_name),
        sale_items(id, quantity, unit_price, subtotal, products(name, size_label, flavor))
      `)
      .eq("id", id)
      .single();

    if (error || !sale) throw new Error("Venda não encontrada");

    const items = Array.isArray(sale.sale_items) ? sale.sale_items : [];
    const pageHeight = Math.max(
      650,
      510 + items.length * 43 + (sale.fulfillment_type === "delivery" ? 48 : 0) + (sale.notes ? 48 : 0),
    );
    const kit = await createPdfKit();
    kit.doc.setTitle(`Comprovante Nárnia Açaí - ${sale.id.slice(0, 8).toUpperCase()}`);
    const page = kit.doc.addPage([420, pageHeight]);
    const logo = await embedLogo(kit.doc);
    drawPremiumHeader(page, kit, logo, "COMPROVANTE DE VENDA", `Pedido #${sale.id.slice(0, 8).toUpperCase()}`);

    let y = pageHeight - 157;
    drawInfoCard(page, kit, 28, y, 174, "Data e hora", dateTime(sale.sold_at));
    drawInfoCard(page, kit, 218, y, 174, "Atendimento", (Array.isArray(sale.app_users) ? sale.app_users[0] : sale.app_users)?.display_name || "Equipe Nárnia");
    y -= 66;

    drawInfoCard(page, kit, 28, y, 174, "Cliente", sale.customer_name || "Consumidor");
    drawInfoCard(
      page, kit, 218, y, 174, "Modalidade",
      sale.fulfillment_type === "delivery" ? "Entrega" : "Retirada",
    );
    y -= 68;

    if (sale.fulfillment_type === "delivery" && sale.delivery_address) {
      y = drawSectionTitle(page, kit, "Endereço de entrega", y);
      y = drawTextBlock(page, sale.delivery_address, 34, y, 352, kit.regular, 9.5, 13);
      y -= 8;
    }

    y = drawSectionTitle(page, kit, "Itens do pedido", y);
    for (const item of items) {
      const product = item.products as { name?: string; size_label?: string | null; flavor?: string | null } | null;
      const descriptor = [product?.flavor, product?.size_label].filter(Boolean).join(" • ");
      const itemName = product?.name || "Produto";
      page.drawText(itemName, { x: 34, y, size: 10.5, font: kit.bold, color: pdfColors.TEXT });
      if (descriptor) {
        page.drawText(descriptor, { x: 34, y: y - 12, size: 7.5, font: kit.regular, color: pdfColors.MUTED });
      }
      const qty = `${Number(item.quantity).toLocaleString("pt-BR")} × ${money(item.unit_price)}`;
      page.drawText(qty, { x: 34, y: y - (descriptor ? 25 : 14), size: 8.5, font: kit.regular, color: pdfColors.MUTED });
      const amount = money(item.subtotal);
      page.drawText(amount, {
        x: 386 - kit.bold.widthOfTextAtSize(amount, 10.5),
        y: y - 5,
        size: 10.5,
        font: kit.bold,
        color: pdfColors.TEXT,
      });
      y -= descriptor ? 43 : 34;
      page.drawLine({ start: { x: 34, y: y + 8 }, end: { x: 386, y: y + 8 }, color: pdfColors.LIGHT, thickness: 1 });
    }

    y -= 3;
    const summaryX = 220;
    const right = 386;
    const summary = [
      ["Subtotal", money(sale.gross_amount)],
      ["Desconto", money(sale.discount_amount)],
      ["TOTAL", money(sale.net_amount)],
    ];
    summary.forEach(([label, value], index) => {
      const isTotal = index === 2;
      page.drawText(label, {
        x: summaryX,
        y,
        size: isTotal ? 12 : 9,
        font: isTotal ? kit.bold : kit.regular,
        color: isTotal ? pdfColors.PURPLE : pdfColors.MUTED,
      });
      page.drawText(value, {
        x: right - kit.bold.widthOfTextAtSize(value, isTotal ? 14 : 9),
        y,
        size: isTotal ? 14 : 9,
        font: kit.bold,
        color: isTotal ? pdfColors.GOLD : pdfColors.TEXT,
      });
      y -= isTotal ? 27 : 18;
    });

    y -= 2;
    page.drawRectangle({ x: 28, y: y - 48, width: 364, height: 48, color: pdfColors.PURPLE });
    page.drawText("FORMA DE PAGAMENTO", { x: 42, y: y - 18, size: 7.5, font: kit.bold, color: pdfColors.WHITE });
    page.drawText(paymentLabels[sale.payment_method] || sale.payment_method, {
      x: 42, y: y - 36, size: 11, font: kit.bold, color: pdfColors.WHITE,
    });

    if (sale.notes) {
      y -= 66;
      y = drawSectionTitle(page, kit, "Observações", y);
      drawTextBlock(page, sale.notes, 34, y, 352, kit.regular, 8.5, 12);
    }

    drawFooter(page, kit);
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
    const status = message === "UNAUTHORIZED" ? 401 : message === "FORBIDDEN" ? 403 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
