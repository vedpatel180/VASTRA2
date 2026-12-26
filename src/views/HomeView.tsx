import { animate, motion, useMotionValue, useReducedMotion, useTransform, type AnimationPlaybackControls } from 'framer-motion';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { ProductCard } from '../components/ProductCard';
import { ProductImage } from '../components/ProductImage';
import { useLocale } from '../lib/locale-context';
import type { PageRoute, Product } from '../types';

const ATELIER_IMG = '/images/product_olive_trench_1798097182540.jpg';

const HERO_SLIDES = [
  {
    id: 'cashmere',
    image: '/images/hero_slide_cashmere_dark_1798175658867.jpg',
    alt: 'Model wearing sculpted charcoal double-breasted Italian cashmere overcoat over warm ivory turtleneck',
    caption: 'Cashmere Tailoring',
    objectPosition: '50% 18%',
  },
  {
    id: 'silk',
    image: '/images/hero_slide_silk_dark_1798175660382.jpg',
    alt: 'Three-quarter editorial portrait in draped champagne Grade-6A mulberry silk blouse',
    caption: 'Mulberry Silk',
    objectPosition: '50% 18%',
  },
  {
    id: 'menswear',
    image: '/images/hero_slide_menswear_dark_1798175660742.jpg',
    alt: 'Menswear portrait wearing tailored warm sand Belgian linen blazer over obsidian merino knit',
    caption: 'Belgian Linen',
    objectPosition: '50% 8%',
  },
  {
    id: 'trench',
    image: '/images/hero_slide_trench_dark_1798175660534.jpg',
    alt: 'Editorial portrait in structured muted olive organic cotton gabardine trench coat',
    caption: 'Gabardine Trench',
    objectPosition: '50% 10%',
  },
];

// Clone tail & head slides so forward/backward wrap-around glides infinitely in one smooth direction
const HERO_TRACK_SLIDES = [
  { ...HERO_SLIDES[HERO_SLIDES.length - 1], trackKey: 'clone-head' },
  ...HERO_SLIDES.map((slide) => ({ ...slide, trackKey: slide.id })),
  { ...HERO_SLIDES[0], trackKey: 'clone-tail' },
];

const NEW_ARRIVAL_STRIP_FALLBACKS = [
  {
    id: 'vtr-hat-10',
    label: 'Classic Hat',
    image: '/images/arrival_hat_dark_1798100554067.jpg',
  },
  {
    id: 'vtr-wallet-11',
    label: 'Mini Wallet',
    image: '/images/arrival_wallet_dark_1798100556001.jpg',
  },
  {
    id: 'vtr-beltbag-12',
    label: 'Belt Bag',
    image: '/images/arrival_belt_bag_dark_1798100556237.jpg',
  },
  {
    id: 'vtr-loafer-13',
    label: 'Shoes',
    image: '/images/arrival_loafer_dark_1798100556921.jpg',
  },
];

const COLLECTIONS = [
  {
    name: 'Atelier Winter',
    season: 'Autumn / Winter 2026',
    description: 'Double-faced Italian cashmere and brushed melton wool outerwear.',
    image: '/images/product_cashmere_overcoat_1798097181092.jpg',
    position: '50% 18%',
  },
  {
    name: 'Monolith Essentials',
    season: 'Permanent Edition',
    description: '22-momme mulberry silk shirting, extra-fine merino, and pleated wool.',
    image: '/images/product_ivory_silk_shirt_1798097181511.jpg',
    position: '50% 18%',
  },
  {
    name: 'Evening Quietude',
    season: 'Capsule Edition',
    description: 'Bias-cut champagne silk satin and luminous architectural tailoring.',
    image: '/images/product_champagne_dress_1798097181885.jpg',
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
  const prefersReducedMotion = useReducedMotion();

  // Infinite GPU-composited hero editorial slider state
  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [isHeroPaused, setIsHeroPaused] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [cycleKey, setCycleKey] = useState(0);

  const trackProgress = useMotionValue(1);
  const trackTransform = useTransform(trackProgress, (v) => `translate3d(${-v * 100}%, 0, 0)`);
  const animControlsRef = useRef<AnimationPlaybackControls | null>(null);
  const swipeStartXRef = useRef<number | null>(null);
  const dragStartTrackRef = useRef<number>(1);
  const carouselViewportRef = useRef<HTMLDivElement | null>(null);

  // Default elevated focal card matches the 3rd floating card in the editorial strip
  const [activeStripIdx, setActiveStripIdx] = useState(2);

  const featured = useMemo(() => products.filter((p) => p.isFeatured).slice(0, 6), [products]);
  const titleLines = useMemo(() => tr.heroTitle.split('\n'), [tr.heroTitle]);
  const currentHero = HERO_SLIDES[heroSlideIdx];

  const glideToTrack = useCallback(
    (targetTrack: number, logicalIdx: number) => {
      animControlsRef.current?.stop();
      setHeroSlideIdx(logicalIdx);
      setCycleKey((k) => k + 1);

      const currentVal = trackProgress.get();
      // Normalize silently if hovering on a clone edge before beginning a new glide
      if (currentVal > HERO_SLIDES.length + 0.5) {
        trackProgress.jump(currentVal - HERO_SLIDES.length);
      } else if (currentVal < 0.5) {
        trackProgress.jump(currentVal + HERO_SLIDES.length);
      }

      animControlsRef.current = animate(trackProgress, targetTrack, {
        duration: prefersReducedMotion ? 0.01 : 0.96,
        ease: [0.16, 1, 0.3, 1],
        onComplete: () => {
          if (targetTrack >= HERO_SLIDES.length + 1) {
            trackProgress.jump(1);
          } else if (targetTrack <= 0) {
            trackProgress.jump(HERO_SLIDES.length);
          }
        },
      });
    },
    [prefersReducedMotion, trackProgress],
  );

  const stepHeroSlide = useCallback(
    (delta: -1 | 1) => {
      const len = HERO_SLIDES.length;
      const nextLogical = (heroSlideIdx + delta + len) % len;
      if (delta === 1 && heroSlideIdx === len - 1) {
        glideToTrack(len + 1, nextLogical);
      } else if (delta === -1 && heroSlideIdx === 0) {
        glideToTrack(0, nextLogical);
      } else {
        glideToTrack(nextLogical + 1, nextLogical);
      }
    },
    [glideToTrack, heroSlideIdx],
  );

  const goToHeroSlide = useCallback(
    (targetIdx: number) => {
      const len = HERO_SLIDES.length;
      const wrapped = ((targetIdx % len) + len) % len;
      glideToTrack(wrapped + 1, wrapped);
    },
    [glideToTrack],
  );

  // Preload & GPU-decode remaining hero slides so first swipe/auto-slide is zero-jank
  useEffect(() => {
    HERO_SLIDES.slice(1).forEach((slide) => {
      const img = new Image();
      img.src = slide.image;
      img.decode?.().catch(() => undefined);
    });
    return () => {
      animControlsRef.current?.stop();
    };
  }, []);

  // Gentle auto-advance every 5.2s when not paused, not dragging, and tab is visible
  useEffect(() => {
    if (isHeroPaused || isDragging || prefersReducedMotion) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      stepHeroSlide(1);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [isHeroPaused, isDragging, prefersReducedMotion, stepHeroSlide]);

  const handleHeroPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    animControlsRef.current?.stop();
    swipeStartXRef.current = e.clientX;
    dragStartTrackRef.current = heroSlideIdx + 1;
    trackProgress.jump(heroSlideIdx + 1);
    setIsDragging(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handleHeroPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (swipeStartXRef.current === null) return;
    const viewportWidth = carouselViewportRef.current?.clientWidth || 580;
    const deltaPx = e.clientX - swipeStartXRef.current;
    const normalizedDelta = (isRtl ? -deltaPx : deltaPx) / viewportWidth;
    const clamped = Math.max(-1.05, Math.min(1.05, normalizedDelta));
    trackProgress.set(dragStartTrackRef.current - clamped);
  };

  const finishHeroDrag = (clientX: number | null) => {
    if (swipeStartXRef.current === null) return;
    const viewportWidth = carouselViewportRef.current?.clientWidth || 580;
    const deltaPx = clientX !== null ? clientX - swipeStartXRef.current : 0;
    const orientedDelta = isRtl ? -deltaPx : deltaPx;
    swipeStartXRef.current = null;
    setIsDragging(false);

    if (Math.abs(orientedDelta) < Math.max(40, viewportWidth * 0.08)) {
      glideToTrack(heroSlideIdx + 1, heroSlideIdx);
      return;
    }
    stepHeroSlide(orientedDelta < 0 ? 1 : -1);
  };

  const handleHeroPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    finishHeroDrag(e.clientX);
  };

  const handleHeroPointerCancel = () => {
    swipeStartXRef.current = null;
    setIsDragging(false);
    glideToTrack(heroSlideIdx + 1, heroSlideIdx);
  };

  const handleHeroKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      stepHeroSlide(isRtl ? -1 : 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stepHeroSlide(isRtl ? 1 : -1);
    }
  };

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

            {/* Modern GPU-Composited Infinite Horizontal Studio Portrait Carousel */}
            <div
              ref={carouselViewportRef}
              tabIndex={0}
              onKeyDown={handleHeroKeyDown}
              onMouseEnter={() => setIsHeroPaused(true)}
              onMouseLeave={() => {
                setIsHeroPaused(false);
                if (isDragging) finishHeroDrag(null);
              }}
              onFocus={() => setIsHeroPaused(true)}
              onBlur={() => setIsHeroPaused(false)}
              onPointerDown={handleHeroPointerDown}
              onPointerMove={handleHeroPointerMove}
              onPointerUp={handleHeroPointerUp}
              onPointerCancel={handleHeroPointerCancel}
              role="region"
              aria-roledescription="carousel"
              aria-label="Featured seasonal lookbook"
              className={`relative mx-auto h-[440px] w-full max-w-[460px] touch-pan-y select-none overflow-hidden bg-[#0C0C0B] focus:outline-none sm:h-[540px] lg:absolute lg:bottom-0 lg:h-[680px] lg:w-[580px] lg:max-w-none ${
                isDragging ? 'cursor-grabbing' : 'cursor-grab'
              } ${isRtl ? 'lg:left-0' : 'lg:right-0'}`}
            >
              {/* Full-width infinite horizontal sliding rail driven directly on GPU compositor */}
              <motion.div
                className="flex h-full w-full will-change-transform"
                style={{
                  direction: 'ltr',
                  transform: trackTransform,
                }}
              >
                {HERO_TRACK_SLIDES.map((slide) => {
                  const isActive = slide.id === currentHero.id;
                  return (
                    <div
                      key={slide.trackKey}
                      aria-hidden={!isActive || slide.trackKey.startsWith('clone-')}
                      className="relative h-full w-full shrink-0 overflow-hidden bg-[#0C0C0B]"
                    >
                      <img
                        src={slide.image}
                        alt={slide.alt}
                        referrerPolicy="no-referrer"
                        decoding={slide.id === 'cashmere' ? 'sync' : 'async'}
                        fetchPriority={slide.id === 'cashmere' ? 'high' : 'auto'}
                        draggable={false}
                        style={{
                          objectPosition: slide.objectPosition,
                          transform: prefersReducedMotion
                            ? 'none'
                            : `scale(${isActive ? 1.01 : 1.07})`,
                          opacity: isActive ? 1 : 0.62,
                          transition: prefersReducedMotion
                            ? 'none'
                            : 'transform 1050ms cubic-bezier(0.16, 1, 0.3, 1), opacity 820ms cubic-bezier(0.22, 1, 0.36, 1)',
                        }}
                        className="pointer-events-none h-full w-full object-cover brightness-[0.98] contrast-[1.06] saturate-[0.92] will-change-transform"
                      />
                    </div>
                  );
                })}
              </motion.div>

              {/* Four-edge seamless dark vignette fading portraits invisibly into #0C0C0B */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 ${
                  isRtl
                    ? 'bg-gradient-to-l from-[#0C0C0B] via-transparent to-[#0C0C0B]/85'
                    : 'bg-gradient-to-r from-[#0C0C0B] via-transparent to-[#0C0C0B]/85'
                }`}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0C0C0B] via-transparent to-[#0C0C0B]/90"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_78%_76%_at_50%_46%,transparent_44%,#0C0C0B_100%)]"
              />

              {/* Subtle Architectural Carousel Controls with Animated Progress Fill */}
              <div
                className={`absolute bottom-16 z-10 flex w-full items-center justify-between gap-4 px-4 sm:px-6 lg:bottom-44 lg:px-8 ${
                  isRtl ? 'flex-row-reverse' : ''
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-3 overflow-hidden text-[11px] tracking-[0.1em]">
                    <span className="font-mono shrink-0 tabular-nums text-[#C7A683]">
                      0{heroSlideIdx + 1} / 0{HERO_SLIDES.length}
                    </span>
                    <span className="h-px w-5 shrink-0 bg-[#F5F2EC]/25" aria-hidden="true" />
                    <motion.span
                      key={currentHero.id}
                      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
                      className="truncate text-[#E6E2D9]"
                    >
                      {currentHero.caption}
                    </motion.span>
                  </div>
                  <div className="mt-2.5 flex max-w-[220px] items-center gap-1.5" role="tablist" aria-label="Choose lookbook slide">
                    {HERO_SLIDES.map((slide, idx) => {
                      const active = idx === heroSlideIdx;
                      return (
                        <button
                          key={slide.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          aria-label={`Slide ${idx + 1}: ${slide.caption}`}
                          onClick={() => goToHeroSlide(idx)}
                          className="group relative flex-1 py-2 focus:outline-none"
                        >
                          <span className="relative block h-[2px] w-full overflow-hidden bg-[#F5F2EC]/20 transition-colors group-hover:bg-[#F5F2EC]/35">
                            {active && (
                              <motion.span
                                key={`${slide.id}-${cycleKey}`}
                                initial={{ scaleX: prefersReducedMotion || isHeroPaused ? 1 : 0 }}
                                animate={{ scaleX: 1 }}
                                transition={{
                                  duration: prefersReducedMotion || isHeroPaused ? 0 : 5.2,
                                  ease: 'linear',
                                }}
                                style={{ transformOrigin: isRtl ? 'right' : 'left' }}
                                className="absolute inset-0 block bg-[#C7A683]"
                              />
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    aria-label="Previous slide"
                    onClick={() => stepHeroSlide(-1)}
                    className="flex h-9 w-9 items-center justify-center border border-[#F5F2EC]/20 bg-[#0C0C0B]/70 text-[#F5F2EC] backdrop-blur-sm transition-colors hover:border-[#C7A683] hover:text-[#C7A683]"
                  >
                    <ChevronLeft className="h-4 w-4 rtl:rotate-180" strokeWidth={1.4} />
                  </button>
                  <button
                    type="button"
                    aria-label="Next slide"
                    onClick={() => stepHeroSlide(1)}
                    className="flex h-9 w-9 items-center justify-center border border-[#F5F2EC]/20 bg-[#0C0C0B]/70 text-[#F5F2EC] backdrop-blur-sm transition-colors hover:border-[#C7A683] hover:text-[#C7A683]"
                  >
                    <ChevronRight className="h-4 w-4 rtl:rotate-180" strokeWidth={1.4} />
                  </button>
                </div>
              </div>
            </div>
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
                      className={`group relative flex flex-col text-left transition-[transform,border-color,background-color,box-shadow] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform ${
                        isActive
                          ? 'z-10 border border-[#C7A683]/45 bg-[#1B1A18] shadow-[0_18px_42px_rgba(0,0,0,0.55)] lg:-translate-y-2'
                          : 'border border-[#262421] bg-[#141413]/96 hover:border-[#C7A683]/35 lg:translate-y-0'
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
