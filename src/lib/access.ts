import type { AuthSessionUser, PermissionKey, StaffMember, UserAccount, UserTier } from './types';

export const ALL_PERMISSIONS: PermissionKey[] = [
  'students.view',
  'students.manage',
  'applications.view',
  'applications.manage',
  'attendance.view',
  'attendance.manage',
  'payments.view',
  'payments.manage',
  'plans.manage',
  'notices.manage',
  'settings.manage',
  'audit.view',
  'staff.manage',
  'export.manage',
];

export interface PermissionGroup {
  label: string;
  permissions: { key: PermissionKey; label: string }[];
}

export const PERMISSION_GROUPS: PermissionGroup[] = [
  {
    label: 'Students & Records',
    permissions: [
      { key: 'students.view', label: 'View students & files' },
      { key: 'students.manage', label: 'Create, edit, invite & delete students' },
    ],
  },
  {
    label: 'Membership Applications',
    permissions: [
      { key: 'applications.view', label: 'View membership applications' },
      { key: 'applications.manage', label: 'Review, approve, reject & delete applications' },
    ],
  },
  {
    label: 'Attendance & QR',
    permissions: [
      { key: 'attendance.view', label: 'View live attendance & history' },
      { key: 'attendance.manage', label: 'Generate/revoke QR & resolve sessions' },
    ],
  },
  {
    label: 'Payments & Fees',
    permissions: [
      { key: 'payments.view', label: 'View fee ledger & dues' },
      { key: 'payments.manage', label: 'Record payments & refunds' },
    ],
  },
  {
    label: 'Library Operations',
    permissions: [
      { key: 'plans.manage', label: 'Manage membership plans' },
      { key: 'notices.manage', label: 'Publish & manage notices' },
      { key: 'settings.manage', label: 'Edit library & website settings' },
    ],
  },
  {
    label: 'Administration',
    permissions: [
      { key: 'audit.view', label: 'View audit log' },
      { key: 'staff.manage', label: 'Manage staff & user accounts' },
      { key: 'export.manage', label: 'Export data & system reset' },
    ],
  },
];

const MANAGE_IMPLIES_VIEW: Partial<Record<PermissionKey, PermissionKey>> = {
  'students.view': 'students.manage',
  'applications.view': 'applications.manage',
  'attendance.view': 'attendance.manage',
  'payments.view': 'payments.manage',
};

export function hasPermission(
  user: Pick<AuthSessionUser, 'role' | 'permissions'> | null | undefined,
  required: PermissionKey
): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  const perms = user.permissions || [];
  if (perms.includes(required)) return true;
  const impliedBy = MANAGE_IMPLIES_VIEW[required];
  if (impliedBy && perms.includes(impliedBy)) return true;
  return false;
}

export function hasAnyAdminAccess(
  user: Pick<AuthSessionUser, 'role' | 'permissions'> | null | undefined
): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return (user.permissions?.length ?? 0) > 0;
}

export function resolveUserTier(user: UserAccount, staff?: StaffMember | null): UserTier {
  if (user.role === 'admin') return 'owner';
  if (
    staff &&
    staff.status === 'active' &&
    ALL_PERMISSIONS.every((perm) => staff.permissions.includes(perm))
  ) {
    return 'admin';
  }
  return 'user';
}
