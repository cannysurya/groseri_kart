import React, { useState } from 'react';
import { Lock, Eye, EyeOff, ShoppingBag, AlertCircle, WifiOff } from 'lucide-react';
import { login } from '../api/auth';

interface LoginScreenProps {
  isOnline: boolean;
  onSuccess: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ isOnline, onSuccess }) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim() || submitting) return;

    setSubmitting(true);
    setError(null);
    try {
      await login(password);
      onSuccess();
    } catch (err: any) {
      setError(err.message || 'Incorrect passcode');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center px-4 py-8 font-sans">
      <div className="w-full max-w-sm bg-white rounded-3xl shadow-sm border border-slate-200 p-6 sm:p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-emerald-600 flex items-center justify-center text-white shadow-sm mb-3">
            <ShoppingBag className="w-6 h-6 stroke-[2.5]" />
          </div>
          <h1 className="text-xl font-black text-slate-900 tracking-tight">Groseri Kart</h1>
          <p className="text-xs font-medium text-slate-500 mt-1">
            Enter household passcode to view &amp; manage groceries
          </p>
        </div>

        {!isOnline && (
          <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold flex items-center gap-2">
            <WifiOff className="w-4 h-4 flex-shrink-0" />
            <span>You are offline. Connect to the internet to sign in once.</span>
          </div>
        )}

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="passcode" className="block text-xs font-bold text-slate-700 mb-1.5">
              Passcode
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="passcode"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter passcode"
                autoComplete="current-password"
                autoFocus
                disabled={submitting || !isOnline}
                className="w-full pl-10 pr-10 py-3 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm font-medium text-slate-900 disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide passcode' : 'Show passcode'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !password.trim() || !isOnline}
            className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold text-sm shadow-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting ? 'Unlocking...' : 'Unlock Groseri Kart'}
          </button>
        </form>

        <p className="text-[11px] text-slate-400 text-center mt-5">
          Your session stays saved on this device via cookie.
        </p>
      </div>
    </div>
  );
};
