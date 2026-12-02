import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from './auth';

export interface RealtimeEvent {
  type: string;
  payload?: Record<string, unknown>;
  timestamp: string;
}

export interface LiveApplicationAlert {
  id: string;
  applicationNumber: string;
  fullName: string;
  planName: string;
  totalAmount: number;
  submittedAt: string;
}

type EventListener = (event: RealtimeEvent) => void;

interface RealtimeContextValue {
  connected: boolean;
  onlineAdmins: number;
  lastEvent: RealtimeEvent | null;
  liveAlerts: LiveApplicationAlert[];
  dismissAlert: (id: string) => void;
  subscribe: (eventTypes: string[], handler: EventListener) => () => void;
}

const RealtimeContext = createContext<RealtimeContextValue | null>(null);

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const { token, user } = useAuth();
  const [connected, setConnected] = useState(false);
  const [onlineAdmins, setOnlineAdmins] = useState(0);
  const [lastEvent, setLastEvent] = useState<RealtimeEvent | null>(null);
  const [liveAlerts, setLiveAlerts] = useState<LiveApplicationAlert[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const listenersRef = useRef<Set<{ types: string[]; handler: EventListener }>>(new Set());
  const tokenRef = useRef<string | null>(token);
  const reconnectTimerRef = useRef<number | null>(null);

  tokenRef.current = token;

  const sendAuthFrame = useCallback(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'auth', token: tokenRef.current || '' }));
    }
  }, []);

  useEffect(() => {
    let active = true;
    let retryDelay = 1000;

    function connect() {
      if (!active) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!active) return;
        setConnected(true);
        retryDelay = 1000;
        ws.send(JSON.stringify({ type: 'auth', token: tokenRef.current || '' }));
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data) as RealtimeEvent;
          setLastEvent(msg);

          if (msg.type === 'ws:authenticated' || msg.type === 'presence:update') {
            const count = Number(msg.payload?.onlineAdmins ?? 0);
            if (Number.isFinite(count)) setOnlineAdmins(count);
          }

          if (msg.type === 'application:submitted' && msg.payload) {
            const alert: LiveApplicationAlert = {
              id: String(msg.payload.id || ''),
              applicationNumber: String(msg.payload.applicationNumber || ''),
              fullName: String(msg.payload.fullName || ''),
              planName: String(msg.payload.planName || ''),
              totalAmount: Number(msg.payload.totalAmount || 0),
              submittedAt: String(msg.payload.submittedAt || new Date().toISOString()),
            };
            setLiveAlerts((prev) => {
              if (prev.some((a) => a.id === alert.id)) return prev;
              return [alert, ...prev].slice(0, 5);
            });
          }

          for (const sub of listenersRef.current) {
            if (sub.types.includes('*') || sub.types.includes(msg.type)) {
              sub.handler(msg);
            }
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (!active) return;
        setConnected(false);
        wsRef.current = null;
        reconnectTimerRef.current = window.setTimeout(() => {
          retryDelay = Math.min(8000, retryDelay * 1.5);
          connect();
        }, retryDelay);
      };

      ws.onerror = () => {
        ws.close();
      };
    }

    connect();

    return () => {
      active = false;
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
    };
  }, []);

  // Re-authenticate WS channel whenever user signs in or signs out
  useEffect(() => {
    sendAuthFrame();
    if (!user?.isStaff) {
      setLiveAlerts([]);
    }
  }, [token, user?.isStaff, sendAuthFrame]);

  const dismissAlert = useCallback((id: string) => {
    setLiveAlerts((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const subscribe = useCallback((eventTypes: string[], handler: EventListener) => {
    const entry = { types: eventTypes, handler };
    listenersRef.current.add(entry);
    return () => {
      listenersRef.current.delete(entry);
    };
  }, []);

  return (
    <RealtimeContext.Provider
      value={{ connected, onlineAdmins, lastEvent, liveAlerts, dismissAlert, subscribe }}
    >
      {children}
    </RealtimeContext.Provider>
  );
}

export function useRealtime() {
  const ctx = useContext(RealtimeContext);
  if (!ctx) throw new Error('useRealtime must be used within RealtimeProvider');
  return ctx;
}

export function useRealtimeEvent(eventTypes: string[], handler: EventListener) {
  const { subscribe } = useRealtime();
  const handlerRef = useRef(handler);
  handlerRef.current = handler;
  const key = eventTypes.join(',');

  useEffect(() => {
    return subscribe(eventTypes, (ev) => handlerRef.current(ev));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subscribe, key]);
}
