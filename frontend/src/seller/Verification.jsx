import { useEffect, useState } from "react";
import { api, apiUpload, firstError } from "../api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { DOCS, requiredDocs } from "./kycDocs.js";

const MAX_BYTES = 3 * 1024 * 1024;
const FIELDS = ["business_type", "legal_name", "gstin", "gst_exempt", "gst_exempt_reason", "bank_account_holder", "bank_ifsc", "address_line", "address_city", "address_state", "address_pin", "sells_branded"];

export default function Verification({ seller }) {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [form, setForm] = useState({});
  const [pan, setPan] = useState("");
  const [account, setAccount] = useState("");
  const [account2, setAccount2] = useState("");
  const [declaration, setDeclaration] = useState(false);
  const [errors, setErrors] = useState({});
  const [problems, setProblems] = useState([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = (d) => {
    setData(d);
    setForm(Object.fromEntries(FIELDS.map((f) => [f, d[f] ?? (f === "gst_exempt" || f === "sells_branded" ? false : "")])));
  };

  useEffect(() => {
    api("/seller/verification/").then(load).catch((err) => setMessage(err.data?.detail || "Could not load your verification."));
  }, []);

  if (!data) return message ? <p className="adm-error" role="alert">{message}</p> : <p>Loading...</p>;

  const locked = data.locked;
  const set = (name) => (e) => setForm({ ...form, [name]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const needed = requiredDocs(form);
  const uploaded = Object.fromEntries(data.documents.map((d) => [d.kind, d]));

  const body = () => ({
    ...form, ...(pan.trim() ? { pan_number: pan } : {}), ...(account.trim() ? { bank_account_number: account } : {}),
  });

  const fail = (err) => {
    const d = err.data || {};
    const fe = {};
    [...FIELDS, "pan_number", "bank_account_number"].forEach((k) => d[k] && (fe[k] = firstError(d[k])));
    setErrors(fe);
    setMessage(d.detail || (Object.keys(fe).length ? "Please fix the highlighted fields." : "Something went wrong."));
    setProblems(d.problems || []);
  };

  const save = async () => {
    setErrors({});
    setProblems([]);
    setMessage("");
    if (account.trim() && account.trim() !== account2.trim()) {
      setErrors({ bank_account_number: "The two account numbers do not match." });
      return false;
    }
    try {
      load(await api("/seller/verification/", { method: "PUT", body: JSON.stringify(body()) }));
      setPan("");
      setAccount("");
      setAccount2("");
      return true;
    } catch (err) {
      fail(err);
      return false;
    }
  };

  const onSave = async () => {
    setBusy(true);
    if (await save()) setMessage("Saved. You can come back and finish later.");
    setBusy(false);
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    if (await save()) {
      try {
        load(await api("/seller/verification/", { method: "POST", body: JSON.stringify({ declaration }) }));
        setMessage("");
      } catch (err) {
        fail(err);
      }
    }
    setBusy(false);
  };

  const upload = async (kind, file) => {
    if (!file) return;
    if (file.size > MAX_BYTES) return setMessage("The file is too big. The limit is 3 MB.");
    setBusy(true);
    setMessage("");
    const fd = new FormData();
    fd.append("kind", kind);
    fd.append("file", file);
    try {
      load(await apiUpload("/seller/verification/documents/", fd));
    } catch (err) {
      setMessage(err.data?.detail || "Could not upload the file.");
    }
    setBusy(false);
  };

  const removeDoc = async (kind) => {
    setBusy(true);
    try {
      load(await api(`/seller/verification/documents/?kind=${kind}`, { method: "DELETE" }));
    } catch (err) {
      setMessage(err.data?.detail || "Could not remove the file.");
    }
    setBusy(false);
  };

  const input = (name, label, props = {}) => (
    <label className="adm-field">
      <span>{label}</span>
      <input value={form[name]} onChange={set(name)} disabled={locked} {...props} />
      {errors[name] && <em className="adm-error">{errors[name]}</em>}
    </label>
  );

  const doc = (kind) => {
    const info = DOCS[kind];
    const file = uploaded[kind];
    const must = data.required.includes(kind) || needed.includes(kind);
    return (
      <div className="adm-doc" key={kind}>
        <div>
          <strong>{info.label}</strong> <small className="adm-muted">{must ? "Required" : "If it applies"}</small>
          <p className="adm-muted">{info.hint}</p>
          {file && <p className="adm-ok">Uploaded ({Math.round(file.size / 1024)} KB)</p>}
        </div>
        {!locked && (
          <div className="adm-doc-actions">
            <label className="adm-btn-sm">
              {file ? "Replace" : "Choose file"}
              <input
                type="file" hidden disabled={busy}
                accept={kind === "SIGNATURE" ? ".jpg,.jpeg,.png" : ".pdf,.jpg,.jpeg,.png"}
                onChange={(e) => { upload(kind, e.target.files[0]); e.target.value = ""; }}
              />
            </label>
            {file && <button type="button" className="adm-btn-sm danger" onClick={() => removeDoc(kind)}>Remove</button>}
          </div>
        )}
      </div>
    );
  };

  const banner = {
    SUBMITTED: ["Under review", "We are checking your documents. We will contact you on your mobile number. You cannot change anything while we review."],
    APPROVED: ["Verified", "Your documents are verified. We will switch on your seller account and contact you."],
    NEEDS_CHANGES: ["Changes needed", data.note],
    REJECTED: ["Not approved", data.note],
  }[data.status];

  return (
    <form className="adm-form adm-verify" onSubmit={onSubmit}>
      <p className="adm-muted">
        Your documents are stored encrypted and only authorised FashionX team members can open them. We use them only to
        verify your business and to pay you.
      </p>
      {banner && (
        <p className={data.status === "APPROVED" ? "adm-ok-box" : "adm-note"} role="status">
          <strong>{banner[0]}.</strong> {banner[1]}
        </p>
      )}

      <fieldset className="adm-fieldset" disabled={locked}>
        <legend>1. Business details</legend>
        <label className="adm-field">
          <span>Business type</span>
          <select value={form.business_type} onChange={set("business_type")} disabled={locked}>
            <option value="">Choose...</option>
            <option value="INDIVIDUAL">Individual or proprietorship</option>
            <option value="PARTNERSHIP">Partnership or LLP</option>
            <option value="COMPANY">Company</option>
          </select>
          {errors.business_type && <em className="adm-error">{errors.business_type}</em>}
        </label>
        {input("legal_name", "Legal name (as on your PAN or GST certificate)")}
        <label className="adm-check">
          <input type="checkbox" checked={form.gst_exempt} onChange={set("gst_exempt")} disabled={locked} />
          I am not GST registered
        </label>
        {form.gst_exempt
          ? input("gst_exempt_reason", "Why do you not need a GSTIN?", { placeholder: "For example: I only sell handicrafts" })
          : input("gstin", "GSTIN", { placeholder: "15 characters, like 27AAACR5055K1Z7", maxLength: 15, style: { textTransform: "uppercase" } })}
        <label className="adm-field">
          <span>PAN number{data.pan_masked && <> (saved: {data.pan_masked})</>}</span>
          <input value={pan} onChange={(e) => setPan(e.target.value)} disabled={locked} maxLength={10} style={{ textTransform: "uppercase" }} placeholder={data.pan_masked ? "Leave empty to keep the saved PAN" : "ABCDE1234F"} />
          {errors.pan_number && <em className="adm-error">{errors.pan_number}</em>}
        </label>
        <label className="adm-check">
          <input type="checkbox" checked={form.sells_branded} onChange={set("sells_branded")} disabled={locked} />
          I sell branded products (I need brand or trademark proof)
        </label>
        <p className="adm-muted">GST rules depend on your products and turnover. Ask your accountant if you are unsure.</p>
      </fieldset>

      <fieldset className="adm-fieldset" disabled={locked}>
        <legend>2. Bank account for payments</legend>
        {input("bank_account_holder", "Account holder name (must match your business or GST name)")}
        <label className="adm-field">
          <span>Account number{data.bank_account_masked && <> (saved: {data.bank_account_masked})</>}</span>
          <input value={account} onChange={(e) => setAccount(e.target.value)} disabled={locked} inputMode="numeric" autoComplete="off" placeholder={data.bank_account_masked ? "Leave empty to keep the saved number" : ""} />
          {errors.bank_account_number && <em className="adm-error">{errors.bank_account_number}</em>}
        </label>
        {account.trim() && (
          <label className="adm-field">
            <span>Confirm account number</span>
            <input value={account2} onChange={(e) => setAccount2(e.target.value)} inputMode="numeric" autoComplete="off" />
          </label>
        )}
        {input("bank_ifsc", "IFSC code", { placeholder: "SBIN0001234", maxLength: 11, style: { textTransform: "uppercase" } })}
      </fieldset>

      <fieldset className="adm-fieldset" disabled={locked}>
        <legend>3. Pickup and business address</legend>
        {input("address_line", "Address")}
        <div className="adm-form-grid">
          {input("address_city", "City")}
          {input("address_state", "State")}
          {input("address_pin", "PIN code", { inputMode: "numeric", maxLength: 6 })}
        </div>
      </fieldset>

      <fieldset className="adm-fieldset" disabled>
        <legend>4. Contact</legend>
        <p>Mobile: <strong>{seller.phone}</strong> · Email: <strong>{user?.email || "Add an email to your account"}</strong></p>
        <p className="adm-muted">We will confirm these by contacting you.</p>
      </fieldset>

      <fieldset className="adm-fieldset">
        <legend>5. Documents (PDF, JPG or PNG, up to 3 MB each)</legend>
        {needed.map(doc)}
        {doc("LICENSE")}
      </fieldset>

      {!locked && (
        <label className="adm-check">
          <input type="checkbox" checked={declaration} onChange={(e) => setDeclaration(e.target.checked)} />
          I confirm that these details and documents are true and belong to my business.
        </label>
      )}

      {problems.length > 0 && (
        <ul className="adm-error" role="alert">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
      )}
      {message && <p role="status" className={message.startsWith("Saved") ? "adm-ok" : "adm-error"}>{message}</p>}

      {!locked && (
        <div className="adm-actions adm-wrap">
          <button type="button" className="adm-btn-ghost" disabled={busy} onClick={onSave}>Save progress</button>
          <button type="submit" className="adm-btn" disabled={busy}>{busy ? "Please wait..." : "Submit for review"}</button>
        </div>
      )}
    </form>
  );
}
