import request from 'supertest';
import app from '../app.js';
import { User } from '../models/User.js';
import { connectTestDB, disconnectTestDB } from './testDbHelper.js';

beforeAll(async () => {
  await connectTestDB('smart_service_jest_auth');
  await User.deleteMany({});
});

afterAll(async () => {
  await User.deleteMany({});
  await disconnectTestDB();
});

afterEach(async () => {
  await User.deleteMany({});
});

describe('Authentication API Endpoints', () => {
  it('should register a new customer successfully', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Test Customer',
      email: 'testcustomer@example.com',
      password: 'password123!',
      role: 'customer',
    });

    expect(res.statusCode).toEqual(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.email).toBe('testcustomer@example.com');
    expect(res.body.data.accessToken).toBeDefined();
  });

  it('should login an existing user with correct credentials', async () => {
    await User.create({
      name: 'Test Login User',
      email: 'loginuser@example.com',
      password: 'password123!',
      role: 'customer',
    });

    const res = await request(app).post('/api/v1/auth/login').send({
      email: 'loginuser@example.com',
      password: 'password123!',
    });

    expect(res.statusCode).toEqual(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.accessToken).toBeDefined();
  });

  it('should reject login with wrong password', async () => {
    await User.create({
      name: 'Test Wrong Pass User',
      email: 'wrongpass@example.com',
      password: 'password123!',
      role: 'customer',
    });

    const res = await request(app).post('/api/v1/auth/login').send({
      email: 'wrongpass@example.com',
      password: 'wrongpassword',
    });

    expect(res.statusCode).toEqual(401);
    expect(res.body.success).toBe(false);
  });
});

