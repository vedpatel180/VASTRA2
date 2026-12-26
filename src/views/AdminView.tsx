import { LogOut, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AdminDescriptionDraftPanel } from '../components/AdminDescriptionDraftPanel';
import { api, getAdminToken, setAdminToken } from '../lib/api';
import { useLocale } from '../lib/locale-context';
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
  const { money } = useLocale();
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
  const [pImage, setPImage] = useState('/images/product_cashmere_overcoat_1798097181092.jpg');
  const [editingDescProduct, setEditingDescProduct] = useState<Product | null>(null);

  // Create coupon form
  const [cCode, setCCode] = useState('');
  const [cDesc, setCDesc] = useState('');
  const [cType, setCType] = useState<'percent' | 'fixed'>('percent');
  const [cValue, setCValue] = useState('15');
  const [cMin, setCMin] = useState('200');

  const compactInput =
    'h-10 border border-[#262421] bg-[#0C0C0B] px-3 text-xs text-[#F5F2EC] placeholder:text-[#8C857A] focus:border-[#C7A683] focus:outline-none';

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
    return <div className="mx-auto max-w-md px-4 py-24 text-center text-sm text-[#A49E95]">Loading console...</div>;
  }

  if (statusMode !== 'authenticated') {
    return (
      <div className="mx-auto max-w-md px-4 py-20">
        <div className="border border-[#262421] bg-[#141413] p-8">
          <ShieldCheck className="h-6 w-6 text-[#C7A683]" strokeWidth={1.5} />
          <h1 className="font-display mt-4 text-3xl font-normal text-[#F5F2EC]">
            {statusMode === 'claim_required' ? 'Set up admin access' : 'Admin sign in'}
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#A49E95]">
            {statusMode === 'claim_required'
              ? 'First-run setup: choose an administrator password (minimum 8 characters) to lock this console. Setting ADMIN_PASSCODE in environment secrets overrides this hash.'
              : 'Enter your administrator password to manage catalog inventory, orders, coupons, and audit logs.'}
          </p>

          <form onSubmit={handleClaimOrLogin} className="mt-6 space-y-4">
            <div>
              <label htmlFor="admin-pass" className="block text-xs text-[#A49E95]">
                Administrator password
              </label>
              <input
                id="admin-pass"
                type="password"
                required
                minLength={statusMode === 'claim_required' ? 8 : 1}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                className="mt-1.5 h-11 w-full border border-[#262421] bg-[#0C0C0B] px-3 text-sm text-[#F5F2EC] focus:border-[#C7A683] focus:outline-none"
              />
            </div>
            {authError && <p role="alert" className="text-xs text-[#E07A7A]">{authError}</p>}
            <button type="submit" className="h-11 w-full bg-[#F5F2EC] text-xs font-medium tracking-[0.08em] text-[#0C0C0B]">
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
      <div className="flex flex-col justify-between gap-4 border-b border-[#262421] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs text-[#C7A683]">VASTRA Management</p>
          <h1 className="font-display mt-1 text-4xl font-normal text-[#F5F2EC]">Administration console</h1>
        </div>
        <button
          type="button"
          onClick={() => {
            setAdminToken(null);
            setData(null);
            setStatusMode('login');
          }}
          className="inline-flex h-10 items-center gap-2 border border-[#262421] px-4 text-xs text-[#F5F2EC] hover:border-[#C7A683]"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Lock console</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-6 border-b border-[#262421]">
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
              tab === t.id ? 'border-b border-[#C7A683] text-[#F5F2EC]' : 'text-[#A49E95]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {feedback && <p className="mt-4 text-xs text-[#C7A683]">{feedback}</p>}

      {tab === 'overview' && (
        <div className="mt-8 space-y-10">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              { label: 'Net revenue', value: money(data.stats.revenueCents) },
              { label: 'Orders', value: String(data.stats.orderCount) },
              { label: 'Registered clients', value: String(data.stats.customerCount) },
              { label: 'Low-stock alerts', value: String(data.stats.lowStockCount) },
            ].map((kpi) => (
              <div key={kpi.label} className="border border-[#262421] bg-[#141413] p-5">
                <p className="text-xs text-[#A49E95]">{kpi.label}</p>
                <p className="font-display mt-2 text-3xl tabular-nums text-[#F5F2EC]">{kpi.value}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="border border-[#262421] bg-[#141413] p-6 lg:col-span-8">
              <h2 className="text-xs font-semibold tracking-[0.06em] text-[#F5F2EC]">Revenue by day (USD)</h2>
              <div className="mt-6 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.revenueByDay}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#262421" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#A49E95' }} stroke="#262421" />
                    <YAxis tick={{ fontSize: 11, fill: '#A49E95' }} stroke="#262421" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0C0C0B',
                        border: '1px solid #262421',
                        color: '#F5F2EC',
                        fontSize: 12,
                      }}
                      cursor={{ fill: '#1C1B19' }}
                    />
                    <Bar dataKey="revenue" fill="#C7A683" radius={[0, 0, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="border border-[#262421] bg-[#141413] p-6 lg:col-span-4">
              <h2 className="text-xs font-semibold tracking-[0.06em] text-[#F5F2EC]">Low-stock alerts</h2>
              {data.lowStockAlerts.length === 0 ? (
                <p className="mt-4 text-xs text-[#A49E95]">All variants are comfortably stocked.</p>
              ) : (
                <ul className="mt-4 divide-y divide-[#262421] text-xs">
                  {data.lowStockAlerts.slice(0, 8).map((alert) => (
                    <li key={alert.variantId} className="flex items-center justify-between gap-2 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[#F5F2EC]">{alert.productName}</p>
                        <p className="text-[#A49E95]">{alert.label}</p>
                      </div>
                      <span className="shrink-0 font-mono tabular-nums text-[#E07A7A]">{alert.stock} left</span>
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
          <form onSubmit={handleCreateProduct} className="space-y-3 border border-[#262421] bg-[#141413] p-6 lg:col-span-4">
            <h2 className="flex items-center gap-2 text-xs font-semibold tracking-[0.06em] text-[#F5F2EC]">
              <Plus className="h-3.5 w-3.5 text-[#C7A683]" />
              <span>Add product</span>
            </h2>
            <input required value={pName} onChange={(e) => setPName(e.target.value)} placeholder="Product title" className={`${compactInput} w-full`} />
            <div className="grid grid-cols-2 gap-3">
              <input required value={pSku} onChange={(e) => setPSku(e.target.value)} placeholder="SKU (VTR-XX-001)" className={`${compactInput} font-mono`} />
              <input required type="number" min="1" value={pPriceDollars} onChange={(e) => setPPriceDollars(e.target.value)} placeholder="Price USD" className={compactInput} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <select value={pGender} onChange={(e) => setPGender(e.target.value as typeof pGender)} className={compactInput}>
                <option value="women">Women</option>
                <option value="men">Men</option>
                <option value="unisex">Unisex</option>
              </select>
              <input required value={pCategory} onChange={(e) => setPCategory(e.target.value)} placeholder="Category" className={compactInput} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input required value={pCollection} onChange={(e) => setPCollection(e.target.value)} placeholder="Collection" className={compactInput} />
              <input required value={pColor} onChange={(e) => setPColor(e.target.value)} placeholder="Color name" className={compactInput} />
            </div>
            <input required value={pFabric} onChange={(e) => setPFabric(e.target.value)} placeholder="Fabric composition" className={`${compactInput} w-full`} />
            <select value={pImage} onChange={(e) => setPImage(e.target.value)} className={`${compactInput} w-full`}>
              <option value="/images/product_cashmere_overcoat_1798097181092.jpg">Outerwear: Charcoal Cashmere Coat</option>
              <option value="/images/product_olive_trench_1798097182540.jpg">Outerwear: Olive Gabardine Trench</option>
              <option value="/images/product_kael_wool_overcoat.jpg">Outerwear: Men&apos;s Charcoal Wool Overcoat</option>
              <option value="/images/product_lina_ivory_trench.jpg">Outerwear: Chalk Ivory Trench</option>
              <option value="/images/product_ivory_silk_shirt_1798097181511.jpg">Shirts: Ivory Silk Shirt</option>
              <option value="/images/hero_slide_silk_dark_1798175660382.jpg">Shirts: Champagne Cowl-Neck Silk Blouse</option>
              <option value="/images/hero_editorial_portrait_dark_1798100555206.jpg">Shirts: Raw Ivory Draped Blouse</option>
              <option value="/images/product_champagne_dress_1798097181885.jpg">Dresses: Champagne Satin Gown</option>
              <option value="/images/product_obsidian_dress_1798268976934.jpg">Dresses: Obsidian Silk Midi Dress</option>
              <option value="/images/product_linen_blazer_1798097183077.jpg">Tailoring: Warm Sand Linen Blazer</option>
              <option value="/images/product_charcoal_blazer_1798268978307.jpg">Tailoring: Charcoal Double-Breasted Blazer</option>
              <option value="/images/product_taupe_trousers_1798268978405.jpg">Trousers: Stone-Taupe Pleated Trousers</option>
              <option value="/images/product_merino_polo_1798268978058.jpg">Knitwear: Graphite Merino Knit Polo</option>
              <option value="/images/product_cashmere_sweater_1798268978817.jpg">Knitwear: Oatmeal Cashmere Turtleneck</option>
              <option value="/images/arrival_hat_dark_1798100554067.jpg">Accessories: Ivory Wool Fedora</option>
              <option value="/images/arrival_wallet_dark_1798100556001.jpg">Accessories: Mini Clasp Wallet</option>
              <option value="/images/arrival_belt_bag_dark_1798100556237.jpg">Accessories: Quilted Belt Bag</option>
              <option value="/images/arrival_loafer_dark_1798100556921.jpg">Footwear: Ivory Tassel Loafers</option>
              <option value="/images/product_chelsea_boot_1798268976705.jpg">Footwear: Espresso Chelsea Boots</option>
            </select>
            <textarea required minLength={10} rows={3} value={pDesc} onChange={(e) => setPDesc(e.target.value)} placeholder="Editorial description" className="w-full border border-[#262421] bg-[#0C0C0B] p-3 text-xs text-[#F5F2EC] placeholder:text-[#8C857A]" />
            <AdminDescriptionDraftPanel
              title={pName}
              gender={pGender}
              category={pCategory}
              collection={pCollection}
              fabric={pFabric}
              colorName={pColor}
              approveLabel="Approve & apply to form"
              onApprove={(draft) => {
                setPDesc(draft.description);
                setFeedback('Approved draft applied to the product form. Click "Publish piece" when ready.');
              }}
            />
            <button type="submit" className="h-10 w-full bg-[#F5F2EC] text-xs font-medium text-[#0C0C0B]">
              Publish piece
            </button>
          </form>

          <div className="space-y-6 overflow-x-auto lg:col-span-8">
            {editingDescProduct && (
              <div className="border border-[#262421] bg-[#141413] p-5">
                <p className="mb-3 text-xs text-[#A49E95]">
                  Drafting new editorial copy for{' '}
                  <strong className="font-medium text-[#F5F2EC]">{editingDescProduct.name}</strong> (
                  <span className="font-mono text-[#C7A683]">{editingDescProduct.sku}</span>)
                </p>
                <AdminDescriptionDraftPanel
                  title={editingDescProduct.name}
                  gender={editingDescProduct.gender}
                  category={editingDescProduct.category}
                  collection={editingDescProduct.collection}
                  fabric={editingDescProduct.fabric}
                  colorName={editingDescProduct.variants[0]?.colorName}
                  approveLabel="Approve & publish live"
                  onCancel={() => setEditingDescProduct(null)}
                  onApprove={async (draft) => {
                    await api.adminUpdateProductDescription(editingDescProduct.id, {
                      description: draft.description,
                      fitNote: draft.fitNote || undefined,
                      tags: draft.suggestedTags,
                    });
                    await loadOverview();
                    onCatalogChanged();
                    setFeedback(`Published approved description for ${editingDescProduct.name}.`);
                    setEditingDescProduct(null);
                  }}
                />
              </div>
            )}

            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#262421] text-[#A49E95]">
                  <th className="py-3 pr-4 font-medium">Piece</th>
                  <th className="py-3 pr-4 font-medium">SKU</th>
                  <th className="py-3 pr-4 font-medium">Price</th>
                  <th className="py-3 pr-4 font-medium">Stock adjustment</th>
                  <th className="py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262421]">
                {data.products.filter((p) => p.active).map((product) => (
                  <tr key={product.id}>
                    <td className="py-3 pr-4 font-medium text-[#F5F2EC]">{product.name}</td>
                    <td className="py-3 pr-4 font-mono text-[#A49E95]">{product.sku}</td>
                    <td className="py-3 pr-4 tabular-nums text-[#F5F2EC]">{money(product.priceCents)}</td>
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
                            className="border border-[#262421] px-2 py-1 text-[11px] text-[#F5F2EC] hover:border-[#C7A683]"
                            title="Click to restock +5"
                          >
                            {v.size}: <span className="tabular-nums">{v.stock}</span> (+5)
                          </button>
                        ))}
                      </div>
                    </td>
                    <td className="py-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingDescProduct(product)}
                          className="border border-[#262421] px-2 py-1 text-[11px] text-[#C7A683] hover:border-[#C7A683]"
                        >
                          Draft copy
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.adminDeleteProduct(product.id);
                            await loadOverview();
                            onCatalogChanged();
                          }}
                          aria-label={`Archive ${product.name}`}
                          className="p-1.5 text-[#A49E95] hover:text-[#E07A7A]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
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
              <tr className="border-b border-[#262421] text-[#A49E95]">
                <th className="py-3 pr-4 font-medium">Order</th>
                <th className="py-3 pr-4 font-medium">Client</th>
                <th className="py-3 pr-4 font-medium">Total</th>
                <th className="py-3 pr-4 font-medium">Payment</th>
                <th className="py-3 font-medium">Fulfillment status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262421]">
              {data.orders.map((order) => (
                <tr key={order.id}>
                  <td className="py-3 pr-4 font-mono text-[#C7A683]">{order.orderNumber}</td>
                  <td className="py-3 pr-4 text-[#A49E95]">{order.customerEmail}</td>
                  <td className="py-3 pr-4 tabular-nums text-[#F5F2EC]">{money(order.totalCents)}</td>
                  <td className="py-3 pr-4 text-[#A49E95]">{order.paymentStatus.replace(/_/g, ' ')}</td>
                  <td className="py-3">
                    <select
                      aria-label={`Update status for ${order.orderNumber}`}
                      value={order.orderStatus}
                      onChange={async (e) => {
                        await api.adminUpdateOrder(order.id, { orderStatus: e.target.value });
                        await loadOverview();
                        setFeedback(`Updated ${order.orderNumber} status.`);
                      }}
                      className="h-8 border border-[#262421] bg-[#141413] px-2 text-xs text-[#F5F2EC]"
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
          <form onSubmit={handleCreateCoupon} className="space-y-3 border border-[#262421] bg-[#141413] p-6 lg:col-span-4">
            <h2 className="text-xs font-semibold tracking-[0.06em] text-[#F5F2EC]">Create coupon</h2>
            <input required value={cCode} onChange={(e) => setCCode(e.target.value.toUpperCase())} placeholder="Code (e.g. WINTER15)" className={`${compactInput} w-full font-mono uppercase`} />
            <input required value={cDesc} onChange={(e) => setCDesc(e.target.value)} placeholder="Description" className={`${compactInput} w-full`} />
            <div className="grid grid-cols-3 gap-2">
              <select value={cType} onChange={(e) => setCType(e.target.value as typeof cType)} className={compactInput}>
                <option value="percent">%</option>
                <option value="fixed">USD</option>
              </select>
              <input required type="number" min="1" value={cValue} onChange={(e) => setCValue(e.target.value)} placeholder="Value" className={compactInput} />
              <input required type="number" min="0" value={cMin} onChange={(e) => setCMin(e.target.value)} placeholder="Min $" className={compactInput} />
            </div>
            <button type="submit" className="h-10 w-full bg-[#F5F2EC] text-xs font-medium text-[#0C0C0B]">
              Save coupon
            </button>
          </form>

          <div className="lg:col-span-8">
            <ul className="divide-y divide-[#262421] border-y border-[#262421] text-sm">
              {data.coupons.map((c) => (
                <li key={c.code} className="flex items-center justify-between py-4">
                  <div>
                    <p className="font-mono text-xs font-medium text-[#C7A683]">{c.code}</p>
                    <p className="mt-1 text-xs text-[#A49E95]">{c.description}</p>
                  </div>
                  <p className="text-xs tabular-nums text-[#A49E95]">Used {c.usageCount}×</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {tab === 'moderation' && (
        <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-2">
          <div>
            <h2 className="text-xs font-semibold tracking-[0.06em] text-[#F5F2EC]">Support requests</h2>
            <ul className="mt-4 divide-y divide-[#262421] border-y border-[#262421] text-xs">
              {data.supportRequests.map((t) => (
                <li key={t.id} className="space-y-2 py-4">
                  <div className="flex justify-between">
                    <strong className="text-[#F5F2EC]">{t.subject}</strong>
                    <select
                      value={t.status}
                      onChange={async (e) => {
                        await api.adminUpdateSupport(t.id, e.target.value as 'open' | 'in_progress' | 'resolved');
                        await loadOverview();
                      }}
                      className="border border-[#262421] bg-[#141413] px-2 py-0.5 text-[11px] text-[#F5F2EC]"
                    >
                      <option value="open">open</option>
                      <option value="in_progress">in progress</option>
                      <option value="resolved">resolved</option>
                    </select>
                  </div>
                  <p className="text-[#A49E95]">{t.name} · {t.email}</p>
                  <p className="text-[#F5F2EC]">{t.message}</p>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-semibold tracking-[0.06em] text-[#F5F2EC]">Client reviews</h2>
            <ul className="mt-4 divide-y divide-[#262421] border-y border-[#262421] text-xs">
              {data.reviews.map((r) => (
                <li key={r.id} className="space-y-1.5 py-4">
                  <div className="flex items-center justify-between">
                    <strong className="text-[#F5F2EC]">{r.authorName} · {r.rating}/5</strong>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await api.adminModerateReview(r.id, 'approved');
                          await loadOverview();
                        }}
                        className={`underline ${r.status === 'approved' ? 'text-[#C7A683]' : 'text-[#A49E95]'}`}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.adminModerateReview(r.id, 'rejected');
                          await loadOverview();
                        }}
                        className={`underline ${r.status === 'rejected' ? 'text-[#E07A7A]' : 'text-[#A49E95]'}`}
                      >
                        Hide
                      </button>
                    </div>
                  </div>
                  <p className="text-[#A49E95]">{r.title} — {r.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {tab === 'logs' && (
        <ul className="mt-8 divide-y divide-[#262421] border-y border-[#262421] text-xs">
          {data.auditLogs.map((log) => (
            <li key={log.id} className="flex flex-col justify-between gap-1 py-3 sm:flex-row">
              <span className="text-[#F5F2EC]">
                <strong className="text-[#C7A683]">{log.action}</strong> · {log.details}
              </span>
              <span className="font-mono text-[#A49E95]">
                {log.actorEmail} · {log.createdAt.slice(0, 19).replace('T', ' ')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

