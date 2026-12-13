/*
 * Workoholic · Schreiben · Monobild-Messblatt
 * ------------------------------------------------------------------
 * Messfeld für das Monobildverfahren. Jedes Viereck wird rundum von Ecke zu Ecke und über beide Diagonalen gemessen.
 * An jede freie Kante lässt sich ein weiteres Viereck anfügen – es teilt sich die Kante (zwei Ecken) mit dem
 * vorhandenen, in einer einspringenden Ecke des Felds auch eine dritte Ecke. Fixpunkte aus der Örtlichkeit
 * (Laternenmast, Hausecke …) werden ungefähr angetippt und zu Ecken gemessen; ab dem zweiten Maß liegen sie fest.
 *
 * Rechnung: Ecken nacheinander aus je zwei Maßen zu schon bestimmten Ecken (Bogenschnitt; von den zwei möglichen
 * Punkten gilt der, der zur Skizze passt), danach Ausgleichung über alle Maße. Kontrolle je Viereck: Aus vier Seiten
 * und einer Diagonale folgt die zweite – sie muss zum gemessenen Wert passen.
 *
 * Ausgabe: A4-PDF (Vektor) in einem runden Maßstab (1:100, 1:200 …), so groß, wie es aufs Blatt passt; Koordinaten auf
 * 0,001 mm, mit Maßstabsleiste zum Nachmessen. Keine Netzwerkzugriffe, kein Fremdcode.
 *
 * Daten: { p: [{ id, l, a, b, u, v }]      Ecken – l Buchstabe; a, b, u, v: ungefähre Lage relativ zu zwei Ecken
 *          q: [{ id, c: [vier Ecken im Umlauf] }]
 *          m: { 'p1-p2': '5,43' }            Maße in Metern, wie eingetippt
 *          f: [{ id, l, t, a, b, u, v, m: { p1: '3,20' } }]   Fixpunkte (t = was es ist)
 *          kopf: { ort, az, zeit, von }, rot: 0 | 90 | 180 | 270, sp: gespiegelt, mst: Maßstabszahl (0 = selbst), init }
 */
(function (root) {
  'use strict';
  const str = v => (v == null ? '' : String(v)).trim();
  const arr = v => (Array.isArray(v) ? v : []);
  const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const r6 = v => Math.round(v * 1e6) / 1e6;

  /* ---------- Zahlen ---------- */
  /** „5,43“ · „5.43“ · „5,43 m“ → 5.43 (Meter); alles andere → null */
  function zahl(s) {
    const t = String(s == null ? '' : s).trim().replace(/\s*m$/i, '').replace(/\s+/g, '').replace(',', '.');
    if (!/^(\d+(\.\d*)?|\.\d+)$/.test(t)) return null;
    const v = parseFloat(t);
    return v > 0 && v < 1000 ? v : null;
  }
  const fm = v => (Math.round(v * 100) / 100).toFixed(2).replace('.', ',');
  const cm = v => Math.round(Math.abs(v) * 100);

  /* ---------- Vektoren: Meter, y nach unten – wie auf dem Bildschirm und auf dem Blatt ---------- */
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const mul = (a, k) => [a[0] * k, a[1] * k];
  const len = a => Math.hypot(a[0], a[1]);
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
  const perp = a => [-a[1], a[0]];
  const unit = a => { const l = len(a); return l > 1e-12 ? [a[0] / l, a[1] / l] : [1, 0]; };
  const mitte = P => { const n = P.length || 1; return [P.reduce((s, p) => s + p[0], 0) / n, P.reduce((s, p) => s + p[1], 0) / n]; };
  const winkel = (u, v) => Math.acos(clamp(dot(u, v) / ((len(u) * len(v)) || 1), -1, 1)) * 180 / Math.PI;

  /* Qualitätssicherung: Jedes Maß wird von Hand eingetragen – gerechnet wird nur zur Kontrolle. Weichen die Maße
     rechnerisch um mehr als 15 cm voneinander ab, kommt eine Meldung (wegdrücken oder korrigieren). */
  const TOL = 0.15;
  const TOL_KREIS = TOL;            // so weit dürfen sich zwei Bögen verfehlen, ehe eine Ecke als „passt nicht“ gilt
  const TOL_OK = TOL, TOL_WARN = TOL;
  const VORGABE = 5;                // ungefähre Seitenlänge, solange noch nichts gemessen ist

  /* ---------- Ecken, Vierecke, Fixpunkte ---------- */
  const punkte = data => arr(data && data.p).filter(p => p && /^p\d+$/.test(p.id || '') && str(p.l));
  function vierecke(data) {
    const ids = new Set(punkte(data).map(p => p.id));
    return arr(data && data.q).filter(q => q && /^q\d+$/.test(q.id || '') && Array.isArray(q.c) && q.c.length === 4 && q.c.every(c => ids.has(c)) && new Set(q.c).size === 4);
  }
  const fixpunkte = data => arr(data && data.f).filter(f => f && /^f\d+$/.test(f.id || ''));
  const paar = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  const seiten = c => [[c[0], c[1]], [c[1], c[2]], [c[2], c[3]], [c[3], c[0]]];
  const diagonalen = c => [[c[0], c[2]], [c[1], c[3]]];
  const buchstabe = i => { let s = '', n = i + 1; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };
  /** Der erste freie Buchstabe – nach „Rückgängig“ und neuem Anfügen heißen die Ecken wieder so wie die Kreidezeichen. */
  function freierBuchstabe(data) { const used = new Set(punkte(data).map(p => p.l)); for (let i = 0; i < 5000; i++) { const l = buchstabe(i); if (!used.has(l)) return l; } return '?'; }
  function neueId(list, pre) { let n = 0; for (const x of arr(list)) { const m = /^[a-z](\d+)$/.exec((x && x.id) || ''); if (m && x.id[0] === pre) n = Math.max(n, +m[1]); } return pre + (n + 1); }
  /** Ein neues Feld: Viereck A B C D, im Uhrzeigersinn (A oben links). */
  const neu = () => ({
    init: 1,
    p: [{ id: 'p1', l: 'A' }, { id: 'p2', l: 'B' }, { id: 'p3', l: 'C', a: 'p1', b: 'p2', u: 1, v: 1 }, { id: 'p4', l: 'D', a: 'p1', b: 'p2', u: 0, v: 1 }],
    q: [{ id: 'q1', c: ['p1', 'p2', 'p3', 'p4'] }], m: {}, f: []
  });
  /** Maße eines Vierecks: vier Seiten im Umlauf, dann die beiden Diagonalen – gezeigt ab dem Buchstaben, der zuerst kommt. */
  function umlauf(q, lab) {
    const vor = (x, y) => (x.length !== y.length ? x.length < y.length : x < y);
    let i = 0; q.c.forEach((c, k) => { if (vor(lab(c), lab(q.c[i]))) i = k; });
    const c = [0, 1, 2, 3].map(k => q.c[(i + k) % 4]);
    return { c, kanten: [...seiten(c).map(([a, b]) => ({ a, b, k: paar(a, b), diag: false })), ...diagonalen(c).map(([a, b]) => ({ a, b, k: paar(a, b), diag: true }))] };
  }

  /* ---------- Bogenschnitt ---------- */
  /** Schnitt zweier Kreise: { s: [X1, X2] } – oder { fehl: Lücke in m }, wenn sie sich um mehr als tol verfehlen. */
  function kreise(c1, r1, c2, r2, tol) {
    const dv = sub(c2, c1), D = len(dv);
    if (D < 1e-9) return { fehl: Math.abs(r1 - r2) };
    const a = (r1 * r1 - r2 * r2 + D * D) / (2 * D);
    let h2 = r1 * r1 - a * a, gap = 0;
    if (h2 < 0) { gap = D > r1 + r2 ? D - r1 - r2 : Math.abs(r1 - r2) - D; if (gap > tol) return { fehl: gap }; h2 = 0; }
    const e = mul(dv, 1 / D), m = add(c1, mul(e, a)), n = perp(e), h = Math.sqrt(h2);
    return { s: [add(m, mul(n, h)), add(m, mul(n, -h))], gap };
  }
  /** Gleichungssystem lösen (Gauß mit Spaltenpivot); null, wenn es nicht eindeutig ist. */
  function gauss(N, g) {
    const n = g.length, A = N.map((r, i) => [...r, g[i]]);
    for (let i = 0; i < n; i++) {
      let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
      if (Math.abs(A[p][i]) < 1e-12) return null;
      if (p !== i) { const t = A[i]; A[i] = A[p]; A[p] = t; }
      for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; if (!f) continue; for (let c = i; c <= n; c++) A[r][c] -= f * A[i][c]; }
    }
    const x = new Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) { let s = A[i][n]; for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c]; x[i] = s / A[i][i]; }
    return x;
  }
  /**
   * Ausgleichung (Gauß-Newton) über alle Maße zwischen bestimmten Ecken. Lagerung: s0 fest, s1 auf der Achse s0 → s1.
   * Ändert pos (alle Punkte werden mitgedreht), gibt Verbesserungen je Maß zurück.
   */
  function ausgleich(pos, F, obs, s0, s1) {
    const o = pos[s0], e = unit(sub(pos[s1], o));
    for (const id of Object.keys(pos)) { const d = sub(pos[id], o); pos[id] = [d[0] * e[0] + d[1] * e[1], -d[0] * e[1] + d[1] * e[0]]; }
    const idx = {}; let n = 0;
    for (const id of F) idx[id] = id === s0 ? [-1, -1] : id === s1 ? [n++, -1] : [n++, n++];
    const res = {};
    if (n > 0 && obs.length) {
      for (let it = 0; it < 25; it++) {
        const N = Array.from({ length: n }, () => new Array(n).fill(0)), g = new Array(n).fill(0);
        for (const ob of obs) {
          const A = pos[ob.a], B = pos[ob.b], d = sub(A, B), f = len(d); if (f < 1e-9) continue;
          const r = ob.v - f, J = [[idx[ob.a][0], d[0] / f], [idx[ob.a][1], d[1] / f], [idx[ob.b][0], -d[0] / f], [idx[ob.b][1], -d[1] / f]].filter(x => x[0] >= 0);
          for (const [i, ji] of J) { g[i] += ji * r; for (const [j, jj] of J) N[i][j] += ji * jj; }
        }
        for (let i = 0; i < n; i++) N[i][i] += 1e-10 * (1 + N[i][i]);
        const dx = gauss(N, g); if (!dx) break;
        let mx = 0;
        for (const id of F) { const [ix, iy] = idx[id]; if (ix >= 0) { pos[id][0] += dx[ix]; mx = Math.max(mx, Math.abs(dx[ix])); } if (iy >= 0) { pos[id][1] += dx[iy]; mx = Math.max(mx, Math.abs(dx[iy])); } }
        if (mx < 1e-9) break;
      }
    }
    let ss = 0;
    for (const ob of obs) { const v = ob.v - dist(pos[ob.a], pos[ob.b]); res[ob.k] = v; ss += v * v; }
    const r = obs.length - n;
    return { res, redundanz: r, sigma: r > 0 ? Math.sqrt(ss / r) : null };
  }
  /** Kontrolle eines Vierecks: aus vier Seiten und der ersten Diagonale die zweite – Abweichung zum gemessenen Wert. */
  function kontrolle(c, dd, pos) {
    const v = [dd(c[0], c[1]), dd(c[1], c[2]), dd(c[2], c[3]), dd(c[3], c[0]), dd(c[0], c[2]), dd(c[1], c[3])];
    if (v.some(x => x == null)) return null;
    const [d01, d12, d23, d30, d02, d13] = v, G = c.map(id => pos[id] || [0, 0]);
    const s2 = Math.sign(cross(sub(G[1], G[0]), sub(G[2], G[0]))) || 1, s3 = Math.sign(cross(sub(G[2], G[0]), sub(G[3], G[0]))) || 1;
    const A = [0, 0], B = [d01, 0];
    const k2 = kreise(A, d02, B, d12, 0.5); if (!k2.s) return { w: null };
    const C = k2.s.find(X => Math.sign(cross(sub(B, A), sub(X, A))) === s2) || k2.s[0];
    const k3 = kreise(A, d30, C, d23, 0.5); if (!k3.s) return { w: null };
    const D = k3.s.find(X => Math.sign(cross(sub(C, A), sub(X, A))) === s3) || k3.s[0];
    return { w: dist(D, B) - d13 };
  }
  /** Ungefähre Lage aus dem Anker (zwei Ecken a, b und u, v): a + u·(b − a) + v·⊥(b − a). */
  function anker(o, pos) {
    const A = o && pos[o.a], B = o && pos[o.b];
    if (!A || !B || !Number.isFinite(+o.u) || !Number.isFinite(+o.v)) return null;
    const e = sub(B, A); return add(A, add(mul(e, +o.u), mul(perp(e), +o.v)));
  }
  /** Anker setzen: X relativ zu den zwei nächsten Ecken aus kand. */
  function verankere(o, X, pos, kand) {
    const ks = kand.filter(id => pos[id]).sort((a, b) => dist(pos[a], X) - dist(pos[b], X));
    const a = ks[0], b = ks.find(id => id !== a && dist(pos[id], pos[a]) > 0.05);
    if (!a || !b) { delete o.a; delete o.b; delete o.u; delete o.v; return; }
    const e = sub(pos[b], pos[a]), l2 = dot(e, e), d = sub(X, pos[a]);
    o.a = a; o.b = b; o.u = r6(dot(d, e) / l2); o.v = r6(dot(d, perp(e)) / l2);
  }

  /**
   * Alles ausrechnen: Lage der Ecken und Fixpunkte, welche Ecken durch Maße bestimmt sind, Kontrolle je Viereck,
   * Verbesserungen aus der Ausgleichung, Probleme. Rein – ändert data nicht.
   */
  function loese(data) {
    data = data || {};
    const P = punkte(data), Q = vierecke(data), byId = new Map(P.map(p => [p.id, p])), lab = id => (byId.get(id) || {}).l || '?';
    const D = new Map();
    for (const [k, s] of Object.entries(obj(data.m))) {
      const v = zahl(s); if (v == null) continue;
      const [a, b] = k.split('-'); if (!byId.has(a) || !byId.has(b) || a === b) continue;
      D.set(paar(a, b), v);
    }
    const dd = (a, b) => D.get(paar(a, b));
    const out = { pos: {}, fest: new Set(), D, vierecke: [], fix: [], res: {}, probleme: [], redundanz: 0, sigma: null, kmax: null, lab };
    if (!Q.length) return out;
    const pos = out.pos, fest = out.fest, g0 = Q[0].c[0], g1 = Q[0].c[1];
    const nb = new Map(P.map(p => [p.id, []]));
    for (const [k, v] of D) { const [a, b] = k.split('-'); nb.get(a).push([b, v]); nb.get(b).push([a, v]); }
    const nah = p => {
      if (p.id === g0) return pos[g0] || [0, 0];
      if (p.id === g1) { const A = pos[g0] || [0, 0], alt = pos[g1], l = alt ? dist(alt, A) : 0; return add(A, mul(l > 1e-6 ? unit(sub(alt, A)) : [1, 0], dd(g0, g1) || (l > 1e-6 ? l : VORGABE))); }
      return anker(p, pos) || add(pos[g0] || [0, 0], [VORGABE / 2, VORGABE / 2]);
    };
    for (const p of P) pos[p.id] = nah(p);
    // Anfang: die erste gemessene Kante, am liebsten A–B
    let s0 = null, s1 = null;
    if (dd(g0, g1) != null) { s0 = g0; s1 = g1; } else {
      for (const q of Q) { for (const [a, b] of seiten(q.c)) if (dd(a, b) != null) { s0 = a; s1 = b; break; } if (s0) break; }
      if (!s0) for (const k of D.keys()) { [s0, s1] = k.split('-'); break; }
    }
    const fehlt = new Map();
    if (s0) { fest.add(s0); fest.add(s1); pos[s1] = add(pos[s0], mul(unit(sub(pos[s1], pos[s0])), dd(s0, s1))); }
    for (let runde = 0; runde < P.length + 2; runde++) {
      let neuFest = false;
      for (const p of P) {
        if (fest.has(p.id)) continue;
        const kn = nb.get(p.id).filter(([o]) => fest.has(o));
        if (kn.length < 2) continue;
        const X0 = pos[p.id]; let best = null, schlecht = null;
        for (let i = 0; i < kn.length; i++) for (let j = i + 1; j < kn.length; j++) {
          const [K, dk] = kn[i], [M, dm] = kn[j], r = kreise(pos[K], dk, pos[M], dm, TOL_KREIS);
          if (!r.s) { if (!schlecht || r.fehl > schlecht.fehl) schlecht = { K, M, fehl: r.fehl }; continue; }
          const X = dist(r.s[0], X0) <= dist(r.s[1], X0) ? r.s[0] : r.s[1];
          const g = Math.abs(cross(unit(sub(pos[K], X)), unit(sub(pos[M], X))));
          if (!best || g > best.g) best = { X, g };
        }
        if (best) { pos[p.id] = best.X; fest.add(p.id); neuFest = true; fehlt.delete(p.id); } else if (schlecht) fehlt.set(p.id, schlecht);
      }
      for (const p of P) {
        if (fest.has(p.id)) continue;
        let X = nah(p); const kn = nb.get(p.id).filter(([o]) => fest.has(o));
        if (kn.length) { const [K, dk] = kn[0]; X = add(pos[K], mul(unit(sub(X, pos[K])), dk)); }
        pos[p.id] = X;
      }
      if (!neuFest) break;
    }
    for (const [id, s] of fehlt) out.probleme.push({ p: id, K: s.K, M: s.M, t: `Ecke ${lab(id)}: Die Maße zu ${lab(s.K)} und ${lab(s.M)} passen nicht zusammen (die Bögen verfehlen sich um ${fm(s.fehl)} m).` });
    // Ausgleichung über alle Maße zwischen bestimmten Ecken, dann A an den Ursprung, A → B nach rechts
    const F = P.filter(p => fest.has(p.id)).map(p => p.id);
    const obs = [...D].map(([k, v]) => { const [a, b] = k.split('-'); return { k, a, b, v }; }).filter(o => fest.has(o.a) && fest.has(o.b));
    if (s0 && F.length >= 2) {
      const a = ausgleich(pos, F, obs, s0, s1);
      out.res = a.res; out.redundanz = a.redundanz; out.sigma = a.sigma;
      if (a.redundanz > 0) for (const [k, v] of Object.entries(a.res)) if (!out.kmax || Math.abs(v) > Math.abs(out.kmax.v)) out.kmax = { k, v };
    }
    if (fest.has(g0) && fest.has(g1) && pos[g0] && pos[g1]) {
      const o = pos[g0], e = unit(sub(pos[g1], o));
      for (const id of Object.keys(pos)) { const d = sub(pos[id], o); pos[id] = [d[0] * e[0] + d[1] * e[1], -d[0] * e[1] + d[1] * e[0]]; }
    }
    // Vierecke: Maße und Kontrolle
    Q.forEach((q, i) => {
      const u = umlauf(q, lab), kanten = u.kanten.map(k => ({ ...k, v: dd(k.a, k.b) })), n = kanten.filter(k => k.v != null).length;
      const kt = n === 6 ? kontrolle(q.c, dd, pos) : null, w = kt ? kt.w : null;
      const st = n === 0 ? 'leer' : n < 6 ? 'teil' : w == null ? 'fehler' : Math.abs(w) <= TOL ? 'ok' : 'fehler';
      out.vierecke.push({ id: q.id, nr: i + 1, c: u.c, kanten, n, w, st, fest: q.c.every(c => fest.has(c)) });
    });
    // Fixpunkte: ungefähr angetippt, ab zwei Maßen zu bestimmten Ecken fest
    const ecken = P.map(p => p.id), mid = mitte(ecken.map(id => pos[id]));
    for (const f of fixpunkte(data)) {
      const X0 = anker(f, pos) || add(mid, [VORGABE, 0]);
      const mm = Object.entries(obj(f.m)).map(([pid, s]) => [pid, zahl(s)]).filter(([pid]) => byId.has(pid));
      const kn = mm.filter(([pid, v]) => v != null && fest.has(pid));
      const o = { id: f.id, l: str(f.l) || '?', t: str(f.t), pos: X0, st: 'offen', n: mm.filter(x => x[1] != null).length, nf: kn.length, g: null, res: {}, w: null, msg: '', ecken: mm.map(x => x[0]), offen: mm.filter(([pid, v]) => v != null && !fest.has(pid)).map(x => lab(x[0])) };
      if (kn.length === 1) { const [K, dk] = kn[0]; o.pos = add(pos[K], mul(unit(sub(X0, pos[K])), dk)); o.st = 'halb'; }
      else if (kn.length >= 2) {
        let best = null, schlecht = null;
        for (let i = 0; i < kn.length; i++) for (let j = i + 1; j < kn.length; j++) {
          const [K, dk] = kn[i], [M, dm] = kn[j], r = kreise(pos[K], dk, pos[M], dm, TOL_KREIS);
          if (!r.s) { if (!schlecht || r.fehl > schlecht.fehl) schlecht = { K, M, fehl: r.fehl }; continue; }
          const X = dist(r.s[0], X0) <= dist(r.s[1], X0) ? r.s[0] : r.s[1];
          const g = Math.abs(cross(unit(sub(pos[K], X)), unit(sub(pos[M], X))));
          if (!best || g > best.g) best = { X, g };
        }
        if (best) {
          let X = best.X;
          if (kn.length >= 3) for (let it = 0; it < 20; it++) {
            let a11 = 0, a12 = 0, a22 = 0, b1 = 0, b2 = 0;
            for (const [K, dk] of kn) { const d = sub(X, pos[K]), l = len(d); if (l < 1e-9) continue; const j = [d[0] / l, d[1] / l], r = dk - l; a11 += j[0] * j[0]; a12 += j[0] * j[1]; a22 += j[1] * j[1]; b1 += j[0] * r; b2 += j[1] * r; }
            const det = a11 * a22 - a12 * a12; if (Math.abs(det) < 1e-12) break;
            const dx = (a22 * b1 - a12 * b2) / det, dy = (a11 * b2 - a12 * b1) / det; X = [X[0] + dx, X[1] + dy];
            if (Math.abs(dx) + Math.abs(dy) < 1e-10) break;
          }
          o.pos = X; o.st = 'fest'; o.g = best.g;
          for (const [K, dk] of kn) o.res[K] = dk - dist(X, pos[K]);
          if (kn.length >= 3) o.w = Math.max(...Object.values(o.res).map(Math.abs));
        } else if (schlecht) { o.st = 'fehler'; o.msg = `Die Maße zu ${lab(schlecht.K)} und ${lab(schlecht.M)} passen nicht zusammen (die Bögen verfehlen sich um ${fm(schlecht.fehl)} m).`; }
      }
      out.fix.push(o);
    }
    return out;
  }

  /* ---------- Feld ändern ---------- */
  /** Freie Kanten (gehören zu genau einem Viereck) mit Richtung nach außen. */
  function rand(data, L) {
    const Q = vierecke(data), n = new Map();
    for (const q of Q) for (const [a, b] of seiten(q.c)) n.set(paar(a, b), (n.get(paar(a, b)) || 0) + 1);
    const out = [];
    for (const q of Q) {
      const z = mitte(q.c.map(id => L.pos[id]));
      for (const [a, b] of seiten(q.c)) if (n.get(paar(a, b)) === 1) {
        const A = L.pos[a], B = L.pos[b]; let nn = unit(perp(sub(B, A)));
        if (dot(nn, sub(z, A)) > 0) nn = mul(nn, -1);
        out.push({ a, b, q: q.id, n: nn, mid: mul(add(A, B), 0.5) });
      }
    }
    return out;
  }
  /**
   * Viereck an die freie Kante a–b anfügen. Neue Ecken liegen zunächst als Quadrat nach außen. Liegt gleich daneben
   * schon eine freie Kante im Winkel unter 150° (einspringende Ecke des Felds), wird deren Ecke mitbenutzt.
   */
  function anfuegen(data, a, b) {
    const L = loese(data), R = rand(data, L), k = R.find(x => paar(x.a, x.b) === paar(a, b));
    if (!k) return { fehler: 'An dieser Kante hängt schon ein Viereck.' };
    const P = k.a, Qp = k.b, pos = L.pos, s = dot(perp(sub(pos[Qp], pos[P])), k.n) >= 0 ? 1 : -1;
    const nachbar = (Z, Y) => {
      let best = null;
      for (const x of R) {
        if (paar(x.a, x.b) === paar(P, Qp)) continue;
        const X = x.a === Z ? x.b : x.b === Z ? x.a : null; if (!X || X === Y) continue;
        const v = sub(pos[X], pos[Z]); if (dot(v, k.n) <= len(v) * 0.17) continue;
        const w = winkel(sub(pos[Y], pos[Z]), v);
        if (w < 150 && (!best || w < best.w)) best = { X, w };
      }
      return best;
    };
    const nq = nachbar(Qp, P), np = nachbar(P, Qp);
    let R2 = nq ? nq.X : null, S2 = np ? np.X : null;
    if (R2 && S2 && R2 === S2) S2 = null;
    data.p = punkte(data); data.q = vierecke(data);
    const vorher = data.p.length, neuIds = [];
    const mk = u => { const id = neueId(data.p, 'p'), l = freierBuchstabe(data); data.p.push({ id, l, a: P, b: Qp, u, v: s }); neuIds.push(id); return id; };
    const S = S2 || mk(0), Rr = R2 || mk(1), c = [Qp, P, S, Rr];
    if (data.q.some(q => new Set([...q.c, ...c]).size === 4)) { data.p.length = vorher; return { fehler: 'Dieses Viereck gibt es schon.' }; }
    const id = neueId(data.q, 'q'); data.q.push({ id, c });
    return { q: id, neu: neuIds, nr: data.q.length };
  }
  /** Hängen alle Vierecke über gemeinsame Kanten zusammen? */
  function zusammen(Q) {
    if (Q.length <= 1) return true;
    const ks = Q.map(q => new Set(seiten(q.c).map(([a, b]) => paar(a, b)))), da = new Set([0]), todo = [0];
    while (todo.length) { const i = todo.pop(); Q.forEach((q, j) => { if (!da.has(j) && [...ks[i]].some(k => ks[j].has(k))) { da.add(j); todo.push(j); } }); }
    return da.size === Q.length;
  }
  /** Viereck entfernen – Ecken, die sonst niemand nutzt, gehen mit (samt ihren Maßen). */
  function entfernen(data, qid) {
    const Q = vierecke(data);
    if (Q.length <= 1) return { fehler: 'Das letzte Viereck bleibt stehen – „Feld neu beginnen“ setzt alles zurück.' };
    const rest = Q.filter(q => q.id !== qid);
    if (rest.length === Q.length) return { fehler: 'Viereck nicht gefunden.' };
    if (!zusammen(rest)) return { fehler: 'Ohne dieses Viereck zerfiele das Feld in zwei Teile – zuerst die äußeren entfernen.' };
    const L = loese(data), used = new Set(rest.flatMap(q => q.c)), weg = new Set(punkte(data).filter(p => !used.has(p.id)).map(p => p.id));
    data.q = rest; data.p = punkte(data).filter(p => !weg.has(p.id));
    // Maße des entfernten Vierecks gehen mit, soweit kein anderes sie braucht (auch seine Diagonalen)
    const bleibt = new Set(rest.flatMap(q => [...seiten(q.c), ...diagonalen(q.c)].map(([x, y]) => paar(x, y))));
    const alt = Q.find(q => q.id === qid), seine = new Set([...seiten(alt.c), ...diagonalen(alt.c)].map(([x, y]) => paar(x, y)));
    data.m = obj(data.m); for (const k of Object.keys(data.m)) if (k.split('-').some(x => weg.has(x)) || (seine.has(k) && !bleibt.has(k))) delete data.m[k];
    const reihe = data.p.map(p => p.id);
    data.p.forEach((p, i) => { if ((p.a && weg.has(p.a)) || (p.b && weg.has(p.b))) verankere(p, L.pos[p.id], L.pos, reihe.slice(0, i)); });
    for (const f of fixpunkte(data)) {
      f.m = obj(f.m); for (const pid of Object.keys(f.m)) if (weg.has(pid)) delete f.m[pid];
      if ((f.a && weg.has(f.a)) || (f.b && weg.has(f.b))) { const X = (L.fix.find(x => x.id === f.id) || {}).pos; if (X) verankere(f, X, L.pos, reihe); }
    }
    return { ok: true, weg: [...weg] };
  }
  /** Fixpunkt ungefähr bei X (Meter) setzen. */
  function fixNeu(data, X) {
    const L = loese(data), F = fixpunkte(data), used = new Set(F.map(f => f.l)); let n = 1; while (used.has('F' + n)) n++;
    const f = { id: neueId(F, 'f'), l: 'F' + n, t: '', m: {} };
    verankere(f, X, L.pos, punkte(data).map(p => p.id));
    data.f = [...F, f]; return f;
  }

  /* ---------- Ansicht: drehen und spiegeln (Bildschirm und Blatt gleich) ---------- */
  const rotiere = (X, r) => (r === 90 ? [-X[1], X[0]] : r === 180 ? [-X[0], -X[1]] : r === 270 ? [X[1], -X[0]] : X);
  function ansicht(data) {
    const r = (((Math.round((+(data && data.rot) || 0) / 90) * 90) % 360) + 360) % 360, sp = !!(data && data.sp);
    return { r, sp, f: X => rotiere(sp ? [-X[0], X[1]] : X, r), b: X => { const Y = rotiere(X, (360 - r) % 360); return sp ? [-Y[0], Y[1]] : Y; } };
  }

  /* ---------- Schrift: Helvetica-Laufweiten (für die Mitte von Beschriftungen auf dem Blatt) ---------- */
  const HV = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
  const HB = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
  const HX = { 'ä': [556, 556], 'ö': [556, 611], 'ü': [556, 611], 'Ä': [667, 722], 'Ö': [778, 778], 'Ü': [722, 722], 'ß': [611, 611], '–': [556, 556], '—': [1000, 1000], '·': [278, 278], '„': [333, 500], '“': [333, 500], '”': [333, 500], '‚': [222, 278], '‘': [222, 278], '’': [222, 278], '°': [400, 400], '§': [556, 556], '…': [1000, 1000], '×': [584, 584], 'é': [556, 556] };
  const PT = 25.4 / 72;   // mm je Punkt
  function breite(t, fett, pt) { let w = 0; for (const ch of String(t)) { const c = ch.codePointAt(0); w += c >= 32 && c <= 126 ? (fett ? HB : HV)[c - 32] : HX[ch] ? HX[ch][fett ? 1 : 0] : 556; } return w / 1000 * pt * PT; }
  function kuerze(t, fett, pt, max) { t = str(t); if (breite(t, fett, pt) <= max) return t; while (t && breite(t + '…', fett, pt) > max) t = t.slice(0, -1); return t ? t.trimEnd() + '…' : ''; }
  function umbruch(t, pt, max) {
    const out = []; let z = '';
    for (const w of String(t).split(/\s+/).filter(Boolean)) { const n = z ? z + ' ' + w : w; if (z && breite(n, false, pt) > max) { out.push(z); z = w; } else z = n; }
    if (z) out.push(z); return out;
  }

  /* ======================= A4-Blatt ======================= */
  /** Runde Maßstäbe – alle stehen auf einem üblichen Dreikantmaßstab, so lässt sich auf dem Blatt nachmessen. */
  const NICE = [50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 750, 1000, 1250, 1500, 2000, 2500, 5000];
  const PAGE = { hoch: [210, 297], quer: [297, 210] };
  const SR = 10;           // Seitenrand in mm
  const KOPF_H = 34;
  /** Maßstabszahl aufrunden: bis 1:200 in Fünferschritten, darüber in Zehner-, Fünfziger-, Hunderterschritten. */
  const aufrunden = n => { const st = n <= 200 ? 5 : n <= 500 ? 10 : n <= 2000 ? 50 : 100; return Math.max(20, Math.ceil(n / st - 1e-6) * st); };
  /** Ausdehnung der Zeichnung auf dem Blatt bei k mm je Meter – Punkte samt Platz für ihre Beschriftung (l, r, t, b in mm). */
  function ausdehnung(list, k) {
    let x1 = Infinity, x2 = -Infinity, y1 = Infinity, y2 = -Infinity;
    for (const p of list) { x1 = Math.min(x1, p.x * k - p.l); x2 = Math.max(x2, p.x * k + p.r); y1 = Math.min(y1, p.y * k - p.t); y2 = Math.max(y2, p.y * k + p.b); }
    return { x1, y1, w: x2 - x1, h: y2 - y1 };
  }
  /** Größtes k (mm je Meter), bei dem die Zeichnung samt Beschriftung in die Fläche aw × ah passt. */
  function kMax(list, aw, ah) {
    let lo = 0, hi = 2000;
    for (let i = 0; i < 60; i++) { const k = (lo + hi) / 2, e = ausdehnung(list, k); if (e.w <= aw && e.h <= ah) lo = k; else hi = k; }
    return lo;
  }
  /** Lesbarer Winkel einer Strecke auf dem Blatt (Grad, y nach unten): Schrift nie auf dem Kopf. */
  const lesbar = (A, B) => { let a = Math.atan2(B[1] - A[1], B[0] - A[0]) * 180 / Math.PI; if (a > 90.01) a -= 180; else if (a <= -89.99) a += 180; return a; };
  function kontrollZeile(L) {
    const Q = L.vierecke; if (!Q.length) return '';
    if (Q.every(q => q.st === 'ok')) {
      const mx = Math.max(...Q.map(q => cm(q.w)));
      let t = `Kontrolle: ${Q.length === 1 ? 'Das Viereck passt' : `Alle ${Q.length} Vierecke passen`} – die zweite Diagonale weicht höchstens ${mx} cm ab.`;
      if (L.kmax && Math.abs(L.kmax.v) > TOL_OK) { const [a, b] = L.kmax.k.split('-'); t += ` Größte Restabweichung im ganzen Feld: ${cm(L.kmax.v)} cm (${L.lab(a)}–${L.lab(b)}).`; }
      return t;
    }
    const teile = [];
    for (const q of Q) {
      if (q.st === 'warn' || (q.st === 'fehler' && q.w != null)) teile.push(`Viereck ${q.nr}: zweite Diagonale weicht ${cm(q.w)} cm ab`);
      else if (q.st === 'fehler') teile.push(`Viereck ${q.nr}: Maße ergeben kein Viereck`);
      else if (q.st === 'teil' || q.st === 'leer') teile.push(`Viereck ${q.nr}: ${6 - q.n === 1 ? 'ein Maß fehlt' : `${6 - q.n} Maße fehlen`}`);
    }
    return 'Kontrolle: ' + teile.join(' · ') + '.';
  }
  function fussZeilen(L, vorl) {
    const z = ['Maße in Metern, von Ecke zu Ecke gemessen. Beim Drucken „Tatsächliche Größe“ (100 %) wählen und die Maßstabsleiste nachmessen.'];
    z.push(L.fix.length ? 'Fixpunkte: ' + L.fix.map(f => `${f.l}${f.t ? ' ' + f.t : ''}${f.st === 'fest' ? '' : ' (Lage noch offen)'}`).join(' · ') : 'Kein Fixpunkt – das Messfeld ist noch nicht an die Örtlichkeit gebunden.');
    const k = kontrollZeile(L); if (k) z.push(k);
    if (vorl) z.push('Grau gestrichelt: noch nicht vollständig gemessen – diese Lage ist nur ungefähr und nicht maßstäblich.');
    return z;
  }
  /**
   * Das Blatt als Liste einfacher Zeichenbefehle in mm (y nach unten). Daraus entstehen Vorschau (SVG) und PDF – beide
   * aus denselben Zahlen. Rückgabe: { prims, W, H, o: 'hoch' | 'quer', N (Maßstabszahl), auto, zuGross, mmProM, leiste }
   */
  function blatt(data, opt = {}) {
    data = data || {};
    const L = opt.L || loese(data), T0 = ansicht(data), K = obj(data.kopf), P = punkte(data), Q = vierecke(data), lab = L.lab;
    const vorl = P.some(p => !L.fest.has(p.id)) || L.fix.some(f => f.st !== 'fest');
    const zeilen = fussZeilen(L, vorl);
    /* Platz für Beschriftungen: Ecke mit grauem Kästchen rundum 5,2 mm; Fixpunkt rechts mit Name */
    const fixRechts = f => 2.9 + Math.max(breite(f.l, true, 8), f.t ? breite(kuerze(f.t, false, 6.5, 40), false, 6.5) : 0, f.st === 'fest' ? 0 : breite(`${f.t ? kuerze(f.t, false, 6.5, 40) + ' – ' : ''}Lage noch offen`, false, 6.5));
    const punkteMit = f => [
      ...P.filter(p => L.pos[p.id]).map(p => { const [x, y] = f(L.pos[p.id]); return { x, y, l: 5.2, r: 5.2, t: 5.2, b: 5.2 }; }),
      ...L.fix.map(fx => { const [x, y] = f(fx.pos); return { x, y, l: 2, r: fixRechts(fx), t: 4.8, b: fx.t || fx.st !== 'fest' ? 3.4 : 2 }; })
    ];
    /* Größtmöglich: Hoch- oder Querformat, die Zeichnung wie am Bildschirm oder um 90° gedreht – was den größten Maßstab gibt */
    const kand = [];
    for (const off of data.blattWie ? [0] : [0, 90]) {
      const f = X => rotiere(T0.f(X), off), list = punkteMit(f);
      for (const o of ['hoch', 'quer']) {
        const [W, H] = PAGE[o], Z = zeilen.flatMap(z => umbruch(z, 7, W - 2 * SR)), fh = 14 + Z.length * 3.2, y0 = SR + KOPF_H + 4, aw = W - 2 * SR, ah = H - SR - fh - 2 - y0;
        kand.push({ off, o, W, H, Z, fh, x0: SR, y0, aw, ah, f, list, kmax: kMax(list, aw, ah) });
      }
    }
    const best = kand.reduce((a, b) => (b.kmax > a.kmax + 1e-9 ? b : a)), autoN = aufrunden(1000 / best.kmax);
    let w = { ...best, N: autoN }, zuGross = false; const m = Math.round(+data.mst || 0);
    if (m > 0) { const c = kand.filter(x => 1000 / m <= x.kmax + 1e-12); if (c.length) w = { ...(c.find(x => x.off === best.off && x.o === best.o) || c.find(x => x.off === 0) || c[0]), N: m }; else zuGross = true; }
    const { W, H, N } = w, k = 1000 / N, e = ausdehnung(w.list, k);
    const ox = w.x0 + (w.aw - e.w) / 2 - e.x1, oy = w.y0 + (w.ah - e.h) / 2 - e.y1;
    const D = {}; for (const p of P) if (L.pos[p.id]) D[p.id] = w.f(L.pos[p.id]);
    const FX = L.fix.map(f => ({ ...f, d: w.f(f.pos) }));
    const Z = X => [ox + X[0] * k, oy + X[1] * k];
    const prims = [];
    const linie = (a, b, lw, g, dash) => prims.push({ t: 'l', a, b, w: lw, g, dash: dash || null });
    const flaeche = (pts, o) => prims.push({ t: 'p', pts, close: true, fill: o.fill, stroke: o.stroke, w: o.w || 0.15, dash: o.dash || null });
    const kreis = (c, r, o) => prims.push({ t: 'c', c, r, fill: o.fill, stroke: o.stroke, w: o.w || 0.2 });
    const text = (x, y, pt, t, o = {}) => prims.push({ t: 't', x, y, pt, txt: String(t), b: !!o.b, rot: o.rot || 0, an: o.an || 'l', g: o.g || 0 });
    const kasten = (M, ang, t, pt) => {
      const sz = pt * PT, tw = breite(t || '00,00', false, pt), bw2 = tw + 1.4, bh2 = sz * 1.3 + 0.4, r = ang * Math.PI / 180, ex = [Math.cos(r), Math.sin(r)], ey = [-Math.sin(r), Math.cos(r)];
      flaeche([[-bw2 / 2, -bh2 / 2], [bw2 / 2, -bh2 / 2], [bw2 / 2, bh2 / 2], [-bw2 / 2, bh2 / 2]].map(([x, y]) => add(M, add(mul(ex, x), mul(ey, y)))), { fill: 1, stroke: 0.35, w: 0.12 });
      if (t) { const B = add(M, mul(ey, sz * 0.36)); text(B[0], B[1], pt, t, { rot: ang, an: 'c' }); }
    };
    /* Kopf wie auf dem Vordruck */
    const hx = SR, hy = SR, hw = W - 2 * SR, col = hx + hw * 0.6;
    flaeche([[hx, hy], [hx + hw, hy], [hx + hw, hy + KOPF_H], [hx, hy + KOPF_H]], { stroke: 0, w: 0.35 });
    linie([hx, hy + 9], [hx + hw, hy + 9], 0.25, 0); linie([hx, hy + 21.5], [hx + hw, hy + 21.5], 0.2, 0); linie([col, hy + 9], [col, hy + KOPF_H], 0.2, 0);
    text(W / 2, hy + 6.4, 12, 'Monobild – Messblatt', { b: true, an: 'c' });
    const von = str(K.von) || str(opt.von);
    for (const [l, v, x, y, cw] of [['Unfallort', K.ort, hx, hy + 9, hw * 0.6], ['AZ:', K.az, col, hy + 9, hw * 0.4], ['Unfallzeit', K.zeit, hx, hy + 21.5, hw * 0.6], ['gefertigt von:', von, col, hy + 21.5, hw * 0.4]]) {
      text(x + 1.5, y + 3.2, 7, l, { g: 0.3 });
      if (str(v)) text(x + 1.5, y + 9.6, 9.5, kuerze(v, false, 9.5, cw - 3));
    }
    /* Feld: zuerst Diagonalen, dann Seiten; ungefähre Lagen grau gestrichelt */
    const kanten = [], seen = new Set();
    for (const q of Q) for (const [a, b] of seiten(q.c)) { const kk = paar(a, b); if (!seen.has(kk)) { seen.add(kk); kanten.push({ a, b, k: kk, diag: false, t: 0.5 }); } }
    for (const q of Q) diagonalen(q.c).forEach(([a, b], i) => { const kk = paar(a, b); if (!seen.has(kk)) { seen.add(kk); kanten.push({ a, b, k: kk, diag: true, t: i ? 0.73 : 0.27 }); } });
    const istFest = e => L.fest.has(e.a) && L.fest.has(e.b);
    for (const e of [...kanten.filter(x => x.diag), ...kanten.filter(x => !x.diag)]) {
      const A = Z(D[e.a]), B = Z(D[e.b]);
      if (!istFest(e)) linie(A, B, 0.25, 0.6, [1.4, 1]); else if (e.diag) linie(A, B, 0.18, 0.45); else linie(A, B, 0.5, 0);
    }
    /* Fixpunkte: gestrichelt zu den gemessenen Ecken */
    for (const f of FX) for (const pid of f.ecken) if (D[pid] && zahl(obj((fixpunkte(data).find(x => x.id === f.id) || {}).m)[pid]) != null) linie(Z(f.d), Z(D[pid]), 0.2, f.st === 'fest' ? 0.2 : 0.6, [1.2, 0.8]);
    /* Ecken: Punkt genau auf der Ecke, Buchstabe im grauen Kästchen nach außen versetzt */
    const inQ = new Map(); for (const q of Q) for (const c of q.c) { if (!inQ.has(c)) inQ.set(c, []); inQ.get(c).push(q); }
    for (const p of P) {
      if (!D[p.id]) continue;
      const C = Z(D[p.id]), fest = L.fest.has(p.id);
      kreis(C, 0.45, fest ? { fill: 0 } : { fill: 1, stroke: 0.55, w: 0.15 });
      const mz = mitte((inQ.get(p.id) || []).map(q => mitte(q.c.map(c => Z(D[c])))));
      let dir = sub(C, mz); dir = len(dir) > 0.3 ? unit(dir) : [0.7071, -0.7071];
      const M = add(C, mul(dir, 3.1)), s = 1.8;
      flaeche([[M[0] - s, M[1] - s], [M[0] + s, M[1] - s], [M[0] + s, M[1] + s], [M[0] - s, M[1] + s]], { fill: fest ? 0.8 : 0.93, stroke: fest ? 0.3 : 0.6, w: 0.12, dash: fest ? null : [0.6, 0.4] });
      text(M[0], M[1] + 7.5 * PT * 0.36, 7.5, p.l, { b: true, an: 'c', g: fest ? 0 : 0.45 });
    }
    /* Maße in Kästchen auf der Linie – fehlt ein Maß, bleibt das Kästchen leer (zum Eintragen von Hand) */
    for (const e of kanten) {
      const A = Z(D[e.a]), B = Z(D[e.b]), v = L.D.get(e.k), t = v != null ? fm(v) : '';
      const kurz = dist(A, B) < breite('00,00', false, 6.5) + 8;
      kasten(add(A, mul(sub(B, A), e.t)), lesbar(A, B), t, kurz ? 5.5 : 6.5);
    }
    for (const f of FX) {
      const fd = fixpunkte(data).find(x => x.id === f.id) || {};
      for (const pid of f.ecken) { const v = zahl(obj(fd.m)[pid]); if (!D[pid] || v == null) continue; const A = Z(f.d), B = Z(D[pid]); kasten(add(A, mul(sub(B, A), 0.55)), lesbar(A, B), fm(v), 6); }
    }
    for (const f of FX) {
      const C = Z(f.d), fest = f.st === 'fest';
      kreis(C, 1.5, { fill: 1, stroke: fest ? 0 : 0.55, w: 0.3 });
      linie([C[0] - 1.5, C[1]], [C[0] + 1.5, C[1]], 0.2, fest ? 0 : 0.55); linie([C[0], C[1] - 1.5], [C[0], C[1] + 1.5], 0.2, fest ? 0 : 0.55);
      text(C[0] + 2.4, C[1] - 1.4, 8, f.l, { b: true, g: fest ? 0 : 0.45 });
      const t = f.t ? kuerze(f.t, false, 6.5, 40) : '';
      if (t || !fest) text(C[0] + 2.4, C[1] + 2.0, 6.5, fest ? t : `${t ? t + ' – ' : ''}Lage noch offen`, { g: fest ? 0.15 : 0.45 });
    }
    /* Fuß: Maßstabsleiste und Hinweise */
    const fy = H - SR - w.fh + 2;
    const LB = [0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000];
    let lm = LB[0]; for (const x of LB) if (x * k <= 90) lm = x;
    const teile = [1, 10, 100, 1000].includes(lm) ? 10 : [2, 20, 200, 2000].includes(lm) ? 4 : 5, lmm = lm * k, sw = lmm / teile;
    for (let i = 0; i < teile; i++) flaeche([[SR + i * sw, fy], [SR + (i + 1) * sw, fy], [SR + (i + 1) * sw, fy + 1.6], [SR + i * sw, fy + 1.6]], { fill: i % 2 ? 1 : 0, stroke: 0, w: 0.12 });
    const lz = v => String(v).replace('.', ',');
    text(SR, fy + 4.6, 6.5, '0', { an: 'c' }); text(SR + lmm / 2, fy + 4.6, 6.5, lz(lm / 2), { an: 'c' }); text(SR + lmm, fy + 4.6, 6.5, `${lz(lm)} m`, { an: 'c' });
    const tx = SR + lmm + 9;
    text(tx, fy + 1.6, 9, `Maßstab 1 : ${N}`, { b: true });
    text(tx, fy + 5.4, 7, `1 cm auf dem Blatt = ${fm(N / 100)} m · ${w.o === 'quer' ? 'Querformat' : 'Hochformat'} A4`, { g: 0.25 });
    w.Z.forEach((z, i) => text(SR, fy + 11 + i * 3.2, 7, z, { g: 0.2 }));
    return { prims, W, H, o: w.o, off: w.off, N, auto: autoN, zuGross, mmProM: k, leiste: { x: SR, y: fy, mm: lmm, m: lm }, Z: w.Z, flaeche: { x: w.x0, y: w.y0, w: w.aw, h: w.ah }, ausdehnung: { x: ox + e.x1, y: oy + e.y1, w: e.w, h: e.h } };
  }

  /* ---------- Vorschau (SVG) und PDF aus denselben Zeichenbefehlen ---------- */
  const escX = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n3 = v => { const r = Math.round(v * 1000) / 1000; return Object.is(r, -0) ? '0' : String(r); };
  const grau = v => { const c = Math.round(255 * clamp(v, 0, 1)); return `rgb(${c},${c},${c})`; };
  /** Anfang einer Beschriftung (links auf der Grundlinie) aus Ankerpunkt, Ausrichtung und Winkel. */
  function textStart(p) {
    const w = breite(p.txt, p.b, p.pt), f = p.an === 'c' ? 0.5 : p.an === 'r' ? 1 : 0, r = p.rot * Math.PI / 180;
    return [p.x - Math.cos(r) * w * f, p.y - Math.sin(r) * w * f];
  }
  function svgVon(B, attr) {
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${B.W} ${B.H}" ${attr || ''}><rect width="${B.W}" height="${B.H}" fill="#fff"/>`;
    const da = d => (d ? ` stroke-dasharray="${d.map(n3).join(' ')}"` : '');
    const paint = p => `fill="${p.fill == null ? 'none' : grau(p.fill)}"${p.stroke == null ? '' : ` stroke="${grau(p.stroke)}" stroke-width="${n3(p.w)}"`}${da(p.dash)}`;
    for (const p of B.prims) {
      if (p.t === 'l') s += `<line x1="${n3(p.a[0])}" y1="${n3(p.a[1])}" x2="${n3(p.b[0])}" y2="${n3(p.b[1])}" stroke="${grau(p.g)}" stroke-width="${n3(p.w)}"${da(p.dash)}/>`;
      else if (p.t === 'p') s += `<polygon points="${p.pts.map(q => `${n3(q[0])},${n3(q[1])}`).join(' ')}" ${paint(p)}/>`;
      else if (p.t === 'c') s += `<circle cx="${n3(p.c[0])}" cy="${n3(p.c[1])}" r="${n3(p.r)}" ${paint(p)}/>`;
      else if (p.t === 't') { const [x, y] = textStart(p); s += `<text x="${n3(x)}" y="${n3(y)}" font-size="${n3(p.pt * PT)}" font-family="Helvetica, Arial, sans-serif"${p.b ? ' font-weight="700"' : ''} fill="${grau(p.g)}"${p.rot ? ` transform="rotate(${n3(p.rot)} ${n3(x)} ${n3(y)})"` : ''}>${escX(p.txt)}</text>`; }
    }
    return s + '</svg>';
  }
  const CP = { '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97 };
  /** Text als PDF-Zeichenkette in WinAnsi – Umlaute als Oktal-Folge, damit die Datei reines ASCII bleibt. */
  function pdfText(s) {
    let o = '(';
    for (const ch of String(s)) {
      const c = ch.codePointAt(0); let b = c < 0x80 || (c >= 0xA0 && c <= 0xFF) ? c : CP[ch] || 0x3F;
      if (b < 0x20) b = 0x20;
      if (b === 0x28 || b === 0x29 || b === 0x5C) o += '\\' + String.fromCharCode(b);
      else if (b >= 0x80) o += '\\' + b.toString(8).padStart(3, '0');
      else o += String.fromCharCode(b);
    }
    return o + ')';
  }
  /** PDF (Vektor, eine Seite). Gezeichnet wird in mm – die Umrechnung in Punkt steckt nur in der ersten Matrix. */
  function pdfVon(B, titel, wann) {
    const k = 72 / 25.4, kk = k.toFixed(8), ops = [`q ${kk} 0 0 -${kk} 0 ${(B.H * k).toFixed(6)} cm 0 J 0 j 10 M`];
    const dash = d => (d ? `[${d.map(n3).join(' ')}] 0 d` : '[] 0 d');
    const malen = p => (p.fill != null && p.stroke != null ? 'B' : p.fill != null ? 'f' : 'S');
    const farbe = p => `${p.fill != null ? `${n3(p.fill)} g ` : ''}${p.stroke != null ? `${n3(p.stroke)} G ${n3(p.w)} w ${dash(p.dash)} ` : ''}`;
    for (const p of B.prims) {
      if (p.t === 'l') ops.push(`${n3(p.w)} w ${n3(p.g)} G ${dash(p.dash)} ${n3(p.a[0])} ${n3(p.a[1])} m ${n3(p.b[0])} ${n3(p.b[1])} l S`);
      else if (p.t === 'p') ops.push(`${farbe(p)}${p.pts.map((q, i) => `${n3(q[0])} ${n3(q[1])} ${i ? 'l' : 'm'}`).join(' ')} h ${malen(p)}`);
      else if (p.t === 'c') {
        const [x, y] = p.c, r = p.r, c = 0.5522847498 * r;
        ops.push(`${farbe(p)}${n3(x + r)} ${n3(y)} m ${n3(x + r)} ${n3(y + c)} ${n3(x + c)} ${n3(y + r)} ${n3(x)} ${n3(y + r)} c ${n3(x - c)} ${n3(y + r)} ${n3(x - r)} ${n3(y + c)} ${n3(x - r)} ${n3(y)} c ${n3(x - r)} ${n3(y - c)} ${n3(x - c)} ${n3(y - r)} ${n3(x)} ${n3(y - r)} c ${n3(x + c)} ${n3(y - r)} ${n3(x + r)} ${n3(y - c)} ${n3(x + r)} ${n3(y)} c h ${malen(p)}`);
      } else if (p.t === 't') {
        const [x, y] = textStart(p), r = p.rot * Math.PI / 180, co = Math.cos(r), si = Math.sin(r);
        ops.push(`BT /${p.b ? 'F2' : 'F1'} ${n3(p.pt * PT)} Tf ${n3(p.g)} g ${n3(co)} ${n3(si)} ${n3(si)} ${n3(-co)} ${n3(x)} ${n3(y)} Tm ${pdfText(p.txt)} Tj ET`);
      }
    }
    ops.push('Q');
    const content = ops.join('\n'), d = wann || new Date(), z = n => String(n).padStart(2, '0');
    const ds = `D:${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}`;
    const objs = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n3(B.W * k)} ${n3(B.H * k)}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>`,
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
      `<< /Title ${pdfText(titel || 'Monobild-Messblatt')} /Producer (Workoholic) /CreationDate (${ds}) >>`
    ];
    let s = '%PDF-1.4\n'; const xref = [];
    objs.forEach((o, i) => { xref.push(s.length); s += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xo = s.length;
    s += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${xref.map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 7 0 R >>\nstartxref\n${xo}\n%%EOF\n`;
    const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 255;
    return out;
  }

  /* ---------- Qualitätssicherung ---------- */
  const hash = t => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return h.toString(36); };
  /**
   * Was rechnerisch nicht passt (mehr als 15 cm): [{ id, sig, t, ed, weg }]. sig = Fingerabdruck der beteiligten Maße –
   * eine weggedrückte Meldung (data.qs[id] === sig) bleibt weg, bis sich eines dieser Maße ändert.
   */
  function befunde(data, L) {
    L = L || loese(data); const lab = L.lab, weg = obj(data && data.qs), out = [], gemeldet = new Set();
    const add = (id, werte, t, ed) => { const sig = hash(werte.join('|')); out.push({ id, sig, t, ed, weg: weg[id] === sig }); };
    for (const q of L.vierecke) {
      if (q.n < 6 || q.st === 'ok') continue;
      q.c.forEach(c => gemeldet.add(c));
      add(q.id, q.kanten.map(k => k.v), q.w == null ? `Viereck ${q.nr}: Diese sechs Maße ergeben kein Viereck.` : `Viereck ${q.nr}: Die zweite Diagonale weicht ${cm(q.w)} cm von dem ab, was die anderen fünf Maße ergeben.`, { t: 'm', k: q.kanten[5].k, q: q.id });
    }
    for (const p of L.probleme) if (!gemeldet.has(p.p)) add(p.p, [L.D.get(paar(p.p, p.K)), L.D.get(paar(p.p, p.M)), L.D.get(paar(p.K, p.M))], p.t, { t: 'm', k: paar(p.p, p.K) });
    for (const f of L.fix) {
      const fd = fixpunkte(data).find(x => x.id === f.id) || {}, werte = f.ecken.map(pid => `${pid}:${obj(fd.m)[pid]}`), ed = f.ecken.length ? { t: 'f', fid: f.id, pid: f.ecken[0] } : null;
      if (f.st === 'fehler') add(f.id, werte, `Fixpunkt ${f.l}: ${f.msg}`, ed);
      else if (f.w != null && f.w > TOL) add(f.id, werte, `Fixpunkt ${f.l}: Ein Maß weicht ${cm(f.w)} cm von dem ab, was die anderen ergeben.`, ed);
    }
    if (!out.length && L.kmax && Math.abs(L.kmax.v) > TOL) {
      const [a, b] = L.kmax.k.split('-');
      add('netz', [...L.D.values()], `Im ganzen Feld passen die Maße nicht zusammen – die größte Abweichung liegt bei ${lab(a)}–${lab(b)} (${cm(L.kmax.v)} cm).`, { t: 'm', k: L.kmax.k });
    }
    return out;
  }

  /* ---------- Text, offene Punkte ---------- */
  function plain(data) {
    data = data || {}; const L = loese(data), K = obj(data.kopf), lab = L.lab, t = ['Monobild-Messblatt'];
    const kopf = [K.ort && `Unfallort: ${str(K.ort)}`, K.az && `AZ: ${str(K.az)}`, K.zeit && `Unfallzeit: ${str(K.zeit)}`, K.von && `gefertigt von: ${str(K.von)}`].filter(Boolean);
    if (kopf.length) t.push(kopf.join(' · '));
    for (const q of L.vierecke) {
      const m = q.kanten.map(k => `${k.diag ? 'Diagonale ' : ''}${lab(k.a)}–${lab(k.b)} ${k.v != null ? fm(k.v) + ' m' : '?'}`);
      t.push(`Viereck ${q.nr} (${q.c.map(lab).join(' ')}): ${m.join(' · ')}${q.st === 'ok' || q.st === 'warn' || (q.st === 'fehler' && q.w != null) ? ` – Kontrolle ${cm(q.w)} cm` : ''}`);
    }
    for (const f of L.fix) {
      const fd = fixpunkte(data).find(x => x.id === f.id) || {};
      const m = f.ecken.map(pid => { const v = zahl(obj(fd.m)[pid]); return `zu ${lab(pid)} ${v != null ? fm(v) + ' m' : '?'}`; });
      t.push(`Fixpunkt ${f.l}${f.t ? ` (${f.t})` : ''}: ${m.length ? m.join(' · ') : 'noch nicht gemessen'}`);
    }
    if (!L.fix.length) t.push('Kein Fixpunkt.');
    return t.join('\n');
  }
  function offen(data) {
    data = data || {}; const L = loese(data), lab = L.lab, out = [];
    const B = befunde(data, L), hin = new Set(B.filter(b => b.weg).map(b => b.id));
    for (const q of L.vierecke) {
      const f = q.kanten.filter(k => k.v == null).map(k => `${k.diag ? 'Diagonale ' : ''}${lab(k.a)}–${lab(k.b)}`);
      if (f.length) out.push(`Viereck ${q.nr}: ${f.join(', ')} ${f.length === 1 ? 'fehlt' : 'fehlen'}`);
      else if (hin.has(q.id)) continue;
      else if (q.st === 'fehler' && q.w == null) out.push(`Viereck ${q.nr}: Die Maße ergeben kein Viereck – prüfen`);
      else if (q.st !== 'ok') out.push(`Viereck ${q.nr}: zweite Diagonale weicht ${cm(q.w)} cm ab – nachmessen`);
    }
    for (const p of L.probleme) if (!hin.has(p.p)) out.push(p.t);
    if (!L.fix.length) out.push('Fixpunkt setzen und zu zwei Ecken messen');
    for (const f of L.fix) {
      if (f.st === 'fehler' && !hin.has(f.id)) out.push(`Fixpunkt ${f.l}: ${f.msg}`);
      else if (f.st !== 'fest') out.push(`Fixpunkt ${f.l}: ${f.nf === 1 ? 'noch ein Maß' : 'noch zwei Maße'} zu Ecken`);
      if (!f.t) out.push(`Fixpunkt ${f.l}: beschreiben, was es ist`);
    }
    return out;
  }
  /** Wie viele Maße es gibt und wie viele davon eingetragen sind (Vierecke, Fixpunkte). */
  function zaehle(data, L) {
    const ks = new Set(); for (const q of L.vierecke) for (const k of q.kanten) ks.add(k.k);
    let n = 0; for (const k of ks) if (L.D.has(k)) n++;
    return { n, alle: ks.size };
  }

  root.WMB_CORE = { befunde, TOL, zahl, fm, neu, loese, kreise, kontrolle, rand, anfuegen, entfernen, fixNeu, ansicht, blatt, svgVon, pdfVon, pdfText, breite, plain, offen, umlauf, punkte, vierecke, fixpunkte, paar, NICE, TOL_OK, TOL_WARN };

  /* ======================= Oberfläche ======================= */
  const $ = (s, r = document) => r.querySelector(s);
  const esc = escX;
  /* Ansicht (nicht gespeichert): Auswahl, Modus (Anfügen, Fixpunkt setzen), Blattkopf offen, Umrechnung Bild ↔ Meter */
  const V = { id: null, sel: null, modus: null, kopf: false, tr: null, labPos: {}, ed: null, a4t: 0, von: '', qsAn: true, letzt: null };
  function open(d) { V.id = d.id; V.sel = null; V.modus = null; V.ed = null; V.kopf = false; V.qsAn = true; V.letzt = null; }
  const key = () => 'feld';
  const NAMEN = ['Laternenmast', 'Hausecke', 'Hydrantenschild', 'Verkehrszeichen', 'Baum', 'Kanaldeckel', 'Grenzstein'];
  const gibt = (data, s) => s && (s.t === 'q' ? vierecke(data).some(q => q.id === s.id) : fixpunkte(data).some(f => f.id === s.id));

  /** Kennung eines Maßes im Feld: Kante 'p1-p2' oder Fixpunkt-Strecke 'f:f1|p3'. */
  const edKey = e => (!e ? '' : e.t === 'm' ? e.k : `f:${e.fid}|${e.pid}`);
  /**
   * Das Feld zum Antippen: Vierecke, Ecken, Fixpunkte, an jeder Strecke ihr Maß (antippen = eingeben), beim Anfügen
   * ein „+“ an jeder freien Kante. Die Fläche ist so breit wie der Bildschirm und gut halb so hoch.
   */
  function feldSvg(data, L) {
    const T = ansicht(data), P = punkte(data), Q = vierecke(data);
    const D = {}; for (const p of P) D[p.id] = T.f(L.pos[p.id] || [0, 0]);
    const FX = L.fix.map(f => ({ ...f, d: T.f(f.pos) }));
    const alle = [...Object.values(D), ...FX.map(f => f.d)];
    let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    for (const [x, y] of alle) { x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y); }
    // Fixpunkt setzen: rundherum Platz lassen – er liegt meist außerhalb des Felds (Laternenmast, Hausecke)
    if (V.modus === 'fp') { const r = Math.max(x2 - x1, y2 - y1) * 0.6 + 2; x1 -= r; y1 -= r; x2 += r; y2 += r; }
    const vw = (root.innerWidth || 393), vh = (root.innerHeight || 852);
    const Wd = clamp(Math.round(vw - 12), 300, 680), HM = clamp(Math.round(vh * 0.68), 360, 760), Hmin = clamp(Math.round(vh * 0.5), 300, 560);
    const pad = V.modus === 'anf' ? 46 : 30, bw = Math.max(x2 - x1, 1), bh = Math.max(y2 - y1, 1);
    const s = Math.min((Wd - 2 * pad) / bw, (HM - 2 * pad) / bh, 120), H = clamp(Math.round(bh * s + 2 * pad), Hmin, HM);
    const ox = Wd / 2 - (x1 + x2) / 2 * s, oy = H / 2 - (y1 + y2) / 2 * s;
    V.tr = { s, ox, oy, W: Wd, H }; V.labPos = {};
    const S = X => [ox + X[0] * s, oy + X[1] * s], f1 = v => Math.round(v * 10) / 10;
    const selQ = V.sel && V.sel.t === 'q' ? V.sel.id : null, selF = V.sel && V.sel.t === 'f' ? V.sel.id : null;
    const fsel = selF ? FX.find(f => f.id === selF) : null, ek = edKey(V.ed);
    const LQ = new Map(L.vierecke.map(q => [q.id, q]));
    let o = '';
    for (const q of Q) { const lq = LQ.get(q.id); o += `<polygon class="mb-q${q.id === selQ ? ' sel' : ''}${lq && (lq.st === 'warn' || lq.st === 'fehler') ? ' warn' : ''}" data-mbq="${q.id}" points="${q.c.map(c => S(D[c]).map(f1).join(',')).join(' ')}"/>`; }
    const gemessen = (a, b) => L.D.has(paar(a, b)), seen = new Set();
    const ln = (a, b, cls, extra) => { const A = S(D[a]), B = S(D[b]); return `<line class="${cls}" x1="${f1(A[0])}" y1="${f1(A[1])}" x2="${f1(B[0])}" y2="${f1(B[1])}"${extra || ''}/>`; };
    const kanten = [];
    for (const q of Q) for (const [a, b] of seiten(q.c)) { const k = paar(a, b); if (!seen.has(k)) { seen.add(k); kanten.push({ a, b, k, diag: false, t: 0.5 }); } }
    for (const q of Q) diagonalen(q.c).forEach(([a, b], i) => { const k = paar(a, b); if (!seen.has(k)) { seen.add(k); kanten.push({ a, b, k, diag: true, t: i ? 0.7 : 0.3 }); } });
    for (const e of kanten.filter(x => x.diag)) o += ln(e.a, e.b, `mb-d${gemessen(e.a, e.b) ? '' : ' off'}${e.k === ek ? ' ed' : ''}`);
    for (const e of kanten.filter(x => !x.diag)) o += ln(e.a, e.b, `mb-s${gemessen(e.a, e.b) ? '' : ' off'}${e.k === ek ? ' ed' : ''}`);
    for (const e of kanten.filter(x => !x.diag)) o += ln(e.a, e.b, 'mb-sh', ` data-mbed="${e.k}"`);   // breiter Streifen zum Antippen der Seite
    const fstr = [];
    for (const f of FX) { const fd = fixpunkte(data).find(x => x.id === f.id) || {}; for (const pid of f.ecken) if (D[pid]) { const A = S(f.d), B = S(D[pid]), v = zahl(obj(fd.m)[pid]); fstr.push({ f, pid, A, B, v }); o += `<line class="mb-fl${v == null ? ' off' : ''}${ek === `f:${f.id}|${pid}` ? ' ed' : ''}" x1="${f1(A[0])}" y1="${f1(A[1])}" x2="${f1(B[0])}" y2="${f1(B[1])}"/>`; } }
    for (const q of L.vierecke) { const z = S(mitte(q.c.map(c => D[c]))); o += `<text class="mb-qn ${q.st}" x="${f1(z[0])}" y="${f1(z[1] + 4)}">${q.nr}</text>`; }
    const marke = (M, t, leer, key, attr) => {
      V.labPos[key] = M;
      const w = Math.max(22, t.length * 6.6 + 10);
      return `<g class="mb-lab${leer ? ' leer' : ''}${key === ek ? ' ed' : ''}" ${attr}><rect class="mb-hit" x="${f1(M[0] - w / 2 - 6)}" y="${f1(M[1] - 15)}" width="${f1(w + 12)}" height="30"/><rect x="${f1(M[0] - w / 2)}" y="${f1(M[1] - 9)}" width="${f1(w)}" height="18" rx="5"/><text x="${f1(M[0])}" y="${f1(M[1] + 3.8)}">${esc(t)}</text></g>`;
    };
    for (const e of kanten) { const A = S(D[e.a]), B = S(D[e.b]), v = L.D.get(e.k); o += marke(add(A, mul(sub(B, A), e.t)), v != null ? fm(v) : '?', v == null, e.k, `data-mbed="${e.k}"`); }
    for (const x of fstr) o += marke(add(x.A, mul(sub(x.B, x.A), 0.55)), x.v != null ? fm(x.v) : '?', x.v == null, `f:${x.f.id}|${x.pid}`, `data-mbedf="${x.f.id}|${x.pid}"`);
    for (const p of P) {
      const C = S(D[p.id]), an = fsel && fsel.ecken.includes(p.id);
      o += `<g class="mb-p${L.fest.has(p.id) ? '' : ' vorl'}${an ? ' an' : ''}${fsel && !an ? ' wahl' : ''}" data-mbp="${p.id}"><circle class="mb-hit" cx="${f1(C[0])}" cy="${f1(C[1])}" r="16"/><rect x="${f1(C[0] - 10)}" y="${f1(C[1] - 10)}" width="20" height="20" rx="5"/><text x="${f1(C[0])}" y="${f1(C[1] + 4)}">${esc(p.l)}</text></g>`;
    }
    for (const f of FX) {
      const C = S(f.d);
      o += `<g class="mb-f${f.st === 'fest' ? '' : ' vorl'}${f.id === selF ? ' sel' : ''}" data-mbf="${f.id}"><circle class="mb-hit" cx="${f1(C[0])}" cy="${f1(C[1])}" r="18"/><circle class="k" cx="${f1(C[0])}" cy="${f1(C[1])}" r="7.5"/><path d="M${f1(C[0] - 4.5)} ${f1(C[1])}H${f1(C[0] + 4.5)}M${f1(C[0])} ${f1(C[1] - 4.5)}V${f1(C[1] + 4.5)}"/><text x="${f1(C[0] + 11)}" y="${f1(C[1] - 7)}">${esc(f.l)}${f.st === 'fest' ? '' : ' ?'}</text></g>`;
    }
    if (V.modus === 'anf') for (const r of rand(data, L)) {
      const M = add(S(mul(add(D[r.a], D[r.b]), 0.5)), mul(T.f(r.n), 26));
      o += `<g class="mb-h" data-mbe="${r.a}-${r.b}"><circle cx="${f1(M[0])}" cy="${f1(M[1])}" r="14"/><text x="${f1(M[0])}" y="${f1(M[1] + 6)}">+</text></g>`;
    }
    return `<svg id="mbSvg" class="mb-svg${V.modus === 'fp' ? ' fp' : ''}" viewBox="0 0 ${Wd} ${H}" role="img" aria-label="Messfeld: ${Q.length} ${Q.length === 1 ? 'Viereck' : 'Vierecke'}, Ecken ${P.map(p => p.l).join(' ')}">${o}</svg>`;
  }
  /* ---------- Meldung, wenn Maße rechnerisch nicht passen: erscheint nach der Eingabe, nicht beim Tippen ---------- */
  function qsHtml(data, L) {
    if (!V.qsAn) return '';
    const B = befunde(data, L).filter(b => !b.weg); if (!B.length) return '';
    const b = B[0];
    return `<div class="mb-qa" role="alert"><p><b>Rechnerisch wenig sinnvoll.</b> ${esc(b.t)} Vermutlich stimmt ein Maß nicht – bitte prüfen.${B.length > 1 ? ` <span>(${B.length - 1} weitere Meldung${B.length > 2 ? 'en' : ''})</span>` : ''}</p><div class="mb-qab"><button type="button" class="btn btn-light btn-sm" data-mb="qs-fix" data-v="${esc(b.id)}">Korrigieren</button><button type="button" class="btn btn-ghost btn-sm" data-mb="qs-weg" data-v="${esc(b.id)}">Passt so – ausblenden</button></div></div>`;
  }
  function qsZeigen(api) { const e = $('#mbQa'); if (e) e.innerHTML = qsHtml(api.d.data, loese(api.d.data)); }
  /** Eingabe abgeschlossen (Enter, OK, woanders hingetippt): jetzt darf die Meldung kommen. */
  function fertigGetippt(api) { V.qsAn = true; qsZeigen(api); }
  /* ---------- Eingabe direkt im Feld: Maß antippen → kleines Feld darüber ---------- */
  /** Was gerade bearbeitet wird: Beschriftung, Wert, Datenattribut des Eingabefelds. */
  function edInfo(data, L) {
    const e = V.ed, lab = L.lab; if (!e) return null;
    if (e.t === 'm') {
      const q = L.vierecke.find(x => x.id === (V.sel && V.sel.id) && x.kanten.some(k => k.k === e.k)) || L.vierecke.find(x => x.kanten.some(k => k.k === e.k));
      const k = q ? q.kanten.find(x => x.k === e.k) : null, [a, b] = k ? [k.a, k.b] : e.k.split('-');
      return { txt: `${k && k.diag ? 'Diagonale ' : ''}${lab(a)} – ${lab(b)}`, val: obj(data.m)[e.k] || '', attr: ['mbm', e.k] };
    }
    const f = fixpunkte(data).find(x => x.id === e.fid);
    return { txt: `${f ? f.l : '?'} – ${lab(e.pid)}`, val: f ? obj(f.m)[e.pid] || '' : '', attr: ['mbfm', `${e.fid}|${e.pid}`] };
  }
  /** Das nächste noch leere Maß im selben Viereck (rundum, dann Diagonalen) bzw. beim selben Fixpunkt. */
  function naechstes(data, L, e) {
    if (!e) return null;
    if (e.t === 'm') {
      const q = L.vierecke.find(x => x.id === (V.sel && V.sel.id) && x.kanten.some(k => k.k === e.k)) || L.vierecke.find(x => x.kanten.some(k => k.k === e.k)); if (!q) return null;
      const ks = q.kanten.map(k => k.k), i = ks.indexOf(e.k), k = [...ks.slice(i + 1), ...ks.slice(0, i)].find(x => zahl(obj(data.m)[x]) == null);
      return k ? { t: 'm', k } : null;
    }
    const f = fixpunkte(data).find(x => x.id === e.fid); if (!f) return null;
    const ps = Object.keys(obj(f.m)), i = ps.indexOf(e.pid), pid = [...ps.slice(i + 1), ...ps.slice(0, i)].find(x => zahl(f.m[x]) == null);
    return pid ? { t: 'f', fid: e.fid, pid } : null;
  }
  /** Lage des Eingabefelds: über dem Maß (oben am Rand darunter), nie über den Rand hinaus. */
  function edStil() {
    const p = V.ed && V.labPos && V.labPos[edKey(V.ed)], tr = V.tr; if (!p || !tr) return 'display:none';
    const x = clamp(p[0], 96, tr.W - 96), unten = p[1] < 84;
    return `left:${(x / tr.W * 100).toFixed(3)}%;top:${(p[1] / tr.H * 100).toFixed(3)}%;transform:translate(-50%,${unten ? '18px' : 'calc(-100% - 16px)'})`;
  }
  function edHtml(data, L) {
    const i = edInfo(data, L); if (!i) return '';
    const weiter = !!naechstes(data, L, V.ed);
    return `<div class="mb-ed" id="mbEd" style="${edStil()}"><label class="mb-edk" for="mbEdI">${esc(i.txt)}</label><span class="mb-edw"><input id="mbEdI" class="input mb-edi${str(i.val) && zahl(i.val) == null ? ' bad' : ''}" data-${i.attr[0]}="${esc(i.attr[1])}" value="${esc(i.val)}" inputmode="decimal" enterkeyhint="${weiter ? 'next' : 'done'}" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="0,00" maxlength="9" aria-label="${esc(i.txt)} in Metern"><i>m</i></span><button type="button" class="mb-edok" data-mb="ed-ok">OK</button></div>`;
  }
  /** Eingabefeld auf ein anderes Maß umstellen – dasselbe Feld bleibt fokussiert, die Tastatur bleibt offen. */
  function edUmstellen(api) {
    const data = api.d.data, L = loese(data), el = $('#mbEdI'), box = $('#mbEd'), i = edInfo(data, L); if (!el || !box || !i) return;
    delete el.dataset.mbm; delete el.dataset.mbfm; el.dataset[i.attr[0]] = i.attr[1];
    el.value = i.val; el.classList.toggle('bad', !!str(i.val) && zahl(i.val) == null);
    el.setAttribute('enterkeyhint', naechstes(data, L, V.ed) ? 'next' : 'done'); el.setAttribute('aria-label', `${i.txt} in Metern`);
    const k = box.querySelector('.mb-edk'); if (k) k.textContent = i.txt;
    nachziehen(api);
    try { el.select(); } catch (er) { /* egal */ }
  }
  function edZu(api) {
    if (!V.ed) return;
    V.ed = null; const e = $('#mbEd'); if (e) e.remove();
    const b = $('#mbSvgBox'); if (b) b.innerHTML = feldSvg(api.d.data, loese(api.d.data));
    fertigGetippt(api);
  }
  function standText(data, L) {
    const z = zaehle(data, L), nf = L.fix.length, warn = befunde(data, L).filter(b => !b.weg).length;
    return [`${L.vierecke.length} ${L.vierecke.length === 1 ? 'Viereck' : 'Vierecke'}`, `${z.n} von ${z.alle} Maßen`, nf ? `${nf} ${nf === 1 ? 'Fixpunkt' : 'Fixpunkte'}` : 'noch kein Fixpunkt', warn ? `${warn} ${warn === 1 ? 'Meldung' : 'Meldungen'}` : ''].filter(Boolean).join(' · ');
  }
  /** Rückmeldung zum ausgewählten Viereck oder Fixpunkt: { t: Text, c: 'ok' | 'warn' | '' } */
  function selStatus(data, L) {
    const lab = L.lab;
    if (V.sel && V.sel.t === 'f') {
      const f = L.fix.find(x => x.id === V.sel.id); if (!f) return { t: '', c: '' };
      const extra = f.offen.length ? ` Ecke ${f.offen.join(', ')} ist selbst noch nicht bestimmt.` : '';
      if (f.st === 'fehler') return { t: f.msg + extra, c: 'warn' };
      if (f.st === 'offen') return { t: (f.ecken.length ? 'Maße eintragen – ab dem zweiten liegt der Fixpunkt fest.' : 'Ecken antippen, zu denen gemessen wird – zwei genügen, drei geben eine Kontrolle.') + extra, c: '' };
      if (f.st === 'halb') return { t: `Ein Maß – noch eins zu einer anderen Ecke, dann liegt ${f.l} fest.` + extra, c: '' };
      if (f.w != null) return f.w <= TOL ? { t: `Lage aus ${f.nf} Maßen – sie passen rechnerisch zusammen (Abweichung ${cm(f.w)} cm).` + extra, c: 'ok' } : { t: `Lage aus ${f.nf} Maßen – rechnerisch passt eines nicht (${cm(f.w)} cm Abweichung).` + extra, c: 'warn' };
      return { t: `Lage aus zwei Maßen bestimmt.${f.g != null && f.g < 0.34 ? ' Die Bögen schneiden sich flach – ein Maß zu einer Ecke, die seitlich liegt, macht die Lage genauer.' : ''}` + extra, c: f.g != null && f.g < 0.34 ? 'warn' : 'ok' };
    }
    const q = V.sel && L.vierecke.find(x => x.id === V.sel.id); if (!q) return { t: '', c: '' };
    const pr = L.probleme.filter(p => q.c.includes(p.p)).map(p => p.t).join(' ');
    if (q.n < 6) { const f = q.kanten.filter(k => k.v == null).map(k => `${k.diag ? 'Diagonale ' : ''}${lab(k.a)}–${lab(k.b)}`); return { t: `${q.n} von 6 Maßen – noch offen: ${f.join(', ')}.${pr ? ' ' + pr : ''}`, c: pr ? 'warn' : '' }; }
    if (q.w == null) return { t: 'Diese sechs Maße ergeben kein Viereck – Komma, Reihenfolge der Ecken oder ein Zahlendreher?', c: 'warn' };
    if (q.st === 'ok') return { t: `Kontrolle: Die Maße passen rechnerisch zusammen (Abweichung ${cm(q.w)} cm, erlaubt sind 15 cm).${pr ? ' ' + pr : ''}`, c: pr ? 'warn' : 'ok' };
    return { t: `Rechnerisch passt das nicht: Die zweite Diagonale weicht ${cm(q.w)} cm ab – eines der sechs Maße stimmt vermutlich nicht.`, c: 'warn' };
  }
  const zeile = (attr, lab, val, note) => `<label class="mb-m"><span class="mb-k">${esc(lab)}${note ? `<small>${esc(note)}</small>` : ''}</span><span class="mb-iw"><input class="input mb-i${str(val) && zahl(val) == null ? ' bad' : ''}" ${attr} value="${esc(val || '')}" inputmode="decimal" enterkeyhint="next" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="0,00" maxlength="9" aria-label="${esc(lab)} in Metern"><i>m</i></span></label>`;
  function selHtml(data, L) {
    const lab = L.lab, st = selStatus(data, L);
    if (V.sel && V.sel.t === 'f') {
      const f = fixpunkte(data).find(x => x.id === V.sel.id); if (!f) return '';
      const ecken = Object.keys(obj(f.m)).filter(pid => punkte(data).some(p => p.id === pid));
      return `<div class="mb-ph"><b>Fixpunkt ${esc(f.l)}</b><span></span><button type="button" class="link danger" data-mb="del-f">Entfernen</button></div>
        <label class="w-lbl" for="mbFt">Was ist es?</label>
        <input class="input" id="mbFt" data-mbft="${f.id}" value="${esc(f.t || '')}" placeholder="z. B. Laternenmast vor Haus Nr. 12" autocomplete="off" autocapitalize="sentences" maxlength="80">
        <div class="w-chips mb-namen">${NAMEN.map(n => `<button type="button" class="chip" data-mb="fname" data-v="${esc(n)}" aria-pressed="${String(str(f.t) === n)}">${esc(n)}</button>`).join('')}</div>
        <span class="mb-gl">Gemessen zu Ecke</span>
        <div class="w-chips mb-ek">${punkte(data).map(p => `<button type="button" class="chip" data-mb="fecke" data-v="${p.id}" aria-pressed="${String(ecken.includes(p.id))}">${esc(p.l)}</button>`).join('')}</div>
        ${ecken.length ? `<div class="mb-ms">${ecken.map(pid => zeile(`data-mbfm="${f.id}|${pid}"`, `${f.l} – ${lab(pid)}`, obj(f.m)[pid])).join('')}</div>` : ''}
        <p class="mb-st ${st.c}" id="mbQs">${esc(st.t)}</p>`;
    }
    const q = V.sel && L.vierecke.find(x => x.id === V.sel.id); if (!q) return '';
    const andere = k => { const n = L.vierecke.filter(x => x.id !== q.id && x.kanten.some(y => !y.diag && y.k === k.k)).map(x => x.nr); return n.length ? `auch Viereck ${n.join(', ')}` : ''; };
    const reihe = k => zeile(`data-mbm="${k.k}"`, `${lab(k.a)} – ${lab(k.b)}`, obj(data.m)[k.k], k.diag ? '' : andere(k));
    return `<div class="mb-ph"><b>Viereck ${q.nr}</b><span>${q.c.map(lab).join(' · ')}</span>${L.vierecke.length > 1 ? '<button type="button" class="link danger" data-mb="del-q">Entfernen</button>' : ''}</div>
      <span class="mb-gl">Rundum, von Ecke zu Ecke</span>
      <div class="mb-ms">${q.kanten.filter(k => !k.diag).map(reihe).join('')}</div>
      <span class="mb-gl">Diagonalen</span>
      <div class="mb-ms">${q.kanten.filter(k => k.diag).map(reihe).join('')}</div>
      <p class="mb-st ${st.c}" id="mbQs">${esc(st.t)}</p>`;
  }
  /** Platzhalter für die Unfallzeit: Datum und Uhrzeit des Einsatzes, sonst das Format. */
  function zeitVorschlag(data) {
    const e = obj(data.einsatz), m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(e.datum));
    return m ? `z. B. ${m[3]}.${m[2]}.${m[1]}${str(e.zeit) ? ', ' + str(e.zeit) : ''}` : 'TT.MM.JJJJ, hh:mm';
  }
  function kopfHtml(data) {
    const K = obj(data.kopf), f = (k, l, ph) => `<label class="mb-kf"><span class="w-lbl">${esc(l)}</span><input class="input" data-mbk="${k}" value="${esc(K[k] || '')}" placeholder="${esc(ph)}" autocomplete="off" maxlength="120"></label>`;
    return `<details class="mb-det"${V.kopf ? ' open' : ''}><summary data-mb="kopf">Blattkopf <small>Unfallort, AZ, Unfallzeit, gefertigt von</small></summary>
      <div class="mb-kg">${f('ort', 'Unfallort', 'Straße, Hausnummer, Ort')}${f('az', 'AZ', 'Aktenzeichen')}${f('zeit', 'Unfallzeit', zeitVorschlag(data))}${f('von', 'gefertigt von', V.von || 'Name')}</div></details>`;
  }
  function a4Info(B) {
    return `${B.o === 'quer' ? 'Querformat' : 'Hochformat'} · Maßstab 1:${B.N} · 1 cm auf dem Blatt = ${fm(B.N / 100)} m.${B.off ? ' Die Zeichnung steht um 90° gedreht, so wird sie am größten.' : ''}${B.zuGross ? ' Der gewählte Maßstab passt nicht aufs Blatt – es gilt der größtmögliche.' : ''} Beim Drucken „Tatsächliche Größe“ (100 %) wählen – die Maßstabsleiste zeigt, ob es stimmt.`;
  }
  function mstChips(data, B) {
    const m = Math.round(+data.mst || 0), wahl = NICE.filter(n => n > B.auto).slice(0, 3);
    return `<button type="button" class="chip" data-mb="mst" data-v="0" aria-pressed="${String(!m || B.zuGross)}">Größtmöglich · 1:${B.auto}</button>${wahl.map(n => `<button type="button" class="chip" data-mb="mst" data-v="${n}" aria-pressed="${String(m === n && !B.zuGross)}">1:${n}</button>`).join('')}<button type="button" class="chip" data-mb="bw" aria-pressed="${String(!!data.blattWie)}">Ausrichtung wie am Bildschirm</button>`;
  }
  function a4Html(data, L) {
    const B = blatt(data, { L, von: V.von });
    return `<span class="w-lbl">A4-Blatt</span>
      <div class="w-chips mb-mst" id="mbMst">${mstChips(data, B)}</div>
      <div class="mb-a4" id="mbA4">${svgVon(B, 'class="mb-page" role="img" aria-label="Vorschau des A4-Blatts"')}</div>
      <p class="w-hint mb-a4i" id="mbA4i">${esc(a4Info(B))}</p>
      <div class="mb-tools"><button type="button" class="btn btn-ghost" data-mb="pdfs">PDF speichern</button></div>`;
  }
  function render(d, api) {
    if (V.id !== d.id) open(d);
    if (!d.data || typeof d.data !== 'object') d.data = {};
    if (!d.data.init || !vierecke(d.data).length) { Object.assign(d.data, neu()); api.persist(false); }   // Einsatzdatum und Blattkopf bleiben
    const data = d.data, L = loese(data), me = (api.team() || [])[0];
    V.von = me ? [str(me.rank), str(me.name)].filter(Boolean).join(' ') : '';
    if (!gibt(data, V.sel)) V.sel = { t: 'q', id: vierecke(data)[0].id };
    if (V.ed && (V.modus || (V.ed.t === 'm' ? !L.vierecke.some(q => q.kanten.some(k => k.k === V.ed.k)) : !L.fix.some(f => f.id === V.ed.fid && f.ecken.includes(V.ed.pid))))) V.ed = null;
    const chip = (a, on, l) => `<button type="button" class="chip" data-mb="${a}" aria-pressed="${String(!!on)}">${esc(l)}</button>`;
    const hin = V.modus === 'anf' ? 'Freie Kante antippen (+) – dort wird das neue Viereck angesetzt.' : V.modus === 'fp' ? 'Ungefähr dorthin tippen, wo der Fixpunkt liegt – zum Beispiel ein Laternenmast oder eine Hausecke.' : V.sel.t === 'f' ? 'Ecken antippen, zu denen vom Fixpunkt aus gemessen wurde – dann das Maß an der Linie antippen.' : 'Maß an einer Linie antippen, um es einzugeben.';
    return `${api.kopf({ titel: 'Monobild-Messblatt', lead: 'Jedes Viereck rundum von Ecke zu Ecke und über beide Diagonalen messen. Weitere Vierecke an eine freie Kante anfügen, Fixpunkt ungefähr antippen und zu zwei Ecken messen.' })}
      <div class="w-grid sd-grid mb">
        <div class="w-q" data-q="feld">
          <div class="w-chips mb-bar">${chip('anf', V.modus === 'anf', '+ Viereck')}${chip('fp', V.modus === 'fp', '+ Fixpunkt')}${chip('rot', false, 'Drehen')}${chip('sp', !!data.sp, 'Spiegeln')}</div>
          <p class="mb-hin" id="mbHin"${hin ? '' : ' hidden'}>${esc(hin)}</p>
          <div class="mb-feld" id="mbFeld"><div id="mbSvgBox">${feldSvg(data, L)}</div>${edHtml(data, L)}</div>
          <div id="mbQa">${qsHtml(data, L)}</div>
          <p class="mb-stand" id="mbStand">${esc(standText(data, L))}</p>
        </div>
        <div class="w-q mb-sel" data-q="sel" id="mbSel">${selHtml(data, L)}</div>
        <div class="w-q" data-q="kopf">${kopfHtml(data)}</div>
        <div class="w-q" data-q="a4">${a4Html(data, L)}</div>
      </div>
      ${api.fein({ mehr: '<button type="button" class="link" data-mb="reset">Feld neu beginnen</button>' })}
      ${api.fuss({ weiter: false, back: { label: 'Maße kopieren', plain: true, attr: 'data-mb="kopie"' }, next: { label: 'PDF teilen', attr: 'data-mb="pdf"' } })}`;
  }
  /** Nach dem Zeichnen: ist ein Maß angetippt, bekommt sein Eingabefeld den Fokus (noch im Tipp – so öffnet iOS die Tastatur). */
  function mounted(host) {
    const el = V.ed && host.querySelector('#mbEdI');
    if (el) { el.focus({ preventScroll: true }); try { el.select(); } catch (e) { /* egal */ } }
  }
  /** Nach einer Eingabe: Feld, Stand und Rückmeldung neu – die Eingabefelder bleiben stehen (Tastatur bleibt offen). */
  function nachziehen(api) {
    const data = api.d.data, L = loese(data);
    const f = $('#mbSvgBox'); if (f) f.innerHTML = feldSvg(data, L);
    const ed = $('#mbEd'); if (ed) ed.setAttribute('style', edStil());
    const s = $('#mbStand'); if (s) s.textContent = standText(data, L);
    const q = $('#mbQs'); if (q) { const st = selStatus(data, L); q.className = 'mb-st ' + st.c; q.textContent = st.t; }
    clearTimeout(V.a4t);
    V.a4t = setTimeout(() => {
      const a = $('#mbA4'); if (!a) return;
      const B = blatt(api.d.data, { von: V.von }); a.innerHTML = svgVon(B, 'class="mb-page" role="img" aria-label="Vorschau des A4-Blatts"');
      const i = $('#mbA4i'); if (i) i.textContent = a4Info(B);
      const c = $('#mbMst'); if (c) c.innerHTML = mstChips(api.d.data, B);
    }, 160);
  }
  function svgPunkt(e, svg, data) {
    const r = svg.getBoundingClientRect(), tr = V.tr; if (!tr || !r.width) return [0, 0];
    const px = (e.clientX - r.left) * tr.W / r.width, py = (e.clientY - r.top) * tr.H / r.height;
    return ansicht(data).b([(px - tr.ox) / tr.s, (py - tr.oy) / tr.s]);
  }
  function dateiname(data) {
    const K = obj(data.kopf), d = new Date(), z = n => String(n).padStart(2, '0');
    const zus = (str(K.az) || `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`).replace(/[^\p{L}\p{N} ._-]+/gu, '-').replace(/\s+/g, ' ').slice(0, 60).trim();
    return `Monobild-Messblatt ${zus}.pdf`;
  }
  function pdfDatei(data) {
    const B = blatt(data, { von: V.von });
    return new File([pdfVon(B, 'Monobild-Messblatt')], dateiname(data), { type: 'application/pdf' });
  }
  async function pdfRaus(api, teilen) {
    let file = null;
    try { file = pdfDatei(api.d.data); } catch (e) { api.toast('PDF konnte nicht erzeugt werden.'); return; }
    if (teilen && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Monobild-Messblatt' }); return; } catch (er) { if (er && er.name === 'AbortError') return; }
    }
    const u = URL.createObjectURL(file), a = document.createElement('a'); a.href = u; a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
    if (teilen) api.toast('Teilen nicht möglich – PDF wurde gespeichert');
  }
  function click(e, api) {
    const t = e.target; if (!t || !t.closest || !t.closest('#wMain')) return false;
    const d = api.d, data = d.data;
    if (t.closest('#mbEd')) { if (t.closest('[data-mb="ed-ok"]')) edZu(api); return true; }
    if (V.ed) edZu(api);   // woanders hingetippt: Eingabe im Feld schließt (der Wert ist schon gespeichert)
    else if (!V.qsAn) fertigGetippt(api);
    const alt = () => JSON.stringify(data);
    const zurueck = s => () => { for (const k of Object.keys(d.data)) delete d.data[k]; Object.assign(d.data, JSON.parse(s)); V.modus = null; api.touch(d); api.render(); };
    const fertig = (full = true) => { api.persist(full); api.render(); };
    const b = t.closest('[data-mb]');
    if (b) {
      const a = b.dataset.mb;
      switch (a) {
        case 'anf': V.modus = V.modus === 'anf' ? null : 'anf'; api.render(); return true;
        case 'fp': V.modus = V.modus === 'fp' ? null : 'fp'; api.render(); return true;
        case 'rot': data.rot = ((Math.round((+data.rot || 0) / 90) * 90) + 90) % 360; if (!data.rot) delete data.rot; fertig(); return true;
        case 'sp': if (data.sp) delete data.sp; else data.sp = true; fertig(); return true;
        case 'kopf': V.kopf = !V.kopf; return false;   // <details> klappt selbst auf
        case 'mst': { const n = Math.round(+b.dataset.v || 0); if (n > 0) data.mst = n; else delete data.mst; fertig(); return true; }
        case 'bw': if (data.blattWie) delete data.blattWie; else data.blattWie = true; fertig(); return true;
        case 'del-q': {
          const s = alt(), q = vierecke(data).find(x => x.id === V.sel.id), nr = q ? vierecke(data).indexOf(q) + 1 : 0, r = entfernen(data, V.sel.id);
          if (r.fehler) { api.toast(r.fehler); return true; }
          V.sel = null; fertig(); api.toast(`Viereck ${nr} entfernt`, { action: { label: 'Rückgängig', fn: zurueck(s) } }); return true;
        }
        case 'del-f': {
          const s = alt(), f = fixpunkte(data).find(x => x.id === V.sel.id); if (!f) return true;
          data.f = fixpunkte(data).filter(x => x.id !== f.id); V.sel = null; fertig();
          api.toast(`Fixpunkt ${f.l} entfernt`, { action: { label: 'Rückgängig', fn: zurueck(s) } }); return true;
        }
        case 'fname': { const f = fixpunkte(data).find(x => x.id === (V.sel && V.sel.id)); if (f) { f.t = b.dataset.v; fertig(false); } return true; }
        case 'fecke': return fixEcke(api, b.dataset.v);
        case 'pdf': pdfRaus(api, true); return true;
        case 'pdfs': pdfRaus(api, false); return true;
        case 'kopie': api.copy(plain(data), b); return true;
        case 'qs-weg': {
          const x = befunde(data).find(y => y.id === b.dataset.v); if (!x) { qsZeigen(api); return true; }
          data.qs = obj(data.qs); data.qs[x.id] = x.sig; api.persist(true); qsZeigen(api);
          const s2 = $('#mbStand'); if (s2) s2.textContent = standText(data, loese(data));
          api.toast('Meldung ausgeblendet – sie kommt wieder, wenn sich eines dieser Maße ändert'); return true;
        }
        case 'qs-fix': {
          const x = befunde(data).find(y => y.id === b.dataset.v); if (!x || !x.ed) return true;
          const L = loese(data);
          if (x.ed.t === 'm') {
            const q = x.ed.q || (L.vierecke.find(v => v.kanten.some(k => k.k === x.ed.k)) || {}).id, lq = L.vierecke.find(v => v.id === q);
            const k = V.letzt && lq && lq.kanten.some(y => y.k === V.letzt) ? V.letzt : x.ed.k;
            if (q) V.sel = { t: 'q', id: q }; V.ed = { t: 'm', k };
          } else { V.sel = { t: 'f', id: x.ed.fid }; V.ed = { t: 'f', fid: x.ed.fid, pid: x.ed.pid }; }
          V.modus = null; api.render(); return true;
        }
        case 'reset': {
          const s = alt();
          for (const x of ['p', 'q', 'm', 'f', 'rot', 'sp', 'mst', 'qs', 'blattWie']) delete data[x]; Object.assign(data, neu());
          V.sel = null; V.modus = null; fertig(); api.toast('Feld neu begonnen', { action: { label: 'Rückgängig', fn: zurueck(s) } }); return true;
        }
        default: return false;
      }
    }
    const svg = t.closest('#mbSvg'); if (!svg) return false;
    const h = t.closest('[data-mbe]');
    if (h) {
      const s = alt(), [x, y] = h.dataset.mbe.split('-'), r = anfuegen(data, x, y);
      if (r.fehler) { api.toast(r.fehler); return true; }
      V.modus = null; V.sel = { t: 'q', id: r.q }; fertig();
      const L = loese(data), q = L.vierecke.find(v => v.id === r.q);
      api.toast(`Viereck ${r.nr} angefügt${q ? ` (${q.c.map(L.lab).join(' ')})` : ''}`, { action: { label: 'Rückgängig', fn: zurueck(s) } });
      return true;
    }
    if (V.modus === 'fp') {
      const s = alt(), f = fixNeu(data, svgPunkt(e, svg, data));
      V.modus = null; V.sel = { t: 'f', id: f.id }; fertig();
      api.toast(`Fixpunkt ${f.l} gesetzt – jetzt die Ecken antippen, zu denen gemessen wird`, { action: { label: 'Rückgängig', fn: zurueck(s) } });
      return true;
    }
    const le = t.closest('[data-mbed]');
    if (le) {
      const k = le.dataset.mbed, Q = vierecke(data).filter(q => seiten(q.c).concat(diagonalen(q.c)).some(([a, b]) => paar(a, b) === k));
      if (!(V.sel && V.sel.t === 'q' && Q.some(q => q.id === V.sel.id)) && Q.length) V.sel = { t: 'q', id: Q[0].id };
      V.ed = { t: 'm', k }; api.render(); return true;
    }
    const lf = t.closest('[data-mbedf]');
    if (lf) { const [fid, pid] = lf.dataset.mbedf.split('|'); V.sel = { t: 'f', id: fid }; V.ed = { t: 'f', fid, pid }; api.render(); return true; }
    const pe = t.closest('[data-mbp]');
    if (pe && V.sel && V.sel.t === 'f') return fixEcke(api, pe.dataset.mbp);
    const fe = t.closest('[data-mbf]'); if (fe) { V.sel = { t: 'f', id: fe.dataset.mbf }; api.render(); return true; }
    const qe = t.closest('[data-mbq]'); if (qe) { V.sel = { t: 'q', id: qe.dataset.mbq }; api.render(); return true; }
    if (pe) {
      const Q = vierecke(data).filter(q => q.c.includes(pe.dataset.mbp));
      if (Q.length && !(V.sel && V.sel.t === 'q' && Q.some(q => q.id === V.sel.id))) { V.sel = { t: 'q', id: Q[0].id }; api.render(); }
      return true;
    }
    return true;
  }
  /** Ecke beim ausgewählten Fixpunkt an- oder abwählen (angewählt: Eingabe öffnet sich). */
  function fixEcke(api, pid) {
    const data = api.d.data, f = fixpunkte(data).find(x => x.id === (V.sel && V.sel.id)); if (!f || !punkte(data).some(p => p.id === pid)) return true;
    f.m = obj(f.m);
    if (pid in f.m) {
      const s = JSON.stringify(data), v = str(f.m[pid]); delete f.m[pid]; api.persist(true); api.render();
      if (v) api.toast(`Maß zu ${(punkte(data).find(p => p.id === pid) || {}).l} entfernt`, { action: { label: 'Rückgängig', fn: () => { for (const k of Object.keys(api.d.data)) delete api.d.data[k]; Object.assign(api.d.data, JSON.parse(s)); api.touch(api.d); api.render(); } } });
    } else { f.m[pid] = ''; V.ed = { t: 'f', fid: f.id, pid }; api.persist(true); api.render(); }
    return true;
  }
  /** Dasselbe Maß steht im Feld und in der Liste darunter: beide zeigen denselben Wert. */
  function zwilling(el, sel) {
    const bad = !!str(el.value) && zahl(el.value) == null;
    for (const x of document.querySelectorAll(`#wMain ${sel}`)) { if (x !== el) x.value = el.value; x.classList.toggle('bad', bad); }
  }
  /** Während getippt wird, schweigt die Prüfung – „7“ auf dem Weg zu „7,32“ ist kein Fehler. */
  function tippt() { if (V.qsAn) { V.qsAn = false; const e = $('#mbQa'); if (e) e.innerHTML = ''; } }
  /** Feld verlassen (Liste unter der Zeichnung): Eingabe abgeschlossen. */
  function change(e, api) {
    const el = e.target; if (!el || !el.matches || !el.matches('#wMain .mb input.mb-i, #wMain .mb input.mb-edi')) return false;
    fertigGetippt(api); return true;
  }
  function input(e, api) {
    const el = e.target; if (!el || !el.closest || !el.closest('#wMain .mb') || !el.dataset) return false;
    const data = api.d.data, ds = el.dataset, v = el.value;
    if (ds.mbm) {
      data.m = obj(data.m); if (str(v)) data.m[ds.mbm] = v.slice(0, 12); else delete data.m[ds.mbm];
      V.letzt = ds.mbm; tippt();
      zwilling(el, `[data-mbm="${ds.mbm}"]`); api.persist(false); nachziehen(api); return true;
    }
    if (ds.mbfm) {
      const [fid, pid] = ds.mbfm.split('|'), f = fixpunkte(data).find(x => x.id === fid); if (!f) return true;
      f.m = obj(f.m); f.m[pid] = v.slice(0, 12); tippt();
      zwilling(el, `[data-mbfm="${ds.mbfm}"]`); api.persist(false); nachziehen(api); return true;
    }
    if (ds.mbft) {
      const f = fixpunkte(data).find(x => x.id === ds.mbft); if (!f) return true;
      f.t = v.slice(0, 80); api.persist(false); nachziehen(api);
      for (const c of document.querySelectorAll('#mbSel [data-mb="fname"]')) c.setAttribute('aria-pressed', String(str(v) === c.dataset.v));
      return true;
    }
    if (ds.mbk) { data.kopf = obj(data.kopf); if (str(v)) data.kopf[ds.mbk] = v.slice(0, 120); else delete data.kopf[ds.mbk]; api.persist(false); nachziehen(api); return true; }
    return false;
  }
  /** Enter springt zum nächsten leeren Maß – so lässt sich ein Viereck rundum eintippen. */
  function keydown(e, api) {
    const el = e.target;
    if (e.key === 'Enter' && el && el.id === 'mbEdI') {
      e.preventDefault();
      const n = naechstes(api.d.data, loese(api.d.data), V.ed);
      if (n) { V.ed = n; edUmstellen(api); fertigGetippt(api); } else { el.blur(); edZu(api); }
      return true;
    }
    if (e.key === 'Escape' && el && el.id === 'mbEdI') { e.preventDefault(); el.blur(); edZu(api); return true; }
    if (e.key !== 'Enter' || !el || !el.matches || !el.matches('#wMain .mb input.mb-i')) return false;
    e.preventDefault(); fertigGetippt(api);
    const all = [...document.querySelectorAll('#mbSel input.mb-i')], i = all.indexOf(el), rest = all.slice(i + 1);
    const n = rest.find(x => !str(x.value)) || rest[0];
    if (n) n.focus(); else el.blur();
    return true;
  }
  function submit() { const b = $('#wMain .fo-nav .fo-next'); if (b) b.click(); }

  /* ---------- Baustein ---------- */
  const title = data => ['Monobild', str(obj(data && data.kopf).ort) || null, str(obj(data && data.kopf).az) || null].filter(Boolean).join(' · ');
  function subtitle(data) {
    const L = loese(data || {}), z = zaehle(data || {}, L), nf = L.fix.length;
    return `${L.vierecke.length} ${L.vierecke.length === 1 ? 'Viereck' : 'Vierecke'} · ${z.n}/${z.alle} Maße · ${nf ? `${nf} ${nf === 1 ? 'Fixpunkt' : 'Fixpunkte'}` : 'kein Fixpunkt'}`;
  }
  const pill = data => { const n = offen(data || {}).length; return n ? `${n} offen` : 'fertig'; };

  root.WMono = Object.freeze({
    id: 'mono', name: 'Monobild-Messblatt', short: 'Monobild', kurz: 'MB',
    desc: 'Messfeld aus Vierecken (rundum und beide Diagonalen), Fixpunkte, maßstabsgetreues A4-Blatt als PDF',
    intro: 'Vierecke messen und anfügen · Fixpunkte antippen · A4 im Maßstab als PDF',
    labels: { newBtn: 'Monobild-Messblatt', bericht: 'Maße' },
    steps: [],
    title, subtitle, pill, plain, offen,
    text: data => [['', 'Monobild-Messblatt', plain(data), '']],
    preview: () => '', kurzText: () => '', fahndung: () => '', personalien: () => '',
    screen: { open, render, mounted, click, input, change, keydown, submit, key }
  });
})(typeof window !== 'undefined' ? window : globalThis);
