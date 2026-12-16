import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const dailyLists = sqliteTable("daily_lists", {
  userId: text("user_id").notNull(),
  date: text("list_date").notNull(),
  items: text("items", { mode: "json" }).$type<string[]>().notNull(),
  revision: integer("revision").notNull(),
}, (table) => [primaryKey({ columns: [table.userId, table.date] })]);
