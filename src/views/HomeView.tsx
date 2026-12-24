import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { ProductImage } from '../components/ProductImage';
import { useLocale } from '../lib/locale-context';
import type { PageRoute, Product } from '../types';

const HERO_IMG = '/src/assets/images/hero_vastra_campaign_1798097181439.jpg';
const ATELIER_IMG = '/src/assets/images/product_olive_trench_1798097182540.jpg';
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
  const { tr, language } = useLocale();
  const isRtl = language === 'ar';
  const featured = products.filter((p) => p.isFeatured).slice(0, 6);

  return (
    <div className="bg-[#0E0D0C]">
      {/* Section 1: Campaign Hero */}
      <section className="relative h-[78vh] min-h-[520px] max-h-[820px] w-full overflow-hidden bg-[#0E0D0C]">
        <ProductImage
          src={HERO_IMG}
          alt="VASTRA Autumn Winter 2026 editorial campaign inside sunlit travertine gallery"
          objectPosition="50% 28%"
          priority
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#0E0D0C]/92 via-[#0E0D0C]/55 to-[#0E0D0C]/15 sm:from-[#0E0D0C]/85 sm:via-[#0E0D0C]/30"
          aria-hidden="true"
        />
        <div
          className={
            isRtl
              ? 'hidden sm:block sm:absolute sm:inset-0 sm:bg-gradient-to-l sm:from-[#0E0D0C]/94 sm:via-[#0E0D0C]/62 sm:to-transparent'
              : 'hidden sm:block sm:absolute sm:inset-0 sm:bg-gradient-to-r sm:from-[#0E0D0C]/84 sm:via-[#0E0D0C]/35 sm:to-transparent'
          }
          aria-hidden="true"
        />

        <div className="absolute inset-x-0 bottom-0 mx-auto max-w-[1440px] px-4 pb-12 sm:px-8 sm:pb-16 lg:px-12 lg:pb-20">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-xl text-[#F2EFE9]"
          >
            <p className="text-xs font-medium tracking-[0.14em] text-[#C7B08B]">
              {tr.heroSeason}
            </p>
            <h1 className="font-display mt-3 text-[clamp(2.6rem,5vw,4.5rem)] font-normal leading-[1.04] tracking-[-0.01em] text-[#F2EFE9]">
              {tr.heroTitle}
            </h1>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-[#E6E2D9]">
              {tr.heroSubtitle}
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('shop')}
                className="inline-flex h-12 items-center gap-2.5 bg-[#F2EFE9] px-7 text-xs font-medium tracking-[0.08em] text-[#0E0D0C] transition-colors hover:bg-[#DDD7CC]"
              >
                <span>{tr.heroCta}</span>
                <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" strokeWidth={1.6} />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('new-arrivals')}
                className="inline-flex h-12 items-center px-4 text-xs font-medium tracking-[0.08em] text-[#F2EFE9] underline decoration-[#C7B08B]/60 underline-offset-4 transition-colors hover:decoration-[#F2EFE9]"
              >
                {tr.heroSecondaryCta}
              </button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Section 2: Featured Collection Grid (3-col desktop, 2-col tablet) */}
      <section className="mx-auto max-w-[1440px] px-4 py-20 sm:px-8 lg:px-12 lg:py-24">
        <div className="flex flex-col items-start justify-between gap-4 border-b border-[#2B2925] pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs text-[#C7B08B]">{tr.featuredKicker}</p>
            <h2 className="font-display mt-1 text-3xl font-normal text-[#F2EFE9] sm:text-4xl">
              {tr.featuredTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('shop')}
            className="inline-flex items-center gap-2 text-xs font-medium tracking-[0.06em] text-[#F2EFE9] underline decoration-[#2B2925] underline-offset-4 transition-colors hover:decoration-[#C7B08B]"
          >
            <span>
              {tr.viewCatalog} ({products.length})
            </span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.6} />
          </button>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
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
      <section className="border-y border-[#2B2925] bg-[#161513]">
        <div className="mx-auto grid max-w-[1440px] grid-cols-1 items-stretch lg:grid-cols-2">
          <div className="aspect-[4/3] w-full overflow-hidden lg:aspect-auto lg:min-h-[580px]">
            <ProductImage
              src={ATELIER_IMG}
              alt="Muted olive organic cotton gabardine trench coat craftsmanship detail"
              objectPosition="50% 18%"
            />
          </div>

          <div className="flex flex-col justify-center px-6 py-16 sm:px-12 lg:px-20">
            <p className="text-xs text-[#C7B08B]">{tr.atelierKicker}</p>
            <h2 className="font-display mt-3 text-3xl font-normal leading-[1.12] text-[#F2EFE9] sm:text-5xl">
              {tr.atelierTitle}
            </h2>
            <p className="mt-6 max-w-lg text-[15px] leading-relaxed text-[#A6A096]">
              {tr.atelierBody}
            </p>
            <div className="mt-10 grid max-w-lg grid-cols-3 gap-6 border-t border-[#2B2925] pt-8">
              <div>
                <p className="font-mono text-lg tabular-nums text-[#F2EFE9]">22 mm</p>
                <p className="mt-1 text-xs text-[#A6A096]">Mulberry silk weight</p>
              </div>
              <div>
                <p className="font-mono text-lg tabular-nums text-[#F2EFE9]">100%</p>
                <p className="mt-1 text-xs text-[#A6A096]">Natural outer fibers</p>
              </div>
              <div>
                <p className="font-mono text-lg tabular-nums text-[#F2EFE9]">30 days</p>
                <p className="mt-1 text-xs text-[#A6A096]">Unworn returns</p>
              </div>
            </div>
            <div className="mt-10">
              <button
                type="button"
                onClick={() => onNavigate('about')}
                className="inline-flex h-11 items-center gap-2 border border-[#F2EFE9] px-6 text-xs font-medium tracking-[0.08em] text-[#F2EFE9] transition-colors hover:bg-[#F2EFE9] hover:text-[#0E0D0C]"
              >
                <span>{tr.readStory}</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.6} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Seasonal Collections Index */}
      <section className="mx-auto max-w-[1440px] px-4 py-20 sm:px-8 lg:px-12 lg:py-24">
        <div className="border-b border-[#2B2925] pb-6">
          <p className="text-xs text-[#C7B08B]">{tr.collectionsKicker}</p>
          <h2 className="font-display mt-1 text-3xl font-normal text-[#F2EFE9] sm:text-4xl">
            {tr.collectionsTitle}
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-3">
          {COLLECTIONS.map((col) => (
            <button
              key={col.name}
              type="button"
              onClick={() => onNavigate('collections', col.name)}
              className="group flex flex-col text-left"
            >
              <div className="aspect-[3/4] w-full overflow-hidden bg-[#161513]">
                <ProductImage
                  src={col.image}
                  alt={`${col.name} collection lookbook`}
                  objectPosition={col.position}
                  zoom
                />
              </div>
              <p className="mt-4 text-xs text-[#C7B08B]">{col.season}</p>
              <h3 className="font-display mt-1 text-2xl font-normal text-[#F2EFE9] transition-opacity group-hover:opacity-75">
                {col.name}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#A6A096]">{col.description}</p>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

