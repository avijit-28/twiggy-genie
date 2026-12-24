import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowUp,
  Mic,
  MicOff,
  RotateCcw,
  ShieldCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CartPanel } from '../components/CartPanel';
import { Layout } from '../components/Layout';
import { apiFetch, streamChat, type OrderConfirmation } from '../lib/api';
import { useAuth } from '../lib/auth';

interface ToolStep {
  name: string;
  ok?: boolean;
  summary?: string;
  ms?: number;
}

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  tools?: ToolStep[];
  preview?: OrderConfirmation;
  order?: { order_id: string; status: string; total: number; eta_min: number };
}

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

export function GeniePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { cart, setCart, refreshCart } = useAuth();
  const [sessionId, setSessionId] = useState<string | undefined>(() => {
    return sessionStorage.getItem('twiggy_genie_session') ?? undefined;
  });
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activePreview, setActivePreview] = useState<OrderConfirmation | null>(null);
  const [countdownSec, setCountdownSec] = useState<number | null>(null);

  const [listening, setListening] = useState(false);
  const [autoSendVoice, setAutoSendVoice] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const initialQuerySent = useRef(false);

  useEffect(() => {
    let active = true;
    async function loadExistingSession() {
      try {
        let targetId = sessionStorage.getItem('twiggy_genie_session') ?? undefined;
        if (!targetId) {
          const list = await apiFetch<{ sessions: Array<{ id: string }> }>('/api/chat/sessions');
          targetId = list.sessions[0]?.id;
        }
        if (!targetId || !active) return;

        const data = await apiFetch<{
          session: { id: string };
          messages: Array<{
            id: string;
            role: 'user' | 'assistant';
            text: string;
            toolCalls?: Array<{ name: string; ok: boolean; summary: string }>;
          }>;
        }>(`/api/chat/sessions/${targetId}`);

        if (!active) return;
        setSessionId(data.session.id);
        sessionStorage.setItem('twiggy_genie_session', data.session.id);
        setTurns(
          data.messages.map((m) => ({
            id: m.id,
            role: m.role,
            text: m.text,
            tools: m.toolCalls?.map((tc) => ({
              name: tc.name,
              ok: tc.ok,
              summary: tc.summary,
            })),
          })),
        );
      } catch {
        // Ignore if no previous session or expired
      } finally {
        if (active) setLoadingHistory(false);
      }
    }
    void loadExistingSession();
    return () => {
      active = false;
    };
  }, []);

  function startNewChat() {
    sessionStorage.removeItem('twiggy_genie_session');
    setSessionId(undefined);
    setTurns([]);
    setActivePreview(null);
    setError(null);
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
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
    const clean = text.trim();
    if (!clean || streaming) return;

    setError(null);
    setStreaming(true);
    setInput('');

    const userId = `u-${Date.now()}`;
    const assistantId = `a-${Date.now() + 1}`;
    setTurns((prev) => [
      ...prev,
      { id: userId, role: 'user', text: clean },
      { id: assistantId, role: 'assistant', text: '', tools: [] },
    ]);

    let finalReplyText = '';

    try {
      await streamChat(
        {
          session_id: sessionId,
          message: clean,
          consent_action: consentAction,
        },
        {
          onSession: (sid) => {
            setSessionId(sid);
            sessionStorage.setItem('twiggy_genie_session', sid);
          },
          onTextDelta: (delta) => {
            finalReplyText += delta;
            setTurns((prev) =>
              prev.map((t) => (t.id === assistantId ? { ...t, text: t.text + delta } : t)),
            );
          },
          onToolStart: ({ name }) => {
            setTurns((prev) =>
              prev.map((t) =>
                t.id === assistantId
                  ? { ...t, tools: [...(t.tools ?? []), { name }] }
                  : t,
              ),
            );
          },
          onToolEnd: ({ name, ok, summary, ms }) => {
            setTurns((prev) =>
              prev.map((t) => {
                if (t.id !== assistantId) return t;
                const tools = [...(t.tools ?? [])];
                const idx = tools.findLastIndex((x) => x.name === name && x.ok === undefined);
                if (idx >= 0) {
                  tools[idx] = { name, ok, summary, ms };
                } else {
                  tools.push({ name, ok, summary, ms });
                }
                return { ...t, tools };
              }),
            );
          },
          onCart: (nextCart) => {
            setCart(nextCart);
          },
          onPreview: (conf) => {
            setActivePreview(conf);
            setTurns((prev) =>
              prev.map((t) => (t.id === assistantId ? { ...t, preview: conf } : t)),
            );
          },
          onOrder: (ord) => {
            setActivePreview(null);
            void refreshCart();
            setTurns((prev) =>
              prev.map((t) => (t.id === assistantId ? { ...t, order: ord } : t)),
            );
          },
          onError: (err) => {
            setError(err.message);
          },
          onDone: () => {
            if (speakReplies && finalReplyText && 'speechSynthesis' in window) {
              window.speechSynthesis.cancel();
              const utter = new SpeechSynthesisUtterance(finalReplyText);
              utter.lang = 'en-IN';
              window.speechSynthesis.speak(utter);
            }
          },
        },
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reach Genie');
    } finally {
      setStreaming(false);
    }
  }

  useEffect(() => {
    const q = searchParams.get('q');
    const voice = searchParams.get('voice');
    if (q && !initialQuerySent.current) {
      initialQuerySent.current = true;
      setSearchParams({}, { replace: true });
      void sendMessage(q);
    } else if (voice === '1' && !initialQuerySent.current) {
      initialQuerySent.current = true;
      setSearchParams({}, { replace: true });
      toggleMic();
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

  return (
    <Layout>
      <div className="max-w-[1280px] mx-auto px-2.5 sm:px-4 lg:px-8 py-2 sm:py-6 grid lg:grid-cols-[1fr_340px] gap-2.5 lg:gap-6 items-start">
        {/* Compact Mobile Cart Bar */}
        {cart && cart.items.length > 0 && (
          <div className="lg:hidden rounded-2xl bg-white border border-[#F0E3D8] px-4 py-2.5 flex items-center justify-between gap-3 shadow-sm">
            <div className="min-w-0 text-xs">
              <div className="font-semibold text-[#1F1512] truncate">
                {cart.items.reduce((s, i) => s + i.quantity, 0)} item(s) ·{' '}
                <span className="text-[#F4600C]">₹{cart.total}</span>
              </div>
              <div className="text-[11px] text-[#75665F] truncate">{cart.restaurant?.name}</div>
            </div>
            <Link
              to="/confirm"
              className="rounded-full bg-[#F4600C] px-4 py-1.5 text-xs font-semibold text-white shrink-0"
            >
              Review order
            </Link>
          </div>
        )}

        {/* Dark Genie Chat Container (02-genie-chat.png) */}
        <section
          className={`min-w-0 w-full rounded-2xl sm:rounded-3xl bg-[#1B1411] text-[#FFF8F1] ${
            cart && cart.items.length > 0
              ? 'h-[calc(100dvh-194px)]'
              : 'h-[calc(100dvh-134px)]'
          } lg:h-[calc(100vh-140px)] min-h-[420px] flex flex-col justify-between p-3.5 sm:p-5 lg:p-6 shadow-sm overflow-hidden`}
        >
          {/* Subtle voice & new chat controls */}
          <div className="flex items-center justify-between gap-3 pb-2 text-[11px] text-[#E7D8CD]/70">
            <button
              type="button"
              onClick={startNewChat}
              className="inline-flex items-center gap-1 hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
              <span>New chat</span>
            </button>
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSendVoice}
                  onChange={(e) => setAutoSendVoice(e.target.checked)}
                  className="accent-[#F4600C]"
                />
                Auto-send voice
              </label>
              <button
                type="button"
                onClick={() => setSpeakReplies((v) => !v)}
                aria-label={speakReplies ? 'Mute voice replies' : 'Speak voice replies'}
                className="hover:text-white"
              >
                {speakReplies ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          {/* Listening Overlay (15-voice.png) OR Chat Messages */}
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
            <div aria-live="polite" className="flex-1 overflow-y-auto space-y-4 pr-1">
              {!loadingHistory && turns.length === 0 && (
                <div className="rounded-2xl bg-[#2E2522] p-5 text-sm text-[#E7D8CD] space-y-3">
                  <p className="font-medium text-white">
                    Ask me for anything — English or Hinglish. I check your diet, allergies, and budget before adding to cart.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {[
                      'Order something spicy under ₹300, veg, within 30 minutes',
                      'Order my usual',
                      'Kuch meetha dikhao',
                    ].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => void sendMessage(s)}
                        className="rounded-full border border-[#FFF8F1]/15 bg-[#1B1411] px-3.5 py-1.5 text-xs hover:border-[#F4600C]"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {turns.map((turn) => (
                <div
                  key={turn.id}
                  className={`flex flex-col animate-msg-in ${
                    turn.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  {turn.role === 'user' ? (
                    <div className="max-w-[82%] rounded-2xl bg-[#FFF8F1] text-[#1F1512] px-4 py-2.5 text-xs sm:text-sm font-medium shadow-sm">
                      {turn.text}
                    </div>
                  ) : (
                    <div className="max-w-[90%] space-y-2.5">
                      {turn.text ? (
                        <div className="rounded-2xl bg-[#2E2522] px-4 py-3 text-xs sm:text-sm text-[#FFF8F1] whitespace-pre-wrap leading-relaxed">
                          {turn.text}
                        </div>
                      ) : streaming ? (
                        <div className="rounded-2xl bg-[#2E2522] px-4 py-3 text-xs sm:text-sm text-[#E7D8CD] inline-flex items-center gap-2">
                          <span className="inline-flex gap-1">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#F4600C] animate-bounce [animation-delay:-0.2s]" />
                            <span className="h-1.5 w-1.5 rounded-full bg-[#F4600C] animate-bounce [animation-delay:-0.1s]" />
                            <span className="h-1.5 w-1.5 rounded-full bg-[#F4600C] animate-bounce" />
                          </span>
                          <span>Thinking...</span>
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
                                className="rounded-full bg-[#F4600C] px-5 py-2 text-xs font-semibold text-white hover:bg-[#d95308] disabled:opacity-50"
                              >
                                Place ₹{turn.preview.total} order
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

                      {turn.order && (
                        <div className="rounded-2xl bg-[#1E8E4A]/20 border border-[#1E8E4A]/40 p-4 text-xs sm:text-sm text-[#FFF8F1] flex items-center justify-between gap-3">
                          <div>
                            <div className="font-semibold text-[#6EE79E]">Order Placed!</div>
                            <div className="text-xs text-[#E7D8CD]">
                              ₹{turn.order.total} · ETA {turn.order.eta_min} min
                            </div>
                          </div>
                          <Link
                            to={`/orders/${turn.order.order_id}`}
                            className="rounded-full bg-[#1E8E4A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#18763d]"
                          >
                            Track order →
                          </Link>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
              <div ref={bottomRef} />
            </div>
          )}

          {error && (
            <div className="mt-2 rounded-xl bg-red-900/60 border border-red-500/40 px-3.5 py-2 text-xs text-red-100">
              {error}
            </div>
          )}

          {/* White Pill Input Bar inside Dark Chat (02-genie-chat.png) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="mt-3 sm:mt-4 rounded-full bg-white p-1.5 pl-4 flex items-center gap-1.5 min-w-0 w-full"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={streaming}
              maxLength={2000}
              placeholder='Ask anything, or "make it two"'
              className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-[#1F1512] placeholder:text-[#75665F] focus:outline-none"
            />
            <button
              type="button"
              onClick={toggleMic}
              aria-label={listening ? 'Stop voice input' : 'Start voice input'}
              className="p-2 text-[#F4600C] hover:opacity-80 shrink-0"
            >
              <Mic className="h-4 w-4" />
            </button>
            <button
              type="submit"
              disabled={streaming || !input.trim()}
              aria-label="Send message"
              className="h-9 w-9 rounded-full bg-[#F4600C] text-white flex items-center justify-center hover:bg-[#d95308] disabled:opacity-40 shrink-0"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          </form>
        </section>

        {/* Right Live Cart Card (desktop) */}
        <aside className="hidden lg:block lg:sticky lg:top-24">
          <CartPanel
            title="Live cart"
            ctaLabel="Review order"
            onCtaClick={() => navigate('/confirm')}
          />
        </aside>
      </div>
    </Layout>
  );
}
