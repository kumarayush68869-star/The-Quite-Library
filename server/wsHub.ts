import { WebSocketServer, WebSocket } from 'ws';
import type { IncomingMessage, Server as HttpServer } from 'http';
import type { AuthSessionUser } from '../src/lib/types';

export type WsScope = 'public' | 'admin' | 'student';

interface ConnectedClient {
  ws: WebSocket;
  id: string;
  scope: WsScope;
  user: AuthSessionUser | null;
  connectedAt: string;
}

export interface WsEventMessage {
  type: string;
  payload?: unknown;
  timestamp: string;
}

export class RealtimeHub {
  private wss: WebSocketServer;
  private clients = new Map<WebSocket, ConnectedClient>();
  private resolveSession: (token: string) => AuthSessionUser | null;

  constructor(server: HttpServer, resolveSession: (token: string) => AuthSessionUser | null) {
    this.resolveSession = resolveSession;
    this.wss = new WebSocketServer({ server, path: '/ws' });

    this.wss.on('connection', (ws: WebSocket, _req: IncomingMessage) => {
      const clientId = `ws_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const entry: ConnectedClient = {
        ws,
        id: clientId,
        scope: 'public',
        user: null,
        connectedAt: new Date().toISOString(),
      };
      this.clients.set(ws, entry);

      this.sendTo(ws, {
        type: 'ws:connected',
        payload: { clientId, scope: 'public' },
        timestamp: new Date().toISOString(),
      });

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString());
          if (msg && msg.type === 'auth') {
            const token = typeof msg.token === 'string' ? msg.token : '';
            const user = token ? this.resolveSession(token) : null;
            if (user) {
              entry.user = user;
              entry.scope = user.isStaff ? 'admin' : 'student';
            } else {
              entry.user = null;
              entry.scope = 'public';
            }
            this.sendTo(ws, {
              type: 'ws:authenticated',
              payload: {
                scope: entry.scope,
                userEmail: entry.user?.email ?? null,
                onlineAdmins: this.getOnlineAdminCount(),
              },
              timestamp: new Date().toISOString(),
            });
            this.broadcastPresence();
          } else if (msg && msg.type === 'ping') {
            this.sendTo(ws, { type: 'pong', timestamp: new Date().toISOString() });
          }
        } catch {
          // Ignore malformed client frames
        }
      });

      ws.on('close', () => {
        this.clients.delete(ws);
        this.broadcastPresence();
      });

      ws.on('error', () => {
        this.clients.delete(ws);
      });
    });
  }

  private sendTo(ws: WebSocket, msg: WsEventMessage) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }

  getOnlineAdminCount(): number {
    let count = 0;
    for (const c of this.clients.values()) {
      if (c.scope === 'admin' && c.ws.readyState === WebSocket.OPEN) count++;
    }
    return count;
  }

  broadcastPresence() {
    const adminCount = this.getOnlineAdminCount();
    const totalConnected = this.clients.size;
    for (const c of this.clients.values()) {
      if (c.scope === 'admin') {
        this.sendTo(c.ws, {
          type: 'presence:update',
          payload: { onlineAdmins: adminCount, totalConnected },
          timestamp: new Date().toISOString(),
        });
      }
    }
  }

  broadcastPublic(type: string, payload?: unknown) {
    const msg: WsEventMessage = { type, payload, timestamp: new Date().toISOString() };
    for (const c of this.clients.values()) {
      this.sendTo(c.ws, msg);
    }
  }

  broadcastAdmin(type: string, payload?: unknown) {
    const msg: WsEventMessage = { type, payload, timestamp: new Date().toISOString() };
    for (const c of this.clients.values()) {
      if (c.scope === 'admin') {
        this.sendTo(c.ws, msg);
      }
    }
  }

  broadcastStudent(studentId: string, type: string, payload?: unknown) {
    const msg: WsEventMessage = { type, payload, timestamp: new Date().toISOString() };
    for (const c of this.clients.values()) {
      if (c.scope === 'student' && c.user?.studentId === studentId) {
        this.sendTo(c.ws, msg);
      }
    }
  }

  broadcastAllAuthenticated(type: string, payload?: unknown) {
    const msg: WsEventMessage = { type, payload, timestamp: new Date().toISOString() };
    for (const c of this.clients.values()) {
      if (c.scope === 'admin' || c.scope === 'student') {
        this.sendTo(c.ws, msg);
      }
    }
  }
}
