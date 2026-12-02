import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  Clock,
  Download,
  Mail,
  MapPin,
  Menu,
  Phone,
  Pin,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatLocalDateTime, formatRupees } from '../lib/library-utils';
import { useRealtimeEvent } from '../lib/realtime';
import { Link } from '../lib/router';
import { DEFAULT_LIBRARY_SETTINGS } from '../lib/siteDefaults';
import type { PublicSitePayload } from '../lib/types';
import { LibraryLogoMark } from '../components/shared/Bits';

export default function PublicSite() {
  const { user } = useAuth();
  const [data, setData] = useState<PublicSitePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [heroImgBroken, setHeroImgBroken] = useState(false);

  const loadSite = useCallback(async () => {
    try {
      const res = await apiRequest<PublicSitePayload>('/api/public/site', { method: 'POST' });
      setData(res);
      setHeroImgBroken(false);
    } catch {
      // fallback to defaults if offline briefly
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSite();
  }, [loadSite]);

  useRealtimeEvent(['public:updated'], () => {
    loadSite();
  });

  const site = data?.site ?? {
    id: 'default',
    created_date: '',
    updated_date: '',
    created_by_id: 'system',
    ...DEFAULT_LIBRARY_SETTINGS,
  };
  const plans = data?.plans ?? [];
  const notices = data?.notices ?? [];
  const sections = site.sections;

  const navItems = [
    { id: 'about', label: 'About', show: sections.about },
    { id: 'facilities', label: 'Facilities', show: sections.facilities },
    { id: 'membership', label: 'Membership', show: sections.membership },
    { id: 'rules', label: 'Rules', show: sections.rules },
    { id: 'faq', label: 'FAQ', show: sections.faqs },
    { id: 'notices', label: 'Notices', show: sections.notices && notices.length > 0 },
    { id: 'contact', label: 'Contact', show: sections.contact },
  ].filter((item) => item.show);

  const ruleLines = (site.rules || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <div className="min-h-screen bg-cream text-ink flex flex-col">
      {/* Sticky Header */}
      <header className="sticky top-0 z-40 bg-cream/95 backdrop-blur border-b border-border">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <LibraryLogoMark name={site.libraryName} logoUrl={site.logoUrl} size="sm" />
            <span className="font-heading text-base font-semibold text-forest tracking-tight">
              {site.libraryName}
            </span>
          </Link>

          <nav
            aria-label="Primary"
            className="hidden lg:flex items-center gap-6 text-sm font-medium text-ink/80"
          >
            {navItems.slice(0, 6).map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className="hover:text-forest transition-colors whitespace-nowrap shrink-0"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="hidden sm:flex items-center gap-3 shrink-0">
            {user ? (
              <Link
                to="/portal"
                className="text-sm font-medium text-forest hover:text-moss transition-colors whitespace-nowrap shrink-0 px-2 py-1.5"
              >
                Open Portal
              </Link>
            ) : (
              <Link
                to="/login"
                className="text-sm font-medium text-forest hover:text-moss transition-colors whitespace-nowrap shrink-0 px-2 py-1.5"
              >
                Sign in
              </Link>
            )}
            <Link
              to="/apply"
              className="h-9 px-4 rounded-md bg-moss text-white text-sm font-medium hover:bg-forest transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              Apply for Membership
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="lg:hidden p-2 rounded-md text-forest hover:bg-beige/70 transition-colors"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Menu Sheet */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-border bg-white px-4 py-4 space-y-2 shadow-card">
            {navItems.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2 px-3 rounded-lg text-sm font-medium text-forest hover:bg-muted"
              >
                {item.label}
              </a>
            ))}
            <div className="pt-2 border-t border-border flex flex-col gap-2">
              <Link
                to="/apply"
                onClick={() => setMobileMenuOpen(false)}
                className="h-10 px-4 rounded-md bg-moss text-white text-sm font-medium flex items-center justify-center"
              >
                Apply for Membership
              </Link>
              <Link
                to={user ? '/portal' : '/login'}
                onClick={() => setMobileMenuOpen(false)}
                className="h-10 px-4 rounded-md border border-border bg-cream text-forest text-sm font-medium flex items-center justify-center"
              >
                {user ? 'Open Portal' : 'Sign in'}
              </Link>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden bg-forest text-white">
          {site.heroImage && !heroImgBroken ? (
            <>
              <img
                src={site.heroImage}
                alt={site.libraryName}
                referrerPolicy="no-referrer"
                onError={() => setHeroImgBroken(true)}
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#1f3229]/90 via-[#2a4236]/75 to-[#1f3229]/55" />
            </>
          ) : (
            <div className="absolute inset-0" aria-hidden="true">
              <svg
                className="w-full h-full object-cover"
                viewBox="0 0 1440 620"
                preserveAspectRatio="xMidYMid slice"
                fill="none"
              >
                <defs>
                  <linearGradient id="heroBg" x1="0" y1="0" x2="1440" y2="620" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#263B31" />
                    <stop offset="55%" stopColor="#344E41" />
                    <stop offset="100%" stopColor="#466854" />
                  </linearGradient>
                  <radialGradient id="lampGlow" cx="78%" cy="32%" r="48%">
                    <stop offset="0%" stopColor="#E9E1D2" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#344E41" stopOpacity="0" />
                  </radialGradient>
                </defs>
                <rect width="1440" height="620" fill="url(#heroBg)" />
                <rect width="1440" height="620" fill="url(#lampGlow)" />
                {/* Architectural study hall arches */}
                <path
                  d="M920 620V250C920 155 995 85 1090 85C1185 85 1260 155 1260 250V620"
                  stroke="#A3B18A"
                  strokeOpacity="0.22"
                  strokeWidth="2"
                />
                <path
                  d="M1000 620V280C1000 225 1040 185 1090 185C1140 185 1180 225 1180 280V620"
                  stroke="#E9E1D2"
                  strokeOpacity="0.16"
                  strokeWidth="1.5"
                />
                {/* Minimal bookshelf lines */}
                <line x1="945" y1="360" x2="1235" y2="360" stroke="#E9E1D2" strokeOpacity="0.14" strokeWidth="1.5" />
                <line x1="945" y1="440" x2="1235" y2="440" stroke="#E9E1D2" strokeOpacity="0.14" strokeWidth="1.5" />
                <line x1="945" y1="520" x2="1235" y2="520" stroke="#E9E1D2" strokeOpacity="0.14" strokeWidth="1.5" />
              </svg>
            </div>
          )}

          <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-20 sm:py-28">
            <div className="max-w-2xl">
              <p className="text-xs font-medium tracking-wider uppercase text-sage mb-3">
                {site.hoursText || 'Open Daily · Calm Academic Reading Hall'}
              </p>
              <h1
                className="font-heading text-3xl sm:text-5xl font-semibold text-white leading-[1.15] tracking-tight"
                style={{ color: '#FFFFFF' }}
              >
                {site.heroTitle}
              </h1>
              <p className="text-base sm:text-lg text-cream/90 mt-5 leading-relaxed max-w-xl">
                {site.heroSubtitle}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <Link
                  to="/apply"
                  className="h-11 px-6 rounded-lg bg-moss text-white text-sm font-semibold hover:bg-[#496e48] transition-colors inline-flex items-center gap-2 shadow-card whitespace-nowrap"
                >
                  Apply for Membership
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to={user ? '/portal' : '/login'}
                  className="h-11 px-5 rounded-lg border border-white/30 bg-white/10 text-white text-sm font-medium hover:bg-white/20 transition-colors inline-flex items-center whitespace-nowrap"
                >
                  {user ? 'Go to Portal' : 'Member Sign in'}
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* About Section */}
        {sections.about && (
          <section id="about" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-moss">
                  About the Library
                </p>
                <h2 className="font-heading text-2xl sm:text-3xl font-semibold text-forest mt-2">
                  Built for quiet, uninterrupted focus
                </h2>
              </div>
              <div className="lg:col-span-8">
                <p className="text-base text-ink/90 leading-relaxed whitespace-pre-line">
                  {site.about}
                </p>
                <div className="mt-6 pt-6 border-t border-border flex flex-wrap gap-x-8 gap-y-3 text-sm text-muted-foreground">
                  <span className="inline-flex items-center gap-2">
                    <Clock className="w-4 h-4 text-moss" />
                    {site.hoursText || 'Daily study hours'}
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-moss" />
                    Verified QR &amp; GPS attendance
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-moss" />
                    Online admission &amp; digital ID card
                  </span>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Facilities Section */}
        {sections.facilities && site.facilities.length > 0 && (
          <section id="facilities" className="bg-beige/45 border-y border-border">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
              <div className="max-w-2xl mb-10">
                <p className="text-xs font-semibold uppercase tracking-wider text-moss">
                  Facilities
                </p>
                <h2 className="font-heading text-2xl sm:text-3xl font-semibold text-forest mt-2">
                  Everything needed for long study hours
                </h2>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
                {site.facilities.map((fac, idx) => (
                  <div
                    key={`${fac.title}-${idx}`}
                    className="rounded-2xl border border-border bg-white p-5 shadow-card"
                  >
                    <p className="text-xs font-semibold text-moss tabular-nums">
                      {String(idx + 1).padStart(2, '0')}
                    </p>
                    <h3 className="font-heading text-base font-semibold text-forest mt-2">
                      {fac.title}
                    </h3>
                    <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
                      {fac.text}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Membership Plans Section */}
        {sections.membership && (
          <section id="membership" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-wider text-moss">
                  Membership Plans
                </p>
                <h2 className="font-heading text-2xl sm:text-3xl font-semibold text-forest mt-2">
                  Flexible study passes for every schedule
                </h2>
                <p className="text-sm text-muted-foreground mt-2">
                  Choose a plan and submit your online membership application in minutes.
                </p>
              </div>
              <Link
                to="/apply"
                className="h-10 px-5 rounded-lg bg-moss text-white text-sm font-medium hover:bg-forest transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                Apply for Membership
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {loading && plans.length === 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-72 rounded-2xl border border-border bg-white/70 animate-pulse"
                  />
                ))}
              </div>
            ) : plans.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-white/70 p-10 text-center">
                <p className="text-sm text-muted-foreground">
                  Membership plans are currently being updated. Please check back shortly.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {plans.map((plan, idx) => {
                  const isFeatured = plans.length >= 2 && idx === 1;
                  const totalApplicable =
                    plan.price + (plan.admissionFee || 0) + (plan.deposit || 0);
                  return (
                    <div
                      key={plan.id}
                      className={`rounded-2xl bg-white p-6 flex flex-col justify-between transition-shadow ${
                        isFeatured
                          ? 'border-2 border-moss shadow-lift'
                          : 'border border-border shadow-card'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-heading text-lg font-semibold text-forest">
                            {plan.name}
                          </h3>
                          {isFeatured && (
                            <span className="text-xs font-semibold text-moss">Popular</span>
                          )}
                        </div>

                        <div className="mt-4 flex items-baseline gap-1.5">
                          <span className="font-heading text-3xl font-semibold text-forest tabular-nums">
                            {formatRupees(plan.price)}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            / {plan.validityDays} days
                          </span>
                        </div>

                        <div className="mt-4 pt-4 border-t border-border space-y-2 text-sm text-ink/85">
                          <div className="flex items-center justify-between">
                            <span className="text-muted-foreground">Daily study hours</span>
                            <span className="font-medium text-forest tabular-nums">
                              {plan.dailyHours} hrs / day
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-muted-foreground">Validity</span>
                            <span className="font-medium text-forest tabular-nums">
                              {plan.validityDays} days
                            </span>
                          </div>
                          {plan.admissionFee > 0 && (
                            <div className="flex items-center justify-between">
                              <span className="text-muted-foreground">Admission fee</span>
                              <span className="font-medium text-forest tabular-nums">
                                {formatRupees(plan.admissionFee)}
                              </span>
                            </div>
                          )}
                          {plan.deposit > 0 && (
                            <div className="flex items-center justify-between">
                              <span className="text-muted-foreground">Refundable deposit</span>
                              <span className="font-medium text-forest tabular-nums">
                                {formatRupees(plan.deposit)}
                              </span>
                            </div>
                          )}
                          {(plan.admissionFee > 0 || plan.deposit > 0) && (
                            <div className="flex items-center justify-between pt-2 border-t border-border/70 text-xs">
                              <span className="text-muted-foreground font-medium">
                                Total at admission
                              </span>
                              <span className="font-semibold text-forest tabular-nums">
                                {formatRupees(totalApplicable)}
                              </span>
                            </div>
                          )}
                        </div>

                        {plan.description && (
                          <p className="mt-4 text-sm text-muted-foreground leading-relaxed">
                            {plan.description}
                          </p>
                        )}
                      </div>

                      <div className="mt-6 pt-4 border-t border-border/70">
                        <Link
                          to={`/apply?plan=${encodeURIComponent(plan.id)}`}
                          className={`w-full h-10 px-4 rounded-lg text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                            isFeatured
                              ? 'bg-moss text-white hover:bg-forest'
                              : 'bg-forest text-white hover:bg-moss'
                          }`}
                        >
                          Apply Now
                          <ArrowRight className="w-4 h-4" />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* App Download Section (only shown when apkUrl is set) */}
        {site.apkUrl && (
          <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-16">
            <div className="rounded-2xl border border-border bg-white p-6 sm:p-8 shadow-card flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-xl bg-accent text-forest flex items-center justify-center shrink-0">
                  <Smartphone className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="font-heading text-xl font-semibold text-forest">
                    Get the Android app
                  </h2>
                  <p className="text-sm text-muted-foreground mt-1">
                    Mark attendance faster, view your Library ID offline, and receive study notices.
                  </p>
                  <ol className="mt-3 text-xs text-ink/80 list-decimal list-inside space-y-1">
                    <li>Tap Download APK below and open the downloaded file on your Android device.</li>
                    <li>Allow installation from your browser, install, and sign in with your Library ID.</li>
                  </ol>
                </div>
              </div>
              <a
                href={site.apkUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="h-10 px-5 rounded-lg bg-moss text-white text-sm font-medium hover:bg-forest transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                Download APK
              </a>
            </div>
          </section>
        )}

        {/* Rules & FAQ Split */}
        {(sections.rules || sections.faqs) && (
          <section className="bg-beige/40 border-y border-border">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20 grid grid-cols-1 lg:grid-cols-2 gap-12">
              {sections.rules && (
                <div id="rules">
                  <p className="text-xs font-semibold uppercase tracking-wider text-moss">
                    Reading Room Etiquette
                  </p>
                  <h2 className="font-heading text-2xl font-semibold text-forest mt-2 mb-6">
                    Library rules
                  </h2>
                  <ol className="space-y-3.5">
                    {ruleLines.map((rule, i) => (
                      <li
                        key={i}
                        className="rounded-xl border border-border bg-white p-4 flex items-start gap-3.5 shadow-card"
                      >
                        <span className="w-7 h-7 rounded-full bg-accent text-forest text-xs font-semibold flex items-center justify-center shrink-0 tabular-nums">
                          {i + 1}
                        </span>
                        <span className="text-sm text-ink leading-relaxed">{rule}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {sections.faqs && (
                <div id="faq">
                  <p className="text-xs font-semibold uppercase tracking-wider text-moss">
                    Common Questions
                  </p>
                  <h2 className="font-heading text-2xl font-semibold text-forest mt-2 mb-6">
                    Frequently asked questions
                  </h2>
                  <div className="space-y-3">
                    {site.faqs.map((faq, idx) => {
                      const isOpen = openFaqIndex === idx;
                      return (
                        <div
                          key={idx}
                          className="rounded-xl border border-border bg-white shadow-card overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                            aria-expanded={isOpen}
                            className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-muted/40 transition-colors"
                          >
                            <span className="font-medium text-sm text-forest">{faq.q}</span>
                            <ChevronDown
                              className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform ${
                                isOpen ? 'rotate-180' : ''
                              }`}
                            />
                          </button>
                          {isOpen && (
                            <div className="px-5 pb-4 text-sm text-muted-foreground leading-relaxed border-t border-border/60 pt-3">
                              {faq.a}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Notices Section */}
        {sections.notices && notices.length > 0 && (
          <section id="notices" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
            <div className="max-w-2xl mb-8">
              <p className="text-xs font-semibold uppercase tracking-wider text-moss">
                Announcements
              </p>
              <h2 className="font-heading text-2xl sm:text-3xl font-semibold text-forest mt-2">
                Library notice board
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {notices.map((notice) => (
                <article
                  key={notice.id}
                  className="rounded-2xl border border-border bg-white p-5 shadow-card flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground mb-2">
                      <span>{formatLocalDateTime(notice.created_date, site.timeZone)}</span>
                      {notice.pinned && (
                        <span className="inline-flex items-center gap-1 text-moss font-medium">
                          <Pin className="w-3.5 h-3.5" />
                          Pinned
                        </span>
                      )}
                    </div>
                    <h3 className="font-heading text-base font-semibold text-forest">
                      {notice.title}
                    </h3>
                    <p className="text-sm text-ink/85 mt-2 leading-relaxed whitespace-pre-line">
                      {notice.body}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Contact Section */}
        {sections.contact && (
          <section id="contact" className="bg-beige/45 border-t border-border">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                <div className="lg:col-span-5 flex flex-col justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-moss">
                      Visit Us
                    </p>
                    <h2 className="font-heading text-2xl sm:text-3xl font-semibold text-forest mt-2">
                      Location &amp; contact
                    </h2>
                    <div className="mt-6 space-y-4 text-sm text-ink">
                      {site.address && (
                        <div className="flex items-start gap-3">
                          <MapPin className="w-4 h-4 text-moss mt-1 shrink-0" />
                          <span>{site.address}</span>
                        </div>
                      )}
                      {site.phone && (
                        <div className="flex items-center gap-3">
                          <Phone className="w-4 h-4 text-moss shrink-0" />
                          <span className="tabular-nums">{site.phone}</span>
                        </div>
                      )}
                      {site.email && (
                        <div className="flex items-center gap-3">
                          <Mail className="w-4 h-4 text-moss shrink-0" />
                          <span>{site.email}</span>
                        </div>
                      )}
                      {(site.hoursText || site.openTime) && (
                        <div className="flex items-center gap-3">
                          <Clock className="w-4 h-4 text-moss shrink-0" />
                          <span>
                            {site.hoursText || `${site.openTime} – ${site.closeTime}`}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="mt-8">
                    <Link
                      to="/apply"
                      className="h-10 px-5 rounded-lg bg-moss text-white text-sm font-medium hover:bg-forest transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                    >
                      Apply for Membership
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                </div>

                <div className="lg:col-span-7">
                  <div className="rounded-2xl border border-border bg-white p-6 shadow-card h-full min-h-[260px] flex flex-col justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-moss">
                        Reading Hall Coordinates
                      </p>
                      <h3 className="font-heading text-lg font-semibold text-forest mt-1">
                        {site.libraryName}
                      </h3>
                      <p className="text-sm text-muted-foreground mt-1">
                        {site.address || 'Single-location study hall'}
                      </p>
                    </div>
                    {site.latitude != null && site.longitude != null ? (
                      <div className="mt-5 rounded-xl bg-cream border border-border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <p className="text-xs text-muted-foreground">GPS Geofence Centre</p>
                          <p className="font-mono text-sm text-forest font-medium tabular-nums mt-0.5">
                            {Number(site.latitude).toFixed(5)}, {Number(site.longitude).toFixed(5)}
                          </p>
                          <p className="text-xs text-muted-foreground mt-1">
                            Attendance radius: {site.geofenceRadius}m · Time zone: {site.timeZone}
                          </p>
                        </div>
                        <a
                          href={`https://www.openstreetmap.org/?mlat=${site.latitude}&mlon=${site.longitude}#map=17/${site.latitude}/${site.longitude}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-9 px-4 rounded-md border border-border bg-white text-xs font-medium text-forest hover:bg-muted inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          <MapPin className="w-3.5 h-3.5 text-moss" />
                          Open Map
                        </a>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground mt-4">
                        Map coordinates can be configured from Admin Settings.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-forest text-cream border-t border-forest">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-8 border-b border-white/15">
            <div className="md:col-span-5">
              <div className="flex items-center gap-2.5">
                <LibraryLogoMark name={site.libraryName} logoUrl={site.logoUrl} size="sm" />
                <span className="font-heading text-lg font-semibold text-white">
                  {site.libraryName}
                </span>
              </div>
              <p className="text-sm text-cream/80 mt-3 max-w-sm leading-relaxed">
                Calm, structured study hall with flexible memberships, digital Library IDs, and real-time attendance tracking.
              </p>
              <div className="mt-5">
                <Link
                  to="/apply"
                  className="h-9 px-4 rounded-md bg-moss text-white text-sm font-medium hover:bg-sage hover:text-forest transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  Apply for Membership
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            <div className="md:col-span-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-sage mb-3">
                Quick Links
              </p>
              <ul className="space-y-2 text-sm text-cream/85">
                <li>
                  <Link to="/apply" className="hover:text-white transition-colors">
                    Online Membership Application
                  </Link>
                </li>
                <li>
                  <a href="#membership" className="hover:text-white transition-colors">
                    Membership Plans
                  </a>
                </li>
                <li>
                  <a href="#rules" className="hover:text-white transition-colors">
                    Library Rules
                  </a>
                </li>
                <li>
                  <Link to="/login" className="hover:text-white transition-colors">
                    Student &amp; Admin Sign in
                  </Link>
                </li>
              </ul>
            </div>

            <div className="md:col-span-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-sage mb-3">
                Contact
              </p>
              <ul className="space-y-2 text-sm text-cream/85">
                {site.address && <li>{site.address}</li>}
                {site.phone && <li className="tabular-nums">{site.phone}</li>}
                {site.email && <li>{site.email}</li>}
                {site.hoursText && <li>{site.hoursText}</li>}
              </ul>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-cream/70">
            <p>
              © {new Date().getFullYear()} {site.libraryName}. All rights reserved.
            </p>
            <p>Powered by LibroFlow Study Library Management</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
