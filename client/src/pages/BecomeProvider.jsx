import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  ShieldCheck,
  TrendingUp,
  Sparkles,
  CheckCircle,
  ArrowRight,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import API from '../services/api';

export const BecomeProvider = () => {
  const { user, refetchUser } = useAuth();
  const navigate = useNavigate();

  const [categories, setCategories] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Form states
  const [formData, setFormData] = useState({
    name: user?.name || '',
    email: user?.email || '',
    password: '',
    phone: user?.phone || '',
    businessName: '',
    category: '',
    city: user?.city || 'Mumbai',
    experienceYears: 2,
    bio: '',
  });

  useEffect(() => {
    let active = true;
    API.get('/categories')
      .then((res) => {
        if (active && res.data.success) {
          setCategories(res.data.data);
        }
      })
      .catch((err) => {
        console.error('Error fetching categories:', err);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleRegisterOrUpgrade = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setSubmitting(true);

    try {
      if (user && user.role === 'customer') {
        // Upgrade existing customer account
        const res = await API.post('/auth/upgrade-to-provider', {
          businessName: formData.businessName,
          category: formData.category,
          city: formData.city,
          experienceYears: formData.experienceYears,
          bio: formData.bio,
          phone: formData.phone,
        });

        if (res.data.success) {
          setSuccessMsg('Account upgraded to Provider! Redirecting to dashboard...');
          await refetchUser();
          navigate('/dashboard/provider');
        }
      } else if (!user) {
        navigate('/register?role=provider');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit provider application');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-12">
        {/* HERO SECTION */}
        <div className="text-center space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-500/10 border border-brand-500/20 text-brand-600 dark:text-brand-400 text-xs font-bold">
            <Sparkles className="w-4 h-4" /> Expand Your Business & Reach Thousands of Clients
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Become a Verified Service Provider
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 max-w-2xl mx-auto">
            List your service offerings, set your flexible availability schedule, use AI image generation for instant showcases, and grow your revenue seamlessly.
          </p>
        </div>

        {/* FEATURES GRID */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="glass-card p-6 rounded-3xl border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="p-3 w-fit rounded-2xl bg-emerald-500/10 text-emerald-600">
              <TrendingUp className="w-6 h-6" />
            </div>
            <h3 className="font-bold text-base text-slate-900 dark:text-white">Direct Bookings & Payouts</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Receive instant booking notifications in ₹ (INR) and keep 100% control over your service rates and slots.
            </p>
          </div>

          <div className="glass-card p-6 rounded-3xl border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="p-3 w-fit rounded-2xl bg-brand-500/10 text-brand-600">
              <Sparkles className="w-6 h-6" />
            </div>
            <h3 className="font-bold text-base text-slate-900 dark:text-white">AI Service Image Generator</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Generate crisp professional showcase photos for any custom service in seconds using built-in AI image models.
            </p>
          </div>

          <div className="glass-card p-6 rounded-3xl border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="p-3 w-fit rounded-2xl bg-indigo-500/10 text-indigo-600">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h3 className="font-bold text-base text-slate-900 dark:text-white">Verified Trust Seal</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Gain instant credibility with customer reviews, rating badges, and admin verification status.
            </p>
          </div>
        </div>

        {/* ALREADY A PROVIDER CHECK */}
        {user && user.role === 'provider' ? (
          <div className="glass-card p-8 rounded-3xl border border-brand-500/30 text-center space-y-4">
            <CheckCircle className="w-12 h-12 text-emerald-500 mx-auto" />
            <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
              You are already a registered Service Provider!
            </h3>
            <p className="text-xs text-slate-500">
              Head to your Provider Dashboard to manage your service offerings, add custom services with AI images, and track booking requests.
            </p>
            <Link
              to="/dashboard/provider"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-brand-600 text-white font-bold text-xs shadow-lg hover:bg-brand-700"
            >
              Go to Provider Dashboard <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          /* ONBOARDING FORM */
          <div className="glass-card p-8 rounded-3xl border border-slate-200 dark:border-slate-800 space-y-6">
            <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
              <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
                {user ? 'Upgrade Your Account to Provider' : 'Create Provider Account'}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Fill in your business details to start listing services on the platform.
              </p>
            </div>

            {error && (
              <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" /> {error}
              </div>
            )}

            {successMsg && (
              <div className="p-4 rounded-2xl bg-emerald-50 text-emerald-600 text-xs font-semibold flex items-center gap-2">
                <CheckCircle className="w-4 h-4 shrink-0" /> {successMsg}
              </div>
            )}

            {/* If user is not logged in, direct to full provider registration with media upload */}
            {!user ? (
              <div className="p-8 rounded-2xl bg-brand-50/60 dark:bg-brand-950/20 border border-brand-200 dark:border-brand-800/40 text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-brand-600 flex items-center justify-center text-white mx-auto shadow-md">
                  <Sparkles className="w-6 h-6 fill-current" />
                </div>
                <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Provider Registration with Media Verification
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                  To list your services and appear under platform categories, please complete the official provider registration requiring a profile image and 3–100 category showcase photos.
                </p>
                <div>
                  <Link
                    to="/register?role=provider"
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs shadow-lg transition-all"
                  >
                    Start Provider Registration <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleRegisterOrUpgrade} className="space-y-6">

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold mb-1">Business / Brand Name</label>
                  <input
                    type="text"
                    required
                    value={formData.businessName}
                    onChange={(e) => setFormData({ ...formData, businessName: e.target.value })}
                    placeholder="e.g. Apex Drone Photography & Media"
                    className="w-full p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Primary Specialization Category</label>
                  <select
                    required
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
                  >
                    <option value="">Select Primary Category</option>
                    {categories.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Primary City / Operating Location</label>
                  <input
                    type="text"
                    required
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    placeholder="e.g. Mumbai, Delhi, Bengaluru"
                    className="w-full p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Years of Experience</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={formData.experienceYears}
                    onChange={(e) => setFormData({ ...formData, experienceYears: Number(e.target.value) })}
                    className="w-full p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Professional Bio / Service Summary</label>
                <textarea
                  rows={3}
                  required
                  value={formData.bio}
                  onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                  placeholder="Describe your expertise, equipment, and commitment to quality..."
                  className="w-full p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs"
                ></textarea>
              </div>

              <div className="flex justify-end pt-4">
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-8 py-3.5 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white font-extrabold text-xs shadow-xl flex items-center gap-2 transition-all disabled:opacity-50"
                >
                  {submitting ? (
                    'Submitting Application...'
                  ) : (
                    <>
                      Submit Provider Application <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
