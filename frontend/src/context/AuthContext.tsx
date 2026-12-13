import React, { createContext, useContext, useState } from "react";
import {
  apiRequest,
  clearStoredSession,
  getStoredTokens,
  getStoredUser,
  LoginResponse,
  setStoredSession,
  UserProfile,
} from "../api/client";

interface AuthContextValue {
  user: UserProfile | null;
  isMsp: boolean;
  login: (email: string, password: string) => Promise<LoginResponse>;
  verifyMfa: (mfaToken: string, code: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(() => getStoredUser());

  const login = async (email: string, password: string): Promise<LoginResponse> => {
    const res = await apiRequest<LoginResponse>(
      "/auth/login",
      { method: "POST", body: JSON.stringify({ email, password }) },
      false,
    );
    if (!res.mfa_required && res.access_token && res.refresh_token && res.user) {
      setStoredSession(res.access_token, res.refresh_token, res.user);
      setUser(res.user);
    }
    return res;
  };

  const verifyMfa = async (mfaToken: string, code: string): Promise<void> => {
    const res = await apiRequest<LoginResponse>(
      "/auth/mfa/verify",
      { method: "POST", body: JSON.stringify({ mfa_token: mfaToken, code }) },
      false,
    );
    if (res.access_token && res.refresh_token && res.user) {
      setStoredSession(res.access_token, res.refresh_token, res.user);
      setUser(res.user);
    }
  };

  const refreshProfile = async (): Promise<void> => {
    const profile = await apiRequest<UserProfile>("/auth/me");
    const { accessToken, refreshToken } = getStoredTokens();
    if (accessToken && refreshToken) {
      setStoredSession(accessToken, refreshToken, profile);
    }
    setUser(profile);
  };

  const logout = async (): Promise<void> => {
    const { refreshToken } = getStoredTokens();
    try {
      if (refreshToken) {
        await apiRequest("/auth/logout", {
          method: "POST",
          body: JSON.stringify({ refresh_token: refreshToken }),
        });
      }
    } catch {
      // clear local session even if token already expired
    } finally {
      clearStoredSession();
      setUser(null);
    }
  };

  const isMsp = user?.role === "msp_admin" || user?.role === "msp_technician";

  return (
    <AuthContext.Provider value={{ user, isMsp, login, verifyMfa, refreshProfile, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
