export type AccountStatus = 'invited' | 'active' | 'suspended' | 'inactive' | 'archived';
export type AttendanceStatus = 'open' | 'closed';
export type PaymentType = 'payment' | 'refund';
export type NoticeStatus = 'draft' | 'published';
export type NoticeAudience = 'all' | 'selected';
export type QrStatus = 'active' | 'revoked';
export type StaffStatus = 'invited' | 'active' | 'suspended';
export type UserRole = 'admin' | 'user';
export type UserTier = 'owner' | 'admin' | 'user';

export type ApplicationStatus =
  | 'pending'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'waitlisted';

export type PermissionKey =
  | 'students.view'
  | 'students.manage'
  | 'attendance.view'
  | 'attendance.manage'
  | 'payments.view'
  | 'payments.manage'
  | 'plans.manage'
  | 'notices.manage'
  | 'settings.manage'
  | 'audit.view'
  | 'staff.manage'
  | 'export.manage'
  | 'applications.view'
  | 'applications.manage';

export interface BaseEntity {
  id: string;
  created_date: string;
  updated_date: string;
  created_by_id: string;
}

export interface UserAccount {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  created_date: string;
  mfaEnabled?: boolean;
}

export interface Student extends BaseEntity {
  libraryId: string;
  libraryNumber: number;
  fullName: string;
  email: string;
  mobile: string;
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
  admissionDate: string; // YYYY-MM-DD
  planId?: string;
  planName?: string;
  dailyHours: number;
  membershipStart?: string; // YYYY-MM-DD
  membershipExpiry?: string; // YYYY-MM-DD
  totalFee: number;
  discount: number;
  accountStatus: AccountStatus;
  notes?: string;
}

export interface AttendanceSession extends BaseEntity {
  studentId: string;
  libraryId: string;
  studentName: string;
  checkIn: string; // ISO UTC
  checkOut?: string; // ISO UTC
  durationMinutes?: number;
  status: AttendanceStatus;
  dateKey: string; // YYYY-MM-DD in library timezone
  resolvedBy?: string;
  note?: string;
}

export interface Payment extends BaseEntity {
  studentId: string;
  libraryId: string;
  studentName: string;
  amount: number;
  type: PaymentType;
  method: string;
  reference?: string;
  paidOn: string; // YYYY-MM-DD
  receiptNo: string; // RCT-00001
  recordedBy: string;
  note?: string;
  receiptNumber: number;
}

export interface MembershipPlan extends BaseEntity {
  name: string;
  description?: string;
  price: number;
  validityDays: number;
  dailyHours: number;
  graceMinutes: number;
  admissionFee: number;
  deposit: number;
  overtimeRate: number;
  terms?: string;
  active: boolean;
}

export interface Notice extends BaseEntity {
  title: string;
  body: string;
  pinned: boolean;
  showOnWebsite: boolean;
  status: NoticeStatus;
  publishAt?: string;
  expiresAt?: string;
  audience: NoticeAudience;
  studentIds: string[];
  readBy: string[];
}

export interface QrToken extends BaseEntity {
  token: string;
  dateKey: string;
  expiresAt: string;
  status: QrStatus;
}

export interface LibraryFacility {
  title: string;
  text: string;
}

export interface LibraryFaq {
  q: string;
  a: string;
}

export interface LibrarySections {
  about: boolean;
  facilities: boolean;
  membership: boolean;
  rules: boolean;
  faqs: boolean;
  notices: boolean;
  contact: boolean;
}

export interface LibrarySettings extends BaseEntity {
  libraryName: string;
  logoUrl?: string;
  address?: string;
  phone?: string;
  email?: string;
  hoursText?: string;
  heroTitle: string;
  heroSubtitle: string;
  heroImage?: string;
  apkUrl?: string;
  about: string;
  rules: string;
  facilities: LibraryFacility[];
  faqs: LibraryFaq[];
  sections: LibrarySections;
  latitude?: number | null;
  longitude?: number | null;
  geofenceRadius: number;
  minAccuracy: number;
  gpsEnabled: boolean;
  qrValidityDays: number;
  lateAfterTime?: string;
  openTime?: string;
  closeTime?: string;
  timeZone: string;
  smtpHost?: string;
  smtpPort?: number;
  smtpUser?: string;
  smtpPass?: string;
  smtpFrom?: string;
}

export interface StaffMember extends BaseEntity {
  fullName: string;
  email: string;
  mobile?: string;
  roleTitle?: string;
  permissions: PermissionKey[];
  status: StaffStatus;
  notes?: string;
}

export interface AuditEvent extends BaseEntity {
  action: string;
  actor: string;
  entityType?: string;
  entityId?: string;
  details?: string;
}

export interface ApplicationDocument {
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string;
}

export interface MembershipApplication extends BaseEntity {
  applicationNumber: string; // APP-00001
  applicationSeq: number;
  fullName: string;
  dob: string;
  gender?: string;
  bloodGroup?: string;
  mobile: string;
  whatsapp?: string;
  email: string;
  fatherName?: string;
  motherName?: string;
  guardianName?: string;
  guardianMobile?: string;
  guardianConsent?: boolean;
  address: string;
  city?: string;
  state?: string;
  pincode?: string;
  emergencyContact: string;
  emergencyContactName?: string;
  institution?: string;
  course?: string;
  examPrep?: string;
  occupation?: string;
  planId: string;
  planName: string;
  planPrice: number;
  admissionFee: number;
  deposit: number;
  totalAmount: number;
  preferredAdmissionDate?: string;
  preferredShift?: string;
  additionalMessage?: string;
  profilePhoto?: string;
  documents: ApplicationDocument[];
  declarationAccepted: boolean;
  status: ApplicationStatus;
  adminNotes?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  studentId?: string;
  submittedAt: string;
  idempotencyKey?: string;
}

export interface AuthSessionUser {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  tier: UserTier;
  permissions: PermissionKey[];
  isStaff: boolean;
  studentId?: string | null;
  libraryId?: string | null;
  mfaEnabled?: boolean;
}

export interface PublicSitePayload {
  site: LibrarySettings;
  plans: MembershipPlan[];
  notices: Notice[];
}

export interface EmailLog {
  id: string;
  to: string;
  subject: string;
  body: string;
  status: 'sent' | 'simulated' | 'failed';
  error?: string;
  sentAt: string;
  sentBy: string;
}

export interface ApplicationSummaryCounts {
  total: number;
  pending: number;
  under_review: number;
  approved: number;
  rejected: number;
  waitlisted: number;
}
