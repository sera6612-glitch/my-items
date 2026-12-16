import { and, eq } from "drizzle-orm";
import { getChatGPTUser } from "../../chatgpt-auth";
import { getDb } from "../../../db";
import { dailyLists } from "../../../db/schema";

export const dynamic = "force-dynamic";

function json(data: object, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function validItems(value: unknown): value is string[] {
  return Array.isArray(value) && value.length <= 200 &&
    value.every(item => typeof item === "string" && item.trim() && item.length <= 160);
}

async function readBody(request: Request): Promise<unknown> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return null;
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return null;
  const text = await request.text();
  if (text.length > 250_000) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return json({ error: "sign_in_required" }, 401);
  const records = await getDb()
    .select({ date: dailyLists.date, items: dailyLists.items, revision: dailyLists.revision })
    .from(dailyLists)
    .where(eq(dailyLists.userId, user.userId));
  return json({ records });
}

export async function PUT(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return json({ error: "sign_in_required" }, 401);
  const body = await readBody(request) as { date?: unknown; items?: unknown; revision?: unknown } | null;
  const { date, items, revision } = body ?? {};
  if (!validDate(date) || !validItems(items) || typeof revision !== "number" ||
      !Number.isSafeInteger(revision) || revision < 0 || revision >= Number.MAX_SAFE_INTEGER) {
    return json({ error: "invalid_list" }, 400);
  }

  const db = getDb();
  const values = { items: items.map(item => item.trim()), revision: revision + 1 };
  // Keep an empty row after deletion so an older device cannot restore stale data.
  const updated = revision === 0
    ? await db.insert(dailyLists).values({ userId: user.userId, date, ...values })
        .onConflictDoNothing().returning({ revision: dailyLists.revision })
    : await db.update(dailyLists).set(values).where(and(
        eq(dailyLists.userId, user.userId),
        eq(dailyLists.date, date),
        eq(dailyLists.revision, revision),
      )).returning({ revision: dailyLists.revision });

  return updated.length ? json(values) : json({ error: "list_changed" }, 409);
}

export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return json({ error: "sign_in_required" }, 401);
  const body = await readBody(request) as { records?: unknown } | null;
  if (!body?.records || typeof body.records !== "object" || Array.isArray(body.records)) {
    return json({ error: "invalid_import" }, 400);
  }

  const values = [];
  for (const [date, items] of Object.entries(body.records)) {
    if (!validDate(date) || !validItems(items) || !items.length) {
      return json({ error: "invalid_import" }, 400);
    }
    values.push({ userId: user.userId, date, items: items.map(item => item.trim()), revision: 1 });
  }
  // Each device can retry the import without duplicating or replacing saved days.
  const db = getDb();
  const imported = [];
  for (let offset = 0; offset < values.length; offset += 20) {
    const inserted = await db.insert(dailyLists).values(values.slice(offset, offset + 20))
      .onConflictDoNothing().returning({ date: dailyLists.date });
    imported.push(...inserted.map(row => row.date));
  }
  const copied = new Set(imported);
  return json({ imported, skipped: values.filter(row => !copied.has(row.date)).map(row => row.date) });
}
