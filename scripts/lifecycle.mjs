import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { migrate } from "./local-db.mjs";

export async function lifecycle() {
  let db = new PGlite({ extensions: { pg_trgm } });
  const exec = (sql) => db.exec(sql);
  const row = async (sql, args = []) => (await db.query(sql, args)).rows[0];
  const login = async (person) =>
    exec(
      `reset role;set role authenticated;select set_config('request.jwt.claim.sub',md5('${person}')::uuid::text,false)`,
    );
  const rpc = async (payload, fn = "orders") =>
    (await row("select " + fn + "($1::jsonb) value", [JSON.stringify(payload)]))
      .value;
  const read = () => rpc({ action: "read" });
  let request, quote;
  const act = (action, fields = {}) =>
    rpc({ action, request, quote, ...fields });
  const terms = {
    quantity: 3,
    price: 20,
    charges: 0,
    currency: "EUR",
    prep: 1,
    hours: 1,
    valid_until: "2099-01-01",
    total: 1,
  };
  const accept = () => act("accept", { validated: "on" });
  const stock = async (on_hand, reserved) => {
    await login("supplier");
    const actual = (await rpc({ action: "read" }, "operations")).stock[0];
    assert.equal(actual.on_hand, on_hand);
    assert.equal(actual.reserved, reserved);
  };
  try {
    await migrate(db);
    for (const file of ["supabase/evaluation.sql", "scripts/race.sql"])
      await exec(readFileSync(file, "utf8"));
    await exec("set role anon");
    await assert.rejects(read(), { code: "42501" });
    await login("A");
    for (const table of ["quotations", "request_events"])
      await assert.rejects(exec("select * from public." + table), {
        code: "42501",
      });
    const start = await read();
    assert.equal(start.orders.length, 1);
    request = start.orders[0].id;
    quote = start.orders[0].quotes[0].id;
    assert.equal(start.orders[0].quotes[0].total, 60);
    assert(
      start.notifications.some((n) =>
        n.message.startsWith("Quotation received"),
      ),
    );
    await act("mark", { notification: start.notifications[0].id });
    assert(
      (await read()).notifications.find(
        (n) => n.id === start.notifications[0].id,
      ).read,
    );
    await login("B");
    assert(!(await read()).orders.some((o) => o.id === request));
    await assert.rejects(accept(), /Access denied/);
    await assert.rejects(act("reject", { note: "no" }));
    assert(!(await read()).notifications.some((n) => n.request === request));
    await login("supplier");
    await assert.rejects(accept());
    await assert.rejects(act("dispatch", { method: "truck" }));
    await assert.rejects(act("quote", { ...terms, quantity: 4 }));
    await act("quote", { ...terms, charges: 2 });
    await login("A");
    await assert.rejects(accept(), /Quotation changed/);
    const revised = (await read()).orders[0].quotes;
    assert.equal(revised[1].status, "superseded");
    assert.equal(revised[0].total, 62);
    quote = revised[0].id;
    await act("revise", { note: "Remove charges" });
    await assert.rejects(accept());
    await login("supplier");
    await act("quote", terms);
    await login("A");
    quote = (await read()).orders[0].quotes[0].id;
    const snapshot = await db.dumpDataDir();
    const admin = async (sql) => {
      await exec("reset role;" + sql);
      await login("A");
    };
    await admin(
      `update quotations set valid_until=now()-interval '1 day' where id='${quote}'`,
    );
    assert.equal(await accept(), "quote_expired");
    await assert.rejects(accept());
    await stock(5, 0);
    await act("quote", terms);
    await login("A");
    quote = (await read()).orders[0].quotes[0].id;
    await act("decline");
    await assert.rejects(accept());
    await login("supplier");
    request = (await read()).orders.find((o) => o.quantity === 4).id;
    await assert.rejects(act("reject"));
    await act("reject", { note: "Unavailable" });
    await assert.rejects(act("reject", { note: "Again" }));
    console.log(
      "Quote history, totals, revision, expiry, rejection and actor checks passed",
    );
    await db.close();
    const restore = async () =>
      new PGlite({ loadDataDir: snapshot, extensions: { pg_trgm } });
    db = await restore();
    await login("A");
    const current = (await read()).orders[0];
    request = current.id;
    quote = current.quotes[0].id;
    await assert.rejects(act("accept"), /validation required/);
    await admin("update organizations set is_demo=false where name='A'");
    await assert.rejects(accept(), /Partition mismatch/);
    await admin(
      "update organizations set is_demo=true where name='A';update inventory set active=false",
    );
    await assert.rejects(accept(), /Insufficient stock/);
    await admin(
      "update inventory set active=true,last_confirmed_at=now()-interval '2 days'",
    );
    await assert.rejects(accept(), /Fresh confirmation/);
    await admin(
      `update inventory set last_confirmed_at=now(); update breakdowns set requirements='{"bore_mm":26}'`,
    );
    await assert.rejects(accept(), /Check requirements/);
    await admin(
      `update breakdowns set requirements='{}'; update parts set specifications=specifications-'width_mm' where code='LAB-B25'`,
    );
    await assert.rejects(accept(), /Check requirements/);
    await admin(`update parts set specifications=specifications||'{"width_mm":15}' where code='LAB-B25';
update breakdowns set part_id=md5('LAB-B26')::uuid`);
    await assert.rejects(accept(), /Review required/);
    await admin(`update breakdowns set part_id=md5('LAB-B25')::uuid;
create function private.fail_test() returns trigger language plpgsql as $$begin raise exception 'rollback sentinel';end$$;
create trigger fail_event before insert on public.request_events for each row execute function private.fail_test()`);
    await assert.rejects(accept(), /rollback sentinel/);
    await stock(5, 0);
    await admin("drop trigger fail_event on public.request_events");
    assert.equal((await read()).orders[0].hold, null);
    assert.equal((await read()).orders[0].quotes[0].status, "offered");
    await accept();
    await assert.rejects(accept());
    await stock(5, 3);
    const inv = (await rpc({ action: "read" }, "operations")).stock[0];
    await assert.rejects(
      rpc({ ...inv, action: "stock", active: false }, "operations"),
    );
    await assert.rejects(
      rpc({ ...inv, action: "stock", on_hand: 4 }, "operations"),
    );
    await assert.rejects(rpc({ action: "remove", id: inv.id }, "operations"));
    await login("B");
    const other = (await read()).orders[0];
    await assert.rejects(
      rpc({
        action: "accept",
        validated: "on",
        request: other.id,
        quote: other.quotes[0].id,
      }),
      /Insufficient stock/,
    );
    await login("A");
    await act("cancel");
    await assert.rejects(act("cancel"));
    await stock(5, 0);
    console.log(
      "Compatibility, stock guards, rollback and exactly-once cancellation passed",
    );
    await db.close();
    db = await restore();
    await login("A");
    await accept();
    await admin(
      "update reservations set created_at=now()-interval '1 day',expires_at=now()-interval '1 hour'",
    );
    assert.equal(await act("sweep"), 1);
    assert.equal(await act("sweep"), 0);
    assert.equal((await read()).orders[0].status, "expired");
    await stock(5, 0);
    await db.close();
    db = await restore();
    await login("A");
    await accept();
    await admin(
      "update reservations set created_at=now()-interval '1 day',expires_at=now()-interval '1 hour'",
    );
    await login("B");
    await rpc({
      action: "accept",
      validated: "on",
      request: other.id,
      quote: other.quotes[0].id,
    });
    await stock(5, 4);
    console.log("Idempotent expiry and on-demand reclamation passed");
    await db.close();
    db = await restore();
    await login("A");
    await accept();
    await stock(5, 3);
    await act("ready");
    await assert.rejects(act("dispatch"));
    await act("dispatch", { method: "pickup", tracking: "test" });
    await assert.rejects(act("dispatch", { method: "pickup" }));
    await stock(2, 0);
    await login("A");
    await assert.rejects(act("cancel"));
    await assert.rejects(act("receive"));
    await login("supplier");
    await act("deliver");
    await login("A");
    await act("issue", { note: "Check quantity" });
    await act("receive");
    await assert.rejects(act("receive"));
    await act("recover", { usual: 10, extra: 50 });
    await assert.rejects(act("recover"));
    await act("mark_all");
    assert((await read()).notifications.every((n) => n.read));
    await stock(2, 0);
    await exec("reset role");
    assert(
      (
        await row(
          "select count(*)::int n from audit_logs where event='Machine recovery recorded'",
        )
      ).n === 2,
    );
    const saved = await db.dumpDataDir();
    await db.close();
    db = new PGlite({ loadDataDir: saved, extensions: { pg_trgm } });
    for (const person of ["A", "supplier"]) {
      await login(person);
      const order = (await read()).orders.find((o) => o.id === request);
      assert.equal(order.status, "completed");
      assert(order.recovered);
      assert.equal(order.hold.status, "fulfilled");
      assert(order.events.some((e) => e.label === "Receipt confirmed"));
    }
    console.log(
      "Dispatch, receipt, recovery, notifications, audits and reopened history passed",
    );
  } finally {
    await db.close();
  }
}
