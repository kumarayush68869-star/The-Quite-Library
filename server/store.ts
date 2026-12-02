import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AttendanceSession,
  AuditEvent,
  AuthSessionUser,
  EmailLog,
  LibrarySettings,
  MembershipApplication,
  MembershipPlan,
  Notice,
  Payment,
  PermissionKey,
  QrToken,
  StaffMember,
  Student,
  UserAccount,
} from '../src/lib/types';
import { ALL_PERMISSIONS, resolveUserTier } from '../src/lib/access';
import { DEFAULT_LIBRARY_SETTINGS } from '../src/lib/siteDefaults';

export interface StoredUser extends UserAccount {
  passwordHash: string;
  mfaSecret?: string;
  resetCode?: string;
  resetExpiresAt?: string;
}

export interface StoredSession {
  token: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}

export interface LibroFlowDatabase {
  users: StoredUser[];
  sessions: StoredSession[];
  settings: LibrarySettings;
  students: Student[];
  attendanceSessions: AttendanceSession[];
  payments: Payment[];
  plans: MembershipPlan[];
  notices: Notice[];
  qrTokens: QrToken[];
  staffMembers: StaffMember[];
  auditEvents: AuditEvent[];
  applications: MembershipApplication[];
  emailLogs: EmailLog[];
  counters: {
    receiptNumber: number;
    applicationSeq: number;
  };
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'libroflow-db.json');

export function generateId(prefix = 'id'): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function createSeedSettings(nowIso: string): LibrarySettings {
  return {
    id: 'settings_default',
    created_date: nowIso,
    updated_date: nowIso,
    created_by_id: 'system',
    ...structuredClone(DEFAULT_LIBRARY_SETTINGS),
  };
}

export function createSeedPlans(nowIso: string): MembershipPlan[] {
  return [
    {
      id: 'plan_monthly_4h',
      created_date: nowIso,
      updated_date: nowIso,
      created_by_id: 'system',
      name: 'Monthly — 4 hours',
      description: 'Ideal for college students and evening exam preparation with a dedicated reading desk.',
      price: 800,
      validityDays: 30,
      dailyHours: 4,
      graceMinutes: 15,
      admissionFee: 100,
      deposit: 0,
      overtimeRate: 30,
      terms: 'Valid for 30 consecutive days. Includes Wi-Fi, desk charging, and RO drinking water.',
      active: true,
    },
    {
      id: 'plan_monthly_8h',
      created_date: nowIso,
      updated_date: nowIso,
      created_by_id: 'system',
      name: 'Monthly — 8 hours',
      description: 'Most popular full-day study pass for UPSC, GATE, CA, and medical aspirants.',
      price: 1400,
      validityDays: 30,
      dailyHours: 8,
      graceMinutes: 20,
      admissionFee: 100,
      deposit: 200,
      overtimeRate: 25,
      terms: 'Valid for 30 consecutive days. Refundable locker deposit returned upon exit.',
      active: true,
    },
    {
      id: 'plan_quarterly_4h',
      created_date: nowIso,
      updated_date: nowIso,
      created_by_id: 'system',
      name: 'Quarterly — 4 hours',
      description: 'Best value 90-day commitment for consistent daily reading habits with zero admission fee.',
      price: 2200,
      validityDays: 90,
      dailyHours: 4,
      graceMinutes: 15,
      admissionFee: 0,
      deposit: 0,
      overtimeRate: 25,
      terms: 'Valid for 90 consecutive days. Admission fee waived on quarterly enrolment.',
      active: true,
    },
  ];
}

export function createSeedNotices(nowIso: string): Notice[] {
  return [
    {
      id: 'notice_welcome',
      created_date: nowIso,
      updated_date: nowIso,
      created_by_id: 'system',
      title: 'Welcome to the library',
      body: 'Use the Student Portal to mark your attendance every day on entry and exit. New applicants can now apply directly online using the Apply for Membership portal.',
      pinned: true,
      showOnWebsite: true,
      status: 'published',
      publishAt: '',
      expiresAt: '',
      audience: 'all',
      studentIds: [],
      readBy: [],
    },
  ];
}

function createInitialDatabase(): LibroFlowDatabase {
  const nowIso = new Date().toISOString();
  return {
    users: [],
    sessions: [],
    settings: createSeedSettings(nowIso),
    students: [],
    attendanceSessions: [],
    payments: [],
    plans: createSeedPlans(nowIso),
    notices: createSeedNotices(nowIso),
    qrTokens: [],
    staffMembers: [],
    auditEvents: [],
    applications: [],
    emailLogs: [],
    counters: {
      receiptNumber: 0,
      applicationSeq: 0,
    },
  };
}

class Store {
  private db: LibroFlowDatabase;

  constructor() {
    this.db = this.loadFromDisk();
    this.syncEnvOwnerIfConfigured();
  }

  private loadFromDisk(): LibroFlowDatabase {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<LibroFlowDatabase>;
        const initial = createInitialDatabase();
        return {
          ...initial,
          ...parsed,
          settings: {
            ...initial.settings,
            ...(parsed.settings || {}),
            sections: {
              ...initial.settings.sections,
              ...(parsed.settings?.sections || {}),
            },
          },
          counters: {
            ...initial.counters,
            ...(parsed.counters || {}),
          },
          applications: Array.isArray(parsed.applications) ? parsed.applications : [],
          users: Array.isArray(parsed.users) ? parsed.users : [],
          sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
          students: Array.isArray(parsed.students) ? parsed.students : [],
          attendanceSessions: Array.isArray(parsed.attendanceSessions)
            ? parsed.attendanceSessions
            : [],
          payments: Array.isArray(parsed.payments) ? parsed.payments : [],
          plans: Array.isArray(parsed.plans) ? parsed.plans : initial.plans,
          notices: Array.isArray(parsed.notices) ? parsed.notices : initial.notices,
          qrTokens: Array.isArray(parsed.qrTokens) ? parsed.qrTokens : [],
          staffMembers: Array.isArray(parsed.staffMembers) ? parsed.staffMembers : [],
          auditEvents: Array.isArray(parsed.auditEvents) ? parsed.auditEvents : [],
        };
      }
    } catch (err) {
      console.error('Failed to load DB file, initializing fresh store:', err);
    }
    const fresh = createInitialDatabase();
    this.saveToDisk(fresh);
    return fresh;
  }

  private saveToDisk(data: LibroFlowDatabase = this.db) {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmpFile = `${DB_FILE}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf-8');
      fs.renameSync(tmpFile, DB_FILE);
    } catch (err) {
      console.error('Failed to persist DB file:', err);
    }
  }

  private syncEnvOwnerIfConfigured() {
    const envEmail = (process.env.ADMIN_OWNER_EMAIL || 'kumarayush68869@gmail.com').trim().toLowerCase();
    const envPassword = (process.env.ADMIN_OWNER_PASSWORD || 'ayushk123').trim();
    const existing = this.db.users.find((u) => u.email.toLowerCase() === envEmail || u.role === 'admin');
    if (!existing) {
      this.db.users.push({
        id: generateId('usr'),
        email: envEmail,
        full_name: 'Library Owner',
        role: 'admin',
        passwordHash: hashPassword(envPassword),
        created_date: new Date().toISOString(),
        mfaEnabled: false,
      });
      this.saveToDisk();
    } else if (existing.role !== 'admin') {
      existing.role = 'admin';
      this.saveToDisk();
    }
  }

  get state(): LibroFlowDatabase {
    return this.db;
  }

  persist() {
    this.saveToDisk();
  }

  hasOwnerAccount(): boolean {
    return this.db.users.some((u) => u.role === 'admin');
  }

  isEnvOwnerConfigured(): boolean {
    return Boolean(
      process.env.ADMIN_OWNER_EMAIL?.trim() && process.env.ADMIN_OWNER_PASSWORD?.trim()
    );
  }

  buildSessionUser(user: StoredUser): AuthSessionUser {
    const staff = this.db.staffMembers.find(
      (s) => s.email.toLowerCase() === user.email.toLowerCase() && s.status === 'active'
    );
    const student = this.db.students.find(
      (s) => s.email.toLowerCase() === user.email.toLowerCase()
    );
    const tier = resolveUserTier(user, staff);
    const permissions: PermissionKey[] =
      user.role === 'admin' ? [...ALL_PERMISSIONS] : staff ? [...staff.permissions] : [];
    const isStaff = user.role === 'admin' || (Boolean(staff) && permissions.length > 0);
    return {
      id: user.id,
      email: user.email,
      full_name: user.full_name,
      role: user.role,
      tier,
      permissions,
      isStaff,
      studentId: student?.id ?? null,
      libraryId: student?.libraryId ?? null,
      mfaEnabled: Boolean(user.mfaEnabled),
    };
  }

  createSession(userId: string): StoredSession {
    const token = crypto.randomBytes(32).toString('hex');
    const now = new Date();
    const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const session: StoredSession = {
      token,
      userId,
      createdAt: now.toISOString(),
      expiresAt: expires.toISOString(),
    };
    this.db.sessions.push(session);
    // Prune expired sessions
    const nowMs = now.getTime();
    this.db.sessions = this.db.sessions.filter(
      (s) => new Date(s.expiresAt).getTime() > nowMs
    );
    this.saveToDisk();
    return session;
  }

  resolveSessionToken(token: string): AuthSessionUser | null {
    if (!token) return null;
    const session = this.db.sessions.find((s) => s.token === token);
    if (!session) return null;
    if (new Date(session.expiresAt).getTime() <= Date.now()) {
      this.db.sessions = this.db.sessions.filter((s) => s.token !== token);
      this.saveToDisk();
      return null;
    }
    const user = this.db.users.find((u) => u.id === session.userId);
    if (!user) return null;
    return this.buildSessionUser(user);
  }

  revokeSessionToken(token: string) {
    this.db.sessions = this.db.sessions.filter((s) => s.token !== token);
    this.saveToDisk();
  }

  addAudit(actor: string, action: string, entityType?: string, entityId?: string, details?: string) {
    const nowIso = new Date().toISOString();
    const evt: AuditEvent = {
      id: generateId('aud'),
      created_date: nowIso,
      updated_date: nowIso,
      created_by_id: actor,
      action,
      actor,
      entityType,
      entityId,
      details,
    };
    this.db.auditEvents.unshift(evt);
    if (this.db.auditEvents.length > 2000) {
      this.db.auditEvents = this.db.auditEvents.slice(0, 2000);
    }
    this.saveToDisk();
    return evt;
  }

  wipeAllData(actorEmail: string) {
    const counts = {
      students: this.db.students.length,
      attendanceSessions: this.db.attendanceSessions.length,
      payments: this.db.payments.length,
      plans: this.db.plans.length,
      notices: this.db.notices.length,
      qrTokens: this.db.qrTokens.length,
      staffMembers: this.db.staffMembers.length,
      auditEvents: this.db.auditEvents.length,
      applications: this.db.applications.length,
      nonAdminUsers: this.db.users.filter((u) => u.role !== 'admin').length,
    };

    const nowIso = new Date().toISOString();
    const adminIds = new Set(this.db.users.filter((u) => u.role === 'admin').map((u) => u.id));
    this.db.users = this.db.users.filter((u) => u.role === 'admin');
    this.db.sessions = this.db.sessions.filter((s) => adminIds.has(s.userId));
    this.db.settings = createSeedSettings(nowIso);
    this.db.students = [];
    this.db.attendanceSessions = [];
    this.db.payments = [];
    this.db.plans = [];
    this.db.notices = [];
    this.db.qrTokens = [];
    this.db.staffMembers = [];
    this.db.auditEvents = [];
    this.db.applications = [];
    this.db.counters = { receiptNumber: 0, applicationSeq: 0 };

    this.addAudit(actorEmail, 'system.wiped', 'System', 'all', 'Deleted all library data and non-admin logins.');
    this.saveToDisk();
    return counts;
  }
}

export const store = new Store();
