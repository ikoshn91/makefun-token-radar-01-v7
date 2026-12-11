'use strict'; const D = window.RADAR; const $ = (s, el) => (el || document).querySelector(s); const $$ = (s, el) => [...(el || document).querySelectorAll(s)]; const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt$ = (v) => v == null ? '—' : v >= 1e9 ? '$' + (v / 1e9).toFixed(2) + 'B'
 : v >= 1e6 ? '$' + (v / 1e6).toFixed(1) + 'M' : v >= 1e3 ? '$' + (v / 1e3).toFixed(1) + 'K' : '$' + Math.round(v);
const fmtFull = (v) => '$' + Math.round(v).toLocaleString('en-US');
const pct = (v, d = 1) => v == null ? '—' : v.toFixed(d) + '%';
const signed = (v) => v == null ? '—' : (v > 0 ? '+' : '') + v.toFixed(1) + '%';
const ageFmt = (d) => d == null ? '—' : d >= 730 ? (d / 365).toFixed(1) + 'y' : d + 'd';
const median = (xs) => { const s = [...xs].sort((a, b) => a - b), n = s.length;
 return n === 0 ? 0 : n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const state = {
 view: 'board', q: '', cat: '', chain: '', watchOnly: false,
 sortKey: 'rank', sortDir: 1, pins: new Set(), compareSlug: null,
 dlgSlug: null, dlgTab: 'model', sandbox: null, capital: 1000, positions: 6, palSel: 0,
};
const bySlug = new Map(D.rows.map((r) => [r.slug, r]));
const evOf = (r) => r.farm_total.ev_usd;
const evPerDollar = (r) => evOf(r) / Math.max(1, r.farm_total.capital_usd);
function sandboxValue(r) {
 if (!state.sandbox) return r.implied_value_usd;
 const s = state.sandbox;
 const growth = 1 + (r.growth_pct / 100) * s.growth;
 const age = r.age_days ?? D.model.unknown_age_days;
 const maturity = (1 - s.maturity) + (Math.min(age, 1095) / 1095) * s.maturity;
 const launch = clamp(1 + (r.launch_factor - 1) * s.launch, 0.3, 2);
 return r.tvl_usd * r.multiple * growth * maturity * launch;
}
function boardRows() {
 let rows = D.rows.filter((r) =>
  (!state.q || (r.name + ' ' + r.slug).toLowerCase().includes(state.q)) && (!state.cat || r.category === state.cat) &&
  (!state.chain || r.chains.includes(state.chain)) && (!state.watchOnly || r.watch));
 const val = (r) => state.sandbox ? sandboxValue(r) : r.implied_value_usd;
 const key = {
  rank: (r) => state.sandbox ? -val(r) : r.rank,
  tvl: (r) => r.tvl_usd, change: (r) => r.change_7d ?? -999,
  age: (r) => r.age_days ?? -1, multiple: (r) => r.multiple, launch: (r) => r.launch_factor, value: val,
  ev: evOf, band: (r) => r.rank_high - r.rank_low,
 }[state.sortKey] || ((r) => r.rank);
 rows = [...rows].sort((a, b) => (key(a) - key(b)) * state.sortDir || a.rank - b.rank);
 return rows;
}
function sk(change) {
 if (change == null) return '<span class="ti">—</span>';
 const w = clamp(Math.abs(change) / 30, 0.04, 1) * 26;
 const x = change >= 0 ? 28 : 28 - w;
 const col = change >= 0 ? 'var(--green)' : 'var(--red)';
 return `<svg class="spk" width="56" height="14" viewBox="0 0 56 14" aria-hidden="true">`
  + `<line x1="28" y1="1" x2="28" y2="13" stroke="#33415c"/>`
  + `<rect x="${x.toFixed(1)}" y="4" width="${w.toFixed(1)}" height="6" rx="2" fill="${col}"/></svg>`;
}
function distributionStrip() {
 const logs = D.rows.map(r => Math.log10(Math.max(1, r.implied_value_usd)));
 const lo = Math.floor(Math.min(...logs)), hi = Math.ceil(Math.max(...logs));
 const bins = new Array((hi - lo) * 4).fill(0);
 for (const l of logs) bins[clamp(Math.floor((l - lo) * 4), 0, bins.length - 1)]++;
 const max = Math.max(...bins);
 const bars = bins.map((n, i) => `<i class="${i >= bins.length - 4 ? '' : 'dim'}" style="height:${Math.max(4, (n / max) * 100)}%" title="${fmt$(Math.pow(10, lo + i / 4))}: ${n} protocols"></i>`).join('');
 return `<div class="pl" style="padding:14px 20px 10px">
 <div style="display:flex;justify-content:space-between;align-items:baseline"><b>Implied-value distribution</b>
 <span class="ti">${D.rows.length} ranked, log scale · median ${fmt$(median(D.rows.map(r => r.implied_value_usd)))} · top ${fmt$(D.rows[0].implied_value_usd)}</span></div>
 <div class="ds">${bars}</div>
 <div style="display:flex;justify-content:space-between" class="ti"><span>${fmt$(Math.pow(10, lo))}</span><span>${fmt$(Math.pow(10, hi))}</span></div></div>`;
}
function hero() {
 const c = D.coverage, v = D.validation;
 const sa = (val, lab) => `<div class="sa"><div class="v">${val}</div><div class="l">${lab}</div></div>`;
 return `<div class="hero"><h1>Which pre-token protocol is worth farming next?</h1>
 <p class="ld"><b>${c.accounted} of ${c.protocols} protocols accounted.</b> ${c.ranked} farmable ranked (watchlist ${c.watchlist_covered}/${c.watchlist}), each with a costed farm plan + EV; ${c.set_aside_infrastructure} infrastructure set aside, ${c.live_token} live. Fitted: log(mcap) on log(TVL), ${c.comparables} comparables + category/growth/age/launch.</p>
 <div class="st">${sa(c.ranked, 'Ranked farm targets')}${sa(c.watchlist_covered + '/' + c.watchlist, 'Watchlist covered')}
 ${sa(fmt$(D.rows[0].implied_value_usd), '#1 ' + esc(D.rows[0].name))}${sa(v.regression.pooled_med_ape_pct + '%', 'Held-out median error')}
 ${sa(c.accounted + '/' + c.protocols, 'Protocols accounted')}${sa(D.model_version, 'Model version')}</div>
 ${distributionStrip()}
 <div class="nt"><b>How to read:</b> implied = TVL × fitted multiple × growth × maturity × launch (slope ${D.regression.slope.toFixed(3)}, ${c.comparables} comparables). Held-out median error: regression <b>${v.regression.pooled_med_ape_pct}%</b>, quantile ${v.quantile.pooled_med_ape_pct}%, kNN ${v.knn.pooled_med_ape_pct}%, shrinkage ${v.shrink.pooled_med_ape_pct}%, flat ${v.flat.pooled_med_ape_pct}%. Bands: 200-draw bootstrap. <b>Ctrl+K</b> jumps anywhere; Detail shows each row's driver waterfall.</div></div>`;
}
function controls() {
 const cats = [...new Set(D.rows.map(r => r.category).filter(Boolean))].sort();
 const chains = [...new Set(D.rows.flatMap(r => r.chains))].sort();
 const opt = (vals, cur, all) => `<option value="">${all}</option>` + vals.map(v =>
  `<option ${v === cur ? 'selected' : ''}>${esc(v)}</option>`).join('');
 return `<div class="ct"><div class="fd"><label>Search</label>
 <input id="q" type="search" placeholder="Protocol or slug ( / )" value="${esc(state.q)}"></div>
 <div class="fd"><label>Category</label><select id="catSel">${opt(cats, state.cat, 'All categories')}</select></div>
 <div class="fd"><label>Chain</label><select id="chainSel">${opt(chains, state.chain, 'All chains')}</select></div>
 <button class="ch ${state.watchOnly ? 'on' : ''}" id="watchChip">Watchlist only</button>
 <button class="ch ${state.sandbox ? 'on' : ''}" id="sandboxChip">Model sandbox</button>
 <span class="spacer"></span><button class="btn ghost" id="csvBtn">Export CSV</button></div>
 ${state.sandbox ? sandboxPanel() : ''}`;
}
function sandboxPanel() {
 const s = state.sandbox;
 const slider = (key, label, min, max, step) => `<div class="fd"><label>${label}: <b>${s[key]}</b></label>
 <input type="range" data-sb="${key}" min="${min}" max="${max}" step="${step}" value="${s[key]}"></div>`;
 return `<div class="pl"><h3>Model sandbox</h3>
 <p class="mu sm">Re-scores every row; defaults are the model's. <b style="color:var(--amber)">Sandbox active.</b></p>
 <div style="display:flex;gap:22px;flex-wrap:wrap">${slider('growth','Growth weight',0,1,0.1)}
 ${slider('maturity','Maturity weight',0,0.8,0.1)}${slider('launch','Launch weight',0,2,0.1)}
 <button class="btn ghost" id="sbReset">Reset to model</button></div></div>`;
}
function boardTable(rows) {
 const maxVal = Math.max(...D.rows.map(r => state.sandbox ? sandboxValue(r) : r.implied_value_usd));
 const th = (label, key, num) => `<th class="${num ? 'num ' : ''}sortable" data-sort="${key}">${label}${state.sortKey === key ? ` <span class="dir">${state.sortDir > 0 ? '▲' : '▼'}</span>` : ''}</th>`;
 const body = rows.map(r => {
  const v = state.sandbox ? sandboxValue(r) : r.implied_value_usd, chg = r.change_7d;
  return `<tr data-slug="${esc(r.slug)}" class="${state.pins.has(r.slug) ? 'pinned' : ''}"><td class="rank">${r.rank}</td>
  <td><span class="pn">${esc(r.name)}</span>${r.watch ? '<span class="watch">Watchlist</span>' : ''}<div class="ps">${esc(r.slug)}</div></td>
  <td>${esc(r.category ?? '—')}</td><td>${esc(r.chains[0] ?? '—')}${r.chains.length > 1 ? ` <span class="ti">+${r.chains.length - 1}</span>` : ''}</td>
  <td class="num">${fmt$(r.tvl_usd)}</td>
  <td class="num">${sk(chg)}<div class="${chg >= 0 ? 'pos' : 'neg'} sm">${signed(chg)}</div></td>
  <td class="num">${ageFmt(r.age_days)}</td><td class="num">${r.multiple.toFixed(3)}</td><td class="num">${r.launch_factor.toFixed(2)}</td>
  <td class="num"><span class="val">${fmt$(v)}</span><div class="valrange">${fmt$(r.value_low_usd)} – ${fmt$(r.value_high_usd)}</div>
  <div class="vbar" style="width:${Math.max(3, Math.sqrt(v / maxVal) * 100)}%"></div></td>
  <td class="num ev">${fmt$(evOf(r))}</td>
  <td><span class="bn" title="Bootstrap rank band">${r.rank_low}–${r.rank_high}</span></td>
  <td><div class="rowbtns"><button class="mini" data-detail="${esc(r.slug)}">Detail</button>
  <button class="mini ${state.pins.has(r.slug) ? 'on' : ''}" data-pin="${esc(r.slug)}" title="Pin to compare tray">⚑</button>
  <button class="mini" data-compare="${esc(r.slug)}" title="Compare in detail">⇄</button></div></td></tr>`; }).join('');
 const c = D.coverage, v = D.validation;
 return `<div class="meta-line">Ranked ${c.ranked} farmable of ${c.pre_token} pre-token · watchlist ${c.watchlist_covered}/${c.watchlist} · ${c.set_aside_infrastructure} set aside · ${c.live_token} live · snapshot ${D.as_of} · ${D.model_version} · k-fold error ${v.regression.pooled_med_ape_pct}% vs quantile ${v.quantile.pooled_med_ape_pct}% / kNN ${v.knn.pooled_med_ape_pct}% / shrinkage ${v.shrink.pooled_med_ape_pct}% / flat ${v.flat.pooled_med_ape_pct}%${rows.length !== D.rows.length ? ` · showing ${rows.length}` : ''}</div>
 <div class="tw"><table><thead><tr>${th('#','rank')}<th>Protocol</th><th>Category</th><th>Chains</th>
 ${th('TVL','tvl',1)}${th('7d trend','change',1)}${th('Age','age',1)}${th('Multiple','multiple',1)}${th('Launch','launch',1)}${th('Implied value','value',1)}
 ${th('Farm EV','ev',1)}${th('Rank band','band')}<th></th></tr></thead>
 <tbody>${body || '<tr><td colspan="13"><div class="em">No protocol matches those filters. <button class="lb" id="clearFilters">Clear filters</button></div></td></tr>'}</tbody></table></div>`;
}
function renderBoard() { $('#view').innerHTML = hero() + controls() + boardTable(boardRows()); wireBoard(); }
function wireBoard() {
 const on = (sel, ev, fn) => { const el = $(sel); if (el) el.addEventListener(ev, fn); };
 on('#q', 'input', (e) => { state.q = e.target.value.trim().toLowerCase(); refreshBoardTable(); });
 on('#catSel', 'change', (e) => { state.cat = e.target.value; refreshBoardTable(); });
 on('#chainSel', 'change', (e) => { state.chain = e.target.value; refreshBoardTable(); });
 on('#watchChip', 'click', () => { state.watchOnly = !state.watchOnly; render(); });
 on('#sandboxChip', 'click', () => { state.sandbox = state.sandbox ? null : {growth: 0.5, maturity: 0.4, launch: 1}; render(); });
 on('#sbReset', 'click', () => { state.sandbox = {growth: 0.5, maturity: 0.4, launch: 1}; render(); });
 on('#csvBtn', 'click', exportCsv);
 $$('[data-sb]').forEach(el => el.addEventListener('input', () => {
  state.sandbox[el.dataset.sb] = parseFloat(el.value); refreshBoardTable(); }));
 wireTableActions();
}
function refreshBoardTable() {
 const wrap = $('.tw'), meta = $('.meta-line');
 if (!wrap || !meta) { render(); return; }
 const tmp = document.createElement('div');
 tmp.innerHTML = boardTable(boardRows());
 meta.replaceWith(tmp.children[0]); wrap.replaceWith(tmp.children[0]);
 wireTableActions();
 const clear = $('#clearFilters');
 if (clear) clear.addEventListener('click', () => {
  state.q = ''; state.cat = ''; state.chain = ''; state.watchOnly = false; render(); });
}
function wireTableActions() {
 $$('th.sortable').forEach(el => el.addEventListener('click', () => {
  const k = el.dataset.sort;
  if (state.sortKey === k) state.sortDir *= -1;
  else { state.sortKey = k; state.sortDir = k === 'rank' || k === 'band' ? 1 : -1; }
  refreshBoardTable(); }));
 $$('[data-detail]').forEach(el => el.addEventListener('click', () => openDialog(el.dataset.detail, 'model')));
 $$('[data-pin]').forEach(el => el.addEventListener('click', () => togglePin(el.dataset.pin)));
 $$('[data-compare]').forEach(el => el.addEventListener('click', () => openDialog(el.dataset.compare, 'compare')));
}
function togglePin(slug) {
 if (state.pins.has(slug)) state.pins.delete(slug);
 else if (state.pins.size < 4) state.pins.add(slug);
 renderTray();
 if (state.view === 'board') refreshBoardTable();
}
function renderTray() {
 const ty = $('#ty');
 if (state.pins.size === 0) { ty.hidden = true; ty.innerHTML = ''; return; }
 ty.hidden = false;
 ty.innerHTML = '<b>Compare tray</b>' + [...state.pins].map(s => { const r = bySlug.get(s);
  return `<span class="ch">#${r.rank} ${esc(r.name)} · ${fmt$(r.implied_value_usd)}</span>`; }).join('')
  + '<button class="btn amber" id="trayCompare">Compare</button><button class="mini" id="trayClear">Clear</button>';
 $('#trayCompare').addEventListener('click', () => openDialog([...state.pins][0], 'compare'));
 $('#trayClear').addEventListener('click', () => { state.pins.clear(); renderTray();
  if (state.view === 'board') refreshBoardTable(); });
}
function exportCsv() {
 const head = 'rank,slug,name,category,chains,tvl_usd,change_7d,age_days,multiple,launch_factor,implied_value_usd,value_low_usd,value_high_usd,rank_low,rank_high,launch_prob,ev_usd';
 const lines = boardRows().map(r => [r.rank, r.slug, JSON.stringify(r.name), JSON.stringify(r.category ?? ''),
  JSON.stringify(r.chains.join('|')), Math.round(r.tvl_usd), r.change_7d, r.age_days ?? '', r.multiple.toFixed(4),
  r.launch_factor.toFixed(3), r.implied_value_usd, r.value_low_usd, r.value_high_usd, r.rank_low, r.rank_high,
  r.launch_prob.toFixed(3), evOf(r).toFixed(2)].join(','));
 const a = document.createElement('a');
 a.href = URL.createObjectURL(new Blob([[head, ...lines].join('\n')], {type: 'text/csv'}));
 a.download = 'token-radar-board.csv'; a.click(); URL.revokeObjectURL(a.href);
}
function whyRank(r) {
 const med = (f) => median(D.rows.map(f));
 const drivers = [
  {name: 'TVL', ratio: r.tvl_usd / med(x => x.tvl_usd), text: `${fmt$(r.tvl_usd)} vs ${fmt$(med(x => x.tvl_usd))} board median`},
  {name: 'fitted multiple', ratio: r.multiple / med(x => x.multiple), text: `${r.multiple.toFixed(2)}× vs ${med(x => x.multiple).toFixed(2)}× median (${esc(r.category ?? 'uncategorised')})`},
  {name: 'launch factor', ratio: r.launch_factor / med(x => x.launch_factor), text: `${r.launch_factor.toFixed(2)} (${Math.round(r.launch_prob * 100)}% category launch rate)`},
  {name: 'growth', ratio: r.growth_multiplier / med(x => x.growth_multiplier), text: `${signed(r.change_7d)} 7d → ×${r.growth_multiplier.toFixed(2)}`},
  {name: 'maturity', ratio: r.maturity_multiplier / med(x => x.maturity_multiplier), text: `${ageFmt(r.age_days)} old → ×${r.maturity_multiplier.toFixed(2)}`}];
 const sorted = [...drivers].sort((a, b) => Math.log(b.ratio) - Math.log(a.ratio));
 const top = sorted[0], bottom = sorted[sorted.length - 1];
 const bandNote = r.rank_high - r.rank_low <= 5
  ? `Band is tight (#${r.rank_low}–#${r.rank_high}): rank stable to resampling.`
  : `Band is wide (#${r.rank_low}–#${r.rank_high}): treat the exact rank as soft.`;
 return `<div class="wy"><b>Why #${r.rank}:</b> carried by ${top.name} — ${top.text}; held back by ${bottom.name} — ${bottom.text}. ${bandNote}</div>`;
}
function waterfall(r) {
 const steps = [['TVL', r.tvl_usd], ['× multiple ' + r.multiple.toFixed(2), r.tvl_usd * r.multiple],
  ['× growth ' + r.growth_multiplier.toFixed(2), r.tvl_usd * r.multiple * r.growth_multiplier],
  ['× maturity ' + r.maturity_multiplier.toFixed(2), r.if_launches_usd],
  ['× launch ' + r.launch_factor.toFixed(2), r.implied_value_usd]];
 const lo = Math.log10(Math.min(...steps.map(s => s[1]))), hi = Math.log10(Math.max(...steps.map(s => s[1])));
 const pos = (v) => ((Math.log10(v) - lo) / Math.max(0.01, hi - lo)) * 100;
 let prev = null;
 const rows = steps.map(([label, v], i) => {
  const a = prev === null ? 0 : pos(prev), b = pos(v);
  const cls = i === steps.length - 1 ? 'final' : prev !== null && v < prev ? 'down' : '';
  const row = `<div class="wr"><span class="wl">${label}</span><span class="wt"><span class="wf ${cls}" style="left:${Math.min(a, b)}%;width:${Math.max(1.5, Math.abs(b - a))}%"></span></span><span class="wv">${fmt$(v)}</span></div>`;
  prev = v; return row; }).join('');
 return `<div class="sc">Driver waterfall</div>${rows}
 <p class="ti">Log scale. If it launches: ${fmtFull(r.if_launches_usd)}; × launch ${r.launch_factor.toFixed(2)} = <b>${fmtFull(r.implied_value_usd)}</b> implied. Middle-half range ${fmt$(r.value_low_usd)} – ${fmt$(r.value_high_usd)}.</p>`;
}
function nearestComparables(r) {
 const near = D.comparables_list.map(c => ({...c,
  d: Math.abs(Math.log(c.tvl_usd) - r.log_tvl) + (c.category === r.category ? 0 : 0.75)}))
  .sort((a, b) => a.d - b.d).slice(0, 3);
 const rows = near.map(c => `<tr><td><span class="pn">${esc(c.name)}</span><div class="ps">${esc(c.category)}</div></td>
 <td class="num">${fmt$(c.tvl_usd)}</td><td class="num">${fmt$(c.mcap_usd)}</td><td class="num">${c.ratio.toFixed(3)}×</td></tr>`).join('');
 return `<div class="sc">Nearest token-bearing comparables</div>
 <div class="tw"><table><thead><tr><th>Comparable</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">Actual multiple</th></tr></thead><tbody>${rows}</tbody></table></div>
 <p class="ti">Closest by log TVL, same category preferred. Fitted ${r.multiple.toFixed(3)}×; neighbours are what the market paid.</p>`;
}
function detailModel(r) {
 const kv = (k, v, cls = '') => `<div class="kv ${cls}"><span class="k">${k}</span><span class="v">${v}</span></div>`;
 const v = D.validation;
 return whyRank(r) + waterfall(r) + `<div class="sc">Model breakdown — ${D.model_version}</div>
 ${kv('TVL', fmtFull(r.tvl_usd))}
 ${kv(`Fitted multiple (category comparables: ${r.comparables})`, r.multiple.toFixed(4) + '×')}
 ${kv(`Growth ${signed(r.change_7d)} → multiplier`, '× ' + r.growth_multiplier.toFixed(4))}
 ${kv(`Maturity (${ageFmt(r.age_days)}) → multiplier`, '× ' + r.maturity_multiplier.toFixed(4))}
 ${kv('If it launches', fmtFull(r.if_launches_usd))}
 ${kv(`Launch factor (chance ${Math.round(r.launch_prob * 100)}%)`, '× ' + r.launch_factor.toFixed(3))}
 ${kv('Implied value', fmtFull(r.implied_value_usd), 'total')}
 ${kv('Value range (middle half of the fit)', fmt$(r.value_low_usd) + ' – ' + fmt$(r.value_high_usd))}
 ${kv('Rank band (200 bootstrap draws)', '#' + r.rank_low + ' – #' + r.rank_high)}
 <p class="mu sm">Multiple = exp(${D.regression.intercept.toFixed(3)} + (${D.regression.slope.toFixed(3)} − 1) × log(TVL) + category effect ${r.cat_effect >= 0 ? '+' : ''}${r.cat_effect.toFixed(3)}), fitted on ${D.comparables} comparables. Held-out median error ${v.regression.pooled_med_ape_pct}% vs quantile ${v.quantile.pooled_med_ape_pct}%, kNN ${v.knn.pooled_med_ape_pct}%, shrinkage ${v.shrink.pooled_med_ape_pct}%, flat ${v.flat.pooled_med_ape_pct}%.</p>
 ${nearestComparables(r)}`;
}
function detailFarm(r) {
 const t = r.farm_total;
 const steps = r.farm_steps.map((s, i) => {
  const m = s.match(/^(.*?) Cost: (.*)\. Time: (.*)\.$/);
  return `<li><input type="checkbox" aria-label="Step ${i + 1} done"><div class="spt"><b>Step ${i + 1}.</b> ${esc(m ? m[1] : s)}
  <div class="cost">Cost: ${esc(m ? m[2] : '')}. Time: ${esc(m ? m[3] : '')}.</div></div></li>`; }).join('');
 return `<div class="evb"><div class="big">Expected value ≈ ${fmt$(t.ev_usd)}</div>
 <p>Launch chance ${Math.round(t.ev_launch_prob * 100)}% × ${(t.ev_share * 100).toFixed(4)}% share × ${fmt$(r.implied_value_usd)} implied, against ${fmt$(t.gas_usd)} gas + ${fmt$(t.capital_usd)} capital, ${t.hold_days}d hold, ~${t.active_min} active minutes. Estimate, never a promise.</p></div>
 <div class="sc">Farm plan — tick off each step</div><ol class="sp">${steps}</ol>
 <p class="ti">Plan totals: capital ${fmtFull(t.capital_usd)} · gas ≈ ${fmt$(t.gas_usd)} · ${t.weeks} weekly snapshots · EV per dollar ${evPerDollar(r).toFixed(2)}. Gas assumptions labelled in the farm guide; check the protocol's own page before depositing.</p>`;
}
function detailCompare(r) {
 const others = [...state.pins].filter((s) => s !== r.slug).map((s) => bySlug.get(s));
 const cols = [r, ...(others.length ? others : [D.rows[0], D.rows[109]].filter((x) => x.slug !== r.slug))];
 const rows = [['Category', c => esc(c.category ?? '—')], ['TVL', c => fmt$(c.tvl_usd)],
  ['Multiple', c => c.multiple.toFixed(3) + '×'], ['Launch chance', c => Math.round(c.launch_prob * 100) + '%'],
  ['Implied value', c => fmt$(c.implied_value_usd)],
  ['Value range', c => fmt$(c.value_low_usd) + '–' + fmt$(c.value_high_usd)],
  ['Farm EV', c => fmt$(evOf(c))], ['EV per $ capital', c => evPerDollar(c).toFixed(2)],
  ['Rank band', c => '#' + c.rank_low + '–#' + c.rank_high],
  ['Capital / hold', c => fmt$(c.farm_total.capital_usd) + ' / ' + c.farm_total.hold_days + 'd']]
  .map(([l, f]) => `<tr><td class="mu">${l}</td>${cols.map(c => `<td class="num"><b>${f(c)}</b></td>`).join('')}</tr>`).join('');
 return `<p class="mu sm">${others.length ? 'Against your pinned protocols.' : 'Pin with ⚑ to compare your picks; showing #1 and a median row meanwhile.'}</p>
 <div class="tw"><table><thead><tr><th></th>${cols.map(c => `<th class="num">#${c.rank} ${esc(c.name)}</th>`).join('')}</tr></thead>
 <tbody>${rows}</tbody></table></div>
 <p class="ti">Same model, same factors every column — differences are the protocols', not the ruler's.</p>`;
}
function openDialog(slug, tab) {
 const r = bySlug.get(slug);
 if (!r) return;
 state.dlgSlug = slug; state.dlgTab = tab || 'model';
 $('#dlgKicker').textContent = `Rank #${r.rank}${r.watch ? ' · Watchlist' : ''} · Rank band ${r.rank_low}–${r.rank_high}`;
 $('#dlgTitle').textContent = r.name;
 $('#dlgSub').textContent = `${r.slug} · ${r.category ?? '—'} · ${r.chains.join(', ')} · ${ageFmt(r.age_days)} old`;
 $$('.dt').forEach(el => el.classList.toggle('on', el.dataset.dtab === state.dlgTab));
 $('#dlgBody').innerHTML = state.dlgTab === 'farm' ? detailFarm(r)
  : state.dlgTab === 'compare' ? detailCompare(r) : detailModel(r);
 $$('#dlgBody ol.sp li').forEach(li => { const box = li.querySelector('input');
  if (box) box.addEventListener('change', () => li.classList.toggle('done', box.checked)); });
 $('#dlg').hidden = false; $('#scrim').hidden = false; $('#dlgBody').scrollTop = 0;
 history.replaceState(null, '', '#p/' + slug);
}
function closeDialog() {
 $('#dlg').hidden = true; $('#scrim').hidden = true; state.dlgSlug = null;
 history.replaceState(null, '', '#' + state.view);
}
function allocate(capital, positions) {
 const pool = [...D.rows].sort((a, b) => evPerDollar(b) - evPerDollar(a) || a.rank - b.rank)
  .slice(0, Math.max(positions * 4, positions));
 const chosen = [], chainUsed = new Map();
 for (const r of pool) {
  if (chosen.length >= positions) break;
  const chain = r.chains[0] ?? '—';
  if ((chainUsed.get(chain) ?? 0) >= 0.4) continue;
  chosen.push(r); chainUsed.set(chain, (chainUsed.get(chain) ?? 0) + 1 / positions);
 }
 const weights = chosen.map(r => Math.max(0.01, evPerDollar(r)));
 let shares = weights.map(w => w / weights.reduce((a, b) => a + b, 0));
 for (let iter = 0; iter < 40; iter++) {
  let excess = 0;
  shares = shares.map(s => { if (s > 0.25) { excess += s - 0.25; return 0.25; } return s; });
  if (excess <= 1e-9) break;
  const room = shares.map(s => Math.max(0, 0.25 - s)), roomSum = room.reduce((a, b) => a + b, 0);
  if (roomSum <= 0) break;
  shares = shares.map((s, i) => s + excess * (room[i] / roomSum));
 }
 const total = shares.reduce((a, b) => a + b, 0);
 return chosen.map((r, i) => { const share = shares[i] / total, dollars = capital * share;
  return {r, share, dollars, ev: evOf(r) * (dollars / Math.max(1, r.farm_total.capital_usd))}; })
  .sort((a, b) => b.dollars - a.dollars);
}
function farmGuide() {
 const alloc = allocate(state.capital, state.positions);
 const colors = ['#f2b33d','#6db3f2','#3ecf8e','#b79df2','#f26d6d','#2dd4bf','#f2d13d','#93a1b8'];
 const allocRows = alloc.map((a, i) => `<tr><td><span class="dot" style="background:${colors[i % 8]}"></span><b>#${a.r.rank} ${esc(a.r.name)}</b> <span class="ti">${esc(a.r.chains[0] ?? '')}</span></td><td class="num">${fmt$(a.dollars)}</td><td class="num">${Math.round(a.share * 100)}%</td><td class="num ev">${fmt$(a.ev)}</td><td class="num">${a.r.farm_total.hold_days}d</td><td><button class="mini" data-detail="${esc(a.r.slug)}">Plan</button></td></tr>`).join('');
 const evTable = [...D.rows].sort((a, b) => evPerDollar(b) - evPerDollar(a)).slice(0, 10)
  .map(r => `<tr><td><b>#${r.rank} ${esc(r.name)}</b> <span class="ti">${esc(r.category ?? '')}</span></td><td class="num">${fmt$(evOf(r))}</td><td class="num">${fmt$(r.farm_total.capital_usd)}</td><td class="num ev">${evPerDollar(r).toFixed(2)}</td><td class="num">${Math.round(r.launch_prob * 100)}%</td></tr>`).join('');
 const fixed = {0:'Open / top up positions', 5:'Check pegs, health factors, ranges', 6:'Update farm log; plan next week'};
 const cal = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((d, i) => {
  const acts = alloc.filter((_, j) => j % 7 === i).map(a => `<div class="act">Weekly action: ${esc(a.r.name)}</div>`).join('');
  return `<div class="day"><div class="dow">${d}</div>${fixed[i] ? `<div class="act">${fixed[i]}</div>` : ''}${acts || (fixed[i] ? '' : '<div class="act">Hold</div>')}</div>`; }).join('');
 const card = (t, p) => `<div class="tr"><h3>${t}</h3><p>${p}</p></div>`;
 return `<h1>Farm guide</h1>
 <p class="ld">Capital tiers, allocator, playbooks, gas, weekly calendar — from board data. EV assumes farmers share ${(D.ev_assumptions.farmers_share * 100)}% of a launch across ${D.ev_assumptions.wallets.toLocaleString('en-US')} wallets; an estimate, never a promise.</p>
 <div class="g3">${card('Starter — $250','Two positions. Learn the routine first; gas share matters, prefer L2 rows.')}
 ${card('Core — $1,000','Up to six positions, 25% cap each, 40% per chain, actions staggered.')}
 ${card('Scaled — $5,000+','Allocations saturate: spread wider, expect EV below the linear model.')}</div>
 <div class="pl"><h3>Portfolio allocator</h3>
 <p class="mu sm">EV-per-dollar weights, caps 25% per position / 40% per chain.</p>
 <div style="display:flex;gap:16px;flex-wrap:wrap;margin:10px 0">
 <div class="fd"><label>Capital (USD)</label><input id="capInput" type="number" min="50" step="50" value="${state.capital}"></div>
 <div class="fd"><label>Max positions</label><select id="posInput">${[2,3,4,5,6,8].map(n => `<option ${n === state.positions ? 'selected' : ''}>${n}</option>`).join('')}</select></div></div>
 <div class="ab">${alloc.map((a, i) => `<i style="width:${a.share * 100}%;background:${colors[i % 8]}"></i>`).join('')}</div>
 <div class="tw"><table><thead><tr><th>Protocol</th><th class="num">Allocate</th><th class="num">Share</th><th class="num">EV</th><th class="num">Hold</th><th></th></tr></thead>
 <tbody>${allocRows}<tr><td><b>Total</b></td><td class="num"><b>${fmt$(state.capital)}</b></td><td></td><td class="num ev">${fmt$(alloc.reduce((n, a) => n + a.ev, 0))}</td><td></td><td></td></tr></tbody></table></div>
 <p class="ti">Linear EV; real allocations saturate.</p></div>
 <div class="pl"><h3>Weekly calendar</h3><p class="mu sm">Staggered so activity spans snapshots without daily gas.</p><div class="cl">${cal}</div></div>
 <h2 style="margin-top:26px">Category playbooks</h2>
 <p class="ld">What counts, capital, cadence, red flags per category.</p>
 <div class="g2">${D.playbooks.map(([cat, what, capital, cadence, flags]) => `<div class="pb"><h3>${cat}</h3><p>${what}</p><p><b>Capital:</b> ${capital} · <b>Cadence:</b> ${cadence}</p><p><b>Red flags:</b> ${flags}</p></div>`).join('')}</div>
 <div class="g2"><div class="pl"><h3>Best EV per dollar</h3>
 <div class="tw"><table><thead><tr><th>Protocol</th><th class="num">EV</th><th class="num">Capital</th><th class="num">EV/$</th><th class="num">Launch</th></tr></thead><tbody>${evTable}</tbody></table></div></div>
 <div class="pl"><h3>Gas assumptions (labelled, not snapshot data)</h3>
 <div class="tw"><table><thead><tr><th>Chain</th><th class="num">USD / tx</th></tr></thead>
 <tbody>${D.gas_assumptions.map(g => `<tr><td>${esc(g.chain)}</td><td class="num">$${g.usd_per_tx}</td></tr>`).join('')}</tbody></table></div>
 <p class="ti">Plan gas uses the first chain. Ethereum ~$8/tx vs L2 cents.</p></div></div>
 <div class="g3">${card('Weekly routine','One qualifying action per position per week, staggered above. Five weekly snapshots beat five actions in one day.')}
 ${card('Risk rules','Fresh wallet per farm, seed offline, health factor above 2, margin ≤ a tenth of capital, claim only from the protocol\u2019s own link, never pay to claim.')}
 ${card('Farm log','Wallet, date, amount, hash, action — one line each. The log repeats, unwinds, or proves eligibility later.')}</div>`;
}
function wireFarm() {
 const cap = $('#capInput'), pos = $('#posInput');
 if (cap) cap.addEventListener('change', () => { state.capital = clamp(parseFloat(cap.value) || 1000, 50, 1e6); render(); });
 if (pos) pos.addEventListener('change', () => { state.positions = parseInt(pos.value, 10); render(); });
 $$('[data-detail]').forEach((el) => el.addEventListener('click', () => openDialog(el.dataset.detail, 'farm')));
}
function scatterSvg() {
 const pts = D.scatter, W = 560, H = 340, pad = 38;
 const xs = pts.map(p => p.log_tvl), ys = pts.map(p => p.log_mcap);
 const x0 = Math.floor(Math.min(...xs)), x1 = Math.ceil(Math.max(...xs));
 const y0 = Math.floor(Math.min(...ys)), y1 = Math.ceil(Math.max(...ys));
 const X = (v) => pad + ((v - x0) / (x1 - x0)) * (W - pad - 10);
 const Y = (v) => H - pad - ((v - y0) / (y1 - y0)) * (H - pad - 12);
 const {intercept, slope} = D.regression;
 const dots = pts.map(p => `<circle cx="${X(p.log_tvl).toFixed(1)}" cy="${Y(p.log_mcap).toFixed(1)}" r="3" fill="#6db3f2" opacity=".65"><title>${esc(p.slug)}</title></circle>`).join('');
 const grid = [0,1,2,3,4].map(i => { const gx = x0 + (i / 4) * (x1 - x0), gy = y0 + (i / 4) * (y1 - y0);
  return `<line x1="${X(gx)}" y1="10" x2="${X(gx)}" y2="${H - pad}" stroke="#1a2233"/><line x1="${pad}" y1="${Y(gy)}" x2="${W - 10}" y2="${Y(gy)}" stroke="#1a2233"/>
  <text x="${X(gx)}" y="${H - pad + 16}" fill="#64738c" font-size="11" text-anchor="middle">${gx.toFixed(0)}</text>
  <text x="${pad - 6}" y="${Y(gy) + 4}" fill="#64738c" font-size="11" text-anchor="end">${gy.toFixed(0)}</text>`; }).join('');
 return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Comparables scatter">${grid}${dots}
 <line x1="${X(x0)}" y1="${Y(intercept + slope * x0)}" x2="${X(x1)}" y2="${Y(intercept + slope * x1)}" stroke="#f2b33d" stroke-width="2.5"/>
 <text x="${W / 2}" y="${H - 4}" fill="#64738c" font-size="11" text-anchor="middle">log TVL</text>
 <text x="12" y="${H / 2}" fill="#64738c" font-size="11" transform="rotate(-90 12 ${H / 2})" text-anchor="middle">log market cap</text></svg>
 <p class="ti">${pts.length} comparables; line is the fit; cloud width sigma ${D.regression.sigma.toFixed(2)}.</p>`;
}
function categoryBars() {
 const cats = [...D.categories].sort((a, b) => b.multiple - a.multiple).slice(0, 8);
 const max = Math.max(...cats.map(c => c.multiple));
 return `<div class="bars">${cats.map((c, i) => `<div class="br"><span class="lab">${esc(c.category)}</span>
 <span class="bt"><span class="bf ${i < 3 ? 'top' : ''}" style="width:${Math.max(2, (c.multiple / max) * 100)}%"></span></span>
 <span>${c.multiple.toFixed(2)}×</span></div>`).join('')}</div>
 <p class="ti">Median fitted multiple per category; the shrunk effect carries it into each row.</p>`;
}
function histogram() {
 const logs = D.rows.map(r => Math.log10(Math.max(1, r.implied_value_usd)));
 const lo = Math.floor(Math.min(...logs)), hi = Math.ceil(Math.max(...logs));
 const bins = new Array((hi - lo) * 2).fill(0);
 for (const l of logs) bins[clamp(Math.floor((l - lo) * 2), 0, bins.length - 1)]++;
 const max = Math.max(...bins), W = 560, H = 190, bw = (W - 20) / bins.length;
 const bars = bins.map((n, i) => { const h = (n / max) * (H - 46);
  return `<rect x="${10 + i * bw + 1}" y="${H - 26 - h}" width="${bw - 2}" height="${h}" rx="2" fill="${i >= bins.length - 4 ? '#f2b33d' : '#46587a'}"><title>${n} protocols</title></rect>
  <text x="${10 + i * bw + bw / 2}" y="${H - 30 - h}" fill="#93a1b8" font-size="10" text-anchor="middle">${n || ''}</text>
  ${i % 2 === 0 ? `<text x="${10 + i * bw + bw / 2}" y="${H - 8}" fill="#64738c" font-size="10" text-anchor="middle">${fmt$(Math.pow(10, lo + i / 2))}</text>` : ''}`; }).join('');
 return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Implied histogram">${bars}</svg>
 <p class="ti">Log-scale implied values. Amber tail is where farm EV concentrates; median ${fmt$(median(D.rows.map(r => r.implied_value_usd)))}.</p>`;
}
function heatmap() {
 const cc = new Map(), ch = new Map();
 for (const r of D.rows) { cc.set(r.category, (cc.get(r.category) ?? 0) + 1);
  for (const c of r.chains) ch.set(c, (ch.get(c) ?? 0) + 1); }
 const top = (m) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([c]) => c);
 const cats = top(cc), chains = top(ch);
 const cell = (cat, chain) => D.rows.filter(r => r.category === cat && r.chains.includes(chain)).length;
 const max = Math.max(1, ...cats.flatMap(cat => chains.map(c => cell(cat, c))));
 const body = cats.map(cat => `<tr><th style="text-align:right">${esc(cat)}</th>${chains.map(c => {
  const n = cell(cat, c), a = n === 0 ? 0.04 : 0.14 + 0.78 * (n / max);
  return `<td style="background:rgba(242,179,61,${a.toFixed(2)});color:${a > 0.55 ? '#1a1206' : '#e8edf5'}">${n || '·'}</td>`; }).join('')}</tr>`).join('');
 return `<div style="overflow:auto"><table class="ht"><tr><th></th>${chains.map(c => `<th>${esc(c.replace('Binance', 'BNB'))}</th>`).join('')}</tr>${body}</table></div>
 <p class="ti">Ranked by category × chain (counts on every listed chain). Allocator caps any chain at 40%.</p>`;
}
function rankStrip() {
 const pos = (rank) => (clamp(rank, 1, 90) / 90) * 100;
 const items = D.rows.slice(0, 40).map((r, i) => { const y = 6 + (i % 2) * 14;
  return `<span class="wh" style="left:${pos(r.rank_low)}%;width:${Math.max(0.6, pos(r.rank_high) - pos(r.rank_low))}%;top:${y + 4}px"></span><span class="pt ${i < 3 ? 'top' : ''}" style="left:${pos(r.rank)}%;top:${y}px" title="#${r.rank} ${esc(r.name)} band ${r.rank_low}–${r.rank_high}"></span>`; }).join('');
 return `<div class="sr"><span class="axis"></span>${items}</div>
 <div style="display:flex;justify-content:space-between" class="ti"><span>rank 1</span><span>top-40 bootstrap bands (10th–90th pct)</span><span>rank 90+</span></div>
 <p class="ti">Median band: top 40 = ${D.bootstrap_median_band_top40} ranks, board = ${D.bootstrap_median_band_all}. Head stable; tail is not.</p>`;
}
function validationTable() {
 const v = D.validation;
 const rules = [['Regression (radar-4, board pricing)', v.regression, 1], ['Quantile / median regression', v.quantile],
  ['k-nearest comparables (k=8)', v.knn], ['Shrinkage category median', v.shrink], ['Flat global median', v.flat]];
 const rows = rules.map(([name, r, board]) => `<tr${board ? ' style="background:#182236"' : ''}><td><b>${name}</b></td>
  <td class="num"><b>${r.pooled_med_ape_pct}%</b></td><td class="num">${r.pooled_mean_ape_pct}%</td>
  <td class="num">${r.folds_med_ape_pct}%</td><td class="num ti">${r.fold_meds_pct.join(' · ')}</td></tr>`).join('');
 const byCat = v.by_category.map(c => `<tr><td>${esc(c.category)}</td><td class="num">${c.n}</td>
  <td class="num"><b>${c.regression_med_ape_pct}%</b></td><td class="num">${c.shrink_med_ape_pct}%</td>
  <td class="num">${c.flat_med_ape_pct}%</td></tr>`).join('');
 return `<div class="tw"><table><thead><tr><th>Pricing rule (identical folds + factors)</th><th class="num">Pooled median APE</th><th class="num">Pooled mean</th><th class="num">Fold-mean median</th><th class="num">Per-fold medians</th></tr></thead>
 <tbody>${rows}</tbody></table></div>
 <p class="mu sm">${v.folds}-fold by slug hash, train ${v.train_size} / test ${v.test_size}. Single split: regression ${v.single_split.regression_med_ape_pct}% vs shrinkage ${v.single_split.shrink_med_ape_pct}% vs flat ${v.single_split.flat_med_ape_pct}%. Board uses radar-4 because it wins held-out.</p>
 <div class="sc">Held-out error by category (n ≥ 6)</div>
 <div class="tw"><table><thead><tr><th>Category</th><th class="num">n</th><th class="num">Regression</th><th class="num">Shrinkage</th><th class="num">Flat</th></tr></thead>
 <tbody>${byCat}</tbody></table></div>`;
}
function modelPage() {
 const r = D.regression, d = D.diagnostics, top = D.rows[0];
 const kv = (k, v) => `<div class="kv"><span class="k">${k}</span><span class="v">${v}</span></div>`;
 return `<h1>Model ${D.model_version}</h1>
 <p class="ld">One fitted regression, validated held-out against four baselines. Every number from the sealed snapshot (${D.as_of}).</p>
 <div class="pl"><h3>The equation</h3>
 <div class="eq">log(market cap) = ${r.intercept.toFixed(4)} + ${r.slope.toFixed(4)} × log(TVL) + category effect</div>
 <p class="mu sm">Least squares, ${r.comparables} comparables, winsorized 5th/95th (${r.winsor_low_value.toFixed(3)}–${r.winsor_high_value.toFixed(3)}); shrunk residuals n/(n+5); sigma ${r.sigma.toFixed(4)}. Slope &lt;1: 10× larger ≈ quarter the multiple.</p>
 <div class="g2"><div><div class="sc">Comparables and the fit</div>${scatterSvg()}</div>
 <div><div class="sc">Median multiple by category</div>${categoryBars()}</div></div></div>
 <div class="g2"><div class="pl"><h3>Implied-value distribution</h3>${histogram()}</div>
 <div class="pl"><h3>Category × chain heatmap</h3>${heatmap()}</div></div>
 <div class="pl"><h3>Rank stability — top 40</h3>${rankStrip()}</div>
 <div class="pl"><h3>Held-out validation — same splits, same factors, five pricing rules</h3>${validationTable()}</div>
 <div class="g2"><div class="pl"><h3>Calibration, stated plainly</h3>
 ${D.calibration.map(c => kv(`${c.label} (n=${c.n})`, `pred/actual ${c.median_pred_over_actual.toFixed(2)}× · APE ${c.median_ape_pct}%`)).join('')}
 ${kv(`Middle-half band (nominal ${d.band_mid.nominal_pct}%)`, `${d.band_mid.inside_pct}% inside, n=${d.band_mid.n}`)}
 ${kv(`Wide band (nominal ${d.band_wide.nominal_pct}%)`, `${d.band_wide.inside_pct}% inside, n=${d.band_wide.n}`)}
 <p class="mu sm">Smallest underpriced (0.58×); bands slightly narrow. Ranking, not point value, is the product.</p></div>
 <div class="pl"><h3>Sensitivity — what would change the ranking</h3>
 ${kv('Fold slopes', d.fold_slopes.map(s => s.toFixed(3)).join(' · '))}
 ${kv('Fold intercepts', d.fold_intercepts.map(s => s.toFixed(2)).join(' · '))}
 ${d.loco.map(l => kv(`Drop ${esc(l.category)} (${l.comparables} comps)`, `top-10 overlap ${l.top10_overlap}/10 · #1 ${l.top_row_change_pct > 0 ? '+' : ''}${l.top_row_change_pct}%`)).join('')}
 ${d.factor_off.map(f => kv(esc(f.factor), `top-10 overlap ${f.top10_overlap}/10`)).join('')}
 <p class="mu sm">Leave-one-category-out refits, one-factor-off re-rankings.</p></div></div>
 <div class="g2"><div class="pl"><h3>Launch factor derivation</h3>
 ${kv('Global launch rate (pool)', pct(D.global_launch_rate * 100, 1))}
 ${kv('Age-bucket rates (<180d, 180–365, 365–730, 730–1095, 1095+)', D.age_bucket_rates.map(x => pct(x * 100, 0)).join(' · '))}
 <p class="mu sm">Factor = 0.7 + 0.6 × category rate, ±0.1 age, ±0.1 growth, [0.5, 1.5]. Rate doubles as EV probability.</p>
 <h3 style="margin-top:16px">Worked example — #1 ${esc(top.name)}</h3>
 ${kv('TVL × multiple', `${fmt$(top.tvl_usd)} × ${top.multiple.toFixed(3)}`)}
 ${kv('× growth × maturity', `× ${top.growth_multiplier.toFixed(3)} × ${top.maturity_multiplier.toFixed(3)} = ${fmtFull(top.if_launches_usd)}`)}
 ${kv('× launch factor', `× ${top.launch_factor.toFixed(2)} = ${fmtFull(top.implied_value_usd)}`)}</div>
 <div class="pl"><h3>Limitations</h3><p class="mu sm">${D.limitations.join('<br>')}</p></div></div>`;
}
function asideView() {
 const rows = D.infra.map(r => `<tr><td><span class="pn">${esc(r.name)}</span><div class="ps">${esc(r.slug)}</div></td>
 <td>${esc(r.category ?? '—')}</td><td>${esc(r.chains[0] ?? '—')}</td><td class="num">${fmt$(r.tvl_usd)}</td>
 <td class="num">${r.multiple.toFixed(3)}×</td><td class="num"><b>${fmt$(r.implied_value_usd)}</b></td>
 <td class="mu sm">${esc(r.reason)}</td></tr>`).join('');
 return `<h1>Set aside — infrastructure</h1>
 <p class="ld">${D.infra.length} pre-token protocols priced, strongest first, but <b>not farm targets</b>: plumbing, not launches.</p>
 <div class="tw"><table><thead><tr><th>Protocol</th><th>Category</th><th>Chain</th><th class="num">TVL</th><th class="num">Multiple</th><th class="num">Implied (unranked)</th><th>Why set aside</th></tr></thead>
 <tbody>${rows}</tbody></table></div>`;
}
function liveView() {
 const rows = D.live.map((r, i) => `<tr><td class="rank">${i + 1}</td>
 <td><span class="pn">${esc(r.name)}</span>${r.symbol ? ` <span class="ti">${esc(r.symbol)}</span>` : ''}<div class="ps">${esc(r.slug)}</div></td>
 <td>${esc(r.category ?? '—')}</td><td>${esc(r.chains[0] ?? '—')}</td><td class="num">${fmt$(r.tvl_usd)}</td>
 <td class="num ${r.change_7d >= 0 ? 'pos' : 'neg'}">${signed(r.change_7d)}</td>
 <td class="num"><b>${fmt$(r.mcap_usd)}</b></td></tr>`).join('');
 return `<h1>Live tokens</h1>
 <p class="ld">${D.live.length} token-bearing protocols at market value; never priced. ${D.comparables} are regression comparables.</p>
 <div class="tw"><table><thead><tr><th>#</th><th>Protocol</th><th>Category</th><th>Chain</th><th class="num">TVL</th><th class="num">7d</th><th class="num">Market cap</th></tr></thead>
 <tbody>${rows}</tbody></table></div>`;
}
function paletteItems(q) {
 const views = [['Board','board'],['Farm guide','farm'],['Model page','model'],['Set aside','aside'],['Live tokens','live']]
  .map(([label, view]) => ({label, hint: 'view', run: () => setView(view)}));
 const actions = [
  {label: 'Model sandbox', hint: 'action', run: () => { setView('board'); state.sandbox = state.sandbox || {growth: 0.5, maturity: 0.4, launch: 1}; render(); }},
  {label: 'Compact density', hint: 'action', run: toggleDensity},
  {label: 'Export CSV', hint: 'action', run: exportCsv},
  {label: 'Watchlist only', hint: 'filter', run: () => { setView('board'); state.watchOnly = !state.watchOnly; render(); }}];
 const protos = D.rows.filter(r => !q || (r.name + ' ' + r.slug).toLowerCase().includes(q)).slice(0, q ? 8 : 1)
  .map(r => ({label: r.name, hint: `#${r.rank} · ${fmt$(r.implied_value_usd)} · EV ${fmt$(evOf(r))}`, run: () => openDialog(r.slug, 'model')}));
 return [...views, ...actions, ...protos].filter(it => !q || it.label.toLowerCase().includes(q) || it.hint.includes('EV'));
}
function renderPalette() {
 const q = $('#paletteInput').value.trim().toLowerCase();
 const items = paletteItems(q);
 state.palSel = clamp(state.palSel, 0, Math.max(0, items.length - 1));
 $('#paletteList').innerHTML = items.map((it, i) =>
  `<button class="pi ${i === state.palSel ? 'sel' : ''}" data-pal="${i}" role="option">${esc(it.label)}<span class="hint">${esc(it.hint)}</span></button>`).join('')
  || '<div class="em">Nothing matches.</div>';
 $$('#paletteList [data-pal]').forEach((el) => el.addEventListener('click', () => {
  closePalette(); items[parseInt(el.dataset.pal, 10)].run();
 }));
 return items;
}
function openPalette() {
 $('#pal').hidden = false; $('#scrim').hidden = false;
 $('#paletteInput').value = ''; state.palSel = 0; renderPalette();
 $('#paletteInput').focus();
}
function closePalette() {
 $('#pal').hidden = true;
 if ($('#dlg').hidden) $('#scrim').hidden = true;
}
function toggleDensity() {
 document.body.classList.toggle('cp');
 $('#densityBtn').textContent = document.body.classList.contains('cp') ? 'Comfortable' : 'Compact';
}
function setView(view) {
 state.view = view;
 history.replaceState(null, '', '#' + view);
 render();
 window.scrollTo(0, 0);
}
function render() {
 $$('#tabs .tab').forEach((el) => el.classList.toggle('on', el.dataset.view === state.view));
 if (state.view === 'farm') { $('#view').innerHTML = farmGuide(); wireFarm(); }
 else if (state.view === 'model') $('#view').innerHTML = modelPage();
 else if (state.view === 'aside') $('#view').innerHTML = asideView();
 else if (state.view === 'live') $('#view').innerHTML = liveView();
 else renderBoard();
 renderTray();
}
function init() {
 const c = D.coverage;
 $('#snapMeta').textContent = `Snapshot ${D.as_of} · Model ${D.model_version} · ${c.accounted}/${c.protocols} accounted`;
 $('#foot').innerHTML = `Token Radar ${D.model_version} · snapshot ${D.as_of} (${esc(D.source)}) · ${c.ranked} ranked + ${c.set_aside_infrastructure} set aside + ${c.live_token} live = ${c.accounted}/${c.protocols} accounted · held-out median error ${D.validation.regression.pooled_med_ape_pct}% · Implied values are model estimates, never promises.`;
 $$('#tabs .tab').forEach(el => el.addEventListener('click', () => setView(el.dataset.view)));
 $('#paletteBtn').addEventListener('click', openPalette);
 $('#densityBtn').addEventListener('click', toggleDensity);
 $('#dlgClose').addEventListener('click', closeDialog);
 $('#scrim').addEventListener('click', () => { closePalette(); closeDialog(); });
 $$('.dt').forEach(el => el.addEventListener('click', () => openDialog(state.dlgSlug, el.dataset.dtab)));
 $('#paletteInput').addEventListener('input', () => { state.palSel = 0; renderPalette(); });
 document.addEventListener('keydown', (e) => {
  const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName ?? '');
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
   e.preventDefault(); $('#pal').hidden ? openPalette() : closePalette(); return; }
  if (e.key === 'Escape') { closePalette(); closeDialog(); return; }
  if (!$('#pal').hidden) {
   const items = paletteItems($('#paletteInput').value.trim().toLowerCase());
   if (e.key === 'ArrowDown') { e.preventDefault(); state.palSel = clamp(state.palSel + 1, 0, items.length - 1); renderPalette(); }
   if (e.key === 'ArrowUp') { e.preventDefault(); state.palSel = clamp(state.palSel - 1, 0, items.length - 1); renderPalette(); }
   if (e.key === 'Enter' && items[state.palSel]) { closePalette(); items[state.palSel].run(); }
   return;
  }
  if (typing) return;
  if (e.key === '/') { e.preventDefault(); setView('board'); const q = $('#q'); if (q) q.focus(); }
  if (e.key === 'j' || e.key === 'k') window.scrollBy(0, e.key === 'j' ? 320 : -320);
 });
 const hash = location.hash.replace('#', '');
 if (hash.startsWith('p/')) {
  const [slug, tab] = hash.slice(2).split('/');
  render(); openDialog(slug, ['model','farm','compare'].includes(tab) ? tab : 'model'); return;
 }
 if (['board','farm','model','aside','live'].includes(hash)) state.view = hash;
 render();
}
init();
