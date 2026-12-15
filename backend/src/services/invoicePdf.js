import PDFDocument from "pdfkit";

export const generateInvoicePdf = (invoice) => new Promise((resolve, reject) => {
  const doc = new PDFDocument({ size: "A4", margin: 46, bufferPages: true });
  const chunks = [];
  doc.on("data", chunk => chunks.push(chunk));
  doc.on("end", () => resolve(Buffer.concat(chunks)));
  doc.on("error", reject);
  const firm = invoice.billing.firm, client = invoice.billing.client;
  const amount = value => "INR " + Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const line = () => { doc.moveTo(46, doc.y).lineTo(549, doc.y).strokeColor("#dce2ee").stroke(); doc.moveDown(0.6); };
  doc.fillColor("#172554").font("Helvetica-Bold").fontSize(22).text(firm.name, { width: 320 });
  doc.font("Helvetica").fontSize(10).fillColor("#475569").text(firm.address);
  if (firm.gstin) doc.text("GSTIN: " + firm.gstin);
  doc.moveDown().fillColor("#172554").font("Helvetica-Bold").fontSize(18).text(invoice.tax_mode==="NONE"?"INVOICE":"TAX INVOICE");
  doc.font("Helvetica").fontSize(10).fillColor("#334155").text(invoice.invoice_number || "DRAFT");
  doc.text("Invoice date: " + invoice.invoice_date + "     Due date: " + invoice.due_date);
  doc.moveDown();
  line();
  doc.font("Helvetica-Bold").text("BILL TO");
  doc.font("Helvetica").text(client.name).text(client.address);
  if (client.gstin) doc.text("GSTIN: " + client.gstin);
  if (invoice.case_number) doc.text("Case: " + invoice.case_number);
  if (invoice.quotation_number) doc.text("Quotation: " + invoice.quotation_number);
  doc.moveDown(); line();
  doc.font("Helvetica-Bold").text("Service / quantity / unit price / tax / total");
  doc.moveDown(0.5);
  for (const item of invoice.items) {
    if (doc.y > 680) { doc.addPage(); }
    doc.font("Helvetica-Bold").fontSize(10).text(item.service_name);
    doc.font("Helvetica").fontSize(9).text(
      String(item.quantity) + " x " + amount(item.unit_price) + " | GST " + Number(item.tax_rate) + "% | " + amount(item.total_amount)
      + (Number(item.discount_amount) ? " | Discount " + amount(item.discount_amount) : "")
      + (item.sac_code ? " | SAC " + item.sac_code : "")
    );
    doc.moveDown(0.5);
  }
  if (doc.y > 570) doc.addPage();
  line();
  doc.fontSize(10);
  for (const [label, value] of [["Subtotal",invoice.subtotal],["Discount",invoice.discount_amount],["CGST",invoice.cgst_amount],["SGST",invoice.sgst_amount],["IGST",invoice.igst_amount],["Invoice total",invoice.total_amount],["Received",invoice.received_amount],["Outstanding",invoice.outstanding_amount]]) {
    doc.font(label === "Invoice total" || label === "Outstanding" ? "Helvetica-Bold" : "Helvetica").text(label + "    " + amount(value), { align: "right" });
  }
  if (invoice.payment_terms) doc.moveDown().font("Helvetica").text("Payment terms: " + invoice.payment_terms);
  if (invoice.notes) doc.moveDown().text("Notes: " + invoice.notes);
  doc.end();
});
