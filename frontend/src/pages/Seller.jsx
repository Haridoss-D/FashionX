import {
  BadgeCheck, CheckCircle2, ClipboardList, Eye, LayoutDashboard, PackageCheck, Share2, ShoppingBag, Star, Tags, Truck, Wallet, Wallet2,
} from "lucide-react";
import { Link } from "react-router-dom";
import EnquiryForm from "../components/EnquiryForm.jsx";
import { SELLER } from "../sellerConfig.js";
import { KEEP_READY } from "../seller/kycDocs.js";
import "./Seller.css";

const STEPS = [
  { icon: ClipboardList, title: "Create your account", text: "Sign up for a FashionX account, then fill in your business details." },
  { icon: BadgeCheck, title: "We approve you", text: "We check your details, agree the terms with you and switch on your seller dashboard." },
  { icon: Tags, title: "List your products", text: "Add your products with photos, prices, sizes and colours. We check each new product before it goes live." },
  { icon: ShoppingBag, title: "Pack your orders", text: "See the orders for your products in your dashboard and mark each item as packed." },
  { icon: Wallet, title: "Get paid", text: SELLER.payoutText },
];

const BENEFITS = [
  { icon: LayoutDashboard, title: "Your own seller dashboard", text: "Manage your products, see your orders, and watch your earnings and payments in one place." },
  { icon: Tags, title: "A price for every colour and size", text: "Set a different price, stock and photo for each colour and size of a product." },
  { icon: Wallet2, title: "Customers pay their way", text: "Shoppers can pay online with UPI, cards or net banking, or choose Cash on Delivery." },
  { icon: Truck, title: "Clear delivery dates", text: "Every product shows a delivery date, and customers can track their order themselves." },
  { icon: Star, title: "Honest reviews", text: "Only customers whose order was delivered can review a product, so your ratings are real." },
  { icon: Share2, title: "Easy to share", text: "Each product has its own link that shoppers can send on WhatsApp or save to a wishlist." },
  { icon: Eye, title: "Simple returns", text: "Choose a return policy for each product, from no returns to 30 days." },
];

const FAQ = [
  { q: "Do I get a seller login?", a: "Yes. Create a FashionX account and apply for a seller account. Once we approve you, you can list products, see the orders for them and track your earnings." },
  { q: "Are my products checked?", a: "Yes. Each new product is checked by our team before it goes live, so shoppers see good listings." },
  { q: "Can I see my customers' details?", a: "No. To protect customers' privacy, sellers see what was ordered but not the customer's name, phone number or address." },
  { q: "Is my information safe?", a: "Your documents are stored encrypted, and only authorised FashionX team members can open them. We use them only to verify your business and to pay you." },
  { q: "Who can sell on FashionX?", a: "Brands, makers, wholesalers and shop owners who sell new, genuine clothing, footwear and accessories." },
  { q: "What should I keep ready?", a: `We verify every seller. Please keep ready: ${KEEP_READY.join("; ")}.` },
  { q: "Do I need a GST number?", a: "Most categories need a GSTIN. A few, such as books, handicrafts and unstitched fabric, may be exempt. Tell us in the form if you are not GST registered, and ask your accountant which rules apply to your business." },
  { q: "How much does it cost?", a: SELLER.commissionText },
  { q: "How do I get paid?", a: SELLER.payoutText },
  { q: "Who delivers the orders?", a: SELLER.shippingText },
  { q: "How soon will you reply?", a: `We will contact you ${SELLER.replyTime}.` },
];

export default function Seller() {
  const goApply = () => {
    const el = document.getElementById("apply");
    if (!el) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: calm ? "auto" : "smooth" });
    el.querySelector("input")?.focus({ preventScroll: true });
  };

  return (
    <>
      <section className="sell-hero">
        <div className="container">
          <p className="sell-kicker">Sell on FashionX</p>
          <h1>Grow your fashion business <em>online</em></h1>
          <p>
            Show your clothing, footwear and accessories to shoppers, set your own prices, and let customers order
            with Cash on Delivery or online payment.
          </p>
          <div className="sell-cta-row">
            <Link to="/seller" className="btn btn-dark">Start selling</Link>
            <span className="sell-note">Free to apply. Already a seller? <Link to="/seller" className="underline">Open your dashboard</Link>.</span>
          </div>
        </div>
      </section>

      <section className="sell-section">
        <div className="container">
          <h2>How it works</h2>
          <p className="sell-lead">Five simple steps from your application to your first payment.</p>
          <ol className="sell-steps">
            {STEPS.map((s) => (
              <li key={s.title}>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="sell-section alt">
        <div className="container">
          <h2>Why sell with us</h2>
          <p className="sell-lead">Everything a fashion seller needs to sell well, built into the shop.</p>
          <div className="sell-benefits">
            {BENEFITS.map(({ icon: Icon, title, text }) => (
              <div className="sell-benefit" key={title}>
                <Icon size={26} aria-hidden="true" />
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="sell-section">
        <div className="container sell-two">
          <div>
            <h2>What to keep ready</h2>
            <p className="sell-lead">You upload these in your seller account, and we check each one before approving you.</p>
            <ul className="sell-checks">
              {KEEP_READY.map((d) => (
                <li key={d}><CheckCircle2 size={20} aria-hidden="true" /> {d}</li>
              ))}
            </ul>
          </div>
          <div>
            <h2>What you can sell</h2>
            <p className="sell-lead">New and genuine products in these categories.</p>
            <div className="sell-cats">
              {SELLER.categories.map((c) => <span className="pill" key={c}><PackageCheck size={15} aria-hidden="true" /> {c}</span>)}
            </div>
          </div>
        </div>
      </section>

      <section className="sell-section alt sell-faq">
        <div className="container">
          <h2>Questions sellers ask</h2>
          <p className="sell-lead">Cannot find your answer? Send us a message below.</p>
          {FAQ.map((f) => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="sell-section" id="apply">
        <div className="container sell-apply">
          <h2>Have a question first?</h2>
          <p className="sell-lead">Ready to start? <Link to="/seller" className="underline">Create your seller account</Link>. Not sure yet? Send us a message and we will contact you {SELLER.replyTime}.</p>
          <EnquiryForm
            kind="SELLER"
            submitLabel="Send message"
            successText="We have received your details and will contact you on your mobile number."
            fields={[
              { name: "name", label: "Your name", required: true },
              { name: "phone", label: "Mobile number", type: "tel", required: true, placeholder: "10-digit number" },
              { name: "business", label: "Business or brand name", required: true },
              { name: "email", label: "Email", type: "email", required: true },
              {
                name: "message", label: "What do you want to sell?", required: true, textarea: true,
                placeholder: `For example: ${SELLER.categories.join(", ")}. How many products do you have, and what is your price range?`,
              },
            ]}
          />
        </div>
      </section>

      <section className="sell-band">
        <div className="container">
          <h2>Ready to start selling?</h2>
          <Link to="/seller" className="btn btn-gold">Start selling</Link>
        </div>
      </section>
    </>
  );
}
