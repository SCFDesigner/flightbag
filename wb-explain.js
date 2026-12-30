/* wb-explain.js: "show the work" layer for wb.html.
   1. Hover / tap any row of the loading table: where the number comes from and the math behind it.
   2. Fuel pop-up: tank capacities, usable fuel, lb per gallon.
   3. CG to %MAC worked out for zero fuel, ramp, take-off and landing, against the limits for that weight.
   4. Interpolation view (inside the POH viewer): the table the calculator read, the four cells it used
      highlighted, and each interpolation step written out.
   It only READS the calculator (cells, inputs and the globals of wb.html's main script); it changes no result.
   Sources quoted for the P2006T are AFM Doc. 2006/044 pages; other aircraft get the math without page numbers. */
(function () {
    'use strict';
    const LOG = (...a) => console.log('[wb-explain]', ...a);
    const byId = id => document.getElementById(id);
    const acType = () => (byId('aircraftType') || {}).value || '';
    const specsOf = () => (typeof aircraftSpecs !== 'undefined' && aircraftSpecs[acType()]) || null;
    const isTecnam = () => acType() === 'P2006T';
    const cellEl = (r, c) => document.querySelector(`.data-table tbody tr:nth-child(${r}) td:nth-child(${c})`);
    const cellText = (r, c) => (cellEl(r, c) || {}).textContent || '';
    const cellNum = (r, c) => parseFloat(cellText(r, c));
    const inputNum = id => { const v = parseFloat((byId(id) || {}).value); return isNaN(v) ? 0 : v; };
    const n = (v, d = 1) => (isNaN(v) || v == null) ? '—' : Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
    const n0 = v => n(v, 0);
    const esc = s => String(s).replace(/[&<>]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]));
    const armUnit = () => isTecnam() ? 'ft' : 'in';
    const momUnit = () => isTecnam() ? 'lb·ft' : 'lb·in';
    const math = lines => `<div class="wbx-math">${lines.filter(Boolean).map(esc).join('\n')}</div>`;
    /* ---- AFM page links (P2006T): page label -> scan in poh/ (pages of AFM Doc. 2006/044, exported 2026-12-30) ---- */
    const AFM_PAGES = {
        '2-20': ['p2006t-afm-2-20', 'AFM p. 2-20: fuel'],
        '6-5': ['p2006t-afm-6-5', 'AFM p. 6-5: weighing record and % MAC'],
        '6-7': ['p2006t-afm-6-7', 'AFM p. 6-7: weight and balance procedure'],
        '6-8': ['p2006t-afm-6-8', 'AFM p. 6-8: weight and C.G. form'],
        '6-9': ['p2006t-afm-6-9', 'AFM p. 6-9: worked example'],
        'limits': ['p2006t-cg', 'AFM Section 2: weight and C.G. limits']
    };
    const PAGE_RE = /\b(2-20|6-5|6-7|6-8|6-9)\b/g;
    const linkify = h => isTecnam() ? h.replace(PAGE_RE, '<a href="#" class="wbx-pg" data-pg="$1" title="Open this AFM page">$1</a>') : h;
    const src = t => `<div class="wbx-src">Source: ${linkify(esc(t))}</div>`;
    /* pages a row's explanation cites, in the order cited */
    function pagesOfRow(r) {
        if (!isTecnam()) return [];
        /* fixed list so the buttons are there before any numbers are entered; rows 9 and 11 are school-form figures with no AFM page */
        const FIXED = { 1: ['6-5'], 2: ['6-8'], 3: ['6-8'], 4: ['6-8', 'limits'], 6: ['6-8', '6-5', 'limits'], 7: ['2-20', '6-8'], 8: ['6-8', 'limits'], 10: ['6-8', '6-5', 'limits'], 12: ['6-8', '6-5', 'limits'] };
        const html = rowExplain(r), out = (FIXED[r] || []).slice();
        (html.replace(/<[^>]+>/g, ' ').match(PAGE_RE) || []).forEach(k => { if (!out.includes(k)) out.push(k); });
        return out;
    }
    function openAfmPages(keys, title) {
        keys = keys.filter(k => AFM_PAGES[k]);
        if (!keys.length) return;
        let v = byId('pohViewer');
        if (!v && typeof window.openPoh === 'function') { window.openPoh('cg'); v = byId('pohViewer'); }   // the calculator builds its viewer on first use
        if (!v) { window.open('poh/' + AFM_PAGES[keys[0]][0] + '.jpg', '_blank'); return; }
        v.querySelector('h3').textContent = title + ' — AFM page' + (keys.length > 1 ? 's' : '');
        v.querySelector('.poh-work').innerHTML = p('Tecnam P2006T AFM, Doc. 2006/044. The calculator uses the numbers on ' + (keys.length > 1 ? 'these pages' : 'this page') + '.');
        v.querySelector('.poh-pages').innerHTML = keys.map(k => `<figure><figcaption>${esc(AFM_PAGES[k][1])}</figcaption><img src="poh/${AFM_PAGES[k][0]}.jpg" alt="${esc(AFM_PAGES[k][1])}" loading="lazy"></figure>`).join('');
        v.classList.add('open'); v.scrollTop = 0;
        LOG('AFM pages opened:', keys.join(', '));
    }
    document.addEventListener('click', e => {
        const a = e.target.closest && e.target.closest('a.wbx-pg');
        if (a) { e.preventDefault(); e.stopPropagation(); openAfmPages([a.dataset.pg], 'P2006T'); }
    }, true);
    /* small POH button in the top right corner of each row and input that has an AFM page */
    const INPUT_ROWS = { weight: 1, arm: 1, moment: 1, myWeight: 2, myBag: 2, instructorWeight: 2, instructorBag: 2, rearSeats: 3, baggage1: 4, baggage2: 5, fuel: 7, time: 11, fuelBurn: 11 };
    function pgButton(row) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'wbx-pgbtn'; b.textContent = 'POH'; b.dataset.row = row;
        b.title = 'Open the AFM page for this'; b.setAttribute('aria-label', 'Open the AFM page for ' + ROW_NAMES[row]);
        b.addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); openAfmPages(pagesOfRow(row), ROW_NAMES[row]); });
        return b;
    }
    function addPageButtons() {
        document.querySelectorAll('.data-table tbody tr').forEach((tr, i) => {
            const td = tr.firstElementChild;   // the item name: the calculator rewrites the number cells, which would wipe the button
            if (td && !td.querySelector('.wbx-pgbtn')) { td.classList.add('wbx-pgcell'); td.appendChild(pgButton(i + 1)); }
        });
        Object.keys(INPUT_ROWS).forEach(id => {
            const g = byId(id) && byId(id).closest('.input-group');
            if (g && !g.querySelector('.wbx-pgbtn')) { g.classList.add('wbx-pgcell'); g.appendChild(pgButton(INPUT_ROWS[id])); }
        });
        syncPageButtons();
    }
    function syncPageButtons() {
        document.querySelectorAll('.wbx-pgbtn').forEach(b => { b.style.display = pagesOfRow(+b.dataset.row).length ? '' : 'none'; });
    }
    const p = t => `<p>${t}</p>`;

    /* ---- P2006T sources (AFM Doc. 2006/044; pages checked against the PDF 2026-12-30) ---- */
    const T = {
        form: 'AFM Section 6, Weight and C.G. form, p. 6-8',
        steps: 'AFM Section 6, p. 6-7 (procedure) and p. 6-9 (example)',
        record: "the airplane's own weighing record (AFM p. 6-5 form). It is different for every tail number; the school publishes it in Flight Schedule Pro",
        mac: 'AFM p. 6-5: D% = (D ÷ 1.339 m) × 100, or (D ÷ 4.39 ft) × 100',
        fuel: 'AFM Section 2, para. 20 Fuel, p. 2-20',
        fuelWt: 'AFM p. 6-8: fuel (US gal) × 6.0 lb, or liters × 0.72 kg'
    };
    function tecnamLimitsSource() {
        const c = (typeof P2006T_CONFIGS !== 'undefined' && typeof p2006tConfig === 'function') ? P2006T_CONFIGS[p2006tConfig()] : null;
        return c ? `${c.title}, Section 2 Limitations` : 'AFM Section 2 Limitations';
    }

    /* ---- pieces shared by several rows ---- */
    function stationMath(r, what) {
        const w = cellNum(r, 2), a = cellNum(r, 3), m = cellNum(r, 4);
        if (!(w > 0) || isNaN(a)) return '';
        return math([`${what}`, `${n(w)} lb × ${a} ${armUnit()} = ${n(m)} ${momUnit()}`]);
    }
    /* CG for a summed row, converted to %MAC for the P2006T, against the limits at that weight */
    function cgBlock(r, name) {
        const s = specsOf(), w = cellNum(r, 2), m = cellNum(r, 4);
        if (!s || !(w > 0) || isNaN(m)) return '<p class="wbx-dim">Enter a load to see this worked out.</p>';
        const cg = m / w, type = acType();
        const fwd = typeof calculateCGForwardLimit === 'function' ? calculateCGForwardLimit(w, type) : null, aft = s.aftLimit;
        const lines = [`CG = moment ÷ weight`, `   = ${n(m)} ÷ ${n(w)} = ${cg.toFixed(3)} ${armUnit()} aft of the datum`];
        let value = cg, unit = ' in', out = '';
        if (isTecnam() && s.macConstant) {
            const mac = s.macConstant, pct = cg / mac * 100;
            lines.push('', '%MAC = CG ÷ MAC length × 100', `     = ${cg.toFixed(3)} ÷ ${mac} × 100 = ${pct.toFixed(1)}%`);
            value = pct; unit = '% MAC';
            out += math(lines) + p(`The datum is the wing leading edge, which is also the front of the MAC, so there is nothing to subtract first. MAC = 1.339 m = ${mac} ft (the AFM form rounds it to 4.39).`) + src(T.mac);
            if (fwd != null && aft != null) {
                const sloped = s.fwdSlope && w > 2711.7;
                out += math([`Limits at ${n0(w)} lb: ${fwd.toFixed(1)}% to ${aft}% MAC`,
                             `  = ${(fwd * mac / 100).toFixed(3)} ft to ${(aft * mac / 100).toFixed(3)} ft aft of the datum`,
                             sloped ? `Forward limit slopes from 16.5% at 2,712 lb to 19.5% at 2,844 lb:` : '',
                             sloped ? `  16.5 + 3.0 × (${n0(w)} − 2,712) ÷ (2,844 − 2,712) = ${fwd.toFixed(1)}%` : '']);
            }
        } else {
            out += math(lines);
            if (fwd != null && aft != null) out += math([`Limits at ${n0(w)} lb: ${fwd.toFixed(2)} in to ${aft} in`]);
        }
        if (fwd != null && aft != null) {
            const ok = value >= fwd - 0.005 && value <= aft + 0.005;
            out += `<div class="wbx-verdict ${ok ? 'ok' : 'bad'}">${name} CG ${value.toFixed(isTecnam() ? 1 : 2)}${unit} is ${ok ? 'inside the limits' : value < fwd ? 'FORWARD of the limit' : 'AFT of the limit'}.</div>`;
            if (isTecnam()) out += src(tecnamLimitsSource());
        }
        return out;
    }
    function weightLimit(r, limit, label) {
        const w = cellNum(r, 2);
        if (!limit || !(w > 0)) return '';
        const ok = w <= limit + 0.5;
        return `<div class="wbx-verdict ${ok ? 'ok' : 'bad'}">${n0(w)} lb against the ${label} of ${n0(limit)} lb: ${ok ? `${n0(limit - w)} lb to spare` : `${n0(w - limit)} lb OVER`}.</div>`;
    }
    function fuelTable() {
        return `<table class="wbx-tbl"><tr><th>Fuel</th><th>Liters</th><th>US gal</th><th>lb</th></tr>
            <tr><td>Each tank, total</td><td>100</td><td>26.42</td><td>158.5</td></tr>
            <tr><td>Both tanks, total</td><td>200</td><td>52.8</td><td>316.8</td></tr>
            <tr><td>Each tank, usable</td><td>97.2</td><td>25.68</td><td>154.1</td></tr>
            <tr><td>Both tanks, usable</td><td>194.4</td><td>51.35</td><td>308.1</td></tr>
            <tr><td>Each tank, unusable</td><td>2.8</td><td>0.74</td><td>4.4</td></tr></table>`;
    }

    /* ---- one explanation per table row ---- */
    const ROW_NAMES = ['', 'Basic Empty Weight', 'Front Seats', 'Rear Seats', 'Baggage 1', 'Baggage 2', 'Zero Fuel Weight', 'Fuel',
                       'Ramp Weight', 'Ground Fuel Use', 'Take-off Weight', 'Est. Fuel Burn', 'Est. Landing Weight'];
    function rowExplain(r) {
        const s = specsOf();
        if (!s) return p('Pick an aircraft type first.');
        const tec = isTecnam(), au = armUnit();
        const sumOf = (rows, col) => rows.map(x => cellNum(x, col)).filter(v => !isNaN(v) && v !== 0);
        const joined = (vals, d) => vals.map(v => v < 0 ? `− ${n(-v, d)}` : `+ ${n(v, d)}`).join(' ').replace(/^\+ /, '');
        switch (r) {
            case 1: {
                const w = inputNum('weight'), a = inputNum('arm'), typed = (byId('moment') || {}).value !== '';
                return p('The empty airplane: its weight and its moment. These are not book numbers.') +
                    (w ? math([`${n(w)} lb × ${a} ${au} = ${n(w * a)} ${momUnit()}`,
                               typed ? `Moment used: ${n(cellNum(1, 4))} (as typed from the record)` : 'Moment box is blank, so weight × arm is used']) : '') +
                    src(tec ? T.record : "the airplane's weight and balance record (POH Section 6)");
            }
            case 2:
                return p('Pilot and instructor (or co-pilot).') +
                    math([`${n(inputNum('myWeight'))} + ${n(inputNum('instructorWeight'))} = ${n(cellNum(2, 2))} lb`]) + stationMath(2, 'Weight × arm = moment') +
                    (tec ? p('The front seats are ahead of the datum (the wing leading edge), so the arm and the moment are negative. People in front pull the CG forward.') + src(`${T.form}: pilot and co-pilot −0.893 m (−2.93 ft)`) : '');
            case 3:
                if (acType() === 'C-152') return p('No rear seats in the Cessna 152.');
                return p(tec ? 'Rear passengers. On the school form the flight bags ride on the rear seats, so they are added here.' : 'Rear passengers.') +
                    (tec ? math([`bags ${n(inputNum('myBag'))} + ${n(inputNum('instructorBag'))} + passengers ${n(inputNum('rearSeats'))} = ${n(cellNum(3, 2))} lb`]) : '') +
                    stationMath(3, 'Weight × arm = moment') + (tec ? src(`${T.form}: 1st and 2nd passenger 0.226 m (0.741 ft)`) : '');
            case 4:
                return p(tec ? 'The baggage compartment behind the rear seats. It has the longest arm, so it moves the CG aft the most.' : 'Baggage area 1.') +
                    stationMath(4, 'Weight × arm = moment') +
                    weightLimit(4, s.baggage1Max, 'baggage limit') + (tec ? src(`${T.form}: baggage 1.215 m (3.986 ft); limit 80 kg (176 lb), AFM Section 2`) : '');
            case 5:
                if (s.baggage2Arm == null) return p(tec ? 'The P2006T has one baggage compartment. Anything entered as Baggage 2 is added to Baggage 1.' : 'This aircraft has one baggage area.');
                return p('Baggage area 2.') + stationMath(5, 'Weight × arm = moment') + weightLimit(5, s.baggage2Max, 'area 2 limit');
            case 6: {
                const rows = acType() === 'C-152' ? [1, 2, 4] : [1, 2, 3, 4, 5];
                return p('Everything except fuel. Add the weights, add the moments.') +
                    math([`Weight: ${joined(sumOf(rows, 2), 1)} = ${n(cellNum(6, 2))} lb`, `Moment: ${joined(sumOf(rows, 4), 1)} = ${n(cellNum(6, 4))}`]) +
                    weightLimit(6, s.maxZeroFuelWeight, 'max zero fuel weight') + cgBlock(6, 'Zero fuel') +
                    (tec ? p('Why it has its own limit: fuel is in the wings, so weight above this must be fuel, not cabin load.') + src(`${T.form}: WZF max; ${T.steps}`) : '');
            }
            case 7: {
                const gal = inputNum('fuel'), k = s.fuelWeightMultiplier || 6;
                if (tec) return p('Fuel is entered as gallons <b>per side</b>. There are two wing tanks.') +
                    math([`${n(gal, 2)} gal per side × 2 tanks × ${k} lb/gal = ${n(cellNum(7, 2))} lb`,
                          `${n(cellNum(7, 2))} lb × ${cellText(7, 3)} ft = ${n(cellNum(7, 4))} ${momUnit()}`,
                          `(${n(gal * 3.78541, 1)} L per side, ${n(gal * 2 * 3.78541, 1)} L total)`]) +
                    fuelTable() + src(`${T.fuel}; ${T.fuelWt}; arm 0.755 m (2.477 ft), p. 6-8`) +
                    p('The fuel arm (2.477 ft, 56% MAC) is behind every legal CG. Adding fuel moves the CG aft; burning it moves the CG forward.');
                return p('Usable fuel on board.') + math([`${n(gal, 1)} gal × ${k} lb/gal = ${n(cellNum(7, 2))} lb`]) + stationMath(7, 'Weight × arm = moment') +
                    (s.fuelUsable ? p(`Usable fuel for this model: ${s.fuelUsable} gal.`) : '');
            }
            case 8:
                return p('Zero fuel plus fuel: the airplane as it sits on the ramp before start.') +
                    math([`Weight: ${n(cellNum(6, 2))} + ${n(cellNum(7, 2))} = ${n(cellNum(8, 2))} lb`, `Moment: ${n(cellNum(6, 4))} + ${n(cellNum(7, 4))} = ${n(cellNum(8, 4))}`]) +
                    weightLimit(8, s.maxRampWeight, 'max ramp weight') + cgBlock(8, 'Ramp');
            case 9:
                return p('Fuel burned for start, taxi and run-up. It comes off before take-off.') +
                    math([`${n(Math.abs(cellNum(9, 2)))} lb = ${n(Math.abs(cellNum(9, 2)) / (s.fuelWeightMultiplier || 6), 1)} gal`, `${n(cellNum(9, 2))} lb × ${cellText(9, 3)} ${au} = ${n(cellNum(9, 4))} ${momUnit()}`]) +
                    src(tec ? 'the school form (a fixed 12 lb, 2 gallons). The AFM example does not subtract taxi fuel' : 'the POH sample loading problem / school form');
            case 10:
                return p('Ramp minus ground fuel. This is the weight and CG that must be legal at brake release, and the weight the take-off tables use.') +
                    math([`Weight: ${n(cellNum(8, 2))} − ${n(Math.abs(cellNum(9, 2)))} = ${n(cellNum(10, 2))} lb`, `Moment: ${n(cellNum(8, 4))} − ${n(Math.abs(cellNum(9, 4)))} = ${n(cellNum(10, 4))}`]) +
                    weightLimit(10, s.maxTakeoffWeight || s.maxWeight, 'max take-off weight') + cgBlock(10, 'Take-off');
            case 11: {
                const hrs = Math.abs(cellNum(11, 2)) / ((s.fuelBurnRate || 0) * (s.fuelWeightMultiplier || 6) * 1.25);
                return p('Fuel burned in flight: time × burn rate × fuel weight, plus 25% so the landing figure is on the safe side.') +
                    math([`${n(hrs, 2)} hr × ${s.fuelBurnRate} gal/hr × ${s.fuelWeightMultiplier || 6} lb/gal × 1.25 = ${n(Math.abs(cellNum(11, 2)), 0)} lb`,
                          `${n(cellNum(11, 2), 0)} lb × ${cellText(11, 3)} ${au} = ${n(cellNum(11, 4))} ${momUnit()}`]) +
                    src(tec ? `planning figure on the school form (${s.fuelBurnRate} gal/hr for both engines). For a real flight use the AFM cruise tables` : 'planning figure; use the POH cruise tables for a real flight');
            }
            case 12:
                return p('Take-off minus the fuel burned. Burning fuel moves the CG, so landing gets its own check.') +
                    math([`Weight: ${n(cellNum(10, 2))} − ${n(Math.abs(cellNum(11, 2)), 0)} = ${n(cellNum(12, 2), 0)} lb`, `Moment: ${n(cellNum(10, 4))} − ${n(Math.abs(cellNum(11, 4)))} = ${n(cellNum(12, 4))}`]) +
                    weightLimit(12, s.maxLandingWeight, 'max landing weight') + cgBlock(12, 'Landing');
        }
        return '';
    }

    /* ---- 4. interpolation: the table, the cells used, the steps ---- */
    function perfInputs(kind) {
        const oat = parseFloat((byId('temperature') || {}).value), pa = parseFloat((byId('pressureAltitude') || {}).value), s = specsOf() || {};
        const w = kind === 'ldg' ? (cellNum(12, 2) || s.maxLandingWeight) : (cellNum(10, 2) || s.maxTakeoffWeight);
        return { oat: isNaN(oat) ? 15 : oat, pa: isNaN(pa) ? 0 : pa, weight: w || 0 };
    }
    function interpHTML(kind) {
        if (typeof perfModel !== 'function' || typeof interpAxis !== 'function') return '';
        const type = acType(); let tables, temps, metrics, unit = 'ft';
        if (kind === 'oei') {
            if (!isTecnam() || typeof P2006T_PERF === 'undefined') return '';
            const o = P2006T_PERF[p2006tConfig()].oei;
            tables = Object.fromEntries(Object.entries(o).map(([w, t]) => [w, { pa: t.pa, gr: t.roc }]));
            temps = [-25, 0, 25, 50]; metrics = [['gr', 'One-engine rate of climb at Vyse']]; unit = 'fpm';
        } else {
            const model = perfModel(type);
            if (!model || model.custom) return '';
            tables = kind === 'to' ? model.to : model.ldg; temps = model.temps;
            metrics = [['gr', 'Ground roll'], ['ob', 'Distance over a 50 ft obstacle']];
        }
        const { oat, pa, weight } = perfInputs(kind);
        const ws = Object.keys(tables).map(Number).sort((x, y) => x - y);
        let wLo = ws[0], wHi = ws[0], tw = 0, wNote = '';
        if (weight > ws[ws.length - 1]) { wLo = wHi = ws[ws.length - 1]; wNote = `Weight is above the heaviest table, so the ${n0(wHi)} lb table is used as is.`; }
        else if (weight > ws[0]) { let i = 0; while (weight > ws[i + 1]) i++; wLo = ws[i]; wHi = ws[i + 1]; tw = (weight - wLo) / (wHi - wLo); }
        else if (weight < ws[0]) wNote = `Weight is below the lightest table, so the ${n0(wLo)} lb table is used (longer distance, the safe side).`;
        const kg = lb => isTecnam() ? ` (${Math.round(lb / 2.20462 / 10) * 10} kg)` : '';
        let html = `<div class="wbx-cond">Today: <b>${n0(weight)} lb</b> · OAT <b>${oat}°C</b> · pressure altitude <b>${n0(pa)} ft</b></div>` +
            p('The book only has values for round altitudes, four temperatures and a few weights. For anything in between, read the value on each side and go the same fraction of the way between them. Highlighted cells are the ones used.');
        metrics.forEach(([key, label], mi) => {
            const res = {};
            let block = '';
            [wLo, wHi].filter((w, i) => i === 0 || w !== wLo).forEach(w => {
                const tbl = tables[w], a = interpAxis(tbl.pa, pa), b = interpAxis(temps, oat), v = tbl[key];
                const c00 = v[a.i][b.i], c01 = v[a.i][b.i + 1], c10 = v[a.i + 1][b.i], c11 = v[a.i + 1][b.i + 1];
                const hasNull = [c00, c01, c10, c11].some(x => x == null);
                const top = c00 + (c01 - c00) * b.t, bot = c10 + (c11 - c10) * b.t, val = top + (bot - top) * a.t;
                res[w] = val;
                const T0 = temps[b.i], T1 = temps[b.i + 1], A0 = tbl.pa[a.i], A1 = tbl.pa[a.i + 1];
                block += `<div class="wbx-tcap">${n0(w)} lb${kg(w)} table · ${esc(label)} (${unit})</div><div class="wbx-scroll"><table class="wbx-tbl wbx-perf"><tr><th>Press. alt</th>${temps.map((t, j) => `<th class="${j === b.i || j === b.i + 1 ? 'hl' : ''}">${t}°C</th>`).join('')}</tr>` +
                    tbl.pa.map((alt, i) => `<tr><th class="${i === a.i || i === a.i + 1 ? 'hl' : ''}">${alt === 0 ? 'S.L.' : n0(alt)}</th>${v[i].map((x, j) =>
                        `<td class="${(i === a.i || i === a.i + 1) && (j === b.i || j === b.i + 1) ? 'hl' : ''}">${x == null ? '---' : x}</td>`).join('')}</tr>`).join('') + '</table></div>';
                if (hasNull) { block += p('The book shows no value (---) here: the airplane cannot do it in these conditions.'); return; }
                const fT = `(${oat} − ${T0}) ÷ (${T1} − ${T0}) = ${b.t.toFixed(2)}`, fA = `(${n0(pa)} − ${n0(A0)}) ÷ (${n0(A1)} − ${n0(A0)}) = ${a.t.toFixed(2)}`;
                block += math([`1. Temperature: ${oat}°C is ${fT} of the way from ${T0} to ${T1}°C`,
                               `   ${A0 === 0 ? 'S.L.' : n0(A0) + ' ft'} row: ${c00} + (${c01} − ${c00}) × ${b.t.toFixed(2)} = ${n(top)}`,
                               `   ${n0(A1)} ft row: ${c10} + (${c11} − ${c10}) × ${b.t.toFixed(2)} = ${n(bot)}`,
                               `2. Altitude: ${n0(pa)} ft is ${fA} of the way from ${n0(A0)} to ${n0(A1)} ft`,
                               `   ${n(top)} + (${n(bot)} − ${n(top)}) × ${a.t.toFixed(2)} = ${n(val)} ${unit}`,
                               (a.out || b.out) ? `   Outside the table (${a.out ? 'altitude' : ''}${a.out && b.out ? ' and ' : ''}${b.out ? 'temperature' : ''}): the edge value is used and the result is flagged.` : '']);
            });
            let base = res[wLo];
            if (wHi !== wLo && !isNaN(res[wLo]) && !isNaN(res[wHi])) {
                base = res[wLo] + (res[wHi] - res[wLo]) * tw;
                block += math([`3. Weight: ${n0(weight)} lb is (${n0(weight)} − ${n0(wLo)}) ÷ (${n0(wHi)} − ${n0(wLo)}) = ${tw.toFixed(2)} of the way from ${n0(wLo)} to ${n0(wHi)} lb`,
                               `   ${n(res[wLo])} + (${n(res[wHi])} − ${n(res[wLo])}) × ${tw.toFixed(2)} = ${n(base)} ${unit}`]);
            } else if (wNote) block += p(wNote);
            block += `<div class="wbx-verdict ok">${esc(label)} from the tables: ${n0(base)} ${unit}</div>`;
            html += mi === 0 ? `<div class="wbx-sec">${block}</div>` : `<details class="wbx-sec"><summary>${esc(label)}: same steps</summary>${block}</details>`;
        });
        if (kind !== 'oei' && typeof calculationDetails !== 'undefined') {
            const d = calculationDetails[kind === 'to' ? 'takeoff' : 'landing'] || {};
            const grF = (document.querySelector(`[data-field="${kind === 'to' ? 'takeoffGR' : 'landingGR'}"]`) || {}).textContent || '';
            const obF = (document.querySelector(`[data-field="${kind === 'to' ? 'takeoffDist50' : 'landingDist50'}"]`) || {}).textContent || '';
            html += `<div class="wbx-sec"><div class="wbx-tcap">Then the notes printed on the page</div>` +
                math([`Wind: ${d.headwind >= 0 ? d.headwind + ' kt headwind' : -d.headwind + ' kt tailwind'}`, `Corrections applied: ${d.correction || 'none'}`, `Result: ground roll ${grF} · over 50 ft ${obF}`]) +
                (isTecnam() ? p('The P2006T tables are for a grass runway. On pavement the AFM takes 6% (take-off) or 2% (landing) off the ground roll. Runway slope (+5% ground roll per +1% upslope, take-off) is not applied by the calculator.') : '') + '</div>';
        } else if (kind === 'oei') {
            html += `<div class="wbx-sec">${p('<b>Single-engine service ceiling</b> is the altitude where this climb rate falls to 50 fpm. The calculator steps up the same table, cooling the air 2°C per 1,000 ft from today\'s temperature, until it reaches 50 fpm.')}` +
                math([`Service ceiling today: ${(document.querySelector('[data-field="seServiceCeiling"]') || {}).textContent || '—'}`]) +
                p('A negative number in the table means the airplane descends on one engine in those conditions.') + '</div>';
        }
        return html;
    }
    function perfSource(kind) {
        if (isTecnam() && typeof p2006tConfig === 'function' && p2006tConfig() === '1230')
            return { to: 'Supplement G19, Section 5, pp. S5-7 to S5-9 (take-off, 1230 / 1080 / 930 kg)', ldg: 'Supplement G19, Section 5, pp. S5-19 to S5-21 (landing)', oei: 'Supplement G19, Section 5, p. S5-14 (one-engine rate of climb at Vyse)' }[kind];
        try { const set = POH_PAGES[pohKey()]; return set && set[kind] ? set[kind].map(x => x[1]).join('; ') : ''; } catch (e) { return ''; }
    }
    function cgSummaryHTML() {
        return [[6, 'Zero fuel'], [10, 'Take-off'], [12, 'Landing']].map(([r, name]) => `<div class="wbx-sec"><div class="wbx-tcap">${name}</div>${cgBlock(r, name)}</div>`).join('');
    }

    /* ---- put the working into the existing POH viewer ---- */
    let viewerKind = null;
    function enhanceViewer(kind) {
        const v = byId('pohViewer'); if (!v || !v.classList.contains('open')) return;
        const work = v.querySelector('.poh-work'); if (!work) return;
        const body = kind === 'cg' ? cgSummaryHTML() : interpHTML(kind);
        if (!body) return;
        const s = kind === 'cg' ? '' : perfSource(kind);
        work.classList.add('wbx');
        work.innerHTML = body + (s ? src(s) : '') + '<p class="wbx-dim">The manual pages are below, to check the highlighted numbers against.</p>';
        viewerKind = kind;
    }
    if (typeof window.openPoh === 'function') {
        const orig = window.openPoh;
        window.openPoh = function (kind) { orig(kind); try { enhanceViewer(kind); } catch (e) { console.warn('[wb-explain] viewer', e); } };
    } else LOG('openPoh not found: interpolation view disabled');

    /* ---- pop-over on table rows (hover on desktop, tap anywhere) ---- */
    let pop = null, popRow = 0, pinned = false, hideTimer = null, anchorEl = null;
    function ensurePop() {
        if (pop) return pop;
        pop = document.createElement('div'); pop.id = 'wbxPop'; pop.setAttribute('role', 'dialog');
        pop.innerHTML = '<div class="wbx-head"><span class="wbx-title"></span><button type="button" class="wbx-x" aria-label="Close">Close</button></div><div class="wbx-body wbx"></div>';
        pop.addEventListener('mouseenter', () => clearTimeout(hideTimer));
        pop.addEventListener('mouseleave', () => { if (!pinned) scheduleHide(); });
        pop.querySelector('.wbx-x').addEventListener('click', hidePop);
        document.body.appendChild(pop);
        return pop;
    }
    function place() {
        if (!pop || !anchorEl) return;
        if (window.matchMedia('(max-width: 768px)').matches) { pop.style.left = pop.style.top = ''; return; }   // phone: bottom sheet (CSS)
        const r = anchorEl.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight, gap = 10;
        let left = r.left - pw - gap;
        if (left < 8) left = r.right + gap;
        if (left + pw > window.innerWidth - 8) left = Math.max(8, Math.min(r.left, window.innerWidth - pw - 8));
        let top = Math.min(Math.max(8, r.top - 12), window.innerHeight - ph - 8);
        if (left >= r.left - 1 && left < r.right) top = Math.min(r.bottom + gap, window.innerHeight - ph - 8);   // no room beside: go below
        pop.style.left = Math.round(left) + 'px'; pop.style.top = Math.round(Math.max(8, top)) + 'px';
    }
    function showPop(row, anchor, pin) {
        clearTimeout(hideTimer);
        ensurePop(); popRow = row; anchorEl = anchor; pinned = !!pin;
        pop.querySelector('.wbx-title').textContent = ROW_NAMES[row];
        pop.querySelector('.wbx-body').innerHTML = rowExplain(row);
        pop.classList.add('open'); pop.classList.toggle('pinned', pinned);
        document.querySelectorAll('.data-table tbody tr.wbx-on').forEach(t => t.classList.remove('wbx-on'));
        const tr = document.querySelector(`.data-table tbody tr:nth-child(${row})`); if (tr) tr.classList.add('wbx-on');
        place();
    }
    function hidePop() {
        if (!pop) return;
        pop.classList.remove('open', 'pinned'); pinned = false; popRow = 0;
        document.querySelectorAll('.data-table tbody tr.wbx-on').forEach(t => t.classList.remove('wbx-on'));
    }
    function scheduleHide() { clearTimeout(hideTimer); hideTimer = setTimeout(hidePop, 220); }
    const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    function wireRows() {
        const rows = document.querySelectorAll('.data-table tbody tr');
        rows.forEach((tr, i) => {
            const row = i + 1;
            tr.classList.add('wbx-row');
            if (canHover) {
                tr.addEventListener('mouseenter', () => { if (!pinned) showPop(row, tr, false); });
                tr.addEventListener('mouseleave', () => { if (!pinned) scheduleHide(); });
            }
            tr.addEventListener('click', () => { if (pinned && popRow === row) hidePop(); else showPop(row, tr, true); });
        });
        // the fuel input on the form gets the same fuel pop-up
        const fuelGroup = byId('fuel') && (byId('fuel').closest('.form-group') || byId('fuel').parentElement);
        if (fuelGroup && canHover) {
            fuelGroup.addEventListener('mouseenter', () => { if (!pinned && acType()) showPop(7, fuelGroup, false); });
            fuelGroup.addEventListener('mouseleave', () => { if (!pinned) scheduleHide(); });
        }
        LOG('rows wired:', rows.length, 'hover:', canHover);
    }
    document.addEventListener('keydown', e => { if (e.key === 'Escape') { hidePop(); closeSheet(); } });
    document.addEventListener('click', e => { if (pinned && pop && !pop.contains(e.target) && !e.target.closest('.data-table tbody tr')) hidePop(); });
    window.addEventListener('resize', place);
    window.addEventListener('scroll', () => { if (pop && pop.classList.contains('open') && !pinned) hidePop(); else place(); }, true);

    /* ---- "Show all work": every row in order, then the performance lookups ---- */
    let sheet = null;
    function sheetHTML() {
        const s = specsOf();
        if (!s) return p('Pick an aircraft type first.');
        let h = `<p class="wbx-dim">${esc(acType())}${isTecnam() ? ' · ' + esc(tecnamLimitsSource()) : ''}. Each step is the same row as the table, top to bottom.</p>`;
        for (let r = 1; r <= 12; r++) {
            if (r === 5 && s.baggage2Arm == null) continue;
            if (r === 3 && acType() === 'C-152') continue;
            h += `<section class="wbx-sec"><h4><span>${r}</span>${ROW_NAMES[r]}</h4>${rowExplain(r)}</section>`;
        }
        [['to', 'Take-off distance'], ['ldg', 'Landing distance'], ['oei', 'One-engine climb']].forEach(([k, name]) => {
            const b = interpHTML(k); if (!b) return;
            h += `<details class="wbx-sec wbx-perfsec"><summary>${name}: table and interpolation</summary>${b}${src(perfSource(k))}</details>`;
        });
        return h;
    }
    function openSheet() {
        if (!sheet) {
            sheet = document.createElement('div'); sheet.id = 'wbxSheet';
            sheet.innerHTML = '<div class="wbx-inner"><div class="wbx-top"><h3>Weight and balance: the work</h3><button type="button" class="btn">Close</button></div><div class="wbx-body wbx"></div></div>';
            sheet.addEventListener('click', e => { if (e.target === sheet || e.target.closest('.wbx-top button')) closeSheet(); });
            document.body.appendChild(sheet);
        }
        hidePop();
        sheet.querySelector('.wbx-body').innerHTML = sheetHTML();
        sheet.classList.add('open'); sheet.scrollTop = 0;
    }
    function closeSheet() { if (sheet) sheet.classList.remove('open'); }
    function addHint() {
        const title = document.querySelector('.right-panel .calculator-title');
        if (!title || byId('wbxHint')) return;
        const d = document.createElement('div'); d.id = 'wbxHint';
        d.innerHTML = `<span>${canHover ? 'Hover over or click' : 'Tap'} any row to see where the number comes from.</span><button type="button" class="wbx-btn">Show all work</button>`;
        d.querySelector('button').addEventListener('click', openSheet);
        title.insertAdjacentElement('afterend', d);
    }

    /* keep whatever is open in step with the inputs (the calculator settles ~10 ms after an input) */
    let refreshTimer = null;
    function refreshOpen() {
        clearTimeout(refreshTimer);
        refreshTimer = setTimeout(() => {
            if (pop && pop.classList.contains('open') && popRow) { pop.querySelector('.wbx-body').innerHTML = rowExplain(popRow); place(); }
            if (sheet && sheet.classList.contains('open')) { const y = sheet.scrollTop; sheet.querySelector('.wbx-body').innerHTML = sheetHTML(); sheet.scrollTop = y; }
            const v = byId('pohViewer'); if (v && v.classList.contains('open') && viewerKind) enhanceViewer(viewerKind);
        }, 120);
    }
    document.addEventListener('input', refreshOpen); document.addEventListener('change', refreshOpen);
    document.addEventListener('change', () => setTimeout(addPageButtons, 60));
    document.addEventListener('input', () => setTimeout(addPageButtons, 60));

    function init() { wireRows(); addHint(); addPageButtons(); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
    window.__wbExplain = { rowExplain, interpHTML, openSheet, showPop, hidePop, pagesOfRow, openAfmPages };   // debug hook
})();
