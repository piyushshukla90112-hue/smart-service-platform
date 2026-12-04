import { Availability } from '../models/Availability.js';
import { Booking } from '../models/Booking.js';
import { Service } from '../models/Service.js';

// Helper: parse HH:mm to minutes from midnight
const timeToMins = (timeStr) => {
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
};

// Helper: format minutes from midnight to HH:mm
const minsToTime = (mins) => {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
};

export const getAvailableSlotsForDate = async (providerId, serviceId, targetDateStr) => {
  // Find service to know duration
  const service = await Service.findById(serviceId);
  const durationMins = service ? service.duration : 60;

  // Find provider availability configuration
  const availability = await Availability.findOne({ provider: providerId });

  // Default schedule if no custom availability set
  let startTimeMins = timeToMins('09:00');
  let endTimeMins = timeToMins('17:00');
  let bufferMins = 15;

  const targetDateObj = new Date(targetDateStr);
  const dayOfWeek = targetDateObj.getDay(); // 0-6

  if (availability) {
    bufferMins = availability.bufferTime || 15;

    // Check date override first
    const override = availability.dateOverrides.find((o) => o.date === targetDateStr);
    if (override) {
      if (!override.isAvailable) {
        return [];
      }
    } else {
      // Check weekly schedule
      const dayConfig = availability.weeklySchedule.find((w) => w.dayOfWeek === dayOfWeek);
      if (dayConfig) {
        if (!dayConfig.isAvailable) {
          return [];
        }
        startTimeMins = timeToMins(dayConfig.startTime);
        endTimeMins = timeToMins(dayConfig.endTime);
      }
    }
  }

  // Query active bookings on targetDateStr
  const existingBookings = await Booking.find({
    provider: providerId,
    date: targetDateStr,
    status: { $nin: ['cancelled', 'rejected'] },
  });

  const bookedRanges = existingBookings.map((b) => ({
    start: timeToMins(b.startTime),
    end: timeToMins(b.endTime),
  }));

  const slots = [];
  let currentStart = startTimeMins;

  while (currentStart + durationMins <= endTimeMins) {
    const currentEnd = currentStart + durationMins;

    // Check overlap with existing bookings
    const isOverlap = bookedRanges.some(
      (b) => currentStart < b.end && currentEnd > b.start
    );

    slots.push({
      startTime: minsToTime(currentStart),
      endTime: minsToTime(currentEnd),
      isBooked: isOverlap,
    });

    currentStart += durationMins + bufferMins;
  }

  return slots;
};

export const findNextAvailableSlot = async (providerId, serviceId, startDateStr) => {
  const current = new Date(startDateStr);

  for (let i = 0; i < 14; i++) { // check up to 14 days ahead
    const dateStr = current.toISOString().split('T')[0];
    const slots = await getAvailableSlotsForDate(providerId, serviceId, dateStr);
    const freeSlot = slots.find((s) => !s.isBooked);
    if (freeSlot) {
      return {
        date: dateStr,
        slot: freeSlot,
      };
    }
    current.setDate(current.getDate() + 1);
  }

  return null;
};
