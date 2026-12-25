import React, { useEffect, useState } from 'react';
import { Check, Copy, LogOut, ShieldCheck } from 'lucide-react';
import { AllergenSelector } from '../components/AllergenSelector';
import { Layout } from '../components/Layout';
import {
  apiFetch,
  CITIES,
  CITY_COORDS,
  DIETS,
  type UserProfile,
} from '../lib/api';
import { useAuth } from '../lib/auth';

export function ProfilePage() {
  const { user, profile, refreshMe, logout } = useAuth();
  const [diet, setDiet] = useState<'veg' | 'jain' | 'eggetarian' | 'nonveg'>(
    profile?.diet ?? 'veg',
  );
  const [allergens, setAllergens] = useState<string[]>(profile?.allergens ?? []);
  const [budget, setBudget] = useState<number>(profile?.budget ?? 500);
  const [city, setCity] = useState<string>(profile?.city ?? 'Bengaluru');
  const [address, setAddress] = useState<string>(profile?.address ?? '');
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (profile) {
      setDiet(profile.diet);
      setAllergens(profile.allergens);
      setBudget(profile.budget);
      setCity(profile.city);
      setAddress(profile.address);
    }
  }, [profile]);

  const initials = (user?.name ?? 'TG')
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? '')
    .join('');

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setSaved(false);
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
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Layout>
      <div className="max-w-xl mx-auto w-full px-4 py-5 sm:py-8 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-full bg-[#3B629D] text-white font-semibold flex items-center justify-center text-sm shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <h1 className="font-serif-brand text-lg sm:text-xl text-[#1F1512] truncate">{user?.name}</h1>
              <p className="text-xs text-[#75665F] truncate">{user?.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#F0E3D8] bg-white px-3 py-1.5 text-xs font-semibold text-[#75665F] hover:text-[#1F1512] shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
            {error}
          </div>
        )}
        {saved && (
          <div className="rounded-xl bg-[#1E8E4A]/10 border border-[#1E8E4A]/30 p-3 text-xs text-[#1E8E4A] font-semibold">
            Preferences saved! Your guardrails are updated.
          </div>
        )}

        <form
          onSubmit={(e) => void onSave(e)}
          className="rounded-2xl bg-white border border-[#F0E3D8] p-6 shadow-sm space-y-5"
        >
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
              <label htmlFor="prof-budget" className="block text-xs font-semibold mb-1.5">
                Default budget (₹)
              </label>
              <input
                id="prof-budget"
                type="number"
                min={50}
                max={50000}
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value))}
                className="w-full rounded-xl border border-[#F0E3D8] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
              />
            </div>
            <div>
              <label htmlFor="prof-city" className="block text-xs font-semibold mb-1.5">
                City
              </label>
              <select
                id="prof-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-xl border border-[#F0E3D8] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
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
            <label htmlFor="prof-address" className="block text-xs font-semibold mb-1.5">
              Delivery address
            </label>
            <input
              id="prof-address"
              type="text"
              required
              minLength={3}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-xl border border-[#F0E3D8] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-full bg-[#F4600C] py-3 text-sm font-semibold text-white hover:bg-[#d95308] disabled:opacity-50 transition-colors"
          >
            {busy ? 'Saving...' : 'Save preferences'}
          </button>
        </form>
      </div>
    </Layout>
  );
}

interface TokenInfo {
  id: string;
  label: string;
  expiresAt: string;
  revokedAt: string | null;
}

const MCP_TOOLS = [
  'search_restaurants',
  'get_menu',
  'add_to_cart',
  'view_cart',
  'preview_order',
  'place_order',
  'track_order',
  'cancel_order',
  'create_group_order',
];

export function ConnectPage() {
  const [tokens, setTokens] = useState<TokenInfo[]>([]);
  const [newToken, setNewToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mcpUrl = `${window.location.origin}/mcp`;

  async function loadTokens() {
    try {
      const res = await apiFetch<{ tokens: TokenInfo[] }>('/api/me/tokens');
      setTokens(res.tokens);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tokens');
    }
  }

  useEffect(() => {
    void loadTokens();
  }, []);

  async function createToken() {
    setError(null);
    try {
      const res = await apiFetch<{ id: string; token: string }>('/api/me/tokens', {
        method: 'POST',
        body: JSON.stringify({ label: 'Assistant MCP' }),
      });
      setNewToken(res.token);
      await loadTokens();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create token');
    }
  }

  async function revoke(id: string) {
    try {
      await apiFetch(`/api/me/tokens/${id}`, { method: 'DELETE' });
      await loadTokens();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke token');
    }
  }

  const activeTokens = tokens.filter((t) => !t.revokedAt);

  return (
    <Layout>
      <div className="max-w-5xl mx-auto w-full px-4 lg:px-8 py-8 grid lg:grid-cols-[1fr_300px] gap-6 items-start">
        <div className="space-y-5">
          <h1 className="font-serif-brand text-2xl text-[#1F1512]">Connect your assistant</h1>

          <div className="rounded-2xl bg-[#FFFDF9] border border-[#F0E3D8] p-4 flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-[#1E8E4A]/10 text-[#1E8E4A] flex items-center justify-center shrink-0 relative">
              <ShieldCheck className="h-5 w-5" />
              <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-[#1E8E4A] animate-pulse" />
            </div>
            <div>
              <div className="text-sm font-semibold text-[#1F1512]">MCP server online</div>
              <div className="text-xs text-[#75665F]">Streamable HTTP, bearer token</div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-[#1F1512]">Endpoint</div>
            <div className="flex items-center justify-between rounded-2xl bg-white border border-[#F0E3D8] px-4 py-3 text-xs font-mono">
              <span className="truncate">{mcpUrl}</span>
              <button
                type="button"
                aria-label="Copy endpoint"
                onClick={() => {
                  void navigator.clipboard.writeText(mcpUrl);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="ml-3 text-[#F4600C] hover:opacity-80 shrink-0"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
              {error}
            </div>
          )}

          {newToken && (
            <div className="rounded-2xl bg-[#1E8E4A]/10 border border-[#1E8E4A]/30 p-4 space-y-1.5">
              <div className="text-xs font-semibold text-[#1E8E4A]">
                New Bearer Token (shown once — copy now):
              </div>
              <div className="rounded-xl bg-white p-2.5 text-xs font-mono break-all select-all">
                {newToken}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="text-xs font-semibold text-[#1F1512]">Your token</div>
            {activeTokens.length === 0 ? (
              <div className="rounded-2xl bg-white border border-[#F0E3D8] px-4 py-3 text-xs text-[#75665F]">
                No active tokens yet. Create one below.
              </div>
            ) : (
              <div className="space-y-2">
                {activeTokens.slice(0, 5).map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white border border-[#F0E3D8] px-4 py-3 text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold">tw_••••••••••••</span>
                      <span className="text-[#75665F] ml-2">
                        {t.label}, expires {new Date(t.expiresAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void revoke(t.id)}
                      className="rounded-full border border-[#F4600C] px-3.5 py-1 text-xs font-semibold text-[#F4600C] hover:bg-[#FFF8F1]"
                    >
                      Revoke
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => void createToken()}
            className="w-full rounded-full bg-[#F4600C] py-3 text-sm font-semibold text-white hover:bg-[#d95308] transition-colors"
          >
            Create new token
          </button>
        </div>

        <div className="rounded-2xl bg-white border border-[#F0E3D8] p-5 shadow-sm space-y-3">
          <h2 className="font-serif-brand text-xl text-[#1F1512]">8 tools</h2>
          <ul className="space-y-2.5 text-xs font-mono text-[#1F1512]">
            {MCP_TOOLS.map((t) => (
              <li key={t} className="flex items-center gap-2">
                <span className="text-[#F4600C] font-bold">&lt;/&gt;</span>
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Layout>
  );
}
