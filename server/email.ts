import nodemailer from 'nodemailer';
import type { Order } from '../src/types.ts';

export interface EmailDispatchResult {
  sent: boolean;
  mode: 'smtp' | 'preview_only';
  to: string;
  subject: string;
  messageId?: string;
  previewHtml: string;
  note: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtUsd(cents: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(cents / 100);
}

export function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim(),
  );
}

export function buildOrderConfirmationEmail(order: Order): { subject: string; text: string; html: string } {
  const subject = `VASTRA — Order Confirmed (${order.orderNumber})`;

  const linesText = order.items
    .map(
      (i) =>
        `- ${i.productName} (${i.colorName} / ${i.size}) x${i.quantity}: ${fmtUsd(i.unitPriceCents * i.quantity)}`,
    )
    .join('\n');

  const text = [
    `Thank you for your order with VASTRA, ${order.shippingAddress.recipientName}.`,
    '',
    `Order Number: ${order.orderNumber}`,
    `Payment Ref: ${order.paymentRef}`,
    `Status: ${order.orderStatus}`,
    '',
    'Items:',
    linesText,
    '',
    `Subtotal: ${fmtUsd(order.subtotalCents)}`,
    order.discountCents > 0 ? `Discount (${order.couponCode}): -${fmtUsd(order.discountCents)}` : '',
    `Shipping: ${order.shippingCents === 0 ? 'Complimentary' : fmtUsd(order.shippingCents)}`,
    `Tax: ${fmtUsd(order.taxCents)}`,
    `Total: ${fmtUsd(order.totalCents)}`,
    '',
    `Shipping to: ${order.shippingAddress.line1}, ${order.shippingAddress.city}, ${order.shippingAddress.state} ${order.shippingAddress.postalCode}, ${order.shippingAddress.country}`,
  ]
    .filter(Boolean)
    .join('\n');

  const itemRows = order.items
    .map(
      (i) => `
        <tr>
          <td style="padding:12px 0;border-bottom:1px solid #2b2925;color:#f2efe9;font-size:14px;">
            ${escapeHtml(i.productName)}<br />
            <span style="color:#a6a096;font-size:12px;">${escapeHtml(i.colorName)} · Size ${escapeHtml(i.size)} · Qty ${i.quantity}</span>
          </td>
          <td style="padding:12px 0;border-bottom:1px solid #2b2925;color:#f2efe9;font-size:14px;text-align:right;font-variant-numeric:tabular-nums;">
            ${fmtUsd(i.unitPriceCents * i.quantity)}
          </td>
        </tr>`,
    )
    .join('');

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:32px;background:#0e0d0c;color:#f2efe9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
    <table role="presentation" width="100%" style="max-width:600px;margin:0 auto;background:#161513;border:1px solid #2b2925;padding:32px;">
      <tr>
        <td>
          <p style="margin:0;font-size:24px;letter-spacing:0.26em;color:#f2efe9;">VASTRA</p>
          <p style="margin:16px 0 4px;font-size:12px;letter-spacing:0.08em;color:#c7b08b;text-transform:uppercase;">Order Confirmation</p>
          <h1 style="margin:0 0 12px;font-size:26px;font-weight:400;color:#f2efe9;">Thank you, ${escapeHtml(order.shippingAddress.recipientName)}</h1>
          <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#a6a096;">
            We have received order <strong style="color:#f2efe9;">${escapeHtml(order.orderNumber)}</strong>. Payment reference: <span style="color:#f2efe9;">${escapeHtml(order.paymentRef)}</span>.
          </p>
          <table role="presentation" width="100%" style="border-collapse:collapse;border-top:1px solid #2b2925;">
            ${itemRows}
          </table>
          <table role="presentation" width="100%" style="margin-top:20px;font-size:14px;color:#a6a096;">
            <tr><td>Subtotal</td><td style="text-align:right;color:#f2efe9;">${fmtUsd(order.subtotalCents)}</td></tr>
            ${
              order.discountCents > 0
                ? `<tr><td>Discount (${escapeHtml(order.couponCode || '')})</td><td style="text-align:right;color:#c7b08b;">-${fmtUsd(order.discountCents)}</td></tr>`
                : ''
            }
            <tr><td>Shipping</td><td style="text-align:right;color:#f2efe9;">${order.shippingCents === 0 ? 'Complimentary' : fmtUsd(order.shippingCents)}</td></tr>
            <tr><td>Tax</td><td style="text-align:right;color:#f2efe9;">${fmtUsd(order.taxCents)}</td></tr>
            <tr><td style="padding-top:12px;border-top:1px solid #2b2925;color:#f2efe9;font-weight:600;">Total</td><td style="padding-top:12px;border-top:1px solid #2b2925;text-align:right;color:#f2efe9;font-weight:600;">${fmtUsd(order.totalCents)}</td></tr>
          </table>
          <p style="margin:24px 0 0;font-size:12px;line-height:1.6;color:#a6a096;">
            Shipping to: ${escapeHtml(order.shippingAddress.line1)}, ${escapeHtml(order.shippingAddress.city)}, ${escapeHtml(order.shippingAddress.state)} ${escapeHtml(order.shippingAddress.postalCode)}, ${escapeHtml(order.shippingAddress.country)}
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, text, html };
}

export async function sendOrderConfirmationEmail(
  order: Order,
  recipientEmail: string,
): Promise<EmailDispatchResult> {
  const { subject, text, html } = buildOrderConfirmationEmail(order);

  if (!isSmtpConfigured()) {
    return {
      sent: false,
      mode: 'preview_only',
      to: recipientEmail,
      subject,
      previewHtml: html,
      note: 'SMTP credentials are not configured yet. Add SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM in Secrets to send live emails.',
    };
  }

  try {
    const port = Number(process.env.SMTP_PORT) || 587;
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST!.trim(),
      port,
      secure: port === 465,
      requireTLS: port === 587,
      connectionTimeout: 10_000,
      auth: {
        user: process.env.SMTP_USER!.trim(),
        pass: process.env.SMTP_PASS!.trim(),
      },
    });
    const from = process.env.SMTP_FROM?.trim() || process.env.SMTP_USER!.trim();
    const info = await transporter.sendMail({
      from,
      to: recipientEmail,
      subject,
      text,
      html,
    });
    return {
      sent: true,
      mode: 'smtp',
      to: recipientEmail,
      subject,
      messageId: info.messageId,
      previewHtml: html,
      note: `Order confirmation email sent to ${recipientEmail}.`,
    };
  } catch (err) {
    console.error('SMTP order email dispatch failed:', err);
    return {
      sent: false,
      mode: 'preview_only',
      to: recipientEmail,
      subject,
      previewHtml: html,
      note: 'Order saved, but SMTP delivery failed. Verify SMTP credentials in Secrets.',
    };
  }
}
