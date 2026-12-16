import { and, desc, eq } from "drizzle-orm";
import { getChatGPTUser } from "../../chatgpt-auth";
import { getDb } from "../../../db";
import { shoppingItems } from "../../../db/schema";
import { json, readBody } from "../request";

export const dynamic = "force-dynamic";

const itemFields = { id: shoppingItems.id, name: shoppingItems.name, url: shoppingItems.url };
const productHosts = new Set(["www.coupang.com", "m.coupang.com", "coupang.com"]);

function parseProduct(value: unknown) {
  if (typeof value !== "string" || value.length > 2048) return null;
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;

  if (productHosts.has(url.hostname)) {
    const productId = url.pathname.match(/^\/v[pm]\/products\/(\d+)\/?$/)?.[1];
    if (!productId) return null;
    const product = new URL(`https://www.coupang.com/vp/products/${productId}`);
    for (const key of ["itemId", "vendorItemId"]) {
      const option = url.searchParams.get(key);
      if (option && /^\d+$/.test(option)) product.searchParams.set(key, option);
    }
    return { url: product.href, label: `쿠팡 상품 ${productId}` };
  }

  const sharePath = url.hostname === "link.coupang.com" ? /^\/a\/[a-zA-Z0-9_-]+\/?$/
    : url.hostname === "coupa.ng" ? /^\/[a-zA-Z0-9_-]+\/?$/ : null;
  if (!sharePath?.test(url.pathname)) return null;
  url.hash = "";
  return { url: url.href, label: "공유한 쿠팡 상품" };
}

export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return json({ error: "sign_in_required" }, 401);
  const items = await getDb().select(itemFields).from(shoppingItems)
    .where(eq(shoppingItems.userId, user.userId))
    .orderBy(desc(shoppingItems.createdAt), desc(shoppingItems.id));
  return json({ items });
}

export async function POST(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return json({ error: "sign_in_required" }, 401);
  const body = await readBody(request, 8192) as { url?: unknown; name?: unknown } | null;
  const product = parseProduct(body?.url);
  const name = body?.name ?? "";
  if (!product || typeof name !== "string" || name.length > 160) {
    return json({ error: "invalid_product" }, 400);
  }
  const saved = await getDb().insert(shoppingItems).values({
    id: crypto.randomUUID(),
    userId: user.userId,
    name: name.trim() || product.label,
    url: product.url,
    createdAt: Date.now(),
  }).onConflictDoNothing({ target: [shoppingItems.userId, shoppingItems.url] })
    .returning(itemFields);
  return saved[0] ? json({ item: saved[0] }, 201) : json({ duplicate: true });
}

export async function DELETE(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return json({ error: "sign_in_required" }, 401);
  const body = await readBody(request, 8192) as { id?: unknown } | null;
  const id = body?.id;
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) {
    return json({ error: "invalid_item" }, 400);
  }
  await getDb().delete(shoppingItems).where(and(
    eq(shoppingItems.userId, user.userId),
    eq(shoppingItems.id, id),
  ));
  return json({ deleted: true });
}
