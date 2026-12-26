import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Layout } from '../components/Layout';
import { apiFetch, type CartView, type RestaurantMatch, type UsualOrder } from '../lib/api';
import { useAuth } from '../lib/auth';
import { getFoodImage } from '../lib/foodImage';
import './home.css';

type GeniePose = 'biryani' | 'dosa' | 'dal' | 'paneer';

const HEADLINE_WORDS = ['What', 'are', 'you', 'craving', 'today?'];

const WISH_EXAMPLES = [
  'Veg thali or paneer bowl under ₹350',
  'Masala dosa in 20 minutes',
  'Kuch meetha, ₹150 ke andar',
];

interface SpeechRecognitionLike {
  lang: string;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getTimeGreeting(): string {
  const istNow = new Date(
    new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }),
  );
  const hour = istNow.getHours();
  if (hour < 11) return 'Good morning! Breakfast near you';
  if (hour < 16) return 'Lunchtime! Quick meals in 30 min';
  if (hour < 19) return 'Snack time! Something light';
  return 'Dinner time! Order in tonight';
}

function pickGeniePose(name: string, cuisine: string): GeniePose {
  const s = `${name} ${cuisine}`.toLowerCase();
  if (s.includes('dosa') || s.includes('idli') || s.includes('south')) return 'dosa';
  if (s.includes('dal') || s.includes('rajma') || s.includes('chole')) return 'dal';
  if (s.includes('paneer') || s.includes('tikka') || s.includes('butter')) return 'paneer';
  return 'biryani';
}

function DietMark({ diet }: { diet: 'veg' | 'egg' | 'nonveg' }) {
  const cls = diet === 'nonveg' ? 'mark n' : diet === 'egg' ? 'mark e' : 'mark';
  const title = diet === 'veg' ? 'Veg' : diet === 'nonveg' ? 'Non-veg' : 'Contains egg';
  return <i className={cls} title={title} />;
}

export function HomePage() {
  const { cart, setCart } = useAuth();
  const navigate = useNavigate();

  const rootRef = useRef<HTMLDivElement | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const spiceRef = useRef<HTMLCanvasElement | null>(null);
  const wishInputRef = useRef<HTMLInputElement | null>(null);
  const puffRef = useRef<HTMLDivElement | null>(null);
  const sayRef = useRef<HTMLParagraphElement | null>(null);
  const poseRef = useRef<GeniePose>('biryani');
  const toastTimerRef = useRef<number | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const [pose, setPose] = useState<GeniePose>('biryani');
  const [speech, setSpeech] = useState('Hungry? Ask me.');
  const [wish, setWish] = useState('');
  const [placeholder, setPlaceholder] = useState(WISH_EXAMPLES[0]!);
  const [micSupported, setMicSupported] = useState(false);
  const [micLive, setMicLive] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [toastOn, setToastOn] = useState(false);
  const [showFloating, setShowFloating] = useState(false);

  const [usuals, setUsuals] = useState<UsualOrder[]>([]);
  const [restaurants, setRestaurants] = useState<RestaurantMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [activeFilters, setActiveFilters] = useState<Record<string, string>>({});
  const [sortBy, setSortBy] = useState<'rel' | 'rating' | 'eta' | 'price'>('rel');
  const [filtersOpen, setFiltersOpen] = useState(false);

  function restartAnim(el: HTMLElement | null, cls: string) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  function showToast(text: string) {
    setToastMsg(text);
    setToastOn(true);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastOn(false), 2400);
  }

  function updateGenie(nextPose: GeniePose | null, line?: string) {
    if (nextPose && nextPose !== poseRef.current) {
      poseRef.current = nextPose;
      setPose(nextPose);
      restartAnim(puffRef.current, 'go');
    }
    if (line) {
      setSpeech((prev) => {
        if (prev !== line) restartAnim(sayRef.current, 'pop');
        return line;
      });
    }
  }

  function bumpNavCart() {
    const cartLink = document.getElementById('nav-cart-link');
    if (cartLink) restartAnim(cartLink, 'bump');
  }

  function flyToCart(imgEl: HTMLImageElement | null) {
    const cartLink = document.getElementById('nav-cart-link');
    if (!imgEl || !cartLink || !imgEl.animate) {
      bumpNavCart();
      return;
    }
    const a = imgEl.getBoundingClientRect();
    const b = cartLink.getBoundingClientRect();
    if (!a.width || !b.width) {
      bumpNavCart();
      return;
    }
    const dot = document.createElement('img');
    dot.className = 'fly';
    dot.src = imgEl.src;
    dot.alt = '';
    dot.style.left = `${a.left + a.width / 2 - 40}px`;
    dot.style.top = `${a.top + a.height / 2 - 40}px`;
    document.body.append(dot);
    const dx = b.left - a.left - a.width / 2 + b.width / 2;
    const dy = b.top - a.top - a.height / 2 + b.height / 2;
    dot.animate(
      [
        { transform: 'none' },
        { transform: `translate(${dx * 0.5}px, ${dy - 90}px) scale(.8)`, offset: 0.55 },
        { transform: `translate(${dx}px, ${dy}px) scale(.15)`, opacity: 0.4 },
      ],
      { duration: 750, easing: 'cubic-bezier(.4,0,.2,1)' },
    ).onfinish = () => {
      dot.remove();
      bumpNavCart();
    };
  }

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [uRes, rRes] = await Promise.all([
          apiFetch<{ usuals: UsualOrder[] }>('/api/me/usuals'),
          apiFetch<{ restaurants: RestaurantMatch[] }>('/api/restaurants?limit=30'),
        ]);
        if (!active) return;
        setUsuals(uRes.usuals);
        setRestaurants(rRes.restaurants);
      } catch (err) {
        if (active) showToast(err instanceof Error ? err.message : 'Failed to load home');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const fine = window.matchMedia('(pointer: fine)').matches;
    const hero = heroRef.current;
    const stage = stageRef.current;

    const onHeroPointerMove = (e: PointerEvent) => {
      if (!stage) return;
      stage.style.setProperty('--px', (e.clientX / window.innerWidth - 0.5).toFixed(3));
      stage.style.setProperty('--py', (e.clientY / window.innerHeight - 0.5).toFixed(3));
    };
    if (fine && hero) {
      hero.addEventListener('pointermove', onHeroPointerMove);
    }

    // Floating FAB & Back-to-top when hero leaves viewport
    let heroObserver: IntersectionObserver | null = null;
    if (hero) {
      heroObserver = new IntersectionObserver(([e]) => {
        setShowFloating(!e?.isIntersecting);
      });
      heroObserver.observe(hero);
    }

    // Spice sparks canvas
    let rafId = 0;
    let spiceObserver: IntersectionObserver | null = null;
    let onResize: (() => void) | null = null;
    const canvas = spiceRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        let w = 0;
        let h = 0;
        let on = false;
        const dots = Array.from({ length: 40 }, () => ({
          x: Math.random(),
          y: Math.random(),
          r: Math.random() * 2 + 0.6,
          v: Math.random() * 0.001 + 0.0004,
          p: Math.random() * 6,
        }));
        onResize = () => {
          w = canvas.width = canvas.offsetWidth;
          h = canvas.height = canvas.offsetHeight;
        };
        const draw = (t: number) => {
          if (!on) return;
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
        window.addEventListener('resize', onResize);
        onResize();
        spiceObserver = new IntersectionObserver(([e]) => {
          const was = on;
          on = Boolean(e?.isIntersecting);
          if (on && !was) rafId = window.requestAnimationFrame(draw);
        });
        spiceObserver.observe(canvas);
      }
    }

    // Typing placeholder
    let ex = 0;
    let ch = 0;
    let dir = 1;
    let typeTimer: number | null = null;
    const tickType = () => {
      const inp = wishInputRef.current;
      if (inp && document.activeElement !== inp && !inp.value) {
        ch += dir;
        setPlaceholder(WISH_EXAMPLES[ex]!.slice(0, ch));
        if (ch >= WISH_EXAMPLES[ex]!.length) {
          dir = -1;
          typeTimer = window.setTimeout(tickType, 1800);
          return;
        }
        if (ch <= 0) {
          dir = 1;
          ex = (ex + 1) % WISH_EXAMPLES.length;
        }
      }
      typeTimer = window.setTimeout(tickType, dir > 0 ? 55 : 22);
    };
    tickType();

    // Speech recognition
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Speech = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (Speech) {
      const rec = new Speech();
      rec.lang = 'en-IN';
      rec.onresult = (e) => {
        const transcript = e.results[0]?.[0]?.transcript;
        if (transcript) {
          setWish(transcript);
          wishInputRef.current?.focus();
        }
      };
      rec.onend = () => setMicLive(false);
      recognitionRef.current = rec;
      setMicSupported(true);
    }

    return () => {
      if (hero) hero.removeEventListener('pointermove', onHeroPointerMove);
      heroObserver?.disconnect();
      if (onResize) window.removeEventListener('resize', onResize);
      if (rafId) window.cancelAnimationFrame(rafId);
      spiceObserver?.disconnect();
      if (typeTimer !== null) window.clearTimeout(typeTimer);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Scroll reveal for cards whenever list renders
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const els = [...root.querySelectorAll<HTMLElement>('.reveal:not(.in)')];
    if (els.length === 0) return;

    const seen = new IntersectionObserver(
      (entries) => {
        entries
          .filter((e) => e.isIntersecting)
          .forEach((e, i) => {
            const target = e.target as HTMLElement;
            target.style.transitionDelay = `${i * 60}ms`;
            target.classList.add('in');
            seen.unobserve(target);
            window.setTimeout(() => {
              target.style.transitionDelay = '';
            }, 900);
          });
      },
      { threshold: 0.08 },
    );
    els.forEach((el) => seen.observe(el));

    const fallback = window.setTimeout(() => {
      els.forEach((el) => el.classList.add('in'));
    }, 500);

    return () => {
      window.clearTimeout(fallback);
      seen.disconnect();
    };
  }, [restaurants, activeFilters, sortBy]);

  function handleWishSubmit(e: React.FormEvent) {
    e.preventDefault();
    const text = wish.trim();
    if (!text) {
      wishInputRef.current?.focus();
      return;
    }
    try {
      sessionStorage.setItem('wish', text);
    } catch {
      // storage can be blocked
    }
    navigate(`/genie?q=${encodeURIComponent(text)}`);
  }

  function handleMicClick() {
    const rec = recognitionRef.current;
    if (!rec) return;
    try {
      rec.start();
      setMicLive(true);
      updateGenie(null, 'I am listening…');
    } catch {
      rec.stop();
    }
  }

  async function setDishQty(
    dishId: string,
    dishName: string,
    cuisine: string,
    nextQty: number,
    imgEl: HTMLImageElement | null,
    isIncrease: boolean,
  ) {
    setBusyId(dishId);
    try {
      const res = await apiFetch<{ cart: CartView }>('/api/cart/items', {
        method: 'POST',
        body: JSON.stringify({ dish_id: dishId, quantity: Math.max(0, nextQty), mode: 'set' }),
      });
      setCart(res.cart);
      if (isIncrease) {
        flyToCart(imgEl);
        showToast(`${dishName} added`);
        updateGenie(pickGeniePose(dishName, cuisine), 'Good pick!');
      } else {
        bumpNavCart();
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update cart');
    } finally {
      setBusyId(null);
    }
  }

  async function reorderUsual(usual: UsualOrder) {
    setBusyId(usual.restaurant_id);
    try {
      for (let i = 0; i < usual.items.length; i++) {
        const item = usual.items[i]!;
        const res = await apiFetch<{ cart: CartView }>('/api/cart/items', {
          method: 'POST',
          body: JSON.stringify({
            dish_id: item.dish_id,
            quantity: item.quantity,
            mode: 'set',
            replace_cart: i === 0,
          }),
        });
        setCart(res.cart);
      }
      const firstImg = rootRef.current?.querySelector<HTMLImageElement>('#best img') ?? null;
      flyToCart(firstImg);
      showToast('Your usual is in the cart. Nothing is ordered yet.');
      updateGenie('dosa', 'The usual, coming up!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not reorder usual');
    } finally {
      setBusyId(null);
    }
  }

  const cartQtyByDish = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart?.items ?? []) {
      map.set(item.dish_id, item.quantity);
    }
    return map;
  }, [cart]);

  // 4 safe best-seller dishes from open restaurants in user's city
  const bestSellers = useMemo(
    () =>
      restaurants
        .filter((r) => r.is_open && r.matching_dishes.length > 0)
        .flatMap((r) =>
          r.matching_dishes.slice(0, 1).map((d) => ({
            ...d,
            restaurantId: r.id,
            restaurantName: r.name,
            cuisine: r.cuisines[0] ?? 'Indian',
          })),
        )
        .slice(0, 4),
    [restaurants],
  );

  // Enrich restaurants with computed min/max price, diet mark, and spice bucket
  const enrichedRestaurants = useMemo(
    () =>
      restaurants.map((r) => {
        const prices = r.matching_dishes.map((d) => d.price);
        const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
        const maxPrice = prices.length > 0 ? Math.max(...prices) : 0;
        const allVeg =
          r.matching_dishes.length > 0 &&
          r.matching_dishes.every((d) => d.diet_class === 'veg');
        const hasEgg = r.matching_dishes.some((d) => d.diet_class === 'egg');
        const mark: 'veg' | 'egg' | 'nonveg' = allVeg ? 'veg' : hasEgg ? 'egg' : 'nonveg';
        const hasMild = r.matching_dishes.some((d) => d.spice_level <= 2);
        const hasSpicy = r.matching_dishes.some((d) => d.spice_level >= 3);
        return {
          ...r,
          cuisine: r.cuisines[0] ?? 'Indian',
          minPrice,
          maxPrice,
          mark,
          hasMild,
          hasSpicy,
          photoSrc: getFoodImage(r.matching_dishes[0]?.name ?? r.name, r.cuisines[0] ?? ''),
        };
      }),
    [restaurants],
  );

  const availableCuisines = useMemo(
    () => [...new Set(enrichedRestaurants.map((r) => r.cuisine))].slice(0, 8),
    [enrichedRestaurants],
  );

  const filteredRestaurants = useMemo(() => {
    const list = enrichedRestaurants.filter((r) => {
      if (activeFilters.veg === '1' && r.mark !== 'veg') return false;
      if (activeFilters.open === '1' && !r.is_open) return false;
      if (activeFilters.price && (!r.is_open || r.minPrice >= Number(activeFilters.price))) {
        return false;
      }
      if (activeFilters.eta && (!r.is_open || r.eta_min >= Number(activeFilters.eta))) {
        return false;
      }
      if (activeFilters.rating && r.rating < Number(activeFilters.rating)) return false;
      if (activeFilters.spice === 'mild' && !r.hasMild) return false;
      if (activeFilters.spice === 'spicy' && !r.hasSpicy) return false;
      if (activeFilters.cuisine && r.cuisine !== activeFilters.cuisine) return false;
      return true;
    });

    return list.sort((a, b) => {
      if (a.is_open !== b.is_open) return Number(b.is_open) - Number(a.is_open);
      if (sortBy === 'rating') return b.rating - a.rating;
      if (sortBy === 'eta') return a.eta_min - b.eta_min;
      if (sortBy === 'price') return a.minPrice - b.minPrice;
      return 0;
    });
  }, [enrichedRestaurants, activeFilters, sortBy]);

  function toggleFilter(group: string, value: string) {
    setActiveFilters((prev) => {
      const next = { ...prev };
      if (next[group] === value) {
        delete next[group];
      } else {
        next[group] = value;
      }
      return next;
    });
  }

  function clearFilters() {
    setActiveFilters({});
  }

  function handleCardMove(e: React.PointerEvent<HTMLElement>) {
    if (!window.matchMedia('(pointer: fine)').matches) return;
    const card = e.currentTarget;
    const r = card.getBoundingClientRect();
    card.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 7}deg`);
    card.style.setProperty('--rx', `${(0.5 - (e.clientY - r.top) / r.height) * 7}deg`);
  }

  function handleCardLeave(e: React.PointerEvent<HTMLElement>) {
    const card = e.currentTarget;
    card.style.setProperty('--rx', '0deg');
    card.style.setProperty('--ry', '0deg');
  }

  const topUsual = usuals[0];
  const hasFilters = Object.keys(activeFilters).length > 0;

  return (
    <Layout>
      <div ref={rootRef} className="home-page js">
        {/* Hero */}
        <section ref={heroRef} className="hero" id="hero">
          <canvas ref={spiceRef} id="spice" aria-hidden="true" />
          <div className="wrap">
            <div>
              <p className="meal">
                <i />
                <span id="meal">{getTimeGreeting()}</span>
              </p>
              <h1 id="headline">
                {HEADLINE_WORDS.map((word, idx) => (
                  <React.Fragment key={word}>
                    <span className="w" style={{ animationDelay: `${0.1 + idx * 0.08}s` }}>
                      {word}
                    </span>
                    {idx < HEADLINE_WORDS.length - 1 ? ' ' : ''}
                  </React.Fragment>
                ))}
              </h1>
              <form className="wish" id="wishForm" onSubmit={handleWishSubmit}>
                <input
                  ref={wishInputRef}
                  id="wish"
                  maxLength={200}
                  autoComplete="off"
                  aria-label="Tell Genie what you want"
                  value={wish}
                  onChange={(e) => setWish(e.target.value)}
                  placeholder={placeholder}
                />
                <button
                  type="button"
                  className={`mic${micLive ? ' live' : ''}`}
                  id="mic"
                  aria-label="Speak"
                  hidden={!micSupported}
                  onClick={handleMicClick}
                >
                  <svg className="i" viewBox="0 0 24 24">
                    <rect x="9" y="3" width="6" height="11" rx="3" />
                    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
                  </svg>
                </button>
              </form>
              <div className="actions">
                <a className="btn" href="#restaurants">
                  Order now
                </a>
                <Link className="btn light" to="/genie">
                  Chat with Genie
                </Link>
              </div>
            </div>

            <div ref={stageRef} className="stage" id="stage">
              <div className="glow" />
              <div className="genie">
                {(['biryani', 'dosa', 'dal', 'paneer'] as const).map((p) => (
                  <img
                    key={p}
                    className={`pose${pose === p ? ' on' : ''}`}
                    data-pose={p}
                    src={`/landing/assets/genie/${p}.webp`}
                    alt={p === 'biryani' ? 'Genie holding a dish' : ''}
                  />
                ))}
                <div ref={puffRef} className="puff" id="puff" />
              </div>
              <p ref={sayRef} className="say" id="say">
                {speech}
              </p>
            </div>
          </div>
        </section>

        {/* Best sellers */}
        <section className="best wrap">
          <div className="head">
            <h2>Best sellers for you</h2>
            {topUsual && (
              <p className="usual">
                <span>
                  Your usual: <b>{topUsual.items.map((i) => i.name).join(' and ')}</b>,{' '}
                  <b>₹{topUsual.total}</b>
                </span>
                <button
                  type="button"
                  className="btn small"
                  id="reorder"
                  disabled={busyId === topUsual.restaurant_id}
                  onClick={() => void reorderUsual(topUsual)}
                >
                  {busyId === topUsual.restaurant_id ? 'Adding…' : 'Reorder'}
                </button>
              </p>
            )}
          </div>

          <div className="cards" id="best">
            {loading
              ? Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-64 rounded-[18px] bg-white border border-[#EFE2D6] animate-pulse"
                  />
                ))
              : bestSellers.map((d) => {
                  const qty = cartQtyByDish.get(d.id) ?? 0;
                  const imgSrc = getFoodImage(d.name, d.cuisine);
                  return (
                    <article
                      key={d.id}
                      className="card reveal"
                      onPointerEnter={() =>
                        updateGenie(pickGeniePose(d.name, d.cuisine), `${d.name}, ₹${d.price}`)
                      }
                      onPointerMove={handleCardMove}
                      onPointerLeave={handleCardLeave}
                    >
                      <div className="photo">
                        <img src={imgSrc} alt={d.name} />
                      </div>
                      <div className="body">
                        <p className="title">
                          <DietMark diet={d.diet_class} />
                          <span>{d.name}</span>
                        </p>
                        <p className="sub">{d.restaurantName}</p>
                        <div className="row">
                          <b>₹{d.price}</b>
                          {qty === 0 ? (
                            <button
                              type="button"
                              className="add"
                              disabled={busyId === d.id}
                              onClick={(e) => {
                                const imgEl =
                                  e.currentTarget
                                    .closest('article')
                                    ?.querySelector<HTMLImageElement>('.photo img') ?? null;
                                void setDishQty(d.id, d.name, d.cuisine, 1, imgEl, true);
                              }}
                            >
                              {busyId === d.id ? '…' : 'Add'}
                            </button>
                          ) : (
                            <span className="step">
                              <button
                                type="button"
                                aria-label={`One less ${d.name}`}
                                disabled={busyId === d.id}
                                onClick={(e) => {
                                  const imgEl =
                                    e.currentTarget
                                      .closest('article')
                                      ?.querySelector<HTMLImageElement>('.photo img') ?? null;
                                  void setDishQty(d.id, d.name, d.cuisine, qty - 1, imgEl, false);
                                }}
                              >
                                −
                              </button>
                              <span>{qty}</span>
                              <button
                                type="button"
                                aria-label={`One more ${d.name}`}
                                disabled={busyId === d.id}
                                onClick={(e) => {
                                  const imgEl =
                                    e.currentTarget
                                      .closest('article')
                                      ?.querySelector<HTMLImageElement>('.photo img') ?? null;
                                  void setDishQty(d.id, d.name, d.cuisine, qty + 1, imgEl, true);
                                }}
                              >
                                +
                              </button>
                            </span>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
          </div>
        </section>

        {/* Restaurants near you */}
        <section className="sheet" id="restaurants">
          <div className="wrap layout">
            <aside className={`filters${filtersOpen ? ' open' : ''}`} id="filters" aria-label="Filters">
              <h2>Filters</h2>
              <div className="group">
                <button
                  type="button"
                  className="chip"
                  aria-pressed={activeFilters.veg === '1'}
                  onClick={() => toggleFilter('veg', '1')}
                >
                  Vegetarian
                </button>
                <button
                  type="button"
                  className="chip"
                  aria-pressed={activeFilters.open === '1'}
                  onClick={() => toggleFilter('open', '1')}
                >
                  Open now
                </button>
              </div>

              <div className="group">
                <p>Price</p>
                {['150', '300', '500'].map((p) => (
                  <button
                    key={p}
                    type="button"
                    className="chip"
                    aria-pressed={activeFilters.price === p}
                    onClick={() => toggleFilter('price', p)}
                  >
                    Under ₹{p}
                  </button>
                ))}
              </div>

              <div className="group">
                <p>Delivery and rating</p>
                <button
                  type="button"
                  className="chip"
                  aria-pressed={activeFilters.eta === '20'}
                  onClick={() => toggleFilter('eta', '20')}
                >
                  Under 20 min
                </button>
                <button
                  type="button"
                  className="chip"
                  aria-pressed={activeFilters.eta === '30'}
                  onClick={() => toggleFilter('eta', '30')}
                >
                  Under 30 min
                </button>
                <button
                  type="button"
                  className="chip"
                  aria-pressed={activeFilters.rating === '4'}
                  onClick={() => toggleFilter('rating', '4')}
                >
                  4+ ★
                </button>
                <button
                  type="button"
                  className="chip"
                  aria-pressed={activeFilters.rating === '4.5'}
                  onClick={() => toggleFilter('rating', '4.5')}
                >
                  4.5+ ★
                </button>
              </div>

              <div className="group">
                <p>Spice</p>
                <button
                  type="button"
                  className="chip"
                  aria-pressed={activeFilters.spice === 'mild'}
                  onClick={() => toggleFilter('spice', 'mild')}
                >
                  Mild
                </button>
                <button
                  type="button"
                  className="chip"
                  aria-pressed={activeFilters.spice === 'spicy'}
                  onClick={() => toggleFilter('spice', 'spicy')}
                >
                  Spicy
                </button>
              </div>

              <div className="group" id="cuisines">
                <p>Cuisine</p>
                {availableCuisines.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className="chip"
                    aria-pressed={activeFilters.cuisine === c}
                    onClick={() => toggleFilter('cuisine', c)}
                  >
                    {c}
                  </button>
                ))}
              </div>

              <p className="note">Your diet and allergy filters stay on.</p>
            </aside>

            <div>
              <div className="head">
                <div>
                  <h2>Restaurants near you</h2>
                  <p className="count" aria-live="polite">
                    <span id="shown">
                      {filteredRestaurants.length} of {enrichedRestaurants.length}
                    </span>{' '}
                    <button
                      type="button"
                      className="clear"
                      id="clear"
                      hidden={!hasFilters}
                      onClick={clearFilters}
                    >
                      Clear filters
                    </button>
                  </p>
                </div>

                <div className="tools">
                  <button
                    type="button"
                    className="chip filter-toggle"
                    id="toggle"
                    aria-expanded={filtersOpen}
                    aria-controls="filters"
                    onClick={() => setFiltersOpen((v) => !v)}
                  >
                    Filters
                  </button>
                  <select
                    id="sort"
                    aria-label="Sort restaurants"
                    value={sortBy}
                    onChange={(e) =>
                      setSortBy(e.target.value as 'rel' | 'rating' | 'eta' | 'price')
                    }
                  >
                    <option value="rel">Sort: Relevance</option>
                    <option value="rating">Rating</option>
                    <option value="eta">Delivery time</option>
                    <option value="price">Price</option>
                  </select>
                </div>
              </div>

              <div className="grid" id="grid">
                {!loading && filteredRestaurants.length === 0 ? (
                  <div className="empty">
                    <img src="/landing/assets/genie/dal.webp" alt="" />
                    <p>No restaurant matches these filters. Remove one and try again.</p>
                  </div>
                ) : (
                  filteredRestaurants.map((r) => (
                    <article
                      key={r.id}
                      className={`card reveal${r.is_open ? '' : ' closed'}`}
                      onPointerMove={handleCardMove}
                      onPointerLeave={handleCardLeave}
                    >
                      <div className="photo">
                        <img src={r.photoSrc} alt="" loading="lazy" />
                      </div>
                      <div className="body">
                        <p className="title">
                          <span>{r.name}</span>
                          <span className="star">★ {r.rating.toFixed(1)}</span>
                        </p>
                        <p className="sub">
                          {r.is_open
                            ? `${r.eta_min} min, ₹${r.minPrice} to ₹${r.maxPrice}`
                            : 'Closed'}
                        </p>
                        {r.is_open && (
                          <div className="row">
                            <span className="tag">
                              <DietMark diet={r.mark} />
                              <span>{r.cuisine}</span>
                            </span>
                            <Link className="btn small" to={`/restaurants/${r.id}`}>
                              View menu
                            </Link>
                          </div>
                        )}
                      </div>
                    </article>
                  ))
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Floating controls & Toast */}
        <Link className={`fab${showFloating ? ' on' : ''}`} id="fab" to="/genie" aria-label="Ask Genie">
          <span className="face" />
          <span>Ask Genie</span>
        </Link>
        <button
          type="button"
          className={`top${showFloating ? ' on' : ''}`}
          id="up"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        >
          ↑ Back to top
        </button>
        <p className={`toast${toastOn ? ' on' : ''}`} id="toast" role="status">
          {toastMsg}
        </p>
      </div>
    </Layout>
  );
}
