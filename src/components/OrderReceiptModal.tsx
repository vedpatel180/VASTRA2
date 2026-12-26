import { Download, Printer, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocale } from '../lib/locale-context';
import {
  downloadOrderReceiptWithSaveDialog,
  formatPaymentMethodLabel,
  formatPaymentStatusLabel,
  getReceiptFileName,
} from '../lib/receipt';
import type { Order } from '../types';

interface OrderReceiptModalProps {
  order: Order;
  open: boolean;
  onClose: () => void;
}

export function OrderReceiptModal({ order, open, onClose }: OrderReceiptModalProps) {
  const { currency, money } = useLocale();
  const [downloadNote, setDownloadNote] = useState('');
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDownloadNote('');
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const formattedDate = (() => {
    const d = new Date(order.createdAt);
    if (Number.isNaN(d.getTime())) return order.createdAt.slice(0, 10);
    return d.toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  })();

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    setDownloadNote('');
    try {
      const result = await downloadOrderReceiptWithSaveDialog(order, currency);
      if (result.status === 'saved_with_picker') {
        setDownloadNote(`Saved ${result.fileName} to your chosen folder.`);
      } else if (result.status === 'downloaded') {
        setDownloadNote(
          `Downloaded ${result.fileName}. Tip: enable "Ask where to save each file before downloading" in your browser settings if you weren't prompted for a folder.`,
        );
      }
    } catch {
      setDownloadNote('Could not download receipt right now. Please try again or use Print.');
    } finally {
      setDownloading(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Bill receipt for order ${order.orderNumber}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-[2px] sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col border border-[#262421] bg-[#0C0C0B] shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
        {/* Top action bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#262421] bg-[#141413] px-5 py-3.5 print:hidden">
          <div className="min-w-0">
            <p className="text-xs font-medium tracking-[0.08em] text-[#C7A683]">
              BILL RECEIPT · {order.orderNumber}
            </p>
            <p className="mt-0.5 text-[11px] text-[#A49E95]">{getReceiptFileName(order.orderNumber)}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex h-9 items-center gap-1.5 border border-[#262421] px-3 text-xs text-[#F5F2EC] transition-colors hover:border-[#C7A683]"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print</span>
            </button>
            <button
              type="button"
              disabled={downloading}
              onClick={() => void handleDownload()}
              className="inline-flex h-9 items-center gap-1.5 bg-[#F5F2EC] px-4 text-xs font-medium text-[#0C0C0B] transition-colors hover:bg-[#DDD7CC] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{downloading ? 'Saving...' : 'Download PDF'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close receipt"
              className="flex h-9 w-9 items-center justify-center text-[#A49E95] transition-colors hover:bg-[#1C1B19] hover:text-[#F5F2EC]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {downloadNote && (
          <div
            role="status"
            className="border-b border-[#262421] bg-[#1A1915] px-5 py-2.5 text-xs leading-relaxed text-[#D7C4A8] print:hidden"
          >
            {downloadNote}
          </div>
        )}

        {/* Printable paper invoice */}
        <div className="overflow-y-auto bg-[#F7F4EE] p-6 text-[#141413] sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#141413] pb-5">
            <div>
              <p className="font-display text-3xl tracking-[0.22em] text-[#141413]">VASTRA</p>
              <p className="mt-1 text-[11px] font-medium tracking-[0.14em] text-[#7A6245]">
                TAX INVOICE / BILL RECEIPT
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="font-mono text-base font-semibold text-[#141413]">{order.orderNumber}</p>
              <p className="mt-1 text-xs text-[#59534B]">Issued: {formattedDate}</p>
              <p className="mt-0.5 text-[11px] uppercase tracking-[0.06em] text-[#7A6245]">
                {order.orderStatus.replace(/_/g, ' ')}
              </p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 border-b border-[#D8D2C8] pb-6 text-xs sm:grid-cols-2">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.12em] text-[#7A6245]">
                BILLED &amp; SHIPPED TO
              </p>
              <p className="mt-2 text-sm font-semibold text-[#141413]">
                {order.shippingAddress.recipientName}
              </p>
              <p className="mt-1 text-[#45403A]">{order.customerEmail}</p>
              <p className="mt-0.5 text-[#45403A]">{order.shippingAddress.phone}</p>
              <p className="mt-1 leading-relaxed text-[#45403A]">
                {order.shippingAddress.line1}
                {order.shippingAddress.line2 ? `, ${order.shippingAddress.line2}` : ''}
                <br />
                {order.shippingAddress.city}, {order.shippingAddress.state}{' '}
                {order.shippingAddress.postalCode}
                <br />
                {order.shippingAddress.country}
              </p>
            </div>

            <div className="space-y-1.5">
              <p className="text-[10px] font-semibold tracking-[0.12em] text-[#7A6245]">
                PAYMENT DETAILS
              </p>
              <div className="mt-2 flex justify-between gap-2 text-[#45403A]">
                <span>Method</span>
                <span className="font-medium text-[#141413]">
                  {formatPaymentMethodLabel(order.paymentMethod)}
                </span>
              </div>
              <div className="flex justify-between gap-2 text-[#45403A]">
                <span>Status</span>
                <span className="font-medium text-[#141413]">
                  {formatPaymentStatusLabel(order.paymentStatus)}
                </span>
              </div>
              <div className="flex justify-between gap-2 text-[#45403A]">
                <span>Reference</span>
                <span className="font-mono font-medium text-[#141413]">{order.paymentRef}</span>
              </div>
              {order.trackingNumber && (
                <div className="flex justify-between gap-2 text-[#45403A]">
                  <span>Tracking</span>
                  <span className="font-mono font-medium text-[#141413]">
                    {order.trackingNumber}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="mt-6 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#141413] text-[10px] font-semibold tracking-[0.1em] text-[#59534B]">
                  <th className="py-2 pr-3">ITEM</th>
                  <th className="px-2 py-2 text-right">QTY</th>
                  <th className="px-2 py-2 text-right">UNIT PRICE</th>
                  <th className="py-2 pl-3 text-right">AMOUNT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFD9CE]">
                {order.items.map((item) => (
                  <tr key={`${item.productId}-${item.variantId}`}>
                    <td className="py-3 pr-3">
                      <p className="font-medium text-[#141413]">{item.productName}</p>
                      <p className="mt-0.5 text-[11px] text-[#666057]">
                        {item.colorName} · Size {item.size}
                      </p>
                    </td>
                    <td className="px-2 py-3 text-right tabular-nums text-[#45403A]">
                      {item.quantity}
                    </td>
                    <td className="px-2 py-3 text-right tabular-nums text-[#45403A]">
                      {money(item.unitPriceCents)}
                    </td>
                    <td className="py-3 pl-3 text-right font-medium tabular-nums text-[#141413]">
                      {money(item.unitPriceCents * item.quantity)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-6 flex flex-col items-end">
            <dl className="w-full max-w-xs space-y-1.5 text-xs">
              <div className="flex justify-between text-[#45403A]">
                <dt>Subtotal</dt>
                <dd className="tabular-nums text-[#141413]">{money(order.subtotalCents)}</dd>
              </div>
              {order.discountCents > 0 && (
                <div className="flex justify-between text-[#7A6245]">
                  <dt>Discount ({order.couponCode || 'PROMO'})</dt>
                  <dd className="tabular-nums">−{money(order.discountCents)}</dd>
                </div>
              )}
              <div className="flex justify-between text-[#45403A]">
                <dt>Shipping</dt>
                <dd className="tabular-nums text-[#141413]">
                  {order.shippingCents === 0 ? 'Complimentary' : money(order.shippingCents)}
                </dd>
              </div>
              <div className="flex justify-between text-[#45403A]">
                <dt>Tax (8%)</dt>
                <dd className="tabular-nums text-[#141413]">{money(order.taxCents)}</dd>
              </div>
              <div className="flex justify-between border-t-2 border-[#141413] bg-[#141413] px-3 py-2.5 text-sm font-semibold text-[#F7F4EE]">
                <dt>TOTAL</dt>
                <dd className="tabular-nums text-[#E2C9A8]">{money(order.totalCents)}</dd>
              </div>
              {currency !== 'USD' && (
                <p className="pt-1 text-right text-[11px] text-[#666057]">
                  USD base total: ${(order.totalCents / 100).toFixed(2)} (reference conversion)
                </p>
              )}
            </dl>
          </div>

          {order.notes?.trim() && (
            <div className="mt-6 border-t border-[#D8D2C8] pt-4 text-xs text-[#45403A]">
              <p className="text-[10px] font-semibold tracking-[0.12em] text-[#7A6245]">
                DELIVERY NOTE
              </p>
              <p className="mt-1">{order.notes}</p>
            </div>
          )}

          <p className="mt-8 border-t border-[#D8D2C8] pt-4 text-center text-[11px] text-[#666057]">
            VASTRA Atelier Client Services · Thank you for your order. This is a computer-generated receipt.
          </p>
        </div>
      </div>
    </div>
  );
}
