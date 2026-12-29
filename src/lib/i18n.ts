export type SupportedCurrency = 'USD' | 'INR' | 'AUD' | 'CAD' | 'AED';
export type SupportedLanguage = 'en' | 'hi' | 'fr' | 'ar' | 'it';

export interface CurrencyConfig {
  code: SupportedCurrency;
  label: string;
  symbol: string;
  rateFromUsd: number;
  locale: string;
}

export const CURRENCIES: Record<SupportedCurrency, CurrencyConfig> = {
  USD: { code: 'USD', label: 'US Dollar', symbol: '$', rateFromUsd: 1, locale: 'en-US' },
  INR: { code: 'INR', label: 'Indian Rupee', symbol: '₹', rateFromUsd: 84.5, locale: 'en-IN' },
  AUD: { code: 'AUD', label: 'Australian Dollar', symbol: 'A$', rateFromUsd: 1.54, locale: 'en-AU' },
  CAD: { code: 'CAD', label: 'Canadian Dollar', symbol: 'CA$', rateFromUsd: 1.39, locale: 'en-CA' },
  AED: { code: 'AED', label: 'UAE Dirham', symbol: 'AED', rateFromUsd: 3.67, locale: 'en-AE' },
};

export const CURRENCY_LIST: CurrencyConfig[] = Object.values(CURRENCIES);

export interface LanguageOption {
  code: SupportedLanguage;
  label: string;
  nativeLabel: string;
  dir: 'ltr' | 'rtl';
}

export const LANGUAGES: LanguageOption[] = [
  { code: 'en', label: 'English', nativeLabel: 'English', dir: 'ltr' },
  { code: 'it', label: 'Italian', nativeLabel: 'Italiano', dir: 'ltr' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', dir: 'ltr' },
  { code: 'fr', label: 'French', nativeLabel: 'Français', dir: 'ltr' },
  { code: 'ar', label: 'Arabic', nativeLabel: 'العربية', dir: 'rtl' },
];

export interface TranslationStrings {
  navAll: string;
  navShop: string;
  navWomen: string;
  navMen: string;
  navCollections: string;
  navAuctions: string;
  navBattle: string;
  navSwap: string;
  navAbout: string;
  searchLabel: string;
  bag: string;
  newArrivalLine1: string;
  newArrivalLine2: string;
  heroSeason: string;
  heroTitle: string;
  heroSubtitle: string;
  heroCta: string;
  heroSecondaryCta: string;
  featuredKicker: string;
  featuredTitle: string;
  viewCatalog: string;
  atelierKicker: string;
  atelierTitle: string;
  atelierBody: string;
  readStory: string;
  collectionsKicker: string;
  collectionsTitle: string;
  quickAdd: string;
  searchPlaceholder: string;
  shoppingBag: string;
  emptyBag: string;
  continueShopping: string;
  proceedCheckout: string;
  subtotal: string;
  shipping: string;
  complimentary: string;
  tax: string;
  total: string;
  language: string;
  currency: string;
  newsletterTitle: string;
  subscribe: string;
  footerTagline: string;
}

const TRANSLATIONS: Record<SupportedLanguage, TranslationStrings> = {
  en: {
    navAll: 'All',
    navShop: 'Shop',
    navWomen: 'Women',
    navMen: 'Men',
    navCollections: 'Collections',
    navAuctions: 'Auctions',
    navBattle: 'Fashion Battle',
    navSwap: 'Fashion Swap',
    navAbout: 'About',
    searchLabel: 'Search',
    bag: 'Bag',
    newArrivalLine1: 'New',
    newArrivalLine2: 'Arrival',
    heroSeason: 'Autumn / Winter 2026',
    heroTitle: 'Quiet\nThe Form',
    heroSubtitle: 'Sculpted outerwear, mulberry silk, and leather objects cut for enduring wardrobes.',
    heroCta: 'Explore collection',
    heroSecondaryCta: 'New arrivals',
    featuredKicker: 'Curated selection',
    featuredTitle: 'Featured pieces',
    viewCatalog: 'View entire catalog',
    atelierKicker: '01. Material philosophy',
    atelierTitle: 'Restraint, proportion, and honest natural cloth',
    atelierBody:
      'Every VASTRA silhouette begins at heritage mills in Milan, Como, Biella, and Porto. We cut exclusively from single-origin natural fibers—virgin wool, Mongolian cashmere, Belgian flax linen, and Grade-6A mulberry silk—finished with matte horn buttons and breathable cupro linings.',
    readStory: 'Read our story',
    collectionsKicker: 'Editorial chapters',
    collectionsTitle: 'Explore by collection',
    quickAdd: 'Quick add',
    searchPlaceholder: 'Search garments, fabrics, or collections (typo-tolerant)...',
    shoppingBag: 'Shopping Bag',
    emptyBag: 'Your bag is empty',
    continueShopping: 'Continue shopping',
    proceedCheckout: 'Proceed to checkout',
    subtotal: 'Subtotal',
    shipping: 'Estimated shipping',
    complimentary: 'Complimentary',
    tax: 'Estimated tax (8%)',
    total: 'Total',
    language: 'Language',
    currency: 'Currency',
    newsletterTitle: 'Seasonal Dispatch',
    subscribe: 'Subscribe',
    footerTagline: 'Quiet architectural garments cut from natural European fibers—crafted in small seasonal editions for lasting wear.',
  },
  hi: {
    navAll: 'सभी',
    navShop: 'शॉप',
    navWomen: 'महिला',
    navMen: 'पुरुष',
    navCollections: 'कलेक्शन',
    navAuctions: 'नीलामी',
    navBattle: 'फ़ैशन बैटल',
    navSwap: 'फ़ैशन स्वैप',
    navAbout: 'हमारे बारे में',
    searchLabel: 'खोजें',
    bag: 'बैग',
    newArrivalLine1: 'नए',
    newArrivalLine2: 'आगमन',
    heroSeason: 'शरद / शीत 2026',
    heroTitle: 'शांत\nसिल्हूट',
    heroSubtitle: 'आर्किटेक्चरल आउटरवियर, मलबरी सिल्क और लेदर एक्सेसरीज़ से तैयार कालातीत परिधान।',
    heroCta: 'कलेक्शन देखें',
    heroSecondaryCta: 'नए आगमन',
    featuredKicker: 'चुनिंदा संग्रह',
    featuredTitle: 'विशेष परिधान',
    viewCatalog: 'पूरा कैटलॉग देखें',
    atelierKicker: '01. सामग्री दर्शन',
    atelierTitle: 'संयम, अनुपात और शुद्ध प्राकृतिक वस्त्र',
    atelierBody:
      'हर VASTRA सिल्हूट मिलान, कोमो, बिएला और पोर्टो की प्रतिष्ठित मिलों से शुरू होता है। हम केवल शुद्ध प्राकृतिक रेशों—वर्जिन वूल, मंगोलियाई कश्मीरी, बेल्जियन लिनन और मलबरी सिल्क का उपयोग करते हैं।',
    readStory: 'हमारी कहानी पढ़ें',
    collectionsKicker: 'संपादकीय अध्याय',
    collectionsTitle: 'कलेक्शन के अनुसार खोजें',
    quickAdd: 'जल्दी जोड़ें',
    searchPlaceholder: 'परिधान, कपड़ा या कलेक्शन खोजें...',
    shoppingBag: 'शॉपिंग बैग',
    emptyBag: 'आपका बैग खाली है',
    continueShopping: 'खरीदारी जारी रखें',
    proceedCheckout: 'चेकआउट पर जाएं',
    subtotal: 'उपयोग',
    shipping: 'अनुमानित शिपिंग',
    complimentary: 'निःशुल्क',
    tax: 'अनुमानित कर (8%)',
    total: 'कुल राशि',
    language: 'भाषा',
    currency: 'मुद्रा',
    newsletterTitle: 'मौसमी सूचना',
    subscribe: 'सदस्य बनें',
    footerTagline: 'प्राकृतिक यूरोपीय रेशों से निर्मित शांत आर्किटेक्चरल परिधान—लंबे समय तक पहनने के लिए सीमित संस्करण।',
  },
  fr: {
    navAll: 'Tout',
    navShop: 'Boutique',
    navWomen: 'Femme',
    navMen: 'Homme',
    navCollections: 'Collections',
    navAuctions: 'Enchères',
    navBattle: 'Duel Mode',
    navSwap: 'Troc Mode',
    navAbout: 'Maison',
    searchLabel: 'Chercher',
    bag: 'Panier',
    newArrivalLine1: 'Nouveaux',
    newArrivalLine2: 'Arrivages',
    heroSeason: 'Automne / Hiver 2026',
    heroTitle: 'L’Allure\nSilencieuse',
    heroSubtitle: 'Manteaux sculptés, soie de mûrier et maroquinerie conçus pour durer.',
    heroCta: 'Découvrir la collection',
    heroSecondaryCta: 'Nouveautés',
    featuredKicker: 'Sélection éditoriale',
    featuredTitle: 'Pièces signatures',
    viewCatalog: 'Voir tout le catalogue',
    atelierKicker: '01. Philosophie des matières',
    atelierTitle: 'Retenue, proportion et nobles étoffes naturelles',
    atelierBody:
      'Chaque silhouette VASTRA naît dans des ateliers historiques à Milan, Côme, Biella et Porto. Nous coupons exclusivement des fibres naturelles d’origine unique.',
    readStory: 'Lire notre histoire',
    collectionsKicker: 'Chapitres éditoriaux',
    collectionsTitle: 'Explorer par collection',
    quickAdd: 'Ajout rapide',
    searchPlaceholder: 'Rechercher un vêtement, une matière ou une collection...',
    shoppingBag: 'Panier',
    emptyBag: 'Votre panier est vide',
    continueShopping: 'Continuer les achats',
    proceedCheckout: 'Passer la commande',
    subtotal: 'Sous-total',
    shipping: 'Livraison estimée',
    complimentary: 'Offerte',
    tax: 'Taxes estimées (8 %)',
    total: 'Total',
    language: 'Langue',
    currency: 'Devise',
    newsletterTitle: 'Journal de saison',
    subscribe: 'S’inscrire',
    footerTagline: 'Vêtements architecturaux coupés dans des fibres naturelles européennes en éditions limitées.',
  },
  ar: {
    navAll: 'الكل',
    navShop: 'المتجر',
    navWomen: 'نساء',
    navMen: 'رجال',
    navCollections: 'المجموعات',
    navAuctions: 'المزادات',
    navBattle: 'تحدي الأزياء',
    navSwap: 'تبادل الأزياء',
    navAbout: 'عن الدار',
    searchLabel: 'بحث',
    bag: 'الحقيبة',
    newArrivalLine1: 'وصل',
    newArrivalLine2: 'حديثاً',
    heroSeason: 'خريف / شتاء 2026',
    heroTitle: 'أناقة\nبصمت',
    heroSubtitle: 'معاطف معمارية وحرير التوت وإكسسوارات جلدية فاخرة لإطلالة خالدة.',
    heroCta: 'تسوّق المجموعة',
    heroSecondaryCta: 'وصل حديثاً',
    featuredKicker: 'مختارات الدار',
    featuredTitle: 'القطع المميزة',
    viewCatalog: 'عرض الكتالوج الكامل',
    atelierKicker: '01. فلسفة الخامات',
    atelierTitle: 'البساطة والتوازن والأقمشة الطبيعية الأصيلة',
    atelierBody:
      'تبدأ كل قطعة من VASTRA في أعرق المصانع في ميلانو وكومو وبييلا وبورتو باستخدام الألياف الطبيعية الخالصة.',
    readStory: 'اقرأ قصتنا',
    collectionsKicker: 'فصول الموسم',
    collectionsTitle: 'استكشف حسب المجموعة',
    quickAdd: 'إضافة سريعة',
    searchPlaceholder: 'ابحث عن قطعة أو خامة أو مجموعة...',
    shoppingBag: 'حقيبة التسوق',
    emptyBag: 'حقيبتك فارغة',
    continueShopping: 'مواصلة التسوق',
    proceedCheckout: 'إتمام الطلب',
    subtotal: 'المجموع الفرعي',
    shipping: 'الشحن التقديري',
    complimentary: 'مجاني',
    tax: 'الضريبة التقديرية (8%)',
    total: 'الإجمالي',
    language: 'اللغة',
    currency: 'العملة',
    newsletterTitle: 'الرسالة الموسمية',
    subscribe: 'اشترك',
    footerTagline: 'أزياء معمارية هادئة من ألياف أوروبية طبيعية بإصدارات موسمية محدودة.',
  },
  it: {
    navAll: 'Tutto',
    navShop: 'Boutique',
    navWomen: 'Donna',
    navMen: 'Uomo',
    navCollections: 'Collezioni',
    navAuctions: 'Aste',
    navBattle: 'Sfida Moda',
    navSwap: 'Scambio Moda',
    navAbout: 'Atelier',
    searchLabel: 'Cerca',
    bag: 'Borsa',
    newArrivalLine1: 'Nuovi',
    newArrivalLine2: 'Arrivi',
    heroSeason: 'Autunno / Inverno 2026',
    heroTitle: 'Essenza\nDella Forma',
    heroSubtitle: 'Cappotti scultorei, seta di gelso e pelletteria progettati per un guardaroba senza tempo.',
    heroCta: 'Scopri la collezione',
    heroSecondaryCta: 'Nuovi arrivi',
    featuredKicker: 'Selezione curata',
    featuredTitle: 'Capi iconici',
    viewCatalog: 'Vedi tutto il catalogo',
    atelierKicker: '01. Filosofia dei materiali',
    atelierTitle: 'Equilibrio, proporzione e fibre naturali autentiche',
    atelierBody:
      'Ogni silhouette VASTRA nasce in storici lanifici e seterie tra Milano, Como, Biella e Porto. Utilizziamo esclusivamente fibre naturali monorigine: lana vergine, cashmere, lino belga e seta di gelso.',
    readStory: 'La nostra storia',
    collectionsKicker: 'Capitoli editoriali',
    collectionsTitle: 'Esplora per collezione',
    quickAdd: 'Aggiungi',
    searchPlaceholder: 'Cerca capi, tessuti o collezioni...',
    shoppingBag: 'Borsa',
    emptyBag: 'La tua borsa è vuota',
    continueShopping: 'Continua lo shopping',
    proceedCheckout: 'Procedi al checkout',
    subtotal: 'Subtotale',
    shipping: 'Spedizione stimata',
    complimentary: 'Gratuita',
    tax: 'Tasse stimate (8%)',
    total: 'Totale',
    language: 'Lingua',
    currency: 'Valuta',
    newsletterTitle: 'Dispaccio stagionale',
    subscribe: 'Iscriviti',
    footerTagline: 'Capi architettonici in fibre naturali europee realizzati in piccole edizioni stagionali.',
  },
};

export function t(lang: SupportedLanguage): TranslationStrings {
  return TRANSLATIONS[lang] || TRANSLATIONS.en;
}

export function resolveFirebaseLanguageTarget(
  explicitLanguage: SupportedLanguage | null | undefined,
): { mode: 'explicit'; languageCode: SupportedLanguage } | { mode: 'device' } {
  if (explicitLanguage && explicitLanguage in TRANSLATIONS) {
    return { mode: 'explicit', languageCode: explicitLanguage };
  }
  return { mode: 'device' };
}
