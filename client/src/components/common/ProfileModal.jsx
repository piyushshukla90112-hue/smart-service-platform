import React, { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Upload,
  Trash2,
  CheckCircle,
  AlertCircle,
  User,
  Phone,
  Briefcase,
  MapPin,
  FileText,
  Loader2,
  Camera,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from './Avatar';
import API from '../../services/api';

const extractClean10 = (rawPhone = '') => {
  const digits = String(rawPhone).replace(/\D/g, '');
  if (digits.startsWith('91') && digits.length === 12) return digits.slice(2);
  if (digits.startsWith('0') && digits.length === 11) return digits.slice(1);
  return digits;
};

export const ProfileModal = ({ isOpen, onClose }) => {
  const { user, providerProfile, updateUser, refetchUser } = useAuth();
  if (!isOpen || !user) return null;
  return (
    <ProfileModalBody
      key={`${user._id}-${isOpen}`}
      user={user}
      providerProfile={providerProfile}
      updateUser={updateUser}
      refetchUser={refetchUser}
      onClose={onClose}
    />
  );
};

const ProfileModalBody = ({ user, providerProfile, updateUser, refetchUser, onClose }) => {
  const [name, setName] = useState(user.name || '');
  const [phone, setPhone] = useState(() => extractClean10(user.phone || ''));
  const [businessName, setBusinessName] = useState(providerProfile?.businessName || '');
  const [bio, setBio] = useState(providerProfile?.bio || '');
  const [city, setCity] = useState(providerProfile?.city || '');
  const [logo] = useState(providerProfile?.logo || '');

  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [avatarZoom, setAvatarZoom] = useState(1);
  const [cropFocus, setCropFocus] = useState('center');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingDetails, setSavingDetails] = useState(false);

  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const fileInputRef = useRef(null);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMsg('');
    setSuccessMsg('');

    // Format validation
    const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      setErrorMsg('Only JPEG, PNG, and WEBP image files are allowed.');
      return;
    }

    // Size check (max 5 MB)
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Image size exceeds 5 MB limit. Please select a smaller photo.');
      return;
    }

    setSelectedFile(file);
    setAvatarZoom(1);
    setCropFocus('center');
    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
  };

  const createCroppedAvatarFile = async (sourceFile, sourcePreviewUrl, zoom, focus) => {
    try {
      const img = await new Promise((resolve, reject) => {
        const imageEl = new Image();
        imageEl.onload = () => resolve(imageEl);
        imageEl.onerror = reject;
        imageEl.src = sourcePreviewUrl;
      });
      const size = 400;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) return sourceFile;

      const natW = img.naturalWidth || img.width;
      const natH = img.naturalHeight || img.height;
      const baseSide = Math.min(natW, natH);
      const cropSide = baseSide / Math.max(1, zoom);

      let sx = (natW - cropSide) / 2;
      let sy = (natH - cropSide) / 2;
      if (focus === 'top') sy = 0;
      else if (focus === 'bottom') sy = natH - cropSide;
      else if (focus === 'left') sx = 0;
      else if (focus === 'right') sx = natW - cropSide;

      sx = Math.max(0, Math.min(natW - cropSide, sx));
      sy = Math.max(0, Math.min(natH - cropSide, sy));

      ctx.drawImage(img, sx, sy, cropSide, cropSide, 0, 0, size, size);

      const outType = sourceFile.type === 'image/png' ? 'image/png' : 'image/jpeg';
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, outType, 0.9));
      if (!blob) return sourceFile;
      const ext = outType === 'image/png' ? 'png' : 'jpg';
      return new File([blob], `avatar-${Date.now()}.${ext}`, { type: outType });
    } catch {
      return sourceFile;
    }
  };

  const handleUploadPhoto = async () => {
    if (!selectedFile) return;

    setUploadingAvatar(true);
    setErrorMsg('');
    setSuccessMsg('');

    const fileToUpload = previewUrl
      ? await createCroppedAvatarFile(selectedFile, previewUrl, avatarZoom, cropFocus)
      : selectedFile;

    const formData = new FormData();
    formData.append('avatar', fileToUpload);

    try {
      const res = await API.post('/users/me/avatar', formData);

      if (res.data.success) {
        updateUser(res.data.data.user);
        await refetchUser();
        setSelectedFile(null);
        setPreviewUrl(null);
        setAvatarZoom(1);
        setCropFocus('center');
        setSuccessMsg('Profile photo uploaded and updated successfully!');
      }
    } catch (err) {
      setErrorMsg(
        err.response?.data?.message || 'Failed to upload photo. Please try again.'
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemovePhoto = async () => {
    if (!user.avatar) return;

    setUploadingAvatar(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const res = await API.delete('/users/me/avatar');
      if (res.data.success) {
        updateUser(res.data.data.user);
        await refetchUser();
        setPreviewUrl(null);
        setSelectedFile(null);
        setSuccessMsg('Profile photo removed. Showing your initials avatar.');
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to remove photo.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveDetails = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    // Validation
    const trimmedName = name.trim();
    if (!trimmedName || trimmedName.length < 2) {
      setErrorMsg('Full name must be at least 2 characters.');
      return;
    }
    if (!/^[a-zA-Z\s]+$/.test(trimmedName)) {
      setErrorMsg('Full name can contain only letters and spaces.');
      return;
    }

    const trimmedPhone = phone.trim().replace(/\D/g, '');
    if (trimmedPhone) {
      if (trimmedPhone.length !== 10 || !/^[6-9]/.test(trimmedPhone)) {
        setErrorMsg('Invalid mobile number: enter exactly 10 digits starting with 6-9.');
        return;
      }
    }

    setSavingDetails(true);

    try {
      const payload = {
        name: trimmedName,
        phone: trimmedPhone,
      };

      if (user.role === 'provider') {
        payload.businessName = businessName;
        payload.bio = bio;
        payload.city = city;
        payload.logo = logo;
      }

      const res = await API.patch('/users/me', payload);

      if (res.data.success) {
        updateUser(res.data.data.user);
        await refetchUser();
        setSuccessMsg('Profile details updated successfully!');
      }
    } catch (err) {
      setErrorMsg(
        err.response?.data?.message || 'Failed to update profile details.'
      );
    } finally {
      setSavingDetails(false);
    }
  };

  const currentUserForAvatar = {
    ...user,
    avatar: previewUrl || user.avatar,
    name: name || user.name,
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
      <div className="relative w-full max-w-lg glass-card rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[90vh] overflow-y-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
              My Profile
            </h3>
            <p className="text-xs text-slate-500 capitalize">
              Role: <span className="font-bold text-brand-600">{user.role}</span> • {user.email}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close profile modal"
            className="min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 flex items-center justify-center p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Feedback alerts */}
        {errorMsg && (
          <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center gap-2">
            <CheckCircle className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* SECTION 1: PHOTO MANAGEMENT */}
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-4">
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
            Profile Photo
          </label>

          <div className="flex flex-col sm:flex-row items-center gap-5">
            <div className="relative group w-24 h-24 rounded-full overflow-hidden shrink-0">
              <Avatar
                user={currentUserForAvatar}
                size="2xl"
                zoom={previewUrl ? avatarZoom : 1}
                objectPosition={previewUrl ? cropFocus : 'center'}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute inset-0 rounded-full bg-slate-900/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity cursor-pointer"
                title="Change Photo"
              >
                <Camera className="w-6 h-6" />
              </button>
            </div>

            <div className="space-y-2 text-center sm:text-left flex-1 min-w-0">
              <p className="text-xs text-slate-500">
                Upload a JPEG, PNG, or WEBP image (max 5 MB). Tall or wide images auto-fit neatly inside the circle.
              </p>

              <input
                id="avatar-file-input"
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />

              <div className="flex flex-wrap items-center gap-2 justify-center sm:justify-start">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] lg:min-h-0 px-3 py-1.5 rounded-xl bg-brand-50 dark:bg-brand-950/40 text-brand-600 dark:text-brand-400 hover:bg-brand-100 text-xs font-bold flex items-center gap-1.5 transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {selectedFile ? 'Select Different' : 'Choose Photo'}
                </button>

                {selectedFile && (
                  <button
                    id="avatar-save-btn"
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={handleUploadPhoto}
                    className="min-h-[44px] lg:min-h-0 px-3.5 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors"
                  >
                    {uploadingAvatar ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving...
                      </>
                    ) : (
                      'Save Photo'
                    )}
                  </button>
                )}

                {user.avatar && (
                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={handleRemovePhoto}
                    className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 text-xs font-bold flex items-center gap-1.5 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove Photo
                  </button>
                )}
              </div>
            </div>
          </div>

          {previewUrl && (
            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row items-center gap-4">
              <div className="w-32 h-32 max-w-full max-h-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 shrink-0 flex items-center justify-center">
                <img
                  src={previewUrl}
                  alt="Square crop preview"
                  className="w-full h-full max-w-full max-h-full object-cover block"
                  style={{
                    objectPosition: cropFocus,
                    transform: avatarZoom !== 1 ? `scale(${avatarZoom})` : undefined,
                  }}
                />
              </div>
              <div className="flex-1 w-full space-y-2.5">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                  <label htmlFor="avatar-zoom-range">Zoom &amp; Crop ({avatarZoom.toFixed(1)}x)</label>
                  <button
                    type="button"
                    onClick={() => {
                      setAvatarZoom(1);
                      setCropFocus('center');
                    }}
                    className="text-[11px] font-semibold text-brand-600 hover:underline"
                  >
                    Reset
                  </button>
                </div>
                <input
                  id="avatar-zoom-range"
                  type="range"
                  min="1"
                  max="2.2"
                  step="0.1"
                  value={avatarZoom}
                  onChange={(e) => setAvatarZoom(parseFloat(e.target.value))}
                  className="w-full accent-brand-600 cursor-pointer"
                />
                <div className="flex flex-wrap gap-1.5">
                  {['center', 'top', 'bottom', 'left', 'right'].map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => setCropFocus(pos)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-semibold capitalize border transition-colors ${
                        cropFocus === pos
                          ? 'bg-brand-600 text-white border-brand-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {pos}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* SECTION 2: EDITABLE DETAILS FORM */}
        <form onSubmit={handleSaveDetails} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-brand-500" /> Full Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your full name"
              className="w-full p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-brand-500" /> Mobile Number (India)
            </label>
            <div className="flex items-center">
              <span className="px-3 py-2.5 rounded-l-xl bg-slate-200 dark:bg-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 border border-r-0 border-slate-200 dark:border-slate-700">
                +91
              </span>
              <input
                type="tel"
                maxLength={10}
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                placeholder="10-digit mobile number"
                className="w-full p-2.5 rounded-r-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
              />
            </div>
          </div>

          {/* Provider Specific Fields */}
          {user.role === 'provider' && (
            <>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-brand-500" /> Business Name
                </label>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="e.g. Apex Detailing & Spa"
                  className="w-full p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-brand-500" /> City
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Mumbai, Bengaluru, Delhi"
                  className="w-full p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-brand-500" /> Business Bio
                </label>
                <textarea
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tell clients about your services..."
                  className="w-full p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
                />
              </div>
            </>
          )}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] lg:min-h-0 w-full sm:w-auto px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingDetails}
              className="min-h-[44px] lg:min-h-0 w-full sm:w-auto px-5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-md shadow-brand-500/20"
            >
              {savingDetails ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving...
                </>
              ) : (
                'Save Changes'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
