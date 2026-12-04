import dotenv from 'dotenv';
dotenv.config();

import { connectDB, closeDB } from './config/db.js';
import { User } from './models/User.js';
import { ProviderProfile } from './models/ProviderProfile.js';
import { Category } from './models/Category.js';
import { Service } from './models/Service.js';
import { Availability } from './models/Availability.js';
import { Booking } from './models/Booking.js';
import { Review } from './models/Review.js';
import { Payment } from './models/Payment.js';
import { Notification } from './models/Notification.js';
import { SERVICE_IMAGE_MAP, CATEGORY_BANNER_MAP } from '../seed/serviceImages.js';
import { topUpAllProvidersStaff } from './services/staffTopupService.js';
import { STAFF_MIN } from './config/constants.js';

const seedDatabase = async () => {
  try {
    console.log('🌱 Starting Idempotent Database Seeding for 10 Categories with Full Image Galleries...');
    await connectDB();

    // Clear existing collections
    await Promise.all([
      User.deleteMany({}),
      ProviderProfile.deleteMany({}),
      Category.deleteMany({}),
      Service.deleteMany({}),
      Availability.deleteMany({}),
      Booking.deleteMany({}),
      Review.deleteMany({}),
      Payment.deleteMany({}),
      Notification.deleteMany({}),
    ]);
    console.log('🧹 Existing collections cleared.');

    // 1. System Admin
    await User.create({
      name: 'System Admin',
      email: 'admin@smartservice.com',
      password: 'password123',
      role: 'admin',
      phone: '+91 98765-43210',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200',
    });

    // 2. Verified Providers (1 for each category with predictable email provider.<slug>@smartservice.com)
    const providerUsersData = [
      { name: 'John Salon Specialist', email: 'provider.salon-wellness@smartservice.com', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=200' },
      { name: 'Rajesh Master Plumber', email: 'provider.plumbing-repairs@smartservice.com', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&q=80&w=200' },
      { name: 'Priya Cleaners & Hygiene', email: 'provider.home-cleaning@smartservice.com', avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&q=80&w=200' },
      { name: 'Amit Electricals & AC', email: 'provider.electrical-wiring@smartservice.com', avatar: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&q=80&w=200' },
      { name: 'Prof. Sharma STEM Academy', email: 'provider.tutoring-coaching@smartservice.com', avatar: 'https://images.unsplash.com/photo-1537368910025-700350fe46c7?auto=format&fit=crop&q=80&w=200' },
      { name: 'Suresh Appliance Clinic', email: 'provider.appliance-repair@smartservice.com', avatar: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&q=80&w=200' },
      { name: 'Vikram Speed Auto Care', email: 'provider.automotive-carcare@smartservice.com', avatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&q=80&w=200' },
      { name: 'Ananya Green Thumb Gardens', email: 'provider.gardening-landscaping@smartservice.com', avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&q=80&w=200' },
      { name: 'Michael Lens & Beats', email: 'provider.event-services@smartservice.com', avatar: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&q=80&w=200' },
      { name: 'Emily Paws & Spa Grooming', email: 'provider.pet-care@smartservice.com', avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=200' },
    ];

    const providers = [];
    for (let i = 0; i < providerUsersData.length; i++) {
      const pData = providerUsersData[i];
      const pUser = await User.create({
        name: pData.name,
        email: pData.email,
        password: 'password123',
        role: 'provider',
        phone: `+91 98765-000${i + 1}`,
        avatar: pData.avatar,
      });
      providers.push(pUser);
    }

    // 2b. Seed Staff Members linked to Providers
    const staffDefs = [
      { name: 'Rohan Salon Stylist', email: 'staff.salon@smartservice.com', providerIdx: 0, specialty: 'Senior Hair & Spa Specialist' },
      { name: 'Mahesh Pipe Technician', email: 'staff.plumbing@smartservice.com', providerIdx: 1, specialty: 'Master Plumber' },
      { name: 'Arjun Auto Detailer', email: 'staff@smartservice.com', providerIdx: 6, specialty: 'Car Wash & Detailing Lead' },
      { name: 'Kiran Car Care Tech', email: 'staff.carcare2@smartservice.com', providerIdx: 6, specialty: 'Ceramic & Interior Specialist' },
    ];
    for (let i = 0; i < staffDefs.length; i++) {
      const sDef = staffDefs[i];
      await User.create({
        name: sDef.name,
        email: sDef.email,
        password: 'password123',
        role: 'staff',
        employerProvider: providers[sDef.providerIdx]._id,
        staffSpecialty: sDef.specialty,
        phone: `+91 98765-222${i + 1}`,
        isAvailableForJobs: true,
      });
    }

    // 3. Customers (including Ayush Sharma and default customer)
    const customersData = [
      { name: 'Rajesh Kumar', email: 'customer@smartservice.com', avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=200' },
      { name: 'Ayush Sharma', email: 'ayush@smartservice.com', avatar: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?auto=format&fit=crop&q=80&w=200' },
      { name: 'Sarah Jenkins', email: 'sarah.customer@smartservice.com', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=200' },
    ];

    const customers = [];
    for (let i = 0; i < customersData.length; i++) {
      const cData = customersData[i];
      const cUser = await User.create({
        name: cData.name,
        email: cData.email,
        password: 'password123',
        role: 'customer',
        phone: `+91 98765-111${i + 1}`,
        avatar: cData.avatar,
      });
      customers.push(cUser);
    }

    // 4. Create 10 Categories with Cover Images & Banners
    const categoriesData = [
      {
        name: 'Salon & Wellness',
        slug: 'salon-wellness',
        description: 'Hair styling, head massages, facial skincare, and luxury spa treatments.',
        icon: 'Scissors',
        ...CATEGORY_BANNER_MAP['salon-wellness'],
        order: 1,
      },
      {
        name: 'Plumbing & Repairs',
        slug: 'plumbing-repairs',
        description: 'Drain cleaning, pipe leak fixes, bathroom fittings, and geyser/water heater servicing.',
        icon: 'Wrench',
        ...CATEGORY_BANNER_MAP['plumbing-repairs'],
        order: 2,
      },
      {
        name: 'Home Cleaning & Sanitization',
        slug: 'home-cleaning',
        description: 'Deep house cleaning, sofa steam extraction, kitchen degreasing, and pest control.',
        icon: 'Sparkles',
        ...CATEGORY_BANNER_MAP['home-cleaning'],
        order: 3,
      },
      {
        name: 'Electrical & Wiring',
        slug: 'electrical-wiring',
        description: 'AC servicing & gas refill, circuit breaker repairs, chandelier setup, and EV charging.',
        icon: 'Zap',
        ...CATEGORY_BANNER_MAP['electrical-wiring'],
        order: 4,
      },
      {
        name: 'Academic & Skill Tutoring',
        slug: 'tutoring-coaching',
        description: 'STEM tutoring, language coaching, personal workout training, and music lessons.',
        icon: 'GraduationCap',
        ...CATEGORY_BANNER_MAP['tutoring-coaching'],
        order: 5,
      },
      {
        name: 'Appliance Repair & Servicing',
        slug: 'appliance-repair',
        description: 'Refrigerator repair, washing machine service, microwave fix, and TV wall mounting.',
        icon: 'Tv',
        ...CATEGORY_BANNER_MAP['appliance-repair'],
        order: 6,
      },
      {
        name: 'Automotive & Car Detailing',
        slug: 'automotive-carcare',
        description: 'Doorstep mobile car detailing, synthetic oil change, and windshield chip repair.',
        icon: 'Car',
        ...CATEGORY_BANNER_MAP['automotive-carcare'],
        order: 7,
      },
      {
        name: 'Gardening & Landscaping',
        slug: 'gardening-landscaping',
        description: 'Lawn mowing, flower bed design, tree trimming, and terrace garden maintenance.',
        icon: 'Trees',
        ...CATEGORY_BANNER_MAP['gardening-landscaping'],
        order: 8,
      },
      {
        name: 'Event Services & Photography',
        slug: 'event-services',
        description: 'Event photography, DJ sound system setup, birthday decoration, and catering.',
        icon: 'Camera',
        ...CATEGORY_BANNER_MAP['event-services'],
        order: 9,
      },
      {
        name: 'Pet Care & Dog Grooming',
        slug: 'pet-care',
        description: 'Mobile dog grooming spa, daily dog walking, and in-home pet sitting.',
        icon: 'Heart',
        ...CATEGORY_BANNER_MAP['pet-care'],
        order: 10,
      },
    ];

    const categories = await Category.insertMany(categoriesData);

    // 5. Provider Profiles
    const providerProfilesData = [
      { user: providers[0]._id, businessName: 'Luxe Salon & Spa Sanctuary', category: categories[0]._id, city: 'Mumbai', ratingAverage: 4.9, ratingCount: 45 },
      { user: providers[1]._id, businessName: 'Rajesh Master Plumbing Works', category: categories[1]._id, city: 'Delhi', ratingAverage: 4.8, ratingCount: 38 },
      { user: providers[2]._id, businessName: 'Priya Cleaners & Pest Control', category: categories[2]._id, city: 'Bengaluru', ratingAverage: 4.9, ratingCount: 52 },
      { user: providers[3]._id, businessName: 'Amit Electricals & AC Solutions', category: categories[3]._id, city: 'Mumbai', ratingAverage: 4.9, ratingCount: 41 },
      { user: providers[4]._id, businessName: 'Sharma STEM & Skill Academy', category: categories[4]._id, city: 'Delhi', ratingAverage: 4.95, ratingCount: 60 },
      { user: providers[5]._id, businessName: 'Suresh Appliance Repair Hub', category: categories[5]._id, city: 'Bengaluru', ratingAverage: 4.85, ratingCount: 33 },
      { user: providers[6]._id, businessName: 'Vikram Speed Car Detailing', category: categories[6]._id, city: 'Mumbai', ratingAverage: 4.9, ratingCount: 48 },
      { user: providers[7]._id, businessName: 'Ananya Green Thumb Landscaping', category: categories[7]._id, city: 'Delhi', ratingAverage: 4.8, ratingCount: 29 },
      { user: providers[8]._id, businessName: 'Vivid Lens Photography & Events', category: categories[8]._id, city: 'Mumbai', ratingAverage: 5.0, ratingCount: 37 },
      { user: providers[9]._id, businessName: 'Happy Paws Mobile Pet Spa', category: categories[9]._id, city: 'Bengaluru', ratingAverage: 4.9, ratingCount: 42 },
    ];

    for (const prof of providerProfilesData) {
      await ProviderProfile.create({
        ...prof,
        address: 'Service Centre, Main Road',
        isApproved: true,
        status: 'approved',
      });
    }

    // 6. Availability Records
    await topUpAllProvidersStaff({ minCount: STAFF_MIN, allowOutsideDemo: true });
    const defaultSchedule = [0, 1, 2, 3, 4, 5, 6].map((day) => ({
      dayOfWeek: day,
      isAvailable: day !== 0,
      startTime: '08:00',
      endTime: '19:00',
      slotDuration: 60,
    }));

    for (const pUser of providers) {
      await Availability.create({
        provider: pUser._id,
        weeklySchedule: defaultSchedule,
        bufferTime: 15,
      });
    }

    // Helper: generate gallery & beforeAfter objects
    const makeGallery = (title, urls) => urls.map((u, i) => ({ url: u, caption: `${title} - Visual Showcase ${i + 1}` }));
    const makeBeforeAfter = (title, urls) => ({ beforeUrl: urls[1] || urls[0], afterUrl: urls[0], description: `Transformation achieved with our ${title} service.` });

    // 7. Create 3 to 5 Services PER CATEGORY (Total 36 services) with 4-6 relevant images each!
    const servicesData = [
      // CATEGORY 1: SALON & WELLNESS
      {
        provider: providers[0]._id,
        category: categories[0]._id,
        title: 'Premium Haircut & Deep Hair Spa',
        slug: 'premium-haircut-deep-hair-spa',
        description: 'Complete restyle haircut, shampoo wash, head massage, hair spa mask treatment, and blow-dry styling.',
        price: 799,
        duration: 60,
        city: 'Mumbai',
        images: [
          'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1562322140-8baeececf3df?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1516975080664-ed2fc6a32937?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['haircut', 'spa', 'beauty', 'mumbai'],
      },
      {
        provider: providers[0]._id,
        category: categories[0]._id,
        title: 'Ayurvedic Stress Relief Body Massage',
        slug: 'ayurvedic-stress-relief-body-massage',
        description: '60-minute warm herbal oil massage (Abhyanga) followed by steam towel therapy.',
        price: 1499,
        duration: 60,
        city: 'Delhi',
        images: [
          'https://images.unsplash.com/photo-1544161515-4ab6ce6db874?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1519823551278-64ac92734fb1?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['ayurveda', 'massage', 'wellness', 'delhi'],
      },
      {
        provider: providers[0]._id,
        category: categories[0]._id,
        title: 'Glowing Facial & Skin Hydration Spa',
        slug: 'glowing-facial-skin-hydration',
        description: 'Deep pore exfoliation, herbal steam, vitamin C serum infusion, and gold glow facemask.',
        price: 1199,
        duration: 75,
        city: 'Bengaluru',
        images: [
          'https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1512290900673-70020139b4b0?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['facial', 'skincare', 'glow', 'bengaluru'],
      },

      // CATEGORY 2: PLUMBING & REPAIRS
      {
        provider: providers[1]._id,
        category: categories[1]._id,
        title: 'Bathroom Leakage Repair & Tap Fitting',
        slug: 'bathroom-leakage-repair-tap-fitting',
        description: 'Fixing leaking faucets, shower valves, sink drain clogging, and flush tank repair.',
        price: 499,
        duration: 45,
        city: 'Mumbai',
        images: [
          'https://images.unsplash.com/photo-1585704032915-c3400ca199e7?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1507652313519-d4e9174996dd?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['plumbing', 'tap', 'leak', 'mumbai'],
      },
      {
        provider: providers[1]._id,
        category: categories[1]._id,
        title: 'Geyser & Water Heater Servicing',
        slug: 'geyser-water-heater-servicing',
        description: 'Geyser descaling, heating element check, thermostat replacement, and inlet pipe leakage repair.',
        price: 699,
        duration: 60,
        city: 'Bengaluru',
        images: [
          'https://images.unsplash.com/photo-1507652313519-d4e9174996dd?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1585704032915-c3400ca199e7?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['geyser', 'waterheater', 'plumbing', 'bengaluru'],
      },
      {
        provider: providers[1]._id,
        category: categories[1]._id,
        title: 'Emergency Main Drain Hydro-Jet Clearing',
        slug: 'emergency-main-drain-hydro-jet-clearing',
        description: 'High pressure hydro-jetting to clear severe grease, sludge, and tree root blockages in main drains.',
        price: 899,
        duration: 60,
        city: 'Delhi',
        images: [
          'https://images.unsplash.com/photo-1585704032915-c3400ca199e7?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1507652313519-d4e9174996dd?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['drain', 'unclog', 'hydrojet', 'delhi'],
      },

      // CATEGORY 3: HOME CLEANING & SANITIZATION
      {
        provider: providers[2]._id,
        category: categories[2]._id,
        title: 'Full Home Deep Sanitization & Cleaning',
        slug: 'full-home-deep-sanitization-cleaning',
        description: 'Multi-room deep cleaning including kitchen tile degreasing, bathroom scrubbing, and floor mopping.',
        price: 2499,
        duration: 150,
        city: 'Delhi',
        images: [
          'https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1527515637462-cff94eecc1ac?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['deepcleaning', 'homeclean', 'delhi'],
      },
      {
        provider: providers[2]._id,
        category: categories[2]._id,
        title: '3-Seater Sofa Steam Shampoo Cleaning',
        slug: 'sofa-steam-shampoo-cleaning',
        description: 'Shampoo injection and steam vacuum extraction for fabric/leather sofas, removing stains & dust mites.',
        price: 899,
        duration: 60,
        city: 'Mumbai',
        images: [
          'https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1527515637462-cff94eecc1ac?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['sofa', 'shampoo', 'cleaning', 'mumbai'],
      },
      {
        provider: providers[2]._id,
        category: categories[2]._id,
        title: 'Kitchen Chimney & Stove Deep Degreasing',
        slug: 'kitchen-chimney-stove-deep-degreasing',
        description: 'Complete dismantling and caustic gel degreasing for auto-clean kitchen chimneys and gas hobs.',
        price: 799,
        duration: 75,
        city: 'Bengaluru',
        images: [
          'https://images.unsplash.com/photo-1527515637462-cff94eecc1ac?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['kitchen', 'chimney', 'degrease', 'bengaluru'],
      },

      // CATEGORY 4: ELECTRICAL & WIRING
      {
        provider: providers[3]._id,
        category: categories[3]._id,
        title: 'Split & Window AC Servicing & Gas Refill',
        slug: 'ac-servicing-gas-refill',
        description: 'High-pressure jet foam wash for AC indoor/outdoor units, filter cleaning, and gas top-up check.',
        price: 599,
        duration: 60,
        city: 'Mumbai',
        images: [
          'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1593941707882-a5bba14938c7?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1544725176-7c40e5a71c5e?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['acservice', 'cooling', 'electrical', 'mumbai'],
      },
      {
        provider: providers[3]._id,
        category: categories[3]._id,
        title: 'Complete Electrical Wiring & Switchboard Repair',
        slug: 'electrical-wiring-switchboard-repair',
        description: 'MCB tripmeter audit, main switchboard wiring fix, tube light/fan fitting, and short circuit repair.',
        price: 399,
        duration: 45,
        city: 'Bengaluru',
        images: [
          'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1593941707882-a5bba14938c7?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1544725176-7c40e5a71c5e?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['electrical', 'wiring', 'mcb', 'bengaluru'],
      },
      {
        provider: providers[3]._id,
        category: categories[3]._id,
        title: 'EV Charging Station Wallbox Installation',
        slug: 'ev-charging-station-wallbox-installation',
        description: 'Dedicated 240V heavy-duty wiring, miniature circuit breaker protection, and EV charger testing.',
        price: 1999,
        duration: 90,
        city: 'Delhi',
        images: [
          'https://images.unsplash.com/photo-1593941707882-a5bba14938c7?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1544725176-7c40e5a71c5e?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['evcharger', 'tesla', 'electrical', 'delhi'],
      },

      // CATEGORY 5: ACADEMIC & SKILL TUTORING
      {
        provider: providers[4]._id,
        category: categories[4]._id,
        title: 'Class 9-12 Mathematics & Physics Coaching',
        slug: 'class-9-12-maths-physics-coaching',
        description: '1-on-1 personalized academic coaching for CBSE/ICSE board exams and competitive entrance prep.',
        price: 699,
        duration: 60,
        city: 'Delhi',
        images: [
          'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1524178232363-1fb2b075b655?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['tutoring', 'maths', 'cbse', 'delhi'],
      },
      {
        provider: providers[4]._id,
        category: categories[4]._id,
        title: 'Home Personal Fitness & Yoga Trainer',
        slug: 'home-personal-fitness-yoga-trainer',
        description: 'Personalized door-step fitness training, weight loss routines, and traditional yoga sessions.',
        price: 999,
        duration: 60,
        city: 'Mumbai',
        images: [
          'https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1524178232363-1fb2b075b655?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['yoga', 'fitness', 'trainer', 'mumbai'],
      },
      {
        provider: providers[4]._id,
        category: categories[4]._id,
        title: 'Acoustic & Electric Guitar Masterclass',
        slug: 'acoustic-electric-guitar-masterclass',
        description: 'Beginner to advanced chord structures, fingerpicking techniques, and music theory lessons.',
        price: 750,
        duration: 60,
        city: 'Bengaluru',
        images: [
          'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1524178232363-1fb2b075b655?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['music', 'guitar', 'tutoring', 'bengaluru'],
      },

      // CATEGORY 6: APPLIANCE REPAIR & SERVICING
      {
        provider: providers[5]._id,
        category: categories[5]._id,
        title: 'Single/Double Door Refrigerator Repair',
        slug: 'refrigerator-repair-servicing',
        description: 'Diagnosis for cooling issues, gas leakage, thermostat malfunction, and compressor repair.',
        price: 499,
        duration: 60,
        city: 'Bengaluru',
        images: [
          'https://images.unsplash.com/photo-1584269600464-37b1b58a9fe7?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1626806787461-102c1bfaaea1?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1593784991095-a205069470b6?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1585338107529-13afc5f02586?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['refrigerator', 'fridge', 'appliance', 'bengaluru'],
      },
      {
        provider: providers[5]._id,
        category: categories[5]._id,
        title: 'Automatic Washing Machine Servicing',
        slug: 'automatic-washing-machine-servicing',
        description: 'Fixing drum vibration, water drainage failure, motor belt replacement, and control panel glitch.',
        price: 599,
        duration: 60,
        city: 'Mumbai',
        images: [
          'https://images.unsplash.com/photo-1626806787461-102c1bfaaea1?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1584269600464-37b1b58a9fe7?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1593784991095-a205069470b6?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1585338107529-13afc5f02586?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['washingmachine', 'appliance', 'mumbai'],
      },
      {
        provider: providers[5]._id,
        category: categories[5]._id,
        title: 'Smart TV Wall Mount Installation',
        slug: 'smart-tv-wall-mount-installation',
        description: 'Professional wall mounting for LED/OLED TVs up to 75 inches with wire concealment.',
        price: 399,
        duration: 45,
        city: 'Delhi',
        images: [
          'https://images.unsplash.com/photo-1593784991095-a205069470b6?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1584269600464-37b1b58a9fe7?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1626806787461-102c1bfaaea1?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1585338107529-13afc5f02586?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['tv', 'wallmount', 'installation', 'delhi'],
      },

      // CATEGORY 7: AUTOMOTIVE & CAR DETAILING
      {
        provider: providers[6]._id,
        category: categories[6]._id,
        title: 'Doorstep Foam Car Wash & Interior Vacuum',
        slug: 'doorstep-foam-car-wash-vacuum',
        description: 'High-pressure foam exterior wash, tire dressing, dashboard polish, and interior vacuuming.',
        price: 499,
        duration: 45,
        city: 'Mumbai',
        images: [
          'https://images.unsplash.com/photo-1520340356584-f9917d1eea6f?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1607860108855-64acf2078ed9?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1542282088-72c9c27ed0cd?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1507136566006-cfc505b114fc?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['carwash', 'detailing', 'mumbai'],
      },
      {
        provider: providers[6]._id,
        category: categories[6]._id,
        title: 'Ceramic Coating & Paint Protection Film',
        slug: 'ceramic-coating-paint-protection-film',
        description: '9H nano ceramic polish layer giving ultra hydrophobic gloss and scratch resistance.',
        price: 4999,
        duration: 180,
        city: 'Delhi',
        images: [
          'https://images.unsplash.com/photo-1607860108855-64acf2078ed9?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1520340356584-f9917d1eea6f?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1542282088-72c9c27ed0cd?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1507136566006-cfc505b114fc?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['ceramic', 'carcare', 'delhi'],
      },
      {
        provider: providers[6]._id,
        category: categories[6]._id,
        title: 'Doorstep Synthetic Engine Oil Change',
        slug: 'doorstep-synthetic-engine-oil-change',
        description: 'Complete oil drain, synthetic engine oil replacement, oil filter change, and 20-point safety check.',
        price: 1499,
        duration: 60,
        city: 'Bengaluru',
        images: [
          'https://images.unsplash.com/photo-1542282088-72c9c27ed0cd?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1520340356584-f9917d1eea6f?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1607860108855-64acf2078ed9?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1507136566006-cfc505b114fc?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['oilchange', 'autocare', 'bengaluru'],
      },

      // CATEGORY 8: GARDENING & LANDSCAPING
      {
        provider: providers[7]._id,
        category: categories[7]._id,
        title: 'Balcony & Terrace Garden Setup & Pruning',
        slug: 'balcony-terrace-garden-setup-pruning',
        description: 'Plant pruning, organic soil fertilizing, flower pot arrangement, and pest spray for potted plants.',
        price: 799,
        duration: 90,
        city: 'Delhi',
        images: [
          'https://images.unsplash.com/photo-1558904541-efa843a96f01?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1592417817098-8f3d6eb23659?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1585320806297-9794b3e4eeae?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['garden', 'balcony', 'plants', 'delhi'],
      },
      {
        provider: providers[7]._id,
        category: categories[7]._id,
        title: 'Lawn Mowing & Turf Grass Care',
        slug: 'lawn-mowing-turf-grass-care',
        description: 'Precision lawn mowing, grass trimming, weed treatment, and sprinkler head adjustment.',
        price: 999,
        duration: 90,
        city: 'Mumbai',
        images: [
          'https://images.unsplash.com/photo-1592417817098-8f3d6eb23659?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1558904541-efa843a96f01?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1585320806297-9794b3e4eeae?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['lawnmowing', 'gardening', 'mumbai'],
      },
      {
        provider: providers[7]._id,
        category: categories[7]._id,
        title: 'Automatic Drip Irrigation System Installation',
        slug: 'automatic-drip-irrigation-system-installation',
        description: 'Smart timer-controlled drip irrigation lines for balcony pots and garden flower beds.',
        price: 1899,
        duration: 120,
        city: 'Bengaluru',
        images: [
          'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1558904541-efa843a96f01?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1592417817098-8f3d6eb23659?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1585320806297-9794b3e4eeae?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['irrigation', 'plants', 'bengaluru'],
      },

      // CATEGORY 9: EVENT SERVICES & PHOTOGRAPHY
      {
        provider: providers[8]._id,
        category: categories[8]._id,
        title: 'Birthday Party Photography & Video Coverage',
        slug: 'birthday-party-photography-video',
        description: '2 hours photo & HD video coverage with edited digital album link for family events.',
        price: 2999,
        duration: 120,
        city: 'Mumbai',
        images: [
          'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1464366400600-7168b8af9bc3?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1519671482749-fd09be7ccebf?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['photography', 'events', 'mumbai'],
      },
      {
        provider: providers[8]._id,
        category: categories[8]._id,
        title: 'DJ Sound System & Lighting Stage Setup',
        slug: 'dj-sound-system-lighting-stage-setup',
        description: '2000W JBL speakers, wireless microphones, LED strobe lights, and professional DJ operator.',
        price: 4999,
        duration: 240,
        city: 'Delhi',
        images: [
          'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1464366400600-7168b8af9bc3?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1519671482749-fd09be7ccebf?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['dj', 'music', 'events', 'delhi'],
      },
      {
        provider: providers[8]._id,
        category: categories[8]._id,
        title: 'Balloon & Floral Event Arch Decoration',
        slug: 'balloon-floral-event-arch-decoration',
        description: 'Custom theme balloon arch, backdrop curtain with LED fairy lights, and welcome board setup.',
        price: 1999,
        duration: 120,
        city: 'Bengaluru',
        images: [
          'https://images.unsplash.com/photo-1519671482749-fd09be7ccebf?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1464366400600-7168b8af9bc3?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['decoration', 'balloons', 'bengaluru'],
      },

      // CATEGORY 10: PET CARE & DOG GROOMING
      {
        provider: providers[9]._id,
        category: categories[9]._id,
        title: 'Doorstep Mobile Dog Bath & Grooming Spa',
        slug: 'doorstep-mobile-dog-bath-grooming',
        description: 'Anti-tick shampoo bath, blow drying, nail clipping, ear cleaning, and coat brushing.',
        price: 999,
        duration: 60,
        city: 'Bengaluru',
        images: [
          'https://images.unsplash.com/photo-1516734212186-a967f81ad0d7?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1537151608828-ea2b11777ee8?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['doggrooming', 'pets', 'bengaluru'],
      },
      {
        provider: providers[9]._id,
        category: categories[9]._id,
        title: 'Daily Dog Walking & Fitness Session',
        slug: 'daily-dog-walking-fitness-session',
        description: '45-minute energetic outdoor walk, GPS route tracking, hydration stop, and paw wipe down.',
        price: 350,
        duration: 45,
        city: 'Mumbai',
        images: [
          'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1516734212186-a967f81ad0d7?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1537151608828-ea2b11777ee8?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['dogwalking', 'pets', 'mumbai'],
      },
      {
        provider: providers[9]._id,
        category: categories[9]._id,
        title: 'In-Home Pet Sitting & Feeding Care',
        slug: 'in-home-pet-sitting-feeding-care',
        description: 'Caring for your cats/dogs while you travel, including feeding, litter tray cleanup, and play time.',
        price: 600,
        duration: 60,
        city: 'Delhi',
        images: [
          'https://images.unsplash.com/photo-1537151608828-ea2b11777ee8?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1516734212186-a967f81ad0d7?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?auto=format&fit=crop&q=80&w=800',
          'https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?auto=format&fit=crop&q=80&w=800',
        ],
        tags: ['petsitting', 'pets', 'delhi'],
      },
    ];

    const services = [];
    for (const item of servicesData) {
      const mappedImages = SERVICE_IMAGE_MAP[item.slug] || item.images;
      const gallery = makeGallery(item.title, mappedImages);
      const beforeAfter = makeBeforeAfter(item.title, mappedImages);

      const srv = await Service.create({
        ...item,
        images: mappedImages,
        currency: 'INR',
        currencySymbol: '₹',
        gallery,
        beforeAfter,
        locationType: item.locationType || 'at_home',
      });
      services.push(srv);
    }

    // 8. Sample Initial Booking across Categories
    const today = new Date().toISOString().split('T')[0];
    const booking1 = await Booking.create({
      bookingNumber: 'BK-890123-101',
      customer: customers[0]._id,
      provider: providers[0]._id,
      service: services[0]._id,
      categoryId: categories[0]._id,
      categoryName: categories[0].name,
      date: today,
      startTime: '10:00',
      endTime: '11:00',
      status: 'completed',
      totalPrice: 799,
      customerNotes: 'Looking forward to restyling!',
      paymentStatus: 'paid',
    });

    await Booking.create({
      bookingNumber: 'BK-552109-202',
      customer: customers[0]._id,
      provider: providers[1]._id,
      service: services[3]._id,
      categoryId: categories[1]._id,
      categoryName: categories[1].name,
      date: today,
      startTime: '14:00',
      endTime: '15:00',
      status: 'confirmed',
      totalPrice: 499,
      customerNotes: 'Sink drain tap is leaking heavily.',
      paymentStatus: 'paid',
    });

    // Seeded Booking #BK-149688-452 for Ayush Sharma (Car Wash)
    const ayushCustomer = customers.find((c) => c.email === 'ayush@smartservice.com') || customers[1];
    const carWashProvider = providers[6]; // Vikram Speed Auto Care
    const carWashService = services.find((s) => s.slug === 'doorstep-foam-car-wash-vacuum') || services[18];

    await Booking.create({
      bookingNumber: 'BK-149688-452',
      customer: ayushCustomer._id,
      provider: carWashProvider._id,
      service: carWashService._id,
      categoryId: categories[6]._id,
      categoryName: categories[6].name,
      date: today,
      startTime: '11:00',
      endTime: '12:00',
      status: 'pending',
      totalPrice: 499,
      customerNotes: 'Please call before arrival for gate pass.',
      paymentStatus: 'pending',
    });

    // 9. Sample Reviews
    await Review.create({
      booking: booking1._id,
      service: services[0]._id,
      customer: customers[0]._id,
      provider: providers[0]._id,
      rating: 5,
      comment: 'Superb salon service! Very professional stylist.',
    });

    console.log('\n✅ SEEDING COMPLETE WITH ALL 10 CATEGORIES FULLY POPULATED!');
    console.log('----------------------------------------------------');
    console.log(`Total Categories: ${categories.length}`);
    console.log(`Total Services:   ${services.length}`);
    console.log(`Total Providers:  ${providers.length}`);
    console.log('----------------------------------------------------\n');

    console.log('📋 DEMO ACCOUNTS SUMMARY TABLE:');
    console.table([
      { Role: 'Admin', Name: 'System Admin', Email: 'admin@smartservice.com', Password: 'password123', Category: 'System Administrator' },
      { Role: 'Customer', Name: 'Rajesh Kumar', Email: 'customer@smartservice.com', Password: 'password123', Category: 'Default Customer' },
      { Role: 'Customer', Name: 'Ayush Sharma', Email: 'ayush@smartservice.com', Password: 'password123', Category: 'Customer (Car Wash Booking #BK-149688-452)' },
      { Role: 'Provider', Name: 'John Salon Specialist', Email: 'provider.salon-wellness@smartservice.com', Password: 'password123', Category: 'Salon & Wellness' },
      { Role: 'Provider', Name: 'Rajesh Master Plumber', Email: 'provider.plumbing-repairs@smartservice.com', Password: 'password123', Category: 'Plumbing & Repairs' },
      { Role: 'Provider', Name: 'Priya Cleaners & Hygiene', Email: 'provider.home-cleaning@smartservice.com', Password: 'password123', Category: 'Home Cleaning & Sanitization' },
      { Role: 'Provider', Name: 'Amit Electricals & AC', Email: 'provider.electrical-wiring@smartservice.com', Password: 'password123', Category: 'Electrical & Wiring' },
      { Role: 'Provider', Name: 'Prof. Sharma STEM Academy', Email: 'provider.tutoring-coaching@smartservice.com', Password: 'password123', Category: 'Academic & Skill Tutoring' },
      { Role: 'Provider', Name: 'Suresh Appliance Clinic', Email: 'provider.appliance-repair@smartservice.com', Password: 'password123', Category: 'Appliance Repair & Servicing' },
      { Role: 'Provider', Name: 'Vikram Speed Auto Care', Email: 'provider.automotive-carcare@smartservice.com', Password: 'password123', Category: 'Automotive & Car Detailing' },
      { Role: 'Provider', Name: 'Ananya Green Thumb Gardens', Email: 'provider.gardening-landscaping@smartservice.com', Password: 'password123', Category: 'Gardening & Landscaping' },
      { Role: 'Provider', Name: 'Michael Lens & Beats', Email: 'provider.event-services@smartservice.com', Password: 'password123', Category: 'Event Services & Photography' },
      { Role: 'Provider', Name: 'Emily Paws & Spa Grooming', Email: 'provider.pet-care@smartservice.com', Password: 'password123', Category: 'Pet Care & Dog Grooming' },
    ]);

    await closeDB();
    process.exit(0);
  } catch (error) {
    console.error('❌ Seeding Error:', error);
    process.exit(1);
  }
};

seedDatabase();
