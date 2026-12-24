import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { AllergenSelector } from '../components/AllergenSelector';
import { BrandWordmark, Layout } from '../components/Layout';
import {
  apiFetch,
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
    <div className="min-h-screen grid md:grid-cols-2 bg-[#FFF8F1]">
      <div className="hidden md:block relative overflow-hidden bg-[#1B1411]">
        <img
          src="/images/biryani-hero.jpg"
          alt="Spiced Indian biryani"
          className="absolute inset-0 h-full w-full object-cover"
        />
      </div>

      <div className="flex items-start md:items-center justify-center p-5 sm:p-10 pt-6">
        <div className="w-full max-w-sm space-y-6 animate-page-enter">
          <div>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#F0E3D8] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#75665F] hover:text-[#1F1512] hover:border-[#F4600C] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to landing page</span>
            </Link>
          </div>

          <div className="text-center space-y-3">
            <Link to="/" className="inline-block">
              <BrandWordmark stacked />
            </Link>
            <h1 className="font-serif-brand text-2xl text-[#1F1512]">Welcome back</h1>
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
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
                className="w-full rounded-xl border border-[#F0E3D8] bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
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
                className="w-full rounded-xl border border-[#F0E3D8] bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
                placeholder="••••••••"
              />
            </div>

            <div className="space-y-2.5 pt-1">
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-full bg-[#F4600C] py-3 text-sm font-semibold text-white hover:bg-[#d95308] disabled:opacity-50 transition-colors"
              >
                {busy ? 'Logging in...' : 'Log in'}
              </button>
              <Link
                to="/signup"
                className="block w-full text-center rounded-full border border-[#F4600C] bg-white py-2.5 text-sm font-semibold text-[#F4600C] hover:bg-[#FFF8F1] transition-colors"
              >
                Create an account
              </Link>
            </div>
          </form>

          <p className="text-center text-xs text-[#75665F]">
            Nothing is ordered until you say yes.
          </p>
        </div>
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
    <div className="min-h-screen grid md:grid-cols-2 bg-[#FFF8F1]">
      <div className="hidden md:block relative overflow-hidden bg-[#1B1411]">
        <img
          src="/images/biryani-hero.jpg"
          alt="Spiced Indian biryani"
          className="absolute inset-0 h-full w-full object-cover"
        />
      </div>

      <div className="flex items-start md:items-center justify-center p-5 sm:p-10 pt-6">
        <div className="w-full max-w-sm space-y-6 animate-page-enter">
          <div>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#F0E3D8] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#75665F] hover:text-[#1F1512] hover:border-[#F4600C] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to landing page</span>
            </Link>
          </div>

          <div className="text-center space-y-3">
            <Link to="/" className="inline-block">
              <BrandWordmark stacked />
            </Link>
            <h1 className="font-serif-brand text-2xl text-[#1F1512]">Create your account</h1>
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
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
                className="w-full rounded-xl border border-[#F0E3D8] bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
                placeholder="Avijit Pakhira"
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
                className="w-full rounded-xl border border-[#F0E3D8] bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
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
                className="w-full rounded-xl border border-[#F0E3D8] bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
                placeholder="••••••••"
              />
            </div>

            <div className="space-y-2.5 pt-1">
              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-full bg-[#F4600C] py-3 text-sm font-semibold text-white hover:bg-[#d95308] disabled:opacity-50 transition-colors"
              >
                {busy ? 'Creating account...' : 'Create an account'}
              </button>
              <Link
                to="/login"
                className="block w-full text-center rounded-full border border-[#F4600C] bg-white py-2.5 text-sm font-semibold text-[#F4600C] hover:bg-[#FFF8F1] transition-colors"
              >
                Log in instead
              </Link>
            </div>
          </form>

          <p className="text-center text-xs text-[#75665F]">
            Nothing is ordered until you say yes.
          </p>
        </div>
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
    profile?.address ?? 'Central Bengaluru, India',
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
    <Layout minimal>
      <div className="max-w-xl mx-auto px-4 py-10 space-y-5">
        <div>
          <h1 className="font-serif-brand text-2xl text-[#1F1512]">
            What should Genie avoid?
          </h1>
          <p className="text-xs text-[#75665F] mt-1">
            Dishes with your allergens are never added. For a severe allergy, also check with the restaurant.
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-[#F0E3D8] p-6 shadow-sm space-y-5">
          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={(e) => void onSubmit(e)} className="space-y-5">
            <div>
              <span className="block text-xs font-semibold mb-2">Diet</span>
              <div className="flex flex-wrap gap-2">
                {DIETS.map((d) => (
                  <button
                    key={d.value}
                    type="button"
                    onClick={() => setDiet(d.value)}
                    className={`rounded-full px-4 py-1.5 text-xs font-medium border transition-colors ${
                      diet === d.value
                        ? 'bg-[#F4600C] text-white border-[#F4600C]'
                        : 'bg-white text-[#1F1512] border-[#F0E3D8] hover:border-[#F4600C]'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold mb-2">Allergies</span>
              <AllergenSelector allergens={allergens} onChange={setAllergens} />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="onb-budget" className="block text-xs font-semibold mb-1.5">
                  Default budget (₹)
                </label>
                <input
                  id="onb-budget"
                  type="number"
                  min={50}
                  max={50000}
                  value={budget}
                  onChange={(e) => setBudget(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#F0E3D8] bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
                />
              </div>
              <div>
                <label htmlFor="onb-city" className="block text-xs font-semibold mb-1.5">
                  City
                </label>
                <select
                  id="onb-city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-xl border border-[#F0E3D8] bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
                >
                  {CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="onb-address" className="block text-xs font-semibold mb-1.5">
                Delivery address
              </label>
              <input
                id="onb-address"
                type="text"
                required
                minLength={3}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full rounded-xl border border-[#F0E3D8] bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-full bg-[#F4600C] py-3 text-sm font-semibold text-white hover:bg-[#d95308] disabled:opacity-50 transition-colors"
            >
              {busy ? 'Saving...' : 'Save and start'}
            </button>
          </form>
        </div>
      </div>
    </Layout>
  );
}
