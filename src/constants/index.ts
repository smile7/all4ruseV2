export const EVENTS_BUCKET = "event-images";
export const AVATARS_BUCKET = "avatars";
export const ARTICLES_BUCKET = "article-images";

/**
 * Stored images are immutable — every upload gets a unique path and replacing an
 * image writes a new one — so browsers, the CDN and the image optimizer can hold
 * them for a year. Supabase defaults to one hour, which made the optimizer
 * re-fetch every original hourly and dominated our storage egress.
 */
export const UPLOAD_CACHE_CONTROL = "31536000";
export const EVENTS_PAGE_SIZE = 12;
/** Max event ids per GET /api/event-likes request. */
export const EVENT_LIKE_COUNTS_MAX_IDS = 200;
export const ARTICLES_PAGE_SIZE = 12;
export const ARTICLES_TEASER_COUNT = 3;
export const ARTICLES_RELATED_COUNT = 3;

/**
 * Minimum upcoming events for a tag hub page to be indexable. Below this the
 * page is too thin to rank and only dilutes crawl budget, so it renders
 * `noindex, follow` and stays out of the sitemap.
 */
export const MIN_INDEXABLE_TAG_EVENTS = 3;

/**
 * Same rule for the date landing pages (`/events/today`, `/events/this-weekend`,
 * `/events/2026-10`). These overlap the homepage by nature, so a sparse one is
 * near-duplicate content and stays `noindex, follow`.
 */
export const MIN_INDEXABLE_PERIOD_EVENTS = 3;

/** How many months ahead get their own `/events/YYYY-MM` landing page. */
export const EVENT_PERIOD_MONTHS_AHEAD = 12;

/** Article byline. A person's name is identical in every locale, so it never goes through next-intl. */
export const DEFAULT_ARTICLE_AUTHOR = "Силвена Митева";

/** Author profile links, emitted as JSON-LD `sameAs`. Empty = the key is omitted. */
export const ARTICLE_AUTHOR_LINKS: string[] = [];
export const PAST_EVENTS_WINDOW_DAYS = 15;
/** Partner iframe: Sofia calendar days from today (today + next 2). */
export const EMBED_UPCOMING_DAYS = 3;
export const THEME_STORE_KEY = "theme";
export const FALLBACK_IMAGE = "/no_image_available.jpg";
/** Site share image, 1200×630. Open Graph, Twitter, and JSON-LD when a page has no own photo. */
export const OG_IMAGE_PATH = "/og-home.jpg";
export const OG_IMAGE = {
  url: OG_IMAGE_PATH,
  width: 1200,
  height: 630,
  alt: "Русе се случва – всички събития на едно място",
  type: "image/jpeg",
} as const;
export const SCHEMA_FALLBACK_IMAGE = OG_IMAGE_PATH;
export const DEFAULT_AVATAR = "/cat.png";
export const DEBOUNCE_MS = 400;
export const RELATED_EVENTS_COUNT = 9;
export const RELATED_EVENTS_MIN_COUNT = 5;
export const EMPTY_DISPLAY = "—";

export const FACEBOOK_URL =
  "https://www.facebook.com/profile.php?id=61586926929594";
export const INSTAGRAM_URL = "https://www.instagram.com/all4ruse";
export const TIKTOK_URL = "https://www.tiktok.com/@all4ruse";
export const FACEBOOK_BRAND_COLOR = "#1877F2";
export const INSTAGRAM_BRAND_COLOR = "#E4405F";

/** Public advertise page. In-page CTAs on that route use `ADVERTISE_CONTACT_HASH`. */
export const ADVERTISE_HREF = "/advertise";
/** Hash target for the advertising contact form on `/advertise`. */
export const ADVERTISE_CONTACT_HASH = "contact";

export const LOCALES = ["bg", "en", "ua", "ro"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "bg";

export const BREAKPOINTS = {
  sm: "640px",
  md: "768px",
  lg: "1024px",
  xl: "1280px",
  "2xl": "1536px",
} as const;

export type ScreenSize = keyof typeof BREAKPOINTS;

export const DEFAULT_PROFILE_COLOR = "#ea580c";

export const PROFILE_COLOR_SWATCHES = [
  { label: "Оранжев", value: "#ea580c" },
  { label: "Кехлибар", value: "#d97706" },
  { label: "Жълт", value: "#eab308" },
  { label: "Златист", value: "#ca8a04" },
  { label: "Жълтозелен", value: "#65a30d" },
  { label: "Зелен", value: "#16a34a" },
  { label: "Циан", value: "#0891b2" },
  { label: "Сапфир", value: "#2563eb" },
  { label: "Индиго", value: "#4f46e5" },
  { label: "Виолетов", value: "#7c3aed" },
  { label: "Розов", value: "#db2777" },
  { label: "Червен", value: "#dc2626" },
  { label: "Тъмносин", value: "#1e3a5f" },
  { label: "Тъмен", value: "#1e293b" },
] as const;

export type ProfileColorSwatch = (typeof PROFILE_COLOR_SWATCHES)[number];

export const TAG_COLOR_CLASSES = [
  "bg-rose-50     text-rose-500     dark:bg-rose-950/50     dark:text-rose-300",
  "bg-sky-50      text-sky-500      dark:bg-sky-950/50      dark:text-sky-300",
  "bg-violet-50   text-violet-500   dark:bg-violet-950/50   dark:text-violet-300",
  "bg-emerald-50  text-emerald-600  dark:bg-emerald-950/50  dark:text-emerald-300",
  "bg-amber-50    text-amber-500    dark:bg-amber-950/50    dark:text-amber-300",
  "bg-fuchsia-50  text-fuchsia-500  dark:bg-fuchsia-950/50  dark:text-fuchsia-300",
  "bg-teal-50     text-teal-600     dark:bg-teal-950/50     dark:text-teal-300",
  "bg-orange-50   text-orange-500   dark:bg-orange-950/50   dark:text-orange-300",
] as const;
