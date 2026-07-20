export type Role = "admin" | "operator";
export type SessionUser = { id:string; displayName:string; role:Role };
export type Product = { id:string; name:string; flavor:string|null; size_label:string|null; current_cost:number; sale_price:number; is_active:boolean };
export type Location = { id:string; name:string; is_active:boolean };
export type StockRow = { id:string; product_id:string; stock_location_id:string; quantity:number; min_quantity:number|null; products:{name:string;flavor:string|null;size_label:string|null}; stock_locations:{name:string} };
