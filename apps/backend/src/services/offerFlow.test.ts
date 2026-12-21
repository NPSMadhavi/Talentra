import assert from "node:assert/strict";
import { test } from "node:test";
import { dateToYmd, formatYmd, parseYmd, requireFutureYmd, todayIn, ymdToDate } from "./offerFlow.service.js";

test("calendar dates parse strictly and survive any time zone", () => {
  assert.equal(parseYmd("2027-01-10"), "2027-01-10");
  assert.equal(parseYmd("2027-01-10T18:30:00.000Z"), "2027-01-10");
  assert.equal(parseYmd("2027-02-30"), null);
  assert.equal(parseYmd("10/01/2027"), null);
  assert.equal(parseYmd(undefined), null);
  // Stored at 12:00 UTC so the day never shifts between UTC-11 and UTC+14.
  assert.equal(dateToYmd(ymdToDate("2027-01-10")), "2027-01-10");
  assert.match(formatYmd("2027-01-10"), /10 January 2027/);
});

test("joining dates cannot be in the past in the tenant's zone", () => {
  const tenant = { timezone: "Asia/Kolkata" };
  const today = todayIn(tenant.timezone);
  assert.equal(requireFutureYmd(today, tenant, "Joining date"), today);
  assert.throws(() => requireFutureYmd("2020-01-01", tenant, "Joining date"), /cannot be in the past/);
  assert.throws(() => requireFutureYmd("soon", tenant, "Joining date"), /must be a date/);
});
