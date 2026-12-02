import React from 'react';
import { ArrowRight, GraduationCap, LogOut, Shield } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { Link, useRouter } from '../lib/router';
import { LibraryLogoMark, StatusBadge } from '../components/shared/Bits';

export default function PortalChooser() {
  const { user, libraryName, logout } = useAuth();
  const { navigate } = useRouter();

  if (!user) {
    return null;
  }

  return (
    <div className="min-h-screen bg-cream flex flex-col">
      <header className="border-b border-border bg-white/80 backdrop-blur">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <LibraryLogoMark name={libraryName} size="sm" />
            <span className="font-heading text-base font-semibold text-forest">{libraryName}</span>
          </Link>
          <div className="flex items-center gap-3">
            <span className="text-xs text-muted-foreground hidden sm:inline">{user.email}</span>
            <StatusBadge status={user.tier} />
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('/login');
              }}
              className="h-8 px-3 rounded-md border border-border bg-white text-xs font-medium text-forest hover:bg-muted inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <p className="text-xs font-semibold uppercase tracking-wider text-moss">Workspace</p>
        <h1 className="font-heading text-3xl font-semibold text-forest mt-1.5">
          Welcome, {user.full_name}
        </h1>
        <p className="text-sm text-muted-foreground mt-1.5">
          Choose which surface of {libraryName} you want to open.
        </p>

        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
          {user.isStaff && (
            <Link
              to="/admin"
              className="group rounded-2xl border border-border bg-white p-6 shadow-card hover:shadow-lift hover:border-moss transition-all flex flex-col justify-between"
            >
              <div>
                <div className="w-12 h-12 rounded-xl bg-accent text-forest flex items-center justify-center">
                  <Shield className="w-6 h-6" />
                </div>
                <h2 className="font-heading text-xl font-semibold text-forest mt-4">
                  Library Admin Panel
                </h2>
                <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
                  Review online membership applications, manage students, live QR attendance, fee
                  receipts, notices, reports, and settings with real-time sync.
                </p>
              </div>
              <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-moss group-hover:text-forest">
                Open Admin Panel
                <ArrowRight className="w-4 h-4" />
              </div>
            </Link>
          )}

          <Link
            to="/student"
            className="group rounded-2xl border border-border bg-white p-6 shadow-card hover:shadow-lift hover:border-moss transition-all flex flex-col justify-between"
          >
            <div>
              <div className="w-12 h-12 rounded-xl bg-beige text-forest flex items-center justify-center">
                <GraduationCap className="w-6 h-6" />
              </div>
              <h2 className="font-heading text-xl font-semibold text-forest mt-4">
                Student Portal
              </h2>
              <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
                View your digital Library ID card, verify location &amp; scan the daily entrance QR
                code, check attendance history, fees, and notices.
              </p>
            </div>
            <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-moss group-hover:text-forest">
              Open Student Portal
              <ArrowRight className="w-4 h-4" />
            </div>
          </Link>
        </div>
      </main>
    </div>
  );
}
