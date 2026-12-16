import { integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const dailyLists = sqliteTable("daily_lists", {
  userId: text("user_id").notNull(),
  date: text("list_date").notNull(),
  items: text("items", { mode: "json" }).$type<string[]>().notNull(),
  revision: integer("revision").notNull(),
}, (table) => [primaryKey({ columns: [table.userId, table.date] })]);

export const shoppingItems = sqliteTable("shopping_items", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  url: text("url").notNull(),
  createdAt: integer("created_at").notNull(),
}, (table) => [uniqueIndex("shopping_items_user_url").on(table.userId, table.url)]);
