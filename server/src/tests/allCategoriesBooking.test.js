import request from 'supertest';
import app from '../app.js';
import { User } from '../models/User.js';
import { Category } from '../models/Category.js';
import { Service } from '../models/Service.js';
import { Booking } from '../models/Booking.js';
import { connectTestDB, disconnectTestDB } from './testDbHelper.js';

let customerToken;
let adminToken;
let providerTokens = {}; // providerIndex -> token
let categoryDocs = [];
let serviceDocs = [];
let otherProviderToken;

beforeAll(async () => {
  await connectTestDB('smart_service_jest_allcats');
  await Promise.all([User.deleteMany({}), Category.deleteMany({}), Service.deleteMany({}), Booking.deleteMany({})]);

  // 1. Create Admin
  await request(app).post('/api/v1/auth/register').send({
    name: 'Test Admin',
    email: 'admin.test@smartservice.com',
    password: 'password123!',
  });
  await User.updateOne({ email: 'admin.test@smartservice.com' }, { role: 'admin' });
  const adminUser = await User.findOne({ email: 'admin.test@smartservice.com' });
  adminToken = adminUser.generateAccessToken();

  // 2. Create Customer
  const customerReg = await request(app).post('/api/v1/auth/register').send({
    name: 'Test Customer',
    email: 'customer.test@smartservice.com',
    password: 'password123!',
    role: 'customer',
  });
  customerToken = customerReg.body.data.accessToken;

  // 3. Create Other Provider (Unrelated provider)
  const otherProviderUser = await User.create({
    name: 'Unrelated Provider',
    email: 'otherprovider@smartservice.com',
    password: 'password123!',
    role: 'provider',
  });
  otherProviderToken = otherProviderUser.generateAccessToken();

  // 4. Create 10 Categories & Dedicated Providers & Services
  const categoryNames = [
    'Salon & Wellness',
    'Plumbing & Repairs',
    'Home Cleaning & Sanitization',
    'Electrical & Wiring',
    'Academic & Skill Tutoring',
    'Appliance Repair & Servicing',
    'Automotive & Car Detailing',
    'Gardening & Landscaping',
    'Event Services & Photography',
    'Pet Care & Dog Grooming',
  ];

  for (let i = 0; i < 10; i++) {
    const name = categoryNames[i];
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

    const cat = await Category.create({
      name,
      slug,
      description: `Description for ${name}`,
      icon: 'Wrench',
    });
    categoryDocs.push(cat);

    // Create dedicated provider for this category
    const pUser = await User.create({
      name: `Provider ${name}`,
      email: `provider.${slug}@smartservice.com`,
      password: 'password123!',
      role: 'provider',
    });
    const pToken = pUser.generateAccessToken();
    providerTokens[i] = pToken;

    // Create a Service for this category
    const srv = await Service.create({
      provider: pUser._id,
      title: `${name} Service Offering`,
      slug: `${slug}-service`,
      description: `Full featured service for ${name}`,
      category: cat._id,
      price: 500 + i * 100,
      duration: 60,
      city: 'Mumbai',
      images: ['https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&q=80&w=800'],
    });
    serviceDocs.push(srv);
  }
});

afterAll(async () => {
  await Promise.all([User.deleteMany({}), Category.deleteMany({}), Service.deleteMany({}), Booking.deleteMany({})]);
  await disconnectTestDB();
});

describe('End-to-End Booking Flow Across All 10 Categories', () => {
  it('should successfully book, retrieve by provider, retrieve by admin, retrieve by customer, and isolate from unassigned providers for ALL 10 categories', async () => {
    for (let i = 0; i < 10; i++) {
      const targetService = serviceDocs[i];
      const targetCat = categoryDocs[i];
      const providerToken = providerTokens[i];

      // 1. Customer Books Service in Category i
      const bookRes = await request(app)
        .post('/api/v1/bookings')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          serviceId: targetService._id,
          date: `2026-12-1${i}`,
          startTime: '10:00',
          customerNotes: `Booking for category ${targetCat.name}`,
        });

      expect(bookRes.statusCode).toEqual(201);
      expect(bookRes.body.success).toBe(true);
      const createdBookingId = bookRes.body.data._id;
      expect(createdBookingId).toBeDefined();

      // 2. Dedicated Provider GET returns the booking
      const pGetRes = await request(app)
        .get('/api/v1/bookings/provider')
        .set('Authorization', `Bearer ${providerToken}`);

      expect(pGetRes.statusCode).toEqual(200);
      expect(pGetRes.body.success).toBe(true);
      const foundInProvider = pGetRes.body.data.find((b) => b._id === createdBookingId);
      expect(foundInProvider).toBeDefined();

      // 3. Admin GET returns the booking and proper category summary
      const adminGetRes = await request(app)
        .get('/api/v1/bookings/all')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(adminGetRes.statusCode).toEqual(200);
      expect(adminGetRes.body.success).toBe(true);
      const foundInAdmin = adminGetRes.body.data.bookings.find((b) => b._id === createdBookingId);
      expect(foundInAdmin).toBeDefined();

      // 4. Customer GET returns the booking
      const cGetRes = await request(app)
        .get('/api/v1/bookings/customer')
        .set('Authorization', `Bearer ${customerToken}`);

      expect(cGetRes.statusCode).toEqual(200);
      expect(cGetRes.body.success).toBe(true);
      const foundInCustomer = cGetRes.body.data.find((b) => b._id === createdBookingId);
      expect(foundInCustomer).toBeDefined();

      // 5. Unrelated Provider DOES NOT see the booking
      const otherGetRes = await request(app)
        .get('/api/v1/bookings/provider')
        .set('Authorization', `Bearer ${otherProviderToken}`);

      expect(otherGetRes.statusCode).toEqual(200);
      const foundInOther = otherGetRes.body.data.find((b) => b._id === createdBookingId);
      expect(foundInOther).toBeUndefined();
    }
  });
});
