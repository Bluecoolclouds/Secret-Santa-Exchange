import { Router, type Request, type Response } from "express";
import { getAuth } from "@clerk/express";
import { eq, or, and, sql, desc, inArray } from "drizzle-orm";
import { db, people, offers, type Person } from "@workspace/db";
import {
  GetSantaResponse,
  SaveProfileBody,
  SaveProfileResponse,
  MakeOfferBody,
  MakeOfferResponse,
  ActOnOfferBody,
  ActOnOfferResponse,
} from "@workspace/api-zod";
import {
  ensure,
  InputError,
  busy,
  choose,
  compatible,
  transition,
} from "../lib/pairing";
const router = Router();
const directory = {
  id: people.id,
  demo: people.demo,
  owner: sql<string>`''`,
  details: sql<Person["details"]>`${people.details} - 'phone' - 'pickup'`,
};
const personal = (id: number) =>
  or(eq(offers.sender, id), eq(offers.recipient, id));
router.get("/santa", async (req, res): Promise<void> => {
  res.set("Cache-Control", "private, no-store");
  const user = getAuth(req).userId;
  const me = user
    ? (await db.select().from(people).where(eq(people.owner, user)))[0]
    : undefined;
  const [all, active, mine] = await Promise.all([
    db.select(directory).from(people).orderBy(people.demo, desc(people.id)),
    db
      .select({ sender: offers.sender, recipient: offers.recipient })
      .from(offers)
      .where(and(eq(offers.status, "active"), eq(offers.gift, false))),
    me
      ? db.select().from(offers).where(personal(me.id)).orderBy(desc(offers.id))
      : [],
  ]);
  const taken = new Set(active.flatMap((r) => [r.sender, r.recipient]));
  const cards = all.map(({ id, demo, details }) => ({
    ...details,
    id,
    demo,
    busy: taken.has(id),
  }));
  res.json(
    GetSantaResponse.parse({
      me: me?.details,
      people: cards.filter((p) => p.id !== me?.id && (p.exchange || p.gifts)),
      offers: mine.map((o) => {
        const outgoing = o.sender === me?.id;
        const own = outgoing ? o.left : o.right;
        const other = outgoing ? o.right : o.left;
        return {
          id: o.id,
          partner: cards.find(
            (p) => p.id === (outgoing ? o.recipient : o.sender),
          ),
          outgoing,
          gift: o.gift,
          status: o.status,
          budget: o.budget,
          deadline: o.deadline.toISOString(),
          shared: !!own.contact,
          sent: !!own.sent,
          received: !!own.received,
          partnerSent: !!other.sent,
          partnerReceived: !!other.received,
          ...(o.status === "active" ? other.contact : undefined),
        };
      }),
    }),
  );
});
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
function write(
  fn: (
    tx: Tx,
    owner: string,
    me: Person | undefined,
    body: unknown,
  ) => Promise<{ id: number }>,
) {
  return async (req: Request, res: Response): Promise<void> => {
    const owner = getAuth(req).userId;
    if (!owner) {
      res.status(401).json({ error: "Войдите в аккаунт." });
      return;
    }
    if (
      !req.is("application/json") ||
      req.get("sec-fetch-site") === "cross-site"
    ) {
      res.sendStatus(403);
      return;
    }
    try {
      const result = await db.transaction(async (tx) => {
        // Serialize pairing decisions across instances, including random selection and competing accepts.
        await tx.execute(sql`select pg_advisory_xact_lock(117203)`);
        const [me] = await tx
          .select()
          .from(people)
          .where(eq(people.owner, owner));
        return fn(tx, owner, me, req.body);
      });
      res.json(result);
    } catch (e) {
      if (e instanceof InputError) {
        res.status(400).json({ error: e.message });
        return;
      }
      req.log.error("Santa update failed");
      res.status(500).json({ error: "Не удалось сохранить изменения." });
    }
  };
}
router.put(
  "/profile",
  write(async (tx, owner, me, body) => {
    const input = SaveProfileBody.safeParse(body);
    ensure(input.success, "Проверьте анкету. Участвовать можно с 18 лет.");
    const d = input.data;
    d.nick = d.nick.trim();
    d.wishes = d.wishes.trim();
    d.phone = d.phone.trim();
    d.pickup = d.pickup.trim();
    ensure(
      d.nick.length >= 2 && d.wishes.length >= 2,
      "Заполните ник и пожелания.",
    );
    ensure(
      !d.phone ||
        (/^[+()\d -]+$/.test(d.phone) &&
          /^\d{10,15}$/.test(d.phone.replace(/\D/g, ""))),
      "Проверьте номер телефона.",
    );
    ensure(!d.pickup || d.pickup.length >= 5, "Укажите полный адрес ПВЗ.");
    ensure(
      !/(?:\d[\s().+-]*){10}/.test([d.nick, d.wishes, d.avoid].join(" ")),
      "Не указывайте телефон в публичных полях.",
    );
    if (me) {
      const conditions = [personal(me.id), eq(offers.status, "pending")];
      if (d.budget !== me.details.budget || !d.exchange)
        await tx
          .update(offers)
          .set({ status: "cancelled" })
          .where(and(...conditions, eq(offers.gift, false)));
      if (!d.gifts)
        await tx
          .update(offers)
          .set({ status: "cancelled" })
          .where(
            and(
              ...conditions,
              eq(offers.gift, true),
              eq(offers.recipient, me.id),
            ),
          );
    }
    const [saved] = await tx
      .insert(people)
      .values({ owner, details: d })
      .onConflictDoUpdate({ target: people.owner, set: { details: d } })
      .returning({ id: people.id });
    return SaveProfileResponse.parse(saved);
  }),
);
router.post(
  "/offers",
  write(async (tx, _, me, body) => {
    ensure(me, "Сначала заполните анкету.");
    const input = MakeOfferBody.safeParse(body);
    ensure(input.success);
    const { mode, target } = input.data;
    const all = await tx.select(directory).from(people);
    const rows = await tx
      .select()
      .from(offers)
      .where(inArray(offers.status, ["pending", "active"]));
    const p = choose(me, all, rows, mode, target);
    const [saved] = await tx
      .insert(offers)
      .values({
        sender: me.id,
        recipient: p.id,
        gift: mode === "gift",
        budget: mode === "gift" ? 0 : me.details.budget,
        deadline: new Date(Date.now() + 7 * 86400000),
      })
      .returning({ id: offers.id });
    return MakeOfferResponse.parse(saved);
  }),
);
router.post(
  "/actions",
  write(async (tx, _, me, body) => {
    ensure(me);
    const input = ActOnOfferBody.safeParse(body);
    ensure(input.success);
    const { action, id } = input.data;
    const [row] = await tx
      .select()
      .from(offers)
      .where(and(eq(offers.id, id), personal(me.id)));
    ensure(row);
    if (action === "accept") {
      const [sender] = await tx
        .select(directory)
        .from(people)
        .where(eq(people.id, row.sender));
      ensure(
        sender &&
          compatible(sender, me, row.gift) &&
          row.deadline.getTime() > Date.now(),
        "Предложение больше не актуально.",
      );
      if (!row.gift) {
        const either = or(personal(row.sender), personal(row.recipient));
        const rows = await tx
          .select()
          .from(offers)
          .where(and(either, eq(offers.status, "active")));
        ensure(
          !busy(rows, me.id) &&
            !busy(rows, row.sender) &&
            row.budget === me.details.budget,
        );
        await tx
          .update(offers)
          .set({ status: "cancelled" })
          .where(
            and(either, eq(offers.gift, false), eq(offers.status, "pending")),
          );
      }
    }
    await tx
      .update(offers)
      .set(transition(row, me, action))
      .where(eq(offers.id, id));
    return ActOnOfferResponse.parse({ id });
  }),
);
export default router;
