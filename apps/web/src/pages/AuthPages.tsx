import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check } from 'lucide-react';
import {
  apiFetch,
  CANONICAL_ALLERGENS,
  CITIES,
  CITY_COORDS,
  DIETS,
  type UserProfile,
} from '../lib/api';
import { useAuth } from '../lib/auth';

export function LoginPage() {
  const { refreshMe } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      await refreshMe();
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FFF8F1] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white border border-[#F0E3D8] p-7 shadow-sm">
        <div className="flex items-center gap-2.5 mb-2">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#F4600C] text-white font-serif-brand text-xl">
            T
          </span>
          <h1 className="font-serif-brand text-2xl text-[#1F1512]">Twiggy Genie</h1>
        </div>
        <p className="text-sm text-[#75665F] mb-6">
          Sign in to order safely with your diet & allergy guardrails.
        </p>

        {error && (
          <div className="mb-4 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-semibold mb-1.5">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-[#F0E3D8] bg-[#FFF8F1]/50 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
              placeholder="you@example.com"
            />
          </div>
          <div>
            <label htmlFor="login-password" className="block text-xs font-semibold mb-1.5">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-[#F0E3D8] bg-[#FFF8F1]/50 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
              placeholder="••••••••"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-full bg-[#F4600C] py-3 text-sm font-semibold text-white hover:bg-[#d95308] disabled:opacity-50"
          >
            {busy ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-[#75665F]">
          New to Twiggy Genie?{' '}
          <Link to="/signup" className="font-semibold text-[#F4600C] hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}

export function SignupPage() {
  const { refreshMe } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ name, email, password }),
      });
      await refreshMe();
      navigate('/onboarding');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Signup failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FFF8F1] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white border border-[#F0E3D8] p-7 shadow-sm">
        <div className="flex items-center gap-2.5 mb-2">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#F4600C] text-white font-serif-brand text-xl">
            T
          </span>
          <h1 className="font-serif-brand text-2xl text-[#1F1512]">Create Account</h1>
        </div>
        <p className="text-sm text-[#75665F] mb-6">
          Set up your account, then choose your diet and allergies.
        </p>

        {error && (
          <div className="mb-4 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
          <div>
            <label htmlFor="signup-name" className="block text-xs font-semibold mb-1.5">
              Full Name
            </label>
            <input
              id="signup-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-[#F0E3D8] bg-[#FFF8F1]/50 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
              placeholder="Aarav Sharma"
            />
          </div>
          <div>
            <label htmlFor="signup-email" className="block text-xs font-semibold mb-1.5">
              Email
            </label>
            <input
              id="signup-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-[#F0E3D8] bg-[#FFF8F1]/50 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
              placeholder="you@example.com"
            />
          </div>
          <div>
            <label htmlFor="signup-password" className="block text-xs font-semibold mb-1.5">
              Password (min 8 characters)
            </label>
            <input
              id="signup-password"
              type="password"
              minLength={8}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-[#F0E3D8] bg-[#FFF8F1]/50 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
              placeholder="••••••••"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-full bg-[#F4600C] py-3 text-sm font-semibold text-white hover:bg-[#d95308] disabled:opacity-50"
          >
            {busy ? 'Creating account...' : 'Continue to Diet Setup'}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-[#75665F]">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[#F4600C] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

export function OnboardingPage() {
  const { profile, refreshMe } = useAuth();
  const navigate = useNavigate();
  const [diet, setDiet] = useState<'veg' | 'jain' | 'eggetarian' | 'nonveg'>(
    profile?.diet ?? 'veg',
  );
  const [allergens, setAllergens] = useState<string[]>(profile?.allergens ?? []);
  const [budget, setBudget] = useState<number>(profile?.budget ?? 500);
  const [city, setCity] = useState<string>(profile?.city ?? 'Bengaluru');
  const [address, setAddress] = useState<string>(
    profile?.address ?? 'Indiranagar, Bengaluru',
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function toggleAllergen(a: string) {
    setAllergens((prev) =>
      prev.includes(a) ? prev.filter((item) => item !== a) : [...prev, a],
    );
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const coords = CITY_COORDS[city] ?? { lat: 12.9716, lng: 77.5946 };
    try {
      await apiFetch<{ profile: UserProfile }>('/api/me/profile', {
        method: 'PUT',
        body: JSON.stringify({
          diet,
          allergens,
          budget: Number(budget),
          city,
          address,
          lat: coords.lat,
          lng: coords.lng,
        }),
      });
      await refreshMe();
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FFF8F1] flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white border border-[#F0E3D8] p-7 shadow-sm">
        <h1 className="font-serif-brand text-2xl text-[#1F1512]">Your Food Guardrails</h1>
        <p className="text-sm text-[#75665F] mt-1 mb-6">
          Twiggy Genie enforces these in code on every search, cart, and order.
        </p>

        {error && (
          <div className="mb-4 rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={(e) => void onSubmit(e)} className="space-y-5">
          <div>
            <span className="block text-xs font-semibold mb-2">Dietary Preference</span>
            <div className="grid grid-cols-2 gap-2.5">
              {DIETS.map((d) => (
                <button
                  key={d.value}
                  type="button"
                  onClick={() => setDiet(d.value)}
                  className={`rounded-xl border px-3.5 py-2.5 text-sm font-medium text-left flex items-center justify-between ${
                    diet === d.value
                      ? 'border-[#F4600C] bg-[#F4600C]/10 text-[#F4600C]'
                      : 'border-[#F0E3D8] bg-white'
                  }`}
                >
                  <span>{d.label}</span>
                  {diet === d.value && <Check className="h-4 w-4" />}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold mb-2">Allergies to Block</span>
            <div className="flex flex-wrap gap-2">
              {CANONICAL_ALLERGENS.map((a) => {
                const selected = allergens.includes(a);
                return (
                  <button
                    key={a}
                    type="button"
                    onClick={() => toggleAllergen(a)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors ${
                      selected
                        ? 'bg-[#1F1512] text-white border-[#1F1512]'
                        : 'bg-[#FFF8F1] text-[#1F1512] border-[#F0E3D8]'
                    }`}
                  >
                    {a.replace('_', ' ')}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[#75665F] mt-1.5">
              Allergen data comes from restaurants. For severe allergies, confirm directly with the restaurant.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="onb-city" className="block text-xs font-semibold mb-1.5">
                City
              </label>
              <select
                id="onb-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-xl border border-[#F0E3D8] bg-white px-3 py-2.5 text-sm"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="onb-budget" className="block text-xs font-semibold mb-1.5">
                Default Budget (₹)
              </label>
              <input
                id="onb-budget"
                type="number"
                min={50}
                max={50000}
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value))}
                className="w-full rounded-xl border border-[#F0E3D8] bg-white px-3 py-2.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="onb-address" className="block text-xs font-semibold mb-1.5">
              Delivery Address
            </label>
            <input
              id="onb-address"
              type="text"
              required
              minLength={3}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-xl border border-[#F0E3D8] bg-white px-3.5 py-2.5 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-full bg-[#F4600C] py-3 text-sm font-semibold text-white hover:bg-[#d95308] disabled:opacity-50"
          >
            {busy ? 'Saving...' : 'Save & Start Ordering'}
          </button>
        </form>
      </div>
    </div>
  );
}
