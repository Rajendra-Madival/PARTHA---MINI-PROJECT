import {
  AlertCircle,
  ArrowRight,
  Database,
  Eye,
  EyeOff,
  GraduationCap,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { parthaApi } from '../services/api';
import { extractIndianPhoneDigits, normalizeIndianPhone } from '../utils/phone';
import {
  syncBranchWithUsn,
  syncGraduationYearWithUsn,
  syncSemesterWithUsn,
} from '../utils/usn';
import { SEMESTER_OPTIONS } from './profileOptions';
import {
  BRANCH_CODES,
  type AdminBootstrapStatus,
  type AuthSession,
  type BranchCode,
  type DatabaseHealthStatus,
  type UserRole,
} from '../types';

interface AuthScreenProps {
  dbHealth: DatabaseHealthStatus | null;
  bootstrapStatus: AdminBootstrapStatus | null;
  checkingConnection: boolean;
  onRetryHealth: () => Promise<void>;
  onAuthenticated: (session: AuthSession, notice?: string) => void;
  embedded?: boolean;
  initialMode?: 'login' | 'register';
  initialRole?: UserRole;
  modeNonce?: number;
}

const BRANCHES: BranchCode[] = BRANCH_CODES;

const ROLE_TABS: Array<{
  id: UserRole;
  label: string;
  icon: typeof GraduationCap;
}> = [
  { id: 'student', label: 'Student', icon: GraduationCap },
  { id: 'alumni', label: 'Alumini', icon: UserCheck },
  { id: 'admin', label: 'Admin', icon: ShieldCheck },
];

const EASE_EDITORIAL = [0.22, 1, 0.36, 1] as const;

const INPUT_CLASS =
  'h-9 max-sm:h-10 w-full rounded-lg border border-[#E5DFD0] bg-white px-3 text-sm max-sm:text-base text-[#18221D] placeholder:text-stone-400 transition-colors focus:border-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-800/10';

const COMPACT_INPUT_CLASS =
  'h-9 max-sm:h-10 w-full rounded-lg border border-[#E5DFD0] bg-white px-3 text-[13px] max-sm:text-base text-[#18221D] placeholder:text-stone-400 transition-colors focus:border-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-800/10';

function IndianPhoneInput({
  id,
  value,
  onChange,
  required,
}: {
  id: string;
  value: string;
  onChange: (digits: string) => void;
  required?: boolean;
}) {
  return (
    <div className="flex h-9 max-sm:h-10 w-full overflow-hidden rounded-lg border border-[#E5DFD0] bg-white transition-colors focus-within:border-emerald-800 focus-within:ring-2 focus-within:ring-emerald-800/10">
      <span className="inline-flex items-center border-r border-[#E5DFD0] bg-[#FAF7F0] px-2.5 text-xs font-semibold text-stone-700 select-none">
        +91
      </span>
      <input
        id={id}
        type="tel"
        inputMode="numeric"
        required={required}
        minLength={10}
        maxLength={10}
        pattern="[0-9]{10}"
        title="Enter a 10-digit Indian phone number"
        value={value}
        onChange={(e) => onChange(extractIndianPhoneDigits(e.target.value))}
        placeholder="9876543210"
        className="h-full w-full bg-transparent px-3 text-[13px] max-sm:text-base text-[#18221D] placeholder:text-stone-400 focus:outline-none tabular-nums"
      />
    </div>
  );
}

function PasswordInput({
  id,
  value,
  onChange,
  placeholder,
  minLength,
  required,
  className,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  minLength?: number;
  required?: boolean;
  className: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        required={required}
        minLength={minLength}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`${className} pr-9`}
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        className="absolute inset-y-0 right-0 flex items-center px-2.5 text-stone-400 hover:text-stone-700 cursor-pointer"
      >
        {visible ? (
          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}

export function AuthScreen({
  dbHealth,
  bootstrapStatus,
  checkingConnection,
  onRetryHealth,
  onAuthenticated,
  embedded = false,
  initialMode = 'login',
  initialRole = 'student',
  modeNonce = 0,
}: AuthScreenProps) {
  const prefersReducedMotion = useReducedMotion();
  const embeddedWrapperRef = useRef<HTMLDivElement | null>(null);
  const [role, setRole] = useState<UserRole>(initialRole);
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>(initialMode);

  useEffect(() => {
    setMode(initialMode);
    setRole(initialRole);
  }, [initialMode, initialRole, modeNonce]);

  useEffect(() => {
    if (!embedded) return;
    const scrollHost = embeddedWrapperRef.current?.closest<HTMLElement>(
      '[data-gate-login-scroll="true"]',
    );
    if (scrollHost) {
      scrollHost.scrollTop = 0;
    }
  }, [embedded, mode, role]);
  const [slideDirection, setSlideDirection] = useState<1 | -1>(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loginSuccess, setLoginSuccess] = useState<string | null>(null);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // First-run Admin Claim state
  const [claimName, setClaimName] = useState('Placement & Alumini Cell');
  const [claimEmail, setClaimEmail] = useState('');
  const [claimBranch, setClaimBranch] = useState<BranchCode>('CSE');
  const [claimPassword, setClaimPassword] = useState('');

  // Forgot password state
  const [resetStep, setResetStep] = useState<'request' | 'verify'>('request');
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [previewResetCode, setPreviewResetCode] = useState<string | null>(null);

  // Student registration state
  const [stuName, setStuName] = useState('');
  const [stuUsn, setStuUsn] = useState('');
  const [stuBranch, setStuBranch] = useState<BranchCode>('CSE');
  const [stuSemester, setStuSemester] = useState(1);
  const [stuPhone, setStuPhone] = useState('');
  const [stuEmail, setStuEmail] = useState('');
  const [stuPassword, setStuPassword] = useState('');

  // Alumni registration state
  const [aluName, setAluName] = useState('');
  const [aluUsn, setAluUsn] = useState('');
  const [aluGradYear, setAluGradYear] = useState(2022);
  const [aluBranch, setAluBranch] = useState<BranchCode>('CSE');
  const [aluEmail, setAluEmail] = useState('');
  const [aluPhone, setAluPhone] = useState('');
  const [aluPassword, setAluPassword] = useState('');

  const dbConnected = Boolean(dbHealth?.databaseConnected);
  const needsAdminClaim =
    role === 'admin' && dbConnected && bootstrapStatus && !bootstrapStatus.hasAdmin;

  function resetForgotState() {
    setResetStep('request');
    setResetCode('');
    setResetNewPassword('');
    setResetConfirmPassword('');
    setResetNotice(null);
    setPreviewResetCode(null);
  }

  function switchAuthMode(nextMode: 'login' | 'register' | 'forgot') {
    const order: Record<'login' | 'register' | 'forgot', number> = {
      login: 0,
      register: 1,
      forgot: 2,
    };
    setSlideDirection(order[nextMode] >= order[mode] ? 1 : -1);
    setMode(nextMode);
  }

  function handleSelectRole(nextRole: UserRole) {
    setRole(nextRole);
    setSlideDirection(-1);
    setMode('login');
    setError(null);
    setLoginSuccess(null);
    setIdentifier('');
    setPassword('');
    resetForgotState();
  }

  function handleOpenForgotPassword() {
    if (role === 'admin') return;
    setError(null);
    setLoginSuccess(null);
    resetForgotState();
    setResetEmail(identifier.includes('@') ? identifier.trim() : '');
    switchAuthMode('forgot');
  }

  async function handleLoginSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const session = await parthaApi.login({
        role,
        identifier,
        password,
      });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  }

  async function handleClaimAdmin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const session = await parthaApi.claimAdmin({
        name: claimName,
        email: claimEmail,
        password: claimPassword,
        branch: claimBranch,
      });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create Admin account.');
    } finally {
      setLoading(false);
    }
  }

  async function handleStudentRegister(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const normalizedPhone = normalizeIndianPhone(stuPhone);
    if (!normalizedPhone) {
      setError('Enter a valid 10-digit Indian phone number (+91).');
      return;
    }

    const cleanEmail = stuEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Enter a valid college email address.');
      return;
    }

    setLoading(true);
    try {
      const session = await parthaApi.registerStudent({
        name: stuName,
        email: cleanEmail,
        phone: normalizedPhone,
        usn: stuUsn,
        branch: stuBranch,
        semester: stuSemester,
        password: stuPassword,
      });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleAlumniRegister(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const normalizedPhone = normalizeIndianPhone(aluPhone);
    if (!normalizedPhone) {
      setError('Enter a valid 10-digit Indian phone number (+91).');
      return;
    }

    setLoading(true);
    try {
      const session = await parthaApi.registerAlumni({
        name: aluName,
        email: aluEmail,
        phone: normalizedPhone,
        regNumber: aluUsn,
        graduationYear: aluGradYear,
        branch: aluBranch,
        password: aluPassword,
      });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRequestResetCode(e?: FormEvent) {
    if (e) e.preventDefault();
    if (role === 'admin') return;
    setError(null);
    setLoading(true);
    try {
      const res = await parthaApi.requestPasswordReset({
        role,
        email: resetEmail,
      });
      setResetNotice(res.message);
      setPreviewResetCode(res.previewCode ?? null);
      setResetStep('verify');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset code.');
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirmReset(e: FormEvent) {
    e.preventDefault();
    if (role === 'admin') return;
    setError(null);

    if (resetNewPassword !== resetConfirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await parthaApi.resetPassword({
        role,
        email: resetEmail,
        code: resetCode,
        newPassword: resetNewPassword,
      });
      const updatedEmail = resetEmail.trim();
      resetForgotState();
      switchAuthMode('login');
      setIdentifier(updatedEmail);
      setPassword('');
      setLoginSuccess(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setLoading(false);
    }
  }

  const isRegisterView = mode === 'register' && role !== 'admin';
  const cardWidth = isRegisterView ? 'max-w-[540px]' : 'max-w-[420px]';
  const viewKey = `${role}-${needsAdminClaim ? 'claim' : mode}-${mode === 'forgot' ? resetStep : ''}`;

  const headingTitle =
    role === 'student'
      ? mode === 'login'
        ? 'Student Sign In'
        : mode === 'register'
          ? 'Student Registration'
          : 'Reset Password'
      : role === 'alumni'
        ? mode === 'login'
          ? 'Alumini Sign In'
          : mode === 'register'
            ? 'Alumini Registration'
            : 'Reset Password'
        : needsAdminClaim
          ? 'Admin Setup'
          : 'Admin Sign In';

  const cardPadding = embedded && isRegisterView ? 'p-3.5 sm:p-5' : 'p-4 sm:p-7';

  const authCardContent = (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: EASE_EDITORIAL }}
      className={`pointer-events-auto relative z-10 w-full ${cardWidth} ${embedded && isRegisterView ? 'space-y-2.5' : 'space-y-4 max-sm:space-y-2.5'} transition-[max-width] duration-300 ease-out`}
    >
        {/* Prominent Institutional Signature */}
        <div className="flex items-center justify-center gap-4 px-2">
          <span className="h-px flex-1 bg-[#E5DFD0]" aria-hidden="true" />
          <p className="font-display text-lg font-bold tracking-[0.22em] text-emerald-950 sm:text-xl">
            KLS VDIT
          </p>
          <span className="h-px flex-1 bg-[#E5DFD0]" aria-hidden="true" />
        </div>

        {dbHealth && !dbConnected && (
          <div
            role="status"
            className="rounded-xl border border-amber-300 bg-amber-50/95 p-3.5 text-xs text-amber-950"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2">
                <Database className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" />
                <p className="leading-relaxed">
                  {dbHealth.databaseError ||
                    'Add DATABASE_URL in Settings → Secrets, then click Retry.'}
                </p>
              </div>
              <button
                type="button"
                disabled={checkingConnection}
                onClick={() => void onRetryHealth()}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-[#FFFEFA] px-2.5 py-1 text-[11px] font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw
                  className={`h-3 w-3 ${checkingConnection ? 'animate-spin' : ''}`}
                />
                Retry
              </button>
            </div>
          </div>
        )}

        <div className={`rounded-2xl border border-[#E5DFD0] bg-[#FFFEFA]/95 ${cardPadding} shadow-[0_20px_50px_-24px_rgba(24,34,29,0.16)] backdrop-blur-md`}>
          {/* Tactile Animated Role Switcher */}
          <div
            role="tablist"
            aria-label="Choose Account Type"
            className="grid grid-cols-3 gap-1 rounded-xl border border-[#E5DFD0] bg-[#F3EFE4] p-1"
          >
            {ROLE_TABS.map((tab) => {
              const Icon = tab.icon;
              const isSelected = role === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleSelectRole(tab.id)}
                  className={`relative z-10 flex items-center justify-center gap-1.5 rounded-lg py-2 max-sm:min-h-[40px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-800 ${
                    isSelected
                      ? 'text-emerald-900'
                      : 'text-stone-600 hover:text-[#18221D]'
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="auth-role-indicator"
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 420, damping: 34 }
                      }
                      className="absolute inset-0 -z-10 rounded-lg border border-[#E5DFD0]/80 bg-[#FFFEFA] shadow-xs"
                    />
                  )}
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-5 max-sm:mt-3.5 flex items-center justify-between gap-2 sm:gap-3 border-b border-[#EEE9DC] pb-3.5 max-sm:pb-2.5">
            <AnimatePresence mode="wait" initial={false}>
              <motion.h1
                key={headingTitle}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: EASE_EDITORIAL }}
                className="font-display text-lg font-bold tracking-tight text-[#18221D]"
              >
                {headingTitle}
              </motion.h1>
            </AnimatePresence>

            {role !== 'admin' &&
              (mode === 'forgot' ? (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setLoginSuccess(null);
                    resetForgotState();
                    switchAuthMode('login');
                  }}
                  className="text-xs font-semibold text-emerald-800 underline-offset-4 hover:text-emerald-950 hover:underline cursor-pointer whitespace-nowrap"
                >
                  Back to Sign In
                </button>
              ) : (
                <div
                  role="tablist"
                  aria-label="Authentication Mode"
                  className="inline-flex items-center rounded-lg border border-[#E5DFD0] bg-[#F3EFE4] p-0.5"
                >
                  {(
                    [
                      { id: 'login', label: 'Sign In' },
                      { id: 'register', label: 'Register' },
                    ] as const
                  ).map((item) => {
                    const active = mode === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          if (mode === item.id) return;
                          setError(null);
                          setLoginSuccess(null);
                          resetForgotState();
                          switchAuthMode(item.id);
                        }}
                        className={`relative z-10 rounded-md px-3 py-1 max-sm:px-3.5 max-sm:py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'text-emerald-900'
                            : 'text-stone-600 hover:text-[#18221D]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="auth-mode-indicator"
                            transition={
                              prefersReducedMotion
                                ? { duration: 0 }
                                : { type: 'spring', stiffness: 420, damping: 32 }
                            }
                            className="absolute inset-0 -z-10 rounded-md border border-[#E5DFD0]/80 bg-[#FFFEFA] shadow-xs"
                          />
                        )}
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              ))}
          </div>

          <div className="mt-4 max-sm:mt-3 overflow-hidden">
            <AnimatePresence mode="wait" initial={false} custom={slideDirection}>
              <motion.div
                key={viewKey}
                custom={slideDirection}
                variants={
                  prefersReducedMotion
                    ? {
                        enter: { opacity: 0 },
                        center: { opacity: 1 },
                        exit: { opacity: 0 },
                      }
                    : {
                        enter: (dir: 1 | -1) => ({
                          opacity: 0,
                          x: dir * 28,
                        }),
                        center: {
                          opacity: 1,
                          x: 0,
                        },
                        exit: (dir: 1 | -1) => ({
                          opacity: 0,
                          x: dir * -28,
                        }),
                      }
                }
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.22, ease: EASE_EDITORIAL }}
                className="flex flex-col gap-4"
              >
                {needsAdminClaim ? (
                  <form onSubmit={handleClaimAdmin} className="space-y-3.5 pt-0.5">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Admin Name
                    </label>
                    <input
                      type="text"
                      required
                      value={claimName}
                      onChange={(e) => setClaimName(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                        Department
                      </label>
                      <select
                        value={claimBranch}
                        onChange={(e) => setClaimBranch(e.target.value as BranchCode)}
                        className={INPUT_CLASS}
                      >
                        {BRANCHES.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                        Email
                      </label>
                      <input
                        type="email"
                        required
                        value={claimEmail}
                        onChange={(e) => setClaimEmail(e.target.value)}
                        placeholder="placement@klsvdit.edu.in"
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      Passcode
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={claimPassword}
                      onChange={(e) => setClaimPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className={INPUT_CLASS}
                    />
                  </div>

                  {error && (
                    <p
                      className="flex items-center gap-1.5 text-xs font-medium text-red-600"
                      role="alert"
                    >
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading || !dbConnected}
                    className="group inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white transition-all hover:bg-emerald-900 active:scale-[0.99] disabled:opacity-60 cursor-pointer"
                  >
                    <span>{loading ? 'Setting up...' : 'Create Admin Account'}</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </button>
                </form>
              ) : mode === 'login' || role === 'admin' ? (
                <form onSubmit={handleLoginSubmit} className="space-y-3.5 pt-0.5">
                  {loginSuccess && (
                    <div
                      role="status"
                      className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-900"
                    >
                      {loginSuccess}
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="login-identifier"
                      className="block text-xs font-semibold text-stone-700 mb-1"
                    >
                      {role === 'admin' ? 'Email' : 'Email or USN'}
                    </label>
                    <input
                      id="login-identifier"
                      type="text"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder={
                        role === 'admin' ? 'placement@klsvdit.edu.in' : 'Email or USN'
                      }
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="login-password"
                        className="block text-xs font-semibold text-stone-700"
                      >
                        {role === 'admin' ? 'Passcode' : 'Password'}
                      </label>
                      {role !== 'admin' && (
                        <button
                          type="button"
                          onClick={handleOpenForgotPassword}
                          className="text-xs font-semibold text-emerald-800 underline-offset-4 hover:text-emerald-950 hover:underline cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <input
                      id="login-password"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      className={INPUT_CLASS}
                    />
                  </div>

                  {error && (
                    <p
                      className="flex items-center gap-1.5 text-xs font-medium text-red-600"
                      role="alert"
                    >
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading || !dbConnected}
                    className="group inline-flex h-10 max-sm:h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 text-xs font-semibold text-white transition-all hover:bg-emerald-900 active:scale-[0.99] disabled:opacity-60 cursor-pointer"
                  >
                    <span>{loading ? 'Signing in...' : 'Sign In'}</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </button>
                </form>
              ) : mode === 'forgot' ? (
                resetStep === 'request' ? (
                  <form onSubmit={handleRequestResetCode} className="space-y-4">
                    <div>
                      <label
                        htmlFor="forgot-email"
                        className="block text-xs font-semibold text-stone-700 mb-1.5"
                      >
                        Registered Email
                      </label>
                      <input
                        id="forgot-email"
                        type="email"
                        required
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                        placeholder="you@example.com"
                        className={INPUT_CLASS}
                      />
                    </div>

                    {error && (
                      <p className="text-xs font-medium text-red-600" role="alert">
                        {error}
                      </p>
                    )}

                    <div className="flex gap-2.5">
                      <button
                        type="submit"
                        disabled={loading || !dbConnected}
                        className="flex-1 rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white transition-all hover:bg-emerald-900 active:scale-[0.99] disabled:opacity-60 cursor-pointer"
                      >
                        {loading ? 'Sending...' : 'Send Code'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          resetForgotState();
                          switchAuthMode('login');
                        }}
                        className="rounded-lg border border-[#E5DFD0] bg-[#FAF7F0] px-4 py-2.5 text-xs font-semibold text-stone-700 hover:bg-[#F3EFE4] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleConfirmReset} className="space-y-4">
                    {resetNotice && (
                      <div
                        role="status"
                        className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-900 space-y-1.5"
                      >
                        <p>{resetNotice}</p>
                        {previewResetCode && (
                          <div className="flex items-center justify-between gap-2 border-t border-emerald-200/80 pt-1.5">
                            <span className="font-mono font-semibold tracking-wider">
                              {previewResetCode}
                            </span>
                            <button
                              type="button"
                              onClick={() => setResetCode(previewResetCode)}
                              className="rounded border border-emerald-300 bg-[#FFFEFA] px-2 py-0.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                            >
                              Fill code
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="reset-email-confirm"
                          className="block text-xs font-semibold text-stone-700 mb-1"
                        >
                          Email
                        </label>
                        <input
                          id="reset-email-confirm"
                          type="email"
                          required
                          readOnly
                          value={resetEmail}
                          className="w-full rounded-lg border border-[#E5DFD0] bg-[#FAF7F0] px-3 py-2 text-sm max-sm:text-base text-stone-600 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="reset-code"
                          className="block text-xs font-semibold text-stone-700 mb-1"
                        >
                          6-Digit Code
                        </label>
                        <input
                          id="reset-code"
                          type="text"
                          inputMode="numeric"
                          required
                          maxLength={6}
                          value={resetCode}
                          onChange={(e) => setResetCode(e.target.value.replace(/\D/g, ''))}
                          placeholder="123456"
                          className={`${COMPACT_INPUT_CLASS} font-mono tracking-widest`}
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="reset-new-password"
                          className="block text-xs font-semibold text-stone-700 mb-1"
                        >
                          New Password
                        </label>
                        <input
                          id="reset-new-password"
                          type="password"
                          required
                          minLength={4}
                          value={resetNewPassword}
                          onChange={(e) => setResetNewPassword(e.target.value)}
                          className={COMPACT_INPUT_CLASS}
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="reset-confirm-password"
                          className="block text-xs font-semibold text-stone-700 mb-1"
                        >
                          Confirm Password
                        </label>
                        <input
                          id="reset-confirm-password"
                          type="password"
                          required
                          minLength={4}
                          value={resetConfirmPassword}
                          onChange={(e) => setResetConfirmPassword(e.target.value)}
                          className={COMPACT_INPUT_CLASS}
                        />
                      </div>
                    </div>

                    {error && (
                      <p className="text-xs font-medium text-red-600" role="alert">
                        {error}
                      </p>
                    )}

                    <div className="flex gap-2.5">
                      <button
                        type="submit"
                        disabled={loading || !dbConnected}
                        className="flex-1 rounded-lg bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white transition-all hover:bg-emerald-900 active:scale-[0.99] disabled:opacity-60 cursor-pointer"
                      >
                        {loading ? 'Updating...' : 'Update Password'}
                      </button>
                      <button
                        type="button"
                        disabled={loading || !dbConnected}
                        onClick={() => handleRequestResetCode()}
                        className="rounded-lg border border-[#E5DFD0] bg-[#FAF7F0] px-4 py-2.5 text-xs font-semibold text-stone-700 hover:bg-[#F3EFE4] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                      >
                        Resend
                      </button>
                    </div>
                  </form>
                )
              ) : role === 'student' ? (
                <form onSubmit={handleStudentRegister} className="my-auto space-y-3 max-sm:space-y-2.5">
                  <div className="grid grid-cols-2 gap-x-2.5 gap-y-2 sm:gap-x-3 sm:gap-y-2.5">
                    <div className="col-span-2 sm:col-span-1">
                      <label
                        htmlFor="stu-reg-name"
                        className="block text-[11px] font-semibold text-stone-700 mb-0.5"
                      >
                        Full Name
                      </label>
                      <input
                        id="stu-reg-name"
                        type="text"
                        required
                        value={stuName}
                        onChange={(e) => setStuName(e.target.value)}
                        className={COMPACT_INPUT_CLASS}
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <label
                        htmlFor="stu-reg-usn"
                        className="block text-[11px] font-semibold text-stone-700 mb-0.5"
                      >
                        USN
                      </label>
                      <input
                        id="stu-reg-usn"
                        type="text"
                        required
                        value={stuUsn}
                        onChange={(e) => {
                          const nextUsn = e.target.value;
                          setStuBranch((prev) =>
                            syncBranchWithUsn(stuUsn, nextUsn, prev),
                          );
                          setStuSemester((prev) =>
                            syncSemesterWithUsn(stuUsn, nextUsn, prev),
                          );
                          setStuUsn(nextUsn);
                        }}
                        placeholder="2VD24CS067"
                        className={`${COMPACT_INPUT_CLASS} font-mono`}
                      />
                    </div>
                    <div className="col-span-1">
                      <label
                        htmlFor="stu-reg-branch"
                        className="block text-[11px] font-semibold text-stone-700 mb-0.5"
                      >
                        Branch
                      </label>
                      <select
                        id="stu-reg-branch"
                        value={stuBranch}
                        onChange={(e) => setStuBranch(e.target.value as BranchCode)}
                        className={COMPACT_INPUT_CLASS}
                      >
                        {BRANCHES.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-1">
                      <label
                        htmlFor="stu-reg-semester"
                        className="block text-[11px] font-semibold text-stone-700 mb-0.5"
                      >
                        Semester
                      </label>
                      <select
                        id="stu-reg-semester"
                        value={stuSemester}
                        onChange={(e) => setStuSemester(Number(e.target.value))}
                        className={COMPACT_INPUT_CLASS}
                      >
                        {SEMESTER_OPTIONS.map((sem) => (
                          <option key={sem.value} value={sem.value}>
                            {sem.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <label
                        htmlFor="stu-reg-phone"
                        className="block text-[11px] font-semibold text-stone-700 mb-0.5"
                      >
                        Phone Number
                      </label>
                      <IndianPhoneInput
                        id="stu-reg-phone"
                        required
                        value={stuPhone}
                        onChange={setStuPhone}
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <label
                        htmlFor="stu-reg-email"
                        className="block text-[11px] font-semibold text-stone-700 mb-0.5"
                      >
                        College Email
                      </label>
                      <input
                        id="stu-reg-email"
                        type="email"
                        required
                        value={stuEmail}
                        onChange={(e) => setStuEmail(e.target.value)}
                        placeholder="name@klsvdit.edu.in"
                        className={COMPACT_INPUT_CLASS}
                      />
                    </div>
                    <div className="col-span-2">
                      <label
                        htmlFor="stu-reg-password"
                        className="block text-[11px] font-semibold text-stone-700 mb-0.5"
                      >
                        Password
                      </label>
                      <PasswordInput
                        id="stu-reg-password"
                        required
                        minLength={4}
                        value={stuPassword}
                        onChange={setStuPassword}
                        className={COMPACT_INPUT_CLASS}
                      />
                    </div>
                  </div>

                  {error && (
                    <p className="text-xs font-medium text-red-600" role="alert">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading || !dbConnected}
                    className="group inline-flex h-10 max-sm:h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 text-xs font-semibold text-white transition-all hover:bg-emerald-900 active:scale-[0.99] disabled:opacity-60 cursor-pointer"
                  >
                    <span>{loading ? 'Creating account...' : 'Register'}</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </button>
                </form>
              ) : (
                <form onSubmit={handleAlumniRegister} className="my-auto space-y-3 max-sm:space-y-2.5">
                  <div className="grid grid-cols-2 gap-x-2.5 gap-y-2 sm:gap-x-3 sm:gap-y-2.5">
                    <div className="col-span-2 sm:col-span-1">
                      <label className="block text-[11px] font-semibold text-stone-700 mb-0.5">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        value={aluName}
                        onChange={(e) => setAluName(e.target.value)}
                        className={COMPACT_INPUT_CLASS}
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <label
                        htmlFor="alu-reg-usn"
                        className="block text-[11px] font-semibold text-stone-700 mb-0.5"
                      >
                        USN
                      </label>
                      <input
                        id="alu-reg-usn"
                        type="text"
                        required
                        value={aluUsn}
                        onChange={(e) => {
                          const nextUsn = e.target.value;
                          setAluBranch((prev) =>
                            syncBranchWithUsn(aluUsn, nextUsn, prev),
                          );
                          setAluGradYear((prev) =>
                            syncGraduationYearWithUsn(aluUsn, nextUsn, prev),
                          );
                          setAluUsn(nextUsn);
                        }}
                        placeholder="2VD22CI054"
                        className={`${COMPACT_INPUT_CLASS} font-mono`}
                      />
                    </div>
                    <div className="col-span-1">
                      <label className="block text-[11px] font-semibold text-stone-700 mb-0.5">
                        Branch
                      </label>
                      <select
                        value={aluBranch}
                        onChange={(e) => setAluBranch(e.target.value as BranchCode)}
                        className={COMPACT_INPUT_CLASS}
                      >
                        {BRANCHES.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-1">
                      <label className="block text-[11px] font-semibold text-stone-700 mb-0.5">
                        Graduation Year
                      </label>
                      <input
                        type="number"
                        min={1995}
                        max={2035}
                        required
                        value={aluGradYear}
                        onChange={(e) => setAluGradYear(Number(e.target.value))}
                        className={`${COMPACT_INPUT_CLASS} tabular-nums`}
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <label
                        htmlFor="alu-reg-phone"
                        className="block text-[11px] font-semibold text-stone-700 mb-0.5"
                      >
                        Phone Number
                      </label>
                      <IndianPhoneInput
                        id="alu-reg-phone"
                        required
                        value={aluPhone}
                        onChange={setAluPhone}
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <label
                        htmlFor="alu-reg-email"
                        className="block text-[11px] font-semibold text-stone-700 mb-0.5"
                      >
                        Email
                      </label>
                      <input
                        id="alu-reg-email"
                        type="email"
                        required
                        value={aluEmail}
                        onChange={(e) => setAluEmail(e.target.value)}
                        className={COMPACT_INPUT_CLASS}
                      />
                    </div>
                    <div className="col-span-2">
                      <label
                        htmlFor="alu-reg-password"
                        className="block text-[11px] font-semibold text-stone-700 mb-0.5"
                      >
                        Password
                      </label>
                      <PasswordInput
                        id="alu-reg-password"
                        required
                        minLength={4}
                        value={aluPassword}
                        onChange={setAluPassword}
                        className={COMPACT_INPUT_CLASS}
                      />
                    </div>
                  </div>

                  {error && (
                    <p className="text-xs font-medium text-red-600" role="alert">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading || !dbConnected}
                    className="group inline-flex h-10 max-sm:h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 text-xs font-semibold text-white transition-all hover:bg-emerald-900 active:scale-[0.99] disabled:opacity-60 cursor-pointer"
                  >
                    <span>{loading ? 'Submitting...' : 'Register'}</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </button>
                </form>
              )}

                <div className="mt-auto flex items-center justify-between gap-2 border-t border-[#EEE9DC] pt-3 text-xs text-stone-500">
                  {role === 'admin' ? (
                    <>
                      <span>KLS VDIT · Placement &amp; Alumini Cell</span>
                      <span className="font-medium text-stone-600">Authorized access</span>
                    </>
                  ) : mode === 'login' ? (
                    <>
                      <span>New to KLS VDIT PARTHA?</span>
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setLoginSuccess(null);
                          resetForgotState();
                          switchAuthMode('register');
                        }}
                        className="font-semibold text-emerald-800 hover:text-emerald-950 hover:underline underline-offset-4 cursor-pointer"
                      >
                        Create account
                      </button>
                    </>
                  ) : (
                    <>
                      <span>Already have an account?</span>
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setLoginSuccess(null);
                          resetForgotState();
                          switchAuthMode('login');
                        }}
                        className="font-semibold text-emerald-800 hover:text-emerald-950 hover:underline underline-offset-4 cursor-pointer"
                      >
                        Sign in instead
                      </button>
                    </>
                  )}
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </motion.div>
  );

  if (embedded) {
    return (
      <div
        ref={embeddedWrapperRef}
        className="partha-auth-embedded w-full flex justify-center md:justify-end"
      >
        {authCardContent}
      </div>
    );
  }

  return (
    <div className="relative min-h-[calc(100dvh-56px)] sm:min-h-screen w-full overflow-x-hidden bg-[#FAF7F0] text-[#18221D]">
      <img
        src="/assets/aistudio/24506908-d5d7-4763-8b9b-3051f12b91ef_71482280.png"
        alt="PARTHA guiding your journey chariot illustration"
        referrerPolicy="no-referrer"
        className="pointer-events-none fixed inset-0 h-full w-full select-none object-cover max-sm:object-bottom max-sm:opacity-35 sm:object-left lg:object-center"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[#FAF7F0]/88 backdrop-blur-[2px] sm:bg-[#FAF7F0]/75 lg:bg-gradient-to-r lg:from-transparent lg:via-[#FAF7F0]/25 lg:to-[#FAF7F0]/70 lg:backdrop-blur-none"
      />
      <div className="relative z-10 mx-auto flex min-h-[calc(100dvh-56px)] sm:min-h-screen w-full max-w-[1380px] items-center justify-center px-3 py-4 sm:px-8 sm:py-8 lg:justify-end lg:px-14 xl:px-20">
        {authCardContent}
      </div>
    </div>
  );
}
