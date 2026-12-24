import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ProductCard } from '../components/ProductCard';
import { ProductImage } from '../components/ProductImage';
import { useLocale } from '../lib/locale-context';
import type { PageRoute, Product } from '../types';

const HERO_PORTRAIT = '/src/assets/images/hero_editorial_portrait_dark_1798100555206.jpg';
const ATELIER_IMG = '/src/assets/images/product_olive_trench_1798097182540.jpg';

const NEW_ARRIVAL_STRIP_FALLBACKS = [
  {
    id: 'vtr-hat-10',
    label: 'Classic Hat',
    image: '/src/assets/images/arrival_hat_dark_1798100554067.jpg',
  },
  {
    id: 'vtr-wallet-11',
    label: 'Mini Wallet',
    image: '/src/assets/images/arrival_wallet_dark_1798100556001.jpg',
  },
  {
    id: 'vtr-beltbag-12',
    label: 'Belt Bag',
    image: '/src/assets/images/arrival_belt_bag_dark_1798100556237.jpg',
  },
  {
    id: 'vtr-loafer-13',
    label: 'Shoes',
    image: '/src/assets/images/arrival_loafer_dark_1798100556921.jpg',
  },
];

const COLLECTIONS = [
  {
    name: 'Atelier Winter',
    season: 'Autumn / Winter 2026',
    description: 'Double-faced Italian cashmere and brushed melton wool outerwear.',
    image: '/src/assets/images/product_cashmere_overcoat_1798097181092.jpg',
    position: '50% 18%',
  },
  {
    name: 'Monolith Essentials',
    season: 'Permanent Edition',
    description: '22-momme mulberry silk shirting, extra-fine merino, and pleated wool.',
    image: '/src/assets/images/product_ivory_silk_shirt_1798097181511.jpg',
    position: '50% 18%',
  },
  {
    name: 'Evening Quietude',
    season: 'Capsule Edition',
    description: 'Bias-cut champagne silk satin and luminous architectural tailoring.',
    image: '/src/assets/images/product_champagne_dress_1798097181885.jpg',
    position: '50% 15%',
  },
];

interface HomeViewProps {
  products: Product[];
  wishlist: string[];
  onNavigate: (route: PageRoute, collection?: string) => void;
  onOpenProduct: (product: Product) => void;
  onToggleWishlist: (productId: string) => void;
  onQuickAdd: (productId: string, variantId: string) => void;
}

export function HomeView({
  products,
  wishlist,
  onNavigate,
  onOpenProduct,
  onToggleWishlist,
  onQuickAdd,
}: HomeViewProps) {
  const { tr, money, language } = useLocale();
  const isRtl = language === 'ar';
  // Default elevated focal card matches the 3rd floating card in the editorial strip
  const [activeStripIdx, setActiveStripIdx] = useState(2);

  const featured = useMemo(() => products.filter((p) => p.isFeatured).slice(0, 6), [products]);
  const titleLines = useMemo(() => tr.heroTitle.split('\n'), [tr.heroTitle]);

  const stripCards = useMemo(
    () =>
      NEW_ARRIVAL_STRIP_FALLBACKS.map((slot) => {
        const matched = products.find((p) => p.id === slot.id);
        return {
          ...slot,
          product: matched,
          label: matched?.name || slot.label,
          image: matched?.images?.[0] || slot.image,
          priceCents: matched?.priceCents,
        };
      }),
    [products],
  );

  return (
    <div className="bg-[#0C0C0B] text-[#F5F2EC]">
      {/* Section 1: Signature Editorial Dark Studio Hero + Overlapping New Arrival Strip */}
      <section className="relative overflow-hidden bg-[#0C0C0B]">
        <div className="relative mx-auto max-w-[1440px] px-4 pt-6 sm:px-8 lg:px-14">
          <div className="relative grid min-h-[540px] grid-cols-1 items-center lg:min-h-[640px] lg:grid-cols-12">
            {/* Editorial Display Headline (Left in LTR, Right in RTL) */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 py-10 lg:col-span-7 lg:py-0 lg:pb-36"
            >
              <p className="text-xs tracking-[0.14em] text-[#C7A683]">
                {tr.heroSeason}
              </p>
              <h1 className="font-display mt-5 text-[clamp(3.2rem,6.8vw,6.4rem)] font-normal leading-[1.14] tracking-[-0.02em] text-[#F5F2EC]">
                {titleLines.map((line, i) => (
                  <span key={i} className="block">
                    {line}
                  </span>
                ))}
              </h1>
              <p className="mt-6 max-w-md text-[14px] leading-relaxed text-[#A49E95] sm:text-[15px]">
                {tr.heroSubtitle}
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-6">
                <button
                  type="button"
                  onClick={() => onNavigate('shop')}
                  className="group inline-flex h-11 items-center gap-3 border-b border-[#C7A683] pb-1 text-xs font-medium tracking-[0.08em] text-[#F5F2EC] transition-colors hover:text-[#C7A683]"
                >
                  <span>{tr.heroCta}</span>
                  <ArrowRight
                    className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1"
                    strokeWidth={1.5}
                  />
                </button>
              </div>
            </motion.div>

            {/* Seamless Studio Portrait (Right in LTR, Left in RTL) */}
            <motion.div
              initial={{ opacity: 0, scale: 1.02 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
              className={`pointer-events-none relative mx-auto h-[420px] w-full max-w-[460px] sm:h-[520px] lg:absolute lg:bottom-0 lg:h-[680px] lg:w-[560px] lg:max-w-none ${
                isRtl ? 'lg:left-0' : 'lg:right-0'
              }`}
            >
              <img
                src={HERO_PORTRAIT}
                alt="VASTRA Autumn Winter 2026 editorial portrait in draped ivory silk"
                referrerPolicy="no-referrer"
                decoding="sync"
                fetchPriority="high"
                className="h-full w-full object-cover object-top brightness-[0.98] contrast-[1.04] saturate-[0.86]"
              />
              {/* Four-edge seamless dark vignette fading the portrait invisibly into #0C0C0B */}
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-r from-[#0C0C0B] via-transparent to-[#0C0C0B]/85"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#0C0C0B] via-transparent to-[#0C0C0B]/90"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-[radial-gradient(ellipse_78%_76%_at_50%_46%,transparent_48%,#0C0C0B_100%)]"
              />
            </motion.div>
          </div>
        </div>

        {/* Overlapping Architectural Hairline "New Arrival" Strip */}
        <div className="relative z-20 -mt-10 border-t border-b border-[#F5F2EC]/12 bg-[#0C0C0B]/88 backdrop-blur-[2px] lg:-mt-32 lg:bg-[#0C0C0B]/55">
          <div className="mx-auto max-w-[1440px]">
            <div className="grid grid-cols-1 items-stretch lg:grid-cols-12">
              {/* Left architectural wireframe + New Arrival title cell */}
              <div className="flex items-stretch border-b border-[#F5F2EC]/12 lg:col-span-4 lg:border-b-0 lg:border-r lg:rtl:border-r-0 lg:rtl:border-l">
                {/* Signature thin semicircle geometric wireframe motif */}
                <div
                  className="relative hidden w-24 shrink-0 overflow-hidden border-r border-[#F5F2EC]/12 sm:block rtl:border-r-0 rtl:border-l"
                  aria-hidden="true"
                >
                  <svg
                    viewBox="0 0 100 180"
                    className="h-full w-full text-[#F5F2EC]/15"
                    fill="none"
                  >
                    <line x1="0" y1="90" x2="100" y2="90" stroke="currentColor" strokeWidth="0.75" />
                    <path
                      d="M0 15 A 75 75 0 0 1 0 165"
                      stroke="currentColor"
                      strokeWidth="0.75"
                    />
                  </svg>
                </div>

                {/* New Arrival Serif Title Cell */}
                <div className="flex flex-1 flex-col justify-center bg-[#121110]/90 px-6 py-7 lg:px-9">
                  <button
                    type="button"
                    onClick={() => onNavigate('new-arrivals')}
                    className="group text-left rtl:text-right"
                  >
                    <span className="font-display block text-3xl font-normal leading-[1.18] text-[#F5F2EC] transition-colors group-hover:text-[#C7A683] lg:text-[34px]">
                      <span className="block">{tr.newArrivalLine1}</span>
                      <span className="block">{tr.newArrivalLine2}</span>
                    </span>
                  </button>
                </div>

                {/* Centered Hairline Right Arrow Cell */}
                <button
                  type="button"
                  onClick={() => onNavigate('new-arrivals')}
                  aria-label="Explore all new arrivals"
                  className="flex w-16 shrink-0 items-center justify-center border-l border-[#F5F2EC]/12 text-[#A49E95] transition-colors hover:bg-[#141413] hover:text-[#F5F2EC] rtl:border-l-0 rtl:border-r"
                >
                  <ArrowRight className="h-5 w-5 rtl:rotate-180" strokeWidth={1.1} />
                </button>
              </div>

              {/* Right 4 Floating Dark-Studio Product Cards */}
              <div className="grid grid-cols-2 gap-3 px-4 py-6 sm:grid-cols-4 sm:gap-4 sm:px-8 lg:col-span-8 lg:items-center lg:gap-5 lg:px-8 lg:py-0">
                {stripCards.map((card, idx) => {
                  const isActive = activeStripIdx === idx;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onMouseEnter={() => setActiveStripIdx(idx)}
                      onFocus={() => setActiveStripIdx(idx)}
                      onClick={() => {
                        if (card.product) {
                          onOpenProduct(card.product);
                        } else {
                          onNavigate('new-arrivals');
                        }
                      }}
                      className={`group relative flex flex-col text-left transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                        isActive
                          ? 'z-10 border border-[#C7A683]/45 bg-[#1B1A18] shadow-[0_18px_42px_rgba(0,0,0,0.55)] lg:-my-5 lg:py-4'
                          : 'border border-[#262421] bg-[#141413]/96 hover:border-[#C7A683]/35 lg:py-2'
                      }`}
                    >
                      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#141413]">
                        <ProductImage
                          src={card.image}
                          alt={card.label}
                          objectPosition="50% 50%"
                          zoom
                        />
                      </div>

                      <div
                        className={`flex items-center px-3.5 py-3 ${
                          isActive ? 'justify-between gap-2' : 'justify-center'
                        }`}
                      >
                        <div className={isActive ? 'min-w-0' : 'text-center'}>
                          <span className="block truncate text-[12px] font-medium tracking-[0.02em] text-[#F5F2EC]">
                            {card.label}
                          </span>
                          {card.priceCents !== undefined && (
                            <span className="mt-0.5 block text-[11px] tabular-nums text-[#A49E95]">
                              {money(card.priceCents)}
                            </span>
                          )}
                        </div>
                        {isActive && (
                          <ArrowRight
                            className="h-3.5 w-3.5 shrink-0 text-[#C7A683] transition-transform duration-200 group-hover:translate-x-0.5 rtl:rotate-180"
                            strokeWidth={1.5}
                          />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Featured Collection Grid (3-col desktop, hairline gallery rhythm) */}
      <section className="mx-auto max-w-[1440px] px-4 py-20 sm:px-8 lg:px-14 lg:py-28">
        <div className="flex flex-col items-start justify-between gap-4 border-b border-[#262421] pb-7 sm:flex-row sm:items-end">
          <div className="flex items-end gap-5">
            <svg
              viewBox="0 0 36 36"
              className="hidden h-9 w-9 shrink-0 text-[#C7A683]/45 sm:block"
              fill="none"
              aria-hidden="true"
            >
              <path d="M18 2 A 16 16 0 0 1 34 18" stroke="currentColor" strokeWidth="1" />
              <line x1="2" y1="18" x2="34" y2="18" stroke="currentColor" strokeWidth="0.75" />
            </svg>
            <div>
              <p className="text-xs tracking-[0.08em] text-[#C7A683]">{tr.featuredKicker}</p>
              <h2 className="font-display mt-1 text-3xl font-normal text-[#F5F2EC] sm:text-[42px]">
                {tr.featuredTitle}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('shop')}
            className="inline-flex items-center gap-2 text-xs font-medium tracking-[0.06em] text-[#F5F2EC] underline decoration-[#262421] underline-offset-4 transition-colors hover:decoration-[#C7A683]"
          >
            <span>
              {tr.viewCatalog} ({products.length})
            </span>
            <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" strokeWidth={1.6} />
          </button>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {featured.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              isWishlisted={wishlist.includes(product.id)}
              onOpenProduct={onOpenProduct}
              onToggleWishlist={onToggleWishlist}
              onQuickAdd={onQuickAdd}
            />
          ))}
        </div>
      </section>

      {/* Section 3: Atelier Craftsmanship Split */}
      <section className="border-y border-[#262421] bg-[#141413]">
        <div className="mx-auto grid max-w-[1440px] grid-cols-1 items-stretch lg:grid-cols-2">
          <div className="aspect-[4/3] w-full overflow-hidden lg:aspect-auto lg:min-h-[580px]">
            <ProductImage
              src={ATELIER_IMG}
              alt="Muted olive organic cotton gabardine trench coat craftsmanship detail"
              objectPosition="50% 18%"
            />
          </div>

          <div className="flex flex-col justify-center px-6 py-16 sm:px-12 lg:px-20">
            <p className="text-xs tracking-[0.08em] text-[#C7A683]">{tr.atelierKicker}</p>
            <h2 className="font-display mt-3 text-3xl font-normal leading-[1.08] text-[#F5F2EC] sm:text-5xl">
              {tr.atelierTitle}
            </h2>
            <p className="mt-6 max-w-lg text-[15px] leading-relaxed text-[#A49E95]">
              {tr.atelierBody}
            </p>
            <div className="mt-10 grid max-w-lg grid-cols-3 gap-6 border-t border-[#262421] pt-8">
              <div>
                <p className="font-mono text-lg tabular-nums text-[#F5F2EC]">22 mm</p>
                <p className="mt-1 text-xs text-[#A49E95]">Mulberry silk weight</p>
              </div>
              <div>
                <p className="font-mono text-lg tabular-nums text-[#F5F2EC]">100%</p>
                <p className="mt-1 text-xs text-[#A49E95]">Natural outer fibers</p>
              </div>
              <div>
                <p className="font-mono text-lg tabular-nums text-[#F5F2EC]">30 days</p>
                <p className="mt-1 text-xs text-[#A49E95]">Unworn returns</p>
              </div>
            </div>
            <div className="mt-10">
              <button
                type="button"
                onClick={() => onNavigate('about')}
                className="group inline-flex h-11 items-center gap-3 border border-[#F5F2EC]/80 px-6 text-xs font-medium tracking-[0.08em] text-[#F5F2EC] transition-colors hover:border-[#C7A683] hover:bg-[#C7A683] hover:text-[#0C0C0B]"
              >
                <span>{tr.readStory}</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 rtl:rotate-180" strokeWidth={1.6} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Seasonal Collections Index */}
      <section className="mx-auto max-w-[1440px] px-4 py-20 sm:px-8 lg:px-14 lg:py-24">
        <div className="border-b border-[#262421] pb-6">
          <p className="text-xs tracking-[0.08em] text-[#C7A683]">{tr.collectionsKicker}</p>
          <h2 className="font-display mt-1 text-3xl font-normal text-[#F5F2EC] sm:text-4xl">
            {tr.collectionsTitle}
          </h2>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-8 md:grid-cols-3">
          {COLLECTIONS.map((col) => (
            <button
              key={col.name}
              type="button"
              onClick={() => onNavigate('collections', col.name)}
              className="group flex flex-col border border-[#262421] bg-[#141413] p-4 text-left transition-colors duration-200 hover:border-[#C7A683]/45"
            >
              <div className="aspect-[3/4] w-full overflow-hidden bg-[#1C1B19]">
                <ProductImage
                  src={col.image}
                  alt={`${col.name} collection lookbook`}
                  objectPosition={col.position}
                  zoom
                />
              </div>
              <div className="mt-4 flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs text-[#C7A683]">{col.season}</p>
                  <h3 className="font-display mt-1 text-2xl font-normal text-[#F5F2EC] transition-opacity group-hover:opacity-80">
                    {col.name}
                  </h3>
                </div>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-[#A49E95] transition-all group-hover:translate-x-1 group-hover:text-[#C7A683] rtl:rotate-180"
                  strokeWidth={1.4}
                />
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-[#A49E95]">{col.description}</p>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
