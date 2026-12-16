/* ==========================================================================
   Rouage — logique de l'application (diagnostic, devis, atelier, suivi, chiffres)
   ========================================================================== */
(() => {
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const KEY = 'rouage-state';
const RATE = 45;           // taux horaire main-d'œuvre (DT HT)
const TVA = 0.19;
const PRET_JOUR = 25;
const LIFTS = 4;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

const nf3 = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const nf0 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const dt = v => nf3.format(v) + ' DT';
const dt0 = v => nf0.format(v) + ' DT';

/* ---------------------------------------------------------------- Données */
const PARTS = [
  { id: 'moteur',       name: 'Moteur',            x: 156, svc: 'moteur',       code: 'P0301', msg: "Raté d'allumage cylindre 1",
    txt: { ok: 'Compression et allumage dans les tolérances.', warn: 'Bougies usées : légers ratés à froid.', bad: "Ratés d'allumage répétés, voyant moteur allumé." } },
  { id: 'distribution', name: 'Distribution',      x: 232, svc: 'distribution', code: 'P0016', msg: 'Calage distribution / arbre à cames',
    txt: { ok: 'Courroie récente, tension correcte.', warn: 'Courroie proche de l\'échéance kilométrique.', bad: 'Courroie craquelée : risque de casse moteur.' } },
  { id: 'batterie',     name: 'Batterie',          x: 172, svc: 'batterie',     code: 'P0562', msg: 'Tension système basse',
    txt: { ok: 'Tension au repos 12,7 V, démarrage franc.', warn: 'Tension 12,3 V : capacité en baisse.', bad: 'Tension 11,8 V : démarrage incertain.' } },
  { id: 'clim',         name: 'Climatisation',     x: 85,  svc: 'clim',         code: 'B1421', msg: 'Pression fluide frigorigène basse',
    txt: { ok: 'Température de sortie 6 °C.', warn: 'Sortie à 12 °C : charge de gaz insuffisante.', bad: 'Circuit quasi vide : fuite probable.' } },
  { id: 'echappement',  name: 'Échappement',       x: 520, svc: 'echappement',  code: 'P0420', msg: 'Rendement catalyseur faible',
    txt: { ok: 'Ligne étanche, émissions conformes.', warn: 'Silencieux corrodé, bruit à l\'accélération.', bad: 'Fuite avant catalyseur, contrôle technique refusé.' } },
  { id: 'suspension',   name: 'Suspensions',       x: 196, svc: 'amortisseurs', code: 'C1A10', msg: 'Amortissement irrégulier',
    txt: { ok: 'Amortissement homogène sur les 4 roues.', warn: 'Efficacité AV à 62 % : tenue de route réduite.', bad: 'Amortisseur AV fuyard, rebonds marqués.' } },
  { id: 'pneus',        name: 'Pneus',             x: 214, svc: 'pneus',        code: 'C0750', msg: 'Pression pneu basse (TPMS)',
    txt: { ok: 'Sculptures à 6 mm, usure régulière.', warn: 'Sculptures à 2,8 mm : remplacement à prévoir.', bad: 'Témoin d\'usure atteint : 1,4 mm.' } },
  { id: 'freins',       name: 'Freins',            x: 203, svc: 'plaquettes',   code: 'C1241', msg: 'Usure plaquettes détectée',
    txt: { ok: 'Plaquettes à 70 %, disques lisses.', warn: 'Plaquettes à 30 %, disques à surveiller.', bad: 'Plaquettes à 8 %, disques rayés.' } },
  { id: 'phares',       name: 'Éclairage',         x: 732, svc: 'phares',       code: 'B2645', msg: 'Ampoule feu de croisement',
    txt: { ok: 'Optiques claires, réglage correct.', warn: 'Optiques jaunies, portée réduite.', bad: 'Feu de croisement gauche hors service.' } },
];
const LABELS = { moteur: [148, 180, 'middle'], batterie: [178, 74, 'start'], distribution: [302, 76, 'middle'], clim: [41, 238, 'middle'],
  suspension: [607, 76, 'middle'], phares: [744, 126, 'end'], echappement: [490, 352, 'middle'], pneus: [203, 346, 'middle'] };
const LABEL_TXT = { pneus: 'Pneus & freins', clim: 'Clim' };

const ICON = {
  oil: '<path d="M4 15h11l4-6-4 1-2-3H6l-2 3z"/><path d="M19 15c0 1.5-1 2.5-1 2.5S17 16.5 17 15"/>',
  disc: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5"/><path d="M7 5a9 9 0 0 1 10 0"/>',
  tire: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>',
  belt: '<circle cx="7" cy="8" r="3"/><circle cx="17" cy="16" r="3"/><path d="M4.5 9.5 14.5 17.5M9.5 6.5 19.5 14.5"/>',
  snow: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/>',
  batt: '<rect x="3" y="7" width="18" height="12" rx="2"/><path d="M7 7V5h3v2M14 7V5h3v2M7 13h4M15 11v4M13 13h4"/>',
  spring: '<path d="M8 3h8M8 21h8M8 6l8 2-8 2 8 2-8 2 8 2-8 2"/>',
  pipe: '<path d="M3 14h8a3 3 0 0 0 3-3V9h7v6h-4a3 3 0 0 1-3 3H3z"/>',
  light: '<path d="M10 6a6 6 0 0 0 0 12h1V6z"/><path d="M15 8h6M15 12h6M15 16h6"/>',
  engine: '<path d="M5 9h3V6h6v3h3l2 2v5h-2l-2 2H8l-3-3z"/><path d="M2 11v4"/>',
  check: '<path d="M9 11l3 3 8-8"/><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/>',
};
const SERVICES = [
  { id: 'vidange',      name: 'Vidange + filtres',        parts: 95,  h: 0.8, icon: 'oil',    cat: 'entretien' },
  { id: 'revision',     name: 'Révision constructeur',    parts: 180, h: 2,   icon: 'check',  cat: 'entretien' },
  { id: 'plaquettes',   name: 'Plaquettes + disques AV',  parts: 260, h: 1.5, icon: 'disc',   cat: 'freinage' },
  { id: 'pneus',        name: '4 pneus + équilibrage',    parts: 640, h: 1.2, icon: 'tire',   cat: 'pneus' },
  { id: 'distribution', name: 'Kit distribution',         parts: 520, h: 4.5, icon: 'belt',   cat: 'moteur' },
  { id: 'moteur',       name: 'Bougies + diagnostic',     parts: 140, h: 1.5, icon: 'engine', cat: 'moteur' },
  { id: 'batterie',     name: 'Batterie 70 Ah',           parts: 290, h: 0.3, icon: 'batt',   cat: 'entretien' },
  { id: 'clim',         name: 'Recharge climatisation',   parts: 85,  h: 1,   icon: 'snow',   cat: 'confort' },
  { id: 'amortisseurs', name: 'Amortisseurs AV',          parts: 380, h: 2,   icon: 'spring', cat: 'confort' },
  { id: 'echappement',  name: 'Silencieux arrière',       parts: 210, h: 1,   icon: 'pipe',   cat: 'confort' },
  { id: 'phares',       name: 'Optiques + réglage',       parts: 120, h: 0.6, icon: 'light',  cat: 'confort' },
];
const SVC = Object.fromEntries(SERVICES.map(s => [s.id, s]));
const CATS = [
  { id: 'entretien', name: 'Entretien', color: '#ff6a1f' },
  { id: 'freinage', name: 'Freinage', color: '#35e0d0' },
  { id: 'pneus', name: 'Pneumatiques', color: '#fbbf24' },
  { id: 'moteur', name: 'Moteur', color: '#a78bfa' },
  { id: 'confort', name: 'Châssis & confort', color: '#34d399' },
];
const STEPS = [
  { id: 'recu', name: 'Reçu', long: 'Véhicule réceptionné' },
  { id: 'diag', name: 'Diagnostic', long: 'Diagnostic en cours' },
  { id: 'repa', name: 'En réparation', long: 'Réparation sur pont' },
  { id: 'ctrl', name: 'Contrôle', long: 'Contrôle qualité et essai' },
  { id: 'pret', name: 'Prêt', long: 'Prêt à être récupéré' },
];
const STEP_IDX = Object.fromEntries(STEPS.map((s, i) => [s.id, i]));
const MECHS = ['Karim', 'Walid', 'Hichem', 'Nour'];

// santé des pièces dans l'ordre de PARTS
const SEED_JOBS = [
  { plate: '184 TU 2045', mech: 'Karim', model: 'Peugeot 208', year: 2019, km: 92000,  client: 'Sami Ben Ali',     step: 'repa', lift: 1, eta: '16:30', services: ['plaquettes', 'vidange'],        health: [82, 74, 66, 88, 79, 71, 58, 18, 90] },
  { plate: '211 TU 5530', mech: 'Nour', model: 'Kia Picanto', year: 2021, km: 41000,  client: 'Ines Trabelsi',    step: 'diag', eta: '17:15', services: ['revision'],                      health: [91, 86, 34, 52, 93, 88, 77, 72, 61] },
  { plate: '198 TU 1207', mech: 'Walid', model: 'Volkswagen Golf 7', year: 2017, km: 148000, client: 'Mehdi Gharbi', step: 'repa', lift: 2, eta: '17:45', services: ['distribution', 'vidange'], health: [64, 22, 81, 70, 55, 63, 80, 69, 84] },
  { plate: '225 TU 8841', mech: 'Nour', model: 'Renault Clio 5', year: 2022, km: 23000, client: 'Yasmine Jaziri',   step: 'recu', eta: 'demain 10:00', services: ['vidange'],               health: [95, 93, 90, 47, 96, 92, 88, 85, 94] },
  { plate: '176 TU 3390', mech: 'Karim', model: 'Hyundai i20', year: 2018, km: 117000, client: 'Anis Mabrouk',      step: 'ctrl', eta: '15:00', services: ['pneus', 'amortisseurs'],         health: [77, 68, 72, 80, 41, 90, 96, 75, 70] },
  { plate: '203 TU 6612', mech: 'Walid', model: 'Toyota Yaris', year: 2020, km: 66000,  client: 'Rania Chebbi',      step: 'recu', eta: 'demain 11:30', services: ['clim'],                   health: [88, 81, 59, 24, 86, 79, 62, 57, 83] },
  { plate: '190 TU 4478', mech: 'Hichem', model: 'Dacia Duster', year: 2018, km: 134000, client: 'Fares Hamdi',      step: 'repa', lift: 3, eta: '18:00', services: ['echappement', 'phares'], health: [70, 58, 76, 73, 19, 47, 64, 66, 35] },
  { plate: '167 TU 9023', mech: 'Hichem', model: 'Seat Ibiza', year: 2016, km: 171000,  client: 'Leila Mansour',      step: 'pret', eta: '14:00', services: ['batterie', 'vidange'],          health: [72, 66, 97, 69, 74, 61, 70, 73, 80] },
];
const BASE_CA = [2140, 2860, 1980, 3320, 2710, 1240];   // 6 jours précédents
const BASE_TODAY = 1385;
const BASE_PREST = { entretien: 38, freinage: 21, pneus: 17, moteur: 12, confort: 19 };
const BASE_LIFT = [62, 54, 71, 38];

/* ---------------------------------------------------------------- Calculs */
function quote(ids, { fidel = false, pret = false } = {}) {
  const lines = ids.map(id => SVC[id]).filter(Boolean);
  const parts = lines.reduce((a, s) => a + s.parts, 0);
  const hours = lines.reduce((a, s) => a + s.h, 0);
  const labor = hours * RATE;
  const disc = fidel ? labor * 0.10 : 0;
  const days = hours ? Math.max(1, Math.ceil(hours / 7)) : 0;
  const pretV = pret && hours ? days * PRET_JOUR : 0;
  const ht = parts + labor - disc + pretV;
  const tva = ht * TVA;
  return { lines, parts, hours, labor, disc, days, pretV, ht, tva, ttc: ht + tva };
}
const stateOf = v => v >= 70 ? 'ok' : v >= 40 ? 'warn' : 'bad';
const STATE_TXT = { ok: 'Bon état', warn: 'À surveiller', bad: 'À remplacer' };
function normPlate(s) {
  const m = String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, ' ').trim().match(/^(\d{1,3})\s*(TU|TN|RS)\s*(\d{1,4})$/);
  return m ? `${m[1]} ${m[2]} ${m[3]}` : null;
}
function hashHealth(plate) {
  let h = 2166136261;
  for (const c of plate) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return PARTS.map((_, i) => { h = Math.imul(h ^ (i * 97), 16777619); return 30 + (Math.abs(h) % 68); });
}

/* ---------------------------------------------------------------- État */
let S;
function freshState() {
  return {
    jobs: SEED_JOBS.map((j, i) => ({ ...j, id: 'j' + (i + 1), scanned: false, mech: j.mech || MECHS[i % 4], total: quote(j.services).ttc, billed: j.step === 'pret' })),
    caToday: BASE_TODAY + quote(SEED_JOBS[7].services).ttc,
    devisSeq: 1, orSeq: 141, prest: { ...BASE_PREST }, nextId: 9,
    draft: { plate: '', model: '', km: 85000, client: '', svcs: [], diag: [], fidel: false, pret: false },
  };
}
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.jobs)) return s; } catch (e) { /* stockage indisponible */ }
  return freshState();
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* stockage indisponible */ } }
S = load();
const job = id => S.jobs.find(j => j.id === id);

/* ---------------------------------------------------------------- Utilitaires UI */
function toast(msg, kind = 'info') {
  const t = document.createElement('div');
  t.className = 'toast ' + kind; t.textContent = msg;
  $('#toasts').append(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 350); }, 3200);
  while ($('#toasts').children.length > 3) $('#toasts').firstChild.remove();
}
function countUp(el, to, fmt = v => nf0.format(v)) {
  const from = Number(el.dataset.v || 0); el.dataset.v = to;
  if (REDUCED || from === to) { el.textContent = fmt(to); return; }
  const t0 = performance.now(), d = 800;
  const step = now => { const k = Math.min(1, (now - t0) / d), e = 1 - Math.pow(1 - k, 3);
    el.textContent = fmt(from + (to - from) * e); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
function bump(el) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }

/* ---------------------------------------------------------------- Thème et menu */
function setThemeLabel() {
  const light = document.documentElement.dataset.theme === 'light';
  $('#themeBtn').setAttribute('aria-label', light ? 'Passer au thème sombre' : 'Passer au thème clair');
  $('meta[name="theme-color"]').content = light ? '#f4f2ee' : '#0b0d10';
}
$('#themeBtn').addEventListener('click', () => {
  const light = document.documentElement.dataset.theme !== 'light';
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  try { localStorage.setItem('rouage-theme', light ? 'light' : 'dark'); } catch (e) { /* ignoré */ }
  setThemeLabel();
});
setThemeLabel();
const burger = $('#burger'), nav = $('#nav');
burger.addEventListener('click', () => {
  const open = burger.getAttribute('aria-expanded') !== 'true';
  burger.setAttribute('aria-expanded', open); nav.classList.toggle('open', open);
  burger.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
});
$$('#nav a').forEach(a => a.addEventListener('click', () => {
  burger.setAttribute('aria-expanded', 'false'); nav.classList.remove('open'); burger.setAttribute('aria-label', 'Ouvrir le menu');
}));

/* ---------------------------------------------------------------- KPI */
function renderKpis() {
  countUp($('#kpiCars'), S.jobs.length);
  countUp($('#kpiLifts'), S.jobs.filter(j => j.step === 'repa').length);
  countUp($('#kpiCa'), Math.round(S.caToday), v => dt0(Math.round(v)));
  countUp($('#kpiReady'), S.jobs.filter(j => j.step === 'pret').length);
}

/* ================================================================ DIAGNOSTIC */
let curId = null, selPart = null, scanning = false;
const svg = $('#carSvg'), stage = $('#carStage');

function buildLabels() {
  const g = $('#labels');
  g.innerHTML = Object.entries(LABELS).map(([id, [x, y, a]]) => {
    const p = PARTS.find(p => p.id === id);
    return `<g><circle cx="${a === 'start' ? x - 6 : a === 'end' ? x + 6 : x}" cy="${y - 5}" r="0"/><text x="${x}" y="${y}" text-anchor="${a}">${LABEL_TXT[id] || p.name}</text></g>`;
  }).join('');
}
function renderChips() {
  $('#carChips').innerHTML = S.jobs.map(j => `<button class="chip" role="radio" aria-checked="${j.id === curId}" data-id="${j.id}"><b>${j.model}</b><small>${j.plate}</small></button>`).join('');
}
$('#carChips').addEventListener('click', e => {
  const b = e.target.closest('.chip'); if (!b || scanning) return;
  selectCar(b.dataset.id);
});
$('#carChips').addEventListener('keydown', e => {
  if (!['ArrowRight', 'ArrowLeft'].includes(e.key) || scanning) return;
  const i = S.jobs.findIndex(j => j.id === curId), n = S.jobs.length;
  const nj = S.jobs[(i + (e.key === 'ArrowRight' ? 1 : n - 1)) % n];
  selectCar(nj.id); $(`.chip[data-id="${nj.id}"]`).focus(); e.preventDefault();
});
function selectCar(id) {
  curId = id; selPart = null;
  renderChips(); paintCar(); renderPartDetail();
  const j = job(id);
  $('#hudCar').textContent = `${j.model} · ${j.plate}`;
  log(j.scanned ? `Rapport chargé : ${j.model} (${j.plate}).` : `Véhicule ${j.model} (${j.plate}) connecté. Prêt pour le scan.`, '', true);
  if (j.scanned) logCodes(j);
}
function paintCar() {
  const j = job(curId);
  PARTS.forEach((p, i) => {
    const el = $(`.part[data-part="${p.id}"]`);
    const v = j.health[i];
    if (j.scanned) el.dataset.state = stateOf(v); else delete el.dataset.state;
    el.classList.toggle('sel', selPart === p.id);
  });
  renderPartsList();
  const sc = $('#hudScore');
  if (j.scanned) {
    const avg = Math.round(j.health.reduce((a, b) => a + b, 0) / j.health.length);
    sc.textContent = `Santé ${avg} %`; sc.className = 'hud-tag ' + (avg >= 75 ? 'good' : avg >= 60 ? 'mid' : 'low');
  } else { sc.textContent = 'Santé —'; sc.className = 'hud-tag'; }
}
function renderPartsList(onlyUpTo = null) {
  const j = job(curId);
  $('#partsList').innerHTML = PARTS.map((p, i) => {
    const shown = j.scanned || (onlyUpTo && onlyUpTo.has(p.id));
    const v = j.health[i], st = shown ? 'st-' + stateOf(v) : '';
    return `<li><button class="${st} ${selPart === p.id ? 'sel' : ''}" data-part="${p.id}" aria-label="${p.name} : ${shown ? v + ' %, ' + STATE_TXT[stateOf(v)] : 'non analysé'}">
      <span>${p.name}</span><span class="pbar"><i style="width:${shown ? v : 0}%"></i></span><span class="pval">${shown ? v + '%' : '—'}</span></button></li>`;
  }).join('') + `<li class="addall"><button class="btn ghost small full" id="addAll" ${j.scanned ? '' : 'disabled'}>Ajouter les pièces à remplacer au devis</button></li>`;
}
function log(msg, cls = '', reset = false) {
  const pre = $('#obdLog');
  if (reset) pre.innerHTML = '';
  const line = document.createElement('span');
  if (cls) line.className = cls;
  line.textContent = (pre.childNodes.length ? '\n' : '') + '> ' + msg;
  pre.append(line); pre.scrollTop = pre.scrollHeight;
}
function logCodes(j) {
  PARTS.forEach((p, i) => { const s = stateOf(j.health[i]); if (s !== 'ok') log(`${p.code} ${p.msg}`, s === 'bad' ? 'e' : 'w'); });
}
function scan() {
  if (scanning) return;
  const j = job(curId);
  scanning = true; j.scanned = false; selPart = null;
  $('#scanBtn').disabled = true; $$('.chip').forEach(c => c.disabled = true);
  paintCar(); renderPartDetail();
  stage.classList.add('scanning');
  log(`Connexion OBD-II… ${j.model} (${j.plate})`, '', true);
  log('Lecture des calculateurs moteur, ABS, carrosserie…');
  const beam = $('#beam'), dur = REDUCED ? 300 : 2600, x0 = 30, x1 = 790, t0 = performance.now();
  const done = new Set();
  beam.setAttribute('opacity', '1');
  const order = PARTS.map((p, i) => ({ p, i })).sort((a, b) => a.p.x - b.p.x);
  const tick = now => {
    const k = Math.min(1, (now - t0) / dur), x = x0 + (x1 - x0) * (0.5 - Math.cos(Math.PI * k) / 2);
    beam.setAttribute('transform', `translate(${x} 0)`);
    let changed = false;
    order.forEach(({ p, i }) => {
      if (!done.has(p.id) && x >= p.x) {
        done.add(p.id); changed = true;
        const el = $(`.part[data-part="${p.id}"]`), s = stateOf(j.health[i]);
        el.dataset.state = s; el.classList.remove('hit'); void el.getBBox(); el.classList.add('hit');
        if (s !== 'ok') log(`${p.code} ${p.msg}`, s === 'bad' ? 'e' : 'w');
      }
    });
    if (changed) renderPartsList(done);
    if (k < 1) return requestAnimationFrame(tick);
    beam.setAttribute('opacity', '0'); stage.classList.remove('scanning');
    j.scanned = true; scanning = false;
    $('#scanBtn').disabled = false; $$('.chip').forEach(c => c.disabled = false);
    const bad = j.health.filter(v => v < 40).length, warn = j.health.filter(v => v >= 40 && v < 70).length;
    log(`Scan terminé : ${bad} pièce(s) à remplacer, ${warn} à surveiller.`);
    paintCar(); save();
    const worst = PARTS[j.health.indexOf(Math.min(...j.health))];
    selectPart(worst.id);
  };
  requestAnimationFrame(tick);
}
$('#scanBtn').addEventListener('click', scan);

function selectPart(id) {
  selPart = id; paintCar(); renderPartDetail();
}
function renderPartDetail() {
  const box = $('#partDetail'), j = job(curId);
  if (!selPart) { box.innerHTML = '<p class="muted">Touchez une pièce sur la voiture ou dans la liste.</p>'; return; }
  const i = PARTS.findIndex(p => p.id === selPart), p = PARTS[i], s = SVC[p.svc];
  if (!j.scanned) {
    box.innerHTML = `<h4>${p.name}</h4><p>Pièce non analysée. Lancez le scan pour connaître son état.</p>`; return;
  }
  const v = j.health[i], st = stateOf(v), q = quote([s.id]);
  const inDevis = S.draft.plate === j.plate && S.draft.svcs.includes(s.id);
  box.innerHTML = `<h4>${p.name}</h4><span class="badge st-${st}">${STATE_TXT[st]} · ${v} %</span>
    <p>${p.txt[st]}</p>
    <div class="price"><span>${s.name}</span><span>${dt(q.ttc)}</span></div>
    <button class="btn ${st === 'ok' ? 'ghost' : 'primary'} small full" id="addPart" ${inDevis ? 'disabled' : ''}>${inDevis ? 'Ajouté au devis ✓' : 'Ajouter au devis'}</button>`;
}
svg.addEventListener('click', e => { const g = e.target.closest('.part'); if (g && !scanning) selectPart(g.dataset.part); });
svg.addEventListener('keydown', e => {
  const g = e.target.closest('.part'); if (!g || scanning) return;
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectPart(g.dataset.part); }
});
$('#partsList').addEventListener('click', e => {
  if (e.target.closest('#addAll')) return addAllToDevis();
  const b = e.target.closest('button[data-part]'); if (b && !scanning) selectPart(b.dataset.part);
});
$('#partDetail').addEventListener('click', e => {
  if (!e.target.closest('#addPart')) return;
  addToDevis([PARTS.find(p => p.id === selPart).svc]);
  renderPartDetail();
});
function addAllToDevis() {
  const j = job(curId);
  const ids = PARTS.filter((p, i) => j.health[i] < 70).map(p => p.svc);
  if (!ids.length) return toast('Aucune pièce à remplacer sur ce véhicule.', 'ok');
  addToDevis(ids);
  renderPartDetail();
  document.getElementById('devis').scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth' });
}
function addToDevis(ids) {
  const j = job(curId), d = S.draft;
  if (d.plate !== j.plate) { d.svcs = []; d.diag = []; }
  Object.assign(d, { plate: j.plate, model: j.model, km: j.km, client: j.client });
  ids.forEach(id => { if (!d.svcs.includes(id)) d.svcs.push(id); if (!d.diag.includes(id)) d.diag.push(id); });
  fillForm(); renderDevis(); save();
  toast(ids.length > 1 ? `${ids.length} prestations ajoutées au devis de ${j.model}.` : `${SVC[ids[0]].name} ajouté au devis.`, 'ok');
}
$('#explodeBtn').addEventListener('click', e => {
  const on = !stage.classList.contains('exploded');
  stage.classList.toggle('exploded', on); e.currentTarget.setAttribute('aria-pressed', on);
  e.currentTarget.textContent = on ? 'Vue assemblée' : 'Vue éclatée';
});

/* ================================================================ DEVIS */
const form = $('#devisForm');
$('#svcGrid').innerHTML = SERVICES.map(s => {
  const q = quote([s.id]);
  return `<label class="svc" data-id="${s.id}"><input type="checkbox" value="${s.id}" name="svc">
    <span class="ico"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[s.icon]}</svg></span>
    <span class="t"><b>${s.name}</b><small>${nf0.format(Math.round(q.ttc))} DT TTC · ${String(s.h).replace('.', ',')} h</small></span><span class="from">Diag</span></label>`;
}).join('');
function fillForm() {
  const d = S.draft;
  $('#dvPlate').value = d.plate; $('#dvModel').value = d.model; $('#dvKm').value = d.km; $('#dvClient').value = d.client;
  $('#dvFidel').checked = d.fidel; $('#dvPret').checked = d.pret;
  $$('#svcGrid .svc').forEach(l => {
    l.querySelector('input').checked = d.svcs.includes(l.dataset.id);
    l.classList.toggle('diag', d.diag.includes(l.dataset.id));
  });
}
function readForm() {
  const d = S.draft;
  d.plate = $('#dvPlate').value; d.model = $('#dvModel').value; d.km = Number($('#dvKm').value) || 0; d.client = $('#dvClient').value;
  d.fidel = $('#dvFidel').checked; d.pret = $('#dvPret').checked;
  d.svcs = $$('#svcGrid input:checked').map(i => i.value);
  d.diag = d.diag.filter(id => d.svcs.includes(id));
}
let lastTtc = 0;
function renderDevis() {
  const d = S.draft, q = quote(d.svcs, d);
  $('#dvNum').textContent = 'D-' + String(S.devisSeq).padStart(4, '0');
  $('#dvLines').innerHTML = q.lines.length ? q.lines.map(s => `<li><span>${s.name}</span><span>${dt(s.parts + s.h * RATE)}</span></li>`).join('') : '<li class="empty">Aucune prestation choisie.</li>';
  $('#dvParts').textContent = dt(q.parts); $('#dvLabor').textContent = dt(q.labor);
  $('#dvDiscRow').hidden = !q.disc; $('#dvDisc').textContent = '−' + dt(q.disc);
  $('#dvPretRow').hidden = !q.pretV; $('#dvPretV').textContent = dt(q.pretV);
  $('#dvTva').textContent = dt(q.tva);
  $('#dvTotal').textContent = dt(q.ttc);
  if (Math.abs(q.ttc - lastTtc) > 0.0005) bump($('#dvTotal'));
  lastTtc = q.ttc;
  $('#dvHours').textContent = String(Math.round(q.hours * 10) / 10).replace('.', ',') + ' h';
  $('#dvDays').textContent = q.days ? q.days + (q.days > 1 ? ' jours' : ' jour') : '—';
  const k = Math.min(1, q.hours / 16);
  $('#gaugeArc').style.strokeDashoffset = 267 * (1 - k);
  $('#gaugeNeedle').style.transform = `rotate(${-90 + 180 * k}deg)`;
}
form.addEventListener('input', e => {
  if (e.target.matches('input')) e.target.classList.remove('invalid');
  readForm(); renderDevis(); save(); $('#dvErr').textContent = '';
});
form.addEventListener('submit', e => {
  e.preventDefault(); readForm();
  const d = S.draft, errs = [];
  const plate = normPlate(d.plate);
  $('#dvPlate').classList.toggle('invalid', !plate);
  $('#dvModel').classList.toggle('invalid', !d.model.trim());
  $('#dvClient').classList.toggle('invalid', !d.client.trim());
  if (!plate) errs.push('immatriculation au format « 123 TU 4567 »');
  if (!d.model.trim()) errs.push('véhicule');
  if (!d.client.trim()) errs.push('nom du client');
  if (!d.svcs.length) errs.push('au moins une prestation');
  if (errs.length) { $('#dvErr').textContent = 'À compléter : ' + errs.join(', ') + '.'; return; }
  const q = quote(d.svcs, d);
  let j = S.jobs.find(x => x.plate === plate), created = false;
  if (j) { j.services = [...new Set([...j.services, ...d.svcs])]; j.total = quote(j.services, d).ttc; j.client = d.client.trim(); j.model = d.model.trim(); }
  else {
    created = true;
    j = { id: 'j' + S.nextId++, plate, model: d.model.trim(), year: 2020, km: d.km, client: d.client.trim(), step: 'recu',
      eta: q.days > 1 ? `dans ${q.days} jours` : 'demain 17:00', services: [...d.svcs], health: hashHealth(plate), scanned: false,
      mech: MECHS[S.nextId % 4], total: q.ttc, billed: false };
    S.jobs.push(j);
  }
  d.svcs.forEach(id => S.prest[SVC[id].cat]++);
  const orNum = 'OR-2026-' + String(++S.orSeq).padStart(4, '0');
  j.or = orNum;
  S.devisSeq++;
  S.draft = { plate: '', model: '', km: 85000, client: '', svcs: [], diag: [], fidel: false, pret: false };
  save(); fillForm(); renderDevis(); renderAll();
  openModal(`<p class="or-num" id="orNum">${orNum}</p>
    <div class="or-grid"><span>Véhicule</span><b>${j.model}</b><span>Immatriculation</span><b>${plate}</b><span>Client</span><b>${esc(j.client)}</b>
    <span>Prestations</span><b>${q.lines.length}</b><span>Durée</span><b>${String(Math.round(q.hours * 10) / 10).replace('.', ',')} h</b><span>Total TTC</span><b>${dt(q.ttc)}</b></div>
    <p class="muted small">${created ? 'Le véhicule rejoint la colonne « Reçu » de l\'atelier.' : 'Les prestations ont été ajoutées au dossier du véhicule.'}</p>`);
});
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

/* ---------------------------------------------------------------- Modale */
let lastFocus = null;
function openModal(html) {
  lastFocus = document.activeElement;
  $('#modalBody').innerHTML = html; $('#modal').hidden = false;
  $('#modalClose').focus();
}
function closeModal() { $('#modal').hidden = true; if (lastFocus) lastFocus.focus(); }
$('#modalClose').addEventListener('click', closeModal);
$('#modalGo').addEventListener('click', () => { $('#modal').hidden = true; });
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
document.addEventListener('keydown', e => {
  if ($('#modal').hidden) return;
  if (e.key === 'Escape') { closeModal(); return; }
  if (e.key === 'Tab') {
    const f = $$('#modal button, #modal a[href]'), first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); }
    else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
  }
});

/* ================================================================ ATELIER */
const MINI = '<svg viewBox="0 0 120 44" aria-hidden="true"><path class="mb" d="M6 32c-2-8 2-12 10-13l18-3c8-8 16-12 28-12h14c10 0 18 6 24 12l10 2c6 1 8 5 7 14z"/><path class="mg" d="M38 17c6-6 12-9 22-9h4v9zM68 8h6c8 0 13 4 18 9H68z"/><circle class="mw" cx="27" cy="34" r="8"/><circle class="mw" cx="94" cy="34" r="8"/><circle class="mg" cx="27" cy="34" r="3.5"/><circle class="mg" cx="94" cy="34" r="3.5"/></svg>';
function liftOf(j) { return j.step === 'repa' ? j.lift : null; }
function freeLift() { const used = new Set(S.jobs.filter(j => j.step === 'repa').map(j => j.lift)); for (let l = 1; l <= LIFTS; l++) if (!used.has(l)) return l; return null; }
function renderLifts() {
  $('#lifts').innerHTML = Array.from({ length: LIFTS }, (_, k) => {
    const l = k + 1, j = S.jobs.find(x => liftOf(x) === l);
    return `<div class="lift ${j ? 'busy' : ''}" data-lift="${l}" aria-label="Pont ${l} : ${j ? 'occupé par ' + j.model + ' ' + j.plate : 'libre'}">
      <header><span>Pont ${l}</span><span class="st">${j ? j.mech : 'Libre'}</span></header>
      <span class="post l"></span><span class="post r"></span><span class="arm"></span>
      <span class="mini">${MINI}</span><span class="plate">${j ? j.plate + ' · ' + j.model : ''}</span></div>`;
  }).join('');
}
function renderBoard() {
  $('#board').innerHTML = STEPS.map((s, si) => {
    const jobs = S.jobs.filter(j => j.step === s.id);
    return `<section class="col" data-step="${s.id}" aria-label="${s.name}"><h3><span>${s.name}</span><i>${jobs.length}</i></h3><div class="cards">${
      jobs.map(j => `<article class="job" data-id="${j.id}" tabindex="0" aria-label="${j.model} ${j.plate}, étape ${s.name}">
        <span class="pl8">${j.plate}</span><h4>${j.model}</h4><p>${j.services.map(id => SVC[id].name).join(' · ')}</p>
        <div class="meta"><span>${s.id === 'repa' ? 'Pont ' + j.lift + ' · ' : ''}${j.mech}</span>
        <button class="next" data-id="${j.id}" aria-label="${si === 4 ? 'Rendre ' + j.model + ' au client' : 'Passer ' + j.model + ' à l\'étape ' + STEPS[si + 1].name}">${si === 4 ? 'Rendre ✓' : 'Étape suivante →'}</button></div></article>`).join('')
    }</div></section>`;
  }).join('');
}
function moveJob(id, step) {
  const j = job(id); if (!j || j.step === step) return false;
  if (step === 'repa') {
    const l = freeLift();
    if (!l) { toast(`Les ${LIFTS} ponts sont occupés : ${j.model} attend qu'un pont se libère.`, 'bad'); return false; }
    j.lift = l;
  }
  const was = j.step;
  j.step = step;
  if (step === 'pret' && !j.billed) { j.billed = true; S.caToday += j.total; }
  if (was === 'pret' && step !== 'pret' && j.billed) { j.billed = false; S.caToday -= j.total; }
  if (step === 'pret') toast(`SMS envoyé à ${j.client} : votre ${j.model} est prête.`, 'ok');
  else if (step === 'repa') toast(`${j.model} monte sur le pont ${j.lift}.`, 'info');
  else toast(`${j.model} → ${STEPS[STEP_IDX[step]].name}.`, 'info');
  save(); renderAll();
  const c = $(`.job[data-id="${id}"]`); if (c) c.classList.add('flash');
  return true;
}
function returnJob(id) {
  const j = job(id); if (!j) return;
  S.jobs = S.jobs.filter(x => x.id !== id);
  toast(`${j.model} rendue à ${j.client}. Facture de ${dt(j.total)} encaissée.`, 'ok');
  if (curId === id) curId = S.jobs[0] ? S.jobs[0].id : null;
  save(); renderAll();
}
$('#board').addEventListener('click', e => {
  const b = e.target.closest('.next'); if (!b) return;
  const j = job(b.dataset.id), i = STEP_IDX[j.step];
  if (i === 4) returnJob(j.id); else moveJob(j.id, STEPS[i + 1].id);
  const nb = $(`.job[data-id="${b.dataset.id}"] .next`); if (nb) nb.focus();
});
$('#board').addEventListener('keydown', e => {
  const c = e.target.closest('.job'); if (!c || e.target.closest('.next')) return;
  const j = job(c.dataset.id), i = STEP_IDX[j.step];
  let t = null;
  if (e.key === 'ArrowRight' && i < 4) t = STEPS[i + 1].id;
  if (e.key === 'ArrowLeft' && i > 0) t = STEPS[i - 1].id;
  if (!t) return;
  e.preventDefault();
  moveJob(j.id, t);
  const nc = $(`.job[data-id="${j.id}"]`); if (nc) nc.focus();
});

// glisser-déposer (souris, stylet et toucher avec appui long)
let drag = null;
$('#board').addEventListener('pointerdown', e => {
  const c = e.target.closest('.job');
  if (!c || e.target.closest('.next') || e.button > 0) return;
  drag = { id: c.dataset.id, el: c, x: e.clientX, y: e.clientY, on: false, pid: e.pointerId, touch: e.pointerType === 'touch', t: Date.now() };
  if (drag.touch) drag.timer = setTimeout(() => { if (drag && !drag.on) startDrag(e.clientX, e.clientY); }, 280);
});
function startDrag(x, y) {
  const r = drag.el.getBoundingClientRect();
  drag.on = true; drag.dx = x - r.left; drag.dy = y - r.top;
  drag.ghost = drag.el.cloneNode(true);
  drag.ghost.classList.add('drag'); drag.ghost.style.width = r.width + 'px';
  document.body.append(drag.ghost);
  drag.el.classList.add('ghost');
  if (navigator.vibrate) try { navigator.vibrate(12); } catch (e) { /* ignoré */ }
  moveGhost(x, y);
}
function moveGhost(x, y) {
  drag.ghost.style.left = (x - drag.dx) + 'px'; drag.ghost.style.top = (y - drag.dy) + 'px';
  $$('.col').forEach(c => c.classList.remove('over', 'deny'));
  const col = document.elementFromPoint(x, y)?.closest('.col');
  drag.col = col;
  if (col) {
    const j = job(drag.id);
    const deny = col.dataset.step === 'repa' && j.step !== 'repa' && !freeLift();
    col.classList.add(deny ? 'deny' : 'over');
  }
}
window.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.pid) return;
  if (!drag.on) {
    const moved = Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
    if (drag.touch) { if (moved > 10) { clearTimeout(drag.timer); drag = null; } return; }
    if (moved > 6) startDrag(e.clientX, e.clientY); else return;
  }
  moveGhost(e.clientX, e.clientY);
});
document.addEventListener('touchmove', e => { if (drag && drag.on) e.preventDefault(); }, { passive: false });
function endDrag(drop) {
  if (!drag) return;
  clearTimeout(drag.timer);
  if (drag.on) {
    drag.ghost.remove(); drag.el.classList.remove('ghost');
    $$('.col').forEach(c => c.classList.remove('over', 'deny'));
    if (drop && drag.col) moveJob(drag.id, drag.col.dataset.step);
  }
  drag = null;
}
window.addEventListener('pointerup', e => { if (drag && e.pointerId === drag.pid) endDrag(true); });
window.addEventListener('pointercancel', () => endDrag(false));

/* ================================================================ SUIVI */
function renderTrackHint() {
  const sample = S.jobs.slice(0, 2);
  $('#trackHint').innerHTML = sample.length ? 'Essayez : ' + sample.map(j => `<button type="button" data-plate="${j.plate}">${j.plate}</button>`).join('') : '';
}
$('#trackHint').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  $('#trackInput').value = b.dataset.plate; track();
});
$('#trackForm').addEventListener('submit', e => { e.preventDefault(); track(); });
let trackedPlate = null;
function track() {
  const box = $('#trackRes'), raw = $('#trackInput').value, plate = normPlate(raw);
  box.hidden = false;
  const j = plate && S.jobs.find(x => x.plate === plate);
  trackedPlate = j ? plate : null;
  if (!j) {
    box.innerHTML = `<h3>Véhicule introuvable</h3><p class="muted">${plate ? `Aucun véhicule ${plate} à l'atelier aujourd'hui.` : 'Saisissez une immatriculation au format « 123 TU 4567 ».'}</p>`;
    return;
  }
  renderTrack(j);
}
function renderTrack(j) {
  const i = STEP_IDX[j.step], pct = Math.round(i / 4 * 100);
  $('#trackRes').innerHTML = `<h3><span>${j.model}</span><span class="tplate">${j.plate}</span></h3>
    <div class="eta"><span>Mécanicien : <b>${j.mech}</b></span><span>Restitution prévue : <b>${j.eta}</b></span></div>
    <div class="progress" aria-label="Avancement ${pct} %"><i></i></div>
    <ol class="steps">${STEPS.map((s, k) => `<li class="${k < i ? 'done' : k === i ? 'now' : ''}">${s.long}${k === i ? `<small>${k === 4 ? 'Total à régler : ' + dt(j.total) : 'Étape en cours'}</small>` : ''}</li>`).join('')}</ol>`;
  requestAnimationFrame(() => requestAnimationFrame(() => { const b = $('#trackRes .progress i'); if (b) b.style.width = pct + '%'; }));
}

/* ================================================================ CHIFFRES */
const DAYS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
function renderCharts() {
  const today = new Date();
  const vals = [...BASE_CA, S.caToday], max = Math.max(...vals) * 1.1;
  const el = $('#caChart');
  if (!el.children.length) {
    el.innerHTML = vals.map((v, k) => {
      const d = new Date(today); d.setDate(today.getDate() - (6 - k));
      const lab = DAYS[d.getDay()];
      const full = `${lab} ${d.getDate()} ${d.toLocaleDateString('fr-FR', { month: 'short' })}`;
      return `<button class="bar ${k === 6 ? 'today' : ''}" data-k="${k}" data-label="${k === 6 ? 'Aujourd\'hui' : full}" aria-label=""><span class="bv"></span><small>${k === 6 ? 'Auj.' : lab}</small></button>`;
    }).join('');
  }
  $$('.bar', el).forEach((b, k) => {
    b.dataset.v = vals[k];
    b.setAttribute('aria-label', `${b.dataset.label} : ${dt(vals[k])}`);
    requestAnimationFrame(() => { b.querySelector('.bv').style.height = (vals[k] / max * 100) + '%'; });
  });
  // donut
  const counts = { ...S.prest }, total = Object.values(counts).reduce((a, b) => a + b, 0);
  const C = 2 * Math.PI * 48; let off = 0;
  $('#donut').innerHTML = `<circle cx="60" cy="60" r="48" stroke="var(--line)"/>` + CATS.map(c => {
    const len = counts[c.id] / total * C;
    const s = `<circle cx="60" cy="60" r="48" stroke="${c.color}" stroke-dasharray="${Math.max(0, len - 2)} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 60 60)"/>`;
    off += len; return s;
  }).join('');
  countUp($('#donutTotal'), total);
  $('#donutLegend').innerHTML = CATS.map(c => `<li><i style="background:${c.color}"></i>${c.name}<b>${counts[c.id]}</b></li>`).join('');
  // ponts
  $('#liftBars').innerHTML = BASE_LIFT.map((b, k) => {
    const j = S.jobs.find(x => liftOf(x) === k + 1), v = Math.min(100, b + (j ? 18 : 0));
    return `<li><div><span>Pont ${k + 1}${j ? ' · ' + j.plate : ''}</span><b>${v} %</b></div><span class="pbar"><i style="width:${v}%"></i></span></li>`;
  }).join('');
}
const tip = $('#caTip');
function showTip(b) {
  const r = b.getBoundingClientRect(), pr = b.closest('.stat-big').getBoundingClientRect(), bv = b.querySelector('.bv').getBoundingClientRect();
  tip.textContent = `${b.dataset.label} · ${dt(Number(b.dataset.v))}`;
  tip.hidden = false;
  const w = tip.offsetWidth;
  const cx = Math.min(Math.max(r.left + r.width / 2 - pr.left, w / 2 + 6), pr.width - w / 2 - 6);
  tip.style.left = cx + 'px'; tip.style.top = (bv.top - pr.top) + 'px';
}
$('#caChart').addEventListener('pointerover', e => { const b = e.target.closest('.bar'); if (b) showTip(b); });
$('#caChart').addEventListener('pointerleave', () => { tip.hidden = true; });
$('#caChart').addEventListener('focusin', e => { const b = e.target.closest('.bar'); if (b) showTip(b); });
$('#caChart').addEventListener('focusout', () => { tip.hidden = true; });
$('#caChart').addEventListener('click', e => { const b = e.target.closest('.bar'); if (b) showTip(b); });

/* ================================================================ Rendu global */
function renderAll() {
  if (!S.jobs.find(j => j.id === curId)) curId = S.jobs[0] ? S.jobs[0].id : null;
  renderKpis(); renderLifts(); renderBoard(); renderCharts(); renderTrackHint();
  if (curId) { renderChips(); paintCar(); renderPartDetail(); }
  if (trackedPlate) { const j = S.jobs.find(x => x.plate === trackedPlate); if (j) renderTrack(j); }
}
$('#resetBtn').addEventListener('click', () => {
  try { localStorage.removeItem(KEY); } catch (e) { /* ignoré */ }
  S = freshState(); curId = S.jobs[0].id; trackedPlate = null; $('#trackRes').hidden = true;
  stage.classList.remove('exploded'); $('#explodeBtn').setAttribute('aria-pressed', 'false'); $('#explodeBtn').textContent = 'Vue éclatée';
  fillForm(); renderDevis(); renderAll(); selectCar(curId);
  toast('Démo réinitialisée.', 'info');
});

// apparition au défilement
const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(en => {
  if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
}), { threshold: 0.08 }) : null;
$$('.sec-head, .card, .lifts, .board').forEach(el => { if (io && !REDUCED) { el.classList.add('reveal'); io.observe(el); } });

buildLabels();
fillForm(); renderDevis();
curId = S.jobs[0] ? S.jobs[0].id : null;
renderAll();
if (curId) selectCar(curId);
})();
