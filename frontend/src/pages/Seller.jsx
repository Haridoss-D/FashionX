import {
  BadgeCheck, CheckCircle2, ClipboardList, Eye, PackageCheck, Share2, ShoppingBag, Star, Tags, Truck, Wallet, Wallet2,
} from "lucide-react";
import EnquiryForm from "../components/EnquiryForm.jsx";
import { SELLER } from "../sellerConfig.js";
import "./Seller.css";

const STEPS = [
  { icon: ClipboardList, title: "Apply", text: "Fill in the short form on this page. It takes about two minutes." },
  { icon: BadgeCheck, title: "We get in touch", text: "We call you, check your details and agree the terms together." },
  { icon: Tags, title: "Add your products", text: "Share your photos, prices, sizes, colours and stock, and your products go live in our shop." },
  { icon: ShoppingBag, title: "Receive orders", text: "Customers order online and choose how they pay. We send you the details of each order." },
  { icon: Wallet, title: "Get paid", text: SELLER.payoutText },
];

const BENEFITS = [
  { icon: Tags, title: "A price for every colour and size", text: "Set a different price, stock and photo for each colour and size of a product." },
  { icon: Wallet2, title: "Customers pay their way", text: "Shoppers can pay online with UPI, cards or net banking, or choose Cash on Delivery." },
  { icon: Truck, title: "Clear delivery dates", text: "Every product shows a delivery date, and customers can track their order themselves." },
  { icon: Star, title: "Honest reviews", text: "Only customers whose order was delivered can review a product, so your ratings are real." },
  { icon: Share2, title: "Easy to share", text: "Each product has its own link that shoppers can send on WhatsApp or save to a wishlist." },
  { icon: Eye, title: "Simple returns", text: "Choose a return policy for each product, from no returns to 30 days." },
];

const FAQ = [
  { q: "Who can sell on FashionX?", a: "Brands, makers, wholesalers and shop owners who sell new, genuine clothing, footwear and accessories." },
  { q: "What should I keep ready?", a: `We may ask for: ${SELLER.documents.join("; ")}.` },
  { q: "Do I need a GST number?", a: "Share your GST number if you have one. We will tell you what else we need when we speak, and your accountant can confirm which rules apply to your business." },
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
            <button className="btn btn-dark" onClick={goApply}>Start selling</button>
            <span className="sell-note">Free to apply. We will contact you {SELLER.replyTime}.</span>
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
            <p className="sell-lead">You do not need everything to apply. We will go through it with you.</p>
            <ul className="sell-checks">
              {SELLER.documents.map((d) => (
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
          <h2>Apply to become a seller</h2>
          <p className="sell-lead">Tell us about your business. We will contact you {SELLER.replyTime}.</p>
          <EnquiryForm
            kind="SELLER"
            submitLabel="Send application"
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
          <button className="btn btn-gold" onClick={goApply}>Apply now</button>
        </div>
      </section>
    </>
  );
}
