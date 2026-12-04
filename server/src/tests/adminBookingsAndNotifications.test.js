import request from 'supertest';
import app from '../app.js';
import { User } from '../models/User.js';
import { Category } from '../models/Category.js';
import { Service } from '../models/Service.js';
import { Booking } from '../models/Booking.js';
import { Notification } from '../models/Notification.js';
import { connectTestDB, disconnectTestDB } from './testDbHelper.js';

let adminUser;
let adminToken;
let customerUser;
let customerToken;
let providerUser;
let petCategory;
let petService;

beforeAll(async () => {
  await connectTestDB('smart_service_jest_admin');
  await Promise.all([
    User.deleteMany({}),
    Category.deleteMany({}),
    Service.deleteMany({}),
    Booking.deleteMany({}),
    Notification.deleteMany({}),
  ]);

  // 1. Create Admin
  adminUser = await User.create({
    name: 'Platform Admin',
    email: 'admin.test@example.com',
    password: 'Password123!',
    role: 'admin',
  });
  adminToken = adminUser.generateAccessToken();

  // 2. Create Category
  petCategory = await Category.create({
    name: 'Pet Care & Dog Grooming',
    slug: 'pet-care-dog-grooming',
    icon: 'Dog',
    isActive: true,
  });

  // 3. Create Provider
  providerUser = await User.create({
    name: 'Emily Paws & Spa Grooming',
    email: 'emily.provider@example.com',
    password: 'Password123!',
    role: 'provider',
  });

  // 4. Create Service
  petService = await Service.create({
    provider: providerUser._id,
    category: petCategory._id,
    title: 'Doorstep Mobile Dog Bath & Grooming Spa',
    slug: 'doorstep-mobile-dog-bath-grooming',
    description: 'Complete grooming bath spa',
    price: 999,
    duration: 60,
    city: 'Bengaluru',
  });

  // 5. Create Customer
  const custReg = await request(app).post('/api/v1/auth/register').send({
    name: 'vivek',
    email: 'vivek.test@example.com',
    password: 'Password123!',
    phone: '9876543210',
    role: 'customer',
  });
  customerToken = custReg.body.data.accessToken;
  customerUser = custReg.body.data.user;
});

afterAll(async () => {
  await Promise.all([
    User.deleteMany({}),
    Category.deleteMany({}),
    Service.deleteMany({}),
    Booking.deleteMany({}),
    Notification.deleteMany({}),
  ]);
  await disconnectTestDB();
});

describe('Problem 1: Admin Bookings View & Live Category Aggregation', () => {
  let createdBookingId;

  it('a customer books a service, then admin GET /api/v1/admin/bookings returns that booking with customer name', async () => {
    // Customer books
    const bookRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        serviceId: petService._id,
        date: '2026-10-19',
        startTime: '13:00',
        customerNotes: 'Please handle gently',
      });

    expect(bookRes.statusCode).toBe(201);
    expect(bookRes.body.success).toBe(true);
    createdBookingId = bookRes.body.data._id;
    const bookingNumber = bookRes.body.data.bookingNumber;

    // Admin queries GET /api/v1/admin/bookings
    const adminRes = await request(app)
      .get('/api/v1/admin/bookings')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(adminRes.statusCode).toBe(200);
    expect(adminRes.body.success).toBe(true);

    const { bookings, categorySummary } = adminRes.body.data;
    expect(bookings.length).toBeGreaterThanOrEqual(1);

    // Find the booking
    const found = bookings.find((b) => b.bookingNumber === bookingNumber);
    expect(found).toBeDefined();
    expect(found.customer.name).toBe('vivek');
    expect(found.service.title).toBe('Doorstep Mobile Dog Bath & Grooming Spa');
    expect(found.totalPrice).toBe(999);

    // Check category summary aggregation
    const petSummary = categorySummary.find(
      (c) => c.categoryId.toString() === petCategory._id.toString()
    );
    expect(petSummary).toBeDefined();
    expect(petSummary.count).toBe(1);
    // Newly created booking is 'pending' or 'confirmed', check revenue rule
    // If pending, revenue is 0. Update to confirmed and verify revenue equals ₹999.
  });

  it('category totals match the sum of confirmed/completed bookings snapshot', async () => {
    // Confirm the booking
    await Booking.findByIdAndUpdate(createdBookingId, {
      status: 'confirmed',
      paymentStatus: 'paid',
    });

    const adminRes = await request(app)
      .get('/api/v1/admin/bookings')
      .set('Authorization', `Bearer ${adminToken}`);

    const { categorySummary, bookings } = adminRes.body.data;
    const petSummary = categorySummary.find(
      (c) => c.categoryId.toString() === petCategory._id.toString()
    );

    expect(petSummary.count).toBe(1);
    expect(petSummary.totalRevenue).toBe(999);

    // Sum of confirmed + completed bookings in category equals petSummary.totalRevenue
    const confirmedSum = bookings
      .filter(
        (b) =>
          b.categoryId?.toString() === petCategory._id.toString() ||
          b.categoryId?._id?.toString() === petCategory._id.toString()
      )
      .filter((b) => ['confirmed', 'completed'].includes(b.status))
      .reduce((sum, b) => sum + b.totalPrice, 0);

    expect(petSummary.totalRevenue).toEqual(confirmedSum);
  });

  it('cancelled bookings are NOT added to category revenue', async () => {
    // Create a second booking in Pet Care and cancel it
    await Booking.create({
      bookingNumber: 'BK-CANCELLED-001',
      customer: customerUser._id,
      provider: providerUser._id,
      service: petService._id,
      categoryId: petCategory._id,
      categoryName: petCategory.name,
      date: '2026-10-20',
      startTime: '10:00',
      endTime: '11:00',
      status: 'cancelled',
      totalPrice: 500,
      paymentStatus: 'refunded',
    });

    const adminRes = await request(app)
      .get('/api/v1/admin/bookings')
      .set('Authorization', `Bearer ${adminToken}`);

    const petSummary = adminRes.body.data.categorySummary.find(
      (c) => c.categoryId.toString() === petCategory._id.toString()
    );

    // Count is now 2 (1 confirmed + 1 cancelled)
    expect(petSummary.count).toBe(2);
    // Revenue remains ₹999 because cancelled booking (₹500) is excluded
    expect(petSummary.totalRevenue).toBe(999);
  });

  it('supports search and filters on System Bookings', async () => {
    const searchRes = await request(app)
      .get('/api/v1/admin/bookings?search=vivek')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(searchRes.statusCode).toBe(200);
    expect(searchRes.body.data.bookings.length).toBeGreaterThanOrEqual(1);
    expect(searchRes.body.data.bookings[0].customer.name).toBe('vivek');
  });
});

describe('Problem 2: Real-time Admin Notifications for Registrations', () => {
  it('creates an admin Notification document when a customer registers', async () => {
    const uniqueEmail = `cust-${Date.now()}@example.com`;
    const regRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Rohan Customer',
      email: uniqueEmail,
      password: 'Password123!',
      phone: '9876543211',
      role: 'customer',
    });

    expect(regRes.statusCode).toBe(201);

    // Verify Notification document exists for admin
    const notifs = await Notification.find({
      recipient: adminUser._id,
      type: 'customer_registered',
    });
    expect(notifs.length).toBeGreaterThanOrEqual(1);

    const latest = notifs[notifs.length - 1];
    expect(latest.message).toContain('Rohan Customer');
    expect(latest.type).toBe('customer_registered');
    expect(latest.isRead).toBe(false);
  });

  it('creates an admin Notification document when a provider registers', async () => {
    const uniqueEmail = `prov-${Date.now()}@example.com`;
    const dummyJpg = Buffer.from('fake-jpg-binary-content');
    const regRes = await request(app)
      .post('/api/v1/auth/register')
      .field('name', 'Piyush Car Wash')
      .field('email', uniqueEmail)
      .field('password', 'Password123!')
      .field('phone', '9876543212')
      .field('role', 'provider')
      .field('businessName', 'Piyush Speed Detailing')
      .field('category', petCategory._id.toString())
      .field('serviceTitle', 'Car Pressure Wash')
      .field('serviceDescription', 'Complete auto wash and vacuuming service')
      .field('servicePrice', 350)
      .field('serviceDuration', 45)
      .field('city', 'Mumbai')
      .attach('profileImage', dummyJpg, 'profile.jpg')
      .attach('categoryImages', dummyJpg, 'img1.jpg')
      .attach('categoryImages', dummyJpg, 'img2.jpg')
      .attach('categoryImages', dummyJpg, 'img3.jpg');

    expect(regRes.statusCode).toBe(201);

    const notifs = await Notification.find({
      recipient: adminUser._id,
      type: 'provider_application',
    });
    expect(notifs.length).toBeGreaterThanOrEqual(1);

    const latest = notifs[notifs.length - 1];
    expect(latest.message).toContain('Piyush');
    expect(latest.type).toBe('provider_application');
  });

  it('GET /api/v1/admin/customers lists registered customers with booking count and total spent', async () => {
    const res = await request(app)
      .get('/api/v1/admin/customers')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);

    const vivekCustomer = res.body.data.find((c) => c.name === 'vivek');
    expect(vivekCustomer).toBeDefined();
    expect(vivekCustomer.bookingCount).toBeGreaterThanOrEqual(1);
    expect(vivekCustomer.totalSpent).toBe(999);
  });
});

describe('Problem 3: User Profile & Photo Endpoints', () => {
  it('allows customer to update name and 10-digit Indian mobile number via PATCH /api/v1/users/me', async () => {
    const res = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        name: 'vivek sharma',
        phone: '9876501234',
      });

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.name).toBe('vivek sharma');
    expect(res.body.data.user.phone).toBe('+91 9876501234');
  });

  it('rejects invalid mobile numbers that are not 10 digits', async () => {
    const res = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        phone: '12345',
      });

    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('allows removing avatar via DELETE /api/v1/users/me/avatar', async () => {
    const res = await request(app)
      .delete('/api/v1/users/me/avatar')
      .set('Authorization', `Bearer ${customerToken}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.avatar).toBe('');
  });
});
