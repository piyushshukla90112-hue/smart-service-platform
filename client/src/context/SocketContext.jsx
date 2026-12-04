import React, { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import API from '../services/api';
import { queryClient, invalidateBookingQueries } from '../lib/queryClient';

const SocketContext = createContext();

export const SocketProvider = ({ children }) => {
  const { user } = useAuth();
  const [socket, setSocket] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toastAlert, setToastAlert] = useState(null);

  const fetchNotifications = async () => {
    if (!user) return;
    try {
      const res = await API.get('/notifications', { silentError: true });
      if (res.data.success) {
        setNotifications(res.data.data.notifications);
        setUnreadCount(res.data.data.unreadCount);
      }
    } catch {
      // silent background poll
    }
  };

  useEffect(() => {
    if (!user) {
      return undefined;
    }

    let cancelled = false;
    const loadNotifications = async () => {
      try {
        const res = await API.get('/notifications', { silentError: true });
        if (!cancelled && res.data.success) {
          setNotifications(res.data.data.notifications);
          setUnreadCount(res.data.data.unreadCount);
        }
      } catch {
        // silent background poll
      }
    };

    loadNotifications();

    const token = localStorage.getItem('accessToken');
    const socketUrl = import.meta.env.VITE_SOCKET_URL || window.location.origin;
    const newSocket = io(socketUrl, {
      withCredentials: true,
      auth: { token },
    });

    newSocket.on('connect', () => {
      newSocket.emit('join_user_room', user._id);
      if (user.role === 'admin') {
        newSocket.emit('join_admin_room');
      }
    });

    newSocket.on('new_notification', (notification) => {
      setNotifications((prev) => [notification, ...prev]);
      setUnreadCount((prev) => prev + 1);
      setToastAlert(notification);
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      setTimeout(() => setToastAlert(null), 5000);
    });

    newSocket.on('customer_registered', (data) => {
      loadNotifications();
      queryClient.invalidateQueries({ queryKey: ['admin'] });
      if (user.role === 'admin') {
        setToastAlert({
          title: 'New Customer Registered',
          message: data.message || `New customer registered: ${data.user?.name}`,
          link: '/dashboard/admin?tab=customers',
        });
        setTimeout(() => setToastAlert(null), 5000);
      }
    });

    newSocket.on('provider_application', (data) => {
      loadNotifications();
      queryClient.invalidateQueries({ queryKey: ['admin'] });
      if (user.role === 'admin') {
        setToastAlert({
          title: 'New Provider Application',
          message: data.message || `New provider application: ${data.profile?.businessName || data.user?.name}`,
          link: '/dashboard/admin?tab=providers',
        });
        setTimeout(() => setToastAlert(null), 5000);
      }
    });

    const handleBookingEvent = () => {
      loadNotifications();
      invalidateBookingQueries();
    };

    newSocket.on('booking:new', handleBookingEvent);
    newSocket.on('new_booking', handleBookingEvent);
    newSocket.on('booking:status', handleBookingEvent);
    newSocket.on('booking_updated', handleBookingEvent);
    newSocket.on('staff:assigned', handleBookingEvent);
    newSocket.on('staff:declined', handleBookingEvent);

    newSocket.on('provider:registered', () => {
      queryClient.invalidateQueries({ queryKey: ['services'] });
      queryClient.invalidateQueries({ queryKey: ['categories'] });
    });

    newSocket.on('category:updated', () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      queryClient.invalidateQueries({ queryKey: ['services'] });
    });

    const timer = setTimeout(() => setSocket(newSocket), 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      newSocket.disconnect();
      setSocket(null);
      setNotifications([]);
      setUnreadCount(0);
    };
  }, [user?._id, user?.role]);

  const markAsRead = async (id) => {
    try {
      await API.put(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      // handled globally
    }
  };

  const markAllAsRead = async () => {
    try {
      await API.put('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      // handled globally
    }
  };

  return (
    <SocketContext.Provider
      value={{
        socket,
        notifications,
        unreadCount,
        toastAlert,
        dismissToast: () => setToastAlert(null),
        markAsRead,
        markAllAsRead,
        refreshNotifications: fetchNotifications,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => useContext(SocketContext);
