import { Download, FileText, LogOut, Trash2 } from 'lucide-react';
import { Suspense, useState, type FormEvent } from 'react';
import { MobileOtpSignIn } from '../components/MobileOtpSignIn';
import { OrderActionPanel } from '../components/OrderActionPanel';
import { OrderReceiptModal } from '../components/OrderReceiptModal';
import { api, setAuthToken } from '../lib/api';
import { formatGoogleAuthError } from '../lib/authHelpers';
import { isInsideIframe, signInWithGoogleForIdToken } from '../lib/firebase';
import { lazyWithRetry } from '../lib/lazyWithRetry';
import { useLocale } from '../lib/locale-context';
import { downloadOrderReceiptWithSaveDialog } from '../lib/receipt';
import type { Order, UserProfile } from '../types';

import { useEffect } from 'react';
import { AuctionAccountPanel, type AuctionSubTab } from '../components/AuctionAccountPanel';
import { CommunityAccountPanel } from '../components/CommunityAccountPanel';

const WardrobePanel = lazyWithRetry(() =>
  import('../components/WardrobePanel').then((m) => ({ default: m.WardrobePanel })),
);

interface AccountViewProps {
  user: UserProfile | null;
  orders: Order[];
  initialTab?: 'orders' | 'auctions' | 'battle' | 'swap' | 'notifications' | 'wardrobe' | 'profile' | 'addresses';
  initialAuctionSubTab?: AuctionSubTab;
  onAuthenticated: (user: UserProfile, token: string) => void;
  onUserUpdated: (user: UserProfile) => void;
  onOrderUpdated?: (order: Order) => void;
  onOrderCreated?: (order: Order) => void;
  onLogout: () => void;
  onOpenWishlist: () => void;
  onOpenWardrobe?: () => void;
  onOpenAuction?: (auctionId: string) => void;
  onOpenBattle?: (battleId: string) => void;
  onOpenSwap?: (listingId: string) => void;
  onGoToBattleHome?: () => void;
  onGoToSwapHome?: () => void;
}

export function AccountView({
  user,
  orders,
  initialTab = 'orders',
  initialAuctionSubTab = 'bids',
  onAuthenticated,
  onUserUpdated,
  onOrderUpdated,
  onOrderCreated,
  onLogout,
  onOpenWishlist,
  onOpenWardrobe,
  onOpenAuction,
  onOpenBattle,
  onOpenSwap,
  onGoToBattleHome,
  onGoToSwapHome,
}: AccountViewProps) {
  const { currency, money } = useLocale();
  const [authMode, setAuthMode] = useState<'login' | 'phone' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [authError, setAuthError] = useState('');
  const [googleError, setGoogleError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [tab, setTab] = useState<'orders' | 'auctions' | 'battle' | 'swap' | 'notifications' | 'wardrobe' | 'profile' | 'addresses'>(initialTab);
  const [auctionUnreadCount, setAuctionUnreadCount] = useState(0);
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!user) {
      setAuctionUnreadCount(0);
      return;
    }
    let active = true;
    void api
      .getNotifications()
      .then((res) => {
        if (active) setAuctionUnreadCount(res.unreadCount);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [user]);
  const [profName, setProfName] = useState(user?.fullName || '');
  const [profPhone, setProfPhone] = useState(user?.phone || '');
  const [notifOrders, setNotifOrders] = useState(user?.notificationOrders ?? true);
  const [notifPromos, setNotifPromos] = useState(user?.notificationPromos ?? false);
  const [feedback, setFeedback] = useState('');

  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrName, setAddrName] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addrLine1, setAddrLine1] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrState, setAddrState] = useState('');
  const [addrZip, setAddrZip] = useState('');
  const [addrCountry, setAddrCountry] = useState('United States');

  const inputClass =
    'mt-1.5 h-11 w-full border border-[#262421] bg-[#141413] px-3 text-sm text-[#F5F2EC] placeholder:text-[#8C857A] focus:border-[#C7A683] focus:outline-none';
  const compactInputClass =
    'h-10 border border-[#262421] bg-[#0C0C0B] px-3 text-xs text-[#F5F2EC] placeholder:text-[#8C857A] focus:border-[#C7A683] focus:outline-none';

  if (!user) {
    const handleAuth = async (e: FormEvent) => {
      e.preventDefault();
      setAuthError('');
      setSubmitting(true);
      try {
        if (authMode === 'register') {
          const res = await api.register({ email, password, fullName, phone });
          setAuthToken(res.token);
          onAuthenticated(res.user, res.token);
          setProfName(res.user.fullName);
          setProfPhone(res.user.phone);
        } else {
          const res = await api.login({ email, password });
          setAuthToken(res.token);
          onAuthenticated(res.user, res.token);
          setProfName(res.user.fullName);
          setProfPhone(res.user.phone);
        }
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
      } finally {
        setSubmitting(false);
      }
    };

    const handleGoogleSignIn = async () => {
      setAuthError('');
      setGoogleError('');
      setSubmitting(true);
      let redirecting = false;
      try {
        const idToken = await signInWithGoogleForIdToken();
        if (!idToken) {
          redirecting = true;
          return;
        }
        const res = await api.loginWithFirebaseIdToken(idToken);
        setAuthToken(res.token);
        onAuthenticated(res.user, res.token);
        setProfName(res.user.fullName);
        setProfPhone(res.user.phone);
      } catch (err) {
        setGoogleError(formatGoogleAuthError(err, isInsideIframe()));
      } finally {
        if (!redirecting) setSubmitting(false);
      }
    };

    return (
      <div className="mx-auto max-w-md px-4 py-16 sm:py-24">
        <p className="text-xs text-[#C7A683]">VASTRA Client Account</p>
        <h1 className="font-display mt-1 text-4xl font-normal text-[#F5F2EC]">
          {authMode === 'register'
            ? 'Create account'
            : authMode === 'phone'
              ? 'Mobile sign in'
              : 'Sign in'}
        </h1>
        <p className="mt-2 text-sm text-[#A49E95]">
          Sign in with email, mobile OTP, or Google to access order history, saved addresses, and your synced wishlist.
        </p>

        <div className="mt-6 flex border-b border-[#262421]">
          <button
            type="button"
            onClick={() => {
              setAuthMode('login');
              setAuthError('');
            }}
            className={`pb-3 pr-5 text-xs font-medium tracking-[0.06em] ${
              authMode === 'login' ? 'border-b border-[#C7A683] text-[#F5F2EC]' : 'text-[#A49E95]'
            }`}
          >
            Email
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('phone');
              setAuthError('');
            }}
            className={`px-5 pb-3 text-xs font-medium tracking-[0.06em] ${
              authMode === 'phone' ? 'border-b border-[#C7A683] text-[#F5F2EC]' : 'text-[#A49E95]'
            }`}
          >
            Mobile OTP
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('register');
              setAuthError('');
            }}
            className={`px-5 pb-3 text-xs font-medium tracking-[0.06em] ${
              authMode === 'register' ? 'border-b border-[#C7A683] text-[#F5F2EC]' : 'text-[#A49E95]'
            }`}
          >
            Register
          </button>
        </div>

        {authMode === 'phone' ? (
          <MobileOtpSignIn
            onAuthenticated={(signedInUser, token) => {
              onAuthenticated(signedInUser, token);
              setProfName(signedInUser.fullName);
              setProfPhone(signedInUser.phone);
            }}
          />
        ) : (
          <form onSubmit={handleAuth} className="mt-6 space-y-4">
            {authMode === 'register' && (
              <>
                <div>
                  <label htmlFor="acc-name" className="block text-xs text-[#A49E95]">Full name</label>
                  <input id="acc-name" required value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputClass} />
                </div>
                <div>
                  <label htmlFor="acc-phone" className="block text-xs text-[#A49E95]">Phone (optional)</label>
                  <input id="acc-phone" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputClass} />
                </div>
              </>
            )}
            <div>
              <label htmlFor="acc-email" className="block text-xs text-[#A49E95]">Email address</label>
              <input id="acc-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label htmlFor="acc-password" className="block text-xs text-[#A49E95]">
                Password {authMode === 'register' && '(minimum 8 characters)'}
              </label>
              <input
                id="acc-password"
                type="password"
                required
                minLength={authMode === 'register' ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputClass}
              />
            </div>

            {authError && <p role="alert" className="text-xs text-[#E07A7A]">{authError}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="h-12 w-full bg-[#F5F2EC] text-xs font-medium tracking-[0.08em] text-[#0C0C0B] transition-colors hover:bg-[#DDD7CC] disabled:opacity-50"
            >
              {submitting ? 'Please wait...' : authMode === 'login' ? 'Sign in' : 'Create account'}
            </button>
          </form>
        )}

        <div className="my-6 flex items-center gap-3 text-xs text-[#A49E95]">
          <span className="h-px flex-1 bg-[#262421]" />
          <span>or</span>
          <span className="h-px flex-1 bg-[#262421]" />
        </div>

        {googleError && (
          <p role="alert" className="mb-3 text-xs leading-relaxed text-[#E07A7A]">
            {googleError}
          </p>
        )}

        <button
          type="button"
          disabled={submitting}
          onClick={() => void handleGoogleSignIn()}
          className="flex h-12 w-full items-center justify-center gap-2 border border-[#F5F2EC]/70 bg-[#141413] text-xs font-medium tracking-[0.06em] text-[#F5F2EC] transition-colors hover:border-[#C7A683] hover:bg-[#1C1B19] disabled:opacity-50"
        >
          <span>{submitting ? 'Connecting to Google...' : 'Continue with Google'}</span>
        </button>

        {onOpenWardrobe && (
          <div className="mt-6 border-t border-[#262421] pt-5 text-center">
            <button
              type="button"
              onClick={onOpenWardrobe}
              className="text-xs text-[#C7A683] underline underline-offset-4 hover:text-[#F5F2EC]"
            >
              Open Wardrobe Auto-Tagging with guest consent
            </button>
          </div>
        )}
      </div>
    );
  }

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback('');
    try {
      const { user: updated } = await api.updateProfile({
        fullName: profName,
        phone: profPhone,
        notificationOrders: notifOrders,
        notificationPromos: notifPromos,
      });
      onUserUpdated(updated);
      setFeedback('Profile preferences saved.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to save profile.');
    }
  };

  const handleAddAddress = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback('');
    try {
      const { user: updated } = await api.saveAddress({
        label: addrLabel,
        recipientName: addrName,
        phone: addrPhone,
        line1: addrLine1,
        city: addrCity,
        state: addrState,
        postalCode: addrZip,
        country: addrCountry,
      });
      onUserUpdated(updated);
      setAddrName('');
      setAddrPhone('');
      setAddrLine1('');
      setAddrCity('');
      setAddrState('');
      setAddrZip('');
      setFeedback('Address added.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to save address.');
    }
  };

  const handleDeleteAddress = async (id: string) => {
    try {
      const { user: updated } = await api.deleteAddress(id);
      onUserUpdated(updated);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to remove address.');
    }
  };

  const handleDeleteAccount = async () => {
    try {
      await api.deleteAccount();
      onLogout();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to delete account.');
    }
  };

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-8 lg:py-16">
      <div className="flex flex-col justify-between gap-4 border-b border-[#262421] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs text-[#A49E95]">Signed in as {user.email || user.phone}</p>
          <h1 className="font-display mt-1 text-4xl font-normal text-[#F5F2EC]">{user.fullName}</h1>
        </div>
        <div className="flex items-center gap-4">
          <button type="button" onClick={onOpenWishlist} className="text-xs text-[#C7A683] underline underline-offset-4">
            View wishlist ({user.wishlist.length})
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex h-10 items-center gap-2 border border-[#262421] px-4 text-xs text-[#F5F2EC] hover:border-[#C7A683]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-6 border-b border-[#262421]">
        {[
          { id: 'orders', label: `Orders (${orders.length})` },
          { id: 'auctions', label: 'Auctions' },
          { id: 'battle', label: 'Fashion Battle' },
          { id: 'swap', label: 'Fashion Swap' },
          { id: 'notifications', label: `Alerts${auctionUnreadCount > 0 ? ` (${auctionUnreadCount})` : ''}` },
          { id: 'wardrobe', label: 'My wardrobe' },
          { id: 'profile', label: 'Profile & preferences' },
          { id: 'addresses', label: `Addresses (${user.addresses.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id as typeof tab);
              setFeedback('');
            }}
            className={`pb-3 text-xs font-medium tracking-[0.04em] ${
              tab === t.id ? 'border-b border-[#C7A683] text-[#F5F2EC]' : 'text-[#A49E95]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {feedback && <p className="mt-5 text-xs text-[#C7A683]">{feedback}</p>}

      {tab === 'orders' && (
        <div className="mt-8 space-y-6">
          {orders.length === 0 ? (
            <p className="text-sm text-[#A49E95]">No orders placed under this account yet.</p>
          ) : (
            orders.map((order) => (
              <div key={order.id} className="border border-[#262421] bg-[#141413] p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#A49E95]">
                  <span>
                    <strong className="font-mono text-[#C7A683]">{order.orderNumber}</strong> ·{' '}
                    {order.createdAt.slice(0, 10)} · {order.orderStatus.replace(/_/g, ' ')}
                  </span>
                  <span className="font-medium tabular-nums text-[#F5F2EC]">{money(order.totalCents)}</span>
                </div>
                <ul className="mt-4 space-y-1 text-sm text-[#F5F2EC]">
                  {order.items.map((item) => (
                    <li key={`${item.productId}-${item.variantId}`}>
                      {item.productName} ({item.colorName} / {item.size}) × {item.quantity}
                    </li>
                  ))}
                </ul>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setReceiptOrder(order)}
                    className="inline-flex h-8 items-center gap-1.5 border border-[#262421] px-3 text-[11px] text-[#F5F2EC] transition-colors hover:border-[#C7A683]"
                  >
                    <FileText className="h-3 w-3 text-[#C7A683]" />
                    <span>View receipt</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void downloadOrderReceiptWithSaveDialog(order, currency)
                        .then((r) => {
                          if (r.status === 'saved_with_picker') {
                            setFeedback(`Saved ${r.fileName} to your chosen folder.`);
                          } else if (r.status === 'downloaded') {
                            setFeedback(`Downloaded ${r.fileName}.`);
                          }
                        })
                        .catch(() => setFeedback('Could not download receipt right now.'));
                    }}
                    className="inline-flex h-8 items-center gap-1.5 border border-[#C7A683]/60 px-3 text-[11px] text-[#F5F2EC] transition-colors hover:border-[#C7A683] hover:bg-[#1C1B19]"
                  >
                    <Download className="h-3 w-3 text-[#C7A683]" />
                    <span>Download PDF</span>
                  </button>
                </div>
                <OrderActionPanel
                  order={order}
                  compact
                  onUpdated={(updated) => onOrderUpdated?.(updated)}
                />
              </div>
            ))
          )}
        </div>
      )}

      {(tab === 'auctions' || tab === 'notifications') && (
        <div className="mt-8">
          <AuctionAccountPanel
            user={user}
            initialSubTab={tab === 'notifications' ? 'notifications' : initialAuctionSubTab}
            onOpenAuction={(id) => onOpenAuction?.(id)}
            onOpenReceipt={(order) => setReceiptOrder(order)}
            onOrderPaid={(order) => onOrderCreated?.(order)}
            onUnreadCountChange={setAuctionUnreadCount}
          />
        </div>
      )}

      {tab === 'wardrobe' && (
        <div className="mt-8">
          <Suspense
            fallback={
              <div className="py-12 text-center text-xs tracking-[0.08em] text-[#A49E95]">
                Loading wardrobe...
              </div>
            }
          >
            <WardrobePanel userId={user.id} />
          </Suspense>
        </div>
      )}

      {tab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="mt-8 max-w-lg space-y-5">
          <div>
            <label htmlFor="prof-name" className="block text-xs text-[#A49E95]">Full name</label>
            <input id="prof-name" required value={profName} onChange={(e) => setProfName(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label htmlFor="prof-phone" className="block text-xs text-[#A49E95]">Phone</label>
            <input id="prof-phone" value={profPhone} onChange={(e) => setProfPhone(e.target.value)} className={inputClass} />
          </div>
          <div className="space-y-2.5 border-t border-[#262421] pt-4 text-sm text-[#F5F2EC]">
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={notifOrders}
                onChange={(e) => setNotifOrders(e.target.checked)}
                className="accent-[#C7A683]"
              />
              <span>Receive order and shipping updates</span>
            </label>
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={notifPromos}
                onChange={(e) => setNotifPromos(e.target.checked)}
                className="accent-[#C7A683]"
              />
              <span>Receive seasonal collection dispatches</span>
            </label>
          </div>
          <div className="flex items-center justify-between pt-4">
            <button type="submit" className="h-11 bg-[#F5F2EC] px-6 text-xs font-medium text-[#0C0C0B]">
              Save changes
            </button>
            <button type="button" onClick={handleDeleteAccount} className="text-xs text-[#E07A7A] underline">
              Delete account
            </button>
          </div>
        </form>
      )}

      {tab === 'addresses' && (
        <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-6">
            {user.addresses.length === 0 ? (
              <p className="text-sm text-[#A49E95]">No saved addresses yet.</p>
            ) : (
              user.addresses.map((addr) => (
                <div key={addr.id} className="flex items-start justify-between border border-[#262421] bg-[#141413] p-4 text-sm">
                  <div>
                    <p className="font-medium text-[#F5F2EC]">
                      {addr.label} · {addr.recipientName}
                    </p>
                    <p className="mt-1 text-xs text-[#A49E95]">
                      {addr.line1}, {addr.city}, {addr.state} {addr.postalCode}, {addr.country}
                    </p>
                    <p className="mt-0.5 text-xs text-[#A49E95]">{addr.phone}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteAddress(addr.id)}
                    aria-label={`Remove address ${addr.label}`}
                    className="p-2 text-[#A49E95] hover:text-[#F5F2EC]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleAddAddress} className="space-y-3 border border-[#262421] bg-[#141413] p-6 lg:col-span-6">
            <h2 className="text-xs font-semibold tracking-[0.06em] text-[#F5F2EC]">Add shipping address</h2>
            <div className="grid grid-cols-2 gap-3">
              <input required value={addrLabel} onChange={(e) => setAddrLabel(e.target.value)} placeholder="Label (Home / Studio)" className={compactInputClass} />
              <input required value={addrName} onChange={(e) => setAddrName(e.target.value)} placeholder="Recipient name" className={compactInputClass} />
              <input required value={addrPhone} onChange={(e) => setAddrPhone(e.target.value)} placeholder="Phone" className={compactInputClass} />
              <input required value={addrCountry} onChange={(e) => setAddrCountry(e.target.value)} placeholder="Country" className={compactInputClass} />
            </div>
            <input required value={addrLine1} onChange={(e) => setAddrLine1(e.target.value)} placeholder="Street address" className={`${compactInputClass} w-full`} />
            <div className="grid grid-cols-3 gap-3">
              <input required value={addrCity} onChange={(e) => setAddrCity(e.target.value)} placeholder="City" className={compactInputClass} />
              <input required value={addrState} onChange={(e) => setAddrState(e.target.value)} placeholder="State" className={compactInputClass} />
              <input required value={addrZip} onChange={(e) => setAddrZip(e.target.value)} placeholder="Postal code" className={compactInputClass} />
            </div>
            <button type="submit" className="h-10 bg-[#F5F2EC] px-6 text-xs font-medium text-[#0C0C0B]">
              Save address
            </button>
          </form>
        </div>
      )}

      {(tab === 'battle' || tab === 'swap') && (
        <div className="mt-8">
          <CommunityAccountPanel
            mode={tab}
            currentUserId={user.id}
            onOpenBattle={(id) => onOpenBattle?.(id)}
            onOpenSwap={(id) => onOpenSwap?.(id)}
            onGoToBattleHome={() => onGoToBattleHome?.()}
            onGoToSwapHome={() => onGoToSwapHome?.()}
          />
        </div>
      )}

      {receiptOrder && (
        <OrderReceiptModal
          order={receiptOrder}
          open={Boolean(receiptOrder)}
          onClose={() => setReceiptOrder(null)}
        />
      )}
    </div>
  );
}

