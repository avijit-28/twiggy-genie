import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowUp,
  Mic,
  MicOff,
  ShieldCheck,
} from 'lucide-react';
import { CartPanel } from '../components/CartPanel';
import { Layout } from '../components/Layout';
import { apiFetch, formatOrderStatus } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useGenieChat } from '../lib/genieChat';
import { getIstMealContext } from '../lib/mealTime';
import './appPages.css';

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const ORDER_STEPS = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'] as const;

function renderInlineMarkdown(text: string): React.ReactNode {
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|https?:\/\/[^\s)]+|\/group\/[a-zA-Z0-9]+)/g;
  const parts = text.split(tokenRegex);
  if (parts.length === 1) return text;
  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-[#1B1411] px-1.5 py-0.5 font-mono text-[0.9em] text-[#FFAD7A]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (/^https?:\/\/[^\s)]+$/.test(part)) {
      return (
        <a
          key={idx}
          href={part}
          className="text-[#F4600C] underline break-all hover:text-[#ff7a33]"
        >
          {part}
        </a>
      );
    }
    if (/^\/group\/[a-zA-Z0-9]+$/.test(part)) {
      return (
        <Link
          key={idx}
          to={part}
          className="text-[#F4600C] underline break-all hover:text-[#ff7a33]"
        >
          {`${window.location.origin}${part}`}
        </Link>
      );
    }
    return part;
  });
}

function renderChatText(text: string): React.ReactNode {
  const lines = text.split(/\r?\n/);
  return (
    <div className="space-y-1.5">
      {lines.map((line, lineIdx) => {
        const bulletMatch = line.match(/^\s*[-*]\s+(.*)$/);
        if (bulletMatch) {
          return (
            <div key={lineIdx} className="flex items-start gap-2 pl-1">
              <span className="text-[#F4600C] font-bold leading-relaxed">•</span>
              <span className="flex-1">{renderInlineMarkdown(bulletMatch[1] ?? '')}</span>
            </div>
          );
        }
        if (line.trim() === '') {
          return <div key={lineIdx} className="h-1" />;
        }
        return <div key={lineIdx}>{renderInlineMarkdown(line)}</div>;
      })}
    </div>
  );
}

function LiveOrderBubble({
  order,
}: {
  order: { order_id: string; status: string; total: number; eta_min: number };
}) {
  const [status, setStatus] = useState(order.status);

  useEffect(() => {
    const es = new EventSource(`/api/orders/${order.order_id}/events`, {
      withCredentials: true,
    });
    es.addEventListener('status', (ev) => {
      try {
        const data = JSON.parse((ev as MessageEvent).data) as { status?: string };
        if (data.status) {
          setStatus(data.status);
          if (data.status === 'DELIVERED' || data.status === 'CANCELLED') {
            es.close();
          }
        }
      } catch {
        // Ignore malformed event
      }
    });
    return () => es.close();
  }, [order.order_id]);

  const currentIdx = ORDER_STEPS.indexOf(status as (typeof ORDER_STEPS)[number]);
  const isCancelled = status === 'CANCELLED';

  return (
    <div className="rounded-2xl bg-[#1E8E4A]/15 border border-[#1E8E4A]/40 p-4 text-xs sm:text-sm text-[#FFF8F1] space-y-3 w-full max-w-md">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="font-semibold text-[#6EE79E]">
            {isCancelled ? 'Order Cancelled' : `Order ${formatOrderStatus(status)}`}
          </div>
          <div className="text-xs text-[#E7D8CD]">
            ₹{order.total} · ETA {order.eta_min} min
          </div>
        </div>
        <Link
          to={`/orders/${order.order_id}`}
          className="rounded-full bg-[#1E8E4A] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#18763d] shrink-0"
        >
          Track order →
        </Link>
      </div>

      {!isCancelled && (
        <div className="grid grid-cols-5 gap-1.5 pt-1">
          {ORDER_STEPS.map((step, idx) => {
            const done = currentIdx >= idx;
            const active = currentIdx === idx && status !== 'DELIVERED';
            return (
              <div key={step} className="space-y-1">
                <div
                  className={`h-1.5 rounded-full transition-colors ${
                    done ? 'bg-[#6EE79E]' : 'bg-[#FFF8F1]/15'
                  } ${active ? 'animate-pulse' : ''}`}
                />
                <div className="text-[10px] text-center text-[#E7D8CD]/80 truncate">
                  {formatOrderStatus(step)}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function GeniePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { cart } = useAuth();
  const {
    turns,
    loadingHistory,
    streaming,
    error,
    activePreview,
    usuals,
    sendMessage: sendGenieMessage,
    startNewChat,
    setError,
  } = useGenieChat();
  const [input, setInput] = useState('');
  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  const meal = getIstMealContext();

  const [listening, setListening] = useState(false);
  const [autoSendVoice, setAutoSendVoice] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(false);
  const [liveOpen, setLiveOpen] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const initialQuerySent = useRef(false);

  function stopSpeaking() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  async function speakReply(replyText: string) {
    stopSpeaking();
    try {
      const res = await fetch('/api/chat/tts', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: replyText.slice(0, 1200) }),
      });
      if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      audioUrlRef.current = url;
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => {
        if (audioUrlRef.current === url) {
          URL.revokeObjectURL(url);
          audioUrlRef.current = null;
        }
      };
      await audio.play();
    } catch {
      if ('speechSynthesis' in window) {
        const utter = new SpeechSynthesisUtterance(replyText);
        utter.lang = 'en-IN';
        const voices = window.speechSynthesis.getVoices();
        const preferred =
          voices.find((v) => /Prabhat|Madhur|Rishi|Male/i.test(v.name) && /en-IN|hi-IN|en-GB/i.test(v.lang)) ??
          voices.find((v) => /en-IN/i.test(v.lang));
        if (preferred) utter.voice = preferred;
        window.speechSynthesis.speak(utter);
      }
    }
  }

  useEffect(() => {
    return () => stopSpeaking();
  }, []);

  useEffect(() => {
    const el = messagesContainerRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [turns, streaming]);

  useEffect(() => {
    if (!activePreview) {
      setCountdownSec(null);
      return;
    }
    const update = () => {
      const diff = Math.max(
        0,
        Math.floor((new Date(activePreview.expires_at).getTime() - Date.now()) / 1000),
      );
      setCountdownSec(diff);
    };
    update();
    const t = setInterval(update, 1000);
    return () => clearInterval(t);
  }, [activePreview]);

  async function sendMessage(
    text: string,
    consentAction?: 'place_order' | 'confirm_high_value',
  ) {
    if (!text.trim() || streaming) return;
    setInput('');
    await sendGenieMessage(text, consentAction, (finalReplyText) => {
      if (speakReplies && finalReplyText) {
        void speakReply(finalReplyText);
      }
    });
  }

  useEffect(() => {
    const q = searchParams.get('q');
    const voice = searchParams.get('voice');
    if (q && !initialQuerySent.current) {
      initialQuerySent.current = true;
      try {
        sessionStorage.removeItem('wish');
      } catch {
        // ignore
      }
      setSearchParams({}, { replace: true });
      void sendMessage(q);
    } else if (voice === '1' && !initialQuerySent.current) {
      initialQuerySent.current = true;
      setSearchParams({}, { replace: true });
      toggleMic();
    } else if (!initialQuerySent.current) {
      try {
        const savedWish = sessionStorage.getItem('wish');
        if (savedWish && savedWish.trim()) {
          initialQuerySent.current = true;
          sessionStorage.removeItem('wish');
          void sendMessage(savedWish.trim());
        }
      } catch {
        // ignore
      }
    }
  }, [searchParams, setSearchParams]);

  function toggleMic() {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Rec = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!Rec) {
      setError('Speech recognition is not supported in this browser. Try Chrome.');
      return;
    }

    const rec = new Rec();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (ev) => {
      const transcript = ev.results[0]?.[0]?.transcript ?? '';
      if (transcript) {
        if (autoSendVoice) {
          void sendMessage(transcript);
        } else {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  }

  const cartCount = cart?.items.reduce((s, i) => s + i.quantity, 0) ?? 0;

  return (
    <Layout>
      <div className="app-page">
        <div className="wrap chat-page">
          <h1 className="sr">Chat with Genie</h1>

          <section className="chat" aria-label="Chat">
            <header className="chat-head">
              <span className="face" />
              <p>
                <b>Genie</b>
                <small id="mood">
                  {streaming ? 'Thinking…' : listening ? 'Listening…' : `${meal.label} · Safe AI ordering`}
                </small>
              </p>
              <label className="auto">
                <input
                  type="checkbox"
                  checked={autoSendVoice}
                  onChange={(e) => setAutoSendVoice(e.target.checked)}
                />{' '}
                Auto-send voice
              </label>
              <button
                type="button"
                className="ghost"
                aria-pressed={speakReplies}
                onClick={() => {
                  setSpeakReplies((v) => {
                    if (v) stopSpeaking();
                    return !v;
                  });
                }}
              >
                {speakReplies ? 'Sound on' : 'Sound off'}
              </button>
              <button type="button" className="ghost" onClick={startNewChat}>
                New chat
              </button>
            </header>

            {listening ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center space-y-5 px-4">
                <div className="flex items-end gap-1.5 h-16">
                  {[30, 55, 85, 100, 70, 95, 60, 80, 40].map((h, idx) => (
                    <span
                      key={idx}
                      className="w-2 rounded-full bg-[#F4600C] animate-pulse"
                      style={{ height: `${h}%` }}
                    />
                  ))}
                </div>
                <div className="space-y-1">
                  <div className="font-serif-brand text-xl text-white">
                    &ldquo;Kuch teekha mangwao, 300 ke andar&rdquo;
                  </div>
                  <p className="text-xs text-[#E7D8CD]/75">
                    Listening. Check the words before you send.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={toggleMic}
                  aria-label="Stop listening"
                  className="h-14 w-14 rounded-full bg-[#F4600C] text-white flex items-center justify-center hover:bg-[#d95308] shadow-lg"
                >
                  <MicOff className="h-6 w-6" />
                </button>
              </div>
            ) : (
              <div
                ref={messagesContainerRef}
                role="log"
                aria-live="polite"
                tabIndex={0}
                className="log"
              >
                {!loadingHistory && turns.length === 0 && (
                  <div className="msg bot">
                    <p className="font-semibold text-white mb-1">{meal.greeting}.</p>
                    <p className="text-xs sm:text-sm text-[#E7D8CD]">
                      Ask in English or Hinglish — your diet, allergies, and budget are always
                      checked.
                    </p>
                  </div>
                )}

                {turns.map((turn) => (
                  <React.Fragment key={turn.id}>
                    {turn.role === 'user' ? (
                      <div className="msg me">{turn.text}</div>
                    ) : (
                      <div className="msg bot space-y-2.5">
                        {turn.text ? (
                          <div className="text-xs sm:text-sm text-[#FFF8F1] leading-relaxed">
                            {renderChatText(turn.text)}
                          </div>
                        ) : streaming ? (
                          <div className="typing" aria-label="Thinking">
                            <i />
                            <i />
                            <i />
                          </div>
                        ) : null}

                        {turn.preview && (
                          <div
                            className={`rounded-2xl bg-[#FFF8F1] text-[#1F1512] p-4 space-y-3 border-2 ${
                              turn.preview.requires_high_value_confirm
                                ? 'border-[#F4600C]'
                                : 'border-[#F0E3D8]'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1E8E4A]">
                                <ShieldCheck className="h-4 w-4" />
                                <span>
                                  {turn.preview.requires_high_value_confirm
                                    ? `This order is ₹${turn.preview.total}`
                                    : `Preview · ${turn.preview.restaurant.name}`}
                                </span>
                              </div>
                              {countdownSec !== null && (
                                <span className="text-xs font-medium text-[#F4600C]">
                                  {Math.floor(countdownSec / 60)}:
                                  {String(countdownSec % 60).padStart(2, '0')}
                                </span>
                              )}
                            </div>

                            <ul className="text-xs space-y-1">
                              {turn.preview.items.map((item) => (
                                <li key={item.dish_id} className="flex justify-between">
                                  <span>
                                    {item.quantity}× {item.name}
                                  </span>
                                  <span className="font-semibold">₹{item.line_total}</span>
                                </li>
                              ))}
                            </ul>

                            {turn.preview.requires_high_value_confirm && (
                              <p className="text-xs text-[#75665F]">
                                It is above ₹2,000, so please confirm once more.
                              </p>
                            )}

                            {activePreview?.confirmation_id === turn.preview.confirmation_id && (
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  disabled={streaming}
                                  onClick={() =>
                                    void sendMessage('Yes, place the order', 'place_order')
                                  }
                                  className="rounded-full bg-[#F4600C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d95308] disabled:opacity-50"
                                >
                                  Place ₹{turn.preview.total} (COD)
                                </button>
                                <button
                                  type="button"
                                  disabled={streaming}
                                  onClick={() =>
                                    void sendMessage(
                                      'Yes, place the order using my wallet',
                                      'place_order',
                                    )
                                  }
                                  className="rounded-full bg-[#1E8E4A] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                                >
                                  Pay via Wallet
                                </button>
                                <button
                                  type="button"
                                  disabled={streaming}
                                  onClick={() =>
                                    void sendMessage(
                                      'Yes, place the order using direct UPI',
                                      'place_order',
                                    )
                                  }
                                  className="rounded-full border border-[#1F1512] px-4 py-2 text-xs font-semibold text-[#1F1512] hover:bg-[#FFF8F1] disabled:opacity-50"
                                >
                                  Direct UPI
                                </button>
                                <Link
                                  to="/cart"
                                  className="rounded-full border border-[#F4600C] px-4 py-2 text-xs font-semibold text-[#F4600C]"
                                >
                                  Change order
                                </Link>
                              </div>
                            )}
                          </div>
                        )}

                        {turn.order && <LiveOrderBubble order={turn.order} />}
                      </div>
                    )}
                  </React.Fragment>
                ))}
              </div>
            )}

            {error && (
              <div className="rounded-xl bg-red-900/60 border border-red-500/40 px-3.5 py-2 text-xs text-red-100">
                {error}
              </div>
            )}

            {!streaming && (
              <div className="suggest">
                {usuals[0] && (
                  <button
                    type="button"
                    className="suggestion"
                    onClick={() =>
                      void sendMessage(`Order my usual from ${usuals[0]!.restaurant_name}`)
                    }
                  >
                    Order my usual (₹{usuals[0].total})
                  </button>
                )}
                {meal.suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className="suggestion"
                    onClick={() => void sendMessage(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            <form
              className="composer"
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(input);
              }}
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={streaming}
                maxLength={2000}
                placeholder='Ask Genie or "make it two"'
                aria-label="Message Genie"
              />
              <button
                type="button"
                onClick={toggleMic}
                aria-label={listening ? 'Stop voice input' : 'Speak'}
                className={`round${listening ? ' live' : ''}`}
              >
                <Mic className="h-4 w-4" />
              </button>
              <button
                type="submit"
                disabled={streaming || !input.trim()}
                aria-label="Send"
                className="round send"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            </form>
          </section>

          <aside className={`panel live${liveOpen ? ' open' : ''}`} aria-label="Live cart">
            <div className="live-head">
              <button
                type="button"
                className="live-toggle"
                aria-expanded={liveOpen}
                onClick={() => setLiveOpen((v) => !v)}
              >
                {cartCount > 0
                  ? `${cartCount} item(s) · ₹${cart?.total ?? 0} ${liveOpen ? '▲' : '▼'}`
                  : `Live cart ${liveOpen ? '▲' : '▼'}`}
              </button>
              <h2>Live cart</h2>
              <button
                type="button"
                className="chip"
                onClick={async () => {
                  try {
                    const res = await apiFetch<{ group_cart: { code: string } }>('/api/group-carts', {
                      method: 'POST',
                    });
                    navigate(`/group/${res.group_cart.code}`);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Could not start group order');
                  }
                }}
              >
                Group order
              </button>
            </div>
            <div className="live-body">
              <CartPanel
                hideHeader
                ctaLabel="Review order"
                onCtaClick={() => navigate('/confirm')}
              />
            </div>
          </aside>
        </div>
      </div>
    </Layout>
  );
}
