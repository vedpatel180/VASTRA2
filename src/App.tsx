import { MessageSquare, X } from 'lucide-react';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { CookieConsent } from './components/CookieConsent';
import { FirestoreErrorBoundary } from './components/FirestoreErrorBoundary';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { api, setAuthToken } from './lib/api';
import { formatGoogleAuthError } from './lib/authHelpers';
import { calculateOrderTotals } from './lib/commerce';
import { consumeGoogleRedirectIdToken, isInsideIframe } from './lib/firebase';
import { lazyWithRetry } from './lib/lazyWithRetry';
import {
  buildAcceptAllConsent,
  buildEssentialOnlyConsent,
  readCookieConsent,
  saveCookieConsent,
  type CookieConsentState,
  type OptionalCookieChoices,
} from './lib/cookies';
import type {
  CartItem,
  Coupon,
  EmailDeliveryInfo,
  HydratedCartItem,
  Order,
  PageRoute,
  Product,
  Review,
  UserProfile,
} from './types';
import { AccountView } from './views/AccountView';
import { HomeView } from './views/HomeView';

const AdminView = lazyWithRetry(() => import('./views/AdminView').then((m) => ({ default: m.AdminView })));
const AuctionsView = lazyWithRetry(() => import('./views/AuctionsView').then((m) => ({ default: m.AuctionsView })));
const AuctionDetailView = lazyWithRetry(() =>
  import('./views/AuctionDetailView').then((m) => ({ default: m.AuctionDetailView })),
);
const FashionBattleView = lazyWithRetry(() =>
  import('./views/FashionBattleView').then((m) => ({ default: m.FashionBattleView })),
);
const BattleArenaView = lazyWithRetry(() =>
  import('./views/BattleArenaView').then((m) => ({ default: m.BattleArenaView })),
);
const FashionSwapView = lazyWithRetry(() =>
  import('./views/FashionSwapView').then((m) => ({ default: m.FashionSwapView })),
);
const SwapDetailView = lazyWithRetry(() =>
  import('./views/SwapDetailView').then((m) => ({ default: m.SwapDetailView })),
);
const CatalogView = lazyWithRetry(() => import('./views/CatalogView').then((m) => ({ default: m.CatalogView })));
const CheckoutView = lazyWithRetry(() => import('./views/CheckoutView').then((m) => ({ default: m.CheckoutView })));
const OrderConfirmationView = lazyWithRetry(() =>
  import('./views/CheckoutView').then((m) => ({ default: m.OrderConfirmationView })),
);
const InfoPagesView = lazyWithRetry(() => import('./views/InfoPagesView').then((m) => ({ default: m.InfoPagesView })));
const ProductDetailView = lazyWithRetry(() =>
  import('./views/ProductDetailView').then((m) => ({ default: m.ProductDetailView })),
);
const TrackOrderView = lazyWithRetry(() => import('./views/TrackOrderView').then((m) => ({ default: m.TrackOrderView })));
const WardrobeView = lazyWithRetry(() => import('./views/WardrobeView').then((m) => ({ default: m.WardrobeView })));
const CartDrawer = lazyWithRetry(() => import('./components/CartDrawer').then((m) => ({ default: m.CartDrawer })));
const SearchOverlay = lazyWithRetry(() => import('./components/SearchOverlay').then((m) => ({ default: m.SearchOverlay })));
const CatalogChatWidget = lazyWithRetry(() => import('./components/CatalogChatWidget').then((m) => ({ default: m.CatalogChatWidget })));

function RouteFallback() {
  return (
    <div className="mx-auto flex min-h-[50vh] max-w-[1440px] items-center justify-center px-4 py-24 text-xs tracking-[0.08em] text-[#A49E95]">
      Loading atelier view...
    </div>
  );
}

const CLIENT_COUPONS: Coupon[] = [
  { code: 'VASTRA10', description: '10% off orders over $20', discountType: 'percent', discountValue: 10, minOrderCents: 2000, active: true, usageCount: 0 },
  { code: 'ATELIER50', description: '$15 off orders over $35', discountType: 'fixed', discountValue: 1500, minOrderCents: 3500, active: true, usageCount: 0 },
  { code: 'WELCOME15', description: '15% off any order (max $30 off)', discountType: 'percent', discountValue: 15, minOrderCents: 0, maxDiscountCents: 3000, active: true, usageCount: 0 },
];

const CART_KEY = 'vastra_cart_v1';
const WISHLIST_KEY = 'vastra_wishlist_v1';
const RECENT_KEY = 'vastra_recent_v1';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [route, setRoute] = useState<PageRoute>('home');
  const [products, setProducts] = useState<Product[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedAuctionId, setSelectedAuctionId] = useState<string | null>(null);
  const [selectedBattleId, setSelectedBattleId] = useState<string | null>(null);
  const [selectedSwapId, setSelectedSwapId] = useState<string | null>(null);
  const [accountInitialTab, setAccountInitialTab] = useState<'orders' | 'auctions' | 'battle' | 'swap' | 'notifications' | 'wardrobe' | 'profile' | 'addresses'>('orders');
  const [accountAuctionSubTab, setAccountAuctionSubTab] = useState<'bids' | 'listings' | 'won' | 'sell' | 'notifications'>('bids');
  const [collectionFilter, setCollectionFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [chatMounted, setChatMounted] = useState(false);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [cookieConsent, setCookieConsent] = useState<CookieConsentState | null>(() => readCookieConsent());
  const [cookieModalOpen, setCookieModalOpen] = useState(false);
  const [toast, setToast] = useState<string>('');

  const [cart, setCart] = useState<CartItem[]>(() => readJson(CART_KEY, []));
  const [wishlist, setWishlist] = useState<string[]>(() => readJson(WISHLIST_KEY, []));
  const [recentIds, setRecentIds] = useState<string[]>(() => readJson(RECENT_KEY, []));
  const [couponCode, setCouponCode] = useState('');
  const [customCoupons, setCustomCoupons] = useState<Coupon[]>([]);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [userOrders, setUserOrders] = useState<Order[]>([]);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [confirmedEmailDelivery, setConfirmedEmailDelivery] = useState<EmailDeliveryInfo | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? '' : curr));
    }, 2800);
  }, []);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await api.getProducts();
      setProducts(data.products);
      setReviews(data.reviews);
    } catch (err) {
      try {
        const seed = await import('../server/seed');
        setProducts(seed.SEED_PRODUCTS);
        setReviews(seed.SEED_REVIEWS);
      } catch {
        setLoadError(err instanceof Error ? err.message : 'Unable to load catalog.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
    const timer = window.setTimeout(() => {
      void import('./lib/firebaseAiDb').then((m) => m.testFirestoreConnection()).catch(() => undefined);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [loadCatalog]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const idToken = await consumeGoogleRedirectIdToken();
        if (!idToken || !active) return;
        const res = await api.loginWithFirebaseIdToken(idToken);
        if (!active) return;
        setAuthToken(res.token);
        setUser(res.user);
        setRoute('account');
        try {
          const me = await api.getMe();
          if (active) setUserOrders(me.orders);
        } catch {
          // ignore transient orders fetch error
        }
        showToast('Signed in with Google.');
      } catch (err) {
        if (!active) return;
        setRoute('account');
        showToast(formatGoogleAuthError(err, isInsideIframe()));
      }
    })();
    return () => {
      active = false;
    };
  }, [showToast]);

  useEffect(() => {
    if (!cookieConsent?.analytics) return;
    const timer = window.setTimeout(() => {
      void import('./lib/firebase').then((m) => m.initFirebaseAnalytics()).catch(() => undefined);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [cookieConsent?.analytics]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      window.localStorage.setItem(WISHLIST_KEY, JSON.stringify(wishlist));
    } catch {
      // ignore
    }
  }, [wishlist]);

  useEffect(() => {
    if (cookieConsent && !cookieConsent.preferences) return;
    try {
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(recentIds));
    } catch {
      // ignore
    }
  }, [recentIds, cookieConsent]);

  const hydratedCart: HydratedCartItem[] = useMemo(() => {
    const list: HydratedCartItem[] = [];
    for (const item of cart) {
      const product = products.find((p) => p.id === item.productId);
      const variant = product?.variants.find((v) => v.id === item.variantId);
      if (!product || !variant) continue;
      list.push({
        ...item,
        productName: product.name,
        slug: product.slug,
        colorName: variant.colorName,
        colorHex: variant.colorHex,
        size: variant.size,
        image: product.images[0] || '',
        objectPosition: product.objectPosition,
        unitPriceCents: product.priceCents,
        lineTotalCents: product.priceCents * item.quantity,
        availableStock: variant.stock,
      });
    }
    return list;
  }, [cart, products]);

  const availableCoupons = useMemo(() => {
    const byCode = new Map(CLIENT_COUPONS.map((c) => [c.code.toUpperCase(), c]));
    for (const c of customCoupons) byCode.set(c.code.toUpperCase(), c);
    return Array.from(byCode.values());
  }, [customCoupons]);

  const pricing = useMemo(
    () => calculateOrderTotals(cart, products, couponCode, availableCoupons),
    [cart, products, couponCode, availableCoupons],
  );

  const handleApplyCoupon = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim().toUpperCase();
      setCouponCode(code);
      if (!code) return;
      if (availableCoupons.some((c) => c.code.toUpperCase() === code)) return;
      try {
        const res = await api.validateCoupon(code, cart);
        if (res.coupon) {
          setCustomCoupons((prev) => [...prev.filter((c) => c.code.toUpperCase() !== code), res.coupon!]);
        }
      } catch {
        // ignore network error; fallback handled by calculateOrderTotals
      }
    },
    [availableCoupons, cart],
  );

  const recentlyViewed = useMemo(
    () =>
      recentIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is Product => Boolean(p)),
    [recentIds, products],
  );

  const cartCount = useMemo(() => hydratedCart.reduce((s, i) => s + i.quantity, 0), [hydratedCart]);

  const navigate = useCallback((next: PageRoute, collection = 'all') => {
    setRoute(next);
    setCollectionFilter(collection);
    if (next !== 'shop') setSearchQuery('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openProduct = useCallback((product: Product) => {
    setSelectedProduct(product);
    setRecentIds((prev) => [product.id, ...prev.filter((id) => id !== product.id)].slice(0, 6));
    setRoute('product');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openAuction = useCallback((auctionId: string) => {
    setSelectedAuctionId(auctionId);
    setRoute('auction-detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openSellAuction = useCallback(() => {
    setAccountInitialTab('auctions');
    setAccountAuctionSubTab('sell');
    setRoute('account');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const addToBag = useCallback((productId: string, variantId: string) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === productId && i.variantId === variantId);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [...prev, { productId, variantId, quantity: 1 }];
    });
    setCartOpen(true);
    showToast('Added to your bag.');
  }, [showToast]);

  const removeItem = useCallback((productId: string, variantId: string) => {
    setCart((prev) => prev.filter((i) => !(i.productId === productId && i.variantId === variantId)));
  }, []);

  const updateQty = useCallback((productId: string, variantId: string, quantity: number) => {
    if (quantity <= 0) {
      removeItem(productId, variantId);
      return;
    }
    setCart((prev) =>
      prev.map((i) => (i.productId === productId && i.variantId === variantId ? { ...i, quantity } : i)),
    );
  }, [removeItem]);

  const toggleWishlist = useCallback((productId: string) => {
    setWishlist((prev) => {
      const exists = prev.includes(productId);
      const next = exists ? prev.filter((id) => id !== productId) : [productId, ...prev];
      if (user) {
        void api.syncWishlist(next).catch(() => undefined);
      }
      showToast(exists ? 'Removed from wishlist.' : 'Saved to wishlist.');
      return next;
    });
  }, [user, showToast]);

  const handleAuthenticated = async (profile: UserProfile, _token: string) => {
    setUser(profile);
    const mergedWishlist = Array.from(new Set([...wishlist, ...profile.wishlist]));
    setWishlist(mergedWishlist);
    try {
      const me = await api.getMe();
      setUserOrders(me.orders);
      if (mergedWishlist.length > profile.wishlist.length) {
        await api.syncWishlist(mergedWishlist);
      }
    } catch {
      // ignore transient error
    }
  };

  const handleLogout = () => {
    setAuthToken(null);
    void import('./lib/firebase').then((m) => m.signOutFirebase()).catch(() => undefined);
    setUser(null);
    setUserOrders([]);
    showToast('Signed out.');
  };

  const applyCookieChoices = useCallback(
    (choices: OptionalCookieChoices, message: string) => {
      const saved = saveCookieConsent(choices);
      setCookieConsent(saved);
      setCookieModalOpen(false);
      showToast(message);
    },
    [showToast],
  );

  const handleOrderConfirmed = (order: Order, emailDelivery?: EmailDeliveryInfo) => {
    setToast('');
    setConfirmedOrder(order);
    setConfirmedEmailDelivery(emailDelivery ?? null);
    setCart([]);
    setCouponCode('');
    setRoute('order-confirmation');
    void loadCatalog();
    if (user) {
      void api.getMe().then((me) => setUserOrders(me.orders)).catch(() => undefined);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const isCatalogRoute = ['shop', 'women', 'men', 'collections', 'new-arrivals', 'trending', 'sale', 'wishlist'].includes(route);

  return (
    <div className="flex min-h-screen flex-col bg-[#0C0C0B] text-[#F5F2EC]">
      <Header
        route={route}
        cartCount={cartCount}
        wishlistCount={wishlist.length}
        isSignedIn={Boolean(user)}
        onNavigate={(r) => navigate(r)}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenCart={() => setCartOpen(true)}
      />

      <main className="flex-1">
        {loading && products.length === 0 ? (
          <div className="mx-auto max-w-[1440px] px-4 py-24 text-center text-sm text-[#A49E95]">
            Loading collection...
          </div>
        ) : loadError && products.length === 0 ? (
          <div className="mx-auto max-w-md px-4 py-24 text-center">
            <p className="font-display text-3xl text-[#F5F2EC]">Unable to reach studio catalog</p>
            <p className="mt-2 text-sm text-[#A49E95]">{loadError}</p>
            <button
              type="button"
              onClick={() => void loadCatalog()}
              className="mt-6 bg-[#F5F2EC] px-6 py-3 text-xs font-medium text-[#0C0C0B] transition-colors hover:bg-[#DDD7CC]"
            >
              Retry
            </button>
          </div>
        ) : (
          <FirestoreErrorBoundary>
          <Suspense fallback={<RouteFallback />}>
            {route === 'home' && (
              <HomeView
                products={products}
                wishlist={wishlist}
                onNavigate={navigate}
                onOpenProduct={openProduct}
                onToggleWishlist={toggleWishlist}
                onQuickAdd={addToBag}
              />
            )}

            {isCatalogRoute && (
              <CatalogView
                key={`${route}-${collectionFilter}-${searchQuery}`}
                route={route}
                products={products}
                wishlist={wishlist}
                initialCollection={collectionFilter}
                initialQuery={searchQuery}
                onClearQuery={() => setSearchQuery('')}
                onOpenProduct={openProduct}
                onToggleWishlist={toggleWishlist}
                onQuickAdd={addToBag}
              />
            )}

            {route === 'product' && selectedProduct && (
              <ProductDetailView
                product={products.find((p) => p.id === selectedProduct.id) || selectedProduct}
                allProducts={products}
                reviews={reviews}
                recentlyViewed={recentlyViewed}
                isWishlisted={wishlist.includes(selectedProduct.id)}
                userId={user?.id ?? null}
                onBack={() => navigate('shop')}
                onOpenProduct={openProduct}
                onToggleWishlist={toggleWishlist}
                onAddToBag={addToBag}
                onReviewAdded={(rev) => setReviews((prev) => [rev, ...prev])}
                onOpenSizeGuide={() => setSizeGuideOpen(true)}
              />
            )}

            {route === 'checkout' && (
              <CheckoutView
                items={hydratedCart}
                pricing={pricing}
                user={user}
                couponCode={couponCode}
                onApplyCoupon={(code) => void handleApplyCoupon(code)}
                onOrderConfirmed={handleOrderConfirmed}
                onReturnToShop={() => navigate('shop')}
              />
            )}

            {route === 'order-confirmation' && confirmedOrder && (
              <OrderConfirmationView
                order={confirmedOrder}
                emailDelivery={confirmedEmailDelivery}
                onOrderUpdated={(updated, delivery) => {
                  setConfirmedOrder(updated);
                  if (delivery) setConfirmedEmailDelivery(delivery);
                  setUserOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
                }}
                onContinue={() => navigate('shop')}
                onTrack={() => navigate('track-order')}
              />
            )}

            {route === 'track-order' && <TrackOrderView />}

            {route === 'wardrobe' && <WardrobeView userId={user?.id ?? null} />}

            {route === 'auctions' && (
              <AuctionsView
                isSignedIn={Boolean(user)}
                onOpenAuction={openAuction}
                onSellThroughAuction={openSellAuction}
              />
            )}

            {route === 'auction-detail' && selectedAuctionId && (
              <AuctionDetailView
                auctionId={selectedAuctionId}
                user={user}
                onBack={() => navigate('auctions')}
                onRequireSignIn={() => {
                  setAccountInitialTab('orders');
                  navigate('account');
                }}
                onNotify={showToast}
              />
            )}

            {route === 'fashion-battle' && (
              <FashionBattleView
                isSignedIn={Boolean(user)}
                onOpenBattle={(id) => {
                  setSelectedBattleId(id);
                  navigate('battle-arena');
                }}
                onRequireSignIn={() => {
                  setAccountInitialTab('battle');
                  navigate('account');
                }}
              />
            )}

            {route === 'battle-arena' && selectedBattleId && (
              <BattleArenaView
                battleId={selectedBattleId}
                isSignedIn={Boolean(user)}
                onBack={() => navigate('fashion-battle')}
                onRequireSignIn={() => {
                  setAccountInitialTab('battle');
                  navigate('account');
                }}
              />
            )}

            {route === 'fashion-swap' && (
              <FashionSwapView
                isSignedIn={Boolean(user)}
                onOpenSwap={(id) => {
                  setSelectedSwapId(id);
                  navigate('swap-detail');
                }}
                onRequireSignIn={() => {
                  setAccountInitialTab('swap');
                  navigate('account');
                }}
              />
            )}

            {route === 'swap-detail' && selectedSwapId && (
              <SwapDetailView
                listingId={selectedSwapId}
                isSignedIn={Boolean(user)}
                onBack={() => navigate('fashion-swap')}
                onRequireSignIn={() => {
                  setAccountInitialTab('swap');
                  navigate('account');
                }}
                onSwapRequestSent={() => {
                  setAccountInitialTab('swap');
                  navigate('account');
                }}
              />
            )}

            {route === 'account' && (
              <AccountView
                user={user}
                orders={userOrders}
                initialTab={accountInitialTab}
                initialAuctionSubTab={accountAuctionSubTab}
                onAuthenticated={(u, t) => void handleAuthenticated(u, t)}
                onUserUpdated={(u) => setUser(u)}
                onOrderUpdated={(updated) =>
                  setUserOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)))
                }
                onOrderCreated={(created) =>
                  setUserOrders((prev) => (prev.some((o) => o.id === created.id) ? prev : [created, ...prev]))
                }
                onLogout={handleLogout}
                onOpenWishlist={() => navigate('wishlist')}
                onOpenWardrobe={() => navigate('wardrobe')}
                onOpenAuction={openAuction}
                onOpenBattle={(id) => {
                  setSelectedBattleId(id);
                  navigate('battle-arena');
                }}
                onOpenSwap={(id) => {
                  setSelectedSwapId(id);
                  navigate('swap-detail');
                }}
                onGoToBattleHome={() => navigate('fashion-battle')}
                onGoToSwapHome={() => navigate('fashion-swap')}
              />
            )}

            {route === 'admin' && <AdminView onCatalogChanged={() => void loadCatalog()} />}

            {[
              'about',
              'contact',
              'faqs',
              'size-guide',
              'shipping-policy',
              'returns-policy',
              'privacy-policy',
              'terms',
              'not-found',
            ].includes(route) && <InfoPagesView route={route} onNavigate={navigate} />}
          </Suspense>
          </FirestoreErrorBoundary>
        )}
      </main>

      <Footer onNavigate={(r) => navigate(r)} onOpenCookieSettings={() => setCookieModalOpen(true)} />

      <Suspense fallback={null}>
        {searchOpen && (
          <SearchOverlay
            open={searchOpen}
            products={products}
            userId={user?.id ?? null}
            onClose={() => setSearchOpen(false)}
            onSelectProduct={openProduct}
            onSubmitQuery={(q) => {
              setSearchQuery(q);
              setRoute('shop');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {cartOpen && (
          <CartDrawer
            open={cartOpen}
            items={hydratedCart}
            pricing={pricing}
            onClose={() => setCartOpen(false)}
            onUpdateQty={updateQty}
            onRemoveItem={removeItem}
            onCheckout={() => {
              setCartOpen(false);
              navigate('checkout');
            }}
          />
        )}

        {chatMounted && (
          <CatalogChatWidget products={products} onSelectProduct={openProduct} defaultOpen />
        )}
      </Suspense>

      {!chatMounted && (
        <div className="fixed bottom-4 right-4 z-40 sm:bottom-6 sm:right-6">
          <button
            type="button"
            onPointerEnter={() => void import('./components/CatalogChatWidget')}
            onClick={() => setChatMounted(true)}
            aria-label="Ask VASTRA AI chat"
            className="flex items-center gap-2.5 border border-[#C7A683]/60 bg-[#141413] px-4 py-3 text-xs font-medium tracking-[0.08em] text-[#F5F2EC] shadow-[0_12px_36px_rgba(0,0,0,0.55)] transition-colors hover:border-[#C7A683] hover:bg-[#1C1B19]"
          >
            <MessageSquare className="h-4 w-4 text-[#C7A683]" />
            <span>Ask VASTRA</span>
          </button>
        </div>
      )}

      <CookieConsent
        consent={cookieConsent}
        preferencesOpen={cookieModalOpen}
        onOpenPreferences={() => setCookieModalOpen(true)}
        onClosePreferences={() => setCookieModalOpen(false)}
        onAcceptAll={() => {
          const all = buildAcceptAllConsent();
          applyCookieChoices(
            { preferences: all.preferences, analytics: all.analytics, personalization: all.personalization },
            'All cookie preferences accepted.',
          );
        }}
        onRejectOptional={() => {
          const essential = buildEssentialOnlyConsent();
          applyCookieChoices(
            {
              preferences: essential.preferences,
              analytics: essential.analytics,
              personalization: essential.personalization,
            },
            'Only essential cookies active.',
          );
        }}
        onSavePreferences={(choices) => applyCookieChoices(choices, 'Cookie preferences saved.')}
        onNavigate={(r) => {
          setCookieModalOpen(false);
          navigate(r);
        }}
      />

      {sizeGuideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Size guide"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-lg border border-[#262421] bg-[#141413] p-6 text-[#F5F2EC] sm:p-8">
            <div className="flex items-center justify-between border-b border-[#262421] pb-4">
              <h2 className="font-display text-2xl text-[#F5F2EC]">Studio size guide (cm)</h2>
              <button
                type="button"
                onClick={() => setSizeGuideOpen(false)}
                aria-label="Close size guide"
                className="flex h-9 w-9 items-center justify-center text-[#F5F2EC] hover:bg-[#1C1B19]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <table className="mt-5 w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[#262421] text-[#A49E95]">
                  <th className="py-2 font-medium">Size</th>
                  <th className="py-2 font-medium">Chest</th>
                  <th className="py-2 font-medium">Waist</th>
                  <th className="py-2 font-medium">Hip</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262421] text-[#F5F2EC]">
                <tr><td className="py-2.5 font-medium">XS</td><td>80–84</td><td>62–66</td><td>88–92</td></tr>
                <tr><td className="py-2.5 font-medium">S</td><td>85–89</td><td>67–71</td><td>93–97</td></tr>
                <tr><td className="py-2.5 font-medium">M</td><td>90–95</td><td>72–77</td><td>98–103</td></tr>
                <tr><td className="py-2.5 font-medium">L</td><td>96–102</td><td>78–84</td><td>104–110</td></tr>
                <tr><td className="py-2.5 font-medium">XL</td><td>103–109</td><td>85–91</td><td>111–117</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 border border-[#262421] bg-[#F5F2EC] px-5 py-2.5 text-xs tracking-[0.04em] text-[#0C0C0B] shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
