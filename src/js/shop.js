// The shop: 15 things to buy that fit the world, restocked each new day. What you buy changes
// your stats and stays in "Your stuff", which the characters know about.
// Data: w.shop = { items, day } and w.inventory (see newSociety() in store.js).

const SHOP_SIZE = 15;

// Used when no AI is connected, or when the AI's list comes up short.
const BASIC_ITEMS = [
  ['Fresh snack', 'Something tasty from a street stall.', 4, { happiness: 2 }],
  ['Coffee', 'Hot, strong and over-priced.', 5, { happiness: 1, smarts: 1 }],
  ['Paperback novel', 'A page-turner for quiet evenings.', 12, { smarts: 3 }],
  ['Vitamins', 'A month of daily pills.', 18, { health: 3 }],
  ['New haircut', 'A fresh look from a good barber.', 25, { looks: 4 }],
  ['Cinema ticket', 'A night out at the movies.', 15, { happiness: 3 }],
  ['Running shoes', 'Light, bouncy and bright.', 60, { health: 4, looks: 1 }],
  ['Houseplant', 'Green, leafy and hard to kill.', 20, { happiness: 2 }],
  ['Skincare set', 'Cleanser, serum and the rest.', 45, { looks: 4 }],
  ['Online course', 'Learn something new at your own pace.', 80, { smarts: 6 }],
  ['Designer jacket', 'Turns heads on the street.', 150, { looks: 7, clout: 3 }],
  ['Gym membership', 'A month of access to the gym.', 70, { health: 6 }],
  ['Concert tickets', 'Front-row seats to a big show.', 120, { happiness: 7, clout: 2 }],
  ['New phone', 'The latest model, camera and all.', 400, { clout: 6, happiness: 4 }],
  ['Weekend getaway', 'Two nights somewhere lovely.', 600, { happiness: 10, health: 3 }],
].map(([name, desc, price, effects]) => ({ name, desc, price, effects }));

const Shop = (() => {
  const str = (v, n) => humanize(typeof v === 'string' ? v : '').slice(0, n);
  const fresh = (w) => w.shop.items.length && w.shop.day === worldDay(w);
  const owned = (w, name) => w.inventory.filter((x) => x.name.toLowerCase() === name.toLowerCase()).length;

  function cleanEffects(fx) {
    const out = {};
    for (const { k } of STATS) { const v = clamp(Math.round(Number(fx?.[k])) || 0, -10, 15); if (v) out[k] = v; }
    return out;
  }

  const basic = () => BASIC_ITEMS.map((x) => ({ id: uid(), ...x, effects: { ...x.effects } }));

  // A new stock of SHOP_SIZE things, made by the AI to fit the world (one call).
  async function restock(worldId) {
    const w = getWorld(worldId);
    const have = cashOf(w, 'user');
    const j = await Engine.json([
      { role: 'system', content: `You run the shop in "${w.name}", a world on Squawk, a Twitter-like social network. ${w.description || ''}\n${w.rules?.trim() ? 'World rules:\n' + w.rules.trim() : ''}\nMoney here is called ${currencyName(w)}.\n\n${worldTone(w)}\n\n${HUMAN_RULES}\n\nOutput ONLY a JSON object.` },
      { role: 'user', content: `Stock the shop with exactly ${SHOP_SIZE} things the player can buy today, all specific to this world: food, clothes, gadgets, books, treatments, tickets, pets, oddities, luxuries… Prices fit this world's economy, from cheap everyday things to a few luxuries that cost far more than the player's ${have} ${currencyName(w)}. Each one changes the player's stats a little (bigger for pricier things).${w.inventory.length ? `\nThe player already owns: ${w.inventory.slice(-10).map((x) => x.name).join(', ')}.` : ''}\n\nReturn JSON: {"items": [{"name": "max 4 words", "desc": "one short sentence", "price": a whole number, "effects": {"happiness": 0, "health": 0, "smarts": 0, "looks": 0, "clout": 0}}]}\nEffects are integers from -10 to 15, mostly small, most of them 0.` },
    ]);
    const w2 = getWorld(worldId);
    if (!w2) return false;
    const names = new Set();
    const items = (Array.isArray(j.items) ? j.items : []).map((x) => ({ id: uid(), name: str(x?.name, 40), desc: str(x?.desc, 160), price: clamp(Math.round(Number(x?.price)) || 0, 1, 1e9), effects: cleanEffects(x?.effects) }))
      .filter((x) => x.name && !names.has(x.name.toLowerCase()) && names.add(x.name.toLowerCase()))
      .slice(0, SHOP_SIZE);
    if (items.length < 5) throw new Error("The AI didn't stock the shop. Try again.");
    for (const b of basic()) if (items.length < SHOP_SIZE && !names.has(b.name.toLowerCase())) items.push(b); // fill it up to 15
    items.sort((a, b) => a.price - b.price);
    w2.shop = { items, day: worldDay(w2) };
    Store.save();
    return true;
  }

  // Without an AI the shop sells everyday things.
  function stockBasic(w) {
    w.shop = { items: basic(), day: worldDay(w) };
    Store.save();
  }

  function buy(w, itemId) {
    const item = w.shop.items.find((x) => x.id === itemId);
    if (!item) return null;
    if (cashOf(w, 'user') < item.price) { toast(`You need ${fmtCash(w, item.price)}. You have ${fmtCash(w, cashOf(w, 'user'))}.`, 'error'); return null; }
    const again = owned(w, item.name) > 0; // a second one is less exciting
    w.inventory.push({ id: uid(), name: item.name, desc: item.desc, price: item.price, at: Date.now() });
    if (w.inventory.length > 200) w.inventory.splice(0, w.inventory.length - 200);
    w.counters.bought = (w.counters.bought || 0) + 1;
    return Life.apply(w, { effects: item.effects, cash: -item.price }, { kind: 'shop', label: `You bought ${item.name}`, text: item.desc, damp: again });
  }

  return { fresh, owned, restock, stockBasic, buy };
})();

// ================= UI =================

function shopHTML(w) {
  const busy = S.shopBusy === w.id;
  const have = cashOf(w, 'user');
  const stuff = [...w.inventory].reverse();
  const counts = new Map();
  for (const x of w.inventory) counts.set(x.name, (counts.get(x.name) || 0) + 1);
  const items = w.shop.items;
  return `
    <div class="shop-top">
      <span class="shop-wallet">${I.cash}<b>${esc(fmtCash(w, have))}</b></span>
      <span class="muted">New stock every day. ${activeProvider() ? '' : 'Connect an AI for things from this world.'}</span>
      <span class="grow"></span>
      <button class="btn ghost sm ${busy ? 'loading' : ''}" data-act="shop-restock" ${busy ? 'disabled' : ''}>${I.refresh}<span>New stock</span></button>
    </div>
    ${busy && !items.length ? '<div class="empty-state"><span class="spin"></span><p>Stocking the shelves…</p></div>' : `
    <div class="shop-grid">${items.map((it) => {
      const n = counts.get(it.name) || 0, short = have < it.price;
      const fx = STATS.filter((x) => it.effects[x.k]).map((x) => `<span class="fx ${it.effects[x.k] > 0 ? 'pos' : 'neg'}" style="--c:${x.color}">${it.effects[x.k] > 0 ? '+' : ''}${it.effects[x.k]} ${x.label}</span>`).join('');
      return `<div class="shop-item ${short ? 'short' : ''}">
        <div class="shop-item-top"><b>${esc(it.name)}</b>${n ? `<span class="pill">Owned${n > 1 ? ' ×' + n : ''}</span>` : ''}</div>
        <small class="muted">${esc(it.desc)}</small>
        ${fx ? `<div class="fx-row">${fx}</div>` : ''}
        <div class="shop-buy"><span class="shop-price">${esc(fmtCash(w, it.price))}</span><button class="btn ${short ? 'ghost' : 'primary'} sm" data-act="shop-buy" data-id="${it.id}" ${short || busy ? 'disabled' : ''}>${short ? 'Not enough' : 'Buy'}</button></div>
      </div>`;
    }).join('')}</div>`}
    <section class="life-card shop-stuff">
      <h3>Your stuff <span class="muted">${stuff.length}</span></h3>
      ${stuff.length ? `<div class="stuff-list">${stuff.slice(0, 60).map((x) => `<span class="stuff" title="${esc(x.desc || '')}">${esc(x.name)}<small class="muted">${esc(timeAgo(x.at))}</small></span>`).join('')}</div>` : '<p class="muted">Nothing yet. People notice what you own.</p>'}
    </section>`;
}

// Opening the shop: today's stock, made once a day.
function openShop(w) {
  if (Shop.fresh(w) || S.shopBusy === w.id) return;
  if (!activeProvider()) { if (!w.shop.items.length) Shop.stockBasic(w); return; }
  restockShop(w);
}

function restockShop(w) {
  if (!activeProvider()) { Shop.stockBasic(w); return refreshWorld(); }
  S.shopBusy = w.id;
  if (S.route.view === 'shop') refreshWorld();
  Life.queued(() => Shop.restock(w.id))
    .catch((e) => { toast(e.message, 'error'); if (!getWorld(w.id)?.shop.items.length) Shop.stockBasic(w); })
    .finally(() => { S.shopBusy = null; if (inWorld(w.id)) refreshWorld(); });
}

ACTIONS['shop-restock'] = () => { const w = curWorld(); userActed(w); restockShop(w); };

ACTIONS['shop-buy'] = (el) => {
  const w = curWorld(), it = w.shop.items.find((x) => x.id === el.dataset.id);
  if (!it || cashOf(w, 'user') < it.price) return;
  userActed(w);
  Undo.mark(w, `buying ${it.name}`);
  Life.clearFresh();
  const res = Shop.buy(w, it.id);
  if (!res) return;
  lifeLoading('');
  lifeResult(`You bought ${it.name}`, it.desc, res);
  refreshWorld();
};
