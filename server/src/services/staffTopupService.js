import { User } from '../models/User.js';
import { Category } from '../models/Category.js';
import { ProviderProfile } from '../models/ProviderProfile.js';
import { Service } from '../models/Service.js';
import { STAFF_MIN } from '../config/constants.js';

export const isDemoEnvironment = () =>
  process.env.DEMO_MODE === 'true' || process.env.NODE_ENV !== 'production';

const CATEGORY_SKILLS_MAP = {
  'salon-wellness': [
    ['Haircut & Styling', 'Deep Hair Spa', 'Beard Grooming'],
    ['Ayurvedic Massage', 'Aromatherapy', 'Acupressure'],
    ['Hydra Facial', 'Skin Care', 'Manicure & Pedicure'],
  ],
  'plumbing-repairs': [
    ['Leak Repair', 'Tap & Mixer Fitting', 'Bathroom Plumbing'],
    ['Geyser Servicing', 'Water Heater Repair', 'Thermostat Calibration'],
    ['Hydro-Jet Drain Clearing', 'Pipeline Diagnostics', 'Blockage Removal'],
  ],
  'home-cleaning': [
    ['Full Home Deep Cleaning', 'Sanitization', 'Floor Scrubbing'],
    ['Sofa Steam Shampoo', 'Upholstery Care', 'Stain Extraction'],
    ['Kitchen Chimney Degreasing', 'Appliance Cleaning', 'Oil Removal'],
  ],
  'electrical-wiring': [
    ['Split & Window AC Servicing', 'AC Gas Refill', 'Cooling Diagnostics'],
    ['Switchboard Wiring', 'MCB & Inverter Setup', 'Fault Tracing'],
    ['EV Charger Wallbox Setup', 'Load Testing', 'Earthing Safety'],
  ],
  'tutoring-coaching': [
    ['Mathematics Coaching', 'Physics Problem Solving', 'Exam Prep'],
    ['Personal Fitness Training', 'Yoga Instruction', 'Mobility Coaching'],
    ['Acoustic Guitar', 'Electric Guitar', 'Music Theory'],
  ],
  'appliance-repair': [
    ['Refrigerator Compressor', 'Cooling Repair', 'Gas Charging'],
    ['Washing Machine Drum Repair', 'PCB Diagnostics', 'Spin Motor Service'],
    ['Smart TV Wall Mounting', 'Soundbar Setup', 'Cable Concealment'],
  ],
  'automotive-carcare': [
    ['Foam Car Wash', 'Interior Vacuuming', 'Dashboard Polish'],
    ['Ceramic Coating', 'Paint Protection Film', 'Swirl Removal'],
    ['Synthetic Oil Change', 'Filter Replacement', 'Battery Health Check'],
  ],
  'car-wash': [
    ['Exterior Foam Wash', 'Underbody Pressure Clean', 'Rim Detailing'],
    ['Interior Vacuum & Steam', 'Leather Conditioning', 'Odor Removal'],
    ['Ceramic Gloss Wax', 'Glass Polishing', 'Engine Bay Wipe'],
  ],
  'gardening-landscaping': [
    ['Balcony Garden Setup', 'Repotting & Soil Care', 'Plant Pruning'],
    ['Lawn Mowing', 'Turf Trimming', 'Weed Control'],
    ['Drip Irrigation Setup', 'Timer Programming', 'Sprinkler Maintenance'],
  ],
  'event-services': [
    ['Event Photography', 'Candid Videography', 'Portrait Lighting'],
    ['DJ Sound Console', 'Stage Lighting Rig', 'Audio Mixing'],
    ['Floral Arch Decor', 'Balloon Styling', 'Theme Setup'],
  ],
  'pet-care': [
    ['Mobile Dog Bath', 'De-shedding Trim', 'Nail Clipping'],
    ['Structured Dog Walking', 'Leash Training', 'Active Play'],
    ['In-Home Pet Sitting', 'Feeding Routine', 'Medication Care'],
  ],
};

const INDIAN_FIRST_NAMES = [
  'Aarav', 'Sneha', 'Vikram', 'Priya', 'Rohan', 'Kavita',
  'Arjun', 'Neha', 'Kiran', 'Pooja', 'Siddharth', 'Anjali',
  'Manish', 'Divya', 'Rahul', 'Meera', 'Karthik', 'Nisha',
  'Deepak', 'Swati', 'Suresh', 'Ritu', 'Nikhil', 'Shreya',
];

const INDIAN_LAST_NAMES = [
  'Nair', 'Kapoor', 'Joshi', 'Menon', 'Kulkarni', 'Verma',
  'Deshmukh', 'Iyer', 'Patel', 'Reddy', 'Sharma', 'Rao',
  'Bhatia', 'Chauhan', 'Malhotra', 'Yadav', 'Tiwari', 'Bansal',
];

const buildSkillsForCategory = (categoryDoc, slotIdx) => {
  const slug = categoryDoc?.slug || '';
  const presets = CATEGORY_SKILLS_MAP[slug];
  if (presets && presets[slotIdx % presets.length]) {
    return presets[slotIdx % presets.length];
  }
  const catName = categoryDoc?.name || 'Home Service';
  return [
    `${catName} Specialist`,
    'Doorstep Setup & Inspection',
    'Quality Check & Customer Support',
  ];
};

const hashSeedInt = (value, salt = 0) => {
  let hash = 2166136261 ^ salt;
  const str = String(value || '');
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
};

const buildPhoneNumber = (seedNum) => {
  const prefixes = ['98', '97', '96', '88', '87', '79', '76', '63'];
  const prefix = prefixes[Math.abs(seedNum) % prefixes.length];
  const tailNum = Math.abs((seedNum * 1103515245 + 12345) >>> 0) % 90000000;
  const tail = String(10000000 + tailNum).slice(0, 8);
  return `+91 ${prefix}${tail}`;
};

const pickIndianName = (seedNum, usedNames) => {
  for (let offset = 0; offset < INDIAN_FIRST_NAMES.length * INDIAN_LAST_NAMES.length; offset++) {
    const f = INDIAN_FIRST_NAMES[(seedNum + offset) % INDIAN_FIRST_NAMES.length];
    const l = INDIAN_LAST_NAMES[(Math.floor(seedNum / 3) + offset * 7) % INDIAN_LAST_NAMES.length];
    const candidate = `${f} ${l}`;
    if (!usedNames.has(candidate.toLowerCase())) {
      usedNames.add(candidate.toLowerCase());
      return candidate;
    }
  }
  return `Vikram Sharma`;
};

const allocateStaffEmail = async (categorySlug) => {
  const cleanSlug = (categorySlug || 'general')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/(^-|-$)+/g, '') || 'general';

  let n = 1;
  while (n < 1000) {
    const candidate = `staff.${cleanSlug}.${n}@smartservice.com`;
    const exists = await User.exists({ email: candidate });
    if (!exists) return candidate;
    n += 1;
  }
  return `staff.${cleanSlug}.${Date.now()}@smartservice.com`;
};

/**
 * Ensures a provider has at least `minCount` active staff members.
 * Idempotent: keeps all existing staff and creates only the missing difference.
 */
export const ensureMinimumStaffForProvider = async (
  providerUserId,
  categoryDoc = null,
  { minCount = STAFF_MIN, allowOutsideDemo = false } = {}
) => {
  if (!providerUserId) return { created: [], existingCount: 0, targetCount: minCount };
  if (!allowOutsideDemo && !isDemoEnvironment()) {
    return { created: [], existingCount: 0, targetCount: minCount, skippedNonDemo: true };
  }

  let resolvedCat = categoryDoc;
  if (!resolvedCat) {
    const prof = await ProviderProfile.findOne({ user: providerUserId })
      .populate('category', 'name slug')
      .lean();
    if (prof?.category) {
      resolvedCat = prof.category;
    } else if (prof?.customCategory) {
      resolvedCat = { name: prof.customCategory, slug: prof.customCategory };
    } else {
      const srv = await Service.findOne({ provider: providerUserId, isActive: { $ne: false } })
        .populate('category', 'name slug')
        .lean();
      resolvedCat = srv?.category || { name: 'General Services', slug: 'general' };
    }
  }

  const existingStaff = await User.find({
    role: 'staff',
    employerProvider: providerUserId,
    isActive: { $ne: false },
  })
    .select('name email')
    .lean();

  const existingCount = existingStaff.length;
  if (existingCount >= minCount) {
    return { created: [], existingCount, targetCount: minCount };
  }

  const usedNames = new Set(existingStaff.map((s) => (s.name || '').trim().toLowerCase()));
  const missing = minCount - existingCount;
  const created = [];

  for (let i = 0; i < missing; i++) {
    const slotIdx = existingCount + i;
    const email = await allocateStaffEmail(resolvedCat?.slug || resolvedCat?.name);
    const seedNum = hashSeedInt(providerUserId, slotIdx * 37 + i + 1);
    const name = pickIndianName(seedNum, usedNames);
    const skills = buildSkillsForCategory(resolvedCat, slotIdx);
    const phone = buildPhoneNumber(hashSeedInt(email, slotIdx + 19));

    const createdUser = await User.create({
      name,
      email,
      password: 'password123',
      role: 'staff',
      phone,
      avatar: '',
      staffSpecialty: skills[0],
      skills,
      employerProvider: providerUserId,
      isAvailableForJobs: true,
      isActive: true,
    });

    created.push({
      _id: createdUser._id,
      name: createdUser.name,
      email: createdUser.email,
      phone: createdUser.phone,
      staffSpecialty: createdUser.staffSpecialty,
      skills: createdUser.skills,
    });
  }

  return {
    created,
    existingCount,
    targetCount: minCount,
  };
};

/**
 * Tops up every active provider in the database (including self-registered ones)
 * so each owns at least `minCount` active staff members.
 */
export const topUpAllProvidersStaff = async ({ minCount = STAFF_MIN, allowOutsideDemo = false } = {}) => {
  if (!allowOutsideDemo && !isDemoEnvironment()) {
    return { providersProcessed: 0, totalCreated: 0, details: [] };
  }

  const [profiles, services, categories] = await Promise.all([
    ProviderProfile.find({ isActive: { $ne: false } })
      .populate('category', 'name slug')
      .populate('categories.category', 'name slug')
      .populate('user', 'name email role isActive')
      .lean(),
    Service.find({ isActive: { $ne: false } })
      .populate('category', 'name slug')
      .populate('provider', 'name email role isActive')
      .lean(),
    Category.find({ isActive: true }).lean(),
  ]);

  const providerMap = new Map();
  for (const prof of profiles) {
    if (!prof.user?._id || prof.user.isActive === false) continue;
    const cat =
      prof.category ||
      prof.categories?.[0]?.category ||
      (prof.customCategory ? { name: prof.customCategory, slug: prof.customCategory } : null);
    providerMap.set(String(prof.user._id), {
      providerUserId: prof.user._id,
      businessName: prof.businessName || prof.user.name,
      providerEmail: prof.user.email,
      category: cat,
    });
  }

  for (const srv of services) {
    if (!srv.provider?._id || srv.provider.isActive === false) continue;
    const pid = String(srv.provider._id);
    if (!providerMap.has(pid)) {
      providerMap.set(pid, {
        providerUserId: srv.provider._id,
        businessName: srv.provider.name || srv.provider.email,
        providerEmail: srv.provider.email,
        category: srv.category || categories[0] || { name: 'General Services', slug: 'general' },
      });
    } else if (!providerMap.get(pid).category && srv.category) {
      providerMap.get(pid).category = srv.category;
    }
  }

  const details = [];
  let totalCreated = 0;

  for (const entry of providerMap.values()) {
    const res = await ensureMinimumStaffForProvider(entry.providerUserId, entry.category, {
      minCount,
      allowOutsideDemo,
    });
    totalCreated += res.created.length;
    details.push({
      businessName: entry.businessName,
      providerEmail: entry.providerEmail,
      category: entry.category?.name || 'General',
      categorySlug: entry.category?.slug || 'general',
      before: res.existingCount,
      added: res.created.length,
      after: res.existingCount + res.created.length,
    });
  }

  return {
    providersProcessed: providerMap.size,
    totalCreated,
    details,
  };
};
