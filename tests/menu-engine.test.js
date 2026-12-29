import test from "node:test";
import assert from "node:assert/strict";
import { getRestaurants, getMenuStats, searchMenu, findMenuItem, formatDeliveryRules } from "../menu-engine.js";

test("menu database has the expected restaurant catalogue", () => {
  const stats = getMenuStats();
  assert.equal(stats.restaurants, 8);
  assert.equal(stats.items, 763);
  assert.equal(getRestaurants().length, 8);
});

test("menu search returns only records with source prices", () => {
  const rows = searchMenu({ query: "донер", budget: 5000, limit: 20 });
  assert.ok(rows.length > 0);
  for (const item of rows) {
    assert.ok(Number.isFinite(item.price_kzt));
    assert.ok(item.price_kzt <= 5000);
    assert.ok(item.id);
  }
});

test("an invented item is not returned as an exact menu item", () => {
  assert.equal(findMenuItem("ананасовая пицца из Sarqyt"), null);
});

test("delivery rules are sourced from the JSON database", () => {
  const text = formatDeliveryRules();
  assert.match(text, /60 минут/);
  assert.match(text, /7/);
});
