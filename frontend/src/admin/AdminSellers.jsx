import { useEffect, useState } from "react";
import { api, formatPrice, openProtectedFile } from "../api.js";
import { DOCS } from "../seller/kycDocs.js";

function VerificationPanel({ seller, onStatus }) {
  const [v, setV] = useState(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api(`/admin/sellers/${seller.id}/verification/`).then(setV).catch((err) => setMsg(err.data?.detail || "Could not load the verification."));
  }, [seller.id]);

  const view = async (kind) => {
    setMsg("");
    try {
      await openProtectedFile(`/admin/sellers/${seller.id}/documents/${kind}/`);
    } catch {
      setMsg("Could not open that file.");
    }
  };

  const decide = async (decision) => {
    let note = "";
    if (decision !== "approve") {
      note = window.prompt(decision === "changes" ? "What should the seller fix? They will see this." : "Why is this rejected? The seller will see this.") || "";
      if (!note.trim()) return;
    }
    setBusy(true);
    try {
      const saved = await api(`/admin/sellers/${seller.id}/verification/`, { method: "POST", body: JSON.stringify({ decision, note }) });
      setV(saved);
      onStatus(saved.status);
    } catch (err) {
      setMsg(err.data?.detail || "Could not save your decision.");
    }
    setBusy(false);
  };

  if (!v) return <p className="adm-muted">{msg || "Loading..."}</p>;
  if (v.status === "NOT_STARTED" || v.status === "DRAFT") {
    return <p className="adm-muted">The seller has not submitted their verification yet ({v.status_label}).</p>;
  }

  const rows = [
    ["Business type", v.business_type], ["Legal name", v.legal_name],
    ["GSTIN", v.gst_exempt ? `Not registered: ${v.gst_exempt_reason}` : v.gstin],
    ["PAN", v.pan], ["Bank account holder", v.bank_account_holder], ["Account number", v.bank_account],
    ["IFSC", v.bank_ifsc], ["Pickup address", v.address], ["Sells branded items", v.sells_branded ? "Yes" : "No"],
  ];
  const have = new Set(v.documents.map((d) => d.kind));

  return (
    <div className="adm-kyc">
      <table className="adm-table"><tbody>{rows.map(([k, val]) => <tr key={k}><th scope="row">{k}</th><td>{val || "—"}</td></tr>)}</tbody></table>

      <p><strong>Documents</strong></p>
      <div className="adm-actions adm-wrap">
        {v.required.concat(have.has("LICENSE") ? ["LICENSE"] : []).map((kind) =>
          have.has(kind)
            ? <button key={kind} className="adm-btn-sm" onClick={() => view(kind)}>{DOCS[kind].label}</button>
            : <span key={kind} className="adm-error">Missing: {DOCS[kind].label}</span>
        )}
      </div>

      <ul className="adm-checklist">
        <li>{v.gst_exempt || v.gstin_matches_pan ? "✓" : "✗"} The GSTIN contains the PAN {v.gst_exempt ? "(not GST registered)" : ""}</li>
        <li>Look up the GSTIN on the government GST portal (Search Taxpayer) and check the name and status. This page only checks the format.</li>
        <li>Check that the names on the PAN, GST certificate and bank proof match the legal name and account holder.</li>
        <li>Call the seller's mobile number and check the pickup address.</li>
      </ul>

      {msg && <p className="adm-error" role="alert">{msg}</p>}
      {v.status === "SUBMITTED" ? (
        <div className="adm-actions adm-wrap">
          <button className="adm-btn" disabled={busy} onClick={() => decide("approve")}>Approve verification</button>
          <button className="adm-btn-sm" disabled={busy} onClick={() => decide("changes")}>Ask for changes</button>
          <button className="adm-btn-sm danger" disabled={busy} onClick={() => decide("reject")}>Reject</button>
        </div>
      ) : (
        <p className="adm-muted">Decision: {v.status_label}{v.note && <>. Note sent: {v.note}</>}</p>
      )}
    </div>
  );
}

function SellerCard({ seller, onChange }) {
  const [rate, setRate] = useState(seller.commission_percent || "");
  const [pay, setPay] = useState({ amount: "", reference: "" });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [showKyc, setShowKyc] = useState(false);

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

      <p className="adm-muted">
        Verification: <strong>{seller.verification_status}</strong>{" "}
        <button className="adm-btn-sm" onClick={() => setShowKyc(!showKyc)}>{showKyc ? "Hide" : "Review documents"}</button>
      </p>
      {showKyc && <VerificationPanel seller={seller} onStatus={(st) => onChange({ ...seller, verification_status: st })} />}

      <div className="adm-actions adm-wrap">
        {seller.status === "PENDING" && (
          <>
            {rateBox}
            <button className="adm-btn" disabled={busy || rate === "" || seller.verification_status !== "APPROVED"} onClick={() => update({ status: "APPROVED", commission_percent: rate }, "Approved.")}>Approve seller</button>
            {seller.verification_status !== "APPROVED" && <span className="adm-muted">Approve the verification first.</span>}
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
