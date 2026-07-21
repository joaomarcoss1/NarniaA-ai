import "server-only";
import { adminDb } from "./supabase";

export type ReportFilters = { locationId?: string; paymentMethod?: string };
export type ReportProduct = { name: string; flavor: string | null; size_label: string | null };
export type ReportSaleItem = { quantity: number; unit_price: number; subtotal: number; total_cost: number; products: ReportProduct | ReportProduct[] | null };
export type ReportSale = {
  id:string;sold_at:string;status:"completed"|"cancelled";gross_amount:number;discount_amount:number;delivery_fee:number;net_amount:number;
  payment_method:string;customer_name:string|null;customer_phone:string|null;fulfillment_type:"pickup"|"delivery";delivery_address:string|null;
  cancellation_reason:string|null;stock_locations:{name:string}|Array<{name:string}>|null;app_users:{display_name:string}|Array<{display_name:string}>|null;sale_items:ReportSaleItem[];
};
export type ReportExpense={id:string;description:string;category:string;amount:number;payment_method:string;expense_date:string;status:"active"|"cancelled";supplier:string|null;cancellation_reason:string|null;stock_locations:{name:string}|Array<{name:string}>|null;app_users:{display_name:string}|Array<{display_name:string}>|null};
export type ReportStock={quantity:number;min_quantity:number|null;products:{id:string;name:string;flavor:string|null;size_label:string|null;default_min_stock:number;current_cost:number;is_active:boolean}|Array<{id:string;name:string;flavor:string|null;size_label:string|null;default_min_stock:number;current_cost:number;is_active:boolean}>;stock_locations:{id:string;name:string;is_active:boolean}|Array<{id:string;name:string;is_active:boolean}>};
export type ReportMovement={movement_type:string;quantity:number;product_id:string;stock_location_id:string};

export function parsePeriod(url: URL) {
  const start=url.searchParams.get("start")||"";const end=url.searchParams.get("end")||"";
  if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(end))throw new Error("Período inválido");
  const startDate=new Date(`${start}T12:00:00-03:00`);const endDate=new Date(`${end}T12:00:00-03:00`);
  if(Number.isNaN(startDate.valueOf())||Number.isNaN(endDate.valueOf())||startDate>endDate)throw new Error("Período inválido");
  const days=Math.floor((endDate.valueOf()-startDate.valueOf())/86400000)+1;if(days>366)throw new Error("O período máximo permitido é de 366 dias");
  return {start,end,from:new Date(`${start}T00:00:00-03:00`).toISOString(),to:new Date(`${end}T23:59:59.999-03:00`).toISOString()};
}

const one=<T>(value:T|T[]|null|undefined)=>Array.isArray(value)?value[0]??null:value??null;
export { one as oneRelation };

export async function loadReportData(start:string,end:string,filters:ReportFilters={}){
  const from=new Date(`${start}T00:00:00-03:00`).toISOString();const to=new Date(`${end}T23:59:59.999-03:00`).toISOString();const db=adminDb();
  let salesQuery=db.from("sales").select("id,sold_at,status,gross_amount,discount_amount,delivery_fee,net_amount,payment_method,customer_name,customer_phone,fulfillment_type,delivery_address,cancellation_reason,stock_location_id,stock_locations(name),app_users!sales_created_by_fkey(display_name),sale_items(quantity,unit_price,subtotal,total_cost,products(name,flavor,size_label))").eq("is_deleted",false).gte("sold_at",from).lte("sold_at",to).order("sold_at",{ascending:false});
  let expensesQuery=db.from("expenses").select("id,description,category,amount,payment_method,expense_date,status,supplier,cancellation_reason,stock_location_id,stock_locations(name),app_users!expenses_created_by_fkey(display_name)").eq("is_deleted",false).gte("expense_date",from).lte("expense_date",to).order("expense_date",{ascending:false});
  if(filters.locationId){salesQuery=salesQuery.eq("stock_location_id",filters.locationId);expensesQuery=expensesQuery.eq("stock_location_id",filters.locationId)}
  if(filters.paymentMethod)salesQuery=salesQuery.eq("payment_method",filters.paymentMethod);
  const [{data:sales,error:salesError},{data:expenses,error:expensesError},{data:stock,error:stockError},{data:movements,error:movementsError}]=await Promise.all([
    salesQuery,expensesQuery,
    db.from("stock_levels").select("quantity,min_quantity,products!inner(id,name,flavor,size_label,default_min_stock,current_cost,is_active),stock_locations!inner(id,name,is_active)").eq("products.is_active",true).eq("stock_locations.is_active",true).order("quantity"),
    db.from("stock_movements").select("movement_type,quantity,product_id,stock_location_id").gte("created_at",from).lte("created_at",to),
  ]);
  if(salesError)throw salesError;if(expensesError)throw expensesError;if(stockError)throw stockError;if(movementsError)throw movementsError;
  return {sales:(sales??[]) as unknown as ReportSale[],expenses:(expenses??[]) as unknown as ReportExpense[],stock:(stock??[]) as unknown as ReportStock[],movements:(movements??[]) as ReportMovement[]};
}

export function summarizeReport(data:Awaited<ReturnType<typeof loadReportData>>,start:string,end:string){
  const completed=data.sales.filter(s=>s.status==="completed");const cancelled=data.sales.filter(s=>s.status==="cancelled");const activeExpenses=data.expenses.filter(e=>e.status==="active");const cancelledExpenses=data.expenses.filter(e=>e.status==="cancelled");
  const revenue=completed.reduce((sum,s)=>sum+Number(s.net_amount),0);const gross=completed.reduce((sum,s)=>sum+Number(s.gross_amount),0);const deliveryFees=completed.reduce((sum,s)=>sum+Number(s.delivery_fee||0),0);const discount=completed.reduce((sum,s)=>sum+Number(s.discount_amount),0);const costs=completed.flatMap(s=>s.sale_items||[]).reduce((sum,i)=>sum+Number(i.total_cost),0);const expenses=activeExpenses.reduce((sum,e)=>sum+Number(e.amount),0);const profit=revenue-costs-expenses;
  const products=new Map<string,{name:string;quantity:number;revenue:number;cost:number;profit:number}>();for(const item of completed.flatMap(s=>s.sale_items||[])){const product=one(item.products);const name=[product?.name,product?.flavor,product?.size_label].filter(Boolean).join(" · ")||"Produto";const current=products.get(name)||{name,quantity:0,revenue:0,cost:0,profit:0};current.quantity+=Number(item.quantity);current.revenue+=Number(item.subtotal);current.cost+=Number(item.total_cost);current.profit=current.revenue-current.cost;products.set(name,current)}
  const payments=new Map<string,number>();for(const sale of completed)payments.set(sale.payment_method,(payments.get(sale.payment_method)||0)+Number(sale.net_amount));
  const expenseCategories=new Map<string,number>();for(const expense of activeExpenses)expenseCategories.set(expense.category,(expenseCategories.get(expense.category)||0)+Number(expense.amount));
  const daily=new Map<string,{date:string;revenue:number;sales:number;expenses:number}>();const cursor=new Date(`${start}T12:00:00-03:00`);const last=new Date(`${end}T12:00:00-03:00`);while(cursor<=last){const key=cursor.toISOString().slice(0,10);daily.set(key,{date:key,revenue:0,sales:0,expenses:0});cursor.setDate(cursor.getDate()+1)}
  for(const sale of completed){const key=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Fortaleza"}).format(new Date(sale.sold_at));const row=daily.get(key);if(row){row.revenue+=Number(sale.net_amount);row.sales+=1}}
  for(const expense of activeExpenses){const key=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Fortaleza"}).format(new Date(expense.expense_date));const row=daily.get(key);if(row)row.expenses+=Number(expense.amount)}
  const stockValue=data.stock.reduce((sum,row)=>{const product=one(row.products);return sum+Number(row.quantity)*Number(product?.current_cost||0)},0);const lowStock=data.stock.filter(row=>{const product=one(row.products);const min=Number(row.min_quantity??product?.default_min_stock??0);return min>0&&Number(row.quantity)<=min}).length;
  return {period:{start,end},salesCount:completed.length,cancelledSales:cancelled.length,gross,revenue,deliveryFees,discount,costs,expenses,cancelledExpenses:cancelledExpenses.length,profit,margin:revenue?profit/revenue*100:0,averageTicket:completed.length?revenue/completed.length:0,itemsSold:[...products.values()].reduce((sum,p)=>sum+p.quantity,0),topProducts:[...products.values()].sort((a,b)=>b.quantity-a.quantity),payments:[...payments].map(([label,value])=>({label,value})).sort((a,b)=>b.value-a.value),expenseCategories:[...expenseCategories].map(([label,value])=>({label,value})).sort((a,b)=>b.value-a.value),daily:[...daily.values()],stockValue,lowStock};
}
