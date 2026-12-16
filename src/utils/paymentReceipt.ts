import type { PaymentTransaction } from '../types/lms';

const escapeHtml = (value: unknown): string =>
  String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char] || char);

export const buildPaymentReceiptHtml = (payment: PaymentTransaction): string => {
  const rows: Array<[string, string]> = [
    ['Receipt number', payment.txId],
    ['Student name', payment.studentName],
    ['Student email', payment.studentEmail],
    ['Student phone', payment.studentPhone || '—'],
    ['Course / programme', payment.courseTitle],
    ['Payment method', payment.gateway.toUpperCase()],
    [payment.status === 'verified' ? 'Amount paid' : 'Amount submitted', `BDT ${Number(payment.amountBdt || 0).toLocaleString('en-BD')}`],
    ['Status', payment.status.toUpperCase()],
    ['Payment date', payment.createdAt ? new Date(payment.createdAt).toLocaleString('en-BD') : '—'],
    ['Verified date', payment.verifiedAt ? new Date(payment.verifiedAt).toLocaleString('en-BD') : '—'],
    ['Coupon', payment.couponCode || '—'],
    ['Verification note', payment.verificationNote || '—'],
  ];
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Payment receipt ${escapeHtml(payment.txId)}</title>
<style>
*{box-sizing:border-box}body{margin:0;padding:32px;background:#f3f4f6;color:#172033;font:14px/1.5 Arial,sans-serif}.receipt{max-width:760px;margin:0 auto;background:#fff;border:1px solid #e5e7eb;border-radius:18px;padding:36px;box-shadow:0 12px 36px #0f172a12}.brand{color:#ea580c;font-size:12px;font-weight:800;letter-spacing:2px;text-transform:uppercase}.heading{display:flex;justify-content:space-between;gap:16px;align-items:start;border-bottom:2px solid #f97316;padding-bottom:22px;margin-bottom:20px}.heading h1{margin:4px 0;font-size:26px}.status{padding:7px 12px;border-radius:999px;background:${payment.status === 'verified' ? '#dcfce7' : payment.status === 'pending' ? '#fef3c7' : '#ffe4e6'};color:${payment.status === 'verified' ? '#166534' : payment.status === 'pending' ? '#92400e' : '#9f1239'};font-weight:800;font-size:11px}.row{display:grid;grid-template-columns: minmax(140px, 1fr) 2fr;gap:18px;padding:12px 0;border-bottom:1px solid #edf0f3}.row span:first-child{color:#64748b}.row strong{overflow-wrap:anywhere}.foot{margin-top:28px;padding-top:16px;border-top:1px solid #e5e7eb;color:#64748b;font-size:11px}.actions{max-width:760px;margin:16px auto;display:flex;justify-content:flex-end;gap:8px}.actions button{border:0;border-radius:9px;background:#ea580c;color:#fff;padding:10px 16px;font-weight:700;cursor:pointer}@media print{body{padding:0;background:#fff}.receipt{border:0;box-shadow:none;border-radius:0;padding:18px}.actions{display:none}}@media(max-width:560px){body{padding:12px}.receipt{padding:20px}.row{grid-template-columns:1fr;gap:2px}}
</style></head><body><main class="receipt"><header class="heading"><div><div class="brand">Alom's English Center</div><h1>Payment Receipt</h1><div style="color:#64748b">Official transaction record</div></div><div class="status">${escapeHtml(payment.status.toUpperCase())}</div></header>
${rows.map(([label, value]) => `<div class="row"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`).join('')}
<footer class="foot">This receipt is generated from the Alom's English Center LMS payment record. Please keep it for your records.</footer></main><div class="actions"><button onclick="window.print()">Print / Save as PDF</button></div></body></html>`;
};

export function printPaymentReceipt(payment: PaymentTransaction): void {
  const popup = window.open('', '_blank');
  if (!popup) {
    window.alert('Please allow pop-ups to print your payment receipt.');
    return;
  }
  popup.document.open();
  popup.document.write(buildPaymentReceiptHtml(payment));
  popup.document.close();
  popup.focus();
  popup.print();
}

export function downloadPaymentReceipt(payment: PaymentTransaction): void {
  const blob = new Blob([buildPaymentReceiptHtml(payment)], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `aec-payment-receipt-${String(payment.txId || payment.id).replace(/[^a-zA-Z0-9_-]/g, '-')}.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give mobile browsers time to consume the object URL before releasing it.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
