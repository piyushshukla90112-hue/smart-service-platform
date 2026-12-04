import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

let errorToastListener = null;

export const registerApiErrorListener = (listener) => {
  errorToastListener = listener;
  return () => {
    if (errorToastListener === listener) {
      errorToastListener = null;
    }
  };
};

/**
 * Normalizes backend ApiError / validation responses into { message, fieldErrors }.
 */
export const extractApiError = (error) => {
  const data = error?.response?.data;
  const message = data?.message || error?.message || 'Something went wrong. Please try again.';
  const fieldErrors = {};

  if (Array.isArray(data?.errors)) {
    for (const item of data.errors) {
      if (item && typeof item === 'object' && item.field) {
        fieldErrors[item.field] = item.message || message;
      }
    }
  }

  return { message, fieldErrors, statusCode: error?.response?.status || 500 };
};

const API = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

API.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('accessToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    if (config.data instanceof FormData) {
      delete config.headers['Content-Type'];
    }
    return config;
  },
  (error) => Promise.reject(error)
);

API.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config || {};
    const status = error.response?.status;

    if (
      status === 401 &&
      !originalRequest._retry &&
      !originalRequest.url?.includes('/auth/login') &&
      !originalRequest.url?.includes('/auth/refresh-token') &&
      !originalRequest.url?.includes('/auth/me')
    ) {
      originalRequest._retry = true;
      try {
        const refreshRes = await API.post('/auth/refresh-token');
        if (refreshRes.data?.success && refreshRes.data?.data?.accessToken) {
          localStorage.setItem('accessToken', refreshRes.data.data.accessToken);
          originalRequest.headers = originalRequest.headers || {};
          originalRequest.headers.Authorization = `Bearer ${refreshRes.data.data.accessToken}`;
          return API(originalRequest);
        }
      } catch {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('user');
      }
    }

    // Trigger global error toast unless caller explicitly opted out via config.silentError
    if (!originalRequest.silentError && errorToastListener) {
      const isExpected401 = status === 401 && originalRequest.url?.includes('/auth/me');
      if (!isExpected401) {
        const { message } = extractApiError(error);
        errorToastListener(message);
      }
    }

    return Promise.reject(error);
  }
);

export default API;
