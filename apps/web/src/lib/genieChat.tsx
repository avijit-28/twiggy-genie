import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  apiFetch,
  streamChat,
  type OrderConfirmation,
  type UsualOrder,
} from './api';
import { useAuth } from './auth';

export interface ToolStep {
  name: string;
  ok?: boolean;
  summary?: string;
  ms?: number;
}

export interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  tools?: ToolStep[];
  preview?: OrderConfirmation;
  order?: { order_id: string; status: string; total: number; eta_min: number };
}

interface GenieChatContextValue {
  sessionId: string | undefined;
  turns: ChatTurn[];
  loadingHistory: boolean;
  streaming: boolean;
  error: string | null;
  activePreview: OrderConfirmation | null;
  usuals: UsualOrder[];
  sendMessage: (
    text: string,
    consentAction?: 'place_order' | 'confirm_high_value',
    onReplyDone?: (finalText: string) => void,
  ) => Promise<void>;
  startNewChat: () => void;
  setError: React.Dispatch<React.SetStateAction<string | null>>;
}

const GenieChatContext = createContext<GenieChatContextValue | null>(null);

export function GenieChatProvider({ children }: { children: React.ReactNode }) {
  const { user, setCart, refreshCart, refreshWallet } = useAuth();
  const [sessionId, setSessionId] = useState<string | undefined>(() => {
    return sessionStorage.getItem('twiggy_genie_session') ?? undefined;
  });
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activePreview, setActivePreview] = useState<OrderConfirmation | null>(null);
  const [usuals, setUsuals] = useState<UsualOrder[]>([]);
  const loadedUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!user) {
      loadedUserIdRef.current = null;
      setSessionId(undefined);
      setTurns([]);
      setActivePreview(null);
      setError(null);
      setUsuals([]);
      setLoadingHistory(false);
      return;
    }

    if (loadedUserIdRef.current === user.id) return;
    loadedUserIdRef.current = user.id;

    let active = true;
    setLoadingHistory(true);

    apiFetch<{ usuals: UsualOrder[] }>('/api/me/usuals')
      .then((res) => {
        if (active) setUsuals(res.usuals);
      })
      .catch(() => {});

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
  }, [user]);

  const startNewChat = useCallback(() => {
    sessionStorage.removeItem('twiggy_genie_session');
    setSessionId(undefined);
    setTurns([]);
    setActivePreview(null);
    setError(null);
  }, []);

  const sendMessage = useCallback(
    async (
      text: string,
      consentAction?: 'place_order' | 'confirm_high_value',
      onReplyDone?: (finalText: string) => void,
    ) => {
      const clean = text.trim();
      if (!clean || streaming) return;

      setError(null);
      setStreaming(true);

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
              void refreshWallet();
              setTurns((prev) =>
                prev.map((t) => (t.id === assistantId ? { ...t, order: ord } : t)),
              );
            },
            onError: (err) => {
              setError(err.message);
            },
            onDone: () => {
              void refreshWallet();
              if (finalReplyText) {
                onReplyDone?.(finalReplyText);
              }
            },
          },
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to reach Genie');
      } finally {
        setStreaming(false);
      }
    },
    [sessionId, streaming, setCart, refreshCart, refreshWallet],
  );

  return (
    <GenieChatContext.Provider
      value={{
        sessionId,
        turns,
        loadingHistory,
        streaming,
        error,
        activePreview,
        usuals,
        sendMessage,
        startNewChat,
        setError,
      }}
    >
      {children}
    </GenieChatContext.Provider>
  );
}

export function useGenieChat() {
  const ctx = useContext(GenieChatContext);
  if (!ctx) throw new Error('useGenieChat must be used inside GenieChatProvider');
  return ctx;
}
