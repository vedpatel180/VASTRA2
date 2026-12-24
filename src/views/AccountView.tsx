import { LogOut, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { api, setAuthToken } from '../lib/api';
import { formatMoney } from '../lib/commerce';
import { signInWithGoogleForIdToken } from '../lib/firebase';
import type { Order, UserProfile } from '../types';

interface AccountViewProps {
  user: UserProfile | null;
  orders: Order[];
  onAuthenticated: (user: UserProfile, token: string) => void;
  onUserUpdated: (user: UserProfile) => void;
  onLogout: () => void;
  onOpenWishlist: () => void;
}

export function AccountView({
  user,
  orders,
  onAuthenticated,
  onUserUpdated,
  onLogout,
  onOpenWishlist,
}: AccountViewProps) {
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [authError, setAuthError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [tab, setTab] = useState<'orders' | 'profile' | 'addresses'>('orders');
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
      setSubmitting(true);
      try {
        const idToken = await signInWithGoogleForIdToken();
        const res = await api.loginWithFirebaseIdToken(idToken);
        setAuthToken(res.token);
        onAuthenticated(res.user, res.token);
        setProfName(res.user.fullName);
        setProfPhone(res.user.phone);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
        if (msg.includes('unauthorized-domain')) {
          setAuthError('Add this domain in Firebase Console → Authentication → Settings → Authorized domains.');
        } else if (msg.includes('operation-not-allowed')) {
          setAuthError('Enable Google Sign-In in Firebase Console → Authentication → Sign-in method.');
        } else {
          setAuthError(msg);
        }
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div className="mx-auto max-w-md px-4 py-16 sm:py-24">
        <p className="text-xs text-[#5C5954]">VASTRA Client Account</p>
        <h1 className="font-display mt-1 text-4xl font-normal text-[#191817]">
          {authMode === 'login' ? 'Sign in' : 'Create account'}
        </h1>
        <p className="mt-2 text-sm text-[#5C5954]">
          Access order history, saved addresses, and synced wishlist. Passwords are secured with salted scrypt hashing.
        </p>

        <div className="mt-6 flex border-b border-[#DEDAD1]">
          <button
            type="button"
            onClick={() => {
              setAuthMode('login');
              setAuthError('');
            }}
            className={`pb-3 pr-6 text-xs font-medium tracking-[0.06em] ${
              authMode === 'login' ? 'border-b border-[#191817] text-[#191817]' : 'text-[#5C5954]'
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('register');
              setAuthError('');
            }}
            className={`pb-3 px-6 text-xs font-medium tracking-[0.06em] ${
              authMode === 'register' ? 'border-b border-[#191817] text-[#191817]' : 'text-[#5C5954]'
            }`}
          >
            Register
          </button>
        </div>

        <form onSubmit={handleAuth} className="mt-6 space-y-4">
          {authMode === 'register' && (
            <>
              <div>
                <label htmlFor="acc-name" className="block text-xs text-[#5C5954]">Full name</label>
                <input
                  id="acc-name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1.5 h-11 w-full border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="acc-phone" className="block text-xs text-[#5C5954]">Phone (optional)</label>
                <input
                  id="acc-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1.5 h-11 w-full border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-sm"
                />
              </div>
            </>
          )}
          <div>
            <label htmlFor="acc-email" className="block text-xs text-[#5C5954]">Email address</label>
            <input
              id="acc-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 h-11 w-full border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="acc-password" className="block text-xs text-[#5C5954]">
              Password {authMode === 'register' && '(minimum 8 characters)'}
            </label>
            <input
              id="acc-password"
              type="password"
              required
              minLength={authMode === 'register' ? 8 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 h-11 w-full border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-sm"
            />
          </div>

          {authError && <p role="alert" className="text-xs text-[#8B2E2E]">{authError}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="h-12 w-full bg-[#191817] text-xs font-medium tracking-[0.08em] text-[#F8F7F4] hover:bg-[#2E2D2A] disabled:opacity-50"
          >
            {submitting ? 'Please wait...' : authMode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <div className="my-6 flex items-center gap-3 text-xs text-[#5C5954]">
          <span className="h-px flex-1 bg-[#DEDAD1]" />
          <span>or</span>
          <span className="h-px flex-1 bg-[#DEDAD1]" />
        </div>

        <button
          type="button"
          disabled={submitting}
          onClick={() => void handleGoogleSignIn()}
          className="flex h-12 w-full items-center justify-center gap-2 border border-[#191817] bg-[#F8F7F4] text-xs font-medium tracking-[0.06em] text-[#191817] transition-colors hover:bg-[#F0EEE9] disabled:opacity-50"
        >
          <span>Continue with Google</span>
        </button>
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
      <div className="flex flex-col justify-between gap-4 border-b border-[#DEDAD1] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs text-[#5C5954]">Signed in as {user.email}</p>
          <h1 className="font-display mt-1 text-4xl font-normal text-[#191817]">{user.fullName}</h1>
        </div>
        <div className="flex items-center gap-4">
          <button type="button" onClick={onOpenWishlist} className="text-xs text-[#191817] underline underline-offset-4">
            View wishlist ({user.wishlist.length})
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex h-10 items-center gap-2 border border-[#DEDAD1] px-4 text-xs text-[#191817] hover:border-[#191817]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </div>

      <div className="mt-6 flex gap-6 border-b border-[#DEDAD1]">
        {[
          { id: 'orders', label: `Orders (${orders.length})` },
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
              tab === t.id ? 'border-b border-[#191817] text-[#191817]' : 'text-[#5C5954]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {feedback && <p className="mt-5 text-xs text-[#4A5240]">{feedback}</p>}

      {tab === 'orders' && (
        <div className="mt-8 space-y-6">
          {orders.length === 0 ? (
            <p className="text-sm text-[#5C5954]">No orders placed under this account yet.</p>
          ) : (
            orders.map((order) => (
              <div key={order.id} className="border border-[#DEDAD1] bg-[#F0EEE9]/60 p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C5954]">
                  <span>
                    <strong className="font-mono text-[#191817]">{order.orderNumber}</strong> ·{' '}
                    {order.createdAt.slice(0, 10)} · {order.orderStatus.replace(/_/g, ' ')}
                  </span>
                  <span className="font-medium tabular-nums text-[#191817]">{formatMoney(order.totalCents)}</span>
                </div>
                <ul className="mt-4 space-y-1 text-sm text-[#191817]">
                  {order.items.map((item) => (
                    <li key={`${item.productId}-${item.variantId}`}>
                      {item.productName} ({item.colorName} / {item.size}) × {item.quantity}
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="mt-8 max-w-lg space-y-5">
          <div>
            <label htmlFor="prof-name" className="block text-xs text-[#5C5954]">Full name</label>
            <input
              id="prof-name"
              required
              value={profName}
              onChange={(e) => setProfName(e.target.value)}
              className="mt-1.5 h-11 w-full border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="prof-phone" className="block text-xs text-[#5C5954]">Phone</label>
            <input
              id="prof-phone"
              value={profPhone}
              onChange={(e) => setProfPhone(e.target.value)}
              className="mt-1.5 h-11 w-full border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-sm"
            />
          </div>
          <div className="space-y-2.5 border-t border-[#DEDAD1] pt-4 text-sm">
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={notifOrders}
                onChange={(e) => setNotifOrders(e.target.checked)}
                className="accent-[#191817]"
              />
              <span>Receive order and shipping updates</span>
            </label>
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={notifPromos}
                onChange={(e) => setNotifPromos(e.target.checked)}
                className="accent-[#191817]"
              />
              <span>Receive seasonal collection dispatches</span>
            </label>
          </div>
          <div className="flex items-center justify-between pt-4">
            <button type="submit" className="h-11 bg-[#191817] px-6 text-xs font-medium text-[#F8F7F4]">
              Save changes
            </button>
            <button type="button" onClick={handleDeleteAccount} className="text-xs text-[#8B2E2E] underline">
              Delete account
            </button>
          </div>
        </form>
      )}

      {tab === 'addresses' && (
        <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-6">
            {user.addresses.length === 0 ? (
              <p className="text-sm text-[#5C5954]">No saved addresses yet.</p>
            ) : (
              user.addresses.map((addr) => (
                <div key={addr.id} className="flex items-start justify-between border border-[#DEDAD1] p-4 text-sm">
                  <div>
                    <p className="font-medium text-[#191817]">
                      {addr.label} · {addr.recipientName}
                    </p>
                    <p className="mt-1 text-xs text-[#5C5954]">
                      {addr.line1}, {addr.city}, {addr.state} {addr.postalCode}, {addr.country}
                    </p>
                    <p className="mt-0.5 text-xs text-[#5C5954]">{addr.phone}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteAddress(addr.id)}
                    aria-label={`Remove address ${addr.label}`}
                    className="p-2 text-[#5C5954] hover:text-[#191817]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleAddAddress} className="space-y-3 border border-[#DEDAD1] bg-[#F0EEE9]/60 p-6 lg:col-span-6">
            <h2 className="text-xs font-semibold tracking-[0.06em] text-[#191817]">Add shipping address</h2>
            <div className="grid grid-cols-2 gap-3">
              <input required value={addrLabel} onChange={(e) => setAddrLabel(e.target.value)} placeholder="Label (Home / Studio)" className="h-10 border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-xs" />
              <input required value={addrName} onChange={(e) => setAddrName(e.target.value)} placeholder="Recipient name" className="h-10 border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-xs" />
              <input required value={addrPhone} onChange={(e) => setAddrPhone(e.target.value)} placeholder="Phone" className="h-10 border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-xs" />
              <input required value={addrCountry} onChange={(e) => setAddrCountry(e.target.value)} placeholder="Country" className="h-10 border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-xs" />
            </div>
            <input required value={addrLine1} onChange={(e) => setAddrLine1(e.target.value)} placeholder="Street address" className="h-10 w-full border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-xs" />
            <div className="grid grid-cols-3 gap-3">
              <input required value={addrCity} onChange={(e) => setAddrCity(e.target.value)} placeholder="City" className="h-10 border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-xs" />
              <input required value={addrState} onChange={(e) => setAddrState(e.target.value)} placeholder="State" className="h-10 border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-xs" />
              <input required value={addrZip} onChange={(e) => setAddrZip(e.target.value)} placeholder="Postal code" className="h-10 border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-xs" />
            </div>
            <button type="submit" className="h-10 bg-[#191817] px-6 text-xs font-medium text-[#F8F7F4]">
              Save address
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
