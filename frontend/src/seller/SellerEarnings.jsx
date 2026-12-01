import { useEffect, useState } from "react";
import { api, formatPrice } from "../api.js";

const LABEL = { PENDING: "Pending", SHIPPED: "Shipped", DELIVERED: "Delivered" };

export default function SellerEarnings() {
  const [d, setD] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/seller/earnings/").then(setD).catch(() => setError("Could not load your earnings."));
  }, []);

  if (error) return <p className="adm-error">{error}</p>;
  if (!d) return <p>Loading...</p>;

  const cards = [
    ["Delivered sales", formatPrice(d.delivered_sales), "blue"],
    [`Shop commission (${d.commission_percent}%)`, formatPrice(d.commission), "purple"],
    ["Paid to you", formatPrice(d.paid), "orange"],
    ["Balance to be paid", formatPrice(d.balance), "green"],
  ];

  return (
    <>
      <h1>Earnings</h1>
      <p className="adm-muted">
        An order counts as earned once it is delivered. Orders still on the way ({formatPrice(d.pending)} for you) are
        added when they arrive. Returns are not deducted here yet, so the shop will tell you about any adjustments.
      </p>
      <div className="adm-stats">
        {cards.map(([label, value, tone]) => (
          <div key={label} className={`adm-stat ${tone}`}><span>{label}</span><strong>{value}</strong></div>
        ))}
      </div>

      <section className="adm-card adm-scroll">
        <div className="adm-head"><h2>Payments we made to you</h2></div>
        <table className="adm-table">
          <thead><tr><th>Date</th><th>Amount</th><th>Reference</th></tr></thead>
          <tbody>
            {d.payouts.length === 0 && <tr><td colSpan="3" className="adm-muted">No payments yet.</td></tr>}
            {d.payouts.map((p) => (
              <tr key={p.id}><td>{new Date(p.paid_on).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</td><td>{formatPrice(p.amount)}</td><td>{p.reference || p.note}</td></tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="adm-card adm-scroll" style={{ marginTop: 16 }}>
        <div className="adm-head"><h2>Sales</h2></div>
        <table className="adm-table">
          <thead><tr><th>Order</th><th>Product</th><th>Qty</th><th>Sale</th><th>Commission</th><th>You earn</th><th>Status</th></tr></thead>
          <tbody>
            {d.lines.length === 0 && <tr><td colSpan="7" className="adm-muted">No sales yet.</td></tr>}
            {d.lines.map((l, i) => (
              <tr key={i}>
                <td>{l.order_number}</td><td>{l.name}</td><td>{l.quantity}</td>
                <td>{formatPrice(l.sale)}</td><td>{formatPrice(l.commission)}</td><td>{formatPrice(l.net)}</td>
                <td>{LABEL[l.status] || l.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
