import { networkProgress } from './networkProgress.js';

const TOKEN_STORAGE_KEY = 'mozhify_token';
const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export const getStoredToken = () => localStorage.getItem(TOKEN_STORAGE_KEY) || '';

export const setStoredToken = (token) => {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
};

export class ApiRequestError extends Error {
  constructor(message, status, details) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.details = details;
  }
}

export const apiRequest = async (path, options = {}) => {
  const { method = 'GET', body, token, headers = {} } = options;
  const authToken = token ?? getStoredToken();

  networkProgress.start();
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...headers,
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new ApiRequestError(
        data?.message || `Request failed (${response.status})`,
        response.status,
        data?.details
      );
    }

    return data;
  } finally {
    networkProgress.done();
  }
};

export const authApi = {
  register: (payload) =>
    apiRequest('/api/auth/register', { method: 'POST', body: payload }),
  login: (payload) =>
    apiRequest('/api/auth/login', { method: 'POST', body: payload }),
  me: (token) => apiRequest('/api/auth/me', { token }),
  updateProfile: (payload) =>
    apiRequest('/api/users/profile', { method: 'PATCH', body: payload }),
  completeAdGate: () =>
    apiRequest('/api/users/complete-ad-gate', { method: 'POST' }),
};

export const reviewsApi = {
  create: (payload) =>
    apiRequest('/api/reviews', { method: 'POST', body: payload }),
};

export const reportsApi = {
  create: (payload) =>
    apiRequest('/api/reports', { method: 'POST', body: payload }),
};

export const sessionsApi = {
  save: (payload) =>
    apiRequest('/api/sessions', { method: 'POST', body: payload }),
  history: ({ page = 1, limit = 10 } = {}) =>
    apiRequest(`/api/sessions/history?page=${page}&limit=${limit}`),
  detail: (sessionId) => apiRequest(`/api/sessions/${sessionId}`),
};
