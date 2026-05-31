import { create } from 'zustand';
import type { Identity, OnlineUser } from '../types';

interface ChatAppState {
  identity: Identity | null;
  onlineUsers: OnlineUser[];
  typingUsers: string[];
  mutedUsers: string[];
  isDarkMode: boolean;
  setIdentity: (identity: Identity | null) => void;
  addOnlineUser: (user: OnlineUser) => void;
  removeOnlineUser: (id: string) => void;
  updateOnlineUserStatus: (id: string, status: string) => void;
  addTypingUser: (id: string) => void;
  removeTypingUser: (id: string) => void;
  muteUser: (userId: string) => void;
  toggleDarkMode: () => void;
  setDarkMode: (isDark: boolean) => void;
}

export const useChatStore = create<ChatAppState>((set) => ({
  identity: null,
  onlineUsers: [],
  typingUsers: [],
  mutedUsers: [],
  isDarkMode: false,

  setIdentity: (identity) => set({ identity }),
  addOnlineUser: (user) => set((state) => {
    if (state.onlineUsers.some((u) => u.id === user.id)) return state;
    return { onlineUsers: [...state.onlineUsers, user] };
  }),
  removeOnlineUser: (id) => set((state) => ({
    onlineUsers: state.onlineUsers.filter((u) => u.id !== id),
  })),
  updateOnlineUserStatus: (id, status) => set((state) => ({
    onlineUsers: state.onlineUsers.map((u) =>
      u.id === id ? { ...u, status } : u
    ),
  })),
  addTypingUser: (id) => set((state) => {
    if (state.typingUsers.includes(id)) return state;
    return { typingUsers: [...state.typingUsers, id] };
  }),
  removeTypingUser: (id) => set((state) => ({
    typingUsers: state.typingUsers.filter((uid) => uid !== id),
  })),
  muteUser: (userId) => set((state) => {
    if (state.mutedUsers.includes(userId)) return state;
    return { mutedUsers: [...state.mutedUsers, userId] };
  }),
  toggleDarkMode: () => set((state) => ({ isDarkMode: !state.isDarkMode })),
  setDarkMode: (isDark) => set({ isDarkMode: isDark }),
}));
