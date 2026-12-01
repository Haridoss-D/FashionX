import { useEffect, useState } from "react";
import { api, formatPrice } from "../api.js";

const LABEL = { PENDING: "Pending", SHIPPED: "Shipped", DELIVERED: "Delivered", CANCELLED: "Cancelled" };

export default function SellerOrders() {
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/seller/orders/").then(setOrders).catch(() => setError("Could not load orders."));
  }, []);

  const pack = async (orderNumber, item) => {
    setError("");
    try {
      const saved = await api(`/seller/order-items/${item.id}/`, { method: "PATCH", body: JSON.stringify({ packed: !item.packed }) });
      setOrders((list) =>
        list.map((o) => o.order_number !== orderNumber ? o : { ...o, items: o.items.map((i) => (i.id === item.id ? { ...i, packed: saved.packed } : i)) })
      );
    } catch (err) {
      setError(err.data?.detail || "Could not update the item.");
    }
  };

  if (!orders) return error ? <p className="adm-error">{error}</p> : <p>Loading...</p>;

  return (
    <>
      <h1>Orders</h1>
      <p className="adm-muted">
        These are the orders that include your products. Pack each item and tick it as packed. The shop handles pickup
        and delivery. For privacy, customer names and addresses are not shown.
      </p>
      {error && <p className="adm-error" role="alert">{error}</p>}
      {orders.length === 0 && <p className="adm-muted">No orders yet.</p>}
      {orders.map((o) => (
        <article className="adm-card adm-seller" key={o.order_number}>
          <div className="adm-head">
            <div>
              <strong>#{o.order_number}</strong>{" "}
              <span className={`status status-${o.status.toLowerCase()}`}>{LABEL[o.status]}</span>
              <p className="adm-muted">
                {new Date(o.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                {" · "}Your items: {formatPrice(o.my_total)}
              </p>
            </div>
          </div>
          {o.items.map((i) => (
            <div className="adm-pack" key={i.id}>
              <span>
                {i.name} <span className="adm-muted">{[i.color, i.size].filter(Boolean).join(", ")}</span> × {i.quantity} · {formatPrice(i.price * i.quantity)}
              </span>
              {o.status === "PENDING" ? (
                <label className="adm-check">
                  <input type="checkbox" checked={i.packed} onChange={() => pack(o.order_number, i)} /> Packed
                </label>
              ) : (
                <span className="adm-muted">{i.packed ? "Packed" : ""}</span>
              )}
            </div>
          ))}
        </article>
      ))}
    </>
  );
}
