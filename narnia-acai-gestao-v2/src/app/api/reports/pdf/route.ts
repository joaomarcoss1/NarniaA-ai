import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/session";
import { adminDb } from "@/lib/supabase";
import {
  createPdfKit, drawFooter, drawInfoCard, drawPremiumHeader,
  drawSectionTitle, drawTextBlock, embedLogo, pdfColors,
} from "@/lib/pdf";

export const runtime = "nodejs";

const money = (value: number | string | null | undefined) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(value || 0));
const number = (value: number | string | null | undefined) =>
  Number(value || 0).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
const dateTime = (value: string) =>
  new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Fortaleza" }).format(new Date(value));
const dateOnly = (value: string) =>
  new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Fortaleza" }).format(new Date(`${value}T12:00:00-03:00`));

export async function GET(req: NextRequest) {
  try {
    await requireUser("reports:view");
    const start = req.nextUrl.searchParams.get("start");
    const end = req.nextUrl.searchParams.get("end");
    const type = req.nextUrl.searchParams.get("type") || "complete";
    if (!start || !end) throw new Error("Período inválido");
    const from = new Date(`${start}T00:00:00-03:00`).toISOString();
    const to = new Date(`${end}T23:59:59.999-03:00`).toISOString();
    const db = adminDb();

    const [
      { data: sales, error: salesError },
      { data: expenses, error: expensesError },
      { data: stock, error: stockError },
    ] = await Promise.all([
      db.from("sales")
        .select("id,sold_at,status,gross_amount,discount_amount,net_amount,payment_method,customer_name,fulfillment_type,stock_locations(name),app_users!sales_created_by_fkey(display_name),sale_items(quantity,unit_price,subtotal,total_cost,products(name))")
        .gte("sold_at", from).lte("sold_at", to).order("sold_at", { ascending: false }),
      db.from("expenses")
        .select("id,description,category,amount,payment_method,expense_date,status,stock_locations(name)")
        .gte("expense_date", from).lte("expense_date", to).order("expense_date", { ascending: false }),
      db.from("stock_levels")
        .select("quantity,min_quantity,products(name,default_min_stock),stock_locations(name)")
        .order("quantity", { ascending: true }),
    ]);
    if (salesError) throw salesError;
    if (expensesError) throw expensesError;
    if (stockError) throw stockError;

    const completed = (sales || []).filter((sale) => sale.status === "completed");
    const activeExpenses = (expenses || []).filter((expense) => expense.status === "active");
    const revenue = completed.reduce((sum, sale) => sum + Number(sale.net_amount), 0);
    const discounts = completed.reduce((sum, sale) => sum + Number(sale.discount_amount), 0);
    const costs = completed.flatMap((sale) => sale.sale_items || []).reduce((sum, item) => sum + Number(item.total_cost), 0);
    const expenseTotal = activeExpenses.reduce((sum, expense) => sum + Number(expense.amount), 0);
    const profit = revenue - costs - expenseTotal;
    const productMap = new Map<string, { name: string; quantity: number; revenue: number }>();
    completed.flatMap((sale) => sale.sale_items || []).forEach((item) => {
      const product = Array.isArray(item.products) ? item.products[0] : item.products;
      const name = product?.name || "Produto";
      const current = productMap.get(name) || { name, quantity: 0, revenue: 0 };
      current.quantity += Number(item.quantity);
      current.revenue += Number(item.subtotal);
      productMap.set(name, current);
    });
    const topProducts = [...productMap.values()].sort((a, b) => b.revenue - a.revenue);

    const kit = await createPdfKit();
    kit.doc.setTitle(`Relatório Nárnia Açaí - ${dateOnly(start)} a ${dateOnly(end)}`);
    const logo = await embedLogo(kit.doc);
    let pageNumber = 0;
    let page = kit.doc.addPage([595.28, 841.89]);
    let y = 676;

    const newPage = (title = "RELATÓRIO GERENCIAL") => {
      pageNumber += 1;
      if (pageNumber > 1) page = kit.doc.addPage([595.28, 841.89]);
      drawPremiumHeader(page, kit, logo, title, `${dateOnly(start)} a ${dateOnly(end)} • Gerado em ${dateTime(new Date().toISOString())}`);
      drawFooter(page, kit, pageNumber);
      y = 676;
    };
    newPage(type === "sales" ? "RELATÓRIO DE VENDAS" : type === "financial" ? "RELATÓRIO FINANCEIRO" : type === "stock" ? "RELATÓRIO DE ESTOQUE" : "RELATÓRIO GERENCIAL");

    drawInfoCard(page, kit, 34, y, 122, "Faturamento", money(revenue));
    drawInfoCard(page, kit, 166, y, 122, "Despesas", money(expenseTotal));
    drawInfoCard(page, kit, 298, y, 122, "Custos", money(costs));
    drawInfoCard(page, kit, 430, y, 131, "Resultado", money(profit));
    y -= 70;
    drawInfoCard(page, kit, 34, y, 122, "Vendas", String(completed.length));
    drawInfoCard(page, kit, 166, y, 122, "Ticket médio", money(completed.length ? revenue / completed.length : 0));
    drawInfoCard(page, kit, 298, y, 122, "Descontos", money(discounts));
    drawInfoCard(page, kit, 430, y, 131, "Itens vendidos", number(topProducts.reduce((s, p) => s + p.quantity, 0)));
    y -= 76;

    const ensureSpace = (needed: number, title?: string) => {
      if (y - needed < 55) {
        newPage(title);
      }
    };

    if (type !== "stock") {
      y = drawSectionTitle(page, kit, "Produtos mais vendidos", y);
      if (!topProducts.length) {
        y = drawTextBlock(page, "Nenhum produto vendido no período.", 34, y, 527, kit.regular, 9.5, 14);
      } else {
        topProducts.slice(0, 10).forEach((item, index) => {
          ensureSpace(28, "RELATÓRIO GERENCIAL • CONTINUAÇÃO");
          page.drawText(`${index + 1}. ${item.name}`, { x: 34, y, size: 9.5, font: kit.bold, color: pdfColors.TEXT });
          const details = `${number(item.quantity)} un. • ${money(item.revenue)}`;
          page.drawText(details, { x: 561 - kit.regular.widthOfTextAtSize(details, 9), y, size: 9, font: kit.regular, color: pdfColors.MUTED });
          y -= 22;
        });
      }
      y -= 8;
    }

    if (type === "complete" || type === "sales") {
      ensureSpace(55, "DETALHAMENTO DE VENDAS");
      y = drawSectionTitle(page, kit, "Vendas do período", y);
      for (const sale of completed) {
        const items = sale.sale_items || [];
        const needed = 44 + items.length * 15;
        ensureSpace(Math.min(needed, 180), "DETALHAMENTO DE VENDAS");
        page.drawText(`#${sale.id.slice(0, 8).toUpperCase()} • ${dateTime(sale.sold_at)}`, { x: 34, y, size: 9.5, font: kit.bold, color: pdfColors.PURPLE });
        const value = money(sale.net_amount);
        page.drawText(value, { x: 561 - kit.bold.widthOfTextAtSize(value, 10), y, size: 10, font: kit.bold, color: pdfColors.GOLD });
        y -= 14;
        const meta = `${sale.customer_name || "Consumidor"} • ${(Array.isArray(sale.stock_locations) ? sale.stock_locations[0] : sale.stock_locations)?.name || "Loja"} • ${sale.fulfillment_type === "delivery" ? "Entrega" : "Retirada"}`;
        y = drawTextBlock(page, meta, 34, y, 527, kit.regular, 8, 11, pdfColors.MUTED);
        for (const item of items) {
          ensureSpace(18, "DETALHAMENTO DE VENDAS");
          const row = `${number(item.quantity)} × ${(Array.isArray(item.products) ? item.products[0] : item.products)?.name || "Produto"} — ${money(item.subtotal)}`;
          y = drawTextBlock(page, row, 46, y, 500, kit.regular, 8.2, 11);
        }
        y -= 7;
        page.drawLine({ start: { x: 34, y }, end: { x: 561, y }, color: pdfColors.LIGHT, thickness: 1 });
        y -= 13;
      }
      if (!completed.length) y = drawTextBlock(page, "Nenhuma venda concluída no período.", 34, y, 527, kit.regular);
    }

    if (type === "complete" || type === "financial") {
      ensureSpace(55, "DESPESAS DO PERÍODO");
      y = drawSectionTitle(page, kit, "Despesas do período", y);
      for (const expense of activeExpenses) {
        ensureSpace(32, "DESPESAS DO PERÍODO");
        page.drawText(expense.description, { x: 34, y, size: 9.2, font: kit.bold, color: pdfColors.TEXT });
        const value = money(expense.amount);
        page.drawText(value, { x: 561 - kit.bold.widthOfTextAtSize(value, 9.5), y, size: 9.5, font: kit.bold, color: pdfColors.TEXT });
        y -= 13;
        page.drawText(`${expense.category} • ${dateTime(expense.expense_date)} • ${(Array.isArray(expense.stock_locations) ? expense.stock_locations[0] : expense.stock_locations)?.name || "Geral"}`, { x: 34, y, size: 7.8, font: kit.regular, color: pdfColors.MUTED });
        y -= 19;
      }
      if (!activeExpenses.length) y = drawTextBlock(page, "Nenhuma despesa ativa no período.", 34, y, 527, kit.regular);
    }

    if (type === "complete" || type === "stock") {
      ensureSpace(55, "POSIÇÃO DE ESTOQUE");
      y = drawSectionTitle(page, kit, "Posição atual do estoque", y);
      for (const row of stock || []) {
        ensureSpace(27, "POSIÇÃO DE ESTOQUE");
        const product = Array.isArray(row.products) ? row.products[0] : row.products;
        const location = Array.isArray(row.stock_locations) ? row.stock_locations[0] : row.stock_locations;
        const min = Number(row.min_quantity ?? product?.default_min_stock ?? 0);
        const qty = Number(row.quantity);
        const status = qty <= min ? "BAIXO" : "OK";
        page.drawText(product?.name || "Produto", { x: 34, y, size: 9, font: kit.bold, color: pdfColors.TEXT });
        page.drawText(location?.name || "Estoque", { x: 265, y, size: 8.2, font: kit.regular, color: pdfColors.MUTED });
        const rightText = `${number(qty)} • ${status}`;
        page.drawText(rightText, { x: 561 - kit.bold.widthOfTextAtSize(rightText, 8.8), y, size: 8.8, font: kit.bold, color: qty <= min ? pdfColors.GOLD : pdfColors.PURPLE });
        y -= 21;
      }
      if (!stock?.length) y = drawTextBlock(page, "Nenhum saldo de estoque encontrado.", 34, y, 527, kit.regular);
    }

    const bytes = await kit.doc.save();
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `inline; filename="relatorio-narnia-${start}-${end}.pdf"`,
        "cache-control": "private, no-store",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado";
    const status = message === "UNAUTHORIZED" ? 401 : message === "FORBIDDEN" ? 403 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
