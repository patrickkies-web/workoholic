/*
 * Workoholic · Schreiben · Gefahrenprognose-Blatt (häusliche Gewalt, § 34a PolG NRW)
 * ---------------------------------------------------------------------------------
 * Ein Blatt für sich – mit dem Baustein „Häusliche Gewalt“ (hgv.js) ist es nicht verbunden.
 * Nummerierte Überschriften, darunter Zeilen zum Ankreuzen, so wie der Text im Feld „Gefahrenprognose“ des Formulars:
 *   1. Erneutes Zusammentreffen
 *   [x] Gemeinsamer Haushalt
 *   [ ] Kinder im Haushalt
 * Darunter der allgemeine Teil (Gewaltspirale, gegenwärtige Gefahr, mildere Mittel, Abwägung, „unerlässlich“) – ohne
 * Namen und ohne Geschlecht, in den Begriffen des § 34a („gefährdete Person“, „betroffene Person“), damit er zu jedem
 * Fall passt. Die Zeilen lassen sich als Text ändern oder aus einem Foto des Formulars einfügen; ein neues Blatt
 * übernimmt die zuletzt benutzten Zeilen. Nichts verlässt das Gerät.
 *
 * Daten: { init: 1, an: ['Überschrift|Zeile', …], eig: 'eigene Zeilen', mass: 'wvrv' | 'rv',
 *          nur: true = nur Angekreuztes ausgeben, ohne: true = ohne allgemeinen Teil, vorlage: 'eigene Zeilen als Text' }
 */
(function (root) {
  'use strict';
  const str = v => (v == null ? '' : String(v)).trim();
  const arr = v => (Array.isArray(v) ? v : []);
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const MAX_ZEILEN = 90, MAX_LANG = 140, MAX_EIGENE = 12;

  /** Die Zeilen, mit denen ein Blatt beginnt: [Überschrift, [Zeile, …]]. Die Nummern entstehen beim Schreiben. */
  const STANDARD = [
    ['Erneutes Zusammentreffen', ['Gemeinsamer Haushalt', 'Kinder im Haushalt', 'Umgang / Kinderübergabe', 'Gemeinsam genutzte Orte (Arbeit, Familie, Umfeld)', 'Schlüssel vorhanden', 'Eigentum in der Wohnung', 'Rückkehr angekündigt', 'Keine Ausweichmöglichkeit']],
    ['Alkohol', ['Zur Tatzeit alkoholisiert', 'Regelmäßiger oder übermäßiger Konsum', 'Gewalt vor allem unter Alkoholeinfluss']],
    ['Drogen / Medikamente', ['Zur Tatzeit unter Drogeneinfluss', 'Hinweise auf regelmäßigen Konsum']],
    ['Tat und Gewaltbereitschaft', ['Körperliche Gewalt', 'Verletzungen', 'Angriff gegen den Hals (Würgen)', 'Waffe / gefährlicher Gegenstand', 'Weitere Gewalt angedroht', 'Todesdrohung', 'Eingesperrt / festgehalten', 'Sachen in der Wohnung beschädigt', 'Kinder haben die Tat miterlebt']],
    ['Vorgeschichte', ['Gleichgelagerte Vorfälle bekannt', 'Übergriffe werden häufiger / heftiger', 'Frühere Wohnungsverweisung / Rückkehrverbot', 'Früherer Verstoß gegen Rückkehrverbot / Schutzanordnung', 'Gerichtliche Schutzanordnung besteht']],
    ['Verhalten der betroffenen Person', ['Uneinsichtig / verharmlost die Tat', 'Aggressiv gegenüber der Polizei', 'Eifersucht / Kontrollverhalten', 'Suizid angedroht']],
    ['Lage der gefährdeten Person', ['Angst vor weiteren Übergriffen', 'Körperlich unterlegen', 'Schwangerschaft', 'Alter / Krankheit / Behinderung', 'Wirtschaftliche Abhängigkeit']],
    ['Belastende Umstände', ['Trennung / Trennungsabsicht', 'Finanzielle Engpässe']]
  ];
  const STD = STANDARD.map(([t, z]) => ({ t, z: z.slice() }));

  /* ---------- Zeilen als Text: lesen und schreiben ---------- */
  /** Kästchen am Zeilenanfang – getippt oder so, wie die Texterkennung sie aus einem Foto liest: [ ] [x] | | ☐ - • */
  const BOX = /^(?:\[\s*[xX✓✔]?\s*\]|\|\s*[xX]?\s*\||[Il]\s[Il](?=\s)|[☐☑☒□■▢◻◼]|[-–—•*·])\s*/;
  const KOPF = /^\d{1,2}\s?[.)]\s*(\S.*)$/;
  /**
   * Text → Gruppen [{ t: Überschrift, z: [Zeilen] }]. Überschrift ist, was mit einer Nummer beginnt („2. Alkohol“) oder
   * ohne Kästchen auf einen Doppelpunkt endet; alles andere ist eine Zeile zum Ankreuzen.
   */
  function lese(text) {
    const G = []; let g = null, n = 0;
    for (let z of String(text == null ? '' : text).split(/\r?\n/)) {
      z = z.replace(/\s+/g, ' ').trim();
      if (!z || n >= MAX_ZEILEN || /^(?:\d{1,2}\s*[.)]?\s*)?Gefahrenprognose:?$/i.test(z)) continue; // die Überschrift des Formularfelds gehört nicht dazu
      const box = BOX.test(z), k = box ? null : KOPF.exec(z);
      if (k || (!box && /:$/.test(z) && z.length <= 60)) {
        const t = (k ? k[1] : z).replace(/\s*:$/, '').slice(0, MAX_LANG).trim();
        if (!t) continue;
        g = G.find(x => x.t === t) || null;
        if (!g) { g = { t, z: [] }; G.push(g); n++; }
        continue;
      }
      const l = z.replace(BOX, '').slice(0, MAX_LANG).trim();
      if (!l) continue;
      if (!g) { g = { t: '', z: [] }; G.push(g); }
      if (!g.z.includes(l)) { g.z.push(l); n++; }
    }
    return G;
  }
  /** Gruppen → Text zum Ändern: „1. Überschrift“ und „[ ] Zeile“. */
  const schreibe = G => { let nr = 0; return G.map(g => [...(g.t ? [`${++nr}. ${g.t}`] : []), ...g.z.map(z => '[ ] ' + z)].join('\n')).join('\n'); };
  const STD_TEXT = schreibe(STD);
  /** Die Zeilen dieses Blatts: eigene, wenn welche hinterlegt sind – sonst die mitgelieferten. */
  function blatt(data) {
    const v = data && typeof data.vorlage === 'string' ? lese(data.vorlage) : [];
    return v.some(g => g.z.length) ? v : STD;
  }
  const keyOf = (g, z) => `${g.t}|${z}`;
  const gueltig = data => { const K = new Set(blatt(data).flatMap(g => g.z.map(z => keyOf(g, z)))); return arr(data && data.an).filter(k => K.has(k)); };
  /** Eigene Zeilen: je Zeile ein Umstand – ohne Aufzählungszeichen, Anfang groß. */
  const eigene = data => str(data && data.eig).split(/\r?\n/).map(z => z.replace(/\s+/g, ' ').trim().replace(BOX, '').trim().replace(/[.;,]+$/, '')).filter(Boolean).map(cap).slice(0, MAX_EIGENE);
  const anzahl = data => gueltig(data).length + eigene(data).length;
  const mass = data => (data && data.mass === 'rv' ? 'rv' : 'wvrv');

  /* ---------- Text fürs Formular ---------- */
  /** Die Liste: alle Zeilen mit [x] / [ ] wie im Formular – oder nur das Angekreuzte. */
  function liste(data) {
    data = data || {};
    const an = new Set(gueltig(data)), nur = !!data.nur, eig = eigene(data), t = []; let nr = 0;
    for (const g of blatt(data)) {
      const Z = g.z.filter(z => !nur || an.has(keyOf(g, z)));
      if (nur && !Z.length) continue;
      if (g.t) t.push(`${++nr}. ${g.t}`);
      for (const z of Z) t.push(`${an.has(keyOf(g, z)) ? '[x]' : '[ ]'} ${z}`);
    }
    if (eig.length) { t.push(`${++nr}. Weitere Umstände`); for (const z of eig) t.push('[x] ' + z); }
    return t.join('\n');
  }
  /**
   * Der allgemeine Teil: Gewaltspirale, gegenwärtige Gefahr, mildere Mittel, Abwägung, Unerlässlichkeit.
   * Bewusst ohne Namen und Einzelheiten – er passt zu jedem Fall, ersetzt aber das Angekreuzte nicht.
   */
  function allgemein(data) {
    data = data || {};
    const M = mass(data) === 'rv' ? { nom: 'Das Rückkehrverbot', sind: 'ist', sie: 'es ist' } : { nom: 'Die Wohnungsverweisung und das Rückkehrverbot', sind: 'sind', sie: 'sie sind' };
    const grund = !anzahl(data) ? 'Aufgrund des festgestellten Sachverhalts' : data.nur ? 'Aufgrund der genannten Umstände' : 'Aufgrund der angekreuzten Umstände';
    return [
      'Häusliche Gewalt ist erfahrungsgemäß kein einmaliges Ereignis. Sie verläuft typischerweise in einem Kreislauf aus Spannungsaufbau, Gewaltausbruch und anschließender Reue oder Beschwichtigung, der sich in immer kürzeren Abständen und mit zunehmender Heftigkeit wiederholt (Gewaltspirale). Aus eigener Kraft kann die gefährdete Person diesen Kreislauf häufig nicht durchbrechen, solange sie der betroffenen Person in der Wohnung nicht ausweichen kann.',
      `${grund} ist davon auszugehen, dass es ohne polizeiliches Einschreiten in allernächster Zeit zu weiteren Übergriffen kommt. Es besteht eine gegenwärtige Gefahr für Leib, Leben oder Freiheit der gefährdeten Person, die von der betroffenen Person ausgeht.`,
      'Mildere, gleich geeignete Mittel stehen nicht zur Verfügung: Ein Platzverweis wirkt nur kurzfristig und eine Gefährderansprache allein lässt keine nachhaltige Verhaltensänderung erwarten. Nur die räumliche Trennung unterbricht die Gewaltspirale und schützt die gefährdete Person wirksam vor weiteren Übergriffen. Sie verschafft ihr zudem die Zeit, in Ruhe über ihre weitere Lebensgestaltung zu entscheiden und gegebenenfalls Schutz nach dem Gewaltschutzgesetz zu beantragen. Das Interesse der betroffenen Person, die Wohnung weiter zu nutzen, tritt für die Dauer der Maßnahme hinter den Schutz der gefährdeten Person zurück.',
      `${M.nom} gemäß § 34a PolG NRW ${M.sind} daher unerlässlich; ${M.sie} geeignet, erforderlich und angemessen.`
    ].join('\n\n');
  }
  /** Alles zusammen: oben die Liste, darunter der allgemeine Teil. */
  const plain = data => [liste(data), data && data.ohne ? '' : allgemein(data)].filter(Boolean).join('\n\n');

  root.WGPB_CORE = { STANDARD, STD_TEXT, lese, schreibe, blatt, liste, allgemein, plain, eigene, anzahl, gueltig, keyOf };

  /* ======================= Oberfläche ======================= */
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /* Ansicht (nicht gespeichert): Zeilen des Blatts ändern? */
  const V = { id: null, edit: false };
  function open(d) { V.id = d.id; V.edit = false; }
  const key = () => (V.edit ? 'zeilen' : 'blatt');
  const title = () => 'Gefahrenprognose-Blatt';
  const subtitle = data => { const n = anzahl(data || {}); return n === 1 ? 'Ein Umstand angekreuzt' : n ? `${n} Umstände angekreuzt` : 'Noch nichts angekreuzt'; };
  const pill = data => { const n = anzahl(data || {}); return n ? `${n} angekreuzt` : 'leer'; };
  const LEER_HINWEIS = 'Noch nichts angekreuzt. Der allgemeine Teil allein trägt die Maßnahme nicht – die Prognose braucht Tatsachen aus diesem Einsatz.';

  /** Ein neues Blatt beginnt mit den Zeilen und Einstellungen des zuletzt benutzten. */
  function erben(d, api) {
    const alt = (typeof api.docs === 'function' ? api.docs() : []).filter(x => x && x.type === 'gpb' && x.id !== d.id && x.data && x.data.init).sort((a, b) => (b.u || 0) - (a.u || 0))[0];
    if (alt) for (const k of ['vorlage', 'mass', 'nur', 'ohne']) if (alt.data[k] != null && d.data[k] == null) d.data[k] = alt.data[k];
    d.data.init = 1;
  }

  function blattHtml(d, api) {
    const data = d.data, an = new Set(gueltig(data)), n = anzahl(data), m = mass(data); let nr = 0;
    const zeile = (g, z) => { const k = keyOf(g, z); return `<li><button type="button" class="gb-kz" data-gb="x" data-v="${esc(k)}" aria-pressed="${String(an.has(k))}"><i aria-hidden="true"></i><span>${esc(z)}</span></button></li>`; };
    const chip = (a, on, l, v) => `<button type="button" class="chip" data-gb="${a}"${v ? ` data-v="${v}"` : ''} aria-pressed="${String(!!on)}">${esc(l)}</button>`;
    return `${api.kopf({ titel: 'Gefahrenprognose-Blatt', lead: 'Ankreuzen, was zutrifft. Darunter steht der allgemeine Teil – ohne Namen, er passt zu jedem Fall. Unten kopieren und ins Formular einfügen.' })}
      <div class="w-grid sd-grid gb">
        <div class="w-q" data-q="blatt">${blatt(data).map(g => `${g.t ? `<span class="gb-kg">${++nr}. ${esc(g.t)}</span>` : ''}${g.z.length ? `<ul class="gb-kl">${g.z.map(z => zeile(g, z)).join('')}</ul>` : ''}`).join('')}
          <div class="w-chips gb-tools"><button type="button" class="chip" data-gb="edit">Zeilen ändern</button></div></div>
        <div class="w-q" data-q="eig"><label class="w-lbl" for="gbEig">Weitere Umstände (je Zeile einer, optional)</label><textarea class="input" id="gbEig" data-gb-eig rows="2" placeholder="Zweitschlüssel bei den Eltern" autocomplete="off" autocapitalize="sentences" spellcheck="true" maxlength="600">${esc(data.eig || '')}</textarea></div>
        <div class="w-q" data-q="mass"><span class="w-lbl">Maßnahme im Schlusssatz</span><div class="w-chips" role="group">${chip('mass', m === 'wvrv', 'Wohnungsverweisung + Rückkehrverbot', 'wvrv')}${chip('mass', m === 'rv', 'Nur Rückkehrverbot', 'rv')}</div></div>
        <div class="w-q" data-q="form"><span class="w-lbl">Im Text</span><div class="w-chips">${chip('nur', data.nur, 'Nur Angekreuztes')}${chip('ohne', data.ohne, 'Ohne allgemeinen Teil')}</div></div>
        <div class="w-q" data-q="out"><p class="w-hint hg-warn gb-leer" id="gbLeer"${n ? ' hidden' : ''}>${esc(LEER_HINWEIS)}</p>
          <div class="w-out"><div class="w-out-h"><span class="w-lbl">So steht es im Formular</span><button type="button" class="btn btn-light btn-sm" data-gb="copy">Kopieren</button></div><pre class="w-out-t" id="gbOut">${esc(plain(data) || '– noch nichts –')}</pre></div></div>
      </div>
      ${api.fein()}
      ${api.fuss({ back: { label: 'Leeren', plain: true, attr: 'data-gb="neu"' }, next: { label: 'Kopieren', plain: true, attr: 'data-gb="copy"' } })}`;
  }
  function zeilenHtml(d, api) {
    const data = d.data, eigen = blatt(data) !== STD;
    return `${api.kopf({ titel: 'Zeilen des Blatts', lead: 'Eine Zeile je Kästchen. Überschriften beginnen mit einer Nummer („2. Alkohol“). Aus einem Foto des Formulars: Text kopieren und hier einfügen – Kästchen und Nummern werden erkannt.' })}
      <div class="w-grid sd-grid gb">
        <div class="w-q" data-q="vorlage"><label class="w-lbl" for="gbVorlage">Überschriften und Zeilen</label><textarea class="input gb-vorlage" id="gbVorlage" rows="20" autocomplete="off" autocapitalize="sentences" autocorrect="off" spellcheck="false" maxlength="8000">${esc(schreibe(blatt(data)))}</textarea>
          <p class="w-hint sd-hint">Die Zeilen gelten für dieses und für jedes neue Blatt. Angekreuztes bleibt, solange die Zeile gleich heißt.</p>
          ${eigen ? '<div class="w-chips gb-tools"><button type="button" class="chip" data-gb="std">Mitgelieferte Zeilen wiederherstellen</button></div>' : ''}</div>
      </div>
      ${api.fuss({ back: { label: 'Abbrechen', attr: 'data-gb="zurueck"' }, next: { label: 'Übernehmen', ok: true, attr: 'data-gb="ok"' } })}`;
  }
  function render(d, api) {
    if (V.id !== d.id) open(d);
    if (!d.data || typeof d.data !== 'object') d.data = {};
    if (!d.data.init) { erben(d, api); api.persist(false); }
    return V.edit ? zeilenHtml(d, api) : blattHtml(d, api);
  }
  /** Nach einem Kreuz oder einer Eingabe: nur den Text und den Hinweis nachziehen – die Seite bleibt stehen. */
  function nachziehen(data) {
    const o = $('#gbOut'), l = $('#gbLeer');
    if (o) o.textContent = plain(data) || '– noch nichts –';
    if (l) l.hidden = anzahl(data) > 0;
  }

  /* ---------- Ereignisse ---------- */
  function click(e, api) {
    const b = e.target.closest && e.target.closest('[data-gb]'); if (!b || !b.closest('#wMain')) return false;
    const d = api.d, data = d.data, a = b.dataset.gb;
    const neuZeichnen = () => { api.persist(false); api.render(); };
    const zurueck = alt => () => { for (const k of Object.keys(d.data)) delete d.data[k]; Object.assign(d.data, JSON.parse(alt)); api.touch(d); api.render(); };
    switch (a) {
      case 'x': {
        const k = b.dataset.v, L = gueltig(data), i = L.indexOf(k);
        if (i >= 0) L.splice(i, 1); else L.push(k);
        if (L.length) data.an = L; else delete data.an;
        b.setAttribute('aria-pressed', String(i < 0)); api.persist(false); nachziehen(data); return true;
      }
      case 'mass': if (b.dataset.v === 'rv') data.mass = 'rv'; else data.mass = 'wvrv'; neuZeichnen(); return true;
      case 'nur': case 'ohne': if (data[a]) delete data[a]; else data[a] = true; neuZeichnen(); return true;
      case 'copy': {
        const t = plain(data);
        if (!t) { api.toast('Noch nichts zu kopieren.'); return true; }
        api.copy(t, b); return true;
      }
      case 'neu': {
        if (!arr(data.an).length && !str(data.eig)) { api.toast('Das Blatt ist leer.'); return true; }
        const alt = JSON.stringify(data);
        delete data.an; delete data.eig; api.persist(true); api.render();
        api.toast('Geleert – bereit für den nächsten Einsatz', { action: { label: 'Rückgängig', fn: zurueck(alt) } });
        return true;
      }
      case 'edit': V.edit = true; api.render(); return true;
      case 'zurueck': V.edit = false; api.render(); return true;
      case 'ok': {
        const ta = $('#gbVorlage'), G = lese(ta ? ta.value : '');
        if (!G.some(g => g.z.length)) { api.toast('Darin ist keine Zeile zum Ankreuzen – jede Zeile wird ein Kästchen.'); return true; }
        const t = schreibe(G);
        if (t === STD_TEXT) delete data.vorlage; else data.vorlage = t;
        const L = gueltig(data); if (L.length) data.an = L; else delete data.an;
        V.edit = false; api.persist(true); api.render(); api.toast(`${G.reduce((s, g) => s + g.z.length, 0)} Zeilen übernommen`);
        return true;
      }
      case 'std': {
        const alt = JSON.stringify(data);
        delete data.vorlage; const L = gueltig(data); if (L.length) data.an = L; else delete data.an;
        V.edit = false; api.persist(true); api.render();
        api.toast('Mitgelieferte Zeilen wiederhergestellt', { action: { label: 'Rückgängig', fn: zurueck(alt) } });
        return true;
      }
      default: return false;
    }
  }
  function input(e, api) {
    const el = e.target; if (!el.closest || !el.closest('#wMain .gb') || !el.dataset) return false;
    if (el.dataset.gbEig != null) {
      const v = el.value.slice(0, 600); if (str(v)) api.d.data.eig = v; else delete api.d.data.eig;
      api.persist(false); nachziehen(api.d.data); return true;
    }
    return el.id === 'gbVorlage'; // wird erst mit „Übernehmen“ gelesen
  }
  /** ⌘/Strg + Enter: der eine nächste Schritt – wie der Knopf unten rechts. */
  function submit() { const b = $('#wMain .fo-nav .fo-next'); if (b) b.click(); }

  root.WGPB = Object.freeze({
    id: 'gpb', name: 'Gefahrenprognose-Blatt', short: 'Prognose-Blatt', kurz: 'GP',
    desc: 'Häusliche Gewalt: Umstände untereinander ankreuzen, darunter der allgemeine Teil – als Text fürs Formular',
    intro: 'Nummerierte Überschriften mit Kästchen wie im Formular · ankreuzen · kopieren',
    labels: { newBtn: 'Gefahrenprognose-Blatt', bericht: 'Text' },
    steps: [],
    title, subtitle, pill, plain,
    text: data => [['', 'Gefahrenprognose', plain(data), '']],
    preview: () => '', kurzText: () => '', fahndung: () => '', offen: () => [], personalien: () => '',
    screen: { open, render, click, input, submit, key }
  });
})(typeof window !== 'undefined' ? window : globalThis);
