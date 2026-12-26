import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Layout } from '../components/Layout';
import {
  apiFetch,
  CITIES,
  CITY_COORDS,
  DIETS,
  type UserProfile,
  type WalletView,
} from '../lib/api';
import { useAuth } from '../lib/auth';
import { detectAddressMismatch, detectCurrentLocation } from '../lib/geo';
import './appPages.css';

const BASE_ALLERGENS = ['dairy', 'egg', 'gluten', 'peanut', 'shellfish', 'soy', 'tree_nut'];

function formatAllergenLabel(a: string): string {
  return a
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function ProfilePage() {
  const { user, profile, refreshMe, refreshWallet, logout } = useAuth();
  const navigate = useNavigate();

  const [diet, setDiet] = useState<'veg' | 'jain' | 'eggetarian' | 'nonveg'>(
    profile?.diet ?? 'veg',
  );
  const [allergens, setAllergens] = useState<string[]>(profile?.allergens ?? []);
  const [customAllergen, setCustomAllergen] = useState('');
  const [budget, setBudget] = useState<number>(profile?.budget ?? 500);
  const [city, setCity] = useState<string>(profile?.city ?? 'Bengaluru');
  const [address, setAddress] = useState<string>(profile?.address ?? '');
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [wallet, setWallet] = useState<WalletView | null>(null);
  const [displayBalance, setDisplayBalance] = useState<number | null>(null);
  const [topupConfirm, setTopupConfirm] = useState<number | null>(null);
  const [topupBusy, setTopupBusy] = useState(false);
  const [signoutOpen, setSignoutOpen] = useState(false);

  const [toastMsg, setToastMsg] = useState('');
  const [toastOn, setToastOn] = useState(false);
  const toastTimerRef = useRef<number | null>(null);
  const balRafRef = useRef<number>(0);

  function showToast(text: string) {
    setToastMsg(text);
    setToastOn(true);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastOn(false), 2400);
  }

  function animateBalance(from: number, to: number) {
    if (balRafRef.current) window.cancelAnimationFrame(balRafRef.current);
    const start = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - start) / 600));
      setDisplayBalance(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
      if (k < 1) {
        balRafRef.current = window.requestAnimationFrame(step);
      }
    };
    balRafRef.current = window.requestAnimationFrame(step);
  }

  async function loadWallet(animateFrom?: number) {
    try {
      const data = await apiFetch<WalletView>('/api/wallet?limit=20');
      setWallet(data);
      if (typeof animateFrom === 'number' && animateFrom !== data.balance) {
        animateBalance(animateFrom, data.balance);
      } else {
        setDisplayBalance(data.balance);
      }
    } catch {
      // non-fatal on profile page
    }
  }

  useEffect(() => {
    void loadWallet();
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (balRafRef.current) window.cancelAnimationFrame(balRafRef.current);
    };
  }, []);

  useEffect(() => {
    if (profile) {
      setDiet(profile.diet);
      setAllergens(profile.allergens);
      setBudget(profile.budget);
      setCity(profile.city);
      setAddress(profile.address);
    }
  }, [profile]);

  const isDirty = useMemo(() => {
    if (!profile) return false;
    const normA = [...allergens].sort().join(',');
    const normB = [...profile.allergens].sort().join(',');
    return (
      diet !== profile.diet ||
      normA !== normB ||
      budget !== profile.budget ||
      city !== profile.city ||
      address !== profile.address
    );
  }, [profile, diet, allergens, budget, city, address]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) e.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  const mismatchWarning = detectAddressMismatch(address, city);

  async function onUseCurrentLocation() {
    setLocating(true);
    setError(null);
    showToast('Finding you…');
    try {
      const detected = await detectCurrentLocation();
      setCity(detected.city);
      setAddress(detected.address);
      setGpsCoords({ lat: detected.lat, lng: detected.lng });
      showToast('Location added. Add your flat and street too.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not detect current location';
      setError(msg);
      showToast(msg);
    } finally {
      setLocating(false);
    }
  }

  function addCustomAllergen() {
    const trimmed = customAllergen.trim().toLowerCase();
    if (!trimmed) return;
    if (!allergens.includes(trimmed)) {
      setAllergens((prev) => [...prev, trimmed]);
    }
    setCustomAllergen('');
  }

  function toggleAllergen(item: string) {
    setAllergens((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item],
    );
  }

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    if (!address.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const coords = gpsCoords ?? CITY_COORDS[city] ?? { lat: 12.9716, lng: 77.5946 };
      await apiFetch<{ profile: UserProfile }>('/api/me/profile', {
        method: 'PUT',
        body: JSON.stringify({
          diet,
          allergens,
          budget,
          city,
          address,
          lat: coords.lat,
          lng: coords.lng,
        }),
      });
      await refreshMe();
      showToast('Preferences saved');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save profile';
      setError(msg);
      showToast(msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleTopup(amount: number) {
    setTopupBusy(true);
    setError(null);
    const prevBal = displayBalance ?? 0;
    try {
      await apiFetch('/api/wallet/topup', {
        method: 'POST',
        body: JSON.stringify({ amount, note: `Quick top-up ₹${amount}` }),
      });
      await Promise.all([loadWallet(prevBal), refreshWallet()]);
      showToast(`₹${amount} added`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Top-up failed';
      setError(msg);
      showToast(msg);
    } finally {
      setTopupBusy(false);
      setTopupConfirm(null);
    }
  }

  const allAllergenOptions = useMemo(() => {
    const extra = allergens.filter((a) => !BASE_ALLERGENS.includes(a));
    return [...BASE_ALLERGENS, ...extra];
  }, [allergens]);

  const dietLabel = DIETS.find((d) => d.value === (profile?.diet ?? diet))?.label ?? diet;
  const initials = (user?.name ?? 'TG')
    .split(/\s+/)
    .map((p) => p[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <Layout>
      <div className="app-page">
        <div className="wrap profile">
          <h1 className="sr">Profile and wallet</h1>

          <aside className="side">
            <div className="panel id-card">
              <div className="cover">
                <button
                  type="button"
                  className="btn light small"
                  onClick={() => setSignoutOpen(true)}
                >
                  Sign out
                </button>
                <span className="avatar">{initials}</span>
                <p>
                  <b>{user?.name ?? 'User'}</b>
                  <span>{user?.email ?? ''}</span>
                </p>
              </div>
              <dl className="stats">
                <div>
                  <dt>Active diet</dt>
                  <dd>{dietLabel}</dd>
                </div>
                <div>
                  <dt>City and budget</dt>
                  <dd>
                    {profile?.city ?? city} · ₹{profile?.budget ?? budget}
                  </dd>
                </div>
              </dl>
              <p className="note">
                Your diet, allergies and budget are checked on every order, including Genie&apos;s.
              </p>
            </div>

            <Link className="panel jump" to="/">
              <img src="/landing/assets/food/paneer.webp" alt="" />
              <span>
                <b>Browse dishes</b>
                <small>Explore {profile?.city ?? city}</small>
              </span>
              <em>→</em>
            </Link>

            <Link className="panel jump" to="/orders">
              <img src="/landing/assets/food/dosa.webp" alt="" />
              <span>
                <b>My orders</b>
                <small>Track and reorder</small>
              </span>
              <em>→</em>
            </Link>
          </aside>

          <div className="column">
            <form
              className={`panel prefs${isDirty ? ' dirty' : ''}`}
              id="prefs"
              onSubmit={(e) => void onSave(e)}
            >
              <h2>Food preferences</h2>

              {error && (
                <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                  {error}
                </div>
              )}

              <fieldset>
                <legend>Diet</legend>
                <div className="pills">
                  {DIETS.map((d) => (
                    <button
                      key={d.value}
                      type="button"
                      className="chip"
                      aria-pressed={diet === d.value}
                      onClick={() => setDiet(d.value)}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset>
                <legend>Allergies</legend>
                <div className="pills">
                  {allAllergenOptions.map((a) => (
                    <button
                      key={a}
                      type="button"
                      className="chip"
                      aria-pressed={allergens.includes(a)}
                      onClick={() => toggleAllergen(a)}
                    >
                      {formatAllergenLabel(a)}
                    </button>
                  ))}
                </div>
                <div className="inline">
                  <input
                    value={customAllergen}
                    onChange={(e) => setCustomAllergen(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addCustomAllergen();
                      }
                    }}
                    maxLength={40}
                    placeholder="Other allergen (e.g. kaju)"
                    aria-label="Other allergen"
                  />
                  <button
                    type="button"
                    className="btn light small"
                    onClick={addCustomAllergen}
                  >
                    + Add
                  </button>
                </div>
              </fieldset>

              <div className="two">
                <label className="field">
                  Default budget (₹)
                  <input
                    id="prof-budget"
                    type="number"
                    min={50}
                    max={50000}
                    step={10}
                    required
                    value={budget}
                    onChange={(e) => setBudget(Number(e.target.value))}
                  />
                  <input
                    type="range"
                    min={100}
                    max={3000}
                    step={50}
                    aria-label="Budget slider"
                    value={Math.min(3000, Math.max(100, budget))}
                    onChange={(e) => setBudget(Number(e.target.value))}
                  />
                </label>

                <label className="field">
                  City
                  <select
                    id="prof-city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                  >
                    {CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="field">
                Delivery address
                <textarea
                  id="prof-address"
                  rows={2}
                  maxLength={200}
                  required
                  value={address}
                  onChange={(e) => {
                    setAddress(e.target.value);
                    setGpsCoords(null);
                  }}
                />
              </label>
              {mismatchWarning && (
                <p className="text-xs font-semibold text-amber-700 -mt-3">{mismatchWarning}</p>
              )}

              <button
                type="button"
                className="clear"
                disabled={locating}
                onClick={() => void onUseCurrentLocation()}
              >
                {locating ? 'Locating…' : 'Use current location'}
              </button>

              <div className="savebar">
                <span aria-live="polite">
                  {isDirty ? 'You have unsaved changes' : 'All changes saved'}
                </span>
                <button
                  type="submit"
                  className="btn"
                  disabled={!isDirty || busy}
                >
                  {busy ? 'Saving…' : 'Save preferences'}
                </button>
              </div>
            </form>

            <section className="panel wallet" aria-labelledby="wh">
              <div className="wallet-top">
                <div>
                  <h2 id="wh">Twiggy Wallet</h2>
                  <p>Optional instant pay and automatic refunds</p>
                </div>
                <p className="bal">
                  Balance
                  <b id="balance">
                    {displayBalance === null ? '…' : `₹${displayBalance}`}
                  </b>
                </p>
              </div>

              <div className="pills">
                {[200, 500, 1000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    className="chip"
                    disabled={topupBusy}
                    onClick={() => setTopupConfirm(amt)}
                  >
                    + Add ₹{amt}
                  </button>
                ))}
              </div>

              <h3>Recent activity</h3>
              <ul id="activity">
                {wallet && wallet.transactions.length > 0 ? (
                  wallet.transactions.map((tx) => (
                    <li key={tx.id}>
                      <span>
                        <b>{tx.note || tx.type}</b>
                        <small>
                          {tx.type === 'DEBIT' ? 'Debit' : 'Credit'} ·{' '}
                          {new Date(tx.created_at).toLocaleDateString('en-CA')}
                        </small>
                      </span>
                      <em className={tx.type === 'DEBIT' ? '' : 'plus'}>
                        {tx.type === 'DEBIT' ? '−' : '+'}₹{tx.amount}
                      </em>
                    </li>
                  ))
                ) : (
                  <li className="text-xs text-[#75665F]">No wallet transactions yet.</li>
                )}
              </ul>
            </section>

            <section className="cta">
              <div>
                <h2>Want Genie to order within your limits?</h2>
                <p>
                  Genie checks your {dietLabel.toLowerCase()} diet, allergies and ₹{budget} budget
                  before every order.
                </p>
              </div>
              <Link className="btn" to="/genie">
                Open Genie →
              </Link>
            </section>
          </div>
        </div>

        {topupConfirm !== null && (
          <div className="modal-backdrop" onClick={() => setTopupConfirm(null)}>
            <dialog
              className="modal"
              open
              aria-labelledby="topup-title"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-head">
                <h2 id="topup-title">Add ₹{topupConfirm}?</h2>
                <button
                  type="button"
                  className="x"
                  aria-label="Close"
                  onClick={() => setTopupConfirm(null)}
                >
                  ×
                </button>
              </div>
              <p>Add ₹{topupConfirm} to your Twiggy Wallet for instant pay and refunds.</p>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn light"
                  onClick={() => setTopupConfirm(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={topupBusy}
                  onClick={() => void handleTopup(topupConfirm)}
                >
                  {topupBusy ? 'Adding…' : `Add ₹${topupConfirm}`}
                </button>
              </div>
            </dialog>
          </div>
        )}

        {signoutOpen && (
          <div className="modal-backdrop" onClick={() => setSignoutOpen(false)}>
            <dialog
              className="modal"
              open
              aria-labelledby="signout-title"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-head">
                <h2 id="signout-title">Sign out?</h2>
                <button
                  type="button"
                  className="x"
                  aria-label="Close"
                  onClick={() => setSignoutOpen(false)}
                >
                  ×
                </button>
              </div>
              <p>You will need to log in again.</p>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn light"
                  onClick={() => setSignoutOpen(false)}
                >
                  Stay
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setSignoutOpen(false);
                    void logout().then(() => navigate('/login'));
                  }}
                >
                  Sign out
                </button>
              </div>
            </dialog>
          </div>
        )}

        <p className={`toast${toastOn ? ' on' : ''}`} role="status">
          {toastMsg}
        </p>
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

const MCP_TOOL_DETAILS: Array<{
  name: string;
  desc: string;
  kind: 'read' | 'cart' | 'money';
}> = [
  { name: 'search_restaurants', desc: 'Find places by name, cuisine or budget', kind: 'read' },
  { name: 'get_menu', desc: 'List the dishes of one restaurant', kind: 'read' },
  { name: 'add_to_cart', desc: 'Put a dish in your cart', kind: 'cart' },
  { name: 'view_cart', desc: 'Show what is in the cart', kind: 'read' },
  { name: 'preview_order', desc: 'Total, address and arrival time', kind: 'read' },
  { name: 'place_order', desc: 'Place the order after you approve', kind: 'money' },
  { name: 'track_order', desc: 'Where your order is now', kind: 'read' },
  { name: 'cancel_order', desc: 'Cancel an order', kind: 'money' },
  { name: 'create_group_order', desc: 'Start a shared cart', kind: 'cart' },
  { name: 'wallet', desc: 'Wallet balance and activity', kind: 'money' },
];

const KIND_LABELS: Record<'read' | 'cart' | 'money', string> = {
  read: 'Read only',
  cart: 'Changes the cart',
  money: 'Orders or money',
};

export function ConnectPage() {
  const [tokens, setTokens] = useState<TokenInfo[]>([]);
  const [newToken, setNewToken] = useState<{ id: string; token: string } | null>(null);
  const [client, setClient] = useState<'Claude Code' | 'Cursor' | 'Other client'>('Claude Code');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<TokenInfo | null>(null);
  const [serverOnline, setServerOnline] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState('');
  const [toastOn, setToastOn] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  const mcpUrl = `${window.location.origin}/mcp`;

  function showToast(text: string) {
    setToastMsg(text);
    setToastOn(true);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastOn(false), 2400);
  }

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
    fetch('/healthz')
      .then((r) => setServerOnline(r.ok))
      .catch(() => setServerOnline(false));
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  async function createToken() {
    setError(null);
    try {
      const res = await apiFetch<{ id: string; token: string }>('/api/me/tokens', {
        method: 'POST',
        body: JSON.stringify({ label: 'Assistant MCP' }),
      });
      setNewToken({ id: res.id, token: res.token });
      const expires = new Date(Date.now() + 30 * 86400_000).toISOString();
      setTokens((prev) => [
        { id: res.id, label: 'Assistant MCP', expiresAt: expires, revokedAt: null },
        ...prev,
      ]);
      showToast('Token created. Copy it now.');
      void loadTokens();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create token');
    }
  }

  async function confirmRevoke(id: string) {
    const prevTokens = tokens;
    const prevNewToken = newToken;
    setRevokeTarget(null);
    setTokens((prev) => prev.filter((t) => t.id !== id));
    if (newToken?.id === id) {
      setNewToken(null);
    }
    showToast('Token revoked');
    try {
      await apiFetch(`/api/me/tokens/${id}`, { method: 'DELETE' });
    } catch (err) {
      setTokens(prevTokens);
      setNewToken(prevNewToken);
      setError(err instanceof Error ? err.message : 'Failed to revoke token');
    }
  }

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      showToast('Copy is blocked by your browser.');
    }
  }

  const activeTokens = tokens.filter((t) => !t.revokedAt);
  const tokenPlaceholder = newToken?.token ?? 'YOUR_TOKEN';

  const snippet =
    client === 'Claude Code'
      ? `claude mcp add --transport http twiggy ${mcpUrl} \\\n  --header "Authorization: Bearer ${tokenPlaceholder}"`
      : client === 'Cursor'
        ? JSON.stringify(
            {
              mcpServers: {
                twiggy: {
                  url: mcpUrl,
                  headers: { Authorization: `Bearer ${tokenPlaceholder}` },
                },
              },
            },
            null,
            2,
          )
        : `URL:        ${mcpUrl}\nTransport:  Streamable HTTP\nHeader:     Authorization: Bearer ${tokenPlaceholder}`;

  return (
    <Layout>
      <div className="app-page">
        <section className="band">
          <div className="wrap band-row">
            <div>
              <h1>Connect your assistant</h1>
              <p>
                Order from Claude, Cursor or any MCP client. You approve before anything is
                placed.
              </p>
              <p className={`status${serverOnline ? '' : ' off'}`}>
                <i />
                <span>{serverOnline ? 'MCP server online' : 'MCP server offline'}</span>
                <small>Streamable HTTP, bearer token</small>
              </p>
            </div>
            <img className="band-genie" src="/landing/assets/genie/paneer.webp" alt="" />
          </div>
        </section>

        <div className="wrap connect lift">
          <div className="column">
            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                {error}
              </div>
            )}

            <section className="panel step-card">
              <h2>
                <i>1</i>Copy the endpoint
              </h2>
              <div className="copy">
                <code id="endpoint">{mcpUrl}</code>
                <button
                  type="button"
                  className="btn light small"
                  onClick={() => void copyText('endpoint', mcpUrl)}
                >
                  {copiedKey === 'endpoint' ? 'Copied ✓' : 'Copy'}
                </button>
              </div>
            </section>

            <section className="panel step-card">
              <h2>
                <i>2</i>Create your token
              </h2>
              <p className="note">
                A token lets an assistant act as you. Do not share it. The full value is shown only
                once.
              </p>

              {newToken && (
                <div className="copy fresh flash">
                  <code id="token">{newToken.token}</code>
                  <button
                    type="button"
                    className="btn small"
                    onClick={() => void copyText('token', newToken.token)}
                  >
                    {copiedKey === 'token' ? 'Copied ✓' : 'Copy'}
                  </button>
                </div>
              )}

              <ul className="tokens">
                {activeTokens.length === 0 ? (
                  <li className="none">No active tokens yet. Create one below.</li>
                ) : (
                  activeTokens.map((t) => (
                    <li key={t.id}>
                      <span>
                        <code>tw_••••••••••••</code>
                        <small>
                          {t.label}, expires{' '}
                          {new Date(t.expiresAt).toLocaleDateString('en-GB', {
                            day: 'numeric',
                            month: 'short',
                          })}
                        </small>
                      </span>
                      <button
                        type="button"
                        className="clear"
                        onClick={() => setRevokeTarget(t)}
                      >
                        Revoke
                      </button>
                    </li>
                  ))
                )}
              </ul>

              <button type="button" className="btn wide" onClick={() => void createToken()}>
                Create new token
              </button>
            </section>

            <section className="panel step-card">
              <h2>
                <i>3</i>Add it to your app
              </h2>
              <div className="pills" role="group" aria-label="Client">
                {(['Claude Code', 'Cursor', 'Other client'] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    className="chip"
                    aria-pressed={client === c}
                    onClick={() => setClient(c)}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <div className="code">
                <pre tabIndex={0}>{snippet}</pre>
                <button
                  type="button"
                  className="btn light small"
                  onClick={() => void copyText('snippet', snippet)}
                >
                  {copiedKey === 'snippet' ? 'Copied ✓' : 'Copy'}
                </button>
              </div>
            </section>
          </div>

          <aside className="panel tool-list">
            <h2>{MCP_TOOL_DETAILS.length} tools</h2>
            <p className="note">Select a tool to see what it does.</p>
            <ul>
              {MCP_TOOL_DETAILS.map((tool) => (
                <li key={tool.name}>
                  <details>
                    <summary>
                      <code>{tool.name}</code>
                    </summary>
                    <p>{tool.desc}</p>
                    <span className={`badge ${tool.kind}`}>{KIND_LABELS[tool.kind]}</span>
                  </details>
                </li>
              ))}
            </ul>
          </aside>
        </div>

        {revokeTarget && (
          <div className="modal-backdrop" onClick={() => setRevokeTarget(null)}>
            <dialog
              className="modal"
              open
              aria-labelledby="revoke-title"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-head">
                <h2 id="revoke-title">Revoke this token?</h2>
                <button
                  type="button"
                  className="x"
                  aria-label="Close"
                  onClick={() => setRevokeTarget(null)}
                >
                  ×
                </button>
              </div>
              <p>Assistants using it stop working at once.</p>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn light"
                  onClick={() => setRevokeTarget(null)}
                >
                  Keep
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => void confirmRevoke(revokeTarget.id)}
                >
                  Revoke
                </button>
              </div>
            </dialog>
          </div>
        )}

        <p className={`toast${toastOn ? ' on' : ''}`} role="status">
          {toastMsg}
        </p>
      </div>
    </Layout>
  );
}
