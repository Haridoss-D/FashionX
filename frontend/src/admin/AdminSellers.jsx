import { useEffect, useState } from "react";
import { api, formatPrice } from "../api.js";

function SellerCard({ seller, onChange }) {
  const [rate, setRate] = useState(seller.commission_percent || "");
  const [pay, setPay] = useState({ amount: "", reference: "" });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const update = async (changes, done) => {
    setBusy(true);
    setMsg("");
    try {
      onChange(await api(`/admin/sellers/${seller.id}/`, { method: "PATCH", body: JSON.stringify(changes) }));
      if (done) setMsg(done);
    } catch (err) {
      setMsg(err.data?.detail || "Could not save.");
    }
    setBusy(false);
  };

  const recordPayment = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    try {
      onChange(await api(`/admin/sellers/${seller.id}/payouts/`, { method: "POST", body: JSON.stringify(pay) }));
      setPay({ amount: "", reference: "" });
      setMsg("Payment recorded.");
    } catch (err) {
      setMsg(err.data?.detail || "Could not record the payment.");
    }
    setBusy(false);
  };

  const rateBox = (
    <label className="adm-inline">
      Commission %
      <input type="number" min="0" max="50" step="0.5" value={rate} onChange={(e) => setRate(e.target.value)} aria-label="Commission percent" />
    </label>
  );

  return (
    <article className="adm-card adm-seller">
      <div className="adm-head">
        <div>
          <strong>{seller.business_name}</strong>{" "}
          <span className={`status ${seller.status === "APPROVED" ? "status-delivered" : seller.status === "PENDING" ? "status-pending" : "status-cancelled"}`}>
            {seller.status_label}
          </span>
          <p className="adm-muted">
            {seller.username} · <a href={`tel:${seller.phone}`}>{seller.phone}</a>{seller.email && <> · {seller.email}</>}{seller.city && <> · {seller.city}</>}
          </p>
        </div>
      </div>
      {seller.about && <p className="adm-msg">{seller.about}</p>}

      <p className="adm-muted">
        {seller.products_live} live products · {seller.products_waiting} waiting for approval · {seller.orders} orders ·
        Earned {formatPrice(seller.earned)} · Paid {formatPrice(seller.paid)} · <strong>Balance owed {formatPrice(seller.balance)}</strong>
      </p>

      <div className="adm-actions adm-wrap">
        {seller.status === "PENDING" && (
          <>
            {rateBox}
            <button className="adm-btn" disabled={busy || rate === ""} onClick={() => update({ status: "APPROVED", commission_percent: rate }, "Approved.")}>Approve seller</button>
          </>
        )}
        {seller.status === "APPROVED" && (
          <>
            {rateBox}
            <button className="adm-btn-sm" disabled={busy} onClick={() => update({ commission_percent: rate }, "Commission saved. It applies to new orders.")}>Save commission</button>
            <button className="adm-btn-sm danger" disabled={busy} onClick={() => window.confirm("Suspend this seller? Their products leave the shop at once.") && update({ status: "SUSPENDED" })}>Suspend</button>
          </>
        )}
        {seller.status === "SUSPENDED" && (
          <button className="adm-btn-sm" disabled={busy} onClick={() => update({ status: "APPROVED" }, "Reactivated.")}>Reactivate</button>
        )}
      </div>

      {seller.status !== "PENDING" && seller.balance > 0 && (
        <form className="adm-actions adm-wrap" onSubmit={recordPayment}>
          <label className="adm-inline">
            Paid ₹
            <input type="number" min="1" step="0.01" max={seller.balance} required value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} aria-label="Amount paid" />
          </label>
          <label className="adm-inline">
            Reference
            <input value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} placeholder="UPI or bank reference" aria-label="Payment reference" />
          </label>
          <button className="adm-btn-sm" disabled={busy}>Record payment</button>
        </form>
      )}
      {msg && <p role="status" className="adm-muted">{msg}</p>}
    </article>
  );
}

export default function AdminSellers() {
  const [sellers, setSellers] = useState(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setSellers(null);
    api(`/admin/sellers/${status ? `?status=${status}` : ""}`).then(setSellers).catch(() => setError("Could not load sellers."));
  }, [status]);

  const replace = (updated) => setSellers((list) => list.map((s) => (s.id === updated.id ? updated : s)));

  return (
    <>
      <h1>Sellers</h1>
      <p className="adm-muted">
        Approve a seller and set your commission, then check their new products under Products. Money you pay a seller
        is recorded here, so their balance stays right.
      </p>
      <div className="adm-toolbar">
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter sellers">
          <option value="">All sellers</option>
          <option value="PENDING">Waiting for approval</option>
          <option value="APPROVED">Approved</option>
          <option value="SUSPENDED">Suspended</option>
        </select>
      </div>
      {error && <p className="adm-error" role="alert">{error}</p>}
      {!sellers ? <p>Loading...</p> : sellers.length === 0 ? <p className="adm-muted">No sellers yet.</p> : (
        sellers.map((s) => <SellerCard key={s.id} seller={s} onChange={replace} />)
      )}
    </>
  );
}
