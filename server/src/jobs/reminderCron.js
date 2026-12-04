import cron from 'node-cron';
import { Booking } from '../models/Booking.js';
import { Notification } from '../models/Notification.js';
import { emitToUser } from '../services/socketService.js';
import { sendEmail } from '../services/emailService.js';

export const startReminderCron = () => {
  console.log('⏰ Starting Automated Booking Reminder Cron Job (runs every 15 mins)...');

  cron.schedule('*/15 * * * *', async () => {
    try {
      console.log('🔍 Checking for upcoming bookings needing reminders...');
      const now = new Date();
      const todayStr = now.toISOString().split('T')[0];

      // Find confirmed bookings for today or tomorrow
      const bookings = await Booking.find({
        status: 'confirmed',
        date: { $gte: todayStr },
      })
        .populate('customer', 'name email')
        .populate('provider', 'name email')
        .populate('service', 'title');

      for (const booking of bookings) {
        // Construct booking Date object
        const bookingDateTimeStr = `${booking.date}T${booking.startTime}:00`;
        const bookingTime = new Date(bookingDateTimeStr);

        const diffInMs = bookingTime.getTime() - now.getTime();
        const diffInHours = diffInMs / (1000 * 60 * 60);

        let reminderType = null;
        let title = '';
        let message = '';

        if (diffInHours > 23 && diffInHours <= 25) {
          reminderType = '24h';
          title = 'Upcoming Service Tomorrow! ⏰';
          message = `Reminder: Your booking #${booking.bookingNumber} for ${booking.service?.title} is scheduled for tomorrow at ${booking.startTime}.`;
        } else if (diffInHours > 0.5 && diffInHours <= 1.5) {
          reminderType = '1h';
          title = 'Service Starting Soon! 🚨';
          message = `Reminder: Your booking #${booking.bookingNumber} for ${booking.service?.title} starts in 1 hour at ${booking.startTime}.`;
        }

        if (reminderType) {
          // Check if reminder already created to prevent spam
          const existingNotif = await Notification.findOne({
            recipient: booking.customer._id,
            type: 'booking_reminder',
            message: { $regex: booking.bookingNumber },
            title: title,
          });

          if (!existingNotif) {
            // Create notification record
            const notif = await Notification.create({
              recipient: booking.customer._id,
              sender: booking.provider._id,
              type: 'booking_reminder',
              title,
              message,
              link: `/dashboard/customer?booking=${booking._id}`,
            });

            // Socket emit
            emitToUser(booking.customer._id.toString(), 'new_notification', notif);

            // Send email
            await sendEmail({
              to: booking.customer.email,
              subject: title,
              text: message,
              html: `
                <div style="font-family: sans-serif; padding: 20px;">
                  <h2>${title}</h2>
                  <p>Hello ${booking.customer.name},</p>
                  <p>${message}</p>
                  <p><strong>Service:</strong> ${booking.service?.title}</p>
                  <p><strong>Date & Time:</strong> ${booking.date} at ${booking.startTime}</p>
                  <br/>
                  <p>Thank you for choosing Smart Service Management!</p>
                </div>
              `,
            });
          }
        }
      }
    } catch (error) {
      console.error('Error executing reminder cron:', error);
    }
  });
};
