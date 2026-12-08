import axios from 'axios';

const baseURL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL,
  timeout: 30000,
  // Send the httpOnly refresh-token cookie on cross-site requests.
  withCredentials: true
});

// Attach the short-lived access token from localStorage to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('cr_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

const clearSession = () => {
  localStorage.removeItem('cr_token');
  localStorage.removeItem('cr_user');
};

const redirectToLogin = () => {
  if (window.location.pathname !== '/login') {
    window.location.href = '/login';
  }
};

const isAuthEndpoint = (url = '') =>
  url.includes('/auth/login') ||
  url.includes('/auth/register') ||
  url.includes('/auth/refresh') ||
  url.includes('/auth/logout');

// Single-flight refresh so parallel 401s trigger only one refresh call.
let refreshPromise = null;

const refreshAccessToken = () => {
  if (!refreshPromise) {
    refreshPromise = axios
      .post(`${baseURL}/auth/refresh`, {}, { withCredentials: true })
      .then((res) => res.data)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
};

// On a 401, try to transparently refresh the access token once, then retry.
api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const original = err.config;
    const status = err.response && err.response.status;
    const url = original && original.url ? original.url : '';

    if (status === 401 && original && !original._retry && !isAuthEndpoint(url)) {
      original._retry = true;
      try {
        const data = await refreshAccessToken();
        if (data && data.token) {
          localStorage.setItem('cr_token', data.token);
          if (data.user) localStorage.setItem('cr_user', JSON.stringify(data.user));
          original.headers = original.headers || {};
          original.headers.Authorization = `Bearer ${data.token}`;
          return api(original);
        }
        clearSession();
        redirectToLogin();
      } catch (refreshErr) {
        clearSession();
        redirectToLogin();
        return Promise.reject(refreshErr);
      }
    }

    return Promise.reject(err);
  }
);

export default api;
