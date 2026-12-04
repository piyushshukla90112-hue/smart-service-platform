import React, { useMemo, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Search,
  SlidersHorizontal,
  MapPin,
  ChevronLeft,
  ChevronRight,
  Clock,
  X,
} from 'lucide-react';
import API from '../services/api';
import { INDIAN_CITIES } from '../utils/countryData';
import { BookingModal } from '../components/booking/BookingModal';
import {
  Button,
  Card,
  CardContent,
  Drawer,
  Rating,
  PriceTag,
  ServiceImage,
  Avatar,
  CardSkeleton,
  EmptyState,
} from '../components/ui';

const FilterControls = ({
  categories,
  category,
  city,
  minPrice,
  maxPrice,
  minRating,
  locationType,
  search,
  updateParam,
  clearAllFilters,
}) => (
  <div className="space-y-5">
    <div className="flex items-center justify-between">
      <h2 className="font-display font-bold text-sm text-slate-900 dark:text-white">Filters</h2>
      {(category || city || minPrice || maxPrice || minRating || locationType || search) && (
        <button
          type="button"
          onClick={clearAllFilters}
          className="text-xs font-semibold text-rose-600 hover:underline flex items-center gap-1"
        >
          <X className="w-3.5 h-3.5" /> Reset
        </button>
      )}
    </div>

    <div>
      <label htmlFor="filter-category" className="block text-xs font-bold mb-1.5">
        Category
      </label>
      <select
        id="filter-category"
        value={category}
        onChange={(e) => updateParam('category', e.target.value)}
        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
      >
        <option value="">All Categories</option>
        {categories.map((c) => (
          <option key={c._id} value={c.slug}>
            {c.name}
          </option>
        ))}
      </select>
    </div>

    <div>
      <label htmlFor="filter-city" className="block text-xs font-bold mb-1.5">
        City
      </label>
      <select
        id="filter-city"
        value={city}
        onChange={(e) => updateParam('city', e.target.value)}
        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
      >
        <option value="">All Cities</option>
        {INDIAN_CITIES.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>
    </div>

    <div>
      <span className="block text-xs font-bold mb-1.5">Price Range (₹)</span>
      <div className="grid grid-cols-2 gap-2">
        <input
          type="number"
          min="0"
          placeholder="Min ₹"
          aria-label="Minimum price in rupees"
          value={minPrice}
          onChange={(e) => updateParam('minPrice', e.target.value)}
          className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
        />
        <input
          type="number"
          min="0"
          placeholder="Max ₹"
          aria-label="Maximum price in rupees"
          value={maxPrice}
          onChange={(e) => updateParam('maxPrice', e.target.value)}
          className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
        />
      </div>
    </div>

    <div>
      <label htmlFor="filter-rating" className="block text-xs font-bold mb-1.5">
        Minimum Rating
      </label>
      <select
        id="filter-rating"
        value={minRating}
        onChange={(e) => updateParam('minRating', e.target.value)}
        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
      >
        <option value="">Any Rating</option>
        <option value="4.5">4.5★ &amp; above</option>
        <option value="4">4.0★ &amp; above</option>
        <option value="3.5">3.5★ &amp; above</option>
      </select>
    </div>

    <div>
      <label htmlFor="filter-availability" className="block text-xs font-bold mb-1.5">
        Service Mode / Availability
      </label>
      <select
        id="filter-availability"
        value={locationType}
        onChange={(e) => updateParam('locationType', e.target.value)}
        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
      >
        <option value="">All Modes</option>
        <option value="at_home">At Home / Doorstep</option>
        <option value="in_clinic">In Studio / Center</option>
        <option value="online">Online / Remote</option>
      </select>
    </div>
  </div>
);

export const Services = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [cardImgIdx, setCardImgIdx] = useState({});
  const [bookingService, setBookingService] = useState(null);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const search = searchParams.get('search') || '';
  const category = searchParams.get('category') || '';
  const city = searchParams.get('city') || '';
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const minRating = searchParams.get('minRating') || '';
  const locationType = searchParams.get('locationType') || '';
  const sort = searchParams.get('sort') || 'rating_desc';
  const page = Number(searchParams.get('page') || 1);

  const [searchInput, setSearchInput] = useState(search);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  };

  const clearAllFilters = () => {
    setSearchInput('');
    setSearchParams({});
  };

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => {
      const res = await API.get('/categories');
      return res.data.data || [];
    },
  });

  const { data: servicesResult, isLoading } = useQuery({
    queryKey: ['services', { search, category, city, minPrice, maxPrice, minRating, locationType, sort, page }],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (category) params.set('category', category);
      if (city) params.set('city', city);
      if (minPrice) params.set('minPrice', minPrice);
      if (maxPrice) params.set('maxPrice', maxPrice);
      if (minRating) params.set('minRating', minRating);
      if (locationType) params.set('locationType', locationType);
      if (sort) params.set('sort', sort);
      params.set('page', String(page));
      params.set('limit', '9');

      const res = await API.get(`/services?${params.toString()}`);
      return res.data.data;
    },
  });

  const services = servicesResult?.services || [];
  const pagination = servicesResult?.pagination || { page: 1, pages: 1, total: 0 };

  const suggestions = useMemo(() => {
    if (!searchInput.trim()) return [];
    const term = searchInput.toLowerCase();
    return services.filter((s) => s.title.toLowerCase().includes(term)).slice(0, 5);
  }, [searchInput, services]);

  const cycleCardImage = (srvId, total, dir, e) => {
    e.preventDefault();
    e.stopPropagation();
    setCardImgIdx((prev) => {
      const cur = prev[srvId] || 0;
      const next = (cur + dir + total) % total;
      return { ...prev, [srvId]: next };
    });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* HEADER + SEARCH + SORT */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            Explore Verified Services
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {pagination.total} verified offerings available in ₹ INR
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateParam('search', searchInput.trim());
              setShowSuggestions(false);
            }}
            className="relative w-full sm:w-72"
          >
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 180)}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setShowSuggestions(true);
              }}
              placeholder="Search services..."
              aria-label="Search services"
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium"
            />
            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1.5 bg-white dark:bg-slate-900 rounded-xl shadow-modal border border-slate-200 dark:border-slate-800 p-1.5 z-30">
                {suggestions.map((s) => (
                  <Link
                    key={s._id}
                    to={`/services/${s._id}`}
                    className="block px-3 py-1.5 rounded-lg text-xs hover:bg-slate-100 dark:hover:bg-slate-800 truncate"
                  >
                    {s.title}
                  </Link>
                ))}
              </div>
            )}
          </form>

          <select
            value={sort}
            onChange={(e) => updateParam('sort', e.target.value)}
            aria-label="Sort services"
            className="flex-1 sm:flex-none min-h-[44px] lg:min-h-0 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
          >
            <option value="rating_desc">Top Rated</option>
            <option value="popular">Most Popular</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setMobileFiltersOpen(true)}
            className="lg:hidden"
          >
            <SlidersHorizontal className="w-4 h-4" /> Filters
          </Button>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* STICKY FILTER SIDEBAR */}
        <aside className="hidden lg:block w-64 shrink-0 sticky top-20 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-card">
          <FilterControls
            categories={categories}
            category={category}
            city={city}
            minPrice={minPrice}
            maxPrice={maxPrice}
            minRating={minRating}
            locationType={locationType}
            search={search}
            updateParam={updateParam}
            clearAllFilters={clearAllFilters}
          />
        </aside>

        {/* SERVICE GRID */}
        <div className="flex-1 min-w-0 w-full space-y-6">
          {isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {Array.from({ length: 6 }).map((_, idx) => (
                <CardSkeleton key={idx} />
              ))}
            </div>
          ) : services.length === 0 ? (
            <EmptyState
              title="No services match your filters"
              description="Try clearing one or more filters to browse all verified services."
              actionText="Clear Filters"
              onAction={clearAllFilters}
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {services.map((srv) => {
                const imgs = srv.images && srv.images.length > 0 ? srv.images : [];
                const activeIdx = cardImgIdx[srv._id] || 0;
                const currentImg = imgs[activeIdx] || imgs[0];

                return (
                  <Card key={srv._id} hover className="overflow-hidden flex flex-col">
                    <div className="relative aspect-[4/3] bg-slate-100 dark:bg-slate-800 group overflow-hidden">
                      <Link to={`/services/${srv._id}`} className="block w-full h-full">
                        <ServiceImage
                          src={currentImg}
                          alt={srv.title}
                          categorySlug={srv.category?.slug}
                          categoryName={srv.category?.name}
                          title={srv.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </Link>

                      <span className="absolute top-3 left-3 px-2.5 py-0.5 rounded-full bg-slate-950/75 text-white text-[10px] font-bold backdrop-blur-sm">
                        {srv.category?.name || 'Service'}
                      </span>

                      {imgs.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={(e) => cycleCardImage(srv._id, imgs.length, -1, e)}
                            aria-label="Previous image"
                            className="absolute left-2 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 flex items-center justify-center p-1.5 rounded-full bg-slate-950/70 text-white opacity-85 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => cycleCardImage(srv._id, imgs.length, 1, e)}
                            aria-label="Next image"
                            className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 flex items-center justify-center p-1.5 rounded-full bg-slate-950/70 text-white opacity-85 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex gap-1">
                            {imgs.slice(0, 5).map((_, idx) => (
                              <span
                                key={idx}
                                className={`h-1.5 rounded-full transition-all ${
                                  idx === activeIdx ? 'w-4 bg-white' : 'w-1.5 bg-white/60'
                                }`}
                              />
                            ))}
                          </div>
                        </>
                      )}
                    </div>

                    <CardContent className="p-4 flex-1 flex flex-col justify-between space-y-3">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <Rating value={srv.ratingAverage} count={srv.ratingCount} size="xs" />
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" /> {srv.duration}m
                          </span>
                        </div>

                        <Link
                          to={`/services/${srv._id}`}
                          className="font-display font-bold text-sm text-slate-900 dark:text-white hover:text-brand-600 line-clamp-2 block"
                        >
                          {srv.title}
                        </Link>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <Avatar user={srv.provider} size="xs" />
                            <span className="text-xs text-slate-500 truncate">
                              {srv.providerProfile?.businessName || srv.provider?.name}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-400 inline-flex items-center gap-0.5 shrink-0">
                            <MapPin className="w-3 h-3" /> {srv.city}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                        <PriceTag amount={srv.price} className="text-base text-slate-900 dark:text-white" />
                        <div className="flex items-center gap-2">
                          <Link
                            to={`/services/${srv._id}`}
                            className="text-xs font-semibold text-slate-500 hover:text-brand-600"
                          >
                            Details
                          </Link>
                          <Button size="xs" onClick={() => setBookingService(srv)}>
                            Book Now
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          {/* PAGINATION */}
          {pagination.pages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-4">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => updateParam('page', String(page - 1))}
              >
                <ChevronLeft className="w-4 h-4" /> Prev
              </Button>
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 px-3">
                Page {pagination.page} of {pagination.pages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= pagination.pages}
                onClick={() => updateParam('page', String(page + 1))}
              >
                Next <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          )}
        </div>
      </div>

      <Drawer
        isOpen={mobileFiltersOpen}
        onClose={() => setMobileFiltersOpen(false)}
        title="Filter Services"
        side="left"
      >
        <FilterControls
          categories={categories}
          category={category}
          city={city}
          minPrice={minPrice}
          maxPrice={maxPrice}
          minRating={minRating}
          locationType={locationType}
          search={search}
          updateParam={updateParam}
          clearAllFilters={clearAllFilters}
        />
      </Drawer>

      <BookingModal
        service={bookingService}
        isOpen={Boolean(bookingService)}
        onClose={() => setBookingService(null)}
      />
    </div>
  );
};
