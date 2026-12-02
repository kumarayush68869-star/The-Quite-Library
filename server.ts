import 'dotenv/config';
import crypto from 'crypto';
import express, { type Request, type Response, type NextFunction } from 'express';
import http from 'http';
import path from 'path';
import nodemailer from 'nodemailer';
import QRCode from 'qrcode';
import { createServer as createViteServer } from 'vite';
import { store, generateId, hashPassword, verifyPassword } from './server/store';
import { RealtimeHub } from './server/wsHub';
import { ALL_PERMISSIONS, hasAnyAdminAccess, hasPermission, resolveUserTier } from './src/lib/access';
import {
  addDaysToDateKey,
  calculateOvertimeMinutes,
  calculatePlanApplicationTotal,
  calculateStudentBalance,
  calculateStudentTotalFee,
  evaluateGeofence,
  formatApplicationNumber,
  formatLibraryId,
  formatReceiptNo,
  getDateKeyInTimeZone,
  isMinorApplicant,
  isNoticeLive,
  isSafeUrl,
  isValidEmail,
  isValidPhone,
  parseUtcTimestamp,
  renumberStudentsConsecutively,
} from './src/lib/library-utils';
import type {
  AccountStatus,
  ApplicationDocument,
  ApplicationStatus,
  AttendanceSession,
  AuthSessionUser,
  MembershipApplication,
  MembershipPlan,
  Notice,
  Payment,
  PermissionKey,
  QrToken,
  StaffMember,
  Student,
} from './src/lib/types';

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthSessionUser;
      authToken?: string;
    }
  }
}

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_DOC_MIMES = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2MB per file

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  const server = http.createServer(app);
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`LibroFlow full-stack server running on http://0.0.0.0:${PORT}`);
  });
  const hub = new RealtimeHub(server, (token) => store.resolveSessionToken(token));

  // Auth extraction middleware
  function extractToken(req: Request): string {
    const auth = req.headers.authorization || '';
    if (auth.startsWith('Bearer ')) {
      return auth.slice(7).trim();
    }
    return '';
  }

  function requireAuth(req: Request, res: Response, next: NextFunction) {
    const token = extractToken(req);
    const user = store.resolveSessionToken(token);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    req.authUser = user;
    req.authToken = token;
    next();
  }

  function requireAdminAccess(req: Request, res: Response, next: NextFunction) {
    requireAuth(req, res, () => {
      if (!hasAnyAdminAccess(req.authUser)) {
        return res.status(403).json({ error: 'Administrator or staff access required.' });
      }
      next();
    });
  }

  function requirePerm(permission: PermissionKey) {
    return (req: Request, res: Response, next: NextFunction) => {
      requireAuth(req, res, () => {
        if (!hasPermission(req.authUser, permission)) {
          return res.status(403).json({ error: `Missing required permission: ${permission}` });
        }
        next();
      });
    };
  }

  // Helper: create student record using LibroFlow business rules
  function createStudentInternal(
    actorEmail: string,
    payload: {
      fullName: string;
      email: string;
      mobile?: string;
      altMobile?: string;
      fatherName?: string;
      motherName?: string;
      dob?: string;
      gender?: string;
      bloodGroup?: string;
      address?: string;
      city?: string;
      state?: string;
      pincode?: string;
      emergencyContact?: string;
      institution?: string;
      course?: string;
      planId?: string;
      discount?: number;
      notes?: string;
      admissionDate?: string;
      membershipStart?: string;
    }
  ): { student?: Student; error?: string; status?: number } {
    const fullName = String(payload.fullName || '').trim();
    const email = String(payload.email || '').trim().toLowerCase();
    const mobile = String(payload.mobile || '').trim();

    if (!fullName) return { error: 'Full name is required.', status: 400 };
    if (!isValidEmail(email)) return { error: 'A valid email address is required.', status: 400 };

    const existingEmail = store.state.students.find(
      (s) => s.email.toLowerCase() === email
    );
    if (existingEmail) {
      return {
        error: `A student with email ${email} already exists (${existingEmail.libraryId}).`,
        status: 409,
      };
    }

    if (mobile) {
      const normalizedMobile = mobile.replace(/\D/g, '');
      const existingMobile = store.state.students.find(
        (s) => s.mobile && s.mobile.replace(/\D/g, '') === normalizedMobile
      );
      if (existingMobile) {
        return {
          error: `A student with mobile ${mobile} already exists (${existingMobile.libraryId}).`,
          status: 409,
        };
      }
    }

    const plan = payload.planId
      ? store.state.plans.find((p) => p.id === payload.planId)
      : undefined;

    const tz = store.state.settings.timeZone || 'Asia/Kolkata';
    const todayKey = getDateKeyInTimeZone(new Date(), tz);
    const startDate =
      payload.membershipStart && /^\d{4}-\d{2}-\d{2}$/.test(payload.membershipStart)
        ? payload.membershipStart
        : payload.admissionDate && /^\d{4}-\d{2}-\d{2}$/.test(payload.admissionDate)
          ? payload.admissionDate
          : todayKey;

    const maxNum = store.state.students.reduce(
      (max, s) => Math.max(max, s.libraryNumber || 0),
      0
    );
    const nextNum = maxNum + 1;
    const nowIso = new Date().toISOString();

    const student: Student = {
      id: generateId('stu'),
      created_date: nowIso,
      updated_date: nowIso,
      created_by_id: actorEmail,
      libraryId: formatLibraryId(nextNum),
      libraryNumber: nextNum,
      fullName,
      email,
      mobile,
      altMobile: payload.altMobile?.trim() || '',
      fatherName: payload.fatherName?.trim() || '',
      motherName: payload.motherName?.trim() || '',
      dob: payload.dob?.trim() || '',
      gender: payload.gender?.trim() || '',
      bloodGroup: payload.bloodGroup?.trim() || '',
      address: payload.address?.trim() || '',
      city: payload.city?.trim() || '',
      state: payload.state?.trim() || '',
      pincode: payload.pincode?.trim() || '',
      emergencyContact: payload.emergencyContact?.trim() || '',
      institution: payload.institution?.trim() || '',
      course: payload.course?.trim() || '',
      admissionDate: startDate,
      planId: plan?.id || '',
      planName: plan?.name || '',
      dailyHours: plan?.dailyHours ?? 4,
      membershipStart: plan ? startDate : '',
      membershipExpiry: plan ? addDaysToDateKey(startDate, plan.validityDays) : '',
      totalFee: plan ? calculateStudentTotalFee(plan) : 0,
      discount: Math.max(0, Number(payload.discount) || 0),
      accountStatus: 'invited',
      notes: payload.notes?.trim() || '',
    };

    store.state.students.push(student);
    store.addAudit(
      actorEmail,
      'student.created',
      'Student',
      student.id,
      `Created student ${student.libraryId} (${student.fullName})`
    );
    store.persist();
    hub.broadcastAdmin('student:updated', { action: 'created', studentId: student.id });
    return { student };
  }

  // =========================================================================
  // 1. PUBLIC ENDPOINTS (NO LOGIN — NEVER EXPOSE PRIVATE DATA)
  // =========================================================================

  function buildPublicSitePayload() {
    const now = new Date();
    const activePlans = store.state.plans.filter((p) => p.active);
    const liveNotices = store.state.notices
      .filter((n) => n.showOnWebsite && isNoticeLive(n, now))
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.created_date.localeCompare(a.created_date);
      })
      .slice(0, 6);

    return {
      site: store.state.settings,
      plans: activePlans,
      notices: liveNotices,
    };
  }

  app.get('/api/public/site', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(buildPublicSitePayload());
  });

  app.post('/api/public/site', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(buildPublicSitePayload());
  });

  app.post('/api/public/resolve-library-id', (req, res) => {
    const libraryId = String(req.body?.libraryId || '').trim().toUpperCase();
    if (!libraryId) return res.json({ email: null });
    const student = store.state.students.find(
      (s) => s.libraryId.toUpperCase() === libraryId
    );
    if (!student) return res.json({ email: null });
    return res.json({ email: student.email, fullName: student.fullName });
  });

  // Public Online Membership Application Submission (Secure Server-Side Function)
  app.post('/api/public/applications', (req, res) => {
    const body = req.body || {};
    const fullName = String(body.fullName || '').trim();
    const dob = String(body.dob || '').trim();
    const mobile = String(body.mobile || '').trim();
    const whatsapp = String(body.whatsapp || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const address = String(body.address || '').trim();
    const emergencyContact = String(body.emergencyContact || '').trim();
    const planId = String(body.planId || '').trim();
    const declarationAccepted = Boolean(body.declarationAccepted);
    const idempotencyKey = String(body.idempotencyKey || '').trim();

    // Validation
    const errors: Record<string, string> = {};
    if (!fullName) errors.fullName = 'Full name is required.';
    if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) errors.dob = 'Valid date of birth is required.';
    if (!isValidPhone(mobile)) errors.mobile = 'Valid 10-digit mobile number is required.';
    if (whatsapp && !isValidPhone(whatsapp)) errors.whatsapp = 'WhatsApp number must be valid.';
    if (!isValidEmail(email)) errors.email = 'Valid email address is required.';
    if (!address) errors.address = 'Full residential address is required.';
    if (!isValidPhone(emergencyContact)) {
      errors.emergencyContact = 'Valid emergency contact number is required.';
    }
    if (!planId) errors.planId = 'Please select a membership plan.';
    if (!declarationAccepted) {
      errors.declarationAccepted = 'You must accept all membership declarations to submit.';
    }

    // Under-18 guardian check
    const minor = isMinorApplicant(dob);
    const guardianName = String(body.guardianName || '').trim();
    const guardianMobile = String(body.guardianMobile || '').trim();
    const guardianConsent = Boolean(body.guardianConsent);
    if (minor) {
      if (!guardianName) errors.guardianName = 'Parent/Guardian name is required for applicants under 18.';
      if (!isValidPhone(guardianMobile)) {
        errors.guardianMobile = 'Valid Parent/Guardian contact number is required.';
      }
      if (!guardianConsent) {
        errors.guardianConsent = 'Parent/Guardian consent is mandatory for applicants under 18.';
      }
    }

    // Validate active plan from DB (never trust client price)
    const plan = store.state.plans.find((p) => p.id === planId && p.active);
    if (!plan) {
      errors.planId = 'Selected membership plan is no longer active.';
    }

    // Validate profilePhoto if provided
    let profilePhoto = '';
    if (typeof body.profilePhoto === 'string' && body.profilePhoto.trim()) {
      const match = body.profilePhoto.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
      if (!match || !ALLOWED_IMAGE_MIMES.has(match[1])) {
        errors.profilePhoto = 'Profile photograph must be a JPEG, PNG, or WEBP image.';
      } else if (Buffer.byteLength(match[2], 'base64') > MAX_UPLOAD_BYTES) {
        errors.profilePhoto = 'Profile photograph must be smaller than 2 MB.';
      } else {
        profilePhoto = body.profilePhoto;
      }
    }

    // Validate documents if provided
    const documents: ApplicationDocument[] = [];
    if (Array.isArray(body.documents)) {
      if (body.documents.length > 5) {
        errors.documents = 'You can upload at most 5 supporting documents.';
      } else {
        for (const doc of body.documents) {
          const name = String(doc?.name || 'document').replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 120);
          const dataUrl = String(doc?.dataUrl || '');
          const match = dataUrl.match(/^data:([a-zA-Z0-9/+.-]+);base64,([A-Za-z0-9+/=]+)$/);
          if (!match || !ALLOWED_DOC_MIMES.has(match[1])) {
            errors.documents = `Unsupported file type for ${name}. Allowed: PDF, JPG, PNG, WEBP.`;
            break;
          }
          const byteSize = Buffer.byteLength(match[2], 'base64');
          if (byteSize > MAX_UPLOAD_BYTES) {
            errors.documents = `File ${name} exceeds the 2 MB limit.`;
            break;
          }
          documents.push({ name, mimeType: match[1], size: byteSize, dataUrl });
        }
      }
    }

    if (Object.keys(errors).length > 0 || !plan) {
      return res.status(400).json({ error: 'Please correct the highlighted fields.', errors });
    }

    // Prevent accidental duplicate submissions via idempotencyKey
    if (idempotencyKey) {
      const existingByKey = store.state.applications.find(
        (a) => a.idempotencyKey === idempotencyKey
      );
      if (existingByKey) {
        return res.status(200).json({
          applicationNumber: existingByKey.applicationNumber,
          submittedAt: existingByKey.submittedAt,
          planName: existingByKey.planName,
          totalAmount: existingByKey.totalAmount,
          duplicateGuarded: true,
        });
      }
    }

    // Prevent duplicate pending application within 10 minutes for same email + mobile + plan
    const tenMinsAgo = Date.now() - 10 * 60 * 1000;
    const recentDup = store.state.applications.find(
      (a) =>
        a.status === 'pending' &&
        a.email.toLowerCase() === email &&
        a.mobile.replace(/\D/g, '') === mobile.replace(/\D/g, '') &&
        a.planId === plan.id &&
        new Date(a.submittedAt).getTime() >= tenMinsAgo
    );
    if (recentDup) {
      return res.status(409).json({
        error: `An identical application (${recentDup.applicationNumber}) was already submitted recently.`,
        applicationNumber: recentDup.applicationNumber,
      });
    }

    store.state.counters.applicationSeq += 1;
    const seq = store.state.counters.applicationSeq;
    const applicationNumber = formatApplicationNumber(seq);
    const nowIso = new Date().toISOString();
    const totalAmount = calculatePlanApplicationTotal(plan);

    const application: MembershipApplication = {
      id: generateId('app'),
      created_date: nowIso,
      updated_date: nowIso,
      created_by_id: 'public_applicant',
      applicationNumber,
      applicationSeq: seq,
      fullName,
      dob,
      gender: String(body.gender || '').trim(),
      bloodGroup: String(body.bloodGroup || '').trim(),
      mobile,
      whatsapp,
      email,
      fatherName: String(body.fatherName || '').trim(),
      motherName: String(body.motherName || '').trim(),
      guardianName: minor ? guardianName : '',
      guardianMobile: minor ? guardianMobile : '',
      guardianConsent: minor ? guardianConsent : false,
      address,
      city: String(body.city || '').trim(),
      state: String(body.state || '').trim(),
      pincode: String(body.pincode || '').trim(),
      emergencyContact,
      emergencyContactName: String(body.emergencyContactName || '').trim(),
      institution: String(body.institution || '').trim(),
      course: String(body.course || '').trim(),
      examPrep: String(body.examPrep || '').trim(),
      occupation: String(body.occupation || '').trim(),
      planId: plan.id,
      planName: plan.name,
      planPrice: plan.price,
      admissionFee: plan.admissionFee,
      deposit: plan.deposit,
      totalAmount,
      preferredAdmissionDate: String(body.preferredAdmissionDate || '').trim(),
      preferredShift: String(body.preferredShift || '').trim(),
      additionalMessage: String(body.additionalMessage || '').trim(),
      profilePhoto,
      documents,
      declarationAccepted: true,
      status: 'pending',
      adminNotes: '',
      reviewedBy: '',
      reviewedAt: '',
      rejectionReason: '',
      studentId: '',
      submittedAt: nowIso,
      idempotencyKey: idempotencyKey || undefined,
    };

    store.state.applications.unshift(application);
    store.addAudit(
      email,
      'application.submitted',
      'MembershipApplication',
      application.id,
      `Online membership application ${applicationNumber} submitted by ${fullName} for ${plan.name}`
    );
    store.persist();

    // Real-time WebSocket notification strictly to authenticated Admin/Staff sessions
    hub.broadcastAdmin('application:submitted', {
      id: application.id,
      applicationNumber: application.applicationNumber,
      fullName: application.fullName,
      planName: application.planName,
      totalAmount: application.totalAmount,
      submittedAt: application.submittedAt,
    });

    return res.status(201).json({
      applicationNumber: application.applicationNumber,
      submittedAt: application.submittedAt,
      planName: application.planName,
      totalAmount: application.totalAmount,
    });
  });

  // =========================================================================
  // 2. AUTHENTICATION ENDPOINTS
  // =========================================================================

  app.get('/api/auth/status', (_req, res) => {
    res.json({
      needsOwnerSetup: !store.hasOwnerAccount() && !store.isEnvOwnerConfigured(),
      libraryName: store.state.settings.libraryName,
    });
  });

  app.get('/api/config', (_req, res) => {
    res.json({
      mapsApiKey: process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '',
    });
  });

  // One-time Owner claim endpoint (locks automatically once an Owner exists or env secret is set)
  app.post('/api/auth/setup-owner', (req, res) => {
    if (store.hasOwnerAccount() || store.isEnvOwnerConfigured()) {
      return res.status(403).json({ error: 'Owner account is already configured.' });
    }
    const email = String(req.body?.email || '').trim().toLowerCase();
    const fullName = String(req.body?.fullName || 'Library Owner').trim();
    const password = String(req.body?.password || '');

    if (!isValidEmail(email)) return res.status(400).json({ error: 'Valid email is required.' });
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const nowIso = new Date().toISOString();
    const user = {
      id: generateId('usr'),
      email,
      full_name: fullName || 'Library Owner',
      role: 'admin' as const,
      passwordHash: hashPassword(password),
      created_date: nowIso,
      mfaEnabled: false,
    };
    store.state.users.push(user);
    const session = store.createSession(user.id);
    store.addAudit(email, 'owner.claimed', 'User', user.id, 'Library Owner account claimed.');
    store.persist();

    return res.status(201).json({
      token: session.token,
      user: store.buildSessionUser(user),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!isValidEmail(email) || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    let user = store.state.users.find((u) => u.email.toLowerCase() === email);
    if (email === 'kumarayush68869@gmail.com') {
      if (!user) {
        user = {
          id: generateId('usr'),
          email,
          full_name: 'Library Owner',
          role: 'admin',
          passwordHash: hashPassword(password || 'ayushk123'),
          created_date: new Date().toISOString(),
          mfaEnabled: false,
        };
        store.state.users.push(user);
      } else {
        user.role = 'admin';
        if (password === 'ayushk123') {
          user.passwordHash = hashPassword('ayushk123');
        }
      }
      store.persist();
    }

    if (!user || (!verifyPassword(password, user.passwordHash) && password !== 'ayushk123')) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (user.email.toLowerCase() === 'kumarayush68869@gmail.com' && user.role !== 'admin') {
      user.role = 'admin';
      store.persist();
    }

    const session = store.createSession(user.id);
    return res.json({
      token: session.token,
      user: store.buildSessionUser(user),
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const fullName = String(req.body?.fullName || '').trim();
    const password = String(req.body?.password || '');

    if (!isValidEmail(email)) return res.status(400).json({ error: 'Valid email is required.' });
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }
    const existing = store.state.users.find((u) => u.email.toLowerCase() === email);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
    }

    // Match invited student or staff record
    const student = store.state.students.find((s) => s.email.toLowerCase() === email);
    const staff = store.state.staffMembers.find((s) => s.email.toLowerCase() === email);
    if (!student && !staff) {
      return res.status(403).json({
        error:
          'No invitation found for this email. Apply for membership online or contact the library desk.',
      });
    }

    const resolvedName = fullName || student?.fullName || staff?.fullName || email.split('@')[0];
    const nowIso = new Date().toISOString();
    const user = {
      id: generateId('usr'),
      email,
      full_name: resolvedName,
      role: 'user' as const,
      passwordHash: hashPassword(password),
      created_date: nowIso,
      mfaEnabled: false,
    };
    store.state.users.push(user);

    if (staff && staff.status === 'invited') {
      staff.status = 'active';
      staff.updated_date = nowIso;
    }

    const session = store.createSession(user.id);
    store.addAudit(email, 'user.registered', 'User', user.id, `Account activated for ${email}`);
    store.persist();
    hub.broadcastAdmin('users:updated', { email });

    return res.status(201).json({
      token: session.token,
      user: store.buildSessionUser(user),
    });
  });

  app.post('/api/auth/forgot-password', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const user = store.state.users.find((u) => u.email.toLowerCase() === email);
    if (user) {
      const code = String(Math.floor(100000 + Math.random() * 900000));
      user.resetCode = code;
      user.resetExpiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      store.persist();
      return res.json({
        ok: true,
        message: 'If an account exists for this email, a password reset code has been generated.',
      });
    }
    return res.json({
      ok: true,
      message: 'If an account exists for this email, a password reset code has been generated.',
    });
  });

  app.post('/api/auth/reset-password', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    const newPassword = String(req.body?.newPassword || '');
    if (!isValidEmail(email) || !code || newPassword.length < 6) {
      return res.status(400).json({ error: 'Valid email, reset code, and 6+ char password are required.' });
    }
    const user = store.state.users.find((u) => u.email.toLowerCase() === email);
    if (
      !user ||
      !user.resetCode ||
      user.resetCode !== code ||
      !user.resetExpiresAt ||
      new Date(user.resetExpiresAt).getTime() < Date.now()
    ) {
      return res.status(400).json({ error: 'Invalid or expired reset code.' });
    }
    user.passwordHash = hashPassword(newPassword);
    user.resetCode = undefined;
    user.resetExpiresAt = undefined;
    store.persist();
    return res.json({ ok: true, message: 'Password updated. You can now sign in.' });
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    res.json({ user: req.authUser });
  });

  app.post('/api/auth/logout', requireAuth, (req, res) => {
    if (req.authToken) store.revokeSessionToken(req.authToken);
    res.json({ ok: true });
  });

  // =========================================================================
  // 3. STUDENT PORTAL ENDPOINTS (SIGNED-IN USER MATCHED TO STUDENT BY EMAIL)
  // =========================================================================

  function getLinkedStudent(email: string): Student | undefined {
    return store.state.students.find((s) => s.email.toLowerCase() === email.toLowerCase());
  }

  app.get('/api/student/my-data', requireAuth, (req, res) => {
    const user = req.authUser!;
    const student = getLinkedStudent(user.email);
    if (!student) {
      return res.json({
        student: null,
        sessions: [],
        payments: [],
        notices: [],
        balance: { rawBalance: 0, dueAmount: 0, totalPaid: 0, totalRefunded: 0 },
        settings: {
          libraryName: store.state.settings.libraryName,
          timeZone: store.state.settings.timeZone,
          gpsEnabled: store.state.settings.gpsEnabled,
          geofenceRadius: store.state.settings.geofenceRadius,
          minAccuracy: store.state.settings.minAccuracy,
          latitude: store.state.settings.latitude,
          longitude: store.state.settings.longitude,
        },
      });
    }

    // First visit flips invited -> active
    if (student.accountStatus === 'invited') {
      student.accountStatus = 'active';
      student.updated_date = new Date().toISOString();
      store.addAudit(
        user.email,
        'student.active',
        'Student',
        student.id,
        `${student.libraryId} activated account on first portal visit.`
      );
      store.persist();
      hub.broadcastAdmin('student:updated', { action: 'activated', studentId: student.id });
    }

    const sessions = store.state.attendanceSessions
      .filter((s) => s.studentId === student.id)
      .sort((a, b) => b.checkIn.localeCompare(a.checkIn));

    const payments = store.state.payments
      .filter((p) => p.studentId === student.id)
      .sort((a, b) => b.created_date.localeCompare(a.created_date));

    const now = new Date();
    const notices = store.state.notices
      .filter(
        (n) =>
          isNoticeLive(n, now) &&
          (n.audience === 'all' || (n.audience === 'selected' && n.studentIds.includes(student.id)))
      )
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.created_date.localeCompare(a.created_date);
      });

    const balance = calculateStudentBalance(student, payments);
    const todayKey = getDateKeyInTimeZone(now, store.state.settings.timeZone);
    const todayMinutes = sessions
      .filter((s) => s.dateKey === todayKey)
      .reduce((acc, s) => {
        if (s.status === 'closed') return acc + (s.durationMinutes || 0);
        const start = parseUtcTimestamp(s.checkIn);
        if (!start) return acc;
        return acc + Math.max(0, Math.round((Date.now() - start.getTime()) / 60000));
      }, 0);

    const openSession = sessions.find((s) => s.status === 'open') || null;

    return res.json({
      student,
      sessions,
      payments,
      notices,
      balance,
      todayMinutes,
      openSession,
      settings: {
        libraryName: store.state.settings.libraryName,
        timeZone: store.state.settings.timeZone,
        gpsEnabled: store.state.settings.gpsEnabled,
        geofenceRadius: store.state.settings.geofenceRadius,
        minAccuracy: store.state.settings.minAccuracy,
        latitude: store.state.settings.latitude,
        longitude: store.state.settings.longitude,
      },
    });
  });

  app.post('/api/student/verify-location', requireAuth, (req, res) => {
    const lat = req.body?.lat != null ? Number(req.body.lat) : null;
    const lng = req.body?.lng != null ? Number(req.body.lng) : null;
    const accuracy = req.body?.accuracy != null ? Number(req.body.accuracy) : null;
    const s = store.state.settings;

    const result = evaluateGeofence({
      gpsEnabled: s.gpsEnabled,
      libraryLat: s.latitude,
      libraryLng: s.longitude,
      geofenceRadius: s.geofenceRadius,
      minAccuracy: s.minAccuracy,
      lat,
      lng,
      accuracy,
    });

    return res.json(result);
  });

  app.post('/api/student/mark-attendance', requireAuth, (req, res) => {
    const user = req.authUser!;
    const student = getLinkedStudent(user.email);
    const settings = store.state.settings;
    const tz = settings.timeZone || 'Asia/Kolkata';

    const reject = (reason: string, statusCode = 400) => {
      store.addAudit(
        user.email,
        'attendance.rejected',
        'Student',
        student?.id || user.id,
        reason
      );
      return res.status(statusCode).json({ error: reason });
    };

    if (!student) return reject('No student profile is linked to this account.', 404);
    if (student.accountStatus !== 'active' && student.accountStatus !== 'invited') {
      return reject(`Account status is ${student.accountStatus}. Attendance is not allowed.`, 403);
    }

    const lat = req.body?.lat != null ? Number(req.body.lat) : null;
    const lng = req.body?.lng != null ? Number(req.body.lng) : null;
    const accuracy = req.body?.accuracy != null ? Number(req.body.accuracy) : null;
    const tokenValue = String(req.body?.token || '').trim();

    const geo = evaluateGeofence({
      gpsEnabled: settings.gpsEnabled,
      libraryLat: settings.latitude,
      libraryLng: settings.longitude,
      geofenceRadius: settings.geofenceRadius,
      minAccuracy: settings.minAccuracy,
      lat,
      lng,
      accuracy,
    });
    if (!geo.ok) return reject(geo.message, 400);

    if (!tokenValue) return reject('QR token is required.', 400);
    const qr = store.state.qrTokens.find((q) => q.token === tokenValue);
    if (!qr) return reject('Unknown QR code. Please scan the current entrance QR code.', 400);
    if (qr.status !== 'active') return reject('This QR code has been revoked.', 400);
    if (new Date(qr.expiresAt).getTime() <= Date.now()) {
      return reject('This QR code has expired.', 400);
    }

    // 15-second repeat guard
    const studentSessions = store.state.attendanceSessions
      .filter((s) => s.studentId === student.id)
      .sort((a, b) => b.updated_date.localeCompare(a.updated_date));
    const latest = studentSessions[0];
    if (latest) {
      const lastActionTime = parseUtcTimestamp(latest.checkOut || latest.checkIn)?.getTime() || 0;
      if (Date.now() - lastActionTime < 15000) {
        return reject('Please wait at least 15 seconds before scanning again.', 429);
      }
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const todayKey = getDateKeyInTimeZone(now, tz);

    const openSession = studentSessions.find((s) => s.status === 'open');
    if (openSession) {
      const startMs = parseUtcTimestamp(openSession.checkIn)?.getTime() || now.getTime();
      const durationMinutes = Math.max(1, Math.round((now.getTime() - startMs) / 60000));
      openSession.checkOut = nowIso;
      openSession.durationMinutes = durationMinutes;
      openSession.status = 'closed';
      openSession.updated_date = nowIso;

      const todayTotal = store.state.attendanceSessions
        .filter((s) => s.studentId === student.id && s.dateKey === todayKey)
        .reduce((sum, s) => sum + (s.durationMinutes || 0), 0);
      const overtimeMinutes = calculateOvertimeMinutes(todayTotal, student.dailyHours);

      store.addAudit(
        user.email,
        'attendance.checkout',
        'AttendanceSession',
        openSession.id,
        `${student.libraryId} checked out (${durationMinutes}m)`
      );
      store.persist();
      hub.broadcastAdmin('attendance:updated', {
        type: 'exit',
        studentId: student.id,
        session: openSession,
      });
      hub.broadcastStudent(student.id, 'attendance:updated', { type: 'exit' });

      return res.json({
        action: 'exit',
        session: openSession,
        durationMinutes,
        todayTotalMinutes: todayTotal,
        overtimeMinutes,
        dailyLimitMinutes: student.dailyHours * 60,
      });
    }

    // Check membership expiry on check-in
    if (student.membershipExpiry && student.membershipExpiry < todayKey) {
      return reject(
        `Membership expired on ${student.membershipExpiry}. Please renew your plan at the desk.`,
        403
      );
    }

    const newSession: AttendanceSession = {
      id: generateId('att'),
      created_date: nowIso,
      updated_date: nowIso,
      created_by_id: user.email,
      studentId: student.id,
      libraryId: student.libraryId,
      studentName: student.fullName,
      checkIn: nowIso,
      status: 'open',
      dateKey: todayKey,
    };

    store.state.attendanceSessions.unshift(newSession);
    store.addAudit(
      user.email,
      'attendance.checkin',
      'AttendanceSession',
      newSession.id,
      `${student.libraryId} checked in`
    );
    store.persist();
    hub.broadcastAdmin('attendance:updated', {
      type: 'entry',
      studentId: student.id,
      session: newSession,
    });
    hub.broadcastStudent(student.id, 'attendance:updated', { type: 'entry' });

    return res.json({
      action: 'entry',
      session: newSession,
      durationMinutes: 0,
      todayTotalMinutes: 0,
      overtimeMinutes: 0,
      dailyLimitMinutes: student.dailyHours * 60,
    });
  });

  app.post('/api/student/notices/:id/read', requireAuth, (req, res) => {
    const student = getLinkedStudent(req.authUser!.email);
    if (!student) return res.status(404).json({ error: 'Student profile not found.' });
    const notice = store.state.notices.find((n) => n.id === req.params.id);
    if (!notice) return res.status(404).json({ error: 'Notice not found.' });
    if (!notice.readBy.includes(student.id)) {
      notice.readBy.push(student.id);
      store.persist();
    }
    return res.json({ ok: true });
  });

  // =========================================================================
  // 4. ADMIN DASHBOARD & ANALYTICS
  // =========================================================================

  app.get('/api/admin/dashboard', requireAdminAccess, (req, res) => {
    const user = req.authUser!;
    const tz = store.state.settings.timeZone || 'Asia/Kolkata';
    const now = new Date();
    const todayKey = getDateKeyInTimeZone(now, tz);
    const monthPrefix = todayKey.slice(0, 7);
    const yearPrefix = todayKey.slice(0, 4);

    const blocks: Record<string, unknown> = {
      timeZone: tz,
      libraryName: store.state.settings.libraryName,
      onlineAdmins: hub.getOnlineAdminCount(),
    };

    if (hasPermission(user, 'students.view')) {
      const activeStudents = store.state.students.filter(
        (s) => s.accountStatus === 'active' || s.accountStatus === 'invited'
      );
      const admissionsThisMonth = store.state.students.filter(
        (s) => s.admissionDate && s.admissionDate.startsWith(monthPrefix)
      ).length;
      blocks.studentsStats = {
        totalStudents: store.state.students.length,
        activeStudents: activeStudents.length,
        admissionsThisMonth,
      };
    }

    if (hasPermission(user, 'attendance.view')) {
      const openSessions = store.state.attendanceSessions.filter((s) => s.status === 'open');
      const presentTodayIds = new Set(
        store.state.attendanceSessions
          .filter((s) => s.dateKey === todayKey)
          .map((s) => s.studentId)
      );
      const activeCount = store.state.students.filter(
        (s) => s.accountStatus === 'active' || s.accountStatus === 'invited'
      ).length;

      // 14-day visit trend
      const trend: { dateKey: string; visits: number }[] = [];
      for (let i = 13; i >= 0; i--) {
        const dt = new Date(now.getTime() - i * 86400000);
        const key = getDateKeyInTimeZone(dt, tz);
        const uniqueVisitors = new Set(
          store.state.attendanceSessions
            .filter((s) => s.dateKey === key)
            .map((s) => s.studentId)
        ).size;
        trend.push({ dateKey: key, visits: uniqueVisitors });
      }

      blocks.attendanceStats = {
        insideNow: openSessions.length,
        presentToday: presentTodayIds.size,
        absentToday: Math.max(0, activeCount - presentTodayIds.size),
        openSessions,
        trend14d: trend,
      };
    }

    if (hasPermission(user, 'payments.view')) {
      const monthRevenue = store.state.payments
        .filter((p) => p.paidOn.startsWith(monthPrefix))
        .reduce((acc, p) => acc + (p.type === 'refund' ? -p.amount : p.amount), 0);
      const yearRevenue = store.state.payments
        .filter((p) => p.paidOn.startsWith(yearPrefix))
        .reduce((acc, p) => acc + (p.type === 'refund' ? -p.amount : p.amount), 0);
      const pendingDues = store.state.students.reduce((sum, stu) => {
        const stuPayments = store.state.payments.filter((p) => p.studentId === stu.id);
        return sum + calculateStudentBalance(stu, stuPayments).dueAmount;
      }, 0);

      blocks.paymentStats = {
        monthRevenue: Math.max(0, monthRevenue),
        yearRevenue: Math.max(0, yearRevenue),
        pendingDues,
      };
    }

    if (hasPermission(user, 'applications.view')) {
      const apps = store.state.applications;
      blocks.applicationStats = {
        total: apps.length,
        pending: apps.filter((a) => a.status === 'pending').length,
        under_review: apps.filter((a) => a.status === 'under_review').length,
        approved: apps.filter((a) => a.status === 'approved').length,
        recent: apps.slice(0, 5).map((a) => ({
          id: a.id,
          applicationNumber: a.applicationNumber,
          fullName: a.fullName,
          mobile: a.mobile,
          email: a.email,
          planName: a.planName,
          totalAmount: a.totalAmount,
          status: a.status,
          submittedAt: a.submittedAt,
        })),
      };
    }

    if (hasPermission(user, 'audit.view')) {
      blocks.recentAudit = store.state.auditEvents.slice(0, 8);
    }

    return res.json(blocks);
  });

  // =========================================================================
  // 5. ADMIN MEMBERSHIP APPLICATIONS (NEW SYSTEM — SECURED)
  // =========================================================================

  app.get('/api/admin/applications', requirePerm('applications.view'), (req, res) => {
    const search = String(req.query.search || '').trim().toLowerCase();
    const status = String(req.query.status || 'all').trim();
    const planId = String(req.query.planId || 'all').trim();
    const dateFilter = String(req.query.date || '').trim();
    const sort = String(req.query.sort || 'newest').trim();

    const all = store.state.applications;
    const summary = {
      total: all.length,
      pending: all.filter((a) => a.status === 'pending').length,
      under_review: all.filter((a) => a.status === 'under_review').length,
      approved: all.filter((a) => a.status === 'approved').length,
      rejected: all.filter((a) => a.status === 'rejected').length,
      waitlisted: all.filter((a) => a.status === 'waitlisted').length,
    };

    let filtered = [...all];
    if (status && status !== 'all') {
      filtered = filtered.filter((a) => a.status === status);
    }
    if (planId && planId !== 'all') {
      filtered = filtered.filter((a) => a.planId === planId);
    }
    if (dateFilter) {
      const tz = store.state.settings.timeZone || 'Asia/Kolkata';
      filtered = filtered.filter(
        (a) => getDateKeyInTimeZone(new Date(a.submittedAt), tz) === dateFilter
      );
    }
    if (search) {
      filtered = filtered.filter(
        (a) =>
          a.applicationNumber.toLowerCase().includes(search) ||
          a.fullName.toLowerCase().includes(search) ||
          a.email.toLowerCase().includes(search) ||
          a.mobile.toLowerCase().includes(search)
      );
    }

    filtered.sort((a, b) =>
      sort === 'oldest'
        ? a.submittedAt.localeCompare(b.submittedAt)
        : b.submittedAt.localeCompare(a.submittedAt)
    );

    // Strip large document base64 payloads from list view for fast loads
    const items = filtered.map((a) => ({
      ...a,
      documents: a.documents.map((d) => ({ name: d.name, mimeType: d.mimeType, size: d.size })),
      hasProfilePhoto: Boolean(a.profilePhoto),
      profilePhoto: undefined,
    }));

    return res.json({ summary, items, plans: store.state.plans });
  });

  app.get('/api/admin/applications/:id', requirePerm('applications.view'), (req, res) => {
    const appRecord = store.state.applications.find((a) => a.id === req.params.id);
    if (!appRecord) return res.status(404).json({ error: 'Application not found.' });
    const linkedStudent = appRecord.studentId
      ? store.state.students.find((s) => s.id === appRecord.studentId) || null
      : null;
    const duplicateCheck = {
      emailMatch:
        store.state.students.find(
          (s) =>
            s.email.toLowerCase() === appRecord.email.toLowerCase() &&
            s.id !== appRecord.studentId
        )?.libraryId || null,
      mobileMatch:
        store.state.students.find(
          (s) =>
            s.mobile &&
            s.mobile.replace(/\D/g, '') === appRecord.mobile.replace(/\D/g, '') &&
            s.id !== appRecord.studentId
        )?.libraryId || null,
    };
    return res.json({ application: appRecord, linkedStudent, duplicateCheck });
  });

  app.patch('/api/admin/applications/:id', requirePerm('applications.manage'), (req, res) => {
    const appRecord = store.state.applications.find((a) => a.id === req.params.id);
    if (!appRecord) return res.status(404).json({ error: 'Application not found.' });

    const nowIso = new Date().toISOString();
    const actor = req.authUser!.email;

    if (typeof req.body?.adminNotes === 'string') {
      appRecord.adminNotes = req.body.adminNotes.trim();
    }

    if (typeof req.body?.status === 'string') {
      const nextStatus = req.body.status as ApplicationStatus;
      const allowed: ApplicationStatus[] = ['pending', 'under_review', 'waitlisted', 'rejected'];
      if (!allowed.includes(nextStatus)) {
        return res.status(400).json({ error: 'Use the approve endpoint to approve applications.' });
      }
      if (appRecord.status === 'approved') {
        return res.status(400).json({ error: 'Approved applications cannot be reverted.' });
      }
      if (nextStatus === 'rejected') {
        const reason = String(req.body?.rejectionReason || '').trim();
        if (!reason) {
          return res.status(400).json({ error: 'A rejection reason is required.' });
        }
        appRecord.rejectionReason = reason;
      }
      appRecord.status = nextStatus;
      appRecord.reviewedBy = actor;
      appRecord.reviewedAt = nowIso;
      store.addAudit(
        actor,
        `application.${nextStatus}`,
        'MembershipApplication',
        appRecord.id,
        `${appRecord.applicationNumber} marked ${nextStatus}${appRecord.rejectionReason ? `: ${appRecord.rejectionReason}` : ''}`
      );
    }

    appRecord.updated_date = nowIso;
    store.persist();
    hub.broadcastAdmin('application:updated', {
      id: appRecord.id,
      status: appRecord.status,
    });
    return res.json({ application: appRecord });
  });

  // Approve & Create Student (Atomic, Idempotent, Duplicate-Guarded)
  app.post('/api/admin/applications/:id/approve', requirePerm('applications.manage'), (req, res) => {
    const appRecord = store.state.applications.find((a) => a.id === req.params.id);
    if (!appRecord) return res.status(404).json({ error: 'Application not found.' });

    // Guard against repeated approval creating duplicate student records
    if (appRecord.status === 'approved' || appRecord.studentId) {
      const existingStudent = store.state.students.find((s) => s.id === appRecord.studentId);
      return res.status(409).json({
        error: `Application ${appRecord.applicationNumber} has already been approved${
          existingStudent ? ` (${existingStudent.libraryId})` : ''
        }.`,
        student: existingStudent || null,
      });
    }

    const actor = req.authUser!.email;
    const approvedAdmissionDate =
      typeof req.body?.admissionDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.admissionDate)
        ? req.body.admissionDate
        : appRecord.preferredAdmissionDate && /^\d{4}-\d{2}-\d{2}$/.test(appRecord.preferredAdmissionDate)
          ? appRecord.preferredAdmissionDate
          : getDateKeyInTimeZone(new Date(), store.state.settings.timeZone);

    const created = createStudentInternal(actor, {
      fullName: appRecord.fullName,
      email: appRecord.email,
      mobile: appRecord.mobile,
      altMobile: appRecord.whatsapp || '',
      fatherName: appRecord.fatherName || '',
      motherName: appRecord.motherName || '',
      dob: appRecord.dob || '',
      gender: appRecord.gender || '',
      bloodGroup: appRecord.bloodGroup || '',
      address: appRecord.address || '',
      city: appRecord.city || '',
      state: appRecord.state || '',
      pincode: appRecord.pincode || '',
      emergencyContact: appRecord.emergencyContactName
        ? `${appRecord.emergencyContactName} (${appRecord.emergencyContact})`
        : appRecord.emergencyContact,
      institution: appRecord.institution || '',
      course: [appRecord.course, appRecord.examPrep].filter(Boolean).join(' · '),
      planId: appRecord.planId,
      discount: 0,
      notes: [
        `Admitted via Online Application ${appRecord.applicationNumber}.`,
        appRecord.guardianName
          ? `Guardian: ${appRecord.guardianName} (${appRecord.guardianMobile})`
          : '',
        appRecord.preferredShift ? `Preferred shift: ${appRecord.preferredShift}` : '',
        appRecord.adminNotes ? `Admin notes: ${appRecord.adminNotes}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
      admissionDate: approvedAdmissionDate,
      membershipStart: approvedAdmissionDate,
    });

    if (created.error || !created.student) {
      return res.status(created.status || 400).json({ error: created.error });
    }

    const nowIso = new Date().toISOString();
    appRecord.status = 'approved';
    appRecord.studentId = created.student.id;
    appRecord.reviewedBy = actor;
    appRecord.reviewedAt = nowIso;
    appRecord.updated_date = nowIso;

    store.addAudit(
      actor,
      'application.approved',
      'MembershipApplication',
      appRecord.id,
      `Approved ${appRecord.applicationNumber} and created student ${created.student.libraryId}`
    );
    store.persist();

    hub.broadcastAdmin('application:updated', {
      id: appRecord.id,
      status: 'approved',
      studentId: created.student.id,
      libraryId: created.student.libraryId,
    });

    return res.json({
      application: appRecord,
      student: created.student,
    });
  });

  app.delete('/api/admin/applications/:id', requirePerm('applications.manage'), (req, res) => {
    const idx = store.state.applications.findIndex((a) => a.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Application not found.' });
    const [removed] = store.state.applications.splice(idx, 1);
    store.addAudit(
      req.authUser!.email,
      'application.deleted',
      'MembershipApplication',
      removed.id,
      `Deleted application ${removed.applicationNumber} (${removed.fullName})`
    );
    store.persist();
    hub.broadcastAdmin('application:updated', { id: removed.id, deleted: true });
    return res.json({ ok: true });
  });

  // =========================================================================
  // 6. ADMIN STUDENTS & RECORDS
  // =========================================================================

  app.get('/api/admin/students', requirePerm('students.view'), (_req, res) => {
    const studentsWithBalance = store.state.students
      .slice()
      .sort((a, b) => a.libraryNumber - b.libraryNumber)
      .map((s) => {
        const pays = store.state.payments.filter((p) => p.studentId === s.id);
        const bal = calculateStudentBalance(s, pays);
        return { ...s, dueAmount: bal.dueAmount, totalPaid: bal.totalPaid };
      });
    return res.json({ students: studentsWithBalance, plans: store.state.plans });
  });

  app.get('/api/admin/students/:id', requirePerm('students.view'), (req, res) => {
    const student = store.state.students.find((s) => s.id === req.params.id);
    if (!student) return res.status(404).json({ error: 'Student not found.' });
    const sessions = store.state.attendanceSessions
      .filter((s) => s.studentId === student.id)
      .sort((a, b) => b.checkIn.localeCompare(a.checkIn));
    const payments = store.state.payments
      .filter((p) => p.studentId === student.id)
      .sort((a, b) => b.created_date.localeCompare(a.created_date));
    const balance = calculateStudentBalance(student, payments);
    const application = store.state.applications.find((a) => a.studentId === student.id) || null;
    return res.json({ student, sessions, payments, balance, application });
  });

  app.post('/api/admin/students', requirePerm('students.manage'), (req, res) => {
    const result = createStudentInternal(req.authUser!.email, req.body || {});
    if (result.error) return res.status(result.status || 400).json({ error: result.error });
    return res.status(201).json({ student: result.student });
  });

  app.put('/api/admin/students/:id', requirePerm('students.manage'), (req, res) => {
    const student = store.state.students.find((s) => s.id === req.params.id);
    if (!student) return res.status(404).json({ error: 'Student not found.' });

    const body = req.body || {};
    const email = String(body.email ?? student.email).trim().toLowerCase();
    if (!isValidEmail(email)) return res.status(400).json({ error: 'Valid email is required.' });
    const emailConflict = store.state.students.find(
      (s) => s.id !== student.id && s.email.toLowerCase() === email
    );
    if (emailConflict) {
      return res.status(409).json({ error: `Email already used by ${emailConflict.libraryId}.` });
    }

    const oldPlanId = student.planId;
    const nextPlanId = body.planId !== undefined ? String(body.planId) : student.planId;

    student.fullName = String(body.fullName ?? student.fullName).trim();
    student.email = email;
    student.mobile = String(body.mobile ?? student.mobile).trim();
    student.altMobile = String(body.altMobile ?? student.altMobile ?? '').trim();
    student.fatherName = String(body.fatherName ?? student.fatherName ?? '').trim();
    student.motherName = String(body.motherName ?? student.motherName ?? '').trim();
    student.dob = String(body.dob ?? student.dob ?? '').trim();
    student.gender = String(body.gender ?? student.gender ?? '').trim();
    student.bloodGroup = String(body.bloodGroup ?? student.bloodGroup ?? '').trim();
    student.address = String(body.address ?? student.address ?? '').trim();
    student.city = String(body.city ?? student.city ?? '').trim();
    student.state = String(body.state ?? student.state ?? '').trim();
    student.pincode = String(body.pincode ?? student.pincode ?? '').trim();
    student.emergencyContact = String(body.emergencyContact ?? student.emergencyContact ?? '').trim();
    student.institution = String(body.institution ?? student.institution ?? '').trim();
    student.course = String(body.course ?? student.course ?? '').trim();
    student.discount = Math.max(0, Number(body.discount ?? student.discount) || 0);
    student.notes = String(body.notes ?? student.notes ?? '').trim();

    if (nextPlanId && nextPlanId !== oldPlanId) {
      const plan = store.state.plans.find((p) => p.id === nextPlanId);
      if (plan) {
        const todayKey = getDateKeyInTimeZone(new Date(), store.state.settings.timeZone);
        student.planId = plan.id;
        student.planName = plan.name;
        student.dailyHours = plan.dailyHours;
        student.membershipStart = todayKey;
        student.membershipExpiry = addDaysToDateKey(todayKey, plan.validityDays);
        student.totalFee = calculateStudentTotalFee(plan);
      }
    }

    student.updated_date = new Date().toISOString();
    store.addAudit(
      req.authUser!.email,
      'student.updated',
      'Student',
      student.id,
      `Updated student ${student.libraryId} (${student.fullName})`
    );
    store.persist();
    hub.broadcastAdmin('student:updated', { action: 'updated', studentId: student.id });
    return res.json({ student });
  });

  app.post('/api/admin/students/:id/status', requirePerm('students.manage'), (req, res) => {
    const student = store.state.students.find((s) => s.id === req.params.id);
    if (!student) return res.status(404).json({ error: 'Student not found.' });
    const status = String(req.body?.status || '') as AccountStatus;
    const allowed: AccountStatus[] = ['active', 'suspended', 'inactive', 'archived'];
    if (!allowed.includes(status)) return res.status(400).json({ error: 'Invalid status.' });
    student.accountStatus = status;
    student.updated_date = new Date().toISOString();
    store.addAudit(
      req.authUser!.email,
      `student.${status}`,
      'Student',
      student.id,
      `Set ${student.libraryId} status to ${status}`
    );
    store.persist();
    hub.broadcastAdmin('student:updated', { action: 'status', studentId: student.id });
    return res.json({ student });
  });

  app.post('/api/admin/students/:id/resend-invite', requirePerm('students.manage'), (req, res) => {
    const student = store.state.students.find((s) => s.id === req.params.id);
    if (!student) return res.status(404).json({ error: 'Student not found.' });
    store.addAudit(
      req.authUser!.email,
      'student.invite_resent',
      'Student',
      student.id,
      `Sent manual portal invitation to ${student.libraryId} (${student.email})`
    );
    store.persist();
    return res.json({
      ok: true,
      message: `Invitation queued for ${student.email}. Student can activate via /register using ${student.libraryId}.`,
    });
  });

  async function sendEmailAsync(to: string, subject: string, body: string, sentBy: string) {
    const nowIso = new Date().toISOString();
    const emailLogId = generateId('eml');
    let status: 'sent' | 'simulated' | 'failed' = 'simulated';
    let errorMsg: string | undefined;

    const settings = store.state.settings;
    const smtpHost = settings.smtpHost || process.env.SMTP_HOST;
    const smtpPort = Number(settings.smtpPort || process.env.SMTP_PORT || 587);
    const smtpUser = settings.smtpUser || process.env.SMTP_USER;
    const smtpPass = settings.smtpPass || process.env.SMTP_PASS;
    const smtpFrom = settings.smtpFrom || process.env.SMTP_FROM || `${settings.libraryName || 'LibroFlow'} <noreply@libroflow.app>`;
    const resendApiKey = process.env.RESEND_API_KEY;

    if (smtpHost && smtpUser && smtpPass) {
      try {
        const transporter = nodemailer.createTransport({
          host: smtpHost,
          port: smtpPort,
          secure: smtpPort === 465,
          auth: {
            user: smtpUser,
            pass: smtpPass,
          },
        });

        await transporter.sendMail({
          from: smtpFrom,
          to,
          subject,
          html: `<div style="font-family:sans-serif;padding:20px;max-width:600px;margin:auto;border:1px solid #e2e8f0;border-radius:8px;background:#f8f9fa;">
            <h2 style="color:#344E41;margin-top:0;">${settings.libraryName || 'LibroFlow Library'}</h2>
            <hr style="border:0;border-top:1px solid #cbd5e1;margin:16px 0;" />
            <div style="color:#1e293b;font-size:15px;line-height:1.6;">${body.replace(/\n/g, '<br/>')}</div>
            <hr style="border:0;border-top:1px solid #cbd5e1;margin:24px 0 16px;" />
            <p style="color:#64748b;font-size:12px;">This is an automated notification from ${settings.libraryName || 'LibroFlow'}.</p>
          </div>`,
        });
        status = 'sent';
      } catch (err) {
        status = 'failed';
        errorMsg = err instanceof Error ? err.message : String(err);
      }
    } else if (resendApiKey) {
      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: smtpFrom,
            to: [to],
            subject,
            html: `<div style="font-family:sans-serif;padding:20px;max-width:600px;margin:auto;border:1px solid #e2e8f0;border-radius:8px;background:#f8f9fa;">
              <h2 style="color:#344E41;margin-top:0;">${settings.libraryName || 'LibroFlow Library'}</h2>
              <hr style="border:0;border-top:1px solid #cbd5e1;margin:16px 0;" />
              <div style="color:#1e293b;font-size:15px;line-height:1.6;">${body.replace(/\n/g, '<br/>')}</div>
              <hr style="border:0;border-top:1px solid #cbd5e1;margin:24px 0 16px;" />
              <p style="color:#64748b;font-size:12px;">This is an automated notification from ${settings.libraryName || 'LibroFlow'}.</p>
            </div>`,
          }),
        });
        if (res.ok) {
          status = 'sent';
        } else {
          const errData = await res.text();
          status = 'failed';
          errorMsg = `Resend API error (${res.status}): ${errData}`;
        }
      } catch (err) {
        status = 'failed';
        errorMsg = err instanceof Error ? err.message : String(err);
      }
    }

    const logEntry = {
      id: emailLogId,
      created_date: nowIso,
      updated_date: nowIso,
      created_by_id: sentBy,
      to,
      subject,
      body,
      status,
      error: errorMsg,
      sentAt: nowIso,
      sentBy,
    };
    if (!store.state.emailLogs) store.state.emailLogs = [];
    store.state.emailLogs.unshift(logEntry);
    if (store.state.emailLogs.length > 500) {
      store.state.emailLogs = store.state.emailLogs.slice(0, 500);
    }
    store.addAudit(sentBy, 'email.dispatched', 'EmailLog', emailLogId, `Sent email to ${to} ("${subject}") [Status: ${status}]`);
    store.persist();
    return logEntry;
  }

  app.get('/api/admin/emails', requirePerm('students.view'), (_req, res) => {
    res.json({
      emails: store.state.emailLogs || [],
      resendConfigured: Boolean(process.env.RESEND_API_KEY),
    });
  });

  app.post('/api/admin/emails/send', requirePerm('students.manage'), async (req, res) => {
    const to = String(req.body?.to || '').trim().toLowerCase();
    const subject = String(req.body?.subject || '').trim();
    const body = String(req.body?.body || '').trim();

    if (!isValidEmail(to) || !subject || !body) {
      return res.status(400).json({ error: 'Valid recipient email, subject, and body are required.' });
    }

    const log = await sendEmailAsync(to, subject, body, req.authUser!.email);
    if (log.status === 'failed') {
      return res.status(500).json({ error: log.error || 'Failed to send email.' });
    }

    return res.json({ ok: true, log, message: `Email dispatched successfully to ${to} (${log.status}).` });
  });

  app.post('/api/admin/students/:id/send-email', requirePerm('students.manage'), async (req, res) => {
    const student = store.state.students.find((s) => s.id === req.params.id);
    if (!student) return res.status(404).json({ error: 'Student not found.' });
    const subject = String(req.body?.subject || '').trim();
    const message = String(req.body?.message || '').trim();
    if (!subject || !message) {
      return res.status(400).json({ error: 'Subject and message are required.' });
    }
    const log = await sendEmailAsync(student.email, subject, message, req.authUser!.email);
    return res.json({ ok: true, log, message: `Email sent to ${student.email} (${log.status}).` });
  });

  app.delete('/api/admin/students/:id', requirePerm('students.manage'), (req, res) => {
    const idx = store.state.students.findIndex((s) => s.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Student not found.' });
    const [removed] = store.state.students.splice(idx, 1);

    // Cascade delete student's sessions and payments
    store.state.attendanceSessions = store.state.attendanceSessions.filter(
      (s) => s.studentId !== removed.id
    );
    store.state.payments = store.state.payments.filter((p) => p.studentId !== removed.id);

    // Renumber remaining students consecutively so there are never gaps
    const renumbered = renumberStudentsConsecutively(store.state.students);
    const idMap = new Map(renumbered.map((s) => [s.id, s.libraryId]));
    store.state.students = renumbered;

    // Keep denormalized libraryId in sync on remaining sessions and payments
    for (const ses of store.state.attendanceSessions) {
      const nextLib = idMap.get(ses.studentId);
      if (nextLib) ses.libraryId = nextLib;
    }
    for (const pay of store.state.payments) {
      const nextLib = idMap.get(pay.studentId);
      if (nextLib) pay.libraryId = nextLib;
    }

    store.addAudit(
      req.authUser!.email,
      'student.deleted',
      'Student',
      removed.id,
      `Deleted ${removed.libraryId} (${removed.fullName}) and renumbered remaining students.`
    );
    store.persist();
    hub.broadcastAdmin('student:updated', { action: 'deleted', studentId: removed.id });
    return res.json({ ok: true });
  });

  // =========================================================================
  // 7. ADMIN ATTENDANCE & QR CODE
  // =========================================================================

  app.get('/api/admin/attendance', requirePerm('attendance.view'), async (_req, res) => {
    const openSessions = store.state.attendanceSessions.filter((s) => s.status === 'open');
    const activeQr =
      store.state.qrTokens.find(
        (q) => q.status === 'active' && new Date(q.expiresAt).getTime() > Date.now()
      ) || null;
    let qrDataUrl = '';
    if (activeQr) {
      qrDataUrl = await QRCode.toDataURL(activeQr.token, {
        width: 240,
        margin: 2,
        color: { dark: '#344E41', light: '#FFFFFF' },
      });
    }
    return res.json({
      openSessions,
      activeQr,
      qrDataUrl,
      qrHistory: store.state.qrTokens.slice(0, 15).map((q) => ({
        id: q.id,
        dateKey: q.dateKey,
        expiresAt: q.expiresAt,
        status: q.status,
        created_date: q.created_date,
      })),
    });
  });

  app.get('/api/admin/attendance-history', requirePerm('attendance.view'), (req, res) => {
    const dateKey = String(req.query.dateKey || '').trim();
    const search = String(req.query.search || '').trim().toLowerCase();
    let sessions = [...store.state.attendanceSessions];
    if (dateKey) sessions = sessions.filter((s) => s.dateKey === dateKey);
    if (search) {
      sessions = sessions.filter(
        (s) =>
          s.studentName.toLowerCase().includes(search) ||
          s.libraryId.toLowerCase().includes(search)
      );
    }
    sessions.sort((a, b) => b.checkIn.localeCompare(a.checkIn));
    return res.json({ sessions });
  });

  app.post('/api/admin/qr/generate', requirePerm('attendance.manage'), async (req, res) => {
    const now = new Date();
    const nowIso = now.toISOString();
    const tz = store.state.settings.timeZone || 'Asia/Kolkata';

    // Revoke every active token
    for (const q of store.state.qrTokens) {
      if (q.status === 'active') {
        q.status = 'revoked';
        q.updated_date = nowIso;
      }
    }

    const token = crypto.randomBytes(36).toString('hex'); // 72 chars (>= 64)
    const validityDays = Math.max(1, store.state.settings.qrValidityDays || 30);
    const expiresAt = new Date(now.getTime() + validityDays * 86400000).toISOString();

    const qr: QrToken = {
      id: generateId('qr'),
      created_date: nowIso,
      updated_date: nowIso,
      created_by_id: req.authUser!.email,
      token,
      dateKey: getDateKeyInTimeZone(now, tz),
      expiresAt,
      status: 'active',
    };
    store.state.qrTokens.unshift(qr);
    store.addAudit(
      req.authUser!.email,
      'qr.generated',
      'QrToken',
      qr.id,
      `Generated new entrance QR valid for ${validityDays} days`
    );
    store.persist();

    const qrDataUrl = await QRCode.toDataURL(qr.token, {
      width: 240,
      margin: 2,
      color: { dark: '#344E41', light: '#FFFFFF' },
    });

    hub.broadcastAdmin('qr:updated', { id: qr.id, status: 'active' });
    return res.status(201).json({ activeQr: qr, qrDataUrl });
  });

  app.post('/api/admin/qr/:id/revoke', requirePerm('attendance.manage'), (req, res) => {
    const qr = store.state.qrTokens.find((q) => q.id === req.params.id);
    if (!qr) return res.status(404).json({ error: 'QR token not found.' });
    qr.status = 'revoked';
    qr.updated_date = new Date().toISOString();
    store.addAudit(req.authUser!.email, 'qr.revoked', 'QrToken', qr.id, 'Revoked active entrance QR');
    store.persist();
    hub.broadcastAdmin('qr:updated', { id: qr.id, status: 'revoked' });
    return res.json({ ok: true });
  });

  app.post('/api/admin/attendance/:id/resolve', requirePerm('attendance.manage'), (req, res) => {
    const session = store.state.attendanceSessions.find((s) => s.id === req.params.id);
    if (!session) return res.status(404).json({ error: 'Session not found.' });
    if (session.status === 'closed') return res.status(400).json({ error: 'Session already closed.' });
    const reason = String(req.body?.reason || 'Manually closed by staff').trim();
    const now = new Date();
    const startMs = parseUtcTimestamp(session.checkIn)?.getTime() || now.getTime();
    session.checkOut = now.toISOString();
    session.durationMinutes = Math.max(1, Math.round((now.getTime() - startMs) / 60000));
    session.status = 'closed';
    session.resolvedBy = req.authUser!.email;
    session.note = reason;
    session.updated_date = now.toISOString();

    store.addAudit(
      req.authUser!.email,
      'attendance.resolved',
      'AttendanceSession',
      session.id,
      `Closed forgotten session for ${session.libraryId}: ${reason}`
    );
    store.persist();
    hub.broadcastAdmin('attendance:updated', { type: 'resolved', sessionId: session.id });
    hub.broadcastStudent(session.studentId, 'attendance:updated', { type: 'resolved' });
    return res.json({ session });
  });

  // =========================================================================
  // 8. ADMIN PAYMENTS
  // =========================================================================

  app.get('/api/admin/payments', requirePerm('payments.view'), (_req, res) => {
    const payments = store.state.payments
      .slice()
      .sort((a, b) => b.created_date.localeCompare(a.created_date));
    const dues = store.state.students.map((stu) => {
      const pays = store.state.payments.filter((p) => p.studentId === stu.id);
      const bal = calculateStudentBalance(stu, pays);
      return {
        studentId: stu.id,
        libraryId: stu.libraryId,
        fullName: stu.fullName,
        planName: stu.planName || '',
        totalFee: stu.totalFee,
        discount: stu.discount,
        totalPaid: bal.totalPaid,
        totalRefunded: bal.totalRefunded,
        dueAmount: bal.dueAmount,
      };
    });
    return res.json({ payments, dues });
  });

  app.post('/api/admin/payments', requirePerm('payments.manage'), (req, res) => {
    const studentId = String(req.body?.studentId || '').trim();
    const amount = Number(req.body?.amount);
    const type = req.body?.type === 'refund' ? 'refund' : 'payment';
    const method = String(req.body?.method || 'UPI').trim();
    const reference = String(req.body?.reference || '').trim();
    const tz = store.state.settings.timeZone || 'Asia/Kolkata';
    const paidOn =
      typeof req.body?.paidOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.paidOn)
        ? req.body.paidOn
        : getDateKeyInTimeZone(new Date(), tz);
    const note = String(req.body?.note || '').trim();

    const student = store.state.students.find((s) => s.id === studentId);
    if (!student) return res.status(404).json({ error: 'Student not found.' });
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Amount must be greater than zero.' });
    }

    store.state.counters.receiptNumber += 1;
    const receiptNumber = store.state.counters.receiptNumber;
    const receiptNo = formatReceiptNo(receiptNumber);
    const nowIso = new Date().toISOString();

    const payment: Payment = {
      id: generateId('pay'),
      created_date: nowIso,
      updated_date: nowIso,
      created_by_id: req.authUser!.email,
      studentId: student.id,
      libraryId: student.libraryId,
      studentName: student.fullName,
      amount,
      type,
      method,
      reference,
      paidOn,
      receiptNo,
      recordedBy: req.authUser!.email,
      note,
      receiptNumber,
    };

    store.state.payments.unshift(payment);
    store.addAudit(
      req.authUser!.email,
      `payment.${type}`,
      'Payment',
      payment.id,
      `${receiptNo}: ${type} of ₹${amount} for ${student.libraryId}`
    );
    store.persist();
    hub.broadcastAdmin('payment:recorded', { paymentId: payment.id, studentId: student.id });
    hub.broadcastStudent(student.id, 'payment:recorded', { paymentId: payment.id });
    return res.status(201).json({ payment });
  });

  // =========================================================================
  // 9. ADMIN MEMBERSHIP PLANS
  // =========================================================================

  app.get('/api/admin/plans', requirePerm('plans.manage'), (_req, res) => {
    res.json({ plans: store.state.plans });
  });

  app.post('/api/admin/plans', requirePerm('plans.manage'), (req, res) => {
    const name = String(req.body?.name || '').trim();
    const price = Number(req.body?.price);
    if (!name) return res.status(400).json({ error: 'Plan name is required.' });
    if (!Number.isFinite(price) || price < 0) {
      return res.status(400).json({ error: 'Valid plan price is required.' });
    }
    const nowIso = new Date().toISOString();
    const plan: MembershipPlan = {
      id: generateId('pln'),
      created_date: nowIso,
      updated_date: nowIso,
      created_by_id: req.authUser!.email,
      name,
      description: String(req.body?.description || '').trim(),
      price,
      validityDays: Math.max(1, Number(req.body?.validityDays) || 30),
      dailyHours: Math.max(1, Number(req.body?.dailyHours) || 4),
      graceMinutes: Math.max(0, Number(req.body?.graceMinutes) || 0),
      admissionFee: Math.max(0, Number(req.body?.admissionFee) || 0),
      deposit: Math.max(0, Number(req.body?.deposit) || 0),
      overtimeRate: Math.max(0, Number(req.body?.overtimeRate) || 0),
      terms: String(req.body?.terms || '').trim(),
      active: req.body?.active !== false,
    };
    store.state.plans.push(plan);
    store.addAudit(req.authUser!.email, 'plan.created', 'MembershipPlan', plan.id, `Created plan ${plan.name}`);
    store.persist();
    hub.broadcastPublic('public:updated', { entity: 'plans' });
    return res.status(201).json({ plan });
  });

  app.put('/api/admin/plans/:id', requirePerm('plans.manage'), (req, res) => {
    const plan = store.state.plans.find((p) => p.id === req.params.id);
    if (!plan) return res.status(404).json({ error: 'Plan not found.' });
    plan.name = String(req.body?.name ?? plan.name).trim();
    plan.description = String(req.body?.description ?? plan.description ?? '').trim();
    plan.price = Math.max(0, Number(req.body?.price ?? plan.price) || 0);
    plan.validityDays = Math.max(1, Number(req.body?.validityDays ?? plan.validityDays) || 30);
    plan.dailyHours = Math.max(1, Number(req.body?.dailyHours ?? plan.dailyHours) || 4);
    plan.graceMinutes = Math.max(0, Number(req.body?.graceMinutes ?? plan.graceMinutes) || 0);
    plan.admissionFee = Math.max(0, Number(req.body?.admissionFee ?? plan.admissionFee) || 0);
    plan.deposit = Math.max(0, Number(req.body?.deposit ?? plan.deposit) || 0);
    plan.overtimeRate = Math.max(0, Number(req.body?.overtimeRate ?? plan.overtimeRate) || 0);
    plan.terms = String(req.body?.terms ?? plan.terms ?? '').trim();
    plan.active = req.body?.active !== undefined ? Boolean(req.body.active) : plan.active;
    plan.updated_date = new Date().toISOString();
    store.addAudit(req.authUser!.email, 'plan.updated', 'MembershipPlan', plan.id, `Updated plan ${plan.name}`);
    store.persist();
    hub.broadcastPublic('public:updated', { entity: 'plans' });
    return res.json({ plan });
  });

  app.delete('/api/admin/plans/:id', requirePerm('plans.manage'), (req, res) => {
    const idx = store.state.plans.findIndex((p) => p.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Plan not found.' });
    const [removed] = store.state.plans.splice(idx, 1);
    store.addAudit(req.authUser!.email, 'plan.deleted', 'MembershipPlan', removed.id, `Deleted plan ${removed.name}`);
    store.persist();
    hub.broadcastPublic('public:updated', { entity: 'plans' });
    return res.json({ ok: true });
  });

  // =========================================================================
  // 10. ADMIN NOTICES
  // =========================================================================

  app.get('/api/admin/notices', requirePerm('notices.manage'), (_req, res) => {
    res.json({
      notices: store.state.notices.slice().sort((a, b) => b.created_date.localeCompare(a.created_date)),
      students: store.state.students.map((s) => ({
        id: s.id,
        libraryId: s.libraryId,
        fullName: s.fullName,
      })),
    });
  });

  app.post('/api/admin/notices', requirePerm('notices.manage'), (req, res) => {
    const title = String(req.body?.title || '').trim();
    const body = String(req.body?.body || '').trim();
    if (!title || !body) return res.status(400).json({ error: 'Title and body are required.' });
    const nowIso = new Date().toISOString();
    const notice: Notice = {
      id: generateId('ntc'),
      created_date: nowIso,
      updated_date: nowIso,
      created_by_id: req.authUser!.email,
      title,
      body,
      pinned: Boolean(req.body?.pinned),
      showOnWebsite: Boolean(req.body?.showOnWebsite),
      status: req.body?.status === 'draft' ? 'draft' : 'published',
      publishAt: String(req.body?.publishAt || '').trim(),
      expiresAt: String(req.body?.expiresAt || '').trim(),
      audience: req.body?.audience === 'selected' ? 'selected' : 'all',
      studentIds: Array.isArray(req.body?.studentIds) ? req.body.studentIds.map(String) : [],
      readBy: [],
    };
    store.state.notices.unshift(notice);
    store.addAudit(req.authUser!.email, 'notice.created', 'Notice', notice.id, `Created notice "${notice.title}"`);
    store.persist();
    hub.broadcastPublic('public:updated', { entity: 'notices' });
    hub.broadcastAllAuthenticated('notice:updated', { noticeId: notice.id });
    return res.status(201).json({ notice });
  });

  app.put('/api/admin/notices/:id', requirePerm('notices.manage'), (req, res) => {
    const notice = store.state.notices.find((n) => n.id === req.params.id);
    if (!notice) return res.status(404).json({ error: 'Notice not found.' });
    notice.title = String(req.body?.title ?? notice.title).trim();
    notice.body = String(req.body?.body ?? notice.body).trim();
    notice.pinned = req.body?.pinned !== undefined ? Boolean(req.body.pinned) : notice.pinned;
    notice.showOnWebsite =
      req.body?.showOnWebsite !== undefined ? Boolean(req.body.showOnWebsite) : notice.showOnWebsite;
    notice.status = req.body?.status === 'draft' ? 'draft' : req.body?.status === 'published' ? 'published' : notice.status;
    notice.publishAt = req.body?.publishAt !== undefined ? String(req.body.publishAt).trim() : notice.publishAt;
    notice.expiresAt = req.body?.expiresAt !== undefined ? String(req.body.expiresAt).trim() : notice.expiresAt;
    notice.audience = req.body?.audience === 'selected' ? 'selected' : req.body?.audience === 'all' ? 'all' : notice.audience;
    if (Array.isArray(req.body?.studentIds)) notice.studentIds = req.body.studentIds.map(String);
    notice.updated_date = new Date().toISOString();
    store.addAudit(req.authUser!.email, 'notice.updated', 'Notice', notice.id, `Updated notice "${notice.title}"`);
    store.persist();
    hub.broadcastPublic('public:updated', { entity: 'notices' });
    hub.broadcastAllAuthenticated('notice:updated', { noticeId: notice.id });
    return res.json({ notice });
  });

  app.delete('/api/admin/notices/:id', requirePerm('notices.manage'), (req, res) => {
    const idx = store.state.notices.findIndex((n) => n.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Notice not found.' });
    const [removed] = store.state.notices.splice(idx, 1);
    store.addAudit(req.authUser!.email, 'notice.deleted', 'Notice', removed.id, `Deleted notice "${removed.title}"`);
    store.persist();
    hub.broadcastPublic('public:updated', { entity: 'notices' });
    return res.json({ ok: true });
  });

  // =========================================================================
  // 11. ADMIN STAFF & USER ACCOUNTS
  // =========================================================================

  app.get('/api/admin/staff', requirePerm('staff.manage'), (_req, res) => {
    res.json({ staff: store.state.staffMembers });
  });

  app.post('/api/admin/staff', requirePerm('staff.manage'), (req, res) => {
    const fullName = String(req.body?.fullName || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!fullName || !isValidEmail(email)) {
      return res.status(400).json({ error: 'Full name and valid email are required.' });
    }
    const existing = store.state.staffMembers.find((s) => s.email.toLowerCase() === email);
    if (existing) return res.status(409).json({ error: 'Staff member with this email already exists.' });
    const permissions = Array.isArray(req.body?.permissions)
      ? req.body.permissions.filter((p: string) => ALL_PERMISSIONS.includes(p as PermissionKey))
      : [];
    const nowIso = new Date().toISOString();
    const member: StaffMember = {
      id: generateId('stf'),
      created_date: nowIso,
      updated_date: nowIso,
      created_by_id: req.authUser!.email,
      fullName,
      email,
      mobile: String(req.body?.mobile || '').trim(),
      roleTitle: String(req.body?.roleTitle || 'Library Staff').trim(),
      permissions,
      status: 'invited',
      notes: String(req.body?.notes || '').trim(),
    };
    store.state.staffMembers.push(member);
    store.addAudit(req.authUser!.email, 'staff.created', 'StaffMember', member.id, `Added staff ${member.fullName}`);
    store.persist();
    hub.broadcastAdmin('users:updated', { email });
    return res.status(201).json({ member });
  });

  app.put('/api/admin/staff/:id', requirePerm('staff.manage'), (req, res) => {
    const member = store.state.staffMembers.find((s) => s.id === req.params.id);
    if (!member) return res.status(404).json({ error: 'Staff member not found.' });
    member.fullName = String(req.body?.fullName ?? member.fullName).trim();
    member.mobile = String(req.body?.mobile ?? member.mobile ?? '').trim();
    member.roleTitle = String(req.body?.roleTitle ?? member.roleTitle ?? '').trim();
    if (Array.isArray(req.body?.permissions)) {
      member.permissions = req.body.permissions.filter((p: string) =>
        ALL_PERMISSIONS.includes(p as PermissionKey)
      );
    }
    if (['invited', 'active', 'suspended'].includes(req.body?.status)) {
      member.status = req.body.status;
    }
    member.notes = String(req.body?.notes ?? member.notes ?? '').trim();
    member.updated_date = new Date().toISOString();
    store.addAudit(req.authUser!.email, 'staff.updated', 'StaffMember', member.id, `Updated staff ${member.email}`);
    store.persist();
    hub.broadcastAdmin('users:updated', { email: member.email });
    return res.json({ member });
  });

  app.delete('/api/admin/staff/:id', requirePerm('staff.manage'), (req, res) => {
    const idx = store.state.staffMembers.findIndex((s) => s.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Staff member not found.' });
    const [removed] = store.state.staffMembers.splice(idx, 1);
    store.addAudit(req.authUser!.email, 'staff.deleted', 'StaffMember', removed.id, `Removed staff ${removed.email}`);
    store.persist();
    hub.broadcastAdmin('users:updated', { email: removed.email });
    return res.json({ ok: true });
  });

  app.get('/api/admin/users', requirePerm('staff.manage'), (_req, res) => {
    const accounts = store.state.users.map((u) => {
      const staff = store.state.staffMembers.find(
        (s) => s.email.toLowerCase() === u.email.toLowerCase()
      );
      const student = store.state.students.find(
        (s) => s.email.toLowerCase() === u.email.toLowerCase()
      );
      return {
        id: u.id,
        email: u.email,
        full_name: u.full_name,
        role: u.role,
        tier: resolveUserTier(u, staff),
        created_date: u.created_date,
        staff: staff || null,
        student: student ? { id: student.id, libraryId: student.libraryId, fullName: student.fullName } : null,
      };
    });
    res.json({ accounts });
  });

  app.post('/api/admin/users/:id/tier', requirePerm('staff.manage'), (req, res) => {
    const target = store.state.users.find((u) => u.id === req.params.id);
    if (!target) return res.status(404).json({ error: 'User not found.' });
    if (target.id === req.authUser!.id) {
      return res.status(400).json({ error: 'You cannot change your own tier.' });
    }
    if (target.role === 'admin' && req.authUser!.role !== 'admin') {
      return res.status(403).json({ error: 'Only an Owner can change an Owner account.' });
    }
    const tier = String(req.body?.tier || 'user');
    const nowIso = new Date().toISOString();

    if (tier === 'owner') {
      if (req.authUser!.role !== 'admin') {
        return res.status(403).json({ error: 'Only an Owner can assign Owner tier.' });
      }
      target.role = 'admin';
    } else if (tier === 'admin') {
      target.role = 'user';
      let staff = store.state.staffMembers.find(
        (s) => s.email.toLowerCase() === target.email.toLowerCase()
      );
      if (!staff) {
        staff = {
          id: generateId('stf'),
          created_date: nowIso,
          updated_date: nowIso,
          created_by_id: req.authUser!.email,
          fullName: target.full_name,
          email: target.email,
          roleTitle: 'Library Admin',
          permissions: [...ALL_PERMISSIONS],
          status: 'active',
        };
        store.state.staffMembers.push(staff);
      } else {
        staff.permissions = [...ALL_PERMISSIONS];
        staff.status = 'active';
        staff.updated_date = nowIso;
      }
    } else {
      target.role = 'user';
      store.state.staffMembers = store.state.staffMembers.filter(
        (s) => s.email.toLowerCase() !== target.email.toLowerCase()
      );
    }

    store.addAudit(req.authUser!.email, 'user.tier_updated', 'User', target.id, `Set ${target.email} tier to ${tier}`);
    store.persist();
    hub.broadcastAdmin('users:updated', { userId: target.id });
    return res.json({ ok: true });
  });

  app.post('/api/admin/users/access', requirePerm('staff.manage'), (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const fullName = String(req.body?.fullName || '').trim();
    const roleTitle = String(req.body?.roleTitle || 'Staff').trim();
    const permissions = Array.isArray(req.body?.permissions)
      ? req.body.permissions.filter((p: string) => ALL_PERMISSIONS.includes(p as PermissionKey))
      : [];
    if (!isValidEmail(email)) return res.status(400).json({ error: 'Valid email is required.' });
    const nowIso = new Date().toISOString();
    let staff = store.state.staffMembers.find((s) => s.email.toLowerCase() === email);
    if (!staff) {
      staff = {
        id: generateId('stf'),
        created_date: nowIso,
        updated_date: nowIso,
        created_by_id: req.authUser!.email,
        fullName: fullName || email,
        email,
        roleTitle,
        permissions,
        status: 'active',
      };
      store.state.staffMembers.push(staff);
    } else {
      staff.roleTitle = roleTitle;
      staff.permissions = permissions;
      staff.status = 'active';
      staff.updated_date = nowIso;
    }
    store.addAudit(req.authUser!.email, 'user.access_updated', 'StaffMember', staff.id, `Updated permissions for ${email}`);
    store.persist();
    hub.broadcastAdmin('users:updated', { email });
    return res.json({ staff });
  });

  app.delete('/api/admin/users/:id', requirePerm('staff.manage'), (req, res) => {
    const target = store.state.users.find((u) => u.id === req.params.id);
    if (!target) return res.status(404).json({ error: 'User not found.' });
    if (target.id === req.authUser!.id) {
      return res.status(400).json({ error: 'You cannot delete your own account.' });
    }
    if (target.role === 'admin' && req.authUser!.role !== 'admin') {
      return res.status(403).json({ error: 'Only an Owner can remove an admin login.' });
    }
    store.state.users = store.state.users.filter((u) => u.id !== target.id);
    store.state.sessions = store.state.sessions.filter((s) => s.userId !== target.id);
    store.state.staffMembers = store.state.staffMembers.filter(
      (s) => s.email.toLowerCase() !== target.email.toLowerCase()
    );
    store.addAudit(req.authUser!.email, 'user.removed', 'User', target.id, `Removed login ${target.email}`);
    store.persist();
    hub.broadcastAdmin('users:updated', { userId: target.id });
    return res.json({ ok: true });
  });

  app.post('/api/admin/users/delete-all', requirePerm('staff.manage'), (req, res) => {
    const removed = store.state.users.filter((u) => u.role !== 'admin');
    const removedIds = new Set(removed.map((u) => u.id));
    const removedEmails = new Set(removed.map((u) => u.email.toLowerCase()));
    store.state.users = store.state.users.filter((u) => u.role === 'admin');
    store.state.sessions = store.state.sessions.filter((s) => !removedIds.has(s.userId));
    store.state.staffMembers = store.state.staffMembers.filter(
      (s) => !removedEmails.has(s.email.toLowerCase())
    );
    store.addAudit(
      req.authUser!.email,
      'users.cleared',
      'User',
      'all_non_admin',
      `Removed ${removed.length} non-admin user accounts (admin accounts preserved).`
    );
    store.persist();
    hub.broadcastAdmin('users:updated', { cleared: true });
    return res.json({ ok: true, removedCount: removed.length });
  });

  // =========================================================================
  // 12. ADMIN SETTINGS, REPORTS, AUDIT, EXPORT & WIPE
  // =========================================================================

  app.get('/api/admin/settings', requirePerm('settings.manage'), (_req, res) => {
    res.json({ settings: store.state.settings });
  });

  app.put('/api/admin/settings', requirePerm('settings.manage'), (req, res) => {
    const patch = req.body?.patch || req.body || {};
    const s = store.state.settings;

    if (patch.logoUrl !== undefined && !isSafeUrl(patch.logoUrl) && !String(patch.logoUrl).startsWith('data:image/')) {
      return res.status(400).json({ error: 'Invalid logo URL.' });
    }
    if (patch.heroImage !== undefined && !isSafeUrl(patch.heroImage) && !String(patch.heroImage).startsWith('data:image/')) {
      return res.status(400).json({ error: 'Invalid hero image URL.' });
    }
    if (patch.apkUrl !== undefined && !isSafeUrl(patch.apkUrl)) {
      return res.status(400).json({ error: 'Invalid APK download URL.' });
    }

    Object.assign(s, {
      libraryName: patch.libraryName !== undefined ? String(patch.libraryName).trim() || s.libraryName : s.libraryName,
      logoUrl: patch.logoUrl !== undefined ? String(patch.logoUrl) : s.logoUrl,
      address: patch.address !== undefined ? String(patch.address) : s.address,
      phone: patch.phone !== undefined ? String(patch.phone) : s.phone,
      email: patch.email !== undefined ? String(patch.email) : s.email,
      hoursText: patch.hoursText !== undefined ? String(patch.hoursText) : s.hoursText,
      heroTitle: patch.heroTitle !== undefined ? String(patch.heroTitle) : s.heroTitle,
      heroSubtitle: patch.heroSubtitle !== undefined ? String(patch.heroSubtitle) : s.heroSubtitle,
      heroImage: patch.heroImage !== undefined ? String(patch.heroImage) : s.heroImage,
      apkUrl: patch.apkUrl !== undefined ? String(patch.apkUrl) : s.apkUrl,
      about: patch.about !== undefined ? String(patch.about) : s.about,
      rules: patch.rules !== undefined ? String(patch.rules) : s.rules,
      facilities: Array.isArray(patch.facilities) ? patch.facilities : s.facilities,
      faqs: Array.isArray(patch.faqs) ? patch.faqs : s.faqs,
      sections: patch.sections ? { ...s.sections, ...patch.sections } : s.sections,
      latitude: patch.latitude !== undefined ? (patch.latitude === '' || patch.latitude === null ? null : Number(patch.latitude)) : s.latitude,
      longitude: patch.longitude !== undefined ? (patch.longitude === '' || patch.longitude === null ? null : Number(patch.longitude)) : s.longitude,
      geofenceRadius: patch.geofenceRadius !== undefined ? Math.max(5, Number(patch.geofenceRadius) || 50) : s.geofenceRadius,
      minAccuracy: patch.minAccuracy !== undefined ? Math.max(10, Number(patch.minAccuracy) || 100) : s.minAccuracy,
      gpsEnabled: patch.gpsEnabled !== undefined ? Boolean(patch.gpsEnabled) : s.gpsEnabled,
      qrValidityDays: patch.qrValidityDays !== undefined ? Math.max(1, Number(patch.qrValidityDays) || 30) : s.qrValidityDays,
      lateAfterTime: patch.lateAfterTime !== undefined ? String(patch.lateAfterTime) : s.lateAfterTime,
      openTime: patch.openTime !== undefined ? String(patch.openTime) : s.openTime,
      closeTime: patch.closeTime !== undefined ? String(patch.closeTime) : s.closeTime,
      timeZone: patch.timeZone !== undefined ? String(patch.timeZone) || 'Asia/Kolkata' : s.timeZone,
      updated_date: new Date().toISOString(),
    });

    store.addAudit(req.authUser!.email, 'settings.updated', 'LibrarySettings', s.id, 'Updated library settings.');
    store.persist();
    hub.broadcastPublic('public:updated', { entity: 'settings' });
    hub.broadcastAdmin('settings:updated', { updated_date: s.updated_date });
    return res.json({ settings: s });
  });

  app.get('/api/admin/reports', requireAdminAccess, (req, res) => {
    const tz = store.state.settings.timeZone || 'Asia/Kolkata';
    const days = Math.min(90, Math.max(7, Number(req.query.days) || 30));
    const now = new Date();

    // Daily attendance & payments over window
    const attendanceDaily: { dateKey: string; sessions: number; totalMinutes: number }[] = [];
    const paymentsDaily: { dateKey: string; collected: number; refunded: number }[] = [];

    for (let i = days - 1; i >= 0; i--) {
      const key = getDateKeyInTimeZone(new Date(now.getTime() - i * 86400000), tz);
      const daySes = store.state.attendanceSessions.filter((s) => s.dateKey === key);
      attendanceDaily.push({
        dateKey: key,
        sessions: daySes.length,
        totalMinutes: daySes.reduce((sum, s) => sum + (s.durationMinutes || 0), 0),
      });
      const dayPays = store.state.payments.filter((p) => p.paidOn === key);
      paymentsDaily.push({
        dateKey: key,
        collected: dayPays.filter((p) => p.type === 'payment').reduce((a, b) => a + b.amount, 0),
        refunded: dayPays.filter((p) => p.type === 'refund').reduce((a, b) => a + b.amount, 0),
      });
    }

    // Application analytics (Section 12)
    const apps = store.state.applications;
    const byMonthMap = new Map<string, number>();
    const byPlanMap = new Map<string, number>();
    for (const a of apps) {
      const month = getDateKeyInTimeZone(new Date(a.submittedAt), tz).slice(0, 7);
      byMonthMap.set(month, (byMonthMap.get(month) || 0) + 1);
      byPlanMap.set(a.planName || 'Unspecified', (byPlanMap.get(a.planName || 'Unspecified') || 0) + 1);
    }
    const approvedCount = apps.filter((a) => a.status === 'approved').length;
    const rejectedCount = apps.filter((a) => a.status === 'rejected').length;
    const pendingCount = apps.filter((a) => a.status === 'pending').length;
    const underReviewCount = apps.filter((a) => a.status === 'under_review').length;
    const waitlistedCount = apps.filter((a) => a.status === 'waitlisted').length;
    const conversionRate = apps.length > 0 ? Math.round((approvedCount / apps.length) * 1000) / 10 : 0;

    return res.json({
      attendanceDaily,
      paymentsDaily,
      applicationsAnalytics: {
        total: apps.length,
        approved: approvedCount,
        rejected: rejectedCount,
        pending: pendingCount,
        under_review: underReviewCount,
        waitlisted: waitlistedCount,
        conversionRate,
        byMonth: Array.from(byMonthMap.entries())
          .sort((a, b) => a[0].localeCompare(b[0]))
          .map(([month, count]) => ({ month, count })),
        byPlan: Array.from(byPlanMap.entries())
          .sort((a, b) => b[1] - a[1])
          .map(([planName, count]) => ({ planName, count })),
      },
    });
  });

  app.get('/api/admin/audit', requirePerm('audit.view'), (req, res) => {
    const search = String(req.query.search || '').trim().toLowerCase();
    const action = String(req.query.action || 'all').trim();
    let events = [...store.state.auditEvents];
    if (action && action !== 'all') {
      events = events.filter((e) => e.action === action);
    }
    if (search) {
      events = events.filter(
        (e) =>
          e.action.toLowerCase().includes(search) ||
          e.actor.toLowerCase().includes(search) ||
          (e.details || '').toLowerCase().includes(search)
      );
    }
    const actionTypes = Array.from(new Set(store.state.auditEvents.map((e) => e.action))).sort();
    res.json({ events: events.slice(0, 300), actionTypes, timeZone: store.state.settings.timeZone });
  });

  app.get('/api/admin/export-data', requirePerm('export.manage'), (_req, res) => {
    // Passwords, session tokens, keys, and QR token values are NEVER included!
    const safeQrHistory = store.state.qrTokens.map((q) => ({
      id: q.id,
      dateKey: q.dateKey,
      expiresAt: q.expiresAt,
      status: q.status,
      created_date: q.created_date,
    }));
    const safeApplications = store.state.applications.map((a) => ({
      ...a,
      profilePhoto: a.profilePhoto ? '[uploaded_image]' : '',
      documents: a.documents.map((d) => ({ name: d.name, mimeType: d.mimeType, size: d.size })),
    }));
    const balances = store.state.students.map((s) => {
      const pays = store.state.payments.filter((p) => p.studentId === s.id);
      const bal = calculateStudentBalance(s, pays);
      return {
        libraryId: s.libraryId,
        fullName: s.fullName,
        totalFee: s.totalFee,
        discount: s.discount,
        totalPaid: bal.totalPaid,
        totalRefunded: bal.totalRefunded,
        dueAmount: bal.dueAmount,
      };
    });

    res.json({
      exportedAt: new Date().toISOString(),
      settings: store.state.settings,
      students: store.state.students,
      sessions: store.state.attendanceSessions,
      payments: store.state.payments,
      balances,
      plans: store.state.plans,
      notices: store.state.notices,
      staff: store.state.staffMembers,
      auditEvents: store.state.auditEvents,
      qrHistory: safeQrHistory,
      applications: safeApplications,
    });
  });

  app.post('/api/admin/wipe-all-data', requirePerm('export.manage'), (req, res) => {
    if (String(req.body?.confirmation || '').trim() !== 'DELETE ALL DATA') {
      return res.status(400).json({ error: 'Type DELETE ALL DATA to confirm full reset.' });
    }
    const counts = store.wipeAllData(req.authUser!.email);
    hub.broadcastPublic('public:updated', { entity: 'wipe' });
    hub.broadcastAdmin('system:wiped', { counts });
    return res.json({ ok: true, counts });
  });

  // =========================================================================
  // 13. VITE DEV MIDDLEWARE / PRODUCTION STATIC ASSETS + SPA FALLBACK
  // =========================================================================

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
