import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState, useRef, useEffect, useMemo } from "react";
import {
  Utensils,
  MapPin,
  Clock,
  Share2,
  ExternalLink,
  QrCode,
  Download,
  BadgeCheck,
  Users,
  Eye,
  Store,
  ArrowLeft,
  Sparkles,
  ChevronRight,
  Maximize2,
  Info,
  Calendar,
  Layers,
  Heart,
  Navigation,
  Image as ImageIcon,
} from "lucide-react";
import { SitePage } from "@/components/SiteLayout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { toast } from "sonner";
import { APP_NAME } from "@/lib/config";
import { getOptimizedBannerUrl, getDefaultBanner } from "@/lib/banner-presets";
import { getPublicStorefront } from "@/lib/menu.functions";

interface StorefrontPreviewData {
  slug?: string;
  name?: string;
  description?: string | null;
  address?: string | null;
  city?: string;
  hours?: string | null;
  logoUrl?: string | null;
  coverUrl?: string | null;
  isPureVeg?: boolean;
  categoryCount?: number;
  dishCount?: number;
  menuViews?: number;
  profileVisits?: number;
}

function readStorefrontPreview(targetSlug?: string): StorefrontPreviewData | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem("menuly_storefront_preview");
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StorefrontPreviewData;
    if (!parsed?.name) return null;
    if (targetSlug && parsed.slug && parsed.slug !== targetSlug) return null;
    return parsed;
  } catch {
    return null;
  }
}

function StorefrontLoadingView({ slug }: { slug?: string | undefined }) {
  const [preview] = useState<StorefrontPreviewData | null>(() => readStorefrontPreview(slug));

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  }, [slug]);

  if (preview?.name) {
    const openStatus = isOpenNow(preview.hours);
    return (
      <SitePage>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 pb-24 space-y-6">
          <div className="flex items-center gap-2 text-xs text-muted-foreground pb-1">
            <Link to="/restaurants" className="hover:text-foreground inline-flex items-center gap-1 font-semibold">
              <ArrowLeft className="size-3.5" />
              <span>Community Directory</span>
            </Link>
            <span>/</span>
            <span className="text-foreground font-medium truncate max-w-xs">{preview.name}</span>
          </div>

          <div className="relative rounded-3xl overflow-hidden border border-border/80 bg-card shadow-soft">
            <div className="relative h-56 sm:h-80 md:h-96 w-full bg-gradient-to-br from-stone-900 via-neutral-800 to-stone-900 overflow-hidden select-none">
              <img
                src={getOptimizedBannerUrl(preview.coverUrl, preview.slug || slug, 1400)}
                alt={`${preview.name} dining banner`}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />

              <div className="absolute top-3 left-3 sm:top-4 sm:left-4">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-black/55 backdrop-blur-md border border-white/15 text-white/95">
                  <Clock className="size-3 text-amber-300 shrink-0" />
                  <span>{openStatus ? (preview.isPureVeg ? "Open Now · Pure Veg" : "Open Now") : "Currently Closed"}</span>
                </div>
              </div>

              <div className="absolute bottom-3 left-3 right-3 sm:bottom-6 sm:left-6 sm:right-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3.5">
                <div className="flex items-end gap-3 sm:gap-4 min-w-0">
                  <div className="relative size-16 sm:size-22 md:size-24 rounded-2xl sm:rounded-3xl border-2 sm:border-3 border-background bg-card overflow-hidden shadow-2xl flex items-center justify-center shrink-0">
                    {preview.logoUrl ? (
                      <img src={preview.logoUrl} alt={preview.name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full bg-primary/10 flex items-center justify-center font-display font-black text-xl sm:text-3xl text-primary">
                        {preview.name.charAt(0).toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 pb-0.5 text-white flex-1">
                    <h1 className="font-display text-lg sm:text-2xl md:text-3xl font-black drop-shadow-md flex items-center gap-1.5 truncate">
                      <span className="truncate">{preview.name}</span>
                      <BadgeCheck className="size-4 sm:size-5 text-amber-300 shrink-0 inline" />
                    </h1>
                    <p className="text-xs sm:text-sm text-white/90 flex items-center gap-1.5 mt-0.5 truncate">
                      <MapPin className="size-3.5 sm:size-4 text-amber-400 shrink-0" />
                      <span className="truncate">{preview.address || preview.city || "India"}</span>
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {preview.description && (
              <div className="p-4 sm:p-6 bg-card">
                <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">{preview.description}</p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
            <div className="rounded-2xl border border-border/70 bg-card p-3.5 text-center shadow-2xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Profile Visits</p>
              <p className="text-xl font-black text-foreground mt-1">{(preview.profileVisits ?? 0).toLocaleString()}</p>
            </div>
            <div className="rounded-2xl border border-border/70 bg-card p-3.5 text-center shadow-2xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Menu Views</p>
              <p className="text-xl font-black text-foreground mt-1">{(preview.menuViews ?? 0).toLocaleString()}</p>
            </div>
            <div className="rounded-2xl border border-border/70 bg-card p-3.5 text-center shadow-2xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Dishes</p>
              <p className="text-xl font-black text-foreground mt-1">{preview.dishCount ?? 0}</p>
            </div>
            <div className="rounded-2xl border border-border/70 bg-card p-3.5 text-center shadow-2xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Categories</p>
              <p className="text-xl font-black text-foreground mt-1">{preview.categoryCount ?? 0}</p>
            </div>
          </div>

          <div className="rounded-2xl border border-border/70 bg-card px-5 py-6 shadow-xs flex flex-col items-center gap-3 text-center">
            <div className="w-44 h-1 rounded-full bg-muted overflow-hidden">
              <div className="h-full w-2/5 rounded-full bg-primary animate-auth-progress" />
            </div>
            <p className="text-xs font-semibold text-muted-foreground">Loading full menu highlights &amp; QR stand...</p>
          </div>
        </div>
      </SitePage>
    );
  }

  return (
    <SitePage>
      <div className="max-w-lg mx-auto px-4 py-16 sm:py-24">
        <div className="rounded-3xl border border-border/80 bg-card p-8 sm:p-10 text-center shadow-soft space-y-4">
          <div className="mx-auto size-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
            <Store className="size-6" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold text-foreground">Opening Restaurant Profile</h2>
            <p className="text-xs text-muted-foreground">
              Fetching menu, photos &amp; location details...
            </p>
          </div>
          <div className="mx-auto w-48 h-1 rounded-full bg-muted overflow-hidden">
            <div className="h-full w-2/5 rounded-full bg-primary animate-auth-progress" />
          </div>
        </div>
      </div>
    </SitePage>
  );
}

function RestaurantStorefrontPending() {
  const params = Route.useParams() as { slug?: string };
  return <StorefrontLoadingView slug={params?.slug} />;
}

export const Route = createFileRoute("/restaurants/$slug")({
  pendingMs: 300,
  pendingMinMs: 200,
  pendingComponent: RestaurantStorefrontPending,
  loader: ({ params }) => getPublicStorefront({ data: params.slug }),
  head: ({ loaderData, params }) => {
    const slug = params?.slug ?? "";
    const name = loaderData?.name || "Verified Restaurant Profile";
    const city = loaderData?.city && loaderData.city !== "India" ? loaderData.city : "India";
    const title = loaderData
      ? `${name} (${city}) — Live QR Menu, Dishes & Location | ${APP_NAME}`
      : `Restaurant Profile & Live QR Menu — ${APP_NAME}`;
    const desc =
      loaderData?.description?.trim() ||
      (loaderData
        ? `Browse ${name}'s digital menu with ${loaderData.dishCount} dishes in ${city}. View prices, timings, photos & instant QR ordering powered by ${APP_NAME}.`
        : `Explore live digital menus, chef specials, location, and contactless dining powered by ${APP_NAME}.`);
    const banner =
      loaderData?.coverUrl ||
      loaderData?.logoUrl ||
      "https://www.menulyindia.online/assets/menuly-banner.png";

    return {
      meta: [
        { title },
        { name: "description", content: desc },
        {
          name: "keywords",
          content: `${name}, ${name} menu, ${name} ${city}, digital QR menu, ${APP_NAME}`,
        },
        { property: "og:type", content: "restaurant" },
        { property: "og:site_name", content: "Menuly India" },
        { property: "og:title", content: title },
        { property: "og:description", content: desc },
        { property: "og:url", content: `https://www.menulyindia.online/restaurants/${slug}` },
        { property: "og:image", content: banner },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: desc },
        { name: "twitter:image", content: banner },
      ],
      links: [
        { rel: "canonical", href: `https://www.menulyindia.online/restaurants/${slug}` },
      ],
    };
  },
  component: RestaurantStorefrontPage,
});

interface MenuItem {
  id: string;
  name: string;
  description: string | null;
  price: number;
  imageUrl: string | null;
  isVeg: boolean;
  available: boolean;
}

interface MenuCategory {
  id: string;
  name: string;
  itemCount: number;
  items: MenuItem[];
}

interface StorefrontDetail {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  address: string | null;
  directionsUrl?: string | null;
  city: string;
  hours: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
  isPureVeg: boolean;
  isFeatured: boolean;
  galleryPhotos: string[];
  categoryCount: number;
  dishCount: number;
  menuViews: number;
  profileVisits: number;
  createdAt: string;
  phone: string | null;
  whatsapp: string | null;
  qrFg: string;
  qrBg: string;
  qrCorner: string;
  categories: MenuCategory[];
}

function isOpenNow(hoursString?: string | null): boolean {
  if (!hoursString) return true;
  const lower = hoursString.toLowerCase();
  if (lower.includes("24 hour") || lower.includes("24x7")) return true;
  const now = new Date();
  const currentHour = now.getHours();
  return currentHour >= 10 && currentHour < 23;
}

function RestaurantStorefrontPage() {
  const loaderRestaurant = Route.useLoaderData() as StorefrontDetail | null | undefined;
  const rawParams = Route.useParams() as { slug?: string };
  const slug = rawParams?.slug || "";
  const navigate = useNavigate();

  // Interactive QR Code styling references
  const qrBoxRef = useRef<HTMLDivElement>(null);
  const qrInstanceRef = useRef<any>(null);

  // Active Category filter
  const [activeCategoryId, setActiveCategoryId] = useState<string>("all");

  // Lightbox modal for gallery & dish photos
  const [lightboxImage, setLightboxImage] = useState<{ url: string; title: string } | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  }, [slug]);

  // Fetch full restaurant storefront profile from backend (seeded by SSR loaderData for instant SEO HTML)
  const { data, isLoading, isError, refetch } = useQuery<{ success: boolean; restaurant: StorefrontDetail }>({
    queryKey: ["community-restaurant-detail", slug],
    queryFn: async () => {
      const res = await fetch(`/api/community/restaurant/${slug}`);
      if (!res.ok) throw new Error("Restaurant not found or inactive");
      return res.json();
    },
    ...(loaderRestaurant
      ? { initialData: { success: true, restaurant: loaderRestaurant }, initialDataUpdatedAt: 0 }
      : {}),
    staleTime: 60_000,
  });

  const restaurant = data?.restaurant;

  // Render styled QR code on client mount
  useEffect(() => {
    let alive = true;
    if (!restaurant || typeof window === "undefined") return;

    const menuUrl = `${window.location.origin}/menu/${restaurant.slug}`;

    import("qr-code-styling")
      .then(({ default: QRCodeStyling }) => {
        if (!alive || !qrBoxRef.current) return;
        qrBoxRef.current.innerHTML = "";

        const qrOptions: any = {
          width: 240,
          height: 240,
          type: "svg",
          data: menuUrl,
          margin: 6,
          qrOptions: {
            typeNumber: 0,
            mode: "Byte",
            errorCorrectionLevel: "Q",
          },
          imageOptions: {
            hideBackgroundDots: true,
            imageSize: 0.32,
            margin: 4,
            crossOrigin: "anonymous",
          },
          dotsOptions: {
            color: restaurant.qrFg || "#1a1f1c",
            type: "rounded",
          },
          backgroundOptions: {
            color: restaurant.qrBg || "#ffffff",
          },
          cornersSquareOptions: {
            color: restaurant.qrCorner || "#1a1f1c",
            type: "extra-rounded",
          },
          cornersDotOptions: {
            color: restaurant.qrCorner || "#1a1f1c",
            type: "dot",
          },
        };

        if (restaurant.logoUrl) {
          qrOptions.image = restaurant.logoUrl;
        }

        const qr = new QRCodeStyling(qrOptions);
        qrInstanceRef.current = qr;
        qr.append(qrBoxRef.current);
      })
      .catch((err) => {
        console.warn("Could not render QR canvas:", err);
      });

    return () => {
      alive = false;
    };
  }, [restaurant]);

  // Download high-resolution QR
  const handleDownloadQr = () => {
    if (!restaurant) return;
    if (qrInstanceRef.current) {
      qrInstanceRef.current.download({
        name: `${restaurant.slug}-menu-qr`,
        extension: "png",
      });
      toast.success("QR Code downloaded! You can print or place this on tables.");
    }
  };

  // Share restaurant storefront
  const handleShare = () => {
    if (!restaurant) return;
    const url = window.location.href;
    if (navigator.share) {
      navigator
        .share({
          title: `${restaurant.name} — Live Digital Menu on ${APP_NAME}`,
          text: `Check out ${restaurant.name}'s menu, specials, and QR ordering on Menuly!`,
          url,
        })
        .catch(() => {});
    } else {
      navigator.clipboard.writeText(url);
      toast.success("Restaurant storefront link copied to clipboard!");
    }
  };

  // Google Maps Directions link (prefers owner's explicit Google Maps share URL)
  const directionsUrl = useMemo(() => {
    if (!restaurant) return "#";
    if (restaurant.directionsUrl && /^https?:\/\//i.test(restaurant.directionsUrl.trim())) {
      return restaurant.directionsUrl.trim();
    }
    const q = encodeURIComponent(`${restaurant.name}, ${restaurant.address || restaurant.city || "India"}`);
    return `https://www.google.com/maps/search/?api=1&query=${q}`;
  }, [restaurant]);

  // Filtered categories and dishes
  const displayedCategories = useMemo(() => {
    if (!restaurant?.categories) return [];
    if (activeCategoryId === "all") return restaurant.categories;
    return restaurant.categories.filter((cat) => cat.id === activeCategoryId);
  }, [restaurant, activeCategoryId]);

  // Total visible dishes count
  const allDishes = useMemo(() => {
    if (!restaurant?.categories) return [];
    return restaurant.categories.flatMap((cat) => cat.items);
  }, [restaurant]);

  // Curated Ambience & Gallery items (prefers owner-uploaded gallery photos, otherwise shows restaurant cover & signature dish photos)
  const galleryItems = useMemo(() => {
    if (!restaurant) return [];
    if (restaurant.galleryPhotos && restaurant.galleryPhotos.length > 0) {
      return restaurant.galleryPhotos.map((url, idx) => ({
        url,
        title: `${restaurant.name} photo ${idx + 1}`,
      }));
    }
    const items: Array<{ url: string; title: string }> = [];
    const seen = new Set<string>();
    if (restaurant.coverUrl && restaurant.coverUrl.trim()) {
      const optimizedCover = getOptimizedBannerUrl(restaurant.coverUrl, restaurant.slug, 900);
      seen.add(optimizedCover);
      items.push({ url: optimizedCover, title: `${restaurant.name} ambience` });
    }
    for (const dish of allDishes) {
      if (dish.imageUrl && dish.imageUrl.trim() && !seen.has(dish.imageUrl)) {
        seen.add(dish.imageUrl);
        items.push({ url: dish.imageUrl, title: dish.name });
        if (items.length >= 8) break;
      }
    }
    return items;
  }, [restaurant, allDishes]);

  // Dynamic Open / Closed
  const openStatus = isOpenNow(restaurant?.hours);

  // -----------------------------------------------------------------
  // 1. FORMAL LOADING STATE (No Ugly Grey Skeletons)
  // -----------------------------------------------------------------
  if (isLoading) {
    return <StorefrontLoadingView slug={slug} />;
  }

  // -----------------------------------------------------------------
  // 2. ERROR OR NOT FOUND STATE
  // -----------------------------------------------------------------
  if (isError || !restaurant) {
    return (
      <SitePage>
        <div className="max-w-md mx-auto px-4 py-24 text-center space-y-5">
          <div className="size-16 mx-auto rounded-3xl bg-destructive/10 text-destructive flex items-center justify-center">
            <Store className="size-8" />
          </div>
          <h1 className="font-display text-2xl font-bold text-foreground">Restaurant Profile Not Found</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            This restaurant is either unpublished, temporarily offline, or the link may be outdated.
          </p>
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Button asChild variant="outline" className="rounded-xl font-bold">
              <Link to="/restaurants">
                <ArrowLeft className="size-4 mr-1.5" /> Back to Community
              </Link>
            </Button>
            <Button onClick={() => refetch()} className="rounded-xl font-bold">
              Try Again
            </Button>
          </div>
        </div>
      </SitePage>
    );
  }

  // -----------------------------------------------------------------
  // 3. MAIN STOREFRONT PROFILE RENDER
  // -----------------------------------------------------------------
  return (
    <SitePage>
      <div className="relative pb-24">
        {/* Ambient Top Glow */}
        <div className="pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 w-full max-w-7xl h-96 bg-gradient-to-b from-primary/15 via-emerald-500/5 to-transparent blur-3xl opacity-75 -z-10" />

        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6">
          {/* Breadcrumb Navigation */}
          <div className="flex items-center gap-2 text-xs text-muted-foreground pb-4">
            <Link to="/restaurants" className="hover:text-foreground inline-flex items-center gap-1 font-semibold transition-colors">
              <ArrowLeft className="size-3.5" />
              <span>Community Directory</span>
            </Link>
            <span>/</span>
            <span className="text-foreground font-medium truncate max-w-xs">{restaurant.name}</span>
          </div>

          {/* ------------------------------------------------------------- */}
          {/* LUXURY BANNER & BRAND HEADER                                  */}
          {/* ------------------------------------------------------------- */}
          <div className="relative rounded-3xl overflow-hidden border border-border/80 bg-card shadow-soft">
            {/* Cover Banner (Aesthetic Curated Ambience Banner with Fallback) */}
            <div className="relative h-56 sm:h-80 md:h-96 w-full bg-gradient-to-br from-stone-900 via-neutral-800 to-stone-900 overflow-hidden select-none">
              <img
                src={getOptimizedBannerUrl(restaurant.coverUrl, restaurant.slug, 1400)}
                alt={`${restaurant.name} dining banner`}
                loading="eager"
                decoding="async"
                className="w-full h-full object-cover transition-transform duration-700 hover:scale-102"
                onError={(e) => {
                  const target = e.currentTarget;
                  const fallback = getDefaultBanner(restaurant.slug);
                  if (target.src !== fallback) {
                    target.src = fallback;
                  }
                }}
              />

              {/* Gradient Scrim */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />

              {/* Top Bar Floating Badges */}
              <div className="absolute top-3 left-3 right-3 sm:top-4 sm:left-4 sm:right-4 flex items-center justify-between gap-2 z-10">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-black/55 backdrop-blur-md border border-white/15 text-white/95 select-none">
                  <Clock className="size-3 text-amber-300 shrink-0" />
                  <span>
                    {openStatus
                      ? restaurant.isPureVeg
                        ? "Open Now · Pure Veg"
                        : "Open Now"
                      : "Currently Closed"}
                  </span>
                </div>

                {/* Quick Share Button (Clean Vector Icon, No Emojis) */}
                <button
                  type="button"
                  onClick={handleShare}
                  className="flex size-9 items-center justify-center rounded-full bg-black/60 hover:bg-black/85 text-white backdrop-blur-md transition-all shadow-md cursor-pointer"
                  title="Share Storefront Profile"
                >
                  <Share2 className="size-4" />
                </button>
              </div>

              {/* Bottom Floating Info Over Banner (Fully Responsive for Mobile & Desktop) */}
              <div className="absolute bottom-3 left-3 right-3 sm:bottom-6 sm:left-6 sm:right-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3.5 sm:gap-4 z-10">
                <div className="flex items-end gap-3 sm:gap-4 min-w-0">
                  {/* Floating Logo */}
                  <div className="relative size-16 sm:size-22 md:size-24 rounded-2xl sm:rounded-3xl border-2 sm:border-3 border-background bg-card overflow-hidden shadow-2xl flex items-center justify-center shrink-0">
                    {restaurant.logoUrl ? (
                      <img
                        src={restaurant.logoUrl}
                        alt={restaurant.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-primary/10 flex items-center justify-center font-display font-black text-xl sm:text-3xl text-primary">
                        {restaurant.name.charAt(0).toUpperCase()}
                      </div>
                    )}
                  </div>

                  {/* Title & Location */}
                  <div className="min-w-0 pb-0.5 sm:pb-1 text-white flex-1">
                    <h1 className="font-display text-lg sm:text-2xl md:text-3xl font-black drop-shadow-md flex items-center gap-1.5 sm:gap-2 truncate">
                      <span className="truncate">{restaurant.name}</span>
                      <span title="Menuly Verified Partner">
                        <BadgeCheck className="size-4 sm:size-5 text-amber-300 shrink-0 inline" />
                      </span>
                    </h1>
                    <p className="text-xs sm:text-sm text-white/90 drop-shadow-xs flex items-center gap-1.5 mt-0.5 sm:mt-1 truncate">
                      <MapPin className="size-3.5 sm:size-4 text-amber-400 shrink-0" />
                      <span className="truncate">{restaurant.address || restaurant.city || "India"}</span>
                    </p>
                  </div>
                </div>

                {/* Direct CTA on Banner */}
                <a
                  href={`/menu/${restaurant.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-11 sm:h-12 px-6 rounded-2xl font-bold bg-gradient-to-r from-amber-500 via-orange-500 to-rose-600 hover:from-amber-600 hover:via-orange-600 hover:to-rose-700 text-white text-xs sm:text-sm shadow-[0_4px_20px_rgba(245,158,11,0.4)] hover:shadow-[0_6px_28px_rgba(245,158,11,0.55)] border border-amber-300/30 transition-all duration-200 cursor-pointer shrink-0"
                >
                  <QrCode className="size-4" />
                  <span>Open Digital Menu</span>
                  <ExternalLink className="size-3.5 opacity-80" />
                </a>
              </div>
            </div>

            {/* Sub-Header Details & Description Bar */}
            <div className="p-4 sm:p-6 bg-card space-y-4">
              {restaurant.description && (
                <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                  {restaurant.description}
                </p>
              )}

              {/* Action Buttons (Strictly zero personal phone/number exposure for owner privacy) */}
              <div className="flex flex-wrap items-center gap-2 sm:gap-3 pt-1">
                {/* Google Maps Directions */}
                <a
                  href={directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl border border-border/80 bg-background hover:bg-muted text-xs font-bold transition-colors cursor-pointer"
                >
                  <Navigation className="size-3.5 text-primary" />
                  <span>Get Directions</span>
                </a>

                {/* Operating Hours */}
                <div className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-muted/50 border border-border/60 text-xs text-muted-foreground">
                  <Clock className="size-3.5 text-primary shrink-0" />
                  <span>{restaurant.hours || "Mon–Sun, 10:00 AM – 11:00 PM"}</span>
                </div>

                {/* Share Profile */}
                <button
                  type="button"
                  onClick={handleShare}
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl border border-border/80 bg-background hover:bg-muted text-xs font-bold transition-colors cursor-pointer"
                >
                  <Share2 className="size-3.5 text-primary" />
                  <span>Share Profile</span>
                </button>
              </div>
            </div>
          </div>

          {/* ------------------------------------------------------------- */}
          {/* STATS METRIC ROW (Profile Visits, Menu Views, Dishes, Cats)  */}
          {/* ------------------------------------------------------------- */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mt-6">
            <div className="rounded-2xl border border-border/70 bg-card p-4 shadow-xs text-center">
              <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-muted-foreground uppercase tracking-wider">
                <Users className="size-3.5 text-emerald-500" />
                <span>Profile Visits</span>
              </div>
              <p className="mt-1 font-display text-2xl font-black text-foreground">
                {restaurant.profileVisits.toLocaleString()}
              </p>
            </div>

            <div className="rounded-2xl border border-border/70 bg-card p-4 shadow-xs text-center">
              <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-muted-foreground uppercase tracking-wider">
                <Eye className="size-3.5 text-primary" />
                <span>Menu Views</span>
              </div>
              <p className="mt-1 font-display text-2xl font-black text-foreground">
                {restaurant.menuViews.toLocaleString()}
              </p>
            </div>

            <div className="rounded-2xl border border-border/70 bg-card p-4 shadow-xs text-center">
              <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-muted-foreground uppercase tracking-wider">
                <Utensils className="size-3.5 text-amber-500" />
                <span>Dishes</span>
              </div>
              <p className="mt-1 font-display text-2xl font-black text-foreground">{restaurant.dishCount}</p>
            </div>

            <div className="rounded-2xl border border-border/70 bg-card p-4 shadow-xs text-center">
              <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-muted-foreground uppercase tracking-wider">
                <Layers className="size-3.5 text-blue-500" />
                <span>Categories</span>
              </div>
              <p className="mt-1 font-display text-2xl font-black text-foreground">{restaurant.categoryCount}</p>
            </div>
          </div>

          {/* ------------------------------------------------------------- */}
          {/* TWO COLUMN GRID: MENU SHOWCASE (Left) & LIVE QR STAND (Right)  */}
          {/* ------------------------------------------------------------- */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mt-10">
            {/* Left 8 Columns: Menu Categories & Dishes Showcase */}
            <div className="lg:col-span-8 min-w-0 space-y-6">
              {/* Section Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-border/70">
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-black text-foreground flex items-center gap-2">
                    <Utensils className="size-5 text-primary" />
                    <span>Menu Highlights</span>
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Browse featured dishes and full categorized digital menu offerings
                  </p>
                </div>

                <a
                  href={`/menu/${restaurant.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline cursor-pointer"
                >
                  <span>Open Full Interactive Menu ({restaurant.dishCount} items)</span>
                  <ExternalLink className="size-3.5" />
                </a>
              </div>

              {/* Category Filter Chips (Responsive Wrapping - Zero Horizontal Overflow) */}
              {restaurant.categories.length > 1 && (
                <div className="flex flex-wrap items-center gap-2 pb-1">
                  <button
                    type="button"
                    onClick={() => setActiveCategoryId("all")}
                    className={`h-8 sm:h-9 px-3 sm:px-4 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      activeCategoryId === "all"
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "bg-card border border-border/80 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    All Categories ({restaurant.dishCount})
                  </button>

                  {restaurant.categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setActiveCategoryId(cat.id)}
                      className={`h-8 sm:h-9 px-3 sm:px-4 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        activeCategoryId === cat.id
                          ? "bg-primary text-primary-foreground shadow-xs"
                          : "bg-card border border-border/80 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {cat.name} ({cat.items.length})
                    </button>
                  ))}
                </div>
              )}

              {/* Categories & Dishes List */}
              {displayedCategories.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border/80 p-8 text-center space-y-2">
                  <Utensils className="size-8 mx-auto text-muted-foreground/60" />
                  <p className="text-sm font-semibold text-muted-foreground">No dishes listed in this category.</p>
                </div>
              ) : (
                <div className="space-y-8">
                  {displayedCategories.map((category) => (
                    <div key={category.id} className="space-y-3.5">
                      <div className="flex items-center justify-between">
                        <h3 className="font-display text-lg font-bold text-foreground flex items-center gap-2">
                          <span className="size-2 rounded-full bg-primary" />
                          <span>{category.name}</span>
                          <span className="text-xs font-normal text-muted-foreground">({category.items.length})</span>
                        </h3>
                      </div>

                      {/* Dish Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        {category.items.map((dish) => (
                          <div
                            key={dish.id}
                            className={`group relative flex rounded-2xl border border-border/70 bg-card p-3.5 gap-3 transition-all hover:border-primary/40 hover:shadow-xs ${
                              !dish.available ? "opacity-60" : ""
                            }`}
                          >
                            {/* Dish Image */}
                            <div
                              onClick={() => {
                                if (dish.imageUrl) {
                                  setLightboxImage({ url: dish.imageUrl, title: dish.name });
                                }
                              }}
                              className={`relative size-20 sm:size-22 rounded-xl bg-muted overflow-hidden shrink-0 select-none ${
                                dish.imageUrl ? "cursor-zoom-in" : ""
                              }`}
                            >
                              {dish.imageUrl ? (
                                <img
                                  src={dish.imageUrl}
                                  alt={dish.name}
                                  loading="lazy"
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center bg-primary/5 text-primary/40">
                                  <Utensils className="size-6" />
                                </div>
                              )}

                              {!dish.available && (
                                <div className="absolute inset-0 bg-black/60 flex items-center justify-center p-1">
                                  <span className="text-[10px] font-bold text-white text-center leading-tight">
                                    Sold Out
                                  </span>
                                </div>
                              )}
                            </div>

                            {/* Dish Details */}
                            <div className="flex-1 min-w-0 flex flex-col justify-between">
                              <div>
                                <div className="flex items-start justify-between gap-1.5">
                                  <h4 className="font-display text-sm font-bold text-foreground leading-snug truncate">
                                    {dish.name}
                                  </h4>

                                  {/* Veg / Non-Veg Indicator */}
                                  <span
                                    className={`size-3.5 rounded-xs border-2 shrink-0 flex items-center justify-center p-0.5 mt-0.5 ${
                                      dish.isVeg ? "border-emerald-600" : "border-red-600"
                                    }`}
                                    title={dish.isVeg ? "Pure Vegetarian" : "Non-Vegetarian"}
                                  >
                                    <span
                                      className={`size-1.5 rounded-full ${
                                        dish.isVeg ? "bg-emerald-600" : "bg-red-600"
                                      }`}
                                    />
                                  </span>
                                </div>

                                {dish.description && (
                                  <p className="text-xs text-muted-foreground line-clamp-2 mt-1 leading-relaxed">
                                    {dish.description}
                                  </p>
                                )}
                              </div>

                              <div className="pt-2 flex items-center justify-between">
                                <span className="font-display text-sm font-black text-foreground">
                                  ₹{dish.price.toFixed(0)}
                                </span>

                                {!dish.available && (
                                  <Badge variant="outline" className="text-[10px] text-destructive border-destructive/30">
                                    Sold Out
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Bottom Menu Banner CTA */}
              <div className="rounded-2xl border border-amber-500/25 bg-gradient-to-r from-amber-500/10 via-orange-500/5 to-card p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div>
                  <h4 className="font-display text-base font-bold text-foreground flex items-center gap-2">
                    <span>Hungry? Browse the complete interactive menu</span>
                  </h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    View high-resolution food images, customize orders, and explore full chef specials.
                  </p>
                </div>

                <a
                  href={`/menu/${restaurant.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-11 px-6 rounded-xl font-bold bg-gradient-to-r from-amber-500 via-orange-500 to-rose-600 hover:from-amber-600 hover:via-orange-600 hover:to-rose-700 text-white text-xs shadow-[0_4px_16px_rgba(245,158,11,0.35)] transition-all shrink-0 cursor-pointer border border-amber-300/30"
                >
                  <QrCode className="size-4" />
                  <span>View Full Menu</span>
                  <ExternalLink className="size-3 opacity-80" />
                </a>
              </div>
            </div>

            {/* Right 4 Columns: Interactive Table QR Stand Card */}
            <div className="lg:col-span-4">
              <div className="lg:sticky lg:top-24 rounded-3xl border border-border/80 bg-card p-6 shadow-soft space-y-5">
                <div className="text-center space-y-1">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-rose-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/30 shadow-xs">
                    <QrCode className="size-3.5" />
                    <span>Table QR Stand</span>
                  </div>
                  <h3 className="font-display text-lg font-black text-foreground pt-1">
                    Scan to Open on Mobile
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Point your camera to browse live prices & contactless food ordering
                  </p>
                </div>

                {/* QR Canvas Container with custom restaurant styling (Fully Responsive) */}
                <div className="mx-auto flex size-52 sm:size-60 max-w-full items-center justify-center rounded-2xl border-2 border-border/80 bg-white p-2.5 sm:p-3 shadow-inner">
                  <div ref={qrBoxRef} className="size-full flex items-center justify-center select-none overflow-hidden [&>canvas]:!w-full [&>canvas]:!h-auto [&>svg]:!w-full [&>svg]:!h-auto" />
                </div>

                {/* QR Action Buttons */}
                <div className="space-y-2 pt-1">
                  <Button
                    onClick={handleDownloadQr}
                    className="w-full h-11 rounded-xl font-bold bg-primary hover:bg-primary/90 text-primary-foreground gap-2 shadow-soft cursor-pointer"
                  >
                    <Download className="size-4" />
                    <span>Download QR Code (PNG)</span>
                  </Button>

                  <Button
                    variant="outline"
                    onClick={handleShare}
                    className="w-full h-10 rounded-xl font-semibold gap-2 border-border/80 cursor-pointer"
                  >
                    <Share2 className="size-4 text-muted-foreground" />
                    <span>Share Restaurant Link</span>
                  </Button>
                </div>

                {/* Verified guarantee info pill */}
                <div className="rounded-xl bg-muted/50 p-3 text-center border border-border/60">
                  <p className="text-[11px] text-muted-foreground leading-relaxed flex items-center justify-center gap-1.5">
                    <BadgeCheck className="size-3.5 text-primary shrink-0" />
                    <span>Dynamic Menuly QR — Always updated in real-time</span>
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* ------------------------------------------------------------- */}
          {/* FULL-WIDTH RESPONSIVE AMBIENCE & GALLERY SECTION               */}
          {/* ------------------------------------------------------------- */}
          <section
            aria-label="Ambience and Gallery"
            className="mt-10 rounded-3xl border border-border/80 bg-card p-5 sm:p-7 shadow-soft space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-border/60">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-black text-foreground flex items-center gap-2">
                  <ImageIcon className="size-5 text-primary shrink-0" />
                  <span>Ambience &amp; Gallery</span>
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Explore {restaurant.name}&apos;s space, atmosphere, and visual highlights — tap any photo to zoom
                </p>
              </div>
              {galleryItems.length > 0 && (
                <span className="inline-flex items-center self-start sm:self-auto rounded-full bg-secondary/80 border border-border/70 px-3 py-1 text-xs font-semibold text-foreground">
                  {galleryItems.length} {galleryItems.length === 1 ? "photo" : "photos"}
                </span>
              )}
            </div>

            {galleryItems.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                {galleryItems.map((item, index) => (
                  <button
                    key={`${item.url}-${index}`}
                    type="button"
                    onClick={() =>
                      setLightboxImage({
                        url: item.url,
                        title: item.title,
                      })
                    }
                    className="group relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-muted cursor-zoom-in border border-border/70 shadow-xs text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <img
                      src={item.url}
                      alt={item.title}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-between p-2.5 text-white">
                      <span className="text-[11px] font-semibold truncate pr-2">{item.title}</span>
                      <Maximize2 className="size-4 shrink-0" />
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-border/70 bg-muted/20 p-6 sm:p-8 text-center space-y-2">
                <ImageIcon className="size-8 mx-auto text-muted-foreground/45" />
                <p className="text-xs sm:text-sm font-medium text-muted-foreground max-w-md mx-auto leading-relaxed">
                  Ambience and restaurant photos are being curated for this storefront. Check back soon!
                </p>
              </div>
            )}
          </section>

          {/* ------------------------------------------------------------- */}
          {/* BOTTOM PROMOTIONAL CTA FOR RESTAURANT OWNERS                  */}
          {/* ------------------------------------------------------------- */}
          <section className="mt-12 rounded-3xl border border-primary/25 bg-gradient-to-b from-primary/10 via-card to-card p-8 sm:p-12 text-center shadow-soft">
            <div className="size-14 mx-auto rounded-2xl bg-primary text-primary-foreground flex items-center justify-center shadow-md mb-4">
              <Sparkles className="size-7" />
            </div>

            <h3 className="font-display text-2xl sm:text-3xl font-black text-foreground">
              Want a digital menu for your food business?
            </h3>

            <p className="mt-2 max-w-lg mx-auto text-xs sm:text-sm text-muted-foreground leading-relaxed">
              Join hundreds of restaurants on Menuly. Create your high-speed contactless QR menu, table stands, and storefront in 60 seconds.
            </p>

            <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Button
                size="lg"
                onClick={() => navigate({ to: "/auth", search: { mode: "signup" } })}
                className="w-full sm:w-auto h-12 px-8 rounded-2xl font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-soft cursor-pointer"
              >
                Create Free Digital Menu <ChevronRight className="size-4 ml-1" />
              </Button>

              <Button
                variant="outline"
                size="lg"
                onClick={() => navigate({ to: "/restaurants" })}
                className="w-full sm:w-auto h-12 px-6 rounded-2xl font-semibold cursor-pointer"
              >
                Browse All Restaurants
              </Button>
            </div>
          </section>
        </div>

        {/* ------------------------------------------------------------- */}
        {/* LIGHTBOX MODAL FOR ZOOMING IMAGES                             */}
        {/* ------------------------------------------------------------- */}
        {lightboxImage && (
          <Dialog open={!!lightboxImage} onOpenChange={() => setLightboxImage(null)}>
            <DialogContent className="max-w-3xl p-2 bg-card/95 border-border backdrop-blur-xl overflow-hidden rounded-3xl">
              <div className="relative w-full max-h-[80vh] flex items-center justify-center bg-black/90 rounded-2xl overflow-hidden">
                <img
                  src={lightboxImage.url}
                  alt={lightboxImage.title}
                  className="max-h-[80vh] w-auto max-w-full object-contain"
                />
              </div>
              <p className="text-center text-xs font-semibold text-muted-foreground py-2 truncate">
                {lightboxImage.title}
              </p>
            </DialogContent>
          </Dialog>
        )}
        {/* Schema.org Restaurant, Menu & BreadcrumbList JSON-LD */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "Restaurant",
                  name: restaurant.name,
                  url: `https://www.menulyindia.online/restaurants/${restaurant.slug}`,
                  hasMenu: `https://www.menulyindia.online/menu/${restaurant.slug}`,
                  image: restaurant.coverUrl || restaurant.logoUrl || "https://www.menulyindia.online/assets/menuly-banner.png",
                  description: restaurant.description || `${restaurant.name} live QR digital menu powered by Menuly India.`,
                  servesCuisine: restaurant.isPureVeg ? "Pure Vegetarian Indian Cuisine" : "Multi-Cuisine Indian",
                  ...(restaurant.address
                    ? {
                        address: {
                          "@type": "PostalAddress",
                          streetAddress: restaurant.address,
                          addressLocality: restaurant.city || "India",
                          addressCountry: "IN",
                        },
                      }
                    : {}),
                  ...(restaurant.phone ? { telephone: restaurant.phone } : {}),
                },
                {
                  "@type": "BreadcrumbList",
                  itemListElement: [
                    { "@type": "ListItem", position: 1, name: "Home", item: "https://www.menulyindia.online/" },
                    { "@type": "ListItem", position: 2, name: "Restaurants", item: "https://www.menulyindia.online/restaurants" },
                    {
                      "@type": "ListItem",
                      position: 3,
                      name: restaurant.name,
                      item: `https://www.menulyindia.online/restaurants/${restaurant.slug}`,
                    },
                  ],
                },
              ],
            }),
          }}
        />
      </div>
    </SitePage>
  );
}
