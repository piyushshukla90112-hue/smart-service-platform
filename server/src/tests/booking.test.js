import request from 'supertest';
import app from '../app.js';
import { User } from '../models/User.js';
import { Category } from '../models/Category.js';
import { Service } from '../models/Service.js';
import { Booking } from '../models/Booking.js';
import { connectTestDB, disconnectTestDB } from './testDbHelper.js';

let customerToken;
let providerUser;
let testService;

beforeAll(async () => {
  await connectTestDB('smart_service_jest_booking');
  await Promise.all([User.deleteMany({}), Category.deleteMany({}), Service.deleteMany({}), Booking.deleteMany({})]);

  // Create Provider
  providerUser = await User.create({
    name: 'Provider John',
    email: 'providerjohn@example.com',
    password: 'password123!',
    role: 'provider',
  });

  // Create Category
  const cat = await Category.create({
    name: 'Test Category',
    slug: 'test-category',
  });

  // Create Service
  testService = await Service.create({
    provider: providerUser._id,
    title: 'Haircut & Styling',
    slug: 'haircut-styling',
    description: 'Test haircut service',
    category: cat._id,
    price: 50,
    duration: 60,
    city: 'New York',
  });

  // Create Customer & Token
  const customerReg = await request(app).post('/api/v1/auth/register').send({
    name: 'Booking Customer',
    email: 'bookingcustomer@example.com',
    password: 'password123!',
    role: 'customer',
  });

  customerToken = customerReg.body.data.accessToken;
});


afterAll(async () => {
  await Promise.all([User.deleteMany({}), Category.deleteMany({}), Service.deleteMany({}), Booking.deleteMany({})]);
  await disconnectTestDB();
});

describe('Booking API & Concurrency Double-Booking Guard', () => {
  it('should create a booking successfully for available slot', async () => {
    const res = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        serviceId: testService._id,
        date: '2026-11-15',
        startTime: '10:00',
        customerNotes: 'First test booking',
      });

    expect(res.statusCode).toEqual(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.bookingNumber).toBeDefined();
  });

  it('should REJECT booking attempt for the exact same overlapping slot (Double Booking Prevention)', async () => {
    const res = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        serviceId: testService._id,
        date: '2026-11-15',
        startTime: '10:30', // Overlaps with 10:00-11:00 booking above!
      });

    expect(res.statusCode).toEqual(409);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toContain('no longer available');
  });
});
