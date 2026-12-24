import { LogOut, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, getAdminToken, setAdminToken } from '../lib/api';
import { formatMoney } from '../lib/commerce';
import type { AuditLog, Coupon, Order, Product, ReturnRequest, Review, SupportRequest, UserProfile } from '../types';

interface AdminViewProps {
  onCatalogChanged: () => void;
}

type AdminData = {
  stats: {
    revenueCents: number;
    orderCount: number;
    customerCount: number;
    productCount: number;
    lowStockCount: number;
    pendingReturns: number;
    openTickets: number;
  };
  revenueByDay: Array<{ date: string; revenue: number; orders: number }>;
  products: Product[];
  orders: Order[];
  coupons: Coupon[];
  reviews: Review[];
  returns: ReturnRequest[];
  supportRequests: SupportRequest[];
  customers: UserProfile[];
  auditLogs: AuditLog[];
  lowStockAlerts: Array<{
    productId: string;
    productName: string;
    sku: string;
    variantId: string;
    label: string;
    stock: number;
  }>;
};

export function AdminView({ onCatalogChanged }: AdminViewProps) {
  const [statusMode, setStatusMode] = useState<'loading' | 'claim_required' | 'login' | 'authenticated'>('loading');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [data, setData] = useState<AdminData | null>(null);
  const [tab, setTab] = useState<'overview' | 'products' | 'orders' | 'coupons' | 'moderation' | 'logs'>('overview');
  const [feedback, setFeedback] = useState('');

  // Create product form
  const [pName, setPName] = useState('');
  const [pSku, setPSku] = useState('');
  const [pGender, setPGender] = useState<'women' | 'men' | 'unisex'>('women');
  const [pCategory, setPCategory] = useState('Outerwear');
  const [pCollection, setPCollection] = useState('Atelier Winter');
  const [pPriceDollars, setPPriceDollars] = useState('450');
  const [pFabric, setPFabric] = useState('100% Virgin Wool');
  const [pDesc, setPDesc] = useState('');
  const [pColor, setPColor] = useState('Charcoal');
  const [pImage, setPImage] = useState('/src/assets/images/product_cashmere_overcoat_1798097181092.jpg');

  // Create coupon form
  const [cCode, setCCode] = useState('');
  const [cDesc, setCDesc] = useState('');
  const [cType, setCType] = useState<'percent' | 'fixed'>('percent');
  const [cValue, setCValue] = useState('15');
  const [cMin, setCMin] = useState('200');

  const loadOverview = useCallback(async () => {
    const overview = await api.getAdminOverview();
    setData(overview);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (getAdminToken()) {
        try {
          await loadOverview();
          if (!cancelled) setStatusMode('authenticated');
          return;
        } catch {
          setAdminToken(null);
        }
      }
      try {
        const status = await api.getAdminStatus();
        if (!cancelled) {
          setStatusMode(status.configured ? 'login' : 'claim_required');
        }
      } catch {
        if (!cancelled) setStatusMode('login');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadOverview]);

  const handleClaimOrLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    try {
      const res =
        statusMode === 'claim_required'
          ? await api.claimAdmin(passwordInput)
          : await api.adminLogin(passwordInput);
      setAdminToken(res.token);
      setPasswordInput('');
      await loadOverview();
      setStatusMode('authenticated');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authorization failed.');
    }
  };

  if (statusMode === 'loading') {
    return <div className="mx-auto max-w-md px-4 py-24 text-center text-sm text-[#5C5954]">Loading console...</div>;
  }

  if (statusMode !== 'authenticated') {
    return (
      <div className="mx-auto max-w-md px-4 py-20">
        <div className="border border-[#DEDAD1] bg-[#F0EEE9] p-8">
          <ShieldCheck className="h-6 w-6 text-[#4A5240]" strokeWidth={1.5} />
          <h1 className="font-display mt-4 text-3xl font-normal text-[#191817]">
            {statusMode === 'claim_required' ? 'Set up admin access' : 'Admin sign in'}
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#5C5954]">
            {statusMode === 'claim_required'
              ? 'First-run setup: choose an administrator password (minimum 8 characters) to lock this console. Setting ADMIN_PASSCODE in environment secrets overrides this hash.'
              : 'Enter your administrator password to manage catalog inventory, orders, coupons, and audit logs.'}
          </p>

          <form onSubmit={handleClaimOrLogin} className="mt-6 space-y-4">
            <div>
              <label htmlFor="admin-pass" className="block text-xs text-[#5C5954]">
                Administrator password
              </label>
              <input
                id="admin-pass"
                type="password"
                required
                minLength={statusMode === 'claim_required' ? 8 : 1}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                className="mt-1.5 h-11 w-full border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-sm"
              />
            </div>
            {authError && <p role="alert" className="text-xs text-[#8B2E2E]">{authError}</p>}
            <button type="submit" className="h-11 w-full bg-[#191817] text-xs font-medium tracking-[0.08em] text-[#F8F7F4]">
              {statusMode === 'claim_required' ? 'Claim & enter console' : 'Enter console'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const handleCreateProduct = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback('');
    try {
      await api.adminCreateProduct({
        name: pName,
        sku: pSku,
        gender: pGender,
        category: pCategory,
        collection: pCollection,
        priceCents: Math.round(Number(pPriceDollars) * 100),
        fabric: pFabric,
        description: pDesc,
        colorName: pColor,
        image: pImage,
      });
      setPName('');
      setPSku('');
      setPDesc('');
      await loadOverview();
      onCatalogChanged();
      setFeedback('Product published to catalog.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to create product.');
    }
  };

  const handleCreateCoupon = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback('');
    try {
      await api.adminCreateCoupon({
        code: cCode,
        description: cDesc,
        discountType: cType,
        discountValue: cType === 'percent' ? Number(cValue) : Math.round(Number(cValue) * 100),
        minOrderCents: Math.round(Number(cMin) * 100),
      });
      setCCode('');
      setCDesc('');
      await loadOverview();
      setFeedback('Coupon created.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to create coupon.');
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-8 lg:px-12">
      <div className="flex flex-col justify-between gap-4 border-b border-[#DEDAD1] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs text-[#5C5954]">VASTRA Management</p>
          <h1 className="font-display mt-1 text-4xl font-normal text-[#191817]">Administration console</h1>
        </div>
        <button
          type="button"
          onClick={() => {
            setAdminToken(null);
            setData(null);
            setStatusMode('login');
          }}
          className="inline-flex h-10 items-center gap-2 border border-[#DEDAD1] px-4 text-xs text-[#191817] hover:border-[#191817]"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Lock console</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-6 border-b border-[#DEDAD1]">
        {[
          { id: 'overview', label: 'Overview' },
          { id: 'products', label: `Products (${data.stats.productCount})` },
          { id: 'orders', label: `Orders (${data.stats.orderCount})` },
          { id: 'coupons', label: `Coupons (${data.coupons.length})` },
          { id: 'moderation', label: `Reviews & Support (${data.stats.openTickets + data.stats.pendingReturns})` },
          { id: 'logs', label: 'Audit log' },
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

      {feedback && <p className="mt-4 text-xs text-[#4A5240]">{feedback}</p>}

      {tab === 'overview' && (
        <div className="mt-8 space-y-10">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              { label: 'Net revenue', value: formatMoney(data.stats.revenueCents) },
              { label: 'Orders', value: String(data.stats.orderCount) },
              { label: 'Registered clients', value: String(data.stats.customerCount) },
              { label: 'Low-stock alerts', value: String(data.stats.lowStockCount) },
            ].map((kpi) => (
              <div key={kpi.label} className="border border-[#DEDAD1] bg-[#F0EEE9]/70 p-5">
                <p className="text-xs text-[#5C5954]">{kpi.label}</p>
                <p className="font-display mt-2 text-3xl tabular-nums text-[#191817]">{kpi.value}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="border border-[#DEDAD1] bg-[#F8F7F4] p-6 lg:col-span-8">
              <h2 className="text-xs font-semibold tracking-[0.06em] text-[#191817]">Revenue by day (USD)</h2>
              <div className="mt-6 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.revenueByDay}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2DFD8" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#5C5954' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#5C5954' }} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#F8F7F4', border: '1px solid #DEDAD1', fontSize: 12 }}
                    />
                    <Bar dataKey="revenue" fill="#4A5240" radius={[0, 0, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="border border-[#DEDAD1] bg-[#F0EEE9]/60 p-6 lg:col-span-4">
              <h2 className="text-xs font-semibold tracking-[0.06em] text-[#191817]">Low-stock alerts</h2>
              {data.lowStockAlerts.length === 0 ? (
                <p className="mt-4 text-xs text-[#5C5954]">All variants are comfortably stocked.</p>
              ) : (
                <ul className="mt-4 divide-y divide-[#DEDAD1] text-xs">
                  {data.lowStockAlerts.slice(0, 8).map((alert) => (
                    <li key={alert.variantId} className="flex items-center justify-between gap-2 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[#191817]">{alert.productName}</p>
                        <p className="text-[#5C5954]">{alert.label}</p>
                      </div>
                      <span className="shrink-0 font-mono tabular-nums text-[#8B2E2E]">{alert.stock} left</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'products' && (
        <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12">
          <form onSubmit={handleCreateProduct} className="space-y-3 border border-[#DEDAD1] bg-[#F0EEE9]/60 p-6 lg:col-span-4">
            <h2 className="flex items-center gap-2 text-xs font-semibold tracking-[0.06em] text-[#191817]">
              <Plus className="h-3.5 w-3.5" />
              <span>Add product</span>
            </h2>
            <input required value={pName} onChange={(e) => setPName(e.target.value)} placeholder="Product title" className="h-10 w-full border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-xs" />
            <div className="grid grid-cols-2 gap-3">
              <input required value={pSku} onChange={(e) => setPSku(e.target.value)} placeholder="SKU (VTR-XX-001)" className="h-10 border border-[#DEDAD1] bg-[#F8F7F4] px-3 font-mono text-xs" />
              <input required type="number" min="1" value={pPriceDollars} onChange={(e) => setPPriceDollars(e.target.value)} placeholder="Price USD" className="h-10 border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <select value={pGender} onChange={(e) => setPGender(e.target.value as typeof pGender)} className="h-10 border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-xs">
                <option value="women">Women</option>
                <option value="men">Men</option>
                <option value="unisex">Unisex</option>
              </select>
              <input required value={pCategory} onChange={(e) => setPCategory(e.target.value)} placeholder="Category" className="h-10 border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input required value={pCollection} onChange={(e) => setPCollection(e.target.value)} placeholder="Collection" className="h-10 border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-xs" />
              <input required value={pColor} onChange={(e) => setPColor(e.target.value)} placeholder="Color name" className="h-10 border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-xs" />
            </div>
            <input required value={pFabric} onChange={(e) => setPFabric(e.target.value)} placeholder="Fabric composition" className="h-10 w-full border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-xs" />
            <select value={pImage} onChange={(e) => setPImage(e.target.value)} className="h-10 w-full border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-xs">
              <option value="/src/assets/images/product_cashmere_overcoat_1798097181092.jpg">Studio: Charcoal Overcoat</option>
              <option value="/src/assets/images/product_ivory_silk_shirt_1798097181511.jpg">Studio: Ivory Silk Shirt</option>
              <option value="/src/assets/images/product_olive_trench_1798097182540.jpg">Studio: Olive Trench</option>
              <option value="/src/assets/images/product_champagne_dress_1798097181885.jpg">Studio: Champagne Satin Gown</option>
              <option value="/src/assets/images/product_linen_blazer_1798097183077.jpg">Studio: Linen Blazer</option>
            </select>
            <textarea required minLength={10} rows={3} value={pDesc} onChange={(e) => setPDesc(e.target.value)} placeholder="Editorial description" className="w-full border border-[#DEDAD1] bg-[#F8F7F4] p-3 text-xs" />
            <button type="submit" className="h-10 w-full bg-[#191817] text-xs font-medium text-[#F8F7F4]">
              Publish piece
            </button>
          </form>

          <div className="overflow-x-auto lg:col-span-8">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#DEDAD1] text-[#5C5954]">
                  <th className="py-3 pr-4 font-medium">Piece</th>
                  <th className="py-3 pr-4 font-medium">SKU</th>
                  <th className="py-3 pr-4 font-medium">Price</th>
                  <th className="py-3 pr-4 font-medium">Stock adjustment</th>
                  <th className="py-3 font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DEDAD1]">
                {data.products.filter((p) => p.active).map((product) => (
                  <tr key={product.id}>
                    <td className="py-3 pr-4 font-medium text-[#191817]">{product.name}</td>
                    <td className="py-3 pr-4 font-mono text-[#5C5954]">{product.sku}</td>
                    <td className="py-3 pr-4 tabular-nums">{formatMoney(product.priceCents)}</td>
                    <td className="py-3 pr-4">
                      <div className="flex flex-wrap gap-2">
                        {product.variants.slice(0, 3).map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            onClick={async () => {
                              await api.adminUpdateStock(product.id, v.id, v.stock + 5);
                              await loadOverview();
                              onCatalogChanged();
                            }}
                            className="border border-[#DEDAD1] px-2 py-1 text-[11px] hover:border-[#191817]"
                            title="Click to restock +5"
                          >
                            {v.size}: <span className="tabular-nums">{v.stock}</span> (+5)
                          </button>
                        ))}
                      </div>
                    </td>
                    <td className="py-3">
                      <button
                        type="button"
                        onClick={async () => {
                          await api.adminDeleteProduct(product.id);
                          await loadOverview();
                          onCatalogChanged();
                        }}
                        aria-label={`Archive ${product.name}`}
                        className="p-1.5 text-[#5C5954] hover:text-[#8B2E2E]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'orders' && (
        <div className="mt-8 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#DEDAD1] text-[#5C5954]">
                <th className="py-3 pr-4 font-medium">Order</th>
                <th className="py-3 pr-4 font-medium">Client</th>
                <th className="py-3 pr-4 font-medium">Total</th>
                <th className="py-3 pr-4 font-medium">Payment</th>
                <th className="py-3 font-medium">Fulfillment status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DEDAD1]">
              {data.orders.map((order) => (
                <tr key={order.id}>
                  <td className="py-3 pr-4 font-mono text-[#191817]">{order.orderNumber}</td>
                  <td className="py-3 pr-4 text-[#5C5954]">{order.customerEmail}</td>
                  <td className="py-3 pr-4 tabular-nums text-[#191817]">{formatMoney(order.totalCents)}</td>
                  <td className="py-3 pr-4 text-[#5C5954]">{order.paymentStatus.replace(/_/g, ' ')}</td>
                  <td className="py-3">
                    <select
                      aria-label={`Update status for ${order.orderNumber}`}
                      value={order.orderStatus}
                      onChange={async (e) => {
                        await api.adminUpdateOrder(order.id, { orderStatus: e.target.value });
                        await loadOverview();
                        setFeedback(`Updated ${order.orderNumber} status.`);
                      }}
                      className="h-8 border border-[#DEDAD1] bg-[#F8F7F4] px-2 text-xs"
                    >
                      <option value="confirmed">confirmed</option>
                      <option value="preparing">preparing</option>
                      <option value="shipped">shipped</option>
                      <option value="delivered">delivered</option>
                      <option value="cancellation_requested">cancellation requested</option>
                      <option value="cancelled">cancelled</option>
                      <option value="return_requested">return requested</option>
                      <option value="returned">returned</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'coupons' && (
        <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12">
          <form onSubmit={handleCreateCoupon} className="space-y-3 border border-[#DEDAD1] bg-[#F0EEE9]/60 p-6 lg:col-span-4">
            <h2 className="text-xs font-semibold tracking-[0.06em] text-[#191817]">Create coupon</h2>
            <input required value={cCode} onChange={(e) => setCCode(e.target.value.toUpperCase())} placeholder="Code (e.g. WINTER15)" className="h-10 w-full border border-[#DEDAD1] bg-[#F8F7F4] px-3 font-mono text-xs uppercase" />
            <input required value={cDesc} onChange={(e) => setCDesc(e.target.value)} placeholder="Description" className="h-10 w-full border border-[#DEDAD1] bg-[#F8F7F4] px-3 text-xs" />
            <div className="grid grid-cols-3 gap-2">
              <select value={cType} onChange={(e) => setCType(e.target.value as typeof cType)} className="h-10 border border-[#DEDAD1] bg-[#F8F7F4] px-2 text-xs">
                <option value="percent">%</option>
                <option value="fixed">USD</option>
              </select>
              <input required type="number" min="1" value={cValue} onChange={(e) => setCValue(e.target.value)} placeholder="Value" className="h-10 border border-[#DEDAD1] bg-[#F8F7F4] px-2 text-xs" />
              <input required type="number" min="0" value={cMin} onChange={(e) => setCMin(e.target.value)} placeholder="Min $" className="h-10 border border-[#DEDAD1] bg-[#F8F7F4] px-2 text-xs" />
            </div>
            <button type="submit" className="h-10 w-full bg-[#191817] text-xs font-medium text-[#F8F7F4]">
              Save coupon
            </button>
          </form>

          <div className="lg:col-span-8">
            <ul className="divide-y divide-[#DEDAD1] border-y border-[#DEDAD1] text-sm">
              {data.coupons.map((c) => (
                <li key={c.code} className="flex items-center justify-between py-4">
                  <div>
                    <p className="font-mono text-xs font-medium text-[#191817]">{c.code}</p>
                    <p className="mt-1 text-xs text-[#5C5954]">{c.description}</p>
                  </div>
                  <p className="text-xs tabular-nums text-[#5C5954]">Used {c.usageCount}×</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {tab === 'moderation' && (
        <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-2">
          <div>
            <h2 className="text-xs font-semibold tracking-[0.06em] text-[#191817]">Support requests</h2>
            <ul className="mt-4 divide-y divide-[#DEDAD1] border-y border-[#DEDAD1] text-xs">
              {data.supportRequests.map((t) => (
                <li key={t.id} className="space-y-2 py-4">
                  <div className="flex justify-between">
                    <strong className="text-[#191817]">{t.subject}</strong>
                    <select
                      value={t.status}
                      onChange={async (e) => {
                        await api.adminUpdateSupport(t.id, e.target.value as 'open' | 'in_progress' | 'resolved');
                        await loadOverview();
                      }}
                      className="border border-[#DEDAD1] bg-[#F8F7F4] px-2 py-0.5 text-[11px]"
                    >
                      <option value="open">open</option>
                      <option value="in_progress">in progress</option>
                      <option value="resolved">resolved</option>
                    </select>
                  </div>
                  <p className="text-[#5C5954]">{t.name} · {t.email}</p>
                  <p className="text-[#191817]">{t.message}</p>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-semibold tracking-[0.06em] text-[#191817]">Client reviews</h2>
            <ul className="mt-4 divide-y divide-[#DEDAD1] border-y border-[#DEDAD1] text-xs">
              {data.reviews.map((r) => (
                <li key={r.id} className="space-y-1.5 py-4">
                  <div className="flex items-center justify-between">
                    <strong className="text-[#191817]">{r.authorName} · {r.rating}/5</strong>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await api.adminModerateReview(r.id, 'approved');
                          await loadOverview();
                        }}
                        className={`underline ${r.status === 'approved' ? 'text-[#4A5240]' : 'text-[#5C5954]'}`}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.adminModerateReview(r.id, 'rejected');
                          await loadOverview();
                        }}
                        className={`underline ${r.status === 'rejected' ? 'text-[#8B2E2E]' : 'text-[#5C5954]'}`}
                      >
                        Hide
                      </button>
                    </div>
                  </div>
                  <p className="text-[#5C5954]">{r.title} — {r.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {tab === 'logs' && (
        <ul className="mt-8 divide-y divide-[#DEDAD1] border-y border-[#DEDAD1] text-xs">
          {data.auditLogs.map((log) => (
            <li key={log.id} className="flex flex-col justify-between gap-1 py-3 sm:flex-row">
              <span>
                <strong className="text-[#191817]">{log.action}</strong> · {log.details}
              </span>
              <span className="font-mono text-[#5C5954]">
                {log.actorEmail} · {log.createdAt.slice(0, 19).replace('T', ' ')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
