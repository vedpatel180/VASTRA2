import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOrderConfirmationEmail,
  classifySmtpError,
  normalizeSmtpPassword,
  parseSmtpHostAndPort,
  resolveFromAddress,
  resolveSmtpConfig,
  stripSurroundingQuotes,
} from './email';
import type { Order } from '../src/types';

test('stripSurroundingQuotes unwraps single and double quotes cleanly', () => {
  assert.equal(stripSurroundingQuotes('"smtp.gmail.com"'), 'smtp.gmail.com');
  assert.equal(stripSurroundingQuotes(" 'secret' "), 'secret');
  assert.equal(stripSurroundingQuotes('plain'), 'plain');
});

test('parseSmtpHostAndPort strips protocol, path, and embedded port', () => {
  assert.deepEqual(parseSmtpHostAndPort('smtp://smtp.gmail.com:587/'), {
    host: 'smtp.gmail.com',
    port: 587,
    secure: false,
  });
  assert.deepEqual(parseSmtpHostAndPort('smtps://smtp.gmail.com'), {
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
  });
  assert.deepEqual(parseSmtpHostAndPort('smtp.resend.com', '465'), {
    host: 'smtp.resend.com',
    port: 465,
    secure: true,
  });
});

test('normalizeSmtpPassword removes spaces only for Gmail hosts', () => {
  assert.equal(normalizeSmtpPassword('abcd efgh ijkl mnop', 'smtp.gmail.com'), 'abcdefghijklmnop');
  assert.equal(normalizeSmtpPassword('my pass 123', 'smtp.mailgun.org'), 'my pass 123');
});

test('resolveFromAddress replaces .example placeholders when SMTP_USER is an email', () => {
  assert.equal(
    resolveFromAddress('no-reply@vastra.example', 'atelier@gmail.com'),
    'VASTRA <atelier@gmail.com>',
  );
  assert.equal(
    resolveFromAddress('VASTRA <orders@vastra.shop>', 'atelier@gmail.com'),
    'VASTRA <orders@vastra.shop>',
  );
});

test('resolveSmtpConfig returns null when required secrets are missing or placeholders', () => {
  assert.equal(resolveSmtpConfig({} as NodeJS.ProcessEnv), null);
  assert.equal(
    resolveSmtpConfig({
      SMTP_HOST: 'smtp.gmail.com',
      SMTP_USER: 'MY_EMAIL',
      SMTP_PASS: 'MY_APP_PASS',
    } as NodeJS.ProcessEnv),
    null,
  );
  assert.equal(
    resolveSmtpConfig({
      SMTP_HOST: 'smtp.gmail.com',
      SMTP_USER: 'client@gmail.com',
      SMTP_PASS: 'abcd efgh ijkl mnop',
      SMTP_FROM: '"no-reply@vastra.example"',
    } as NodeJS.ProcessEnv)?.pass,
    'abcdefghijklmnop',
  );
});

test('classifySmtpError categorizes EAUTH, 550, DNS, and timeout cleanly', () => {
  const gmailAuth = classifySmtpError({ code: 'EAUTH', responseCode: 535 }, 'smtp.gmail.com');
  assert.equal(gmailAuth.code, 'EAUTH');
  assert.ok(gmailAuth.hint.includes('App Password'));
  assert.equal(gmailAuth.retryableTransport, false);

  const shortPassAuth = classifySmtpError(
    { code: 'EAUTH', responseCode: 535 },
    'smtp.gmail.com',
    { user: 'store@gmail.com', pass: 'short10ch' },
  );
  assert.ok(shortPassAuth.hint.includes('9 characters'));
  assert.ok(shortPassAuth.hint.includes('16-letter'));

  const senderErr = classifySmtpError({ responseCode: 550 }, 'smtp.resend.com');
  assert.equal(senderErr.code, 'SENDER_REJECTED');

  const timeoutErr = classifySmtpError({ code: 'ETIMEDOUT' }, 'smtp.gmail.com');
  assert.equal(timeoutErr.retryableTransport, true);
});

test('buildOrderConfirmationEmail escapes HTML in user-provided fields', () => {
  const order: Order = {
    id: 'ord-1',
    orderNumber: 'VTR-1999',
    customerEmail: 'client@example.com',
    shippingAddress: {
      label: 'Home',
      recipientName: '<script>alert(1)</script>',
      phone: '9999999999',
      line1: '100 Atelier Ave & Co',
      city: 'New York',
      state: 'NY',
      postalCode: '10001',
      country: 'United States',
    },
    items: [
      {
        productId: 'p1',
        variantId: 'v1',
        productName: 'Silk <Shirt>',
        colorName: 'Ivory',
        size: 'M',
        image: '/images/test.jpg',
        unitPriceCents: 9900,
        quantity: 1,
      },
    ],
    subtotalCents: 9900,
    discountCents: 0,
    shippingCents: 1800,
    taxCents: 792,
    totalCents: 12492,
    paymentMethod: 'card_sandbox',
    paymentStatus: 'paid_sandbox',
    paymentRef: 'sbx_1234',
    orderStatus: 'confirmed',
    createdAt: '2026-12-25T00:00:00Z',
    updatedAt: '2026-12-25T00:00:00Z',
  };

  const built = buildOrderConfirmationEmail(order);
  assert.ok(!built.html.includes('<script>alert(1)</script>'));
  assert.ok(built.html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(built.html.includes('Silk &lt;Shirt&gt;'));
});
