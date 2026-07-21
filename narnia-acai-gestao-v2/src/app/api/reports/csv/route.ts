import { NextResponse } from "next/server";
import { requireUser } from "@/lib/session";
import { loadReportData, oneRelation, parsePeriod, summarizeReport } from "@/lib/reports";

const escapeCell = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
const paymentLabels: Record<string, string> = { pix: "Pix", cash: "Dinheiro", debit: "Débito", credit: "Crédito", other: "Outro" };

export async function GET(request: Request) {
  try {
    await requireUser("reports:view");
    const url = new URL(request.url);
    const { start, end } = parsePeriod(url);
    const type = url.searchParams.get("type") || "sales";
    if (!["sales", "expenses", "stock", "products"].includes(type)) throw new Error("Tipo de relatório inválido");
    const data = await loadReportData(start, end, {
      locationId: url.searchParams.get("location_id") || undefined,
      paymentMethod: url.searchParams.get("payment_method") || undefined,
    });
    let rows: unknown[][];
    if (type === "expenses") {
      rows = [
        ["Data", "Descrição", "Categoria", "Valor", "Pagamento", "Fornecedor", "Status", "Local", "Responsável"],
        ...data.expenses.map((expense) => [
          expense.expense_date, expense.description, expense.category, expense.amount,
          paymentLabels[expense.payment_method] || expense.payment_method, expense.supplier || "",
          expense.status, oneRelation(expense.stock_locations)?.name || "", oneRelation(expense.app_users)?.display_name || "",
        ]),
      ];
    } else if (type === "stock") {
      rows = [
        ["Produto", "Sabor", "Tamanho", "Local", "Quantidade", "Mínimo", "Custo", "Valor em estoque"],
        ...data.stock.map((stock) => {
          const product = oneRelation(stock.products);
          const location = oneRelation(stock.stock_locations);
          return [product?.name || "", product?.flavor || "", product?.size_label || "", location?.name || "", stock.quantity,
            stock.min_quantity ?? product?.default_min_stock ?? 0, product?.current_cost || 0, Number(stock.quantity) * Number(product?.current_cost || 0)];
        }),
      ];
    } else if (type === "products") {
      const summary = summarizeReport(data, start, end);
      rows = [
        ["Produto", "Quantidade vendida", "Receita", "Custo", "Lucro bruto", "Margem (%)"],
        ...summary.topProducts.map((product) => [
          product.name, product.quantity, product.revenue, product.cost, product.profit,
          product.revenue ? (product.profit / product.revenue) * 100 : 0,
        ]),
      ];
    } else {
      rows = [
        ["Data", "Venda", "Cliente", "Telefone", "Pagamento", "Status", "Subtotal", "Desconto", "Entrega", "Total", "Local", "Atendente"],
        ...data.sales.map((sale) => [
          sale.sold_at, sale.id, sale.customer_name || "Consumidor", sale.customer_phone || "",
          paymentLabels[sale.payment_method] || sale.payment_method, sale.status, sale.gross_amount,
          sale.discount_amount, sale.delivery_fee, sale.net_amount, oneRelation(sale.stock_locations)?.name || "",
          oneRelation(sale.app_users)?.display_name || "",
        ]),
      ];
    }
    const csv = "\ufeff" + rows.map((row) => row.map(escapeCell).join(";")).join("\n");
    return new NextResponse(csv, {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="relatorio-narnia-${type}-${start}-${end}.csv"`,
        "cache-control": "private, no-store",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro inesperado";
    const status = message === "UNAUTHORIZED" ? 401 : message === "FORBIDDEN" ? 403 : /período|tipo|max/i.test(message) ? 422 : 500;
    if (status === 500) console.error("[reports/csv]", error);
    return NextResponse.json({ error: status === 500 ? "Não foi possível gerar o arquivo CSV." : message }, { status });
  }
}
