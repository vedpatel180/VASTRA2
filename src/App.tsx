import { X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CartDrawer } from './components/CartDrawer';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { SearchOverlay } from './components/SearchOverlay';
import { api, setAuthToken } from './lib/api';
import { calculateOrderTotals } from './lib/commerce';
import { initFirebaseAnalytics, signOutFirebase } from './lib/firebase';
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
import { AdminView } from './views/AdminView';
import { CatalogView } from './views/CatalogView';
import { CheckoutView, OrderConfirmationView } from './views/CheckoutView';
import { HomeView } from './views/HomeView';
import { InfoPagesView } from './views/InfoPagesView';
import { ProductDetailView } from './views/ProductDetailView';
import { TrackOrderView } from './views/TrackOrderView';

const CLIENT_COUPONS: Coupon[] = [
  { code: 'VASTRA10', description: '10% off orders over $250', discountType: 'percent', discountValue: 10, minOrderCents: 25000, active: true, usageCount: 0 },
  { code: 'ATELIER50', description: '$50 off orders over $500', discountType: 'fixed', discountValue: 5000, minOrderCents: 50000, active: true, usageCount: 0 },
  { code: 'WELCOME15', description: '15% off orders over $200', discountType: 'percent', discountValue: 15, minOrderCents: 20000, maxDiscountCents: 15000, active: true, usageCount: 0 },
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
  const [collectionFilter, setCollectionFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [toast, setToast] = useState<string>('');

  const [cart, setCart] = useState<CartItem[]>(() => readJson(CART_KEY, []));
  const [wishlist, setWishlist] = useState<string[]>(() => readJson(WISHLIST_KEY, []));
  const [recentIds, setRecentIds] = useState<string[]>(() => readJson(RECENT_KEY, []));
  const [couponCode, setCouponCode] = useState('');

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
      setLoadError(err instanceof Error ? err.message : 'Unable to load catalog.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
    void initFirebaseAnalytics();
  }, [loadCatalog]);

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
    try {
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(recentIds));
    } catch {
      // ignore
    }
  }, [recentIds]);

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

  const pricing = useMemo(
    () => calculateOrderTotals(cart, products, couponCode, CLIENT_COUPONS),
    [cart, products, couponCode],
  );

  const recentlyViewed = useMemo(
    () =>
      recentIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is Product => Boolean(p)),
    [recentIds, products],
  );

  const cartCount = useMemo(() => hydratedCart.reduce((s, i) => s + i.quantity, 0), [hydratedCart]);

  const navigate = (next: PageRoute, collection = 'all') => {
    setRoute(next);
    setCollectionFilter(collection);
    if (next !== 'shop') setSearchQuery('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openProduct = (product: Product) => {
    setSelectedProduct(product);
    setRecentIds((prev) => [product.id, ...prev.filter((id) => id !== product.id)].slice(0, 6));
    setRoute('product');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const addToBag = (productId: string, variantId: string) => {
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
  };

  const updateQty = (productId: string, variantId: string, quantity: number) => {
    if (quantity <= 0) {
      removeItem(productId, variantId);
      return;
    }
    setCart((prev) =>
      prev.map((i) => (i.productId === productId && i.variantId === variantId ? { ...i, quantity } : i)),
    );
  };

  const removeItem = (productId: string, variantId: string) => {
    setCart((prev) => prev.filter((i) => !(i.productId === productId && i.variantId === variantId)));
  };

  const toggleWishlist = (productId: string) => {
    setWishlist((prev) => {
      const next = prev.includes(productId) ? prev.filter((id) => id !== productId) : [productId, ...prev];
      if (user) {
        void api.syncWishlist(next).catch(() => undefined);
      }
      showToast(prev.includes(productId) ? 'Removed from wishlist.' : 'Saved to wishlist.');
      return next;
    });
  };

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
    void signOutFirebase();
    setUser(null);
    setUserOrders([]);
    showToast('Signed out.');
  };

  const handleOrderConfirmed = (order: Order, emailDelivery?: EmailDeliveryInfo) => {
    setConfirmedOrder(order);
    setConfirmedEmailDelivery(emailDelivery ?? null);
    setCart([]);
    setCouponCode('');
    setRoute('order-confirmation');
    void loadCatalog();
    if (user) {
      void api.getMe().then((me) => setUserOrders(me.orders)).catch(() => undefined);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isCatalogRoute = ['shop', 'women', 'men', 'collections', 'new-arrivals', 'trending', 'sale', 'wishlist'].includes(route);

  return (
    <div className="flex min-h-screen flex-col bg-[#0E0D0C] text-[#F2EFE9]">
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
          <div className="mx-auto max-w-[1440px] px-4 py-24 text-center text-sm text-[#A6A096]">
            Loading collection...
          </div>
        ) : loadError && products.length === 0 ? (
          <div className="mx-auto max-w-md px-4 py-24 text-center">
            <p className="font-display text-3xl text-[#F2EFE9]">Unable to reach studio catalog</p>
            <p className="mt-2 text-sm text-[#A6A096]">{loadError}</p>
            <button
              type="button"
              onClick={() => void loadCatalog()}
              className="mt-6 bg-[#F2EFE9] px-6 py-3 text-xs font-medium text-[#0E0D0C] transition-colors hover:bg-[#DDD7CC]"
            >
              Retry
            </button>
          </div>
        ) : (
          <>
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
                onApplyCoupon={(code) => setCouponCode(code.trim().toUpperCase())}
                onOrderConfirmed={handleOrderConfirmed}
                onReturnToShop={() => navigate('shop')}
              />
            )}

            {route === 'order-confirmation' && confirmedOrder && (
              <OrderConfirmationView
                order={confirmedOrder}
                emailDelivery={confirmedEmailDelivery}
                onContinue={() => navigate('shop')}
                onTrack={() => navigate('track-order')}
              />
            )}

            {route === 'track-order' && <TrackOrderView />}

            {route === 'account' && (
              <AccountView
                user={user}
                orders={userOrders}
                onAuthenticated={(u, t) => void handleAuthenticated(u, t)}
                onUserUpdated={(u) => setUser(u)}
                onLogout={handleLogout}
                onOpenWishlist={() => navigate('wishlist')}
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
          </>
        )}
      </main>

      <Footer onNavigate={(r) => navigate(r)} />

      <SearchOverlay
        open={searchOpen}
        products={products}
        onClose={() => setSearchOpen(false)}
        onSelectProduct={openProduct}
        onSubmitQuery={(q) => {
          setSearchQuery(q);
          setRoute('shop');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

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

      {sizeGuideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Size guide"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-lg border border-[#2B2925] bg-[#161513] p-6 text-[#F2EFE9] sm:p-8">
            <div className="flex items-center justify-between border-b border-[#2B2925] pb-4">
              <h2 className="font-display text-2xl text-[#F2EFE9]">Studio size guide (cm)</h2>
              <button
                type="button"
                onClick={() => setSizeGuideOpen(false)}
                aria-label="Close size guide"
                className="flex h-9 w-9 items-center justify-center text-[#F2EFE9] hover:bg-[#1E1C19]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <table className="mt-5 w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-[#2B2925] text-[#A6A096]">
                  <th className="py-2 font-medium">Size</th>
                  <th className="py-2 font-medium">Chest</th>
                  <th className="py-2 font-medium">Waist</th>
                  <th className="py-2 font-medium">Hip</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#2B2925] text-[#F2EFE9]">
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
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 border border-[#2B2925] bg-[#F2EFE9] px-5 py-2.5 text-xs tracking-[0.04em] text-[#0E0D0C] shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
