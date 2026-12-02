import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  FileText,
  ShieldAlert,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { ApiError, apiRequest } from '../lib/api';
import {
  calculatePlanApplicationTotal,
  formatRupees,
  isMinorApplicant,
  isValidEmail,
  isValidPhone,
} from '../lib/library-utils';
import { useRealtimeEvent } from '../lib/realtime';
import { Link, useRouter } from '../lib/router';
import type { ApplicationDocument, MembershipPlan, PublicSitePayload } from '../lib/types';
import { Field, INPUT_CLS, LibraryLogoMark, TEXTAREA_CLS } from '../components/shared/Bits';

const STEPS = [
  { id: 0, code: 'A', title: 'Personal Details' },
  { id: 1, code: 'B', title: 'Address & Emergency' },
  { id: 2, code: 'C', title: 'Education' },
  { id: 3, code: 'D', title: 'Membership Plan' },
  { id: 4, code: 'E', title: 'Additional Info' },
  { id: 5, code: 'F', title: 'Declaration & Submit' },
];

interface FormDataState {
  fullName: string;
  dob: string;
  gender: string;
  bloodGroup: string;
  mobile: string;
  whatsapp: string;
  email: string;
  fatherName: string;
  motherName: string;
  guardianName: string;
  guardianMobile: string;
  guardianConsent: boolean;
  profilePhoto: string;

  address: string;
  city: string;
  state: string;
  pincode: string;
  emergencyContactName: string;
  emergencyContact: string;

  institution: string;
  course: string;
  examPrep: string;
  occupation: string;

  planId: string;

  preferredAdmissionDate: string;
  preferredShift: string;
  additionalMessage: string;
  documents: ApplicationDocument[];

  declCorrect: boolean;
  declRules: boolean;
  declApproval: boolean;
  declTerms: boolean;
}

const INITIAL_FORM: FormDataState = {
  fullName: '',
  dob: '',
  gender: '',
  bloodGroup: '',
  mobile: '',
  whatsapp: '',
  email: '',
  fatherName: '',
  motherName: '',
  guardianName: '',
  guardianMobile: '',
  guardianConsent: false,
  profilePhoto: '',

  address: '',
  city: '',
  state: '',
  pincode: '',
  emergencyContactName: '',
  emergencyContact: '',

  institution: '',
  course: '',
  examPrep: '',
  occupation: '',

  planId: '',

  preferredAdmissionDate: new Date().toISOString().slice(0, 10),
  preferredShift: '',
  additionalMessage: '',
  documents: [],

  declCorrect: false,
  declRules: false,
  declApproval: false,
  declTerms: false,
};

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export default function ApplyPage() {
  const { query } = useRouter();
  const requestedPlanId = query.get('plan') || '';

  const [libraryName, setLibraryName] = useState('LibroFlow Study Library');
  const [logoUrl, setLogoUrl] = useState('');
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(true);

  const [step, setStep] = useState(0);
  const [form, setForm] = useState<FormDataState>(INITIAL_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const idempotencyKeyRef = useRef<string>(
    `apply_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
  );

  const [submittedResult, setSubmittedResult] = useState<{
    applicationNumber: string;
    submittedAt: string;
    planName: string;
    totalAmount: number;
  } | null>(null);

  const loadPublicPlans = useCallback(async () => {
    try {
      const data = await apiRequest<PublicSitePayload>('/api/public/site', { method: 'POST' });
      setLibraryName(data.site.libraryName);
      setLogoUrl(data.site.logoUrl || '');
      setPlans(data.plans);
      setForm((prev) => {
        if (prev.planId && data.plans.some((p) => p.id === prev.planId)) return prev;
        if (requestedPlanId && data.plans.some((p) => p.id === requestedPlanId)) {
          return { ...prev, planId: requestedPlanId };
        }
        return { ...prev, planId: data.plans[0]?.id || '' };
      });
    } finally {
      setLoadingPlans(false);
    }
  }, [requestedPlanId]);

  useEffect(() => {
    loadPublicPlans();
  }, [loadPublicPlans]);

  useRealtimeEvent(['public:updated'], () => {
    loadPublicPlans();
  });

  const minor = useMemo(() => isMinorApplicant(form.dob), [form.dob]);
  const selectedPlan = useMemo(
    () => plans.find((p) => p.id === form.planId) || null,
    [plans, form.planId]
  );
  const totalAmount = selectedPlan ? calculatePlanApplicationTotal(selectedPlan) : 0;

  const updateField = <K extends keyof FormDataState>(key: K, value: FormDataState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  function validateStep(targetStep: number): boolean {
    const nextErrors: Record<string, string> = {};

    if (targetStep === 0 || targetStep === 5) {
      if (!form.fullName.trim()) nextErrors.fullName = 'Full name is required.';
      if (!form.dob) nextErrors.dob = 'Date of birth is required.';
      if (!isValidPhone(form.mobile)) {
        nextErrors.mobile = 'Enter a valid 10-digit mobile number.';
      }
      if (form.whatsapp.trim() && !isValidPhone(form.whatsapp)) {
        nextErrors.whatsapp = 'Enter a valid WhatsApp number.';
      }
      if (!isValidEmail(form.email)) {
        nextErrors.email = 'Enter a valid email address.';
      }
      if (minor) {
        if (!form.guardianName.trim()) {
          nextErrors.guardianName = 'Parent/Guardian name is required for applicants under 18.';
        }
        if (!isValidPhone(form.guardianMobile)) {
          nextErrors.guardianMobile = 'Valid Parent/Guardian phone number is required.';
        }
      }
    }

    if (targetStep === 1 || targetStep === 5) {
      if (!form.address.trim()) nextErrors.address = 'Full residential address is required.';
      if (!isValidPhone(form.emergencyContact)) {
        nextErrors.emergencyContact = 'Valid emergency contact number is required.';
      }
    }

    if (targetStep === 3 || targetStep === 5) {
      if (!form.planId || !selectedPlan) {
        nextErrors.planId = 'Please select an active membership plan.';
      }
    }

    if (targetStep === 5) {
      if (!form.declCorrect || !form.declRules || !form.declApproval || !form.declTerms) {
        nextErrors.declarationAccepted = 'All four declaration checkboxes are mandatory.';
      }
      if (minor && !form.guardianConsent) {
        nextErrors.guardianConsent = 'Parent/Guardian consent is mandatory for applicants under 18.';
      }
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  const handleNext = () => {
    if (validateStep(step)) {
      setStep((s) => Math.min(STEPS.length - 1, s + 1));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handlePrev = () => {
    setStep((s) => Math.max(0, s - 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setErrors((prev) => ({
        ...prev,
        profilePhoto: 'Please upload a JPG, PNG, or WEBP image.',
      }));
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setErrors((prev) => ({
        ...prev,
        profilePhoto: 'Photo must be smaller than 2 MB.',
      }));
      return;
    }
    const dataUrl = await fileToDataUrl(file);
    updateField('profilePhoto', dataUrl);
  };

  const handleDocumentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const allowed = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
    const added: ApplicationDocument[] = [];
    for (const file of files) {
      if (!allowed.includes(file.type)) {
        setErrors((prev) => ({
          ...prev,
          documents: `Unsupported file type: ${file.name}. Use PDF, JPG, PNG, or WEBP.`,
        }));
        return;
      }
      if (file.size > 2 * 1024 * 1024) {
        setErrors((prev) => ({
          ...prev,
          documents: `${file.name} exceeds 2 MB limit.`,
        }));
        return;
      }
      if (form.documents.length + added.length >= 5) {
        setErrors((prev) => ({
          ...prev,
          documents: 'Maximum 5 supporting documents allowed.',
        }));
        break;
      }
      const dataUrl = await fileToDataUrl(file);
      added.push({ name: file.name, mimeType: file.type, size: file.size, dataUrl });
    }
    updateField('documents', [...form.documents, ...added]);
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitError('');

    if (!validateStep(5)) {
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{
        applicationNumber: string;
        submittedAt: string;
        planName: string;
        totalAmount: number;
      }>('/api/public/applications', {
        method: 'POST',
        body: {
          ...form,
          declarationAccepted:
            form.declCorrect && form.declRules && form.declApproval && form.declTerms,
          idempotencyKey: idempotencyKeyRef.current,
        },
      });
      setSubmittedResult(res);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      if (err instanceof ApiError) {
        setSubmitError(err.message);
        if (err.errors) setErrors(err.errors);
      } else {
        setSubmitError('Unable to submit application right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const startAnother = () => {
    idempotencyKeyRef.current = `apply_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    setForm({ ...INITIAL_FORM, planId: plans[0]?.id || '' });
    setErrors({});
    setSubmitError('');
    setSubmittedResult(null);
    setStep(0);
  };

  return (
    <div className="min-h-screen bg-cream text-ink flex flex-col">
      {/* Top Portal Header */}
      <header className="sticky top-0 z-30 bg-cream/95 backdrop-blur border-b border-border">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 whitespace-nowrap">
            <LibraryLogoMark name={libraryName} logoUrl={logoUrl} size="sm" />
            <span className="font-heading text-base font-semibold text-forest">{libraryName}</span>
          </Link>
          <div className="flex items-center gap-4">
            <Link
              to="/"
              className="text-sm font-medium text-forest hover:text-moss inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Website
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-12">
        {submittedResult ? (
          <div className="max-w-2xl mx-auto rounded-2xl border border-border bg-white p-8 sm:p-10 shadow-lift text-center">
            <div className="w-16 h-16 rounded-full bg-accent text-moss flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <p className="text-xs font-semibold uppercase tracking-wider text-moss mt-5">
              Application Received
            </p>
            <h1 className="font-heading text-2xl sm:text-3xl font-semibold text-forest mt-2">
              Your membership application has been submitted successfully!
            </h1>

            <div className="mt-6 rounded-xl bg-cream border border-border p-5 inline-block min-w-[260px]">
              <p className="text-xs uppercase tracking-wider text-muted-foreground">
                Your Application ID
              </p>
              <p
                data-testid="application-id-result"
                className="font-mono text-2xl font-bold text-forest tabular-nums mt-1"
              >
                {submittedResult.applicationNumber}
              </p>
            </div>

            <p className="text-sm text-ink/85 mt-6 leading-relaxed max-w-lg mx-auto">
              Thank you for choosing {libraryName}. Our administration team will review your
              application and contact you regarding the next steps. Your student account and Library
              ID will be activated after administrative approval.
            </p>

            <div className="mt-6 pt-6 border-t border-border grid grid-cols-2 gap-4 text-left max-w-md mx-auto text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Selected Plan</p>
                <p className="font-medium text-forest mt-0.5">{submittedResult.planName}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-muted-foreground">Applicable Fee Total</p>
                <p className="font-semibold text-forest tabular-nums mt-0.5">
                  {formatRupees(submittedResult.totalAmount)}
                </p>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link
                to="/"
                className="h-10 px-5 rounded-lg bg-moss text-white text-sm font-medium hover:bg-forest transition-colors inline-flex items-center"
              >
                Return to Website
              </Link>
              <button
                type="button"
                onClick={startAnother}
                className="h-10 px-5 rounded-lg border border-border bg-white text-sm font-medium text-forest hover:bg-muted transition-colors"
              >
                Submit Another Application
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Page Heading */}
            <div className="mb-8">
              <p className="text-xs font-semibold uppercase tracking-wider text-moss">
                Online Admissions Portal
              </p>
              <h1 className="font-heading text-2xl sm:text-3xl font-semibold text-forest mt-1.5">
                Membership Application Form
              </h1>
              <p className="text-sm text-muted-foreground mt-2 max-w-2xl">
                Complete the six short sections below to apply for reading room membership at{' '}
                {libraryName}. No login is required to submit your application.
              </p>
            </div>

            {/* Progress Indicator */}
            <nav aria-label="Application progress" className="mb-8">
              <ol className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {STEPS.map((s) => {
                  const isActive = s.id === step;
                  const isDone = s.id < step;
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => {
                          if (s.id < step || validateStep(step)) {
                            setStep(s.id);
                          }
                        }}
                        className={`w-full rounded-xl border px-3 py-2.5 text-left transition-colors flex items-center gap-2.5 ${
                          isActive
                            ? 'border-moss bg-white shadow-card'
                            : isDone
                              ? 'border-sage/70 bg-accent/50 text-forest'
                              : 'border-border bg-white/60 text-muted-foreground hover:bg-white'
                        }`}
                      >
                        <span
                          className={`w-6 h-6 rounded-full text-xs font-semibold flex items-center justify-center shrink-0 ${
                            isActive
                              ? 'bg-moss text-white'
                              : isDone
                                ? 'bg-forest text-white'
                                : 'bg-muted text-muted-foreground'
                          }`}
                        >
                          {isDone ? <Check className="w-3.5 h-3.5" /> : s.code}
                        </span>
                        <span className="text-xs font-medium leading-tight truncate">
                          {s.title}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </nav>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Main Multi-Step Form */}
              <form
                onSubmit={handleSubmit}
                noValidate
                className="lg:col-span-8 rounded-2xl border border-border bg-white p-6 sm:p-8 shadow-card"
              >
                {/* SECTION A: Personal Details */}
                {step === 0 && (
                  <div className="space-y-5">
                    <div className="pb-3 border-b border-border">
                      <h2 className="font-heading text-lg font-semibold text-forest">
                        Section A — Personal Details
                      </h2>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Enter your personal and contact information as it should appear on your
                        Library ID card.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Field label="Full Name" htmlFor="app-fullName" required error={errors.fullName}>
                        <input
                          id="app-fullName"
                          type="text"
                          value={form.fullName}
                          onChange={(e) => updateField('fullName', e.target.value)}
                          placeholder="e.g. Aarav Sharma"
                          className={INPUT_CLS}
                        />
                      </Field>

                      <Field label="Date of Birth" htmlFor="app-dob" required error={errors.dob}>
                        <input
                          id="app-dob"
                          type="date"
                          value={form.dob}
                          onChange={(e) => updateField('dob', e.target.value)}
                          className={INPUT_CLS}
                        />
                      </Field>

                      <Field label="Gender" htmlFor="app-gender">
                        <select
                          id="app-gender"
                          value={form.gender}
                          onChange={(e) => updateField('gender', e.target.value)}
                          className={INPUT_CLS}
                        >
                          <option value="">Select gender</option>
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Non-binary">Non-binary</option>
                          <option value="Prefer not to say">Prefer not to say</option>
                        </select>
                      </Field>

                      <Field label="Blood Group (optional)" htmlFor="app-bloodGroup">
                        <select
                          id="app-bloodGroup"
                          value={form.bloodGroup}
                          onChange={(e) => updateField('bloodGroup', e.target.value)}
                          className={INPUT_CLS}
                        >
                          <option value="">Select blood group</option>
                          {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                            <option key={bg} value={bg}>
                              {bg}
                            </option>
                          ))}
                        </select>
                      </Field>

                      <Field label="Mobile Number" htmlFor="app-mobile" required error={errors.mobile}>
                        <input
                          id="app-mobile"
                          type="tel"
                          value={form.mobile}
                          onChange={(e) => updateField('mobile', e.target.value)}
                          placeholder="10-digit mobile number"
                          className={INPUT_CLS}
                        />
                      </Field>

                      <Field label="WhatsApp Number" htmlFor="app-whatsapp" error={errors.whatsapp}>
                        <input
                          id="app-whatsapp"
                          type="tel"
                          value={form.whatsapp}
                          onChange={(e) => updateField('whatsapp', e.target.value)}
                          placeholder="Same as mobile if applicable"
                          className={INPUT_CLS}
                        />
                      </Field>

                      <div className="sm:col-span-2">
                        <Field label="Email Address" htmlFor="app-email" required error={errors.email}>
                          <input
                            id="app-email"
                            type="email"
                            value={form.email}
                            onChange={(e) => updateField('email', e.target.value)}
                            placeholder="student@example.com"
                            className={INPUT_CLS}
                          />
                        </Field>
                      </div>

                      <Field label="Father's Name" htmlFor="app-fatherName">
                        <input
                          id="app-fatherName"
                          type="text"
                          value={form.fatherName}
                          onChange={(e) => updateField('fatherName', e.target.value)}
                          className={INPUT_CLS}
                        />
                      </Field>

                      <Field label="Mother's Name" htmlFor="app-motherName">
                        <input
                          id="app-motherName"
                          type="text"
                          value={form.motherName}
                          onChange={(e) => updateField('motherName', e.target.value)}
                          className={INPUT_CLS}
                        />
                      </Field>
                    </div>

                    {/* Minor / Guardian Details (Automatically revealed for under-18) */}
                    {minor && (
                      <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-4 space-y-4">
                        <div className="flex items-start gap-2.5">
                          <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                          <div>
                            <p className="text-sm font-semibold text-amber-950">
                              Parent / Guardian Details Required (Applicant under 18)
                            </p>
                            <p className="text-xs text-amber-900/80 mt-0.5">
                              Because the applicant is under 18 years old, please provide guardian
                              contact information and confirm consent on the final step.
                            </p>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <Field
                            label="Parent / Guardian Name"
                            htmlFor="app-guardianName"
                            required
                            error={errors.guardianName}
                          >
                            <input
                              id="app-guardianName"
                              type="text"
                              value={form.guardianName}
                              onChange={(e) => updateField('guardianName', e.target.value)}
                              className={INPUT_CLS}
                            />
                          </Field>
                          <Field
                            label="Parent / Guardian Contact"
                            htmlFor="app-guardianMobile"
                            required
                            error={errors.guardianMobile}
                          >
                            <input
                              id="app-guardianMobile"
                              type="tel"
                              value={form.guardianMobile}
                              onChange={(e) => updateField('guardianMobile', e.target.value)}
                              className={INPUT_CLS}
                            />
                          </Field>
                        </div>
                      </div>
                    )}

                    {/* Profile Photograph */}
                    <div className="pt-2">
                      <Field
                        label="Profile Photograph (optional)"
                        htmlFor="app-photo"
                        error={errors.profilePhoto}
                        hint="JPG, PNG, or WEBP up to 2 MB."
                      >
                        <div className="flex items-center gap-4">
                          {form.profilePhoto ? (
                            <img
                              src={form.profilePhoto}
                              alt="Applicant preview"
                              className="w-16 h-16 rounded-xl object-cover border border-border"
                            />
                          ) : (
                            <div className="w-16 h-16 rounded-xl border border-dashed border-border bg-cream flex items-center justify-center text-muted-foreground">
                              <User className="w-6 h-6" />
                            </div>
                          )}
                          <div className="flex items-center gap-2">
                            <label
                              htmlFor="app-photo"
                              className="cursor-pointer h-9 px-3.5 rounded-lg border border-border bg-cream text-xs font-medium text-forest hover:bg-beige transition-colors inline-flex items-center gap-1.5"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              {form.profilePhoto ? 'Replace Photo' : 'Upload Photo'}
                            </label>
                            <input
                              id="app-photo"
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              onChange={handlePhotoUpload}
                              className="sr-only"
                            />
                            {form.profilePhoto && (
                              <button
                                type="button"
                                onClick={() => updateField('profilePhoto', '')}
                                className="h-9 px-3 rounded-lg text-xs text-red-700 hover:bg-red-50 transition-colors"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        </div>
                      </Field>
                    </div>
                  </div>
                )}

                {/* SECTION B: Address Details */}
                {step === 1 && (
                  <div className="space-y-5">
                    <div className="pb-3 border-b border-border">
                      <h2 className="font-heading text-lg font-semibold text-forest">
                        Section B — Address &amp; Emergency Contact
                      </h2>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Residential address and emergency contact details for library safety records.
                      </p>
                    </div>

                    <Field
                      label="Full Residential Address"
                      htmlFor="app-address"
                      required
                      error={errors.address}
                    >
                      <textarea
                        id="app-address"
                        rows={3}
                        value={form.address}
                        onChange={(e) => updateField('address', e.target.value)}
                        placeholder="House/Flat no., Street, Locality"
                        className={TEXTAREA_CLS}
                      />
                    </Field>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <Field label="City" htmlFor="app-city">
                        <input
                          id="app-city"
                          type="text"
                          value={form.city}
                          onChange={(e) => updateField('city', e.target.value)}
                          className={INPUT_CLS}
                        />
                      </Field>
                      <Field label="State" htmlFor="app-state">
                        <input
                          id="app-state"
                          type="text"
                          value={form.state}
                          onChange={(e) => updateField('state', e.target.value)}
                          className={INPUT_CLS}
                        />
                      </Field>
                      <Field label="PIN Code" htmlFor="app-pincode">
                        <input
                          id="app-pincode"
                          type="text"
                          value={form.pincode}
                          onChange={(e) => updateField('pincode', e.target.value)}
                          placeholder="e.g. 110054"
                          className={INPUT_CLS}
                        />
                      </Field>
                    </div>

                    <div className="pt-3 border-t border-border grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Field label="Emergency Contact Person's Name" htmlFor="app-emergencyName">
                        <input
                          id="app-emergencyName"
                          type="text"
                          value={form.emergencyContactName}
                          onChange={(e) => updateField('emergencyContactName', e.target.value)}
                          placeholder="Parent / Relative / Guardian"
                          className={INPUT_CLS}
                        />
                      </Field>
                      <Field
                        label="Emergency Contact Number"
                        htmlFor="app-emergencyContact"
                        required
                        error={errors.emergencyContact}
                      >
                        <input
                          id="app-emergencyContact"
                          type="tel"
                          value={form.emergencyContact}
                          onChange={(e) => updateField('emergencyContact', e.target.value)}
                          placeholder="10-digit emergency phone"
                          className={INPUT_CLS}
                        />
                      </Field>
                    </div>
                  </div>
                )}

                {/* SECTION C: Education Details */}
                {step === 2 && (
                  <div className="space-y-5">
                    <div className="pb-3 border-b border-border">
                      <h2 className="font-heading text-lg font-semibold text-forest">
                        Section C — Education Details
                      </h2>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Tell us about your academic background or exam preparation goals.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Field label="Institution / School / College Name" htmlFor="app-institution">
                        <input
                          id="app-institution"
                          type="text"
                          value={form.institution}
                          onChange={(e) => updateField('institution', e.target.value)}
                          placeholder="e.g. Delhi University"
                          className={INPUT_CLS}
                        />
                      </Field>
                      <Field label="Course or Class" htmlFor="app-course">
                        <input
                          id="app-course"
                          type="text"
                          value={form.course}
                          onChange={(e) => updateField('course', e.target.value)}
                          placeholder="e.g. B.Tech 3rd Year / Class 12"
                          className={INPUT_CLS}
                        />
                      </Field>
                      <Field label="Examination Preparation Details" htmlFor="app-examPrep">
                        <input
                          id="app-examPrep"
                          type="text"
                          value={form.examPrep}
                          onChange={(e) => updateField('examPrep', e.target.value)}
                          placeholder="e.g. UPSC CSE / GATE / NEET / CA"
                          className={INPUT_CLS}
                        />
                      </Field>
                      <Field label="Occupation (optional)" htmlFor="app-occupation">
                        <input
                          id="app-occupation"
                          type="text"
                          value={form.occupation}
                          onChange={(e) => updateField('occupation', e.target.value)}
                          placeholder="Student / Working Professional"
                          className={INPUT_CLS}
                        />
                      </Field>
                    </div>
                  </div>
                )}

                {/* SECTION D: Membership Plan */}
                {step === 3 && (
                  <div className="space-y-5">
                    <div className="pb-3 border-b border-border">
                      <h2 className="font-heading text-lg font-semibold text-forest">
                        Section D — Select Membership Plan
                      </h2>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Active plans are fetched live from the library. Selecting a plan updates
                        your total applicable fee immediately.
                      </p>
                    </div>

                    {errors.planId && (
                      <p className="text-sm text-red-600 font-medium" role="alert">
                        {errors.planId}
                      </p>
                    )}

                    {loadingPlans ? (
                      <div className="space-y-3">
                        {[1, 2].map((i) => (
                          <div key={i} className="h-28 rounded-xl bg-muted animate-pulse" />
                        ))}
                      </div>
                    ) : plans.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        No active membership plans are available right now.
                      </p>
                    ) : (
                      <div className="space-y-3.5" role="radiogroup" aria-label="Membership Plans">
                        {plans.map((plan) => {
                          const isSelected = form.planId === plan.id;
                          const planTotal = calculatePlanApplicationTotal(plan);
                          return (
                            <label
                              key={plan.id}
                              className={`block cursor-pointer rounded-xl border p-4 sm:p-5 transition-all ${
                                isSelected
                                  ? 'border-2 border-moss bg-accent/35 shadow-card'
                                  : 'border-border bg-white hover:border-sage'
                              }`}
                            >
                              <div className="flex items-start gap-3">
                                <input
                                  type="radio"
                                  name="planId"
                                  value={plan.id}
                                  checked={isSelected}
                                  onChange={() => updateField('planId', plan.id)}
                                  className="mt-1 accent-moss w-4 h-4 shrink-0"
                                />
                                <div className="flex-1 min-w-0">
                                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                                    <span className="font-heading text-base font-semibold text-forest">
                                      {plan.name}
                                    </span>
                                    <span className="font-heading text-lg font-semibold text-forest tabular-nums">
                                      {formatRupees(plan.price)}
                                    </span>
                                  </div>
                                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                                    <span className="tabular-nums">
                                      Validity: {plan.validityDays} days
                                    </span>
                                    <span className="tabular-nums">
                                      Daily study limit: {plan.dailyHours} hrs/day
                                    </span>
                                    {plan.admissionFee > 0 && (
                                      <span className="tabular-nums">
                                        Admission fee: {formatRupees(plan.admissionFee)}
                                      </span>
                                    )}
                                    {plan.deposit > 0 && (
                                      <span className="tabular-nums">
                                        Deposit: {formatRupees(plan.deposit)}
                                      </span>
                                    )}
                                  </div>
                                  {plan.description && (
                                    <p className="text-xs text-ink/80 mt-2">{plan.description}</p>
                                  )}
                                  {plan.terms && (
                                    <p className="text-[11px] text-muted-foreground mt-1.5 italic">
                                      Terms: {plan.terms}
                                    </p>
                                  )}
                                  <div className="mt-2 pt-2 border-t border-border/60 flex items-center justify-between text-xs">
                                    <span className="text-muted-foreground">
                                      Total applicable fee (Plan + Admission + Deposit)
                                    </span>
                                    <span className="font-semibold text-forest tabular-nums">
                                      {formatRupees(planTotal)}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* SECTION E: Additional Information */}
                {step === 4 && (
                  <div className="space-y-5">
                    <div className="pb-3 border-b border-border">
                      <h2 className="font-heading text-lg font-semibold text-forest">
                        Section E — Additional Information &amp; Documents
                      </h2>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Specify your preferred start date, study shift, and any supporting ID
                        documents.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <Field label="Preferred Admission Date" htmlFor="app-admissionDate">
                        <input
                          id="app-admissionDate"
                          type="date"
                          value={form.preferredAdmissionDate}
                          onChange={(e) => updateField('preferredAdmissionDate', e.target.value)}
                          className={INPUT_CLS}
                        />
                      </Field>

                      <Field label="Preferred Study Shift (optional)" htmlFor="app-shift">
                        <select
                          id="app-shift"
                          value={form.preferredShift}
                          onChange={(e) => updateField('preferredShift', e.target.value)}
                          className={INPUT_CLS}
                        >
                          <option value="">Flexible / Any shift</option>
                          <option value="Morning (6:00 AM – 12:00 PM)">
                            Morning (6:00 AM – 12:00 PM)
                          </option>
                          <option value="Afternoon (12:00 PM – 6:00 PM)">
                            Afternoon (12:00 PM – 6:00 PM)
                          </option>
                          <option value="Evening (5:00 PM – 11:00 PM)">
                            Evening (5:00 PM – 11:00 PM)
                          </option>
                          <option value="Full Day">Full Day</option>
                        </select>
                      </Field>
                    </div>

                    <Field label="Additional Message or Requirements" htmlFor="app-message">
                      <textarea
                        id="app-message"
                        rows={3}
                        value={form.additionalMessage}
                        onChange={(e) => updateField('additionalMessage', e.target.value)}
                        placeholder="Locker request, desk preference, or any note for the library desk..."
                        className={TEXTAREA_CLS}
                      />
                    </Field>

                    <Field
                      label="Upload Supporting Documents (optional)"
                      htmlFor="app-docs"
                      error={errors.documents}
                      hint="ID proof or college card (PDF, JPG, PNG, WEBP — max 2 MB each, up to 5 files)."
                    >
                      <div className="space-y-3">
                        <label
                          htmlFor="app-docs"
                          className="cursor-pointer flex items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-cream/60 hover:bg-cream px-4 py-5 text-sm font-medium text-forest transition-colors"
                        >
                          <Upload className="w-4 h-4 text-moss" />
                          Choose files to attach
                        </label>
                        <input
                          id="app-docs"
                          type="file"
                          multiple
                          accept="application/pdf,image/jpeg,image/png,image/webp"
                          onChange={handleDocumentUpload}
                          className="sr-only"
                        />

                        {form.documents.length > 0 && (
                          <ul className="space-y-2">
                            {form.documents.map((doc, idx) => (
                              <li
                                key={`${doc.name}-${idx}`}
                                className="flex items-center justify-between gap-3 rounded-lg border border-border bg-white px-3 py-2 text-xs"
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <FileText className="w-4 h-4 text-moss shrink-0" />
                                  <span className="truncate font-medium text-forest">{doc.name}</span>
                                  <span className="text-muted-foreground tabular-nums shrink-0">
                                    ({Math.round(doc.size / 1024)} KB)
                                  </span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateField(
                                      'documents',
                                      form.documents.filter((_, i) => i !== idx)
                                    )
                                  }
                                  aria-label={`Remove ${doc.name}`}
                                  className="text-red-600 hover:text-red-800 p-1"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </Field>
                  </div>
                )}

                {/* SECTION F: Declaration & Review */}
                {step === 5 && (
                  <div className="space-y-5">
                    <div className="pb-3 border-b border-border">
                      <h2 className="font-heading text-lg font-semibold text-forest">
                        Section F — Review &amp; Declaration
                      </h2>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Review your details and confirm all declarations before submitting.
                      </p>
                    </div>

                    {/* Quick Review Summary */}
                    <div className="rounded-xl bg-cream border border-border p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <p className="text-muted-foreground">Applicant Name</p>
                        <p className="font-semibold text-forest mt-0.5">{form.fullName || '—'}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Date of Birth</p>
                        <p className="font-semibold text-forest mt-0.5 tabular-nums">
                          {form.dob || '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Email &amp; Mobile</p>
                        <p className="font-semibold text-forest mt-0.5">
                          {form.email || '—'} · {form.mobile || '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Selected Plan</p>
                        <p className="font-semibold text-forest mt-0.5">
                          {selectedPlan
                            ? `${selectedPlan.name} (${formatRupees(totalAmount)})`
                            : 'Not selected'}
                        </p>
                      </div>
                    </div>

                    {/* Mandatory Declaration Checkboxes */}
                    <div className="space-y-3 pt-1">
                      <label className="flex items-start gap-3 cursor-pointer text-sm text-ink">
                        <input
                          type="checkbox"
                          checked={form.declCorrect}
                          onChange={(e) => updateField('declCorrect', e.target.checked)}
                          className="mt-1 w-4 h-4 accent-moss rounded shrink-0"
                        />
                        <span>I confirm that the information provided is correct.</span>
                      </label>

                      <label className="flex items-start gap-3 cursor-pointer text-sm text-ink">
                        <input
                          type="checkbox"
                          checked={form.declRules}
                          onChange={(e) => updateField('declRules', e.target.checked)}
                          className="mt-1 w-4 h-4 accent-moss rounded shrink-0"
                        />
                        <span>I agree to follow all library rules and regulations.</span>
                      </label>

                      <label className="flex items-start gap-3 cursor-pointer text-sm text-ink">
                        <input
                          type="checkbox"
                          checked={form.declApproval}
                          onChange={(e) => updateField('declApproval', e.target.checked)}
                          className="mt-1 w-4 h-4 accent-moss rounded shrink-0"
                        />
                        <span>I understand that my membership is subject to library approval.</span>
                      </label>

                      <label className="flex items-start gap-3 cursor-pointer text-sm text-ink">
                        <input
                          type="checkbox"
                          checked={form.declTerms}
                          onChange={(e) => updateField('declTerms', e.target.checked)}
                          className="mt-1 w-4 h-4 accent-moss rounded shrink-0"
                        />
                        <span>I agree to the applicable membership terms.</span>
                      </label>

                      {minor && (
                        <label className="flex items-start gap-3 cursor-pointer text-sm text-amber-950 bg-amber-50 border border-amber-200 rounded-xl p-3.5">
                          <input
                            type="checkbox"
                            checked={form.guardianConsent}
                            onChange={(e) => updateField('guardianConsent', e.target.checked)}
                            className="mt-1 w-4 h-4 accent-moss rounded shrink-0"
                          />
                          <span>
                            <strong>Parent / Guardian Consent:</strong> I ({form.guardianName || 'Guardian'})
                            consent to this minor applicant&apos;s library membership and agree to
                            the library rules.
                          </span>
                        </label>
                      )}
                    </div>

                    {(errors.declarationAccepted || errors.guardianConsent || submitError) && (
                      <div
                        role="alert"
                        className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 space-y-1"
                      >
                        {errors.declarationAccepted && <p>{errors.declarationAccepted}</p>}
                        {errors.guardianConsent && <p>{errors.guardianConsent}</p>}
                        {submitError && <p>{submitError}</p>}
                      </div>
                    )}
                  </div>
                )}

                {/* Navigation Footer Buttons */}
                <div className="mt-8 pt-5 border-t border-border flex items-center justify-between gap-3">
                  {step > 0 ? (
                    <button
                      type="button"
                      onClick={handlePrev}
                      className="h-10 px-4 rounded-lg border border-border bg-white text-sm font-medium text-forest hover:bg-muted transition-colors inline-flex items-center gap-1.5"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      Previous
                    </button>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      Step {step + 1} of {STEPS.length}
                    </span>
                  )}

                  {step < STEPS.length - 1 ? (
                    <button
                      type="button"
                      onClick={handleNext}
                      className="h-10 px-5 rounded-lg bg-moss text-white text-sm font-medium hover:bg-forest transition-colors inline-flex items-center gap-1.5"
                    >
                      Next
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={submitting}
                      className="h-10 px-6 rounded-lg bg-moss text-white text-sm font-semibold hover:bg-forest transition-colors disabled:opacity-60 inline-flex items-center gap-2"
                    >
                      {submitting ? 'Submitting Application...' : 'Submit Application'}
                    </button>
                  )}
                </div>
              </form>

              {/* Right Sidebar: Live Fee Breakdown Summary */}
              <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-24">
                <div className="rounded-2xl border border-border bg-white p-6 shadow-card">
                  <p className="text-xs font-semibold uppercase tracking-wider text-moss">
                    Fee Summary
                  </p>
                  <h2 className="font-heading text-lg font-semibold text-forest mt-1">
                    {selectedPlan ? selectedPlan.name : 'Select a membership plan'}
                  </h2>

                  {selectedPlan ? (
                    <>
                      <div className="mt-4 space-y-2.5 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Plan price</span>
                          <span className="font-medium text-forest tabular-nums">
                            {formatRupees(selectedPlan.price)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Admission fee</span>
                          <span className="font-medium text-forest tabular-nums">
                            {formatRupees(selectedPlan.admissionFee)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Refundable deposit</span>
                          <span className="font-medium text-forest tabular-nums">
                            {formatRupees(selectedPlan.deposit)}
                          </span>
                        </div>

                        <div className="pt-3 border-t border-border flex items-center justify-between">
                          <span className="font-semibold text-forest">Total Applicable Fee</span>
                          <span
                            data-testid="apply-total-fee"
                            className="font-heading text-xl font-semibold text-forest tabular-nums"
                          >
                            {formatRupees(totalAmount)}
                          </span>
                        </div>
                      </div>

                      <div className="mt-4 pt-4 border-t border-border/70 text-xs text-muted-foreground space-y-1">
                        <p className="tabular-nums">
                          Validity: <strong>{selectedPlan.validityDays} days</strong>
                        </p>
                        <p className="tabular-nums">
                          Permitted daily hours: <strong>{selectedPlan.dailyHours} hours/day</strong>
                        </p>
                      </div>
                    </>
                  ) : (
                    <p className="text-sm text-muted-foreground mt-3">
                      Choose a plan in Section D to view the complete fee breakdown.
                    </p>
                  )}
                </div>

                <div className="rounded-2xl border border-border bg-beige/50 p-5 text-xs text-ink/85 space-y-2">
                  <p className="font-semibold text-forest">Admission Process</p>
                  <p className="leading-relaxed">
                    Submitting this form registers your application for administrative review. No
                    payment is charged online; fees are settled at the library desk upon approval.
                  </p>
                </div>
              </aside>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
