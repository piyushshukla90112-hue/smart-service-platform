import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { Booking } from '../models/Booking.js';
import { User } from '../models/User.js';

let io = null;

const parseCookies = (cookieHeader = '') => {
  const cookies = {};
  cookieHeader.split(';').forEach((part) => {
    const [k, ...v] = part.trim().split('=');
    if (k) cookies[k] = decodeURIComponent(v.join('='));
  });
  return cookies;
};

const canAccessBooking = (user, booking) => {
  if (!user || !booking) return false;
  if (user.role === 'admin') return true;
  const uid = user._id.toString();
  if (booking.customer?.toString() === uid) return true;
  if (booking.provider?.toString() === uid) return true;
  if (booking.assignedStaff?.toString() === uid) return true;
  return false;
};

const LAN_ORIGIN_REGEX =
  /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(:\d+)?$/i;

export const initSocket = (server) => {
  io = new Server(server, {
    cors: {
      origin: (origin, callback) => {
        if (
          !origin ||
          origin === (process.env.CLIENT_URL || 'http://localhost:5173') ||
          LAN_ORIGIN_REGEX.test(origin) ||
          process.env.NODE_ENV !== 'production'
        ) {
          return callback(null, true);
        }
        return callback(new Error('Not allowed by Socket CORS'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    },
  });

  // Authenticate sockets via JWT (auth.token or cookie)
  io.use(async (socket, next) => {
    try {
      const cookieToken = parseCookies(socket.handshake.headers?.cookie || '').accessToken;
      const headerAuth = socket.handshake.headers?.authorization?.replace('Bearer ', '');
      const token = socket.handshake.auth?.token || headerAuth || cookieToken;

      if (!token) {
        socket.user = null;
        return next();
      }

      const decoded = jwt.verify(
        token,
        process.env.JWT_ACCESS_SECRET || 'smart_service_access_secret_key_12345!'
      );
      const user = await User.findById(decoded._id).select('_id role email name employerProvider').lean();
      socket.user = user || null;
      return next();
    } catch {
      socket.user = null;
      return next();
    }
  });

  io.on('connection', (socket) => {
    if (socket.user?._id) {
      socket.join(`user_${socket.user._id.toString()}`);
      if (socket.user.role === 'admin') {
        socket.join('admin_room');
      }
    }

    socket.on('join_user_room', (userId) => {
      if (!userId) return;
      if (socket.user && socket.user._id.toString() !== String(userId) && socket.user.role !== 'admin') {
        return;
      }
      socket.join(`user_${userId}`);
    });

    socket.on('join_admin_room', () => {
      if (socket.user && socket.user.role !== 'admin') return;
      socket.join('admin_room');
    });

    socket.on('join_booking_room', async (bookingId, ack) => {
      try {
        if (!socket.user || !bookingId) {
          ack?.({ ok: false, message: 'Authentication required to track booking' });
          return;
        }
        const booking = await Booking.findById(bookingId).select('customer provider assignedStaff status');
        if (!booking || !canAccessBooking(socket.user, booking)) {
          ack?.({ ok: false, message: 'Not authorized to join this booking room' });
          return;
        }
        socket.join(`booking_${bookingId}`);
        ack?.({ ok: true });
      } catch (err) {
        ack?.({ ok: false, message: err.message });
      }
    });

    socket.on('leave_booking_room', (bookingId) => {
      if (bookingId) socket.leave(`booking_${bookingId}`);
    });

    socket.on('staff_location_update', async ({ bookingId, lat, lng }, ack) => {
      try {
        if (!socket.user || !bookingId || typeof lat !== 'number' || typeof lng !== 'number') {
          ack?.({ ok: false, message: 'Invalid location payload' });
          return;
        }
        const booking = await Booking.findById(bookingId);
        if (!booking) {
          ack?.({ ok: false, message: 'Booking not found' });
          return;
        }
        const isAssignedStaff = booking.assignedStaff?.toString() === socket.user._id.toString();
        if (!isAssignedStaff && socket.user.role !== 'admin') {
          ack?.({ ok: false, message: 'Only assigned staff can share live location' });
          return;
        }
        const activeTrackingStatuses = ['on_the_way', 'arrived', 'in_progress'];
        if (!activeTrackingStatuses.includes(booking.status)) {
          ack?.({ ok: false, message: 'Location sharing is only active during an active job' });
          return;
        }

        booking.liveLocation = {
          lat,
          lng,
          updatedAt: new Date(),
          isSharing: true,
        };
        await booking.save();

        const payload = {
          bookingId: booking._id.toString(),
          lat,
          lng,
          updatedAt: booking.liveLocation.updatedAt,
          isSharing: true,
          status: booking.status,
        };

        io.to(`booking_${bookingId}`).emit('booking:location', payload);
        io.to(`user_${booking.customer.toString()}`).emit('booking:location', payload);
        io.to(`user_${booking.provider.toString()}`).emit('booking:location', payload);
        io.to('admin_room').emit('booking:location', payload);
        ack?.({ ok: true, payload });
      } catch (err) {
        ack?.({ ok: false, message: err.message });
      }
    });

    socket.on('stop_location_sharing', async ({ bookingId }) => {
      try {
        if (!socket.user || !bookingId) return;
        const booking = await Booking.findById(bookingId);
        if (!booking) return;
        if (
          booking.assignedStaff?.toString() !== socket.user._id.toString() &&
          socket.user.role !== 'admin'
        ) {
          return;
        }
        booking.liveLocation = { lat: null, lng: null, updatedAt: new Date(), isSharing: false };
        await booking.save();
        io.to(`booking_${bookingId}`).emit('booking:location_stopped', { bookingId });
      } catch {
        // ignore
      }
    });

    socket.on('disconnect', () => {});
  });

  return io;
};

export const getIO = () => io;

export const emitToUser = (userId, eventName, data) => {
  if (io && userId) {
    io.to(`user_${userId}`).emit(eventName, data);
  }
};

export const emitToBooking = (bookingId, eventName, data) => {
  if (io && bookingId) {
    io.to(`booking_${bookingId}`).emit(eventName, data);
  }
};

export const emitToAdmin = (eventName, data) => {
  if (io) {
    io.to('admin_room').emit(eventName, data);
  }
};

export const broadcastEvent = (eventName, data) => {
  if (io) {
    io.emit(eventName, data);
  }
};
