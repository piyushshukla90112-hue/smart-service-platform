import mongoose from 'mongoose';

const availabilitySchema = new mongoose.Schema(
  {
    provider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    weeklySchedule: [
      {
        dayOfWeek: {
          type: Number, // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
          required: true,
        },
        isAvailable: {
          type: Boolean,
          default: true,
        },
        startTime: {
          type: String, // e.g. "09:00"
          default: "09:00",
        },
        endTime: {
          type: String, // e.g. "17:00"
          default: "17:00",
        },
        slotDuration: {
          type: Number, // in minutes
          default: 60,
        },
      },
    ],
    dateOverrides: [
      {
        date: {
          type: String, // YYYY-MM-DD
          required: true,
        },
        isAvailable: {
          type: Boolean,
          default: false,
        },
        reason: {
          type: String,
          default: "",
        },
      },
    ],
    bufferTime: {
      type: Number,
      default: 15, // buffer minutes between slots
    },
  },
  { timestamps: true }
);

export const Availability = mongoose.model('Availability', availabilitySchema);
