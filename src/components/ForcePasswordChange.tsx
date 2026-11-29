import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { parthaApi } from '../services/api';
import type { AuthUser } from '../types';

interface ForcePasswordChangeProps {
  user: AuthUser;
  onUpdated: (user: AuthUser) => void;
  onLogout: () => void;
}

const INPUT_CLASS =
  'h-10 w-full rounded-lg border border-[#E5DFD0] bg-white px-3 text-sm text-[#18221D] placeholder:text-stone-400 transition-colors focus:border-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-800/10';

function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-semibold text-stone-700">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          required
          minLength={4}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`${INPUT_CLASS} pr-10`}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          className="absolute inset-y-0 right-0 flex items-center px-3 text-stone-400 hover:text-stone-700 cursor-pointer"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}

export function ForcePasswordChange({ user, onUpdated, onLogout }: ForcePasswordChangeProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    if (newPassword.trim().toUpperCase() === currentPassword.trim().toUpperCase()) {
      setError('New password must be different from your current password.');
      return;
    }

    setLoading(true);
    try {
      const updated = await parthaApi.changePassword({ currentPassword, newPassword });
      onUpdated(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-[#FAF7F0] px-4 py-10 text-[#18221D]">
      <div className="w-full max-w-[420px] space-y-4">
        <div className="flex items-center justify-center gap-4 px-2">
          <span className="h-px flex-1 bg-[#E5DFD0]" aria-hidden="true" />
          <p className="font-display text-lg font-bold tracking-[0.22em] text-emerald-950 sm:text-xl">
            KLS VDIT
          </p>
          <span className="h-px flex-1 bg-[#E5DFD0]" aria-hidden="true" />
        </div>

        <div className="rounded-2xl border border-[#E5DFD0] bg-[#FFFEFA]/95 p-6 shadow-[0_20px_50px_-24px_rgba(24,34,29,0.16)] sm:p-7">
          <div className="mb-4 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-800" aria-hidden="true" />
            <div className="text-xs leading-relaxed text-emerald-950">
              <p className="font-semibold">Welcome to PARTHA, {user.name}!</p>
              <p className="mt-0.5 text-emerald-900">
                Your account was created from the KLS VDIT intake form. For your security, set a new
                password before continuing. Your initial password was your USN.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <PasswordField
              id="force-current-password"
              label="Current password (your USN)"
              value={currentPassword}
              onChange={setCurrentPassword}
              autoComplete="current-password"
            />
            <PasswordField
              id="force-new-password"
              label="New password"
              value={newPassword}
              onChange={setNewPassword}
              autoComplete="new-password"
            />
            <PasswordField
              id="force-confirm-password"
              label="Confirm new password"
              value={confirmPassword}
              onChange={setConfirmPassword}
              autoComplete="new-password"
            />

            {error && (
              <p className="flex items-center gap-1.5 text-xs font-medium text-red-600" role="alert">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="group inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 text-xs font-semibold text-white transition-all hover:bg-emerald-900 active:scale-[0.99] disabled:opacity-60 cursor-pointer"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{loading ? 'Updating...' : 'Set new password & continue'}</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="w-full text-center text-xs font-semibold text-stone-500 hover:text-stone-700 underline-offset-4 hover:underline cursor-pointer"
            >
              Sign out instead
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}