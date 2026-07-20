export const money = (value:number | string | null | undefined) =>
  new Intl.NumberFormat("pt-BR", { style:"currency", currency:"BRL" }).format(Number(value ?? 0));
export const dateTime = (value:string | Date) =>
  new Intl.DateTimeFormat("pt-BR", { dateStyle:"short", timeStyle:"short", timeZone:"America/Fortaleza" }).format(new Date(value));
