import { create } from "zustand";
import { api, setToken, getToken } from "../api/client";

type Teacher = {
  id: number;
  name: string;
  subject: string;
  role: "teacher" | "admin";
};

type AuthState = {
  teacher: Teacher | null;
  isLoading: boolean;
  login: (loginId: string, password: string) => Promise<void>;
  logout: () => void;
  loadUser: () => Promise<void>;
};

export const useAuthStore = create<AuthState>((set) => ({
  teacher: null,
  isLoading: true,

  login: async (loginId, password) => {
    const res = await api<{ token: string; teacher: Teacher }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ login_id: loginId, password }),
    });
    setToken(res.token);
    set({ teacher: res.teacher });
  },

  logout: () => {
    setToken(null);
    set({ teacher: null });
  },

  loadUser: async () => {
    const token = getToken();
    if (!token) {
      set({ isLoading: false });
      return;
    }
    try {
      const teacher = await api<Teacher>("/auth/me");
      set({ teacher, isLoading: false });
    } catch {
      setToken(null);
      set({ teacher: null, isLoading: false });
    }
  },
}));
