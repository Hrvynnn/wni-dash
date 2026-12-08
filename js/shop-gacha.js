/* shop-gacha.js — Toko Rp (US8) dan Gacha berbobot dengan kupon quest (US9). */
'use strict';

class ShopSystem {
  constructor(storage) { this.storage = storage; }

  listItems() { return CHARACTER_CATALOG.filter(c => typeof c.price === 'number' && c.price > 0); }

  canBuy(id) {
    const c = getCharacter(id);
    if (c.id !== id || typeof c.price !== 'number' || c.price <= 0) return 'notForSale';
    if (this.storage.owns(id)) return 'owned';
    if (this.storage.rp < c.price) return 'funds';
    return 'ok';
  }

  buy(id) {
    const status = this.canBuy(id);
    if (status !== 'ok') return { ok: false, reason: status };
    const c = getCharacter(id);
    this.storage.spendRp(c.price);
    this.storage.unlock(id);
    return { ok: true, character: c };
  }
}

/* Pemilihan acak berbobot: r dalam [0, total), kurangi bobot sampai r < bobot entri. */
function rollWeighted(pool, rand = Math.random) {
  const total = pool.reduce((s, e) => s + e.weight, 0);
  let r = rand() * total;
  for (const entry of pool) {
    if (r < entry.weight) return entry;
    r -= entry.weight;
  }
  return pool[pool.length - 1];
}

function gachaRewardLabel(entry) {
  if (entry.reward.type === 'rp') return formatRpComma(entry.reward.amount);
  if (entry.reward.type === 'ticket') return `${entry.reward.amount} Kupon`;
  return getCharacter(entry.reward.id).name;
}

class GachaSystem {
  constructor(storage, rng = Math.random) {
    this.storage = storage;
    this.rng = rng;
  }

  canPull(bannerId = 'garuda') {
    const banner = getGachaBanner(bannerId);
    return this.storage.tickets >= banner.cost;
  }

  pull(bannerId = 'garuda') {
    const banner = getGachaBanner(bannerId);
    if (!this.storage.spendTickets(banner.cost)) {
      return { ok: false, reason: 'noTicket', cost: banner.cost, bannerId: banner.id };
    }
    const pool = getGachaPoolForBanner(banner.id);
    const entry = rollWeighted(pool, this.rng);
    const res = {
      ok: true,
      bannerId: banner.id,
      cost: banner.cost,
      entry,
      tier: entry.tier,
      type: entry.reward.type
    };
    if (entry.reward.type === 'rp') {
      this.storage.addRp(entry.reward.amount);
      res.amount = entry.reward.amount;
    } else if (entry.reward.type === 'ticket') {
      this.storage.addTickets(entry.reward.amount);
      res.tickets = entry.reward.amount;
    } else {
      res.id = entry.reward.id;
      res.isNew = this.storage.unlock(entry.reward.id);
      if (!res.isNew) {                                   // duplikat -> kompensasi Rp
        this.storage.addRp(CONFIG.GACHA_DUPLICATE_REFUND);
        res.refund = CONFIG.GACHA_DUPLICATE_REFUND;
      }
    }
    return res;
  }
}
