import React, { useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Clock,
  MapPin,
  ShieldCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  Star,
} from 'lucide-react';
import API from '../services/api';
import { BookingModal } from '../components/booking/BookingModal';
import {
  Button,
  Card,
  CardContent,
  Badge,
  Modal,
  Rating,
  PriceTag,
  ServiceImage,
  Avatar,
} from '../components/ui';

export const ServiceDetail = () => {
  const { id } = useParams();
  const [activeImage, setActiveImage] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [bookingOpen, setBookingOpen] = useState(false);

  const { data: service, isLoading } = useQuery({
    queryKey: ['service', id],
    queryFn: async () => {
      const res = await API.get(`/services/${id}`);
      return res.data.data;
    },
  });

  const { data: reviews = [] } = useQuery({
    queryKey: ['reviews', 'service', id],
    queryFn: async () => {
      const res = await API.get(`/reviews/service/${id}`);
      return res.data.data || [];
    },
  });

  const { data: relatedServices = [] } = useQuery({
    queryKey: ['services', 'related', service?.category?.slug, id],
    enabled: Boolean(service?.category?.slug),
    queryFn: async () => {
      const res = await API.get(`/services?category=${service.category.slug}&limit=4`);
      return (res.data.data?.services || []).filter((s) => s._id !== id).slice(0, 3);
    },
  });

  const ratingBreakdown = useMemo(() => {
    const counts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    reviews.forEach((r) => {
      const star = Math.min(5, Math.max(1, Math.round(r.rating || 5)));
      counts[star] += 1;
    });
    const total = reviews.length || 1;
    return [5, 4, 3, 2, 1].map((star) => ({
      star,
      count: counts[star],
      pct: Math.round((counts[star] / total) * 100),
    }));
  }, [reviews]);

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12 space-y-6">
        <div className="h-96 rounded-3xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="h-40 rounded-3xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
      </div>
    );
  }

  if (!service) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-3">
        <h1 className="font-display text-2xl font-bold">Service Not Found</h1>
        <Link to="/services">
          <Button variant="outline">Back to Services</Button>
        </Link>
      </div>
    );
  }

  const images = service.images && service.images.length > 0 ? service.images : [''];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-24 lg:py-8 space-y-14">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        {/* LEFT: GALLERY & DETAILS */}
        <div className="lg:col-span-2 min-w-0 space-y-8">
          <div className="space-y-3">
            <div className="relative rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 aspect-[16/10] group">
              <ServiceImage
                src={images[activeImage] || images[0]}
                alt={service.title}
                categorySlug={service.category?.slug}
                categoryName={service.category?.name}
                title={service.title}
                className="w-full h-full object-cover cursor-pointer"
              />
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 min-h-[44px] lg:min-h-0 px-3.5 py-2 rounded-xl bg-slate-950/80 text-white text-xs font-bold flex items-center gap-1.5 backdrop-blur-sm"
              >
                <ZoomIn className="w-4 h-4" /> View Full Gallery ({images.length})
              </button>

              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous gallery image"
                    onClick={() => setActiveImage((p) => (p - 1 + images.length) % images.length)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 flex items-center justify-center p-2 rounded-full bg-slate-950/70 text-white opacity-90 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next gallery image"
                    onClick={() => setActiveImage((p) => (p + 1) % images.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 flex items-center justify-center p-2 rounded-full bg-slate-950/70 text-white opacity-90 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>

            {images.length > 1 && (
              <div className="flex gap-3 overflow-x-auto pb-1 scrollbar-none">
                {images.map((img, idx) => (
                  <button
                    key={img + idx}
                    type="button"
                    onClick={() => setActiveImage(idx)}
                    className={`w-20 h-16 rounded-xl overflow-hidden border-2 shrink-0 transition-all ${
                      activeImage === idx
                        ? 'border-brand-600 ring-2 ring-brand-500/30'
                        : 'border-transparent opacity-65 hover:opacity-100'
                    }`}
                  >
                    <ServiceImage
                      src={img}
                      alt={`${service.title} thumbnail ${idx + 1}`}
                      categorySlug={service.category?.slug}
                      categoryName={service.category?.name}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="brand">{service.category?.name || 'Service'}</Badge>
              <Badge tone="neutral">{service.locationType?.replace('_', ' ') || 'At Home'}</Badge>
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
              {service.title}
            </h1>
            <div className="flex flex-wrap items-center gap-5 text-xs text-slate-500">
              <Rating value={service.ratingAverage} count={service.ratingCount} size="sm" />
              <span className="inline-flex items-center gap-1">
                <Clock className="w-4 h-4 text-brand-500" /> {service.duration} minutes
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-4 h-4 text-brand-500" /> {service.city}
              </span>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {service.description}
            </p>
          </div>

          {/* WHAT'S INCLUDED & HOW IT WORKS */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Card>
              <CardContent className="space-y-3">
                <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                  What&apos;s Included
                </h2>
                <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  {[
                    'Background-verified specialist dispatched to your doorstep',
                    'Standard tools & hygiene-sanitized equipment',
                    'Live OpenStreetMap tracking once technician is on the way',
                    'Post-service inspection & quality assurance',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-3">
                <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                  How This Service Works
                </h2>
                <ol className="space-y-2 text-xs text-slate-600 dark:text-slate-300 list-decimal pl-4">
                  <li>Pick your preferred date, slot, and doorstep pin.</li>
                  <li>Provider assigns the best available technician.</li>
                  <li>Track live arrival on the map with direct call access.</li>
                  <li>Verify completion &amp; rate both the service and technician.</li>
                </ol>
              </CardContent>
            </Card>
          </div>

          {/* PROVIDER PROFILE */}
          <Card>
            <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <Avatar user={service.provider} size="xl" />
                <div>
                  <span className="text-[11px] font-bold uppercase text-brand-600">Verified Provider</span>
                  <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                    {service.providerProfile?.businessName || service.provider?.name}
                  </h3>
                  <div className="text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
                    <span>{service.providerProfile?.city || service.city}</span>
                    <span>•</span>
                    <Rating
                      value={service.providerProfile?.ratingAverage || service.ratingAverage}
                      count={service.providerProfile?.ratingCount || service.ratingCount}
                      size="xs"
                    />
                  </div>
                </div>
              </div>
              <Badge tone="success">
                <ShieldCheck className="w-3.5 h-3.5" /> Background Checked
              </Badge>
            </CardContent>
          </Card>

          {/* REVIEWS WITH RATING BREAKDOWN */}
          <Card>
            <CardContent className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 border-b border-slate-100 dark:border-slate-800 pb-6">
                <div>
                  <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                    Customer Reviews
                  </h2>
                  <div className="flex items-center gap-2 mt-2">
                    <span className="font-display text-3xl font-extrabold text-slate-900 dark:text-white">
                      {Number(service.ratingAverage || 5).toFixed(1)}
                    </span>
                    <div>
                      <Rating value={service.ratingAverage} size="sm" />
                      <p className="text-xs text-slate-400">{reviews.length} verified review(s)</p>
                    </div>
                  </div>
                </div>

                <div className="flex-1 max-w-xs space-y-1.5">
                  {ratingBreakdown.map((row) => (
                    <div key={row.star} className="flex items-center gap-2 text-xs">
                      <span className="w-8 font-semibold flex items-center gap-0.5">
                        {row.star} <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                      </span>
                      <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-amber-400 rounded-full"
                          style={{ width: `${row.pct}%` }}
                        />
                      </div>
                      <span className="w-8 text-right text-slate-400">{row.count}</span>
                    </div>
                  ))}
                </div>
              </div>

              {reviews.length === 0 ? (
                <p className="text-xs text-slate-500">No written reviews yet for this service.</p>
              ) : (
                <div className="space-y-4">
                  {reviews.map((rev) => (
                    <div
                      key={rev._id}
                      className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/50 border border-slate-100 dark:border-slate-800 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <Avatar user={rev.customer} size="sm" />
                          <div>
                            <p className="text-xs font-bold text-slate-900 dark:text-white">
                              {rev.customer?.name || 'Customer'}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              {new Date(rev.createdAt).toLocaleDateString()}
                            </p>
                          </div>
                        </div>
                        <Rating value={rev.rating} size="xs" />
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">{rev.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* RIGHT: STICKY BOOKING CARD (DESKTOP) */}
        <aside className="hidden lg:block lg:sticky lg:top-20">
          <Card className="p-6 space-y-5">
            <div className="flex items-baseline justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <span className="text-xs text-slate-400 font-semibold block">Starting Price</span>
                <PriceTag amount={service.price} className="text-3xl text-slate-900 dark:text-white" />
              </div>
              <Badge tone="success">Available</Badge>
            </div>

            <div className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex justify-between">
                <span>Duration</span>
                <strong className="text-slate-900 dark:text-white">{service.duration} mins</strong>
              </div>
              <div className="flex justify-between">
                <span>Service City</span>
                <strong className="text-slate-900 dark:text-white">{service.city}</strong>
              </div>
              <div className="flex justify-between">
                <span>Location</span>
                <strong className="text-slate-900 dark:text-white capitalize">
                  {service.locationType?.replace('_', ' ') || 'At Home'}
                </strong>
              </div>
            </div>

            <Button size="lg" className="w-full" onClick={() => setBookingOpen(true)}>
              Book Service Now
            </Button>

            <p className="text-[11px] text-center text-slate-400">
              Instant slot confirmation • Free cancellation up to 2 hours before start
            </p>
          </Card>
        </aside>
      </div>

      {/* RELATED SERVICES */}
      {relatedServices.length > 0 && (
        <section className="space-y-5">
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Related Services You May Need
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            {relatedServices.map((rel) => (
              <Card key={rel._id} hover className="overflow-hidden">
                <Link to={`/services/${rel._id}`} className="block aspect-[4/3] bg-slate-100 dark:bg-slate-800">
                  <ServiceImage
                    src={rel.images?.[0]}
                    alt={rel.title}
                    categorySlug={rel.category?.slug}
                    categoryName={rel.category?.name}
                    className="w-full h-full object-cover"
                  />
                </Link>
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      to={`/services/${rel._id}`}
                      className="font-bold text-sm text-slate-900 dark:text-white hover:text-brand-600 block truncate"
                    >
                      {rel.title}
                    </Link>
                    <Rating value={rel.ratingAverage} count={rel.ratingCount} size="xs" />
                  </div>
                  <PriceTag amount={rel.price} className="text-sm text-brand-600 shrink-0" />
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* LIGHTBOX MODAL */}
      <Modal
        isOpen={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
        title={service.title}
        subtitle={`Photo ${activeImage + 1} of ${images.length}`}
        maxWidth="max-w-4xl"
      >
        <div className="space-y-4">
          <div className="relative aspect-[16/10] rounded-2xl overflow-hidden bg-slate-950">
            <ServiceImage
              src={images[activeImage]}
              alt={`${service.title} full view`}
              categorySlug={service.category?.slug}
              categoryName={service.category?.name}
              className="w-full h-full object-contain"
            />
          </div>
          {images.length > 1 && (
            <div className="flex justify-center gap-2 overflow-x-auto">
              {images.map((img, idx) => (
                <button
                  key={img + idx}
                  type="button"
                  onClick={() => setActiveImage(idx)}
                  className={`w-16 h-12 rounded-lg overflow-hidden border-2 ${
                    activeImage === idx ? 'border-brand-600' : 'border-transparent opacity-60'
                  }`}
                >
                  <ServiceImage src={img} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      </Modal>

      <BookingModal
        service={service}
        isOpen={bookingOpen}
        onClose={() => setBookingOpen(false)}
      />

      {/* MOBILE FIXED BOTTOM BOOKING BAR */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-4 py-3 flex items-center justify-between gap-3 shadow-modal">
        <div className="min-w-0">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold block">
            Starting at • {service.duration} mins
          </span>
          <PriceTag amount={service.price} className="text-xl text-slate-900 dark:text-white" />
        </div>
        <Button size="md" className="shrink-0 px-6" onClick={() => setBookingOpen(true)}>
          Book Now
        </Button>
      </div>
    </div>
  );
};
