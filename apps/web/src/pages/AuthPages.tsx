import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Loader2, MapPin } from 'lucide-react';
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
import { detectAddressMismatch, detectCurrentLocation } from '../lib/geo';
import './auth.css';

type GeniePose = 'idle' | 'cover' | 'peek' | 'happy';

function AuthExperience({ mode }: { mode: 'login' | 'signup' }) {
  const { refreshMe } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [pose, setPose] = useState<GeniePose>('idle');
  const [speech, setSpeech] = useState(
    mode === 'login' ? 'Good to see you again.' : 'Hello! I am Genie.',
  );
  const [savedWish] = useState<string | null>(() => {
    try {
      const w = sessionStorage.getItem('wish');
      return w && w.trim() ? w : null;
    } catch {
      return null;
    }
  });
  const [error, setError] = useState('');
  const [invalidField, setInvalidField] = useState<'name' | 'email' | 'password' | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const formRef = useRef<HTMLFormElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const puffRef = useRef<HTMLDivElement | null>(null);
  const sayRef = useRef<HTMLParagraphElement | null>(null);
  const spiceRef = useRef<HTMLCanvasElement | null>(null);
  const nameRef = useRef<HTMLInputElement | null>(null);
  const emailRef = useRef<HTMLInputElement | null>(null);
  const passRef = useRef<HTMLInputElement | null>(null);
  const poseRef = useRef<GeniePose>('idle');
  const redirectTimerRef = useRef<number | null>(null);

  function restartAnim(el: HTMLElement | null, cls: string) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  function updatePose(next: GeniePose) {
    if (next === poseRef.current) return;
    poseRef.current = next;
    setPose(next);
    restartAnim(puffRef.current, 'go-puff');
  }

  function say(text: string) {
    setSpeech((prev) => {
      if (prev !== text) {
        restartAnim(sayRef.current, 'pop');
      }
      return text;
    });
  }

  function fail(message: string, field?: 'name' | 'email' | 'password') {
    setError(message);
    restartAnim(boxRef.current, 'shake');
    updatePose('idle');
    say('Hmm, that did not work.');
    if (field) {
      setInvalidField(field);
      const target =
        field === 'name'
          ? nameRef.current
          : field === 'email'
            ? emailRef.current
            : passRef.current;
      target?.focus();
    }
  }

  function handleFormFocusIn(e: React.FocusEvent<HTMLFormElement>) {
    const target = e.target;
    if (target.id === 'password' || target.id === 'show') {
      const hidden = !showPassword;
      updatePose(hidden ? 'cover' : 'peek');
      say(hidden ? 'I am not looking.' : 'Just a little peek…');
    } else if (target.id === 'email') {
      updatePose('idle');
      say('Where can I find you?');
    } else if (target.id === 'name') {
      updatePose('idle');
      say('What should I call you?');
    }
  }

  function handleFormFocusOut(e: React.FocusEvent<HTMLFormElement>) {
    if (!formRef.current?.contains(e.relatedTarget as Node | null)) {
      updatePose('idle');
    }
  }

  function handleTogglePassword() {
    const nextShow = !showPassword;
    setShowPassword(nextShow);
    const hidden = !nextShow;
    updatePose(hidden ? 'cover' : 'peek');
    say(hidden ? 'I am not looking.' : 'Just a little peek…');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || done) return;

    if (mode === 'signup' && !name.trim()) {
      fail('Enter your name.', 'name');
      return;
    }
    const emailEl = emailRef.current;
    if (!email.trim() || (emailEl && !emailEl.validity.valid)) {
      fail('Enter a valid email address.', 'email');
      return;
    }
    if (!password) {
      fail('Enter your password.', 'password');
      return;
    }
    if (mode === 'signup' && password.length < 10) {
      fail('Use at least 10 characters for the password.', 'password');
      return;
    }

    const body: { email: string; password: string; name?: string } = {
      email: email.trim(),
      password,
    };
    if (mode === 'signup') {
      body.name = name.trim();
    }

    setBusy(true);
    setError('');
    try {
      const res = await fetch(mode === 'login' ? '/api/auth/login' : '/api/auth/signup', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (res.status === 429) {
        fail('Too many tries. Wait a few minutes and try again.');
        return;
      }
      if (!res.ok) {
        fail(
          mode === 'login'
            ? res.status < 500
              ? 'Email or password is wrong.'
              : 'Something went wrong on our side. Try again.'
            : res.status < 500
              ? 'Could not create the account. Check the details, or log in if you already have one.'
              : 'Something went wrong on our side. Try again.',
        );
        return;
      }

      setDone(true);
      updatePose('happy');
      say(mode === 'login' ? 'Welcome back!' : 'Your wish is my command!');
      await refreshMe();
      redirectTimerRef.current = window.setTimeout(() => {
        navigate(mode === 'signup' ? '/onboarding' : '/');
      }, 1100);
    } catch {
      fail('Could not reach the server. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  // Spice sparks behind Genie
  useEffect(() => {
    const canvas = spiceRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = 0;
    let h = 0;
    let rafId = 0;
    const dots = Array.from({ length: 40 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: Math.random() * 2 + 0.6,
      v: Math.random() * 0.0009 + 0.0003,
      p: Math.random() * 6,
    }));
    const size = () => {
      w = canvas.width = canvas.offsetWidth;
      h = canvas.height = canvas.offsetHeight;
    };
    window.addEventListener('resize', size);
    size();
    const draw = (t = 0) => {
      ctx.clearRect(0, 0, w, h);
      for (const d of dots) {
        d.y -= d.v;
        if (d.y < 0) d.y = 1;
        ctx.globalAlpha = 0.25 + 0.5 * Math.abs(Math.sin(t / 700 + d.p));
        ctx.fillStyle = d.p > 3 ? '#ffb347' : '#ff7a2f';
        ctx.beginPath();
        ctx.arc(d.x * w, d.y * h, d.r, 0, 7);
        ctx.fill();
      }
      rafId = window.requestAnimationFrame(draw);
    };
    rafId = window.requestAnimationFrame(draw);

    return () => {
      window.removeEventListener('resize', size);
      if (rafId) window.cancelAnimationFrame(rafId);
      if (redirectTimerRef.current !== null) window.clearTimeout(redirectTimerRef.current);
    };
  }, []);

  const idleImg =
    mode === 'login' ? '/landing/assets/genie/biryani.webp' : '/landing/assets/genie/dosa.webp';
  const happyImg =
    mode === 'login' ? '/landing/assets/genie/paneer.webp' : '/landing/assets/genie/biryani.webp';

  const passLen = password.length;
  const meterPct = Math.min(passLen / 10, 1) * 100;
  const meterColor = passLen >= 10 ? 'var(--ok)' : 'var(--or)';
  const passHint =
    passLen >= 10
      ? 'Long enough.'
      : passLen > 0
        ? `${10 - passLen} more to go.`
        : 'At least 10 characters.';

  return (
    <div className="auth-page" data-mode={mode}>
      <aside className="side">
        <canvas ref={spiceRef} id="spice" aria-hidden="true" />
        <Link className="logo" to="/">
          Twiggy <span>Genie</span>
        </Link>
        <p ref={sayRef} className="say" id="say" aria-live="polite">
          {speech}
        </p>
        <div className="stage" id="stage">
          <div className="glow" />
          <div className="genie">
            <img
              className={`pose${pose === 'idle' ? ' on' : ''}`}
              data-pose="idle"
              src={idleImg}
              alt="Genie rising from a brass lamp"
            />
            <img
              className={`pose${pose === 'cover' ? ' on' : ''}`}
              data-pose="cover"
              src="/landing/assets/genie/cover.webp"
              alt=""
            />
            <img
              className={`pose${pose === 'peek' ? ' on' : ''}`}
              data-pose="peek"
              src="/landing/assets/genie/peek.webp"
              alt=""
            />
            <img
              className={`pose${pose === 'happy' ? ' on' : ''}`}
              data-pose="happy"
              src={happyImg}
              alt=""
            />
            <div ref={puffRef} className="puff" id="puff" />
          </div>
        </div>
      </aside>

      <main className="panel">
        <div ref={boxRef} className="box" id="box">
          <h1>{mode === 'login' ? 'Welcome back' : 'Make your first wish'}</h1>
          <p className="sub">
            {mode === 'login'
              ? 'Log in and Genie picks up where you left off.'
              : 'Create an account. Next you will tell Genie your diet and allergies.'}
          </p>
          <p className="saved" id="saved" hidden={!savedWish}>
            {savedWish ? `Your wish is saved: “${savedWish}”` : ''}
          </p>

          <form
            ref={formRef}
            id="form"
            method="post"
            action={mode === 'login' ? '/api/auth/login' : '/api/auth/signup'}
            noValidate
            onFocus={handleFormFocusIn}
            onBlur={handleFormFocusOut}
            onSubmit={(e) => void handleSubmit(e)}
          >
            {mode === 'signup' && (
              <label className="field" htmlFor="name">
                <input
                  ref={nameRef}
                  id="name"
                  name="name"
                  autoComplete="name"
                  maxLength={80}
                  required
                  placeholder=" "
                  value={name}
                  aria-invalid={invalidField === 'name' ? 'true' : undefined}
                  onChange={(e) => {
                    const val = e.target.value;
                    setName(val);
                    setInvalidField(null);
                    setError('');
                    const first = val.trim().split(' ')[0]?.slice(0, 20) ?? '';
                    say(first ? `Nice to meet you, ${first}!` : 'What should I call you?');
                  }}
                />
                <span>Your name</span>
              </label>
            )}

            <label className={`field${email ? ' filled' : ''}`} htmlFor="email">
              <input
                ref={emailRef}
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                maxLength={254}
                required
                placeholder=" "
                value={email}
                aria-invalid={invalidField === 'email' ? 'true' : undefined}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setInvalidField(null);
                  setError('');
                }}
              />
              <span>Email</span>
            </label>

            <div className="field">
              <input
                ref={passRef}
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                minLength={mode === 'signup' ? 10 : undefined}
                aria-describedby={mode === 'signup' ? 'hint' : undefined}
                maxLength={128}
                required
                placeholder=" "
                value={password}
                aria-invalid={invalidField === 'password' ? 'true' : undefined}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setInvalidField(null);
                  setError('');
                }}
              />
              <label htmlFor="password">Password</label>
              <button
                type="button"
                className="show"
                id="show"
                aria-pressed={showPassword}
                onClick={handleTogglePassword}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>

            {mode === 'signup' && (
              <>
                <div className="meter" aria-hidden="true">
                  <i id="bar" style={{ width: `${meterPct}%`, background: meterColor }} />
                </div>
                <p className="hint" id="hint">
                  {passHint}
                </p>
              </>
            )}

            <p className="error" id="error" role="alert">
              {error}
            </p>

            <button
              type="submit"
              className={`btn big submit${done ? ' done' : ''}`}
              id="submit"
              aria-busy={busy ? 'true' : undefined}
              disabled={busy || done}
            >
              {done
                ? mode === 'login'
                  ? 'Logged in'
                  : 'Account created'
                : mode === 'login'
                  ? 'Log in'
                  : 'Create account'}
            </button>
          </form>

          <p className="alt">
            {mode === 'login' ? (
              <>
                New here? <Link to="/signup">Sign up</Link>
              </>
            ) : (
              <>
                Already have an account? <Link to="/login">Log in</Link>
              </>
            )}
          </p>
        </div>
      </main>
    </div>
  );
}

export function LoginPage() {
  return <AuthExperience mode="login" />;
}

export function SignupPage() {
  return <AuthExperience mode="signup" />;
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
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const mismatchWarning = detectAddressMismatch(address, city);

  async function onUseCurrentLocation() {
    setLocating(true);
    setError(null);
    try {
      const loc = await detectCurrentLocation();
      setCity(loc.city);
      setAddress(loc.address);
      setGpsCoords({ lat: loc.lat, lng: loc.lng });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not detect current location');
    } finally {
      setLocating(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (mismatchWarning) {
      setError(mismatchWarning);
      return;
    }
    setBusy(true);
    setError(null);
    const coords = gpsCoords ?? CITY_COORDS[city] ?? { lat: 12.9716, lng: 77.5946 };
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
              <div className="flex items-center justify-between mb-1.5 gap-2">
                <label htmlFor="onb-address" className="block text-xs font-semibold">
                  Delivery address
                </label>
                <button
                  type="button"
                  disabled={locating}
                  onClick={() => void onUseCurrentLocation()}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#F4600C] hover:underline disabled:opacity-50"
                >
                  {locating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <MapPin className="h-3.5 w-3.5" />
                  )}
                  <span>{locating ? 'Locating...' : 'Use current location'}</span>
                </button>
              </div>
              <input
                id="onb-address"
                type="text"
                required
                minLength={3}
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  setGpsCoords(null);
                }}
                className="w-full rounded-xl border border-[#F0E3D8] bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
              />
              {mismatchWarning && (
                <p className="mt-1.5 text-xs text-amber-700 font-medium">{mismatchWarning}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={busy || Boolean(mismatchWarning)}
              className="w-full rounded-full bg-[#F4600C] py-3 text-sm font-semibold text-white hover:bg-[#d95308] disabled:opacity-50 transition-colors"
            >
              {busy ? 'Verifying & saving...' : 'Save and start'}
            </button>
          </form>
        </div>
      </div>
    </Layout>
  );
}
