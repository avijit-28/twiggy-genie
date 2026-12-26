import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import './landing.css';

type DishId = 'biryani' | 'paneer' | 'dosa' | 'dal';

const DISHES: Record<DishId, { name: string; price: number }> = {
  biryani: { name: 'Veg Biryani', price: 279 },
  paneer: { name: 'Paneer Butter Masala', price: 249 },
  dosa: { name: 'Masala Dosa', price: 199 },
  dal: { name: 'Dal Makhani', price: 199 },
};

const DISH_ORDER: DishId[] = ['biryani', 'paneer', 'dosa', 'dal'];

const CARD_ORDER: Array<{ id: DishId; name: string; price: number }> = [
  { id: 'paneer', name: 'Paneer Butter Masala', price: 249 },
  { id: 'dosa', name: 'Masala Dosa', price: 199 },
  { id: 'biryani', name: 'Veg Biryani', price: 279 },
  { id: 'dal', name: 'Dal Makhani', price: 199 },
];

const PLACEHOLDER_EXAMPLES = [
  'Something spicy under ₹300, no peanuts',
  'Kuch halka khana hai, jaldi',
  'Dinner for two under ₹600',
];

const HEADLINE_WORDS = ['Tell', 'Genie', 'what', 'you', 'want', 'to', 'eat'];

interface SpeechRecognitionLike {
  lang: string;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function LandingPage() {
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const spiceRef = useRef<HTMLCanvasElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const puffRef = useRef<HTMLDivElement | null>(null);
  const bubbleRef = useRef<HTMLParagraphElement | null>(null);
  const screenRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<HTMLDivElement | null>(null);
  const toolsRef = useRef<HTMLUListElement | null>(null);

  const [currentDish, setCurrentDish] = useState<DishId>('biryani');
  const [solidNav, setSolidNav] = useState(false);
  const [wishValue, setWishValue] = useState('');
  const [placeholder, setPlaceholder] = useState(PLACEHOLDER_EXAMPLES[0]!);
  const [micSupported, setMicSupported] = useState(false);
  const [micLive, setMicLive] = useState(false);

  const autoRef = useRef<number | null>(null);
  const currentRef = useRef<DishId>('biryani');
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  function restartAnim(el: HTMLElement | null, cls: string) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }

  function holdDish(dish: DishId) {
    if (dish === currentRef.current) return;
    currentRef.current = dish;
    setCurrentDish(dish);
    restartAnim(puffRef.current, 'go-puff');
    restartAnim(bubbleRef.current, 'pop');
  }

  function stopAutoSwap() {
    if (autoRef.current !== null) {
      window.clearInterval(autoRef.current);
      autoRef.current = null;
    }
  }

  function handleOrbClick(dish: DishId) {
    stopAutoSwap();
    holdDish(dish);
  }

  function handleCardPhotoClick(dish: DishId) {
    stopAutoSwap();
    holdDish(dish);
    stageRef.current?.scrollIntoView({ block: 'center' });
  }

  function handleWishSubmit(e: React.FormEvent) {
    e.preventDefault();
    const text = wishValue.trim();
    if (!text) {
      inputRef.current?.focus();
      return;
    }
    try {
      sessionStorage.setItem('wish', text);
    } catch {
      // storage can be blocked
    }
    navigate('/login');
  }

  function handleMicClick() {
    const rec = recognitionRef.current;
    if (!rec) return;
    try {
      rec.start();
      setMicLive(true);
    } catch {
      rec.stop();
    }
  }

  useEffect(() => {
    const still = false;
    const fine = window.matchMedia('(pointer: fine)').matches;
    const root = rootRef.current;
    if (!still && root) {
      root.classList.add('js');
    }

    const onScroll = () => setSolidNav(window.scrollY > 30);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    if (!still) {
      autoRef.current = window.setInterval(() => {
        if (!document.hidden) {
          const nextIdx = (DISH_ORDER.indexOf(currentRef.current) + 1) % DISH_ORDER.length;
          holdDish(DISH_ORDER[nextIdx]!);
        }
      }, 3500);
    }

    const hero = heroRef.current;
    const stage = stageRef.current;
    const onHeroPointerMove = (e: PointerEvent) => {
      if (!stage) return;
      stage.style.setProperty('--px', (e.clientX / window.innerWidth - 0.5).toFixed(3));
      stage.style.setProperty('--py', (e.clientY / window.innerHeight - 0.5).toFixed(3));
    };
    if (fine && !still && hero) {
      hero.addEventListener('pointermove', onHeroPointerMove);
    }

    // Spice sparks canvas
    let rafId = 0;
    let spiceObserver: IntersectionObserver | null = null;
    let onResize: (() => void) | null = null;
    const canvas = spiceRef.current;
    if (!still && canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        let w = 0;
        let h = 0;
        let running = false;
        const dots = Array.from({ length: 60 }, () => ({
          x: Math.random(),
          y: Math.random(),
          r: Math.random() * 2 + 0.6,
          v: Math.random() * 0.0009 + 0.0003,
          p: Math.random() * 6,
        }));
        onResize = () => {
          w = canvas.width = canvas.offsetWidth;
          h = canvas.height = canvas.offsetHeight;
        };
        const draw = (t: number) => {
          if (!running) return;
          ctx.clearRect(0, 0, w, h);
          for (const d of dots) {
            d.y -= d.v;
            if (d.y < 0) {
              d.y = 1;
              d.x = Math.random();
            }
            ctx.globalAlpha = 0.25 + 0.5 * Math.abs(Math.sin(t / 700 + d.p));
            ctx.fillStyle = d.p > 3 ? '#ffb347' : '#ff7a2f';
            ctx.beginPath();
            ctx.arc(d.x * w + Math.sin(t / 900 + d.p) * 10, d.y * h, d.r, 0, 7);
            ctx.fill();
          }
          rafId = window.requestAnimationFrame(draw);
        };
        window.addEventListener('resize', onResize);
        onResize();
        spiceObserver = new IntersectionObserver(([en]) => {
          const was = running;
          running = Boolean(en?.isIntersecting);
          if (running && !was) {
            rafId = window.requestAnimationFrame(draw);
          }
        });
        spiceObserver.observe(canvas);
      }
    }

    // Typing placeholder
    let typeTimer: number | null = null;
    if (!still) {
      let ex = 0;
      let ch = 0;
      let dir = 1;
      const tickType = () => {
        const inp = inputRef.current;
        if (inp && document.activeElement !== inp && !inp.value) {
          ch += dir;
          setPlaceholder(PLACEHOLDER_EXAMPLES[ex]!.slice(0, ch));
          if (ch >= PLACEHOLDER_EXAMPLES[ex]!.length) {
            dir = -1;
            typeTimer = window.setTimeout(tickType, 1800);
            return;
          }
          if (ch <= 0) {
            dir = 1;
            ex = (ex + 1) % PLACEHOLDER_EXAMPLES.length;
          }
        }
        typeTimer = window.setTimeout(tickType, dir > 0 ? 55 : 22);
      };
      tickType();
    }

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
        if (transcript) setWishValue(transcript);
      };
      rec.onend = () => setMicLive(false);
      recognitionRef.current = rec;
      setMicSupported(true);
    }

    // Reveal on scroll
    const revealEls = root ? [...root.querySelectorAll<HTMLElement>('.reveal')] : [];
    const seenObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('in');
            seenObserver.unobserve(e.target);
          }
        });
      },
      { threshold: 0.15 },
    );
    revealEls.forEach((el) => seenObserver.observe(el));

    // How it works step observer
    const stepEls = root ? [...root.querySelectorAll<HTMLElement>('.step')] : [];
    const stepsObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          stepEls.forEach((s) => s.classList.toggle('on', s === e.target));
          if (screenRef.current) {
            screenRef.current.dataset.step = (e.target as HTMLElement).dataset.step ?? '0';
          }
        });
      },
      { rootMargin: '-55% 0px -35% 0px' },
    );
    stepEls.forEach((s) => stepsObserver.observe(s));

    // Assistant demo sequence
    const termTimers: number[] = [];
    const termEl = termRef.current;
    const toolsEl = toolsRef.current;
    let termObserver: IntersectionObserver | null = null;
    if (termEl && toolsEl) {
      const lines = [...termEl.querySelectorAll<HTMLElement>('p')];
      const tools = [...toolsEl.querySelectorAll<HTMLElement>('li')];
      termObserver = new IntersectionObserver(
        ([en], ob) => {
          if (!en?.isIntersecting) return;
          ob.disconnect();
          if (still) {
            tools.forEach((t) => t.classList.add('on'));
            return;
          }
          const show = (el: HTMLElement | undefined, ms: number) => {
            if (!el) return;
            const id = window.setTimeout(
              () => el.classList.add(el.tagName === 'P' ? 'shown' : 'on'),
              ms,
            );
            termTimers.push(id);
          };
          const seq: Array<[HTMLElement | undefined, number]> = [
            [lines[0], 200],
            [tools[0], 900],
            [tools[1], 1400],
            [tools[2], 1900],
            [lines[1], 2300],
            [lines[2], 2800],
            [lines[3], 4000],
            [tools[3], 4600],
          ];
          seq.forEach(([el, ms]) => show(el, ms));
        },
        { threshold: 0.6 },
      );
      termObserver.observe(termEl);
    }

    // Card tilt and magnetic buttons (pointer: fine only)
    const cleanupPointerEffects: Array<() => void> = [];
    if (fine && !still && root) {
      root.querySelectorAll<HTMLElement>('.card').forEach((card) => {
        const onMove = (e: PointerEvent) => {
          const r = card.getBoundingClientRect();
          card.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 9}deg`);
          card.style.setProperty('--rx', `${(0.5 - (e.clientY - r.top) / r.height) * 9}deg`);
        };
        const onLeave = () => {
          card.style.setProperty('--rx', '0deg');
          card.style.setProperty('--ry', '0deg');
        };
        card.addEventListener('pointermove', onMove);
        card.addEventListener('pointerleave', onLeave);
        cleanupPointerEffects.push(() => {
          card.removeEventListener('pointermove', onMove);
          card.removeEventListener('pointerleave', onLeave);
        });
      });

      root.querySelectorAll<HTMLElement>('.magnet').forEach((btn) => {
        const onMove = (e: PointerEvent) => {
          const r = btn.getBoundingClientRect();
          btn.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.18}px, ${(e.clientY - r.top - r.height / 2) * 0.3}px)`;
        };
        const onLeave = () => {
          btn.style.transform = '';
        };
        btn.addEventListener('pointermove', onMove);
        btn.addEventListener('pointerleave', onLeave);
        cleanupPointerEffects.push(() => {
          btn.removeEventListener('pointermove', onMove);
          btn.removeEventListener('pointerleave', onLeave);
        });
      });
    }

    return () => {
      window.removeEventListener('scroll', onScroll);
      stopAutoSwap();
      if (hero) hero.removeEventListener('pointermove', onHeroPointerMove);
      if (onResize) window.removeEventListener('resize', onResize);
      if (rafId) window.cancelAnimationFrame(rafId);
      spiceObserver?.disconnect();
      if (typeTimer !== null) window.clearTimeout(typeTimer);
      seenObserver.disconnect();
      stepsObserver.disconnect();
      termObserver?.disconnect();
      termTimers.forEach((id) => window.clearTimeout(id));
      cleanupPointerEffects.forEach((fn) => fn());
    };
  }, []);

  const activeDish = DISHES[currentDish];

  return (
    <div ref={rootRef} className="landing-page js">
      <header ref={navRef} className={`nav${solidNav ? ' solid' : ''}`} id="nav">
        <a className="logo" href="#top">
          Twiggy <span>Genie</span>
        </a>
        <div>
          <Link className="btn light" to="/login">
            Log in
          </Link>
          <Link className="btn" to="/signup">
            Sign up
          </Link>
        </div>
      </header>

      <main id="top">
        <section ref={heroRef} className="hero" id="hero">
          <canvas ref={spiceRef} id="spice" aria-hidden="true" />
          <div className="wrap hero-grid">
            <div className="hero-copy">
              <h1 id="headline">
                {HEADLINE_WORDS.map((word, idx) => (
                  <React.Fragment key={word}>
                    <span className="w" style={{ animationDelay: `${0.15 + idx * 0.07}s` }}>
                      {word}
                    </span>
                    {idx < HEADLINE_WORDS.length - 1 ? ' ' : ''}
                  </React.Fragment>
                ))}
              </h1>
              <p className="lead">
                Order by typing or talking, in English or Hinglish. Your diet and allergies are checked before anything reaches your cart.
              </p>
              <form className="wish" id="wishForm" onSubmit={handleWishSubmit}>
                <input
                  ref={inputRef}
                  id="wish"
                  aria-label="What do you want to eat?"
                  maxLength={200}
                  autoComplete="off"
                  value={wishValue}
                  onChange={(e) => setWishValue(e.target.value)}
                  placeholder={placeholder}
                />
                <button
                  type="button"
                  className={`mic${micLive ? ' live' : ''}`}
                  id="mic"
                  aria-label="Speak your order"
                  hidden={!micSupported}
                  onClick={handleMicClick}
                >
                  <svg viewBox="0 0 24 24">
                    <rect x="9" y="3" width="6" height="11" rx="3" />
                    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
                  </svg>
                </button>
                <button type="submit" className="go" aria-label="Ask Genie">
                  <svg viewBox="0 0 24 24">
                    <circle cx="11" cy="11" r="6" />
                    <path d="m16 16 4 4" />
                  </svg>
                </button>
              </form>
              <Link className="btn big magnet" to="/signup">
                Start ordering
              </Link>
            </div>

            <div ref={stageRef} className="stage" id="stage">
              <div className="glow" />
              <div className="genie" id="genie">
                <img
                  className={`pose${currentDish === 'biryani' ? ' on' : ''}`}
                  data-dish="biryani"
                  src="/landing/assets/genie/biryani.webp"
                  alt="Genie rising from a brass lamp, holding a bowl of biryani"
                />
                <img
                  className={`pose${currentDish === 'paneer' ? ' on' : ''}`}
                  data-dish="paneer"
                  src="/landing/assets/genie/paneer.webp"
                  alt="Genie holding paneer butter masala"
                />
                <img
                  className={`pose${currentDish === 'dosa' ? ' on' : ''}`}
                  data-dish="dosa"
                  src="/landing/assets/genie/dosa.webp"
                  alt="Genie holding a masala dosa"
                />
                <img
                  className={`pose${currentDish === 'dal' ? ' on' : ''}`}
                  data-dish="dal"
                  src="/landing/assets/genie/dal.webp"
                  alt="Genie holding dal makhani"
                />
                <div ref={puffRef} className="puff" id="puff" />
              </div>

              <p ref={bubbleRef} className="bubble" id="bubble" aria-live="off">
                <img id="thumb" src={`/landing/assets/food/${currentDish}.webp`} alt="" />
                <b>{activeDish.name}</b>
                <span>₹{activeDish.price}</span>
              </p>

              <div className="orbit" role="group" aria-label="Choose the dish Genie holds">
                {DISH_ORDER.map((id, idx) => (
                  <button
                    key={id}
                    type="button"
                    className={`orb o${idx + 1}${currentDish === id ? ' on' : ''}`}
                    data-pick={id}
                    aria-label={DISHES[id].name}
                    onClick={() => handleOrbClick(id)}
                  >
                    <img src={`/landing/assets/food/${id}.webp`} alt="" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="how wrap">
          <h2 className="reveal">How it works</h2>
          <div className="how-grid">
            <ol className="steps">
              <li className="step on" data-step="0">
                <h3>Say it</h3>
                <p>Name a dish, a budget or a time. Genie asks one question if it needs to.</p>
              </li>
              <li className="step" data-step="1">
                <h3>Check it</h3>
                <p>You see the dishes, the total, the address and the arrival time.</p>
              </li>
              <li className="step" data-step="2">
                <h3>Say yes</h3>
                <p>Nothing is ordered until you approve. Then track it live.</p>
              </li>
            </ol>

            <div ref={screenRef} className="screen" id="screen" data-step="0" aria-hidden="true">
              <div className="scene s0">
                <p className="msg me">Something spicy under ₹300, no peanuts</p>
                <p className="msg">Paneer Butter Masala fits. Shall I add it?</p>
              </div>
              <div className="scene s1">
                <img src="/landing/assets/food/paneer.webp" alt="" />
                <p className="line">
                  <span>Paneer Butter Masala</span>
                  <b>₹249</b>
                </p>
                <p className="line">
                  <span>Home</span>
                  <span>about 30 min</span>
                </p>
                <p className="ticks">
                  <i>✓ Vegetarian</i>
                  <i>✓ No peanuts</i>
                  <i>✓ Under ₹300</i>
                </p>
              </div>
              <div className="scene s2">
                <p className="msg me">yes</p>
                <ul className="track">
                  <li>Placed</li>
                  <li>Accepted</li>
                  <li>Preparing</li>
                  <li>Out for delivery</li>
                  <li>Delivered</li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section className="dishes wrap">
          <h2 className="reveal">Popular dishes</h2>
          <div className="cards">
            {CARD_ORDER.map((dish) => (
              <article key={dish.id} className="card reveal">
                <button
                  type="button"
                  className="photo"
                  data-show={dish.id}
                  aria-label={`Show Genie holding ${dish.name}`}
                  onClick={() => handleCardPhotoClick(dish.id)}
                >
                  <img src={`/landing/assets/food/${dish.id}.webp`} alt={dish.name} />
                </button>
                <h3>
                  <i className="veg" />
                  {dish.name}
                </h3>
                <p>
                  <b>₹{dish.price}</b>
                  <Link className="btn small" to="/login">
                    Log in to order
                  </Link>
                </p>
              </article>
            ))}
          </div>
        </section>

        <section className="mcp" id="mcp">
          <div className="wrap mcp-grid">
            <div className="reveal">
              <h2>Order from your own AI assistant</h2>
              <p>Connect Claude, Cursor or any MCP client to Twiggy with your personal token.</p>
              <Link className="more" to="/connect">
                View MCP setup <span>→</span>
              </Link>
            </div>
            <div>
              <div ref={termRef} className="term" id="term">
                <p data-who="you">You: order a veg biryani for me</p>
                <p data-who="ai">Assistant: ₹279, about 30 minutes.</p>
                <p data-who="ai">Shall I place it?</p>
                <p data-who="you" className="yes">
                  You: yes
                </p>
              </div>
              <ul ref={toolsRef} className="tools" id="tools">
                <li>search_restaurants</li>
                <li>add_to_cart</li>
                <li>preview_order</li>
                <li>place_order</li>
              </ul>
            </div>
          </div>
        </section>

        <section className="end">
          <img
            className="end-genie reveal"
            src="/landing/assets/genie/dosa.webp"
            alt=""
            loading="lazy"
          />
          <h2 className="reveal">Hungry?</h2>
          <Link className="btn big magnet" to="/signup">
            Create your account
          </Link>
        </section>
      </main>

      <footer className="wrap">
        <p>Twiggy Genie, ordering in 6 cities</p>
        <p>Allergen details come from restaurants. For a severe allergy, check with them.</p>
      </footer>
    </div>
  );
}
