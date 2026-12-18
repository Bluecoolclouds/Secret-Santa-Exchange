import type { Pair, Person } from "@workspace/db";
import { randomInt } from "node:crypto";
export class InputError extends Error {}
export function ensure(
  condition: unknown,
  message = "Действие уже недоступно. Обновите страницу.",
): asserts condition {
  if (!condition) throw new InputError(message);
}
export const involves = (o: Pair, id: number) =>
  o.sender === id || o.recipient === id;
export const busy = (rows: Pair[], id: number) =>
  rows.some((o) => !o.gift && o.status === "active" && involves(o, id));
export function compatible(a: Person, b: Person, gift: boolean) {
  return gift
    ? b.details.gifts
    : a.details.exchange &&
        b.details.exchange &&
        a.details.budget === b.details.budget;
}
export function choose(
  me: Person,
  all: Person[],
  rows: Pair[],
  mode: string,
  target?: number,
) {
  const gift = mode === "gift";
  if (!gift) {
    ensure(me.details.exchange, "Включите обмен в анкете.");
    ensure(!busy(rows, me.id), "У вас уже есть активный обмен.");
  }
  const open = rows.filter(
    (o) => o.status === "pending" || o.status === "active",
  );
  ensure(
    open.filter((o) => o.sender === me.id && o.status === "pending").length <
      10,
    "Сначала дождитесь ответа на предыдущие предложения.",
  );
  const options = all.filter(
    (p) =>
      !p.demo &&
      p.id !== me.id &&
      (mode === "random" || p.id === target) &&
      compatible(me, p, gift) &&
      (gift || !busy(rows, p.id)) &&
      !open.some((o) => involves(o, me.id) && involves(o, p.id)),
  );
  ensure(
    options.length,
    gift
      ? "Получатель недоступен или предложение уже отправлено."
      : "Нет свободной пары с таким же бюджетом. Проверьте текущие предложения или попробуйте позже.",
  );
  return options[randomInt(options.length)]!;
}
export function transition(row: Pair, me: Person, action: string) {
  const outgoing = row.sender === me.id;
  const own = outgoing ? row.left : row.right,
    other = outgoing ? row.right : row.left;
  const gives = !row.gift || outgoing,
    gets = !row.gift || !outgoing;
  ensure(row.status === "pending" || row.status === "active");
  if (action === "cancel") row.status = "cancelled";
  else if (action === "accept") {
    ensure(row.status === "pending" && !outgoing);
    row.status = "active";
  } else {
    ensure(row.status === "active");
    if (action === "share") {
      ensure(gets && !own.contact);
      const { phone, pickup } = me.details;
      ensure(phone && pickup, "Добавьте телефон и адрес ПВЗ Ozon в анкете.");
      own.contact = { phone, pickup };
    } else if (action === "sent") {
      ensure(gives && other.contact && !own.sent);
      own.sent = true;
    } else {
      ensure(action === "received" && gets && other.sent && !own.received);
      own.received = true;
      if (row.right.received && (row.gift || row.left.received))
        row.status = "completed";
    }
  }
  if (row.status === "completed" || row.status === "cancelled") {
    delete own.contact;
    delete other.contact;
  }
  return { status: row.status, left: row.left, right: row.right };
}
