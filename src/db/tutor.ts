import { and, asc, desc, eq, gte, sum, count } from "drizzle-orm";
import { createOpenRouterChat, type ChatFn } from "../lib/generation/openrouter";
import { buildTutorMessages, createMockTutor, leaksAnswer, safeHint, secretsFor, TUTOR_DAILY_LIMIT, TUTOR_MAX_TOKENS } from "../lib/tutor/tutor";
import type { Db } from "./client";
import { getReadablePassage } from "./uploads";
import { answers, attempts, questionGroups, questions, tutorMessages, users } from "./schema";

/** AI tutor (feature 20): limits, history, the answer guard and cost logging. */

export class TutorLimitError extends Error {}

/** The model to use: a free mock in tests (TUTOR_MOCK=1), OpenRouter otherwise. */
export function tutorChat(): { chat: ChatFn; model: string } {
  if (process.env.TUTOR_MOCK === "1") return { chat: createMockTutor(), model: "mock/tutor" };
  const model = process.env.OPENROUTER_MODEL_TUTOR;
  if (!model) throw new Error("OPENROUTER_MODEL_TUTOR is not set (add it to .env.local)");
  return { chat: createOpenRouterChat(), model };
}

const startOfDay = (now: Date) => new Date(now.getFullYear(), now.getMonth(), now.getDate());

export type TutorTurn = { role: "user" | "assistant"; content: string; blocked: boolean };
export type TutorReply = { reply: string; blocked: boolean; afterAnswer: boolean; remaining: number };

async function questionRow(db: Db, passageId: number, number: number) {
  const [row] = await db
    .select({ id: questions.id })
    .from(questions)
    .innerJoin(questionGroups, eq(questions.groupId, questionGroups.id))
    .where(and(eq(questionGroups.passageId, passageId), eq(questions.number, number)));
  return row ?? null;
}

export async function tutorHistory(db: Db, userId: string, slug: string, number: number): Promise<TutorTurn[]> {
  const p = await getReadablePassage(db, slug, userId);
  if (!p) return [];
  const rows = await db
    .select({ role: tutorMessages.role, content: tutorMessages.content, blocked: tutorMessages.blocked })
    .from(tutorMessages)
    .where(and(eq(tutorMessages.userId, userId), eq(tutorMessages.passageId, p.id), eq(tutorMessages.questionNumber, number)))
    .orderBy(asc(tutorMessages.id));
  return rows;
}

export async function tutorUsage(db: Db, userId: string, now = new Date()) {
  const [today] = await db
    .select({ n: count() })
    .from(tutorMessages)
    .where(and(eq(tutorMessages.userId, userId), eq(tutorMessages.role, "user"), gte(tutorMessages.createdAt, startOfDay(now))));
  const [total] = await db.select({ cost: sum(tutorMessages.cost), n: count() }).from(tutorMessages).where(eq(tutorMessages.role, "assistant"));
  return { today: today?.n ?? 0, limit: TUTOR_DAILY_LIMIT, remaining: Math.max(0, TUTOR_DAILY_LIMIT - (today?.n ?? 0)), totalCost: Number(total?.cost ?? 0), replies: total?.n ?? 0 };
}

/**
 * One tutor turn. Before the learner has answered the question, the reply is checked for the
 * answer or the evidence sentence and replaced with a safe hint if it gives either away.
 */
export async function askTutor(
  db: Db,
  userId: string,
  input: { slug: string; number: number; question: string },
  opts: { chat?: ChatFn; model?: string; now?: Date } = {},
): Promise<TutorReply> {
  const now = opts.now ?? new Date();
  const p = await getReadablePassage(db, input.slug, userId);
  if (!p) throw new Error("Unknown passage");
  const group = p.questionGroups.find((g) => g.items.some((i) => i.number === input.number));
  const item = group?.items.find((i) => i.number === input.number);
  if (!group || !item) throw new Error("Unknown question");
  const question = input.question.trim();
  if (!question) throw new Error("Empty question");

  const usage = await tutorUsage(db, userId, now);
  if (usage.remaining <= 0) throw new TutorLimitError(`Daily limit of ${TUTOR_DAILY_LIMIT} tutor messages reached`);

  const q = await questionRow(db, p.id, input.number);
  const [last] = q
    ? await db
        .select({ response: answers.response })
        .from(answers)
        .innerJoin(attempts, eq(answers.attemptId, attempts.id))
        .where(and(eq(attempts.userId, userId), eq(answers.questionId, q.id)))
        .orderBy(desc(answers.id))
        .limit(1)
    : [];
  const afterAnswer = !!last;
  const history = (await tutorHistory(db, userId, input.slug, input.number)).map((t) => ({ role: t.role, content: t.content }));

  const { chat, model } = opts.chat ? { chat: opts.chat, model: opts.model ?? "test" } : tutorChat();
  const res = await chat({
    model,
    messages: buildTutorMessages({
      passage: p,
      group,
      item,
      response: (last?.response as string | string[] | undefined) ?? null,
      afterAnswer,
      history,
      question,
    }),
    temperature: 0.4,
    maxTokens: TUTOR_MAX_TOKENS,
  });

  let reply = res.content.trim();
  let blocked = false;
  if (!afterAnswer && leaksAnswer(reply, secretsFor(group, item))) {
    blocked = true;
    reply = safeHint(group.type === "matching_information" ? undefined : item.evidence[0]?.paragraph);
  }

  await db.insert(users).values({ id: userId, displayName: "Learner" }).onConflictDoNothing();
  await db.insert(tutorMessages).values([
    { userId, passageId: p.id, questionNumber: input.number, role: "user", content: question.slice(0, 500), afterAnswer, createdAt: now },
    {
      userId,
      passageId: p.id,
      questionNumber: input.number,
      role: "assistant",
      content: reply,
      afterAnswer,
      blocked,
      model: res.model,
      cost: res.usage.cost,
      promptTokens: res.usage.promptTokens,
      completionTokens: res.usage.completionTokens,
      createdAt: now,
    },
  ]);
  return { reply, blocked, afterAnswer, remaining: usage.remaining - 1 };
}
