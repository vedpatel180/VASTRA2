import type { Order, PaymentMethod, PaymentStatus } from '../types';
import { convertUsdCents } from './commerce';
import type { SupportedCurrency } from './i18n';

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const MARGIN_X = 48;
const CONTENT_WIDTH = A4_WIDTH - MARGIN_X * 2;

const PDF_CURRENCY_PREFIX: Record<SupportedCurrency, { prefix: string; decimals: number }> = {
  USD: { prefix: '$', decimals: 2 },
  INR: { prefix: 'INR ', decimals: 0 },
  AUD: { prefix: 'AUD ', decimals: 2 },
  CAD: { prefix: 'CAD ', decimals: 2 },
  AED: { prefix: 'AED ', decimals: 2 },
};

export function toPdfAscii(raw: string): string {
  return String(raw ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u00B7\u2022]/g, '-')
    .replace(/\u00D7/g, 'x')
    .replace(/\u20B9/g, 'INR ')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapePdfString(raw: string): string {
  return toPdfAscii(raw)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

export function formatPdfAmount(usdCents: number, currency: SupportedCurrency = 'USD'): string {
  const cfg = PDF_CURRENCY_PREFIX[currency] || PDF_CURRENCY_PREFIX.USD;
  const converted = convertUsdCents(usdCents, currency) / 100;
  const formatted = converted.toLocaleString('en-US', {
    minimumFractionDigits: cfg.decimals,
    maximumFractionDigits: cfg.decimals,
  });
  return `${cfg.prefix}${formatted}`;
}

export function formatPaymentMethodLabel(method: PaymentMethod): string {
  if (method === 'card_sandbox') return 'Credit / Debit Card (Sandbox)';
  if (method === 'upi_sandbox') return 'UPI / Net Banking (Sandbox)';
  return 'Cash on Delivery (COD)';
}

export function formatPaymentStatusLabel(status: PaymentStatus): string {
  switch (status) {
    case 'paid_sandbox':
      return 'Paid (Sandbox)';
    case 'authorized_sandbox':
      return 'Authorized (Sandbox)';
    case 'cod_due':
      return 'Due on Delivery';
    case 'refunded':
      return 'Refunded';
    case 'failed':
      return 'Failed';
    default:
      return 'Pending';
  }
}

export function getReceiptFileName(orderNumber: string): string {
  const safeOrder = orderNumber.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'order';
  return `VASTRA-Receipt-${safeOrder}.pdf`;
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = toPdfAscii(text);
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word.length > maxChars ? word.slice(0, maxChars) : word;
      if (word.length > maxChars) {
        let rest = word.slice(maxChars);
        while (rest.length > maxChars) {
          lines.push(current);
          current = rest.slice(0, maxChars);
          rest = rest.slice(maxChars);
        }
        if (rest) {
          lines.push(current);
          current = rest;
        }
      }
      continue;
    }
    if (current.length + 1 + word.length <= maxChars) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

class PdfPageBuilder {
  commands: string[] = [];

  setFillRgb(r: number, g: number, b: number) {
    this.commands.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`);
  }

  setStrokeRgb(r: number, g: number, b: number) {
    this.commands.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG`);
  }

  rectFill(x: number, yBottom: number, w: number, h: number) {
    this.commands.push(`${x.toFixed(2)} ${yBottom.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
  }

  line(x1: number, y1: number, x2: number, y2: number, lineWidth = 0.6) {
    this.commands.push(`${lineWidth.toFixed(2)} w ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`);
  }

  text(
    str: string,
    x: number,
    y: number,
    options: { font?: 'F1' | 'F2'; size?: number; align?: 'left' | 'right'; maxWidthChars?: number } = {},
  ) {
    const font = options.font ?? 'F1';
    const size = options.size ?? 10;
    const align = options.align ?? 'left';
    const safe = escapePdfString(str);
    let drawX = x;
    if (align === 'right') {
      // Conservative Helvetica glyph width estimate for crisp right alignment
      const approxWidth = toPdfAscii(str).length * size * (font === 'F2' ? 0.54 : 0.50);
      drawX = Math.max(MARGIN_X, x - approxWidth);
    }
    this.commands.push(
      `BT /${font} ${size.toFixed(1)} Tf 1 0 0 1 ${drawX.toFixed(2)} ${y.toFixed(2)} Tm (${safe}) Tj ET`,
    );
  }

  toStream(): string {
    return this.commands.join('\n');
  }
}

export function buildOrderReceiptPdfBytes(
  order: Order,
  currency: SupportedCurrency = 'USD',
): Uint8Array {
  const pages: PdfPageBuilder[] = [];
  let page = new PdfPageBuilder();
  pages.push(page);

  const money = (cents: number) => formatPdfAmount(cents, currency);
  const formattedDate = (() => {
    const d = new Date(order.createdAt);
    if (Number.isNaN(d.getTime())) return order.createdAt.slice(0, 10);
    return d.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
  })();

  const drawHeader = (p: PdfPageBuilder, continued: boolean) => {
    // Dark editorial top band
    p.setFillRgb(0.078, 0.078, 0.075);
    p.rectFill(0, A4_HEIGHT - 88, A4_WIDTH, 88);

    // Muted bronze accent rule
    p.setFillRgb(0.78, 0.65, 0.51);
    p.rectFill(0, A4_HEIGHT - 91, A4_WIDTH, 3);

    p.setFillRgb(0.96, 0.95, 0.93);
    p.text('VASTRA', MARGIN_X, A4_HEIGHT - 48, { font: 'F2', size: 22 });

    p.setFillRgb(0.78, 0.65, 0.51);
    p.text(
      continued ? 'BILL RECEIPT (CONTINUED)' : 'TAX INVOICE / BILL RECEIPT',
      MARGIN_X,
      A4_HEIGHT - 68,
      { font: 'F1', size: 8.5 },
    );

    p.setFillRgb(0.96, 0.95, 0.93);
    p.text(order.orderNumber, A4_WIDTH - MARGIN_X, A4_HEIGHT - 46, {
      font: 'F2',
      size: 13,
      align: 'right',
    });
    p.setFillRgb(0.69, 0.66, 0.62);
    p.text(`Issued: ${formattedDate}`, A4_WIDTH - MARGIN_X, A4_HEIGHT - 64, {
      font: 'F1',
      size: 8.5,
      align: 'right',
    });
  };

  drawHeader(page, false);

  let y = A4_HEIGHT - 122;

  // Two-column billing & payment summary box
  page.setFillRgb(0.965, 0.957, 0.941);
  page.rectFill(MARGIN_X, y - 96, CONTENT_WIDTH, 102);
  page.setStrokeRgb(0.84, 0.81, 0.77);
  page.line(MARGIN_X, y + 6, A4_WIDTH - MARGIN_X, y + 6, 0.7);
  page.line(MARGIN_X, y - 96, A4_WIDTH - MARGIN_X, y - 96, 0.7);

  // Left column: Ship / Bill To
  page.setFillRgb(0.55, 0.44, 0.30);
  page.text('BILLED & SHIPPED TO', MARGIN_X + 14, y - 10, { font: 'F2', size: 8 });
  page.setFillRgb(0.08, 0.08, 0.07);
  page.text(order.shippingAddress.recipientName, MARGIN_X + 14, y - 26, { font: 'F2', size: 10.5 });

  page.setFillRgb(0.28, 0.27, 0.25);
  const addrLines = [
    order.customerEmail,
    order.shippingAddress.phone,
    `${order.shippingAddress.line1}${order.shippingAddress.line2 ? `, ${order.shippingAddress.line2}` : ''}`,
    `${order.shippingAddress.city}, ${order.shippingAddress.state} ${order.shippingAddress.postalCode}`,
    order.shippingAddress.country,
  ].filter(Boolean);
  let addrY = y - 40;
  for (const line of addrLines.slice(0, 5)) {
    const wrapped = wrapText(line, 44);
    page.text(wrapped[0] || line, MARGIN_X + 14, addrY, { font: 'F1', size: 8.5 });
    addrY -= 12;
  }

  // Right column: Order & Payment Info
  const rightColX = A4_WIDTH / 2 + 12;
  page.setFillRgb(0.55, 0.44, 0.30);
  page.text('ORDER & PAYMENT DETAILS', rightColX, y - 10, { font: 'F2', size: 8 });

  const metaRows: Array<[string, string]> = [
    ['Order Number:', order.orderNumber],
    ['Order Status:', order.orderStatus.replace(/_/g, ' ').toUpperCase()],
    ['Payment Method:', formatPaymentMethodLabel(order.paymentMethod)],
    ['Payment Status:', formatPaymentStatusLabel(order.paymentStatus)],
    ['Payment Ref:', order.paymentRef],
  ];
  let metaY = y - 26;
  for (const [label, val] of metaRows) {
    page.setFillRgb(0.45, 0.42, 0.39);
    page.text(label, rightColX, metaY, { font: 'F1', size: 8.2 });
    page.setFillRgb(0.08, 0.08, 0.07);
    page.text(val, A4_WIDTH - MARGIN_X - 14, metaY, { font: 'F2', size: 8.2, align: 'right' });
    metaY -= 13.5;
  }

  y -= 122;

  // Table header
  const drawTableHeader = (p: PdfPageBuilder, topY: number) => {
    p.setFillRgb(0.11, 0.11, 0.10);
    p.rectFill(MARGIN_X, topY - 22, CONTENT_WIDTH, 24);
    p.setFillRgb(0.96, 0.95, 0.93);
    p.text('ITEM', MARGIN_X + 10, topY - 13, { font: 'F2', size: 8 });
    p.text('QTY', MARGIN_X + 318, topY - 13, { font: 'F2', size: 8, align: 'right' });
    p.text('UNIT PRICE', MARGIN_X + 408, topY - 13, { font: 'F2', size: 8, align: 'right' });
    p.text('AMOUNT', A4_WIDTH - MARGIN_X - 10, topY - 13, { font: 'F2', size: 8, align: 'right' });
  };

  drawTableHeader(page, y);
  y -= 28;

  for (const item of order.items) {
    const nameLines = wrapText(item.productName, 44);
    const rowHeight = Math.max(34, 18 + nameLines.length * 12);

    if (y - rowHeight < 140) {
      page = new PdfPageBuilder();
      pages.push(page);
      drawHeader(page, true);
      y = A4_HEIGHT - 120;
      drawTableHeader(page, y);
      y -= 28;
    }

    page.setFillRgb(0.08, 0.08, 0.07);
    let itemY = y - 10;
    for (const line of nameLines) {
      page.text(line, MARGIN_X + 10, itemY, { font: 'F2', size: 9.2 });
      itemY -= 11.5;
    }
    page.setFillRgb(0.45, 0.42, 0.39);
    page.text(`${item.colorName}  |  Size ${item.size}`, MARGIN_X + 10, itemY, {
      font: 'F1',
      size: 8,
    });

    page.setFillRgb(0.08, 0.08, 0.07);
    page.text(String(item.quantity), MARGIN_X + 318, y - 10, {
      font: 'F1',
      size: 9,
      align: 'right',
    });
    page.text(money(item.unitPriceCents), MARGIN_X + 408, y - 10, {
      font: 'F1',
      size: 9,
      align: 'right',
    });
    page.text(money(item.unitPriceCents * item.quantity), A4_WIDTH - MARGIN_X - 10, y - 10, {
      font: 'F2',
      size: 9,
      align: 'right',
    });

    y -= rowHeight;
    page.setStrokeRgb(0.86, 0.84, 0.80);
    page.line(MARGIN_X, y + 2, A4_WIDTH - MARGIN_X, y + 2, 0.5);
  }

  // Ensure space for totals block
  if (y < 210) {
    page = new PdfPageBuilder();
    pages.push(page);
    drawHeader(page, true);
    y = A4_HEIGHT - 130;
  }

  y -= 18;
  const totalsX = A4_WIDTH - MARGIN_X - 220;
  const summaryRows: Array<{ label: string; value: string; accent?: boolean }> = [
    { label: 'Subtotal', value: money(order.subtotalCents) },
  ];
  if (order.discountCents > 0) {
    summaryRows.push({
      label: `Discount (${order.couponCode || 'PROMO'})`,
      value: `-${money(order.discountCents)}`,
      accent: true,
    });
  }
  summaryRows.push({
    label: 'Shipping',
    value: order.shippingCents === 0 ? 'Complimentary' : money(order.shippingCents),
  });
  summaryRows.push({ label: 'Tax (8%)', value: money(order.taxCents) });

  for (const row of summaryRows) {
    page.setFillRgb(row.accent ? 0.55 : 0.35, row.accent ? 0.44 : 0.33, row.accent ? 0.30 : 0.30);
    page.text(row.label, totalsX, y, { font: 'F1', size: 9.2 });
    page.setFillRgb(row.accent ? 0.55 : 0.08, row.accent ? 0.44 : 0.08, row.accent ? 0.30 : 0.07);
    page.text(row.value, A4_WIDTH - MARGIN_X - 10, y, { font: 'F1', size: 9.2, align: 'right' });
    y -= 16;
  }

  // Grand total highlight box
  page.setFillRgb(0.078, 0.078, 0.075);
  page.rectFill(totalsX - 10, y - 14, 230, 28);
  page.setFillRgb(0.96, 0.95, 0.93);
  page.text('TOTAL', totalsX, y - 3, { font: 'F2', size: 10.5 });
  page.setFillRgb(0.78, 0.65, 0.51);
  page.text(money(order.totalCents), A4_WIDTH - MARGIN_X - 10, y - 3, {
    font: 'F2',
    size: 11.5,
    align: 'right',
  });
  y -= 32;

  if (currency !== 'USD') {
    page.setFillRgb(0.45, 0.42, 0.39);
    page.text(
      `USD base total: ${formatPdfAmount(order.totalCents, 'USD')} (reference conversion)`,
      A4_WIDTH - MARGIN_X - 10,
      y,
      { font: 'F1', size: 7.8, align: 'right' },
    );
    y -= 16;
  }

  if (order.notes?.trim()) {
    y -= 8;
    page.setFillRgb(0.55, 0.44, 0.30);
    page.text('DELIVERY NOTE', MARGIN_X, y, { font: 'F2', size: 8 });
    y -= 12;
    page.setFillRgb(0.28, 0.27, 0.25);
    for (const line of wrapText(order.notes, 72).slice(0, 3)) {
      page.text(line, MARGIN_X, y, { font: 'F1', size: 8.5 });
      y -= 11;
    }
  }

  // Footer on every page
  pages.forEach((p, idx) => {
    p.setStrokeRgb(0.84, 0.81, 0.77);
    p.line(MARGIN_X, 58, A4_WIDTH - MARGIN_X, 58, 0.6);
    p.setFillRgb(0.45, 0.42, 0.39);
    p.text(
      'VASTRA Atelier Client Services  -  Thank you for your order. This is a computer-generated receipt.',
      MARGIN_X,
      44,
      { font: 'F1', size: 7.8 },
    );
    p.text(`Page ${idx + 1} of ${pages.length}`, A4_WIDTH - MARGIN_X, 44, {
      font: 'F1',
      size: 7.8,
      align: 'right',
    });
  });

  // Assemble PDF 1.4 binary with exact byte offsets
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let byteLength = 0;

  const pushStr = (s: string) => {
    const bytes = encoder.encode(s);
    chunks.push(bytes);
    byteLength += bytes.length;
  };

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  // Object allocation:
  // 1: Catalog, 2: Pages, 3: Helvetica (F1), 4: Helvetica-Bold (F2)
  // Then for each page i: pageObj = 5 + i*2, contentObj = 6 + i*2
  const pageObjectIds = pages.map((_, i) => 5 + i * 2);

  const writeObject = (id: number, body: string) => {
    offsets[id] = byteLength;
    pushStr(`${id} 0 obj\n${body}\nendobj\n`);
  };

  writeObject(1, '<< /Type /Catalog /Pages 2 0 R >>');
  writeObject(2, `<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`);
  writeObject(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  writeObject(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

  pages.forEach((p, i) => {
    const pageId = 5 + i * 2;
    const contentId = 6 + i * 2;
    const stream = p.toStream();
    const streamBytesLen = encoder.encode(stream).length;
    writeObject(
      pageId,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_WIDTH.toFixed(2)} ${A4_HEIGHT.toFixed(2)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`,
    );
    writeObject(contentId, `<< /Length ${streamBytesLen} >>\nstream\n${stream}\nendstream`);
  });

  const xrefOffset = byteLength;
  const totalObjects = offsets.length;
  pushStr(`xref\n0 ${totalObjects}\n0000000000 65535 f \n`);
  for (let i = 1; i < totalObjects; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjects} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const out = new Uint8Array(byteLength);
  let cursor = 0;
  for (const chunk of chunks) {
    out.set(chunk, cursor);
    cursor += chunk.length;
  }
  return out;
}

export type SaveReceiptResult =
  | { status: 'saved_with_picker'; fileName: string }
  | { status: 'downloaded'; fileName: string }
  | { status: 'cancelled' };

interface SaveFilePickerWritable {
  write: (data: Blob) => Promise<void>;
  close: () => Promise<void>;
}

interface SaveFilePickerHandle {
  name?: string;
  createWritable: () => Promise<SaveFilePickerWritable>;
}

interface WindowWithSavePicker extends Window {
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: Array<{ description: string; accept: Record<string, string[]> }>;
  }) => Promise<SaveFilePickerHandle>;
}

export async function downloadOrderReceiptWithSaveDialog(
  order: Order,
  currency: SupportedCurrency = 'USD',
): Promise<SaveReceiptResult> {
  const fileName = getReceiptFileName(order.orderNumber);
  const pdfBytes = buildOrderReceiptPdfBytes(order, currency);
  const buffer = pdfBytes.buffer.slice(
    pdfBytes.byteOffset,
    pdfBytes.byteOffset + pdfBytes.byteLength,
  ) as ArrayBuffer;
  const pdfBlob = new Blob([buffer], { type: 'application/pdf' });

  const win = window as WindowWithSavePicker;

  // Use native OS "Save As" folder chooser immediately inside the click gesture when available
  if (typeof win.showSaveFilePicker === 'function') {
    try {
      const handle = await win.showSaveFilePicker({
        suggestedName: fileName,
        types: [
          {
            description: 'PDF Bill Receipt',
            accept: { 'application/pdf': ['.pdf'] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(pdfBlob);
      await writable.close();
      return { status: 'saved_with_picker', fileName: handle.name || fileName };
    } catch (err) {
      const errName = err && typeof err === 'object' && 'name' in err ? String((err as { name?: unknown }).name) : '';
      if (errName === 'AbortError') {
        return { status: 'cancelled' };
      }
      // Inside cross-origin preview iframes or restricted browsers, showSaveFilePicker may throw SecurityError;
      // fall through cleanly to standard browser download.
    }
  }

  const url = URL.createObjectURL(pdfBlob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  window.setTimeout(() => {
    anchor.remove();
    URL.revokeObjectURL(url);
  }, 1500);

  return { status: 'downloaded', fileName };
}
