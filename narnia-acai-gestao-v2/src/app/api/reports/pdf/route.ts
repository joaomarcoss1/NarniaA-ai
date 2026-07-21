import { NextResponse } from "next/server";
import { requireUser } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { loadReportData, oneRelation, parsePeriod, summarizeReport } from "@/lib/reports";
import { createPdfKit, drawFooter, drawInfoCard, drawPremiumHeader, drawSectionTitle, drawTextBlock, embedLogo, fitFontSize, pdfColors, wrapText } from "@/lib/pdf";

export const runtime="nodejs";
const PAGE_WIDTH=595.28;const PAGE_HEIGHT=841.89;const LEFT=34;const RIGHT=561;const WIDTH=RIGHT-LEFT;const BOTTOM=55;
const money=(value:unknown)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(Number(value||0));
const number=(value:unknown)=>Number(value||0).toLocaleString("pt-BR",{maximumFractionDigits:3});
const dateTime=(value:string)=>new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short",timeZone:"America/Fortaleza"}).format(new Date(value));
const dateOnly=(value:string)=>new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeZone:"America/Fortaleza"}).format(new Date(`${value}T12:00:00-03:00`));
const payments:Record<string,string>={pix:"Pix",cash:"Dinheiro",debit:"Débito",credit:"Crédito",other:"Outro"};

export async function GET(request:Request){try{
  const user=await requireUser("reports:view");const url=new URL(request.url);const {start,end}=parsePeriod(url);const type=url.searchParams.get("type")||"complete";if(!["complete","sales","financial","stock","products","expenses"].includes(type))throw new Error("Tipo de relatório inválido");
  const [settings,data]=await Promise.all([getSettings(),loadReportData(start,end,{locationId:url.searchParams.get("location_id")||undefined,paymentMethod:url.searchParams.get("payment_method")||undefined})]);const summary=summarizeReport(data,start,end);const kit=await createPdfKit();const logo=await embedLogo(kit.doc);kit.doc.setTitle(`${titleOf(type)} - ${dateOnly(start)} a ${dateOnly(end)}`);
  let page=kit.doc.addPage([PAGE_WIDTH,PAGE_HEIGHT]);let y=0;let pageCount=0;
  function newPage(title=titleOf(type),continuation=false){pageCount+=1;if(pageCount>1)page=kit.doc.addPage([PAGE_WIDTH,PAGE_HEIGHT]);y=drawPremiumHeader(page,kit,logo,continuation?`${title} - CONTINUAÇÃO`:title,`${dateOnly(start)} a ${dateOnly(end)} • Emitido por ${user.displayName}`);const company=[settings.company.phone,settings.company.address,settings.company.document].filter(Boolean).join(" • ");if(company)y=drawTextBlock(page,company,LEFT,y,WIDTH,kit.regular,8,11,pdfColors.MUTED,2)-8;}
  function ensure(space:number,title?:string){if(y-space<BOTTOM)newPage(title||titleOf(type),true)}
  function row(label:string,value:string,options:{bold?:boolean;color?:typeof pdfColors.PURPLE}={}){ensure(22);const labelLines=wrapText(label,options.bold?kit.bold:kit.regular,9.2,375).slice(0,2);labelLines.forEach((line,i)=>page.drawText(line,{x:LEFT+8,y:y-i*11,size:9.2,font:options.bold?kit.bold:kit.regular,color:options.color||pdfColors.TEXT}));const size=fitFontSize(value,kit.bold,130,9.5,7);page.drawText(value,{x:RIGHT-kit.bold.widthOfTextAtSize(value,size),y,size,font:kit.bold,color:options.color||pdfColors.TEXT});y-=Math.max(21,labelLines.length*11+7);page.drawLine({start:{x:LEFT+8,y:y+6},end:{x:RIGHT,y:y+6},color:pdfColors.LIGHT,thickness:.7});}
  newPage();
  const cards=[
    ["Faturamento",money(summary.revenue)],["Custos",money(summary.costs)],["Despesas",money(summary.expenses)],["Resultado",money(summary.profit)],
    ["Vendas",String(summary.salesCount)],["Canceladas",String(summary.cancelledSales)],["Ticket médio",money(summary.averageTicket)],["Margem",`${summary.margin.toFixed(1)}%`],
  ];
  cards.forEach(([label,value],i)=>{const col=i%4;const rowIndex=Math.floor(i/4);drawInfoCard(page,kit,LEFT+col*132,y-rowIndex*68,col===3?131:122,label,value)});y-=148;

  if(type==="complete"||type==="financial"){
    y=drawSectionTitle(page,kit,"Resumo financeiro",y);row("Receita bruta de produtos",money(summary.gross));row("Taxas de entrega",money(summary.deliveryFees));row("Descontos concedidos",money(summary.discount));row("Custo dos produtos vendidos",money(summary.costs));row("Despesas operacionais",money(summary.expenses));row("Lucro líquido",money(summary.profit),{bold:true,color:summary.profit>=0?pdfColors.PURPLE:pdfColors.GOLD});y-=8;
    ensure(70,"RESUMO FINANCEIRO");y=drawSectionTitle(page,kit,"Receita por forma de pagamento",y);if(!summary.payments.length)row("Sem vendas no período","-");else summary.payments.forEach(item=>row(payments[item.label]||item.label,money(item.value)));
    ensure(70,"RESUMO FINANCEIRO");y=drawSectionTitle(page,kit,"Despesas por categoria",y);if(!summary.expenseCategories.length)row("Sem despesas no período","-");else summary.expenseCategories.forEach(item=>row(item.label,money(item.value)));
  }

  if(type==="complete"||type==="products"){
    ensure(70,"DESEMPENHO DE PRODUTOS");y=drawSectionTitle(page,kit,"Desempenho dos produtos",y);if(!summary.topProducts.length)row("Nenhum produto vendido","-");else summary.topProducts.forEach((item,index)=>row(`${index+1}. ${item.name} • ${number(item.quantity)} un.`,`${money(item.revenue)} • lucro ${money(item.profit)}`));
  }

  if(type==="complete"||type==="sales"){
    ensure(70,"DETALHAMENTO DE VENDAS");y=drawSectionTitle(page,kit,"Vendas do período",y);if(!data.sales.length)row("Nenhuma venda encontrada","-");
    for(const sale of data.sales){const status=sale.status==="cancelled"?"CANCELADA":"CONCLUÍDA";ensure(58,"DETALHAMENTO DE VENDAS");const title=`#${sale.id.slice(0,8).toUpperCase()} • ${dateTime(sale.sold_at)} • ${status}`;page.drawText(title,{x:LEFT,y,size:9.5,font:kit.bold,color:sale.status==="cancelled"?pdfColors.GOLD:pdfColors.PURPLE});const total=money(sale.net_amount);page.drawText(total,{x:RIGHT-kit.bold.widthOfTextAtSize(total,10),y,size:10,font:kit.bold,color:pdfColors.TEXT});y-=14;const meta=[sale.customer_name||"Consumidor",sale.customer_phone,oneRelation(sale.stock_locations)?.name,sale.fulfillment_type==="delivery"?"Entrega":"Retirada",payments[sale.payment_method]||sale.payment_method,oneRelation(sale.app_users)?.display_name].filter(Boolean).join(" • ");y=drawTextBlock(page,meta,LEFT,y,WIDTH,kit.regular,8,11,pdfColors.MUTED);if(sale.cancellation_reason)y=drawTextBlock(page,`Motivo: ${sale.cancellation_reason}`,LEFT+8,y,WIDTH-8,kit.regular,8,11,pdfColors.GOLD);
      for(const item of sale.sale_items||[]){ensure(18,"DETALHAMENTO DE VENDAS");const product=oneRelation(item.products);const text=`${number(item.quantity)} × ${[product?.name,product?.flavor,product?.size_label].filter(Boolean).join(" · ")} • ${money(item.unit_price)} = ${money(item.subtotal)}`;y=drawTextBlock(page,text,LEFT+12,y,WIDTH-12,kit.regular,8.2,11)}y-=8;page.drawLine({start:{x:LEFT,y},end:{x:RIGHT,y},color:pdfColors.BORDER,thickness:.8});y-=12;
    }
  }

  if(type==="complete"||type==="expenses"){
    ensure(70,"DESPESAS DO PERÍODO");y=drawSectionTitle(page,kit,"Despesas do período",y);if(!data.expenses.length)row("Nenhuma despesa encontrada","-");for(const expense of data.expenses){const local=oneRelation(expense.stock_locations)?.name||"Geral";const responsible=oneRelation(expense.app_users)?.display_name||"Equipe";row(`${expense.description} • ${expense.category} • ${dateTime(expense.expense_date)} • ${local} • ${responsible}${expense.status==="cancelled"?" • CANCELADA":""}`,money(expense.amount),{color:expense.status==="cancelled"?pdfColors.GOLD:undefined});if(expense.cancellation_reason)y=drawTextBlock(page,`Motivo: ${expense.cancellation_reason}`,LEFT+8,y,WIDTH-8,kit.regular,7.8,10,pdfColors.MUTED)}
  }

  if(type==="complete"||type==="stock"){
    ensure(70,"POSIÇÃO DE ESTOQUE");y=drawSectionTitle(page,kit,"Posição atual do estoque",y);if(!data.stock.length)row("Nenhum saldo encontrado","-");for(const stock of data.stock){const product=oneRelation(stock.products);const location=oneRelation(stock.stock_locations);const min=Number(stock.min_quantity??product?.default_min_stock??0);const low=min>0&&Number(stock.quantity)<=min;const value=Number(stock.quantity)*Number(product?.current_cost||0);row(`${[product?.name,product?.flavor,product?.size_label].filter(Boolean).join(" · ")} • ${location?.name||"Estoque"} • mínimo ${number(min)}`,`${number(stock.quantity)} • ${money(value)}${low?" • BAIXO":""}`,{color:low?pdfColors.GOLD:undefined})}
  }

  ensure(54);y-=10;page.drawText(settings.company.receipt_message||"Nárnia Açaí Gestão",{x:LEFT,y,size:9,font:kit.bold,color:pdfColors.PURPLE});page.drawText(`Relatório gerencial • Gerado em ${dateTime(new Date().toISOString())}`,{x:LEFT,y:y-16,size:7.5,font:kit.regular,color:pdfColors.MUTED});
  const pages=kit.doc.getPages();pages.forEach((p,index)=>drawFooter(p,kit,index+1,pages.length,`${settings.company.name} • Relatório gerencial`));const bytes=await kit.doc.save();return new NextResponse(Buffer.from(bytes),{headers:{"content-type":"application/pdf","content-disposition":`inline; filename="relatorio-narnia-${type}-${start}-${end}.pdf"`,"cache-control":"private, no-store"}})
}catch(error){const message=error instanceof Error?error.message:"Erro inesperado";const status=message==="UNAUTHORIZED"?401:message==="FORBIDDEN"?403:/período|tipo|max/i.test(message)?422:500;if(status===500)console.error("[reports/pdf]",error);return NextResponse.json({error:status===500?"Não foi possível gerar o relatório.":message},{status})}}

function titleOf(type:string){return type==="sales"?"RELATÓRIO DE VENDAS":type==="financial"?"RELATÓRIO FINANCEIRO":type==="stock"?"RELATÓRIO DE ESTOQUE":type==="products"?"RELATÓRIO DE PRODUTOS":type==="expenses"?"RELATÓRIO DE DESPESAS":"RELATÓRIO GERENCIAL"}
