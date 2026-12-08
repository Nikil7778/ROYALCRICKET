import React, { createContext, useContext, useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { apiFetch, getStoredToken, setStoredToken, SOCKET_URL } from '../lib/api';
import { soundEngine } from '../lib/sound';
import { UserSession } from '../types';

interface SessionContextValue {
  user: UserSession | null;
  loading: boolean;
  socket: Socket | null;
  muted: boolean;
  toggleMute: () => void;
  ensureSession: (displayName?: string, adminKey?: string) => Promise<UserSession>;
  updateProfile: (displayName: string) => Promise<UserSession>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [muted, setMuted] = useState(soundEngine.isMuted());

  const connectSocket = (token: string) => {
    setSocket((prev) => {
      if (prev) prev.disconnect();
      const s = io(SOCKET_URL || '/', {
        auth: { sessionToken: token },
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1000,
        withCredentials: true,
      });
      return s;
    });
  };

  const ensureSession = async (displayName?: string, adminKey?: string): Promise<UserSession> => {
    const res = await apiFetch<{ user: UserSession }>('/api/auth/session', {
      method: 'POST',
      body: JSON.stringify({ displayName, adminKey }),
    });
    setStoredToken(res.user.sessionToken);
    setUser(res.user);
    connectSocket(res.user.sessionToken);
    return res.user;
  };

  const updateProfile = async (displayName: string) => {
    return ensureSession(displayName);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const token = getStoredToken();
        if (token) {
          const res = await apiFetch<{ user: UserSession }>('/api/auth/me');
          if (!cancelled) {
            setUser(res.user);
            connectSocket(res.user.sessionToken);
          }
        } else {
          const res = await apiFetch<{ user: UserSession }>('/api/auth/session', {
            method: 'POST',
            body: JSON.stringify({}),
          });
          if (!cancelled) {
            setStoredToken(res.user.sessionToken);
            setUser(res.user);
            connectSocket(res.user.sessionToken);
          }
        }
      } catch {
        try {
          const res = await apiFetch<{ user: UserSession }>('/api/auth/session', {
            method: 'POST',
            body: JSON.stringify({}),
          });
          if (!cancelled) {
            setStoredToken(res.user.sessionToken);
            setUser(res.user);
            connectSocket(res.user.sessionToken);
          }
        } catch {
          // Backend might still be starting
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const toggleMute = () => {
    setMuted(soundEngine.toggleMute());
  };

  return (
    <SessionContext.Provider
      value={{ user, loading, socket, muted, toggleMute, ensureSession, updateProfile }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used within SessionProvider');
  return ctx;
}

