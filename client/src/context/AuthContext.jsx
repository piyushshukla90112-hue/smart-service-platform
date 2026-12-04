import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import API from '../services/api';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [providerProfile, setProviderProfile] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('accessToken')));

  const fetchCurrentUser = useCallback(async () => {
    const token = localStorage.getItem('accessToken');
    if (!token) {
      setUser(null);
      setProviderProfile(null);
      setLoading(false);
      return;
    }
    try {
      const res = await API.get('/auth/me');
      if (res.data.success) {
        setUser(res.data.data.user);
        setProviderProfile(res.data.data.providerProfile || null);
      }
    } catch {
      setUser(null);
      setProviderProfile(null);
      localStorage.removeItem('accessToken');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const token = localStorage.getItem('accessToken');
    if (!token) {
      return undefined;
    }
    API.get('/auth/me')
      .then((res) => {
        if (active && res.data.success) {
          setUser(res.data.data.user);
          setProviderProfile(res.data.data.providerProfile || null);
        }
      })
      .catch(() => {
        if (active) {
          setUser(null);
          setProviderProfile(null);
          localStorage.removeItem('accessToken');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const login = async (email, password) => {
    const res = await API.post('/auth/login', { email, password });
    if (res.data.success) {
      const { user, accessToken } = res.data.data;
      localStorage.setItem('accessToken', accessToken);
      setUser(user);
      await fetchCurrentUser();
      return res.data;
    }
  };

  const register = async (formData, config = {}) => {
    const res = await API.post('/auth/register', formData, config);
    if (res.data.success) {
      const { user, accessToken } = res.data.data;
      localStorage.setItem('accessToken', accessToken);
      setUser(user);
      await fetchCurrentUser();
      return res.data;
    }
  };

  const logout = async () => {
    try {
      await API.post('/auth/logout');
    } catch {
      // ignore logout errors
    } finally {
      localStorage.removeItem('accessToken');
      setUser(null);
      setProviderProfile(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        providerProfile,
        loading,
        login,
        register,
        logout,
        refetchUser: fetchCurrentUser,
        updateUser: (updatedUser) => setUser((prev) => ({ ...prev, ...updatedUser })),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
