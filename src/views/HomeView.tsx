import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { ProductImage } from '../components/ProductImage';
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
  const featured = products.filter((p) => p.isFeatured).slice(0, 6);

  return (
    <div className="bg-[#F8F7F4]">
      {/* Section 1: Campaign Hero */}
      <section className="relative h-[78vh] min-h-[520px] max-h-[820px] w-full overflow-hidden bg-[#191817]">
        <ProductImage
          src={HERO_IMG}
          alt="VASTRA Autumn Winter 2026 editorial campaign inside sunlit travertine gallery"
          objectPosition="50% 28%"
          priority
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#191817]/88 via-[#191817]/48 to-transparent sm:from-[#191817]/75 sm:via-[#191817]/20"
          aria-hidden="true"
        />
        <div
          className="hidden sm:block sm:absolute sm:inset-0 sm:bg-gradient-to-r sm:from-[#191817]/75 sm:via-[#191817]/30 sm:to-transparent"
          aria-hidden="true"
        />

        <div className="absolute inset-x-0 bottom-0 mx-auto max-w-[1440px] px-4 pb-12 sm:px-8 sm:pb-16 lg:px-12 lg:pb-20">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-xl text-[#F8F7F4]"
          >
            <p className="text-xs font-medium tracking-[0.14em] text-[#E6E2D9]">
              Autumn / Winter 2026
            </p>
            <h1 className="font-display mt-3 text-[clamp(2.6rem,5vw,4.5rem)] font-normal leading-[1.04] tracking-[-0.01em]">
              Quiet tailoring in natural form
            </h1>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-[#E6E2D9]">
              Architectural outerwear, Italian wool-cashmere, and 22-momme mulberry silk cut for enduring wardrobes.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('shop')}
                className="inline-flex h-12 items-center gap-2.5 bg-[#F8F7F4] px-7 text-xs font-medium tracking-[0.08em] text-[#191817] transition-colors hover:bg-[#E8E4DC]"
              >
                <span>Shop the collection</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.6} />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('new-arrivals')}
                className="inline-flex h-12 items-center px-4 text-xs font-medium tracking-[0.08em] text-[#F8F7F4] underline decoration-[#F8F7F4]/50 underline-offset-4 transition-colors hover:decoration-[#F8F7F4]"
              >
                New arrivals
              </button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Section 2: Featured Collection Grid (3-col desktop, 2-col tablet) */}
      <section className="mx-auto max-w-[1440px] px-4 py-20 sm:px-8 lg:px-12 lg:py-24">
        <div className="flex flex-col items-start justify-between gap-4 border-b border-[#DEDAD1] pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs text-[#5C5954]">Curated selection</p>
            <h2 className="font-display mt-1 text-3xl font-normal text-[#191817] sm:text-4xl">
              Featured pieces
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('shop')}
            className="inline-flex items-center gap-2 text-xs font-medium tracking-[0.06em] text-[#191817] underline decoration-[#DEDAD1] underline-offset-4 transition-colors hover:decoration-[#191817]"
          >
            <span>View entire catalog ({products.length})</span>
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
      <section className="border-y border-[#DEDAD1] bg-[#F0EEE9]">
        <div className="mx-auto grid max-w-[1440px] grid-cols-1 items-stretch lg:grid-cols-2">
          <div className="aspect-[4/3] w-full overflow-hidden lg:aspect-auto lg:min-h-[580px]">
            <ProductImage
              src={ATELIER_IMG}
              alt="Muted olive organic cotton gabardine trench coat craftsmanship detail"
              objectPosition="50% 18%"
            />
          </div>

          <div className="flex flex-col justify-center px-6 py-16 sm:px-12 lg:px-20">
            <p className="text-xs text-[#4A5240]">01. Material philosophy</p>
            <h2 className="font-display mt-3 text-3xl font-normal leading-[1.12] text-[#191817] sm:text-5xl">
              Restraint, proportion, and honest natural cloth
            </h2>
            <p className="mt-6 max-w-lg text-[15px] leading-relaxed text-[#5C5954]">
              Every VASTRA silhouette begins at heritage mills in Milan, Como, Biella, and Porto. We cut exclusively from single-origin natural fibers—virgin wool, Mongolian cashmere, Belgian flax linen, and Grade-6A mulberry silk—finished with matte horn buttons and breathable cupro linings.
            </p>
            <div className="mt-10 grid max-w-lg grid-cols-3 gap-6 border-t border-[#DEDAD1] pt-8">
              <div>
                <p className="font-mono text-lg tabular-nums text-[#191817]">22 mm</p>
                <p className="mt-1 text-xs text-[#5C5954]">Mulberry silk weight</p>
              </div>
              <div>
                <p className="font-mono text-lg tabular-nums text-[#191817]">100%</p>
                <p className="mt-1 text-xs text-[#5C5954]">Natural outer fibers</p>
              </div>
              <div>
                <p className="font-mono text-lg tabular-nums text-[#191817]">30 days</p>
                <p className="mt-1 text-xs text-[#5C5954]">Unworn returns</p>
              </div>
            </div>
            <div className="mt-10">
              <button
                type="button"
                onClick={() => onNavigate('about')}
                className="inline-flex h-11 items-center gap-2 border border-[#191817] px-6 text-xs font-medium tracking-[0.08em] text-[#191817] transition-colors hover:bg-[#191817] hover:text-[#F8F7F4]"
              >
                <span>Read our story</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.6} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Seasonal Collections Index */}
      <section className="mx-auto max-w-[1440px] px-4 py-20 sm:px-8 lg:px-12 lg:py-24">
        <div className="border-b border-[#DEDAD1] pb-6">
          <p className="text-xs text-[#5C5954]">Editorial chapters</p>
          <h2 className="font-display mt-1 text-3xl font-normal text-[#191817] sm:text-4xl">
            Explore by collection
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
              <div className="aspect-[3/4] w-full overflow-hidden bg-[#F0EEE9]">
                <ProductImage
                  src={col.image}
                  alt={`${col.name} collection lookbook`}
                  objectPosition={col.position}
                  zoom
                />
              </div>
              <p className="mt-4 text-xs text-[#5C5954]">{col.season}</p>
              <h3 className="font-display mt-1 text-2xl font-normal text-[#191817] transition-opacity group-hover:opacity-70">
                {col.name}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#5C5954]">{col.description}</p>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
