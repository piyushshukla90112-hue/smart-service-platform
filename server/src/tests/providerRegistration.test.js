import request from 'supertest';
import mongoose from 'mongoose';
import app from '../app.js';
import { User } from '../models/User.js';
import { Category } from '../models/Category.js';
import { ProviderProfile } from '../models/ProviderProfile.js';
import { Service } from '../models/Service.js';
import { SystemSetting } from '../models/SystemSetting.js';

let testCategory;

beforeAll(async () => {
  const mongoUri = process.env.MONGODB_URI_TEST || 'mongodb://127.0.0.1:27017/smart_service_test_db';
  await mongoose.connect(mongoUri);

  // Auto approve providers in test environment so they appear immediately
  await SystemSetting.findOneAndUpdate(
    { key: 'autoApproveProviders' },
    { value: true },
    { upsert: true, new: true }
  );

  await Category.deleteMany({ slug: 'home-cleaning' });
  testCategory = await Category.create({
    name: 'Home Cleaning',
    slug: 'home-cleaning',
    description: 'Expert residential and commercial cleaning services',
    icon: 'Sparkles',
    isActive: true,
  });
});

afterAll(async () => {
  await Category.deleteMany({ slug: 'home-cleaning' });
  await mongoose.disconnect();
});

afterEach(async () => {
  await User.deleteMany({ email: { $ne: 'admin@smartservice.com' } });
  await ProviderProfile.deleteMany({});
  await Service.deleteMany({});
});

describe('Provider Registration & Category Listing Verification', () => {
  const dummyJpg = Buffer.from('fake-jpg-binary-content');
  const dummyTxt = Buffer.from('this-is-a-text-file');

  it('1. should reject provider registration when profile image is missing', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .field('name', 'Provider No Photo')
      .field('email', 'nophoto@example.com')
      .field('password', 'Password123!')
      .field('role', 'provider')
      .field('category', testCategory._id.toString())
      .attach('categoryImages', dummyJpg, 'img1.jpg')
      .attach('categoryImages', dummyJpg, 'img2.jpg')
      .attach('categoryImages', dummyJpg, 'img3.jpg');

    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/profile image is required/i);
  });

  it('2. should reject provider registration when fewer than 3 category images are uploaded (2 images)', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .field('name', 'Provider Two Imgs')
      .field('email', 'twoimgs@example.com')
      .field('password', 'Password123!')
      .field('role', 'provider')
      .field('category', testCategory._id.toString())
      .attach('profileImage', dummyJpg, 'profile.jpg')
      .attach('categoryImages', dummyJpg, 'img1.jpg')
      .attach('categoryImages', dummyJpg, 'img2.jpg');

    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/between 3 and 100/i);
  });

  it('3. should reject provider registration when invalid file format is uploaded', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .field('name', 'Provider Invalid File')
      .field('email', 'badformat@example.com')
      .field('password', 'Password123!')
      .field('role', 'provider')
      .field('category', testCategory._id.toString())
      .attach('profileImage', dummyTxt, 'profile.txt')
      .attach('categoryImages', dummyJpg, 'img1.jpg')
      .attach('categoryImages', dummyJpg, 'img2.jpg')
      .attach('categoryImages', dummyJpg, 'img3.jpg');

    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/only jpg, jpeg, png, and webp/i);
  });

  it('4. should successfully register provider with 3 category images and profile image', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .field('name', 'Valid Provider')
      .field('email', 'validprovider@example.com')
      .field('password', 'Password123!')
      .field('role', 'provider')
      .field('businessName', 'Valid Cleaners Pro')
      .field('category', testCategory._id.toString())
      .field('city', 'Mumbai')
      .attach('profileImage', dummyJpg, 'profile.jpg')
      .attach('categoryImages', dummyJpg, 'img1.jpg')
      .attach('categoryImages', dummyJpg, 'img2.jpg')
      .attach('categoryImages', dummyJpg, 'img3.jpg');

    expect(res.statusCode).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.email).toBe('validprovider@example.com');

    // Verify ProviderProfile created in DB
    const profile = await ProviderProfile.findOne({ businessName: 'Valid Cleaners Pro' });
    expect(profile).toBeDefined();
    expect(profile.profileImage).toMatch(/^\/uploads\//);
    expect(profile.categories[0].images.length).toBe(3);
    expect(profile.isApproved).toBe(true);

    // Verify Service created atomically with >= 4 verified images
    const service = await Service.findOne({ provider: profile.user });
    expect(service).toBeDefined();
    expect(service.images.length).toBeGreaterThanOrEqual(4);
  });

  it('5. should include newly registered provider in category listing', async () => {
    // Register provider
    await request(app)
      .post('/api/v1/auth/register')
      .field('name', 'Listing Provider')
      .field('email', 'listingprovider@example.com')
      .field('password', 'Password123!')
      .field('role', 'provider')
      .field('businessName', 'Listing Clean Co')
      .field('category', testCategory._id.toString())
      .attach('profileImage', dummyJpg, 'profile.jpg')
      .attach('categoryImages', dummyJpg, 'img1.jpg')
      .attach('categoryImages', dummyJpg, 'img2.jpg')
      .attach('categoryImages', dummyJpg, 'img3.jpg');

    // Check GET /api/v1/categories/:slug
    const catRes = await request(app).get(`/api/v1/categories/${testCategory.slug}`);
    expect(catRes.statusCode).toBe(200);
    expect(catRes.body.data.providerCount).toBeGreaterThanOrEqual(1);
    const foundProvider = catRes.body.data.providers.find((p) => p.businessName === 'Listing Clean Co');
    expect(foundProvider).toBeDefined();
    expect(foundProvider.profileImage).toMatch(/^\/uploads\//);
    expect(foundProvider.categoryImages.length).toBe(3);
  });

  it('6. should reject provider registration when exceeding 100 category images (101 images)', async () => {
    const req = request(app)
      .post('/api/v1/auth/register')
      .field('name', 'Too Many Imgs Provider')
      .field('email', 'toomany@example.com')
      .field('password', 'Password123!')
      .field('role', 'provider')
      .field('category', testCategory._id.toString())
      .attach('profileImage', dummyJpg, 'profile.jpg');

    for (let i = 0; i < 101; i++) {
      req.attach('categoryImages', dummyJpg, `img_${i}.jpg`);
    }

    const res = await req;
    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('7. should accept provider registration with exactly 100 category images', async () => {
    const req = request(app)
      .post('/api/v1/auth/register')
      .field('name', 'Max Allowed Provider')
      .field('email', 'maxallowed@example.com')
      .field('password', 'Password123!')
      .field('role', 'provider')
      .field('businessName', 'Hundred Photos Pro')
      .field('category', testCategory._id.toString())
      .attach('profileImage', dummyJpg, 'profile.jpg');

    for (let i = 0; i < 100; i++) {
      req.attach('categoryImages', dummyJpg, `img_${i}.jpg`);
    }

    const res = await req;
    expect(res.statusCode).toBe(201);
    expect(res.body.success).toBe(true);

    const profile = await ProviderProfile.findOne({ businessName: 'Hundred Photos Pro' });
    expect(profile).toBeDefined();
    expect(profile.categories[0].images.length).toBe(100);
  });

  it('8. should support multi-category registration with images per category', async () => {
    await Category.deleteMany({ slug: 'plumbing-solutions' });
    const secondCategory = await Category.create({
      name: 'Plumbing Solutions',
      slug: 'plumbing-solutions',
      description: 'Pipes and fixtures repair',
      icon: 'Wrench',
      isActive: true,
    });

    const res = await request(app)
      .post('/api/v1/auth/register')
      .field('name', 'Multi Category Provider')
      .field('email', 'multicat@example.com')
      .field('password', 'Password123!')
      .field('role', 'provider')
      .field('businessName', 'Dual Service Experts')
      .field('categories', JSON.stringify([testCategory._id.toString(), secondCategory._id.toString()]))
      .attach('profileImage', dummyJpg, 'profile.jpg')
      .attach(`categoryImages_${testCategory._id}`, dummyJpg, 'cat1_1.jpg')
      .attach(`categoryImages_${testCategory._id}`, dummyJpg, 'cat1_2.jpg')
      .attach(`categoryImages_${testCategory._id}`, dummyJpg, 'cat1_3.jpg')
      .attach(`categoryImages_${secondCategory._id}`, dummyJpg, 'cat2_1.jpg')
      .attach(`categoryImages_${secondCategory._id}`, dummyJpg, 'cat2_2.jpg')
      .attach(`categoryImages_${secondCategory._id}`, dummyJpg, 'cat2_3.jpg');

    expect(res.statusCode).toBe(201);
    expect(res.body.success).toBe(true);

    const profile = await ProviderProfile.findOne({ businessName: 'Dual Service Experts' });
    expect(profile).toBeDefined();
    expect(profile.categories.length).toBe(2);
    expect(profile.categories[0].images.length).toBe(3);
    expect(profile.categories[1].images.length).toBe(3);

    // Verify provider appears in both categories
    const cat1Res = await request(app).get(`/api/v1/categories/${testCategory.slug}`);
    expect(cat1Res.body.data.providers.some((p) => p.businessName === 'Dual Service Experts')).toBe(true);

    const cat2Res = await request(app).get(`/api/v1/categories/${secondCategory.slug}`);
    expect(cat2Res.body.data.providers.some((p) => p.businessName === 'Dual Service Experts')).toBe(true);

    await Category.findByIdAndDelete(secondCategory._id);
  });
});
