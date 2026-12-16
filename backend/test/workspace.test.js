import assert from "node:assert/strict";
import test from "node:test";
import pool from "../src/config/db.js";
import { ownerAnalytics } from "../src/controllers/ownerAnalytics.js";
import { visibility } from "../src/services/notificationAccess.js";

function response() {
  return {
    code: 200,
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; },
  };
}

for (const role of ["admin", "member", undefined]) {
  test(`analytics rejects ${role} before reading totals`, async (t) => {
    const query = t.mock.method(pool, "query", async () => [[{}]]);
    const res = response();
    await ownerAnalytics({
      clientOrganization: { role, id: 12 },
      query: { role: "owner", organization: 23 },
    }, res);
    assert.equal(res.code, 403);
    assert.equal(query.mock.callCount(), 0);
    const filter = visibility({ role, userId: 7 });
    assert.match(filter.sql, /NOT IN \('invoice','quotation'\)/);
    assert.equal(filter.sql.split("?").length - 1, filter.args.length);
  });
}

test("owner analytics scopes every count to the resolved workspace", async (t) => {
  const totals = { clients: 3, activeCases: 1, openTasks: 2, overdue: 0 };
  const query = t.mock.method(pool, "query", async () => [[totals]]);
  const res = response();
  await ownerAnalytics({
    clientOrganization: { role: "owner", id: 12 },
    query: { organization: 23 },
  }, res);
  assert.deepEqual(query.mock.calls[0].arguments[1], [12, 12, 12]);
  assert.deepEqual(res.body, { data: totals });
});
