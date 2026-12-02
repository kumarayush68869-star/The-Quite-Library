import React, { createContext, useCallback, useContext, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import type { Student } from '../../lib/types';

// ============================================================================
// Toast Notification System
// ============================================================================
interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface ToastContextValue {
  push: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const push = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  return (
    <ToastContext.Provider value={{ push }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full px-4 sm:px-0 pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm shadow-lift bg-white ${
              t.type === 'error'
                ? 'border-red-200 text-red-900'
                : t.type === 'info'
                  ? 'border-border text-forest'
                  : 'border-sage/60 text-forest'
            }`}
          >
            {t.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
            ) : t.type === 'info' ? (
              <Info className="w-4 h-4 text-moss mt-0.5 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-moss mt-0.5 shrink-0" />
            )}
            <span className="flex-1 leading-snug">{t.message}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              aria-label="Dismiss notification"
              className="text-muted-foreground hover:text-forest p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}

// ============================================================================
// Core Shared UI Primitives (LibroFlow Design System)
// ============================================================================

export function LibraryLogoMark({
  name,
  logoUrl,
  size = 'md',
}: {
  name: string;
  logoUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const initials = (name || 'LF')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  const dims =
    size === 'sm' ? 'w-8 h-8 text-xs' : size === 'lg' ? 'w-11 h-11 text-base' : 'w-9 h-9 text-sm';

  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt={`${name} logo`}
        referrerPolicy="no-referrer"
        className={`${dims} rounded-lg object-cover border border-border shrink-0`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${dims} rounded-lg bg-moss text-white font-heading font-semibold inline-flex items-center justify-center shrink-0 tracking-tight`}
    >
      {initials || 'LF'}
    </span>
  );
}

export function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-border bg-card p-5 shadow-card ${className}`}
    >
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-6">
      <div>
        <h1 className="font-heading text-2xl sm:text-3xl font-semibold text-forest tracking-tight">
          {title}
        </h1>
        {subtitle && (
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  highlight = false,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon: React.ReactNode;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border bg-card p-5 shadow-card flex items-start justify-between gap-3 ${
        highlight ? 'border-moss/50 bg-accent/35' : 'border-border'
      }`}
    >
      <div className="min-w-0">
        <p className="text-[11px] font-semibold tracking-wider uppercase text-muted-foreground">
          {label}
        </p>
        <p className="font-heading text-2xl font-semibold text-forest tabular-nums mt-1.5 truncate">
          {value}
        </p>
        {hint && <p className="text-xs text-muted-foreground mt-1">{hint}</p>}
      </div>
      <div className="w-10 h-10 rounded-full bg-accent text-forest flex items-center justify-center shrink-0">
        {icon}
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-card/60 p-10 text-center flex flex-col items-center justify-center">
      <div className="w-12 h-12 rounded-full bg-accent text-forest flex items-center justify-center mb-3">
        {icon}
      </div>
      <h3 className="font-heading text-base font-semibold text-forest">{title}</h3>
      <p className="text-sm text-muted-foreground mt-1 max-w-md">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Field({
  label,
  htmlFor,
  required,
  error,
  hint,
  children,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={htmlFor}
        className="block text-sm font-medium text-forest"
      >
        {label}
        {required && <span className="text-red-600 ml-0.5">*</span>}
      </label>
      {children}
      {error ? (
        <p className="text-xs text-red-600 font-medium" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

const STATUS_STYLES: Record<string, string> = {
  active: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  approved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  published: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  closed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  payment: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  invited: 'bg-sky-50 text-sky-800 border-sky-200',
  open: 'bg-sky-50 text-sky-800 border-sky-200',
  under_review: 'bg-sky-50 text-sky-800 border-sky-200',
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  suspended: 'bg-amber-50 text-amber-800 border-amber-200',
  waitlisted: 'bg-amber-50 text-amber-800 border-amber-200',
  refund: 'bg-amber-50 text-amber-800 border-amber-200',
  inactive: 'bg-stone-100 text-stone-700 border-stone-200',
  archived: 'bg-stone-100 text-stone-700 border-stone-200',
  draft: 'bg-stone-100 text-stone-700 border-stone-200',
  rejected: 'bg-red-50 text-red-800 border-red-200',
  revoked: 'bg-red-50 text-red-800 border-red-200',
  owner: 'bg-forest text-white border-forest',
  admin: 'bg-moss/15 text-forest border-moss/30',
  user: 'bg-beige text-forest border-border',
};

const STATUS_LABELS: Record<string, string> = {
  under_review: 'Under Review',
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  waitlisted: 'Waitlisted',
  active: 'Active',
  invited: 'Invited',
  suspended: 'Suspended',
  inactive: 'Inactive',
  archived: 'Archived',
  published: 'Published',
  draft: 'Draft',
  open: 'Inside',
  closed: 'Completed',
  revoked: 'Revoked',
  payment: 'Payment',
  refund: 'Refund',
  owner: 'Owner',
  admin: 'Admin',
  user: 'User',
};

export function StatusBadge({ status }: { status: string }) {
  const key = (status || '').toLowerCase();
  const style = STATUS_STYLES[key] || 'bg-muted text-forest border-border';
  const label = STATUS_LABELS[key] || status;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${style}`}
    >
      {label}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-forest/40 backdrop-blur-[2px] p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`relative w-full ${maxWidth} rounded-2xl border border-border bg-white shadow-lift my-8 max-h-[90vh] flex flex-col`}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-border shrink-0">
          <div>
            <h2 className="font-heading text-lg font-semibold text-forest">{title}</h2>
            {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-md p-1.5 text-muted-foreground hover:text-forest hover:bg-muted transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title} maxWidth="max-w-md">
      <p className="text-sm text-ink leading-relaxed">{description}</p>
      <div className="mt-6 flex items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={onCancel}
          disabled={loading}
          className="h-9 px-4 rounded-md border border-border bg-white text-sm font-medium text-forest hover:bg-muted transition-colors whitespace-nowrap"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={loading}
          className={`h-9 px-4 rounded-md text-sm font-medium text-white transition-colors whitespace-nowrap disabled:opacity-60 ${
            destructive ? 'bg-destructive hover:bg-red-700' : 'bg-moss hover:bg-forest'
          }`}
        >
          {loading ? 'Processing...' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function SimpleBarChart({
  data,
  valueSuffix = '',
  barColor = '#588157',
}: {
  data: { label: string; value: number }[];
  valueSuffix?: string;
  barColor?: string;
}) {
  const maxVal = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="w-full overflow-x-auto">
      <div className="flex items-end gap-1.5 h-44 min-w-[320px] pt-5 pb-1">
        {data.map((item) => {
          const pct = Math.max(4, Math.round((item.value / maxVal) * 100));
          return (
            <div key={item.label} className="flex-1 flex flex-col items-center gap-1.5 min-w-[20px]">
              <span className="text-[10px] text-muted-foreground tabular-nums font-medium">
                {item.value > 0 ? `${item.value}${valueSuffix}` : ''}
              </span>
              <div className="w-full flex items-end justify-center h-28 bg-muted/60 rounded-t-md overflow-hidden">
                <div
                  className="w-full rounded-t-md transition-all duration-300"
                  style={{
                    height: `${item.value === 0 ? 3 : pct}%`,
                    backgroundColor: item.value === 0 ? '#E9E1D2' : barColor,
                  }}
                  title={`${item.label}: ${item.value}${valueSuffix}`}
                />
              </div>
              <span className="text-[10px] text-muted-foreground tabular-nums truncate max-w-full">
                {item.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function LibraryIdCard({
  student,
  libraryName,
}: {
  student: Student;
  libraryName: string;
}) {
  return (
    <div className="rounded-2xl bg-forest text-white p-6 shadow-lift relative overflow-hidden">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-sage font-medium">
            {libraryName}
          </p>
          <h3 className="font-heading text-xl font-semibold text-white mt-1">
            {student.fullName}
          </h3>
          <p className="text-xs text-cream/80 mt-0.5">{student.email}</p>
        </div>
        <div className="text-right shrink-0">
          <span className="inline-block rounded-lg bg-white/15 px-3 py-1 font-mono text-sm font-semibold tracking-wide text-white tabular-nums">
            {student.libraryId}
          </span>
        </div>
      </div>

      <div className="mt-6 pt-4 border-t border-white/15 grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
        <div>
          <p className="text-sage uppercase tracking-wider text-[10px]">Plan</p>
          <p className="font-medium text-white mt-0.5">{student.planName || 'No Plan'}</p>
        </div>
        <div>
          <p className="text-sage uppercase tracking-wider text-[10px]">Daily Limit</p>
          <p className="font-medium text-white mt-0.5 tabular-nums">{student.dailyHours} hrs / day</p>
        </div>
        <div>
          <p className="text-sage uppercase tracking-wider text-[10px]">Valid Until</p>
          <p className="font-medium text-white mt-0.5 tabular-nums">
            {student.membershipExpiry || '—'}
          </p>
        </div>
      </div>
    </div>
  );
}

export const INPUT_CLS =
  'w-full h-10 rounded-lg border border-input bg-white px-3 text-sm text-ink placeholder:text-muted-foreground/70 focus:border-moss focus:ring-2 focus:ring-moss/20 transition-colors';

export const TEXTAREA_CLS =
  'w-full rounded-lg border border-input bg-white px-3 py-2.5 text-sm text-ink placeholder:text-muted-foreground/70 focus:border-moss focus:ring-2 focus:ring-moss/20 transition-colors';
