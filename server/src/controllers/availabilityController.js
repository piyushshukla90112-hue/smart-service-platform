import { Availability } from '../models/Availability.js';
import { Service } from '../models/Service.js';
import { ApiError } from '../utils/apiError.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { getAvailableSlotsForDate, findNextAvailableSlot } from '../services/availabilityService.js';

export const getAvailableSlots = asyncHandler(async (req, res) => {
  const { id: serviceId } = req.params;
  const { date } = req.query;

  if (!date) {
    throw new ApiError(400, 'Please specify target date (YYYY-MM-DD)');
  }

  const service = await Service.findById(serviceId);
  if (!service) {
    throw new ApiError(404, 'Service not found');
  }

  const slots = await getAvailableSlotsForDate(service.provider, serviceId, date);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        date,
        serviceId,
        providerId: service.provider,
        slots,
      },
      'Available time slots fetched'
    )
  );
});

export const getNextAvailableSlot = asyncHandler(async (req, res) => {
  const { id: serviceId } = req.params;
  const startDateStr = req.query.startDate || new Date().toISOString().split('T')[0];

  const service = await Service.findById(serviceId);
  if (!service) {
    throw new ApiError(404, 'Service not found');
  }

  const nextSlot = await findNextAvailableSlot(service.provider, serviceId, startDateStr);

  if (!nextSlot) {
    return res.status(200).json(
      new ApiResponse(200, { nextSlot: null }, 'No upcoming slots available in the next 14 days')
    );
  }

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        nextSlot,
      },
      'Next available slot found'
    )
  );
});

export const getProviderAvailability = asyncHandler(async (req, res) => {
  let availability = await Availability.findOne({ provider: req.user._id });

  if (!availability) {
    // Generate default weekly schedule if none exists
    const defaultSchedule = [0, 1, 2, 3, 4, 5, 6].map((day) => ({
      dayOfWeek: day,
      isAvailable: day !== 0, // Closed on Sundays by default
      startTime: '09:00',
      endTime: '17:00',
      slotDuration: 60,
    }));

    availability = await Availability.create({
      provider: req.user._id,
      weeklySchedule: defaultSchedule,
      bufferTime: 15,
      dateOverrides: [],
    });
  }

  return res.status(200).json(new ApiResponse(200, availability, 'Provider availability settings retrieved'));
});

export const updateProviderAvailability = asyncHandler(async (req, res) => {
  const { weeklySchedule, dateOverrides, bufferTime } = req.body;

  let availability = await Availability.findOne({ provider: req.user._id });

  if (!availability) {
    availability = new Availability({ provider: req.user._id });
  }

  if (weeklySchedule) availability.weeklySchedule = weeklySchedule;
  if (dateOverrides) availability.dateOverrides = dateOverrides;
  if (bufferTime !== undefined) availability.bufferTime = bufferTime;

  await availability.save();

  return res.status(200).json(
    new ApiResponse(200, availability, 'Availability schedule updated successfully')
  );
});
