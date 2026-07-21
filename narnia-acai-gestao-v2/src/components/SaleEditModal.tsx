"use client";

import { useEffect, useMemo, useState } from "react";
import { LoaderCircle, Minus, Plus, Save, Trash2, X } from "lucide-react";
import { apiFetch } from "@/lib/client-api";
import { money } from "@/lib/format";

export type ManagedSaleItem = {
  id: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
  products: {
    id: string;
    name: string;
    flavor: string | null;
    size_label: string | null;
    sale_price?: number;
  } | null;
};

export type ManagedSale = {
  id: string;
  stock_location_id: string;
  status: "completed" | "cancelled";
  is_deleted: boolean;
  deleted_at: string | null;
  deletion_reason: string | null;
  gross_amount: number;
  discount_amount: number;
  delivery_fee: number;
  net_amount: number;
  payment_method: string;
  notes: string | null;
  sold_at: string;
  customer_name: string | null;
  customer_phone: string | null;
  fulfillment_type: "pickup" | "delivery";
  delivery_address: string | null;
  amount_received: number | null;
  change_amount: number;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  stock_locations: { name: string } | null;
  app_users: { display_name: string } | null;
  sale_items: ManagedSaleItem[];
};

type Product = {
  id: string;
  name: string;
  flavor: string | null;
  size_label: string | null;
  sale_price: number;
};

type Location = { id: string; name: string };
type EditItem = { product_id: string; name: string; detail: string; quantity: number; unit_price: number };

function localDateTime(value: string) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Fortaleza",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value)).replace(" ", "T");
}

export function SaleEditModal({
  sale,
  onClose,
  onSaved,
}: {
  sale: ManagedSale;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [locations, setLocations] = useState<Location[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [locationId, setLocationId] = useState(sale.stock_location_id);
  const [selectedProduct, setSelectedProduct] = useState("");
  const [items, setItems] = useState<EditItem[]>(() => sale.sale_items.map((item) => ({
    product_id: item.products?.id || "",
    name: item.products?.name || "Produto",
    detail: [item.products?.flavor, item.products?.size_label].filter(Boolean).join(" · "),
    quantity: Number(item.quantity),
    unit_price: Number(item.unit_price),
  })).filter((item) => item.product_id));
  const [payment, setPayment] = useState(sale.payment_method);
  const [discount, setDiscount] = useState(Number(sale.discount_amount));
  const [notes, setNotes] = useState(sale.notes || "");
  const [customerName, setCustomerName] = useState(sale.customer_name || "");
  const [customerPhone, setCustomerPhone] = useState(sale.customer_phone || "");
  const [fulfillmentType, setFulfillmentType] = useState<"pickup" | "delivery">(sale.fulfillment_type);
  const [deliveryAddress, setDeliveryAddress] = useState(sale.delivery_address || "");
  const [deliveryFee, setDeliveryFee] = useState(Number(sale.delivery_fee));
  const [amountReceived, setAmountReceived] = useState(Number(sale.amount_received || 0));
  const [soldAt, setSoldAt] = useState(localDateTime(sale.sold_at));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    Promise.all([
      apiFetch<Location[]>("/api/locations"),
      apiFetch<Product[]>("/api/products"),
    ]).then(([locationRows, productRows]) => {
      setLocations(locationRows);
      setProducts(productRows);
    }).catch((error) => {
      setMessage(error instanceof Error ? error.message : "Não foi possível carregar produtos e estoques.");
    }).finally(() => setLoading(false));
  }, []);

  const gross = useMemo(() => items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0), [items]);
  const total = Math.max(0, gross - discount + (fulfillmentType === "delivery" ? deliveryFee : 0));
  const change = payment === "cash" ? Math.max(0, amountReceived - total) : 0;

  function addProduct() {
    const product = products.find((row) => row.id === selectedProduct);
    if (!product || items.some((item) => item.product_id === product.id)) return;
    setItems((current) => [...current, {
      product_id: product.id,
      name: product.name,
      detail: [product.flavor, product.size_label].filter(Boolean).join(" · "),
      quantity: 1,
      unit_price: Number(product.sale_price),
    }]);
    setSelectedProduct("");
  }

  function updateItem(id: string, patch: Partial<EditItem>) {
    setItems((current) => current.map((item) => item.product_id === id ? { ...item, ...patch } : item));
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!items.length) {
      setMessage("Adicione ao menos um produto.");
      return;
    }
    if (fulfillmentType === "delivery" && !deliveryAddress.trim()) {
      setMessage("Informe o endereço completo da entrega.");
      return;
    }
    if (discount > gross) {
      setMessage("O desconto não pode ser maior que o subtotal.");
      return;
    }
    if (payment === "cash" && amountReceived > 0 && amountReceived < total) {
      setMessage("O valor recebido é menor que o total.");
      return;
    }

    setBusy(true);
    setMessage("");
    try {
      await apiFetch(`/api/sales/${sale.id}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "x-idempotency-key": crypto.randomUUID(),
        },
        body: JSON.stringify({
          stock_location_id: locationId,
          items: items.map(({ product_id, quantity, unit_price }) => ({ product_id, quantity, unit_price })),
          payment_method: payment,
          discount_amount: discount,
          notes,
          customer_name: customerName,
          customer_phone: customerPhone,
          fulfillment_type: fulfillmentType,
          delivery_address: fulfillmentType === "delivery" ? deliveryAddress : null,
          delivery_fee: fulfillmentType === "delivery" ? deliveryFee : 0,
          amount_received: payment === "cash" ? amountReceived || null : null,
          sold_at: new Date(`${soldAt}:00-03:00`).toISOString(),
          reason,
        }),
      });
      onSaved("Venda editada com sucesso. O estoque e o histórico foram atualizados automaticamente.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível editar a venda.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] grid place-items-center bg-narnia-950/65 p-3 backdrop-blur-sm sm:p-5"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}
    >
      <section className="max-h-[96vh] w-full max-w-4xl overflow-y-auto rounded-[2rem] bg-white shadow-2xl">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-narnia-100 bg-white/95 p-5 backdrop-blur">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-narnia-500">Correção de lançamento</p>
            <h2 className="text-xl font-bold">Editar venda #{sale.id.slice(0, 8).toUpperCase()}</h2>
          </div>
          <button type="button" className="rounded-xl p-2 hover:bg-narnia-50" onClick={onClose} disabled={busy}>
            <X size={21} />
          </button>
        </header>

        <form className="space-y-6 p-5 sm:p-7" onSubmit={submit}>
          {loading && <div className="state-box"><LoaderCircle className="animate-spin" /><strong>Carregando dados...</strong></div>}
          {message && <p role="alert" className="rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">{message}</p>}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Data e hora da venda</label>
              <input className="input" type="datetime-local" value={soldAt} onChange={(event) => setSoldAt(event.target.value)} required />
            </div>
            <div>
              <label className="label">Estoque / ponto de venda</label>
              <select className="input" value={locationId} onChange={(event) => setLocationId(event.target.value)} required>
                {locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
              </select>
            </div>
          </div>

          <section className="rounded-3xl border border-narnia-100 p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label className="label">Adicionar produto</label>
                <select className="input" value={selectedProduct} onChange={(event) => setSelectedProduct(event.target.value)}>
                  <option value="">Selecione...</option>
                  {products.filter((product) => !items.some((item) => item.product_id === product.id)).map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name}{product.flavor ? ` · ${product.flavor}` : ""}{product.size_label ? ` · ${product.size_label}` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <button type="button" className="btn-muted" onClick={addProduct} disabled={!selectedProduct}>
                <Plus size={17} />Adicionar
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {items.map((item) => (
                <article key={item.product_id} className="rounded-2xl bg-narnia-50 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div><strong>{item.name}</strong>{item.detail && <p className="text-xs text-narnia-500">{item.detail}</p>}</div>
                    <button type="button" className="rounded-xl p-2 text-red-600 hover:bg-red-50" onClick={() => setItems((current) => current.filter((row) => row.product_id !== item.product_id))}>
                      <Trash2 size={17} />
                    </button>
                  </div>
                  <div className="mt-3 grid gap-3 sm:grid-cols-[180px_1fr_150px] sm:items-end">
                    <div>
                      <label className="label">Quantidade</label>
                      <div className="flex items-center rounded-xl border border-narnia-200 bg-white">
                        <button type="button" className="p-3" onClick={() => updateItem(item.product_id, { quantity: Math.max(0.001, item.quantity - 1) })}><Minus size={15} /></button>
                        <input className="min-w-0 flex-1 bg-transparent text-center outline-none" type="number" min="0.001" step="0.001" value={item.quantity} onChange={(event) => updateItem(item.product_id, { quantity: Math.max(0.001, Number(event.target.value) || 0.001) })} />
                        <button type="button" className="p-3" onClick={() => updateItem(item.product_id, { quantity: item.quantity + 1 })}><Plus size={15} /></button>
                      </div>
                    </div>
                    <div>
                      <label className="label">Preço unitário</label>
                      <input className="input" type="number" min="0" step="0.01" value={item.unit_price} onChange={(event) => updateItem(item.product_id, { unit_price: Math.max(0, Number(event.target.value) || 0) })} />
                    </div>
                    <div className="rounded-2xl bg-white p-3 text-right">
                      <span className="block text-xs text-narnia-500">Subtotal</span>
                      <strong>{money(item.quantity * item.unit_price)}</strong>
                    </div>
                  </div>
                </article>
              ))}
              {!items.length && <div className="state-box"><strong>Nenhum produto</strong><span>Adicione os itens corretos da venda.</span></div>}
            </div>
          </section>

          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label">Cliente</label><input className="input" value={customerName} onChange={(event) => setCustomerName(event.target.value)} maxLength={120} /></div>
            <div><label className="label">Telefone</label><input className="input" value={customerPhone} onChange={(event) => setCustomerPhone(event.target.value)} maxLength={30} inputMode="tel" /></div>
          </div>

          <div>
            <label className="label">Modalidade</label>
            <div className="grid grid-cols-2 gap-3">
              <button type="button" className={`rounded-2xl border p-4 text-left ${fulfillmentType === "pickup" ? "border-narnia-600 bg-narnia-900 text-white" : "border-narnia-200"}`} onClick={() => setFulfillmentType("pickup")}><strong>Retirada</strong></button>
              <button type="button" className={`rounded-2xl border p-4 text-left ${fulfillmentType === "delivery" ? "border-narnia-600 bg-narnia-900 text-white" : "border-narnia-200"}`} onClick={() => setFulfillmentType("delivery")}><strong>Entrega</strong></button>
            </div>
          </div>

          {fulfillmentType === "delivery" && (
            <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
              <div><label className="label">Endereço da entrega</label><textarea className="input min-h-24" value={deliveryAddress} onChange={(event) => setDeliveryAddress(event.target.value)} maxLength={300} /></div>
              <div><label className="label">Taxa de entrega</label><input className="input" type="number" min="0" step="0.01" value={deliveryFee} onChange={(event) => setDeliveryFee(Number(event.target.value) || 0)} /></div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="label">Pagamento</label>
              <select className="input" value={payment} onChange={(event) => setPayment(event.target.value)}>
                <option value="pix">Pix</option><option value="cash">Dinheiro</option><option value="debit">Débito</option><option value="credit">Crédito</option><option value="other">Outro</option>
              </select>
            </div>
            <div><label className="label">Desconto</label><input className="input" type="number" min="0" max={gross} step="0.01" value={discount} onChange={(event) => setDiscount(Number(event.target.value) || 0)} /></div>
            {payment === "cash" && <div><label className="label">Valor recebido</label><input className="input" type="number" min="0" step="0.01" value={amountReceived || ""} onChange={(event) => setAmountReceived(Number(event.target.value) || 0)} /></div>}
          </div>

          <div><label className="label">Observações</label><textarea className="input min-h-24" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={500} /></div>

          <div className="grid gap-4 rounded-3xl bg-narnia-50 p-5 sm:grid-cols-4">
            <Summary label="Subtotal" value={money(gross)} />
            <Summary label="Desconto" value={money(discount)} />
            <Summary label="Total" value={money(total)} strong />
            {payment === "cash" && <Summary label="Troco" value={money(change)} />}
          </div>

          <div>
            <label className="label">Motivo da edição</label>
            <textarea className="input min-h-24" value={reason} onChange={(event) => setReason(event.target.value)} minLength={3} maxLength={300} placeholder="Ex.: quantidade lançada incorretamente" required />
            <p className="mt-2 text-xs text-narnia-500">O motivo e os valores anteriores ficarão registrados na auditoria.</p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <button type="button" className="btn-muted" onClick={onClose} disabled={busy}>Cancelar edição</button>
            <button className="btn-gold" disabled={busy || loading || !items.length}>
              {busy ? <LoaderCircle className="animate-spin" size={17} /> : <Save size={17} />}
              Salvar correções
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function Summary({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return <div><span className="block text-xs text-narnia-500">{label}</span><strong className={strong ? "text-xl text-narnia-900" : "text-base"}>{value}</strong></div>;
}
