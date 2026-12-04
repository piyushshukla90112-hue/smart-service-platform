import React from 'react';
import { Sparkles, ShieldCheck, Clock, MapPin, PhoneCall } from 'lucide-react';
import { Link } from 'react-router-dom';

export const Footer = () => {
  return (
    <footer className="w-full bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 py-14 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 mb-10">
          <div className="space-y-4">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-brand-600 flex items-center justify-center text-white">
                <Sparkles className="w-4 h-4 fill-current" />
              </div>
              <span className="font-display font-extrabold text-lg text-slate-900 dark:text-white">
                SmartService
              </span>
            </Link>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              On-demand home, salon, automotive, appliance, and pet care services delivered by background-verified specialists with live GPS tracking and transparent INR pricing.
            </p>
            <div className="flex flex-wrap gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Verified Pros
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800">
                <Clock className="w-3.5 h-3.5 text-brand-600" /> Live ETA
              </span>
            </div>
          </div>

          <div>
            <h4 className="font-display font-bold text-xs uppercase tracking-wider text-slate-900 dark:text-slate-100 mb-4">
              Marketplace
            </h4>
            <ul className="space-y-2.5 text-xs text-slate-500 dark:text-slate-400">
              <li>
                <Link to="/services" className="hover:text-brand-600 transition-colors">
                  Browse All Services
                </Link>
              </li>
              <li>
                <Link to="/become-provider" className="hover:text-brand-600 font-semibold text-brand-600 dark:text-brand-400">
                  Partner With Us
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-brand-600 transition-colors">
                  Sign In / Demo Access
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-brand-600 transition-colors">
                  Create Customer Account
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-display font-bold text-xs uppercase tracking-wider text-slate-900 dark:text-slate-100 mb-4">
              Popular Categories
            </h4>
            <ul className="space-y-2.5 text-xs text-slate-500 dark:text-slate-400">
              <li>
                <Link to="/services?category=salon-wellness" className="hover:text-brand-600">
                  Salon & Wellness
                </Link>
              </li>
              <li>
                <Link to="/services?category=home-cleaning" className="hover:text-brand-600">
                  Home Deep Cleaning
                </Link>
              </li>
              <li>
                <Link to="/services?category=plumbing-repairs" className="hover:text-brand-600">
                  Plumbing & Repairs
                </Link>
              </li>
              <li>
                <Link to="/services?category=automotive-carcare" className="hover:text-brand-600">
                  Automotive & Car Wash
                </Link>
              </li>
              <li>
                <Link to="/services?category=pet-care" className="hover:text-brand-600">
                  Pet Care & Dog Grooming
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h4 className="font-display font-bold text-xs uppercase tracking-wider text-slate-900 dark:text-slate-100 mb-4">
              Operating Cities & Support
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-brand-500 shrink-0" />
              Mumbai, Delhi NCR, Bengaluru, Pune & Hyderabad
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <PhoneCall className="w-4 h-4 text-emerald-500 shrink-0" />
              24/7 Service Assurance & 2-Hour Cancellation Window
            </p>
            <p className="text-xs text-slate-400 leading-relaxed pt-1">
              All prices displayed in Indian Rupees (₹ INR) with upfront slot confirmation.
            </p>
          </div>
        </div>

        <div className="pt-8 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 gap-4">
          <p>© {new Date().getFullYear()} SmartService Technologies Pvt. Ltd. All rights reserved.</p>
          <p>Trusted Home & Lifestyle Marketplace</p>
        </div>
      </div>
    </footer>
  );
};
