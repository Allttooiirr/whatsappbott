import fs from "node:fs";

const db = JSON.parse(fs.readFileSync(new URL("./menu.json", import.meta.url), "utf8"));
const norm = (value) => String(value ?? "")
  .toLowerCase()
  .replaceAll("ё", "е")
  .replace(/[^\p{L}\p{N}\s-]/gu, " ")
  .replace(/\s+/g, " ")
  .trim();

const CUISINE_ALIASES = [
  { keys: ["казах", "қазақ", "qazaq", "kazakh"], restaurant: "sarqyt" },
  { keys: ["узбек", "өзбек", "uzbek"], restaurant: "afsona" },
  { keys: ["восточ", "шығыс", "east"], restaurant: "afsona" },
  { keys: ["турец", "түрік", "turkish"], restaurant: "taksim" },
  { keys: ["фастфуд", "fast food", "бургер", "донер"], restaurant: "friday" },
  { keys: ["паназиат", "азиат", "asian", "wok", "вок"], restaurant: "wok point" },
  { keys: ["кофе", "кофей", "coffee", "десерт", "торт"], restaurant: "traveler" },
  { keys: ["выпеч", "наубай", "bakery", "круассан"], restaurant: "nan cakes" }
];

const SYNONYMS = [
  ["ащы", "острое"], ["ашшы", "острое"], ["ащы емес", "неострое"],
  ["ashchy", "острое"], ["aschy", "острое"], ["ashshi", "острое"],
  ["qazaqsha", "казахская"], ["kazakhsha", "казахская"],
  ["тауық", "курица"], ["тауык", "курица"], ["tauyk", "курица"], ["tawyk", "курица"],
  ["ет", "мясо"], ["et", "мясо"], ["сиыр", "говядина"], ["siyr", "говядина"],
  ["картоп", "картофель"], ["kartop", "картофель"], ["күріш", "рис"], ["kurish", "рис"],
  ["балық", "рыба"], ["balyk", "рыба"], ["нан", "хлеб"], ["сүт", "молоко"],
  ["кофе", "кофе"], ["тамак", "еда"], ["тамақ", "еда"], ["донер", "донер"], ["döner", "донер"]
];

export function getRestaurants() {
  return db.restaurants;
}

export function getDeliveryRules() {
  return db.delivery;
}

function clockMinutes(value) {
  const parts = String(value || "00:00").split(":").map(Number);
  return (parts[0] || 0) * 60 + (parts[1] || 0);
}

export function getAktobeMinutes() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Almaty",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(new Date());
  const hour = Number(parts.find((part) => part.type === "hour")?.value || 0);
  const minute = Number(parts.find((part) => part.type === "minute")?.value || 0);
  return hour * 60 + minute;
}

function branchAvailability(branch, atMinutes, durationMinutes = 0) {
  const opens = clockMinutes(branch.opens);
  const closes = clockMinutes(branch.closes);
  let current = atMinutes;
  let end = closes;
  if (closes <= opens) {
    end = closes + 1440;
    if (current < closes) current += 1440;
  }
  const openNow = current >= opens && current < end;
  return { openNow, canFit: openNow && current + durationMinutes <= end };
}

export function getRestaurantAvailability(name, atMinutes = getAktobeMinutes(), durationMinutes = 0) {
  const restaurant = restaurantByName(name);
  if (!restaurant) return { found: false, openNow: false, canFit: false, hours: [] };
  const statuses = (restaurant.branches || []).map((branch) => ({
    address: branch.address,
    opens: branch.opens,
    closes: branch.closes,
    ...branchAvailability(branch, atMinutes, durationMinutes)
  }));
  return {
    found: true,
    name: restaurant.name,
    openNow: statuses.some((status) => status.openNow),
    canFit: statuses.some((status) => status.canFit),
    hours: statuses
  };
}

export function getDeliveryAvailability(atMinutes = getAktobeMinutes(), durationMinutes = 0) {
  const delivery = db.delivery;
  const status = branchAvailability({ opens: delivery.opens, closes: delivery.closes }, atMinutes, durationMinutes);
  return { ...status, hours: delivery.hours, minMinutes: delivery.min_minutes };
}

export function getMenuStats() {
  return { restaurants: db.restaurants.length, items: db.menu.length, updated: db.updated, currency: db.currency };
}

export function findCuisineRestaurant(cuisine = "") {
  const value = norm(cuisine);
  if (!value) return "";
  const match = CUISINE_ALIASES.find((entry) => entry.keys.some((key) => value.includes(norm(key))));
  return match ? match.restaurant : "";
}

function searchableText(item) {
  const text = [item.name, item.category, item.restaurant, item.description, item.composition, item.main_protein_auto].join(" ");
  return norm(text);
}

function queryTerms(query) {
  let value = norm(query);
  for (const pair of SYNONYMS) value = value.replaceAll(norm(pair[0]), norm(pair[1]));
  return value.split(" ").filter((word) => word.length > 2 && !/^\d+$/.test(word));
}

export function searchMenu({ query = "", restaurant = "", budget = Infinity, spicy = null, limit = 8 } = {}) {
  const q = queryTerms(query);
  const r = norm(restaurant);
  const cap = Number.isFinite(Number(budget)) ? Math.max(0, Number(budget)) : Infinity;

  let rows = db.menu.filter((item) => {
    const price = Number(item.price_kzt);
    if (!Number.isFinite(price) || price > cap) return false;
    if (r && !norm(item.restaurant).includes(r)) return false;
    if (spicy === true && item.spiciness !== "острое") return false;
    if (spicy === false && item.spiciness !== "неострое") return false;
    return true;
  });

  if (q.length) {
    rows = rows.map((item) => {
      const haystack = searchableText(item);
      const matched = q.filter((term) => haystack.includes(term));
      return { item, score: matched.length / q.length, matched: matched.length };
    })
      .filter((entry) => entry.matched > 0 && (q.length === 1 || entry.score === 1))
      .sort((a, b) => b.score - a.score || a.item.price_kzt - b.item.price_kzt)
      .map((entry) => entry.item);
  } else {
    rows.sort((a, b) => a.price_kzt - b.price_kzt);
  }

  return rows.slice(0, Math.max(1, Math.min(30, Number(limit) || 8)));
}

export function recommend({ cuisine = "", budget = Infinity, people = 1, spicy = null, query = "", limit = 5 } = {}) {
  const guestCount = Math.max(1, Math.min(30, Number(people) || 1));
  const minimumItemPrice = Math.min(...db.menu.map((item) => Number(item.price_kzt)).filter(Number.isFinite));
  if (Number.isFinite(Number(budget)) && Number(budget) < minimumItemPrice * guestCount) return [];
  const restaurant = findCuisineRestaurant(cuisine);
  let rows = searchMenu({ query, restaurant, budget, spicy, limit: 30 });

  if (guestCount > 1) {
    rows.sort((a, b) => {
      const comboA = a.category === "Комбо" ? 1 : 0;
      const comboB = b.category === "Комбо" ? 1 : 0;
      return comboB - comboA || a.price_kzt - b.price_kzt;
    });
  }

  return rows.slice(0, Math.max(1, Math.min(10, Number(limit) || 5)));
}

export function findMenuItem(query = "", restaurant = "") {
  const q = norm(query);
  if (!q) return null;
  const rows = searchMenu({ query: q, restaurant, limit: 20 });
  const exact = rows.find((item) => norm(item.name) === q);
  if (exact) return exact;
  const starts = rows.find((item) => norm(item.name).startsWith(q) || q.startsWith(norm(item.name)));
  return starts || (rows.length === 1 ? rows[0] : null);
}

export function restaurantByName(name = "") {
  const q = norm(name);
  if (!q) return null;
  return db.restaurants.find((restaurant) => norm(restaurant.name).includes(q)) || null;
}

export function formatItem(item) {
  const portion = item.portion ? ", " + item.portion : "";
  return "• " + item.name + " — " + Number(item.price_kzt).toLocaleString("ru-RU") + " ₸ (" + item.restaurant + ")" + portion;
}

export function formatDeliveryRules() {
  const d = db.delivery;
  return "Доставка: " + d.hours + ". Курьер — от " + Number(d.courier_from_kzt).toLocaleString("ru-RU") +
    " ₸. Бесплатно по городу от " + Number(d.free_from_city_kzt).toLocaleString("ru-RU") +
    " ₸, в пригородные зоны (" + d.suburb.join(", ") + ") — от " +
    Number(d.free_from_suburb_kzt).toLocaleString("ru-RU") + " ₸. Минимальное время — " +
    d.min_minutes + " минут. Самовывоз доступен.";
}

export function menuNotes() {
  return db.notes || [];
}
