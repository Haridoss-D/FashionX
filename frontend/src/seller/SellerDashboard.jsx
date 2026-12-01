import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, formatPrice } from "../api.js";

export default function SellerDashboard() {
  const [s, setS] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/seller/stats/").then(setS).catch(() => setError("Could not load your dashboard."));
  }, []);

  if (error) return <p className="adm-error">{error}</p>;
  if (!s) return <p>Loading...</p>;

  const cards = [
    ["Live products", s.live, "blue"],
    ["Orders to pack", s.to_pack, "orange"],
    ["Total orders", s.orders, "purple"],
    ["Balance to be paid", formatPrice(s.balance), "green"],
  ];

  return (
    <>
      <h1>Dashboard</h1>
      {s.waiting > 0 && (
        <p><Link to="/seller/products" className="adm-link">{s.waiting} product(s) waiting for the shop to approve</Link></p>
      )}
      {s.to_pack > 0 && (
        <p><Link to="/seller/orders" className="adm-link">{s.to_pack} item(s) waiting to be packed</Link></p>
      )}
      <div className="adm-stats">
        {cards.map(([label, value, tone]) => (
          <div key={label} className={`adm-stat ${tone}`}><span>{label}</span><strong>{value}</strong></div>
        ))}
      </div>

      <div className="adm-grid">
        <section className="adm-card">
          <div className="adm-head"><h2>Your earnings</h2><Link to="/seller/earnings" className="adm-link">Details</Link></div>
          <table className="adm-table">
            <tbody>
              <tr><td>Sales delivered</td><td>{formatPrice(s.delivered_sales)}</td></tr>
              <tr><td>Shop commission ({s.seller.commission_percent}%)</td><td>− {formatPrice(s.commission)}</td></tr>
              <tr><td><strong>Your earnings</strong></td><td><strong>{formatPrice(s.earned)}</strong></td></tr>
              <tr><td>Already paid to you</td><td>− {formatPrice(s.paid)}</td></tr>
              <tr><td><strong>Balance to be paid</strong></td><td><strong>{formatPrice(s.balance)}</strong></td></tr>
            </tbody>
          </table>
          <p className="adm-muted">Orders still on the way are not counted yet: {formatPrice(s.pending)} pending.</p>
        </section>

        <section className="adm-card">
          <div className="adm-head"><h2>Running low on stock</h2></div>
          {s.low_stock.length === 0 ? <p className="adm-muted">All your live products have enough stock.</p> : (
            <table className="adm-table">
              <tbody>{s.low_stock.map((p) => <tr key={p.name}><td>{p.name}</td><td className="adm-low">{p.stock} left</td></tr>)}</tbody>
            </table>
          )}
        </section>
      </div>
    </>
  );
}
