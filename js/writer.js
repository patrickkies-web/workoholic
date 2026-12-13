/*
 * Workoholic · Bereich „Schriftliche Arbeiten“
 * ---------------------------------------------------------------
 * Vorgangsliste + Aufnahme-Assistent (Schritt für Schritt) + fertiger Bericht.
 * Speichert ausschließlich über WBridge in den verschlüsselten Tresor (AES-256-GCM),
 * nie in localStorage/sessionStorage, nie an einen Server. Module liefern Fragen und Text
 * (z. B. js/vuf.js); dieser Teil kennt nur Feldtypen und zeichnet sie.
 */
(() => {
  'use strict';
  const W = () => window.WBridge;
  const MODULES = {};
  // Reihenfolge = Reihenfolge der Kacheln: zuerst der Vorgang aus Abschnitten, gleich danach die Zusatzbausteine (legen einen
  // Vorgang an und öffnen dort ihr Untermenü); die Eintreffsituation direkt nach „Allgemeines“. Personenbeschreibung,
  // Fahrzeugbeschreibung und Maßnahmen haben keine eigene Kachel – sie entstehen über die Zusatzbausteine.
  for (const m of [window.WVorgang, window.WZusatz, window.WDok, window.WVUF, window.WMono, window.WVermisst, window.WHGV, window.WGPB, window.WHG, window.WAnzeige, window.WEin, window.WUnfallort, window.WFEB, window.WSKZ, window.WSchild, window.WGEW, window.WPsychKG, window.WBP, window.WPB, window.WFZ, window.WMass]) if (m) MODULES[m.id] = m;
  /** Vorgang aus mehreren Abschnitten (js/vorgang.js): Reihenfolge, Kontext-Matrix, Gesamttext. */
  const VG = window.WVorgang ? window.WVorgang.core : null;
  if (window.WVorgang) window.WVorgang.bind({ find: id => (W() && W().unlocked() ? W().find(id) : null), modules: MODULES });
  /** Der Vorgang, in dem dieser Vorgangsteil als Abschnitt steckt (oder null). */
  const vgOf = d => (VG && d && d.type !== 'vorgang' && W() && W().unlocked() ? VG.containerOf(W().docs(), d.id) : null);
  /** Module, die man direkt neu anlegen kann (der FE-Bericht entsteht nur aus der FE-Prüfung). */
  const creatable = () => Object.values(MODULES).filter(m => !m.noNew);
  /** Beschriftungen je Modul (m.labels), sonst die der Verkehrsunfallflucht. */
  const lab = (m, k, def) => (m && m.labels && m.labels[k]) || def;
  /** Zusätzliche Reiter eines Moduls im Ergebnis (m.extraTabs: [{k, l, when?, hint?, text}]). */
  const extraTabs = (m, data) => ((m && m.extraTabs) || []).filter(t => !t.when || t.when(data));

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const todayKey = (off = 0) => { const d = new Date(); d.setDate(d.getDate() + off); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const nowHM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const has = v => v != null && String(v).trim() !== '';
  const fmtWhen = t => { const d = new Date(t), n = new Date(); const same = d.toDateString() === n.toDateString(); return (same ? 'heute' : `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.`) + ` ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const stable = v => { if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']'; if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}'; return JSON.stringify(v ?? null); };
  const getP = (o, path) => path.split('.').reduce((a, k) => (a && typeof a === 'object' ? a[k] : undefined), o);
  function setP(o, path, v) {
    const ks = path.split('.'); let cur = o;
    for (let i = 0; i < ks.length - 1; i++) { const k = ks[i]; if (!cur[k] || typeof cur[k] !== 'object') cur[k] = /^\d+$/.test(ks[i + 1]) ? [] : {}; cur = cur[k]; }
    const last = ks[ks.length - 1];
    if (v === undefined || v === null || v === '') delete cur[last]; else cur[last] = v;
  }

  /* ======================= Zustand ======================= */
  const U = { view: 'list', id: null, step: 0, tab: 'bericht', lastJson: '', vis: [], moreParts: {}, carView: {}, carZug: '', carWeg: [] }; // carView: Ansicht der Fahrzeugskizze je Feld · carZug: Feld, in dem gerade ein Verlauf über mehrere Teile erfasst wird · carWeg: die Teile dieses Verlaufs
  try { const s = JSON.parse(sessionStorage.getItem('workoholic:writer') || 'null'); if (s && typeof s === 'object') { U.view = s.view === 'result' ? 'result' : s.view === 'wizard' ? 'wizard' : 'list'; U.id = s.id || null; if (Number.isInteger(s.step) && s.step > 0) U.step = s.step; } } catch (e) { /* egal */ }
  // Auch die Folie merken: Nach dem Entsperren (die App lädt dabei neu) geht der Vorgang dort wieder auf, wo man war
  const remember = () => { try { sessionStorage.setItem('workoholic:writer', JSON.stringify({ view: U.view, id: U.id, step: U.step })); } catch (e) { /* egal */ } };
  const doc = () => (U.id ? W().find(U.id) : null);
  const mod = d => (d && MODULES[d.type]) || null;
  const visibleSteps = (m, d) => m.steps.filter(s => !s.when || s.when(d));
  /** Module mit eigener Maske (m.screen, z. B. Schilderungen) bekommen eine schmale Schnittstelle: speichern, zeichnen, kopieren. */
  const screenApi = d => ({
    d, persist, render: renderMain, copy: (t, btn) => copy(t, btn), list: toList, team: () => ((W() && W().team && W().team()) || []), docs: () => ((W() && W().docs()) || []), toast: (t, o) => W().toast(t, o), ask: o => W().ask(o), mobile: () => !!(W() && W().mobile && W().mobile()),
    /* Vorgang aus Abschnitten: Kontext aus den anderen Abschnitten (null = steht für sich), Abschnitte anlegen, öffnen, löschen */
    ctx: () => { const vg = vgOf(d); return vg ? VG.kontext(vg.data, d) : null; },
    /* Folien-Rahmen: überall derselbe Kopf und Fuß; danach = wohin es nach dem fertigen Abschnitt geht; fein = leise Zeile am Ende */
    kopf: o => kopf(d, o), fuss, danach: () => danach(d), fein: o => fein(d, o),
    open: id => open(id), create: (type, preset) => createDoc(type, preset), touch: x => { if (x) W().touch(x, false); },
    /* Ein Formularfeld wie im Schreibbereich (z. B. die Anschrift mit Straßenvorschlägen wie in „Allgemeines“) – Eingaben
       laufen über die gewohnte Behandlung (data-k, data-set) und landen in d.data unter f.k */
    feld: f => fieldHtml(f, d.data),
    removeDocs: ids => { const snap = W().snapshot(); for (const id of ids) W().remove(id); return snap; }
  });
  /** Zurück: aus einem Abschnitt in seinen Vorgang, sonst in die Vorgangsliste. */
  function toList() {
    const vg = vgOf(doc());
    if (vg) { open(vg.id); return; }
    U.view = 'list'; U.id = null; renderMain(); renderList();
  }
  /** Aus einem einzelnen Abschnitt einen Vorgang machen: der Abschnitt wird sein erster Teil, weitere kommen in der Übersicht dazu. */
  function combine() {
    const d = doc(); if (!d || !VG || !VG.MATRIX[d.type] || vgOf(d)) return;
    const vg = createDoc('vorgang', { einsatz: JSON.parse(JSON.stringify((d.data && d.data.einsatz) || {})) });
    if (!vg) { W().toast('Vorgang konnte nicht angelegt werden.'); return; }
    vg.data.teile = [{ id: d.id }];
    vg.title = (window.WVorgang.title(vg.data) || '').slice(0, 120);
    W().touch(vg, true);
    open(vg.id);
    W().toast('Vorgang angelegt – jetzt weitere Abschnitte antippen.');
  }
  /**
   * Personen- oder Fahrzeugbeschreibung aus einem Schritt heraus aufnehmen (z. B. bei einer Zeugin der Unfallflucht): Der
   * Vorgangsteil wird – falls nötig – zum Vorgang, der Zusatzbaustein reiht sich dort ein und öffnet sich.
   *   o.von  wer beschreibt – dann entsteht eine neue Beschreibung mit diesem Namen (hat die Person schon eine, öffnet die)
   *   o.an   Pfad der Liste von Kennungen, in die die neue Beschreibung eingetragen wird – so steht sie gleich bei der Person
   * „Weiter“ im Zusatzbaustein führt zurück, und zwar an dieselbe Stelle (data.wzur = Kennung des Schritts).
   */
  function zusatzAuf(type, o = {}) {
    const d = doc(), m = mod(d);
    if (!d || !m || !VG || !VG.MATRIX[d.type] || !MODULES[type] || !VG.MATRIX[type]) return;
    let vg = vgOf(d), neuVg = false, vorbelegt = false;
    if (!vg) {
      vg = createDoc('vorgang', { einsatz: JSON.parse(JSON.stringify((d.data && d.data.einsatz) || {})) });
      if (!vg) { W().toast('Vorgang konnte nicht angelegt werden.'); return; }
      vg.data.teile = [{ id: d.id }]; neuVg = true;
    }
    const t = VG.teile(vg.data).find(x => x.doc.type === type);
    const nd = t ? t.doc : VG.addTeil({ d: vg, create: (ty, pre) => createDoc(ty, pre) }, type);
    if (!nd) { W().toast('Baustein konnte nicht angelegt werden.'); return; }
    if (!nd.data || typeof nd.data !== 'object') nd.data = {};
    // Die Art (Verkehr) gleich mitgeben – sonst legt die Beschreibung ihre Bezeichnung („Täter“) fest, bevor sie die Art kennt
    const kx = VG.kontext(vg.data, nd); if (kx.art && !nd.data.art) nd.data.art = kx.art;
    const feld = type === 'fz' ? 'fz' : 'pb';
    const L = Array.isArray(nd.data[feld]) ? nd.data[feld] : (nd.data[feld] = []);
    const bei = has(o.an) ? (Array.isArray(getP(d.data, o.an)) ? getP(d.data, o.an) : []) : [];
    const schon = bei.find(id => L.some(x => x && x.id === id));
    if (schon) nd.data.auf = schon;
    else if (has(o.von) || has(o.an)) {
      let id; do { id = (feld === 'fz' ? 'f' : 'b') + Math.random().toString(36).slice(2, 8); } while (L.some(x => x && x.id === id));
      const b = { id }; if (has(o.von)) b.von = String(o.von).trim();
      const vorn = L.find(x => x && x.form); if (vorn) b.form = vorn.form; // dieselbe Darstellung wie die übrigen
      if (o.vor && typeof m.zusatzVor === 'function') { let vor = null; try { vor = m.zusatzVor(type, d.data); } catch (e) { vor = null; } if (vor && typeof vor === 'object') { Object.assign(b, vor, { id }); if (has(o.von)) b.von = String(o.von).trim(); vorbelegt = true; } }
      L.push(b); nd.data.auf = id;
      if (has(o.an)) setP(d.data, o.an, [...bei, id]);
    } else if (!L.length && typeof m.zusatzVor === 'function') {
      // Noch keine Beschreibung und keine Person, die beschreibt: Was der Schritt schon weiß (z. B. die Eckdaten des flüchtigen
      // Fahrzeugs), steht gleich drin – die Abfrage beginnt beim ersten Punkt, der noch offen ist
      let vor = null; try { vor = m.zusatzVor(type, d.data); } catch (e) { vor = null; }
      if (vor && typeof vor === 'object' && Object.keys(vor).length) { const id = (feld === 'fz' ? 'f' : 'b') + Math.random().toString(36).slice(2, 8); L.push({ id, ...vor }); nd.data.auf = id; vorbelegt = true; }
    }
    if (nd.status === 'fertig') nd.status = 'entwurf';
    const st = visibleSteps(m, d.data)[U.step]; if (st) d.data.wzur = st.id;
    vg.title = (window.WVorgang.title(vg.data) || '').slice(0, 120);
    W().touch(d, true); W().touch(nd, true); W().touch(vg, true);
    syncVorgang(vg);
    open(nd.id);
    const n = MODULES[type].short || MODULES[type].name;
    W().toast(vorbelegt ? `${n} – deine Angaben stehen schon drin` : neuVg ? `${n} – danach geht es zurück zur ${m.id === 'vuf' ? 'Unfallflucht' : m.id === 'vermisst' ? 'Vermisstensache' : m.short || m.name}` : n);
  }
  /** Vorgang abgleichen (Nummern, Kontext aus anderen Abschnitten) und alles Geänderte speichern. */
  function syncVorgang(vg) {
    if (!VG || !vg) return;
    const r = VG.sync(vg);
    for (const x of r.teile) W().touch(x, false);
    if (r.selbst) { vg.title = (window.WVorgang.title(vg.data) || '').slice(0, 120); W().touch(vg, false); }
  }
  /* ======================= Folien-Rahmen ======================= */
  /* Jede Eingabe-Seite ist eine Folie mit demselben Kopf (wohin „zurück“ führt · wo bin ich · Folie x von y · gespeichert)
     und demselben Fuß (links zurück, rechts der eine nächste Schritt). Die Seite wechselt nur über diese Knöpfe –
     beim Antippen und Tippen bleibt sie stehen. */
  const ICON_BACK = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6l-6 6 6 6"/></svg>';
  const ICON_FWD = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6l6 6-6 6"/></svg>';
  const ICON_OK = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  /** Stelle eines Abschnitts in seinem Vorgang (null, wenn er für sich steht). */
  function stelle(d) {
    const vg = vgOf(d); if (!vg) return null;
    const T = VG.teile(vg.data), i = T.findIndex(t => t.id === d.id);
    return i < 0 ? null : { vg, T, i, next: T[i + 1] || null };
  }
  /* ---------- Stränge: wo bin ich, was läuft daneben, wie komme ich zurück ---------- */
  /* Ein Vorgang aus mehreren Abschnitten hat einen Hauptstrang (z. B. die Unfallaufnahme) und Nebenstränge – die
     Zusatzbausteine Personen- und Fahrzeugbeschreibung, Maßnahmen. Im Kopf jeder Folie steht deshalb eine Leiste mit allen
     Abschnitten: der eigene hervorgehoben, jeder mit seinem Stand („6/61“, „Fertig“). Ein Tipp wechselt hinüber, und der
     verlassene Abschnitt geht später genau an der Folie wieder auf, an der man ihn verlassen hat (data.wzur).
     Nebenstränge tragen eine eigene Farbe (blau), der Hauptstrang die gewohnte (gelb) – Leiste und Fortschrittsbalken
     zeigen sie. Ist man aus einer Frage heraus in einen Nebenstrang gegangen, steht dort bis zur Rückkehr der Weg zurück:
     „Zurück zur Unfallaufnahme – Wer saß am Steuer?“. Reihenfolge der Leiste: erst die Hauptstränge, dann die Nebenstränge. */
  const istNeben = d => !!(VG && d && VG.MATRIX[d.type] && VG.MATRIX[d.type].zusatz);
  const strangName = m => (m && (m.strang || m.short || m.name)) || '';
  /**
   * Stand eines Abschnitts in Kurzform für die Leiste: bei Abfragen in Folien „6/61“ – die Folie, an der er wieder aufgeht
   * (data.wzur), sonst die zuletzt erreichte; abgeschlossen „Fertig“ bzw. „2 offen“. Alles andere bleibt ohne Zusatz.
   */
  function strangStand(t) {
    try {
      if (t.doc.status === 'fertig') return VG.stand(t);
      if (t.m.screen || !Array.isArray(t.m.steps)) return '';
      const S = visibleSteps(t.m, t.doc.data || {}), i = S.findIndex(s => s.id === (t.doc.data || {}).wzur);
      const n = i >= 0 ? i + 1 : Math.min((t.doc.step || 0) + 1, S.length);
      return S.length > 1 && (i >= 0 || n > 1) ? `${n}/${S.length}` : ''; // noch nicht begonnen: kein Stand – „1/3“ wäre nur Rauschen
    } catch (e) { return ''; }
  }
  /** Der Abschnitt, den man für diesen Nebenstrang verlassen hat (er merkt sich die Folie in data.wzur) – sonst null. */
  function herkunft(d) {
    const st = d && d.type !== 'vorgang' && istNeben(d) ? stelle(d) : null; if (!st) return null;
    const t = st.T.find(x => x.id !== d.id && !x.m.screen && x.doc.data && typeof x.doc.data.wzur === 'string');
    if (!t) return null;
    const s = visibleSteps(t.m, t.doc.data).find(x => x.id === t.doc.data.wzur);
    return { t, frage: s ? String(R(s.title, t.doc.data) || '') : '' };
  }
  const zurueckZu = m => `Zurück ${(m && m.strangZu) || 'zu „' + strangName(m) + '“'}`;
  const hinZu = m => { const z = (m && m.strangZu) || 'zu „' + strangName(m) + '“'; return z.charAt(0).toUpperCase() + z.slice(1); }; // dasselbe Ziel, kurz für den Fußknopf
  function strangLeiste(d) {
    const st = d && d.type !== 'vorgang' ? stelle(d) : null; if (!st || st.T.length < 2) return '';
    const T = [...st.T.filter(t => !istNeben(t.doc)), ...st.T.filter(t => istNeben(t.doc))];
    const tabs = T.map(t => {
      const on = t.id === d.id, stand = on && !t.m.screen && U.view === 'wizard' ? '' : strangStand(t);
      return `<button type="button" class="fo-strang${on ? ' on' : ''}${istNeben(t.doc) ? ' neben' : ''}"${on ? ' aria-current="page"' : ` data-strang="${esc(t.id)}"`}><b>${esc(strangName(t.m))}</b>${stand ? `<small>${esc(stand)}</small>` : ''}</button>`;
    }).join('');
    const h = herkunft(d);
    return `<nav class="fo-rail" aria-label="Abschnitte dieses Vorgangs">${tabs}</nav>${h ? `<button type="button" class="fo-zur" data-strang="${esc(h.t.id)}">${ICON_BACK}<b>${esc(zurueckZu(h.t.m))}</b>${h.frage ? `<small>${esc(h.frage)}</small>` : ''}</button>` : ''}`;
  }
  /** In einen anderen Abschnitt wechseln – der verlassene merkt sich seine Folie und geht später dort wieder auf. */
  function strangWechsel(id) {
    const d = doc(), z = id && W().find(id); if (!z || (d && z.id === d.id)) return;
    const m = mod(d);
    if (d && m && !m.screen && U.view === 'wizard') { const s = visibleSteps(m, d.data)[U.step]; if (s) { d.data.wzur = s.id; W().touch(d, false); } }
    open(id);
  }
  let saving = false;
  const saveHtml = () => (saving ? 'Speichert …' : `${ICON_OK}Gespeichert`);
  const saveShow = () => $$('#wMain [data-live="save"]').forEach(n => { n.innerHTML = saveHtml(); });
  /**
   * Kopf einer Folie.
   *   up     { label, attr }  wohin der Knopf oben links führt (Vorgabe: in den Vorgang bzw. zur Liste aller Vorgänge)
   *   name   Abschnitt (Vorgabe: Kurzname des Moduls) · sub: Zusatz dahinter (Phase, „Beschreibung 1 von 2“)
   *   pos    [x, y]  → „Folie x von y“ mit Balken · jump: Balken öffnet die Liste aller Folien · fertig: Text statt Zählung
   *   phasen [[Name, Folien], …]  → der Balken zeigt die Phasen der Abfrage als Stücke
   *   titel, lead     Überschrift der Folie und ein Satz dazu · live: Kennung, falls sich die Überschrift beim Tippen ändert
   */
  function kopf(d, o = {}) {
    const m = mod(d) || {}, st = d.type === 'vorgang' ? null : stelle(d);
    const up = o.up || (st ? { label: 'Vorgang', attr: `data-open="${esc(st.vg.id)}"` } : { label: 'Alle Vorgänge', attr: 'data-w="list"' });
    const name = o.name || m.short || m.name || '', sub = o.sub != null ? o.sub : '';
    const leiste = st ? strangLeiste(d) : '';
    const pos = Array.isArray(o.pos) && o.pos[1] > 1 ? o.pos : null;
    // Mit Phasen (lange Abfragen): je Phase ein Stück, so breit wie sie Folien hat – erledigt · hier (anteilig gefüllt) · offen.
    // Sonst ab 30 Folien ein Balken (die Punkte wären nur noch Striche), darunter ein Punkt je Folie.
    const ph = pos && Array.isArray(o.phasen) && o.phasen.length > 1 ? o.phasen : null;
    // marken (ein Punkt je Folie): Klasse für Folien, an denen man schon vorbei ist – 'offen' = dort fehlt noch eine Pflichtangabe, sonst erledigt
    const marke = k => (Array.isArray(o.marken) && /^[a-z]+$/.test(String(o.marken[k] || '')) ? o.marken[k] : '');
    let vor = 0;
    const dots = !pos ? '' : ph ? ph.map(([pn, n]) => { const a = vor; vor += n; const k = pos[0] - 1, cls = k >= vor ? 'done' : k >= a ? 'on' : ''; return `<i class="${cls}" style="flex:${n} 1 0${cls === 'on' ? `;--f:${Math.round((k - a + 1) / n * 100)}%` : ''}" title="${esc(pn)}"></i>`; }).join('')
      : pos[1] > 30 ? `${pos[0] > 1 ? `<i class="done" style="flex:${pos[0] - 1}"></i>` : ''}<i class="on" style="flex:0 0 10px"></i>${pos[1] > pos[0] ? `<i style="flex:${pos[1] - pos[0]}"></i>` : ''}`
      : Array.from({ length: pos[1] }, (x, k) => `<i class="${k < pos[0] - 1 ? (marke(k) || 'done') : k === pos[0] - 1 ? 'on' : ''}"></i>`).join('');
    // jump: der Balken öffnet „Alle Folien“ des Assistenten; jumpAttr: eigene Übersicht eines Moduls mit Maske (z. B. data-sd="ov")
    const springt = !!pos && (!!o.jump || !!o.jumpAttr);
    const tag = springt ? [`button type="button" ${o.jumpAttr || 'data-w="overview"'} aria-label="Alle Folien anzeigen"`, 'button'] : ['div', 'div'];
    // Wo bin ich: in einem Vorgang aus mehreren Abschnitten sagt es die Leiste (der eigene Abschnitt ist hervorgehoben) –
    // der Zusatz (Phase, „Beschreibung 1 von 2“) steht dann links über dem Balken, die Zählung rechts, der Balken darunter
    // in voller Breite. Steht der Abschnitt für sich, bleibt es bei Name + Zusatz und dem Balken mit der Zählung daneben.
    const subHtml = sub ? `<span class="fo-sub"${o.subLive ? ` data-live="${esc(o.subLive)}"` : ''}>${esc(sub)}</span>` : '';
    const zaehl = pos ? `<span class="fo-pos">Folie ${pos[0]} von ${pos[1]}${springt ? '<em>Alle</em>' : ''}</span>` : o.fertig ? `<span class="fo-pos">${esc(o.fertig)}</span>` : '';
    const balken = pos ? `<span class="fo-dots${ph ? ' ph' : ''}" aria-hidden="true">${dots}</span>` : o.fertig ? `<span class="fo-dots" aria-hidden="true"><i class="${o.offen ? 'on' : 'done'}"></i></span>` : '';
    const prog = !balken ? '' : leiste ? `<${tag[0]} class="fo-prog breit">${subHtml || '<span class="fo-sub"></span>'}${zaehl}${balken}</${tag[1]}>` : `<${tag[0]} class="fo-prog">${balken}${zaehl}</${tag[1]}>`;
    const wo = leiste ? `${leiste}${subHtml && !balken ? `<div class="fo-wo">${subHtml}</div>` : ''}` : `<div class="fo-wo"><b>${esc(name)}</b>${subHtml}</div>`;
    return `<div class="fo-top${istNeben(d) ? ' neben' : ''}"><div class="fo-bar"><button type="button" class="fo-up" ${up.attr}>${ICON_BACK}<span>${esc(up.label)}</span></button><span class="fo-save" data-live="save">${saveHtml()}</span></div>${wo}${prog}</div>${o.titel ? `<div class="fo-head"><h2 class="w-h"${o.live ? ` data-live="${esc(o.live)}"` : ''}>${esc(o.titel)}</h2>${o.lead ? `<p class="w-lead">${esc(o.lead)}</p>` : ''}</div>` : ''}`;
  }
  /* ---------- Zum Weitergeben: unter jeder Folie der Bearbeitung ---------- */
  /* Bietet ein Modul weiterTeile(d) → [[Schlüssel, Beschriftung]] und weitergabe(d) → Text an (Unfallflucht), steht über dem
     Fuß jeder Folie ein Kasten: die Bausteine zum Ankreuzen, darunter der Text aus dem, was angekreuzt ist, und „Kopieren“.
     Er steht auch in den anderen Abschnitten desselben Vorgangs (Fahrzeug- und Personenbeschreibung, Schilderungen …) –
     gezeigt wird immer der Text der Unfallflucht. Angekreuzt ist alles, bis man etwas abwählt; unter meta.weiterOhne des
     Abschnitts steht, was abgewählt ist. Der Kasten steht von der ersten Folie an da: Solange nichts erfasst ist, sagt er,
     wovon der Text abhängt (m.weiterLeer) – so sucht ihn niemand. Zugeklappt bleibt er zugeklappt, auf allen Folien und
     beim nächsten Öffnen. */
  const WEITER_OHNE = 'meta.weiterOhne', WEITER_LEER = '– nichts angekreuzt –';
  let weiterZu = false; try { weiterZu = localStorage.getItem('workoholic:weiterzu') === '1'; } catch (e) { /* egal */ }
  const weiterKann = x => { const m = mod(x); return !!m && typeof m.weiterTeile === 'function' && typeof m.weitergabe === 'function'; };
  /** Wessen Bausteine der Kasten zeigt: der Abschnitt selbst oder – in einem Vorgang – der Abschnitt, der welche anbietet. */
  function weiterZiel() {
    const d = doc(); if (!d || d.type === 'vorgang') return null;
    if (weiterKann(d)) return d;
    const vg = VG ? vgOf(d) : null;
    const t = vg ? VG.teile(vg.data).find(x => x.doc && weiterKann(x.doc)) : null;
    return t ? t.doc : null;
  }
  function weiterHtml() {
    const z = weiterZiel(); if (!z) return '';
    let o = [], txt = ''; try { const m = mod(z); o = m.weiterTeile(z.data) || []; txt = o.length ? m.weitergabe(z.data) : ''; } catch (e) { o = []; }
    if (!o.length) return `<details class="w-out w-weiter" data-keys=""${weiterZu ? '' : ' open'}><summary>Zum Weitergeben</summary><p class="w-hint">${esc(mod(z).weiterLeer || 'Noch nichts erfasst, das sich weitergeben ließe.')}</p></details>`;
    const ohne = Array.isArray(getP(z.data, WEITER_OHNE)) ? getP(z.data, WEITER_OHNE) : [];
    return `<details class="w-out w-weiter" data-keys="${esc(o.map(x => x[0]).join('|'))}"${weiterZu ? '' : ' open'}><summary>Zum Weitergeben</summary><button type="button" class="btn btn-light btn-sm w-weiter-k" data-weiter-kopie>Kopieren</button><p class="w-hint">Ankreuzen, was in den Text soll – dann kopieren. Der Wortlaut folgt dem Bericht; Fehlendes steht in [eckigen Klammern].</p><div class="w-haken" role="group" aria-label="Was soll in den Text?">${o.map(([val, lab]) => `<label class="check-line"><input type="checkbox" data-haken="${esc(val)}"${ohne.includes(val) ? '' : ' checked'}> <span>${esc(lab)}</span></label>`).join('')}</div><pre class="w-out-t">${esc(txt || WEITER_LEER)}</pre></details>`;
  }
  /** Kasten auf den Stand der Eingaben bringen, ohne die Folie neu zu zeichnen: Bausteine kommen dazu oder fallen weg, der Text folgt. */
  function weiterFrisch() {
    const el = $('.w-weiter'); if (!el) return;
    const d = doc(), z = weiterZiel(); if (!d || !z) return;
    if (z.id !== d.id) syncVorgang(vgOf(d)); // in einem anderen Abschnitt: was dort gerade eingetragen wurde, erst herüberholen
    let o = []; try { o = mod(z).weiterTeile(z.data) || []; } catch (e) { return; }
    if (o.map(x => x[0]).join('|') !== el.dataset.keys) { el.outerHTML = weiterHtml(); return; }
    const pre = $('.w-out-t', el); if (pre) pre.textContent = mod(z).weitergabe(z.data) || WEITER_LEER;
  }
  let weiterTimer = null;
  const weiterSpaeter = () => { clearTimeout(weiterTimer); weiterTimer = setTimeout(weiterFrisch, 300); };
  /** Haken gesetzt oder entfernt: gemerkt wird, was abgewählt ist – der Text darunter folgt sofort. */
  function weiterHaken(el) {
    const z = weiterZiel(); if (!z) return;
    const ohne = (Array.isArray(getP(z.data, WEITER_OHNE)) ? getP(z.data, WEITER_OHNE) : []).filter(x => x !== el.dataset.haken);
    if (!el.checked) ohne.push(el.dataset.haken);
    setP(z.data, WEITER_OHNE, ohne.length ? ohne : undefined);
    const d = doc(); if (d && d.id === z.id) persist(false); else W().touch(z, false);
    weiterFrisch();
  }
  /** Fuß einer Folie – darüber, wo es etwas weiterzugeben gibt, der Kasten „Zum Weitergeben“ (weiter: false = ohne ihn). back/next: { label, attr, cls?, ok?, plain? } oder null; next ist immer der eine nächste Schritt. plain = ohne Pfeil (links z. B. „Kopieren“ statt „Zurück“). */
  function fuss(o = {}) {
    const b = o.back, n = o.next;
    if (!b && !n) return '';
    return `${o.weiter === false ? '' : weiterHtml()}<div class="w-nav fo-nav">${b ? `<button type="button" class="btn btn-ghost fo-back${b.plain ? ' fo-plain' : ''}" ${b.attr}>${b.plain ? '' : ICON_BACK}<span>${esc(b.label || 'Zurück')}</span></button>` : ''}${n ? `<button type="button" class="btn ${n.cls || 'btn-accent'} fo-next" ${n.attr}><span>${esc(n.label || 'Weiter')}</span>${n.plain ? '' : n.ok ? ICON_OK : ICON_FWD}</button>` : ''}</div>`;
  }
  /** Wohin es nach einem fertigen Abschnitt geht: nächster Abschnitt, Gesamtsachverhalt des Vorgangs oder zur Liste. */
  function danach(d) {
    const st = stelle(d);
    if (!st) return { label: 'Alle Vorgänge', attr: 'data-w="list"', cls: 'btn-light' };
    const h = herkunft(d); if (h) return { label: hinZu(h.t.m), attr: `data-strang="${esc(h.t.id)}"` };
    if (st.next) return { label: `Weiter: ${st.next.m.short || st.next.m.name}`, attr: `data-open="${esc(st.next.id)}"` };
    return { label: 'Gesamtsachverhalt', attr: `data-vgtext="${esc(st.vg.id)}"` };
  }
  /** Leise Zeile am Ende einer Abschluss-Folie: seltene Dinge (anfügen, Datei, löschen) – weg von „Zurück / Weiter“. */
  function fein(d, o = {}) {
    const frei = VG && d.type !== 'vorgang' && VG.MATRIX[d.type] && !VG.MATRIX[d.type].einzeln && !vgOf(d);
    return `<div class="fo-fein">${frei ? '<button type="button" class="link" data-w="combine">+ Weitere Abschnitte anfügen</button>' : ''}${o.mehr || ''}<button type="button" class="link danger" data-w="delete">${d.type === 'vorgang' ? 'Vorgang löschen' : vgOf(d) ? 'Abschnitt löschen' : 'Löschen'}</button></div>`;
  }
  /* Folienwechsel → an den Anfang. Dieselbe Folie neu gezeichnet → die angetippte Frage bleibt, wo sie war. */
  let FOLIE = '', TIPP = null;
  function ankerMerken(host) {
    const a = { y: window.scrollY };
    const el = TIPP && TIPP.isConnected && host.contains(TIPP) ? TIPP : (document.activeElement && host.contains(document.activeElement) ? document.activeElement : null);
    const q = el && el.closest ? el.closest('[data-q]') : null;
    if (q && q.dataset.q) { a.sel = `[data-q="${CSS.escape(q.dataset.q)}"]`; a.top = q.getBoundingClientRect().top; }
    return a;
  }
  function ankerSetzen(host, a) {
    if (!a) return;
    const q = a.sel ? host.querySelector(a.sel) : null;
    const dy = q ? q.getBoundingClientRect().top - a.top : a.y - window.scrollY;
    if (Math.abs(dy) > 1) window.scrollBy(0, dy); // ohne Optionen: überall sofort, auch auf älteren iPhones
  }
  /** [Vorgang, Maske], wenn gerade ein Vorgang mit eigener Maske offen ist. */
  const screenOf = () => { const d = U.view !== 'list' ? doc() : null; const m = mod(d); return d && m && m.screen ? [d, m.screen] : null; };

  let saveTimer = 0, previewTimer = 0;
  function persist(full = false) {
    const d = doc(); if (!d) return;
    const m = mod(d);
    if (m) d.title = (m.title(d.data) || '').slice(0, 120);
    U.lastJson = stable(d.data);
    saving = true; saveShow();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { W().touch(d, full); saving = false; saveShow(); renderList(); }, full ? 0 : 350);
  }

  /* ======================= Felder zeichnen ======================= */
  const DGRADE = ['', 'PKA', 'PKAin', 'PK', 'PKin', 'POK', 'POKin', 'PHK', 'PHKin', 'EPHK', 'EPHKin', 'KA', 'KAin', 'KK', 'KKin', 'KOK', 'KOKin', 'KHK', 'KHKin', 'EKHK', 'EKHKin', 'PR', 'PRin', 'POR', 'PORin', 'KR', 'KRin'];
  /** Amtsbezeichnung aus den Rollen eines Teammitglieds (z. B. Rolle „POK“). */
  const RANK_RE = /^(E?P[HO]?K|P[HO]?M|PKA|E?K[HO]?K|KKA|KA|P?OR|PR|PD|LPD|KR|KOR|KD|LKD)(in)?$/;
  const rankOf = roles => ((Array.isArray(roles) ? roles : []).find(r => RANK_RE.test(String(r).trim())) || '').trim();
  /** Amtsbezeichnung eines Teammitglieds: eigenes Feld im Team, sonst aus den Rollen. */
  const rankOfT = p => (p && String(p.rank || '').trim()) || rankOf(p && p.roles);
  const teamRank = n => { const t = ((W() && W().team && W().team()) || []).find(p => nameKey(p.name) === nameKey(n)); return t ? rankOfT(t) : ''; };
  const nameKey = n => String(n || '').toLowerCase().replace(/\s+/g, ' ').trim();
  /** Nachname aus „Max Müller“, „Müller, Max“ oder „Max von der Heide“. */
  const nachname = n => { n = String(n || '').trim(); if (n.includes(',')) return n.split(',')[0].trim(); const t = n.split(/\s+/); if (t.length < 2) return n; let i = t.length - 1; while (i > 1 && /^(von|van|de|der|den|zu|zur|vom|ten|ter|di|da|del|le|la)$/i.test(t[i - 1])) i--; return t.slice(i).join(' '); };
  const FZ_ARTEN = [['pkw', 'Pkw'], ['transporter', 'Transporter'], ['lkw', 'Lkw'], ['krad', 'Kraftrad'], ['roller', 'Roller'], ['rad', 'Fahrrad'], ['pedelec', 'Pedelec'], ['anhaenger', 'Anhänger'], ['wohnmobil', 'Wohnmobil'], ['bus', 'Bus'], ['sonst', 'Sonstiges']];
  const FARBEN = ['schwarz', 'weiß', 'silber', 'grau', 'rot', 'blau', 'grün', 'gelb', 'braun', 'beige', 'orange'];
  const ANREDE = [['m', 'Herr'], ['w', 'Frau'], ['d', 'Divers']];

  /** Feldeigenschaften dürfen Funktionen sein (d = Antworten, item = Listeneintrag) – so passt sich z. B. „Er/Sie habe …“ an. */
  const R = (x, d, item, base) => (typeof x === 'function' ? x(d || {}, item, base) : x);
  const label = (f, forId, d, item) => { const l = R(f.l, d, item), h = R(f.h, d, item); return (l ? `<label class="w-lbl" ${forId ? `for="${forId}"` : ''}>${esc(l)}${f.req ? ' <i class="w-req" title="Für den Text wichtig">•</i>' : ''}</label>` : '') + (h ? `<p class="w-hint">${esc(h)}</p>` : ''); };
  const answered = v => (Array.isArray(v) ? v.length > 0 : v && typeof v === 'object' ? Object.keys(v).length > 0 : has(v));
  /** Werte desselben Feldes aus früheren Vorgängen (neueste zuerst) – zum Antippen statt Tippen. */
  function recentFrom(keys) {
    const docs = ((W() && W().docs()) || []).filter(x => x.id !== U.id).sort((a, b) => (b.u || 0) - (a.u || 0));
    const out = [], seen = new Set();
    for (const x of docs) {
      const vals = {}; let ok = true;
      for (const k of keys) { const v = getP(x.data, k); if (has(v) && typeof v !== 'object') vals[k] = String(v).trim(); }
      if (!has(vals[keys[keys.length - 1]])) ok = false;
      const lab = keys.map(k => vals[k]).filter(Boolean).join(' ');
      if (ok && !seen.has(lab)) { seen.add(lab); out.push({ lab, vals }); }
      if (out.length >= 3) break;
    }
    return out;
  }
  const chipRow = (items, cls = '') => (items.length ? `<div class="w-quick ${cls}">${items.join('')}</div>` : '');
  /** Satzbaustein: fester Satzanfang (grau) + Eingabe, die genau diesen Satz fortsetzt (Beispiel als Platzhalter). */
  function sentenceHtml(f, k, v, d, item, half, ans) {
    const pre = R(f.pre, d, item) || '', post = R(f.post, d, item) || '', ph = R(f.ph, d, item) || '';
    const single = f.t === 'text';
    const caps = single || (pre && !/:$/.test(pre)) ? 'off' : 'sentences';
    const sugg = (R(f.sugg, d, item) || []).filter(x => x && has(x[1])).map(([l, val]) => `<button type="button" class="chip sm" data-sugg="${esc(k)}" data-v="${esc(val)}"${f.join ? ` data-join="${esc(f.join)}"` : ''} aria-pressed="${String(v === val)}">${esc(l)}</button>`);
    const recent = f.recent ? recentFrom(Array.isArray(f.recent) ? f.recent : [k]).map(r => `<button type="button" class="chip sm w-recent" data-multi="${esc(JSON.stringify(r.vals))}">↺ ${esc(r.lab)}</button>`) : [];
    return `<div class="w-q${half}${ans ? ' ans' : ''}" data-q="${esc(k)}">${label(f, fid(k), d, item)}<div class="w-sent${pre ? '' : ' nopre'}${post ? ' haspost' : ''}">${pre ? `<span class="w-sent-pre" aria-hidden="true">${esc(pre)}</span>` : ''}<textarea class="w-sent-in${single ? '' : ' multi'}" id="${fid(k)}" data-k="${esc(k)}" rows="1" style="--rows:${single ? 1 : (f.rows || 3)}"${single ? ' data-single="1" enterkeyhint="next"' : ''}${f.lint ? ` data-lint="${esc(f.lint)}"` : ''}${pre ? ` data-pre="${esc(pre)}"` : ''} placeholder="${esc(ph)}" aria-label="${esc([R(f.l, d, item), pre].filter(Boolean).join(' – '))}" autocomplete="off" autocapitalize="${caps}" spellcheck="${single ? 'false' : 'true'}" maxlength="${f.max || (single ? 240 : 4000)}">${esc(v ?? '')}</textarea>${post ? `<span class="w-sent-post" aria-hidden="true">… ${esc(post)}</span>` : ''}</div><p class="w-lint" hidden></p>${chipRow(recent.concat(sugg))}</div>`;
  }
  const fid = k => 'wf-' + k.replace(/[^\w-]/g, '_');

  /** Eingabefelder einer Person (Anrede, Name, Geburtsdatum …) – `want` bestimmt, welche. */
  function personParts(k, p, want) {
    const parts = [];
    if (want.includes('geschlecht')) parts.push(`<div class="w-q full"><span class="w-lbl">Anrede</span><div class="w-chips">${ANREDE.map(([val, lab]) => `<button type="button" class="chip" data-set="${esc(k)}.geschlecht" data-v="${val}" aria-pressed="${String(p.geschlecht === val)}">${lab}</button>`).join('')}</div></div>`);
    const txt = (sub, l, ph, extra = '') => `<div class="w-q half"><label class="w-lbl" for="${fid(k + '.' + sub)}">${l}</label><input class="input" id="${fid(k + '.' + sub)}" data-k="${esc(k)}.${sub}" value="${esc(p[sub] ?? '')}" placeholder="${esc(ph)}" autocomplete="off" spellcheck="false" maxlength="120" ${extra}></div>`;
    if (want.includes('nachname')) parts.push(txt('nachname', 'Nachname', 'Nachname'));
    if (want.includes('vorname')) parts.push(txt('vorname', 'Vorname', 'Vorname'));
    if (want.includes('geb')) parts.push(`<div class="w-q half"><label class="w-lbl" for="${fid(k + '.geb')}">Geburtsdatum</label><input class="input" type="date" id="${fid(k + '.geb')}" data-k="${esc(k)}.geb" value="${esc(p.geb ?? '')}"></div>`);
    if (want.includes('tel')) parts.push(txt('tel', 'Telefon', 'nur auf dem Original', 'inputmode="tel"'));
    if (want.includes('anschrift')) parts.push(`<div class="w-q full"><label class="w-lbl" for="${fid(k + '.anschrift')}">Anschrift</label><input class="input" id="${fid(k + '.anschrift')}" data-k="${esc(k)}.anschrift" value="${esc(p.anschrift ?? '')}" placeholder="Straße Nr., PLZ Ort" autocomplete="off" spellcheck="false" maxlength="160">${VGX && VGX.adresse && String(p.anschrift || '').trim() !== VGX.adresse.text ? `<div class="w-chips vg-adr"><button type="button" class="chip sm" data-set="${esc(k)}.anschrift" data-v="${esc(VGX.adresse.text)}" data-fest="1">Einsatzörtlichkeit: ${esc(VGX.adresse.text)}</button></div>` : ''}</div>`);
    if (want.includes('email')) parts.push(txt('email', 'E-Mail (optional)', 'für digitale Unfallmitteilung', 'inputmode="email"'));
    return parts;
  }
  /* ---------- Abschnitt im Vorgang: Übernommenes zeigen statt noch einmal fragen ---------- */
  let VGX = null; // was der gerade gezeichnete Abschnitt aus seinem Vorgang bezieht (VG.sicht) – null außerhalb eines Vorgangs
  const ROLLE_L = { zeuge: ['Zeuge', 'Zeugin', 'Zeuge/Zeugin'], gs: ['Geschädigter', 'Geschädigte', 'Geschädigte/r'], bs: ['Beschuldigter', 'Beschuldigte', 'Beschuldigte/r'], bt: ['Betroffener', 'Betroffene', 'Betroffene/r'], betr: ['Betroffener (OWi)', 'Betroffene (OWi)', 'Betroffene/r (OWi)'], mass: ['Betroffener (Maßnahme)', 'Betroffene (Maßnahme)', 'Betroffene/r (Maßnahme)'], ub: ['Unfallbeteiligter', 'Unfallbeteiligte', 'Unfallbeteiligte/r'] };
  const rolleL = q => { const r = ROLLE_L[q.rolle]; return r ? r[q.g === 'm' ? 0 : q.g === 'w' ? 1 : 2] : ''; };
  const datumDe = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '')); return m ? `${m[3]}.${m[2]}.${m[1]}` : String(iso || ''); };
  const personName = q => [({ m: 'Herr', w: 'Frau' })[q.g || q.geschlecht] || '', String(q.vorname || '').trim(), String(q.nachname || '').trim()].filter(Boolean).join(' ');
  const vgZeile = (k, lbl, wert, aus, attr) => `<div class="w-q full vg-von ans" data-q="${esc(k)}"><span class="w-lbl">${esc(lbl)}</span><div class="vg-von-z"><span class="vg-von-w"><b>${esc(wert)}</b>${aus ? `<i>aus „${esc(aus)}“</i>` : '<i>übernommen</i>'}</span><button type="button" class="link" ${attr}>Ändern</button></div></div>`;
  /** Ersatz für ein Feld, dessen Antwort der Vorgang schon kennt; null = Feld wie gewohnt zeichnen. */
  function vgFeld(f, k, v, d, item) {
    const X = VGX, auf = U.vgAuf || (U.vgAuf = new Set());
    if (X.nr && X.nr.feld === k) return ''; // die Nummer vergibt der Vorgang
    if (X.kraefte && X.kraefte.feld === k && !auf.has(k)) return vgZeile(k, R(f.l, d, item) || 'Eingesetzte Kräfte', X.kraefte.liste.map(c => [c.grad, c.name].filter(Boolean).join(' ')).join(', '), X.kraefte.aus, `data-vg-auf="${esc(k)}"`);
    if (X.datum && X.datum.feld === k && !auf.has(k)) return vgZeile(k, R(f.l, d, item) || 'Datum', datumDe(X.datum.wert), X.datum.aus, `data-vg-auf="${esc(k)}"`);
    if (X.person && X.person.feld === k && f.t === 'person') {
      const p = (v && typeof v === 'object') ? v : {}, want = f.fields || ['geschlecht', 'nachname', 'vorname', 'geb', 'anschrift'], q = X.person.q;
      const kopfzeile = `<div class="w-sub-h">${esc(R(f.l, d, item) || 'Person')}</div>`;
      if (q) { // übernommen: Name steht fest, nur das Fehlende wird gefragt
        const rest = want.filter(x => x !== 'nachname' && x !== 'vorname' && !(x === 'geschlecht' && q.g));
        return `<div class="w-sub">${kopfzeile}<div class="w-grid">${vgZeile(k, '', personName(p), q.aus, `data-vg-los="${esc(k)}"`)}${personParts(k, p, rest).join('')}</div></div>`;
      }
      const wahl = X.person.leute.length ? `<div class="w-q full" data-q="${esc(k)}.vg"><span class="w-lbl">Aus dem Vorgang übernehmen</span><div class="w-chips">${X.person.leute.map(x => `<button type="button" class="chip vg-pchip" data-vg-p="${esc(k)}" data-v="${esc(x.key)}">${esc(personName(x))}${rolleL(x) ? `<small>${esc(rolleL(x))}</small>` : ''}</button>`).join('')}</div></div>` : '';
      return `<div class="w-sub">${kopfzeile}<div class="w-grid">${wahl}${personParts(k, p, want).join('')}</div></div>`;
    }
    return null;
  }
  function fieldHtml(f, d, base = '') {
    const k = base ? (f.k ? base + '.' + f.k : base) : f.k;
    const v = k ? getP(d, k) : undefined;
    const half = f.w === 'half' ? ' half' : '';
    const item = base ? (getP(d, base) || {}) : undefined; // auch die noch leere erste Listenkarte hat ein Objekt
    if (VGX && !base && k) {
      const ers = vgFeld(f, k, v, d, item); if (ers != null) return ers;
      // Ortsfrage: was der Vorgang schon kennt, steht als Vorschlag zum Antippen darunter
      if (VGX.vorschlag && VGX.vorschlag[k]) f = { ...f, sugg: [...(R(f.sugg, d, item) || []), ...VGX.vorschlag[k]] };
    }
    const ans = answered(v);
    const Q = `<div class="w-q${half}${ans ? ' ans' : ''}" data-q="${esc(k || '')}">`;
    const L = forId => label(f, forId, d, item);
    switch (f.t) {
      case 'info': return `<div class="w-q full"><div class="w-info">${esc(R(f.text, d, item))}</div></div>`;
      /* Schnellwahl: ein Tipp setzt mehrere Antworten (o: [[Beschriftung, {Pfad: Wert|null}, Zusatz?]]) */
      case 'preset': {
        const o = (R(f.o, d, item, base) || []).filter(x => x && x[1]);
        if (!o.length) return '';
        const same = vals => Object.entries(vals).every(([kk, vv]) => JSON.stringify(getP(d, kk) ?? null) === JSON.stringify(vv ?? null));
        // x (optional): { call: Modulfunktion, die beim Tipp mitläuft; toast: eigener Hinweistext; haupt: hervorgehoben }
        return `<div class="w-q full w-preset">${f.l ? `<span class="w-lbl">${esc(R(f.l, d, item))}</span>` : ''}<div class="w-pre-row${f.gross ? ' gross' : ''}">${o.map(([lab, vals, sub, x]) => { const on = !(x && x.call) && same(vals); return `<button type="button" class="w-pre${on ? ' on' : ''}${x && x.haupt ? ' haupt' : ''}" data-multi="${esc(JSON.stringify(vals))}"${x && x.call ? ` data-call="${esc(x.call)}"` : ''}${x && x.toast ? ` data-toast="${esc(x.toast)}"` : ''} aria-pressed="${on}"><b>${esc(lab)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</button>`; }).join('')}</div></div>`;
      }
      /* Ausgabe: live erzeugter Text des Moduls (f.fn), zum Durchgeben/Kopieren direkt im Schritt */
      case 'out': {
        const m = mod(doc()); const txt = m && typeof m[f.fn] === 'function' ? m[f.fn](d) : '';
        return `<div class="w-q full w-out"><div class="w-out-h"><span class="w-lbl">${esc(R(f.l, d, item) || 'Text')}</span><button type="button" class="btn btn-light btn-sm" data-copy-out="${esc(f.fn)}">Kopieren</button></div>${f.h ? `<p class="w-hint">${esc(R(f.h, d, item))}</p>` : ''}<pre class="w-out-t" data-fn="${esc(f.fn)}">${esc(txt || '– noch nichts erfasst –')}</pre></div>`;
      }
      /* Zusatzbaustein aus dem Schritt heraus aufnehmen (Personen- oder Fahrzeugbeschreibung): o = [[Typ, Beschriftung, Zusatz?,
         { von: wer beschreibt, an: Pfad der Liste, in die die neue Beschreibung eingetragen wird }?]] – siehe zusatzAuf() */
      case 'aktion': {
        const o = (R(f.o, d, item, base) || []).filter(x => x && MODULES[x[0]]);
        if (!o.length) return '';
        return `<div class="w-q full w-preset w-aktion" data-q="${esc((base || '') + '~akt~' + (f.qid || ''))}">${f.l ? `<span class="w-lbl">${esc(R(f.l, d, item))}</span>` : ''}<div class="w-pre-row">${o.map(([typ, lab, sub, x]) => `<button type="button" class="w-pre${x && x.da ? ' on' : ''}" data-w="zusatz" data-v="${esc(typ)}"${x && has(x.von) ? ` data-von="${esc(x.von)}"` : ''}${x && has(x.an) ? ` data-an="${esc(x.an)}"` : ''}${x && x.vor ? ' data-vor="1"' : ''}><b>${esc(lab)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</button>`).join('')}</div>${f.h ? `<p class="w-hint">${esc(R(f.h, d, item))}</p>` : ''}</div>`;
      }
      /* Eigenes Bedienelement eines Moduls (z. B. Zeichenfläche); das Modul füllt es über m.mount(el, k, data, api) */
      case 'custom': return `<div class="w-q full w-custom" data-custom="${esc(f.k)}"></div>`;
      /* Zwischentitel: gliedert einen Schritt in Abschnitte (keine Antwort, kein Datenfeld) */
      case 'head': return `<div class="w-q full w-head"><span class="w-head-t">${esc(R(f.text, d, item))}</span>${f.h ? `<span class="w-head-h">${esc(R(f.h, d, item))}</span>` : ''}</div>`;
      case 'yn': {
        const o = Array.isArray(R(f.o, d, item)) ? R(f.o, d, item) : [['ja', 'Ja'], ['nein', 'Nein']];
        return `${Q}${L()}<div class="w-seg" role="group" aria-label="${esc(R(f.l, d, item) || '')}">${o.map(([val, lab]) => `<button type="button" class="w-opt${val === 'ja' ? ' yes' : val === 'nein' ? ' no' : ''}" data-set="${esc(k)}" data-v="${esc(val)}" aria-pressed="${String(v === val)}">${esc(lab)}</button>`).join('')}</div></div>`;
      }
      case 'choice': return `${Q}${L()}<div class="w-chips" role="group">${R(f.o, d, item).map(([val, lab]) => `<button type="button" class="chip" data-set="${esc(k)}" data-v="${esc(val)}" aria-pressed="${String(v === val)}">${esc(lab)}</button>`).join('')}</div></div>`;
      case 'multi': {
        const a = Array.isArray(v) ? v : [], opts = R(f.o, d, item, base) || [];
        if (!opts.length) return '';
        // Welche Werte fliegen raus, wenn dieser gewählt wird? excl: [['keine', '*'], ['trocken', 'nass']]
        const weg = val => (f.excl || []).flatMap(([x, y]) => (y === '*' ? (val === x ? opts.map(o => o[0]).filter(o => o !== x) : [x]) : val === x ? [y] : val === y ? [x] : []));
        // Mehrere Gruppen auf derselben Liste (f.qid): jede mit eigener Kennung – sonst springt die Seite beim Antippen zur ersten
        const Qm = f.qid ? `<div class="w-q${half}${opts.some(o => a.includes(o[0])) ? ' ans' : ''}" data-q="${esc(k + '~' + f.qid)}">` : Q;
        return `${Qm}${L()}<div class="w-chips" role="group">${opts.map(([val, lab]) => `<button type="button" class="chip" data-toggle="${esc(k)}" data-v="${esc(val)}"${weg(val).length ? ` data-x="${esc(weg(val).join(' '))}"` : ''}${f.max ? ` data-max="${f.max}"` : ''} aria-pressed="${String(a.includes(val))}">${esc(lab)}</button>`).join('')}</div></div>`;
      }
      case 'text': case 'area': {
        if (f.pre || f.t === 'area') return sentenceHtml(f, k, v, d, item, half, ans);
        const ph = R(f.ph, d, item) || '';
        const recent = f.recent ? recentFrom(Array.isArray(f.recent) ? f.recent : [k]).map(r => `<button type="button" class="chip sm w-recent" data-multi="${esc(JSON.stringify(r.vals))}">↺ ${esc(r.lab)}</button>`) : [];
        const sugg = (R(f.sugg, d, item, base) || []).filter(x => x && has(x[1])).map(([l, val]) => `<button type="button" class="chip sm" data-sugg="${esc(k)}" data-v="${esc(val)}"${f.join ? ` data-join="${esc(f.join)}"` : ''} aria-pressed="${String(v === val)}">${esc(l)}</button>`);
        return `${Q}${L(fid(k))}<input class="input" id="${fid(k)}" data-k="${esc(k)}" value="${esc(v ?? '')}" placeholder="${esc(ph)}" autocomplete="off" spellcheck="false" enterkeyhint="next" ${f.inputmode ? `inputmode="${f.inputmode}"` : ''} maxlength="${f.max || 200}">${chipRow(recent.concat(sugg))}</div>`;
      }
      case 'crewpick': {
        const all = [...(getP(d, 'einsatz.kraefte') || []), ...(getP(d, 'einsatz.wagen') || []).flatMap(w => (w && Array.isArray(w.crew) ? w.crew : []))];
        const crew = [...new Set(all.filter(c => c && has(c.name)).map(c => [c.grad, f.kurz ? nachname(c.name) : c.name].filter(Boolean).join(' ')))];
        return `${Q}${L(fid(k))}${crew.length ? `<div class="w-chips">${crew.map(c => `<button type="button" class="chip" data-set="${esc(k)}" data-v="${esc(c)}" aria-pressed="${String(v === c)}">${esc(c)}</button>`).join('')}</div>` : ''}<input class="input${crew.length ? ' w-after-chips' : ''}" id="${fid(k)}" data-k="${esc(k)}" value="${esc(crew.includes(v) ? '' : (v ?? ''))}" placeholder="${crew.length ? 'oder andere Person, z. B. PK Weber' : 'z. B. POK Müller'}" autocomplete="off" spellcheck="false" enterkeyhint="next" maxlength="60"></div>`;
      }
      case 'date': {
        const q = f.q ? `<div class="w-quick">${(f.q === 'heute' ? [['Heute', todayKey(0)], ['Gestern', todayKey(-1)]] : [['Gestern', todayKey(-1)], ['Heute', todayKey(0)]]).map(([l, val]) => `<button type="button" class="chip sm" data-set="${esc(k)}" data-v="${val}" data-fest="1" aria-pressed="${String(v === val)}">${l}</button>`).join('')}</div>` : '';
        return `${Q}${L(fid(k))}<input class="input" type="date" id="${fid(k)}" data-k="${esc(k)}" value="${esc(v ?? '')}">${q}</div>`;
      }
      /* Datum mit Rädern: Tag · Monat · Jahr nebeneinander, Jahre von 1900 bis zum laufenden Jahr (wächst von selbst mit) */
      case 'gebrad': return `${Q}${L()}${radHtml(k, d)}${f.h ? `<p class="w-hint">${esc(R(f.h, d, item))}</p>` : ''}</div>`;
      case 'time': {
        const q = f.q ? `<div class="w-quick"><button type="button" class="chip sm" data-set="${esc(k)}" data-v="__now" data-fest="1">Jetzt</button></div>` : '';
        return `${Q}${L(fid(k))}<input class="input" type="time" id="${fid(k)}" data-k="${esc(k)}" value="${esc(v ?? '')}">${q}</div>`;
      }
      case 'number': case 'euro': {
        const step = f.step || 1, unit = f.t === 'euro' ? '€' : (f.unit || '');
        const sl = f.t === 'euro' || step % 1 ? '' : step;
        const qv = R(f.q, d, item);
        const q = Array.isArray(qv) ? `<div class="w-quick">${qv.map(n => `<button type="button" class="chip sm" data-set="${esc(k)}" data-v="${n}" data-n="1" aria-pressed="${String(Number(v) === n)}">${f.t === 'euro' ? n.toLocaleString('de-DE') + ' €' : n.toLocaleString('de-DE') + (unit && unit !== '€' ? ' ' + unit : '')}</button>`).join('')}</div>` : '';
        return `${Q}${L(fid(k))}<div class="w-num"><button type="button" class="step" data-step="${esc(k)}" data-d="${-step}" aria-label="weniger">−${sl}</button><input class="input mono" type="number" inputmode="${step % 1 ? 'decimal' : 'numeric'}" id="${fid(k)}" data-k="${esc(k)}" data-num="1" value="${esc(v ?? '')}" ${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} step="${step}" placeholder="–">${unit ? `<span class="w-unit">${unit}</span>` : ''}<button type="button" class="step" data-step="${esc(k)}" data-d="${step}" aria-label="mehr">+${sl}</button></div>${q}</div>`;
      }
      case 'crew': {
        const rows = Array.isArray(v) && v.length ? v : [{}];
        const max = f.max || 6;
        const sel = (r, i) => { const g = (r && r.grad) || ''; const list = DGRADE.includes(g) ? DGRADE : [...DGRADE, g]; return `<select class="input w-grad" data-k="${esc(k)}.${i}.grad" aria-label="Amtsbezeichnung">${list.map(x => `<option value="${esc(x)}" ${g === x ? 'selected' : ''}>${esc(x || 'Amtsbez.')}</option>`).join('')}</select>`; };
        // Kein Chip-Raster mehr: Nachname tippen, Vorschläge aus dem Team (mit Amtsbezeichnung) erscheinen direkt am Feld
        return `<div class="w-q full">${L()}<div class="w-crew">${rows.map((r, i) => `<div class="w-crew-row">${sel(r, i)}<div class="w-combo"><input class="input" data-k="${esc(k)}.${i}.name" data-combo="crew" data-ck="${esc(k)}" data-ci="${i}" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-label="Name, Person ${i + 1}" value="${esc(r && r.name || '')}" placeholder="Nachname tippen …" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="done" maxlength="60"></div><button type="button" class="icon-btn sm" data-crew-del="${i}" data-crew-k="${esc(k)}" aria-label="Entfernen" ${rows.length === 1 && !has(r && r.name) ? 'disabled' : ''}><svg class="i" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`).join('')}</div>${rows.length < max ? `<button type="button" class="chip" data-crew-add="${esc(k)}">+ Weitere Person</button>` : ''}${lastCrew(rows, k)}${f.h ? '' : '<p class="w-hint">Anfangsbuchstaben des Nachnamens tippen: Vorschläge aus deinem Team und früheren Vorgängen, mit Amtsbezeichnung. Antippen oder Enter übernimmt.</p>'}</div>`;
      }
      /* Streifenwagen: je Fahrzeug eine Karte, Personen per Anfangsbuchstaben aus Team und früheren Vorgängen */
      case 'streifen': {
        const cars = Array.isArray(v) && v.length ? v : [{}];
        const any = cars.some(w => w && Array.isArray(w.crew) && w.crew.some(c => c && has(c.name)));
        const cards = cars.map((w, ci) => {
          const crew = (w && Array.isArray(w.crew) ? w.crew : []).map((c, pi) => [c, pi]).filter(([c]) => c && has(c.name));
          return `<div class="w-sub w-car"><div class="w-sub-h">SW ${ci + 1}<b>Streifenwagen ${ci + 1}</b><span class="grow"></span>${cars.length > 1 ? `<button type="button" class="link danger" data-car-del="${esc(k)}" data-i="${ci}">Entfernen</button>` : ''}</div>${crew.length ? `<div class="w-pers-row">${crew.map(([c, pi]) => `<span class="w-pers">${has(c.grad || teamRank(c.name)) ? `<i>${esc(c.grad || teamRank(c.name))}</i>` : ''}<span>${esc(c.name)}</span><button type="button" data-pers-del="${esc(k)}" data-i="${ci}.${pi}" aria-label="${esc([c.grad, c.name].filter(Boolean).join(' '))} entfernen"><svg class="i" viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg></button></span>`).join('')}</div>` : ''}<div class="w-combo"><input class="input" id="${fid(k)}-${ci}" data-combo="pers" data-ck="${esc(k)}" data-ci="${ci}" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-label="Person für Streifenwagen ${ci + 1}" placeholder="${crew.length ? '+ weitere Person' : 'Person, z. B. M …'}" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="done" maxlength="60"></div></div>`;
        }).join('');
        return `${Q}${L()}<div class="w-cars">${cards}</div><div class="w-quick w-car-add"><button type="button" class="chip" data-car-add="${esc(k)}">+ Streifenwagen</button>${any ? '' : lastWagen(k)}</div><p class="w-hint">Anfangsbuchstaben tippen: Vorschläge aus deinem Team und früheren Vorgängen. Enter übernimmt, neue Namen gehen auch. Im Text stehen Amtsbezeichnung und Nachname.</p></div>`;
      }
      /* Anschrift im Kreis Gütersloh: Straße mit Vorschlägen (PLZ, Ort), Ortsteil zum Antippen – gemerkt aus früheren Vorgängen */
      case 'adresse': {
        const o = (v && typeof v === 'object') ? v : {};
        const G = window.WGT;
        const list = G ? G.ortsteile(o.ort) : [];
        const cur = String(o.ortsteil || '').trim(), mem = otMemory(o.ort, o.strasse);
        const opts = list.slice(); if (cur && cur !== '-' && !opts.includes(cur)) opts.push(cur);
        const note = cur && cur !== '-' && cur === mem ? 'aus einem früheren Vorgang' : (!list.length && has(o.ort) ? 'für diesen Ort nicht hinterlegt – frei eintragen' : '');
        const inp = (sub, l, ph, extra = '', cls = 'half') => `<div class="w-q ${cls}"><label class="w-lbl" for="${fid(k + '.' + sub)}">${l}</label><input class="input" id="${fid(k + '.' + sub)}" data-k="${esc(k)}.${sub}" value="${esc(o[sub] ?? '')}" placeholder="${esc(ph)}" autocomplete="off" spellcheck="false" ${extra}></div>`;
        return `${Q}${L()}<div class="w-grid w-addr">
          <div class="w-q half w-combo a-str"><label class="w-lbl" for="${fid(k + '.strasse')}">Straße</label><input class="input" id="${fid(k + '.strasse')}" data-k="${esc(k)}.strasse" data-combo="str" data-ck="${esc(k)}" role="combobox" aria-autocomplete="list" aria-expanded="false" value="${esc(o.strasse ?? '')}" placeholder="z. B. Am Fichtenbusch" autocomplete="off" spellcheck="false" enterkeyhint="next" maxlength="120"></div>
          ${inp('hausnr', 'Hausnummer', '32', 'maxlength="12" enterkeyhint="next"', 'half a-hnr')}
          ${inp('plz', 'PLZ', '33378', 'inputmode="numeric" maxlength="5" enterkeyhint="next"', 'half a-plz')}
          ${inp('ort', 'Ort', 'Rheda-Wiedenbrück', `list="wGtOrte" maxlength="60" data-rerender="1" enterkeyhint="next"`, 'half a-ort')}
          <datalist id="wGtOrte">${(G ? G.orte() : []).map(x => `<option value="${esc(x)}"></option>`).join('')}</datalist>
          <div class="w-q full a-ot"><span class="w-lbl">Ortsteil${note ? ` <i class="w-ot-note">· ${esc(note)}</i>` : ''}</span><div class="w-chips">${opts.map(x => `<button type="button" class="chip" data-set="${esc(k)}.ortsteil" data-v="${esc(x)}" aria-pressed="${String(cur === x)}">${esc(x)}</button>`).join('')}<button type="button" class="chip w-recent" data-set="${esc(k)}.ortsteil" data-v="-" aria-pressed="${String(cur === '-')}">ohne Ortsteil</button></div><input class="input w-after-chips w-ot-free" data-k="${esc(k)}.ortsteil" value="${esc(cur && cur !== '-' && !list.includes(cur) ? cur : '')}" placeholder="anderer Ortsteil" autocomplete="off" spellcheck="false" maxlength="40" aria-label="Anderer Ortsteil" data-rerender="1"></div>
        </div>${G ? `<p class="w-hint">${G.count().toLocaleString('de-DE')} Straßen im Kreis Gütersloh. ${esc(G.quelle)}.</p>` : ''}</div>`;
      }
      case 'person': {
        const p = (v && typeof v === 'object') ? v : {};
        const want = f.fields || ['geschlecht', 'nachname', 'vorname', 'geb', 'anschrift', 'tel', 'email'];
        return `<div class="w-sub"><div class="w-sub-h">${esc(R(f.l, d, item) || 'Person')}</div><div class="w-grid">${personParts(k, p, want).join('')}</div></div>`;
      }
      case 'vehicle': {
        const fz = (v && typeof v === 'object') ? v : {};
        return `<div class="w-sub"><div class="w-sub-h">${esc(R(f.l, d, item) || 'Fahrzeug')}</div><div class="w-grid">
          <div class="w-q full"><span class="w-lbl">Fahrzeugart</span><div class="w-chips">${FZ_ARTEN.map(([val, lab]) => `<button type="button" class="chip" data-set="${esc(k)}.art" data-v="${val}" aria-pressed="${String(fz.art === val)}">${lab}</button>`).join('')}</div></div>
          <div class="w-q half"><label class="w-lbl" for="${fid(k + '.marke')}">Marke</label><input class="input" id="${fid(k + '.marke')}" data-k="${esc(k)}.marke" value="${esc(fz.marke ?? '')}" placeholder="z. B. VW" autocomplete="off" spellcheck="false" maxlength="40"></div>
          <div class="w-q half"><label class="w-lbl" for="${fid(k + '.modell')}">Modell</label><input class="input" id="${fid(k + '.modell')}" data-k="${esc(k)}.modell" value="${esc(fz.modell ?? '')}" placeholder="z. B. Golf" autocomplete="off" spellcheck="false" maxlength="40"></div>
          <div class="w-q full"><label class="w-lbl" for="${fid(k + '.farbe')}">Farbe</label><input class="input" id="${fid(k + '.farbe')}" data-k="${esc(k)}.farbe" value="${esc(fz.farbe ?? '')}" placeholder="z. B. schwarz metallic" autocomplete="off" spellcheck="false" maxlength="40"><div class="w-quick">${FARBEN.map(c => `<button type="button" class="chip sm" data-set="${esc(k)}.farbe" data-v="${c}" aria-pressed="${String(fz.farbe === c)}">${c}</button>`).join('')}</div></div>
          <div class="w-q half"><label class="w-lbl" for="${fid(k + '.kz')}">Kennzeichen${f.fragment ? ' (auch Fragmente, ? für Unbekanntes)' : ''}</label><input class="input mono w-kz" id="${fid(k + '.kz')}" data-k="${esc(k)}.kz" value="${esc(fz.kz ?? '')}" placeholder="ST-AB 123" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="16"></div>
          ${f.fragment ? `<div class="w-q half"><span class="w-lbl">Kennzeichen</span><div class="w-seg"><button type="button" class="w-opt" data-set="${esc(k)}.kzFragment" data-v="__false" aria-pressed="${String(!fz.kzFragment)}">vollständig</button><button type="button" class="w-opt" data-set="${esc(k)}.kzFragment" data-v="__true" aria-pressed="${String(!!fz.kzFragment)}">nur Fragment</button></div></div>
          <div class="w-q half"><span class="w-lbl">Ausländisches Kennzeichen?</span><div class="w-seg">${[['ja', 'Ja'], ['nein', 'Nein'], ['unbekannt', '?']].map(([val, lab]) => `<button type="button" class="w-opt" data-set="${esc(k)}.ausland" data-v="${val}" aria-pressed="${String(fz.ausland === val)}">${lab}</button>`).join('')}</div></div>` : ''}
        </div></div>`;
      }
      case 'parts': return partsHtml(f, k, Array.isArray(v) ? v : []);
      case 'list': {
        const items = Array.isArray(v) ? v : [];
        // fixed: zeigt nur schon erfasste Einträge (z. B. die Personen aus einem früheren Schritt) – ohne Hinzufügen/Entfernen
        const fixed = !!f.fixed;
        // min1: die erste Karte steht sofort da – Tippen legt den Eintrag an, kein „Hinzufügen“ nötig
        const rows = items.length ? items : (!fixed && f.min1 ? [{}] : []);
        const shown = rows.map((it, i) => [it, i]).filter(([it, i]) => !f.only || (it && typeof it === 'object' && f.only(d, it, i)));
        const head = (it, i) => (typeof f.item === 'function' ? f.item(it || {}, i, d) : `${f.item || 'Eintrag'} ${i + 1}`);
        const cards = shown.map(([it, i]) => `<div class="w-sub w-item-card"><div class="w-sub-h"><b>${esc(head(it, i))}</b><span class="grow"></span>${items.length && !fixed ? `<button type="button" class="link danger" data-list-del="${esc(k)}" data-i="${i}">Entfernen</button>` : ''}</div><div class="w-grid">${f.sub.filter(sf => !sf.when || sf.when(d, it || {})).map(sf => fieldHtml(sf, d, `${k}.${i}`)).join('')}</div></div>`).join('');
        const add = !fixed && rows.length < (f.max || 8) ? `<button type="button" class="btn btn-ghost btn-sm" data-list-add="${esc(k)}"${f.min1 ? ' data-min1="1"' : ''}>+ ${esc(f.add || (f.item && typeof f.item === 'string' ? f.item + ' hinzufügen' : 'Eintrag hinzufügen'))}</button>` : '';
        const none = shown.length ? '' : `<p class="w-hint">${esc(R(f.empty, d) || `Noch keine ${R(f.l, d) || 'Einträge'} erfasst.`)}</p>`;
        return `<div class="w-q full">${L()}${cards}${add}${none}</div>`;
      }
      /* Markierung je Umstand: Antippen wechselt durch die Zustände (z. B. festgestellt → geschildert → angenommen → aus).
         auto(d) liefert Vorbelegungen aus früheren Antworten; „nein“ hebt eine Vorbelegung auf. */
      case 'marks': {
        const val = v && typeof v === 'object' ? v : {};
        const auto = typeof f.auto === 'function' ? (f.auto(d) || {}) : {};
        const S = f.states || [['fest', 'festgestellt'], ['angabe', 'geschildert'], ['annahme', 'angenommen']];
        const sl = Object.fromEntries(S);
        const groups = R(f.groups, d, item) || [];
        const legend = `<div class="w-mk-legend">${S.map(([s, l]) => `<span><i class="w-mk-dot" data-s="${esc(s)}"></i>${esc(l)}</span>`).join('')}</div>`;
        return `<div class="w-q full w-marks" data-q="${esc(k)}">${L()}${legend}${groups.map(([gt, opts]) => `<div class="w-mk-g"><span class="w-mk-gt">${esc(gt)}</span><div class="w-chips">${opts.map(([key, l]) => {
          const u = val[key], s = u === 'nein' ? '' : (u || auto[key] || ''), isAuto = !u && !!auto[key];
          return `<button type="button" class="chip w-mk${isAuto ? ' auto' : ''}" data-mark="${esc(k)}" data-v="${esc(key)}" data-auto="${esc(auto[key] || '')}" data-s="${esc(s)}" aria-pressed="${String(!!s)}"><span>${esc(l)}</span>${s ? `<small>${esc(sl[s] || (s === 'ja' ? 'liegt vor' : s))}${isAuto ? ' · übernommen' : ''}</small>` : ''}</button>`;
        }).join('')}</div></div>`).join('')}</div>`;
      }
      default: return '';
    }
  }

  /** „Wie beim letzten Vorgang“ – Kräfte mit einem Tipp übernehmen (auch aus der ersten Streifenwagenbesatzung). */
  function lastCrew(rows, k = 'einsatz.kraefte') {
    if (rows.some(r => r && has(r.name))) return '';
    const crewOf = x => { const a = getP(x.data, 'einsatz.kraefte'); if (Array.isArray(a) && a.some(c => c && has(c.name))) return a; const w = getP(x.data, 'einsatz.wagen'); return Array.isArray(w) && w[0] && Array.isArray(w[0].crew) ? w[0].crew : []; };
    const docs = ((W() && W().docs()) || []).filter(x => x.id !== U.id).sort((a, b) => (b.u || 0) - (a.u || 0));
    const prev = docs.find(x => crewOf(x).some(c => c && has(c.name)));
    if (!prev) return '';
    const crew = crewOf(prev).filter(c => c && has(c.name)).map(c => ({ grad: c.grad || '', name: c.name }));
    const vals = { [k]: crew }; const ruf = k === 'einsatz.kraefte' ? getP(prev.data, 'einsatz.rufname') : ''; if (has(ruf)) vals['einsatz.rufname'] = ruf;
    return `<button type="button" class="chip w-recent" data-multi="${esc(JSON.stringify(vals))}">↺ Wie zuletzt: ${esc(crew.map(c => [c.grad, c.name].filter(Boolean).join(' ')).join(' · '))}${has(ruf) ? ' (' + esc(ruf) + ')' : ''}</button>`;
  }

  /** „Wie zuletzt“ für alle Streifenwagen eines früheren Vorgangs. */
  function lastWagen(k) {
    const docs = ((W() && W().docs()) || []).filter(x => x.id !== U.id).sort((a, b) => (b.u || 0) - (a.u || 0));
    const crewsOf = x => (getP(x.data, k) || []).map(w => (w && Array.isArray(w.crew) ? w.crew : []).filter(c => c && has(c.name)).map(c => ({ grad: c.grad || '', name: c.name }))).filter(c => c.length);
    const prev = docs.find(x => Array.isArray(getP(x.data, k)) && crewsOf(x).length);
    if (!prev) return '';
    const w = crewsOf(prev);
    return `<button type="button" class="chip w-recent" data-multi="${esc(JSON.stringify({ [k]: w.map(c => ({ crew: c })) }))}">↺ Wie zuletzt: ${esc(w.map(c => c.map(p => [p.grad, nachname(p.name)].filter(Boolean).join(' ')).join('/')).join(' · '))}</button>`;
  }
  /** Ortsteil, der für dieselbe Straße zuletzt gewählt wurde (aus früheren Vorgängen). */
  function otMemory(ort, strasse) {
    if (!has(ort) || !has(strasse)) return '';
    const docs = ((W() && W().docs()) || []).filter(x => x.id !== U.id).sort((a, b) => (b.u || 0) - (a.u || 0));
    for (const x of docs) { const o = getP(x.data, 'ort'); if (o && o.ort === ort && o.strasse === strasse && has(o.ortsteil) && o.ortsteil !== '-') return o.ortsteil; }
    return '';
  }
  /* ---------- Vorschlagslisten: Kollegen und Straßen ---------- */
  const fold = s => (window.WGT ? window.WGT.fold(s) : String(s || '').toLowerCase().trim());
  const gradOf = t => { const m = /^(e?p[ho]?k|p[ho]?m|pka|e?k[ho]?k|kka|ka|p?or|pr|pd|lpd|kr|kor|kd|lkd)(in)?$/i.exec(t || ''); return m ? m[1].toUpperCase() + (m[2] ? 'in' : '') : ''; };
  const capW = n => (n && n === n.toLowerCase() ? n.replace(/(^|[\s-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()) : n);
  const parsePerson = s => { const t = String(s || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean); const g = gradOf(t[0]); return g ? { grad: g, name: capW(t.slice(1).join(' ')) } : { grad: '', name: capW(t.join(' ')) }; };
  /** Team (zuletzt im Dienst zuerst) plus alle Besatzungen früherer Vorgänge, nach Häufigkeit. */
  function crewPool() {
    const out = new Map();
    const add = (grad, name, n) => { if (!has(name)) return; const key = nameKey(name); const ex = out.get(key); if (ex) { ex.n += n; if (!ex.grad && has(grad)) ex.grad = grad; } else out.set(key, { grad: grad || '', name: String(name).trim(), n }); };
    for (const p of ((W() && W().team && W().team()) || [])) add(rankOfT(p), p.name, 0);
    for (const x of ((W() && W().docs()) || [])) { if (x.id === U.id) continue; for (const c of [...(getP(x.data, 'einsatz.kraefte') || []), ...(getP(x.data, 'einsatz.wagen') || []).flatMap(w => (w && Array.isArray(w.crew) ? w.crew : []))]) if (c) add(c.grad, c.name, 1); }
    return [...out.values()].sort((a, b) => b.n - a.n);
  }
  const markHit = (txt, q) => { const toks = fold(q).split(' ').filter(Boolean); const f = fold(txt); if (!toks.length || f.length !== String(txt).length) return esc(txt); const on = new Array(f.length).fill(false); for (const t of toks) { let i = -1; while ((i = f.indexOf(t, i + 1)) >= 0) if (i === 0 || f[i - 1] === ' ') { for (let j = i; j < i + t.length; j++) on[j] = true; break; } } let o = false, r = ''; [...String(txt)].forEach((c, i) => { if (on[i] !== o) { r += on[i] ? '<mark>' : '</mark>'; o = on[i]; } r += esc(c); }); return r + (o ? '</mark>' : ''); };
  function persItems(q, k) {
    const toks = fold(q).split(' ').filter(Boolean); if (!toks.length) return [];
    const d = doc(); const usedK = new Set(((d && getP(d.data, k)) || []).flatMap(w => (w && Array.isArray(w.crew) ? w.crew : [])).filter(c => c && has(c.name)).map(c => nameKey(c.name)));
    const hits = crewPool().filter(p => !usedK.has(nameKey(p.name)) && toks.every(t => fold(`${p.grad} ${p.name}`).split(' ').some(w => w.startsWith(t)))).slice(0, 7);
    const typed = parsePerson(q);
    const out = hits.map(p => ({ val: p, html: `<i class="w-pop-g">${esc(p.grad)}</i><span class="w-pop-m">${markHit(p.name, q)}</span>${p.n > 1 ? `<span class="w-pop-s">${p.n}×</span>` : ''}` }));
    if (has(typed.name) && !hits.some(p => nameKey(p.name) === nameKey(typed.name))) out.push({ val: typed, cls: 'w-pop-new', html: `<span class="w-pop-m">„${esc([typed.grad, typed.name].filter(Boolean).join(' '))}“ übernehmen</span>` });
    return hits.length ? [{ head: 'Aus deinem Team' }, ...out] : out;
  }
  /** Besatzungszeile: Treffer am Anfang des Nachnamens zuerst; Amtsbezeichnung nur als erstes von mehreren Wörtern („POK Mü“). */
  function crewItems(q, k, ci) {
    const toks = fold(q).split(' ').filter(Boolean); if (!toks.length) return [];
    const gT = toks.length > 1 && gradOf(toks[0]) ? fold(gradOf(toks[0])).replace(/in$/, '') : '';
    const nT = gT ? toks.slice(1) : toks;
    const rows = getP((doc() || {}).data, k);
    const usedK = new Set((Array.isArray(rows) ? rows : []).filter((r, i) => i !== ci && r && has(r.name)).map(r => nameKey(r.name)));
    const words = n => fold(n).split(/[\s-]+/).filter(Boolean);
    const last = n => { const w = words(n); return w[w.length - 1] || ''; };
    const hits = crewPool().filter(p => !usedK.has(nameKey(p.name)) && (!gT || fold(p.grad).startsWith(gT)) && nT.every(t => words(p.name).some(w => w.startsWith(t))))
      .map(p => ({ p, s: nT.length && last(p.name).startsWith(nT[nT.length - 1]) ? 0 : 1 }))
      .sort((a, b) => a.s - b.s || b.p.n - a.p.n || a.p.name.localeCompare(b.p.name, 'de')).slice(0, 8).map(x => x.p);
    const typed = parsePerson(q);
    const out = hits.map(p => ({ val: p, html: `<i class="w-pop-g">${esc(p.grad || teamRank(p.name))}</i><span class="w-pop-m">${markHit(p.name, nT.join(' '))}</span>` }));
    if (has(typed.name) && !hits.some(p => nameKey(p.name) === nameKey(typed.name))) out.push({ val: typed, cls: 'w-pop-new', html: `<span class="w-pop-m">„${esc([typed.grad, typed.name].filter(Boolean).join(' '))}“ übernehmen</span>` });
    return hits.length ? [{ head: 'Aus deinem Team' }, ...out] : out;
  }
  /** Gewählte Person in die Zeile der Besatzung schreiben (Amtsbezeichnung aus Vorschlag, Eingabe oder Team). */
  function setCrewRow(k, ci, p) {
    const d = doc(); if (!d || !p || !has(p.name)) return;
    const rows = Array.isArray(getP(d.data, k)) && getP(d.data, k).length ? JSON.parse(JSON.stringify(getP(d.data, k))) : [{}];
    const cur = rows[ci] || {};
    rows[ci] = { ...cur, grad: p.grad || cur.grad || teamRank(p.name) || '', name: p.name };
    setP(d.data, k, rows); persist(false); renderMain();
  }
  function strItems(q) {
    if (!window.WGT) return [];
    const d = doc(); const docs = ((W() && W().docs()) || []).filter(x => x.id !== (d && d.id)).sort((a, b) => (b.u || 0) - (a.u || 0));
    const last = docs.map(x => getP(x.data, 'ort.ort')).find(has) || '';
    return window.WGT.search(q, last, 14).map(s => ({ val: s, cls: 'w-pop-2', html: `<span class="w-pop-m">${markHit(s.strasse, q.replace(/\s+\d+\s?[a-zA-Z]?\s*$/, ''))}</span><span class="w-pop-s">${esc(s.plz)} ${esc(s.ort)}</span>` }));
  }
  const CB = { el: null, list: [], act: -1, picked: 0 };
  function cbClose() { const p = $('#wPop'); if (p) p.remove(); if (CB.el) { CB.el.setAttribute('aria-expanded', 'false'); CB.el.removeAttribute('aria-activedescendant'); } CB.el = null; CB.list = []; CB.act = -1; }
  function cbDraw(el) {
    CB.el = el; CB.list = el.dataset.combo === 'pers' ? persItems(el.value, el.dataset.ck) : el.dataset.combo === 'crew' ? crewItems(el.value, el.dataset.ck, Number(el.dataset.ci)) : strItems(el.value);
    let p = $('#wPop');
    if (!CB.list.length) { if (p) p.remove(); el.setAttribute('aria-expanded', 'false'); CB.act = -1; return; }
    if (!p || p.parentNode !== el.parentNode) { if (p) p.remove(); p = document.createElement('ul'); p.id = 'wPop'; p.className = 'w-pop'; p.setAttribute('role', 'listbox'); el.parentNode.append(p); el.setAttribute('aria-controls', 'wPop'); }
    if (CB.act < 0 || !CB.list[CB.act] || CB.list[CB.act].head) CB.act = CB.list.findIndex(x => !x.head);
    p.innerHTML = CB.list.map((it, i) => (it.head ? `<li class="w-pop-h" role="presentation">${esc(it.head)}</li>` : `<li role="option" id="wPop-${i}" data-i="${i}" class="${it.cls || ''}" aria-selected="${String(i === CB.act)}">${it.html}</li>`)).join('');
    el.setAttribute('aria-expanded', 'true'); if (CB.act >= 0) el.setAttribute('aria-activedescendant', 'wPop-' + CB.act);
  }
  function cbMove(dir) { const idx = CB.list.map((x, i) => (x.head ? -1 : i)).filter(i => i >= 0); if (!idx.length || !CB.el) return; const p = idx.indexOf(CB.act); CB.act = idx[(p + dir + idx.length) % idx.length]; const el = CB.el; cbDraw(el); const li = $(`#wPop [data-i="${CB.act}"]`); if (li) li.scrollIntoView({ block: 'nearest' }); }
  function addPers(k, ci, p, refocus) {
    const d = doc(); if (!d || !p || !has(p.name)) return;
    const cars = Array.isArray(getP(d.data, k)) && getP(d.data, k).length ? JSON.parse(JSON.stringify(getP(d.data, k))) : [{}];
    const car = cars[ci] || (cars[ci] = {}); const crew = (Array.isArray(car.crew) ? car.crew : []).filter(c => c && has(c.name));
    if (cars.some(w => w && Array.isArray(w.crew) && w.crew.some(c => c && nameKey(c.name) === nameKey(p.name)))) return;
    crew.push({ grad: p.grad || '', name: p.name }); car.crew = crew;
    setP(d.data, k, cars); persist(false); renderMain();
    if (refocus) { const el = $(`#wFields [data-combo="pers"][data-ci="${ci}"]`); if (el) el.focus(); }
  }
  function pickStreet(k, s) {
    const d = doc(); if (!d || !s) return;
    const o = { ...(getP(d.data, k) || {}), strasse: s.strasse, plz: s.plz, ort: s.ort };
    if (s.hn && !has(o.hausnr)) o.hausnr = s.hn;
    const mem = otMemory(s.ort, s.strasse); o.ortsteil = mem || '';
    if (!o.ortsteil) delete o.ortsteil;
    setP(d.data, k, o); persist(false); renderMain();
    const nx = $(`#wFields [data-k="${CSS.escape(k + (has(o.hausnr) ? '.ortsteil' : '.hausnr'))}"]`); if (nx && !(W().mobile() && has(o.hausnr))) nx.focus();
  }
  function cbPick(el, it) {
    const kind = el.dataset.combo, k = el.dataset.ck; CB.picked = Date.now();
    if (kind === 'pers') { const p = it ? it.val : parsePerson(el.value); cbClose(); addPers(k, Number(el.dataset.ci), p, true); }
    else if (kind === 'crew') { const p = it ? it.val : parsePerson(el.value); cbClose(); setCrewRow(k, Number(el.dataset.ci), p); }
    else if (kind === 'str' && it) { cbClose(); pickStreet(k, it.val); }
  }

  /* ---------- Karosserie-Picker ---------- */
  const KARO = (window.WVUF_CORE && window.WVUF_CORE.KAROSSERIE) || [];
  const SCHADEN = (window.WVUF_CORE && window.WVUF_CORE.SCHADEN) || {};
  const VERLAUF = [['punktuell', 'punktuell'], ['horizontal', 'horizontal'], ['vertikal', 'vertikal'], ['diagonal', 'diagonal'], ['flaechig', 'flächig']];
  const MATERIAL = [['kunststoff', 'Kunststoff'], ['gummi', 'Gummi'], ['metall', 'Metall'], ['glas', 'Glas'], ['holz', 'Holz'], ['mineral', 'Stein / Pflaster']];

  /* ======================= Schadensbild: Fahrzeugskizze ======================= */
  /** Draufsicht, Front oben, linke Fahrzeugseite links. Jede Fläche ist ein Fahrzeugteil aus dem Katalog. */
  const CAR_ZONES = [
    ['Frontschürze links', 46, 22, 46, 24], ['Frontschürze Mitte', 94, 22, 52, 24], ['Frontschürze rechts', 148, 22, 46, 24],
    ['Scheinwerfer links', 46, 48, 34, 20], ['Scheinwerfer rechts', 160, 48, 34, 20],
    ['Motorhaube', 82, 48, 76, 82],
    ['Kotflügel vorne links', 46, 70, 34, 60], ['Kotflügel vorne rechts', 160, 70, 34, 60],
    ['Frontscheibe', 60, 132, 120, 28],
    ['Vordertür links', 46, 162, 30, 80], ['Vordertür rechts', 164, 162, 30, 80],
    ['Hintertür links', 46, 244, 30, 74], ['Hintertür rechts', 164, 244, 30, 74],
    ['Dach', 78, 162, 84, 156],
    ['Seitenwand hinten links', 46, 320, 34, 78], ['Seitenwand hinten rechts', 160, 320, 34, 78],
    ['Heckscheibe', 82, 320, 76, 24], ['Heckklappe', 82, 346, 76, 70],
    ['Rückleuchte links', 46, 400, 34, 16], ['Rückleuchte rechts', 160, 400, 34, 16],
    ['Heckschürze links', 46, 418, 46, 22], ['Heckschürze Mitte', 94, 418, 52, 22], ['Heckschürze rechts', 148, 418, 46, 22]
  ];
  const CAR_OUT = [
    ['Außenspiegel links', 20, 150, 24, 14, 5], ['Außenspiegel rechts', 196, 150, 24, 14, 5],
    ['Felge vorne links', 32, 84, 12, 38, 4], ['Felge vorne rechts', 196, 84, 12, 38, 4],
    ['Felge hinten links', 32, 336, 12, 38, 4], ['Felge hinten rechts', 196, 336, 12, 38, 4]
  ];
  /* Rundum-Ansicht: neben der Draufsicht die vier Seiten – jede Fläche ein Teil aus dem Katalog, [Name, x, y, Breite, Höhe, Rundung].
     Die Reihenfolge ist die Stapelung: Radlauf, Reifen und Felge liegen über den Blechteilen. */
  // Linke Fahrzeugseite (Front zeigt nach links), 440 × 196
  const CAR_SIDE = [
    ['Dach', 150, 26, 170, 16, 8], ['Motorhaube', 36, 84, 104, 12, 6], ['Heckklappe', 326, 84, 88, 12, 6],
    ['Scheinwerfer links', 22, 98, 40, 18], ['Frontschürze links', 20, 118, 44, 44, 8],
    ['Kotflügel vorne links', 64, 98, 76, 44], ['A-Säule links', 140, 48, 14, 48], ['Seitenscheibe vorne links', 156, 48, 68, 46],
    ['B-Säule links', 226, 46, 10, 50], ['Seitenscheibe hinten links', 238, 48, 58, 46], ['C-Säule links', 298, 48, 18, 48],
    ['Vordertür links', 142, 98, 88, 52], ['Hintertür links', 232, 98, 72, 52], ['Schweller links', 138, 152, 154, 14, 4],
    ['Seitenwand hinten links', 306, 98, 72, 44], ['Rückleuchte links', 380, 98, 38, 18], ['Heckschürze links', 376, 118, 44, 44, 8],
    ['Außenspiegel links', 146, 86, 22, 12, 6],
    // Radlauf als breiter Bogen um ein kleineres Rad – so lässt er sich mit dem Finger treffen
    ['Radlauf vorne links', 62, 116, 76, 60, 38], ['Radlauf hinten links', 292, 116, 76, 60, 38],
    ['Reifen vorne links', 80, 134, 40, 40, 20], ['Reifen hinten links', 310, 134, 40, 40, 20],
    ['Felge vorne links', 90, 144, 20, 20, 10], ['Felge hinten links', 320, 144, 20, 20, 10]
  ];
  // Rechte Fahrzeugseite: gespiegelt (Front zeigt nach rechts)
  const CAR_SIDE_R = CAR_SIDE.map(([n, x, y, w, h, rx]) => [n.replace(/ links$/, ' rechts'), 440 - x - w, y, w, h, rx]);
  // Von vorn (man steht vor dem Wagen: seine rechte Seite ist im Bild links), 300 × 200
  const CAR_FRONT = [
    ['Dach', 84, 12, 132, 14, 7], ['Frontscheibe', 76, 28, 148, 46, 8], ['A-Säule rechts', 62, 28, 12, 46], ['A-Säule links', 226, 28, 12, 46],
    ['Außenspiegel rechts', 30, 64, 28, 14, 6], ['Außenspiegel links', 242, 64, 28, 14, 6],
    ['Motorhaube', 62, 76, 176, 36, 8], ['Kotflügel vorne rechts', 40, 84, 20, 52, 6], ['Kotflügel vorne links', 240, 84, 20, 52, 6],
    ['Scheinwerfer rechts', 62, 114, 54, 22], ['Scheinwerfer links', 184, 114, 54, 22],
    ['Frontschürze rechts', 40, 138, 72, 40, 8], ['Frontschürze Mitte', 114, 138, 72, 40], ['Frontschürze links', 188, 138, 72, 40, 8],
    ['Kennzeichen vorne', 122, 144, 56, 14, 3], ['Nebelscheinwerfer rechts', 54, 160, 28, 12, 6], ['Nebelscheinwerfer links', 218, 160, 28, 12, 6],
    ['Reifen vorne rechts', 44, 180, 36, 14, 4], ['Reifen vorne links', 220, 180, 36, 14, 4]
  ];
  // Von hinten (seine linke Seite ist im Bild links), 300 × 200
  const CAR_REAR = [
    ['Dach', 84, 12, 132, 14, 7], ['Heckscheibe', 76, 28, 148, 44, 8], ['C-Säule links', 62, 28, 12, 44], ['C-Säule rechts', 226, 28, 12, 44],
    ['Außenspiegel links', 30, 64, 28, 14, 6], ['Außenspiegel rechts', 242, 64, 28, 14, 6],
    ['Heckklappe', 62, 74, 176, 62, 8], ['Seitenwand hinten links', 40, 84, 20, 52, 6], ['Seitenwand hinten rechts', 240, 84, 20, 52, 6],
    ['Rückleuchte links', 62, 96, 44, 22], ['Rückleuchte rechts', 194, 96, 44, 22],
    ['Heckschürze links', 40, 138, 72, 40, 8], ['Heckschürze Mitte', 114, 138, 72, 40], ['Heckschürze rechts', 188, 138, 72, 40, 8],
    ['Kennzeichen hinten', 122, 144, 56, 14, 3], ['Anhängerkupplung', 140, 164, 20, 12, 4], ['Auspuff', 74, 166, 26, 10, 5],
    ['Reifen hinten links', 44, 180, 36, 14, 4], ['Reifen hinten rechts', 220, 180, 36, 14, 4]
  ];
  const CAR_ANSICHT = [['oben', 'Oben'], ['links', 'Links'], ['vorn', 'Vorn'], ['rechts', 'Rechts'], ['hinten', 'Hinten']];
  const CAR_PARTS = new Set([...CAR_ZONES, ...CAR_OUT, ...CAR_SIDE, ...CAR_SIDE_R, ...CAR_FRONT, ...CAR_REAR].map(z => z[0]));
  /** Verlauf über mehrere Teile: p.name ist das erste Teil, p.weg die weiteren in ihrer Reihenfolge. */
  const wegVon = p => (p && Array.isArray(p.weg) ? p.weg.filter(Boolean) : []);
  const partKurz = p => { const w = wegVon(p); return w.length ? `${p.name} → ${w[w.length - 1]}` : (p && p.name) || ''; };
  function carSvg(k, names, weg = [], zug = []) {
    const cls = n => (zug.includes(n) ? ' zug' : names.includes(n) ? ' on' : weg.includes(n) ? ' weg' : '');
    const z = ([n, x, y, w, h, rx = 5]) => `<rect class="w-z${cls(n)}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" data-part="${esc(k)}" data-v="${esc(n)}" role="button" tabindex="0" aria-pressed="${String(names.includes(n) || weg.includes(n) || zug.includes(n))}" aria-label="${esc(n)}"><title>${esc(n)}</title></rect>`;
    const an = U.carView[k] || 'oben', zugAn = U.carZug === k ? ' zug' : '';
    if (an === 'links' || an === 'rechts') {
      const vorn = an === 'links' ? 30 : 410, hinten = an === 'links' ? 410 : 30;
      return `<svg class="w-car-svg${zugAn}" viewBox="0 0 440 196" role="group" aria-label="Fahrzeug von ${an} – beschädigte Stelle antippen">
        <text class="w-car-t" x="${vorn}" y="14" text-anchor="middle">VORN</text><text class="w-car-t" x="${hinten}" y="14" text-anchor="middle">HINTEN</text>
        <text class="w-car-t" x="220" y="192" text-anchor="middle">${an === 'links' ? 'LINKE' : 'RECHTE'} SEITE</text>
        <line class="w-car-boden" x1="8" y1="176" x2="432" y2="176"/>
        ${(an === 'links' ? CAR_SIDE : CAR_SIDE_R).map(z).join('')}
        <g class="w-car-l quer" aria-hidden="true">${[[102, 108, 'Kotflügel'], [186, 127, 'Tür vorn'], [268, 127, 'Tür hinten'], [342, 108, 'Seitenwand'], [215, 159.5, 'Schweller'], [235, 34.5, 'Dach'], [190, 72, 'Scheibe'], [267, 72, 'Scheibe'], [42, 142, 'Schürze'], [398, 142, 'Schürze']].map(([x, y, t]) => `<text x="${an === 'links' ? x : 440 - x}" y="${y}">${t}</text>`).join('')}</g>
      </svg>`;
    }
    if (an === 'vorn' || an === 'hinten') {
      const li = an === 'vorn' ? 'RECHTS' : 'LINKS', re = an === 'vorn' ? 'LINKS' : 'RECHTS'; // von vorn gesehen liegt die rechte Fahrzeugseite im Bild links
      return `<svg class="w-car-svg${zugAn}" viewBox="0 0 300 200" role="group" aria-label="Fahrzeug von ${an} – beschädigte Stelle antippen">
        <text class="w-car-t" x="150" y="8" text-anchor="middle">${an === 'vorn' ? 'VON VORN' : 'VON HINTEN'}</text>
        <text class="w-car-t" x="12" y="110" text-anchor="middle" transform="rotate(-90 12 110)">${li}</text><text class="w-car-t" x="288" y="110" text-anchor="middle" transform="rotate(90 288 110)">${re}</text>
        ${(an === 'vorn' ? CAR_FRONT : CAR_REAR).map(z).join('')}
        <g class="w-car-l quer" aria-hidden="true">${(an === 'vorn' ? [[150, 52, 'Scheibe'], [150, 95, 'Haube'], [76, 152, 'Schürze'], [224, 152, 'Schürze'], [150, 170, 'Schürze']] : [[150, 51, 'Scheibe'], [150, 126, 'Heckklappe'], [76, 152, 'Schürze'], [224, 152, 'Schürze']]).map(([x, y, t]) => `<text x="${x}" y="${y}">${t}</text>`).join('')}</g>
      </svg>`;
    }
    return `<svg class="w-car-svg${zugAn}" viewBox="0 0 240 462" role="group" aria-label="Fahrzeug von oben – beschädigte Stelle antippen">
      <defs><clipPath id="wCarClip-${esc(k.replace(/\W/g, '_'))}"><rect x="44" y="20" width="152" height="422" rx="38"/></clipPath></defs>
      <text class="w-car-t" x="120" y="12" text-anchor="middle">VORNE</text>
      <text class="w-car-t" x="120" y="458" text-anchor="middle">HINTEN</text>
      <text class="w-car-t" x="10" y="235" text-anchor="middle" transform="rotate(-90 10 235)">LINKS</text>
      <text class="w-car-t" x="230" y="235" text-anchor="middle" transform="rotate(90 230 235)">RECHTS</text>
      ${CAR_OUT.map(z).join('')}
      <rect class="w-car-body" x="44" y="20" width="152" height="422" rx="38"/>
      <g clip-path="url(#wCarClip-${esc(k.replace(/\W/g, '_'))})">${CAR_ZONES.map(z).join('')}</g>
      <g class="w-car-l" aria-hidden="true"><text x="120" y="92">Haube</text><text x="120" y="149">Scheibe</text><text x="120" y="243">Dach</text><text x="120" y="335">Scheibe</text><text x="120" y="384">Heck</text><text x="61" y="205">Tür</text><text x="179" y="205">Tür</text><text x="61" y="284">Tür</text><text x="179" y="284">Tür</text></g>
    </svg>`;
  }
  /** Ein Strich über die Skizze ist zu Ende: ab zwei Flächen ein Verlauf (Richtung aus dem Strich – nur in den Seitenansichten,
   *  in der Draufsicht sagt der Strich nichts über waagerecht oder senkrecht); eine Fläche allein wird für das Antippen gemerkt. */
  function carZugStrich(g) {
    if (!g || U.carZug !== g.k) return;
    if (g.namen.length < 2) { const n = g.namen[0]; if (n && !U.carWeg.includes(n)) U.carWeg.push(n); renderMain(); return; }
    const dx = Math.abs(g.x1 - g.x0), dy = Math.abs(g.y1 - g.y0), an = U.carView[g.k] || 'oben';
    carZugFertig(g.k, g.namen, an === 'oben' ? '' : dy <= dx * 0.4 ? 'horizontal' : dx <= dy * 0.4 ? 'vertikal' : 'diagonal');
  }
  /** Verlauf als einen Eintrag ablegen: erstes Teil als name, die weiteren in weg. Höhe, Art und Lack trägt man wie bei einem Teil ein. */
  function carZugFertig(k, namen, verlauf) {
    const d = doc(); namen = (namen || []).filter(Boolean); if (!d || namen.length < 2) return;
    const a = Array.isArray(getP(d.data, k)) ? getP(d.data, k).slice() : [];
    a.push({ name: namen[0], weg: namen.slice(1), alt: 'nein', ...(verlauf ? { verlauf } : {}) });
    setP(d.data, k, a); U.carZug = ''; U.carWeg = [];
    persist(false); renderMain();
    setTimeout(() => { const c = $(`#wpart-${a.length - 1}`); if (c) c.scrollIntoView({ block: 'nearest' }); }, 30);
  }
  function partsHtml(f, k, parts) {
    const names = parts.filter(p => p && !wegVon(p).length).map(p => p.name); // einzeln gewählte Teile; Verläufe über mehrere Teile stehen daneben
    const wegNamen = parts.filter(p => wegVon(p).length).flatMap(p => [p.name, ...wegVon(p)]), laeufe = parts.filter(p => wegVon(p).length).map(partKurz);
    const an = U.carView[k] || 'oben', zugAn = !f.nurOrt && U.carZug === k;
    const tabs = `<div class="w-chips w-car-tabs" role="group" aria-label="Ansicht des Fahrzeugs">${CAR_ANSICHT.map(([v, l]) => `<button type="button" class="chip sm" data-car-view="${esc(k)}" data-v="${v}" aria-pressed="${String(an === v)}">${l}</button>`).join('')}</div>`;
    // Verlauf über mehrere Teile (z. B. Kratzer vom Radlauf bis zur Tür): mit dem Finger über die Flächen fahren oder sie nacheinander antippen
    const zugHtml = f.nurOrt ? '' : `<div class="w-car-zug"><button type="button" class="chip" data-car-zug="${esc(k)}" aria-pressed="${String(zugAn)}">Verlauf über mehrere Teile</button>${zugAn ? `<p class="w-hint">Mit dem Finger vom Anfang bis zum Ende des Schadens über die Teile fahren – oder die Teile nacheinander antippen.</p>${U.carWeg.length ? `<p class="w-hint w-car-hint"><b>${esc(U.carWeg.join(' → '))}</b></p><div class="w-chips"><button type="button" class="chip" data-car-zug-ok="${esc(k)}"${U.carWeg.length < 2 ? ' disabled' : ''}>Übernehmen</button><button type="button" class="chip sm" data-car-zug-x="${esc(k)}">Verwerfen</button></div>` : ''}` : ''}</div>`;
    // Seltenere Teile (Säulen, Seitenscheiben, Schweller, Radläufe, Reifen …) als Chips, zugeklappt bis gebraucht
    const rest = KARO.flatMap(b => b.rows.flat()).filter(n => !CAR_PARTS.has(n));
    const restOn = rest.filter(n => names.includes(n)).length, openRest = U.moreParts[k] || restOn > 0;
    const more = `<div class="w-car-more"><button type="button" class="w-more-btn" data-more-parts="${esc(k)}" aria-expanded="${openRest}">Weitere Teile${restOn ? ` · ${restOn} gewählt` : ''}<span aria-hidden="true">${openRest ? '−' : '+'}</span></button>${openRest ? `<div class="w-chips w-rest">${rest.map(n => `<button type="button" class="chip sm w-part-chip" data-part="${esc(k)}" data-v="${esc(n)}" aria-pressed="${String(names.includes(n))}">${esc(n)}</button>`).join('')}</div>` : ''}</div>`;
    const sel = names.filter(Boolean);
    const grid = `<div class="w-car"><div class="w-car-pic${an === 'oben' ? '' : ' quer'}">${tabs}${carSvg(k, names, wegNamen, zugAn ? U.carWeg : [])}${zugHtml}</div><div class="w-car-side"><p class="w-hint w-car-hint">${sel.length ? `<b>${sel.length} ${sel.length === 1 ? 'Teil' : 'Teile'}:</b> ${esc(sel.join(', '))}` : 'Auf der Skizze die beschädigten Stellen antippen – erneut tippen hebt die Auswahl auf.'}${laeufe.length ? ` <b>${laeufe.length === 1 ? 'Verlauf' : 'Verläufe'}:</b> ${esc(laeufe.join('; '))}` : ''}</p>${more}</div></div>`;
    // nurOrt: nur markieren, wo – ohne Art, Höhe und Lack je Teil (z. B. wo das flüchtige Fahrzeug beschädigt sein soll)
    if (f.nurOrt) return `<div class="w-q full">${label(f)}${grid}</div>`;
    const cards = parts.map((p, i) => {
      const base = `${k}.${i}`;
      const arten = Array.isArray(p.arten) ? p.arten : [];
      const mat = Array.isArray(p.material) ? p.material : [];
      return `<div class="w-sub w-part-card" id="wpart-${i}"><div class="w-sub-h"><b>${esc(partKurz(p))}</b>${wegVon(p).length > 1 ? `<span class="w-hint w-part-ueber">über ${esc(wegVon(p).slice(0, -1).join(', '))}</span>` : ''}<span class="grow"></span>${i > 0 ? `<button type="button" class="link" data-part-copy="${esc(k)}" data-i="${i}">↩ wie ${esc(partKurz(parts[i - 1]))}</button>` : ''}<button type="button" class="link danger" data-part-del="${esc(k)}" data-i="${i}">Entfernen</button></div><div class="w-grid">
        <div class="w-q full"><span class="w-lbl">Art der Beschädigung <i class="w-hint-i">(Mehrfachauswahl)</i></span><div class="w-chips">${Object.entries(SCHADEN).map(([val, s]) => `<button type="button" class="chip" data-toggle="${base}.arten" data-v="${val}" aria-pressed="${String(arten.includes(val))}">${esc(s.label)}</button>`).join('')}</div><input class="input" data-k="${base}.artFrei" value="${esc(p.artFrei ?? '')}" placeholder="Weitere Beschädigung mit Artikel, z. B. „eine Lackabplatzung“" enterkeyhint="next" autocomplete="off" maxlength="120" style="margin-top:8px"></div>
        <div class="w-q full"><span class="w-lbl">Verlauf</span><div class="w-chips">${VERLAUF.map(([val, lab]) => `<button type="button" class="chip" data-set="${base}.verlauf" data-v="${val}" aria-pressed="${String(p.verlauf === val)}">${lab}</button>`).join('')}</div></div>
        <div class="w-q half"><label class="w-lbl" for="${fid(base + '.von')}">Anstoßhöhe von (cm)</label><div class="w-num"><button type="button" class="step" data-step="${base}.von" data-d="-5">−5</button><input class="input mono" type="number" inputmode="numeric" id="${fid(base + '.von')}" data-k="${base}.von" data-num="1" value="${esc(p.von ?? '')}" min="0" max="400" placeholder="–"><button type="button" class="step" data-step="${base}.von" data-d="5">+5</button></div><div class="w-quick">${[30, 40, 50, 60, 70].map(n => `<button type="button" class="chip sm" data-set="${base}.von" data-v="${n}" data-n="1" aria-pressed="${String(Number(p.von) === n)}">${n}</button>`).join('')}</div></div>
        <div class="w-q half"><label class="w-lbl" for="${fid(base + '.bis')}">bis (cm)</label><div class="w-num"><button type="button" class="step" data-step="${base}.bis" data-d="-5">−5</button><input class="input mono" type="number" inputmode="numeric" id="${fid(base + '.bis')}" data-k="${base}.bis" data-num="1" value="${esc(p.bis ?? '')}" min="0" max="400" placeholder="–"><button type="button" class="step" data-step="${base}.bis" data-d="5">+5</button></div><div class="w-quick">${[30, 40, 50, 60, 70].map(n => `<button type="button" class="chip sm" data-set="${base}.bis" data-v="${n}" data-n="1" aria-pressed="${String(Number(p.bis) === n)}">${n}</button>`).join('')}</div></div>
        <div class="w-q half"><span class="w-lbl">Fremdlackanhaftung?</span><div class="w-seg"><button type="button" class="w-opt yes" data-set="${base}.fremdlack" data-v="ja" aria-pressed="${String(p.fremdlack === 'ja')}">Ja</button><button type="button" class="w-opt no" data-set="${base}.fremdlack" data-v="nein" aria-pressed="${String(p.fremdlack === 'nein')}">Nein</button></div></div>
        ${p.fremdlack === 'ja' ? `<div class="w-q half"><label class="w-lbl" for="${fid(base + '.farbe')}">Farbe des Fremdlacks</label><input class="input" id="${fid(base + '.farbe')}" data-k="${base}.farbe" value="${esc(p.farbe ?? '')}" placeholder="z. B. rot" autocomplete="off" maxlength="40"><div class="w-quick">${FARBEN.map(c => `<button type="button" class="chip sm" data-set="${base}.farbe" data-v="${c}" aria-pressed="${String(p.farbe === c)}">${c}</button>`).join('')}</div></div>` : '<div class="w-q half"></div>'}
        <div class="w-q full"><span class="w-lbl">Weiteres Fremdmaterial</span><div class="w-chips">${MATERIAL.map(([val, lab]) => `<button type="button" class="chip" data-toggle="${base}.material" data-v="${val}" aria-pressed="${String(mat.includes(val))}">${lab}</button>`).join('')}</div></div>
        <div class="w-q full"><span class="w-lbl">Altschaden?</span><div class="w-seg"><button type="button" class="w-opt" data-set="${base}.alt" data-v="nein" aria-pressed="${String(p.alt === 'nein')}">Nein, frisch</button><button type="button" class="w-opt" data-set="${base}.alt" data-v="moeglich" aria-pressed="${String(p.alt === 'moeglich')}">Unklar</button><button type="button" class="w-opt" data-set="${base}.alt" data-v="ja" aria-pressed="${String(p.alt === 'ja')}">Ja, alt</button></div></div>
        <div class="w-q full"><label class="w-lbl" for="${fid(base + '.notiz')}">Ergänzung (optional)</label><input class="input" id="${fid(base + '.notiz')}" data-k="${base}.notiz" value="${esc(p.notiz ?? '')}" placeholder="Ganzer Satz, z. B. „Der Verlauf steigt nach hinten leicht an.“" enterkeyhint="next" autocomplete="off" maxlength="300"></div>
      </div></div>`;
    }).join('');
    return `<div class="w-q full">${label(f)}${grid}${parts.length ? `<p class="w-hint">${parts.length} ${parts.length === 1 ? 'Teil' : 'Teile'} gewählt – Details unten. Die Anstoßhöhe immer über der Fahrbahnoberfläche messen und mit Maßstab fotografieren.</p>` : '<p class="w-hint">Beschädigte Teile antippen – danach erscheinen die Details je Teil.</p>'}${cards}</div>`;
  }

  /* ======================= Vorgangsliste ======================= */
  function renderList() {
    const host = $('#wList'); if (!host) return;
    const alle = (W() && W().docs()) || [];
    const teil = VG ? VG.partIds(alle) : new Set();
    const docs = alle.filter(d => !teil.has(d.id)); // Abschnitte stehen in ihrem Vorgang, nicht einzeln in der Liste
    const cur = doc(), curVg = vgOf(cur), onId = curVg ? curVg.id : U.id;
    const q = (($('#search') || {}).value || '').trim().toLocaleLowerCase('de');
    const rows = docs.slice().sort((a, b) => (b.u || b.updatedAt || 0) - (a.u || a.updatedAt || 0)).filter(d => !q || (d.title + ' ' + (mod(d) ? mod(d).subtitle(d.data) : '')).toLocaleLowerCase('de').includes(q));
    $('#wCount').textContent = docs.length;
    if (!rows.length) { host.innerHTML = `<div class="empty w-empty"><h3>${docs.length ? 'Nichts gefunden' : 'Noch kein Vorgang'}</h3><p>${docs.length ? 'Suche anpassen.' : 'Ein Vorgang führt dich Schritt für Schritt durch die Aufnahme – alles wird verschlüsselt gespeichert, du kannst jederzeit unterbrechen.'}</p>${docs.length ? '' : `<div class="row">${creatable().map((m, i) => `<button type="button" class="btn ${i ? 'btn-ghost' : 'btn-accent'} btn-sm" data-w="new" data-mod="${esc(m.id)}">${esc(lab(m, 'newBtn', 'Neue ' + m.name.replace(/ ohne Personenschaden$/, '')))}</button>`).join('')}</div>`}</div>`; return; }
    host.innerHTML = `<ul class="w-docs">${rows.map(d => {
      const m = mod(d); const total = m ? visibleSteps(m, d.data).length : 1;
      const pct = d.status === 'fertig' ? 100 : Math.round(Math.min(d.step, total) / (total || 1) * 100);
      const pill = d.status === 'fertig' ? 'Fertig' : m && typeof m.pill === 'function' ? m.pill(d.data) : pct + ' %';
      return `<li data-sw="${d.id}"><button type="button" class="w-sw-del" data-sw-del="${d.id}" tabindex="-1" aria-hidden="true"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>Löschen</button><button type="button" class="w-doc${d.id === onId ? ' on' : ''}" data-open="${d.id}"><span class="w-doc-tile${d.status === 'fertig' ? ' done' : ''}">${m ? esc(m.kurz) : '?'}</span><span class="w-doc-main"><span class="w-doc-t">${esc(d.title || (m ? m.name : 'Vorgang'))}</span><span class="w-doc-s">${esc(m ? m.subtitle(d.data) || m.name : d.type)}</span></span><span class="w-doc-side"><span class="pill ${d.status === 'fertig' ? 'pill-lime' : 'pill-quiet'}">${esc(pill)}</span><span class="w-doc-when">${fmtWhen(d.u || d.updatedAt)}</span></span></button></li>`;
    }).join('')}</ul>`;
  }

  /* ---------- Vorgangsliste: nach links wischen löscht (mit Rückgängig) ----------
     Ganz durchwischen (über 45 % der Breite) löscht sofort; ein kürzerer Wisch lässt die Zeile offen und zeigt „Löschen“ zum Antippen. */
  const SW = { li: null, mode: '', x0: 0, y0: 0, base: 0, dx: 0, w: 0, id: null, pid: null, at: 0 };
  const SW_OPEN = 104;
  function swSet(li, x, anim) { const c = $('.w-doc', li); if (!c) return; c.style.transition = anim ? 'transform .24s var(--ease-out)' : 'none'; c.style.transform = x ? `translateX(${x}px)` : ''; }
  function swClose(except) { $$('#wList li.open').forEach(li => { if (li !== except) { li.classList.remove('open'); swSet(li, 0, true); } }); }
  function swDelete(id, li) {
    const d = W().find(id); if (!d) return;
    const title = String(d.title || 'Vorgang');
    const go = () => { const offen = U.id === id || (vgOf(doc()) || {}).id === id; const snap = removeDoc(d); if (!snap) return; if (offen) { U.id = null; U.view = 'list'; renderMain(); } renderList(); W().toast(`Gelöscht: ${title.length > 40 ? title.slice(0, 39) + '…' : title}`, { undo: snap }); };
    if (!li || matchMedia('(prefers-reduced-motion: reduce)').matches) return go();
    li.classList.add('gone'); const c = $('.w-doc', li); c.style.transition = 'transform .2s var(--ease-out)'; c.style.transform = 'translateX(-110%)';
    setTimeout(go, 200);
  }
  /** Vorgang löschen – ein Vorgang aus Abschnitten nimmt seine Abschnitte mit. Liefert den Stand davor (für „Rückgängig“). */
  function removeDoc(d) {
    if (!d) return null;
    if (d.type !== 'vorgang' || !VG) return W().remove(d.id);
    const snap = W().snapshot();
    for (const t of (Array.isArray(d.data && d.data.teile) ? d.data.teile : [])) if (t && t.id) W().remove(t.id);
    return W().remove(d.id) ? snap : null;
  }
  const wl = $('#wList');
  if (wl) {
    wl.addEventListener('pointerdown', e => {
      const li = e.target.closest('li[data-sw]'); if (!li || e.button > 0 || e.target.closest('.w-sw-del')) return;
      swClose(li);
      const base = li.classList.contains('open') ? -SW_OPEN : 0;
      Object.assign(SW, { li, mode: '', x0: e.clientX, y0: e.clientY, base, dx: base, w: li.offsetWidth, id: li.dataset.sw, pid: e.pointerId });
    });
    wl.addEventListener('pointermove', e => {
      if (!SW.li || e.pointerId !== SW.pid) return;
      const dx = e.clientX - SW.x0, dy = e.clientY - SW.y0;
      if (!SW.mode) {
        if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { SW.li = null; return; } // senkrecht: Liste scrollt
        if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.2 || (dx > 0 && !SW.base)) return;
        SW.mode = 'x'; SW.li.classList.add('sw'); try { SW.li.setPointerCapture(e.pointerId); } catch (er) { /* egal */ }
      }
      const x = Math.min(0, SW.base + dx); SW.dx = x;
      SW.li.classList.toggle('arm', -x > SW.w * 0.45);
      swSet(SW.li, x, false);
    });
    const swEnd = e => {
      if (!SW.li || e.pointerId !== SW.pid) return;
      const li = SW.li; SW.li = null;
      if (SW.mode !== 'x') return;
      SW.at = Date.now(); li.classList.toggle('sw', false);
      if (e.type === 'pointerup' && -SW.dx > SW.w * 0.45) { li.classList.toggle('arm', false); li.classList.toggle('open', false); swDelete(SW.id, li); }
      else if (-SW.dx > 56) { li.classList.toggle('arm', false); li.classList.add('open'); swSet(li, -SW_OPEN, true); }
      else { li.classList.toggle('arm', false); li.classList.toggle('open', false); swSet(li, 0, true); }
    };
    wl.addEventListener('pointerup', swEnd); wl.addEventListener('pointercancel', swEnd);
    document.addEventListener('pointerdown', e => { if (!e.target.closest || !e.target.closest('#wList li.open')) swClose(); }, true);
  }

  /* ======================= Assistent ======================= */
  function renderMain() {
    const host = $('#wMain'); if (!host) return;
    const d = doc();
    document.body.classList.toggle('w-open', U.view !== 'list' && !!d);
    if (!d || U.view === 'list') { U.view = 'list'; FOLIE = 'list'; host.style.minHeight = ''; remember(); host.innerHTML = introHtml(); return; }
    const m = mod(d);
    if (!m) { host.innerHTML = `<div class="empty w-empty"><h3>Unbekanntes Modul „${esc(d.type)}“</h3><p>Dieser Vorgang stammt aus einer neueren Version.</p></div>`; return; }
    if (m.migrate && m.migrate(d.data)) persist(false);
    if (typeof m.upgrade === 'function') { const nd = m.upgrade(d.data); if (nd && typeof nd === 'object') { d.data = nd; persist(true); } }
    syncVorgang(d.type === 'vorgang' ? d : vgOf(d)); // Nummern und Kontext aus den anderen Abschnitten, bevor gezeichnet wird
    { let tt = ''; try { tt = (m.title(d.data) || '').slice(0, 120); } catch (e) { tt = ''; } if (tt && tt !== d.title) persist(true); } // veralteten Titel (z. B. nach Umbenennung eines Moduls) beim Öffnen auffrischen
    U.lastJson = stable(d.data);
    const anker = ankerMerken(host), hoch = host.getBoundingClientRect().height;
    if (m.screen) { const api = screenApi(d); host.innerHTML = m.screen.render(d, api); remember(); if (m.screen.mounted) m.screen.mounted(host, api); }
    else if (U.view === 'result') { host.innerHTML = resultHtml(d, m); remember(); }
    else wizardHtml(host, d, m);
    { const rail = host.querySelector('.fo-rail'), an = rail && rail.querySelector('.fo-strang.on'); if (an && rail.scrollWidth > rail.clientWidth) rail.scrollLeft = an.offsetLeft - (rail.clientWidth - an.offsetWidth) / 2; } // bei vielen Abschnitten: die eigene Spur in die Mitte
    // Neue Folie beginnt oben; dieselbe Folie bleibt stehen, wo sie war
    const key = `${d.id}|${m.screen ? (typeof m.screen.key === 'function' ? m.screen.key(d) : '') : U.view === 'result' ? 'r' : 'w' + U.step}`;
    if (key !== FOLIE) { FOLIE = key; host.style.minHeight = ''; window.scrollTo(0, 0); }
    else {
      // Wird die Folie durch eine Antwort kürzer, darf die Seite nicht nachrutschen: Höhe halten, bis die Folie wechselt
      host.style.minHeight = Math.max(hoch, parseFloat(host.style.minHeight) || 0) + 'px';
      ankerSetzen(host, anker);
    }
  }
  /** Eine Folie des Assistenten: Fragen eines Themas, darunter „Zurück / Weiter“. */
  function wizardHtml(host, d, m) {
    const steps = visibleSteps(m, d.data);
    U.step = Math.max(0, Math.min(U.step, steps.length - 1));
    const st = steps[U.step];
    U.vis = visibleKeys(st, d.data);
    const vg0 = m.vg && VG ? vgOf(d) : null;
    VGX = vg0 ? VG.sicht(vg0.data, d) : null;
    if (U.vgDoc !== d.id) { U.vgDoc = d.id; U.vgAuf = new Set(); }
    const phases = [...new Set(steps.map(s => s.phase))];
    const prev = $('#wPreview') && $('#wPreview').open;
    const sub = phases.length > 1 ? st.phase : '';
    const phasen = steps.reduce((P, s) => { const l = P[P.length - 1]; if (l && l[0] === s.phase) l[1]++; else P.push([s.phase, 1]); return P; }, []); // Phasen in der Reihenfolge der Folien
    const last = U.step >= steps.length - 1;
    host.innerHTML = `
      ${kopf(d, { sub, phasen, pos: [U.step + 1, steps.length], jump: steps.length > 3, titel: R(st.title, d.data), lead: st.lead ? R(st.lead, d.data) : '' })}
      <div class="w-step${st.luft ? ' luft' : ''}" data-step="${esc(st.id)}">
        <div class="w-grid" id="wFields">${st.fields.filter(f => !f.when || f.when(d.data)).map(f => fieldHtml(f, d.data)).join('')}</div>
      </div>
      ${m.noPreview || st.ohneWeiter ? '' : `<details class="w-preview" id="wPreview" ${prev ? 'open' : ''}><summary>So steht es im Bericht</summary><pre class="w-pre" id="wPre">${esc(m.preview(st.id, d.data) || '– noch nichts erfasst –')}</pre></details>`}
      ${fuss({ back: U.step > 0 ? { attr: 'data-w="prev"' } : null, next: st.ohneWeiter ? null : last ? { label: 'Fertig', attr: 'data-w="finish"', ok: true } : { attr: 'data-w="next"' } })}`;
    VGX = null;
    remember();
    layoutSentences();
    mountCustom(d, m);
    mountRad(host);
  }
  const visibleKeys = (st, data) => st.fields.filter(f => !f.when || f.when(data)).map(f => f.k || f.text).join('|');

  function introHtml() {
    const mods = creatable();
    return `<div class="w-intro">
      <span class="spaced">Schriftliche Arbeiten</span>
      <h2 class="w-intro-h">Aufnehmen, ohne zu tippen.</h2>
      <p class="w-intro-p">Fragen beantworten – Ja/Nein, antippen, Zahlen – und am Ende steht ein fertiger Text in sauberer Satzführung, bei der Verkehrsunfallflucht der vollständige Befundbericht. Es erscheinen nur Fragen, die zu deinem Fall passen; jede lässt sich überspringen. Alles bleibt verschlüsselt in deinem Tresor; jeder Schritt wird sofort gesichert, du kannst jederzeit unterbrechen.</p>
      <div class="w-mods">${mods.map(m => `<button type="button" class="w-mod" data-w="new" data-mod="${esc(m.id)}"><span class="w-mod-tile">${esc(m.kurz)}</span><span><b>${esc(m.name)}</b><small>${m.intro ? esc(m.intro) : `${((n) => (n === 1 ? 'Ein Abschnitt' : n + ' Phasen'))(new Set(m.steps.map(s => s.phase)).size)}, nur passende Fragen · ${esc(m.desc || 'Befundbericht nach Anlage 6, Kurzsachverhalt, Fahndungstext, offene Punkte')}`}</small></span></button>`).join('')}</div>
      <p class="w-hint">Tastatur: <b class="kbd">N</b> neuer Vorgang · <b class="kbd">S</b> Bereich wechseln (<b class="kbd">7</b>) · <b class="kbd">⌘/Strg ⏎</b> weiter</p>
    </div>`;
  }

  /* ======================= Ergebnis ======================= */
  function resultHtml(d, m) {
    const sec = m.text(d.data);
    const offen = m.offen(d.data);
    const fah = m.fahndung(d.data);
    const extras = extraTabs(m, d.data);
    const tabs = [['bericht', lab(m, 'bericht', 'Befundbericht')], ...extras.map(t => [t.k, t.l]), ['kurz', lab(m, 'kurz', 'Kurzsachverhalt')], ...(fah ? [['fahndung', 'Fahndung']] : []), ['offen', `${lab(m, 'offen', 'Offene Punkte')}${offen.length ? ' · ' + offen.length : ''}`], ['pers', 'Personalien']];
    if (m.schlicht || !tabs.some(t => t[0] === U.tab)) U.tab = 'bericht';
    const extra = extras.find(t => t.k === U.tab);
    let body = '';
    if (U.tab === 'bericht') body = `<div class="w-report">${sec.map(([n, t, txt, sid]) => txt == null ? `<h3 class="w-rh">${n} ${esc(t)}</h3>` : `<div class="w-rs">${m.schlicht ? '' : `<h4 class="w-rsh">${n} ${esc(t)}<button type="button" class="link" data-edit="${esc(stepForSection(m, sid, d.data))}">Bearbeiten</button></h4>`}<div class="w-rb${/\[[^\]]+\]/.test(txt) ? ' has-ph' : ''}">${reportHtml(txt, m)}</div></div>`).join('')}</div>`;
    else if (extra) { const tx = extra.text(d.data) || ''; body = `<div class="w-report">${extra.hint ? `<p class="w-hint">${esc(extra.hint)}</p>` : ''}<div class="w-rb${/\[[^\]]+\]/.test(tx) ? ' has-ph' : ''}">${reportHtml(tx, m)}</div></div>`; }
    else if (U.tab === 'kurz') body = `<div class="w-report"><p class="w-hint">${esc(lab(m, 'kurzHint', 'Für die Kurzbeschreibung im Vorgang und die Unfallmitteilung. Vor dem Nachsenden der Unfallmitteilung ist der Kurzsachverhalt aus der ViVA-Kurzbeschreibung zu löschen (DA 1.1).'))}</p><div class="w-rb">${reportHtml(m.kurzText(d.data), m)}</div></div>`;
    else if (U.tab === 'fahndung') body = `<div class="w-report"><p class="w-hint">${esc(lab(m, 'fahndungHint', 'Für die Leitstelle / Funkfahndung – kurz und sendefähig.'))}</p><div class="w-rb">${esc(fah)}</div></div>`;
    else if (U.tab === 'offen') body = `<div class="w-report">${offen.length ? `<ul class="w-offen">${offen.map((o, i) => `<li><label class="check-line"><input type="checkbox" data-offen="${i}"> <span>${esc(o)}</span></label></li>`).join('')}</ul><p class="w-hint">${esc(lab(m, 'offenHint', 'Angehakte Punkte landen als Todos im Planner.'))}</p><button type="button" class="btn btn-ghost btn-sm" data-w="todos">Ausgewählte als Todos anlegen</button>` : `<div class="empty w-empty"><h3>Nichts offen</h3><p>${esc(lab(m, 'offenEmpty', 'Alle Pflichtpunkte aus Erlass und Dienstanweisung sind abgedeckt.'))}</p></div>`}</div>`;
    else body = `<div class="w-report"><p class="w-hint">${esc(lab(m, 'persHint', 'Gesondert vom Befundbericht – Telefonnummern nur auf dem Original (DA 1.1). Nicht in den Berichtstext kopieren.'))}</p><div class="w-rb mono-sm">${esc(m.personalien(d.data))}</div></div>`;
    const phCount = sec.reduce((n, s) => n + (s[2] ? (s[2].match(/\[[^\]]+\]/g) || []).length : 0), 0);
    const im = stelle(d), fertig = d.status === 'fertig';
    const lueke = offeneFolie(m, d.data);
    // In einem Vorgang zählt „Fertig“ auf der letzten Folie; für sich stehende Vorgänge werden von Hand als fertig markiert
    const mehr = `<button type="button" class="link" data-w="txt">Als Datei</button>${im ? '' : `<button type="button" class="link" data-w="done">${fertig ? 'Wieder öffnen' : 'Als fertig markieren'}</button>`}`;
    return `
      ${kopf(d, { fertig: fertig ? 'Fertig' : 'Entwurf', offen: !fertig, titel: m.schlicht ? 'So steht es im Text' : (d.title || m.name) })}
      ${phCount ? `<div class="w-warn fo-warn"><span>${phCount} ${phCount === 1 ? 'Angabe fehlt' : 'Angaben fehlen'} – im Text gelb in eckigen Klammern.</span>${lueke >= 0 ? `<button type="button" class="btn btn-ghost btn-sm" data-edit="${lueke}">Nachtragen</button>` : ''}</div>` : ''}
      ${m.schlicht ? '' : `<div class="w-tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" class="fchip" data-tab="${k}" aria-selected="${String(U.tab === k)}">${esc(l)}</button>`).join('')}</div>`}
      ${body}
      <button type="button" class="btn btn-light fo-wide" data-w="copy">Text kopieren</button>
      ${fein(d, { mehr })}
      ${fuss({ back: { label: 'Bearbeiten', attr: 'data-w="edit"' }, next: danach(d) })}`;
  }
  /** Erste Folie, auf der noch eine Pflichtangabe fehlt (-1 = keine). */
  function offeneFolie(m, data) {
    if (typeof m.luecke === 'function') { let id = ''; try { id = m.luecke(data) || ''; } catch (e) { id = ''; } const i = id ? visibleSteps(m, data).findIndex(s => s.id === id) : -1; if (i >= 0) return i; }
    return visibleSteps(m, data).findIndex(s => s.fields.some(f => f.req && f.k && (!f.when || f.when(data)) && !answered(getP(data, f.k))));
  }
  function stepForSection(m, id, data) {
    const steps = visibleSteps(m, data);
    const i = steps.findIndex(s => s.id === id);
    if (i >= 0) return i;
    const all = m.steps.findIndex(s => s.id === id);
    const j = all < 0 ? -1 : steps.findIndex(s => m.steps.indexOf(s) >= all);
    return j < 0 ? 0 : j;
  }
  /** Berichtstext → HTML: Platzhalter markieren, Zwischenzeilen (Fahrzeug UB 01, UB 02, Z 01) hervorheben. */
  const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const reportHtml = (t, m) => {
    // Zwischenzeilen eines Moduls (Liste), z. B. „Fahrbahnverhältnisse“ – fett in der Ansicht
    const extra = (Array.isArray(m && m.zwischenzeilen) ? m.zwischenzeilen : []).map(l => '|' + reEsc(esc(l))).join('');
    return esc(t).replace(new RegExp(`^(Fahrzeug UB \\d{2}|UB \\d{2}|Z \\d{2}${extra})$`, 'gm'), '<b class="w-rlab">$1</b>').replace(/\[([^\]]+)\]/g, '<mark>[$1]</mark>');
  };
  function currentText(d, m) {
    const extra = extraTabs(m, d.data).find(t => t.k === U.tab);
    if (extra) return extra.text(d.data) || '';
    if (U.tab === 'kurz') return m.kurzText(d.data);
    if (U.tab === 'fahndung') return m.fahndung(d.data);
    if (U.tab === 'offen') return m.offen(d.data).map(o => '– ' + o).join('\n');
    if (U.tab === 'pers') return m.personalien(d.data);
    return m.plain(d.data);
  }

  /* ======================= Aktionen ======================= */
  function open(id, view) {
    const d = W().find(id); if (!d) return;
    U.id = id; U.view = view || (d.status === 'fertig' ? 'result' : 'wizard'); U.step = d.step || 0; U.tab = 'bericht';
    const m0 = mod(d);
    // Zurück aus einem Zusatzbaustein (data.wzur, siehe zusatzAuf): an den Schritt, aus dem er geöffnet wurde
    if (m0 && !m0.screen && d.data && typeof d.data.wzur === 'string') {
      const i = visibleSteps(m0, d.data).findIndex(s => s.id === d.data.wzur);
      delete d.data.wzur; W().touch(d, false);
      if (i >= 0 && !view) { U.view = 'wizard'; U.step = i; }
    } if (m0 && m0.screen && m0.screen.open) m0.screen.open(d);
    renderMain(); renderList();
    window.scrollTo({ top: 0 });
  }
  /** Neuer Vorgang. Ohne Typ und mit mehreren Modulen: erst die Auswahl zeigen. `preset` füllt Daten vor (z. B. Besatzung aus der laufenden Schicht). */
  function newDoc(type, preset) {
    if (!W() || !W().unlocked()) return;
    if (!type && creatable().length > 1) {
      U.view = 'list'; U.id = null; renderMain(); renderList();
      // Am Handy stehen die Kacheln unter der Vorgangsliste: dorthin blättern, sonst wirkt „+“ wie ohne Wirkung
      const k = W().mobile() ? $('#wMain .w-mods') : null;
      if (k) k.scrollIntoView({ block: 'start' }); else window.scrollTo({ top: 0 });
      return;
    }
    const m = MODULES[type] || creatable()[0]; if (!m) return;
    // m.als: Die Kachel legt ein anderes Modul an und zeigt dort eine bestimmte Ansicht (Zusatzbausteine → Vorgang, Untermenü)
    const ziel = m.als && MODULES[m.als.type] ? MODULES[m.als.type] : m;
    const d = createDoc(ziel.id, preset);
    if (!d) { W().toast('Vorgang konnte nicht angelegt werden.'); return; }
    open(d.id, 'wizard');
    if (ziel !== m && ziel.screen && typeof ziel.screen.show === 'function') { ziel.screen.show(m.als.zeige); renderMain(); }
    setTimeout(() => { const f = $('#wFields input, #wFields button'); if (f && !W().mobile()) f.focus(); }, 60);
    return d;
  }
  /** Vorgangsteil anlegen, ohne ihn zu öffnen (auch für die Abschnitte eines Vorgangs). */
  function createDoc(type, preset) {
    const m = MODULES[type]; if (!m || !W() || !W().unlocked()) return null;
    const pre = preset && typeof preset === 'object' ? preset : ((W().preset && W().preset()) || {});
    const data = { ...pre, einsatz: { datum: todayKey(0), zeit: nowHM(), ...(pre.einsatz || {}) } };
    for (const k of Object.keys(data.einsatz)) if (data.einsatz[k] == null || data.einsatz[k] === '' || (Array.isArray(data.einsatz[k]) && !data.einsatz[k].length)) delete data.einsatz[k];
    // inherit: Einstellungen wie die eigene Vorlage aus dem letzten Vorgang desselben Moduls übernehmen
    for (const ik of (m.inherit || [])) { const prev = (W().docs() || []).filter(x => x.type === m.id && x.data && x.data[ik] != null).sort((a, b) => (b.u || 0) - (a.u || 0))[0]; if (prev) data[ik] = JSON.parse(JSON.stringify(prev.data[ik])); }
    let t0 = ''; try { t0 = (m.title && m.title(data)) || ''; } catch (e) { t0 = ''; }
    return W().add({ type: m.id, title: (t0 || m.name).slice(0, 120), status: 'entwurf', step: 0, data });
  }
  function go(delta) {
    const d = doc(); if (!d) return;
    const m = mod(d); const steps = visibleSteps(m, d.data);
    U.step = Math.max(0, Math.min(steps.length - 1, U.step + delta));
    d.step = Math.max(d.step || 0, U.step);
    persist(false);
    renderMain();
  }
  /**
   * Grundsatz bleibt: Die Seite wechselt nur über „Weiter“. Eine Folie kann davon abweichen (auto: true oder
   * auto: d => …, z. B. als Einstellung des Vor-Ort-Modus): Dann blättert sie von selbst weiter, sobald nach einem
   * Tipp alles Sichtbare beantwortet ist (Ja/Nein, Auswahl, Schnellwahl). Öffnet die Antwort eine Folgefrage,
   * bleibt die Folie stehen; Texteingaben und Mehrfachauswahl blättern nie.
   */
  let autoT = 0;
  function autoWeiter() {
    clearTimeout(autoT);
    const d = doc(); if (!d || U.view !== 'wizard') return;
    const m = mod(d); if (!m || m.screen) return;
    const steps = visibleSteps(m, d.data), st = steps[U.step];
    if (!st || !(typeof st.auto === 'function' ? st.auto(d.data) : st.auto) || U.step >= steps.length - 1) return;
    if (st.fields.some(f => f.k && (!f.when || f.when(d.data)) && !answered(getP(d.data, f.k)))) return;
    const id = d.id, sid = st.id, at = U.step;
    autoT = setTimeout(() => {
      const d2 = doc(); if (!d2 || d2.id !== id || U.view !== 'wizard' || U.step !== at) return;
      const s2 = visibleSteps(mod(d2), d2.data)[U.step];
      if (s2 && s2.id === sid) go(1);
    }, 280);
  }
  /** Fehlen wichtige Angaben, kurz erwähnen – weiter geht es trotzdem (im Bericht stehen dann Platzhalter). */
  function hintMissing() {
    const d = doc(); if (!d) return;
    const st = visibleSteps(mod(d), d.data)[U.step]; if (!st) return;
    const miss = st.fields.filter(f => f.req && f.k && (!f.when || f.when(d.data)) && !answered(getP(d.data, f.k))).map(f => R(f.l, d.data));
    if (miss.length) W().toast(`Noch offen: ${miss.join(', ')} – im Bericht als [Platzhalter] markiert.`);
  }
  function finish() {
    const d = doc(); if (!d) return;
    const m = mod(d); d.step = visibleSteps(m, d.data).length;
    U.view = 'result'; U.tab = 'bericht';
    const im = !!vgOf(d);
    if (im) d.status = 'fertig'; // im Vorgang ist der Abschnitt damit erledigt (in der Übersicht „Fertig“)
    persist(im); renderMain();
    const miss = m.offen(d.data);
    if (im && miss.length) W().toast(`Fertig – noch offen: ${miss.length} ${miss.length === 1 ? 'Punkt' : 'Punkte'} (im Text als [Platzhalter]).`);
  }
  /* ---------- Satzbausteine: Satzanfang bündig vor die Eingabe setzen, Höhe mitwachsen lassen ---------- */
  function grow(ta) {
    if (!ta) return;
    ta.style.height = 'auto';
    let h = ta.scrollHeight;
    if (!ta.value && ta.placeholder) { ta.value = ta.placeholder; h = Math.max(h, ta.scrollHeight); ta.value = ''; }
    ta.style.height = h + 'px';
  }
  /** Eigene Bedienelemente der Module einhängen; Änderungen laufen über api.set → verschlüsselt speichern. */
  /* ---------- Datum mit Rädern ----------
   * Drei Spalten zum Durchscrollen (wie am iPhone): Tag, Monat, Jahr. Oben steht jeweils „–“ (noch nicht gewählt). Das Datum
   * (JJJJ-MM-TT) wird erst gesetzt, wenn alle drei gewählt sind; bis dahin merkt sich der Abschnitt die Teilauswahl unter
   * „<Pfad>Rad“. Die Jahre reichen vom laufenden Jahr bis 1900 – jedes Jahr kommt von selbst eins dazu.
   */
  const RAD_H = 40, MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  const radJahre = () => { const j = new Date().getFullYear(), a = []; for (let y = j; y >= 1900; y--) a.push(y); return a; };
  /** [Tag, Monat, Jahr] – 0 = noch nicht gewählt; aus dem Datum, sonst aus der gemerkten Teilauswahl. */
  function radTeile(d, k) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(getP(d, k) || ''));
    if (m) return [+m[3], +m[2], +m[1]];
    const t = String(getP(d, k + 'Rad') || '').split('|').map(Number);
    return [t[0] || 0, t[1] || 0, t[2] || 0];
  }
  function radHtml(k, d) {
    const [t, mo, j] = radTeile(d, k), J = radJahre(), ji = j ? J.indexOf(j) + 1 : 0;
    const col = (teil, items, sel, lab) => `<div class="w-rad-col" data-rad="${esc(k)}" data-teil="${teil}" data-i="${sel}" tabindex="0" role="listbox" aria-label="${lab}">${items.map((x, i) => `<div class="w-rad-it${i === sel ? ' on' : ''}" data-i="${i}" role="option" aria-selected="${String(i === sel)}">${esc(x)}</div>`).join('')}</div>`;
    return `<div class="w-rad" data-radbox="${esc(k)}">${col('t', ['–', ...Array.from({ length: 31 }, (x, i) => String(i + 1))], t, 'Tag')}${col('m', ['–', ...MONATE], mo, 'Monat')}${col('j', ['–', ...J.map(String)], Math.max(0, ji), 'Jahr')}<div class="w-rad-band" aria-hidden="true"></div></div>`;
  }
  /** Nach dem Zeichnen: Räder auf ihren Wert stellen und beim Ausrollen übernehmen. */
  function mountRad(host) {
    $$('.w-rad-col', host).forEach(col => {
      col.scrollTop = (Number(col.dataset.i) || 0) * RAD_H;
      let t = 0, raf = 0;
      const mark = () => { raf = 0; const i = Math.round(col.scrollTop / RAD_H); col.querySelectorAll('.w-rad-it').forEach((el, n) => el.classList.toggle('on', n === i)); };
      col.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(mark); clearTimeout(t); t = setTimeout(() => radSetzen(col), 180); }, { passive: true });
      col.addEventListener('keydown', e => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const n = col.querySelectorAll('.w-rad-it').length, i = Math.max(0, Math.min(n - 1, Math.round(col.scrollTop / RAD_H) + (e.key === 'ArrowDown' ? 1 : -1)));
        col.scrollTo({ top: i * RAD_H, behavior: 'smooth' });
      });
    });
  }
  function radSetzen(col) {
    const d = doc(); if (!d || !col.isConnected) return;
    const i = Math.round(col.scrollTop / RAD_H); if (Number(col.dataset.i) === i) return;
    col.dataset.i = String(i);
    const k = col.dataset.rad, box = col.closest('.w-rad'), wert = teil => Number(((box && box.querySelector(`[data-teil="${teil}"]`)) || { dataset: {} }).dataset.i || 0);
    let t = wert('t'); const mo = wert('m'), ji = wert('j'), j = ji ? radJahre()[ji - 1] : 0;
    if (t && mo && j) {
      t = Math.min(t, new Date(j, mo, 0).getDate()); // 31. Februar → 28./29.
      setP(d.data, k, `${j}-${pad(mo)}-${pad(t)}`); setP(d.data, k + 'Rad', undefined);
    } else { setP(d.data, k, undefined); setP(d.data, k + 'Rad', t || mo || j ? `${t}|${mo}|${j}` : undefined); }
    persist(false); renderMain();
  }
  function mountCustom(d, m) {
    if (typeof m.mount !== 'function') return;
    $$('#wFields [data-custom]').forEach(el => {
      try { m.mount(el, el.dataset.custom, d.data, { set: (path, v) => { setP(d.data, path, v); persist(); }, get: path => getP(d.data, path), title: () => d.title || m.name, refresh: schedulePreview, layout: layoutSentences }); }
      catch (e) { el.textContent = 'Dieses Element konnte nicht geladen werden.'; }
    });
  }
  function layoutSentences() {
    $$('#wMain .w-sent').forEach(box => {
      const pre = $('.w-sent-pre', box), ta = $('textarea', box); if (!ta) return;
      if (pre) {
        box.classList.remove('block'); ta.style.textIndent = '';
        const pw = pre.getBoundingClientRect().width, tw = ta.clientWidth;
        if (pw > 0 && tw > 0 && pw <= tw * 0.6) ta.style.textIndent = Math.ceil(pw + 5) + 'px';
        else box.classList.add('block');
      }
      grow(ta);
      lintField(ta);
    });
  }
  let layoutTimer = 0;
  addEventListener('resize', () => { clearTimeout(layoutTimer); layoutTimer = setTimeout(layoutSentences, 120); });
  /** Kleine Grammatik-Hilfe: indirekte Rede, 3. Person, kein doppelter Satzanfang. */
  function lintText(el) {
    const raw = String(el.value || '').trim(); if (raw.length < 6) return '';
    const t = ' ' + raw.toLowerCase().replace(/[„“"()]/g, ' ') + ' ';
    const pre = (el.dataset.pre || '').toLowerCase().replace(/[:.]$/, '').trim();
    if (pre) { const w = pre.split(/\s+/).slice(0, 2).join(' '); if (w && raw.toLowerCase().startsWith(w)) return 'Der Satzanfang steht schon da – einfach weiterschreiben.'; }
    if (el.dataset.lint === 'konj') {
      const pr = /^(Er|Sie)\b/.test(el.dataset.pre || '') ? el.dataset.pre.split(' ')[0] : 'Er';
      if (/[\s,.](ich|mich|mir|mein|meine|meinen|meinem|meiner|wir|uns|unser|unsere)[\s,.;:!?]/.test(t)) return `In der 3. Person schreiben: „${pr} habe …“ statt „Ich habe …“.`;
      if (raw.length > 14 && /\s(ist|hat|war|waren|bin|sind|hatte|hatten|kam|fuhr|sah)[\s,.;:]/.test(t) && !/\s(habe|sei|seien|hätte|hätten|wäre|wären|käme|führe)[\s,.;:]/.test(t)) return 'Indirekte Rede: „sei“ statt „ist/war“, „habe“ statt „hat“, „sei gefahren“ statt „fuhr“.';
    }
    /* Feststellungen: Wertungswörter brauchen die Beschreibung, woran sie erkennbar waren */
    if (el.dataset.lint === 'tats') { const w = raw.match(/(^|[^a-zäöüß])(betrunken|besoffen|alkoholisiert|aggressiv|verwirrt|hilflos|uneinsichtig|renitent|auffällig|unkooperativ)(?![a-zäöüß])/i); if (w) return `„${w[2]}“ ist eine Wertung – kurz dazuschreiben, woran das erkennbar war (Verhalten, Äußerungen, Messwerte).`; }
    if (el.dataset.single && /[.!?]\s+[A-ZÄÖÜ]/.test(raw.replace(/\b(Dr|Prof|Nr|Abs|Str|St|Hr|Fr|ca|bzw|vgl|Az|Ziff|[A-ZÄÖÜ])\./g, '$1'))) return 'Hier nur diesen einen Satz fortsetzen – Weiteres passt in ein eigenes Feld.';
    return '';
  }
  function lintField(el) {
    const q = el.closest('.w-q'); const box = q && $('.w-lint', q); if (!box) return;
    const msg = lintText(el); box.textContent = msg; box.hidden = !msg;
  }
  /** Nach einer Antwort: nichts verschieben. Sind alle Fragen der Folie beantwortet, pulst „Weiter“ kurz. */
  function focusNext(k) {
    const cur = $(`#wFields [data-q="${CSS.escape(k)}"]`); if (!cur) return;
    const qs = $$('#wFields > [data-q]');
    if (!qs.length || !qs.every(q => q.classList.contains('ans'))) return;
    const go = $('.w-nav .fo-next'); if (go) { go.classList.remove('w-go'); void go.offsetWidth; go.classList.add('w-go'); }
  }
  /** fest = Schnellwahl wie „Heute“ oder „Jetzt“: setzt immer, ein zweiter Tipp löscht nichts. */
  function setVal(k, v, rerender = true, fest = false) {
    const d = doc(); if (!d) return;
    if (v === '__now') v = nowHM();
    if (v === '__true') v = true; else if (v === '__false') v = false;
    const cur = getP(d.data, k);
    const off = !fest && cur === v && typeof v !== 'boolean'; // zweites Tippen hebt die Auswahl auf …
    const now = Date.now();
    if (off && U.lastSet && U.lastSet.k === k && U.lastSet.v === v && now - U.lastSet.t < 700) return; // … aber nicht bei einem Doppel-Tipp
    U.lastSet = { k, v, t: now };
    setP(d.data, k, off ? '' : v);
    persist(false);
    if (rerender) { renderMain(); if (!off) focusNext(k); } else schedulePreview();
  }
  function toggleVal(k, v, excl, max) {
    const d = doc(); if (!d) return;
    let a = Array.isArray(getP(d.data, k)) ? getP(d.data, k).slice() : [];
    const i = a.indexOf(v);
    if (i >= 0) a.splice(i, 1);
    else {
      if (excl) { const x = excl.split(' '); a = a.filter(e => !x.includes(e)); }
      a.push(v);
      if (max && a.length > max) a = a.slice(a.length - max); // älteste Auswahl weicht
    }
    setP(d.data, k, a.length ? a : undefined);
    persist(false); renderMain();
  }
  function schedulePreview() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => {
      const d = doc(); if (!d) return; const m = mod(d);
      weiterFrisch();
      $$('.w-out-t[data-fn]').forEach(el => { const fn = m && m[el.dataset.fn]; if (typeof fn === 'function') el.textContent = fn(d.data) || '– noch nichts erfasst –'; });
      const pre = $('#wPre'); if (!pre) return; const st = $('.w-step'); if (!st) return; pre.textContent = m.preview(st.dataset.step, d.data) || '– noch nichts erfasst –';
    }, 250);
  }
  async function del() {
    const d = doc(); if (!d) return;
    const vg = vgOf(d), n = d.type === 'vorgang' && VG ? VG.teile(d.data).length : 0;
    const r = await W().ask({ title: vg ? 'Abschnitt löschen?' : 'Vorgang löschen?', text: `„${d.title}“ wird ${n ? `mit ${n === 1 ? 'seinem Abschnitt' : `seinen ${n} Abschnitten`} ` : ''}aus dem Tresor entfernt – auch auf synchronisierten Geräten. Du kannst es direkt danach rückgängig machen.`, buttons: [{ label: 'Abbrechen', value: null }, { label: 'Löschen', value: 'ok', cls: 'btn-ghost btn-danger', submit: true }] });
    if (!r) return;
    const snap = removeDoc(d);
    if (vg) open(vg.id); else { U.id = null; U.view = 'list'; renderMain(); renderList(); }
    W().toast(vg ? 'Abschnitt gelöscht' : 'Vorgang gelöscht', { undo: snap });
  }
  /* ---------- Kopieren für Word ----------
   * In die Zwischenablage kommt der Text zweimal: als reiner Text und als formatierter Text, den Word beim Einfügen übernimmt –
   * Calibri 12, Zeilenabstand „Mehrfach 1,26“, kein Abstand vor und nach Absätzen und „Keinen Abstand zwischen Absätzen
   * gleicher Formatierung einfügen“ (mso-add-space:auto). Jede Zeile wird ein Absatz, eine Leerzeile ein leerer Absatz.
   * Überschriften und Unterüberschriften stehen fett (istKopf).
   */
  const WORD_P = 'margin:0cm;line-height:126%;mso-add-space:auto;font-size:12.0pt;font-family:"Calibri",sans-serif';
  /**
   * Ist Zeile k eine Überschrift? Kurz, ohne Satzzeichen am Ende, kein Spiegelstrich, keine Lücke […]; dazu
   * – nummeriert („3 Schilderungen“, „3.1 Schilderung der Frau Müller“) oder ohne Nummer mit Text darunter („Personenbeschreibung“),
   * – und am Anfang eines Absatzes oder direkt unter einer anderen Überschrift.
   * Zeilen wie „Körperliche Merkmale:“ enden mit Doppelpunkt und bleiben normal.
   */
  function koepfe(L) {
    const K = [];
    L.forEach((z0, k) => {
      const z = z0.trim();
      const form = !!z && z.length <= 90 && !/^[–\-•[„"(]/.test(z) && !/[.:!?;,…“"\]]$/.test(z);
      const oben = k === 0 || !L[k - 1].trim() || K[k - 1];
      const nr = /^\d+(\.\d+)*\.?\s+\S/.test(z);
      const frei = !nr && /^[A-ZÄÖÜ]/.test(z) && !/[,:;]/.test(z) && k + 1 < L.length && !!L[k + 1].trim();
      K.push(form && oben && (nr || frei));
    });
    return K;
  }
  function wordHtml(t) {
    const L = String(t || '').replace(/\r\n?/g, '\n').split('\n'), K = koepfe(L);
    const p = (k, z) => `<p class="MsoNormal" style='${WORD_P}'>${z.trim() ? (K[k] ? `<b>${esc(z)}</b>` : esc(z)) : '&nbsp;'}</p>`;
    return `<meta charset="utf-8">${L.map((z, k) => p(k, z)).join('')}`;
  }
  /**
   * Beide Fassungen auf einmal in die Zwischenablage – über das Kopierereignis, das im Moment des Tippens zuverlässig läuft
   * (auch auf dem iPhone). Liefert true, wenn es geklappt hat.
   */
  function kopiereMitFormat(t) {
    const html = wordHtml(t); let ok = false;
    const auf = e => { if (!e.clipboardData) return; e.clipboardData.setData('text/plain', t); e.clipboardData.setData('text/html', html); e.preventDefault(); ok = true; };
    const vorher = document.activeElement;
    const ta = document.createElement('textarea'); ta.value = t || ' '; ta.setAttribute('readonly', ''); ta.setAttribute('aria-hidden', 'true');
    ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px;border:0;padding:0';
    document.addEventListener('copy', auf, true);
    try { document.body.append(ta); ta.focus({ preventScroll: true }); ta.select(); ta.setSelectionRange(0, ta.value.length); document.execCommand('copy'); }
    catch (e) { ok = false; }
    finally { document.removeEventListener('copy', auf, true); ta.remove(); try { if (vorher && vorher.focus && vorher !== document.body) vorher.focus({ preventScroll: true }); } catch (e) { /* egal */ } }
    return ok;
  }
  async function copy(text, btn) {
    const d = doc(); if (!d) return;
    const t = typeof text === 'string' ? text : currentText(d, mod(d));
    if (btn && btn.isConnected && !btn.dataset.alt) { btn.dataset.alt = btn.innerHTML; btn.innerHTML = `${ICON_OK}<span>Kopiert</span>`; btn.classList.add('fo-kopiert'); setTimeout(() => { if (btn.isConnected) { btn.innerHTML = btn.dataset.alt; btn.classList.remove('fo-kopiert'); } delete btn.dataset.alt; }, 1800); }
    if (kopiereMitFormat(t)) { W().toast('In die Zwischenablage kopiert'); return; }
    try {
      if (navigator.clipboard && navigator.clipboard.write && typeof ClipboardItem === 'function') {
        await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([t], { type: 'text/plain' }), 'text/html': new Blob([wordHtml(t)], { type: 'text/html' }) })]);
        W().toast('In die Zwischenablage kopiert'); return;
      }
    } catch (e) { /* weiter mit reinem Text */ }
    try { await navigator.clipboard.writeText(t); W().toast('In die Zwischenablage kopiert'); }
    catch (e) { const ta = document.createElement('textarea'); ta.value = t; document.body.append(ta); ta.select(); try { document.execCommand('copy'); W().toast('Kopiert'); } catch (er) { W().toast('Kopieren nicht möglich – Text markieren und manuell kopieren.'); } ta.remove(); }
  }
  async function download() {
    const d = doc(); if (!d) return;
    const r = await W().ask({ title: 'Als Textdatei speichern', text: 'Die Datei ist unverschlüsselter Klartext und enthält personenbezogene Daten. Nur auf einem dafür vorgesehenen Gerät speichern und danach löschen.', buttons: [{ label: 'Abbrechen', value: null }, { label: 'Speichern', value: 'ok', cls: 'btn-accent', submit: true }] });
    if (!r) return;
    const m = mod(d);
    const name = (d.title || m.name).replace(/[^\wäöüÄÖÜß.-]+/g, '_').slice(0, 60) + '.txt';
    W().download(name, m.plain(d.data) + extraTabs(m, d.data).map(t => '\n\n---\n' + t.l + '\n' + (t.text(d.data) || '')).join('') + '\n\n---\n' + lab(m, 'kurz', 'Kurzsachverhalt') + '\n' + m.kurzText(d.data) + (m.fahndung(d.data) ? '\n\n---\nFahndung\n' + m.fahndung(d.data) : '') + '\n\n---\nPersonalien (nur Original)\n' + m.personalien(d.data) + '\n', 'text/plain;charset=utf-8');
  }
  function todos() {
    const d = doc(); if (!d) return;
    const m = mod(d); const offen = m.offen(d.data);
    const sel = $$('[data-offen]:checked').map(c => offen[Number(c.dataset.offen)]).filter(Boolean);
    if (!sel.length) { W().toast('Erst Punkte anhaken.'); return; }
    let n = 0;
    for (const o of sel) if (W().addTodo && W().addTodo(o.replace(/\s*\([^)]*\)\.?$/, '').slice(0, 300), d.title)) n++;
    W().toast(n ? `${n} ${n === 1 ? 'Todo' : 'Todos'} im Planner angelegt` : 'Konnte keine Todos anlegen.');
  }
  function overview() {
    const d = doc(); if (!d) return;
    const m = mod(d); const steps = visibleSteps(m, d.data);
    const host = $('#wMain');
    host.innerHTML = `${kopf(d, { up: { label: 'Zurück', attr: 'data-w="resume"' }, titel: 'Alle Folien', lead: 'Antippen springt dorthin. Die Zahl zeigt, wie viele Fragen beantwortet sind.' })}
      <ol class="w-ov">${steps.map((s, i) => { const ph = i === 0 || steps[i - 1].phase !== s.phase ? `<li class="w-ov-ph">${esc(s.phase)}</li>` : ''; const answered = s.fields.filter(f => f.k && !(f.when && !f.when(d.data))).filter(f => { const v = getP(d.data, f.k); return Array.isArray(v) ? v.length : (v && typeof v === 'object') ? Object.keys(v).length : has(v); }).length; const total = s.fields.filter(f => f.k && !(f.when && !f.when(d.data))).length; return `${ph}<li><button type="button" class="w-ov-i${i === U.step ? ' on' : ''}" data-jump="${i}"><span class="w-ov-n mono">${i + 1}</span><span class="w-ov-t"><b>${esc(R(s.title, d.data))}</b>${s.lead ? `<small>${esc(R(s.lead, d.data))}</small>` : ''}</span><span class="pill ${answered === total && total ? 'pill-lime' : answered ? 'pill-accent-soft' : 'pill-quiet'}">${answered}/${total}</span></button></li>`; }).join('')}</ol>
      ${fein(d)}
      ${fuss({ back: { attr: 'data-w="resume"' }, next: { label: 'Zum Text', attr: 'data-w="finish"' }, weiter: false })}`;
    FOLIE = d.id + '|ov'; host.style.minHeight = '';
    window.scrollTo(0, 0);
  }

  /* ======================= Ereignisse ======================= */
  const root = $('#schreiben');
  if (root) {
    root.addEventListener('keydown', e => {
      const z = e.target.closest && e.target.closest('.w-z');
      if (z && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); z.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
    });
    // Was zuletzt angetippt wurde – damit genau diese Frage beim Neuzeichnen an ihrer Stelle bleibt
    root.addEventListener('pointerdown', e => { TIPP = e.target; }, true);
    /* Fahrzeugskizze, „Verlauf über mehrere Teile“: Jede Fläche, über die der Finger fährt, kommt in den Weg. Loslassen nach
       mindestens zwei Flächen übernimmt den Verlauf; eine einzelne Fläche gilt als Tipp (nacheinander antippen geht auch). */
    let ZUG = null;
    const zugFlaeche = (x, y) => { const el = document.elementFromPoint(x, y); return el && el.closest ? el.closest('.w-car-svg.zug [data-v]') : null; };
    root.addEventListener('pointerdown', e => {
      const z = e.target.closest && e.target.closest('.w-car-svg.zug [data-v]'); if (!z || (e.pointerType === 'mouse' && e.button !== 0)) return;
      ZUG = { k: z.dataset.part, namen: [z.dataset.v], x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY };
      z.classList.add('zug'); e.preventDefault();
    });
    root.addEventListener('pointermove', e => {
      if (!ZUG) return; ZUG.x1 = e.clientX; ZUG.y1 = e.clientY;
      const z = zugFlaeche(e.clientX, e.clientY);
      if (z && z.dataset.part === ZUG.k && !ZUG.namen.includes(z.dataset.v)) { ZUG.namen.push(z.dataset.v); z.classList.add('zug'); }
    });
    const zugEnde = e => { if (!ZUG) return; const g = ZUG; ZUG = null; if (e.type === 'pointercancel') { renderMain(); return; } carZugStrich(g); };
    document.addEventListener('pointerup', zugEnde); document.addEventListener('pointercancel', zugEnde);
    root.addEventListener('click', e => {
      // Leiste der Abschnitte und „Zurück zur …“ (stehen in jedem Abschnitt): hinüberwechseln
      const sg = e.target.closest ? e.target.closest('[data-strang]') : null;
      if (sg) { strangWechsel(sg.dataset.strang); return; }
      // Rad: Antippen eines Eintrags rollt ihn in die Mitte (übernommen wird beim Ausrollen)
      const ri = e.target.closest ? e.target.closest('.w-rad-it') : null;
      if (ri && ri.parentElement) { ri.parentElement.scrollTo({ top: Number(ri.dataset.i) * RAD_H, behavior: 'smooth' }); return; }
      // Kasten „Zum Weitergeben“ (steht in jedem Abschnitt): Kopieren und die Ankreuzliste gehören ihm, nicht der Maske darunter
      const wk = e.target.closest ? e.target.closest('.w-weiter') : null;
      if (wk) { if (e.target.closest('[data-weiter-kopie]')) { const z = weiterZiel(), t = z ? mod(z).weitergabe(z.data) : ''; if (has(t)) copy(t, e.target.closest('[data-weiter-kopie]')); else W().toast('Nichts angekreuzt'); } return; }
      const sc = screenOf(); if (sc && sc[1].click && sc[1].click(e, screenApi(sc[0]))) { weiterSpaeter(); return; }
      const sb = e.target.closest('.w-sent');
      if (sb && e.target.tagName !== 'TEXTAREA') { const ta = $('textarea', sb); if (ta) { ta.focus(); const n = ta.value.length; try { ta.setSelectionRange(n, n); } catch (er) { /* egal */ } } return; }
      const b = e.target.closest('button, [data-edit], .w-z'); if (!b) return;
      if (b.dataset.copyOut) { const d = doc(); const m = mod(d); if (d && m && typeof m[b.dataset.copyOut] === 'function') { const t = m[b.dataset.copyOut](d.data); if (has(t)) copy(t, b); else W().toast('Noch kein Text zum Kopieren'); } return; }
      if (b.dataset.vgtext) { const v = W().find(b.dataset.vgtext); if (v && window.WVorgang) { open(v.id); window.WVorgang.screen.show('text'); renderMain(); } return; }
      if (b.dataset.carView) { U.carView[b.dataset.carView] = b.dataset.v; renderMain(); return; }
      if (b.dataset.carZug) { const k = b.dataset.carZug; U.carZug = U.carZug === k ? '' : k; U.carWeg = []; renderMain(); return; }
      if (b.dataset.carZugOk) { carZugFertig(b.dataset.carZugOk, U.carWeg.slice(), ''); return; }
      if (b.dataset.carZugX) { U.carWeg = []; renderMain(); return; }
      if (b.dataset.moreParts) { U.moreParts[b.dataset.moreParts] = b.getAttribute('aria-expanded') !== 'true'; renderMain(); return; }
      if (b.dataset.w) {
        const a = b.dataset.w;
        if (a === 'new') newDoc(b.dataset.mod);
        else if (a === 'list') toList();
        else if (a === 'combine') combine();
        else if (a === 'zusatz') zusatzAuf(b.dataset.v, { von: b.dataset.von, an: b.dataset.an, vor: b.dataset.vor === '1' });
        else if (a === 'prev') go(-1);
        else if (a === 'next') { hintMissing(); go(1); }
        else if (a === 'finish') finish();
        else if (a === 'edit') { const d = doc(); if (d) { U.view = 'wizard'; U.step = 0; renderMain(); } }
        else if (a === 'copy') copy(undefined, b);
        else if (a === 'resume') renderMain();
        else if (a === 'overview') overview();
        else if (a === 'delete') del();
        else if (a === 'txt') download();
        else if (a === 'todos') todos();
        else if (a === 'done') { const d = doc(); if (d) { d.status = d.status === 'fertig' ? 'entwurf' : 'fertig'; persist(true); renderMain(); W().toast(d.status === 'fertig' ? 'Als fertig markiert' : 'Wieder geöffnet'); } }
        return;
      }
      if (b.dataset.swDel) { swDelete(b.dataset.swDel, b.closest('li')); return; }
      if (b.dataset.open) { if (Date.now() - SW.at < 400) return; if (b.closest('li.open')) { swClose(); return; } open(b.dataset.open); return; }
      if (b.dataset.jump) { U.step = Number(b.dataset.jump); const d = doc(); if (d) { d.step = Math.max(d.step || 0, U.step); persist(false); } renderMain(); return; }
      if (b.dataset.edit != null) { U.view = 'wizard'; U.step = Number(b.dataset.edit) || 0; renderMain(); return; }
      if (b.dataset.tab) { U.tab = b.dataset.tab; renderMain(); return; }
      if (b.dataset.sugg) {
        const d = doc(); if (!d) return;
        const k = b.dataset.sugg; let v = b.dataset.v; const cur = String(getP(d.data, k) || '').trim();
        if (b.dataset.join && cur && cur !== v.trim() && !cur.includes(v.trim())) v = cur.replace(/[\s,;]+$/, '') + b.dataset.join + v;
        setP(d.data, k, v); persist(false); renderMain();
        const ta = $(`#wFields [data-k="${CSS.escape(k)}"]`);
        if (ta && /\s$/.test(v)) { ta.focus(); const n = ta.value.length; try { ta.setSelectionRange(n, n); } catch (er) { /* egal */ } }
        else focusNext(k);
        return;
      }
      if (b.dataset.multi) {
        const d = doc(); if (!d) return;
        let o = {}; try { o = JSON.parse(b.dataset.multi); } catch (er) { return; }
        for (const [k, v] of Object.entries(o)) setP(d.data, k, JSON.parse(JSON.stringify(v)));
        // Manche Schnellwahl braucht mehr als feste Werte (z. B. die Uhrzeit des Tipps): das Modul rechnet selbst
        if (b.dataset.call) { const m = mod(d), fn = m && m[b.dataset.call]; if (typeof fn === 'function') { try { fn(d.data, { now: nowHM(), today: todayKey(0) }); } catch (er) { /* Werte der Schnellwahl stehen trotzdem */ } } }
        persist(false); renderMain(); if (b.dataset.toast !== '-') W().toast(b.dataset.toast || 'Übernommen'); // „-“: die Schnellwahl ist hier die Antwort, kein Hinweis nötig
        autoWeiter();
        return;
      }
      if (b.dataset.mark) {
        const d = doc(); if (!d) return;
        const S = ['fest', 'angabe', 'annahme'];
        const path = b.dataset.mark + '.' + b.dataset.v, u = getP(d.data, path), auto = b.dataset.auto || '';
        const eff = u === 'nein' ? '' : (u || auto), i = S.indexOf(eff);
        const next = !eff ? S[0] : i < 0 ? S[0] : (i < S.length - 1 ? S[i + 1] : '');
        setP(d.data, path, next || (auto ? 'nein' : undefined));
        persist(false); renderMain(); return;
      }
      if (b.dataset.vgAuf) { (U.vgAuf || (U.vgAuf = new Set())).add(b.dataset.vgAuf); renderMain(); return; }
      if (b.dataset.vgLos || b.dataset.vgP) {
        const d = doc(), m = d && mod(d), vg = d && vgOf(d), pf = m && m.vg && m.vg.person; if (!pf || !vg || !VG) return;
        if (b.dataset.vgLos) VG.personLoesen(d.data, pf);
        else { const q = VG.leute(vg.data, d).find(x => x.key === b.dataset.v); if (!q) return; VG.personSetzen(d.data, pf, q); }
        if (d.status === 'fertig') d.status = 'entwurf';
        persist(true); renderMain(); return;
      }
      if (b.dataset.set) { setVal(b.dataset.set, b.dataset.n ? Number(b.dataset.v) : b.dataset.v, true, !!b.dataset.fest); autoWeiter(); return; }
      if (b.dataset.toggle) { toggleVal(b.dataset.toggle, b.dataset.v, b.dataset.x, Number(b.dataset.max) || 0); return; }
      if (b.dataset.step) { const d = doc(); if (!d) return; const cur = Number(getP(d.data, b.dataset.step)); const inp = $(`[data-k="${CSS.escape(b.dataset.step)}"]`, root); const min = inp && inp.min !== '' ? Number(inp.min) : 0, max = inp && inp.max !== '' ? Number(inp.max) : Infinity; const v = Math.max(min, Math.min(max, (Number.isFinite(cur) && has(getP(d.data, b.dataset.step)) ? cur : 0) + Number(b.dataset.d))); setP(d.data, b.dataset.step, v); persist(false); if (inp) inp.value = v; schedulePreview(); $$(`[data-set="${CSS.escape(b.dataset.step)}"]`, root).forEach(c => c.setAttribute('aria-pressed', String(Number(c.dataset.v) === v))); return; }
      // Verlauf über mehrere Teile wird gerade erfasst: Tippen und Ziehen laufen über die Zeiger-Ereignisse (unten); von der Tastatur kommt das Teil hier dazu
      if (b.dataset.part && U.carZug === b.dataset.part && b.closest('.w-car-svg')) { if (e.detail === 0 && !U.carWeg.includes(b.dataset.v)) { U.carWeg.push(b.dataset.v); renderMain(); } return; }
      if (b.dataset.part) { const d = doc(); if (!d) return; const k = b.dataset.part, a = Array.isArray(getP(d.data, k)) ? getP(d.data, k).slice() : []; const i = a.findIndex(p => p && p.name === b.dataset.v && !wegVon(p).length); if (i >= 0) a.splice(i, 1); else a.push({ name: b.dataset.v, alt: 'nein' }); setP(d.data, k, a.length ? a : undefined); persist(false); renderMain(); if (i < 0) setTimeout(() => { const c = $(`#wpart-${a.length - 1}`); if (c) c.scrollIntoView({ block: 'nearest' }); }, 30); return; }
      if (b.dataset.partDel) { const d = doc(); if (!d) return; const a = getP(d.data, b.dataset.partDel).slice(); a.splice(Number(b.dataset.i), 1); setP(d.data, b.dataset.partDel, a.length ? a : undefined); persist(false); renderMain(); return; }
      if (b.dataset.partCopy) { const d = doc(); if (!d) return; const a = getP(d.data, b.dataset.partCopy); const i = Number(b.dataset.i); { const w = wegVon(a[i]); a[i] = { ...JSON.parse(JSON.stringify(a[i - 1])), name: a[i].name }; if (w.length) a[i].weg = w; else delete a[i].weg; } persist(false); renderMain(); return; }
      if (b.dataset.listAdd) { const d = doc(); if (!d) return; const a = Array.isArray(getP(d.data, b.dataset.listAdd)) ? getP(d.data, b.dataset.listAdd).slice() : []; if (!a.length && b.dataset.min1) a.push({}); a.push({}); setP(d.data, b.dataset.listAdd, a); persist(false); renderMain(); const cs = $$('#wFields .w-item-card'); if (cs.length) cs[cs.length - 1].scrollIntoView({ block: 'nearest' }); return; }
      if (b.dataset.listDel) { const d = doc(); if (!d) return; const cur = getP(d.data, b.dataset.listDel); if (!Array.isArray(cur)) return; const a = cur.slice(); a.splice(Number(b.dataset.i), 1); setP(d.data, b.dataset.listDel, a.length ? a : undefined); persist(false); renderMain(); return; }
      if (b.dataset.carAdd) { const d = doc(); if (!d) return; const k = b.dataset.carAdd; const a = Array.isArray(getP(d.data, k)) && getP(d.data, k).length ? getP(d.data, k).slice() : [{}]; a.push({}); setP(d.data, k, a); persist(false); renderMain(); const el = $(`#wFields [data-combo="pers"][data-ci="${a.length - 1}"]`); if (el) { el.scrollIntoView({ block: 'nearest' }); if (!W().mobile()) el.focus(); } return; }
      if (b.dataset.carDel) { const d = doc(); if (!d) return; const a = (getP(d.data, b.dataset.carDel) || []).slice(); a.splice(Number(b.dataset.i), 1); setP(d.data, b.dataset.carDel, a.length ? a : undefined); persist(false); renderMain(); return; }
      if (b.dataset.persDel) { const d = doc(); if (!d) return; const [ci, pi] = b.dataset.i.split('.').map(Number); const a = JSON.parse(JSON.stringify(getP(d.data, b.dataset.persDel) || [])); if (a[ci] && Array.isArray(a[ci].crew)) a[ci].crew.splice(pi, 1); setP(d.data, b.dataset.persDel, a); persist(false); renderMain(); return; }
      if (b.dataset.crewAdd) { const d = doc(); if (!d) return; const ck = b.dataset.crewAdd; const a = Array.isArray(getP(d.data, ck)) && getP(d.data, ck).length ? getP(d.data, ck).slice() : [{}]; if (has(a[a.length - 1] && a[a.length - 1].name)) { a.push({}); setP(d.data, ck, a); persist(false); renderMain(); } const el = $(`#wFields [data-combo="crew"][data-ck="${CSS.escape(ck)}"][data-ci="${a.length - 1}"]`); if (el) { el.scrollIntoView({ block: 'nearest' }); el.focus({ preventScroll: true }); } return; }
      if (b.dataset.crewDel != null) { const d = doc(); if (!d) return; const ck = b.dataset.crewK || 'einsatz.kraefte'; const a = (getP(d.data, ck) || []).slice(); a.splice(Number(b.dataset.crewDel), 1); setP(d.data, ck, a.length ? a : undefined); persist(false); renderMain(); return; }
      if (b.dataset.crewPick) { const d = doc(); if (!d) return; let c = {}; try { c = JSON.parse(b.dataset.v); } catch (er) { return; } const ck = b.dataset.crewPick; const a = (Array.isArray(getP(d.data, ck)) ? getP(d.data, ck) : []).filter(r => r && (has(r.name) || has(r.grad))); a.push({ grad: c.grad || '', name: c.name }); setP(d.data, ck, a); persist(false); renderMain(); return; }
    });
    root.addEventListener('input', e => {
      const sc = screenOf(); if (sc && sc[1].input && sc[1].input(e, screenApi(sc[0]))) { weiterSpaeter(); return; }
      const el = e.target; if (!el.dataset || !el.dataset.k) return;
      const d = doc(); if (!d) return;
      if (el.dataset.single && /\n/.test(el.value)) { const p0 = el.selectionStart; el.value = el.value.replace(/\s*\n\s*/g, ' '); try { el.setSelectionRange(p0, p0); } catch (er) { /* egal */ } }
      let v = el.value;
      if (el.dataset.num) { v = v === '' ? undefined : Number(v); if (v != null && !Number.isFinite(v)) v = undefined; }
      if (el.classList.contains('w-sent-in')) { grow(el); lintField(el); }
      const q = el.closest('#wFields > [data-q]'); if (q && q.dataset.q === el.dataset.k) q.classList.toggle('ans', has(v));
      if (el.classList.contains('w-kz')) v = v.toUpperCase();
      setP(d.data, el.dataset.k, v);
      persist(false); schedulePreview();
      if (el.classList.contains('w-kz') && el.value !== v) { const p = el.selectionStart; el.value = v; try { el.setSelectionRange(p, p); } catch (er) { /* egal */ } }
    });
    root.addEventListener('input', e => { const el = e.target; if (el.dataset && el.dataset.combo) { CB.act = -1; cbDraw(el); } });
    root.addEventListener('keydown', e => {
      const el = e.target; if (!el.dataset || !el.dataset.combo || e.isComposing) return;
      const open = CB.el === el && !!$('#wPop');
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!open) cbDraw(el); cbMove(e.key === 'ArrowDown' ? 1 : -1); return; }
      if (e.key === 'Escape' && open) { e.stopPropagation(); cbClose(); return; }
      if (e.key !== 'Enter' || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return;
      if (open && CB.act >= 0) { e.preventDefault(); e.stopImmediatePropagation(); cbPick(el, CB.list[CB.act]); return; }
      if ((el.dataset.combo === 'pers' || el.dataset.combo === 'crew') && has(el.value)) { e.preventDefault(); e.stopImmediatePropagation(); cbPick(el, null); return; }
      cbClose();
    });
    root.addEventListener('pointerdown', e => { const li = e.target.closest && e.target.closest('#wPop li[data-i]'); if (!li || !CB.el) return; e.preventDefault(); cbPick(CB.el, CB.list[Number(li.dataset.i)]); });
    // Verlässt man das Feld mit einem getippten Namen (z. B. Tipp auf „+ Streifenwagen“), wird er trotzdem übernommen
    root.addEventListener('focusout', e => {
      const el = e.target; if (!el.dataset || !el.dataset.combo) return;
      const val = el.value, live = el.isConnected && Date.now() - CB.picked > 400, ck = el.dataset.ck, ci = Number(el.dataset.ci);
      setTimeout(() => {
        if (document.activeElement === el) return;
        if (CB.el === el) cbClose();
        if (el.dataset.combo === 'pers' && live && has(val) && Date.now() - CB.picked > 400) addPers(ck, ci, parsePerson(val), false);
        // Besatzung: getippte Amtsbezeichnung („pok müller“) in das Auswahlfeld übernehmen
        if (el.dataset.combo === 'crew' && live && has(val) && Date.now() - CB.picked > 400) { const p = parsePerson(val); const cur = ((getP((doc() || {}).data, ck) || [])[ci]) || {}; if (has(p.name) && ((p.grad && p.grad !== cur.grad) || (!has(cur.grad) && has(teamRank(p.name))) || p.name !== val)) setCrewRow(ck, ci, p); }
      }, 150);
    });
    root.addEventListener('keydown', e => {
      const el = e.target;
      if (e.key !== 'Enter' || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      const sc = screenOf(); if (sc && sc[1].keydown && sc[1].keydown(e, screenApi(sc[0]))) return;
      if (!el.closest || !el.closest('#wFields')) return;
      if (el.tagName === 'TEXTAREA' && !el.dataset.single) return;
      if (el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA') return;
      e.preventDefault();
      const all = $$('#wFields input, #wFields textarea, #wFields select').filter(x => !x.disabled && x.type !== 'hidden' && x.offsetParent !== null);
      const nx = all[all.indexOf(el) + 1];
      if (nx) nx.focus(); else el.blur();
    });
    // Zu- oder aufgeklappt: gilt für alle Folien (toggle steigt nicht auf, deshalb beim Absteigen abfangen)
    root.addEventListener('toggle', e => { const t = e.target; if (!t || !t.classList || !t.classList.contains('w-weiter') || t.tagName !== 'DETAILS') return; weiterZu = !t.open; try { localStorage.setItem('workoholic:weiterzu', weiterZu ? '1' : '0'); } catch (er) { /* egal */ } }, true);
    root.addEventListener('change', e => {
      if (e.target && e.target.dataset && e.target.dataset.haken != null && e.target.closest('.w-weiter')) { weiterHaken(e.target); return; }
      const sc = screenOf(); if (sc && sc[1].change && sc[1].change(e, screenApi(sc[0]))) { weiterSpaeter(); return; }
      const el = e.target; if (!el.dataset) return;
      if (!el.dataset.k) return;
      const d = doc(); if (!d) return;
      if (el.tagName === 'SELECT') { setP(d.data, el.dataset.k, el.value || undefined); persist(false); schedulePreview(); return; }
      if (el.dataset.rerender) { renderMain(); return; }
      // Nur neu zeichnen, wenn sich dadurch sichtbare Felder ändern (sonst bleibt der Fokus, wo er ist)
      const st = $('.w-step'); if (!st) return;
      const m = mod(d); const s = m.steps.find(x => x.id === st.dataset.step); if (!s) return;
      if (visibleKeys(s, d.data) !== U.vis) renderMain();
    });
    document.addEventListener('keydown', e => {
      if (document.body.dataset.area !== 'schreiben' || !W() || !W().unlocked()) return;
      if ($('dialog[open]')) return;
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { const sc = screenOf(); if (sc) { e.preventDefault(); if (sc[1].submit) sc[1].submit(screenApi(sc[0])); return; } }
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && U.view === 'wizard') { e.preventDefault(); const d = doc(); if (!d) return; const steps = visibleSteps(mod(d), d.data); if (U.step < steps.length - 1) go(1); else finish(); }
    });
    const si = $('#search'); if (si) si.addEventListener('input', () => { if (document.body.dataset.area === 'schreiben') renderList(); });
  }

  /* ======================= Öffentlich ======================= */
  window.WWriter = Object.freeze({
    wordHtml, // Kopieren für Word – auch für Tests
    render() {
      if (!W() || !W().unlocked()) return;
      renderList();
      const d = doc();
      if (U.view !== 'list' && !d) { U.view = 'list'; U.id = null; renderMain(); return; }
      if (U.view === 'list') { if (!$('#wMain .w-intro')) renderMain(); return; }
      // Von außen (Sync, Rückgängig) geänderte Daten nur übernehmen, wenn hier gerade nicht getippt wird
      const typing = document.activeElement && document.activeElement.closest('#wMain');
      if (stable(d.data) !== U.lastJson && !typing) renderMain();
      else if (!$('#wMain .fo-top')) renderMain();
      else requestAnimationFrame(layoutSentences); // nach dem Einblenden neu ausmessen
    },
    newDoc, open,
    /** Kennung der gerade gezeigten Folie (für Prüfungen: gleiche Folie = nichts darf springen). */
    folie: () => FOLIE
  });
})();
