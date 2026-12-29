import {
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckCircle2,
  CreditCard,
  FileText,
  Gavel,
  ImagePlus,
  Link2,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { api } from '../lib/api';
import {
  AUCTION_CATEGORIES,
  AUCTION_CONDITIONS,
  AUCTION_DURATIONS_HOURS,
  getAuctionStatusLabel,
} from '../lib/auctions';
import { useLocale } from '../lib/locale-context';
import type {
  AuctionCondition,
  AuctionDashboardData,
  AuctionNotification,
  Order,
  UserProfile,
} from '../types';
import { AuctionCountdown } from './AuctionCountdown';
import { ProductImage } from './ProductImage';

const STUDIO_IMAGE_PRESETS = [
  { value: '/images/product_cashmere_overcoat_1798097181092.jpg', label: 'Charcoal Cashmere Coat' },
  { value: '/images/product_olive_trench_1798097182540.jpg', label: 'Olive Gabardine Trench' },
  { value: '/images/product_kael_wool_overcoat.jpg', label: "Men's Wool Overcoat" },
  { value: '/images/product_lina_ivory_trench.jpg', label: 'Chalk Ivory Trench' },
  { value: '/images/product_ivory_silk_shirt_1798097181511.jpg', label: 'Ivory Silk Shirt' },
  { value: '/images/product_champagne_dress_1798097181885.jpg', label: 'Champagne Satin Gown' },
  { value: '/images/product_obsidian_dress_1798268976934.jpg', label: 'Obsidian Silk Dress' },
  { value: '/images/product_linen_blazer_1798097183077.jpg', label: 'Sand Linen Blazer' },
  { value: '/images/product_charcoal_blazer_1798268978307.jpg', label: 'Charcoal Double-Breasted Blazer' },
  { value: '/images/product_taupe_trousers_1798268978405.jpg', label: 'Stone-Taupe Trousers' },
  { value: '/images/product_merino_polo_1798268978058.jpg', label: 'Graphite Merino Polo' },
  { value: '/images/product_cashmere_sweater_1798268978817.jpg', label: 'Oatmeal Cashmere Turtleneck' },
  { value: '/images/arrival_loafer_dark_1798100556921.jpg', label: 'Ivory Tassel Loafers' },
  { value: '/images/product_chelsea_boot_1798268976705.jpg', label: 'Espresso Chelsea Boots' },
  { value: '/images/arrival_belt_bag_dark_1798100556237.jpg', label: 'Quilted Belt Bag' },
  { value: '/images/arrival_hat_dark_1798100554067.jpg', label: 'Ivory Wool Fedora' },
];

async function compressImageFileToDataUrl(file: File): Promise<string> {
  const rawUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Unable to read the selected image file.'));
      el.src = rawUrl;
    });
    const maxWidth = 840;
    const scale = img.width > maxWidth ? maxWidth / img.width : 1;
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas compression unavailable.');
    ctx.drawImage(img, 0, 0, width, height);
    let dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    if (dataUrl.length > 380_000) dataUrl = canvas.toDataURL('image/jpeg', 0.65);
    if (dataUrl.length > 430_000) throw new Error('Image is still too large. Please select a smaller photo.');
    return dataUrl;
  } finally {
    URL.revokeObjectURL(rawUrl);
  }
}

export type AuctionSubTab = 'bids' | 'listings' | 'won' | 'sell' | 'notifications';

interface AuctionAccountPanelProps {
  user: UserProfile;
  initialSubTab?: AuctionSubTab;
  onOpenAuction: (auctionId: string) => void;
  onOpenReceipt: (order: Order) => void;
  onOrderPaid?: (order: Order) => void;
  onUnreadCountChange?: (count: number) => void;
}

export function AuctionAccountPanel({
  user,
  initialSubTab = 'bids',
  onOpenAuction,
  onOpenReceipt,
  onOrderPaid,
  onUnreadCountChange,
}: AuctionAccountPanelProps) {
  const { money } = useLocale();
  const [subTab, setSubTab] = useState<AuctionSubTab>(initialSubTab);
  const [dashboard, setDashboard] = useState<AuctionDashboardData | null>(null);
  const [notifications, setNotifications] = useState<AuctionNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [feedbackIsError, setFeedbackIsError] = useState(false);

  // Payment drawer state for won auction
  const [payingAuctionId, setPayingAuctionId] = useState<string | null>(null);
  const [payMethod, setPayMethod] = useState<'card_sandbox' | 'upi_sandbox'>('card_sandbox');
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [paySubmitting, setPaySubmitting] = useState(false);
  const [shipName, setShipName] = useState(user.addresses[0]?.recipientName || user.fullName || '');
  const [shipPhone, setShipPhone] = useState(user.addresses[0]?.phone || user.phone || '');
  const [shipLine1, setShipLine1] = useState(user.addresses[0]?.line1 || '');
  const [shipCity, setShipCity] = useState(user.addresses[0]?.city || '');
  const [shipState, setShipState] = useState(user.addresses[0]?.state || '');
  const [shipZip, setShipZip] = useState(user.addresses[0]?.postalCode || '');
  const [shipCountry, setShipCountry] = useState(user.addresses[0]?.country || 'United States');

  // Sell Through Auction form state
  const [sTitle, setSTitle] = useState('');
  const [sBrand, setSBrand] = useState('');
  const [sCategory, setSCategory] = useState<string>('Outerwear');
  const [sSize, setSSize] = useState('M');
  const [sCondition, setSCondition] = useState<AuctionCondition>('Like New');
  const [sDesc, setSDesc] = useState('');
  const [sFabric, setSFabric] = useState('');
  const [sColor, setSColor] = useState('');
  const [sOrigin, setSOrigin] = useState('');
  const [sRetailDollars, setSRetailDollars] = useState('');
  const [sStartDollars, setSStartDollars] = useState('150');
  const [sIncrementDollars, setSIncrementDollars] = useState('15');
  const [sReserveDollars, setSReserveDollars] = useState('');
  const [sDurationHours, setSDurationHours] = useState(72);
  const [sImages, setSImages] = useState<string[]>([STUDIO_IMAGE_PRESETS[0].value]);
  const [sImgMode, setSImgMode] = useState<'studio' | 'upload' | 'url'>('studio');
  const [sImgUrl, setSImgUrl] = useState('');
  const [sSubmitting, setSSubmitting] = useState(false);

  const inputClass =
    'h-10 w-full border border-[#262421] bg-[#0C0C0B] px-3 text-xs text-[#F5F2EC] placeholder:text-[#8C857A] focus:border-[#C7A683] focus:outline-none';

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [dash, notifs] = await Promise.all([
        api.getMyAuctions(),
        api.getNotifications(),
      ]);
      setDashboard(dash);
      setNotifications(notifs.notifications);
      setUnreadCount(notifs.unreadCount);
      onUnreadCountChange?.(notifs.unreadCount);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to load auction dashboard.');
      setFeedbackIsError(true);
    } finally {
      setLoading(false);
    }
  }, [onUnreadCountChange]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleAddImageUrl = () => {
    const trimmed = sImgUrl.trim();
    if (!trimmed) return;
    if (!/^(\/|https?:\/\/)/i.test(trimmed)) {
      setFeedback('Enter a valid image URL starting with https:// or /images/.');
      setFeedbackIsError(true);
      return;
    }
    if (sImages.length >= 5) {
      setFeedback('You can add up to 5 images per auction listing.');
      setFeedbackIsError(true);
      return;
    }
    setSImages((prev) => Array.from(new Set([...prev, trimmed])));
    setSImgUrl('');
    setFeedback('');
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (sImages.length >= 5) {
      setFeedback('Maximum of 5 images reached.');
      setFeedbackIsError(true);
      return;
    }
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      setSImages((prev) => [...prev, dataUrl]);
      setFeedback('');
      setFeedbackIsError(false);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to upload image.');
      setFeedbackIsError(true);
    }
  };

  const handleCreateListing = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback('');
    setFeedbackIsError(false);

    const startingBidCents = Math.round(Number(sStartDollars) * 100);
    const minIncrementCents = Math.round(Number(sIncrementDollars) * 100);
    const retailPriceCents = sRetailDollars.trim() ? Math.round(Number(sRetailDollars) * 100) : 0;
    const reservePriceCents = sReserveDollars.trim() ? Math.round(Number(sReserveDollars) * 100) : null;

    if (!Number.isFinite(startingBidCents) || startingBidCents < 500) {
      setFeedback('Starting bid must be at least $5.00.');
      setFeedbackIsError(true);
      return;
    }
    if (!Number.isFinite(minIncrementCents) || minIncrementCents < 100) {
      setFeedback('Minimum bid increment must be at least $1.00.');
      setFeedbackIsError(true);
      return;
    }
    if (reservePriceCents != null && reservePriceCents < startingBidCents) {
      setFeedback('Reserve price must be greater than or equal to the starting bid.');
      setFeedbackIsError(true);
      return;
    }
    if (sImages.length === 0) {
      setFeedback('Please add at least one product image.');
      setFeedbackIsError(true);
      return;
    }

    setSSubmitting(true);
    try {
      await api.createAuctionListing({
        title: sTitle.trim(),
        brand: sBrand.trim(),
        category: sCategory,
        size: sSize.trim(),
        condition: sCondition,
        description: sDesc.trim(),
        fabric: sFabric.trim(),
        color: sColor.trim(),
        origin: sOrigin.trim(),
        images: sImages,
        retailPriceCents,
        startingBidCents,
        minIncrementCents,
        durationHours: sDurationHours,
        reservePriceCents,
      });
      setSTitle('');
      setSBrand('');
      setSDesc('');
      setSFabric('');
      setSColor('');
      setSOrigin('');
      setSRetailDollars('');
      setSReserveDollars('');
      setSImages([STUDIO_IMAGE_PRESETS[0].value]);
      await loadData();
      setSubTab('listings');
      setFeedback('Listing submitted for admin approval. You will be notified once it goes live.');
      setFeedbackIsError(false);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to submit auction listing.');
      setFeedbackIsError(true);
    } finally {
      setSSubmitting(false);
    }
  };

  const handlePayAuction = async (e: FormEvent, auctionId: string) => {
    e.preventDefault();
    setFeedback('');
    setFeedbackIsError(false);
    setPaySubmitting(true);
    try {
      const res = await api.payAuction(auctionId, {
        paymentMethod: payMethod,
        simulateFailure,
        shippingAddress: {
          label: 'Auction Delivery',
          recipientName: shipName.trim(),
          phone: shipPhone.trim(),
          line1: shipLine1.trim(),
          city: shipCity.trim(),
          state: shipState.trim(),
          postalCode: shipZip.trim(),
          country: shipCountry.trim(),
        },
      });
      setPayingAuctionId(null);
      setSimulateFailure(false);
      await loadData();
      onOrderPaid?.(res.order);
      setFeedback(`Payment confirmed. Order ${res.order.orderNumber} has been created.`);
      setFeedbackIsError(false);
    } catch (err) {
      await loadData();
      setFeedback(err instanceof Error ? err.message : 'Payment could not be completed.');
      setFeedbackIsError(true);
    } finally {
      setPaySubmitting(false);
    }
  };

  const handleMarkRead = async (id: string) => {
    try {
      await api.markNotificationRead(id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
      setUnreadCount((c) => {
        const next = Math.max(0, c - 1);
        onUnreadCountChange?.(next);
        return next;
      });
    } catch {
      // ignore
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
      onUnreadCountChange?.(0);
    } catch {
      // ignore
    }
  };

  const tabs: Array<{ id: AuctionSubTab; label: string }> = [
    { id: 'bids', label: `My Bids (${dashboard?.myBids.length ?? 0})` },
    { id: 'listings', label: `My Auctions (${dashboard?.myAuctions.length ?? 0})` },
    { id: 'won', label: `Won Auctions (${dashboard?.wonAuctions.length ?? 0})` },
    { id: 'sell', label: 'Sell Through Auction' },
    { id: 'notifications', label: `Alerts${unreadCount > 0 ? ` (${unreadCount})` : ''}` },
  ];

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2 border-b border-[#262421] pb-4">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setSubTab(t.id);
              setFeedback('');
              setFeedbackIsError(false);
            }}
            className={`inline-flex h-9 items-center gap-1.5 border px-4 text-xs tracking-[0.04em] transition-colors ${
              subTab === t.id
                ? 'border-[#C7A683] bg-[#1C1B19] text-[#F5F2EC]'
                : 'border-[#262421] bg-[#0C0C0B] text-[#A49E95] hover:border-[#C7A683]/60 hover:text-[#F5F2EC]'
            }`}
          >
            {t.id === 'sell' && <Plus className="h-3 w-3 text-[#C7A683]" />}
            {t.id === 'notifications' && <Bell className="h-3 w-3 text-[#C7A683]" />}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {user.suspended && (
        <div className="flex items-start gap-2.5 border border-[#E07A7A]/60 bg-[#141413] p-4 text-xs text-[#E07A7A]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-medium">Auction privileges suspended</p>
            <p className="mt-0.5 text-[#A49E95]">
              {user.suspensionReason || 'Contact atelier support to restore bidding and selling access.'}
            </p>
          </div>
        </div>
      )}

      {feedback && (
        <p
          role={feedbackIsError ? 'alert' : 'status'}
          className={`flex items-center gap-2 text-xs ${
            feedbackIsError ? 'text-[#E07A7A]' : 'text-[#C7A683]'
          }`}
        >
          {feedbackIsError ? (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>{feedback}</span>
        </p>
      )}

      {loading && !dashboard ? (
        <p className="py-10 text-xs text-[#A49E95]">Loading auction dashboard...</p>
      ) : (
        <>
          {/* MY BIDS */}
          {subTab === 'bids' && (
            <div className="space-y-4">
              {!dashboard || dashboard.myBids.length === 0 ? (
                <div className="border border-[#262421] bg-[#141413] p-8 text-center">
                  <Gavel className="mx-auto h-5 w-5 text-[#C7A683]" strokeWidth={1.5} />
                  <p className="mt-3 text-sm text-[#F5F2EC]">You haven&apos;t placed any bids yet.</p>
                  <p className="mt-1 text-xs text-[#A49E95]">
                    Explore the Auctions section to bid on authenticated archive garments.
                  </p>
                </div>
              ) : (
                dashboard.myBids.map(({ auction, myHighestBidCents, status }) => (
                  <div
                    key={auction.id}
                    className="flex flex-col gap-4 border border-[#262421] bg-[#141413] p-4 sm:flex-row sm:items-center"
                  >
                    <div className="h-24 w-[72px] shrink-0 overflow-hidden border border-[#262421] bg-[#1C1B19]">
                      <ProductImage src={auction.images[0] || ''} alt={auction.title} objectPosition={auction.objectPosition} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`border px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.06em] ${
                            status === 'winning' || status === 'won'
                              ? 'border-[#C7A683] text-[#C7A683]'
                              : status === 'outbid'
                                ? 'border-[#E07A7A] text-[#E07A7A]'
                                : 'border-[#262421] text-[#A49E95]'
                          }`}
                        >
                          {status === 'winning'
                            ? 'Winning'
                            : status === 'outbid'
                              ? 'Outbid'
                              : status === 'won'
                                ? 'Won'
                                : 'Ended'}
                        </span>
                        <span className="text-[11px] uppercase tracking-[0.08em] text-[#A49E95]">
                          {auction.brand}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenAuction(auction.id)}
                        className="font-display mt-1 block truncate text-left text-xl text-[#F5F2EC] hover:text-[#C7A683]"
                      >
                        {auction.title}
                      </button>
                      <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-xs text-[#A49E95]">
                        <span>
                          Your bid:{' '}
                          <strong className="font-mono tabular-nums text-[#F5F2EC]">
                            {money(myHighestBidCents)}
                          </strong>
                        </span>
                        <span>
                          Current highest:{' '}
                          <strong className="font-mono tabular-nums text-[#C7A683]">
                            {money(auction.currentBidCents)}
                          </strong>
                        </span>
                        <span>
                          Timer: <AuctionCountdown endTime={auction.endTime} variant="compact" />
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenAuction(auction.id)}
                      className="h-10 shrink-0 border border-[#262421] px-4 text-xs text-[#F5F2EC] hover:border-[#C7A683]"
                    >
                      {status === 'outbid' && auction.status === 'live' ? 'Bid again' : 'View lot'}
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {/* MY AUCTIONS (SELLER) */}
          {subTab === 'listings' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-[#A49E95]">
                  Listings submitted by your account require admin approval before going live.
                </p>
                <button
                  type="button"
                  onClick={() => setSubTab('sell')}
                  className="inline-flex h-9 items-center gap-1.5 bg-[#F5F2EC] px-4 text-xs font-medium text-[#0C0C0B]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>New listing</span>
                </button>
              </div>
              {!dashboard || dashboard.myAuctions.length === 0 ? (
                <div className="border border-[#262421] bg-[#141413] p-8 text-center">
                  <p className="text-sm text-[#F5F2EC]">You haven&apos;t listed any items for auction yet.</p>
                </div>
              ) : (
                dashboard.myAuctions.map((auction) => (
                  <div
                    key={auction.id}
                    className="flex flex-col gap-4 border border-[#262421] bg-[#141413] p-4 sm:flex-row sm:items-center"
                  >
                    <div className="h-24 w-[72px] shrink-0 overflow-hidden border border-[#262421] bg-[#1C1B19]">
                      <ProductImage src={auction.images[0] || ''} alt={auction.title} objectPosition={auction.objectPosition} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="border border-[#C7A683]/60 px-2 py-0.5 text-[10px] uppercase tracking-[0.06em] text-[#C7A683]">
                          {getAuctionStatusLabel(auction.status)}
                        </span>
                        <span className="text-[11px] text-[#A49E95]">
                          {auction.category} · {auction.size} · {auction.condition}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenAuction(auction.id)}
                        className="font-display mt-1 block truncate text-left text-xl text-[#F5F2EC] hover:text-[#C7A683]"
                      >
                        {auction.title}
                      </button>
                      <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-xs text-[#A49E95]">
                        <span>
                          Starting: <strong className="font-mono tabular-nums text-[#F5F2EC]">{money(auction.startingBidCents)}</strong>
                        </span>
                        <span>
                          Highest: <strong className="font-mono tabular-nums text-[#C7A683]">{money(auction.currentBidCents)}</strong>
                        </span>
                        <span>
                          Bidders: <strong className="font-mono tabular-nums text-[#F5F2EC]">{auction.bidderCount}</strong>
                        </span>
                        <span>Bids: {auction.bidCount}</span>
                      </div>
                      {auction.rejectionReason && (
                        <p className="mt-2 text-xs text-[#E07A7A]">
                          Rejection note: {auction.rejectionReason}
                        </p>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* WON AUCTIONS */}
          {subTab === 'won' && (
            <div className="space-y-5">
              {!dashboard || dashboard.wonAuctions.length === 0 ? (
                <div className="border border-[#262421] bg-[#141413] p-8 text-center">
                  <p className="text-sm text-[#F5F2EC]">No won auctions yet.</p>
                  <p className="mt-1 text-xs text-[#A49E95]">
                    Auctions you win will appear here with payment deadlines and order details.
                  </p>
                </div>
              ) : (
                dashboard.wonAuctions.map(({ auction, order }) => {
                  const winningCents = auction.winningBidCents ?? auction.currentBidCents;
                  const canPay =
                    auction.paymentStatus === 'unpaid' || auction.paymentStatus === 'failed';
                  const isPayingThis = payingAuctionId === auction.id;

                  return (
                    <div
                      key={auction.id}
                      className="border border-[#262421] bg-[#141413] p-5"
                    >
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                        <div className="h-24 w-[72px] shrink-0 overflow-hidden border border-[#262421] bg-[#1C1B19]">
                          <ProductImage src={auction.images[0] || ''} alt={auction.title} objectPosition={auction.objectPosition} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`border px-2 py-0.5 text-[10px] uppercase tracking-[0.06em] ${
                                auction.paymentStatus === 'paid'
                                  ? 'border-[#C7A683] text-[#C7A683]'
                                  : auction.paymentStatus === 'failed' || auction.paymentStatus === 'expired'
                                    ? 'border-[#E07A7A] text-[#E07A7A]'
                                    : 'border-[#F5F2EC]/60 text-[#F5F2EC]'
                              }`}
                            >
                              Payment: {auction.paymentStatus}
                            </span>
                            {order && (
                              <span className="font-mono text-[11px] text-[#C7A683]">
                                {order.orderNumber} · {order.orderStatus.replace(/_/g, ' ')}
                              </span>
                            )}
                          </div>
                          <h3 className="font-display mt-1 text-xl text-[#F5F2EC]">{auction.title}</h3>
                          <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-xs text-[#A49E95]">
                            <span>
                              Winning price:{' '}
                              <strong className="font-mono tabular-nums text-[#F5F2EC]">
                                {money(winningCents)}
                              </strong>
                            </span>
                            {canPay && auction.paymentDeadline && (
                              <span>
                                Deadline:{' '}
                                <AuctionCountdown
                                  endTime={auction.paymentDeadline}
                                  variant="compact"
                                  endedLabel="Deadline Expired"
                                />
                              </span>
                            )}
                            {auction.paymentStatus === 'expired' && (
                              <span className="text-[#E07A7A]">
                                Payment window expired — contact concierge.
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap gap-2">
                          {order && (
                            <button
                              type="button"
                              onClick={() => onOpenReceipt(order)}
                              className="inline-flex h-10 items-center gap-1.5 border border-[#C7A683]/60 px-4 text-xs text-[#F5F2EC] hover:border-[#C7A683]"
                            >
                              <FileText className="h-3.5 w-3.5 text-[#C7A683]" />
                              <span>Order receipt</span>
                            </button>
                          )}
                          {canPay && (
                            <button
                              type="button"
                              onClick={() => setPayingAuctionId(isPayingThis ? null : auction.id)}
                              className="inline-flex h-10 items-center gap-1.5 bg-[#F5F2EC] px-4 text-xs font-medium text-[#0C0C0B] hover:bg-[#DDD7CC]"
                            >
                              <CreditCard className="h-3.5 w-3.5" />
                              <span>{isPayingThis ? 'Close' : 'Complete Payment'}</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {order && (
                        <div className="mt-4 border-t border-[#262421] pt-3 text-xs text-[#A49E95]">
                          Delivering to: {order.shippingAddress.recipientName}, {order.shippingAddress.line1},{' '}
                          {order.shippingAddress.city}, {order.shippingAddress.state} {order.shippingAddress.postalCode},{' '}
                          {order.shippingAddress.country}
                          {order.trackingNumber && (
                            <span className="ml-3 font-mono text-[#C7A683]">
                              Tracking: {order.trackingNumber}
                            </span>
                          )}
                        </div>
                      )}

                      {isPayingThis && canPay && (
                        <form
                          onSubmit={(e) => void handlePayAuction(e, auction.id)}
                          className="mt-5 space-y-4 border-t border-[#262421] bg-[#0C0C0B] p-5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#F5F2EC]">
                              Auction Settlement Checkout (Sandbox)
                            </h4>
                            <span className="font-mono text-xs text-[#C7A683]">
                              Subtotal: {money(winningCents)} + {winningCents >= 35000 ? 'Free shipping' : money(1800)} + 8% tax
                            </span>
                          </div>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <input required value={shipName} onChange={(e) => setShipName(e.target.value)} placeholder="Recipient full name" className={inputClass} />
                            <input required value={shipPhone} onChange={(e) => setShipPhone(e.target.value)} placeholder="Phone number" className={inputClass} />
                            <input required value={shipLine1} onChange={(e) => setShipLine1(e.target.value)} placeholder="Street address" className={`${inputClass} sm:col-span-2`} />
                            <input required value={shipCity} onChange={(e) => setShipCity(e.target.value)} placeholder="City" className={inputClass} />
                            <input required value={shipState} onChange={(e) => setShipState(e.target.value)} placeholder="State / Region" className={inputClass} />
                            <input required value={shipZip} onChange={(e) => setShipZip(e.target.value)} placeholder="Postal code" className={inputClass} />
                            <input required value={shipCountry} onChange={(e) => setShipCountry(e.target.value)} placeholder="Country" className={inputClass} />
                          </div>

                          <div className="flex flex-wrap items-center gap-4 border-t border-[#262421] pt-3 text-xs text-[#F5F2EC]">
                            <label className="inline-flex cursor-pointer items-center gap-2">
                              <input
                                type="radio"
                                name={`pay-${auction.id}`}
                                checked={payMethod === 'card_sandbox'}
                                onChange={() => setPayMethod('card_sandbox')}
                                className="accent-[#C7A683]"
                              />
                              <span>Card Gateway (Sandbox)</span>
                            </label>
                            <label className="inline-flex cursor-pointer items-center gap-2">
                              <input
                                type="radio"
                                name={`pay-${auction.id}`}
                                checked={payMethod === 'upi_sandbox'}
                                onChange={() => setPayMethod('upi_sandbox')}
                                className="accent-[#C7A683]"
                              />
                              <span>UPI Gateway (Sandbox)</span>
                            </label>
                            <label className="ml-auto inline-flex cursor-pointer items-center gap-2 text-[11px] text-[#A49E95]">
                              <input
                                type="checkbox"
                                checked={simulateFailure}
                                onChange={(e) => setSimulateFailure(e.target.checked)}
                                className="accent-[#E07A7A]"
                              />
                              <span>Simulate declined payment</span>
                            </label>
                          </div>

                          <p className="text-[11px] text-[#A49E95]">
                            No card numbers or sensitive payment credentials are collected or stored.
                          </p>

                          <button
                            type="submit"
                            disabled={paySubmitting}
                            className="h-11 bg-[#F5F2EC] px-6 text-xs font-medium uppercase tracking-[0.08em] text-[#0C0C0B] hover:bg-[#DDD7CC] disabled:opacity-50"
                          >
                            {paySubmitting ? 'Processing...' : 'Authorize & Confirm Order'}
                          </button>
                        </form>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* SELL THROUGH AUCTION */}
          {subTab === 'sell' && (
            <form
              onSubmit={handleCreateListing}
              className="space-y-5 border border-[#262421] bg-[#141413] p-6"
            >
              <div className="border-b border-[#262421] pb-4">
                <h2 className="font-display text-2xl font-normal text-[#F5F2EC]">
                  Sell Through Auction
                </h2>
                <p className="mt-1 text-xs text-[#A49E95]">
                  Submit your garment for curation. Once approved by our admin team, it goes live immediately for the selected duration.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="sell-title" className="mb-1 block text-[11px] text-[#A49E95]">
                    Product name *
                  </label>
                  <input
                    id="sell-title"
                    required
                    minLength={4}
                    value={sTitle}
                    onChange={(e) => setSTitle(e.target.value)}
                    placeholder="e.g. Double-Breasted Cashmere Coat"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="sell-brand" className="mb-1 block text-[11px] text-[#A49E95]">
                    Brand *
                  </label>
                  <input
                    id="sell-brand"
                    required
                    minLength={2}
                    value={sBrand}
                    onChange={(e) => setSBrand(e.target.value)}
                    placeholder="e.g. VASTRA Atelier"
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <label htmlFor="sell-category" className="mb-1 block text-[11px] text-[#A49E95]">
                    Category *
                  </label>
                  <select
                    id="sell-category"
                    value={sCategory}
                    onChange={(e) => setSCategory(e.target.value)}
                    className={inputClass}
                  >
                    {AUCTION_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="sell-size" className="mb-1 block text-[11px] text-[#A49E95]">
                    Size *
                  </label>
                  <input
                    id="sell-size"
                    required
                    value={sSize}
                    onChange={(e) => setSSize(e.target.value)}
                    placeholder="M / EU 42"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="sell-condition" className="mb-1 block text-[11px] text-[#A49E95]">
                    Condition *
                  </label>
                  <select
                    id="sell-condition"
                    value={sCondition}
                    onChange={(e) => setSCondition(e.target.value as AuctionCondition)}
                    className={inputClass}
                  >
                    {AUCTION_CONDITIONS.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="sell-duration" className="mb-1 block text-[11px] text-[#A49E95]">
                    Duration *
                  </label>
                  <select
                    id="sell-duration"
                    value={sDurationHours}
                    onChange={(e) => setSDurationHours(Number(e.target.value))}
                    className={inputClass}
                  >
                    {AUCTION_DURATIONS_HOURS.map((d) => (
                      <option key={d.hours} value={d.hours}>{d.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <label htmlFor="sell-start" className="mb-1 block text-[11px] text-[#A49E95]">
                    Starting bid (USD) *
                  </label>
                  <input
                    id="sell-start"
                    type="number"
                    min="5"
                    step="1"
                    required
                    value={sStartDollars}
                    onChange={(e) => setSStartDollars(e.target.value)}
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label htmlFor="sell-increment" className="mb-1 block text-[11px] text-[#A49E95]">
                    Min increment ($) *
                  </label>
                  <input
                    id="sell-increment"
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={sIncrementDollars}
                    onChange={(e) => setSIncrementDollars(e.target.value)}
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label htmlFor="sell-reserve" className="mb-1 block text-[11px] text-[#A49E95]">
                    Reserve price (opt.)
                  </label>
                  <input
                    id="sell-reserve"
                    type="number"
                    min="5"
                    step="1"
                    value={sReserveDollars}
                    onChange={(e) => setSReserveDollars(e.target.value)}
                    placeholder="Hidden min"
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label htmlFor="sell-retail" className="mb-1 block text-[11px] text-[#A49E95]">
                    Retail price (opt.)
                  </label>
                  <input
                    id="sell-retail"
                    type="number"
                    min="0"
                    step="1"
                    value={sRetailDollars}
                    onChange={(e) => setSRetailDollars(e.target.value)}
                    placeholder="Original MSRP"
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <input
                  value={sFabric}
                  onChange={(e) => setSFabric(e.target.value)}
                  placeholder="Fabric (optional)"
                  className={inputClass}
                />
                <input
                  value={sColor}
                  onChange={(e) => setSColor(e.target.value)}
                  placeholder="Color (optional)"
                  className={inputClass}
                />
                <input
                  value={sOrigin}
                  onChange={(e) => setSOrigin(e.target.value)}
                  placeholder="Origin (optional)"
                  className={inputClass}
                />
              </div>

              {/* Multi-image picker */}
              <div className="border border-[#262421] bg-[#0C0C0B] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                  <span className="text-[11px] font-medium text-[#F5F2EC]">
                    Product images ({sImages.length}/5) *
                  </span>
                  <div className="flex gap-1.5">
                    {[
                      { id: 'studio', label: 'Studio', Icon: ImagePlus },
                      { id: 'upload', label: 'Upload', Icon: Upload },
                      { id: 'url', label: 'URL', Icon: Link2 },
                    ].map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setSImgMode(id as typeof sImgMode)}
                        className={`inline-flex items-center gap-1 border px-2 py-1 text-[10px] ${
                          sImgMode === id
                            ? 'border-[#C7A683] text-[#C7A683]'
                            : 'border-[#262421] text-[#A49E95]'
                        }`}
                      >
                        <Icon className="h-3 w-3" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {sImgMode === 'studio' && (
                  <div className="flex gap-2">
                    <select
                      aria-label="Choose studio image"
                      onChange={(e) => {
                        if (sImages.length >= 5) return;
                        setSImages((prev) => Array.from(new Set([...prev, e.target.value])));
                      }}
                      className={inputClass}
                    >
                      {STUDIO_IMAGE_PRESETS.map((p) => (
                        <option key={p.value} value={p.value}>{p.label}</option>
                      ))}
                    </select>
                  </div>
                )}

                {sImgMode === 'upload' && (
                  <label className="flex h-10 cursor-pointer items-center justify-center gap-2 border border-dashed border-[#262421] bg-[#141413] text-xs text-[#F5F2EC] hover:border-[#C7A683]">
                    <Upload className="h-3.5 w-3.5 text-[#C7A683]" />
                    <span>Upload JPEG, PNG, or WebP</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => void handleFileUpload(e)}
                      className="sr-only"
                    />
                  </label>
                )}

                {sImgMode === 'url' && (
                  <div className="flex gap-2">
                    <input
                      value={sImgUrl}
                      onChange={(e) => setSImgUrl(e.target.value)}
                      placeholder="https://... or /images/..."
                      className={inputClass}
                    />
                    <button
                      type="button"
                      onClick={handleAddImageUrl}
                      className="h-10 shrink-0 border border-[#C7A683] px-4 text-xs text-[#C7A683]"
                    >
                      Add
                    </button>
                  </div>
                )}

                {sImages.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {sImages.map((src, idx) => (
                      <div key={`${src}-${idx}`} className="relative h-20 w-16 overflow-hidden border border-[#262421]">
                        <ProductImage src={src} alt={`Listing image ${idx + 1}`} />
                        <button
                          type="button"
                          aria-label="Remove image"
                          onClick={() => setSImages((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center bg-[#0C0C0B]/85 text-[#E07A7A]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="sell-desc" className="mb-1 block text-[11px] text-[#A49E95]">
                  Description &amp; provenance (min 15 characters) *
                </label>
                <textarea
                  id="sell-desc"
                  required
                  minLength={15}
                  rows={4}
                  value={sDesc}
                  onChange={(e) => setSDesc(e.target.value)}
                  placeholder="Describe condition, wear history, measurements, and fabric details..."
                  className="w-full border border-[#262421] bg-[#0C0C0B] p-3 text-xs text-[#F5F2EC] placeholder:text-[#8C857A] focus:border-[#C7A683] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={sSubmitting || Boolean(user.suspended)}
                className="h-11 bg-[#F5F2EC] px-8 text-xs font-medium uppercase tracking-[0.08em] text-[#0C0C0B] hover:bg-[#DDD7CC] disabled:opacity-50"
              >
                {sSubmitting ? 'Submitting...' : 'Submit for admin approval'}
              </button>
            </form>
          )}

          {/* NOTIFICATIONS */}
          {subTab === 'notifications' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-[#A49E95]">
                  {unreadCount} unread notification{unreadCount === 1 ? '' : 's'}
                </p>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleMarkAllRead()}
                    className="inline-flex items-center gap-1.5 text-xs text-[#C7A683] hover:text-[#F5F2EC]"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    <span>Mark all read</span>
                  </button>
                )}
              </div>

              {notifications.length === 0 ? (
                <div className="border border-[#262421] bg-[#141413] p-8 text-center text-xs text-[#A49E95]">
                  No auction alerts yet. Bid updates, outbid notices, wins, and approvals will appear here.
                </div>
              ) : (
                <div className="divide-y divide-[#262421] border border-[#262421] bg-[#141413]">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center ${
                        n.read ? 'opacity-75' : 'bg-[#1C1B19]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          {!n.read && <span className="h-1.5 w-1.5 shrink-0 bg-[#C7A683]" />}
                          <p className="text-xs font-medium text-[#F5F2EC]">{n.title}</p>
                          <span className="text-[10px] text-[#A49E95]">
                            {new Date(n.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[#A49E95]">{n.message}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {n.auctionId && (
                          <button
                            type="button"
                            onClick={() => onOpenAuction(n.auctionId!)}
                            className="border border-[#262421] px-3 py-1 text-[11px] text-[#F5F2EC] hover:border-[#C7A683]"
                          >
                            View lot
                          </button>
                        )}
                        {!n.read && (
                          <button
                            type="button"
                            onClick={() => void handleMarkRead(n.id)}
                            className="px-2 py-1 text-[11px] text-[#C7A683] hover:text-[#F5F2EC]"
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
