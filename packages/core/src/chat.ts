import { and, asc, desc, eq } from 'drizzle-orm';
import type { ChatSessionState, Db } from '@twiggy/db';
import { chatSessions, messages } from '@twiggy/db';
import { AppError } from '@twiggy/shared';

export interface StoredMessageContent {
  text?: string;
  toolCalls?: Array<{ name: string; ok: boolean; summary: string }>;
}

export async function getOrCreateChatSession(
  db: Db,
  userId: string,
  sessionId?: string,
): Promise<{ id: string; userId: string; state: ChatSessionState }> {
  if (sessionId) {
    const [found] = await db
      .select()
      .from(chatSessions)
      .where(and(eq(chatSessions.id, sessionId), eq(chatSessions.userId, userId)))
      .limit(1);
    if (!found) {
      throw new AppError('NOT_FOUND', 'Chat session not found.', 'Start a new chat.', 404);
    }
    return {
      id: found.id,
      userId: found.userId,
      state: found.state ?? {},
    };
  }

  const [created] = await db
    .insert(chatSessions)
    .values({ userId, state: {} })
    .returning();
  if (!created) throw new Error('Failed to create chat session');
  return {
    id: created.id,
    userId: created.userId,
    state: {},
  };
}

export async function appendChatMessage(
  db: Db,
  sessionId: string,
  role: 'user' | 'assistant',
  content: StoredMessageContent,
) {
  await db.insert(messages).values({
    sessionId,
    role,
    content: content as Record<string, unknown>,
  });
}

export async function loadRecentChatMessages(db: Db, sessionId: string, limit = 16) {
  const rows = await db
    .select({ role: messages.role, content: messages.content })
    .from(messages)
    .where(eq(messages.sessionId, sessionId))
    .orderBy(desc(messages.createdAt))
    .limit(limit);

  return [...rows]
    .reverse()
    .map((m) => {
      const parsed = m.content as StoredMessageContent | null;
      return {
        role: m.role as 'user' | 'assistant',
        content: String(parsed?.text ?? ''),
      };
    })
    .filter((m) => m.content.length > 0);
}

export async function updateChatSessionState(
  db: Db,
  sessionId: string,
  state: ChatSessionState,
) {
  await db
    .update(chatSessions)
    .set({
      state,
      updatedAt: new Date(),
    })
    .where(eq(chatSessions.id, sessionId));
}

export async function listUserChatSessions(db: Db, userId: string) {
  return db
    .select({
      id: chatSessions.id,
      state: chatSessions.state,
      createdAt: chatSessions.createdAt,
      updatedAt: chatSessions.updatedAt,
    })
    .from(chatSessions)
    .where(eq(chatSessions.userId, userId))
    .orderBy(desc(chatSessions.updatedAt))
    .limit(20);
}

export async function getChatSessionMessages(db: Db, userId: string, sessionId: string) {
  const [session] = await db
    .select()
    .from(chatSessions)
    .where(and(eq(chatSessions.id, sessionId), eq(chatSessions.userId, userId)))
    .limit(1);

  if (!session) {
    throw new AppError('NOT_FOUND', 'Chat session not found.', 'Start a new chat.', 404);
  }

  const rows = await db
    .select({
      id: messages.id,
      role: messages.role,
      content: messages.content,
      createdAt: messages.createdAt,
    })
    .from(messages)
    .where(eq(messages.sessionId, session.id))
    .orderBy(asc(messages.createdAt));

  return {
    session: {
      id: session.id,
      state: session.state,
      created_at: session.createdAt.toISOString(),
      updated_at: session.updatedAt.toISOString(),
    },
    messages: rows.map((r) => {
      const parsed = r.content as StoredMessageContent | null;
      return {
        id: r.id,
        role: r.role,
        text: String(parsed?.text ?? ''),
        toolCalls: parsed?.toolCalls ?? [],
        created_at: r.createdAt.toISOString(),
      };
    }),
  };
}
