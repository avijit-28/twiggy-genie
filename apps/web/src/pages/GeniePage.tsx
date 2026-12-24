import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  Send,
  ShieldCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CartPanel } from '../components/CartPanel';
import { Layout } from '../components/Layout';
import {
  apiFetch,
  streamChat,
  type OrderConfirmation,
} from '../lib/api';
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
  const { setCart, refreshCart, profile } = useAuth();
  const [sessionId, setSessionId] = useState<string | undefined>(undefined);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedMessage, setLastFailedMessage] = useState<string | null>(null);
  const [activePreview, setActivePreview] = useState<OrderConfirmation | null>(null);
  const [highValueStepAsked, setHighValueStepAsked] = useState(false);
  const [countdownSec, setCountdownSec] = useState<number | null>(null);

  // Voice controls
  const [listening, setListening] = useState(false);
  const [autoSendVoice, setAutoSendVoice] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const initialQuerySent = useRef(false);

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
    setLastFailedMessage(null);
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
          onSession: (sid) => setSessionId(sid),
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
            setHighValueStepAsked(false);
            setTurns((prev) =>
              prev.map((t) => (t.id === assistantId ? { ...t, preview: conf } : t)),
            );
          },
          onOrder: (ord) => {
            setActivePreview(null);
            setHighValueStepAsked(false);
            void refreshCart();
            setTurns((prev) =>
              prev.map((t) => (t.id === assistantId ? { ...t, order: ord } : t)),
            );
          },
          onError: (err) => {
            setError(err.message);
            setLastFailedMessage(clean);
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
      setLastFailedMessage(clean);
    } finally {
      setStreaming(false);
    }
  }

  useEffect(() => {
    const q = searchParams.get('q');
    if (q && !initialQuerySent.current) {
      initialQuerySent.current = true;
      setSearchParams({}, { replace: true });
      void sendMessage(q);
      return;
    }

    if (!sessionId && turns.length === 0) {
      let active = true;
      void (async () => {
        try {
          const sRes = await apiFetch<{ sessions: Array<{ id: string }> }>('/api/chat/sessions');
          const latest = sRes.sessions[0];
          if (!latest || !active) return;
          const mRes = await apiFetch<{
            session: { id: string };
            messages: Array<{
              id: string;
              role: 'user' | 'assistant';
              text: string;
              toolCalls?: ToolStep[];
            }>;
          }>(`/api/chat/sessions/${latest.id}`);
          if (!active) return;
          setSessionId(mRes.session.id);
          setTurns(
            mRes.messages.map((m) => ({
              id: m.id,
              role: m.role,
              text: m.text,
              tools: m.toolCalls,
            })),
          );
        } catch {
          // Ignore cold-start session fetch errors
        }
      })();
      return () => {
        active = false;
      };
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
    <Layout
      dark
      rightPanel={
        <CartPanel
          onPreviewRequested={() => void sendMessage('Preview my order')}
        />
      }
    >
      <div className="flex-1 flex flex-col h-[calc(100vh-56px)] lg:h-screen max-w-3xl w-full mx-auto">
        {/* Chat Header */}
        <div className="px-4 lg:px-6 py-3.5 border-b border-[#2E2522] flex items-center justify-between gap-2">
          <div>
            <h1 className="font-serif-brand text-lg text-[#FFF8F1]">Genie Assistant</h1>
            <p className="text-xs text-[#E7D8CD]/75">
              Enforcing {profile?.diet} · {profile?.city} · ₹{profile?.budget}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {turns.length > 0 && (
              <button
                type="button"
                disabled={streaming}
                onClick={() => {
                  setSessionId(undefined);
                  setTurns([]);
                  setActivePreview(null);
                  setHighValueStepAsked(false);
                  setError(null);
                }}
                className="rounded-full bg-[#2E2522] px-3 py-1.5 text-xs text-[#E7D8CD] hover:text-white disabled:opacity-40"
              >
                New chat
              </button>
            )}
            <label className="hidden sm:inline-flex items-center gap-1.5 text-xs text-[#E7D8CD] cursor-pointer">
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
              className="rounded-full bg-[#2E2522] p-2 text-[#E7D8CD] hover:text-white"
            >
              {speakReplies ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Messages */}
        <div
          aria-live="polite"
          className="flex-1 overflow-y-auto px-4 lg:px-6 py-5 space-y-4"
        >
          {turns.length === 0 && (
            <div className="rounded-2xl bg-[#2E2522] p-5 text-sm text-[#E7D8CD] space-y-3">
              <p className="font-medium text-white">
                Hi! Tell me what you feel like eating (English or Hinglish), or ask for your usual.
              </p>
              <div className="flex flex-wrap gap-2">
                {[
                  'Find a quick veg meal under ₹350',
                  'Order my usual',
                  'Kuch spicy paneer dikhao',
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
              className={`flex flex-col ${
                turn.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              {turn.role === 'user' ? (
                <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-[#F4600C] px-4 py-2.5 text-sm text-white">
                  {turn.text}
                </div>
              ) : (
                <div className="max-w-[92%] space-y-2.5">
                  {turn.tools && turn.tools.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {turn.tools.map((tool, i) => (
                        <span
                          key={`${tool.name}-${i}`}
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                            tool.ok === undefined
                              ? 'bg-[#2E2522] text-[#E7D8CD]'
                              : tool.ok
                                ? 'bg-[#1E8E4A]/20 text-[#6EE79E]'
                                : 'bg-red-500/20 text-red-300'
                          }`}
                        >
                          {tool.ok === undefined ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3 w-3" />
                          )}
                          <span>{tool.name}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  {(turn.text || streaming) && (
                    <div className="rounded-2xl rounded-bl-sm bg-[#2E2522] px-4 py-3 text-sm text-[#FFF8F1] whitespace-pre-wrap leading-relaxed">
                      {turn.text || 'Thinking...'}
                    </div>
                  )}

                  {turn.preview && (
                    <div className="rounded-2xl bg-[#FFF8F1] text-[#1F1512] p-4 space-y-3 border border-[#F0E3D8]">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1E8E4A]">
                          <ShieldCheck className="h-4 w-4" />
                          <span>Order Preview · {turn.preview.restaurant.name}</span>
                        </div>
                        {countdownSec !== null && (
                          <span className="text-xs font-medium text-[#75665F]">
                            Expires in {Math.floor(countdownSec / 60)}:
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

                      <div className="pt-2 border-t border-[#F0E3D8] flex items-center justify-between text-sm font-bold">
                        <span>Total · ETA {turn.preview.eta_min} min</span>
                        <span className="text-[#F4600C]">₹{turn.preview.total}</span>
                      </div>

                      {turn.preview.requires_high_value_confirm && (
                        <div className="rounded-xl bg-amber-100 px-3 py-2 text-xs text-amber-900 font-medium">
                          High-value order (&gt; ₹2,000): requires a second explicit yes.
                        </div>
                      )}

                      {activePreview?.confirmation_id === turn.preview.confirmation_id && (
                        <button
                          type="button"
                          disabled={streaming}
                          onClick={() => {
                            if (turn.preview?.requires_high_value_confirm && !highValueStepAsked) {
                              setHighValueStepAsked(true);
                              void sendMessage('Yes', 'place_order');
                            } else {
                              void sendMessage('Yes, confirm and place the order', 'confirm_high_value');
                            }
                          }}
                          className="w-full rounded-full bg-[#F4600C] py-2.5 text-xs font-semibold text-white hover:bg-[#d95308] disabled:opacity-50"
                        >
                          {turn.preview.requires_high_value_confirm && highValueStepAsked
                            ? `Confirm High-Value Order · ₹${turn.preview.total}`
                            : `Place order · ₹${turn.preview.total}`}
                        </button>
                      )}
                    </div>
                  )}

                  {turn.order && (
                    <div className="rounded-2xl bg-[#1E8E4A]/15 border border-[#1E8E4A]/40 p-4 text-sm text-[#FFF8F1] flex items-center justify-between gap-3">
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

        {error && (
          <div className="mx-4 mb-2 rounded-xl bg-red-900/60 border border-red-500/40 px-3.5 py-2 text-xs text-red-100 flex items-center justify-between gap-2">
            <span>{error}</span>
            {lastFailedMessage && !streaming && (
              <button
                type="button"
                onClick={() => void sendMessage(lastFailedMessage)}
                className="rounded-full bg-red-500/30 px-2.5 py-1 font-semibold hover:bg-red-500/50 shrink-0"
              >
                Retry
              </button>
            )}
          </div>
        )}

        {/* Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="p-3 lg:p-4 border-t border-[#2E2522] flex items-center gap-2"
        >
          <button
            type="button"
            onClick={toggleMic}
            aria-label={listening ? 'Stop voice input' : 'Start voice input'}
            className={`rounded-full p-3 transition-colors ${
              listening
                ? 'bg-red-600 text-white animate-pulse'
                : 'bg-[#2E2522] text-[#E7D8CD] hover:text-white'
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={streaming}
            maxLength={2000}
            placeholder={listening ? 'Listening...' : 'Ask Genie anything...'}
            className="flex-1 rounded-full bg-[#2E2522] border border-[#FFF8F1]/10 px-4 py-2.5 text-sm text-white placeholder:text-[#E7D8CD]/50 focus:outline-none focus:ring-2 focus:ring-[#F4600C]"
          />
          <button
            type="submit"
            disabled={streaming || !input.trim()}
            aria-label="Send message"
            className="rounded-full bg-[#F4600C] p-3 text-white hover:bg-[#d95308] disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </Layout>
  );
}
