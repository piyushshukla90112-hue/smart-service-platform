import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Sparkles,
  Mail,
  Lock,
  User,
  Phone,
  Globe,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Upload,
  Image as ImageIcon,
  Trash2,
  X,
  Building,
  Layers,
  Info,
  Check,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import API from '../services/api';
import { CategoryIcon } from '../components/common/CategoryIcon';
import {
  COUNTRIES,
  getCountryByCodeOrName,
} from '../utils/countryData';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
const MAX_FILE_SIZE_MB = 5;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
const MIN_CATEGORY_IMAGES = 3;
const MAX_CATEGORY_IMAGES = 100;

export const Register = () => {
  const [searchParams] = useSearchParams();
  const { register } = useAuth();
  const { showError, showSuccess } = useToast();
  const navigate = useNavigate();

  const [role, setRole] = useState(searchParams.get('role') || 'customer');
  const [selectedCountryCode, setSelectedCountryCode] = useState('IN');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [phone, setPhone] = useState('');

  // Provider specific profile fields
  const [businessName, setBusinessName] = useState('');
  const [city, setCity] = useState('Mumbai');
  const [experienceYears, setExperienceYears] = useState('3');
  const [bio, setBio] = useState('');

  // Provider Profile Image
  const [profileImageFile, setProfileImageFile] = useState(null);
  const [profileImagePreview, setProfileImagePreview] = useState('');
  const [profileImageError, setProfileImageError] = useState('');

  // Category & Custom Category (Multi-select enabled)
  const [categoriesList, setCategoriesList] = useState([]);
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [isProposingCategory, setIsProposingCategory] = useState(false);
  const [customCategory, setCustomCategory] = useState('');

  // Per-category images map
  const [categoryMediaMap, setCategoryMediaMap] = useState({});

  // Initial Service Fields
  const [serviceTitle, setServiceTitle] = useState('');
  const [serviceDescription] = useState('');
  const [servicePrice, setServicePrice] = useState('');
  const [serviceDuration] = useState('60');
  const [serviceLocationType] = useState('at_home');

  const [loading, setLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');

  // Validation States
  const [fieldErrors, setFieldErrors] = useState({});
  const [touched, setTouched] = useState({});

  const profileInputRef = useRef(null);

  const currentCountry = getCountryByCodeOrName(selectedCountryCode);

  useEffect(() => {
    const fetchCats = async () => {
      try {
        const res = await API.get('/categories');
        if (res.data?.success) {
          setCategoriesList(res.data.data);
          if (res.data.data.length > 0 && selectedCategories.length === 0) {
            setSelectedCategories([res.data.data[0]._id]);
          }
        }
      } catch (err) {
        console.warn('Failed to load categories:', err.message);
      }
    };
    fetchCats();
  }, []);

  const handleCountryChange = (code) => {
    setSelectedCountryCode(code);
    setPhone('');
    setFieldErrors((prev) => {
      const copy = { ...prev };
      delete copy.phone;
      return copy;
    });
  };

  // Validation helper functions
  const validateName = (val) => {
    const trimmed = (val || '').trim();
    if (!trimmed) return 'Full name is required';
    if (trimmed.length < 2) return 'Full name must be at least 2 characters';
    if (!/^[a-zA-Z\s]+$/.test(trimmed)) return 'Full name can contain only letters and spaces';
    return '';
  };

  const validateEmail = (val) => {
    const trimmed = (val || '').trim();
    if (!trimmed) return 'Invalid email address';
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmed)) return 'Invalid email address';
    return '';
  };

  const getPasswordMissingRules = (val) => {
    const pass = val || '';
    const missing = [];
    if (pass.length < 8) missing.push('minimum 8 characters');
    if (!/[a-zA-Z]/.test(pass)) missing.push('at least one letter');
    if (!/[0-9]/.test(pass)) missing.push('at least one number');
    if (!/[@#$%!]/.test(pass)) missing.push('at least one special character (@ # $ % !)');
    return missing;
  };

  const validatePassword = (val) => {
    if (!val) return 'Password is required';
    const missing = getPasswordMissingRules(val);
    if (missing.length > 0) {
      return `Invalid password: ${missing.join(', ')}`;
    }
    return '';
  };

  const validateConfirmPassword = (val, passVal) => {
    if (!val) return 'Please confirm your password';
    if (val !== passVal) return 'Passwords do not match';
    return '';
  };

  const validatePhone = (val, countryCode) => {
    if (!val) return 'Invalid mobile number: enter exactly 10 digits';
    const digitsOnly = val.replace(/\D/g, '');

    if (countryCode === 'IN') {
      if (digitsOnly.length !== 10) {
        return 'Invalid mobile number: enter exactly 10 digits';
      }
      if (!/^[6-9]/.test(digitsOnly)) {
        return 'Invalid mobile number: enter exactly 10 digits starting with 6, 7, 8, or 9';
      }
      return '';
    }

    if (digitsOnly.length < 7 || digitsOnly.length > 15) {
      return 'Invalid mobile number for selected country';
    }
    return '';
  };

  const validateExperience = (val) => {
    if (val === '' || val === undefined) return 'Years of experience is required';
    const num = Number(val);
    if (isNaN(num) || num < 0 || num > 60) {
      return 'Years of experience must be a number from 0 to 60';
    }
    return '';
  };

  // Live password checklist rules
  const passwordChecklist = {
    minLength: password.length >= 8,
    hasLetter: /[a-zA-Z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSpecial: /[@#$%!]/.test(password),
  };

  // Validate single field on blur or change
  const validateField = (fieldName, value = null) => {
    let error = '';
    if (fieldName === 'name') {
      error = validateName(value !== null ? value : name);
    } else if (fieldName === 'email') {
      error = validateEmail(value !== null ? value : email);
    } else if (fieldName === 'password') {
      error = validatePassword(value !== null ? value : password);
    } else if (fieldName === 'confirmPassword') {
      error = validateConfirmPassword(value !== null ? value : confirmPassword, password);
    } else if (fieldName === 'phone') {
      error = validatePhone(value !== null ? value : phone, selectedCountryCode);
    } else if (fieldName === 'businessName') {
      if (!(value !== null ? value : businessName).trim()) error = 'Business name is required';
    } else if (fieldName === 'city') {
      if (!(value !== null ? value : city).trim()) error = 'City is required';
    } else if (fieldName === 'experienceYears') {
      error = validateExperience(value !== null ? value : experienceYears);
    }

    setFieldErrors((prev) => {
      const next = { ...prev };
      if (error) {
        next[fieldName] = error;
      } else {
        delete next[fieldName];
      }
      return next;
    });

    return error;
  };

  const handleBlur = (fieldName) => {
    setTouched((prev) => ({ ...prev, [fieldName]: true }));
    const error = validateField(fieldName);
    if (error) {
      showError(error, 'Field Error');
    }
  };

  // Mobile number input handler: strip spaces and +91, limit to 10 digits for India
  const handlePhoneInputChange = (e) => {
    let inputVal = e.target.value;

    if (selectedCountryCode === 'IN') {
      // Strip spaces, dashes, +91 or 91 prefix
      let digits = inputVal.replace(/\D/g, '');
      if (digits.startsWith('91') && digits.length > 10) {
        digits = digits.slice(2);
      }
      if (digits.startsWith('0') && digits.length > 10) {
        digits = digits.slice(1);
      }
      // Block typing more than 10 digits
      if (digits.length > 10) {
        digits = digits.slice(0, 10);
      }
      setPhone(digits);
      if (touched.phone) {
        validateField('phone', digits);
      }
    } else {
      setPhone(inputVal);
      if (touched.phone) {
        validateField('phone', inputVal);
      }
    }
  };

  // Validate single image file (client-side)
  const validateImageFile = (file) => {
    const ext = '.' + file.name.split('.').pop().toLowerCase();
    if (!ALLOWED_IMAGE_TYPES.includes(file.type.toLowerCase()) && !ALLOWED_EXTENSIONS.includes(ext)) {
      return `"${file.name}" is not supported. Allowed formats: JPG, JPEG, PNG, WEBP.`;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return `"${file.name}" is ${(file.size / (1024 * 1024)).toFixed(1)}MB. Max allowed size is ${MAX_FILE_SIZE_MB}MB.`;
    }
    return null;
  };

  // Handle Provider Profile Image
  const handleProfileImageChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const error = validateImageFile(file);
    if (error) {
      setProfileImageError(error);
      showError(error, 'Profile Image Error');
      return;
    }

    setProfileImageError('');
    setProfileImageFile(file);
    const reader = new FileReader();
    reader.onloadend = () => {
      setProfileImagePreview(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const removeProfileImage = () => {
    setProfileImageFile(null);
    setProfileImagePreview('');
    setProfileImageError('');
    if (profileInputRef.current) profileInputRef.current.value = '';
  };

  // Helper to get media for a category key
  const getMediaForCategory = (catKey) => {
    return categoryMediaMap[catKey] || { files: [], previews: [], error: '', isDragOver: false };
  };

  // Toggle category selection
  const toggleCategorySelection = (catId) => {
    setSelectedCategories((prev) => {
      if (prev.includes(catId)) {
        if (prev.length === 1 && !isProposingCategory) return prev;
        return prev.filter((id) => id !== catId);
      } else {
        return [...prev, catId];
      }
    });
  };

  // Process image files for a specific category
  const processImagesForCategory = (catKey, newFileList) => {
    const current = getMediaForCategory(catKey);
    const newFiles = Array.from(newFileList);
    const validFiles = [];
    let validationErrorMessage = '';

    for (const f of newFiles) {
      const error = validateImageFile(f);
      if (error) {
        validationErrorMessage = error;
        break;
      }
      validFiles.push(f);
    }

    if (validationErrorMessage) {
      setCategoryMediaMap((prev) => ({
        ...prev,
        [catKey]: { ...current, error: validationErrorMessage },
      }));
      showError(validationErrorMessage, 'Image Upload Error');
      return;
    }

    const combinedCount = current.files.length + validFiles.length;
    if (combinedCount > MAX_CATEGORY_IMAGES) {
      const msg = `Adding ${validFiles.length} images would exceed the maximum limit of ${MAX_CATEGORY_IMAGES} images. (Currently have ${current.files.length})`;
      setCategoryMediaMap((prev) => ({
        ...prev,
        [catKey]: {
          ...current,
          error: msg,
        },
      }));
      showError(msg, 'Image Limit Exceeded');
      return;
    }

    const newPreviews = validFiles.map((file) => ({
      file,
      url: URL.createObjectURL(file),
      name: file.name,
      size: (file.size / (1024 * 1024)).toFixed(2) + ' MB',
    }));

    setCategoryMediaMap((prev) => ({
      ...prev,
      [catKey]: {
        files: [...current.files, ...validFiles],
        previews: [...current.previews, ...newPreviews],
        error: '',
        isDragOver: false,
      },
    }));
  };

  const removeImageForCategory = (catKey, idx) => {
    const current = getMediaForCategory(catKey);
    if (current.previews[idx]?.url) {
      URL.revokeObjectURL(current.previews[idx].url);
    }
    setCategoryMediaMap((prev) => ({
      ...prev,
      [catKey]: {
        ...current,
        files: current.files.filter((_, i) => i !== idx),
        previews: current.previews.filter((_, i) => i !== idx),
        error: '',
      },
    }));
  };

  const clearImagesForCategory = (catKey) => {
    const current = getMediaForCategory(catKey);
    current.previews.forEach((p) => p.url && URL.revokeObjectURL(p.url));
    setCategoryMediaMap((prev) => ({
      ...prev,
      [catKey]: { files: [], previews: [], error: '', isDragOver: false },
    }));
  };

  const setDragOverForCategory = (catKey, isOver) => {
    const current = getMediaForCategory(catKey);
    setCategoryMediaMap((prev) => ({
      ...prev,
      [catKey]: { ...current, isDragOver: isOver },
    }));
  };

  // Active category keys to process
  const activeCategoryKeys = [
    ...selectedCategories,
    ...(isProposingCategory ? ['custom'] : []),
  ];

  const categoryValidationStatuses = activeCategoryKeys.map((catKey) => {
    const media = getMediaForCategory(catKey);
    const catDoc = categoriesList.find((c) => c._id === catKey);
    const catName = catKey === 'custom' ? (customCategory.trim() || 'Proposed Category') : (catDoc?.name || 'Category');
    const count = media.files.length;
    const isValid = count >= MIN_CATEGORY_IMAGES && count <= MAX_CATEGORY_IMAGES;
    return { catKey, name: catName, count, isValid, media };
  });

  const allCategoryImagesValid =
    categoryValidationStatuses.length > 0 &&
    categoryValidationStatuses.every((s) => s.isValid);

  const isProfileImageValid = role !== 'provider' || Boolean(profileImageFile);
  const isCustomCategoryValid = !isProposingCategory || Boolean(customCategory.trim());

  // Form validity check for disabling submit
  const isFormValid =
    !validateName(name) &&
    !validateEmail(email) &&
    !validatePassword(password) &&
    !validateConfirmPassword(confirmPassword, password) &&
    !validatePhone(phone, selectedCountryCode) &&
    (role !== 'provider' ||
      (businessName.trim() &&
        city.trim() &&
        !validateExperience(experienceYears) &&
        isProfileImageValid &&
        activeCategoryKeys.length > 0 &&
        allCategoryImagesValid &&
        isCustomCategoryValid));

  const isSubmitDisabled = loading || !isFormValid;

  // Run full validation on submit and scroll to first invalid field
  const runFullValidation = () => {
    const errors = {};

    const nameErr = validateName(name);
    if (nameErr) errors.name = nameErr;

    const emailErr = validateEmail(email);
    if (emailErr) errors.email = emailErr;

    const phoneErr = validatePhone(phone, selectedCountryCode);
    if (phoneErr) errors.phone = phoneErr;

    const passErr = validatePassword(password);
    if (passErr) errors.password = passErr;

    const confirmErr = validateConfirmPassword(confirmPassword, password);
    if (confirmErr) errors.confirmPassword = confirmErr;

    if (role === 'provider') {
      if (!businessName.trim()) errors.businessName = 'Business name is required';
      if (!city.trim()) errors.city = 'City is required';
      const expErr = validateExperience(experienceYears);
      if (expErr) errors.experienceYears = expErr;
      if (!profileImageFile) errors.profileImage = 'Provider profile image is required';
      if (activeCategoryKeys.length === 0) errors.categories = 'Please select at least one category';
      if (isProposingCategory && !customCategory.trim()) errors.customCategory = 'Proposed category name is required';

      for (const status of categoryValidationStatuses) {
        if (!status.isValid) {
          errors[`cat_${status.catKey}`] = `"${status.name}" requires ${MIN_CATEGORY_IMAGES} to ${MAX_CATEGORY_IMAGES} images (currently ${status.count})`;
        }
      }
    }

    setFieldErrors(errors);
    setTouched({
      name: true,
      email: true,
      phone: true,
      password: true,
      confirmPassword: true,
      businessName: true,
      city: true,
      experienceYears: true,
    });

    return errors;
  };

  const scrollToFirstInvalidField = (errors) => {
    const fieldOrder = [
      'name',
      'email',
      'phone',
      'password',
      'confirmPassword',
      'profileImage',
      'businessName',
      'city',
      'experienceYears',
      'categories',
      'customCategory',
    ];

    for (const key of fieldOrder) {
      if (errors[key] || Object.keys(errors).some((k) => k.startsWith(`cat_`))) {
        const el =
          document.getElementById(`register-${key}`) ||
          document.getElementById('profile-image-upload') ||
          document.getElementById('register-customCategory');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          if (typeof el.focus === 'function') el.focus();
        }
        break;
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const errors = runFullValidation();
    const errorKeys = Object.keys(errors);

    if (errorKeys.length > 0) {
      const firstErrorMessage = errors[errorKeys[0]];
      showError(firstErrorMessage, 'Please Correct Errors');
      setErrorMsg(firstErrorMessage);
      scrollToFirstInvalidField(errors);
      return;
    }

    setLoading(true);
    setUploadProgress(0);
    setErrorMsg('');

    try {
      if (role === 'provider') {
        const formData = new FormData();
        formData.append('name', name.trim());
        formData.append('email', email.trim().toLowerCase());
        formData.append('password', password);
        formData.append('role', 'provider');
        formData.append('phone', `+91 ${phone.replace(/\D/g, '')}`);
        formData.append('country', currentCountry.name);
        formData.append('currency', currentCountry.currency);
        formData.append('currencySymbol', currentCountry.symbol);
        formData.append('businessName', businessName.trim() || `${name}'s Services`);
        formData.append('city', city.trim());
        formData.append('experienceYears', experienceYears);
        formData.append('bio', bio);

        // Required single profile image
        formData.append('profileImage', profileImageFile);

        // Target categories array
        const targetCats = [...selectedCategories];
        if (isProposingCategory && customCategory.trim()) {
          targetCats.push(customCategory.trim());
          formData.append('customCategory', customCategory.trim());
        }
        formData.append('categories', JSON.stringify(targetCats));
        if (targetCats.length === 1) {
          formData.append('category', targetCats[0]);
        }

        // Upload images per category
        activeCategoryKeys.forEach((catKey) => {
          const media = getMediaForCategory(catKey);
          for (const file of media.files) {
            formData.append(`categoryImages_${catKey}`, file);
            if (activeCategoryKeys.length === 1) {
              formData.append('categoryImages', file);
            }
          }
        });

        if (serviceTitle) formData.append('serviceTitle', serviceTitle);
        if (serviceDescription) formData.append('serviceDescription', serviceDescription);
        if (servicePrice) formData.append('servicePrice', servicePrice);
        if (serviceDuration) formData.append('serviceDuration', serviceDuration);
        if (serviceLocationType) formData.append('serviceLocationType', serviceLocationType);

        const res = await register(formData, {
          onUploadProgress: (progressEvent) => {
            if (progressEvent.total) {
              const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
              setUploadProgress(percent);
            }
          },
        });

        if (res?.success) {
          showSuccess('Registration completed successfully! Welcome aboard.', 'Registered');
          navigate('/dashboard/provider');
        }
      } else {
        // Customer JSON registration
        const res = await register({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
          role: 'customer',
          phone: `+91 ${phone.replace(/\D/g, '')}`,
          country: currentCountry.name,
          currency: currentCountry.currency,
          currencySymbol: currentCountry.symbol,
        });

        if (res?.success) {
          showSuccess('Account created successfully! Welcome to Smart Service.', 'Registered');
          navigate('/dashboard/customer');
        }
      }
    } catch (err) {
      const backendErrors = err.response?.data?.errors;
      const backendMsg = err.response?.data?.message || err.message || 'Registration failed';

      setErrorMsg(backendMsg);
      showError(backendMsg, 'Registration Failed');

      if (Array.isArray(backendErrors) && backendErrors.length > 0) {
        const mappedErrors = {};
        backendErrors.forEach((e) => {
          if (e.field) {
            mappedErrors[e.field] = e.message;
          }
        });
        setFieldErrors((prev) => ({ ...prev, ...mappedErrors }));
        scrollToFirstInvalidField(mappedErrors);
      }
    } finally {
      setLoading(false);
      setUploadProgress(0);
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center px-3 sm:px-4 py-8 sm:py-12">
      <div className="w-full max-w-2xl glass-card p-5 sm:p-8 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-brand-600 flex items-center justify-center text-white mx-auto shadow-lg shadow-brand-500/30">
            <Sparkles className="w-6 h-6 fill-current" />
          </div>
          <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">Create Account</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Join as a customer or verified service provider partner</p>
        </div>

        {/* Role Switcher Tabs */}
        <div className="grid grid-cols-2 p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-800">
          <button
            id="tab-customer-role"
            type="button"
            onClick={() => setRole('customer')}
            className={`min-h-[44px] lg:min-h-0 py-2 rounded-xl text-xs font-bold transition-all ${
              role === 'customer'
                ? 'bg-white dark:bg-slate-900 text-brand-600 shadow-md'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Customer Account
          </button>
          <button
            id="tab-provider-role"
            type="button"
            onClick={() => setRole('provider')}
            className={`min-h-[44px] lg:min-h-0 py-2 rounded-xl text-xs font-bold transition-all ${
              role === 'provider'
                ? 'bg-white dark:bg-slate-900 text-brand-600 shadow-md'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Service Provider
          </button>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-6">
          {/* Section 1: Basic Credentials */}
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Select Your Country & Currency
              </label>
              <div className="relative">
                <select
                  value={selectedCountryCode}
                  onChange={(e) => handleCountryChange(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.flag} {c.name} ({c.symbol} - {c.currency}) • Dial {c.dialCode}
                    </option>
                  ))}
                </select>
                <Globe className="w-4 h-4 text-brand-500 absolute left-3.5 top-3.5" />
              </div>
            </div>

            {/* FULL NAME */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Full Name <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="register-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (touched.name) validateField('name', e.target.value);
                  }}
                  onBlur={() => handleBlur('name')}
                  placeholder="Jane Doe"
                  className={`w-full pl-10 pr-4 py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 border text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${
                    fieldErrors.name
                      ? 'border-rose-400 focus:ring-rose-500 bg-rose-50/20'
                      : 'border-slate-200 dark:border-slate-700 focus:ring-brand-500'
                  }`}
                />
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              </div>
              {fieldErrors.name && (
                <p id="error-register-name" className="mt-1.5 text-xs font-semibold text-rose-500 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  {fieldErrors.name}
                </p>
              )}
            </div>

            {/* EMAIL AND PHONE */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Email Address <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    id="register-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (touched.email) validateField('email', e.target.value);
                    }}
                    onBlur={() => handleBlur('email')}
                    placeholder="name@example.com"
                    className={`w-full pl-10 pr-4 py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 border text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${
                      fieldErrors.email
                        ? 'border-rose-400 focus:ring-rose-500 bg-rose-50/20'
                        : 'border-slate-200 dark:border-slate-700 focus:ring-brand-500'
                    }`}
                  />
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                </div>
                {fieldErrors.email && (
                  <p id="error-register-email" className="mt-1.5 text-xs font-semibold text-rose-500 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    {fieldErrors.email}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Mobile Number <span className="text-rose-500">* (10 Digits)</span>
                </label>
                <div className="relative flex rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden focus-within:ring-2 focus-within:ring-brand-500">
                  <span className="px-3.5 py-3 text-xs font-bold text-slate-500 dark:text-slate-400 bg-slate-200/60 dark:bg-slate-700/60 border-r border-slate-200 dark:border-slate-700 flex items-center gap-1 shrink-0">
                    <Phone className="w-3.5 h-3.5 text-brand-500" /> {currentCountry.dialCode}
                  </span>
                  <input
                    id="register-phone"
                    type="tel"
                    required
                    maxLength={selectedCountryCode === 'IN' ? 10 : 15}
                    value={phone}
                    onChange={handlePhoneInputChange}
                    onBlur={() => handleBlur('phone')}
                    placeholder={selectedCountryCode === 'IN' ? '9876543210' : 'Mobile number'}
                    className={`w-full px-3.5 py-3 bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none ${
                      fieldErrors.phone ? 'bg-rose-50/20' : ''
                    }`}
                  />
                </div>
                {fieldErrors.phone && (
                  <p id="error-register-phone" className="mt-1.5 text-xs font-semibold text-rose-500 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    {fieldErrors.phone}
                  </p>
                )}
              </div>
            </div>

            {/* PASSWORD AND CONFIRM PASSWORD */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Password <span className="text-rose-500">* (Min 8 chars, special char)</span>
                </label>
                <div className="relative">
                  <input
                    id="register-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (touched.password) validateField('password', e.target.value);
                      if (touched.confirmPassword && confirmPassword) {
                        validateField('confirmPassword', confirmPassword);
                      }
                    }}
                    onBlur={() => handleBlur('password')}
                    placeholder="••••••••"
                    className={`w-full pl-10 pr-4 py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 border text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${
                      fieldErrors.password
                        ? 'border-rose-400 focus:ring-rose-500 bg-rose-50/20'
                        : 'border-slate-200 dark:border-slate-700 focus:ring-brand-500'
                    }`}
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                </div>
                {fieldErrors.password && (
                  <p id="error-register-password" className="mt-1.5 text-xs font-semibold text-rose-500 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    {fieldErrors.password}
                  </p>
                )}

                {/* LIVE PASSWORD REQUIREMENTS CHECKLIST */}
                <div className="mt-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-1">
                  <p className="text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-brand-500" /> Password Checklist:
                  </p>
                  <div className="grid grid-cols-2 gap-1 text-[10px]">
                    <span
                      className={`flex items-center gap-1 ${
                        passwordChecklist.minLength
                          ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                          : 'text-slate-400'
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3" /> Min 8 characters
                    </span>
                    <span
                      className={`flex items-center gap-1 ${
                        passwordChecklist.hasLetter
                          ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                          : 'text-slate-400'
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3" /> One letter (A-Z)
                    </span>
                    <span
                      className={`flex items-center gap-1 ${
                        passwordChecklist.hasNumber
                          ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                          : 'text-slate-400'
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3" /> One number (0-9)
                    </span>
                    <span
                      className={`flex items-center gap-1 ${
                        passwordChecklist.hasSpecial
                          ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                          : 'text-slate-400'
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3" /> Special (@ # $ % !)
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Confirm Password <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    id="register-confirmPassword"
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (touched.confirmPassword) {
                        validateField('confirmPassword', e.target.value);
                      }
                    }}
                    onBlur={() => handleBlur('confirmPassword')}
                    placeholder="••••••••"
                    className={`w-full pl-10 pr-4 py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 border text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${
                      fieldErrors.confirmPassword
                        ? 'border-rose-400 focus:ring-rose-500 bg-rose-50/20'
                        : 'border-slate-200 dark:border-slate-700 focus:ring-brand-500'
                    }`}
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                </div>
                {fieldErrors.confirmPassword && (
                  <p id="error-register-confirmPassword" className="mt-1.5 text-xs font-semibold text-rose-500 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    {fieldErrors.confirmPassword}
                  </p>
                )}
                {confirmPassword && !fieldErrors.confirmPassword && confirmPassword === password && (
                  <p className="mt-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> Passwords match
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Section 2: Provider Specific Registration */}
          {role === 'provider' && (
            <div className="p-5 rounded-3xl bg-brand-50/60 dark:bg-brand-950/20 border border-brand-200 dark:border-brand-800/40 space-y-6">
              <div className="flex items-center justify-between border-b border-brand-200/60 pb-2">
                <h4 className="font-extrabold text-xs text-brand-700 dark:text-brand-300 uppercase tracking-wider flex items-center gap-2">
                  <Building className="w-4 h-4" /> Provider Profile & Media Verification
                </h4>
                <span className="text-[10px] text-brand-600 dark:text-brand-400 font-bold bg-brand-100 dark:bg-brand-900/40 px-2 py-0.5 rounded-full">
                  Media Required
                </span>
              </div>

              {/* REQUIRED PROVIDER PROFILE IMAGE */}
              <div className="space-y-2 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                    Provider Profile Photo <span className="text-rose-500">* (Required, max 5 MB, JPG/PNG/WEBP)</span>
                  </label>
                  {profileImageFile && (
                    <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Photo Attached
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-4">
                  {profileImagePreview ? (
                    <div className="relative group w-20 h-20 rounded-2xl overflow-hidden border-2 border-brand-500 shadow-md shrink-0">
                      <img
                        src={profileImagePreview}
                        alt="Provider Profile Preview"
                        className="w-full h-full max-w-full max-h-full object-cover object-center block"
                      />
                      <button
                        type="button"
                        onClick={removeProfileImage}
                        className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-rose-300 hover:text-rose-100"
                        title="Remove Profile Photo"
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                    </div>
                  ) : (
                    <div className="w-20 h-20 rounded-2xl bg-slate-100 dark:bg-slate-800 border-2 border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center text-slate-400 shrink-0">
                      <ImageIcon className="w-6 h-6 mb-1" />
                      <span className="text-[9px] font-bold">No Photo</span>
                    </div>
                  )}

                  <div className="space-y-1.5 flex-1">
                    <input
                      ref={profileInputRef}
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      onChange={handleProfileImageChange}
                      className="hidden"
                      id="profile-image-upload"
                    />
                    <label
                      htmlFor="profile-image-upload"
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold cursor-pointer transition-colors shadow-sm"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {profileImagePreview ? 'Change Photo' : 'Upload Profile Photo'}
                    </label>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Allowed: JPG, PNG, WEBP. Maximum file size: 5 MB.
                    </p>
                    {profileImageError && (
                      <p id="error-register-profileImage" className="text-xs font-semibold text-rose-500 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {profileImageError}
                      </p>
                    )}
                    {fieldErrors.profileImage && !profileImageError && (
                      <p id="error-register-profileImage" className="text-xs font-semibold text-rose-500 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {fieldErrors.profileImage}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Business Name & City */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Business / Brand Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="register-businessName"
                    type="text"
                    required
                    value={businessName}
                    onChange={(e) => {
                      setBusinessName(e.target.value);
                      if (touched.businessName) validateField('businessName', e.target.value);
                    }}
                    onBlur={() => handleBlur('businessName')}
                    placeholder="e.g. Apex Speed Care"
                    className={`w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border text-xs text-slate-900 dark:text-white ${
                      fieldErrors.businessName
                        ? 'border-rose-400 focus:ring-rose-500 bg-rose-50/20'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  />
                  {fieldErrors.businessName && (
                    <p id="error-register-businessName" className="mt-1 text-xs font-semibold text-rose-500 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      {fieldErrors.businessName}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Operating City <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="register-city"
                    type="text"
                    required
                    value={city}
                    onChange={(e) => {
                      setCity(e.target.value);
                      if (touched.city) validateField('city', e.target.value);
                    }}
                    onBlur={() => handleBlur('city')}
                    placeholder="e.g. Mumbai"
                    className={`w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border text-xs text-slate-900 dark:text-white ${
                      fieldErrors.city
                        ? 'border-rose-400 focus:ring-rose-500 bg-rose-50/20'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  />
                  {fieldErrors.city && (
                    <p id="error-register-city" className="mt-1 text-xs font-semibold text-rose-500 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      {fieldErrors.city}
                    </p>
                  )}
                </div>
              </div>

              {/* Experience and Bio */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Years of Experience <span className="text-rose-500">* (0 - 60)</span>
                  </label>
                  <input
                    id="register-experienceYears"
                    type="number"
                    min="0"
                    max="60"
                    required
                    value={experienceYears}
                    onChange={(e) => {
                      setExperienceYears(e.target.value);
                      if (touched.experienceYears) validateField('experienceYears', e.target.value);
                    }}
                    onBlur={() => handleBlur('experienceYears')}
                    className={`w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border text-xs text-slate-900 dark:text-white ${
                      fieldErrors.experienceYears
                        ? 'border-rose-400 focus:ring-rose-500 bg-rose-50/20'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  />
                  {fieldErrors.experienceYears && (
                    <p id="error-register-experienceYears" className="mt-1 text-xs font-semibold text-rose-500 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      {fieldErrors.experienceYears}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Professional Bio / Summary
                  </label>
                  <input
                    id="register-bio"
                    type="text"
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Brief background and service guarantee..."
                    className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* CATEGORY SELECTION (MULTI-SELECT SUPPORTED) */}
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Layers className="w-4 h-4 text-brand-500" /> Categories Offered <span className="text-rose-500">* (Select 1 or more)</span>
                    </label>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Select all categories you provide. Each selected category requires 3 to 100 showcase images.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsProposingCategory((prev) => !prev)}
                    className={`text-[11px] font-bold px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 ${
                      isProposingCategory
                        ? 'bg-amber-500 text-white shadow-sm'
                        : 'bg-slate-100 dark:bg-slate-800 text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 border border-amber-200 dark:border-amber-800'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {isProposingCategory ? 'Cancel Proposed Category' : '✨ Propose New Category'}
                  </button>
                </div>

                {/* Categories Grid Multi-Select Chips */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                  {categoriesList.map((cat) => {
                    const isSelected = selectedCategories.includes(cat._id);
                    return (
                      <button
                        key={cat._id}
                        type="button"
                        onClick={() => toggleCategorySelection(cat._id)}
                        className={`p-3 rounded-2xl text-left border transition-all flex items-center justify-between gap-2 ${
                          isSelected
                            ? 'bg-brand-50/90 dark:bg-brand-950/40 border-brand-500 text-brand-700 dark:text-brand-300 shadow-sm ring-1 ring-brand-500/30'
                            : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/60 text-slate-700 dark:text-slate-300 hover:border-brand-300'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <CategoryIcon name={cat.icon} className="w-4 h-4 text-brand-500 shrink-0" />
                          <span className="text-xs font-bold truncate">{cat.name}</span>
                        </div>
                        <div
                          className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 text-white transition-colors ${
                            isSelected ? 'bg-brand-600' : 'border border-slate-300 dark:border-slate-600'
                          }`}
                        >
                          {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Proposed New Category Input */}
                {isProposingCategory && (
                  <div className="p-3.5 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 space-y-1.5 mt-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-amber-600" /> Proposed Category Name <span className="text-rose-500">*</span>
                      </label>
                      <span className="text-[10px] bg-amber-200/60 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 font-bold px-2 py-0.5 rounded-full">
                        Custom Category
                      </span>
                    </div>
                    <input
                      id="register-customCategory"
                      type="text"
                      required={isProposingCategory}
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value)}
                      placeholder="e.g. Solar Panel Cleaning & Maintenance"
                      className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-amber-300 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                    <p className="text-[11px] text-amber-700 dark:text-amber-400">
                      This category will be automatically created upon registration and populated using your first uploaded showcase image as its cover.
                    </p>
                  </div>
                )}
              </div>

              {/* DEDICATED CATEGORY SHOWCASE IMAGES UPLOAD PER SELECTED CATEGORY */}
              <div className="space-y-4">
                <div className="border-b border-brand-200/60 pb-1">
                  <h4 className="font-extrabold text-xs text-brand-700 dark:text-brand-300 uppercase tracking-wider flex items-center gap-2">
                    <ImageIcon className="w-4 h-4" /> Category Showcase Photos (Min 3, Max 100 Per Category)
                  </h4>
                </div>

                {activeCategoryKeys.length === 0 && (
                  <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 text-amber-700 dark:text-amber-300 text-xs font-semibold flex items-center gap-2">
                    <Info className="w-4 h-4 shrink-0" />
                    Please select at least one category above to upload showcase photos.
                  </div>
                )}

                {activeCategoryKeys.map((catKey) => {
                  const isCustom = catKey === 'custom';
                  const catDoc = categoriesList.find((c) => c._id === catKey);
                  const catTitle = isCustom
                    ? (customCategory.trim() || 'Proposed Custom Category')
                    : (catDoc?.name || 'Category');
                  const catIcon = isCustom ? 'Sparkles' : (catDoc?.icon || 'Layers');
                  const media = getMediaForCategory(catKey);
                  const fileCount = media.files.length;
                  const isCountValid = fileCount >= MIN_CATEGORY_IMAGES && fileCount <= MAX_CATEGORY_IMAGES;
                  const inputId = `category-images-upload-${catKey}`;

                  return (
                    <div
                      key={catKey}
                      className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 shadow-xs"
                    >
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-xl bg-brand-100 dark:bg-brand-950 flex items-center justify-center text-brand-600 shrink-0">
                            <CategoryIcon name={catIcon} className="w-4 h-4" />
                          </div>
                          <div>
                            <h5 className="font-extrabold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                              {catTitle} Showcase
                            </h5>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400">
                              Requires 3 to 100 images (max 5 MB each, JPG/PNG/WEBP)
                            </p>
                          </div>
                        </div>

                        {/* LIVE COUNTER BADGE */}
                        <div
                          className={`px-3 py-1 rounded-full text-xs font-extrabold flex items-center gap-1.5 ${
                            fileCount < MIN_CATEGORY_IMAGES
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300'
                              : fileCount > MAX_CATEGORY_IMAGES
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-300'
                              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300'
                          }`}
                        >
                          <span>
                            {fileCount} / {MAX_CATEGORY_IMAGES} (min {MIN_CATEGORY_IMAGES})
                          </span>
                          {isCountValid && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                        </div>
                      </div>

                      {/* INLINE STATUS ERROR / WARNING */}
                      {media.error && (
                        <p className="text-xs font-semibold text-rose-500 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {media.error}
                        </p>
                      )}

                      {/* DRAG & DROP ZONE */}
                      <div
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDragOverForCategory(catKey, true);
                        }}
                        onDragLeave={() => setDragOverForCategory(catKey, false)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setDragOverForCategory(catKey, false);
                          if (e.dataTransfer.files?.length) {
                            processImagesForCategory(catKey, e.dataTransfer.files);
                          }
                        }}
                        className={`p-6 rounded-2xl border-2 border-dashed transition-all flex flex-col items-center justify-center text-center gap-2 cursor-pointer ${
                          media.isDragOver
                            ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-950/40'
                            : 'border-slate-300 dark:border-slate-700 hover:border-brand-400 bg-slate-50/50 dark:bg-slate-800/30'
                        }`}
                        onClick={() => document.getElementById(inputId)?.click()}
                      >
                        <input
                          type="file"
                          id={inputId}
                          multiple
                          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            if (e.target.files?.length) {
                              processImagesForCategory(catKey, e.target.files);
                              e.target.value = '';
                            }
                          }}
                        />
                        <div className="w-10 h-10 rounded-xl bg-brand-100 dark:bg-brand-900/40 flex items-center justify-center text-brand-600">
                          <Upload className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            Drag & drop showcase photos here, or <span className="text-brand-600 underline">browse</span>
                          </p>
                          <p className="text-[10px] text-slate-400 mt-0.5">
                            Select multiple images (JPG, PNG, WEBP, up to 5 MB each)
                          </p>
                        </div>
                      </div>

                      {/* PREVIEW THUMBNAILS GRID */}
                      {media.previews.length > 0 && (
                        <div className="space-y-2 pt-1">
                          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                            <span>Uploaded ({media.previews.length} photos)</span>
                            <button
                              type="button"
                              onClick={() => clearImagesForCategory(catKey)}
                              className="text-[11px] text-rose-500 hover:underline font-bold"
                            >
                              Clear all
                            </button>
                          </div>
                          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                            {media.previews.map((prev, idx) => (
                              <div
                                key={idx}
                                className="relative group aspect-square rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 shadow-xs"
                              >
                                <img
                                  src={prev.url}
                                  alt={prev.name}
                                  className="w-full h-full object-cover"
                                />
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    removeImageForCategory(catKey, idx);
                                  }}
                                  className="absolute top-1 right-1 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-md opacity-90 hover:opacity-100 hover:scale-110 transition-transform"
                                  title="Remove image"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                                {idx === 0 && (
                                  <span className="absolute bottom-1 left-1 bg-brand-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow-xs">
                                    Cover
                                  </span>
                                )}
                                <span className="absolute bottom-1 right-1 bg-black/60 text-white text-[8px] px-1 rounded">
                                  #{idx + 1}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Initial Service Offering (Optional details) */}
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                <h5 className="font-extrabold text-xs text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-brand-500" /> Initial Service Details
                </h5>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Service Title
                    </label>
                    <input
                      id="register-serviceTitle"
                      type="text"
                      value={serviceTitle}
                      onChange={(e) => setServiceTitle(e.target.value)}
                      placeholder="e.g. Comprehensive Deep Cleaning"
                      className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Price ({currentCountry.symbol})
                    </label>
                    <input
                      id="register-servicePrice"
                      type="number"
                      value={servicePrice}
                      onChange={(e) => setServicePrice(e.target.value)}
                      placeholder="499"
                      className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* UPLOAD PROGRESS INDICATOR */}
          {loading && uploadProgress > 0 && (
            <div className="space-y-1.5 p-3.5 rounded-2xl bg-brand-50 dark:bg-brand-950/40 border border-brand-200 dark:border-brand-800">
              <div className="flex justify-between text-xs font-bold text-brand-700 dark:text-brand-300">
                <span>Uploading Media & Creating Account...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-brand-200 dark:bg-brand-900 overflow-hidden">
                <div
                  className="h-full bg-brand-600 transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* SUBMIT BUTTON WITH INLINE VALIDATION WARNING */}
          <div className="space-y-2">
            <button
              id="register-submit-btn"
              type="submit"
              disabled={isSubmitDisabled}
              className="w-full py-3.5 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs shadow-xl shadow-brand-500/25 transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Registering Account ({uploadProgress}%)...</span>
                </>
              ) : (
                <>
                  <span>Create Account & Register Partner</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            {/* Clear Helper text if submit is disabled */}
            {isSubmitDisabled && !loading && (
              <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-800/40 text-[11px] text-amber-700 dark:text-amber-300 text-center font-medium">
                Please ensure all required fields are filled and valid before submitting.
              </div>
            )}
          </div>
        </form>

        <p className="text-xs text-center text-slate-500">
          Already registered?{' '}
          <Link to="/login" className="font-bold text-brand-600 dark:text-brand-400 hover:underline">
            Log in here
          </Link>
        </p>
      </div>
    </div>
  );
};
