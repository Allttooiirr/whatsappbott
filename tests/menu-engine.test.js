import test from "node:test";
import assert from "node:assert/strict";
import { getRestaurants, getMenuStats, searchMenu, findMenuItem, formatDeliveryRules, getRestaurantAvailability, getDeliveryAvailability } from "../menu-engine.js";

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

test("Kazakh Latin transliteration finds menu items through database synonyms", () => {
  const rows = searchMenu({ query: "tauyk", limit: 10 });
  assert.ok(rows.length > 0);
  assert.ok(rows.every((item) => item.id && Number.isFinite(item.price_kzt)));
});

test("every menu item has a unique id, a known restaurant and a valid source price", () => {
  const ids = new Set();
  const restaurants = new Set(getRestaurants().map((restaurant) => restaurant.name));
  const allItems = searchMenu({ limit: 30 });
  assert.ok(allItems.every((item) => item.id && item.name && restaurants.has(item.restaurant)));
  assert.ok(allItems.every((item) => Number.isFinite(item.price_kzt) && item.price_kzt > 0));
  for (const item of allItems) {
    assert.ok(!ids.has(item.id));
    ids.add(item.id);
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

test("restaurant hours and the 60-minute minimum are enforced", () => {
  const sarqytOpen = getRestaurantAvailability("Sarqyt", 12 * 60, 60);
  const sarqytClosed = getRestaurantAvailability("Sarqyt", 2 * 60, 0);
  const deliveryTooLate = getDeliveryAvailability(23 * 60 + 30, 60);
  assert.equal(sarqytOpen.canFit, true);
  assert.equal(sarqytClosed.openNow, false);
  assert.equal(deliveryTooLate.canFit, false);
});
