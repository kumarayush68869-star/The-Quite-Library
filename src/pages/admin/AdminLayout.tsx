import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  BookMarked,
  ClipboardCheck,
  Clock,
  CreditCard,
  Database,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  History,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Radio,
  Settings,
  ShieldCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { hasPermission } from '../../lib/access';
import { useAuth } from '../../lib/auth';
import { useRealtime, useRealtimeEvent } from '../../lib/realtime';
import { Link, useRouter } from '../../lib/router';
import type { PermissionKey } from '../../lib/types';
import { LibraryLogoMark, StatusBadge } from '../../components/shared/Bits';

interface NavGroup {
  label: string;
  items: {
    to: string;
    label: string;
    icon: React.ReactNode;
    permission?: PermissionKey;
    badge?: number;
  }[];
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, libraryName, logout } = useAuth();
  const { pathname, navigate } = useRouter();
  const { connected, onlineAdmins, liveAlerts, dismissAlert } = useRealtime();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pendingAppsCount, setPendingAppsCount] = useState<number>(0);

  const fetchPendingCount = useCallback(async () => {
    if (!user || !hasPermission(user, 'applications.view')) return;
    try {
      const res = await apiRequest<{ summary: { pending: number } }>(
        '/api/admin/applications?status=pending'
      );
      setPendingAppsCount(res.summary.pending);
    } catch {
      // ignore if permission absent
    }
  }, [user]);

  useEffect(() => {
    fetchPendingCount();
  }, [fetchPendingCount]);

  useRealtimeEvent(['application:submitted', 'application:updated', 'system:wiped'], () => {
    fetchPendingCount();
  });

  if (!user) return null;

  const groups: NavGroup[] = [
    {
      label: 'Overview',
      items: [
        {
          to: '/admin',
          label: 'Dashboard',
          icon: <LayoutDashboard className="w-4 h-4" />,
        },
        {
          to: '/admin/applications',
          label: 'Membership Applications',
          icon: <ClipboardCheck className="w-4 h-4" />,
          permission: 'applications.view',
          badge: pendingAppsCount,
        },
      ],
    },
    {
      label: 'Members & Attendance',
      items: [
        {
          to: '/admin/students',
          label: 'Students',
          icon: <Users className="w-4 h-4" />,
          permission: 'students.view',
        },
        {
          to: '/admin/records',
          label: 'Student Records',
          icon: <FolderOpen className="w-4 h-4" />,
          permission: 'students.view',
        },
        {
          to: '/admin/attendance',
          label: 'Live Attendance & QR',
          icon: <Clock className="w-4 h-4" />,
          permission: 'attendance.view',
        },
        {
          to: '/admin/attendance-history',
          label: 'Attendance History',
          icon: <History className="w-4 h-4" />,
          permission: 'attendance.view',
        },
      ],
    },
    {
      label: 'Finance & Content',
      items: [
        {
          to: '/admin/payments',
          label: 'Payments & Dues',
          icon: <CreditCard className="w-4 h-4" />,
          permission: 'payments.view',
        },
        {
          to: '/admin/plans',
          label: 'Membership Plans',
          icon: <BookMarked className="w-4 h-4" />,
          permission: 'plans.manage',
        },
        {
          to: '/admin/notices',
          label: 'Notices',
          icon: <Bell className="w-4 h-4" />,
          permission: 'notices.manage',
        },
        {
          to: '/admin/reports',
          label: 'Reports',
          icon: <BarChart3 className="w-4 h-4" />,
        },
      ],
    },
    {
      label: 'Administration',
      items: [
        {
          to: '/admin/staff',
          label: 'Staff',
          icon: <ShieldCheck className="w-4 h-4" />,
          permission: 'staff.manage',
        },
        {
          to: '/admin/users',
          label: 'User Accounts',
          icon: <UserCog className="w-4 h-4" />,
          permission: 'staff.manage',
        },
        {
          to: '/admin/audit',
          label: 'Audit Log',
          icon: <Activity className="w-4 h-4" />,
          permission: 'audit.view',
        },
        {
          to: '/admin/emails',
          label: 'Email Outbox',
          icon: <Mail className="w-4 h-4" />,
          permission: 'students.manage',
        },
        {
          to: '/admin/export',
          label: 'Data Export',
          icon: <Database className="w-4 h-4" />,
          permission: 'export.manage',
        },
        {
          to: '/admin/settings',
          label: 'Settings',
          icon: <Settings className="w-4 h-4" />,
          permission: 'settings.manage',
        },
      ],
    },
  ];

  const isActiveRoute = (to: string) => {
    if (to === '/admin') return pathname === '/admin' || pathname === '/admin/';
    return pathname === to || pathname.startsWith(`${to}/`);
  };

  const renderNav = (onSelect?: () => void) => (
    <div className="flex flex-col h-full">
      <div className="px-4 h-16 flex items-center justify-between border-b border-sidebar-border shrink-0">
        <Link to="/admin" onClick={onSelect} className="flex items-center gap-2.5 min-w-0">
          <LibraryLogoMark name={libraryName} size="sm" />
          <span className="font-heading text-sm font-semibold text-forest truncate">
            {libraryName}
          </span>
        </Link>
        {onSelect && (
          <button
            type="button"
            onClick={onSelect}
            aria-label="Close sidebar"
            className="p-1.5 rounded-md text-forest hover:bg-sidebar-accent"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Admin navigation">
        {groups.map((group) => {
          const visibleItems = group.items.filter(
            (item) => !item.permission || hasPermission(user, item.permission)
          );
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.label}>
              <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                {group.label}
              </p>
              <ul className="space-y-0.5">
                {visibleItems.map((item) => {
                  const active = isActiveRoute(item.to);
                  return (
                    <li key={item.to}>
                      <Link
                        to={item.to}
                        onClick={onSelect}
                        className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                          active
                            ? 'bg-moss text-white'
                            : 'text-sidebar-foreground hover:bg-sidebar-accent hover:text-forest'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          {item.icon}
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.badge !== undefined && item.badge > 0 && (
                          <span
                            className={`text-[11px] font-semibold tabular-nums px-1.5 py-0.5 rounded-md ${
                              active ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      {/* Bottom User & Sync Status */}
      <div className="p-3 border-t border-sidebar-border space-y-2.5 shrink-0 bg-sidebar-background">
        <div className="flex items-center justify-between px-2 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Radio
              className={`w-3.5 h-3.5 ${connected ? 'text-moss' : 'text-amber-600'}`}
            />
            {connected ? 'Live sync active' : 'Reconnecting...'}
          </span>
          {onlineAdmins > 0 && (
            <span className="tabular-nums">{onlineAdmins} online</span>
          )}
        </div>
        <div className="rounded-xl border border-border bg-white p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-forest truncate">{user.full_name}</p>
            <StatusBadge status={user.tier} />
          </div>
          <p className="text-[11px] text-muted-foreground truncate mt-0.5">{user.email}</p>
          <div className="mt-2.5 pt-2 border-t border-border flex items-center justify-between gap-2">
            <Link
              to="/"
              className="text-[11px] font-medium text-moss hover:text-forest inline-flex items-center gap-1"
            >
              Public Site
              <ExternalLink className="w-3 h-3" />
            </Link>
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('/login');
              }}
              className="text-[11px] font-medium text-muted-foreground hover:text-red-700 inline-flex items-center gap-1"
            >
              <LogOut className="w-3 h-3" />
              Sign out
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-cream flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 border-r border-sidebar-border bg-sidebar-background sticky top-0 h-screen no-print">
        {renderNav()}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-forest/40"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-sidebar-background h-full shadow-lift z-10">
            {renderNav(() => setMobileOpen(false))}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile Top Bar */}
        <header className="lg:hidden sticky top-0 z-30 h-14 bg-cream/95 backdrop-blur border-b border-border px-4 flex items-center justify-between no-print">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open admin menu"
            className="p-2 -ml-2 rounded-md text-forest hover:bg-beige"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-heading text-sm font-semibold text-forest truncate">
            {libraryName}
          </span>
          <Link
            to="/admin/applications"
            className="text-xs font-medium text-moss inline-flex items-center gap-1"
          >
            <FileSpreadsheet className="w-4 h-4" />
            {pendingAppsCount > 0 && (
              <span className="tabular-nums font-semibold">{pendingAppsCount}</span>
            )}
          </Link>
        </header>

        {/* Live WebSocket Application Notifications Banner */}
        {liveAlerts.length > 0 && hasPermission(user, 'applications.view') && (
          <div className="px-4 sm:px-8 pt-4 space-y-2 no-print">
            {liveAlerts.slice(0, 2).map((alert) => (
              <div
                key={alert.id}
                className="rounded-xl border border-moss/40 bg-accent/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-forest shadow-card"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <ClipboardCheck className="w-4 h-4 text-moss shrink-0" />
                  <span className="truncate">
                    New application <strong className="font-mono">{alert.applicationNumber}</strong>{' '}
                    submitted by <strong>{alert.fullName}</strong> ({alert.planName})
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    to={`/admin/applications/${alert.id}`}
                    onClick={() => dismissAlert(alert.id)}
                    className="h-8 px-3 rounded-md bg-moss text-white text-xs font-medium hover:bg-forest inline-flex items-center"
                  >
                    Review Now
                  </Link>
                  <button
                    type="button"
                    onClick={() => dismissAlert(alert.id)}
                    aria-label="Dismiss alert"
                    className="p-1 text-muted-foreground hover:text-forest"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
