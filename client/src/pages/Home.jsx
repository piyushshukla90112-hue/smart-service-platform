import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  Search,
  MapPin,
  Sparkles,
  ShieldCheck,
  Clock,
  ArrowRight,
  CheckCircle2,
  Star,
  Navigation,
  ChevronDown,
  Award,
  Users,
  CalendarCheck,
} from 'lucide-react';
import API from '../services/api';
import { INDIAN_CITIES } from '../utils/countryData';
import { BookingModal } from '../components/booking/BookingModal';
import {
  Button,
  Card,
  CardContent,
  Badge,
  Rating,
  PriceTag,
  ServiceImage,
  Avatar,
  CardSkeleton,
} from '../components/ui';

const FAQS = [
  {
    q: 'How are service providers and technicians verified?',
    a: 'Every provider undergoes identity verification, business approval by our admin team, and continuous rating reviews from completed bookings.',
  },
  {
    q: 'Can I track my assigned technician in real time?',
    a: 'Yes! Once the provider assigns a staff member and they tap "On the way", you can open the live OpenStreetMap tracker with live ETA and distance.',
  },
  {
    q: 'What is the cancellation or reschedule policy?',
    a: 'You can reschedule or cancel free of charge up to 2 hours before your scheduled slot directly from your Customer Dashboard.',
  },
  {
    q: 'Are there any hidden charges beyond the listed ₹ price?',
    a: 'No. All service prices are shown transparently in ₹ INR upfront before you confirm your booking.',
  },
];

export const Home = () => {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [openFaq, setOpenFaq] = useState(0);
  const [bookingService, setBookingService] = useState(null);

  const { data: categories = [], isLoading: loadingCats } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => {
      const res = await API.get('/categories');
      return res.data.data || [];
    },
  });

  const { data: topServicesData, isLoading: loadingServices } = useQuery({
    queryKey: ['services', 'popular-home'],
    queryFn: async () => {
      const res = await API.get('/services?sort=popular&limit=8');
      return res.data.data?.services || [];
    },
  });

  const popularServices = topServicesData || [];

  const { data: featuredReviews = [] } = useQuery({
    queryKey: ['reviews', 'home-featured', popularServices[0]?._id],
    enabled: popularServices.length > 0,
    queryFn: async () => {
      const firstFew = popularServices.slice(0, 3);
      const responses = await Promise.all(
        firstFew.map((s) => API.get(`/reviews/service/${s._id}`, { silentError: true }))
      );
      const all = [];
      responses.forEach((r, idx) => {
        (r.data?.data || []).forEach((rev) => {
          all.push({ ...rev, serviceTitle: firstFew[idx].title });
        });
      });
      return all.slice(0, 3);
    },
  });

  const topProviders = useMemo(() => {
    const map = new Map();
    for (const srv of popularServices) {
      const provId = srv.provider?._id;
      if (provId && !map.has(provId)) {
        map.set(provId, {
          _id: provId,
          name: srv.providerProfile?.businessName || srv.provider.name,
          avatar: srv.provider.avatar,
          city: srv.providerProfile?.city || srv.city,
          rating: srv.providerProfile?.ratingAverage || srv.ratingAverage || 4.9,
          ratingCount: srv.providerProfile?.ratingCount || srv.ratingCount || 12,
          categoryName: srv.category?.name || 'Verified Specialist',
          categorySlug: srv.category?.slug || '',
        });
      }
    }
    return [...map.values()].slice(0, 4);
  }, [popularServices]);

  const searchSuggestions = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const term = searchQuery.toLowerCase();
    return popularServices
      .filter((s) => s.title.toLowerCase().includes(term) || s.category?.name?.toLowerCase().includes(term))
      .slice(0, 5);
  }, [searchQuery, popularServices]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('search', searchQuery.trim());
    if (selectedCity) params.set('city', selectedCity);
    navigate(`/services?${params.toString()}`);
  };

  return (
    <div className="space-y-20 pb-20">
      {/* HERO SECTION */}
      <section className="relative pt-14 pb-20 px-4 sm:px-6 lg:px-8 overflow-hidden bg-gradient-to-b from-brand-50/90 via-white to-slate-50 dark:from-slate-900 dark:via-slate-950 dark:to-slate-950 border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-6xl mx-auto text-center space-y-8 relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-brand-100/80 dark:bg-brand-950/70 text-brand-700 dark:text-brand-300 text-xs font-bold border border-brand-200 dark:border-brand-800"
          >
            <Sparkles className="w-3.5 h-3.5 fill-current" />
            Verified Professionals • Live GPS Tracking • Transparent ₹ Pricing
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.05 }}
            className="font-display text-3xl sm:text-5xl lg:text-6xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-[1.12]"
          >
            Home &amp; Lifestyle Experts,{' '}
            <span className="bg-clip-text text-transparent bg-gradient-to-r from-brand-600 to-indigo-500 dark:from-brand-400 dark:to-sky-400">
              At Your Doorstep.
            </span>
          </motion.h1>

          <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-2xl mx-auto leading-relaxed">
            Book background-checked specialists for salon care, plumbing, deep cleaning, AC repair, car detailing, tutoring, and pet grooming in seconds.
          </p>

          {/* HERO SEARCH BAR (SERVICE + CITY) */}
          <form
            onSubmit={handleSearchSubmit}
            className="max-w-3xl mx-auto relative bg-white dark:bg-slate-900 p-2.5 rounded-2xl sm:rounded-3xl shadow-modal border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
          >
            <div className="flex-1 flex items-center gap-2.5 px-3.5 py-2">
              <Search className="w-5 h-5 text-slate-400 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setShowSuggestions(true)}
                onBlur={() => setTimeout(() => setShowSuggestions(false), 180)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowSuggestions(true);
                }}
                placeholder="Search service (e.g. Car Wash, AC Repair, Haircut)..."
                aria-label="Search service"
                className="w-full bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none placeholder:text-slate-400"
              />
            </div>

            <div className="flex items-center gap-2 border-t sm:border-t-0 sm:border-l border-slate-200 dark:border-slate-800 pt-2 sm:pt-0 sm:pl-3">
              <MapPin className="w-4 h-4 text-brand-500 shrink-0 ml-2 sm:ml-0" />
              <select
                value={selectedCity}
                onChange={(e) => setSelectedCity(e.target.value)}
                aria-label="Select city"
                className="bg-transparent text-xs font-semibold text-slate-700 dark:text-slate-200 py-2 pr-4 focus:outline-none cursor-pointer"
              >
                <option value="">All Cities</option>
                {INDIAN_CITIES.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
            </div>

            <Button type="submit" size="lg" className="sm:px-7">
              Search
            </Button>

            {showSuggestions && searchSuggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-2 bg-white dark:bg-slate-900 rounded-2xl shadow-modal border border-slate-200 dark:border-slate-800 p-2 z-30 text-left">
                {searchSuggestions.map((item) => (
                  <button
                    key={item._id}
                    type="button"
                    onMouseDown={() => navigate(`/services/${item._id}`)}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
                  >
                    <span className="font-semibold text-slate-900 dark:text-white truncate">{item.title}</span>
                    <PriceTag amount={item.price} className="text-brand-600" />
                  </button>
                ))}
              </div>
            )}
          </form>

          {/* TRUST BADGES */}
          <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-8 pt-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" /> 100% Verified Professionals
            </span>
            <span className="flex items-center gap-1.5">
              <Navigation className="w-4 h-4 text-brand-600" /> Real-Time Technician Map
            </span>
            <span className="flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-amber-500" /> Free 2-Hour Rescheduling
            </span>
          </div>
        </div>
      </section>

      {/* STATS COUNTERS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-10 relative z-20">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Service Categories', value: `${categories.length || 10}+`, icon: Award },
            { label: 'Verified Specialists', value: `${Math.max(12, topProviders.length * 3)}+`, icon: Users },
            { label: 'Average Rating', value: '4.9 / 5', icon: Star },
            { label: 'On-Time Arrival', value: '98.4%', icon: CalendarCheck },
          ].map((stat) => {
            const Icon = stat.icon;
            return (
              <Card key={stat.label}>
                <CardContent className="p-5 flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                      {stat.value}
                    </p>
                    <p className="text-xs text-slate-500">{stat.label}</p>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* CATEGORY GRID WITH IMAGES */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <Badge tone="brand">Browse Categories</Badge>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-2">
              What do you need help with today?
            </h2>
          </div>
          <Link
            to="/services"
            className="text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline flex items-center gap-1 shrink-0"
          >
            View all <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {loadingCats
            ? Array.from({ length: 10 }).map((_, idx) => (
                <div key={idx} className="h-44 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
              ))
            : categories.slice(0, 10).map((cat) => (
                <Link
                  key={cat._id}
                  to={`/services?category=${cat.slug}`}
                  className="group relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-card hover:shadow-card-hover transition-all"
                >
                  <div className="aspect-[4/3] overflow-hidden bg-slate-100 dark:bg-slate-800">
                    <ServiceImage
                      src={cat.image || cat.coverImage}
                      alt={cat.name}
                      categorySlug={cat.slug}
                      categoryName={cat.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <div className="p-3.5">
                    <h3 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white line-clamp-1">
                      {cat.name}
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {cat.providerCount || 1}+ verified pros
                    </p>
                  </div>
                </Link>
              ))}
        </div>
      </section>

      {/* HOW IT WORKS (3 STEPS) */}
      <section className="bg-white dark:bg-slate-900/70 border-y border-slate-200 dark:border-slate-800 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="text-center max-w-xl mx-auto space-y-2">
            <Badge tone="info">Simple 3-Step Flow</Badge>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              How SmartService Works
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                step: '01',
                title: 'Pick a Service & Live Slot',
                desc: 'Browse verified services with upfront ₹ pricing and select a real-time available time slot.',
              },
              {
                step: '02',
                title: 'Pin Your Address & Confirm',
                desc: 'Drop your doorstep pin on the interactive map, add any special notes, and confirm securely.',
              },
              {
                step: '03',
                title: 'Track Live & Rate Experience',
                desc: 'Watch your assigned technician arrive on the live map, then rate the service and specialist.',
              },
            ].map((item) => (
              <Card key={item.step} className="p-6">
                <span className="inline-block font-display text-2xl font-extrabold text-brand-600 dark:text-brand-400 mb-3">
                  {item.step}
                </span>
                <h3 className="font-display font-bold text-base text-slate-900 dark:text-white mb-2">
                  {item.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{item.desc}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* POPULAR SERVICES */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <Badge tone="success">Most Booked</Badge>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-2">
              Popular Doorstep Services
            </h2>
          </div>
          <Link
            to="/services"
            className="text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline flex items-center gap-1"
          >
            Explore marketplace <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {loadingServices
            ? Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)
            : popularServices.slice(0, 8).map((srv) => (
                <Card key={srv._id} hover className="overflow-hidden flex flex-col">
                  <Link to={`/services/${srv._id}`} className="block aspect-[4/3] overflow-hidden bg-slate-100 dark:bg-slate-800 relative">
                    <ServiceImage
                      src={srv.images?.[0]}
                      alt={srv.title}
                      categorySlug={srv.category?.slug}
                      categoryName={srv.category?.name}
                      title={srv.title}
                      className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                    />
                    <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-slate-900/75 text-white text-[10px] font-bold backdrop-blur-sm">
                      {srv.category?.name || 'Service'}
                    </span>
                  </Link>

                  <CardContent className="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <Rating value={srv.ratingAverage} count={srv.ratingCount} size="xs" />
                        <span className="text-[11px] text-slate-400">{srv.duration} mins</span>
                      </div>
                      <Link
                        to={`/services/${srv._id}`}
                        className="font-display font-bold text-sm text-slate-900 dark:text-white hover:text-brand-600 line-clamp-2"
                      >
                        {srv.title}
                      </Link>
                      <div className="flex items-center gap-2 pt-1">
                        <Avatar user={srv.provider} size="xs" />
                        <span className="text-xs text-slate-500 truncate">
                          {srv.providerProfile?.businessName || srv.provider?.name}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                      <PriceTag amount={srv.price} className="text-base text-slate-900 dark:text-white" />
                      <Button size="xs" onClick={() => setBookingService(srv)}>
                        Book Now
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
        </div>
      </section>

      {/* TOP-RATED PROVIDERS */}
      {topProviders.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div>
            <Badge tone="brand">Top Rated Partners</Badge>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-2">
              Meet Our Verified Specialists
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {topProviders.map((prov) => (
              <Card key={prov._id} hover className="p-5 space-y-3">
                <div className="flex items-center gap-3">
                  <Avatar user={prov} size="lg" />
                  <div className="min-w-0">
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">{prov.name}</h3>
                    <p className="text-xs text-slate-500 truncate">{prov.categoryName}</p>
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                  <Rating value={prov.rating} count={prov.ratingCount} size="xs" />
                  <span className="text-slate-500 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-brand-500" /> {prov.city}
                  </span>
                </div>
                <Link
                  to={`/services?category=${prov.categorySlug}`}
                  className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  View services <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* CUSTOMER REVIEWS */}
      {featuredReviews.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div>
            <Badge tone="warning">Verified Reviews</Badge>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-2">
              Loved by Customers Across India
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {featuredReviews.map((rev) => (
              <Card key={rev._id} className="p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <Rating value={rev.rating} size="sm" />
                  <span className="text-[11px] font-semibold text-emerald-600 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Verified Booking
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  &ldquo;{rev.comment}&rdquo;
                </p>
                <div className="flex items-center gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <Avatar user={rev.customer} size="xs" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {rev.customer?.name || 'Verified Customer'}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">{rev.serviceTitle}</p>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* FAQ SECTION */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="text-center space-y-2">
          <Badge tone="neutral">FAQ</Badge>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Frequently Asked Questions
          </h2>
        </div>

        <div className="space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <Card key={item.q} className="overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                  aria-expanded={isOpen}
                  className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left font-bold text-sm text-slate-900 dark:text-white"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {item.a}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      </section>

      <BookingModal
        service={bookingService}
        isOpen={Boolean(bookingService)}
        onClose={() => setBookingService(null)}
      />
    </div>
  );
};
