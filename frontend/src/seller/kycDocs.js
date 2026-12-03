export const DOCS = {
  GST_CERTIFICATE: { label: "GST certificate", hint: "Your GST registration certificate showing the GSTIN." },
  PAN_CARD: { label: "PAN card", hint: "The PAN card of the person or business named above." },
  SIGNATORY_PAN: { label: "Authorised person's PAN card", hint: "The personal PAN card of the person who signs for the business." },
  BANK_PROOF: { label: "Cancelled cheque or bank statement", hint: "The account holder name must match your business or GST name." },
  ADDRESS_PROOF: { label: "Pickup and business address proof", hint: "A recent utility bill, rent agreement or property document for the address above." },
  SIGNATURE: { label: "Signature", hint: "A clear photo of your signature on plain paper (JPG or PNG)." },
  ENTITY_PROOF: { label: "Incorporation or partnership document", hint: "Certificate of incorporation, or the LLP or partnership agreement." },
  BRAND_PROOF: { label: "Brand or trademark proof", hint: "Trademark registration, or a brand authorisation letter or NOC." },
  LICENSE: { label: "Category licence (if your products need one)", hint: "For example a BIS certificate. Skip it if it does not apply." },
};

// Which documents are needed. This mirrors the server, which makes the final decision.
export function requiredDocs({ business_type, gst_exempt, sells_branded }) {
  const docs = ["PAN_CARD", "BANK_PROOF", "ADDRESS_PROOF", "SIGNATURE"];
  if (!gst_exempt) docs.push("GST_CERTIFICATE");
  if (business_type === "PARTNERSHIP" || business_type === "COMPANY") docs.push("ENTITY_PROOF", "SIGNATORY_PAN");
  if (sells_branded) docs.push("BRAND_PROOF");
  return docs;
}

export const KEEP_READY = [
  "GSTIN and GST certificate (a few categories, like books, handicrafts and unstitched fabric, may be exempt)",
  "PAN card: personal PAN for a proprietorship, business and personal PAN for a company",
  "Bank account number and IFSC, with a cancelled cheque or bank statement",
  "Pickup and business address proof, like a utility bill or rent agreement",
  "Mobile number, email and a clear photo of your signature",
  "If you sell branded items: trademark proof or a brand authorisation letter",
  "If you are a company or partnership: incorporation or partnership documents",
];
