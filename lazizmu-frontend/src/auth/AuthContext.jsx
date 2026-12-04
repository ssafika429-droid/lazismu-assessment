import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthContext } from "./auth";
import {
  authService,
  getApiErrorMessage,
  requestCsrfCookie,
} from "../services/api";

const supportedRoles = new Set(["sda", "kadiv", "manager"]);

function normalizeUser(responseData) {
  const body = responseData?.data ?? responseData;
  const user = body?.user ?? body;
  const role =
    typeof user?.role === "string"
      ? user.role.toLowerCase()
      : user?.role?.name?.toLowerCase();

  if (!user || !supportedRoles.has(role)) {
    throw new Error("Respons profil tidak berisi pengguna dengan role yang didukung.");
  }

  return { ...user, role };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState("checking");
  const [authError, setAuthError] = useState("");

  const refreshSession = useCallback(async () => {
    setStatus("checking");
    setAuthError("");
    try {
      const response = await authService.me();
      const authenticatedUser = normalizeUser(response.data);
      setUser(authenticatedUser);
      setStatus("authenticated");
      return authenticatedUser;
    } catch (error) {
      setUser(null);
      if (error.response?.status === 401) {
        setStatus("unauthenticated");
        return null;
      }

      setStatus("error");
      setAuthError(getApiErrorMessage(error, "Gagal memeriksa sesi pengguna."));
      return null;
    }
  }, []);

  useEffect(() => {
    const requestId = window.setTimeout(() => refreshSession(), 0);
    return () => window.clearTimeout(requestId);
  }, [refreshSession]);

  const login = useCallback(async ({ username, password }) => {
    setAuthError("");
    setStatus("checking");
    try {
      const identifierField = import.meta.env.VITE_AUTH_IDENTIFIER_FIELD || "email";
      await requestCsrfCookie();
      await authService.login({
        [identifierField]: username.trim(),
        password,
      });

      const response = await authService.me();
      const authenticatedUser = normalizeUser(response.data);
      setUser(authenticatedUser);
      setStatus("authenticated");
      return authenticatedUser;
    } catch (error) {
      setUser(null);
      setStatus("unauthenticated");
      setAuthError(getApiErrorMessage(error, "Login gagal."));
      throw error;
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      setUser(null);
      setStatus("unauthenticated");
      setAuthError("");
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      status,
      authError,
      login,
      logout,
      refreshSession,
    }),
    [user, status, authError, login, logout, refreshSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
