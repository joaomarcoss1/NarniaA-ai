"use client";

import { useEffect, useMemo, useState } from "react";
import { MapPin, Minus, PackageCheck, Plus, ShoppingCart, Trash2, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { money } from "@/lib/format";
import { ShareReceiptButton } from "@/components/ShareReceiptButton";

type Product = { id: string; name: string; sale_price: number; stock?: number };
type Location = { id: string; name: string };
type Item = { product_id: string; name: string; quantity: number; unit_price: number; stock?: number };

export default function NewSalePage() {
  const router = useRouter();
  const [locations, setLocations] = useState<Location[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [locationId, setLocationId] = useState("");
  const [selected, setSelected] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [discount, setDiscount] = useState(0);
  const [payment, setPayment] = useState("pix");
  const [notes, setNotes] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [fulfillmentType, setFulfillmentType] = useState<"pickup" | "delivery">("pickup");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliveryFee, setDeliveryFee] = useState(0);
  const [amountReceived, setAmountReceived] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [createdSaleId, setCreatedSaleId] = useState("");

  useEffect(() => {
    Promise.all([
      fetch("/api/locations", { credentials: "include" }).then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Falha ao carregar estoques.");
        return body;
      }),
      fetch("/api/products", { credentials: "include" }).then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Falha ao carregar produtos.");
        return body;
      }),
    ])
      .then(([locationRows, productRows]) => {
        setLocations(locationRows);
        setProducts(productRows);
        if (locationRows[0]) setLocationId(locationRows[0].id);
      })
      .catch((error) => setMessage(error instanceof Error ? error.message : "Não foi possível carregar produtos e estoques."));
  }, []);

  useEffect(() => {
    if (!locationId) return;
    fetch(`/api/stock?location_id=${locationId}`, { credentials: "include" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Não foi possível consultar o estoque.");
        return body;
      })
      .then((rows) => {
        const balances = new Map<string, number>(
          rows.map((row: { products: { id: string }; quantity: number }) => [row.products.id, Number(row.quantity)]),
        );
        setProducts((current) => current.map((product) => ({ ...product, stock: balances.get(product.id) ?? 0 })));
      })
      .catch((error) => setMessage(error instanceof Error ? error.message : "Não foi possível consultar o estoque."));
  }, [locationId]);

  const gross = useMemo(() => items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0), [items]);
  const total = Math.max(0, gross - discount + (fulfillmentType === "delivery" ? deliveryFee : 0));
  const change = payment === "cash" ? Math.max(0, amountReceived - total) : 0;

  function addItem() {
    const product = products.find((row) => row.id === selected);
    if (!product) return;
    setItems((current) => {
      const found = current.find((item) => item.product_id === product.id);
      if (found) {
        if (found.quantity + 1 > Number(product.stock || 0)) {
          setMessage(`Estoque insuficiente para ${product.name}.`);
          return current;
        }
        return current.map((item) => item.product_id === product.id ? { ...item, quantity: item.quantity + 1 } : item);
      }
      if (Number(product.stock || 0) <= 0) {
        setMessage(`${product.name} está sem estoque.`);
        return current;
      }
      return [...current, {
        product_id: product.id,
        name: product.name,
        quantity: 1,
        unit_price: Number(product.sale_price),
        stock: product.stock,
      }];
    });
    setSelected("");
  }

  function changeQty(id: string, delta: number) {
    setItems((current) => current.map((item) => {
      if (item.product_id !== id) return item;
      return { ...item, quantity: Math.max(1, Math.min(Number(item.stock || Infinity), item.quantity + delta)) };
    }));
  }

  async function submit() {
    if (!locationId || items.length === 0) {
      setMessage("Selecione um estoque e adicione ao menos um produto.");
      return;
    }
    if (fulfillmentType === "delivery" && !deliveryAddress.trim()) {
      setMessage("Informe o endereço completo para a entrega.");
      return;
    }
    if (discount > gross) {
      setMessage("O desconto não pode ser maior que o subtotal.");
      return;
    }

    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/sales", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json", "x-idempotency-key": crypto.randomUUID() },
        body: JSON.stringify({
          stock_location_id: locationId,
          items: items.map(({ product_id, quantity }) => ({ product_id, quantity })),
          payment_method: payment,
          discount_amount: discount,
          notes,
          customer_name: customerName,
          customer_phone: customerPhone,
          fulfillment_type: fulfillmentType,
          delivery_address: fulfillmentType === "delivery" ? deliveryAddress : undefined,
          delivery_fee: fulfillmentType === "delivery" ? deliveryFee : 0,
          amount_received: payment === "cash" ? amountReceived : undefined,
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Não foi possível registrar a venda.");
      setCreatedSaleId(body.id);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Erro inesperado.");
    } finally {
      setBusy(false);
    }
  }

  if (createdSaleId) {
    return (
      <div className="mx-auto max-w-xl">
        <section className="overflow-hidden rounded-[2rem] bg-white shadow-soft">
          <div className="bg-gradient-to-br from-emerald-500 via-teal-600 to-narnia-800 p-7 text-center text-white">
            <span className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-white/15 ring-8 ring-white/10">
              <PackageCheck size={40} />
            </span>
            <h1 className="mt-5 text-3xl font-black">Venda concluída!</h1>
            <p className="mt-2 text-sm text-white/80">O estoque foi atualizado e o comprovante já está pronto.</p>
          </div>
          <div className="space-y-5 p-5 sm:p-7">
            <div className="rounded-3xl bg-narnia-50 p-5 text-center">
              <p className="text-xs font-bold uppercase tracking-[.18em] text-narnia-500">Total recebido</p>
              <p className="mt-2 text-4xl font-black text-narnia-900">{money(total)}</p>
              {customerName && <p className="mt-2 text-sm text-narnia-600">Cliente: <strong>{customerName}</strong></p>}
            </div>
            <ShareReceiptButton saleId={createdSaleId} customerName={customerName} />
            <div className="grid gap-3 sm:grid-cols-2">
              <button type="button" onClick={() => router.push("/vendas")} className="btn-muted">Ver vendas</button>
              <button type="button" onClick={() => window.location.reload()} className="btn-primary">Nova venda</button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <p className="text-sm text-narnia-500">Vendas</p>
        <h1 className="text-2xl font-bold">Nova venda</h1>
        <p className="mt-1 text-sm text-narnia-600">Registre o pedido e gere um comprovante premium para o cliente.</p>
      </header>

      <section className="card space-y-5 p-5 sm:p-7">
        <div>
          <label className="label">Estoque / ponto de venda</label>
          <select className="input" value={locationId} onChange={(event) => setLocationId(event.target.value)}>
            {locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
          </select>
        </div>

        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <div>
            <label className="label">Adicionar produto</label>
            <select className="input" value={selected} onChange={(event) => setSelected(event.target.value)}>
              <option value="">Selecione...</option>
              {products.map((product) => (
                <option key={product.id} value={product.id} disabled={Number(product.stock || 0) <= 0}>
                  {product.name} — saldo {product.stock ?? 0}
                </option>
              ))}
            </select>
          </div>
          <button type="button" onClick={addItem} disabled={!selected} className="btn-muted self-end">
            <Plus size={18} /> Adicionar
          </button>
        </div>

        {items.length === 0 ? (
          <div className="state-box">
            <ShoppingCart size={24} />
            <strong>Carrinho vazio</strong>
            <span>Adicione os produtos vendidos.</span>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((item) => (
              <article key={item.product_id} className="rounded-2xl border border-narnia-100 p-4">
                <div className="flex justify-between gap-3">
                  <div>
                    <strong>{item.name}</strong>
                    <p className="text-xs text-narnia-500">Disponível: {item.stock ?? 0}</p>
                  </div>
                  <button aria-label={`Remover ${item.name}`} onClick={() => setItems((value) => value.filter((row) => row.product_id !== item.product_id))} className="rounded-lg p-2 text-red-600 hover:bg-red-50">
                    <Trash2 size={18} />
                  </button>
                </div>
                <div className="mt-3 grid grid-cols-[auto_1fr] gap-3 sm:grid-cols-[140px_1fr]">
                  <div className="flex items-center rounded-xl border border-narnia-200">
                    <button aria-label="Diminuir quantidade" className="p-3" onClick={() => changeQty(item.product_id, -1)}><Minus size={16} /></button>
                    <input
                      aria-label="Quantidade"
                      className="min-w-0 flex-1 text-center outline-none"
                      type="number"
                      min="1"
                      max={item.stock}
                      step="1"
                      value={item.quantity}
                      onChange={(event) => setItems((value) => value.map((row) => row.product_id === item.product_id ? { ...row, quantity: Math.max(1, Math.min(Number(row.stock || Infinity), Number(event.target.value) || 1)) } : row))}
                    />
                    <button aria-label="Aumentar quantidade" className="p-3" onClick={() => changeQty(item.product_id, 1)}><Plus size={16} /></button>
                  </div>
                  <div className="flex items-center justify-end rounded-xl bg-narnia-50 px-4 text-right">
                    <div><span className="block text-xs text-narnia-500">Preço unitário</span><strong>{money(item.unit_price)}</strong></div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        <div className="rounded-3xl border border-narnia-100 bg-gradient-to-br from-white to-narnia-50 p-4 sm:p-5">
          <h2 className="flex items-center gap-2 font-bold"><UserRound size={18} /> Dados do cliente</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div><label className="label">Nome do cliente <span className="font-normal text-narnia-400">(opcional)</span></label><input className="input" value={customerName} onChange={(event) => setCustomerName(event.target.value)} maxLength={120} placeholder="Ex.: Maria Silva" autoComplete="name" /></div>
            <div><label className="label">Telefone <span className="font-normal text-narnia-400">(opcional)</span></label><input className="input" value={customerPhone} onChange={(event) => setCustomerPhone(event.target.value)} maxLength={30} placeholder="(99) 99999-9999" inputMode="tel" autoComplete="tel" /></div>
          </div>

          <div className="mt-4">
            <label className="label">Como o cliente receberá?</label>
            <div className="grid grid-cols-2 gap-3">
              <button type="button" onClick={() => setFulfillmentType("pickup")} className={`min-h-20 rounded-2xl border p-3 text-left transition ${fulfillmentType === "pickup" ? "border-narnia-500 bg-narnia-900 text-white ring-4 ring-narnia-100" : "border-narnia-200 bg-white"}`}>
                <PackageCheck size={20} />
                <strong className="mt-2 block text-sm">Retirada</strong>
              </button>
              <button type="button" onClick={() => setFulfillmentType("delivery")} className={`min-h-20 rounded-2xl border p-3 text-left transition ${fulfillmentType === "delivery" ? "border-narnia-500 bg-narnia-900 text-white ring-4 ring-narnia-100" : "border-narnia-200 bg-white"}`}>
                <MapPin size={20} />
                <strong className="mt-2 block text-sm">Entrega</strong>
              </button>
            </div>
          </div>

          {fulfillmentType === "delivery" && (
            <div className="mt-4 animate-[rise-in_.25s_ease_both]">
              <label className="label">Endereço completo da entrega</label>
              <textarea className="input min-h-24 py-3" value={deliveryAddress} onChange={(event) => setDeliveryAddress(event.target.value)} maxLength={300} placeholder="Rua, número, complemento, bairro e referência" autoComplete="street-address" />
              <div className="mt-3"><label className="label">Taxa de entrega</label><input className="input" type="number" min="0" step="0.01" value={deliveryFee} onChange={(event) => setDeliveryFee(Number(event.target.value))} inputMode="decimal" /></div>
            </div>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Forma de pagamento</label>
            <select className="input" value={payment} onChange={(event) => setPayment(event.target.value)}>
              <option value="pix">Pix</option>
              <option value="cash">Dinheiro</option>
              <option value="debit">Cartão de débito</option>
              <option value="credit">Cartão de crédito</option>
              <option value="other">Outro</option>
            </select>
          </div>
          <div>
            <label className="label">Desconto</label>
            <input className="input" type="number" min="0" max={gross} step=".01" value={discount} onChange={(event) => setDiscount(Number(event.target.value))} />
          </div>
        </div>

        {payment === "cash" && <div className="grid gap-4 sm:grid-cols-2"><div><label className="label">Valor recebido</label><input className="input" type="number" min={total} step="0.01" value={amountReceived || ""} onChange={(event) => setAmountReceived(Number(event.target.value))} inputMode="decimal" /></div><div className="rounded-2xl bg-emerald-50 p-4"><span className="text-xs text-emerald-700">Troco</span><strong className="block text-xl text-emerald-800">{money(change)}</strong></div></div>}

        <div>
          <label className="label">Observações</label>
          <textarea className="input min-h-24 py-3" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={500} placeholder="Informações adicionais do pedido" />
        </div>

        <div className="rounded-2xl bg-narnia-50 p-4">
          <div className="flex justify-between text-sm"><span>Subtotal</span><span>{money(gross)}</span></div>
          {fulfillmentType === "delivery" && <div className="mt-2 flex justify-between text-sm"><span>Taxa de entrega</span><span>{money(deliveryFee)}</span></div>}
          <div className="mt-2 flex justify-between text-xl font-bold"><span>Total</span><span>{money(total)}</span></div>
        </div>

        <button onClick={submit} disabled={busy || items.length === 0} className="btn-gold w-full">
          {busy ? "Registrando venda..." : "Finalizar venda"}
        </button>
        {message && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{message}</p>}
      </section>
    </div>
  );
}
