import { createFileRoute, Link, useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState, useMemo, useEffect } from "react";
import {
  Utensils,
  Search,
  MapPin,
  Clock,
  Eye,
  Users,
  QrCode,
  ArrowRight,
  ExternalLink,
  Sparkles,
  BadgeCheck,
  Store,
  Compass,
  SlidersHorizontal,
  Flame,
  Calendar,
  Share2,
  Loader2,
} from "lucide-react";
import { SitePage, usePlatformSettings } from "@/components/SiteLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { APP_NAME } from "@/lib/config";
import { getOptimizedBannerUrl, getDefaultBanner } from "@/lib/banner-presets";

export const Route = createFileRoute("/restaurants/")({
  head: () => ({
    meta: [
      { title: `Explore Verified Restaurants & Live QR Digital Menus in India — ${APP_NAME}` },
      {
        name: "description",
        content: `Discover top restaurants, cafes, dhabas, and bakeries powered by ${APP_NAME} digital QR menus. Browse live menus, dish prices, locations, and authentic reviews.`,
      },
      {
        name: "keywords",
        content:
          "restaurants near me menu, digital restaurant directory India, cafe menu QR code, dhaba food list, Indian restaurants live menu, Menuly Community",
      },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "Menuly India" },
      { property: "og:title", content: `Verified Restaurants & Live QR Digital Menus — ${APP_NAME}` },
      {
        property: "og:description",
        content: "Explore live digital menus, food prices and locations from verified restaurants across India.",
      },
      { property: "og:url", content: "https://www.menulyindia.online/restaurants" },
      { property: "og:image", content: "https://www.menulyindia.online/assets/menuly-banner.png" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Explore Verified Restaurants & Live Digital Menus — Menuly" },
      {
        name: "twitter:description",
        content: "Explore live digital menus and food prices from verified restaurants across India.",
      },
      { name: "twitter:image", content: "https://www.menulyindia.online/assets/menuly-banner.png" },
    ],
    links: [
      { rel: "canonical", href: "https://www.menulyindia.online/restaurants" },
    ],
  }),
  component: RestaurantCommunityPage,
});

interface CommunityRestaurant {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  address: string | null;
  city: string;
  hours: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
  isPureVeg: boolean;
  isFeatured: boolean;
  galleryPhotos: string[];
  categoryNames?: string[];
  dishNames?: string[];
  categoryCount: number;
  dishCount: number;
  menuViews: number;
  profileVisits: number;
  createdAt: string;
}

interface CommunityResponse {
  success: boolean;
  restaurants: CommunityRestaurant[];
  totalCount: number;
  featuredCount: number;
  totalDishesAcrossPlatform: number;
}

function isOpenNow(hoursString?: string | null): boolean {
  if (!hoursString) return true;
  // Standard fallback heuristic
  const lower = hoursString.toLowerCase();
  if (lower.includes("24 hour") || lower.includes("24x7")) return true;
  const now = new Date();
  const currentHour = now.getHours();
  // Most Indian restaurants operate 10:00 AM to 11:30 PM
  return currentHour >= 10 && currentHour < 23;
}

function RestaurantCommunityPage() {
  const navigate = useNavigate();
  const router = useRouter();
  const isRoutePending = useRouterState({ select: (s) => s.status === "pending" });
  const { data: platformSettingsRes } = usePlatformSettings();
  const hasAnnouncementTicker = Boolean(
    (platformSettingsRes?.settings?.announcementTickerEnabled ?? true) &&
      platformSettingsRes?.settings?.announcementTicker?.trim()
  );
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCity, setSelectedCity] = useState<string>("all");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"popular" | "views" | "visits" | "newest" | "name">("popular");
  const [openingSlug, setOpeningSlug] = useState<string | null>(null);

  useEffect(() => {
    if (!isRoutePending) {
      setOpeningSlug(null);
    }
  }, [isRoutePending]);

  // Fetch community restaurants from backend
  const { data, isLoading, isError, refetch } = useQuery<CommunityResponse>({
    queryKey: ["community-restaurants", sortBy],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (sortBy) params.set("sort", sortBy);
      const res = await fetch(`/api/community/restaurants?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load community restaurants");
      return res.json();
    },
    staleTime: 60_000,
    gcTime: 300_000,
  });

  const restaurants = data?.restaurants || [];

  // Extract unique cities (normalize case & include every real location)
  const availableCities = useMemo(() => {
    const map = new Map<string, string>();
    restaurants.forEach((r) => {
      const raw = r.city?.trim();
      if (raw && raw.toLowerCase() !== "india") {
        const key = raw.toLowerCase();
        if (!map.has(key)) map.set(key, raw);
      }
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [restaurants]);

  // Extract all menu categories across restaurants (case-insensitive deduped + restaurant counts)
  const availableCategories = useMemo(() => {
    const counts = new Map<string, { label: string; count: number }>();
    restaurants.forEach((r) => {
      const seenForRest = new Set<string>();
      (r.categoryNames || []).forEach((cat) => {
        const clean = cat.trim();
        if (!clean) return;
        const key = clean.toLowerCase();
        if (seenForRest.has(key)) return;
        seenForRest.add(key);
        const existing = counts.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          counts.set(key, { label: clean, count: 1 });
        }
      });
    });
    return Array.from(counts.values()).sort(
      (a, b) => b.count - a.count || a.label.localeCompare(b.label)
    );
  }, [restaurants]);

  // Client-side filtering by search term, city, and category
  const filteredRestaurants = useMemo(() => {
    return restaurants.filter((r) => {
      // City / Location filter
      if (selectedCity !== "all") {
        if (r.city.toLowerCase() !== selectedCity.toLowerCase()) {
          return false;
        }
      }

      // Category filter ("all", "pure_veg", or specific menu category)
      if (selectedCategory === "pure_veg") {
        if (!r.isPureVeg) return false;
      } else if (selectedCategory !== "all") {
        const cats = r.categoryNames || [];
        if (!cats.some((c) => c.toLowerCase() === selectedCategory.toLowerCase())) {
          return false;
        }
      }

      // Search term filter (restaurant name, city, address, description, slug, categories, or dish names)
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase().trim();
        const matchName = r.name.toLowerCase().includes(query);
        const matchCity = r.city.toLowerCase().includes(query);
        const matchAddress = r.address ? r.address.toLowerCase().includes(query) : false;
        const matchDesc = r.description ? r.description.toLowerCase().includes(query) : false;
        const matchSlug = r.slug.toLowerCase().includes(query);
        const matchCat = (r.categoryNames || []).some((c) => c.toLowerCase().includes(query));
        const matchDish = (r.dishNames || []).some((d) => d.toLowerCase().includes(query));
        if (!matchName && !matchCity && !matchAddress && !matchDesc && !matchSlug && !matchCat && !matchDish) {
          return false;
        }
      }

      return true;
    });
  }, [restaurants, selectedCity, selectedCategory, searchTerm]);

  const handleShareRestaurant = (r: CommunityRestaurant, e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const profileUrl = `${window.location.origin}/restaurants/${r.slug}`;
    if (navigator.share) {
      navigator.share({
        title: `${r.name} on ${APP_NAME}`,
        text: `Check out ${r.name}'s live digital menu on Menuly!`,
        url: profileUrl,
      }).catch(() => {});
    } else {
      navigator.clipboard.writeText(profileUrl);
      toast.success("Restaurant link copied to clipboard!");
    }
  };

  return (
    <SitePage>
      <div className="relative pb-24">
        {/* Glow ambient background effects */}
        <div className="pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 w-full max-w-7xl h-96 bg-gradient-to-b from-primary/10 via-emerald-500/5 to-transparent blur-3xl opacity-70 -z-10" />

        {/* ------------------------------------------------------------- */}
        {/* HERO HEADER SECTION                                           */}
        {/* ------------------------------------------------------------- */}
        <section className="relative px-4 sm:px-6 pt-10 sm:pt-16 pb-10 text-center max-w-5xl mx-auto">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-4 py-1.5 text-xs font-bold text-primary shadow-xs">
            <Compass className="size-3.5 animate-spin-slow" />
            <span>Menuly Verified Restaurant Showcase</span>
          </div>

          <h1 className="mt-4 font-display text-3xl sm:text-5xl lg:text-6xl font-black text-foreground tracking-tight leading-[1.15]">
            Explore Restaurants with{" "}
            <span className="text-primary bg-gradient-to-r from-primary to-emerald-600 bg-clip-text text-transparent">
              Live Digital Menus
            </span>
          </h1>

          <p className="mt-4 max-w-2xl mx-auto text-sm sm:text-base text-muted-foreground leading-relaxed">
            Discover food spots, rooftop cafes, fine dining, and pure veg eateries powered by Menuly. Browse live contactless menus, dish counts, locations, and visit storefronts in 1-click.
          </p>

          {/* Quick Platform Stats Pill Bar */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3 sm:gap-6 text-xs sm:text-sm font-semibold">
            <div className="flex items-center gap-2 rounded-2xl border border-border/80 bg-card/80 backdrop-blur-md px-4 py-2.5 shadow-xs">
              <Store className="size-4 text-primary" />
              <span>
                <strong className="text-foreground">{data?.totalCount ?? "..."}</strong> Verified Restaurants
              </span>
            </div>

            <div className="flex items-center gap-2 rounded-2xl border border-border/80 bg-card/80 backdrop-blur-md px-4 py-2.5 shadow-xs">
              <Utensils className="size-4 text-emerald-600 dark:text-emerald-400" />
              <span>
                <strong className="text-foreground">{data?.totalDishesAcrossPlatform ?? "..."}</strong> Live Dishes
              </span>
            </div>

            <div className="flex items-center gap-2 rounded-2xl border border-border/80 bg-card/80 backdrop-blur-md px-4 py-2.5 shadow-xs">
              <QrCode className="size-4 text-amber-500" />
              <span>100% Contactless QR Ready</span>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------------- */}
        {/* SEARCH, CITY FILTERS & CONTROLS BAR (RESPONSIVE NO-EMOJI)    */}
        {/* ------------------------------------------------------------- */}
        <section
          className={`sticky z-20 px-4 sm:px-6 py-3 bg-background/85 backdrop-blur-xl border-y border-border/60 transition-all shadow-xs ${
            hasAnnouncementTicker ? "top-[96px] sm:top-[106px]" : "top-[64px] sm:top-[68px]"
          }`}
        >
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3">
            {/* Search Input (Full width on mobile, max-w-md on desktop) */}
            <div className="relative flex-1 sm:max-w-md">
              <Search className="absolute left-3.5 top-3.5 size-4 text-muted-foreground pointer-events-none" />
              <Input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search restaurant, city, or dish..."
                className="pl-10 pr-16 h-11 rounded-xl bg-card border-border/80 focus:border-primary text-sm shadow-xs"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  className="absolute right-3 top-3 text-xs text-muted-foreground hover:text-foreground font-semibold px-2 py-0.5 rounded bg-muted cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            {/* Filter Selects Row (Side-by-side 50%/50% on mobile for ultra clean alignment) */}
            <div className="flex items-center gap-2 sm:gap-2.5 text-xs w-full sm:w-auto">
              {/* Sort Selector with Vector SVG Icon */}
              <div className="relative flex-1 sm:w-48 flex items-center">
                <SlidersHorizontal className="absolute left-3 size-3.5 text-primary pointer-events-none" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  aria-label="Sort restaurants by"
                  className="w-full h-11 pl-8 pr-7 rounded-xl font-semibold bg-card border border-border/80 text-foreground text-xs focus:ring-1 focus:ring-primary cursor-pointer truncate shadow-xs"
                >
                  <option value="popular">Most Popular</option>
                  <option value="views">Most Scanned</option>
                  <option value="visits">Most Visited</option>
                  <option value="newest">Newest First</option>
                  <option value="name">Name (A-Z)</option>
                </select>
              </div>

              {/* City Filter with Vector SVG Icon */}
              {availableCities.length > 0 && (
                <div className="relative flex-1 sm:w-44 flex items-center">
                  <MapPin className="absolute left-3 size-3.5 text-primary pointer-events-none" />
                  <select
                    value={selectedCity}
                    onChange={(e) => setSelectedCity(e.target.value)}
                    aria-label="Filter restaurants by city"
                    className="w-full h-11 pl-8 pr-7 rounded-xl font-semibold bg-card border border-border/80 text-foreground text-xs focus:ring-1 focus:ring-primary cursor-pointer truncate shadow-xs"
                  >
                    <option value="all">All Locations ({restaurants.length})</option>
                    {availableCities.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------------- */}
        {/* RESTAURANTS DIRECTORY GRID                                    */}
        {/* ------------------------------------------------------------- */}
        <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6">
          {/* Interactive All-Categories Strip (All Categories + Pure Veg + Every Menu Category) */}
          {restaurants.length > 0 && (
            <div className="mb-5 flex flex-wrap items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory("all");
                  if (selectedCity !== "all") setSelectedCity("all");
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  selectedCategory === "all" && selectedCity === "all"
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "bg-card border border-border/80 text-muted-foreground hover:text-foreground hover:border-primary/40"
                }`}
              >
                All Categories ({restaurants.length})
              </button>

              {restaurants.some((r) => r.isPureVeg) && (
                <button
                  type="button"
                  onClick={() => setSelectedCategory((prev) => (prev === "pure_veg" ? "all" : "pure_veg"))}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    selectedCategory === "pure_veg"
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "bg-card border border-border/80 text-muted-foreground hover:text-foreground hover:border-primary/40"
                  }`}
                >
                  Pure Veg ({restaurants.filter((r) => r.isPureVeg).length})
                </button>
              )}

              {availableCategories.map((cat) => {
                const isSelected = selectedCategory.toLowerCase() === cat.label.toLowerCase();
                return (
                  <button
                    key={cat.label}
                    type="button"
                    onClick={() =>
                      setSelectedCategory((prev) =>
                        prev.toLowerCase() === cat.label.toLowerCase() ? "all" : cat.label
                      )
                    }
                    className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                      isSelected
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "bg-card border border-border/80 text-muted-foreground hover:text-foreground hover:border-primary/40"
                    }`}
                  >
                    {cat.label} ({cat.count})
                  </button>
                );
              })}
            </div>
          )}

          {/* Results Summary */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-border/60 text-xs text-muted-foreground">
            <div className="flex flex-wrap items-center gap-2">
              <span>
                Showing <strong className="text-foreground">{filteredRestaurants.length}</strong> of {restaurants.length} active digital restaurants
              </span>
              {selectedCity !== "all" && (
                <button
                  type="button"
                  onClick={() => setSelectedCity("all")}
                  className="inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary px-2.5 py-0.5 text-[11px] font-bold hover:bg-primary/20 cursor-pointer"
                >
                  Location: {selectedCity} ×
                </button>
              )}
              {selectedCategory !== "all" && (
                <button
                  type="button"
                  onClick={() => setSelectedCategory("all")}
                  className="inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary px-2.5 py-0.5 text-[11px] font-bold hover:bg-primary/20 cursor-pointer"
                >
                  Category: {selectedCategory === "pure_veg" ? "Pure Veg" : selectedCategory} ×
                </button>
              )}
            </div>
            {(searchTerm || selectedCity !== "all" || selectedCategory !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm("");
                  setSelectedCity("all");
                  setSelectedCategory("all");
                }}
                className="text-primary hover:underline font-semibold cursor-pointer"
              >
                Reset all filters
              </button>
            )}
          </div>

          {/* Loading Skeleton */}
          {isLoading && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pt-6">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="h-80 rounded-2xl bg-card border border-border/60 animate-pulse p-4 space-y-4">
                  <div className="h-36 rounded-xl bg-muted/60" />
                  <div className="h-5 w-3/4 rounded bg-muted/60" />
                  <div className="h-4 w-1/2 rounded bg-muted/60" />
                  <div className="h-10 rounded-xl bg-muted/60 mt-auto" />
                </div>
              ))}
            </div>
          )}

          {/* Error State */}
          {isError && (
            <div className="text-center py-16 space-y-4">
              <p className="text-sm text-destructive font-semibold">Failed to load restaurant community directory.</p>
              <Button onClick={() => refetch()} variant="outline" size="sm">
                Try Again
              </Button>
            </div>
          )}

          {/* Empty Search Result */}
          {!isLoading && filteredRestaurants.length === 0 && (
            <div className="rounded-3xl border border-dashed border-border/80 bg-card/40 p-12 text-center my-8 max-w-lg mx-auto space-y-4">
              <div className="flex size-14 mx-auto items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Store className="size-7" />
              </div>
              <h2 className="font-display text-xl font-bold text-foreground">No restaurants found</h2>
              <p className="text-xs text-muted-foreground leading-relaxed">
                We couldn't find any restaurants matching your current search or filter combination.
              </p>
              <Button
                variant="outline"
                onClick={() => {
                  setSearchTerm("");
                  setSelectedCity("all");
                  setSelectedCategory("all");
                }}
                className="rounded-xl font-bold"
              >
                Clear all filters
              </Button>
            </div>
          )}

          {/* Restaurant Card Grid */}
          {!isLoading && filteredRestaurants.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pt-6">
              {filteredRestaurants.map((restaurant) => {
                const openStatus = isOpenNow(restaurant.hours);

                return (
                  <article
                    key={restaurant.id}
                    onMouseEnter={() => {
                      router.preloadRoute({ to: `/restaurants/${restaurant.slug}` as any }).catch(() => {});
                    }}
                    onClick={() => {
                      if (typeof window !== "undefined") {
                        try {
                          sessionStorage.setItem("menuly_storefront_preview", JSON.stringify(restaurant));
                        } catch {}
                      }
                      setOpeningSlug(restaurant.slug);
                      navigate({ to: `/restaurants/${restaurant.slug}` as any });
                    }}
                    className="group relative flex flex-col justify-between rounded-3xl border border-border/70 bg-card overflow-hidden shadow-xs hover:shadow-soft hover:border-primary/40 hover:-translate-y-1 transition-all duration-300 cursor-pointer"
                  >
                    {/* Top Media Banner (High-Res Dynamic & Curated Fallback Banner) */}
                    <div className="relative h-44 w-full bg-gradient-to-br from-stone-900 via-neutral-800 to-stone-900 overflow-hidden select-none">
                      <img
                        src={getOptimizedBannerUrl(restaurant.coverUrl, restaurant.id || restaurant.slug, 800)}
                        alt={`${restaurant.name} dining banner`}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                        onError={(e) => {
                          const target = e.currentTarget;
                          const fallback = getDefaultBanner(restaurant.slug);
                          if (target.src !== fallback) {
                            target.src = fallback;
                          }
                        }}
                      />

                      {/* Smooth Dark Vignette for Badges */}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />

                      {/* Floating Badges */}
                      <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-black/55 backdrop-blur-md border border-white/15 text-white/95 select-none">
                          <Clock className="size-3 text-amber-300 shrink-0" />
                          <span>
                            {openStatus
                              ? restaurant.isPureVeg
                                ? "Open · Pure Veg"
                                : "Open Now"
                              : "Closed"}
                          </span>
                        </div>

                        {/* Quick Share Button */}
                        <button
                          type="button"
                          onClick={(e) => handleShareRestaurant(restaurant, e)}
                          className="flex size-7 items-center justify-center rounded-full bg-black/50 text-white/90 hover:bg-black/80 hover:text-white transition-colors cursor-pointer backdrop-blur-md"
                          title="Share Restaurant"
                        >
                          <Share2 className="size-3.5" />
                        </button>
                      </div>

                      {/* Floating Branded Logo & Header Name */}
                      <div className="absolute bottom-3 left-3 right-3 flex items-end gap-3">
                        <div className="relative size-14 shrink-0 rounded-2xl border-2 border-background/90 bg-card overflow-hidden shadow-md flex items-center justify-center">
                          {restaurant.logoUrl ? (
                            <img
                              src={restaurant.logoUrl}
                              alt={restaurant.name}
                              className="size-full object-cover"
                            />
                          ) : (
                            <div className="size-full bg-primary/10 flex items-center justify-center font-display font-black text-xl text-primary">
                              {restaurant.name.charAt(0).toUpperCase()}
                            </div>
                          )}
                        </div>

                        <div className="min-w-0 flex-1 pb-0.5">
                          <h2 className="font-display text-base sm:text-lg font-black text-white truncate drop-shadow-md flex items-center gap-1.5">
                            {restaurant.name}
                            <span title="Verified Digital Menu">
                              <BadgeCheck className="size-4 text-amber-300 shrink-0 inline" />
                            </span>
                          </h2>
                          <p className="text-[11px] text-white/80 flex items-center gap-1 truncate drop-shadow-xs">
                            <MapPin className="size-3 text-amber-400 shrink-0" />
                            <span>{restaurant.address || restaurant.city || "India"}</span>
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Card Content & Details */}
                    <div className="p-4 flex-1 flex flex-col justify-between space-y-3.5">
                      {/* Description / Ambience */}
                      <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                        {restaurant.description ||
                          `Explore delicious dishes, handcrafted beverages and chef specials at ${restaurant.name}. View digital contactless menu on Menuly.`}
                      </p>

                      {/* Operating Hours */}
                      <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                        <Clock className="size-3.5 text-primary shrink-0" />
                        <span className="truncate">{restaurant.hours || "Mon–Sun, 10:00 AM – 11:00 PM"}</span>
                      </div>

                      {/* Live Metrics Row (Menu Views, Visits, Dishes) */}
                      <div className="grid grid-cols-3 gap-2 py-2.5 px-3 rounded-2xl bg-muted/40 border border-border/60 text-center select-none">
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-center gap-1">
                            <Eye className="size-3 text-primary" /> Views
                          </p>
                          <p className="text-sm font-black text-foreground mt-0.5">
                            {restaurant.menuViews.toLocaleString()}
                          </p>
                        </div>

                        <div className="border-x border-border/60">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-center gap-1">
                            <Users className="size-3 text-emerald-600 dark:text-emerald-400" /> Visits
                          </p>
                          <p className="text-sm font-black text-foreground mt-0.5">
                            {restaurant.profileVisits.toLocaleString()}
                          </p>
                        </div>

                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-center gap-1">
                            <Utensils className="size-3 text-amber-500" /> Dishes
                          </p>
                          <p className="text-sm font-black text-foreground mt-0.5">
                            {restaurant.dishCount}
                          </p>
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div className="pt-2 flex items-center gap-2">
                        {/* Digital Menu Link */}
                        <a
                          href={`/menu/${restaurant.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 h-10 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-600 hover:from-amber-600 hover:via-orange-600 hover:to-rose-700 text-white text-xs font-bold shadow-[0_4px_16px_rgba(245,158,11,0.3)] hover:shadow-[0_6px_22px_rgba(245,158,11,0.45)] border border-amber-300/30 transition-all duration-200 cursor-pointer"
                        >
                          <QrCode className="size-3.5" />
                          <span>View Menu</span>
                          <ExternalLink className="size-3 opacity-80" />
                        </a>

                        {/* View Storefront Profile */}
                        <Link
                          to={`/restaurants/${restaurant.slug}` as any}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (typeof window !== "undefined") {
                              try {
                                sessionStorage.setItem("menuly_storefront_preview", JSON.stringify(restaurant));
                              } catch {}
                            }
                            setOpeningSlug(restaurant.slug);
                          }}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 h-10 rounded-xl bg-card hover:bg-muted text-foreground border border-border/80 text-xs font-bold transition-colors cursor-pointer"
                        >
                          {openingSlug === restaurant.slug ? (
                            <>
                              <Loader2 className="size-3.5 animate-spin text-foreground/75" />
                              <span>Opening...</span>
                            </>
                          ) : (
                            <>
                              <span>Storefront</span>
                              <ArrowRight className="size-3 text-muted-foreground" />
                            </>
                          )}
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </main>

        {/* ------------------------------------------------------------- */}
        {/* BOTTOM CALL TO ACTION: ADD YOUR RESTAURANT TO DIRECTORY       */}
        {/* ------------------------------------------------------------- */}
        <section className="max-w-4xl mx-auto px-4 sm:px-6 pt-20 text-center">
          <div className="relative rounded-3xl border border-primary/25 bg-gradient-to-b from-primary/10 via-card to-card p-8 sm:p-12 overflow-hidden shadow-soft">
            <div className="inline-flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md mb-4">
              <Sparkles className="size-7" />
            </div>

            <h2 className="font-display text-2xl sm:text-4xl font-black text-foreground tracking-tight">
              Own a restaurant or food business?
            </h2>

            <p className="mt-2.5 max-w-xl mx-auto text-xs sm:text-sm text-muted-foreground leading-relaxed">
              Join the Menuly Community. Get your instant luxury contactless QR digital menu, table-ordering stands, and a dedicated public storefront in less than 60 seconds.
            </p>

            <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Button
                size="lg"
                onClick={() => navigate({ to: "/auth", search: { mode: "signup" } })}
                className="w-full sm:w-auto h-12 px-8 rounded-2xl font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-soft cursor-pointer"
              >
                Create Your Digital Menu Free <ArrowRight className="size-4 ml-1.5" />
              </Button>

              <Button
                variant="outline"
                size="lg"
                onClick={() => navigate({ to: "/how-to-use" })}
                className="w-full sm:w-auto h-12 px-6 rounded-2xl font-semibold cursor-pointer"
              >
                See How It Works
              </Button>
            </div>
          </div>
        </section>

        {/* Schema.org CollectionPage & BreadcrumbList JSON-LD */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "CollectionPage",
                  name: `Verified Restaurants & Live QR Digital Menus — ${APP_NAME}`,
                  url: "https://www.menulyindia.online/restaurants",
                  description:
                    "Explore live digital menus, food prices, locations, and QR storefronts from verified restaurants, cafes, and dhabas across India.",
                },
                {
                  "@type": "BreadcrumbList",
                  itemListElement: [
                    { "@type": "ListItem", position: 1, name: "Home", item: "https://www.menulyindia.online/" },
                    { "@type": "ListItem", position: 2, name: "Restaurants", item: "https://www.menulyindia.online/restaurants" },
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
