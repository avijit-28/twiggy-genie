import React, { useEffect, useState } from 'react';
import { Check, Copy, KeyRound, Plus, Trash2 } from 'lucide-react';
import { Layout } from '../components/Layout';
import {
  apiFetch,
  CANONICAL_ALLERGENS,
  CITIES,
  CITY_COORDS,
  DIETS,
  type UserProfile,
} from '../lib/api';
import { useAuth } from '../lib/auth';

export function ProfilePage() {
  const { profile, refreshMe } = useAuth();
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

  function toggleAllergen(a: string) {
    setAllergens((prev) =>
      prev.includes(a) ? prev.filter((item) => item !== a) : [...prev, a],
    );
  }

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
      <div className="max-w-xl mx-auto w-full p-4 lg:p-8 space-y-6">
        <h1 className="font-serif-brand text-2xl">Profile & Safety Guardrails</h1>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
            {error}
          </div>
        )}
        {saved && (
          <div className="rounded-xl bg-[#1E8E4A]/10 border border-[#1E8E4A]/30 p-3 text-xs text-[#1E8E4A] font-semibold">
            Profile saved! Your guardrails are updated.
          </div>
        )}

        <form
          onSubmit={(e) => void onSave(e)}
          className="rounded-2xl bg-white border border-[#F0E3D8] p-6 space-y-5"
        >
          <div>
            <span className="block text-xs font-semibold mb-2">Diet</span>
            <div className="grid grid-cols-2 gap-2">
              {DIETS.map((d) => (
                <button
                  key={d.value}
                  type="button"
                  onClick={() => setDiet(d.value)}
                  className={`rounded-xl border px-3 py-2 text-sm font-medium flex items-center justify-between ${
                    diet === d.value
                      ? 'border-[#F4600C] bg-[#F4600C]/10 text-[#F4600C]'
                      : 'border-[#F0E3D8]'
                  }`}
                >
                  <span>{d.label}</span>
                  {diet === d.value && <Check className="h-4 w-4" />}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold mb-2">Allergens</span>
            <div className="flex flex-wrap gap-2">
              {CANONICAL_ALLERGENS.map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => toggleAllergen(a)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold border ${
                    allergens.includes(a)
                      ? 'bg-[#1F1512] text-white border-[#1F1512]'
                      : 'bg-[#FFF8F1] border-[#F0E3D8]'
                  }`}
                >
                  {a.replace('_', ' ')}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="prof-city" className="block text-xs font-semibold mb-1.5">
                City
              </label>
              <select
                id="prof-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-xl border border-[#F0E3D8] px-3 py-2 text-sm"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="prof-budget" className="block text-xs font-semibold mb-1.5">
                Budget (₹)
              </label>
              <input
                id="prof-budget"
                type="number"
                min={50}
                max={50000}
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value))}
                className="w-full rounded-xl border border-[#F0E3D8] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="prof-address" className="block text-xs font-semibold mb-1.5">
              Address
            </label>
            <input
              id="prof-address"
              type="text"
              required
              minLength={3}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-xl border border-[#F0E3D8] px-3.5 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-full bg-[#F4600C] py-3 text-sm font-semibold text-white hover:bg-[#d95308] disabled:opacity-50"
          >
            {busy ? 'Saving...' : 'Save Changes'}
          </button>

          <p className="text-xs text-[#75665F] leading-relaxed pt-1">
            Allergen and dietary metadata comes from restaurant listings. If you have a severe
            allergy, please confirm directly with the restaurant before consuming.
          </p>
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
];

export function ConnectPage() {
  const [tokens, setTokens] = useState<TokenInfo[]>([]);
  const [label, setLabel] = useState('Cursor MCP');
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

  async function createToken(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await apiFetch<{ id: string; token: string }>('/api/me/tokens', {
        method: 'POST',
        body: JSON.stringify({ label }),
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

  return (
    <Layout>
      <div className="max-w-2xl mx-auto w-full p-4 lg:p-8 space-y-6">
        <div>
          <h1 className="font-serif-brand text-2xl">Connect External MCP Client</h1>
          <p className="text-sm text-[#75665F] mt-1">
            Use Streamable HTTP with Cursor, Claude Desktop, or MCP Inspector.
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-[#F0E3D8] p-5 space-y-3">
          <div className="text-xs font-semibold text-[#75665F]">MCP Endpoint</div>
          <div className="flex items-center justify-between rounded-xl bg-[#FFF8F1] px-3.5 py-2.5 text-xs font-mono">
            <span className="truncate">{mcpUrl}</span>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(mcpUrl);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="ml-2 inline-flex items-center gap-1 text-[#F4600C] font-sans font-semibold"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          <div className="pt-2">
            <div className="text-xs font-semibold text-[#75665F] mb-2">8 Exposed Tools</div>
            <div className="flex flex-wrap gap-1.5">
              {MCP_TOOLS.map((t) => (
                <span
                  key={t}
                  className="rounded-full bg-[#FFF8F1] border border-[#F0E3D8] px-2.5 py-1 text-xs font-mono"
                >
                  {t}
                </span>
              ))}
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
            {error}
          </div>
        )}

        {newToken && (
          <div className="rounded-2xl bg-[#1E8E4A]/10 border border-[#1E8E4A]/30 p-4 space-y-2">
            <div className="text-xs font-semibold text-[#1E8E4A]">
              New Bearer Token (shown once — copy now):
            </div>
            <div className="rounded-xl bg-white p-2.5 text-xs font-mono break-all select-all">
              {newToken}
            </div>
          </div>
        )}

        <form
          onSubmit={(e) => void createToken(e)}
          className="rounded-2xl bg-white border border-[#F0E3D8] p-5 flex gap-2"
        >
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            required
            className="flex-1 rounded-full border border-[#F0E3D8] px-4 py-2 text-sm"
            placeholder="Token label"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#F4600C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d95308]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create Token</span>
          </button>
        </form>

        <div className="rounded-2xl bg-white border border-[#F0E3D8] p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <KeyRound className="h-4 w-4 text-[#F4600C]" />
            <span>Your API Tokens</span>
          </div>
          {tokens.length === 0 ? (
            <p className="text-xs text-[#75665F]">No active tokens yet.</p>
          ) : (
            <ul className="space-y-2">
              {tokens.map((t) => (
                <li
                  key={t.id}
                  className="flex items-center justify-between rounded-xl border border-[#F0E3D8] px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <div className="font-semibold">{t.label}</div>
                    <div className="text-[#75665F]">
                      {t.revokedAt
                        ? 'Revoked'
                        : `Expires ${new Date(t.expiresAt).toLocaleDateString()}`}
                    </div>
                  </div>
                  {!t.revokedAt && (
                    <button
                      type="button"
                      onClick={() => void revoke(t.id)}
                      className="inline-flex items-center gap-1 text-red-600 font-semibold hover:underline"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Revoke</span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Layout>
  );
}
