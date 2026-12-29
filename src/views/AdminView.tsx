import { ImagePlus, Link2, LogOut, Pencil, Plus, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AdminDescriptionDraftPanel } from '../components/AdminDescriptionDraftPanel';
import { AdminAuctionPanel } from '../components/AdminAuctionPanel';
import { AdminCommunityPanel } from '../components/AdminCommunityPanel';
import { normalizeImageSrc, ProductImage } from '../components/ProductImage';
import { api, getAdminToken, setAdminToken } from '../lib/api';
import { useLocale } from '../lib/locale-context';
import type { AuditLog, Coupon, Order, Product, ReturnRequest, Review, SupportRequest, UserProfile } from '../types';

interface AdminViewProps {
  onCatalogChanged: () => void;
}

const STUDIO_CATEGORY_OPTIONS = [
  'Outerwear',
  'Shirts',
  'Dresses',
  'Tailoring',
  'Trousers',
  'Knitwear',
  'Accessories',
  'Footwear',
] as const;

const STUDIO_IMAGE_PRESETS = [
  { value: '/images/product_cashmere_overcoat_1798097181092.jpg', label: 'Outerwear: Charcoal Cashmere Coat' },
  { value: '/images/product_olive_trench_1798097182540.jpg', label: 'Outerwear: Olive Gabardine Trench' },
  { value: '/images/product_kael_wool_overcoat.jpg', label: "Outerwear: Men's Charcoal Wool Overcoat" },
  { value: '/images/product_lina_ivory_trench.jpg', label: 'Outerwear: Chalk Ivory Trench' },
  { value: '/images/product_ivory_silk_shirt_1798097181511.jpg', label: 'Shirts: Ivory Silk Shirt' },
  { value: '/images/hero_slide_silk_dark_1798175660382.jpg', label: 'Shirts: Champagne Cowl-Neck Silk Blouse' },
  { value: '/images/hero_editorial_portrait_dark_1798100555206.jpg', label: 'Shirts: Raw Ivory Draped Blouse' },
  { value: '/images/product_champagne_dress_1798097181885.jpg', label: 'Dresses: Champagne Satin Gown' },
  { value: '/images/product_obsidian_dress_1798268976934.jpg', label: 'Dresses: Obsidian Silk Midi Dress' },
  { value: '/images/product_linen_blazer_1798097183077.jpg', label: 'Tailoring: Warm Sand Linen Blazer' },
  { value: '/images/product_charcoal_blazer_1798268978307.jpg', label: 'Tailoring: Charcoal Double-Breasted Blazer' },
  { value: '/images/product_taupe_trousers_1798268978405.jpg', label: 'Trousers: Stone-Taupe Pleated Trousers' },
  { value: '/images/product_merino_polo_1798268978058.jpg', label: 'Knitwear: Graphite Merino Knit Polo' },
  { value: '/images/product_cashmere_sweater_1798268978817.jpg', label: 'Knitwear: Oatmeal Cashmere Turtleneck' },
  { value: '/images/arrival_hat_dark_1798100554067.jpg', label: 'Accessories: Ivory Wool Fedora' },
  { value: '/images/arrival_wallet_dark_1798100556001.jpg', label: 'Accessories: Mini Clasp Wallet' },
  { value: '/images/arrival_belt_bag_dark_1798100556237.jpg', label: 'Accessories: Quilted Belt Bag' },
  { value: '/images/arrival_loafer_dark_1798100556921.jpg', label: 'Footwear: Ivory Tassel Loafers' },
  { value: '/images/product_chelsea_boot_1798268976705.jpg', label: 'Footwear: Espresso Chelsea Boots' },
];

const SIZE_PRESETS = [
  { label: 'XS–L', value: 'XS, S, M, L' },
  { label: 'S–XL', value: 'S, M, L, XL' },
  { label: 'EU Shoes', value: '39, 40, 41, 42, 43' },
  { label: 'One Size', value: 'OS' },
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
    if (!ctx) {
      throw new Error('Canvas compression unavailable in this browser.');
    }
    ctx.drawImage(img, 0, 0, width, height);

    let dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    if (dataUrl.length > 380_000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.65);
    }
    if (dataUrl.length > 430_000) {
      throw new Error('Image file is still too large after compression. Choose a smaller photo.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(rawUrl);
  }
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
  const [tab, setTab] = useState<'overview' | 'products' | 'orders' | 'auctions' | 'battle' | 'swap' | 'coupons' | 'moderation' | 'logs'>('overview');
  const [feedback, setFeedback] = useState('');
  const [feedbackIsError, setFeedbackIsError] = useState(false);

  const productTitleInputRef = useRef<HTMLInputElement | null>(null);
  const addFormRef = useRef<HTMLFormElement | null>(null);

  // Create product form
  const [pName, setPName] = useState('');
  const [pSku, setPSku] = useState('');
  const [pGender, setPGender] = useState<'women' | 'men' | 'unisex'>('women');
  const [pCategoryPreset, setPCategoryPreset] = useState<string>('Outerwear');
  const [pCustomCategory, setPCustomCategory] = useState('');
  const [pCollection, setPCollection] = useState('Atelier Winter');
  const [pPriceDollars, setPPriceDollars] = useState('450');
  const [pCompareAtDollars, setPCompareAtDollars] = useState('');
  const [pFabric, setPFabric] = useState('100% Virgin Wool');
  const [pOrigin, setPOrigin] = useState('Made in Italy');
  const [pCare, setPCare] = useState('Dry clean only');
  const [pFitNote, setPFitNote] = useState('Tailored architectural fit.');
  const [pDesc, setPDesc] = useState('');
  const [pColor, setPColor] = useState('Charcoal');
  const [pColorHex, setPColorHex] = useState('#2C2B29');
  const [pSizesText, setPSizesText] = useState('XS, S, M, L');
  const [pInitialStock, setPInitialStock] = useState('12');
  const [pIsNew, setPIsNew] = useState(true);
  const [pIsFeatured, setPIsFeatured] = useState(false);
  const [pIsTrending, setPIsTrending] = useState(false);
  const [pImageMode, setPImageMode] = useState<'studio' | 'upload' | 'url'>('studio');
  const [pImage, setPImage] = useState('/images/product_cashmere_overcoat_1798097181092.jpg');
  const [pImageUploadName, setPImageUploadName] = useState('');
  const [pSubmitting, setPSubmitting] = useState(false);

  // Inline editing in products table
  const [editingDescProduct, setEditingDescProduct] = useState<Product | null>(null);
  const [editingPriceProductId, setEditingPriceProductId] = useState<string | null>(null);
  const [editPriceDollars, setEditPriceDollars] = useState('');
  const [editCompareDollars, setEditCompareDollars] = useState('');

  // Create coupon form
  const [cCode, setCCode] = useState('');
  const [cDesc, setCDesc] = useState('');
  const [cType, setCType] = useState<'percent' | 'fixed'>('percent');
  const [cValue, setCValue] = useState('15');
  const [cMin, setCMin] = useState('20');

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

  const openAddProductForm = () => {
    setTab('products');
    setFeedback('');
    setFeedbackIsError(false);
    window.setTimeout(() => {
      addFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      productTitleInputRef.current?.focus();
    }, 60);
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback('');
    setFeedbackIsError(false);
    if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) {
      setFeedback('Please choose a JPEG, PNG, or WebP product image.');
      setFeedbackIsError(true);
      return;
    }
    try {
      const compressed = await compressImageFileToDataUrl(file);
      setPImage(compressed);
      setPImageUploadName(file.name);
      setPImageMode('upload');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to process image upload.');
      setFeedbackIsError(true);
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

  const resolvedCategory = pCategoryPreset === '__custom__' ? pCustomCategory.trim() : pCategoryPreset;
  const parsedPriceCents = Math.round(Number(pPriceDollars) * 100);
  const parsedCompareAtCents =
    pCompareAtDollars.trim() && Number(pCompareAtDollars) > Number(pPriceDollars)
      ? Math.round(Number(pCompareAtDollars) * 100)
      : null;

  const handleCreateProduct = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback('');
    setFeedbackIsError(false);

    if (!resolvedCategory || resolvedCategory.length < 2) {
      setFeedback('Please choose or enter a category name.');
      setFeedbackIsError(true);
      return;
    }
    if (!Number.isFinite(parsedPriceCents) || parsedPriceCents < 100) {
      setFeedback('Please enter a valid price of at least $1.00 USD.');
      setFeedbackIsError(true);
      return;
    }
    const cleanImage = normalizeImageSrc(pImage);
    if (!cleanImage) {
      setFeedback('Please choose a studio image, upload a photo, or enter a valid image URL.');
      setFeedbackIsError(true);
      return;
    }

    const sizes = pSizesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const stockVal = Math.max(0, Math.min(1000, Math.round(Number(pInitialStock) || 0)));

    setPSubmitting(true);
    try {
      await api.adminCreateProduct({
        name: pName.trim(),
        sku: pSku.trim().toUpperCase(),
        gender: pGender,
        category: resolvedCategory,
        collection: pCollection.trim(),
        priceCents: parsedPriceCents,
        compareAtCents: parsedCompareAtCents,
        fabric: pFabric.trim(),
        origin: pOrigin.trim() || 'Made in Italy',
        care: pCare.trim() || 'Dry clean only',
        fitNote: pFitNote.trim() || 'Tailored architectural fit.',
        description: pDesc.trim(),
        colorName: pColor.trim() || 'Charcoal',
        colorHex: /^#[0-9a-fA-F]{6}$/.test(pColorHex.trim()) ? pColorHex.trim().toUpperCase() : '#2C2B29',
        sizes: sizes.length > 0 ? sizes : ['S', 'M', 'L'],
        initialStock: stockVal,
        isNew: pIsNew,
        isFeatured: pIsFeatured,
        isTrending: pIsTrending,
        isSale: Boolean(parsedCompareAtCents),
        image: cleanImage,
      });
      setPName('');
      setPSku('');
      setPCompareAtDollars('');
      setPDesc('');
      setPImageUploadName('');
      await loadOverview();
      onCatalogChanged();
      setFeedback('Product published to live catalog.');
      setFeedbackIsError(false);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to create product.');
      setFeedbackIsError(true);
    } finally {
      setPSubmitting(false);
    }
  };

  const handleSaveInlinePrice = async (product: Product) => {
    setFeedback('');
    setFeedbackIsError(false);
    const nextPriceCents = Math.round(Number(editPriceDollars) * 100);
    if (!Number.isFinite(nextPriceCents) || nextPriceCents < 100) {
      setFeedback('Enter a valid price of at least $1.00 USD.');
      setFeedbackIsError(true);
      return;
    }
    const nextCompareCents =
      editCompareDollars.trim() && Number(editCompareDollars) > Number(editPriceDollars)
        ? Math.round(Number(editCompareDollars) * 100)
        : null;
    try {
      await api.adminUpdateProduct(product.id, {
        priceCents: nextPriceCents,
        compareAtCents: nextCompareCents,
        isSale: Boolean(nextCompareCents),
      });
      setEditingPriceProductId(null);
      await loadOverview();
      onCatalogChanged();
      setFeedback(`Updated price for ${product.name}.`);
      setFeedbackIsError(false);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to update price.');
      setFeedbackIsError(true);
    }
  };

  const handleCreateCoupon = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback('');
    setFeedbackIsError(false);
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
      setFeedbackIsError(true);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-8 lg:px-12">
      <div className="flex flex-col justify-between gap-4 border-b border-[#262421] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs text-[#C7A683]">VASTRA Management</p>
          <h1 className="font-display mt-1 text-4xl font-normal text-[#F5F2EC]">Administration console</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={openAddProductForm}
            className="inline-flex h-10 items-center gap-2 bg-[#F5F2EC] px-4 text-xs font-medium tracking-[0.04em] text-[#0C0C0B] transition-colors hover:bg-[#DDD7CC]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add product</span>
          </button>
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
      </div>

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-6 border-b border-[#262421]">
        {[
          { id: 'overview', label: 'Overview' },
          { id: 'products', label: `Products (${data.stats.productCount})` },
          { id: 'orders', label: `Orders (${data.stats.orderCount})` },
          { id: 'auctions', label: 'Auctions' },
          { id: 'battle', label: 'Fashion Battle' },
          { id: 'swap', label: 'Fashion Swap' },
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
              setFeedbackIsError(false);
            }}
            className={`pb-3 text-xs font-medium tracking-[0.04em] ${
              tab === t.id ? 'border-b border-[#C7A683] text-[#F5F2EC]' : 'text-[#A49E95]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {feedback && (
        <p
          id="admin-feedback"
          role={feedbackIsError ? 'alert' : 'status'}
          className={`mt-4 text-xs ${feedbackIsError ? 'text-[#E07A7A]' : 'text-[#C7A683]'}`}
        >
          {feedback}
        </p>
      )}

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
          <form
            id="admin-add-product-form"
            ref={addFormRef}
            onSubmit={handleCreateProduct}
            className="space-y-4 border border-[#262421] bg-[#141413] p-6 lg:col-span-5"
          >
            <div className="flex items-center justify-between border-b border-[#262421] pb-3">
              <h2 className="flex items-center gap-2 text-xs font-semibold tracking-[0.06em] text-[#F5F2EC]">
                <Plus className="h-3.5 w-3.5 text-[#C7A683]" />
                <span>Add new product</span>
              </h2>
              <span className="text-[11px] text-[#A49E95]">Publishes live to storefront</span>
            </div>

            <div>
              <label htmlFor="admin-product-title" className="mb-1 block text-[11px] text-[#A49E95]">
                Product title *
              </label>
              <input
                id="admin-product-title"
                ref={productTitleInputRef}
                required
                minLength={3}
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                placeholder="e.g. Merino Wool Double Coat"
                className={`${compactInput} w-full`}
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="admin-product-sku" className="mb-1 block text-[11px] text-[#A49E95]">
                  SKU *
                </label>
                <input
                  id="admin-product-sku"
                  required
                  minLength={3}
                  value={pSku}
                  onChange={(e) => setPSku(e.target.value.toUpperCase())}
                  placeholder="VTR-OW-204"
                  className={`${compactInput} w-full font-mono uppercase`}
                />
              </div>
              <div>
                <label htmlFor="admin-product-price" className="mb-1 block text-[11px] text-[#A49E95]">
                  Price (USD) *
                </label>
                <input
                  id="admin-product-price"
                  required
                  type="number"
                  step="0.01"
                  min="1"
                  value={pPriceDollars}
                  onChange={(e) => setPPriceDollars(e.target.value)}
                  placeholder="450"
                  className={`${compactInput} w-full tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="admin-product-compare-price" className="mb-1 block text-[11px] text-[#A49E95]">
                  Compare at ($)
                </label>
                <input
                  id="admin-product-compare-price"
                  type="number"
                  step="0.01"
                  min="1"
                  value={pCompareAtDollars}
                  onChange={(e) => setPCompareAtDollars(e.target.value)}
                  placeholder="Optional"
                  className={`${compactInput} w-full tabular-nums`}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="admin-product-gender" className="mb-1 block text-[11px] text-[#A49E95]">
                  Department *
                </label>
                <select
                  id="admin-product-gender"
                  value={pGender}
                  onChange={(e) => setPGender(e.target.value as typeof pGender)}
                  className={`${compactInput} w-full`}
                >
                  <option value="women">Women</option>
                  <option value="men">Men</option>
                  <option value="unisex">Unisex</option>
                </select>
              </div>
              <div>
                <label htmlFor="admin-product-category" className="mb-1 block text-[11px] text-[#A49E95]">
                  Category *
                </label>
                <select
                  id="admin-product-category"
                  value={pCategoryPreset}
                  onChange={(e) => setPCategoryPreset(e.target.value)}
                  className={`${compactInput} w-full`}
                >
                  {STUDIO_CATEGORY_OPTIONS.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                  <option value="__custom__">Custom category...</option>
                </select>
              </div>
            </div>

            {pCategoryPreset === '__custom__' && (
              <div>
                <label htmlFor="admin-product-custom-category" className="mb-1 block text-[11px] text-[#A49E95]">
                  Custom category name *
                </label>
                <input
                  id="admin-product-custom-category"
                  required
                  value={pCustomCategory}
                  onChange={(e) => setPCustomCategory(e.target.value)}
                  placeholder="e.g. Eveningwear"
                  className={`${compactInput} w-full`}
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="admin-product-collection" className="mb-1 block text-[11px] text-[#A49E95]">
                  Collection *
                </label>
                <input
                  id="admin-product-collection"
                  required
                  value={pCollection}
                  onChange={(e) => setPCollection(e.target.value)}
                  placeholder="Atelier Winter"
                  className={`${compactInput} w-full`}
                />
              </div>
              <div>
                <label htmlFor="admin-product-color" className="mb-1 block text-[11px] text-[#A49E95]">
                  Color & Swatch *
                </label>
                <div className="flex gap-2">
                  <input
                    id="admin-product-color"
                    required
                    value={pColor}
                    onChange={(e) => setPColor(e.target.value)}
                    placeholder="Charcoal"
                    className={`${compactInput} min-w-0 flex-1`}
                  />
                  <input
                    type="color"
                    aria-label="Color swatch"
                    value={pColorHex}
                    onChange={(e) => setPColorHex(e.target.value.toUpperCase())}
                    className="h-10 w-10 shrink-0 cursor-pointer border border-[#262421] bg-[#0C0C0B] p-1"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 items-start gap-3">
              <div className="col-span-2">
                <label htmlFor="admin-product-sizes" className="mb-1 block text-[11px] text-[#A49E95]">
                  Sizes (comma-separated) *
                </label>
                <input
                  id="admin-product-sizes"
                  required
                  value={pSizesText}
                  onChange={(e) => setPSizesText(e.target.value)}
                  placeholder="XS, S, M, L"
                  className={`${compactInput} w-full`}
                />
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {SIZE_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setPSizesText(preset.value)}
                      className="whitespace-nowrap border border-[#262421] px-2 py-0.5 text-[10px] text-[#A49E95] hover:border-[#C7A683] hover:text-[#F5F2EC]"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label htmlFor="admin-product-stock" className="mb-1 block text-[11px] text-[#A49E95]">
                  Stock / size *
                </label>
                <input
                  id="admin-product-stock"
                  required
                  type="number"
                  min="0"
                  max="1000"
                  value={pInitialStock}
                  onChange={(e) => setPInitialStock(e.target.value)}
                  className={`${compactInput} w-full tabular-nums`}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="admin-product-fabric" className="mb-1 block text-[11px] text-[#A49E95]">
                  Fabric composition *
                </label>
                <input
                  id="admin-product-fabric"
                  required
                  value={pFabric}
                  onChange={(e) => setPFabric(e.target.value)}
                  placeholder="100% Virgin Wool"
                  className={`${compactInput} w-full`}
                />
              </div>
              <div>
                <label htmlFor="admin-product-origin" className="mb-1 block text-[11px] text-[#A49E95]">
                  Origin
                </label>
                <input
                  id="admin-product-origin"
                  value={pOrigin}
                  onChange={(e) => setPOrigin(e.target.value)}
                  placeholder="Made in Italy"
                  className={`${compactInput} w-full`}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="admin-product-care" className="mb-1 block text-[11px] text-[#A49E95]">
                  Care instructions
                </label>
                <input
                  id="admin-product-care"
                  value={pCare}
                  onChange={(e) => setPCare(e.target.value)}
                  placeholder="Dry clean only"
                  className={`${compactInput} w-full`}
                />
              </div>
              <div>
                <label htmlFor="admin-product-fit" className="mb-1 block text-[11px] text-[#A49E95]">
                  Fit note
                </label>
                <input
                  id="admin-product-fit"
                  value={pFitNote}
                  onChange={(e) => setPFitNote(e.target.value)}
                  placeholder="Tailored architectural fit."
                  className={`${compactInput} w-full`}
                />
              </div>
            </div>

            {/* Product Image Picker & Live Preview */}
            <div className="border border-[#262421] bg-[#0C0C0B] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
                <span className="text-[11px] font-medium text-[#F5F2EC]">Product photography</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPImageMode('studio')}
                    className={`inline-flex items-center gap-1 border px-2 py-1 text-[10px] ${
                      pImageMode === 'studio'
                        ? 'border-[#C7A683] text-[#C7A683]'
                        : 'border-[#262421] text-[#A49E95] hover:text-[#F5F2EC]'
                    }`}
                  >
                    <ImagePlus className="h-3 w-3" />
                    <span>Studio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPImageMode('upload')}
                    className={`inline-flex items-center gap-1 border px-2 py-1 text-[10px] ${
                      pImageMode === 'upload'
                        ? 'border-[#C7A683] text-[#C7A683]'
                        : 'border-[#262421] text-[#A49E95] hover:text-[#F5F2EC]'
                    }`}
                  >
                    <Upload className="h-3 w-3" />
                    <span>Upload</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPImageMode('url')}
                    className={`inline-flex items-center gap-1 border px-2 py-1 text-[10px] ${
                      pImageMode === 'url'
                        ? 'border-[#C7A683] text-[#C7A683]'
                        : 'border-[#262421] text-[#A49E95] hover:text-[#F5F2EC]'
                    }`}
                  >
                    <Link2 className="h-3 w-3" />
                    <span>URL</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-[76px_1fr] items-start gap-3">
                <div className="aspect-[3/4] w-[76px] overflow-hidden border border-[#262421] bg-[#141413]">
                  <ProductImage
                    src={pImage}
                    alt={pName || 'Product preview'}
                    objectPosition={
                      resolvedCategory === 'Accessories' || resolvedCategory === 'Footwear' ? '50% 50%' : '50% 18%'
                    }
                  />
                </div>
                <div className="min-w-0 space-y-2">
                  {pImageMode === 'studio' && (
                    <select
                      aria-label="Choose studio photograph"
                      value={pImage.startsWith('/images/') ? pImage : STUDIO_IMAGE_PRESETS[0].value}
                      onChange={(e) => {
                        setPImage(e.target.value);
                        setPImageUploadName('');
                      }}
                      className={`${compactInput} w-full`}
                    >
                      {STUDIO_IMAGE_PRESETS.map((preset) => (
                        <option key={preset.value} value={preset.value}>
                          {preset.label}
                        </option>
                      ))}
                    </select>
                  )}

                  {pImageMode === 'upload' && (
                    <div className="space-y-1.5">
                      <label className="flex h-10 cursor-pointer items-center justify-center gap-2 border border-dashed border-[#262421] bg-[#141413] px-3 text-xs text-[#F5F2EC] hover:border-[#C7A683]">
                        <Upload className="h-3.5 w-3.5 text-[#C7A683]" />
                        <span className="truncate">{pImageUploadName || 'Select JPEG, PNG, or WebP'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(e) => void handleFileUpload(e)}
                          className="sr-only"
                        />
                      </label>
                      <p className="text-[10px] text-[#A49E95]">
                        Automatically resized &amp; compressed for fast Vercel delivery.
                      </p>
                    </div>
                  )}

                  {pImageMode === 'url' && (
                    <input
                      type="text"
                      value={pImage}
                      onChange={(e) => setPImage(e.target.value)}
                      placeholder="/images/product_...jpg or https://..."
                      className={`${compactInput} w-full`}
                    />
                  )}

                  <div className="flex items-center justify-between text-[11px] text-[#A49E95]">
                    <span className="truncate">{pName || 'Untitled piece'}</span>
                    <span className="shrink-0 tabular-nums text-[#F5F2EC]">
                      {Number.isFinite(parsedPriceCents) && parsedPriceCents > 0
                        ? money(parsedPriceCents)
                        : '$0.00'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Merchandising flags */}
            <div className="flex flex-wrap gap-4 pt-1 text-xs text-[#F5F2EC]">
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={pIsNew}
                  onChange={(e) => setPIsNew(e.target.checked)}
                  className="accent-[#C7A683]"
                />
                <span>New arrival</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={pIsFeatured}
                  onChange={(e) => setPIsFeatured(e.target.checked)}
                  className="accent-[#C7A683]"
                />
                <span>Featured</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={pIsTrending}
                  onChange={(e) => setPIsTrending(e.target.checked)}
                  className="accent-[#C7A683]"
                />
                <span>Trending</span>
              </label>
            </div>

            <div>
              <label htmlFor="admin-product-description" className="mb-1 block text-[11px] text-[#A49E95]">
                Editorial description (min 10 chars) *
              </label>
              <textarea
                id="admin-product-description"
                required
                minLength={10}
                rows={3}
                value={pDesc}
                onChange={(e) => setPDesc(e.target.value)}
                placeholder="Describe silhouette, drape, hand-feel, and tailoring details..."
                className="w-full border border-[#262421] bg-[#0C0C0B] p-3 text-xs text-[#F5F2EC] placeholder:text-[#8C857A] focus:border-[#C7A683] focus:outline-none"
              />
            </div>

            <AdminDescriptionDraftPanel
              title={pName}
              gender={pGender}
              category={resolvedCategory || 'Outerwear'}
              collection={pCollection}
              fabric={pFabric}
              colorName={pColor}
              approveLabel="Approve & apply to form"
              onApprove={(draft) => {
                setPDesc(draft.description);
                if (draft.fitNote) setPFitNote(draft.fitNote);
                setFeedback('Approved draft applied to the product form. Click "Publish piece" when ready.');
                setFeedbackIsError(false);
              }}
            />
            <button
              type="submit"
              disabled={pSubmitting}
              className="h-10 w-full bg-[#F5F2EC] text-xs font-medium tracking-[0.06em] text-[#0C0C0B] transition-colors hover:bg-[#DDD7CC] disabled:opacity-50"
            >
              {pSubmitting ? 'Publishing...' : 'Publish piece'}
            </button>
          </form>

          <div className="space-y-6 overflow-x-auto lg:col-span-7">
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
                    setFeedbackIsError(false);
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
                {data.products.filter((p) => p.active).map((product) => {
                  const isEditingPrice = editingPriceProductId === product.id;
                  return (
                    <tr key={product.id}>
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-3">
                          <div className="h-[52px] w-[40px] shrink-0 overflow-hidden border border-[#262421] bg-[#141413]">
                            <ProductImage
                              src={product.images[0] || ''}
                              alt={product.name}
                              objectPosition={product.objectPosition}
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="font-medium text-[#F5F2EC]">{product.name}</p>
                            <p className="text-[11px] text-[#A49E95]">
                              {product.category} · {product.gender}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 font-mono text-[#A49E95]">{product.sku}</td>
                      <td className="py-3 pr-4 tabular-nums text-[#F5F2EC]">
                        {isEditingPrice ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <input
                              type="number"
                              step="0.01"
                              min="1"
                              aria-label={`Price USD for ${product.name}`}
                              value={editPriceDollars}
                              onChange={(e) => setEditPriceDollars(e.target.value)}
                              className="h-8 w-20 border border-[#262421] bg-[#0C0C0B] px-2 text-xs text-[#F5F2EC]"
                            />
                            <input
                              type="number"
                              step="0.01"
                              min="1"
                              aria-label={`Compare at USD for ${product.name}`}
                              value={editCompareDollars}
                              onChange={(e) => setEditCompareDollars(e.target.value)}
                              placeholder="Compare"
                              className="h-8 w-20 border border-[#262421] bg-[#0C0C0B] px-2 text-xs text-[#F5F2EC]"
                            />
                            <button
                              type="button"
                              onClick={() => void handleSaveInlinePrice(product)}
                              className="bg-[#F5F2EC] px-2 py-1 text-[11px] font-medium text-[#0C0C0B]"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingPriceProductId(null)}
                              className="border border-[#262421] px-2 py-1 text-[11px] text-[#A49E95]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 whitespace-nowrap">
                            <div>
                              <span>{money(product.priceCents)}</span>
                              {product.compareAtCents && product.compareAtCents > product.priceCents && (
                                <span className="ml-1.5 text-[11px] text-[#A49E95] line-through">
                                  {money(product.compareAtCents)}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              aria-label={`Edit price for ${product.name}`}
                              onClick={() => {
                                setEditingPriceProductId(product.id);
                                setEditPriceDollars((product.priceCents / 100).toString());
                                setEditCompareDollars(
                                  product.compareAtCents ? (product.compareAtCents / 100).toString() : '',
                                );
                              }}
                              className="p-1 text-[#A49E95] hover:text-[#C7A683]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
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
                              className="whitespace-nowrap border border-[#262421] px-2 py-1 text-[11px] text-[#F5F2EC] hover:border-[#C7A683]"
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
                            className="whitespace-nowrap border border-[#262421] px-2 py-1 text-[11px] text-[#C7A683] hover:border-[#C7A683]"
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
                  );
                })}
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

      {tab === 'auctions' && <AdminAuctionPanel />}

      {(tab === 'battle' || tab === 'swap') && (
        <div className="mt-8">
          <AdminCommunityPanel
            mode={tab}
            customers={data.customers}
            onRefreshCustomers={() => void loadOverview()}
          />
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

