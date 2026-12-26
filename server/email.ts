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
  errorCode?: string;
}

export interface NormalizedSmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

export interface ClassifiedSmtpError {
  code: string;
  hint: string;
  retryableTransport: boolean;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export { escapeHtml };

function fmtUsd(cents: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
  }).format(cents / 100);
}

export function stripSurroundingQuotes(raw?: string): string {
  let value = (raw ?? '').trim();
  if (
    (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
    (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
  ) {
    value = value.slice(1, -1).trim();
  }
  return value;
}

export function parseSmtpHostAndPort(
  rawHost: string,
  rawPort?: string,
): { host: string; port: number; secure: boolean } {
  let hostInput = stripSurroundingQuotes(rawHost);
  let inferredPort: number | undefined;

  if (/^smtps:\/\//i.test(hostInput)) {
    inferredPort = 465;
  }
  hostInput = hostInput.replace(/^(smtps?|https?):\/\//i, '').split('/')[0].trim();

  const colonIdx = hostInput.lastIndexOf(':');
  if (colonIdx > 0 && /^\d+$/.test(hostInput.slice(colonIdx + 1))) {
    const hostPort = Number(hostInput.slice(colonIdx + 1));
    if (hostPort >= 1 && hostPort <= 65535) {
      inferredPort = inferredPort ?? hostPort;
    }
    hostInput = hostInput.slice(0, colonIdx).trim();
  }

  const parsedEnvPort = Number(stripSurroundingQuotes(rawPort));
  const port =
    Number.isInteger(parsedEnvPort) && parsedEnvPort >= 1 && parsedEnvPort <= 65535
      ? parsedEnvPort
      : (inferredPort ?? 587);

  return {
    host: hostInput,
    port,
    secure: port === 465,
  };
}

export function normalizeSmtpPassword(rawPass: string, host: string): string {
  const pass = stripSurroundingQuotes(rawPass);
  const lowerHost = host.toLowerCase();
  if (lowerHost.includes('gmail.com') || lowerHost.includes('googlemail.com')) {
    return pass.replace(/\s+/g, '');
  }
  return pass;
}

export function resolveFromAddress(rawFrom: string | undefined, smtpUser: string): string {
  const cleanedFrom = stripSurroundingQuotes(rawFrom);
  const userLooksLikeEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(smtpUser);
  const isPlaceholder =
    !cleanedFrom ||
    /@(?:vastra\.example|example\.com|example\.org|example\.net|localhost)(?:>|$)/i.test(cleanedFrom);

  if (isPlaceholder && userLooksLikeEmail) {
    return `VASTRA <${smtpUser}>`;
  }
  if (cleanedFrom) {
    return cleanedFrom;
  }
  return userLooksLikeEmail ? `VASTRA <${smtpUser}>` : smtpUser;
}

function isPlaceholderSecret(val: string): boolean {
  return !val || /^MY_/i.test(val) || /^<.+>$/.test(val) || /^your[-_]/i.test(val);
}

export function resolveSmtpConfig(env: NodeJS.ProcessEnv = process.env): NormalizedSmtpConfig | null {
  const rawHost = stripSurroundingQuotes(env.SMTP_HOST);
  const user = stripSurroundingQuotes(env.SMTP_USER);
  const rawPass = stripSurroundingQuotes(env.SMTP_PASS);

  if (isPlaceholderSecret(rawHost) || isPlaceholderSecret(user) || isPlaceholderSecret(rawPass)) {
    return null;
  }

  const { host, port, secure } = parseSmtpHostAndPort(rawHost, env.SMTP_PORT);
  const pass = normalizeSmtpPassword(rawPass, host);
  if (!host || !user || !pass) {
    return null;
  }

  const from = resolveFromAddress(env.SMTP_FROM, user);
  return { host, port, secure, user, pass, from };
}

export function isSmtpConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return resolveSmtpConfig(env) !== null;
}

export function classifySmtpError(
  err: unknown,
  host: string,
  config?: Pick<NormalizedSmtpConfig, 'user' | 'pass'>,
): ClassifiedSmtpError {
  const e = err as { code?: unknown; responseCode?: unknown; message?: unknown } | null;
  const rawCode = typeof e?.code === 'string' ? e.code.toUpperCase() : '';
  const responseCode = typeof e?.responseCode === 'number' ? e.responseCode : 0;
  const message = typeof e?.message === 'string' ? e.message : '';
  const lowerMsg = message.toLowerCase();

  if (
    rawCode === 'EAUTH' ||
    responseCode === 535 ||
    responseCode === 534 ||
    responseCode === 530 ||
    lowerMsg.includes('invalid login') ||
    lowerMsg.includes('username and password not accepted') ||
    lowerMsg.includes('authentication failed')
  ) {
    const isGmail = host.toLowerCase().includes('gmail');
    let hint = 'SMTP authentication was rejected (535). Verify SMTP_USER and SMTP_PASS in Secrets.';
    if (isGmail) {
      const looksLikeAppPass = config ? /^[a-z]{16}$/i.test(config.pass) : false;
      if (config && !looksLikeAppPass) {
        hint = `Gmail rejected the login because SMTP_PASS is ${config.pass.length} characters instead of a 16-letter Google App Password. Generate an App Password on ${config.user} (with 2-Step Verification enabled) and save it in Secrets.`;
      } else if (config) {
        hint = `Gmail rejected the 16-letter App Password for ${config.user} (${responseCode || 'EAUTH'}). Confirm the App Password was created while signed into ${config.user} and has not been revoked.`;
      } else {
        hint =
          'Gmail rejected the SMTP login (535). Use your full Gmail address as SMTP_USER and a 16-character Google App Password (with 2-Step Verification enabled) in SMTP_PASS.';
      }
    }
    return {
      code: 'EAUTH',
      hint,
      retryableTransport: false,
    };
  }

  if (
    responseCode === 550 ||
    responseCode === 553 ||
    responseCode === 501 ||
    responseCode === 554 ||
    lowerMsg.includes('sender address rejected') ||
    lowerMsg.includes('not authorized to send on behalf')
  ) {
    return {
      code: 'SENDER_REJECTED',
      hint: 'Sender address was rejected by the mail server. Update SMTP_FROM in Secrets to match a verified sender address.',
      retryableTransport: false,
    };
  }

  if (rawCode === 'ENOTFOUND' || rawCode === 'EAI_AGAIN') {
    return {
      code: 'DNS_NOT_FOUND',
      hint: 'SMTP_HOST could not be resolved. Enter only the hostname (for example, smtp.gmail.com) in Secrets.',
      retryableTransport: false,
    };
  }

  if (
    rawCode === 'ETIMEDOUT' ||
    rawCode === 'ECONNREFUSED' ||
    rawCode === 'ENETUNREACH' ||
    rawCode === 'EHOSTUNREACH' ||
    rawCode === 'ESOCKET' ||
    rawCode === 'ECONNRESET' ||
    rawCode === 'EPROTO' ||
    rawCode.includes('CERT') ||
    rawCode.includes('TLS') ||
    lowerMsg.includes('greeting never received') ||
    lowerMsg.includes('timeout')
  ) {
    return {
      code: rawCode || 'CONNECTION_FAILED',
      hint: 'Outbound SMTP connection timed out or was blocked on this host/port. Your order is saved and the digital receipt is ready below.',
      retryableTransport: true,
    };
  }

  return {
    code: rawCode || (responseCode ? `SMTP_${responseCode}` : 'SMTP_ERROR'),
    hint: 'Order saved, but live SMTP delivery could not complete. Verify SMTP credentials and sender address in Secrets.',
    retryableTransport: false,
  };
}

async function sendViaSmtpWithFallback(
  config: NormalizedSmtpConfig,
  mail: { to: string; subject: string; text: string; html: string },
): Promise<{ messageId?: string }> {
  const attempt = async (port: number, secure: boolean) => {
    const transporter = nodemailer.createTransport({
      host: config.host,
      port,
      secure,
      requireTLS: port === 587,
      tls: {
        servername: config.host,
      },
      connectionTimeout: 5_000,
      greetingTimeout: 5_000,
      socketTimeout: 10_000,
      auth: {
        user: config.user,
        pass: config.pass,
      },
    });
    return transporter.sendMail({
      from: config.from,
      to: mail.to,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
    });
  };

  try {
    return await attempt(config.port, config.secure);
  } catch (primaryErr) {
    const classified = classifySmtpError(primaryErr, config.host);
    if (classified.retryableTransport && (config.port === 587 || config.port === 465)) {
      const altPort = config.port === 587 ? 465 : 587;
      const altSecure = altPort === 465;
      try {
        return await attempt(altPort, altSecure);
      } catch {
        throw primaryErr;
      }
    }
    throw primaryErr;
  }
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
  const config = resolveSmtpConfig();

  if (!config) {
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
    const info = await sendViaSmtpWithFallback(config, {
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
    const classified = classifySmtpError(err, config.host, config);
    console.warn(`[vastra:email] Order confirmation fallback (${classified.code}): ${classified.hint}`);
    return {
      sent: false,
      mode: 'preview_only',
      to: recipientEmail,
      subject,
      previewHtml: html,
      note: classified.hint,
      errorCode: classified.code,
    };
  }
}

export async function sendOrderActionEmail(
  order: Order,
  requestType: 'cancellation' | 'return',
  reason: string,
  recipientEmail: string,
): Promise<EmailDispatchResult> {
  const isCancel = requestType === 'cancellation';
  const label = isCancel ? 'Cancellation Request Received' : 'Return Request Received';
  const subject = `VASTRA — ${label} (${order.orderNumber})`;

  const text = [
    `Hello ${order.shippingAddress.recipientName},`,
    '',
    `We have received your ${isCancel ? 'order cancellation' : 'product return'} request for order ${order.orderNumber}.`,
    `Reason: ${reason}`,
    `Current Status: ${order.orderStatus.replace(/_/g, ' ')}`,
    '',
    isCancel
      ? 'Our atelier team will confirm your cancellation and initiate any eligible refund within 1–2 business days.'
      : 'Our client services team will send prepaid return instructions within 1–2 business days. Unworn items are eligible within 30 days.',
  ].join('\n');

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:32px;background:#0c0c0b;color:#f5f2ec;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
    <table role="presentation" width="100%" style="max-width:600px;margin:0 auto;background:#141413;border:1px solid #262421;padding:32px;">
      <tr>
        <td>
          <p style="margin:0;font-size:24px;letter-spacing:0.22em;color:#c7a683;">VASTRA</p>
          <p style="margin:16px 0 4px;font-size:12px;letter-spacing:0.08em;color:#c7a683;text-transform:uppercase;">${escapeHtml(label)}</p>
          <h1 style="margin:0 0 12px;font-size:24px;font-weight:400;color:#f5f2ec;">Order ${escapeHtml(order.orderNumber)}</h1>
          <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#a49e95;">
            Hello ${escapeHtml(order.shippingAddress.recipientName)}, we have logged your ${isCancel ? 'cancellation' : 'return'} request.
          </p>
          <div style="border-top:1px solid #262421;border-bottom:1px solid #262421;padding:14px 0;margin-bottom:18px;font-size:13px;color:#f5f2ec;">
            <p style="margin:0 0 6px;"><strong style="color:#a49e95;">Reason:</strong> ${escapeHtml(reason)}</p>
            <p style="margin:0;"><strong style="color:#a49e95;">Status:</strong> ${escapeHtml(order.orderStatus.replace(/_/g, ' '))}</p>
          </div>
          <p style="margin:0;font-size:13px;line-height:1.6;color:#a49e95;">
            ${
              isCancel
                ? 'Our team will review your cancellation and process any eligible refund within 1–2 business days.'
                : 'Our client services team will follow up with return shipping instructions within 1–2 business days.'
            }
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const config = resolveSmtpConfig();
  if (!config) {
    return {
      sent: false,
      mode: 'preview_only',
      to: recipientEmail,
      subject,
      previewHtml: html,
      note: 'SMTP credentials are not configured yet. Your request has been recorded.',
    };
  }

  try {
    const info = await sendViaSmtpWithFallback(config, {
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
      note: `Update email sent to ${recipientEmail}.`,
    };
  } catch (err) {
    const classified = classifySmtpError(err, config.host, config);
    console.warn(`[vastra:email] Order action fallback (${classified.code}): ${classified.hint}`);
    return {
      sent: false,
      mode: 'preview_only',
      to: recipientEmail,
      subject,
      previewHtml: html,
      note: classified.hint,
      errorCode: classified.code,
    };
  }
}
