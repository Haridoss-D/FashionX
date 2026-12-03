import { useEffect, useState } from "react";
import { Link, NavLink, Route, Routes } from "react-router-dom";
import { LayoutDashboard, LogOut, Package, ShieldCheck, ShoppingBag, Store, Wallet } from "lucide-react";
import { api, firstError } from "../api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { ProductManager } from "../admin/AdminProducts.jsx";
import SellerDashboard from "./SellerDashboard.jsx";
import SellerOrders from "./SellerOrders.jsx";
import SellerEarnings from "./SellerEarnings.jsx";
import Verification from "./Verification.jsx";
import "../admin/admin.css";

function Centered({ children, wide = false }) {
  return (
    <div className="adm-center">
      <div className={`adm-card adm-login ${wide ? "adm-wide" : ""}`}>
        <div className="adm-brand">FASHION<span>X</span><small>Seller Hub</small></div>
        {children}
      </div>
    </div>
  );
}

function ApplyForm({ user, onDone }) {
  const [form, setForm] = useState({ business_name: "", phone: user.phone || "", city: "", about: "" });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const data = await api("/seller/me/", { method: "POST", body: JSON.stringify(form) });
      onDone(data.seller);
    } catch (err) {
      const d = err.data || {};
      const fe = {};
      Object.keys(form).forEach((k) => d[k] && (fe[k] = firstError(d[k])));
      setErrors(Object.keys(fe).length ? fe : { form: d.detail || "Could not send your application." });
      setSaving(false);
    }
  };

  const field = (name, label, props = {}) => (
    <label className="adm-field">
      <span>{label}</span>
      <input value={form[name]} onChange={(e) => setForm({ ...form, [name]: e.target.value })} {...props} />
      {errors[name] && <em className="adm-error">{errors[name]}</em>}
    </label>
  );

  return (
    <form onSubmit={submit} className="adm-form">
      <h1>Become a seller</h1>
      <p className="adm-muted">Tell us about your business. We will review it and switch on your seller dashboard.</p>
      {field("business_name", "Business or brand name", { required: true })}
      {field("phone", "Mobile number", { type: "tel", required: true, inputMode: "numeric" })}
      {field("city", "City")}
      <label className="adm-field">
        <span>What do you sell?</span>
        <textarea rows="3" maxLength={500} value={form.about} onChange={(e) => setForm({ ...form, about: e.target.value })} />
      </label>
      {errors.form && <p className="adm-error" role="alert">{errors.form}</p>}
      <button className="adm-btn" disabled={saving}>{saving ? "Sending..." : "Send application"}</button>
    </form>
  );
}

export default function SellerApp() {
  const { user, ready, logout } = useAuth();
  const [seller, setSeller] = useState(undefined); // undefined = loading, null = has not applied
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!user) return;
    setFailed(false);
    api("/seller/me/").then((d) => setSeller(d.seller)).catch(() => setFailed(true));
  }, [user?.id]);

  if (!ready) return <div className="adm-center"><p>Loading...</p></div>;

  if (!user) {
    return (
      <Centered>
        <h1>Seller Hub</h1>
        <p>Log in with your FashionX account to sell your products, or create an account first.</p>
        <Link to="/login" state={{ from: "/seller" }} className="adm-btn center">Log in</Link>
        <Link to="/register" state={{ from: "/seller" }} className="adm-link">Create an account</Link>
        <Link to="/sell" className="adm-link">Learn about selling on FashionX</Link>
      </Centered>
    );
  }
  if (failed) return <Centered><p className="adm-error">Could not load your seller account. Please refresh.</p></Centered>;
  if (seller === undefined) return <div className="adm-center"><p>Loading...</p></div>;

  if (seller === null) {
    return <Centered><ApplyForm user={user} onDone={setSeller} /></Centered>;
  }
  if (seller.status === "PENDING") {
    return (
      <Centered wide>
        <h1>Verify your business</h1>
        <p>Thanks, {seller.business_name}. Complete the verification below. Your seller dashboard opens as soon as we have checked your documents and approved you.</p>
        <Verification seller={seller} />
        <Link to="/" className="adm-link">Back to shop</Link>
        <button className="adm-link" onClick={logout}>Log out</button>
      </Centered>
    );
  }
  if (seller.status === "SUSPENDED") {
    return (
      <Centered>
        <h1>Account suspended</h1>
        <p>Your seller account is not active right now. Please contact customer care.</p>
        <Link to="/support" className="adm-btn center">Customer care</Link>
      </Centered>
    );
  }

  const link = ({ isActive }) => (isActive ? "on" : "");
  return (
    <div className="adm-shell">
      <aside className="adm-side">
        <div className="adm-brand">FASHION<span>X</span><small>Seller Hub · {seller.business_name}</small></div>
        <nav aria-label="Seller">
          <NavLink to="/seller" end className={link}><LayoutDashboard size={16} /> Dashboard</NavLink>
          <NavLink to="/seller/products" className={link}><Package size={16} /> My products</NavLink>
          <NavLink to="/seller/orders" className={link}><ShoppingBag size={16} /> Orders</NavLink>
          <NavLink to="/seller/earnings" className={link}><Wallet size={16} /> Earnings</NavLink>
          <NavLink to="/seller/verification" className={link}><ShieldCheck size={16} /> Verification</NavLink>
          <Link to="/"><Store size={16} /> View shop</Link>
          <button onClick={logout}><LogOut size={16} /> Logout</button>
        </nav>
      </aside>
      <main className="adm-main">
        <Routes>
          <Route index element={<SellerDashboard />} />
          <Route path="products" element={<ProductManager base="/seller/products" isSeller />} />
          <Route path="orders" element={<SellerOrders />} />
          <Route path="earnings" element={<SellerEarnings />} />
          <Route path="verification" element={<><h1>Verification</h1><Verification seller={seller} /></>} />
          <Route path="*" element={<p>Page not found.</p>} />
        </Routes>
      </main>
    </div>
  );
}
