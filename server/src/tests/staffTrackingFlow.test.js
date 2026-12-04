import request from 'supertest';
import mongoose from 'mongoose';
import app from '../app.js';
import { User } from '../models/User.js';
import { Category } from '../models/Category.js';
import { Service } from '../models/Service.js';
import { Booking } from '../models/Booking.js';
import { Review } from '../models/Review.js';
import { Notification } from '../models/Notification.js';

const TEST_MONGO_URI =
  process.env.MONGODB_URI_TEST || 'mongodb://127.0.0.1:27017/smart_service_jest_staff_tracking';

let customerToken;
let otherCustomerToken;
let providerToken;
let staff1Token;
let staff2Token;
let adminToken;

let customerUser;
let otherCustomerUser;
let providerUser;
let staff1User;
let staff2User;
let adminUser;
let testCategory;
let testService;

beforeAll(async () => {
  await mongoose.connect(TEST_MONGO_URI);
  await Promise.all([
    User.deleteMany({}),
    Category.deleteMany({}),
    Service.deleteMany({}),
    Booking.deleteMany({}),
    Review.deleteMany({}),
    Notification.deleteMany({}),
  ]);

  adminUser = await User.create({
    name: 'Admin User',
    email: 'admin.jest@test.com',
    password: 'Password123!',
    role: 'admin',
  });

  providerUser = await User.create({
    name: 'Provider User',
    email: 'provider.jest@test.com',
    password: 'Password123!',
    role: 'provider',
  });

  customerUser = await User.create({
    name: 'Customer One',
    email: 'cust1.jest@test.com',
    password: 'Password123!',
    role: 'customer',
  });

  otherCustomerUser = await User.create({
    name: 'Customer Two',
    email: 'cust2.jest@test.com',
    password: 'Password123!',
    role: 'customer',
  });

  staff1User = await User.create({
    name: 'Staff Alpha',
    email: 'staff1.jest@test.com',
    password: 'Password123!',
    role: 'staff',
    employerProvider: providerUser._id,
    staffSpecialty: 'Senior Detailer',
  });

  staff2User = await User.create({
    name: 'Staff Beta',
    email: 'staff2.jest@test.com',
    password: 'Password123!',
    role: 'staff',
    employerProvider: providerUser._id,
    staffSpecialty: 'Junior Detailer',
  });

  testCategory = await Category.create({
    name: 'Automotive Detailing Test',
    slug: 'automotive-carcare-jest',
    description: 'Test category',
  });

  testService = await Service.create({
    provider: providerUser._id,
    category: testCategory._id,
    title: 'Doorstep Foam Car Wash Test',
    slug: 'doorstep-foam-car-wash-test',
    description: 'Test foam wash',
    price: 499,
    duration: 60,
    city: 'Mumbai',
    images: [
      '/uploads/seed/automotive-carcare/carwash-1.jpg',
      '/uploads/seed/automotive-carcare/carwash-2.jpg',
      '/uploads/seed/automotive-carcare/carwash-3.jpg',
      '/uploads/seed/automotive-carcare/carwash-4.jpg',
    ],
  });

  const loginUser = async (email) => {
    const res = await request(app).post('/api/v1/auth/login').send({
      email,
      password: 'Password123!',
    });
    return res.body.data.accessToken;
  };

  adminToken = await loginUser(adminUser.email);
  providerToken = await loginUser(providerUser.email);
  customerToken = await loginUser(customerUser.email);
  otherCustomerToken = await loginUser(otherCustomerUser.email);
  staff1Token = await loginUser(staff1User.email);
  staff2Token = await loginUser(staff2User.email);
});

afterAll(async () => {
  await Promise.all([
    User.deleteMany({}),
    Category.deleteMany({}),
    Service.deleteMany({}),
    Booking.deleteMany({}),
    Review.deleteMany({}),
    Notification.deleteMany({}),
  ]);
  await mongoose.disconnect();
});

describe('Phase 4 & 5: Booking, Staff Assignment, Status Transitions, Tracking Auth & Ratings', () => {
  let booking1Id;
  let booking2Id;

  it('creates a booking with address & prevents double-booking same provider slot', async () => {
    const res1 = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        serviceId: testService._id,
        date: '2026-12-20',
        startTime: '10:00',
        customerNotes: 'Gate #2',
        serviceAddress: {
          addressLine: '101 Marine Drive',
          city: 'Mumbai',
          pincode: '400020',
          lat: 18.9432,
          lng: 72.8235,
        },
      });

    expect(res1.statusCode).toBe(201);
    expect(res1.body.data.status).toBe('pending');
    booking1Id = res1.body.data._id;

    // Overlapping slot for same provider -> 409
    const overlap = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${otherCustomerToken}`)
      .send({
        serviceId: testService._id,
        date: '2026-12-20',
        startTime: '10:30',
      });
    expect(overlap.statusCode).toBe(409);

    // Non-overlapping slot succeeds
    const res2 = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${otherCustomerToken}`)
      .send({
        serviceId: testService._id,
        date: '2026-12-20',
        startTime: '12:00',
      });
    expect(res2.statusCode).toBe(201);
    booking2Id = res2.body.data._id;
  });

  it('assigns staff, blocks double-assignment at same time, and supports auto-assign', async () => {
    // Assign staff1 to booking1 (10:00-11:00)
    const assignRes = await request(app)
      .patch(`/api/v1/bookings/${booking1Id}/assign-staff`)
      .set('Authorization', `Bearer ${providerToken}`)
      .send({ staffId: staff1User._id });

    expect(assignRes.statusCode).toBe(200);
    expect(assignRes.body.data.status).toBe('assigned');
    expect(assignRes.body.data.assignedStaff._id).toBe(staff1User._id.toString());

    // Create a booking at 10:30 directly via DB for another service of same provider to test staff double-assignment guard
    const overlappingBooking = await Booking.create({
      bookingNumber: 'BK-OVERLAP-999',
      customer: otherCustomerUser._id,
      provider: providerUser._id,
      service: testService._id,
      categoryId: testCategory._id,
      categoryName: testCategory.name,
      date: '2026-12-20',
      startTime: '10:30',
      endTime: '11:30',
      status: 'confirmed',
      totalPrice: 499,
    });

    // Attempting to assign staff1 to overlappingBooking must fail with 409
    const doubleAssign = await request(app)
      .patch(`/api/v1/bookings/${overlappingBooking._id}/assign-staff`)
      .set('Authorization', `Bearer ${providerToken}`)
      .send({ staffId: staff1User._id });
    expect(doubleAssign.statusCode).toBe(409);

    // Auto-assign must pick staff2 since staff1 is busy!
    const autoRes = await request(app)
      .patch(`/api/v1/bookings/${overlappingBooking._id}/assign-staff`)
      .set('Authorization', `Bearer ${providerToken}`)
      .send({ autoAssign: true });
    expect(autoRes.statusCode).toBe(200);
    expect(autoRes.body.data.assignedStaff._id).toBe(staff2User._id.toString());

    // Staff list endpoint flags busy staff for 10:00-11:00
    const staffCheck = await request(app)
      .get('/api/v1/staff?date=2026-12-20&startTime=10:00&endTime=11:00')
      .set('Authorization', `Bearer ${providerToken}`);
    expect(staffCheck.statusCode).toBe(200);
    const s1 = staffCheck.body.data.find((s) => s._id === staff1User._id.toString());
    expect(s1.isBusyAtSlot).toBe(true);
  });

  it('enforces valid staff job status transitions and rejects unassigned staff', async () => {
    // Unassigned staff (staff2) cannot update booking1
    const unauth = await request(app)
      .patch(`/api/v1/staff/jobs/${booking1Id}/status`)
      .set('Authorization', `Bearer ${staff2Token}`)
      .send({ status: 'on_the_way' });
    expect(unauth.statusCode).toBe(403);

    // Invalid jump: assigned -> completed directly must fail
    const invalidJump = await request(app)
      .patch(`/api/v1/staff/jobs/${booking1Id}/status`)
      .set('Authorization', `Bearer ${staff1Token}`)
      .send({ status: 'completed' });
    expect(invalidJump.statusCode).toBe(400);

    // Valid flow: assigned -> confirmed -> on_the_way
    const accept = await request(app)
      .patch(`/api/v1/staff/jobs/${booking1Id}/status`)
      .set('Authorization', `Bearer ${staff1Token}`)
      .send({ status: 'confirmed' });
    expect(accept.statusCode).toBe(200);

    const onTheWay = await request(app)
      .patch(`/api/v1/staff/jobs/${booking1Id}/status`)
      .set('Authorization', `Bearer ${staff1Token}`)
      .send({ status: 'on_the_way' });
    expect(onTheWay.statusCode).toBe(200);
    expect(onTheWay.body.data.status).toBe('on_the_way');
  });

  it('enforces strict tracking authorization and clears location on completion', async () => {
    // Staff1 posts live location while on_the_way
    const locRes = await request(app)
      .post(`/api/v1/bookings/${booking1Id}/location`)
      .set('Authorization', `Bearer ${staff1Token}`)
      .send({ lat: 19.01, lng: 72.85 });
    expect(locRes.statusCode).toBe(200);

    // Unassigned staff2 cannot post location
    const unauthLoc = await request(app)
      .post(`/api/v1/bookings/${booking1Id}/location`)
      .set('Authorization', `Bearer ${staff2Token}`)
      .send({ lat: 19.01, lng: 72.85 });
    expect(unauthLoc.statusCode).toBe(403);

    // Booking customer CAN track
    const custTrack = await request(app)
      .get(`/api/v1/bookings/${booking1Id}/tracking`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(custTrack.statusCode).toBe(200);
    expect(custTrack.body.data.isLiveSharingActive).toBe(true);
    expect(custTrack.body.data.liveLocation.lat).toBeCloseTo(19.01);

    // Other customer CANNOT track booking1
    const intruderTrack = await request(app)
      .get(`/api/v1/bookings/${booking1Id}/tracking`)
      .set('Authorization', `Bearer ${otherCustomerToken}`);
    expect(intruderTrack.statusCode).toBe(403);

    // Provider & Admin CAN track
    const provTrack = await request(app)
      .get(`/api/v1/bookings/${booking1Id}/tracking`)
      .set('Authorization', `Bearer ${providerToken}`);
    expect(provTrack.statusCode).toBe(200);

    const adminTrack = await request(app)
      .get(`/api/v1/bookings/${booking1Id}/tracking`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminTrack.statusCode).toBe(200);

    // Complete job: on_the_way -> arrived -> in_progress -> completed
    await request(app)
      .patch(`/api/v1/staff/jobs/${booking1Id}/status`)
      .set('Authorization', `Bearer ${staff1Token}`)
      .send({ status: 'arrived' });
    await request(app)
      .patch(`/api/v1/staff/jobs/${booking1Id}/status`)
      .set('Authorization', `Bearer ${staff1Token}`)
      .send({ status: 'in_progress' });
    const doneRes = await request(app)
      .patch(`/api/v1/staff/jobs/${booking1Id}/status`)
      .set('Authorization', `Bearer ${staff1Token}`)
      .send({ status: 'completed', notes: 'Sparkling clean!' });

    expect(doneRes.statusCode).toBe(200);
    expect(doneRes.body.data.status).toBe('completed');
    expect(doneRes.body.data.liveLocation.isSharing).toBe(false);

    // Tracking after completion returns liveLocation: null
    const postTrack = await request(app)
      .get(`/api/v1/bookings/${booking1Id}/tracking`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(postTrack.statusCode).toBe(200);
    expect(postTrack.body.data.isLiveSharingActive).toBe(false);
    expect(postTrack.body.data.liveLocation).toBeNull();

    // Also verify booking2 cannot be tracked by customer1
    const b2Track = await request(app)
      .get(`/api/v1/bookings/${booking2Id}/tracking`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(b2Track.statusCode).toBe(403);
  });

  it('allows customer to rate both service and assigned staff after completion', async () => {
    const revRes = await request(app)
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        bookingId: booking1Id,
        rating: 5,
        staffRating: 5,
        comment: 'Arjun did an amazing job!',
      });

    expect(revRes.statusCode).toBe(201);
    expect(revRes.body.data.rating).toBe(5);
    expect(revRes.body.data.staffRating).toBe(5);
    expect(revRes.body.data.staff).toBe(staff1User._id.toString());

    // Duplicate review blocked
    const dupRes = await request(app)
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        bookingId: booking1Id,
        rating: 4,
        comment: 'Duplicate',
      });
    expect(dupRes.statusCode).toBe(400);

    // Notifications created for customer, provider, staff, and admin
    const [custNotifs, provNotifs, staffNotifs, adminNotifs] = await Promise.all([
      Notification.countDocuments({ recipient: customerUser._id }),
      Notification.countDocuments({ recipient: providerUser._id }),
      Notification.countDocuments({ recipient: staff1User._id }),
      Notification.countDocuments({ recipient: adminUser._id }),
    ]);
    expect(custNotifs).toBeGreaterThanOrEqual(2);
    expect(provNotifs).toBeGreaterThanOrEqual(2);
    expect(staffNotifs).toBeGreaterThanOrEqual(2);
    expect(adminNotifs).toBeGreaterThanOrEqual(2);
  });

  it('validates staff CRUD, blocks soft-delete on active jobs, and supports staff decline with reason', async () => {
    // Validation rejects invalid phone
    const badPhoneRes = await request(app)
      .post('/api/v1/staff')
      .set('Authorization', `Bearer ${providerToken}`)
      .send({
        name: 'Bad Phone Staff',
        email: 'badphone.jest@test.com',
        phone: '12345',
        skills: 'Car Wash',
        password: 'Password123!',
      });
    expect(badPhoneRes.statusCode).toBe(400);

    // Create valid staff member with login & skills
    const createRes = await request(app)
      .post('/api/v1/staff')
      .set('Authorization', `Bearer ${providerToken}`)
      .send({
        name: 'Kiran Temp Detailer',
        email: 'kiran.temp.jest@test.com',
        phone: '9876509876',
        skills: 'Car Wash, Coating',
        password: 'Password123!',
      });
    expect(createRes.statusCode).toBe(201);
    const tempStaffId = createRes.body.data._id;

    // Staff login works
    const staffLoginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'kiran.temp.jest@test.com', password: 'Password123!' });
    expect(staffLoginRes.statusCode).toBe(200);
    const tempToken = staffLoginRes.body.data.accessToken;

    // Assign booking2 (currently confirmed/unassigned) to temp staff
    const assignRes = await request(app)
      .patch(`/api/v1/bookings/${booking2Id}/assign-staff`)
      .set('Authorization', `Bearer ${providerToken}`)
      .send({ staffId: tempStaffId });
    expect(assignRes.statusCode).toBe(200);

    // Deleting staff with active booking MUST be blocked (409)
    const blockedDel = await request(app)
      .delete(`/api/v1/staff/${tempStaffId}`)
      .set('Authorization', `Bearer ${providerToken}`);
    expect(blockedDel.statusCode).toBe(409);
    expect(blockedDel.body.message).toMatch(/reassign/i);

    // Staff declines with reason -> reverts booking to confirmed with assignedStaff: null
    const declineRes = await request(app)
      .patch(`/api/v1/staff/jobs/${booking2Id}/status`)
      .set('Authorization', `Bearer ${tempToken}`)
      .send({ status: 'declined', reason: 'Schedule conflict at 12:00' });
    expect(declineRes.statusCode).toBe(200);
    expect(declineRes.body.data.status).toBe('confirmed');
    expect(declineRes.body.data.assignedStaff).toBeNull();

    // Now deleting unassigned staff succeeds cleanly (soft delete)
    const okDel = await request(app)
      .delete(`/api/v1/staff/${tempStaffId}`)
      .set('Authorization', `Bearer ${providerToken}`);
    expect(okDel.statusCode).toBe(200);
    const softDeleted = await User.findById(tempStaffId);
    expect(softDeleted.isActive).toBe(false);
  });
});
