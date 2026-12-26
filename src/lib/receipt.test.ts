import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildOrderReceiptPdfBytes,
  formatPaymentMethodLabel,
  formatPaymentStatusLabel,
  formatPdfAmount,
  getReceiptFileName,
  toPdfAscii,
} from './receipt';
import type { Order } from '../types';

const sampleOrder: Order = {
  id: 'ord-test-1',
  orderNumber: 'VTR-1044',
  idempotencyKey: 'chk-test-1',
  userId: 'usr-1',
  customerEmail: 'client@example.com',
  shippingAddress: {
    label: 'Home',
    recipientName: 'Aarav Mehta',
    phone: '+919876543210',
    line1: '14 Marine Drive',
    line2: 'Apt 8B',
    city: 'Mumbai',
    state: 'MH',
    postalCode: '400020',
    country: 'India',
  },
  items: [
    {
      productId: 'vtr-coat-01',
      variantId: 'vtr-coat-01-ch-m',
      productName: 'Aurelia Double-Breasted Cashmere Coat (Atelier Edition)',
      colorName: 'Charcoal',
      size: 'M',
      image: '/images/coat.jpg',
      unitPriceCents: 11200,
      quantity: 2,
    },
    {
      productId: 'vtr-shirt-02',
      variantId: 'vtr-shirt-02-iv-s',
      productName: 'Sora Mulberry Silk Shirt',
      colorName: 'Ivory',
      size: 'S',
      image: '/images/shirt.jpg',
      unitPriceCents: 5800,
      quantity: 1,
    },
  ],
  subtotalCents: 28200,
  discountCents: 2820,
  shippingCents: 0,
  taxCents: 2030,
  totalCents: 27410,
  couponCode: 'VASTRA10',
  paymentMethod: 'upi_sandbox',
  paymentStatus: 'paid_sandbox',
  paymentRef: 'sbx_abcd1234',
  orderStatus: 'confirmed',
  notes: 'Call before delivery — leave at reception.',
  createdAt: '2026-12-26T05:57:40.000Z',
  updatedAt: '2026-12-26T05:57:40.000Z',
};

test('getReceiptFileName sanitizes order numbers safely', () => {
  assert.equal(getReceiptFileName('VTR-1044'), 'VASTRA-Receipt-VTR-1044.pdf');
  assert.equal(getReceiptFileName('../../evil?name'), 'VASTRA-Receipt-evilname.pdf');
});

test('toPdfAscii normalizes punctuation and strips non-ASCII glyphs', () => {
  assert.equal(toPdfAscii('VASTRA — “Atelier” × 2 ₹999'), 'VASTRA - "Atelier" x 2 INR 999');
});

test('formatPdfAmount formats USD and INR cleanly without missing glyphs', () => {
  assert.equal(formatPdfAmount(11200, 'USD'), '$112.00');
  assert.match(formatPdfAmount(11200, 'INR'), /^INR [\d,]+$/);
});

test('formatPaymentMethodLabel and formatPaymentStatusLabel return friendly strings', () => {
  assert.equal(formatPaymentMethodLabel('upi_sandbox'), 'UPI / Net Banking (Sandbox)');
  assert.equal(formatPaymentStatusLabel('cod_due'), 'Due on Delivery');
});

test('buildOrderReceiptPdfBytes creates a valid PDF 1.4 invoice with exact xref and order details', () => {
  const bytes = buildOrderReceiptPdfBytes(sampleOrder, 'USD');
  const text = new TextDecoder('latin1').decode(bytes);

  assert.ok(text.startsWith('%PDF-1.4\n'), 'PDF header must start with %PDF-1.4');
  assert.ok(text.trimEnd().endsWith('%%EOF'), 'PDF must end with %%EOF');
  assert.ok(text.includes('VASTRA'), 'PDF must include brand name');
  assert.ok(text.includes('VTR-1044'), 'PDF must include order number');
  assert.ok(text.includes('Aarav Mehta'), 'PDF must include recipient name');
  assert.ok(text.includes('client@example.com'), 'PDF must include registered email');
  assert.ok(text.includes('$274.10'), 'PDF must include total amount');
  assert.ok(text.includes('xref\n0 '), 'PDF must include xref table');
  assert.ok(text.includes('VASTRA10'), 'PDF must include applied coupon code');
  assert.ok(bytes.byteLength > 1500, 'PDF size should be realistic for a formatted receipt');
});

test('buildOrderReceiptPdfBytes paginates cleanly when order has many line items', () => {
  const manyItemsOrder: Order = {
    ...sampleOrder,
    items: Array.from({ length: 24 }, (_, idx) => ({
      ...sampleOrder.items[0],
      variantId: `var-${idx}`,
      productName: `Tailored Atelier Garment No. ${idx + 1}`,
    })),
  };
  const bytes = buildOrderReceiptPdfBytes(manyItemsOrder, 'USD');
  const text = new TextDecoder('latin1').decode(bytes);
  assert.ok(text.includes('/Count 2'), 'Expected multi-page PDF with 2 pages for 24 items');
  assert.ok(text.includes('Page 1 of 2'));
  assert.ok(text.includes('Page 2 of 2'));
});
