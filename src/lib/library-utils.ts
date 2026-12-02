import type { MembershipPlan, Notice, Payment, Student } from './types';

export function formatLibraryId(num: number): string {
  return `LIB-${String(Math.max(1, Math.floor(num))).padStart(3, '0')}`;
}

export function formatReceiptNo(num: number): string {
  return `RCT-${String(Math.max(1, Math.floor(num))).padStart(5, '0')}`;
}

export function formatApplicationNumber(num: number): string {
  return `APP-${String(Math.max(1, Math.floor(num))).padStart(5, '0')}`;
}

export function formatRupees(amount: number | undefined | null): string {
  const val = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  return `₹${Math.round(val).toLocaleString('en-IN')}`;
}

export function calculatePlanApplicationTotal(
  plan: Pick<MembershipPlan, 'price' | 'admissionFee' | 'deposit'>
): number {
  return (Number(plan.price) || 0) + (Number(plan.admissionFee) || 0) + (Number(plan.deposit) || 0);
}

export function calculateStudentTotalFee(
  plan: Pick<MembershipPlan, 'price' | 'admissionFee'>
): number {
  return (Number(plan.price) || 0) + (Number(plan.admissionFee) || 0);
}

export function calculateStudentBalance(
  student: Pick<Student, 'totalFee' | 'discount'>,
  payments: Pick<Payment, 'amount' | 'type'>[]
): { rawBalance: number; dueAmount: number; totalPaid: number; totalRefunded: number } {
  let totalPaid = 0;
  let totalRefunded = 0;
  for (const p of payments) {
    if (p.type === 'refund') {
      totalRefunded += Number(p.amount) || 0;
    } else {
      totalPaid += Number(p.amount) || 0;
    }
  }
  const rawBalance =
    (Number(student.totalFee) || 0) -
    (Number(student.discount) || 0) -
    totalPaid +
    totalRefunded;
  return {
    rawBalance,
    dueAmount: Math.max(0, rawBalance),
    totalPaid,
    totalRefunded,
  };
}

export function renumberStudentsConsecutively<
  T extends { id: string; libraryNumber: number; libraryId: string }
>(students: T[]): T[] {
  const sorted = [...students].sort((a, b) => a.libraryNumber - b.libraryNumber);
  return sorted.map((student, index) => {
    const nextNum = index + 1;
    return {
      ...student,
      libraryNumber: nextNum,
      libraryId: formatLibraryId(nextNum),
    };
  });
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + Math.max(0, Math.floor(days)));
  return dt.toISOString().slice(0, 10);
}

export function getDateKeyInTimeZone(date: Date, timeZone = 'Asia/Kolkata'): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
    const month = parts.find((p) => p.type === 'month')?.value ?? '01';
    const day = parts.find((p) => p.type === 'day')?.value ?? '01';
    return `${year}-${month}-${day}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function parseUtcTimestamp(iso: string | undefined | null): Date | null {
  if (!iso) return null;
  const trimmed = iso.trim();
  if (!trimmed) return null;
  const hasZone = /([zZ]|[+-]\d{2}:\d{2})$/.test(trimmed);
  const normalized = hasZone ? trimmed : `${trimmed}Z`;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatLocalDateTime(
  iso: string | undefined | null,
  timeZone = 'Asia/Kolkata'
): string {
  const dt = parseUtcTimestamp(iso);
  if (!dt) return '—';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(dt);
  } catch {
    return dt.toISOString();
  }
}

export function formatLocalTime(
  iso: string | undefined | null,
  timeZone = 'Asia/Kolkata'
): string {
  const dt = parseUtcTimestamp(iso);
  if (!dt) return '—';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(dt);
  } catch {
    return dt.toISOString();
  }
}

export function formatDurationMinutes(minutes: number | undefined | null): string {
  const total = Math.max(0, Math.round(Number(minutes) || 0));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function calculateOvertimeMinutes(todayMinutes: number, dailyHours: number): number {
  const limit = Math.max(0, Number(dailyHours) || 0) * 60;
  return Math.max(0, Math.round(todayMinutes) - limit);
}

export function haversineDistanceMetres(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export interface GeofenceCheckResult {
  ok: boolean;
  distanceMetres: number | null;
  message: string;
}

export function evaluateGeofence(params: {
  gpsEnabled: boolean;
  libraryLat?: number | null;
  libraryLng?: number | null;
  geofenceRadius: number;
  minAccuracy: number;
  lat?: number | null;
  lng?: number | null;
  accuracy?: number | null;
}): GeofenceCheckResult {
  if (!params.gpsEnabled) {
    return { ok: true, distanceMetres: 0, message: 'GPS verification is disabled by the library.' };
  }
  if (
    params.libraryLat == null ||
    params.libraryLng == null ||
    !Number.isFinite(params.libraryLat) ||
    !Number.isFinite(params.libraryLng)
  ) {
    return {
      ok: true,
      distanceMetres: 0,
      message: 'Library GPS coordinates are not set yet — location accepted.',
    };
  }
  if (
    params.lat == null ||
    params.lng == null ||
    !Number.isFinite(params.lat) ||
    !Number.isFinite(params.lng)
  ) {
    return {
      ok: false,
      distanceMetres: null,
      message: 'Location coordinates are required while GPS verification is enabled.',
    };
  }
  const acc = Number(params.accuracy ?? 0);
  if (Number.isFinite(acc) && acc > params.minAccuracy) {
    return {
      ok: false,
      distanceMetres: null,
      message: `GPS accuracy (${Math.round(acc)}m) is weaker than the required ${params.minAccuracy}m.`,
    };
  }
  const distance = Math.round(
    haversineDistanceMetres(params.lat, params.lng, params.libraryLat, params.libraryLng)
  );
  if (distance > params.geofenceRadius) {
    return {
      ok: false,
      distanceMetres: distance,
      message: `You are ${distance}m away from the library (allowed radius: ${params.geofenceRadius}m).`,
    };
  }
  return {
    ok: true,
    distanceMetres: distance,
    message: `Location verified (${distance}m from library entrance).`,
  };
}

export function calculateAgeYears(dob: string, referenceDate = new Date()): number | null {
  if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return null;
  const [y, m, d] = dob.split('-').map(Number);
  const birth = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(birth.getTime())) return null;
  let age = referenceDate.getUTCFullYear() - birth.getUTCFullYear();
  const monthDiff = referenceDate.getUTCMonth() - birth.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && referenceDate.getUTCDate() < birth.getUTCDate())) {
    age -= 1;
  }
  return age;
}

export function isMinorApplicant(dob: string, referenceDate = new Date()): boolean {
  const age = calculateAgeYears(dob, referenceDate);
  return age !== null && age < 18;
}

export function isNoticeLive(notice: Notice, now = new Date()): boolean {
  if (notice.status !== 'published') return false;
  const nowMs = now.getTime();
  if (notice.publishAt) {
    const start = parseUtcTimestamp(notice.publishAt);
    if (start && start.getTime() > nowMs) return false;
  }
  if (notice.expiresAt) {
    const end = parseUtcTimestamp(notice.expiresAt);
    if (end && end.getTime() < nowMs) return false;
  }
  return true;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

export function isSafeUrl(url: string | undefined | null): boolean {
  if (!url) return true;
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function escapeCsvCell(value: unknown): string {
  const str = value == null ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];
  return lines.join('\r\n');
}
