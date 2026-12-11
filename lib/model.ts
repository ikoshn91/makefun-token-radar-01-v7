// Token Radar v7, model "radar-4": one sealed snapshot in, a complete
// accounting of it out, and every number on the page traceable to a fit.
//
// All 758 protocols are accounted for, and the split is stated, not hidden:
//   - 219 farmable pre-token protocols ranked on the board (watchlist 40/40),
//     each with a costed, checkable farm plan and an expected-value line;
//   - 123 pre-token infrastructure protocols (exchanges, bridges, canonical
//     bridges, liquid staking) listed set-aside with the same model's implied
//     value and the reason they are not farm targets — ranking Bybit or a
//     wrapped-asset bridge as an airdrop target would be a category error;
//   - 416 token-bearing protocols listed live at the market's own value.
// 219 + 123 + 416 = 758. Nothing is dropped silently.
//
// Pricing is the fitted regression: over the 128 token-bearing comparables,
// log(market cap) is regressed on log(TVL) after winsorizing log mcap/TVL at
// the 5th/95th percentile; each category adds a shrunk mean residual
// (weight n/(n+5)). Slope 0.587, not 1: size buys a thinner multiple, so a
// flat multiple overprices giants. Held out (5-fold, pooled) median error
// 83.4%, vs 91.8% shrinkage, 89.6% flat, and two further baselines priced on
// identical folds in v7: median (quantile) regression and k-nearest
// comparables. The board is priced by radar-4 alone; the rest are evidence.
//
//   multiple   = exp(intercept + (slope - 1) x log(TVL) + category effect)
//   growthMult = 1 + clamp(change_7d, -60, +120)% x 0.5
//   maturity   = 0.6 + min(age_days, 1095) / 1095 x 0.4   (unknown age: 365)
//   launch     = 0.7 + 0.6 x category launch rate, nudged by age curve and
//                growth, bounded [0.5, 1.5]
//   implied    = TVL x multiple x growthMult x maturity x launch
//
// Ranges are the middle half of the fit (implied x exp(+/-0.6745 sigma)),
// calibration-checked held-out. Rank bands are a seeded 200-draw bootstrap.
// No name is special-cased; values are guarded finite, positive, whole and
// strictly distinct on the board.

export interface SnapshotProtocol {
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: number | null;
  listed_at: string | null; gecko_id: string | null; symbol: string | null;
}
export interface Snapshot {
  as_of: string; source: string; floor_usd: number;
  protocols: SnapshotProtocol[]; watchlist: string[];
}
export interface ModelConstants {
  shrink_k: number; winsor_low: number; winsor_high: number;
  growth_weight: number; growth_floor: number; growth_cap: number;
  maturity_floor: number; maturity_range: number; maturity_days: number;
  unknown_age_days: number; launch_prior: number;
  ev_farmers_share: number; ev_wallets: number;
}
export const MODEL: ModelConstants = {
  shrink_k: 5, winsor_low: 0.05, winsor_high: 0.95,
  growth_weight: 0.5, growth_floor: -60, growth_cap: 120,
  maturity_floor: 0.6, maturity_range: 0.4, maturity_days: 1095,
  unknown_age_days: 365, launch_prior: 5,
  ev_farmers_share: 0.1, ev_wallets: 25000,
};
export const MODEL_VERSION = 'radar-4';
export const AGE_BUCKETS: Array<[number, number]> = [[0, 180], [180, 365], [365, 730], [730, 1095], [1095, 999999]];
export const BOOTSTRAP_DRAWS = 200;
export const BOOTSTRAP_SEED = 20261211;
export const KFOLDS = 5;
export const IMPLIED_CAP_USD = 100_000_000_000_000;

export interface FarmStep { text: string; cost: string; time: string; gas_usd: number; time_min: number; }
export interface FarmTotal {
  gas_usd: number; capital_usd: number; active_min: number;
  hold_days: number; weeks: number; ev_usd: number;
  ev_launch_prob: number; ev_share: number;
}
export interface BoardRow {
  rank: number; slug: string; name: string; category: string | null;
  chains: string[]; tvl_usd: number; change_7d: number | null;
  mcap_usd: number | null; listed_at: string | null;
  gecko_id: string | null; symbol: string | null;
  token_status: 'pre-token'; age_days: number | null;
  implied_value_usd: number;
  model: {
    multiple: number; comparables: number;
    multiple_low: number; multiple_high: number;
    value_low_usd: number; value_high_usd: number; if_launches_usd: number;
    launch_factor: number; launch_category: number; launch_age: number;
    launch_growth: number; launch_prob: number;
    growth_pct: number; growth_multiplier: number; maturity_multiplier: number;
    age_days: number | null; rank_low: number; rank_high: number;
  };
  farm_steps: string[];
}
export interface RadarRow {
  rank: number; slug: string; name: string; category: string | null;
  chains: string[]; tvl_usd: number; change_7d: number | null;
  age_days: number | null; implied_value_usd: number; if_launches_usd: number;
  value_low_usd: number; value_high_usd: number; multiple: number;
  comparables: number; launch_factor: number; launch_prob: number;
  growth_multiplier: number; maturity_multiplier: number; growth_pct: number;
  rank_low: number; rank_high: number; log_tvl: number; cat_effect: number;
  farm_steps: string[]; farm_total: FarmTotal; watch: boolean;
}
/** Set-aside infrastructure, same model price, unranked, reason stated. */
export interface InfraRow {
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; age_days: number | null;
  implied_value_usd: number; multiple: number; reason: string;
}
/** Token-bearing protocol at the market's own value; never model-priced. */
export interface LiveRow {
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; mcap_usd: number | null; change_7d: number | null;
  symbol: string | null;
}
/** One token-bearing comparable, for nearest-neighbour display in detail. */
export interface ComparableRow {
  name: string; category: string; tvl_usd: number; mcap_usd: number; ratio: number;
}
export interface CategoryStat {
  category: string; protocols: number; ranked: number; comparables: number;
  launch_rate: number; median: number | null; effect: number; multiple: number;
}
export interface RuleValidation {
  pooled_med_ape_pct: number; pooled_mean_ape_pct: number;
  folds_med_ape_pct: number; folds_mean_ape_pct: number; fold_meds_pct: number[];
}
export interface Validation {
  folds: number; train_size: number; test_size: number;
  flat: RuleValidation; shrink: RuleValidation; regression: RuleValidation;
  quantile: RuleValidation; knn: RuleValidation;
  single_split: {
    train: number; test: number;
    flat_med_ape_pct: number; shrink_med_ape_pct: number; regression_med_ape_pct: number;
    flat_full_med_ape_pct: number; shrink_full_med_ape_pct: number; regression_full_med_ape_pct: number;
  };
  by_category: Array<{ category: string; n: number; regression_med_ape_pct: number; shrink_med_ape_pct: number; flat_med_ape_pct: number }>;
}
/** Diagnostics that keep the model honest beyond the headline error. */
export interface Diagnostics {
  band_mid: { nominal_pct: number; inside_pct: number; n: number };
  band_wide: { nominal_pct: number; inside_pct: number; n: number };
  fold_intercepts: number[]; fold_slopes: number[];
  loco: Array<{ category: string; comparables: number; top10_overlap: number; top_row_change_pct: number }>;
  factor_off: Array<{ factor: string; top10_overlap: number; note: string }>;
}
export interface RegressionSummary {
  intercept: number; slope: number; sigma: number;
  winsor_low_value: number; winsor_high_value: number; comparables: number;
}
export interface Coverage {
  protocols: number; pre_token: number; ranked: number;
  watchlist: number; watchlist_covered: number;
  set_aside_infrastructure: number;
  set_aside_breakdown: Array<{ category: string; n: number }>;
  live_token: number; comparables: number; accounted: number;
}
export interface ModelSummary {
  model_version: string; as_of: string; floor_usd: number;
  coverage: Coverage; board_size: number; infra_size: number; live_size: number;
  comparables: number; global_median: number; regression: RegressionSummary;
  validation: Validation;
  calibration: Array<{ label: string; n: number; median_pred_over_actual: number; median_ape_pct: number }>;
  diagnostics: Diagnostics;
  bootstrap_draws: number; bootstrap_median_band_top40: number; bootstrap_median_band_all: number;
  global_launch_rate: number; age_bucket_rates: number[]; categories: CategoryStat[];
}
export interface RadarData {
  as_of: string; source: string; floor_usd: number; model: ModelConstants;
  model_version: string; coverage: Coverage; board_size: number;
  infra_size: number; live_size: number; comparables: number;
  global_median: number; regression: RegressionSummary; validation: Validation;
  calibration: ModelSummary['calibration']; diagnostics: Diagnostics;
  bootstrap_median_band_top40: number; bootstrap_median_band_all: number;
  global_launch_rate: number; age_bucket_rates: number[]; categories: CategoryStat[];
  gas_assumptions: Array<{ chain: string; usd_per_tx: number }>;
  ev_assumptions: { farmers_share: number; wallets: number; share_each: number };
  scatter: Array<{ slug: string; category: string; log_tvl: number; log_mcap: number }>;
  comparables_list: ComparableRow[];
  playbooks: Array<[string, string, string, string, string]>;
  limitations: string[];
  rows: RadarRow[]; infra: InfraRow[]; live: LiveRow[];
}
export class SnapshotError extends Error {
  constructor(message: string) { super(message); this.name = 'SnapshotError'; }
}

const DAY_MS = 86_400_000;
const finite = (v: unknown, fb: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const wholeDollars = (v: number): number => (Number.isFinite(v) ? clamp(Math.round(v), 1, IMPLIED_CAP_USD) : 1);
const roundTo = (v: number, places: number): number => { const f = 10 ** places; return Math.round(v * f) / f; };
const round1 = (n: number): number => Math.round(n * 10) / 10;

export function median(xs: number[]): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  return n % 2 === 1 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2;
}
export function percentile(xs: number[], q: number): number | null {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const i = (s.length - 1) * q;
  const lo = Math.floor(i); const hi = Math.ceil(i);
  return s[lo]! + (s[hi]! - s[lo]!) * (i - lo);
}
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}
function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** No token recorded: no market cap, no CoinGecko id, no symbol. */
export const isPreToken = (p: SnapshotProtocol): boolean =>
  p.mcap_usd === null && p.gecko_id === null && p.symbol === null;

/** Infrastructure a farmer cannot farm for a launch; all else pre-token ranks. */
const SET_ASIDE = new Set(['CEX', 'Bridge', 'Canonical Bridge', 'Liquid Staking']);
export const isRankable = (p: SnapshotProtocol): boolean =>
  isPreToken(p) && !SET_ASIDE.has(p.category ?? '');
export const isInfra = (p: SnapshotProtocol): boolean =>
  isPreToken(p) && SET_ASIDE.has(p.category ?? '');
const isComparable = (p: SnapshotProtocol): boolean =>
  !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0;

const INFRA_REASON: Record<string, string> = {
  CEX: 'Centralized exchange: custody balances, not a farmable launch candidate.',
  Bridge: 'Bridge: wrapped-asset plumbing; its TVL is other chains\u2019 collateral.',
  'Canonical Bridge': 'Canonical bridge: chain infrastructure, not a launch candidate.',
  'Liquid Staking': 'Liquid staking: the receipt already trades; TVL is staked collateral.',
};

const chainOf = (p: SnapshotProtocol): string => (p.chains.length > 0 ? p.chains[0]! : 'its main chain');

/** Gas per transaction in USD — a labelled assumption, not snapshot data. */
export function gasPerTx(chain: string): number {
  const c = chain.toLowerCase();
  if (c === 'ethereum') return 8;
  if (c === 'solana') return 0.02;
  if (c === 'binance smart chain' || c === 'bnb chain' || c === 'bsc') return 0.2;
  if (c === 'polygon') return 0.05;
  if (['base', 'optimism', 'arbitrum', 'zksync', 'linea', 'blast', 'mode', 'scroll', 'avalanche'].includes(c)) return 0.3;
  return 1;
}
export const GAS_ASSUMPTIONS: Array<{ chain: string; usd_per_tx: number }> = [
  { chain: 'Ethereum', usd_per_tx: 8 },
  { chain: 'Solana', usd_per_tx: 0.02 },
  { chain: 'Base / Optimism / Arbitrum / other L2s', usd_per_tx: 0.3 },
  { chain: 'BNB Chain', usd_per_tx: 0.2 },
  { chain: 'Polygon', usd_per_tx: 0.05 },
  { chain: 'Any other chain', usd_per_tx: 1 },
];

const capitalFor = (p: SnapshotProtocol): number =>
  p.tvl_usd >= 5_000_000_000 ? 250 : p.tvl_usd >= 1_000_000_000 ? 150 : p.tvl_usd >= 100_000_000 ? 100 : 50;
const holdDaysFor = (age: number | null): number => (age === null ? 45 : age < 180 ? 60 : age < 365 ? 45 : 30);

interface CategoryVerbs { action: string; weekly: string; risk: string; exit: string; }
function verbsFor(p: SnapshotProtocol): CategoryVerbs {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return {
    action: `Supply USDC to ${name} against collateral and borrow a small sum, keeping the health factor above 2.0 at all times.`,
    weekly: `Repay a slice of the borrow and add a little to the supply so both sides of the book stay active.`,
    risk: `A sharp price fall can liquidate a borrow; a health factor above 2 survives roughly a 40% drop.`,
    exit: `Repay the borrow in full first, then withdraw the supply.`,
  };
  if (c.includes('dex') || c.includes('liquidity manager')) return {
    action: `Add liquidity to ${name}'s deepest pool in a tight range around the live price and keep the position in range.`,
    weekly: `Re-centre the range on the price whenever it drifts outside it, and collect any fees.`,
    risk: `Impermanent loss: a large price move leaves the position holding the falling side of the pair.`,
    exit: `Remove the liquidity, swap both sides back to USDC and close the range.`,
  };
  if (c.includes('curator') || c.includes('allocator') || c.includes('vault')) return {
    action: `Deposit into a ${name} vault and hold the vault shares while its curator allocates the funds.`,
    weekly: `Read the vault's allocation note and top up when a new strategy opens.`,
    risk: `Curator strategies carry smart-contract risk; the vault's audit page names what is covered.`,
    exit: `Redeem the shares for the underlying assets and withdraw them.`,
  };
  if (c.includes('restak')) return {
    action: `Restake through ${name} and hold the receipt token so the position stays delegated and earning.`,
    weekly: `Restake the rewards so the position compounds, and check the operator set has not changed.`,
    risk: `Slashing and unbonding delays apply; the protocol's own page states both before you stake.`,
    exit: `Unbond the stake, wait out the unbonding window, then withdraw the asset.`,
  };
  if (c.includes('yield') || c.includes('farm')) return {
    action: `Enter ${name}'s largest yield pool and stake the receipt token where the app allows it.`,
    weekly: `Claim the yield and put it back into the same pool.`,
    risk: `Yield fades when emissions end; a pool paying only emissions is not a lasting return.`,
    exit: `Unstake the receipt, pull the deposit out and sell the claimed yield.`,
  };
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) return {
    action: `Post USDC as margin on ${name} and open one small hedged trade, at most a tenth of the deposit.`,
    weekly: `Rebalance the hedge so net exposure stays near zero, and add one small trade.`,
    risk: `Leverage liquidates quickly; capping margin at a tenth of the deposit caps the loss there too.`,
    exit: `Close every trade, withdraw the margin and leave no open order.`,
  };
  if (c.includes('stable') || c.includes('rwa')) return {
    action: `Mint or hold the stable asset through ${name} and keep it in the protocol's vault.`,
    weekly: `Check the peg and the vault's yield note; add funds while the peg holds within a cent.`,
    risk: `A depeg cuts the holding's value; the reserve page shows what backs each unit.`,
    exit: `Redeem the stable asset for its backing and withdraw.`,
  };
  if (c.includes('prediction')) return {
    action: `Fund an account on ${name} and take one small position in a market that settles after the hold window.`,
    weekly: `Add one position a week in a market with a different outcome, each one small.`,
    risk: `A market can settle against you; small positions keep any single loss under a tenth of capital.`,
    exit: `Let the markets settle, collect the winnings and withdraw the balance.`,
  };
  if (c.includes('staking')) return {
    action: `Stake through ${name} and keep the receipt token in your wallet for the whole hold window.`,
    weekly: `Restake the rewards and confirm the validator or operator set is unchanged.`,
    risk: `Slashing and unbonding delays apply; check both on the protocol's own page first.`,
    exit: `Unbond, wait out the window, and withdraw the asset.`,
  };
  if (c.includes('insurance')) return {
    action: `Buy cover from ${name} for a position you already hold and keep the policy receipt.`,
    weekly: `Check the cover's expiry and renew it before it lapses.`,
    risk: `Cover pays only for the events its policy names; read the exclusions before you buy.`,
    exit: `Let the policy run to expiry, or cancel it for any refund the policy offers.`,
  };
  if (c.includes('launchpad')) return {
    action: `Stake the qualifying asset on ${name} and register for the next sale window.`,
    weekly: `Vote, or finish the week's qualifying task the launchpad asks for.`,
    risk: `A sale can sell out before your allocation fills; never pay a third party for a slot.`,
    exit: `Unstake the qualifying asset once the sale window closes and withdraw it.`,
  };
  if (c.includes('privacy')) return {
    action: `Make a small deposit into ${name} and keep the note or receipt somewhere only you can reach.`,
    weekly: `Make one small withdrawal and re-deposit so the activity spans several weeks.`,
    risk: `Losing the note can mean losing the deposit; back it up offline before you fund it.`,
    exit: `Withdraw in full to a fresh address and keep the receipt.`,
  };
  return {
    action: `Put USDC into ${name} and keep the position open in its app for the whole hold window.`,
    weekly: `Make one qualifying action in the app, such as a deposit, a swap or a vote.`,
    risk: `Smart-contract risk applies to every position; never deposit more than the plan names.`,
    exit: `Withdraw the deposit in full and close the position in the app.`,
  };
}

export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

export interface PricingFit {
  intercept: number; slope: number; sigma: number;
  winsorLow: number; winsorHigh: number; globalMedian: number;
  byCategory: Map<string, { n: number; effect: number; medianRatio: number | null }>;
}

/**
 * Fit pricing on comparables: winsorize log mcap/TVL at the 5th/95th
 * percentile, least-squares log(mcap) on log(TVL), then each category's
 * shrunk mean residual (n/(n+5)) as its effect. Sigma is the residual spread
 * after category effects — it sets every row's value range.
 */
export function fitPricing(comparables: SnapshotProtocol[], model: ModelConstants = MODEL): PricingFit {
  const logRatios = comparables.map((p) => Math.log(p.mcap_usd! / p.tvl_usd));
  const winsorLow = percentile(logRatios, model.winsor_low) ?? 0;
  const winsorHigh = percentile(logRatios, model.winsor_high) ?? 0;
  const win = (r: number): number => clamp(r, winsorLow, winsorHigh);
  const ratios = comparables.map((p) => p.mcap_usd! / p.tvl_usd);
  const globalMedian = median(ratios.map((r) => Math.exp(win(Math.log(r))))) ?? 0;
  let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
  const rows: Array<{ x: number; y: number; cat: string }> = [];
  for (const p of comparables) {
    const x = Math.log(p.tvl_usd);
    const y = x + win(Math.log(p.mcap_usd! / p.tvl_usd));
    rows.push({ x, y, cat: p.category ?? '(none)' });
    n++; sx += x; sy += y; sxx += x * x; sxy += x * y;
  }
  const denom = n * sxx - sx * sx;
  const slope = denom === 0 ? 1 : (n * sxy - sx * sy) / denom;
  const intercept = n === 0 ? 0 : (sy - slope * sx) / n;
  const residByCat = new Map<string, number[]>();
  for (const r of rows) {
    const pred = intercept + slope * r.x;
    if (!residByCat.has(r.cat)) residByCat.set(r.cat, []);
    residByCat.get(r.cat)!.push(r.y - pred);
  }
  const byCategory = new Map<string, { n: number; effect: number; medianRatio: number | null }>();
  for (const [c, rs] of residByCat) {
    const w = rs.length / (rs.length + model.shrink_k);
    const mean = rs.reduce((a, b) => a + b, 0) / rs.length;
    const catRatios = comparables.filter((p) => (p.category ?? '(none)') === c).map((p) => p.mcap_usd! / p.tvl_usd);
    byCategory.set(c, { n: rs.length, effect: w * mean, medianRatio: median(catRatios) });
  }
  let ss = 0;
  for (const r of rows) {
    const pred = intercept + slope * r.x + byCategory.get(r.cat)!.effect;
    ss += (r.y - pred) * (r.y - pred);
  }
  const sigma = n === 0 ? 0 : Math.sqrt(ss / n);
  return { intercept, slope, sigma, winsorLow, winsorHigh, globalMedian, byCategory };
}

/** Fitted mcap/TVL multiple for one protocol; guarded finite and positive. */
export function fittedMultiple(p: SnapshotProtocol, fit: PricingFit): number {
  const cat = fit.byCategory.get(p.category ?? '(none)');
  const effect = cat === undefined ? 0 : cat.effect;
  const fallback = fit.globalMedian > 0 && Number.isFinite(fit.globalMedian) ? fit.globalMedian : 1;
  if (!(p.tvl_usd > 0) || !Number.isFinite(p.tvl_usd)) return fallback;
  const exponent = fit.intercept + (fit.slope - 1) * Math.log(p.tvl_usd) + effect;
  if (!Number.isFinite(exponent)) return fallback;
  const multiple = Math.exp(clamp(exponent, -30, 30));
  return Number.isFinite(multiple) && multiple > 0 ? multiple : fallback;
}

/**
 * Median (quantile) regression baseline, same winsorized target: iteratively
 * reweighted least squares with weights 1/max(|residual|, eps) converges to
 * the conditional median line; category adds a shrunk median residual.
 * Comparison only — the board is priced by radar-4.
 */
export interface QuantileFit {
  intercept: number; slope: number;
  byCategory: Map<string, { n: number; effect: number }>;
}
export function fitQuantile(comparables: SnapshotProtocol[], model: ModelConstants = MODEL): QuantileFit {
  const logRatios = comparables.map((p) => Math.log(p.mcap_usd! / p.tvl_usd));
  const wl = percentile(logRatios, model.winsor_low) ?? 0;
  const wh = percentile(logRatios, model.winsor_high) ?? 0;
  const rows = comparables.map((p) => {
    const x = Math.log(p.tvl_usd);
    return { x, y: x + clamp(Math.log(p.mcap_usd! / p.tvl_usd), wl, wh), cat: p.category ?? '(none)' };
  });
  let intercept = 0, slope = 1;
  for (let iter = 0; iter < 60; iter++) {
    let sw = 0, swx = 0, swy = 0, swxx = 0, swxy = 0;
    for (const r of rows) {
      const resid = r.y - (intercept + slope * r.x);
      const w = 1 / Math.max(Math.abs(resid), 0.02);
      sw += w; swx += w * r.x; swy += w * r.y; swxx += w * r.x * r.x; swxy += w * r.x * r.y;
    }
    const denom = sw * swxx - swx * swx;
    if (denom === 0 || sw === 0) break;
    const nextSlope = (sw * swxy - swx * swy) / denom;
    const nextIntercept = (swy - nextSlope * swx) / sw;
    const done = Math.abs(nextSlope - slope) < 1e-10 && Math.abs(nextIntercept - intercept) < 1e-10;
    slope = nextSlope; intercept = nextIntercept;
    if (done) break;
  }
  const residByCat = new Map<string, number[]>();
  for (const r of rows) {
    if (!residByCat.has(r.cat)) residByCat.set(r.cat, []);
    residByCat.get(r.cat)!.push(r.y - (intercept + slope * r.x));
  }
  const byCategory = new Map<string, { n: number; effect: number }>();
  for (const [c, rs] of residByCat) {
    const w = rs.length / (rs.length + model.shrink_k);
    byCategory.set(c, { n: rs.length, effect: w * (median(rs) ?? 0) });
  }
  return { intercept, slope, byCategory };
}
export function quantileMultiple(p: SnapshotProtocol, fit: QuantileFit, fallback: number): number {
  if (!(p.tvl_usd > 0) || !Number.isFinite(p.tvl_usd)) return fallback;
  const effect = fit.byCategory.get(p.category ?? '(none)')?.effect ?? 0;
  const exponent = fit.intercept + (fit.slope - 1) * Math.log(p.tvl_usd) + effect;
  if (!Number.isFinite(exponent)) return fallback;
  const m = Math.exp(clamp(exponent, -30, 30));
  return Number.isFinite(m) && m > 0 ? m : fallback;
}

/**
 * k-nearest-comparables baseline: the median winsorized mcap/TVL of the 8
 * comparables closest in log TVL, with a 0.75 log-unit penalty for a
 * different category. Comparison only.
 */
export function knnMultiple(p: SnapshotProtocol, train: SnapshotProtocol[], model: ModelConstants = MODEL): number {
  if (train.length === 0 || !(p.tvl_usd > 0)) return 1;
  const logRatios = train.map((q) => Math.log(q.mcap_usd! / q.tvl_usd));
  const wl = percentile(logRatios, model.winsor_low) ?? 0;
  const wh = percentile(logRatios, model.winsor_high) ?? 0;
  const x = Math.log(p.tvl_usd);
  const near = train
    .map((q) => ({
      d: Math.abs(Math.log(q.tvl_usd) - x) + ((q.category ?? '(none)') === (p.category ?? '(none)') ? 0 : 0.75),
      lr: clamp(Math.log(q.mcap_usd! / q.tvl_usd), wl, wh),
      slug: q.slug,
    }))
    .sort((a, b) => a.d - b.d || (a.slug < b.slug ? -1 : 1))
    .slice(0, 8);
  const m = Math.exp(median(near.map((n) => n.lr)) ?? 0);
  return Number.isFinite(m) && m > 0 ? m : 1;
}

export interface LaunchFit {
  globalRate: number;
  byCategory: Map<string, { n: number; tokens: number; rate: number }>;
  bucketRates: number[];
}
/** Launch rates from the pool itself: global, per-category (shrunk), per age bucket. */
export function fitLaunch(pool: SnapshotProtocol[], asOf: string, model: ModelConstants = MODEL): LaunchFit {
  const total = pool.length;
  const tokens = pool.filter((p) => !isPreToken(p)).length;
  const globalRate = total === 0 ? 0 : tokens / total;
  const byCategory = new Map<string, { n: number; tokens: number; rate: number }>();
  for (const p of pool) {
    const c = p.category ?? '(none)';
    if (!byCategory.has(c)) byCategory.set(c, { n: 0, tokens: 0, rate: 0 });
    const s = byCategory.get(c)!;
    s.n++;
    if (!isPreToken(p)) s.tokens++;
  }
  for (const s of byCategory.values()) s.rate = (s.tokens + model.launch_prior * globalRate) / (s.n + model.launch_prior);
  const bucketRates = AGE_BUCKETS.map(([lo, hi]) => {
    const ps = pool.filter((p) => {
      const a = ageDays(asOf, p.listed_at);
      return a !== null && a >= lo && a < hi;
    });
    return ps.length === 0 ? globalRate : ps.filter((p) => !isPreToken(p)).length / ps.length;
  });
  return { globalRate, byCategory, bucketRates };
}

export interface LaunchFactor { factor: number; category: number; age: number; growth: number; prob: number; }
/**
 * Launch factor = 0.7 + 0.6 x category launch rate, nudged by the age curve
 * and by 7-day growth, bounded to [0.5, 1.5]. The category rate doubles as
 * the launch probability in EV.
 */
export function launchFactor(p: SnapshotProtocol, asOf: string, fit: LaunchFit, model: ModelConstants = MODEL): LaunchFactor {
  const cat = fit.byCategory.get(p.category ?? '(none)');
  const rate = cat === undefined ? fit.globalRate : cat.rate;
  const categoryPart = 0.7 + 0.6 * rate;
  let agePart = 0;
  const age = ageDays(asOf, p.listed_at);
  if (age !== null && fit.globalRate > 0) {
    const bi = age < 180 ? 0 : age < 365 ? 1 : age < 730 ? 2 : age < 1095 ? 3 : 4;
    agePart = clamp((fit.bucketRates[bi]! - fit.globalRate) / fit.globalRate, -1, 1);
  }
  const growth = clamp(finite(p.change_7d, 0), model.growth_floor, model.growth_cap);
  const growthPart = clamp(growth, -30, 30) / 30;
  const factor = clamp(0.7 + 0.6 * rate + 0.1 * agePart + 0.1 * growthPart, 0.5, 1.5);
  return { factor, category: categoryPart, age: agePart, growth: growthPart, prob: rate };
}

export interface ScoredProtocol {
  implied: number; ifLaunches: number; valueLow: number; valueHigh: number;
  multiple: number; multipleLow: number; multipleHigh: number;
  comparables: number; catEffect: number; logTvl: number;
  launch: LaunchFactor; growthPct: number; growthMult: number;
  maturityMult: number; age: number | null;
}
export function scoreProtocol(p: SnapshotProtocol, asOf: string, pricing: PricingFit, launch: LaunchFit, model: ModelConstants = MODEL): ScoredProtocol {
  const cat = pricing.byCategory.get(p.category ?? '(none)');
  const multiple = fittedMultiple(p, pricing);
  const band = Math.exp(0.6745 * (Number.isFinite(pricing.sigma) ? pricing.sigma : 0));
  const growthPct = clamp(finite(p.change_7d, 0), model.growth_floor, model.growth_cap);
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const age = ageDays(asOf, p.listed_at);
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const lf = launchFactor(p, asOf, launch, model);
  const tvl = Number.isFinite(p.tvl_usd) && p.tvl_usd > 0 ? p.tvl_usd : 0;
  const base = tvl * multiple * growthMult * maturityMult;
  const implied = wholeDollars(base * lf.factor);
  return {
    implied, ifLaunches: wholeDollars(base),
    valueLow: wholeDollars(implied / band), valueHigh: wholeDollars(implied * band),
    multiple, multipleLow: multiple / band, multipleHigh: multiple * band,
    comparables: cat === undefined ? 0 : cat.n,
    catEffect: cat === undefined ? 0 : cat.effect,
    logTvl: tvl > 0 ? Math.log(tvl) : 0,
    launch: lf, growthPct, growthMult, maturityMult, age,
  };
}

/**
 * One protocol's costed farm plan: eight checkable steps with dollar costs,
 * hold time and a log, derived from its own category, chain, TVL and age.
 * Step five is the expected-value line with its share assumption stated.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, evUsd: number, evProb: number, impliedUsd: number, model: ModelConstants = MODEL): { steps: FarmStep[]; total: FarmTotal } {
  const chain = chainOf(p);
  const gas = gasPerTx(chain);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const weeks = Math.max(1, Math.ceil(hold / 7));
  const verbs = verbsFor(p);
  const weeklyGas = Math.round(gas * 10) / 10;
  const shareEach = model.ev_farmers_share / model.ev_wallets;
  const steps: FarmStep[] = [
    { text: `Open a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: `under $${Math.max(1, Math.round(gas))} of gas for the first transaction`, time: '5 minutes', gas_usd: gas, time_min: 5 },
    { text: `${verbs.action} Put $${capital} in on ${chain}.`,
      cost: `$${capital} of capital and about $${gas} of gas`, time: '15 minutes to set up', gas_usd: gas, time_min: 15 },
    { text: `${verbs.weekly} Do this once a week for ${weeks} weeks so the activity spans ${weeks} weekly snapshots.`,
      cost: `about $${weeklyGas} of gas a week`, time: '10 minutes a week', gas_usd: weeklyGas * weeks, time_min: 10 * weeks },
    { text: `Hold the position for at least ${hold} days; a position opened and closed inside one snapshot rarely counts.`,
      cost: `the $${capital} stays in the position`, time: `${hold} days`, gas_usd: 0, time_min: 0 },
    { text: `Expected value: about $${evUsd.toLocaleString('en-US')} if it launches at the $${impliedUsd.toLocaleString('en-US')} implied value — a ${Math.round(evProb * 100)}% launch chance times a ${(shareEach * 100).toFixed(4)}% share of the launch, against the gas below and $${capital} at risk. An estimate, never a promise.`,
      cost: `see the plan total`, time: '2 minutes to check', gas_usd: 0, time_min: 2 },
    { text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim', time: '10 minutes', gas_usd: gas, time_min: 10 },
    { text: `Risk: ${verbs.risk} ${verbs.exit}`,
      cost: `about $${gas} of gas to unwind`, time: '15 minutes to unwind', gas_usd: gas, time_min: 15 },
    { text: `Log the wallet, every date, amount and transaction hash in a farm log so you can repeat the position or unwind it cleanly.`,
      cost: 'nothing but the log', time: '5 minutes', gas_usd: 0, time_min: 0 },
  ];
  const total: FarmTotal = {
    gas_usd: Math.round(steps.reduce((n, s) => n + s.gas_usd, 0) * 100) / 100,
    capital_usd: capital,
    active_min: steps.reduce((n, s) => n + s.time_min, 0),
    hold_days: hold, weeks, ev_usd: evUsd,
    ev_launch_prob: Math.round(evProb * 1000) / 1000, ev_share: shareEach,
  };
  return { steps, total };
}

/** EV of farming one protocol: launch chance x farmer share x implied value. */
export function expectedValue(impliedUsd: number, launchProb: number, model: ModelConstants = MODEL): number {
  const ev = launchProb * (model.ev_farmers_share / model.ev_wallets) * impliedUsd;
  return Number.isFinite(ev) ? Math.max(0, Math.round(ev)) : 0;
}

// ---------------------------------------------------------------- validation

type RuleName = 'flat' | 'shrink' | 'regression' | 'quantile' | 'knn';
type FoldErrors = Record<RuleName, number[]>;
const RULES: RuleName[] = ['flat', 'shrink', 'regression', 'quantile', 'knn'];
const emptyErrors = (): FoldErrors => ({ flat: [], shrink: [], regression: [], quantile: [], knn: [] });
const apeOf = (pred: number, actual: number): number => Math.abs(pred - actual) / actual;

interface TrainFits {
  pricing: PricingFit; quantile: QuantileFit; train: SnapshotProtocol[];
  globalMedian: number; shrinkCache: Map<string, number>;
}
function fitTrain(train: SnapshotProtocol[], model: ModelConstants): TrainFits {
  const pricing = fitPricing(train, model);
  const quantile = fitQuantile(train, model);
  const ratios = train.map((q) => q.mcap_usd! / q.tvl_usd);
  const wl = percentile(ratios, model.winsor_low) ?? 0;
  const wh = percentile(ratios, model.winsor_high) ?? 0;
  const win = (r: number): number => clamp(r, wl, wh);
  const globalMedian = median(ratios.map(win)) ?? 0;
  const shrinkCache = new Map<string, number>();
  for (const q of train) {
    const c = q.category ?? '(none)';
    if (shrinkCache.has(c)) continue;
    const cat = train.filter((x) => (x.category ?? '(none)') === c).map((x) => win(x.mcap_usd! / x.tvl_usd));
    const w = cat.length / (cat.length + model.shrink_k);
    shrinkCache.set(c, w * (median(cat) ?? globalMedian) + (1 - w) * globalMedian);
  }
  return { pricing, quantile, train, globalMedian, shrinkCache };
}
const growthMultOf = (p: SnapshotProtocol, model: ModelConstants): number =>
  1 + (clamp(finite(p.change_7d, 0), model.growth_floor, model.growth_cap) / 100) * model.growth_weight;
function maturityMultOf(p: SnapshotProtocol, asOf: string, model: ModelConstants): number {
  const a = ageDays(asOf, p.listed_at) ?? model.unknown_age_days;
  return model.maturity_floor + (Math.min(Math.max(a, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
}
/** All five pricing rules on identical factors; only the multiple differs. */
function predictAll(p: SnapshotProtocol, asOf: string, fits: TrainFits, launch: LaunchFit, model: ModelConstants): Record<RuleName, number> {
  const base = p.tvl_usd * growthMultOf(p, model) * maturityMultOf(p, asOf, model)
    * launchFactor(p, asOf, launch, model).factor;
  const shrinkMult = fits.shrinkCache.get(p.category ?? '(none)') ?? fits.globalMedian;
  return {
    flat: base * fits.globalMedian,
    shrink: base * shrinkMult,
    regression: base * fittedMultiple(p, fits.pricing),
    quantile: base * quantileMultiple(p, fits.quantile, fits.globalMedian),
    knn: base * knnMultiple(p, fits.train, model),
  };
}
function summarizeErrors(errs: number[]): { med: number; mean: number } {
  if (errs.length === 0) return { med: 0, mean: 0 };
  return { med: (median(errs) ?? 0) * 100, mean: (errs.reduce((a, b) => a + b, 0) / errs.length) * 100 };
}

/**
 * Held-out validation: 5-fold by slug hash (pooled, per-fold, per-category
 * median APE for five pricing rules on identical splits and factors), the
 * single parity split earlier versions published, plus band calibration and
 * fold coefficient stability from the same folds.
 */
export function validateModel(snapshot: Snapshot, model: ModelConstants = MODEL): { validation: Validation; band: Diagnostics['band_mid']; bandWide: Diagnostics['band_wide']; foldIntercepts: number[]; foldSlopes: number[] } {
  const comps = snapshot.protocols.filter(isComparable);
  const pre = snapshot.protocols.filter(isPreToken);
  const pooled = emptyErrors();
  const foldMeds = emptyErrors();
  const foldMeans = emptyErrors();
  const byCat = new Map<string, FoldErrors>();
  const foldIntercepts: number[] = [];
  const foldSlopes: number[] = [];
  let bandIn = 0, bandWideIn = 0, bandN = 0;
  let trainSize = 0, testSize = 0;
  for (let fold = 0; fold < KFOLDS; fold++) {
    const test = comps.filter((p) => hashStr(p.slug) % KFOLDS === fold);
    const train = comps.filter((p) => hashStr(p.slug) % KFOLDS !== fold);
    trainSize = train.length; testSize = test.length;
    const fits = fitTrain(train, model);
    foldIntercepts.push(roundTo(fits.pricing.intercept, 4));
    foldSlopes.push(roundTo(fits.pricing.slope, 4));
    const launch = fitLaunch([...train, ...pre], snapshot.as_of, model);
    const midFactor = Math.exp(0.6745 * fits.pricing.sigma);
    const wideFactor = Math.exp(1.2816 * fits.pricing.sigma);
    const errs = emptyErrors();
    for (const p of test) {
      const pred = predictAll(p, snapshot.as_of, fits, launch, model);
      const c = p.category ?? '(none)';
      if (!byCat.has(c)) byCat.set(c, emptyErrors());
      const b = byCat.get(c)!;
      for (const rule of RULES) {
        const e = apeOf(pred[rule], p.mcap_usd!);
        errs[rule].push(e); pooled[rule].push(e); b[rule].push(e);
      }
      if (p.mcap_usd! >= pred.regression / midFactor && p.mcap_usd! <= pred.regression * midFactor) bandIn++;
      if (p.mcap_usd! >= pred.regression / wideFactor && p.mcap_usd! <= pred.regression * wideFactor) bandWideIn++;
      bandN++;
    }
    for (const rule of RULES) {
      foldMeds[rule].push(summarizeErrors(errs[rule]).med);
      foldMeans[rule].push(summarizeErrors(errs[rule]).mean);
    }
  }
  const meanOf = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
  const rule = (name: RuleName): RuleValidation => {
    const p = summarizeErrors(pooled[name]);
    return {
      pooled_med_ape_pct: round1(p.med), pooled_mean_ape_pct: round1(p.mean),
      folds_med_ape_pct: round1(meanOf(foldMeds[name])), folds_mean_ape_pct: round1(meanOf(foldMeans[name])),
      fold_meds_pct: foldMeds[name].map(round1),
    };
  };
  const train = comps.filter((p) => hashStr(p.slug) % 2 === 0);
  const test = comps.filter((p) => hashStr(p.slug) % 2 === 1);
  const fits = fitTrain(train, model);
  const launch = fitLaunch([...train, ...pre], snapshot.as_of, model);
  const single = { flat: [] as number[], shrink: [] as number[], regression: [] as number[],
    flatMult: [] as number[], shrinkMult: [] as number[], regMult: [] as number[] };
  for (const p of test) {
    const pred = predictAll(p, snapshot.as_of, fits, launch, model);
    single.flat.push(apeOf(pred.flat, p.mcap_usd!));
    single.shrink.push(apeOf(pred.shrink, p.mcap_usd!));
    single.regression.push(apeOf(pred.regression, p.mcap_usd!));
    single.flatMult.push(apeOf(p.tvl_usd * fits.globalMedian, p.mcap_usd!));
    const sm = fits.shrinkCache.get(p.category ?? '(none)') ?? fits.globalMedian;
    single.shrinkMult.push(apeOf(p.tvl_usd * sm, p.mcap_usd!));
    single.regMult.push(apeOf(p.tvl_usd * fittedMultiple(p, fits.pricing), p.mcap_usd!));
  }
  const byCategory = [...byCat.entries()]
    .filter(([, v]) => v.regression.length >= 6)
    .map(([category, v]) => ({
      category, n: v.regression.length,
      regression_med_ape_pct: round1(summarizeErrors(v.regression).med),
      shrink_med_ape_pct: round1(summarizeErrors(v.shrink).med),
      flat_med_ape_pct: round1(summarizeErrors(v.flat).med),
    }))
    .sort((a, b) => b.n - a.n);
  return {
    validation: {
      folds: KFOLDS, train_size: trainSize, test_size: testSize,
      flat: rule('flat'), shrink: rule('shrink'), regression: rule('regression'),
      quantile: rule('quantile'), knn: rule('knn'),
      single_split: {
        train: train.length, test: test.length,
        flat_med_ape_pct: round1(summarizeErrors(single.flatMult).med),
        shrink_med_ape_pct: round1(summarizeErrors(single.shrinkMult).med),
        regression_med_ape_pct: round1(summarizeErrors(single.regMult).med),
        flat_full_med_ape_pct: round1(summarizeErrors(single.flat).med),
        shrink_full_med_ape_pct: round1(summarizeErrors(single.shrink).med),
        regression_full_med_ape_pct: round1(summarizeErrors(single.regression).med),
      },
      by_category: byCategory,
    },
    band: { nominal_pct: 50, inside_pct: bandN === 0 ? 0 : round1((bandIn / bandN) * 100), n: bandN },
    bandWide: { nominal_pct: 80, inside_pct: bandN === 0 ? 0 : round1((bandWideIn / bandN) * 100), n: bandN },
    foldIntercepts, foldSlopes,
  };
}

// ---------------------------------------------------------------- bootstrap

/** Rank bands: resample comparables 200 times (seeded), refit, re-rank. */
export function bootstrapBands(snapshot: Snapshot, rankable: SnapshotProtocol[], model: ModelConstants = MODEL): Map<string, { low: number; high: number }> {
  const comps = snapshot.protocols.filter(isComparable);
  const pre = snapshot.protocols.filter(isPreToken);
  const rng = mulberry32(BOOTSTRAP_SEED);
  const bands = new Map<string, number[]>();
  for (const p of rankable) bands.set(p.slug, []);
  for (let draw = 0; draw < BOOTSTRAP_DRAWS; draw++) {
    const boot: SnapshotProtocol[] = [];
    for (let i = 0; i < comps.length; i++) boot.push(comps[Math.floor(rng() * comps.length)]!);
    const pricing = fitPricing(boot, model);
    const launch = fitLaunch([...boot, ...pre], snapshot.as_of, model);
    const scored = rankable.map((p) => ({ slug: p.slug, implied: scoreProtocol(p, snapshot.as_of, pricing, launch, model).implied }));
    scored.sort((a, b) => b.implied - a.implied || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
    scored.forEach((s, i) => bands.get(s.slug)!.push(i + 1));
  }
  const out = new Map<string, { low: number; high: number }>();
  for (const [slug, ranks] of bands) {
    out.set(slug, {
      low: Math.max(1, Math.round(percentile(ranks, 0.1) ?? 1)),
      high: Math.max(1, Math.round(percentile(ranks, 0.9) ?? ranks.length)),
    });
  }
  return out;
}

// ---------------------------------------------------------------- board

/** The ranked board, strongest first, ranks 1..n, implied strictly distinct. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const pricing = fitPricing(snapshot.protocols.filter(isComparable), model);
  const launch = fitLaunch(snapshot.protocols, snapshot.as_of, model);
  const rankable = snapshot.protocols.filter(isRankable);
  const bands = bootstrapBands(snapshot, rankable, model);
  const scored = rankable.map((p) => ({ p, s: scoreProtocol(p, snapshot.as_of, pricing, launch, model) }));
  scored.sort((a, b) => b.s.implied - a.s.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  for (let i = 1; i < scored.length; i++) {
    if (scored[i]!.s.implied >= scored[i - 1]!.s.implied) scored[i]!.s.implied = Math.max(1, scored[i - 1]!.s.implied - 1);
  }
  return scored.map((x, i) => {
    const ev = expectedValue(x.s.implied, x.s.launch.prob, model);
    const { steps } = farmSteps(x.p, x.s.age, ev, x.s.launch.prob, x.s.implied, model);
    const band = bands.get(x.p.slug) ?? { low: i + 1, high: i + 1 };
    return {
      rank: i + 1, slug: x.p.slug, name: x.p.name, category: x.p.category,
      chains: x.p.chains, tvl_usd: x.p.tvl_usd, change_7d: x.p.change_7d,
      mcap_usd: x.p.mcap_usd, listed_at: x.p.listed_at,
      gecko_id: x.p.gecko_id, symbol: x.p.symbol,
      token_status: 'pre-token' as const, age_days: x.s.age,
      implied_value_usd: x.s.implied,
      model: {
        multiple: roundTo(x.s.multiple, 4), comparables: x.s.comparables,
        multiple_low: roundTo(x.s.multipleLow, 4), multiple_high: roundTo(x.s.multipleHigh, 4),
        value_low_usd: x.s.valueLow, value_high_usd: x.s.valueHigh,
        if_launches_usd: x.s.ifLaunches,
        launch_factor: roundTo(x.s.launch.factor, 3),
        launch_category: roundTo(x.s.launch.category, 3),
        launch_age: roundTo(x.s.launch.age, 3),
        launch_growth: roundTo(x.s.launch.growth, 3),
        launch_prob: roundTo(x.s.launch.prob, 3),
        growth_pct: x.s.growthPct,
        growth_multiplier: roundTo(x.s.growthMult, 4),
        maturity_multiplier: roundTo(x.s.maturityMult, 4),
        age_days: x.s.age, rank_low: band.low, rank_high: band.high,
      },
      farm_steps: steps.map(stepText),
    };
  });
}

/** Set-aside infrastructure, same model, listed strongest first, unranked. */
export function infraRows(snapshot: Snapshot, model: ModelConstants = MODEL): InfraRow[] {
  const pricing = fitPricing(snapshot.protocols.filter(isComparable), model);
  const launch = fitLaunch(snapshot.protocols, snapshot.as_of, model);
  return snapshot.protocols.filter(isInfra)
    .map((p) => {
      const s = scoreProtocol(p, snapshot.as_of, pricing, launch, model);
      return {
        slug: p.slug, name: p.name, category: p.category, chains: p.chains,
        tvl_usd: p.tvl_usd, change_7d: p.change_7d, age_days: s.age,
        implied_value_usd: s.implied, multiple: roundTo(s.multiple, 4),
        reason: INFRA_REASON[p.category ?? ''] ?? 'Infrastructure, not a farmable launch candidate.',
      };
    })
    .sort((a, b) => b.implied_value_usd - a.implied_value_usd || (a.slug < b.slug ? -1 : 1));
}

/** Every token-bearing protocol, by market cap — the complete live view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p))
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1))
    .map((p) => ({
      slug: p.slug, name: p.name, category: p.category, chains: p.chains,
      tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, change_7d: p.change_7d, symbol: p.symbol,
    }));
}

export function coverageOf(snapshot: Snapshot, board: BoardRow[]): Coverage {
  const pre = snapshot.protocols.filter(isPreToken);
  const aside = pre.filter((p) => !isRankable(p));
  const breakdown = new Map<string, number>();
  for (const p of aside) breakdown.set(p.category ?? '(none)', (breakdown.get(p.category ?? '(none)') ?? 0) + 1);
  const boardSlugs = new Set(board.map((r) => r.slug));
  const live = snapshot.protocols.length - pre.length;
  return {
    protocols: snapshot.protocols.length, pre_token: pre.length,
    ranked: board.length, watchlist: snapshot.watchlist.length,
    watchlist_covered: snapshot.watchlist.filter((s) => boardSlugs.has(s)).length,
    set_aside_infrastructure: aside.length,
    set_aside_breakdown: [...breakdown.entries()].map(([category, n]) => ({ category, n })).sort((a, b) => b.n - a.n),
    live_token: live,
    comparables: snapshot.protocols.filter(isComparable).length,
    accounted: board.length + aside.length + live,
  };
}

export function categoryStats(snapshot: Snapshot, board: BoardRow[], pricing: PricingFit, launch: LaunchFit): CategoryStat[] {
  const counts = new Map<string, number>();
  for (const p of snapshot.protocols) counts.set(p.category ?? '(none)', (counts.get(p.category ?? '(none)') ?? 0) + 1);
  const rankedByCat = new Map<string, number[]>();
  for (const r of board) {
    const c = r.category ?? '(none)';
    if (!rankedByCat.has(c)) rankedByCat.set(c, []);
    rankedByCat.get(c)!.push(r.model.multiple);
  }
  const rows: CategoryStat[] = [];
  for (const [c, n] of [...counts.entries()].sort((a, b) => b[1] - a[1])) {
    const pr = pricing.byCategory.get(c);
    const lr = launch.byCategory.get(c);
    const fitted = rankedByCat.get(c);
    rows.push({
      category: c, protocols: n,
      ranked: fitted === undefined ? 0 : fitted.length,
      comparables: pr === undefined ? 0 : pr.n,
      launch_rate: lr === undefined ? roundTo(launch.globalRate, 3) : roundTo(lr.rate, 3),
      median: pr === undefined || pr.medianRatio === null ? null : roundTo(pr.medianRatio, 4),
      effect: pr === undefined ? 0 : roundTo(pr.effect, 4),
      multiple: fitted === undefined || fitted.length === 0
        ? roundTo(pricing.globalMedian, 4)
        : roundTo(median(fitted) ?? pricing.globalMedian, 4),
    });
  }
  return rows;
}

/** In-sample calibration by TVL tercile: median predicted/actual market cap. */
export function calibrationOf(snapshot: Snapshot, pricing: PricingFit, launch: LaunchFit, model: ModelConstants = MODEL): ModelSummary['calibration'] {
  const comps = snapshot.protocols.filter(isComparable).sort((a, b) => a.tvl_usd - b.tvl_usd);
  const labels = ['Smallest third by TVL', 'Middle third by TVL', 'Largest third by TVL'];
  return labels.map((label, t) => {
    const slice = comps.slice(Math.floor((t * comps.length) / 3), Math.floor(((t + 1) * comps.length) / 3));
    const ratios: number[] = [];
    const apes: number[] = [];
    for (const p of slice) {
      const pred = p.tvl_usd * fittedMultiple(p, pricing) * growthMultOf(p, model)
        * maturityMultOf(p, snapshot.as_of, model) * launchFactor(p, snapshot.as_of, launch, model).factor;
      ratios.push(pred / p.mcap_usd!);
      apes.push(apeOf(pred, p.mcap_usd!));
    }
    return {
      label, n: slice.length,
      median_pred_over_actual: roundTo(median(ratios) ?? 0, 3),
      median_ape_pct: round1(summarizeErrors(apes).med),
    };
  });
}

/** Leave-one-category-out refits + one-factor-off re-rankings, computed. */
export function sensitivityOf(snapshot: Snapshot, board: BoardRow[], model: ModelConstants = MODEL): Pick<Diagnostics, 'loco' | 'factor_off'> {
  const comps = snapshot.protocols.filter(isComparable);
  const rankable = snapshot.protocols.filter(isRankable);
  const launch = fitLaunch(snapshot.protocols, snapshot.as_of, model);
  const top10 = new Set(board.slice(0, 10).map((r) => r.slug));
  const topRow = board[0]!;
  const rankWith = (pricing: PricingFit, adjust?: (p: SnapshotProtocol, s: ScoredProtocol) => number): string[] =>
    rankable
      .map((p) => {
        const s = scoreProtocol(p, snapshot.as_of, pricing, launch, model);
        return { slug: p.slug, v: adjust === undefined ? s.implied : adjust(p, s) };
      })
      .sort((a, b) => b.v - a.v || (a.slug < b.slug ? -1 : 1))
      .slice(0, 10)
      .map((x) => x.slug);
  const overlap = (slugs: string[]): number => slugs.filter((s) => top10.has(s)).length;

  const catCounts = new Map<string, number>();
  for (const p of comps) catCounts.set(p.category ?? '(none)', (catCounts.get(p.category ?? '(none)') ?? 0) + 1);
  const loco = [...catCounts.entries()]
    .filter(([, n]) => n >= 8)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([category, n]) => {
      const pricing = fitPricing(comps.filter((p) => (p.category ?? '(none)') !== category), model);
      const topProtocol = snapshot.protocols.find((p) => p.slug === topRow.slug)!;
      const rescored = scoreProtocol(topProtocol, snapshot.as_of, pricing, launch, model).implied;
      return {
        category, comparables: n,
        top10_overlap: overlap(rankWith(pricing)),
        top_row_change_pct: round1(((rescored - topRow.implied_value_usd) / topRow.implied_value_usd) * 100),
      };
    });

  const pricing = fitPricing(comps, model);
  const factor_off = [
    { factor: 'Launch factor off (= 1)', slugs: rankWith(pricing, (_p, s) => s.ifLaunches),
      note: 'Ranking by if-it-launches value alone, ignoring launch likelihood.' },
    { factor: 'Growth off', slugs: rankWith(pricing, (_p, s) => s.implied / s.growthMult),
      note: '7-day momentum removed; size and category only.' },
    { factor: 'Maturity off', slugs: rankWith(pricing, (_p, s) => s.implied / s.maturityMult),
      note: 'Age removed; young and old protocols priced alike.' },
    { factor: 'Category effect off', slugs: rankWith(pricing, (_p, s) => s.implied / Math.exp(s.catEffect)),
      note: 'One global line for every category; no per-category pricing.' },
  ].map((f) => ({ factor: f.factor, top10_overlap: overlap(f.slugs), note: f.note }));
  return { loco, factor_off };
}

export function modelSummary(snapshot: Snapshot, board: BoardRow[], infra: InfraRow[], live: LiveRow[], validation: Validation, diagnostics: Diagnostics, model: ModelConstants = MODEL): ModelSummary {
  const pricing = fitPricing(snapshot.protocols.filter(isComparable), model);
  const launch = fitLaunch(snapshot.protocols, snapshot.as_of, model);
  const bands = board.map((r) => r.model.rank_high - r.model.rank_low);
  const top40 = bands.slice(0, 40).sort((a, b) => a - b);
  const all = [...bands].sort((a, b) => a - b);
  const med = (xs: number[]): number => (xs.length % 2 === 1 ? xs[(xs.length - 1) / 2]! : (xs[xs.length / 2 - 1]! + xs[xs.length / 2]!) / 2);
  return {
    model_version: MODEL_VERSION, as_of: snapshot.as_of, floor_usd: snapshot.floor_usd,
    coverage: coverageOf(snapshot, board),
    board_size: board.length, infra_size: infra.length, live_size: live.length,
    comparables: snapshot.protocols.filter(isComparable).length,
    global_median: roundTo(pricing.globalMedian, 4),
    regression: {
      intercept: roundTo(pricing.intercept, 4), slope: roundTo(pricing.slope, 4),
      sigma: roundTo(pricing.sigma, 4),
      winsor_low_value: roundTo(pricing.winsorLow, 4), winsor_high_value: roundTo(pricing.winsorHigh, 4),
      comparables: snapshot.protocols.filter(isComparable).length,
    },
    validation: { ...validation, by_category: [],
      quantile: { ...validation.quantile, fold_meds_pct: [] },
      knn: { ...validation.knn, fold_meds_pct: [] } },
    calibration: [],
    diagnostics: { ...diagnostics, loco: diagnostics.loco, factor_off: diagnostics.factor_off.map((f) => ({ ...f, note: '' })) },
    bootstrap_draws: BOOTSTRAP_DRAWS,
    bootstrap_median_band_top40: round1(med(top40)),
    bootstrap_median_band_all: round1(med(all)),
    global_launch_rate: roundTo(launch.globalRate, 3),
    age_bucket_rates: launch.bucketRates.map((r) => roundTo(r, 3)),
    categories: categoryStats(snapshot, board, pricing, launch).filter((c) => c.ranked >= 3 || c.comparables >= 5).slice(0, 5),
  };
}

export function radarRow(row: BoardRow, snapshot: Snapshot, pricing: PricingFit, model: ModelConstants = MODEL): RadarRow {
  const p = snapshot.protocols.find((x) => x.slug === row.slug)!;
  const ev = expectedValue(row.implied_value_usd, row.model.launch_prob, model);
  const { total } = farmSteps(p, row.age_days, ev, row.model.launch_prob, row.implied_value_usd, model);
  const cat = pricing.byCategory.get(row.category ?? '(none)');
  return {
    rank: row.rank, slug: row.slug, name: row.name, category: row.category,
    chains: row.chains, tvl_usd: row.tvl_usd, change_7d: row.change_7d,
    age_days: row.age_days, implied_value_usd: row.implied_value_usd,
    if_launches_usd: row.model.if_launches_usd,
    value_low_usd: row.model.value_low_usd, value_high_usd: row.model.value_high_usd,
    multiple: row.model.multiple, comparables: row.model.comparables,
    launch_factor: row.model.launch_factor, launch_prob: row.model.launch_prob,
    growth_multiplier: row.model.growth_multiplier, maturity_multiplier: row.model.maturity_multiplier,
    growth_pct: row.model.growth_pct, rank_low: row.model.rank_low, rank_high: row.model.rank_high,
    log_tvl: row.tvl_usd > 0 ? roundTo(Math.log(row.tvl_usd), 4) : 0,
    cat_effect: cat === undefined ? 0 : roundTo(cat.effect, 4),
    farm_steps: row.farm_steps, farm_total: total,
    watch: snapshot.watchlist.includes(row.slug),
  };
}

export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData; summary: ModelSummary } {
  const board = buildBoard(snapshot, model);
  const infra = infraRows(snapshot, model);
  const live = liveRows(snapshot);
  const { validation, band, bandWide, foldIntercepts, foldSlopes } = validateModel(snapshot, model);
  const sens = sensitivityOf(snapshot, board, model);
  const diagnostics: Diagnostics = {
    band_mid: band, band_wide: bandWide,
    fold_intercepts: foldIntercepts, fold_slopes: foldSlopes,
    loco: sens.loco, factor_off: sens.factor_off,
  };
  const summary = modelSummary(snapshot, board, infra, live, validation, diagnostics, model);
  const pricing = fitPricing(snapshot.protocols.filter(isComparable), model);
  const comps = snapshot.protocols.filter(isComparable);
  const radar: RadarData = {
    as_of: snapshot.as_of, source: snapshot.source, floor_usd: snapshot.floor_usd,
    model, model_version: MODEL_VERSION, coverage: summary.coverage,
    board_size: board.length, infra_size: infra.length, live_size: live.length,
    comparables: summary.comparables, global_median: summary.global_median,
    regression: summary.regression, validation,
    calibration: calibrationOf(snapshot, pricing, fitLaunch(snapshot.protocols, snapshot.as_of, model), model),
    diagnostics,
    bootstrap_median_band_top40: summary.bootstrap_median_band_top40,
    bootstrap_median_band_all: summary.bootstrap_median_band_all,
    global_launch_rate: summary.global_launch_rate,
    age_bucket_rates: summary.age_bucket_rates,
    categories: categoryStats(snapshot, board, pricing, fitLaunch(snapshot.protocols, snapshot.as_of, model)),
    gas_assumptions: GAS_ASSUMPTIONS,
    ev_assumptions: { farmers_share: model.ev_farmers_share, wallets: model.ev_wallets, share_each: model.ev_farmers_share / model.ev_wallets },
    scatter: comps.map((p) => ({
      slug: p.slug, category: p.category ?? '(none)',
      log_tvl: roundTo(Math.log(p.tvl_usd), 3), log_mcap: roundTo(Math.log(p.mcap_usd!), 3),
    })),
    comparables_list: comps.map((p) => ({
      name: p.name, category: p.category ?? '(none)',
      tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd!,
      ratio: roundTo(p.mcap_usd! / p.tvl_usd, 4),
    })).sort((a, b) => b.tvl_usd - a.tvl_usd),
    // Category playbooks: what counts, capital, cadence, red flags. Data,
    // shipped in data.js so the dashboard source stays within its text cap.
    playbooks: [
      ['Risk Curators', 'Deposit into curator vaults and hold the shares; top up when a new strategy opens.',
        '$100–250 per vault', 'Weekly allocation-note check; 5+ weekly snapshots', 'Curator concentration in one strategy; audit page unread.'],
      ['Prediction Market', 'Small positions in markets settling after the hold window; diversify outcomes weekly.',
        '$50–150 total', 'One new market a week', 'Correlated bets on one event; markets settling before the window ends.'],
      ['Basis Trading', 'Delta-neutral basis: long spot, short perp, keep the hedge near zero net exposure.',
        '$150–250 margin', 'Rebalance hedge weekly', 'Funding flips negative; margin above a tenth of capital.'],
      ['Yield / Yield Aggregator', 'Enter the largest pool, stake the receipt, compound claimed yield weekly.',
        '$50–150 per pool', 'Claim + restake weekly', 'Emissions-only yield; pool TVL draining week over week.'],
      ['CDP / Lending', 'Supply collateral, borrow small, keep health factor above 2.0 on both sides of the book.',
        '$100–200 supplied', 'Repay slice + top up weekly', 'Health factor drifting toward 1.2; oracle or collateral depeg.'],
      ['Dexs', 'Tight-range liquidity in the deepest pool; re-centre when price leaves the range.',
        '$100–200 per pool', 'Re-centre + collect fees weekly', 'Impermanent loss in a trending pair; range left out of bounds for weeks.'],
      ['Onchain Capital Allocator', 'Deposit and let the allocator route it; read its allocation note before topping up.',
        '$100–250', 'Weekly note check', 'Allocator chasing one hot strategy; withdrawal queues.'],
      ['Derivatives', 'Margin small, one hedged trade at most a tenth of the deposit, net exposure near zero.',
        '$150–250 margin', 'Weekly hedge rebalance', 'Leverage creep; funding costs eating the EV.'],
    ],
    limitations: [
      '• “Pre-token” = snapshot records no token; not proof none exists.',
      `• Median held-out error ${validation.regression.pooled_med_ape_pct}% is large; mean APE far worse. The model ranks, not appraises.`,
      '• Launch rates are pool frequencies, not promises; EV assumptions labelled wherever used.',
      '• TVL can be rented/circular (curators, allocators); the snapshot cannot see it.',
      '• Gas figures are assumptions. Check the protocol’s own page before depositing.',
    ],
    rows: board.map((r) => radarRow(r, snapshot, pricing, model)),
    infra, live,
  };
  return { board, radar, summary };
}

export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new SnapshotError('snapshot.json is not JSON'); }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug, name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
    };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

/** Why a board is not one the gate will take, or null. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `the board holds ${board.length} rows, outside the gate's 100 to 4000`;
  const snapshotSlugs = new Set(snapshot.protocols.map((p) => p.slug));
  const slugs = new Set<string>();
  const values = new Set<number>();
  for (const r of board) {
    if (!snapshotSlugs.has(r.slug)) return `${r.slug} is not one of the snapshot's protocols`;
    if (slugs.has(r.slug)) return `${r.slug} appears on the board twice`;
    slugs.add(r.slug);
    if (typeof r.name !== 'string' || r.name.length === 0) return `${r.slug} has an empty name`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
    if (r.implied_value_usd > IMPLIED_CAP_USD) return `${r.slug} has implied value ${r.implied_value_usd}, past the gate's ${IMPLIED_CAP_USD} cap`;
    if (values.has(r.implied_value_usd)) return `${r.slug} shares implied value ${r.implied_value_usd} with another row`;
    values.add(r.implied_value_usd);
  }
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  for (const r of board) {
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) {
      const t = s.trim().length;
      if (t < 20 || t > 600) return `${r.slug} has a farm step of ${t} trimmed characters`;
    }
  }
  return null;
}

export const dataScript = (radar: RadarData): string => `window.RADAR=${JSON.stringify(radar)};\n`;
