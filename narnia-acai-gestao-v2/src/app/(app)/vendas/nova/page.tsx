"use client";
import { useEffect, useMemo, useState } from "react";
import { Minus, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { money } from "@/lib/format";

type Product = { id:string; name:string; sale_price:number; stock?:number };
type Location = { id:string; name:string };
type Item = { product_id:string; name:string; quantity:number; unit_price:number; stock?:number };

export default function NewSalePage() {
  const router = useRouter();
  const [locations,setLocations]=useState<Location[]>([]);
  const [products,setProducts]=useState<Product[]>([]);
  const [locationId,setLocationId]=useState("");
  const [selected,setSelected]=useState("");
  const [items,setItems]=useState<Item[]>([]);
  const [discount,setDiscount]=useState(0);
  const [payment,setPayment]=useState("pix");
  const [notes,setNotes]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");

  useEffect(()=>{ Promise.all([
    fetch("/api/locations").then(r=>r.json()),
    fetch("/api/products").then(r=>r.json())
  ]).then(([l,p])=>{setLocations(l);setProducts(p);if(l[0])setLocationId(l[0].id)}).catch(()=>setMessage("Não foi possível carregar produtos e estoques.")); },[]);

  useEffect(()=>{
    if(!locationId) return;
    fetch(`/api/stock?location_id=${locationId}`).then(r=>r.json()).then((rows)=>{
      const balances = new Map<string,number>(rows.map((row:{products:{id:string};quantity:number})=>[row.products.id,Number(row.quantity)]));
      setProducts(current=>current.map(p=>({...p,stock:balances.get(p.id)??0})));
    }).catch(()=>setMessage("Não foi possível consultar o saldo do estoque."));
  },[locationId]);

  const gross=useMemo(()=>items.reduce((sum,item)=>sum+item.quantity*item.unit_price,0),[items]);
  const total=Math.max(0,gross-discount);

  function addItem() {
    const product=products.find(p=>p.id===selected);
    if(!product) return;
    setItems(current=>{
      const found=current.find(i=>i.product_id===product.id);
      if(found) return current.map(i=>i.product_id===product.id?{...i,quantity:i.quantity+1}:i);
      return [...current,{product_id:product.id,name:product.name,quantity:1,unit_price:Number(product.sale_price),stock:product.stock}];
    });
    setSelected("");
  }
  function changeQty(id:string,delta:number) {
    setItems(current=>current.map(i=>i.product_id===id?{...i,quantity:Math.max(.001,i.quantity+delta)}:i));
  }
  async function submit() {
    if(!locationId||items.length===0){setMessage("Selecione um estoque e adicione ao menos um produto.");return}
    setBusy(true);setMessage("");
    try {
      const response=await fetch("/api/sales",{method:"POST",headers:{"content-type":"application/json","x-idempotency-key":crypto.randomUUID()},body:JSON.stringify({
        stock_location_id:locationId,items:items.map(({product_id,quantity,unit_price})=>({product_id,quantity,unit_price})),
        payment_method:payment,discount_amount:discount,notes
      })});
      const body=await response.json();
      if(!response.ok) throw new Error(body.error||"Não foi possível registrar a venda.");
      router.push("/vendas?created=1");router.refresh();
    } catch(error){setMessage(error instanceof Error?error.message:"Erro inesperado.");}
    finally{setBusy(false)}
  }

  return <div className="mx-auto max-w-3xl space-y-6">
    <header><p className="text-sm text-narnia-500">Vendas</p><h1 className="text-2xl font-bold">Nova venda</h1></header>
    <section className="card space-y-5 p-5 sm:p-7">
      <div><label className="label">Estoque / ponto de venda</label><select className="input" value={locationId} onChange={e=>setLocationId(e.target.value)}>{locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></div>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <div><label className="label">Adicionar produto</label><select className="input" value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Selecione...</option>{products.map(p=><option key={p.id} value={p.id}>{p.name} — saldo {p.stock??0}</option>)}</select></div>
        <button type="button" onClick={addItem} disabled={!selected} className="btn-muted self-end"><Plus size={18}/>Adicionar</button>
      </div>
      {items.length===0?<div className="state-box"><ShoppingCart size={24}/><strong>Carrinho vazio</strong><span>Adicione os produtos vendidos.</span></div>:
      <div className="space-y-3">{items.map(item=><article key={item.product_id} className="rounded-2xl border border-narnia-100 p-4">
        <div className="flex justify-between gap-3"><div><strong>{item.name}</strong><p className="text-xs text-narnia-500">Disponível: {item.stock??0}</p></div><button aria-label={`Remover ${item.name}`} onClick={()=>setItems(v=>v.filter(i=>i.product_id!==item.product_id))} className="rounded-lg p-2 text-red-600 hover:bg-red-50"><Trash2 size={18}/></button></div>
        <div className="mt-3 grid grid-cols-[auto_1fr] gap-3 sm:grid-cols-[140px_1fr]">
          <div className="flex items-center rounded-xl border border-narnia-200"><button aria-label="Diminuir quantidade" className="p-3" onClick={()=>changeQty(item.product_id,-1)}><Minus size={16}/></button><input aria-label="Quantidade" className="min-w-0 flex-1 text-center outline-none" type="number" min=".001" step=".001" value={item.quantity} onChange={e=>setItems(v=>v.map(i=>i.product_id===item.product_id?{...i,quantity:Number(e.target.value)}:i))}/><button aria-label="Aumentar quantidade" className="p-3" onClick={()=>changeQty(item.product_id,1)}><Plus size={16}/></button></div>
          <div><label className="sr-only">Preço unitário</label><input className="input" type="number" min="0" step=".01" value={item.unit_price} onChange={e=>setItems(v=>v.map(i=>i.product_id===item.product_id?{...i,unit_price:Number(e.target.value)}:i))}/></div>
        </div>
      </article>)}</div>}
      <div className="grid gap-4 sm:grid-cols-2"><div><label className="label">Forma de pagamento</label><select className="input" value={payment} onChange={e=>setPayment(e.target.value)}><option value="pix">Pix</option><option value="cash">Dinheiro</option><option value="debit">Cartão de débito</option><option value="credit">Cartão de crédito</option><option value="other">Outro</option></select></div><div><label className="label">Desconto</label><input className="input" type="number" min="0" step=".01" value={discount} onChange={e=>setDiscount(Number(e.target.value))}/></div></div>
      <div><label className="label">Observações</label><textarea className="input min-h-24 py-3" value={notes} onChange={e=>setNotes(e.target.value)} maxLength={500}/></div>
      <div className="rounded-2xl bg-narnia-50 p-4"><div className="flex justify-between text-sm"><span>Subtotal</span><span>{money(gross)}</span></div><div className="mt-2 flex justify-between text-xl font-bold"><span>Total</span><span>{money(total)}</span></div></div>
      <button onClick={submit} disabled={busy||items.length===0} className="btn-gold w-full">{busy?"Registrando venda...":"Finalizar venda"}</button>
      {message&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{message}</p>}
    </section>
  </div>;
}
