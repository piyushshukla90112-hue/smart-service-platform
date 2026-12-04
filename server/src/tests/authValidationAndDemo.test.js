import request from 'supertest';
import app from '../app.js';
import { User } from '../models/User.js';
import { Category } from '../models/Category.js';
import { ProviderProfile } from '../models/ProviderProfile.js';
import { connectTestDB, disconnectTestDB } from './testDbHelper.js';

let testCategory;

beforeAll(async () => {
  await connectTestDB('smart_service_jest_authval');
  await Promise.all([User.deleteMany({}), Category.deleteMany({}), ProviderProfile.deleteMany({})]);

  testCategory = await Category.create({
    name: 'Home Cleaning',
    slug: 'home-cleaning',
    description: 'Expert home cleaning',
    icon: 'Sparkles',
    isActive: true,
  });
});

afterAll(async () => {
  await Promise.all([User.deleteMany({}), Category.deleteMany({}), ProviderProfile.deleteMany({})]);
  await disconnectTestDB();
});

afterEach(async () => {
  await User.deleteMany({});
  await ProviderProfile.deleteMany({});
});

describe('Registration Validation & Dynamic Demo Accounts Tests', () => {
  const dummyJpg = Buffer.from('fake-jpg-binary-content');

  describe('1. Name Validation', () => {
    it('should reject registration when name is less than 2 characters', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        name: 'A',
        email: 'validname@example.com',
        password: 'ValidPassword123@',
        role: 'customer',
      });

      expect(res.statusCode).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/at least 2 characters/i);
      expect(res.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'name' })])
      );
    });

    it('should reject registration when name contains non-alphabetic characters', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        name: 'John123! Doe',
        email: 'alphaname@example.com',
        password: 'ValidPassword123@',
        role: 'customer',
      });

      expect(res.statusCode).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/letters and spaces/i);
      expect(res.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'name' })])
      );
    });
  });

  describe('2. Email Validation & Duplicate Check', () => {
    it('should reject registration when email is in invalid format', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        name: 'Valid Name',
        email: 'invalid-email-format',
        password: 'ValidPassword123@',
        role: 'customer',
      });

      expect(res.statusCode).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/invalid email address/i);
      expect(res.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'email', message: 'Invalid email address' })])
      );
    });

    it('should reject duplicate email with exact message "This email is already registered"', async () => {
      await User.create({
        name: 'Existing User',
        email: 'duplicate@example.com',
        password: 'Password123!',
        role: 'customer',
      });

      const res = await request(app).post('/api/v1/auth/register').send({
        name: 'Another User',
        email: 'duplicate@example.com',
        password: 'NewPassword123@',
        role: 'customer',
      });

      expect(res.statusCode).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe('This email is already registered');
      expect(res.body.errors).toEqual([
        { field: 'email', message: 'This email is already registered' },
      ]);
    });
  });

  describe('3. Password Complexity Validation', () => {
    it('should reject password with fewer than 8 characters', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        name: 'Valid Name',
        email: 'shortpass@example.com',
        password: 'Pass1@', // 6 chars
        role: 'customer',
      });

      expect(res.statusCode).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/minimum 8 characters/i);
    });

    it('should reject password without numbers', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        name: 'Valid Name',
        email: 'nonum@example.com',
        password: 'Password@!',
        role: 'customer',
      });

      expect(res.statusCode).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/at least one number/i);
    });

    it('should reject password without special character', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        name: 'Valid Name',
        email: 'nospec@example.com',
        password: 'Password12345',
        role: 'customer',
      });

      expect(res.statusCode).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/at least one special character/i);
    });
  });

  describe('4. Mobile Number Validation (India +91 & Foreign)', () => {
    it('should reject Indian mobile number with 11 digits', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        name: 'Valid Name',
        email: 'phone11@example.com',
        password: 'ValidPassword123@',
        phone: '98765432101', // 11 digits
        country: 'India',
        role: 'customer',
      });

      expect(res.statusCode).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/invalid mobile number: enter exactly 10 digits/i);
      expect(res.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'phone' })])
      );
    });

    it('should reject Indian mobile number starting with 3', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        name: 'Valid Name',
        email: 'phone3@example.com',
        password: 'ValidPassword123@',
        phone: '3123456789', // starts with 3
        country: 'India',
        role: 'customer',
      });

      expect(res.statusCode).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/invalid mobile number/i);
    });

    it('should accept valid 10-digit Indian mobile number starting with 9, 8, 7, or 6', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        name: 'Valid Customer',
        email: 'validcustomer@example.com',
        password: 'ValidPassword123@',
        phone: '9876543210',
        country: 'India',
        role: 'customer',
      });

      expect(res.statusCode).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.phone).toBe('+91 9876543210');
    });
  });

  describe('5. Provider Experience & Provider Fields Validation', () => {
    it('should reject provider registration when experienceYears > 60', async () => {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .field('name', 'Old Provider')
        .field('email', 'oldprovider@example.com')
        .field('password', 'ValidPassword123@')
        .field('role', 'provider')
        .field('businessName', 'Old Service Care')
        .field('city', 'Mumbai')
        .field('experienceYears', '75') // > 60
        .field('category', testCategory._id.toString())
        .attach('profileImage', dummyJpg, 'profile.jpg')
        .attach('categoryImages', dummyJpg, 'img1.jpg')
        .attach('categoryImages', dummyJpg, 'img2.jpg')
        .attach('categoryImages', dummyJpg, 'img3.jpg');

      expect(res.statusCode).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toMatch(/between 0 and 60/i);
      expect(res.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'experienceYears' })])
      );
    });
  });

  describe('6. Dynamic GET /api/v1/auth/demo-accounts', () => {
    it('should return dynamic categoryCount and not expose passwords for real providers', async () => {
      // 1. Create a demo provider (@smartservice.com)
      const demoUser = await User.create({
        name: 'Demo Provider User',
        email: 'provider.home-cleaning@smartservice.com',
        password: 'password123',
        role: 'provider',
      });

      await ProviderProfile.create({
        user: demoUser._id,
        businessName: 'Demo Cleaners Pro',
        category: testCategory._id,
        city: 'Mumbai',
        isActive: true,
        isApproved: true,
      });

      // 2. Create a real registered provider (e.g. gmail.com)
      const realUser = await User.create({
        name: 'Piyush Shukla',
        email: 'piyushshukla12@gmail.com',
        password: 'MySecretPassword123@',
        role: 'provider',
      });

      const carWashCategory = await Category.create({
        name: 'car wash',
        slug: 'car-wash',
        description: 'Auto car wash',
        icon: 'Sparkles',
        isActive: true,
      });

      await ProviderProfile.create({
        user: realUser._id,
        businessName: 'piyush car wash',
        category: carWashCategory._id,
        city: 'Mumbai',
        isActive: true,
        isApproved: true,
      });

      process.env.DEMO_MODE = 'true';
      const res = await request(app).get('/api/v1/auth/demo-accounts');

      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.categoryCount).toBe(2);

      const realProv = res.body.data.providers.find((p) => p.email === 'piyushshukla12@gmail.com');
      expect(realProv).toBeDefined();
      expect(realProv.categoryName).toBe('car wash');
      expect(realProv.businessName).toBe('piyush car wash');
      expect(realProv.isDemo).toBe(false);
      expect(realProv.password).toBeUndefined(); // NEVER EXPOSE PASSWORD

      const demoProv = res.body.data.providers.find((p) => p.email === 'provider.home-cleaning@smartservice.com');
      expect(demoProv).toBeDefined();
      expect(demoProv.isDemo).toBe(true);
      expect(demoProv.password).toBe('password123'); // Demo auto-fill password
    });
  });
});
