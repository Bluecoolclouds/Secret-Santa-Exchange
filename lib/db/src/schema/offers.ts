import {
  pgTable,
  serial,
  integer,
  boolean,
  text,
  jsonb,
  timestamp,
} from "drizzle-orm/pg-core";
import { people } from "./people";
export type Side = {
  contact?: { phone: string; pickup: string };
  sent?: boolean;
  received?: boolean;
};
export const offers = pgTable("santa_offers", {
  id: serial("id").primaryKey(),
  sender: integer("sender")
    .notNull()
    .references(() => people.id),
  recipient: integer("recipient")
    .notNull()
    .references(() => people.id),
  gift: boolean("gift").notNull(),
  budget: integer("budget").notNull(),
  deadline: timestamp("deadline", { withTimezone: true }).notNull(),
  status: text("status").notNull().default("pending"),
  left: jsonb("sender_state").$type<Side>().notNull().default({}),
  right: jsonb("recipient_state").$type<Side>().notNull().default({}),
});
export type Pair = typeof offers.$inferSelect;
