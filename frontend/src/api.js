import axios from "axios";
import { notifyToast } from "./components/ui/Toast";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000",
  headers: {
    "Content-Type": "application/json",
  },
});

let isHandlingAuthRedirect = false;

export function parseJwtExp(token) {
  try {
    const payload = JSON.parse(atob(token.split(".")[1]));
    return payload.exp || null;
  } catch {
    return null;
  }
}

export function isTokenExpired(token) {
  const exp = parseJwtExp(token);
  if (!exp) return false;
  return Date.now() >= exp * 1000;
}

function handleSessionExpired() {
  if (isHandlingAuthRedirect) return;
  isHandlingAuthRedirect = true;

  const currentPath = window.location.pathname + window.location.search;
  if (currentPath !== "/login" && currentPath !== "/register") {
    sessionStorage.setItem("returnTo", currentPath);
  }

  localStorage.removeItem("token");
  localStorage.removeItem("user");
  notifyToast("Session expired, please sign in again", "error");

  if (window.location.pathname !== "/login") {
    window.location.href = "/login";
  }

  setTimeout(() => {
    isHandlingAuthRedirect = false;
  }, 1500);
}

// Request interceptor: attach JWT and check client-side expiration
api.interceptors.request.use(
  (config) => {
    const isAuthEndpoint =
      config.url?.includes("/auth/login") || config.url?.includes("/auth/register");

    const token = localStorage.getItem("token");
    if (token && !isAuthEndpoint) {
      if (isTokenExpired(token)) {
        handleSessionExpired();
        return Promise.reject(new axios.Cancel("Token expired"));
      }
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor: handle 401 Unauthorized globally
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const requestUrl = error.config?.url || "";

    // Skip redirect loop for login/register itself
    if (status === 401 && !requestUrl.includes("/auth/login")) {
      handleSessionExpired();
    }
    return Promise.reject(error);
  }
);

export default api;
