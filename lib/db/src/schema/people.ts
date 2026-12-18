import { pgTable, serial, text, boolean, jsonb } from "drizzle-orm/pg-core";
export interface Details {
  nick: string;
  age: number;
  wishes: string;
  avoid: string;
  budget: number;
  exchange: boolean;
  gifts: boolean;
  phone: string;
  pickup: string;
}
export const people = pgTable("santa_people", {
  id: serial("id").primaryKey(),
  owner: text("owner").notNull().unique(),
  demo: boolean("demo").notNull().default(false),
  details: jsonb("details").$type<Details>().notNull(),
});
export type Person = typeof people.$inferSelect;
