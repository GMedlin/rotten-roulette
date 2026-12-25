// Play chips, one wallet per player name, shared by every game on this phone.
// No cash value. Pure: storage and clock are passed in, so node tests use fakes.
// Frozen shared module: streams add helpers in their own files, not here.

export const KEY = "rr.chips";
export const START = 1000;
export const FLOOR = 500; // a broke wallet is topped up to this once per calendar day, on the phone's own clock
const LEDGER = 50;
const SETTLED = 200;

export const foldName = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
const day = (ms) => new Date(ms).toDateString(); // local, so the day turns at the player's midnight

export function createWallets({ storage, now = () => Date.now() } = {}) {
  function load() {
    try {
      const d = JSON.parse(storage.getItem(KEY));
      if (d && typeof d.w === "object" && Array.isArray(d.settled)) return d;
    } catch { /* blocked or corrupt storage starts fresh */ }
    return { w: {}, settled: [] };
  }
  function save(d) {
    try { storage.setItem(KEY, JSON.stringify(d)); } catch { /* storage blocked: chips last the session */ }
  }
  let data = load();

  function wallet(name) {
    const k = foldName(name);
    if (!k) throw new Error("wallet needs a name");
    let w = data.w[k];
    if (!w) w = data.w[k] = { bal: START, log: [{ t: now(), d: START, memo: "Welcome chips" }] };
    // Every change is logged, so the newest entry says which day the wallet went under the floor.
    // (Older wallets also hold a UTC `day`; it is ignored.)
    if (w.bal < FLOOR && day(w.log[0].t) !== day(now())) {
      w.log.unshift({ t: now(), d: FLOOR - w.bal, memo: "Daily top-up" });
      w.bal = FLOOR;
    }
    w.log = w.log.slice(0, LEDGER);
    return w;
  }

  function move(name, delta, memo) {
    const w = wallet(name);
    w.bal += delta;
    w.log.unshift({ t: now(), d: delta, memo });
    w.log = w.log.slice(0, LEDGER);
    save(data);
    return w.bal;
  }

  return {
    balance(name) { const b = wallet(name).bal; save(data); return b; },
    ledger(name) { return wallet(name).log.slice(); },
    // Takes chips; refuses (returns false) rather than going negative.
    stake(name, amount, memo = "Stake") {
      const n = Math.floor(amount);
      if (!(n >= 0) || wallet(name).bal < n) return false;
      if (n > 0) move(name, -n, memo);
      return true;
    },
    payout(name, amount, memo = "Payout") {
      const n = Math.floor(amount);
      if (!(n > 0)) return balanceOf(name);
      return move(name, n, memo);
    },
    // A night, bet or pot settles once by id: reloads and replays cannot pay twice.
    // `fn` runs only the first time; returns true if it ran.
    settleOnce(id, fn) {
      if (data.settled.includes(id)) return false;
      fn();
      data = load();
      data.settled.unshift(id);
      data.settled = data.settled.slice(0, SETTLED);
      save(data);
      return true;
    },
    // Entry fee a table can afford: never more than the poorest entrant holds.
    affordableFee(names, fee) {
      return Math.max(0, Math.min(Math.floor(fee), ...names.map((n) => wallet(n).bal)));
    },
    reset(name) { delete data.w[foldName(name)]; save(data); },
  };
  function balanceOf(name) { return wallet(name).bal; }
}
