import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:3000",
  withCredentials: true,
});

const authApi = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:3000",
  withCredentials: true,
});

let refreshRequest;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const request = error.config;
    const requestUrl = request?.url || "";
    const isAuthRequest = /\/auth\/(login|signup|logout|refresh|forgotPassword|resetPassword)/i.test(requestUrl);

    if (error.response?.status !== 401 || !request || request._retried || isAuthRequest) {
      return Promise.reject(error);
    }

    request._retried = true;
    try {
      refreshRequest ??= authApi.post("/auth/refresh").finally(() => {
        refreshRequest = undefined;
      });
      await refreshRequest;
      return api(request);
    } catch (refreshError) {
      return Promise.reject(refreshError);
    }
  },
);

export default api;
