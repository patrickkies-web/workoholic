/*
 * Workoholic · Schriftliche Arbeiten · Modul „Verkehrsunfallflucht ohne Personenschaden“
 * ---------------------------------------------------------------------------------------
 * Reine Daten + Textlogik, kein DOM. Wird von js/writer.js gerendert.
 *
 *  - STEPS: der Fragenkatalog (Phasen → Schritte → Felder), mit Bedingungen `when(d)`.
 *  - text(d): erzeugt den Verkehrsunfallbefundbericht nach der Gliederung aus Anlage 6 des
 *    Erlasses „Aufgaben der Polizei bei Straßenverkehrsunfällen“ (1 Allgemeines … 6 Sonstiges),
 *    dazu Kurzsachverhalt, Fahndungstext und die Liste offener Punkte.
 *  - Satzführung passt sich an: Geschlecht/Rolle (Geschädigter/Geschädigte, Zeuge/Zeugin),
 *    Ein-/Mehrzahl (Kräfte, Folien, Teile), Zeitpunkt vs. Zeitraum, Straße vs. Parkplatz,
 *    geparkt vs. fahrend, mit/ohne Hinweise auf den Verursacher, Klarnamen an/aus.
 *
 * Fachliche Grundlagen: DA Verkehrsunfallbearbeitung KPB Steinfurt (3.1 Verkehrsunfallflucht),
 * Fragebogen zur Verkehrsunfallflucht (Anlage 2), Gliederung Unfallbefundbericht (Anlage 6),
 * Spurenkatalog Spurensicherungsfolie (PP Dortmund / AK Spurfix), § 142 StGB.
 */
(function (root) {
  'use strict';

  /* ======================= Kleine Helfer ======================= */
  const get = (o, path) => path.split('.').reduce((a, k) => (a && typeof a === 'object' ? a[k] : undefined), o);
  const str = v => (v == null ? '' : String(v)).trim();
  const has = v => str(v) !== '';
  const num = v => { const t = String(v ?? '').trim().replace(',', '.'); if (!t) return null; const n = Number(t); return Number.isFinite(n) ? n : null; };
  const cap = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const low = s => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);
  const arr = v => (Array.isArray(v) ? v : []);
  const endDot = s => { s = str(s); if (!s) return ''; return /[.!?:]$/.test(s) ? s : s + '.'; };
  const quote = s => '„' + str(s) + '“';
  const EINS = ['', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'];
  const numWord = (n, fem = false) => { n = Math.round(Number(n) || 0); if (n === 1) return fem ? 'eine' : 'ein'; return EINS[n] || String(n); };
  const euro = v => { const n = num(v); if (n == null) return ''; return n.toLocaleString('de-DE', { maximumFractionDigits: 0 }) + ' €'; };
  /**
   * Ab diesem Betrag (€) gilt ein Fremdschaden als „bedeutend“ (§ 69 Abs. 2 Nr. 3 StGB, ebenso § 142 Abs. 4 StGB). Das Gesetz
   * nennt keinen Betrag, die Gerichte setzen ihn je nach Bezirk zwischen 1.500 und 2.500 € an. Hier gilt die Linie des
   * LG Bielefeld (Beschl. v. 02.02.2024 – 10 Qs 51/24: 1.800 €; zuvor 1.500 €), zu dem der Kreis Gütersloh gehört; das
   * OLG Hamm verlangt „jedenfalls nicht unter 1.500 €“ (Beschl. v. 05.04.2022 – 5 RVs 31/22). Die früheren 1.300 € sind überholt.
   * Ändert die Kammer ihre Linie oder gilt ein anderer Bezirk: nur diese zwei Zeilen anpassen.
   */
  const WERTGRENZE = 1800;
  const WERTGRENZE_QUELLE = 'LG Bielefeld';
  function joinList(list, word = 'und') {
    const a = list.filter(Boolean);
    if (!a.length) return '';
    if (a.length === 1) return a[0];
    return a.slice(0, -1).join(', ') + ' ' + word + ' ' + a[a.length - 1];
  }
  function fmtDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(iso));
    return m ? `${m[3]}.${m[2]}.${m[1]}` : str(iso);
  }
  const fmtTime = t => (has(t) ? str(t) + ' Uhr' : '');
  /** „am 07.11.2026 gegen 10:35 Uhr“ – mit Platzhaltern, wenn etwas fehlt. */
  function when(datum, zeit, prep = 'gegen') {
    const d = has(datum) ? 'am ' + fmtDate(datum) : '';
    const t = has(zeit) ? prep + ' ' + fmtTime(zeit) : '';
    return [d, t].filter(Boolean).join(' ');
  }
  /** Zeitraum: gleicher Tag → „am … in der Zeit zwischen … und …“, sonst „im Zeitraum vom …, … Uhr, bis zum …, … Uhr“ */
  function period(vd, vt, bd, bt) {
    if (!has(vd) && !has(bd)) return '';
    if (has(vd) && (!has(bd) || vd === bd)) {
      if (has(vt) && has(bt)) return `am ${fmtDate(vd)} in der Zeit zwischen ${fmtTime(vt)} und ${fmtTime(bt)}`;
      if (has(vt)) return `am ${fmtDate(vd)} nach ${fmtTime(vt)}`;
      if (has(bt)) return `am ${fmtDate(vd)} vor ${fmtTime(bt)}`;
      return `am ${fmtDate(vd)}`;
    }
    const a = has(vd) ? fmtDate(vd) + (has(vt) ? ', ' + fmtTime(vt) + ',' : ',') : '';
    const b = has(bd) ? fmtDate(bd) + (has(bt) ? ', ' + fmtTime(bt) : '') : '';
    if (a && b) return `im Zeitraum vom ${a} bis zum ${b}`;
    if (a) return `nach dem ${a.replace(/,$/, '')}`;
    return `vor dem ${b}`;
  }
  const PH = s => `[${s}]`; // Platzhalter im Text, wenn Pflichtangaben fehlen

  /* ======================= Personen & Grammatik ======================= */
  /** Rollenbezeichnungen – nominativ/dativ/akkusativ, Pronomen, Possessiv; divers über „… Person“. */
  const ROLE = {
    gesch:  { m: ['der Geschädigte', 'dem Geschädigten', 'den Geschädigten', 'des Geschädigten'], w: ['die Geschädigte', 'der Geschädigten', 'die Geschädigte', 'der Geschädigten'], d: ['die geschädigte Person', 'der geschädigten Person', 'die geschädigte Person', 'der geschädigten Person'], kurz: 'Geschädigte/r' },
    zeuge:  { m: ['der Zeuge', 'dem Zeugen', 'den Zeugen', 'des Zeugen'], w: ['die Zeugin', 'der Zeugin', 'die Zeugin', 'der Zeugin'], d: ['die Zeugenperson', 'der Zeugenperson', 'die Zeugenperson', 'der Zeugenperson'], kurz: 'Zeuge/Zeugin' },
    besch:  { m: ['der Beschuldigte', 'dem Beschuldigten', 'den Beschuldigten', 'des Beschuldigten'], w: ['die Beschuldigte', 'der Beschuldigten', 'die Beschuldigte', 'der Beschuldigten'], d: ['die beschuldigte Person', 'der beschuldigten Person', 'die beschuldigte Person', 'der beschuldigten Person'], kurz: 'Beschuldigte/r' },
    fahrer: { m: ['der Fahrzeugführer', 'dem Fahrzeugführer', 'den Fahrzeugführer', 'des Fahrzeugführers'], w: ['die Fahrzeugführerin', 'der Fahrzeugführerin', 'die Fahrzeugführerin', 'der Fahrzeugführerin'], d: ['die fahrzeugführende Person', 'der fahrzeugführenden Person', 'die fahrzeugführende Person', 'der fahrzeugführenden Person'], kurz: 'Fahrzeugführer/in' },
    halter: { m: ['der Halter', 'dem Halter', 'den Halter', 'des Halters'], w: ['die Halterin', 'der Halterin', 'die Halterin', 'der Halterin'], d: ['die haltende Person', 'der haltenden Person', 'die haltende Person', 'der haltenden Person'], kurz: 'Halter/in' },
    eigent: { m: ['der Eigentümer', 'dem Eigentümer', 'den Eigentümer', 'des Eigentümers'], w: ['die Eigentümerin', 'der Eigentümerin', 'die Eigentümerin', 'der Eigentümerin'], d: ['die eigentumsberechtigte Person', 'der eigentumsberechtigten Person', 'die eigentumsberechtigte Person', 'der eigentumsberechtigten Person'], kurz: 'Eigentümer/in' }
  };
  /**
   * Personenreferenz: p = { geschlecht: 'm'|'w'|'d', nachname, vorname }, opts = { klarnamen, nr: 'UB 02' }
   * → Objekt mit nom/dat/akk/gen (mit Suffix „(UB 02)“ bei erster Nennung), Pronomen und Possessiv-Formen.
   */
  function person(role, p, opts = {}) {
    p = p || {};
    const g = p.geschlecht === 'w' ? 'w' : p.geschlecht === 'd' ? 'd' : 'm';
    const f = ROLE[role][g];
    const fem = g !== 'm';
    const name = opts.klarnamen && has(p.nachname) ? (g === 'w' ? 'Frau ' : g === 'm' ? 'Herr ' : '') + [str(p.vorname), str(p.nachname)].filter(Boolean).join(' ') : '';
    const tag = [name, opts.nr].filter(Boolean).join(', ');
    const first = c => f[c] + (tag ? ` (${tag})` : '');
    return {
      g, fem,
      nom: f[0], dat: f[1], akk: f[2], gen: f[3],
      Nom: cap(f[0]), Dat: cap(f[1]), Akk: cap(f[2]),
      firstNom: first(0), firstDat: first(1), firstAkk: first(2), firstGen: first(3),
      FirstNom: cap(first(0)), FirstDat: cap(first(1)),
      er: fem ? 'sie' : 'er', Er: fem ? 'Sie' : 'Er',
      ihm: fem ? 'ihr' : 'ihm', ihn: fem ? 'sie' : 'ihn',
      // Possessiv: sein/ihr mit Endung je Kasus/Genus des Bezugsworts
      poss: (kasus, genus) => (fem ? 'ihr' : 'sein') + POSS_END[kasus][genus],
      nr: opts.nr || '', name
    };
  }
  const POSS_END = { nom: { m: '', w: 'e', n: '', p: 'e' }, akk: { m: 'en', w: 'e', n: '', p: 'e' }, dat: { m: 'em', w: 'er', n: 'em', p: 'en' }, gen: { m: 'es', w: 'er', n: 'es', p: 'er' } };

  /** Eingesetzte Kräfte als Aufzählung („POK Müller und PKin Schmidt“). */
  function crewText(kraefte) {
    return joinList(arr(kraefte).filter(k => has(k && k.name)).map(k => [str(k.grad), str(k.name)].filter(Boolean).join(' ')));
  }

  /* ======================= Fahrzeuge ======================= */
  const FZ_ART = {
    pkw: { n: 'Pkw', g: 'm' }, lkw: { n: 'Lkw', g: 'm' }, transporter: { n: 'Transporter', g: 'm' }, bus: { n: 'Kraftomnibus', g: 'm' },
    krad: { n: 'Kraftrad', g: 'n' }, roller: { n: 'Motorroller', g: 'm' }, rad: { n: 'Fahrrad', g: 'n' }, pedelec: { n: 'Pedelec', g: 'n' },
    anhaenger: { n: 'Anhänger', g: 'm' }, wohnmobil: { n: 'Wohnmobil', g: 'n' }, sonst: { n: 'Fahrzeug', g: 'n' }
  };
  const ART_DEF = { m: ['der', 'dem', 'den', 'des'], n: ['das', 'dem', 'das', 'des'], w: ['die', 'der', 'die', 'der'] };
  const ART_INDEF = { m: ['ein', 'einem', 'einen', 'eines'], n: ['ein', 'einem', 'ein', 'eines'], w: ['eine', 'einer', 'eine', 'einer'] };
  const GEN_S = { Pkw: 'Pkw', Lkw: 'Lkw', Transporter: 'Transporters', Kraftomnibus: 'Kraftomnibusses', Kraftrad: 'Kraftrads', Motorroller: 'Motorrollers', Fahrrad: 'Fahrrads', Pedelec: 'Pedelecs', Anhänger: 'Anhängers', Wohnmobil: 'Wohnmobils', Fahrzeug: 'Fahrzeugs' };
  /**
   * Fahrzeugphrase. kasus: 'nom'|'dat'|'akk'|'gen'; full → mit Marke/Modell/Farbe/Kennzeichen in Klammern.
   * „der Pkw VW Golf (schwarz, amtl. Kennzeichen ST-AB 123)“ / „dem Pkw“; indef → „ein Pkw …“ / „einen Pkw …“
   */
  function vehicle(fz, kasus = 'nom', full = false, indef = false) {
    fz = fz || {};
    const a = FZ_ART[fz.art] || FZ_ART.sonst;
    const ki = { nom: 0, dat: 1, akk: 2, gen: 3 }[kasus] || 0;
    let noun = a.n; if (ki === 3) noun = GEN_S[noun] || noun;
    let s = (indef ? ART_INDEF : ART_DEF)[a.g][ki] + ' ' + noun;
    if (full) {
      const mm = [str(fz.marke), str(fz.modell)].filter(Boolean).join(' ');
      if (mm) s += ' ' + mm;
      const det = [];
      if (has(fz.farbe)) det.push(low(str(fz.farbe)));
      if (has(fz.kz)) det.push((fz.ausland === 'ja' ? 'ausländisches Kennzeichen ' : 'amtl. Kennzeichen ') + str(fz.kz).toUpperCase() + (fz.kzFragment ? ', unvollständig' : ''));
      if (det.length) s += ' (' + det.join(', ') + ')';
    }
    return s;
  }
  const vehicleG = fz => ((FZ_ART[(fz || {}).art] || FZ_ART.sonst).g);

  /* ======================= Karosserie ======================= */
  const KAROSSERIE = [
    { label: 'Front', rows: [['Motorhaube'], ['Frontscheibe'], ['Scheinwerfer links', 'Scheinwerfer rechts'], ['Kotflügel vorne links', 'Kotflügel vorne rechts'], ['Frontschürze links', 'Frontschürze Mitte', 'Frontschürze rechts'], ['Nebelscheinwerfer links', 'Nebelscheinwerfer rechts'], ['Kennzeichen vorne']] },
    { label: 'Seite', rows: [['Außenspiegel links', 'Außenspiegel rechts'], ['Vordertür links', 'Vordertür rechts'], ['Hintertür links', 'Hintertür rechts'], ['A-Säule links', 'A-Säule rechts'], ['B-Säule links', 'B-Säule rechts'], ['C-Säule links', 'C-Säule rechts'], ['Seitenscheibe vorne links', 'Seitenscheibe vorne rechts'], ['Seitenscheibe hinten links', 'Seitenscheibe hinten rechts'], ['Schweller links', 'Schweller rechts'], ['Radlauf vorne links', 'Radlauf vorne rechts'], ['Radlauf hinten links', 'Radlauf hinten rechts'], ['Felge vorne links', 'Felge vorne rechts'], ['Felge hinten links', 'Felge hinten rechts'], ['Reifen vorne links', 'Reifen vorne rechts'], ['Reifen hinten links', 'Reifen hinten rechts'], ['Dach']] },
    { label: 'Heck', rows: [['Heckklappe'], ['Heckscheibe'], ['Rückleuchte links', 'Rückleuchte rechts'], ['Seitenwand hinten links', 'Seitenwand hinten rechts'], ['Heckschürze links', 'Heckschürze Mitte', 'Heckschürze rechts'], ['Anhängerkupplung'], ['Kennzeichen hinten'], ['Auspuff']] }
  ];
  const SCHADEN = {
    kratzer: { np: 'Kratzspuren mit Lackabrieb', pl: true, label: 'Kratzer / Lackabrieb' },
    schramme: { np: 'Schürf- und Schrammspuren', pl: true, label: 'Schürfspuren' },
    delle: { np: 'eine Delle', pl: false, label: 'Delle' },
    beule: { np: 'eine Beule', pl: false, label: 'Beule' },
    deform: { np: 'eine Deformierung', pl: false, label: 'Deformierung' },
    riss: { np: 'ein Riss', pl: false, label: 'Riss' },
    bruch: { np: 'ein Bruch', pl: false, label: 'Bruch' },
    abriss: { np: 'eine teilweise Ablösung des Fahrzeugteils', pl: false, label: 'abgerissen / lose' },
    glas: { np: 'ein Glasbruch', pl: false, label: 'Glasbruch' },
    eindruck: { np: 'eine Eindruckstelle', pl: false, label: 'Eindruckstelle' }
  };
  const VERLAUF = { punktuell: 'punktuell', horizontal: 'in horizontalem Verlauf', vertikal: 'in vertikalem Verlauf', diagonal: 'in diagonalem Verlauf', flaechig: 'flächig' };
  const VERLAUF_S = { punktuell: ['war punktuell begrenzt', 'waren punktuell begrenzt'], horizontal: ['verlief horizontal', 'verliefen horizontal'], vertikal: ['verlief vertikal', 'verliefen vertikal'], diagonal: ['verlief diagonal', 'verliefen diagonal'], flaechig: ['erstreckte sich flächig', 'erstreckten sich flächig'] };
  const MATERIAL = { lack: 'Fremdlack', kunststoff: 'Kunststoffabrieb', gummi: 'Gummiabrieb', metall: 'Metallabrieb', glas: 'Glassplitter', holz: 'Holzfasern', mineral: 'mineralische Anhaftungen (Stein/Pflaster)' };

  /** „Am Kotflügel vorne links“ / „An der Motorhaube“ – Genus aus dem Grundwort. */
  const FEM_PART = /(haube|scheibe|schürze|tür|säule|felge|klappe|leuchte|wand|kupplung|stoßstange|blende|zierleiste|leiste)/i;
  function partAt(name) {
    if (!has(name)) return 'An ' + PH('Fahrzeugteil');
    return (FEM_PART.test(str(name)) ? 'An der ' : 'Am ') + str(name);
  }

  /** Verlauf über mehrere Teile: t.name ist das erste Teil, t.weg die weiteren in ihrer Reihenfolge (das letzte ist das Ende). */
  const partWeg = t => [str(t && t.name), ...arr(t && t.weg).map(str)].filter(Boolean);
  const NEUT_PART = /(kennzeichen|dach)/i;
  /** „Am Kotflügel vorne links“ – oder für einen Verlauf: „Vom Radlauf vorne links über den Kotflügel vorne bis zur Vordertür“.
   *  Liegen alle Teile auf derselben Seite, steht „links“/„rechts“ nur beim ersten. */
  function partWo(t) {
    const W = partWeg(t);
    if (W.length < 2) return partAt(t && t.name);
    const seite = ['links', 'rechts'].find(x => W.every(n => n.endsWith(' ' + x)));
    const N = W.map((n, i) => (seite && i > 0 ? n.slice(0, -(seite.length + 1)) : n));
    const fem = n => FEM_PART.test(n);
    const mitte = N.slice(1, -1).map(n => (fem(n) ? 'die ' : NEUT_PART.test(n) ? 'das ' : 'den ') + n), ende = N[N.length - 1];
    return `${fem(N[0]) ? 'Von der ' : 'Vom '}${N[0]}${mitte.length ? ' über ' + joinList(mitte) : ''} ${fem(ende) ? 'bis zur ' : 'bis zum '}${ende}`;
  }
  /** Kurzform für Überschriften und Stichworte: „Radlauf vorne links → Vordertür links“. */
  function partKurz(t) { const W = partWeg(t); return W.length < 2 ? str(t && t.name) : `${W[0]} → ${W[W.length - 1]}`; }

  /** Schadenssätze zu einem Fahrzeugteil (oder zu einem Verlauf über mehrere Teile). */
  function partText(t) {
    const arten = arr(t.arten).map(a => SCHADEN[a]).filter(Boolean);
    const nps = arten.map(a => a.np);
    if (has(t.artFrei)) nps.push(str(t.artFrei));
    const plural = arten.some(a => a.pl) || nps.length > 1;
    const np = nps.length ? joinList(nps, 'sowie') : PH('Art der Beschädigung');
    const lang = partWeg(t).length > 1; // Verlauf über mehrere Teile: „Vom … bis zur … erstreckten sich …“
    const verb = lang ? (plural ? 'erstreckten sich' : 'erstreckte sich') : plural ? 'befanden sich' : 'befand sich';
    let s = `${partWo(t)} ${verb} ${np}`;
    const von = num(t.von), bis = num(t.bis);
    if (von != null && bis != null && von !== bis) s += ` in einer Höhe von ${Math.min(von, bis)} bis ${Math.max(von, bis)} cm über der Fahrbahnoberfläche`;
    else if (von != null) s += ` in einer Höhe von ca. ${von} cm über der Fahrbahnoberfläche`;
    else if (bis != null) s += ` bis in eine Höhe von ca. ${bis} cm über der Fahrbahnoberfläche`;
    // Verlauf als eigener Satzteil – sonst stapeln sich die Präpositionalgruppen
    const VS = VERLAUF_S[t.verlauf];
    if (VS) s += `; ${plural ? (arten.length === 1 && arten[0].pl && !has(t.artFrei) ? 'die Spuren' : 'die Beschädigungen') : 'die Beschädigung'} ${VS[plural ? 1 : 0]}`;
    const out = [s + '.'];
    if (t.fremdlack === 'ja') out.push(`An der Anstoßstelle wurden Fremdlackanhaftungen${has(t.farbe) ? ' in der Farbe ' + cap(str(t.farbe)) : ''} festgestellt.`);
    else if (t.fremdlack === 'nein') out.push('Fremdlackanhaftungen waren dort nicht erkennbar.');
    const mat = arr(t.material).map(m => MATERIAL[m]).filter(Boolean);
    if (mat.length) out.push(`Zudem ${mat.length > 1 || /^(Kratz|Glass|Holz|mineral)/.test(mat[0]) ? 'hafteten' : 'haftete'} ${joinList(mat)} an.`);
    if (t.alt === 'ja') out.push('Die Beschädigung wies Korrosion bzw. Verschmutzung im Spurenbild auf, sodass es sich hierbei um einen Altschaden handeln dürfte.');
    else if (t.alt === 'moeglich') out.push('Ob es sich hierbei um einen frischen Schaden oder einen Altschaden handelt, konnte vor Ort nicht abschließend beurteilt werden.');
    else if (t.alt === 'nein') out.push('Die Beschädigung stellte sich als frisch dar (blanke Spuren ohne Korrosion oder Verschmutzung).');
    if (has(t.notiz)) out.push(sent(t.notiz));
    return out.join(' ');
  }

  /* ---------- Satzbausteine ----------
   * slot(): Text, der einen vorgegebenen Satzanfang fortsetzt – ohne Schlusspunkt; das erste Wort wird
   *         kleingeschrieben, wenn es kein Substantiv/Name ist („In der zweiten Reihe“ → „in der zweiten Reihe“).
   * sent(): eigenständige Sätze (z. B. Angaben in indirekter Rede) – großer Anfang, Schlusspunkt.
   */
  const SMALL = new Set(('in im ins am an ans auf aus bei beim vor vom von neben hinter zwischen gegenüber unter über mit ohne nach zu zum zur durch für gegen um ' +
    'entlang innerhalb außerhalb unmittelbar direkt ca etwa rund nur lediglich unverändert kurz noch bereits ' +
    'der die das den dem des ein eine einen einem einer eines kein keine keinen keinem zwei drei vier fünf sechs mehrere einige zahlreiche ' +
    'er sie es stand standen lag lagen war waren hatte hatten wurde wurden befand befanden hielt hielten wartete warteten saß saßen ' +
    'ältere älterer älteres älteren frische frischer leichte leichter deutliche deutlicher starke starker starken geringe ' +
    'schwarze schwarzer schwarzes weiße weißer weißes rote roter rotes blaue blauer blaues graue grauer graues silberne silberner silbernes ' +
    'grüne grüner gelbe gelber braune brauner beiger orange ihrer ihrem ihren seiner seinem seinen lediglich teilweise ' +
    'persönlich telefonisch schriftlich mündlich später zuvor zunächst dort hier wenige mehrere frisch frische').split(' '));
  function slot(v) {
    let s = str(v).replace(/\s+/g, ' ').replace(/[\s.;,:]+$/, '');
    const first = (s.match(/^[^\s.,;:()„"]+/) || [''])[0];
    if (/^[A-ZÄÖÜ]/.test(first) && SMALL.has(first.toLowerCase())) s = s.charAt(0).toLowerCase() + s.slice(1);
    return s;
  }
  const sent = v => endDot(cap(str(v).replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n')));

  /* ======================= Baustein „Verhältnisse vor Ort“ ======================= */
  /*
   * Umstände, die bei jeder Unfallaufnahme anzugeben sind – unabhängig davon, wie die Örtlichkeit gestaltet ist
   * (Ampel, Beschilderung, Kreuzung gehören nicht hierher). Ausgabe: EIN zusammenhängender Text.
   * Gliederung nach der Ausfüllhilfe zu Anlage 6 (2.1.4 Fahrbahn, 2.1.5 Witterung/Sicht, 2.1.6 Verkehrslage);
   * Abstufungen nach den Begriffen des Deutschen Wetterdienstes (Bewölkung in Achteln, Beaufort-Bezeichnungen,
   * leicht/mäßig/stark, Regen/Schauer). Alle Felder liegen unter „ort.*“ – dieselben in VU-Flucht und Einzelabschnitt.
   */
  const RICHTUNG = [['n', 'Nord', 'nördlicher'], ['no', 'Nordost', 'nordöstlicher'], ['o', 'Ost', 'östlicher'], ['so', 'Südost', 'südöstlicher'], ['s', 'Süd', 'südlicher'], ['sw', 'Südwest', 'südwestlicher'], ['w', 'West', 'westlicher'], ['nw', 'Nordwest', 'nordwestlicher']];
  /** [Schlüssel, Beschriftung im Chip, …Textdaten] */
  const VERH = {
    licht: [['tag', 'Tageslicht', 'Tageslicht'], ['morgen', 'Morgendämmerung', 'Morgendämmerung'], ['abend', 'Abenddämmerung', 'Abenddämmerung'], ['dunkel', 'Dunkelheit', 'Dunkelheit']],
    beleuchtung: [['betrieb', 'eingeschaltet', 'war eingeschaltet'], ['teilweise', 'teilweise ausgefallen', 'war teilweise ausgefallen'], ['aus', 'aus / ausgefallen', 'war ausgeschaltet bzw. ausgefallen'], ['keine', 'nicht vorhanden', '']],
    // [Schlüssel, Chip, „bei …“ (Dativ), Satz ohne Licht, bei Dunkelheit „bei …“]
    himmel: [['sonnig', 'sonnig / wolkenlos', 'Sonnenschein und wolkenlosem Himmel', 'Es war sonnig bei wolkenlosem Himmel', 'klarem Himmel'], ['heiter', 'heiter', 'heiterem Himmel', 'Der Himmel war heiter', 'überwiegend klarem Himmel'], ['wolkig', 'wolkig', 'wolkigem Himmel', 'Der Himmel war wolkig', 'wolkigem Himmel'], ['stark', 'stark bewölkt', 'stark bewölktem Himmel', 'Der Himmel war stark bewölkt', 'stark bewölktem Himmel'], ['bedeckt', 'bedeckt', 'bedecktem Himmel', 'Der Himmel war bedeckt', 'bedecktem Himmel'], ['wechselnd', 'wechselnd bewölkt', 'wechselnder Bewölkung', 'Es war wechselnd bewölkt', 'wechselnder Bewölkung']],
    // [Schlüssel, Chip, Nomen (mask.), Verb Präsens-Satz, Partizip „hatte es … “, Plural?]
    ns: [['kein', 'kein Niederschlag'], ['niesel', 'Nieselregen', 'Nieselregen', 'fiel', 'genieselt'], ['regen', 'Regen', 'Regen', 'fiel', 'geregnet'], ['schauer', 'Regenschauer', 'Regenschauer', 'gingen', 'geregnet', 1], ['schneeregen', 'Schneeregen', 'Schneeregen', 'fiel', 'geschneit und geregnet'], ['schnee', 'Schneefall', 'Schneefall', 'herrschte', 'geschneit'], ['schneeschauer', 'Schneeschauer', 'Schneeschauer', 'gingen', 'geschneit', 1], ['graupel', 'Graupel', 'Graupel', 'fiel', 'gegraupelt'], ['hagel', 'Hagel', 'Hagel', 'fiel', 'gehagelt'], ['eisregen', 'gefrierender Regen', 'gefrierender Regen', 'fiel', 'gefrierend geregnet']],
    nsStaerke: [['leicht', 'leicht', 'leichter', 'leichte', 'leicht'], ['maessig', 'mäßig', 'mäßiger', 'mäßige', 'mäßig'], ['stark', 'stark', 'starker', 'kräftige', 'stark']],
    nsZeit: [['aktuell', 'fällt noch'], ['anhaltend', 'länger anhaltend'], ['zuvor', 'kurz zuvor aufgehört']],
    nebel: [['kein', 'kein Nebel / Dunst', ''], ['dunst', 'Dunst', 'leichter Dunst'], ['nebel', 'Nebel', 'Nebel'], ['dicht', 'dichter Nebel', 'dichter Nebel'], ['stellen', 'Nebelbänke', 'stellenweise Nebel']],
    // Beaufort-Bezeichnungen (DWD): schwach 1–3, mäßig 4, frisch 5, stark 6–7, Sturm 8–9, schwerer Sturm 10, orkanartig 11–12
    wind: [['still', 'windstill', ''], ['schwach', 'schwach', 'schwacher'], ['maessig', 'mäßig', 'mäßiger'], ['frisch', 'frisch', 'frischer'], ['stark', 'stark', 'starker'], ['sturm', 'Sturm', 'Sturm'], ['schwer', 'schwerer Sturm', 'schwerer Sturm'], ['orkan', 'orkanartig', 'orkanartiger Sturm']],
    richtung: RICHTUNG.map(([k, l]) => [k, l]),
    belag: [['asphalt', 'Asphalt', 'asphaltierte', 'asphaltiert'], ['beton', 'Beton', 'betonierte', 'betoniert'], ['pflaster', 'Pflaster', 'gepflasterte', 'gepflastert'], ['verbund', 'Verbundpflaster', 'mit Verbundpflaster befestigte', 'mit Verbundpflaster befestigt'], ['kopfstein', 'Kopfsteinpflaster', 'mit Kopfsteinpflaster befestigte', 'mit Kopfsteinpflaster befestigt'], ['schotter', 'Schotter', 'geschotterte', 'geschottert'], ['unbefestigt', 'unbefestigt', 'unbefestigte', 'unbefestigt']],
    naesse: [['trocken', 'trocken', 'trocken'], ['abtrocknend', 'abtrocknend', 'abtrocknend'], ['feucht', 'feucht', 'feucht'], ['nass', 'nass', 'nass'], ['pfuetzen', 'nass mit Pfützen', 'nass'], ['ueberflutet', 'überflutet', 'überflutet']],
    // [Schlüssel, Chip, Text, Gruppe] – Gruppe „glatt“: „durch … glatt“, „bedeckt“: „mit … bedeckt“
    winter: [['reif', 'Reifglätte', 'Reif', 'glatt'], ['ueberfrierend', 'überfrierende Nässe', 'überfrierende Nässe', 'glatt'], ['glatteis', 'Glatteis', 'mit Glatteis überzogen', ''], ['schneeglatt', 'Schneeglätte', 'schneeglatt', ''], ['festgefahren', 'festgefahrene Schneedecke', 'einer festgefahrenen Schneedecke', 'bedeckt'], ['matsch', 'Schneematsch', 'Schneematsch', 'bedeckt'], ['neuschnee', 'Neuschnee', 'Neuschnee', 'bedeckt']],
    winterdienst: [['beides', 'geräumt und gestreut', 'Sie war geräumt und gestreut.'], ['gestreut', 'nur gestreut', 'Sie war gestreut, aber nicht geräumt.'], ['geraeumt', 'nur geräumt', 'Sie war geräumt, aber nicht gestreut.'], ['nichts', 'weder noch', 'Sie war weder geräumt noch gestreut.']],
    schmutz: [['laub', 'Laub', 'Laub'], ['oel', 'Öl', 'Öl'], ['kraftstoff', 'Kraftstoff', 'Kraftstoff'], ['erde', 'Erde / Lehm', 'Erde bzw. Lehm'], ['dung', 'Dung', 'Dung'], ['splitt', 'Splitt / Sand', 'Splitt bzw. Sand']],
    decke: [['intakt', 'unbeschädigt', ''], ['schlagloch', 'Schlaglöcher', 'Schlaglöcher'], ['spurrillen', 'Spurrillen', 'Spurrillen'], ['risse', 'Risse / Aufbrüche', 'Risse bzw. Aufbrüche'], ['flick', 'Flickstellen', 'Flickstellen'], ['absackung', 'Absackungen', 'Absackungen'], ['wellen', 'Bodenwellen', 'Bodenwellen']],
    markierung: [['gut', 'gut erkennbar', 'waren gut erkennbar'], ['verblasst', 'verblasst', 'waren verblasst'], ['verdeckt', 'verdeckt / schlecht erkennbar', 'waren schlecht erkennbar'], ['keine', 'nicht vorhanden', '']],
    sicht: [['gut', 'gut'], ['eingeschraenkt', 'eingeschränkt'], ['stark', 'stark eingeschränkt']],
    sichtGrund: [['niederschlag', 'Niederschlag', 'den Niederschlag'], ['nebel', 'Nebel / Dunst', 'Nebel bzw. Dunst'], ['dunkelheit', 'Dunkelheit', 'die Dunkelheit'], ['sonne', 'tiefstehende Sonne', 'die blendende, tiefstehende Sonne'], ['gegenverkehr', 'Blendung Gegenverkehr', 'blendende Scheinwerfer des Gegenverkehrs'], ['gischt', 'Spritzwasser / Gischt', 'Spritzwasser bzw. Gischt'], ['bewuchs', 'Bewuchs / Hecken', 'Bewuchs bzw. Hecken'], ['bebauung', 'Bebauung', 'Bebauung'], ['parker', 'geparkte Fahrzeuge', 'am Fahrbahnrand geparkte Fahrzeuge'], ['verlauf', 'Kurve / Kuppe', 'den Straßenverlauf (Kurve bzw. Kuppe)'], ['rauch', 'Rauch / Staub', 'Rauch bzw. Staub'], ['sonst', 'Sonstiges', '']],
    verkehr: [['sehrgering', 'sehr gering', 'sehr geringes Verkehrsaufkommen'], ['gering', 'gering', 'geringes Verkehrsaufkommen'], ['maessig', 'mäßig', 'mäßiges Verkehrsaufkommen'], ['rege', 'rege', 'reger Verkehr'], ['dicht', 'dicht', 'dichter Verkehr'], ['zaeh', 'zähfließend', 'zähfließender Verkehr'], ['stockend', 'stockend', 'stockender Verkehr'], ['stau', 'Stau', 'Stau']],
    verkehrAnlass: [['beruf', 'Berufsverkehr', 'Berufsverkehr'], ['feierabend', 'Feierabendverkehr', 'Feierabendverkehr'], ['schule', 'Schülerverkehr', 'Schülerverkehr'], ['einkauf', 'Einkaufsverkehr', 'Einkaufsverkehr'], ['reise', 'Reise-/Ferienverkehr', 'Reise- bzw. Ferienverkehr'], ['veranstaltung', 'Veranstaltung', 'Veranstaltungsverkehr'], ['baustelle', 'Baustellenverkehr', 'Baustellenverkehr'], ['landwirtschaft', 'Landwirtschaft', 'landwirtschaftlicher Verkehr']],
    fussRad: [['kaum', 'kaum', 'Fußgänger und Radfahrer waren kaum unterwegs.'], ['vereinzelt', 'vereinzelt', 'Fußgänger und Radfahrer waren vereinzelt unterwegs.'], ['rege', 'rege', 'Es herrschte reger Fußgänger- und Radverkehr.']],
    parken: [['wenig', 'wenig belegt', 'waren nur wenig belegt'], ['haelfte', 'etwa zur Hälfte', 'waren etwa zur Hälfte belegt'], ['fast', 'nahezu voll', 'waren nahezu vollständig belegt'], ['voll', 'voll belegt', 'waren vollständig belegt']]
  };
  const verhOpt = name => VERH[name].map(([k, l]) => [k, l]);
  const V = (name, k, i = 2) => { const o = VERH[name].find(x => x[0] === k); return o ? o[i] : ''; };
  const deGrad = n => String(n).replace('.', ',').replace(/^-/, '−');

  /** Frühere Fassungen (Einzelauswahl „fahrbahn“/„wetter“, Formularlisten „zustand“/„witterung“) auf die aktuelle Struktur abbilden. */
  function verhNorm(raw) {
    const o = Object.assign({}, raw || {});
    const add = (k, v) => { o[k] = [...new Set([...arr(o[k]), v])]; };
    if (o.licht === 'daemmerung') o.licht = 'abend';
    if (o.sicht === 'schlecht') o.sicht = 'stark';
    if (o.verkehr === 'stark') o.verkehr = 'dicht';
    // Einzelauswahl der ersten Fassung
    if (has(o.fahrbahn)) {
      ({ trocken: () => { o.naesse = o.naesse || 'trocken'; }, feucht: () => { o.naesse = o.naesse || 'feucht'; }, nass: () => { o.naesse = o.naesse || 'nass'; }, laub: () => add('schmutz', 'laub'), schnee: () => add('winter', 'schneeglatt'), eis: () => add('winter', 'glatteis') }[o.fahrbahn] || (() => {}))();
      delete o.fahrbahn;
    }
    if (has(o.wetter)) {
      const W = { trocken: ['nsArt', 'kein'], regen: ['nsArt', 'regen'], nieselregen: ['nsArt', 'niesel'], schnee: ['nsArt', 'schnee'], nebel: ['nebel', 'nebel'] }[o.wetter];
      if (W && !has(o[W[0]])) o[W[0]] = W[1];
      if (o.wetter === 'sonne') add('sichtGrund', 'sonne');
      delete o.wetter;
    }
    if (typeof o.sichtbehinderung === 'string' && has(o.sichtbehinderung)) { add('sichtGrund', 'sonst'); o.sichtText = o.sichtText || o.sichtbehinderung; }
    delete o.sichtbehinderung;
    // Formularlisten der zweiten Fassung
    if (Array.isArray(o.zustand)) {
      o.zustand.forEach(z => {
        if (z === 'trocken' || z === 'nass') o.naesse = o.naesse || z;
        if (z === 'winterglatt') { const m = { schnee: 'schneeglatt', eis: 'glatteis', glatteis: 'glatteis', reif: 'reif' }; const w = arr(o.winterDurch).map(x => m[x]).filter(Boolean); (w.length ? w : ['schneeglatt']).forEach(x => add('winter', x)); }
        if (z === 'schluepfrig') { const m = { oel: 'oel', kraftstoff: 'kraftstoff', dung: 'dung', laub: 'laub', schmutz: 'erde' }; arr(o.schluepfrigDurch).map(x => m[x]).filter(Boolean).forEach(x => add('schmutz', x)); o.schmutzGlatt = 'ja'; }
      });
      delete o.zustand; delete o.winterDurch; delete o.schluepfrigDurch;
    }
    if (Array.isArray(o.witterung)) {
      const w = o.witterung;
      if (w.includes('keine') && !has(o.nsArt)) o.nsArt = 'kein';
      ['regen', 'schnee', 'hagel'].forEach(k => { if (w.includes(k) && !has(o.nsArt)) o.nsArt = k; });
      if (w.includes('nebel') && !has(o.nebel)) o.nebel = 'nebel';
      if (w.includes('sicht50') && o.sichtweite == null) o.sichtweite = 50; else if (w.includes('sicht100') && o.sichtweite == null) o.sichtweite = 100;
      if (w.includes('sturm') && !has(o.wind)) o.wind = 'sturm';
      if (w.includes('sonne')) add('sichtGrund', 'sonne');
      delete o.witterung;
    }
    if (Array.isArray(o.sichtHindernis)) { const m = { fahrzeuge: 'parker', bewuchs: 'bewuchs', bebauung: 'bebauung', sonst: 'sonst' }; o.sichtHindernis.map(x => m[x]).filter(Boolean).forEach(x => add('sichtGrund', x)); delete o.sichtHindernis; }
    if (has(o.sonneRichtung) && !RICHTUNG.some(r => r[0] === o.sonneRichtung)) { o.sonneText = o.sonneRichtung; delete o.sonneRichtung; }
    return o;
  }

  /**
   * Ein zusammenhängender Absatz in der Reihenfolge Licht und Himmel → Niederschlag und Temperatur → Nebel → Wind
   * → Fahrbahn → Sicht → Verkehr. Die Zeitangabe („Zum Zeitpunkt der Unfallaufnahme“) steht nur im ersten Satz.
   * art = ort.art (Straße / Parkplatz / Parkhaus / sonstige Fläche). Pflichtangaben ohne Auswahl → [Platzhalter] im Satz.
   */
  function verhText(raw, art) {
    const o = verhNorm(raw);
    const strasse = !art || art === 'strasse';
    const fl = strasse ? 'Fahrbahn' : 'Verkehrsfläche';
    let bez = o.verhBezug === 'beide' ? 'Zur Unfallzeit und bei der Unfallaufnahme' : 'Zum Zeitpunkt der Unfallaufnahme';
    const vorn = () => { const b = bez; bez = ''; return b; };
    const S = [];
    const richtung = k => { const r = RICHTUNG.find(x => x[0] === k); return r ? `aus ${r[2]} Richtung` : ''; };
    const nacht = ['dunkel', 'morgen', 'abend'].includes(o.licht);

    // Licht und Himmel
    const licht = V('licht', o.licht);
    const himmel = has(o.himmel) ? V('himmel', o.himmel, nacht ? 4 : 2) : '';
    let s1 = `${vorn()} herrschte ${licht || PH('Tageslicht / Dämmerung / Dunkelheit')}${himmel ? ' bei ' + himmel : ''}`;
    if (nacht && has(o.beleuchtung)) {
      const noun = { parkplatz: 'Parkplatzbeleuchtung', parkhaus: 'Beleuchtung des Parkhauses', sonst: 'Beleuchtung der Fläche' }[art] || 'Straßenbeleuchtung';
      s1 += o.beleuchtung === 'keine' ? `; eine ${noun} ist nicht vorhanden` : `; die ${noun} ${V('beleuchtung', o.beleuchtung)}`;
    }
    S.push(s1 + '.');

    // Niederschlag und Temperatur
    const t = num(o.temp);
    const bei = t != null ? ` bei einer Lufttemperatur von ca. ${deGrad(t)} °C` : '';
    const ns = VERH.ns.find(x => x[0] === o.nsArt);
    const st = VERH.nsStaerke.find(x => x[0] === o.nsStaerke);
    if (o.nsArt === 'kein') S.push(`Es fiel kein Niederschlag${bei}.`);
    else if (ns) {
      const [, , nomen, verb, part, plural] = ns;
      if (o.nsZeit === 'zuvor') {
        S.push(`Kurz zuvor hatte es ${st ? st[4] + ' ' : ''}${part}; bei der Aufnahme fiel kein Niederschlag mehr.`);
        if (t != null) S.push(`Die Lufttemperatur betrug ca. ${deGrad(t)} °C.`);
      } else {
        const lang = o.nsZeit === 'anhaltend' ? (plural ? 'seit längerer Zeit wiederholt ' : 'seit längerer Zeit ') : '';
        if (plural) { S.push(`Es gingen ${lang}${st ? st[3] + ' ' : ''}${nomen} nieder.`); if (t != null) S.push(`Die Lufttemperatur betrug ca. ${deGrad(t)} °C.`); }
        else S.push(`Es ${verb} ${lang}${st ? st[2] + ' ' : ''}${nomen}${bei}.`);
      }
    } else S.push(`Niederschlag: ${PH('kein / Regen / Schnee …')}${t != null ? '; Lufttemperatur ca. ' + deGrad(t) + ' °C' : ''}.`);

    // Nebel und Sichtweite
    const nebel = V('nebel', o.nebel), sw = num(o.sichtweite);
    if (nebel) S.push(`Es herrschte ${nebel}${sw != null ? `; die Sichtweite betrug ca. ${sw} m` : ''}.`);
    else if (sw != null) S.push(`Die Sichtweite betrug ca. ${sw} m.`);

    // Wind
    if (o.wind === 'still') S.push('Es war windstill.');
    else if (has(o.wind)) {
      const w = V('wind', o.wind), rr = richtung(o.windRichtung), boeig = o.boeig === 'ja';
      if (['sturm', 'schwer', 'orkan'].includes(o.wind)) S.push(`Es herrschte ${w}${boeig ? ' mit schweren Böen' : ''}${rr ? ' ' + rr : ''}.`);
      else S.push(`Es wehte ein ${w}${boeig ? ', böiger' : ''} Wind${rr ? ' ' + rr : ''}.`);
    }

    // Fahrbahn
    const belagAdj = V('belag', o.belag);
    const zust = [];
    if (has(o.naesse)) zust.push(V('naesse', o.naesse));
    const hoehe = num(o.schneehoehe), wi = arr(o.winter);
    const grp = gr => wi.filter(k => V('winter', k, 3) === gr);
    const glatt = grp('glatt').map(k => V('winter', k));
    if (glatt.length) zust.push(`durch ${joinList(glatt, 'bzw.')} glatt`);
    wi.filter(k => !V('winter', k, 3)).forEach(k => zust.push(V('winter', k)));
    const hK = wi.includes('neuschnee') ? 'neuschnee' : 'festgefahren';  // Schneehöhe gehört zum Neuschnee, sonst zur Schneedecke
    const bed = grp('bedeckt').map(k => (hoehe != null && k === hK ? (k === 'neuschnee' ? `ca. ${hoehe} cm Neuschnee` : `einer ca. ${hoehe} cm hohen, festgefahrenen Schneedecke`) : V('winter', k)));
    if (bed.length) zust.push(`mit ${joinList(bed, 'sowie')} bedeckt`);
    const subj = `die ${belagAdj ? belagAdj + ' ' : ''}${fl}`;
    const b = vorn();
    if (zust.length) S.push(`${b ? b + ' war ' + subj : cap(subj) + ' war'} ${joinList(zust)}${o.naesse === 'pfuetzen' ? '; stellenweise stand Wasser in Pfützen' : ''}.`);
    else S.push(`${b ? b + ' war ' + subj : cap(subj) + ' war'} ${PH('trocken / feucht / nass …')}.`);
    if (arr(o.winter).length && has(o.winterdienst)) S.push(V('winterdienst', o.winterdienst));
    const sm = arr(o.schmutz).map(k => V('schmutz', k)).filter(Boolean);
    if (sm.length) S.push(`Im Bereich der Unfallstelle war sie durch ${joinList(sm)} verschmutzt${o.schmutzGlatt === 'ja' ? ' und dadurch schlüpfrig' : ''}.`);
    const decke = arr(o.decke);
    const dm = decke.filter(k => k !== 'intakt').map(k => V('decke', k)).filter(Boolean);
    const deckeN = strasse ? 'Die Fahrbahndecke' : 'Der Belag';
    if (dm.length) S.push(`${deckeN} wies ${joinList(dm)} auf.`);
    else if (decke.includes('intakt')) S.push(`${deckeN} war unbeschädigt.`);
    const markN = strasse ? 'Fahrbahnmarkierungen' : 'Markierungen';
    if (o.markierung === 'keine') S.push(`${markN} sind nicht vorhanden.`);
    else if (has(o.markierung)) S.push(`Die ${markN} ${V('markierung', o.markierung)}.`);

    // Sicht
    if (o.sicht === 'gut') S.push('Die Sichtverhältnisse waren gut.');
    else if (o.sicht === 'eingeschraenkt' || o.sicht === 'stark') {
      const g = arr(o.sichtGrund).map(k => {
        if (k === 'sonst') return slot(o.sichtText);
        if (k === 'sonne') { const r = richtung(o.sonneRichtung); return r ? `die ${r} blendende, tiefstehende Sonne` : has(o.sonneText) ? `die ${slot(o.sonneText)} blendende Sonne` : V('sichtGrund', k); }
        return V('sichtGrund', k);
      }).filter(Boolean);
      S.push(`Die Sicht war ${o.sicht === 'stark' ? 'stark ' : ''}eingeschränkt${g.length ? ' durch ' + joinList(g) : ''}.`);
    }

    // Verkehr
    if (has(o.verkehr)) {
      const an = arr(o.verkehrAnlass).map(k => V('verkehrAnlass', k)).filter(Boolean);
      S.push(`Es herrschte ${V('verkehr', o.verkehr)}${an.length ? ' (' + joinList(an) + ')' : ''}.`);
    }
    if (has(o.fussRad)) S.push(V('fussRad', o.fussRad));
    if (has(o.parken)) S.push(`Die ${strasse ? 'Parkplätze am Fahrbahnrand' : 'Stellplätze'} ${V('parken', o.parken)}.`);
    // Kein „Es herrschte … Es herrschte …“ hintereinander
    return S.map((x, i) => (i && x.startsWith('Es herrschte') && S[i - 1].startsWith('Es herrschte') ? x.replace(/^Es herrschte/, 'Zudem herrschte') : x)).join(' ');
  }

  /**
   * Fragen des Bausteins, aufgeteilt in drei Teile (für Schritte): 'wetter', 'fahrbahn', 'sicht'.
   * Alle Felder unter „ort.*“; ort.art (Straße/Parkplatz …) steuert „Fahrbahn“ bzw. „Verkehrsfläche“.
   */
  function verhFelder(teil) {
    const ga = (d, k) => arr(get(d, 'ort.' + k));
    const g = (d, k) => get(d, 'ort.' + k);
    const istStr = d => !has(g(d, 'art')) || g(d, 'art') === 'strasse';
    const nacht = d => ['dunkel', 'morgen', 'abend', 'daemmerung'].includes(g(d, 'licht'));
    const nsAn = d => has(g(d, 'nsArt')) && g(d, 'nsArt') !== 'kein';
    if (teil === 'wetter') return [
      { t: 'head', text: 'Licht & Himmel' },
      { k: 'ort.licht', t: 'choice', l: 'Licht', req: true, o: verhOpt('licht') },
      { k: 'ort.beleuchtung', t: 'choice', l: d => ({ parkplatz: 'Parkplatzbeleuchtung', parkhaus: 'Beleuchtung im Parkhaus', sonst: 'Beleuchtung der Fläche' }[g(d, 'art')] || 'Straßenbeleuchtung'), o: verhOpt('beleuchtung'), when: nacht },
      { k: 'ort.himmel', t: 'choice', l: 'Bewölkung', o: d => (nacht(d) ? verhOpt('himmel').map(([k, l]) => [k, k === 'sonnig' ? 'klar' : l]) : verhOpt('himmel')) },
      { t: 'head', text: 'Niederschlag & Temperatur' },
      { k: 'ort.nsArt', t: 'choice', l: 'Niederschlag', req: true, o: verhOpt('ns') },
      { k: 'ort.nsStaerke', t: 'choice', l: 'Stärke', w: 'half', o: verhOpt('nsStaerke'), when: nsAn },
      { k: 'ort.nsZeit', t: 'choice', l: 'Verlauf', w: 'half', o: verhOpt('nsZeit'), when: nsAn },
      { k: 'ort.temp', t: 'number', l: 'Lufttemperatur ca.', unit: '°C', q: [-5, 0, 5, 10, 15, 20, 25], w: 'half', min: -30, max: 45, step: 1 },
      { t: 'head', text: 'Nebel & Wind' },
      { k: 'ort.nebel', t: 'choice', l: 'Nebel / Dunst', o: verhOpt('nebel') },
      { k: 'ort.sichtweite', t: 'number', l: 'Sichtweite ca.', unit: 'm', q: [30, 50, 100, 150, 200], w: 'half', min: 5, max: 2000, step: 10, when: d => (has(g(d, 'nebel')) && g(d, 'nebel') !== 'kein') || g(d, 'nsStaerke') === 'stark' },
      { k: 'ort.wind', t: 'choice', l: 'Wind', o: verhOpt('wind') },
      { k: 'ort.boeig', t: 'yn', l: 'Böig?', w: 'half', when: d => has(g(d, 'wind')) && g(d, 'wind') !== 'still' },
      { k: 'ort.windRichtung', t: 'choice', l: 'Wind aus', o: verhOpt('richtung'), when: d => has(g(d, 'wind')) && g(d, 'wind') !== 'still' }
    ];
    if (teil === 'fahrbahn') return [
      { k: 'ort.belag', t: 'choice', l: d => (istStr(d) ? 'Belag der Fahrbahn' : 'Belag der Fläche'), o: verhOpt('belag') },
      { k: 'ort.naesse', t: 'choice', l: d => (istStr(d) ? 'Die Fahrbahn war …' : 'Die Fläche war …'), req: true, o: verhOpt('naesse') },
      { k: 'ort.winter', t: 'multi', l: 'Winterglätte', o: verhOpt('winter') },
      { k: 'ort.schneehoehe', t: 'number', l: 'Schneehöhe ca.', unit: 'cm', q: [1, 3, 5, 10, 20], w: 'half', min: 0, max: 200, step: 1, when: d => ga(d, 'winter').some(k => ['neuschnee', 'festgefahren'].includes(k)) },
      { k: 'ort.winterdienst', t: 'choice', l: 'Winterdienst', o: verhOpt('winterdienst'), when: d => ga(d, 'winter').length > 0 },
      { k: 'ort.schmutz', t: 'multi', l: 'Verschmutzung', o: verhOpt('schmutz') },
      { k: 'ort.schmutzGlatt', t: 'yn', l: 'Dadurch schlüpfrig?', w: 'half', when: d => ga(d, 'schmutz').length > 0 },
      { k: 'ort.decke', t: 'multi', l: d => (istStr(d) ? 'Fahrbahndecke' : 'Zustand des Belags'), excl: [['intakt', '*']], o: verhOpt('decke') },
      { k: 'ort.markierung', t: 'choice', l: d => (istStr(d) ? 'Fahrbahnmarkierungen' : 'Markierungen'), o: verhOpt('markierung') }
    ];
    if (teil === 'sicht') return [
      { t: 'head', text: 'Sicht' },
      { k: 'ort.sicht', t: 'choice', l: 'Sichtverhältnisse', o: verhOpt('sicht') },
      { k: 'ort.sichtGrund', t: 'multi', l: 'Eingeschränkt durch', o: verhOpt('sichtGrund'), when: d => ['eingeschraenkt', 'stark'].includes(g(d, 'sicht')) },
      { k: 'ort.sonneRichtung', t: 'choice', l: 'Sonne aus', o: verhOpt('richtung'), when: d => ga(d, 'sichtGrund').includes('sonne') },
      { k: 'ort.sichtText', t: 'text', l: 'Wodurch sonst?', pre: 'Die Sicht war eingeschränkt durch', ph: 'einen am Fahrbahnrand abgestellten Lkw', when: d => ga(d, 'sichtGrund').includes('sonst') },
      { t: 'head', text: 'Verkehr' },
      { k: 'ort.verkehr', t: 'choice', l: 'Verkehrsaufkommen', o: verhOpt('verkehr') },
      { k: 'ort.verkehrAnlass', t: 'multi', l: 'Anlass', o: verhOpt('verkehrAnlass'), when: d => has(g(d, 'verkehr')) },
      { k: 'ort.fussRad', t: 'choice', l: 'Fußgänger und Radfahrer', o: verhOpt('fussRad') },
      { k: 'ort.parken', t: 'choice', l: d => (istStr(d) ? 'Parkplätze am Fahrbahnrand' : 'Stellplätze'), o: verhOpt('parken') }
    ];
    return [];
  }
  /** Schnellwahl (ein Tipp setzt mehrere Angaben) – Licht passend zur Uhrzeit. */
  function verhSchnellwahl(l) {
    const L = { tag: 'Tag', morgen: 'Dämmerung', abend: 'Dämmerung', dunkel: 'Dunkel' }[l];
    const nacht = l !== 'tag';
    const x = o => Object.assign({ 'ort.licht': l }, o);
    return [
      [`${L} · trocken`, x({ 'ort.nsArt': 'kein', 'ort.naesse': 'trocken', 'ort.sicht': 'gut' }), 'kein Niederschlag · gute Sicht'],
      [`${L} · Nieselregen`, x({ 'ort.nsArt': 'niesel', 'ort.nsStaerke': 'leicht', 'ort.nsZeit': 'aktuell', 'ort.naesse': 'feucht', 'ort.sicht': 'gut' }), 'leicht · Fahrbahn feucht'],
      [`${L} · Regen`, x({ 'ort.nsArt': 'regen', 'ort.nsStaerke': 'maessig', 'ort.nsZeit': 'aktuell', 'ort.naesse': 'nass', 'ort.sicht': 'eingeschraenkt', 'ort.sichtGrund': nacht ? ['niederschlag', 'dunkelheit'] : ['niederschlag'] }), 'mäßig · Fahrbahn nass'],
      [`${L} · Nebel`, x({ 'ort.nsArt': 'kein', 'ort.nebel': 'nebel', 'ort.naesse': 'feucht', 'ort.sicht': 'eingeschraenkt', 'ort.sichtGrund': ['nebel'] }), 'Fahrbahn feucht'],
      [`${L} · Schneefall`, x({ 'ort.nsArt': 'schnee', 'ort.nsStaerke': 'maessig', 'ort.nsZeit': 'aktuell', 'ort.naesse': 'nass', 'ort.winter': ['matsch'], 'ort.sicht': 'eingeschraenkt', 'ort.sichtGrund': ['niederschlag'] }), 'Schneematsch'],
      [`${L} · Glätte`, x({ 'ort.nsArt': 'kein', 'ort.naesse': 'feucht', 'ort.winter': ['ueberfrierend'] }), 'überfrierende Nässe'],
      ...(l === 'tag' ? [['Tag · tiefe Sonne', x({ 'ort.nsArt': 'kein', 'ort.himmel': 'sonnig', 'ort.naesse': 'trocken', 'ort.sicht': 'eingeschraenkt', 'ort.sichtGrund': ['sonne'] }), 'Blendung']] : [])
    ];
  }
  /**
   * Licht zur angegebenen Zeit – Sonnenauf- und -untergang für Westfalen (52° N, 7,5° O) mit Zeitgleichung
   * und Refraktion, ±40 Min bürgerliche Dämmerung. Nur ein Vorschlag; ohne Datum/Uhrzeit: jetzt.
   */
  function lichtVorschlag(iso, hhmm) {
    const n = new Date();
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '') || [0, n.getFullYear(), n.getMonth() + 1, n.getDate()];
    const t = /^(\d{1,2}):(\d{2})/.exec(hhmm || '') || [0, n.getHours(), n.getMinutes()];
    const day = new Date(+m[1], +m[2] - 1, +m[3], 12), N = Math.round((day - new Date(+m[1], 0, 1, 12)) / 864e5) + 1;
    const rad = Math.PI / 180, lat = 52 * rad, dec = -23.44 * rad * Math.cos(2 * Math.PI / 365 * (N + 10));
    const cw = (Math.sin(-0.833 * rad) - Math.sin(lat) * Math.sin(dec)) / (Math.cos(lat) * Math.cos(dec));
    const half = Math.acos(Math.max(-1, Math.min(1, cw))) / rad * 4;
    const B = 2 * Math.PI * (N - 81) / 364, eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
    const noon = 720 - 7.5 * 4 - eot - day.getTimezoneOffset();
    const now = +t[1] * 60 + +t[2];
    if (now >= noon - half && now <= noon + half) return 'tag';
    if (now >= noon - half - 40 && now < noon - half) return 'morgen';
    if (now > noon + half && now <= noon + half + 40) return 'abend';
    return 'dunkel';
  }


  /* ======================= Wahrnehmbarkeit des Unfalls ======================= */
  /*
   * Woran musste die Person am Steuer den Unfall bemerken? Je Hinweis:
   *   k  Schlüssel · c Chip zum Antippen (ohne: kommt aus den Fragen der ausführlichen Maske) · g Gruppe:
   *      hoer (zu hören) · sicht (zu sehen oder zu spüren) · reakt (Reaktion am Steuer) · danach · gegen (spricht eher dagegen)
   *   s  'satz' = eigener Nebensatz („der Anstoß einen lauten Knall verursachte“) · 'tat' = Prädikat der Person am Steuer –
   *      mehrere verbinden sich zu einem Satz mit ihr als Subjekt („der Fahrzeugführer anhielt, ausstieg und sich den Schaden ansah“)
   *   n  Nebensatz im Präteritum – Listen werden aufgereiht
   *   kj dasselbe als Hauptsatz in indirekter Rede, nur bei Hinweisen mit Chip (nur sie stammen aus einer Aussage):
   *      'satz' ganz („der Anstoß habe einen lauten Knall verursacht“) · 'tat' mit dem Hilfsverb vorn („habe angehalten“,
   *      „sei ausgestiegen“), damit Nachbarn es sich teilen können; „anschließend“ setzt nachfrage() selbst
   *   sp Verhalten, das zeigt, dass die Person den Unfall bemerkt hat: „Spätestens als er ausstieg …“ (Rang = Beweiskraft)
   *   np dasselbe als Hauptwort, wenn es kein „spätestens“ gibt („Das sofortige Abbremsen zeigt …“)
   * Die Reihenfolge der Liste ist die zeitliche Reihenfolge im Text. F = Formen der Person am Steuer (person()).
   */
  const BEMERKEN = [
    { k: 'knall', c: 'Lauter Knall', g: 'hoer', s: 'satz', n: 'der Anstoß einen lauten Knall verursachte', kj: 'der Anstoß habe einen lauten Knall verursacht' },
    { k: 'kratzen', c: 'Kratz- oder Schleifgeräusch', g: 'hoer', s: 'satz', n: 'beim Anstoß ein deutliches Kratz- bzw. Schleifgeräusch zu hören war', kj: 'beim Anstoß sei ein deutliches Kratz- bzw. Schleifgeräusch zu hören gewesen' },
    { k: 'splitter', c: 'Teile splitterten, fielen ab', g: 'hoer', s: 'satz', n: 'beim Anstoß Teile hörbar absplitterten bzw. zu Boden fielen', kj: 'beim Anstoß seien Teile hörbar abgesplittert bzw. zu Boden gefallen' },
    { k: 'alarm', c: 'Alarmanlage ging los', g: 'hoer', s: 'satz', n: 'die Alarmanlage des beschädigten Fahrzeugs auslöste', kj: 'die Alarmanlage des beschädigten Fahrzeugs habe ausgelöst' },
    { k: 'deutlich', g: 'hoer', s: 'satz', n: 'der Anstoß deutlich wahrnehmbar war' },
    { k: 'ruhig', c: 'Ruhige Umgebung', g: 'hoer', s: 'satz', n: 'es in der Umgebung ruhig war', kj: 'in der Umgebung sei es ruhig gewesen' },
    { k: 'wackeln', c: 'Beschädigtes Fahrzeug wackelte', g: 'sicht', s: 'satz', n: 'das beschädigte Fahrzeug durch den Anstoß sichtbar ins Schaukeln geriet', kj: 'das beschädigte Fahrzeug sei durch den Anstoß sichtbar ins Schaukeln geraten' },
    { k: 'ruck', c: 'Verursacherfahrzeug ruckte', g: 'sicht', s: 'satz', n: 'das Verursacherfahrzeug beim Anstoß sichtbar ruckte', kj: 'das Verursacherfahrzeug habe beim Anstoß sichtbar geruckt' },
    { k: 'mehrfach', c: 'Mehrere Anstöße, Rangierversuche', g: 'sicht', s: 'satz', n: 'es zu mehreren Anstößen bzw. Rangierversuchen kam', kj: 'es sei zu mehreren Anstößen bzw. Rangierversuchen gekommen' },
    { k: 'bremst', c: 'Bremste sofort', g: 'reakt', s: 'tat', n: 'unmittelbar nach dem Anstoß abbremste', kj: 'habe unmittelbar nach dem Anstoß abgebremst', np: 'das sofortige Abbremsen' },
    { k: 'erschrocken', c: 'Reagierte erschrocken', g: 'reakt', s: 'tat', n: 'erschrocken reagierte', kj: 'habe erschrocken reagiert', np: 'die erschrockene Reaktion' },
    { k: 'angehalten', c: 'Hielt an', g: 'reakt', s: 'tat', n: 'anhielt', kj: 'habe angehalten', sp: [1, F => `als ${F.er} anhielt`] },
    { k: 'fenster', c: 'Fenster auf, sah hinaus', g: 'reakt', s: 'tat', n: ['das Fenster öffnete', 'hinaussah'], kj: ['habe das Fenster geöffnet', 'habe hinausgesehen'], sp: [3, F => `als ${F.er} das Fenster öffnete und hinaussah`] },
    { k: 'umsehen', c: 'Sah zur Anstoßstelle', g: 'reakt', s: 'tat', n: 'sich zur Anstoßstelle umsah', kj: 'habe sich zur Anstoßstelle umgesehen', sp: [2, F => `als ${F.er} sich zur Anstoßstelle umsah`] },
    { k: 'ausgestiegen', c: 'Stieg aus, sah sich den Schaden an', g: 'reakt', s: 'tat', n: ['anhielt', 'ausstieg', 'sich den Schaden ansah'], kj: ['habe angehalten', 'sei ausgestiegen', 'habe sich den Schaden angesehen'], sp: [6, F => `als ${F.er} ausstieg und sich den Schaden ansah`] },
    { k: 'foto', c: 'Fotografierte den Schaden', g: 'reakt', s: 'tat', n: 'den Schaden fotografierte', kj: 'habe den Schaden fotografiert', sp: [7, F => `als ${F.er} den Schaden fotografierte`] },
    { k: 'wischt', c: 'Wischte über die Stelle', g: 'reakt', s: 'tat', n: 'über die Schadensstelle wischte', kj: 'habe über die Schadensstelle gewischt', sp: [7, F => `als ${F.er} über die Schadensstelle wischte`] },
    { k: 'eigenesFz', c: 'Sah sich das eigene Fahrzeug an', g: 'reakt', s: 'tat', n: 'das eigene Fahrzeug in Augenschein nahm', kj: 'habe das eigene Fahrzeug in Augenschein genommen', sp: [5, F => `als ${F.er} das eigene Fahrzeug in Augenschein nahm`] },
    { k: 'beifahrer', c: 'Beifahrer sah nach', g: 'reakt', s: 'satz', n: 'eine mitfahrende Person ausstieg und nach dem Schaden sah', kj: 'eine mitfahrende Person sei ausgestiegen und habe nach dem Schaden gesehen', sp: [4, () => 'als die mitfahrende Person ausstieg und nach dem Schaden sah'] },
    { k: 'beobachter', c: 'Sah sich nach Zeugen um', g: 'reakt', s: 'tat', n: 'sich nach möglichen Beobachtern umsah', kj: 'habe sich nach möglichen Beobachtern umgesehen', sp: [5, F => `als ${F.er} sich nach möglichen Beobachtern umsah`] },
    { k: 'verweilt', g: 'reakt', s: 'tat', n: (F, e) => (e.min === 0 ? 'nur wenige Augenblicke vor Ort verblieb' : `noch ca. ${e.min} Minute${e.min === 1 ? '' : 'n'} vor Ort verblieb`) },
    { k: 'angesprochen', c: 'Angesprochen, angehupt, gerufen', g: 'reakt', s: 'tat', n: 'auf den Unfall angesprochen bzw. durch Hupen oder Rufen aufmerksam gemacht wurde', kj: 'sei auf den Unfall angesprochen bzw. durch Hupen oder Rufen aufmerksam gemacht worden', sp: [8, F => `als ${F.er} auf den Unfall aufmerksam gemacht wurde`] },
    { k: 'aufgefordert', g: 'reakt', s: 'tat', n: (F, e) => `${e.von ? (/^(von|vom|durch)\s/i.test(e.von) ? e.von : 'durch ' + e.von) + ' ' : ''}aufgefordert wurde, am Unfallort zu bleiben, dem jedoch nicht nachkam`, sp: [9, F => `als ${F.er} aufgefordert wurde, am Unfallort zu bleiben`] },
    { k: 'zettel', g: 'reakt', s: 'tat', n: (F, e) => `einen Zettel am beschädigten Fahrzeug hinterließ${e.text ? `, auf dem ${e.text} vermerkt war` : ''}`, sp: [8, F => `als ${F.er} den Zettel hinterließ`] },
    { k: 'umparken', c: 'Parkte um, setzte zurück', g: 'danach', s: 'tat', n: 'das Fahrzeug anschließend umparkte', kj: 'habe das Fahrzeug umgeparkt', sp: [4, F => `als ${F.er} das Fahrzeug umparkte`] },
    { k: 'zuegig', c: 'Fuhr zügig davon', g: 'danach', s: 'tat', n: 'anschließend auffällig zügig davonfuhr', kj: 'sei auffällig zügig davongefahren' },
    { k: 'weiter', g: 'danach', s: 'tat', n: 'nicht anhielt und die Fahrt unmittelbar fortsetzte' },
    { k: 'laut', c: 'Laute Umgebung', g: 'gegen', s: 'satz', n: 'es in der Umgebung laut war', kj: 'in der Umgebung sei es laut gewesen' },
    { k: 'leicht', c: 'Nur leichte Berührung', g: 'gegen', s: 'satz', n: 'es sich nur um eine leichte Berührung handelte', kj: 'es habe sich nur um eine leichte Berührung gehandelt' },
    { k: 'keineReakt', c: 'Keine Reaktion zu sehen', g: 'gegen', s: 'tat', n: 'keine Reaktion auf den Anstoß zeigte', kj: 'habe keine Reaktion auf den Anstoß gezeigt' },
    { k: 'fraglich', g: 'gegen', s: 'satz', n: F => `fraglich war, ob ${F.nom} den Anstoß bemerkt hatte` }
  ];
  const BEM = Object.fromEntries(BEMERKEN.map(b => [b.k, b]));
  const BEM_GRUPPE = [['hoer', 'Zu hören'], ['sicht', 'Zu sehen oder zu spüren'], ['reakt', 'Reaktion am Steuer'], ['danach', 'Danach'], ['gegen', 'Spricht eher dagegen']];
  /** Wörter in einer Aussage, die zu einem Hinweis passen – nur als Vorschlag zum Übernehmen. */
  const BEM_WORT = [
    ['knall', /knall|krach|rumms|laut(?:e[nrs]?)? (?:geräusch|schlag)/i], ['kratzen', /kratz|schleif|quietsch/i],
    ['splitter', /splitter|klirr|scherben|abgefallen|fielen? .{0,20}\bab\b/i], ['alarm', /alarm/i], ['wackeln', /wackel|schaukel|wippte/i],
    ['ruck', /\bruck/i], ['mehrfach', /mehrfach|mehrmals|zweimal|noch ?mal/i], ['bremst', /bremst|abgebremst|vollbremsung/i],
    ['erschrocken', /erschr[oa]ck|zuckte|zusammengezuckt/i], ['angehalten', /hielt .{0,20}\ban\b|angehalten|stoppte|blieb .{0,15}stehen/i],
    ['fenster', /fenster/i], ['umsehen', /umgesehen|sah sich .{0,15}\bum\b|schaute .{0,25}(?:zurück|hin|nach)|blickte .{0,25}(?:zurück|hin)/i],
    ['ausgestiegen', /ausgestiegen|stieg .{0,20}\baus\b/i], ['foto', /fotograf|foto gemacht|handy .{0,20}(?:aufgenommen|fotografiert)/i],
    ['wischt', /wischte|gewischt|abgerieben|rieb .{0,15}über/i], ['eigenesFz', /eigene[ns]? (?:fahrzeug|auto|wagen|stoßstange)/i], ['beifahrer', /beifahrer/i],
    ['beobachter', /ob (?:ihn|sie|jemand) .{0,20}(?:gesehen|beobachtet)/i], ['angesprochen', /angesprochen|gerufen|gehupt|hupte|zugerufen/i],
    ['umparken', /umgeparkt|parkte .{0,15}\bum\b|setzte .{0,15}zurück|zurückgesetzt/i], ['zuegig', /davongerast|\braste|schnell (?:weg|davon)|zügig|gas gegeben|beschleunigt/i],
    ['laut', /baustelle|laute musik|lärm/i], ['leicht', /leicht(?:e[nrs]?)? (?:berühr|anstoß)|kaum (?:hörbar|zu hören)|nur gestreift/i]
  ];
  const bemerkenAus = t => (has(t) ? BEM_WORT.filter(([, re]) => re.test(str(t))).map(([k]) => k) : []);
  const bemChip = k => (BEM[k] && BEM[k].c) || '';
  /**
   * Wo am flüchtigen Fahrzeug Schäden zu erwarten sind: [Schlüssel, Chip, im Text] – nur noch für Angaben, die mit der
   * früheren Antipp-Liste gespeichert wurden (taeter.fz.schadenWo). Erfasst wird jetzt auf der Fahrzeugskizze
   * (taeter.fz.schadenTeile, dieselben Teile wie beim Schadensbild).
   */
  const ERWARTET = [
    ['front', 'Front', 'an der Front'], ['vl', 'Vorne links', 'vorne links'], ['vr', 'Vorne rechts', 'vorne rechts'],
    ['sl', 'Linke Seite', 'an der linken Seite'], ['sr', 'Rechte Seite', 'an der rechten Seite'],
    ['spl', 'Spiegel links', 'am linken Außenspiegel'], ['spr', 'Spiegel rechts', 'am rechten Außenspiegel'],
    ['hl', 'Hinten links', 'hinten links'], ['hr', 'Hinten rechts', 'hinten rechts'], ['heck', 'Heck', 'am Heck']
  ];

  root.WVUF_CORE = { get, str, has, num, cap, low, arr, endDot, quote, numWord, euro, joinList, fmtDate, fmtTime, when, period, PH, person, crewText, vehicle, vehicleG, FZ_ART, KAROSSERIE, SCHADEN, VERLAUF, MATERIAL, partAt, partWo, partKurz, partWeg, partText, slot, sent, VERH, verhOpt, verhNorm, verhText, verhFelder, verhSchnellwahl, lichtVorschlag, BEMERKEN, BEM, BEM_GRUPPE, bemerkenAus, bemChip, ERWARTET, WERTGRENZE, WERTGRENZE_QUELLE };
})(typeof window !== 'undefined' ? window : globalThis);

/* ======================= Fragenkatalog ======================= */
/*
 * Reihenfolge = Ablauf am Unfallort: erst Einsatz und geschädigte Person (wer, wann, wie erreicht),
 * dann Örtlichkeit, Schaden und Spuren, dann Zeugen und Umfeld (Kameras, Zeugensuche) – daraus ergeben
 * sich die Hinweise auf den Verursacher –, zuletzt Maßnahmen und eigene Bewertung.
 * Jede Frage erscheint nur, wenn sie zum Fall passt (`when`). Eigenschaften dürfen Funktionen sein
 * (d = Antworten, it = Listeneintrag), damit Beschriftungen und Satzanfänge zu Geschlecht und Lage passen.
 * `gen` nennt die Abschnitte des Befundberichts (Anlage 6), die in der Vorschau des Schritts erscheinen.
 */
(function (root) {
  'use strict';
  const C = root.WVUF_CORE;
  const { get, has, arr } = C;
  const JNU = [['ja', 'Ja'], ['nein', 'Nein'], ['unbekannt', 'Unbekannt']];
  const istStrasse = d => get(d, 'ort.art') === 'strasse';
  const istFahrzeug = d => get(d, 'ub02.typ') !== 'sache';
  const geparkt = d => istFahrzeug(d) && get(d, 'ub02.zustand') !== 'fahrend';
  const fahrend = d => istFahrzeug(d) && get(d, 'ub02.zustand') === 'fahrend';
  const hinweise = d => get(d, 'taeter.hinweise') === 'ja';
  const ermittelt = d => hinweise(d) && get(d, 'taeter.ermittlung.fahrerErmittelt') === 'ja';
  const fzAngetroffen = d => hinweise(d) && get(d, 'taeter.ermittlung.fzAngetroffen') === 'ja';
  const aufWache = d => get(d, 'einsatz.aufnahmeort') === 'wache';
  const vorOrt = d => !aufWache(d) || get(d, 'einsatz.unfallstelleAufgesucht') === 'ja';
  /** Wie wurde die geschädigte Person erreicht? (ältere Vorgänge: gesch.anwesend) */
  const kontakt = d => get(d, 'gesch.kontakt') || ({ ja: 'vorort', nein: 'telefon' }[get(d, 'gesch.anwesend')] || '');
  const erreicht = d => kontakt(d) !== 'nein';
  const zeugenJa = d => get(d, 'zg.vorhanden') === 'ja' || (get(d, 'zg.vorhanden') !== 'nein' && arr(get(d, 'zeugen')).length > 0);
  const fmtD = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? `${m[3]}.${m[2]}.` : ''; };
  /** Uhrzeit, auf die sich die Verhältnisse beziehen: Eintreffen, sonst Einsatzübernahme. */
  const aufnahmeZeit = d => get(d, 'einsatz.eintreffZeit') || get(d, 'einsatz.zeit') || '';
  /** Licht zur Aufnahmezeit – Sonnenauf- und -untergang für das Münsterland (52,1° N, 7,5° O) mit Zeitgleichung
   *  und Refraktion, ±40 Min bürgerliche Dämmerung. Nur als Vorschlag, die Auswahl bleibt bei dir. */
  function lichtNach(d) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(get(d, 'einsatz.datum') || ''), t = /^(\d{1,2}):(\d{2})/.exec(aufnahmeZeit(d));
    if (!m || !t) return null;
    const day = new Date(+m[1], +m[2] - 1, +m[3], 12), N = Math.round((day - new Date(+m[1], 0, 1, 12)) / 864e5) + 1;
    const rad = Math.PI / 180, lat = 52.1 * rad, dec = -23.44 * rad * Math.cos(2 * Math.PI / 365 * (N + 10));
    const cw = (Math.sin(-0.833 * rad) - Math.sin(lat) * Math.sin(dec)) / (Math.cos(lat) * Math.cos(dec));
    const half = Math.acos(Math.max(-1, Math.min(1, cw))) / rad * 4; // Minuten
    const B = 2 * Math.PI * (N - 81) / 364, eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
    const noon = 720 - 7.5 * 4 - eot - day.getTimezoneOffset(); // Ortszeit in Minuten
    const now = +t[1] * 60 + +t[2];
    if (now >= noon - half && now <= noon + half) return 'tag';
    if (now >= noon - half - 40 && now <= noon + half + 40) return 'daemmerung';
    return 'dunkel';
  }
  const alk = d => get(d, 'taeter.person.alkohol') === 'ja';
  const wert = d => Number(get(d, 'ub02.wert')) || 0;
  const freiModus = d => ['frei', 'beobachtet'].includes(get(d, 'gesch.modus'));

  const ER = g => (g === 'm' ? 'Er' : g === 'w' || g === 'd' ? 'Sie' : 'Er/Sie');
  const erL = g => ER(g).toLowerCase();
  const posse = (g, end) => (g === 'm' ? 'sein' + end : g ? 'ihr' + end : 'sein' + end + '/ihr' + end);
  const gG = d => get(d, 'gesch.geschlecht');
  const gB = d => get(d, 'taeter.person.geschlecht');
  const ZG = it => it && it.p && it.p.geschlecht;
  const geschNom = d => ({ m: 'der Geschädigte', w: 'die Geschädigte', d: 'die geschädigte Person' }[gG(d)] || 'der Geschädigte');
  const geschAkk = d => ({ m: 'den Geschädigten', w: 'die Geschädigte', d: 'die geschädigte Person' }[gG(d)] || 'den Geschädigten');
  const geschGen = d => ({ m: 'des Geschädigten', w: 'der Geschädigten', d: 'der geschädigten Person' }[gG(d)] || 'des Geschädigten');
  const beschDat = d => ({ m: 'dem Beschuldigten', w: 'der Beschuldigten' }[gB(d)] || 'der beschuldigten Person');
  /** Fahrzeugführer laut Hinweisgebern – „nicht sicher“/leer → neutral. */
  const fahrerG = d => get(d, 'taeter.personen.fahrer');
  const fahrerNom = d => ({ m: 'Der Fahrzeugführer', w: 'Die Fahrzeugführerin' }[fahrerG(d)] || 'Die fahrzeugführende Person');
  const fahrerKl = d => fahrerNom(d).replace(/^D/, 'd');
  const fahrerEr = d => (fahrerG(d) === 'm' ? 'er' : 'sie');
  function asservatVorschlag(d) {
    const s = get(d, 'spuren.fz') || {}, t = get(d, 'taeter') || {}, a = [];
    const n = Number(s.spurfixAnzahl) || 0;
    if (s.spurfix === 'ja') a.push(n === 1 ? 'eine Spurfix-Folie' : (n ? C.numWord(n, true) + ' ' : '') + 'Spurfix-Folien');
    if (s.lackprobe === 'ja') a.push('eine Pergamintüte mit Fremdlackanrieb');
    if (s.eigenlack === 'ja') a.push('eine Vergleichsprobe des Eigenlacks');
    if (s.fremdteile === 'ja' && s.fremdteileSicher === 'ja') a.push('die aufgefundenen Fremdteile');
    if (t.spurfix === 'ja') a.push('eine Spurfix-Folie vom Verursacherfahrzeug');
    if (t.lackprobe === 'ja') a.push('eine Lackprobe des Verursacherfahrzeugs');
    return C.joinList(a);
  }

  const GRADE = ['PK', 'PKin', 'POK', 'POKin', 'PHK', 'PHKin', 'KA', 'KAin', 'PR', 'PRin', 'EPHK', 'EPHKin'];
  const PERSON_FIELDS = ['geschlecht', 'nachname', 'vorname', 'geb', 'anschrift', 'tel', 'email'];
  const N2 = i => String(i + 1).padStart(2, '0');

  /* ---------- Zeugen, Wahrnehmbarkeit, Beschreibungen: Bausteine für beide Masken ---------- */
  const voM = d => get(d, 'meta.modus') === 'vorort';
  /** „Frau Schmidt“ / „die Zeugin“ – wie die Person auf den Folien heißt. */
  const zName = it => { const p = (it && it.p) || {}, n = C.str(p.nachname); return n ? ({ m: 'Herr ', w: 'Frau ' }[p.geschlecht] || '') + n : ({ w: 'die Zeugin', m: 'der Zeuge' }[p.geschlecht] || 'die Zeugenperson'); };
  const crewN = d => arr(get(d, 'einsatz.kraefte')).filter(c => c && has(c.name)).length;
  /** „Frau Meier“ / „die Geschädigte“ */
  const werKurz = d => { const n = C.str(get(d, 'gesch.nachname')); return n ? ({ m: 'Herr ', w: 'Frau ' }[gG(d)] || '') + n : geschNom(d); };
  /** Wem gegenüber die Angaben gemacht wurden – wie in den Schilderungen. */
  const GEGEN = [['alle', 'Allen eingesetzten Beamten'], ['bel', 'Nur der belehrenden Person']];
  /** Beschreibungen aus den Zusatzbausteinen des Vorgangs (Stand in data.pbd / data.fzd) als Auswahl [Kennung, Beschriftung]. */
  const beschrLabel = (b, feld) => { const M = feld === 'fz' ? root.WFZ : root.WPB; let k = ''; try { k = M && M.core ? M.core.kurz(b, 3) : ''; } catch (e) { k = ''; } return [b && has(b.von) ? 'von ' + C.str(b.von) : '', k].filter(Boolean).join(' · ') || (feld === 'fz' ? 'Fahrzeugbeschreibung' : 'Personenbeschreibung'); };
  const beschrOpt = (d, feld) => Object.entries(get(d, feld === 'fz' ? 'fzd' : 'pbd') || {}).map(([id, b]) => [id, beschrLabel(b, feld)]);
  /** Ist das flüchtige Fahrzeug schon ausführlich beschrieben (Zusatzbaustein), kommt es von dort mit einem Tipp hierher – nicht zweimal eintippen. */
  const fzAusBeschr = { t: 'preset', l: 'Schon ausführlich beschrieben?', o: d => (root.WVUF ? root.WVUF.fzVorschlag(d) : []) };
  /** Hat die Person zu einer übernommenen Personenbeschreibung die Wahllichtbildvorlage beantwortet? Dann steht es dort. */
  const pbWlv = (d, pb) => arr(pb).some(id => { const b = (get(d, 'pbd') || {})[id]; return b && b.wlv; });
  /**
   * Personen- oder Fahrzeugbeschreibung bei einer Person aufnehmen (Zusatzbaustein, siehe writer.js zusatzAuf): von = wer
   * beschreibt, an = Pfad der Liste, in der die Beschreibung bei der Person steht.
   */
  const beschrAktion = (wer, pfad, liste) => [
    ['pb', liste.pb.length ? 'Personenbeschreibung' : 'Personenbeschreibung aufnehmen', `${liste.pb.length ? 'ansehen und ergänzen' : 'durch ' + wer} · mit Wahllichtbildvorlage`, { von: wer, an: pfad + 'pb', da: liste.pb.length > 0 }],
    ['fz', liste.fz.length ? 'Fahrzeugbeschreibung' : 'Fahrzeugbeschreibung aufnehmen', liste.fz.length ? 'ansehen und ergänzen' : 'durch ' + wer, { von: wer, an: pfad + 'fz', da: liste.fz.length > 0 }]
  ];
  /**
   * Fragen zur Wahrnehmbarkeit: Musste die Person am Steuer den Unfall bemerken? Je Gruppe ein Feld mit Chips, alle auf
   * derselben Liste (k), darüber ein Vorschlag aus den Wörtern der Aussage.
   *   k    'bem' (in einer Listenkarte) oder 'gesch.bem' · text(d, it) = die Aussage · w(d, it) = wann die Fragen erscheinen
   */
  function bemFelder(k, text, w) {
    const pfad = base => (base ? base + '.' + k : k);
    return [
      { t: 'head', text: d => `Musste ${fahrerKl(d)} den Unfall bemerken?`, h: 'Antippen, was wahrgenommen wurde – im Bericht entsteht daraus die Begründung, warum der Unfall bemerkt worden sein muss.', when: w },
      { t: 'preset', when: w, o: (d, it, base) => { const p = pfad(base), cur = arr(get(d, p)), neu = C.bemerkenAus(text(d, it)).filter(x => !cur.includes(x) && C.bemChip(x)); return neu.length ? [[`Aus der Aussage: ${neu.map(C.bemChip).join(' · ')}`, { [p]: [...cur, ...neu] }, 'Antippen übernimmt – kurz prüfen', { toast: '-' }]] : []; } },
      ...C.BEM_GRUPPE.map(([g, l]) => ({ k, t: 'multi', qid: g, l, o: C.BEMERKEN.filter(b => b.g === g && b.c).map(b => [b.k, b.c]), when: w }))
    ];
  }
  /** Hat die geschädigte Person den Unfall selbst wahrgenommen (gesehen, gehört oder im Fahrzeug erlebt)? */
  const geschSah = d => fahrend(d) || ['beobachtet', 'geraeusch'].includes(get(d, 'gesch.aufmerksam'));
  /** Fragen der Halteranschrift: nur, wenn dort jemand war und das Ergebnis hier eingetragen wird (nicht bei einer Zuarbeit). */
  const anAnschrift = d => get(d, 'taeter.ermittlung.anschrift') === 'ja';
  const anschriftHier = d => anAnschrift(d) && get(d, 'taeter.ermittlung.durch') !== 'zuarbeit';

  const STEPS = [
    /* ---------- Phase 1: Einsatz ---------- */
    {
      id: 'lage', phase: 'Einsatz', title: 'Worum geht es?', lead: 'Ein paar kurze Antworten – danach fragt der Assistent nur noch, was zu deinem Fall passt.', gen: ['kurz'],
      fields: [
        { k: 'ort.art', t: 'choice', l: 'Wo ist es passiert?', req: true, o: [['strasse', 'Auf einer Straße'], ['parkplatz', 'Auf einem Parkplatz'], ['parkhaus', 'Parkhaus / Tiefgarage'], ['sonst', 'Sonstige Fläche']] },
        { k: 'ub02.typ', t: 'choice', l: 'Was wurde beschädigt?', req: true, o: [['fahrzeug', 'Ein Fahrzeug'], ['sache', 'Eine Sache (Zaun, Poller, Verkehrszeichen …)']] },
        { k: 'ub02.zustand', t: 'choice', l: 'Das beschädigte Fahrzeug war …', o: [['geparkt', 'abgestellt / geparkt'], ['fahrend', 'im fließenden Verkehr']], when: istFahrzeug },
        { k: 'taeter.hinweise', t: 'yn', l: 'Gibt es Hinweise auf den Verursacher?', h: 'Zeugen, Kennzeichen, Zettel, Video, Fahrzeugteile, Selbstmeldung … – lässt sich später jederzeit ändern.' },
        { k: 'einsatz.aufnahmeort', t: 'choice', l: 'Wo nimmst du auf?', o: [['unfallort', 'Am Unfallort'], ['wache', 'Auf der Wache (Protokoll)']] }
      ]
    },
    {
      id: 'einsatz', phase: 'Einsatz', title: 'Einsatzübernahme', lead: 'Wann und auf welchem Weg kam der Einsatz – und wer hat aufgenommen? Ein Tipp übernimmt die Besatzung vom letzten Vorgang.', gen: ['einsatz'],
      fields: [
        { k: 'einsatz.datum', t: 'date', l: 'Datum', w: 'half', q: 'heute', req: true },
        { k: 'einsatz.zeit', t: 'time', l: 'Uhrzeit der Einsatzübernahme', w: 'half', q: 'jetzt', req: true },
        { k: 'einsatz.rufname', t: 'text', l: 'Rufname / Einsatzmittel', ph: 'z. B. Stf 21/03', w: 'half', recent: true },
        { k: 'einsatz.kraefte', t: 'crew', l: 'Beamtinnen und Beamte', grade: GRADE, max: 6 },
        { k: 'einsatz.meldeweg', t: 'choice', l: 'Meldeweg', o: [['leitstelle', 'Leitstelle / Funk'], ['telefon', 'Telefonisch bei der Wache'], ['wache', 'Persönlich auf der Wache'], ['streife', 'Eigene Feststellung auf Streife'], ['online', 'Online-Anzeige']] },
        { t: 'info', when: d => get(d, 'einsatz.meldeweg') === 'online', text: 'DA 3.1: Der Verweis auf eine Online-Anzeige oder das Aufsuchen einer Wache ist bei einer Verkehrsunfallflucht ungeeignet – ein Einsatzmittel ist zur Unfallstelle zu entsenden.' },
        { k: 'einsatz.mitteiler', t: 'choice', l: 'Wer hat den Unfall gemeldet?', o: [['gesch', 'Geschädigte/r selbst'], ['zeuge', 'Zeuge/Zeugin'], ['dritte', 'Dritte (Anwohner, Firma …)'], ['unbekannt', 'Unbekannt']], when: d => get(d, 'einsatz.meldeweg') !== 'streife' },
        { k: 'einsatz.anfahrt', t: 'text', l: 'Feststellungen während der Anfahrt (optional)', pre: 'Während der Anfahrt', ph: 'wurde kein flüchtiges Fahrzeug festgestellt', sugg: [['Kein flüchtiges Fahrzeug', 'wurde kein flüchtiges Fahrzeug festgestellt']], when: d => !aufWache(d) },
        { k: 'einsatz.unfallstelleAufgesucht', t: 'yn', l: 'Wurde die Unfallstelle (nachträglich) aufgesucht?', h: 'DA 3.1: Auch nach einer Protokollaufnahme ist die Unfallstelle aufzusuchen, um Sachverhalt und Spurenbild abzugleichen.', when: aufWache }
      ]
    },

    /* ---------- Phase 2: Geschädigte ---------- */
    {
      id: 'gesch', phase: 'Geschädigte', title: 'Geschädigte Person (UB 02)', lead: 'Zuerst: Hast du die Person erreicht? Danach passen alle Fragen und Satzvorschläge – auch zum Geschlecht.', gen: ['3.1'],
      fields: [
        { k: 'gesch.kontakt', t: 'choice', l: 'Hast du die geschädigte Person erreicht?', req: true, o: d => [[aufWache(d) ? 'wache' : 'vorort', aufWache(d) ? 'Ja, auf der Wache' : 'Ja, vor Ort'], ['telefon', 'Ja, telefonisch'], ['nein', 'Nein, nicht erreicht']] },
        { t: 'info', when: d => kontakt(d) === 'nein', text: d => (istFahrzeug(d) ? 'Dann die Daten aus der Halterabfrage eintragen.' : 'Dann die Daten der Eigentümerin bzw. des Eigentümers eintragen, soweit bekannt.') + ' Benachrichtigung und Unfallmitteilung erscheinen automatisch in den offenen Punkten.' },
        { k: 'gesch', t: 'person', l: d => (kontakt(d) === 'nein' ? (istFahrzeug(d) ? 'Halter/in laut Halterabfrage' : 'Eigentümer/in bzw. zuständige Stelle') : 'Geschädigte/r'), fields: PERSON_FIELDS },
        { k: 'gesch.rolle', t: 'choice', l: d => (istFahrzeug(d) ? 'Stellung zum Fahrzeug' : 'Stellung zur Sache'), o: d => (istFahrzeug(d) ? [['halterfahrer', 'Halter/in und Fahrer/in'], ['halter', 'Halter/in'], ['fahrer', 'Fahrer/in, nicht Halter/in'], ['nutzer', 'Nutzungsberechtigt (Firma, Miete)']] : [['eigentuemer', 'Eigentümer/in'], ['zustaendig', 'Zuständig (Firma, Behörde, Verwaltung)']]), when: d => erreicht(d) || !istFahrzeug(d) },
        { k: 'gesch.firma', t: 'text', l: d => (get(d, 'gesch.rolle') === 'zustaendig' ? 'Wem gehört die Sache?' : 'Wer ist Halter?'), pre: d => (get(d, 'gesch.rolle') === 'zustaendig' ? 'Eigentümer der Sache ist' : 'Halter des Fahrzeugs ist'), ph: d => (get(d, 'gesch.rolle') === 'zustaendig' ? 'die Stadt Steinfurt' : 'die Musterbau GmbH, Steinfurt'), when: d => erreicht(d) && ['fahrer', 'nutzer', 'zustaendig'].includes(get(d, 'gesch.rolle')) },
        { k: 'gesch.benachrichtigung', t: 'multi', l: 'Wie wird die Person informiert?', o: d => [['zettel', istFahrzeug(d) ? 'Nachricht am Fahrzeug' : 'Nachricht vor Ort'], ['nachbar', 'Über Nachbarn / Anwohner'], ['telefon', 'Anruf versucht'], ['schriftlich', 'Schriftlich per Post']], when: d => kontakt(d) === 'nein' }
      ]
    },
    {
      id: 'zeit', phase: 'Geschädigte', title: 'Unfallzeit', lead: d => (geparkt(d) ? 'Wann wurde das Fahrzeug abgestellt – und wann wurde der Schaden bemerkt?' : 'Wann hat sich der Unfall ereignet?'), gen: ['kurz'],
      fields: [
        { k: 'zeit.art', t: 'choice', l: 'Angabe', req: true, o: d => (geparkt(d) ? [['zeitraum', 'Zeitraum (abgestellt → bemerkt)'], ['zeitpunkt', 'Genauer Zeitpunkt bekannt'], ['unbekannt', 'Unbekannt']] : [['zeitpunkt', 'Zeitpunkt'], ['zeitraum', 'Zeitraum'], ['unbekannt', 'Unbekannt']]) },
        { k: 'zeit.vonDatum', t: 'date', l: d => (geparkt(d) ? 'Abgestellt am' : 'Von (Datum)'), w: 'half', q: 'gestern', when: d => get(d, 'zeit.art') === 'zeitraum' },
        { k: 'zeit.vonZeit', t: 'time', l: d => (geparkt(d) ? 'um (Uhrzeit)' : 'Von (Uhrzeit)'), w: 'half', when: d => get(d, 'zeit.art') === 'zeitraum' },
        { t: 'preset', when: d => get(d, 'zeit.art') === 'zeitraum' && has(get(d, 'einsatz.datum')), o: d => [[geparkt(d) ? 'Bemerkt kurz vor der Meldung' : 'Endet mit der Meldung', { 'zeit.bisDatum': get(d, 'einsatz.datum'), 'zeit.bisZeit': get(d, 'einsatz.zeit') || null }, `${fmtD(get(d, 'einsatz.datum'))}${has(get(d, 'einsatz.zeit')) ? ' · ' + get(d, 'einsatz.zeit') + ' Uhr' : ''} übernehmen`]] },
        { k: 'zeit.bisDatum', t: 'date', l: d => (geparkt(d) ? 'Schaden bemerkt am' : 'Bis (Datum)'), w: 'half', q: 'heute', when: d => get(d, 'zeit.art') === 'zeitraum' },
        { k: 'zeit.bisZeit', t: 'time', l: d => (geparkt(d) ? 'um (Uhrzeit)' : 'Bis (Uhrzeit)'), w: 'half', q: 'jetzt', when: d => get(d, 'zeit.art') === 'zeitraum' },
        { t: 'preset', when: d => get(d, 'zeit.art') === 'zeitpunkt' && has(get(d, 'einsatz.datum')), o: d => [['Kurz vor der Meldung', { 'zeit.datum': get(d, 'einsatz.datum'), 'zeit.zeit': get(d, 'einsatz.zeit') || null }, `${fmtD(get(d, 'einsatz.datum'))}${has(get(d, 'einsatz.zeit')) ? ' · ' + get(d, 'einsatz.zeit') + ' Uhr' : ''} übernehmen`]] },
        { k: 'zeit.datum', t: 'date', l: 'Datum', w: 'half', q: 'heute', when: d => get(d, 'zeit.art') === 'zeitpunkt' },
        { k: 'zeit.zeit', t: 'time', l: 'Uhrzeit (ca.)', w: 'half', q: 'jetzt', when: d => get(d, 'zeit.art') === 'zeitpunkt' }
      ]
    },
    {
      id: 'geschangaben', phase: 'Geschädigte', title: d => 'Angaben ' + geschGen(d), lead: 'Fragebogen Anlage 2, Fragen 8–11. Aus den Antworten entsteht ein Textbaustein – eigene Worte gehen immer.', gen: ['3.1'], when: erreicht,
      fields: [
        { k: 'gesch.belehrt', t: 'yn', l: 'Zeugenschaftlich belehrt?', w: 'half' },
        { k: 'gesch.belehrtVon', t: 'crewpick', l: 'Belehrt durch', w: 'half', when: d => get(d, 'gesch.belehrt') === 'ja' },
        { k: 'gesch.gegen', t: 'choice', l: 'Angaben gemacht gegenüber', o: GEGEN, when: d => get(d, 'gesch.belehrt') === 'ja' && has(get(d, 'gesch.belehrtVon')) && crewN(d) > 1 },
        { k: 'gesch.aufmerksam', t: 'choice', l: d => 'Wie wurde ' + geschNom(d) + ' auf den Schaden aufmerksam?', o: d => [['selbst', geparkt(d) ? 'Bei der Rückkehr selbst bemerkt' : 'Selbst bemerkt'], ['zeuge', 'Durch einen Zeugen'], ['nachbar', 'Durch Nachbarn / Anwohner'], ...(istFahrzeug(d) ? [['zettel', 'Durch einen Zettel am Fahrzeug']] : []), ['geraeusch', 'Anstoßgeräusch gehört'], ['beobachtet', 'Unfall selbst beobachtet']], when: d => !fahrend(d) },
        { k: 'gesch.standort', t: 'text', l: d => 'Wo war ' + geschNom(d) + ' zum Unfallzeitpunkt?', pre: d => 'Zum Unfallzeitpunkt habe ' + erL(gG(d)) + ' sich', post: 'befunden.', ph: 'in einem nahegelegenen Geschäft', sugg: d => [['Wohnung', 'in ' + posse(gG(d), 'er') + ' Wohnung'], ['Arbeit', 'an ' + posse(gG(d), 'em') + ' Arbeitsplatz'], ['Geschäft', 'in einem nahegelegenen Geschäft'], ['unbekannt', 'an einem anderen Ort']], when: d => !fahrend(d) },
        { k: 'gesch.sichtkontakt', t: 'yn', l: 'Sichtkontakt zum Fahrzeug?', w: 'half', when: d => geparkt(d) && has(get(d, 'gesch.standort')) },
        { k: 'gesch.modus', t: 'choice', l: 'Wie soll die Schilderung entstehen?', h: 'Ohne Auswahl nimmt der Bericht den Textbaustein. „Unfall selbst beobachtet“ braucht eigene Worte.', o: d => [[geparkt(d) ? 'abgestellt' : 'kurz', 'Textbaustein aus den Antworten'], ['frei', 'Eigene Schilderung (indirekte Rede)']] },
        { k: 'gesch.zwischenzeit', t: 'yn', l: 'Hat die Person das Fahrzeug zwischendurch gesehen (Zwischenkontrolle)?', when: d => geparkt(d) && !freiModus(d) },
        { k: 'gesch.zwischenzeitText', t: 'area', rows: 2, l: 'Was wurde dabei festgestellt?', pre: d => 'In der Zwischenzeit habe ' + erL(gG(d)) + ' Folgendes festgestellt:', ph: 'Gegen 12:00 Uhr sei das Fahrzeug noch unbeschädigt gewesen.', lint: 'konj', when: d => get(d, 'gesch.zwischenzeit') === 'ja' && !freiModus(d) },
        { k: 'gesch.freitext', t: 'area', l: 'Was hat die Person geschildert? (indirekte Rede)', pre: d => ER(gG(d)) + ' gab sinngemäß Folgendes an:', ph: d => (get(d, 'gesch.aufmerksam') === 'beobachtet' || fahrend(d) ? ER(gG(d)) + ' habe an der roten Ampel gewartet, als ' + erL(gG(d)) + ' plötzlich einen Stoß von hinten gespürt habe. Der Pkw dahinter sei anschließend davongefahren.' : ER(gG(d)) + ' habe das Fahrzeug am Vormittag abgestellt und am Nachmittag beschädigt vorgefunden.'), lint: 'konj', rows: 4, when: freiModus },
        { k: 'gesch.ergaenzung', t: 'area', rows: 2, l: 'Ergänzende Angaben (optional, indirekte Rede)', ph: d => ER(gG(d)) + ' habe das Fahrzeug erst vor zwei Wochen neu lackieren lassen.', lint: 'konj', when: d => !freiModus(d) },
        ...bemFelder('gesch.bem', d => get(d, 'gesch.freitext'), geschSah),
        { k: 'gesch.pb', t: 'multi', l: 'Personenbeschreibung übernehmen', o: d => beschrOpt(d, 'pb'), when: d => geschSah(d) && beschrOpt(d, 'pb').length > 0 },
        { k: 'gesch.fz', t: 'multi', l: 'Fahrzeugbeschreibung übernehmen', o: d => beschrOpt(d, 'fz'), when: d => geschSah(d) && beschrOpt(d, 'fz').length > 0 },
        { t: 'aktion', qid: 'gesch', l: 'Beschreibung aufnehmen', when: geschSah, o: d => beschrAktion(werKurz(d), 'gesch.', { pb: arr(get(d, 'gesch.pb')), fz: arr(get(d, 'gesch.fz')) }) },
        { k: 'gesch.schaden', t: 'euro', l: 'Schadenshöhe nach eigener Schätzung (€)', q: [300, 500, 1000, 2000], step: 100, min: 0 },
        { k: 'gesch.altschaden', t: 'choice', l: 'Könnte es sich teilweise um Altschäden handeln (eigene Angabe)?', o: [['nein', 'Nein'], ['ja', 'Ja'], ['unsicher', 'Nicht sicher']], when: istFahrzeug },
        { k: 'gesch.fragebogen', t: 'choice', l: 'Fragebogen zur Verkehrsunfallflucht', o: [['ausgefuellt', 'ausgefüllt, liegt bei'], ['ausgehaendigt', 'ausgehändigt, kommt zurück'], ['nein', 'nicht verwendet']] }
      ]
    },

    /* ---------- Phase 3: Unfallort ---------- */
    {
      id: 'eintreff', phase: 'Unfallort', title: 'Eintreffsituation', lead: 'Was hast du beim Eintreffen vorgefunden? Personen, Fahrzeuge, Veränderungen.', gen: ['eintreff'], when: vorOrt,
      fields: [
        { k: 'spuren.eintreff.text', t: 'area', rows: 2, l: 'Was wurde beim Eintreffen vorgefunden?', pre: 'Beim Eintreffen', ph: d => (istFahrzeug(d) ? (geparkt(d) ? 'stand das Fahrzeug unverändert am Abstellort' : 'standen die Fahrzeuge am Fahrbahnrand') : 'war die beschädigte Sache unverändert') + '; ' + (['vorort', 'wache'].includes(kontakt(d)) ? geschNom(d) + ' wartete vor Ort' : 'Personen waren nicht anwesend') },
        { k: 'spuren.eintreff.veraendert', t: 'yn', l: 'Wurde die Unfallstelle vor dem Eintreffen verändert?', h: 'z. B. Fahrzeug umgesetzt, Teile aufgesammelt, Regen' },
        { k: 'spuren.eintreff.veraendertText', t: 'text', l: 'Was wurde verändert?', pre: 'Vor dem Eintreffen', ph: d => 'hatte ' + geschNom(d) + ' Fahrzeugteile aufgesammelt', sugg: d => [['Teile aufgesammelt', 'hatte ' + geschNom(d) + ' Fahrzeugteile aufgesammelt'], ['Fahrzeug umgesetzt', 'hatte ' + geschNom(d) + ' das Fahrzeug umgesetzt'], ['Regen', 'hatte Regen die Spuren teilweise verwischt']], when: d => get(d, 'spuren.eintreff.veraendert') === 'ja' },
        { k: 'spuren.eintreff.fotos', t: 'yn', l: 'Übersichtsaufnahmen der Eintreffsituation gefertigt?' }
      ]
    },
    {
      id: 'ort', phase: 'Unfallort', title: 'Unfallörtlichkeit', lead: 'Wo genau hat sich der Unfall ereignet?', gen: ['2.1'],
      fields: [
        { k: 'ort.strasse', t: 'text', l: 'Straße', ph: 'z. B. Bahnhofstraße', w: 'half', req: true },
        { k: 'ort.hausnr', t: 'text', l: 'Hausnummer', ph: '12', w: 'half', h: 'Nur die Nummer – „in Höhe der Hausnummer“ ergänzt der Bericht.' },
        { k: 'ort.plz', t: 'text', l: 'PLZ', ph: '48565', w: 'half', inputmode: 'numeric' },
        { k: 'ort.stadt', t: 'text', l: 'Ort', ph: 'Steinfurt', w: 'half', req: true, recent: ['ort.plz', 'ort.stadt'] },
        { k: 'ort.ortsteil', t: 'text', l: 'Ortsteil (optional)', ph: 'z. B. Borghorst', w: 'half' },
        { k: 'ort.lage', t: 'choice', l: 'Lage', w: 'half', o: [['innerorts', 'innerorts'], ['ausserorts', 'außerorts']], when: istStrasse },
        { k: 'ort.strassentyp', t: 'choice', l: 'Straßenart', o: [['gemeinde', 'Gemeindestraße'], ['kreis', 'Kreisstraße'], ['land', 'Landesstraße'], ['bundes', 'Bundesstraße'], ['bab', 'Autobahn']], when: istStrasse },
        { k: 'ort.zugehoerigkeit', t: 'text', l: 'Zu wem gehört die Fläche?', pre: d => 'Bei der Unfallörtlichkeit handelt es sich um ' + ({ parkhaus: 'das Parkhaus', parkplatz: 'den Parkplatz' }[get(d, 'ort.art')] || 'die Verkehrsfläche'), ph: d => ({ parkhaus: 'des Einkaufszentrums „Stadtgalerie“', parkplatz: 'des REWE-Marktes' }[get(d, 'ort.art')] || 'vor dem Rathaus'), h: 'Genitiv („des …“) oder Ortsangabe („vor dem …“) – die Adresse hängt der Bericht selbst an.', when: d => !istStrasse(d) },
        { k: 'ort.oeffentlich', t: 'choice', l: 'Für jedermann zugänglich (öffentlicher Verkehrsraum)?', h: '§ 142 StGB setzt einen Unfall im öffentlichen Verkehrsraum voraus. Auch Privatflächen zählen, wenn sie tatsächlich für jedermann zugänglich sind.', o: [['ja', 'Ja, frei zugänglich'], ['nein', 'Nein (Schranke, Tor, nur Berechtigte)'], ['unklar', 'Zu prüfen']], when: d => !istStrasse(d) },
        { k: 'ort.position', t: 'text', l: 'Genaue Lage der Unfallstelle', pre: 'Die Unfallstelle befindet sich', ph: d => (istStrasse(d) ? 'am rechten Fahrbahnrand in Fahrtrichtung Norden' : 'in der zweiten Parkreihe von Norden, Stellplatz 14'), sugg: d => (istStrasse(d) ? [['rechter Fahrbahnrand', 'am rechten Fahrbahnrand '], ['linker Fahrbahnrand', 'am linken Fahrbahnrand '], ['Einmündung', 'im Einmündungsbereich '], ['Parkbucht', 'in einer Parkbucht ']] : [['Parkreihe', 'in der Parkreihe '], ['Einfahrt', 'im Bereich der Einfahrt '], ['Stellplatz', 'auf dem Stellplatz Nr. ']]) },
        { k: 'ort.ortSicher', t: 'choice', l: d => 'Wie sicher ist die Ortsangabe ' + geschGen(d) + '?', w: 'half', o: [['sicher', 'Sicher'], ['unsicher', 'Nicht sicher']], when: erreicht }
      ]
    },
    {
      id: 'strasse', phase: 'Unfallort', title: 'Straße & Verkehrsregelung', lead: 'Wie ist die Straße an der Unfallstelle beschaffen?', gen: ['2.1'], when: istStrasse,
      fields: [
        { t: 'preset', l: 'Schnellwahl – füllt die typischen Angaben, danach nur Abweichungen ändern', o: [
          ['Wohnstraße innerorts', { 'ort.lage': 'innerorts', 'ort.strassentyp': 'gemeinde', 'ort.tempo': 50, 'ort.tempoGrund': 'ortschaft', 'ort.fahrstreifen': 1, 'ort.trennung': 'keine', 'ort.verlauf': 'gerade', 'ort.steigung': 'eben' }, '50 km/h · keine Markierung'],
          ['Tempo-30-Zone', { 'ort.lage': 'innerorts', 'ort.strassentyp': 'gemeinde', 'ort.tempo': 30, 'ort.tempoGrund': 'zone', 'ort.fahrstreifen': 1, 'ort.trennung': 'keine', 'ort.verlauf': 'gerade', 'ort.steigung': 'eben' }, 'Zeichen 274.1'],
          ['Hauptstraße innerorts', { 'ort.lage': 'innerorts', 'ort.tempo': 50, 'ort.tempoGrund': 'ortschaft', 'ort.fahrstreifen': 1, 'ort.trennung': 'leitlinie', 'ort.verlauf': 'gerade', 'ort.steigung': 'eben' }, '50 km/h · Leitlinie'],
          ['Landstraße', { 'ort.lage': 'ausserorts', 'ort.tempo': 100, 'ort.tempoGrund': null, 'ort.fahrstreifen': 1, 'ort.trennung': 'leitlinie', 'ort.verlauf': 'gerade', 'ort.steigung': 'eben' }, '100 km/h · Leitlinie']
        ] },
        { k: 'ort.tempo', t: 'number', l: 'Zulässige Höchstgeschwindigkeit (km/h)', q: [30, 50, 70, 100], w: 'half', min: 5, max: 130, step: 10 },
        { k: 'ort.tempoGrund', t: 'choice', l: 'Grundlage', o: [['vz274', 'Zeichen 274'], ['zone', 'Zone (Zeichen 274.1)'], ['ortschaft', 'Geschlossene Ortschaft'], ['bereich', 'Verkehrsberuhigter Bereich']], when: d => has(get(d, 'ort.tempo')) },
        { k: 'ort.fahrstreifen', t: 'number', l: 'Fahrstreifen je Richtung', q: [1, 2], w: 'half', min: 1, max: 6, step: 1 },
        { k: 'ort.trennung', t: 'choice', l: 'Trennung der Fahrtrichtungen', o: [['keine', 'keine Markierung'], ['leitlinie', 'unterbrochene Leitlinie'], ['mittellinie', 'durchgezogene Linie'], ['doppel', 'doppelte durchgezogene Linie'], ['mittelstreifen', 'baulicher Mittelstreifen']] },
        { k: 'ort.parkordnung', t: 'choice', l: 'Parken am Fahrbahnrand', o: [['laengs', 'Längsparken'], ['quer', 'Querparken'], ['schraeg', 'Schrägparken'], ['bucht', 'Parkbuchten'], ['verbot', 'Parkverbot']] },
        { k: 'ort.verlauf', t: 'choice', l: 'Streckenverlauf', w: 'half', o: [['gerade', 'gerade'], ['links', 'Linkskurve'], ['rechts', 'Rechtskurve'], ['kreuzung', 'Kreuzung / Einmündung']] },
        { k: 'ort.steigung', t: 'choice', l: 'Höhenprofil', w: 'half', o: [['eben', 'eben'], ['gefaelle', 'Gefälle'], ['steigung', 'Steigung']] },
        { k: 'ort.fahrtrichtung', t: 'text', l: 'Bezugs-Fahrtrichtung', pre: 'bezogen auf die Fahrtrichtung', ph: 'Burgsteinfurt' },
        { k: 'ort.besonderheiten', t: 'multi', l: 'Besonderheiten', o: [['engstelle', 'Engstelle'], ['baustelle', 'Arbeitsstelle'], ['kuppe', 'Kuppe'], ['bushalt', 'Bushaltestelle'], ['fgue', 'Fußgängerüberweg'], ['radweg', 'Radverkehrsanlage'], ['einbahn', 'Einbahnstraße'], ['spielstr', 'Verkehrsberuhigter Bereich']] }
      ]
    },
    {
      id: 'verhaeltnisse', phase: 'Unfallort', title: 'Licht & Wetter', lead: 'Was du bei der Aufnahme feststellst – ankreuzen. Daraus entsteht ein zusammenhängender Absatz in 2.1.', gen: ['2.1'],
      fields: [
        { k: 'ort.verhBezug', t: 'choice', l: 'Die Angaben gelten …', o: [['aufnahme', 'bei der Unfallaufnahme'], ['beide', 'zur Unfallzeit und bei der Aufnahme']], h: 'Bei bekannter Unfallzeit: Waren die Verhältnisse damals dieselben?', when: d => get(d, 'zeit.art') === 'zeitpunkt' },
        { t: 'preset', l: d => `Schnellwahl – Licht passend zu ${aufnahmeZeit(d) ? aufnahmeZeit(d) + ' Uhr' : 'jetzt'}`, o: d => C.verhSchnellwahl(C.lichtVorschlag(get(d, 'einsatz.datum'), aufnahmeZeit(d))) },
        ...C.verhFelder('wetter')
      ]
    },
    {
      id: 'fahrbahnzustand', phase: 'Unfallort', title: d => (istStrasse(d) ? 'Zustand der Fahrbahn' : 'Zustand der Verkehrsfläche'), lead: 'Belag, Nässe, Glätte, Verschmutzung, Schäden und Markierungen', gen: ['2.1'],
      fields: C.verhFelder('fahrbahn')
    },
    {
      id: 'sichtverkehr', phase: 'Unfallort', title: 'Sicht & Verkehr', lead: 'Sichtverhältnisse und Verkehrslage bei der Aufnahme', gen: ['2.1'],
      fields: C.verhFelder('sicht')
    },

    /* ---------- Phase 4: Schaden ---------- */
    {
      id: 'ub02', phase: 'Schaden', title: d => (istFahrzeug(d) ? 'Beschädigtes Fahrzeug (UB 02)' : 'Beschädigte Sache'), lead: d => (istFahrzeug(d) ? 'Art, Marke, Farbe und Kennzeichen' : 'Was genau wurde beschädigt?'), gen: d => (istFahrzeug(d) ? ['2.3'] : ['2.5']),
      fields: [
        { k: 'ub02.sache', t: 'text', l: 'Was wurde beschädigt?', pre: 'Bei der beschädigten Sache handelt es sich um', ph: 'einen Gartenzaun aus Holz (Grundstück Bahnhofstraße 12)', h: 'Mit Artikel im Akkusativ („einen …“, „ein …“, „eine …“) – so passt es auch in den Hergang.', sugg: [['Zaun', 'einen Zaun '], ['Poller', 'einen Poller '], ['Verkehrszeichen', 'ein Verkehrszeichen '], ['Laterne', 'eine Straßenlaterne '], ['Mauer', 'eine Mauer ']], when: d => !istFahrzeug(d) },
        { k: 'ub02.fz', t: 'vehicle', l: 'Fahrzeug UB 02', when: istFahrzeug }
      ]
    },
    {
      id: 'park', phase: 'Schaden', title: 'Wie war das Fahrzeug abgestellt?', lead: 'Fragebogen Anlage 2, Fragen 5–7', gen: ['2.3'], when: geparkt,
      fields: [
        { k: 'ub02.park.ordnung', t: 'choice', l: 'Parkposition', o: [['laengs', 'längs am Fahrbahnrand'], ['quer', 'quer'], ['schraeg', 'schräg'], ['bucht', 'in einer Parkbucht'], ['stellplatz', 'auf einem markierten Stellplatz'], ['frei', 'frei auf der Fläche']] },
        { k: 'ub02.park.richtung', t: 'choice', l: 'Eingeparkt', w: 'half', o: [['vorwaerts', 'vorwärts'], ['rueckwaerts', 'rückwärts']] },
        { k: 'ub02.park.seite', t: 'choice', l: 'Fahrbahnseite', w: 'half', o: [['rechts', 'rechter Fahrbahnrand'], ['links', 'linker Fahrbahnrand']], when: istStrasse },
        { k: 'ub02.park.abgestelltVon', t: 'choice', l: 'Wer hat das Fahrzeug abgestellt?', o: d => [['gesch', erreicht(d) ? 'Geschädigte/r selbst' : 'Halter/in selbst'], ['andere', 'Eine andere Person'], ...(erreicht(d) ? [] : [['unbekannt', 'Unbekannt']])] },
        { k: 'ub02.park.fahrer', t: 'person', l: 'Person, die das Fahrzeug abgestellt hat', fields: ['geschlecht', 'nachname', 'vorname', 'tel'], when: d => get(d, 'ub02.park.abgestelltVon') === 'andere' },
        { k: 'ub02.park.beladen', t: 'yn', l: 'War das Fahrzeug beladen oder besetzt?', w: 'half' },
        { k: 'ub02.park.beladenText', t: 'text', l: 'Womit / mit wem?', pre: 'Das Fahrzeug war', ph: 'mit Einkäufen beladen', sugg: [['Einkäufe', 'mit Einkäufen beladen'], ['Person', 'mit einer Person besetzt'], ['Werkzeug', 'mit Werkzeug beladen']], when: d => get(d, 'ub02.park.beladen') === 'ja' }
      ]
    },
    {
      id: 'fahrt', phase: 'Schaden', title: 'Fahrvorgang', lead: 'Was tat das beschädigte Fahrzeug gerade?', gen: ['2.3'], when: fahrend,
      fields: [
        { k: 'ub02.fahrt.vorgang', t: 'choice', l: 'Vorgang', o: [['geradeaus', 'Geradeausfahrt'], ['warten', 'Warten (Ampel, Stau)'], ['abbiegen', 'Abbiegen'], ['ueberholen', 'Überholen / Vorbeifahren'], ['einparken', 'Einparken'], ['ausparken', 'Ausparken'], ['kreisverkehr', 'Kreisverkehr']] },
        { k: 'ub02.fahrt.richtung', t: 'text', l: 'Fahrtrichtung', pre: 'in Fahrtrichtung', ph: 'Emsdetten' },
        { k: 'ub02.fahrt.tempo', t: 'number', l: 'Geschwindigkeit ca. (km/h)', w: 'half', q: [0, 10, 30, 50], min: 0, max: 200, step: 5, when: d => get(d, 'ub02.fahrt.vorgang') !== 'warten' },
        { k: 'ub02.fahrt.text', t: 'area', l: 'Kurzbeschreibung des Vorgangs (ganze Sätze, Präteritum)', ph: 'Das Kraftrad wartete an der roten Ampel, als ein nachfolgender Pkw auffuhr.', rows: 3 }
      ]
    },
    {
      id: 'teile02', phase: 'Schaden', title: 'Schadensbild', lead: 'Welche Fahrzeugteile sind beschädigt? Antippen – danach erscheinen die Details je Teil.', gen: ['2.3'], when: istFahrzeug,
      fields: [{ k: 'ub02.teile', t: 'parts', l: 'Beschädigte Fahrzeugteile' }]
    },
    {
      id: 'sache02', phase: 'Schaden', title: 'Schadensbild an der Sache', lead: 'Wie sieht der Schaden aus?', gen: ['2.5'], when: d => !istFahrzeug(d),
      fields: [
        { k: 'ub02.sacheSchaden', t: 'area', rows: 2, l: 'Wie sieht die Beschädigung aus?', pre: 'An der Sache', ph: 'waren zwei Zaunfelder eingedrückt und ein Pfosten geknickt; die Anstoßhöhe lag bei ca. 30 bis 70 cm' },
        { k: 'ub02.sacheFremdlack', t: 'yn', l: 'Fremdlack oder Fremdmaterial an der Anstoßstelle?' },
        { k: 'ub02.sacheFarbe', t: 'text', l: 'Welches Fremdmaterial?', pre: 'An der Anstoßstelle fand sich', ph: 'silberner Lackabrieb', sugg: [['schwarzer Lack', 'schwarzer Lackabrieb'], ['weißer Lack', 'weißer Lackabrieb'], ['silberner Lack', 'silberner Lackabrieb'], ['Kunststoff', 'schwarzer Kunststoffabrieb']], when: d => get(d, 'ub02.sacheFremdlack') === 'ja' },
        { k: 'ub02.sacheEigentuemer', t: 'text', l: 'Wem gehört die Sache?', pre: 'Eigentümer bzw. zuständig ist', ph: 'die Stadt Steinfurt', sugg: [['Kommune', 'die Stadt bzw. Gemeinde '], ['Kreis', 'der Kreis als Straßenbaulastträger'], ['Straßen.NRW', 'der Landesbetrieb Straßen.NRW']], when: d => !has(get(d, 'gesch.firma')) }
      ]
    },
    {
      id: 'abschluss02', phase: 'Schaden', title: 'Schadenshöhe & Verbleib', lead: 'Zahlen, Altschäden und ob noch mehr beschädigt wurde', gen: d => (istFahrzeug(d) ? ['2.3'] : ['2.5']),
      fields: [
        { k: 'ub02.wert', t: 'euro', l: 'Geschätzte Schadenshöhe (€)', q: [300, 500, 1000, 1500, 2500, 5000], step: 100, min: 0, h: `Ab ca. ${C.euro(C.WERTGRENZE)} gilt ein Schaden als bedeutend (${C.WERTGRENZE_QUELLE}; je nach Gericht 1.500 bis 2.500 €).` },
        { k: 'ub02.verdeckt', t: 'yn', l: 'Hinweis auf mögliche verdeckte Schäden aufnehmen?', h: '„Aufgrund der festgestellten äußeren Beschädigungen können verdeckte Schäden … nicht ausgeschlossen werden.“', when: istFahrzeug },
        { k: 'ub02.fahrbereit', t: 'yn', l: 'Fahrzeug fahrbereit und verkehrssicher?', w: 'half', when: istFahrzeug },
        { k: 'ub02.verbleib', t: 'choice', l: 'Verbleib des Fahrzeugs', o: [['vorort', 'verblieb vor Ort'], ['gefahren', 'weitergenutzt'], ['abgeschleppt', 'abgeschleppt']], when: istFahrzeug },
        { k: 'ub02.altschaden', t: 'choice', l: 'Altschäden am Fahrzeug insgesamt?', o: [['nein', 'keine erkennbar'], ['ja', 'ja, abgrenzbar'], ['unklar', 'nicht sicher abgrenzbar']], when: istFahrzeug },
        { k: 'ub02.altschadenText', t: 'text', l: 'Welche Altschäden?', pre: d => (get(d, 'ub02.altschaden') === 'ja' ? 'Als Altschäden erkennbar waren' : 'Als mögliche Altschäden in Betracht kommen'), ph: 'ältere, korrodierte Kratzer an der Heckschürze rechts', when: d => ['ja', 'unklar'].includes(get(d, 'ub02.altschaden')) },
        { k: 'ub02.weitere', t: 'yn', l: 'Wurden weitere Fahrzeuge oder Sachen beschädigt?', h: 'z. B. ein daneben geparktes Fahrzeug mit korrespondierendem Schaden' }
      ]
    },
    {
      id: 'weitere', phase: 'Schaden', title: 'Weitere Schäden', lead: 'Jedes weitere beschädigte Fahrzeug bzw. jede Sache erhält eine eigene Ordnungsnummer (UB 03 …).', gen: ['2.3', '2.5'], when: d => get(d, 'ub02.weitere') === 'ja',
      fields: [{
        k: 'weitere', t: 'list', l: 'Weitere Schäden', item: (it, i) => 'UB ' + String(i + 3).padStart(2, '0'), add: 'Weiteren Schaden hinzufügen', max: 6, min1: true,
        sub: [
          { k: 'typ', t: 'choice', l: 'Was wurde beschädigt?', o: [['fz', 'Ein Fahrzeug'], ['sache', 'Eine Sache']] },
          { k: 'fz', t: 'vehicle', l: 'Fahrzeug', when: (d, it) => it.typ !== 'sache' },
          { k: 'sache', t: 'text', l: 'Welche Sache?', pre: 'Zudem beschädigte der Verursacher', ph: 'einen Poller vor dem Haus Nr. 14', h: 'Mit Artikel im Akkusativ („einen …“).', when: (d, it) => it.typ === 'sache' },
          { k: 'halter', t: 'person', l: (d, it) => (it.typ === 'sache' ? 'Eigentümer/in' : 'Halter/in'), fields: ['geschlecht', 'nachname', 'vorname', 'anschrift', 'tel'] },
          { k: 'schaden', t: 'area', rows: 2, l: 'Beschädigungen (ganze Sätze, Präteritum)', ph: (d, it) => (it.typ === 'sache' ? 'Der Poller war in ca. 40 cm Höhe verschrammt.' : 'An der Heckschürze rechts befanden sich frische Kratzspuren in ca. 50 cm Höhe.') },
          { k: 'wert', t: 'euro', l: 'Geschätzter Schaden (€)', q: [300, 500, 1000, 2000], step: 100, min: 0 },
          { k: 'info', t: 'choice', l: 'Benachrichtigt?', o: [['vorort', 'vor Ort informiert'], ['nachricht', 'Nachricht hinterlassen'], ['offen', 'noch offen']] }
        ]
      }]
    },

    /* ---------- Phase 5: Spuren ---------- */
    {
      id: 'spurenfz', phase: 'Spuren', title: 'Spurensicherung am Fahrzeug', lead: 'Was wurde am beschädigten Fahrzeug gesichert?', gen: ['2.3'], when: istFahrzeug,
      fields: [
        { t: 'info', text: 'Spurenkatalog: Die Spurfix-Folie dient nur der optischen Vorauswertung (Mikrospuren auf dem Lack). Für ein gerichtsverwertbares LKA-Gutachten Lackproben immer durch Schneiden oder Ausheben bis zum Träger gewinnen – nicht schaben, nicht auf Folie. Zwei bis drei kleine Folien (10 cm) an markanten Berührungspunkten reichen; nur den Beschriftungsstreifen beschriften.' },
        { k: 'spuren.fz.spurfix', t: 'yn', l: 'Spurensicherungsfolie (Spurfix) aufgebracht?' },
        { k: 'spuren.fz.spurfixAnzahl', t: 'number', l: 'Anzahl der Folien', q: [1, 2, 3], w: 'half', min: 1, max: 20, step: 1, when: d => get(d, 'spuren.fz.spurfix') === 'ja' },
        { k: 'spuren.fz.spurfixDoku', t: 'yn', l: 'Folien nummeriert, Klebestellen beschrieben und fotografiert?', when: d => get(d, 'spuren.fz.spurfix') === 'ja' },
        { k: 'spuren.fz.lackprobe', t: 'yn', l: 'Fremdlackanriebe oder -splitter gesondert gesichert?', h: 'Pergamintüte / Spurensicherungsbeutel, durch Schneiden oder Ausheben' },
        { k: 'spuren.fz.lackprobeArt', t: 'choice', l: 'Gewonnen durch', w: 'half', o: [['schneiden', 'Schneiden / Ausheben'], ['abnehmen', 'Abnehmen loser Splitter']], when: d => get(d, 'spuren.fz.lackprobe') === 'ja' },
        { k: 'spuren.fz.eigenlack', t: 'yn', l: 'Vergleichsprobe des Eigenlacks gesichert?', w: 'half', when: d => get(d, 'spuren.fz.lackprobe') === 'ja' },
        { k: 'spuren.fz.fremdteile', t: 'yn', l: 'Fremdteile des Verursacherfahrzeugs aufgefunden?', h: 'z. B. Spiegelglas, Blinkerglas, Zierleiste, Stoßfängerfragment' },
        { k: 'spuren.fz.fremdteileText', t: 'text', l: 'Welche Teile, wo?', pre: 'Folgende Fremdteile wurden aufgefunden:', ph: 'ein schwarzes Spiegelgehäuse aus Kunststoff neben dem Vorderrad links', when: d => get(d, 'spuren.fz.fremdteile') === 'ja' },
        { k: 'spuren.fz.fremdteileSicher', t: 'yn', l: 'Fremdteile sichergestellt?', w: 'half', when: d => get(d, 'spuren.fz.fremdteile') === 'ja' },
        { k: 'spuren.fz.fotosMassstab', t: 'yn', l: 'Beschädigungen mit Maßstab fotografiert (Anstoßhöhe)?' },
        { k: 'spuren.fz.mikroskop', t: 'yn', l: 'Optische Vorauswertung (Handmikroskop) durchgeführt?', w: 'half' }
      ]
    },
    {
      id: 'spurenort', phase: 'Spuren', title: 'Spuren am Unfallort', lead: 'Fahrbahn, Umfeld und sonstige Gegenstände', gen: ['2.2', '2.5'],
      fields: [
        { k: 'spuren.fahrbahn.vorhanden', t: 'yn', l: d => (istStrasse(d) ? 'Spuren auf der Fahrbahn oder im Umfeld festgestellt?' : 'Spuren auf der Fläche oder im Umfeld festgestellt?') },
        { k: 'spuren.fahrbahn.arten', t: 'multi', l: 'Art der Spuren', o: [['splitter', 'Glas-/Kunststoffsplitter'], ['teile', 'Fahrzeugteile'], ['lack', 'Lackpartikel'], ['reifen', 'Reifen-/Rangierspuren'], ['fluessig', 'Flüssigkeiten'], ['schmutz', 'Schmutzabwurf'], ['kratz', 'Kratzspuren am Boden']], when: d => get(d, 'spuren.fahrbahn.vorhanden') === 'ja' },
        { k: 'spuren.fahrbahn.text', t: 'text', l: 'Wo genau?', pre: 'Die Spuren befanden sich', ph: 'ca. 0,5 m neben dem Vorderrad links, verteilt auf ca. 1 m²', when: d => get(d, 'spuren.fahrbahn.vorhanden') === 'ja' },
        { k: 'spuren.fahrbahn.gesichert', t: 'yn', l: 'Spuren fotografiert und, soweit möglich, gesichert?', w: 'half', when: d => get(d, 'spuren.fahrbahn.vorhanden') === 'ja' },
        { k: 'spuren.sonst.vorhanden', t: 'yn', l: 'Spuren an sonstigen Gegenständen (Poller, Zaun, Verkehrszeichen)?' },
        { k: 'spuren.sonst.text', t: 'text', l: 'Woran?', pre: 'Weitere Spuren fanden sich an', ph: 'einem Poller vor Haus Nr. 14 (schwarzer Lackabrieb in 35 bis 45 cm Höhe)', h: 'Dativ: „an einem Poller“, „an der Hauswand“.', when: d => get(d, 'spuren.sonst.vorhanden') === 'ja' }
      ]
    },

    /* ---------- Phase 6: Zeugen & Umfeld ---------- */
    {
      id: 'zeugen', phase: 'Zeugen', title: 'Zeugen', lead: 'Alle Zeugen mit Personalien erfassen – Knallzeugen werden als solche kenntlich gemacht.', gen: ['3.2'],
      fields: [
        { k: 'zg.vorhanden', t: 'yn', l: 'Gibt es Zeugen?' },
        {
          k: 'zeugen', t: 'list', l: 'Zeugen', item: (it, i) => (ZG(it) === 'w' ? 'Zeugin ' : 'Zeuge ') + 'Z ' + N2(i) + (it.p && it.p.nachname ? ' · ' + it.p.nachname : ''), add: 'Weitere Person hinzufügen', max: 8, min1: true, when: zeugenJa,
          sub: [
            { k: 'p', t: 'person', l: 'Personalien', fields: PERSON_FIELDS },
            { k: 'mitteiler', t: 'yn', l: 'Hat diese Person die Polizei verständigt?', w: 'half', when: d => get(d, 'einsatz.mitteiler') === 'zeuge' },
            { k: 'art', t: 'choice', l: 'Was hat die Person wahrgenommen?', o: [['sicht', 'Unfall gesehen'], ['knall', 'Nur gehört (Knallzeuge)'], ['nachher', 'Nur nachträgliche Feststellung']] },
            { k: 'standort', t: 'text', l: 'Wo war die Person?', pre: (d, it) => 'Zum Unfallzeitpunkt befand ' + erL(ZG(it)) + ' sich', ph: 'auf dem Balkon im 2. OG des Hauses Nr. 14', sugg: [['Balkon', 'auf dem Balkon '], ['Fenster', 'am Fenster '], ['Gehweg', 'auf dem Gehweg '], ['Parkplatz', 'auf dem Parkplatz ']], when: (d, it) => it.art !== 'nachher' },
            { k: 'entfernung', t: 'number', l: 'Entfernung ca. (m)', q: [5, 10, 20, 50], w: 'half', min: 0, max: 2000, step: 5, when: (d, it) => it.art !== 'nachher' },
            { k: 'sicht', t: 'choice', l: 'Sicht auf die Unfallstelle', w: 'half', o: [['frei', 'frei'], ['eingeschraenkt', 'eingeschränkt']], when: (d, it) => it.art === 'sicht' },
            { k: 'belehrt', t: 'yn', l: 'Zeugenschaftlich belehrt?', w: 'half' },
            { k: 'belehrtVon', t: 'crewpick', l: 'Belehrt durch', w: 'half', when: (d, it) => it.belehrt === 'ja' },
            { k: 'gegen', t: 'choice', l: 'Angaben gemacht gegenüber', o: GEGEN, when: (d, it) => it.belehrt === 'ja' && has(it.belehrtVon) && crewN(d) > 1 },
            { k: 'angaben', t: 'area', l: 'Was hat die Person geschildert? (indirekte Rede)', pre: (d, it) => (root.WVUF ? root.WVUF.zeugeIntro(d, arr(get(d, 'zeugen')).indexOf(it)) : ER(ZG(it)) + ' gab sinngemäß an:'), ph: (d, it) => (it.art === 'nachher' ? ER(ZG(it)) + ' sei gegen 13:00 Uhr am Fahrzeug vorbeigegangen und habe frische Kratzer an der Fahrertür bemerkt.' : ER(ZG(it)) + ' habe gegen 14:10 Uhr einen lauten Knall gehört und daraufhin gesehen, wie ein roter Kleinwagen davongefahren sei.'), lint: 'konj', rows: 4 },
            ...bemFelder('bem', (d, it) => it.angaben, (d, it) => it.art === 'sicht' || it.art === 'knall'),
            { k: 'pb', t: 'multi', l: 'Personenbeschreibung übernehmen', o: d => beschrOpt(d, 'pb'), when: (d, it) => it.art !== 'nachher' && beschrOpt(d, 'pb').length > 0 },
            { k: 'fz', t: 'multi', l: 'Fahrzeugbeschreibung übernehmen', o: d => beschrOpt(d, 'fz'), when: (d, it) => it.art !== 'nachher' && beschrOpt(d, 'fz').length > 0 },
            { t: 'aktion', l: 'Beschreibung aufnehmen', when: (d, it) => it.art !== 'nachher', o: (d, it, base) => beschrAktion(zName(it), base + '.', { pb: arr(it && it.pb), fz: arr(it && it.fz) }) },
            { k: 'wiedererkennen', t: 'choice', l: 'Würde die Person Fahrer oder Fahrzeug wiedererkennen?', w: 'half', o: [['ja', 'Ja'], ['evtl', 'Eventuell'], ['nein', 'Nein']], when: (d, it) => it.art !== 'nachher' && !pbWlv(d, it.pb) },
            { k: 'medien', t: 'yn', l: 'Hat die Person Fotos oder Videos gemacht?', w: 'half' },
            { k: 'medienGesichert', t: 'yn', l: 'Aufnahmen übernommen und gesichert?', w: 'half', when: (d, it) => it.medien === 'ja' },
            { k: 'erreichbar', t: 'choice', l: 'Erreichbarkeit', o: [['vorort', 'vor Ort angetroffen'], ['telefon', 'nur telefonisch'], ['spaeter', 'nachträglich zu kontaktieren']] }
          ]
        }
      ]
    },
    {
      id: 'umfeld', phase: 'Zeugen', title: 'Umfeld: Kameras, Zeugensuche, Dritte', lead: 'DA 3.1: Unfallörtlichkeit auf Kameraüberwachung prüfen und Videoaufnahmen sichern.', gen: ['3.3', '5.1'],
      fields: [
        { k: 'massnahmen.kamera', t: 'yn', l: 'Unfallörtlichkeit auf Kameraüberwachung geprüft?', h: 'Anliegende Firmen, Tankstellen, Haltestellen, Parkhäuser, Dashcams' },
        { k: 'massnahmen.kameraErgebnis', t: 'choice', l: 'Ergebnis', o: [['keine', 'Keine Kamera vorhanden'], ['vorhanden', 'Kamera vorhanden, Sicherung veranlasst'], ['gesichert', 'Aufzeichnung gesichert'], ['angefragt', 'Anfrage läuft']], when: d => get(d, 'massnahmen.kamera') === 'ja' },
        { k: 'massnahmen.kameraText', t: 'text', l: 'Kamera und Ansprechpartner', pre: 'Kamera / Ansprechpartner:', ph: 'Tankstelle Ecke Lindenstraße, Herr M., Speicherdauer 72 Stunden', when: d => get(d, 'massnahmen.kamera') === 'ja' && get(d, 'massnahmen.kameraErgebnis') !== 'keine' },
        { k: 'massnahmen.zeugensuche', t: 'yn', l: 'Aktiv nach (weiteren) Zeugen gesucht?' },
        { k: 'massnahmen.zeugensucheArt', t: 'multi', l: 'Wie?', o: [['anwohner', 'Anwohnerbefragung'], ['umfeld', 'Umfeld / Geschäfte'], ['zettel', 'Zeugenaufruf hinterlassen'], ['nachbarfz', 'Nachbarfahrzeuge geprüft']], when: d => get(d, 'massnahmen.zeugensuche') === 'ja' },
        { k: 'massnahmen.zeugensucheErgebnis', t: 'choice', l: 'Ergebnis', w: 'half', o: [['keine', 'ohne Ergebnis'], ['hinweise', 'mit Hinweisen']], when: d => get(d, 'massnahmen.zeugensuche') === 'ja' },
        { k: 'dritte.vorhanden', t: 'yn', l: 'Angaben Dritter (Anwohner, Marktleitung, Angehörige – keine Unfallzeugen)?' },
        { k: 'dritte.text', t: 'area', l: 'Wer hat was mitgeteilt? (ganze Sätze)', ph: 'Der Marktleiter teilte mit, die Parkplatzkamera erfasse nur die Einfahrt; die Aufzeichnung werde 72 Stunden gespeichert.', rows: 3, when: d => get(d, 'dritte.vorhanden') === 'ja' }
      ]
    },

    /* ---------- Phase 7: Verursacher ---------- */
    {
      id: 'taeter', phase: 'Verursacher', title: 'Hinweise auf den Verursacher', when: d => get(d, 'taeter.hinweise') !== 'nein' || zeugenJa(d) || get(d, 'massnahmen.zeugensucheErgebnis') === 'hinweise' || get(d, 'dritte.vorhanden') === 'ja', lead: d => (zeugenJa(d) && !hinweise(d) ? 'Du hast Zeugen erfasst – haben sich daraus Hinweise ergeben?' : 'Stand jetzt – lässt sich jederzeit ändern.'), gen: ['4.1'],
      fields: [
        { k: 'taeter.hinweise', t: 'yn', l: 'Gibt es Hinweise auf den Verursacher?' },
        { k: 'taeter.quelle', t: 'multi', l: 'Woher stammen die Hinweise? (Mehrfachauswahl)', o: [['zeuge', 'Zeugen'], ['zettel', 'Zettel am Fahrzeug'], ['kamera', 'Video / Dashcam'], ['teile', 'Fahrzeugteile'], ['gesch', 'Geschädigte/r'], ['spuren', 'Spurenbild'], ['selbst', 'Selbstmeldung']], when: hinweise },
        { t: 'info', when: d => !hinweise(d) && has(get(d, 'taeter.hinweise')), text: 'Ohne Hinweise bleiben Zeugensuche, Kameraprüfung und Spurensicherung die wichtigsten Ermittlungsansätze – sie stehen sonst in den offenen Punkten.' }
      ]
    },
    {
      id: 'taeterfz', phase: 'Verursacher', title: 'Verursacherfahrzeug (UB 01)', lead: 'Was ist über das flüchtige Fahrzeug bekannt?', gen: ['4.1'], when: hinweise,
      fields: [
        fzAusBeschr,
        { k: 'taeter.fz', t: 'vehicle', l: 'Flüchtiges Fahrzeug', fragment: true },
        { k: 'taeter.fz.besonderheiten', t: 'text', l: 'Besonderheiten', pre: 'Besonderheiten am Fahrzeug:', ph: 'Fahrradträger am Heck, Aufschrift „Muster GmbH“ auf der Heckscheibe' },
        { k: 'taeter.fz.fluchtrichtung', t: 'text', l: 'Fluchtrichtung', pre: 'Das Fahrzeug entfernte sich', ph: 'in Richtung Innenstadt', sugg: [['Richtung …', 'in Richtung '], ['unbekannt', 'in unbekannte Richtung']] },
        { k: 'taeter.fz.schadenTeile', t: 'parts', nurOrt: true, l: 'Wo soll das flüchtige Fahrzeug beschädigt sein?', h: 'Nach den Hinweisen und dem Schadensbild – für Fahndung und Weitergabe. Höhe und Fremdlack kommen aus dem Schadensbild dazu.' }
      ]
    },
    {
      id: 'taeterperson', phase: 'Verursacher', title: 'Personen & Verhalten', lead: 'Fragebogen Anlage 2 – Fragen zum Unfallflüchtigen', gen: ['deutung', 'bemerken'], when: hinweise,
      fields: [
        { k: 'taeter.personen.anzahl', t: 'number', l: 'Personen im Fahrzeug', q: [1, 2, 3], w: 'half', min: 1, max: 9, step: 1 },
        { k: 'taeter.personen.fahrer', t: 'choice', l: 'Am Steuer saß', w: 'half', o: [['m', 'ein Mann'], ['w', 'eine Frau'], ['u', 'nicht sicher']] },
        { t: 'aktion', qid: 'tp', l: 'Ausführlich beschreiben', h: 'Öffnet einen Nebenstrang (oben blau). „Zurück zur Unfallaufnahme“ bringt dich von dort wieder genau hierher; bei den Zeugen übernimmst du die Beschreibung mit einem Tipp.', o: d => [['pb', 'Personenbeschreibung', beschrOpt(d, 'pb').length ? 'ansehen und ergänzen' : 'mit Wahllichtbildvorlage', { da: beschrOpt(d, 'pb').length > 0 }], ['fz', 'Fahrzeugbeschreibung', beschrOpt(d, 'fz').length ? 'ansehen und ergänzen' : 'Marke, Aufbau, Besonderheiten', { da: beschrOpt(d, 'fz').length > 0 }]] },
        { k: 'taeter.personen.beschreibung', t: 'text', l: 'Oder kurz: Wie sah die Person am Steuer aus?', pre: d => fahrerNom(d) + ' wurde beschrieben als', ph: 'ca. 60 Jahre alt, schlank, mit kurzen grauen Haaren und Brille', when: d => !beschrOpt(d, 'pb').length },
        { k: 'taeter.personen.wiedererkennen', t: 'choice', l: d => 'Würde ' + fahrerKl(d) + ' wiedererkannt?', w: 'half', o: [['ja', 'Ja'], ['evtl', 'Eventuell'], ['nein', 'Nein']], when: d => !beschrOpt(d, 'pb').length },
        { k: 'taeter.verhalten.angehalten', t: 'yn', l: d => 'Hat ' + fahrerKl(d) + ' nach dem Anstoß angehalten?', o: JNU },
        { k: 'taeter.verhalten.ausgestiegen', t: 'yn', l: d => 'Ist ' + fahrerEr(d) + ' ausgestiegen und hat den Schaden angesehen?', o: JNU, when: d => get(d, 'taeter.verhalten.angehalten') === 'ja' },
        { k: 'taeter.verhalten.wartezeit', t: 'number', l: 'Wartezeit vor Ort (Minuten)', q: [0, 1, 5, 10, 30], w: 'half', min: 0, max: 600, step: 1, when: d => get(d, 'taeter.verhalten.angehalten') === 'ja' },
        { k: 'taeter.verhalten.aufgefordert', t: 'yn', l: d => 'Wurde ' + fahrerEr(d) + ' aufgefordert, am Unfallort zu bleiben?', o: JNU },
        { k: 'taeter.verhalten.aufgefordertVon', t: 'text', l: 'Von wem?', pre: 'Die Aufforderung erfolgte durch', ph: d => geschAkk(d), sugg: d => [['Geschädigte/r', geschAkk(d)], ['Zeuge', 'einen Zeugen'], ['Zeugin', 'eine Zeugin']], when: d => get(d, 'taeter.verhalten.aufgefordert') === 'ja' },
        { k: 'taeter.verhalten.zettel', t: 'yn', l: 'Wurde ein Zettel mit Kontaktdaten hinterlassen?', o: JNU, when: istFahrzeug },
        { k: 'taeter.verhalten.zettelText', t: 'text', l: 'Was stand auf dem Zettel?', pre: 'Auf dem Zettel war vermerkt:', ph: 'lediglich ein Vorname und eine unvollständige Telefonnummer', when: d => get(d, 'taeter.verhalten.zettel') === 'ja' },
        { k: 'taeter.verhalten.geraeusch', t: 'yn', l: d => 'War der Anstoß so deutlich, dass ' + fahrerKl(d) + ' ihn bemerken musste?', o: JNU },
        { k: 'taeter.verhalten.tempo', t: 'number', l: 'Geschätzte Geschwindigkeit (km/h)', q: [5, 10, 20, 30, 50], w: 'half', min: 0, max: 200, step: 5 },
        { k: 'taeter.verhalten.alkohol', t: 'yn', l: 'Anzeichen für Alkohol- oder Drogeneinfluss?', o: JNU, w: 'half' },
        { k: 'taeter.verhalten.alkoholText', t: 'text', l: 'Woran bemerkt?', pre: 'Dies zeigte sich an', ph: 'einem unsicheren Gang und einer verwaschenen Aussprache', join: ' und ', sugg: [['unsicherer Gang', 'einem unsicheren Gang'], ['Aussprache', 'einer verwaschenen Aussprache'], ['Alkoholgeruch', 'deutlichem Alkoholgeruch']], when: d => get(d, 'taeter.verhalten.alkohol') === 'ja' }
      ]
    },
    {
      id: 'ermittlung', phase: 'Verursacher', title: 'Fahndung & Halterabfrage', lead: 'DA 3.1: Fahndung einleiten, Halteranschrift unverzüglich aufsuchen (lassen).', gen: ['mass'], when: hinweise,
      fields: [
        { k: 'taeter.ermittlung.fahndung', t: 'yn', l: 'Fahndung eingeleitet?' },
        { k: 'taeter.ermittlung.fahndungArt', t: 'multi', l: 'Art', o: [['nah', 'Nahbereichsfahndung'], ['funk', 'Funkfahndung über die Leitstelle'], ['sach', 'Sachfahndung (INPOL)']], when: d => get(d, 'taeter.ermittlung.fahndung') === 'ja' },
        { k: 'taeter.ermittlung.halterabfrage', t: 'yn', l: 'Halterabfrage zum Kennzeichen durchgeführt?', when: d => has(get(d, 'taeter.fz.kz')) },
        { k: 'taeter.ermittlung.halterErgebnis', t: 'choice', l: 'Ergebnis', o: [['treffer', 'Halter ermittelt'], ['passt', 'Halter ermittelt, Fahrzeug passt zur Beschreibung'], ['passtnicht', 'Fahrzeug passt nicht zur Beschreibung'], ['kein', 'Kein Treffer / Fragment zu unvollständig']], when: d => get(d, 'taeter.ermittlung.halterabfrage') === 'ja' },
        { k: 'taeter.ermittlung.text', t: 'area', l: 'Weitere Ermittlungen (optional, ganze Sätze, Präteritum)', ph: 'Die Nahbereichsfahndung im Umkreis von ca. 2 km verlief ergebnislos.', rows: 2 }
      ]
    },
    /* ---------- Halteranschrift: im Anschluss an die Aufnahme – selbst oder durch eine andere Besatzung ---------- */
    {
      id: 'halter', phase: 'Halteranschrift', title: 'Ermittlungen an der Halteranschrift', gen: ['halter', 'fz'], when: hinweise,
      lead: d => (has(get(d, 'taeter.fz.kz')) ? 'Im Anschluss an die Aufnahme: Wer war dort, was wurde angetroffen?' : 'Ohne Kennzeichen gibt es meist keine Halteranschrift – dann bleiben Fahndung, Zeugen und Kameras.'),
      fields: [
        { k: 'taeter.ermittlung.anschrift', t: 'choice', l: 'Ermittlungen an der Halteranschrift', o: [['ja', 'Durchgeführt'], ['spaeter', 'Veranlasst, Ergebnis folgt'], ['nein', 'Nicht möglich / entbehrlich']] },
        { k: 'taeter.ermittlung.durch', t: 'choice', l: 'Wer war dort?', o: [['selbst', 'Wir selbst'], ['andere', 'Andere Besatzung – Ergebnis trage ich hier ein'], ['zuarbeit', 'Andere Besatzung – Zuarbeit liegt bei']], when: anAnschrift },
        { k: 'taeter.ermittlung.durchWer', t: 'text', l: 'Welche Besatzung?', pre: 'Die Ermittlungen führte', post: 'durch.', ph: 'die Besatzung des Streifenwagens Gt 21/05', sugg: [['Streifenwagen …', 'die Besatzung des Streifenwagens ']], when: d => anAnschrift(d) && ['andere', 'zuarbeit'].includes(get(d, 'taeter.ermittlung.durch')) },
        { k: 'taeter.ermittlung.adr', t: 'adresse', l: 'Halteranschrift', when: anAnschrift },
        { k: 'taeter.ermittlung.zeitA', t: 'time', l: 'Uhrzeit (ca.)', w: 'half', q: 'jetzt', when: anschriftHier },
        { k: 'taeter.ermittlung.fzAngetroffen', t: 'yn', l: 'Verursacherfahrzeug dort angetroffen?', when: anschriftHier },
        { k: 'taeter.ermittlung.fzOrt', t: 'text', l: 'Wo stand es?', pre: 'Das Fahrzeug stand', ph: 'auf dem Grundstück vor der Garage', sugg: [['Grundstück', 'auf dem Grundstück vor dem Haus'], ['Garage', 'in der offenen Garage'], ['Straße', 'am Fahrbahnrand vor dem Haus']], when: d => anschriftHier(d) && get(d, 'taeter.ermittlung.fzAngetroffen') === 'ja' },
        { k: 'taeter.ermittlung.fzWarm', t: 'yn', l: 'Motorhaube noch warm?', w: 'half', when: d => anschriftHier(d) && get(d, 'taeter.ermittlung.fzAngetroffen') === 'ja' },
        { t: 'info', when: d => anschriftHier(d) && get(d, 'taeter.ermittlung.fzAngetroffen') === 'ja', text: 'Die Beschädigungen am Fahrzeug erfasst du gleich wie beim beschädigten Fahrzeug – mit Höhe, Verlauf und Fremdlack.' },
        { k: 'taeter.ermittlung.halterAngetroffen', t: 'yn', l: 'Halter/in angetroffen?', w: 'half', when: anschriftHier },
        { k: 'taeter.ermittlung.halterText', t: 'area', rows: 2, l: 'Was ergab sich dort? (optional, ganze Sätze)', ph: d => (get(d, 'taeter.ermittlung.halterAngetroffen') === 'nein' ? 'An der Anschrift wurde eine Nachricht mit der Bitte um Rückruf hinterlassen.' : 'Der Halter gab an, das Fahrzeug sei zur Unfallzeit von seinem Sohn genutzt worden.'), when: anschriftHier }
      ]
    },
    {
      id: 'teile01', phase: 'Halteranschrift', title: 'Schadensbild am Verursacherfahrzeug', lead: d => (has(get(d, 'taeter.ermittlung.fzOrt')) ? 'Das Fahrzeug stand ' + C.slot(get(d, 'taeter.ermittlung.fzOrt')) + ' – Beschädigungen wie beim beschädigten Fahrzeug erfassen.' : 'Beschädigungen wie beim beschädigten Fahrzeug erfassen: Teil, Art, Höhe, Verlauf, Fremdlack.'), gen: ['fz', 'deutung'], when: fzAngetroffen,
      fields: [
        { k: 'taeter.teile', t: 'parts', l: 'Beschädigte / spurentragende Fahrzeugteile' },
        { k: 'taeter.ermittlung.schadenKorr', t: 'choice', l: 'Passt das Schadensbild zum beschädigten Fahrzeug?', o: [['ja', 'Ja, in Höhe und Verlauf'], ['teils', 'Teilweise'], ['nein', 'Nein'], ['offen', 'Nicht beurteilbar']] },
        { k: 'taeter.spurfix', t: 'yn', l: 'Spurfix-Folie am Verursacherfahrzeug aufgebracht?', w: 'half' },
        { k: 'taeter.lackprobe', t: 'yn', l: 'Lackprobe (Eigenlack UB 01) gesichert?', w: 'half' },
        { k: 'taeter.fotos', t: 'yn', l: 'Lichtbilder vom Fahrzeug UB 01 gefertigt?', w: 'half' }
      ]
    },
    {
      id: 'fahrer', phase: 'Halteranschrift', title: 'Wer saß am Steuer?', lead: 'Auch bei Selbstmeldung oder Zeugenhinweis – danach folgen Personalien, Belehrung und Verkehrstüchtigkeit.', gen: ['ub', 'halter'], when: hinweise,
      fields: [
        { k: 'taeter.ermittlung.fahrerErmittelt', t: 'yn', l: 'Wurde die Person am Steuer ermittelt?' },
        { k: 'taeter.ermittlung.weg', t: 'choice', l: 'Wie ermittelt?', o: [['anschrift', 'An der Halteranschrift'], ['selbst', 'Selbstmeldung'], ['zeuge', 'Durch Zeugenhinweis'], ['kamera', 'Durch Videoauswertung'], ['sonst', 'Auf anderem Weg']], when: d => get(d, 'taeter.ermittlung.fahrerErmittelt') === 'ja' },
        { k: 'taeter.ermittlung.meldungDatum', t: 'date', l: 'Gemeldet am', w: 'half', q: 'heute', when: d => get(d, 'taeter.ermittlung.weg') === 'selbst' },
        { k: 'taeter.ermittlung.meldungZeit', t: 'time', l: 'um (Uhrzeit)', w: 'half', q: 'jetzt', when: d => get(d, 'taeter.ermittlung.weg') === 'selbst' },
        { k: 'taeter.ermittlung.meldungBei', t: 'text', l: 'Wo bzw. wie?', pre: d => 'Die Person meldete sich', ph: 'persönlich auf der Polizeiwache Steinfurt', sugg: [['Wache', 'persönlich auf der Polizeiwache '], ['Telefon', 'telefonisch bei der Polizei'], ['Notruf', 'über den Notruf 110']], when: d => get(d, 'taeter.ermittlung.weg') === 'selbst' },
        { t: 'info', when: d => get(d, 'taeter.ermittlung.weg') === 'selbst', text: '§ 142 Abs. 4 StGB (tätige Reue): Das Gericht mildert die Strafe oder sieht von ihr ab, wenn die Feststellungen binnen 24 Stunden freiwillig nachträglich ermöglicht werden – nur bei Unfällen außerhalb des fließenden Verkehrs mit ausschließlich nicht bedeutendem Sachschaden. Uhrzeit der Meldung genau festhalten.' },
        // Fahrzeug anderswo vor Augen (Selbstmeldung, Rückkehr, Hinweis) – an der Halteranschrift wird es dort gefragt
        { k: 'taeter.ermittlung.fzAngetroffen', t: 'yn', l: 'Konntest du das Verursacherfahrzeug in Augenschein nehmen?', when: d => !anschriftHier(d) },
        { k: 'taeter.ermittlung.fzOrt', t: 'text', l: 'Wo befand es sich?', pre: 'Das Fahrzeug befand sich', ph: 'auf dem Parkplatz gegenüber der Unfallstelle', sugg: [['Unfallort', 'noch an der Unfallstelle'], ['Wache', 'auf dem Hof der Polizeiwache']], when: d => !anschriftHier(d) && get(d, 'taeter.ermittlung.fzAngetroffen') === 'ja' }
      ]
    },
    {
      id: 'besch', phase: 'Halteranschrift', title: 'Beschuldigte Person (UB 01)', lead: 'Personalien, Belehrung und Einlassung', gen: ['ub'], when: ermittelt,
      fields: [
        { k: 'taeter.person', t: 'person', l: 'Beschuldigte/r (UB 01)', fields: PERSON_FIELDS },
        { k: 'taeter.person.halter', t: 'yn', l: 'Zugleich Halter/in des Fahrzeugs?', w: 'half' },
        { k: 'taeter.person.dolmetscher', t: 'yn', l: 'Dolmetscher hinzugezogen?', w: 'half' },
        { k: 'taeter.person.belehrt', t: 'yn', l: d => 'Als ' + ({ m: 'Beschuldigter', w: 'Beschuldigte' }[gB(d)] || 'beschuldigte Person') + ' belehrt?', w: 'half' },
        { k: 'taeter.person.belehrtVon', t: 'crewpick', l: 'Belehrt durch', w: 'half', when: d => get(d, 'taeter.person.belehrt') === 'ja' },
        { k: 'taeter.person.einlassung', t: 'choice', l: 'Einlassung', o: [['angaben', 'Machte Angaben'], ['keine', 'Keine Angaben zur Sache'], ['verweigert', 'Verweigerte Angaben / Anwalt']], when: d => get(d, 'taeter.person.belehrt') === 'ja' },
        { k: 'taeter.person.text', t: 'area', l: 'Was hat die Person angegeben? (indirekte Rede)', pre: d => ER(gB(d)) + ' machte sinngemäß folgende Angaben:', ph: d => ER(gB(d)) + ' habe beim Ausparken einen leichten Ruck bemerkt, aber keinen Schaden gesehen. ' + ER(gB(d)) + ' sei davon ausgegangen, nur den Bordstein berührt zu haben.', lint: 'konj', rows: 4, when: d => get(d, 'taeter.person.einlassung') === 'angaben' }
      ]
    },
    {
      id: 'besch2', phase: 'Halteranschrift', title: 'Verkehrstüchtigkeit & Führerschein', lead: d => 'Feststellungen bei ' + beschDat(d), gen: ['ub', 'mass'], when: ermittelt,
      fields: [
        { k: 'taeter.person.fs', t: 'choice', l: 'Führerschein', o: [['ja', 'vorgelegt'], ['nein', 'nicht mitgeführt'], ['keine', 'keine Fahrerlaubnis']] },
        { t: 'info', when: d => get(d, 'taeter.person.fs') === 'keine', text: 'Fahren ohne Fahrerlaubnis (§ 21 StVG) gesondert prüfen und anzeigen.' },
        { k: 'taeter.person.alkohol', t: 'yn', l: 'Anzeichen für Alkohol-, Drogen- oder Medikamenteneinfluss?' },
        { k: 'taeter.person.alkoholText', t: 'text', l: 'Welche Anzeichen?', pre: 'Festgestellt wurden', ph: 'deutlicher Alkoholgeruch und eine verwaschene Aussprache', join: ' und ', sugg: [['Alkoholgeruch', 'deutlicher Alkoholgeruch'], ['Aussprache', 'eine verwaschene Aussprache'], ['Gang', 'ein unsicherer Gang'], ['Augen', 'gerötete Augen'], ['Reaktion', 'verzögerte Reaktionen']], when: alk },
        { k: 'taeter.person.aat', t: 'choice', l: 'Atemalkoholtest', o: [['ja', 'durchgeführt'], ['verweigert', 'verweigert'], ['nein', 'nicht durchgeführt']], when: alk },
        { k: 'taeter.person.aatWert', t: 'number', l: 'Ergebnis (‰)', unit: '‰', w: 'half', min: 0, max: 5, step: 0.01, q: [0.3, 0.5, 1.1], when: d => alk(d) && get(d, 'taeter.person.aat') === 'ja' },
        { k: 'taeter.person.aatZeit', t: 'time', l: 'Uhrzeit des Tests', w: 'half', q: 'jetzt', when: d => alk(d) && get(d, 'taeter.person.aat') === 'ja' },
        { k: 'taeter.person.blutprobe', t: 'yn', l: 'Blutprobe entnommen?', h: '§ 81a StPO – Anordnung mit Dienstgrad und Name dokumentieren (Anlage 6, 5.1).', when: alk },
        { k: 'taeter.person.blutprobeVon', t: 'crewpick', l: 'Angeordnet durch', w: 'half', when: d => alk(d) && get(d, 'taeter.person.blutprobe') === 'ja' },
        { k: 'taeter.person.blutprobeZeit', t: 'time', l: 'Entnahmezeit', w: 'half', q: 'jetzt', when: d => alk(d) && get(d, 'taeter.person.blutprobe') === 'ja' },
        { k: 'taeter.person.weiterfahrt', t: 'yn', l: 'Weiterfahrt untersagt?', w: 'half', when: alk },
        { k: 'taeter.person.fsMassnahme', t: 'choice', l: 'Was geschah mit dem Führerschein?', h: d => 'DA 2.2: Sicherstellung (freiwillige Herausgabe) und Beschlagnahme klar trennen. Eine Beschlagnahme muss binnen drei Tagen über die StA richterlich bestätigt werden; den Führerschein beim Vorgang belassen und mit ihm unverzüglich der StA übersenden.' + (wert(d) >= C.WERTGRENZE ? ' Bedeutender Schaden: Entziehung nach § 69 Abs. 2 Nr. 3 StGB kommt in Betracht.' : ''), o: [['keine', 'belassen'], ['sichergestellt', 'sichergestellt (freiwillig)'], ['beschlagnahmt', 'beschlagnahmt']], when: d => get(d, 'taeter.person.fs') === 'ja' && (alk(d) || wert(d) >= C.WERTGRENZE) },
        { k: 'taeter.person.fsVon', t: 'crewpick', l: 'Angeordnet durch', w: 'half', when: d => get(d, 'taeter.person.fs') === 'ja' && ['sichergestellt', 'beschlagnahmt'].includes(get(d, 'taeter.person.fsMassnahme')) },
        { k: 'taeter.person.ausland', t: 'yn', l: 'Kein fester Wohnsitz im Inland?', h: 'Dann kommt eine Sicherheitsleistung nach § 132 StPO in Betracht (Vordruck NW 2f).', w: 'half' },
        { k: 'taeter.person.sicherheit', t: 'choice', l: 'Sicherheitsleistung', w: 'half', o: [['erhoben', 'erhoben'], ['nein', 'nicht erhoben']], when: d => get(d, 'taeter.person.ausland') === 'ja' },
        { k: 'taeter.person.sicherheitBetrag', t: 'euro', l: 'Betrag (€)', q: [100, 250, 500, 1000], step: 50, min: 0, when: d => get(d, 'taeter.person.ausland') === 'ja' && get(d, 'taeter.person.sicherheit') === 'erhoben' }
      ]
    },
    /* ---------- Phase 8: Maßnahmen ---------- */
    {
      id: 'massnahmen1', phase: 'Maßnahmen', title: 'Unfallmitteilung & Dokumentation', lead: 'Unfallmitteilung, Lichtbilder, Skizze', gen: ['mass'],
      fields: [
        { t: 'preset', l: 'Schnellwahl', o: d => [['Üblicher Abschluss', { 'massnahmen.unfallmitteilung': erreicht(d) && kontakt(d) !== 'telefon' ? 'vorort' : 'nachgesandt', 'massnahmen.lichtbilder': 'ja' }, `${erreicht(d) && kontakt(d) !== 'telefon' ? 'Durchschrift ausgehändigt' : 'Unfallmitteilung folgt'} · Lichtbilder`]] },
        { k: 'massnahmen.unfallmitteilung', t: 'choice', l: 'Unfallmitteilung', h: d => 'DA 1.1: vor Ort eine Durchschrift aushändigen; sonst unverzüglich nachsenden und den Versand im Text vermerken.' + (erreicht(d) ? '' : ' Die geschädigte Person wurde nicht erreicht – also nachsenden.'), o: d => (erreicht(d) ? [['vorort', 'Durchschrift vor Ort ausgehändigt'], ['nachgesandt', 'Wird nachgesandt'], ['digital', 'Digital per E-Mail übersandt'], ['keine', 'Nicht ausgehändigt']] : [['nachgesandt', 'Wird nachgesandt'], ['digital', 'Digital per E-Mail übersandt'], ['keine', 'Noch nicht']]) },
        { k: 'massnahmen.lichtbilder', t: 'yn', l: 'Lichtbilder gefertigt?' },
        { k: 'massnahmen.lichtbilderAnzahl', t: 'number', l: 'Anzahl ca.', q: [4, 8, 12, 20], w: 'half', min: 1, max: 500, step: 1, when: d => get(d, 'massnahmen.lichtbilder') === 'ja' },
        { k: 'massnahmen.mappe', t: 'choice', l: 'Lichtbildmappe', h: 'DA 1.5: Bei Verkehrsunfallfluchten ist eine Lichtbildmappe zu fertigen (zwei Bilder je Seite, Farbausdruck, PDF unter dem ViVA-Az.).', w: 'half', o: [['ja', 'Gefertigt'], ['offen', 'Folgt'], ['nein', 'Nicht erforderlich']], when: d => get(d, 'massnahmen.lichtbilder') === 'ja' },
        { k: 'massnahmen.skizze', t: 'yn', l: 'Skizze gefertigt?', w: 'half' },
        { k: 'massnahmen.az', t: 'text', l: 'Aktenzeichen / Vorgangsnummer', ph: 'optional', w: 'half' }
      ]
    },
    {
      id: 'massnahmen2', phase: 'Maßnahmen', title: 'Asservate & Sonstiges', lead: 'Was wurde sichergestellt, wer wurde informiert?', gen: ['mass'],
      fields: [
        { k: 'massnahmen.asservate', t: 'yn', l: 'Asservate (Folien, Lackproben, Teile) zum Vorgang genommen?' },
        { k: 'massnahmen.asservateText', t: 'text', l: 'Welche?', pre: 'Folgende Asservate wurden zum Vorgang genommen:', ph: 'zwei Spurfix-Folien (Nr. 1 und 2) und eine Pergamintüte mit Lackanrieb', sugg: d => { const a = asservatVorschlag(d); return a ? [['Aus den Spuren übernehmen', a]] : []; }, when: d => get(d, 'massnahmen.asservate') === 'ja' },
        { k: 'massnahmen.sonstige', t: 'multi', l: 'Weitere Maßnahmen und Benachrichtigungen', o: [['verkehr', 'Unfallstelle abgesichert'], ['eigentum', 'Eigentumssicherung'], ['vk', 'VK informiert'], ['sta', 'StA informiert'], ['sbl', 'Straßenbaulastträger informiert'], ['svb', 'Straßenverkehrsbehörde informiert'], ['anschluss', 'Anschlussermittlungen veranlasst']] },
        { k: 'massnahmen.weiteres', t: 'area', l: 'Sonstiges (ganze Sätze)', ph: 'Der Bauhof wurde gebeten, den beschädigten Poller zu sichern.', rows: 2 }
      ]
    },

    /* ---------- Phase 9: Bewertung ---------- */
    {
      id: 'bewertung', phase: 'Bewertung', title: 'Deutung & vermutlicher Hergang', lead: 'Eigene Schlussfolgerungen – Deutung, Wahrnehmbarkeit, Hergang und Widersprüche', gen: ['deutung', 'bemerken', 'hergang', 'wider'],
      fields: [
        { k: 'bewertung.hergangArt', t: 'choice', l: 'Das Spurenbild spricht für …', o: d => [['rangieren', 'Rangieren / Ein- oder Ausparken'], ['vorbeifahrt', 'Streifkontakt bei Vorbeifahrt'], ['tuer', 'Anschlagen einer Fahrzeugtür'], ['wagen', 'Einkaufswagen / Handwagen'], ...(fahrend(d) || !istFahrzeug(d) ? [['auffahren', 'Auffahren / Anfahren']] : []), ['unklar', 'Nicht eindeutig']] },
        { k: 'bewertung.uebereinstimmung', t: 'choice', l: 'Aussagen und Spurenbild …', o: [['stimmig', 'stimmen überein'], ['teils', 'stimmen teilweise überein'], ['widerspruch', 'widersprechen sich'], ['keine', 'keine Aussagen vorhanden']] },
        { k: 'bewertung.hergang', t: 'area', l: 'Vermutlicher Unfallhergang – leer lassen übernimmt den grauen Vorschlag', ph: d => (root.WVUF ? root.WVUF.hergangVorschlag(d) : ''), sugg: d => (root.WVUF ? [['Vorschlag übernehmen und anpassen', root.WVUF.hergangVorschlag(d)]] : []), rows: 4 },
        { k: 'bewertung.widersprueche', t: 'yn', l: 'Widersprüche festgestellt?' },
        { k: 'bewertung.widerspruecheText', t: 'area', rows: 2, l: 'Welche?', ph: 'Der Beschuldigte will nur einen leichten Ruck bemerkt haben; das Schadensbild spricht für einen deutlich wahrnehmbaren Anstoß.', when: d => get(d, 'bewertung.widersprueche') === 'ja' },
        { k: 'bewertung.manipulation', t: 'choice', l: 'Anhaltspunkte für Vortäuschung oder Manipulation?', h: 'Spurenkatalog: Spuren an untypischen Stellen (unterhalb von Stoßfängerkanten), Basalt- oder Pflasteranhaftungen, Stanzformen. DA 3.6: gesonderter Vermerk an die Sachbearbeitung.', o: [['nein', 'Nein'], ['vermutung', 'Vermutung (Vermerk)'], ['konkret', 'Konkrete Verdachtsmomente']] },
        { k: 'bewertung.manipulationText', t: 'text', l: 'Welche Anhaltspunkte?', pre: 'Anhaltspunkte:', ph: 'Kratzspuren unterhalb der Stoßfängerkante, Anhaftungen von Pflastersteinmaterial', when: d => ['vermutung', 'konkret'].includes(get(d, 'bewertung.manipulation')) },
        { k: 'meta.klarnamen', t: 'yn', l: 'Klarnamen im Berichtstext verwenden?', h: 'DA 1.2: Im Unfallbefundbericht auf Klarnamen verzichten – Rollen und Ordnungsnummern genügen. Die Personalien stehen gesondert.', o: [['nein', 'Nein (Rollen + Nr.)'], ['ja', 'Ja']] }
      ]
    }
  ];

  /* =====================================================================
   * Vor-Ort-Modus
   * ---------------------------------------------------------------------
   * Dieselben Angaben wie oben, aber so gefragt, wie man sie an der Unfallstelle aufnimmt: ein Tipp startet
   * die Aufnahme und hält die Eintreffzeit fest, danach eine Frage je Folie in der Reihenfolge des Gesprächs –
   * Besatzung, Nachname der meldenden Person, abgestellt, bemerkt, Zwischenzeit, Hinweise, Schilderung,
   * dann Örtlichkeit, Fahrzeug, Spuren, Umfeld und zum Schluss, was sich auch im Wagen nachtragen lässt.
   * Jede Folie bezieht sich auf die Antworten davor (Name, Fahrzeugart, Zeiten, Art der Fläche, Wetter).
   * Es entstehen dieselben Datenfelder und derselbe Befundbericht wie in der ausführlichen Maske; zwischen
   * beiden lässt sich jederzeit wechseln. Gedacht für das abgestellte Fahrzeug – Sachen, fließender Verkehr
   * und die Aufnahme auf der Wache bleiben in der ausführlichen Maske.
   * ===================================================================== */
  const S = C.str, cap = C.cap, num = C.num;
  const hatWas = o => o != null && (Array.isArray(o) ? o.some(hatWas) : typeof o === 'object' ? Object.keys(o).some(k => hatWas(o[k])) : has(o));
  const INHALT = ['ort', 'gesch', 'zeit', 'ub02', 'taeter', 'spuren', 'zeugen', 'zg', 'massnahmen', 'dritte', 'bewertung', 'weitere'];
  /** 'vorort' | 'voll' | '' (noch nicht gewählt). Vorgänge aus der Zeit vor dem Vor-Ort-Modus zählen als ausführlich. */
  const modus = d => get(d, 'meta.modus') || (INHALT.some(k => hatWas(d && d[k])) ? 'voll' : '');
  const vo = d => modus(d) === 'vorort';
  const voll = d => modus(d) === 'voll';

  /* ---------- Bezug auf frühere Antworten: Person, Fahrzeug, Zeiten, Anschrift ---------- */
  const nm = d => { const n = S(get(d, 'gesch.nachname')); return n ? ({ m: 'Herr ', w: 'Frau ' }[gG(d)] || '') + n : ''; };
  const herrn = n => n.replace(/^Herr /, 'Herrn ');
  const werN = d => nm(d) || geschNom(d);                                    // Frau Meier · der Geschädigte
  const werA = d => (nm(d) ? herrn(nm(d)) : geschAkk(d));                     // Herrn Meier · den Geschädigten
  const werD = d => (nm(d) ? herrn(nm(d)) : ({ m: 'dem Geschädigten', w: 'der Geschädigten', d: 'der geschädigten Person' }[gG(d)] || 'dem Geschädigten'));
  const werG = d => (nm(d) ? 'von ' + herrn(nm(d)) : geschGen(d));            // von Frau Meier · des Geschädigten
  const fz02 = d => get(d, 'ub02.fz') || {};
  const fzN = d => C.vehicle(fz02(d), 'nom'), fzA = d => C.vehicle(fz02(d), 'akk'), fzD = d => C.vehicle(fz02(d), 'dat');
  const hm = t => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
  const hmStr = n => { n = ((n % 1440) + 1440) % 1440; return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0'); };
  const eintreff = d => S(get(d, 'einsatz.eintreffZeit'));
  /** Feststellung vor dem Abstellen? Dann stimmt eine der beiden Zeiten nicht. */
  const zeitVerdreht = d => {
    const a = S(get(d, 'zeit.vonDatum')), b = S(get(d, 'zeit.bisDatum')); if (!a || !b) return false;
    if (a !== b) return b < a;
    const x = hm(get(d, 'zeit.vonZeit')), y = hm(get(d, 'zeit.bisZeit')); return x != null && y != null && y < x;
  };
  const zeitraum = d => { const z = get(d, 'zeit') || {}; return C.period(z.vonDatum, z.vonZeit, z.bisDatum, z.bisZeit); };
  const adrKurz = d => { const o = get(d, 'ort') || {}; const s = [S(o.strasse), S(o.hausnr)].filter(Boolean).join(' '); const st = S(o.ort) || S(o.stadt); return [s, st].filter(Boolean).join(', '); };
  const artFl = d => get(d, 'ort.art');
  const strOderOffen = d => !has(artFl(d)) || istStrasse(d);
  const eigeneWorte = d => freiModus(d) || get(d, 'gesch.aufmerksam') === 'beobachtet';
  const PARK = { laengs: 'längs am Fahrbahnrand', quer: 'quer', schraeg: 'schräg', bucht: 'in einer Parkbucht', stellplatz: 'auf einem markierten Stellplatz', frei: 'frei auf der Fläche' };
  /** Parkposition: nur, was zur Art der Fläche passt (eine früher gewählte Antwort bleibt wählbar). */
  const parkOpt = d => { const ks = strOderOffen(d) ? ['laengs', 'quer', 'schraeg', 'bucht'] : ['stellplatz', 'quer', 'schraeg', 'frei']; const cur = get(d, 'ub02.park.ordnung'); if (cur && PARK[cur] && !ks.includes(cur)) ks.push(cur); return ks.map(k => [k, PARK[k]]); };
  const lageSugg = d => {
    if (strOderOffen(d)) {
      const li = get(d, 'ub02.park.seite') === 'links', bucht = get(d, 'ub02.park.ordnung') === 'bucht';
      const a = [['rechter Fahrbahnrand', 'am rechten Fahrbahnrand '], ['linker Fahrbahnrand', 'am linken Fahrbahnrand '], ['Parkbucht', 'in einer Parkbucht '], ['Einmündung', 'im Einmündungsbereich '], ['Einfahrt', 'vor der Grundstückseinfahrt ']];
      if (li) a.unshift(a.splice(1, 1)[0]);
      if (bucht) a.unshift(a.splice(2, 1)[0]);
      return a;
    }
    return artFl(d) === 'parkhaus' ? [['Parkebene', 'auf der Parkebene '], ['Stellplatz', 'auf dem Stellplatz Nr. '], ['Ein-/Ausfahrt', 'im Bereich der Ein- bzw. Ausfahrt ']]
      : [['Parkreihe', 'in der Parkreihe '], ['Stellplatz', 'auf dem Stellplatz Nr. '], ['Einfahrt', 'im Bereich der Einfahrt '], ['vor dem Eingang', 'vor dem Eingang ']];
  };
  const zuSugg = d => (artFl(d) === 'parkhaus' ? [['Einkaufszentrum', 'des Einkaufszentrums '], ['Klinikum', 'des Klinikums '], ['Bahnhof', 'am Bahnhof']]
    : artFl(d) === 'parkplatz' ? [['Supermarkt', 'des Supermarktes '], ['Baumarkt', 'des Baumarktes '], ['Firma', 'der Firma '], ['Wohnanlage', 'der Wohnanlage '], ['Bahnhof', 'am Bahnhof']]
      : [['Firmengelände', 'auf dem Firmengelände '], ['Hof', 'im Hof des Hauses '], ['Tankstelle', 'der Tankstelle ']]);
  /** Winterseite nur, wenn es danach aussieht: Temperatur bis 3 °C, winterlicher Niederschlag – oder ohne Temperatur von November bis März. */
  const winterlich = d => {
    const t = num(get(d, 'ort.temp'));
    if (arr(get(d, 'ort.winter')).length) return true;
    if (['schneeregen', 'schnee', 'schneeschauer', 'graupel', 'eisregen'].includes(get(d, 'ort.nsArt'))) return true;
    if (t != null) return t <= 3;
    const m = /^\d{4}-(\d{2})-/.exec(get(d, 'einsatz.datum') || ''); return !!m && [11, 12, 1, 2, 3].includes(+m[1]);
  };
  const fremdlack = d => [...new Set(arr(get(d, 'ub02.teile')).filter(t => t && t.fremdlack === 'ja').map(t => S(t.farbe).toLowerCase()).filter(Boolean))];
  const hatFremdlack = d => arr(get(d, 'ub02.teile')).some(t => t && t.fremdlack === 'ja');
  /** Woraus sich nach der Befragung noch Hinweise ergeben können (Zeugen, Kamera, Dritte). */
  const spaeteQuellen = d => [zeugenJa(d) ? 'Zeugen' : '', get(d, 'massnahmen.zeugensucheErgebnis') === 'hinweise' ? 'Zeugensuche' : '', ['vorhanden', 'gesichert', 'angefragt'].includes(get(d, 'massnahmen.kameraErgebnis')) ? 'Kamera' : '', get(d, 'dritte.vorhanden') === 'ja' ? 'Angaben Dritter' : ''].filter(Boolean);

  /* ---------- Fragen der ausführlichen Maske wiederverwenden: gleiche Felder, gleiche Daten ---------- */
  const FELD = {};
  STEPS.forEach(s => s.fields.forEach(f => { if (f.k && !FELD[f.k]) FELD[f.k] = f; }));
  /** Feld der ausführlichen Maske, hier und da anders beschriftet (null entfernt eine Eigenschaft, z. B. when). */
  const F = (k, over) => { const f = Object.assign({}, FELD[k], over || {}); Object.keys(f).forEach(p => { if (f[p] === null) delete f[p]; }); return f; };
  const schnell = id => STEPS.find(s => s.id === id).fields.find(f => f.t === 'preset');
  const STILL = { toast: '-' }; // Antwort per Schnellwahl: kein „Übernommen“
  /**
   * Blättern: Wie überall im Bereich Schreiben wechselt die Seite nur über „Weiter“. Wer es für den Vor-Ort-Modus
   * einschaltet (vo.weiter = 'auto', wird in den nächsten Vorgang übernommen), kommt nach der letzten Antwort einer
   * Seite von selbst zur nächsten Frage.
   */
  const autoAn = d => get(d, 'vo.weiter') === 'auto';

  /* ---------- Zeugen im Vor-Ort-Modus: wie in den Schilderungen – Person, Belehrung, Aussage, gezielte Fragen ---------- */
  const zl = d => arr(get(d, 'zeugen')).filter(z => z && typeof z === 'object');
  const einZ = d => { const L = zl(d); return L.length === 1 ? L[0] : null; };
  const zSah = d => zl(d).some(z => z.art !== 'nachher');
  const ZS = k => FELD.zeugen.sub.find(f => (k === 'aktion' ? f.t === 'aktion' : f.k === k));
  /** Die Zeugenliste mit anderen Fragen je Karte (fixed: keine neuen Karten, only: welche Karten). */
  const zKarten = (sub, only) => F('zeugen', { when: null, fixed: true, min1: null, only: only || null, sub });
  const beschrVo = { t: 'aktion', qid: 'vo', l: 'Ausführlich beschreiben', h: 'Öffnet einen Nebenstrang (oben blau). „Zurück zur Unfallaufnahme“ bringt dich von dort wieder genau hierher. Beschreibt eine Zeugin, nimmst du es besser gleich bei ihr auf.', o: d => [['pb', 'Personenbeschreibung', beschrOpt(d, 'pb').length ? 'ansehen und ergänzen' : 'mit Wahllichtbildvorlage', { da: beschrOpt(d, 'pb').length > 0 }], ['fz', 'Fahrzeugbeschreibung', beschrOpt(d, 'fz').length ? 'ansehen und ergänzen' : 'Marke, Aufbau, Besonderheiten', { da: beschrOpt(d, 'fz').length > 0 }]] };

  const VO = [
    /* ---------- Start: ein Tipp, Zeitstempel sitzt ---------- */
    {
      id: 'vo_wahl', phase: 'Start', title: 'Verkehrsunfallflucht', ohneWeiter: true, luft: true, gen: ['kurz'], when: d => !modus(d),
      lead: 'Stehst du gerade an der Unfallstelle? Ein Tipp startet die Aufnahme.',
      fields: [{
        t: 'preset', gross: true, o: [
          ['Unfallaufnahme starten', { 'meta.modus': 'vorort' }, 'Wir sind vor Ort · danach Frage für Frage, das Eilige zuerst', { call: 'voStart', toast: 'Aufnahme läuft', haupt: true }],
          ['Ausführliche Maske', { 'meta.modus': 'voll' }, 'Wie bisher – auch für die Aufnahme auf der Wache, beschädigte Sachen und Unfälle im fließenden Verkehr', { toast: 'Ausführliche Maske' }]
        ]
      }]
    },

    /* ---------- Aufnahme: wer nimmt auf, wer steht vor dir, was kann verloren gehen ---------- */
    {
      id: 'vo_team', phase: 'Aufnahme', luft: true, gen: ['einsatz'], title: 'Wer nimmt auf?',
      lead: 'Trag dich und deine Streifenpartnerin oder deinen Streifenpartner ein.',
      fields: [
        F('einsatz.kraefte', { l: 'Du und deine Streife' }),
        { k: 'vo.weiter', t: 'choice', l: 'Blättern', h: 'Von selbst: Sobald alles auf einer Seite beantwortet ist, kommt die nächste Frage. Gilt auch für deine nächsten Unfallfluchten.', o: [['knopf', 'nur mit „Weiter“'], ['auto', 'von selbst nach der Antwort']] },
        { t: 'preset', l: 'Anderer Fall?', o: [['Zur ausführlichen Maske', { 'meta.modus': 'voll' }, 'Sache beschädigt, fließender Verkehr oder Aufnahme auf der Wache', { toast: 'Ausführliche Maske – deine Angaben bleiben erhalten' }]] }
      ]
    },
    {
      id: 'vo_person', phase: 'Aufnahme', luft: true, gen: ['ub'], title: 'Wer steht vor dir?',
      lead: 'Nur Anrede und Nachname. Geburtsdatum, Anschrift und Telefon kommen später, wenn du den Ausweis in der Hand hast.',
      fields: [{ k: 'gesch', t: 'person', l: 'Meldende Person', fields: ['geschlecht', 'nachname'] }]
    },
    {
      id: 'vo_erst', phase: 'Aufnahme', luft: true, auto: autoAn, gen: ['zeugen', 'deutung'], title: 'Was kann verloren gehen?',
      lead: d => `Das Eilige zuerst – frag ${werA(d)}: Gibt es Zeugen, die gleich weg sind? Und Hinweise auf den Flüchtigen für die Fahndung?`,
      fields: [
        F('zg.vorhanden', { l: 'Zeugen vor Ort oder bekannt?', h: 'Auch wer nur etwas gehört hat. Sie kommen als Nächstes – vor der Schilderung.' }),
        F('taeter.hinweise', { l: 'Hinweise auf den Verursacher?', h: 'Kennzeichen, Fahrzeug, Person am Steuer, Zettel am Fahrzeug, abgefallene Teile …' })
      ]
    },

    /* ---------- Eilt: Fahndung – Fahrzeug, Fluchtrichtung, Halter, Person am Steuer ---------- */
    {
      id: 'vo_flucht', phase: 'Eilt', luft: true, gen: ['deutung'], when: hinweise, title: 'Das flüchtige Fahrzeug',
      lead: 'Für die Fahndung: Was ist bekannt – auch Teile des Kennzeichens?',
      fields: [fzAusBeschr, F('taeter.fz', { when: null }), F('taeter.fz.fluchtrichtung'), F('taeter.fz.besonderheiten', { l: 'Besonderheiten (optional)' }), F('taeter.fz.schadenTeile')]
    },
    {
      id: 'vo_fahndung', phase: 'Eilt', luft: true, auto: autoAn, gen: ['mass'], when: hinweise,
      title: d => (has(get(d, 'taeter.fz.kz')) ? 'Fahndung und Halterabfrage' : 'Fahndung'),
      lead: d => (has(get(d, 'taeter.fz.kz')) ? `Kennzeichen ${S(get(d, 'taeter.fz.kz')).toUpperCase()} – die Halterabfrage gleich mit.` : 'Nahbereich oder Funkfahndung über die Leitstelle?'),
      fields: [F('taeter.ermittlung.fahndung'), F('taeter.ermittlung.fahndungArt'), F('taeter.ermittlung.halterabfrage'), F('taeter.ermittlung.halterErgebnis')]
    },
    {
      id: 'vo_beschreibung', phase: 'Eilt', luft: true, gen: ['deutung'], when: hinweise, title: 'Wer saß am Steuer?',
      lead: 'Die Eckdaten für die Fahndung. Ausführlich beschreiben – mit Wahllichtbildvorlage – geht hier oder gleich bei der Zeugin, die beschreibt.',
      fields: [F('taeter.personen.anzahl'), F('taeter.personen.fahrer'), beschrVo, F('taeter.personen.beschreibung'), F('taeter.personen.wiedererkennen')]
    },

    /* ---------- Zeugen: Person, Standort, Belehrung, Aussage, gezielte Fragen – bevor sie gehen ---------- */
    {
      id: 'vo_zeugenliste', phase: 'Zeugen', luft: true, gen: ['zeugen'], when: zeugenJa, title: 'Wer hat etwas mitbekommen?',
      lead: 'Name und Telefon zuerst – Geburtsdatum und Anschrift kommen später mit dem Ausweis.',
      fields: [F('zeugen', { when: null, sub: [{ k: 'p', t: 'person', l: 'Person', fields: ['geschlecht', 'nachname', 'vorname', 'tel'] }, ZS('mitteiler'), ZS('art')] })]
    },
    {
      id: 'vo_zeugen_wo', phase: 'Zeugen', luft: true, gen: ['zeugen'], when: d => zeugenJa(d) && zSah(d),
      title: d => (einZ(d) ? `Wo war ${zName(einZ(d))}?` : 'Wo waren die Zeugen?'), lead: 'Zum Unfallzeitpunkt: Standort, Entfernung und Sicht.',
      fields: [zKarten([ZS('standort'), ZS('entfernung'), ZS('sicht')], (d, it) => it.art !== 'nachher')]
    },
    {
      id: 'vo_zeugen_bel', phase: 'Zeugen', luft: true, auto: autoAn, gen: ['zeugen'], when: zeugenJa,
      title: d => (einZ(d) ? `${cap(zName(einZ(d)))} belehren` : 'Zeugen belehren'), lead: 'Zeugenschaftliche Belehrung vor der Befragung.',
      fields: [zKarten([ZS('belehrt'), ZS('belehrtVon'), ZS('gegen')])]
    },
    {
      id: 'vo_zeugen_aussage', phase: 'Zeugen', luft: true, gen: ['zeugen'], when: zeugenJa,
      title: d => (einZ(d) ? `Was hat ${zName(einZ(d))} geschildert?` : 'Was haben die Zeugen geschildert?'),
      lead: 'In indirekter Rede, der Satzanfang steht schon da. Die gezielten Fragen kommen auf der nächsten Seite.',
      fields: [zKarten([ZS('angaben')])]
    },
    {
      id: 'vo_zeugen_bem', phase: 'Zeugen', luft: true, gen: ['zeugen', 'bemerken'], when: d => zeugenJa(d) && zSah(d),
      title: d => `Musste ${fahrerKl(d)} den Unfall bemerken?`,
      lead: d => `Gezielt nachfragen${einZ(d) ? ' bei ' + zName(einZ(d)) : ''}: Geräusch, Erschütterung, Reaktion am Steuer. Was schon in der Aussage steht, übernimmt der Vorschlag oben.`,
      fields: [zKarten(bemFelder('bem', (d, it) => it.angaben, () => true).filter(f => f.t !== 'head'), (d, it) => it.art !== 'nachher')]
    },
    {
      id: 'vo_zeugen_rest', phase: 'Zeugen', luft: true, gen: ['zeugen'], when: zeugenJa, title: 'Beschreibung, Aufnahmen, Erreichbarkeit',
      lead: d => (einZ(d) ? `Beschreibt ${zName(einZ(d))} die Person am Steuer oder das Fahrzeug? Dann hier aufnehmen – mit Wahllichtbildvorlage.` : 'Wer die Person am Steuer oder das Fahrzeug beschreibt: bei ihr oder ihm aufnehmen – mit Wahllichtbildvorlage.'),
      fields: [zKarten([ZS('pb'), ZS('fz'), ZS('aktion'), ZS('wiedererkennen'), ZS('medien'), ZS('medienGesichert'), ZS('erreichbar')])]
    },

    /* ---------- Schilderung der geschädigten Person: die Fragen in der Reihenfolge des Gesprächs ---------- */
    {
      id: 'vo_belehrung', phase: 'Schilderung', luft: true, auto: autoAn, gen: ['ub'],
      title: d => `${cap(werA(d))} belehren`, lead: 'Zeugenschaftliche Belehrung vor der Befragung.',
      fields: [F('gesch.belehrt', { w: null }), F('gesch.belehrtVon', { w: null }), F('gesch.gegen')]
    },
    {
      id: 'vo_abgestellt', phase: 'Schilderung', luft: true, gen: ['ub'],
      title: d => `Wann wurde ${fzN(d)} abgestellt?`, lead: d => `Die erste Frage an ${werA(d)}.`,
      fields: [
        F('zeit.vonDatum', { l: 'Abgestellt am', q: 'heute', when: null }),
        F('zeit.vonZeit', { l: 'um (Uhrzeit, ungefähr reicht)', when: null }),
        F('ub02.park.abgestelltVon', { l: d => `Wer hat ${fzA(d)} abgestellt?`, o: d => [['gesch', `${cap(werN(d))} selbst`], ['andere', 'Eine andere Person']] }),
        F('ub02.park.fahrer')
      ]
    },
    {
      id: 'vo_bemerkt', phase: 'Schilderung', luft: true, gen: ['ub'],
      title: d => `Wann hat ${werN(d)} den Schaden bemerkt?`,
      lead: d => (has(get(d, 'zeit.vonDatum')) || has(get(d, 'zeit.vonZeit')) ? `Abgestellt ${C.when(get(d, 'zeit.vonDatum'), get(d, 'zeit.vonZeit'))}.` : 'Die Abstellzeit fehlt noch – sie steht eine Seite zurück.'),
      fields: [
        F('zeit.bisDatum', { l: 'Schaden bemerkt am', when: null }),
        F('zeit.bisZeit', { l: 'um (Uhrzeit, ungefähr reicht)', when: null }),
        { t: 'info', when: zeitVerdreht, text: 'So wäre der Schaden vor dem Abstellen bemerkt worden – bitte Datum und Uhrzeit prüfen.' }
      ]
    },
    {
      id: 'vo_aufmerksam', phase: 'Schilderung', luft: true, auto: autoAn, gen: ['ub'],
      title: d => `Wie ist ${werN(d)} auf den Schaden aufmerksam geworden?`,
      lead: 'Ein Zeuge oder ein Zettel zählt gleich mit: als Zeuge bzw. als Hinweis auf den Verursacher.',
      fields: [{
        t: 'preset', o: d => [
          ['Bei der Rückkehr selbst bemerkt', { 'gesch.aufmerksam': 'selbst' }, '', STILL],
          ['Durch einen Zeugen', { 'gesch.aufmerksam': 'zeuge', 'zg.vorhanden': 'ja' }, zeugenJa(d) ? '' : 'Die Zeugen-Folien kommen dazu', STILL],
          ['Durch Nachbarn / Anwohner', { 'gesch.aufmerksam': 'nachbar' }, '', STILL],
          ['Durch einen Zettel am Fahrzeug', { 'gesch.aufmerksam': 'zettel', 'taeter.hinweise': 'ja', 'taeter.verhalten.zettel': 'ja' }, 'Zählt als Hinweis auf den Verursacher', STILL],
          ['Anstoßgeräusch gehört', { 'gesch.aufmerksam': 'geraeusch' }, '', STILL],
          ['Unfall selbst beobachtet', { 'gesch.aufmerksam': 'beobachtet', 'taeter.hinweise': 'ja' }, 'Zählt als Hinweis – die Schilderung in eigenen Worten', STILL]
        ]
      }]
    },
    {
      id: 'vo_zwischen', phase: 'Schilderung', luft: true, auto: autoAn, gen: ['ub'],
      title: d => `Wo war ${werN(d)} in der Zwischenzeit?`,
      lead: d => (zeitraum(d) ? `Also ${zeitraum(d)}.` : 'Zwischen dem Abstellen und der Feststellung des Schadens.'),
      fields: [
        F('gesch.standort', { l: 'Aufenthaltsort', when: null }),
        F('gesch.sichtkontakt', { l: d => `Hatte ${erL(gG(d))} von dort Sichtkontakt zum Fahrzeug?`, w: null, when: d => has(get(d, 'gesch.standort')) })
      ]
    },
    {
      id: 'vo_kontrolle', phase: 'Schilderung', luft: true, auto: autoAn, gen: ['ub'], when: d => !eigeneWorte(d),
      title: d => `Hat ${werN(d)} ${fzA(d)} zwischendurch gesehen?`, lead: 'Eine Zwischenkontrolle grenzt den Unfallzeitraum ein.',
      fields: [F('gesch.zwischenzeit', { l: 'Zwischendurch am Fahrzeug gewesen?', when: null }), F('gesch.zwischenzeitText', { when: d => get(d, 'gesch.zwischenzeit') === 'ja' })]
    },
    {
      id: 'vo_vorher', phase: 'Schilderung', luft: true, auto: autoAn, gen: ['ub'],
      title: d => `War ${fzN(d)} beim Abstellen unbeschädigt?`, lead: d => `Stand laut ${werD(d)}: Gab es an der Stelle schon ältere Schäden?`,
      fields: [{
        t: 'preset', gross: true, o: [
          ['Ja, vorher unbeschädigt', { 'gesch.vorher': 'ja', 'gesch.altschaden': 'nein' }, 'Altschäden an der Stelle ausgeschlossen', STILL],
          ['Nicht sicher', { 'gesch.vorher': 'unsicher', 'gesch.altschaden': 'unsicher' }, 'Ältere Schäden lassen sich nicht ausschließen', STILL],
          ['Nein, es gab schon Schäden', { 'gesch.vorher': 'nein', 'gesch.altschaden': 'ja' }, 'Teilweise Altschäden möglich', STILL]
        ]
      }]
    },
    {
      id: 'vo_veraendert', phase: 'Schilderung', luft: true, auto: autoAn, gen: ['eintreff'],
      title: 'Wurde seit der Feststellung etwas verändert?',
      lead: d => `Hat ${werN(d)} ${fzA(d)} bewegt, Teile aufgesammelt oder etwas abgewischt?`,
      fields: [
        F('spuren.eintreff.veraendert', { l: 'Etwas verändert?', h: 'Auch Regen zählt, wenn er Spuren verwischt hat.' }),
        F('spuren.eintreff.veraendertText', { sugg: d => [['Fahrzeug umgesetzt', `hatte ${geschNom(d)} ${fzA(d)} umgesetzt`], ['Teile aufgesammelt', `hatte ${geschNom(d)} Fahrzeugteile aufgesammelt`], ['Stelle abgewischt', `hatte ${geschNom(d)} die Schadensstelle abgewischt`], ['Regen', 'hatte Regen die Spuren teilweise verwischt']] })
      ]
    },
    {
      id: 'vo_hinweise', phase: 'Schilderung', luft: true, auto: autoAn, gen: ['ub', 'deutung'],
      title: d => `Hat ${werN(d)} selbst etwas Verdächtiges bemerkt?`,
      lead: 'Einen Zettel, ein auffälliges Fahrzeug, eine Person in der Nähe?',
      fields: [
        { t: 'info', when: d => ['zeuge', 'zettel', 'beobachtet'].includes(get(d, 'gesch.aufmerksam')) && !hinweise(d), text: d => ({ zeuge: `${cap(werN(d))} wurde durch einen Zeugen aufmerksam – das ist in aller Regel ein Hinweis.`, zettel: 'Ein Zettel am Fahrzeug ist ein Hinweis auf den Verursacher.', beobachtet: `${cap(werN(d))} hat den Unfall selbst beobachtet – das ist ein Hinweis.` }[get(d, 'gesch.aufmerksam')]) },
        {
          t: 'preset', gross: true, o: d => [
            ['Nein, nichts bemerkt', hinweise(d) ? { 'gesch.verdacht': 'nein' } : { 'gesch.verdacht': 'nein', 'taeter.hinweise': 'nein' }, hinweise(d) ? 'Die Hinweise kommen von anderen – in der Schilderung steht „keine eigenen Beobachtungen“' : 'Es bleibt beim Standardtext', STILL],
            ['Ja, etwas bemerkt', { 'gesch.verdacht': null, 'taeter.hinweise': 'ja' }, hinweise(d) ? 'Gehört dann in die Schilderung' : 'Die Fragen zum flüchtigen Fahrzeug kommen dazu', STILL]
          ]
        },
        F('taeter.quelle', { when: d => hinweise(d) && get(d, 'gesch.verdacht') !== 'nein' })
      ]
    },
    {
      id: 'vo_schilderung', phase: 'Schilderung', luft: true, gen: ['ub'],
      title: d => `Schilderung ${werG(d)}`,
      lead: d => (eigeneWorte(d) ? 'Hier braucht es eigene Worte – in indirekter Rede.' : 'Der Standardtext aus deinen Antworten. Vorlesen, ergänzen oder in eigene Worte fassen.') + (has(get(d, 'ort.strasse')) ? '' : ' Die Örtlichkeit folgt gleich, der Platzhalter füllt sich dann von selbst.'),
      fields: [
        { t: 'out', fn: 'schilderung', l: 'So steht es im Bericht' },
        F('gesch.freitext', { when: eigeneWorte }),
        F('gesch.ergaenzung', { when: d => !eigeneWorte(d) }),
        F('gesch.modus', { l: 'Lieber in eigenen Worten?', h: null, o: [['abgestellt', 'Textbaustein aus den Antworten'], ['frei', 'Eigene Schilderung']], when: d => get(d, 'gesch.aufmerksam') !== 'beobachtet' })
      ]
    },
    {
      id: 'vo_gesch_bem', phase: 'Schilderung', luft: true, gen: ['ub', 'bemerken'], when: geschSah,
      title: d => `Musste ${fahrerKl(d)} den Unfall bemerken?`,
      lead: d => `${cap(werN(d))} hat den Unfall selbst wahrgenommen – gezielt nachfragen: Geräusch, Erschütterung, Reaktion am Steuer.`,
      fields: [...bemFelder('gesch.bem', d => get(d, 'gesch.freitext'), () => true).filter(f => f.t !== 'head'), F('gesch.pb'), F('gesch.fz'), { t: 'aktion', qid: 'gesch', l: 'Beschreibung aufnehmen', o: d => beschrAktion(werKurz(d), 'gesch.', { pb: arr(get(d, 'gesch.pb')), fz: arr(get(d, 'gesch.fz')) }) }]
    },
    {
      id: 'vo_verhalten', phase: 'Schilderung', luft: true, gen: ['bemerken', 'deutung'], when: hinweise,
      title: d => `Was tat ${fahrerKl(d)} noch?`, lead: 'Aufforderung zu bleiben, Zettel, Tempo, Auffälligkeiten – was davon bekannt ist.',
      fields: [F('taeter.verhalten.aufgefordert'), F('taeter.verhalten.aufgefordertVon'), F('taeter.verhalten.zettel'), F('taeter.verhalten.zettelText'), F('taeter.verhalten.tempo'), F('taeter.verhalten.alkohol'), F('taeter.verhalten.alkoholText')]
    },

    /* ---------- Unfallort: Anschrift, Fläche, Stellung des Fahrzeugs ---------- */
    {
      id: 'vo_adresse', phase: 'Unfallort', luft: true, gen: ['ort'], title: 'Wo sind wir?',
      lead: 'Straße antippen – Postleitzahl und Ort kommen aus dem Verzeichnis für den Kreis Gütersloh, der Ortsteil zum Antippen.',
      fields: [{ k: 'ort', t: 'adresse', l: 'Unfallörtlichkeit', req: true }]
    },
    {
      id: 'vo_flaeche', phase: 'Unfallort', luft: true, auto: autoAn, gen: ['ort'], title: 'Was ist das für eine Fläche?',
      lead: d => (adrKurz(d) ? `${adrKurz(d)} – Straße, Parkplatz oder Parkhaus?` : 'Straße, Parkplatz oder Parkhaus?'),
      fields: [F('ort.art', { l: 'Art der Fläche', o: [['strasse', 'Straße'], ['parkplatz', 'Parkplatz'], ['parkhaus', 'Parkhaus / Tiefgarage'], ['sonst', 'Sonstige Fläche']] })]
    },
    {
      id: 'vo_zugang', phase: 'Unfallort', luft: true, gen: ['ort'], when: d => has(artFl(d)) && !istStrasse(d),
      title: d => ({ parkplatz: 'Zu wem gehört der Parkplatz?', parkhaus: 'Zu wem gehört das Parkhaus?' }[artFl(d)] || 'Zu wem gehört die Fläche?'),
      lead: 'Und: Kommt dort jeder hin? Nur dann ist es öffentlicher Verkehrsraum im Sinne des § 142 StGB.',
      fields: [F('ort.zugehoerigkeit', { l: 'Zugehörigkeit', sugg: zuSugg }), F('ort.oeffentlich', { l: 'Für jedermann zugänglich?' })]
    },
    {
      id: 'vo_parkpos', phase: 'Unfallort', luft: true, auto: autoAn, gen: ['fz', 'ub'],
      title: d => `Wie stand ${fzN(d)}?`,
      lead: d => ({ strasse: 'Am Fahrbahnrand: längs, quer, schräg oder in einer Bucht?', parkplatz: 'Auf dem Parkplatz: markierter Stellplatz oder frei auf der Fläche?', parkhaus: 'Im Parkhaus: auf einem markierten Stellplatz?' }[artFl(d)] || 'Parkposition und Richtung.'),
      fields: [F('ub02.park.ordnung', { o: parkOpt }), F('ub02.park.richtung', { w: null }), F('ub02.park.seite', { w: null })]
    },
    {
      id: 'vo_beladen', phase: 'Unfallort', luft: true, auto: autoAn, gen: ['fz'],
      title: d => `War ${fzN(d)} beladen oder besetzt?`, lead: 'Aus dem Fragebogen zur Verkehrsunfallflucht.',
      fields: [F('ub02.park.beladen', { l: 'Beladen oder besetzt?', w: null }), F('ub02.park.beladenText')]
    },
    {
      id: 'vo_lage', phase: 'Unfallort', luft: true, gen: ['ort'], title: 'Wo genau ist die Unfallstelle?',
      lead: d => (adrKurz(d) ? `${adrKurz(d)} – jetzt die genaue Stelle.` : 'Die genaue Stelle an der Örtlichkeit.'),
      fields: [F('ort.position', { l: 'Genaue Lage', sugg: lageSugg })]
    },

    /* ---------- Fahrzeug & Schaden – solange das Fahrzeug noch dasteht ---------- */
    {
      id: 'vo_fz', phase: 'Fahrzeug', luft: true, gen: ['fz'], title: 'Das beschädigte Fahrzeug', lead: 'Art, Marke, Farbe und Kennzeichen – am einfachsten vom Fahrzeugschein.',
      fields: [F('ub02.fz', { when: null })]
    },
    {
      id: 'vo_rolle', phase: 'Fahrzeug', luft: true, auto: autoAn, gen: ['ub'],
      title: d => `Wem gehört ${fzN(d)}?`, lead: d => `Stellung ${werG(d)} zum Fahrzeug.`,
      fields: [F('gesch.rolle', { l: 'Stellung zum Fahrzeug', when: null }), F('gesch.firma', { ph: 'die Musterbau GmbH, Gütersloh' })]
    },
    {
      id: 'vo_teile', phase: 'Fahrzeug', luft: true, gen: ['fz'], title: 'Was ist beschädigt?', lead: 'Beschädigte Teile antippen – danach erscheinen die Einzelheiten je Teil.',
      fields: [F('ub02.teile')]
    },
    {
      id: 'vo_hoehe', phase: 'Fahrzeug', luft: true, gen: ['fz', 'ub'], title: 'Wie hoch ist der Schaden?', lead: d => `Zwei Zahlen: die Schätzung ${werG(d)} und deine eigene.`,
      fields: [F('gesch.schaden', { l: d => `Schätzung ${werG(d)} (€)` }), F('ub02.wert', { l: 'Deine Schätzung (€)' }), F('ub02.verdeckt')]
    },
    {
      id: 'vo_alt', phase: 'Fahrzeug', luft: true, auto: autoAn, gen: ['fz'], title: 'Siehst du Altschäden am Fahrzeug?',
      lead: d => ({ ja: `Laut ${werD(d)} war ${fzN(d)} vorher unbeschädigt – was siehst du selbst?`, unsicher: `${cap(werN(d))} war sich bei älteren Schäden nicht sicher – was siehst du selbst?`, nein: `${cap(werN(d))} hat ältere Schäden eingeräumt – lassen sie sich abgrenzen?` }[get(d, 'gesch.vorher')] || 'Dein eigener Eindruck am Fahrzeug.'),
      fields: [F('ub02.altschaden', { l: 'Altschäden insgesamt' }), F('ub02.altschadenText')]
    },
    {
      id: 'vo_weitere', phase: 'Fahrzeug', luft: true, auto: autoAn, gen: ['fz'], title: 'Wurde noch etwas beschädigt?', lead: 'Zum Beispiel ein daneben geparktes Fahrzeug mit passendem Schaden.',
      fields: [F('ub02.weitere', { l: 'Weitere Fahrzeuge oder Sachen beschädigt?', h: null })]
    },
    {
      id: 'vo_weitere2', phase: 'Fahrzeug', luft: true, gen: ['fz'], when: d => get(d, 'ub02.weitere') === 'ja', title: 'Weitere Schäden',
      lead: 'Jedes weitere beschädigte Fahrzeug und jede Sache erhält eine eigene Ordnungsnummer (UB 03 …).',
      fields: [F('weitere')]
    },

    /* ---------- Spuren ---------- */
    {
      id: 'vo_spurfix', phase: 'Spuren', luft: true, auto: autoAn, gen: ['fz'], title: 'Spurfix-Folie aufgebracht?',
      lead: 'Zwei bis drei kleine Folien an den markanten Berührungspunkten reichen. Nur den Beschriftungsstreifen beschriften.',
      fields: [F('spuren.fz.spurfix', { l: 'Spurensicherungsfolie aufgebracht?' }), F('spuren.fz.spurfixAnzahl', { w: null }), F('spuren.fz.spurfixDoku')]
    },
    {
      id: 'vo_lack', phase: 'Spuren', luft: true, auto: autoAn, gen: ['fz'], title: 'Fremdlack gesichert?',
      lead: d => (hatFremdlack(d) ? `Am Fahrzeug hast du Fremdlack erfasst${fremdlack(d).length ? ' (' + C.joinList(fremdlack(d)) + ')' : ''} – den jetzt gesondert sichern: schneiden oder ausheben, nicht schaben.` : 'Anriebe oder Splitter in die Pergamintüte – schneiden oder ausheben, nicht schaben.'),
      fields: [F('spuren.fz.lackprobe', { l: 'Fremdlack gesondert gesichert?', h: null }), F('spuren.fz.lackprobeArt', { w: null }), F('spuren.fz.eigenlack', { w: null })]
    },
    {
      id: 'vo_fremdteile', phase: 'Spuren', luft: true, auto: autoAn, gen: ['fz'], title: 'Teile vom Verursacherfahrzeug gefunden?', lead: 'Spiegelglas, Blinkerglas, Zierleiste, ein Stück vom Stoßfänger …',
      fields: [F('spuren.fz.fremdteile', { l: 'Fremdteile aufgefunden?', h: null }), F('spuren.fz.fremdteileText'), F('spuren.fz.fremdteileSicher', { w: null })]
    },
    {
      id: 'vo_fotos', phase: 'Spuren', luft: true, auto: autoAn, gen: ['eintreff', 'fz'], title: 'Fotos vom Schaden', lead: 'Erst die Übersicht, dann die Details mit Maßstab für die Anstoßhöhe.',
      fields: [F('spuren.eintreff.fotos', { l: 'Übersichtsaufnahmen gefertigt?' }), F('spuren.fz.fotosMassstab'), F('spuren.fz.mikroskop', { w: null })]
    },
    {
      id: 'vo_bodenspuren', phase: 'Spuren', luft: true, auto: autoAn, gen: ['spurenFb'],
      title: d => (strOderOffen(d) ? 'Spuren auf der Fahrbahn?' : 'Spuren auf dem Boden?'), lead: 'Splitter, Fahrzeugteile, Lackpartikel oder Rangierspuren im Umfeld.',
      fields: [F('spuren.fahrbahn.vorhanden', { l: 'Spuren festgestellt?' }), F('spuren.fahrbahn.arten'), F('spuren.fahrbahn.text'), F('spuren.fahrbahn.gesichert', { w: null })]
    },
    {
      id: 'vo_sonstspuren', phase: 'Spuren', luft: true, auto: autoAn, gen: ['spurenFb'], title: 'Spuren an anderen Gegenständen?', lead: 'Poller, Zaun, Hauswand, Verkehrszeichen – nichts davon? Einfach „Nein“.',
      fields: [F('spuren.sonst.vorhanden', { l: 'Spuren an sonstigen Gegenständen?' }), F('spuren.sonst.text')]
    },

    /* ---------- Örtlichkeit: Straße, Licht, Wetter – ändert sich nicht, kommt deshalb nach den Spuren ---------- */
    {
      id: 'vo_str_art', phase: 'Örtlichkeit', luft: true, gen: ['ort'], when: istStrasse,
      title: d => (has(get(d, 'ort.strasse')) ? `${S(get(d, 'ort.strasse'))}: Was für eine Straße?` : 'Was für eine Straße?'),
      lead: 'Ein Tipp füllt das Übliche für Tempo, Fahrstreifen und Verlauf. Auf den nächsten Seiten änderst du nur noch, was abweicht.',
      fields: [schnell('strasse'), F('ort.lage', { w: null }), F('ort.strassentyp')]
    },
    {
      id: 'vo_str_tempo', phase: 'Örtlichkeit', luft: true, auto: autoAn, gen: ['ort'], when: istStrasse, title: 'Welches Tempo gilt dort?',
      lead: d => ({ innerorts: 'Innerorts – ohne Schild gelten 50 km/h.', ausserorts: 'Außerorts – ohne Schild gelten 100 km/h.' }[get(d, 'ort.lage')] || 'Zulässige Höchstgeschwindigkeit an der Unfallstelle.'),
      fields: [F('ort.tempo', { w: null }), F('ort.tempoGrund')]
    },
    {
      id: 'vo_str_fahrbahn', phase: 'Örtlichkeit', luft: true, auto: autoAn, gen: ['ort'], when: istStrasse, title: 'Fahrstreifen und Parken',
      lead: d => (PARK[get(d, 'ub02.park.ordnung')] ? `${cap(fzN(d))} stand ${PARK[get(d, 'ub02.park.ordnung')]} – wird dort allgemein so geparkt?` : 'Wie ist die Fahrbahn aufgeteilt, und wie wird am Rand geparkt?'),
      fields: [F('ort.fahrstreifen', { w: null }), F('ort.trennung'), F('ort.parkordnung')]
    },
    {
      id: 'vo_str_verlauf', phase: 'Örtlichkeit', luft: true, gen: ['ort'], when: istStrasse, title: 'Wie verläuft die Straße?', lead: 'Verlauf und Höhenprofil an der Unfallstelle.',
      fields: [F('ort.verlauf', { w: null }), F('ort.steigung', { w: null }), F('ort.fahrtrichtung', { ph: 'Innenstadt' })]
    },
    {
      id: 'vo_str_bes', phase: 'Örtlichkeit', luft: true, gen: ['ort'], when: istStrasse, title: 'Besonderheiten an der Stelle?', lead: 'Nichts davon? Einfach weiter.',
      fields: [F('ort.besonderheiten', { l: 'Vorhanden ist' })]
    },
    {
      id: 'vo_licht', phase: 'Örtlichkeit', luft: true, gen: ['ort'], title: 'Licht und Wetter',
      lead: d => `Ein Tipp setzt Licht, Niederschlag, Nässe und Sicht${aufnahmeZeit(d) ? ' – passend zur Tageszeit' : ''}. Die Einzelheiten folgen auf den nächsten Seiten.`,
      fields: [{ t: 'preset', l: 'Schnellwahl', o: d => C.verhSchnellwahl(C.lichtVorschlag(get(d, 'einsatz.datum'), aufnahmeZeit(d))) }, F('ort.licht'), F('ort.beleuchtung'), F('ort.himmel')]
    },
    {
      id: 'vo_wetter', phase: 'Örtlichkeit', luft: true, gen: ['ort'], title: 'Niederschlag und Temperatur', lead: 'So, wie es jetzt bei der Aufnahme ist.',
      fields: [F('ort.nsArt'), F('ort.nsStaerke', { w: null }), F('ort.nsZeit', { w: null }), F('ort.temp', { w: null })]
    },
    {
      id: 'vo_wind', phase: 'Örtlichkeit', luft: true, gen: ['ort'], title: 'Nebel und Wind', lead: 'Nur, wenn es eine Rolle spielt – sonst einfach weiter.',
      fields: [F('ort.nebel'), F('ort.sichtweite', { w: null }), F('ort.wind'), F('ort.boeig', { w: null }), F('ort.windRichtung')]
    },
    {
      id: 'vo_boden', phase: 'Örtlichkeit', luft: true, auto: autoAn, gen: ['ort'],
      title: d => (strOderOffen(d) ? 'Wie ist die Fahrbahn?' : 'Wie ist der Boden?'),
      lead: d => (has(get(d, 'ort.naesse')) ? 'Die Nässe ist aus der Schnellwahl vorbelegt – nur ändern, wenn es nicht stimmt.' : 'Belag und Nässe.'),
      fields: [F('ort.belag'), F('ort.naesse')]
    },
    {
      id: 'vo_winter', phase: 'Örtlichkeit', luft: true, gen: ['ort'], when: winterlich, title: 'Winterglätte?',
      lead: d => (num(get(d, 'ort.temp')) != null ? `Bei ${String(num(get(d, 'ort.temp'))).replace('.', ',').replace('-', '−')} °C: Ist es glatt? Nichts davon – einfach weiter.` : 'Um diese Jahreszeit: Ist es glatt? Nichts davon – einfach weiter.'),
      fields: [F('ort.winter'), F('ort.schneehoehe', { w: null }), F('ort.winterdienst')]
    },
    {
      id: 'vo_decke', phase: 'Örtlichkeit', luft: true, gen: ['ort'],
      title: d => (strOderOffen(d) ? 'Zustand der Fahrbahn' : 'Zustand des Belags'), lead: 'Schäden, Markierungen, Verschmutzung. Unauffällig? Dann weiter.',
      fields: [F('ort.decke'), F('ort.markierung'), F('ort.schmutz'), F('ort.schmutzGlatt', { w: null })]
    },
    {
      id: 'vo_sicht', phase: 'Örtlichkeit', luft: true, auto: autoAn, gen: ['ort'], title: 'Wie ist die Sicht?',
      lead: d => (['dunkel', 'morgen', 'abend'].includes(get(d, 'ort.licht')) ? 'Bei Dunkelheit oder Dämmerung zählt auch die Beleuchtung.' : 'Sichtverhältnisse an der Unfallstelle.'),
      fields: [F('ort.sicht'), F('ort.sichtGrund'), F('ort.sonneRichtung'), F('ort.sichtText')]
    },
    {
      id: 'vo_verkehr', phase: 'Örtlichkeit', luft: true, gen: ['ort'], title: 'Wie viel ist los?', lead: 'Verkehr, Fußgänger und die Belegung der Parkplätze bei der Aufnahme.',
      fields: [F('ort.verkehr'), F('ort.verkehrAnlass'), F('ort.fussRad'), F('ort.parken')]
    },

    /* ---------- Umfeld: Kameras, Zeugensuche, Dritte ---------- */
    {
      id: 'vo_kamera', phase: 'Umfeld', luft: true, auto: autoAn, gen: ['mass'], title: 'Gibt es Kameras im Umfeld?',
      lead: d => (strOderOffen(d) ? 'Anliegende Firmen, Tankstellen, Haltestellen, Türklingeln mit Kamera, Dashcams.' : 'Kameras am Markt oder im Parkhaus, Tankstellen, Dashcams in den Nachbarfahrzeugen.'),
      fields: [F('massnahmen.kamera', { l: 'Auf Kameras geprüft?', h: null }), F('massnahmen.kameraErgebnis'), F('massnahmen.kameraText')]
    },
    {
      id: 'vo_zeugensuche', phase: 'Umfeld', luft: true, auto: autoAn, gen: ['mass'], title: 'Nach (weiteren) Zeugen gesucht?',
      lead: d => (strOderOffen(d) ? 'Anwohner, Geschäfte, daneben abgestellte Fahrzeuge mit passenden Schäden.' : 'Marktpersonal, andere Kunden, daneben abgestellte Fahrzeuge mit passenden Schäden.'),
      fields: [
        F('massnahmen.zeugensuche', { l: 'Aktiv nach Zeugen gesucht?' }), F('massnahmen.zeugensucheArt'), F('massnahmen.zeugensucheErgebnis', { w: null }),
        F('zg.vorhanden', { l: 'Dabei Zeugen gefunden?', h: 'Bei „Ja“ kommen die Zeugen-Folien dazu – über „Alle“ oben erreichst du sie direkt.', when: d => get(d, 'massnahmen.zeugensucheErgebnis') === 'hinweise' && get(d, 'zg.vorhanden') !== 'ja' })
      ]
    },
    {
      id: 'vo_dritte', phase: 'Umfeld', luft: true, auto: autoAn, gen: ['dritte'], title: 'Hat sonst jemand etwas mitgeteilt?', lead: 'Anwohner, Marktleitung, Angehörige – keine Unfallzeugen.',
      fields: [F('dritte.vorhanden', { l: 'Angaben Dritter?' }), F('dritte.text')]
    },
    {
      id: 'vo_hinweise2', phase: 'Umfeld', luft: true, auto: autoAn, gen: ['deutung'], when: d => get(d, 'gesch.verdacht') === 'nein' && !hinweise(d) && spaeteQuellen(d).length > 0,
      title: 'Haben sich daraus Hinweise ergeben?',
      lead: d => `${cap(werN(d))} selbst hatte keine. Inzwischen gibt es: ${C.joinList(spaeteQuellen(d))}.`,
      fields: [F('taeter.hinweise', { l: 'Hinweise auf den Verursacher?', h: 'Bei „Ja“ folgen die Fragen zum Verursacherfahrzeug.' }), F('taeter.quelle')]
    },

    /* ---------- Vor dem Abrücken: Personalien mit Ausweis, Verbleib des Fahrzeugs ---------- */
    {
      id: 'vo_personalien', phase: 'Abrücken', luft: true, gen: ['ub', 'zeugen'],
      title: 'Personalien', lead: 'Jetzt mit Ausweis: Vorname, Geburtsdatum, Anschrift und Telefon.',
      fields: [{ k: 'gesch', t: 'person', l: 'Geschädigte/r (UB 02)', fields: PERSON_FIELDS }, Object.assign(zKarten([{ k: 'p', t: 'person', l: 'Personalien', fields: ['geb', 'anschrift', 'email'] }]), { when: zeugenJa })]
    },
    {
      id: 'vo_verbleib', phase: 'Abrücken', luft: true, auto: autoAn, gen: ['fz'], title: d => `Was passiert mit ${fzD(d)}?`, lead: 'Fahrbereit, und wo bleibt das Fahrzeug?',
      fields: [F('ub02.fahrbereit', { w: null }), F('ub02.verbleib')]
    }
  ];

  /* ---------- Abschluss: was sich auch im Wagen nachtragen lässt ---------- */
  const VO_ENDE = [
    {
      id: 'vo_einsatz', phase: 'Abschluss', luft: true, gen: ['einsatz'], title: 'Wann kam der Einsatz?',
      lead: d => (eintreff(d) ? `Die Aufnahme hast du um ${eintreff(d)} Uhr gestartet.` : 'Uhrzeit der Einsatzübernahme und Meldeweg.'),
      fields: [
        { t: 'preset', l: 'Vor dem Start der Aufnahme', when: d => hm(eintreff(d)) != null, o: d => [5, 10, 15, 20, 30].map(n => [`${n} Min`, { 'einsatz.zeit': hmStr(hm(eintreff(d)) - n) }, hmStr(hm(eintreff(d)) - n) + ' Uhr', STILL]) },
        F('einsatz.zeit', { w: null }),
        F('einsatz.datum', { w: null }),
        F('einsatz.meldeweg')
      ]
    },
    {
      id: 'vo_anfahrt', phase: 'Abschluss', luft: true, gen: ['einsatz'], title: 'Einsatzmittel und Anfahrt', lead: 'Rufname und was euch auf der Anfahrt aufgefallen ist.',
      fields: [F('einsatz.rufname', { w: null }), F('einsatz.anfahrt')]
    },
    {
      id: 'vo_eintreff', phase: 'Abschluss', luft: true, gen: ['eintreff'], title: 'Was habt ihr beim Eintreffen vorgefunden?', lead: 'Leer lassen übernimmt den Standardsatz aus deinen Antworten – er steht unten unter „So steht es im Bericht“.',
      fields: [F('spuren.eintreff.text', { l: 'Eintreffsituation (optional)' })]
    },
    {
      id: 'vo_mitteilung', phase: 'Abschluss', luft: true, auto: autoAn, gen: ['mass'], title: 'Unfallmitteilung und Fragebogen',
      lead: d => `Hat ${werN(d)} die Durchschrift bekommen?`,
      fields: [schnell('massnahmen1'), F('massnahmen.unfallmitteilung'), F('gesch.fragebogen')]
    },
    {
      id: 'vo_bilder', phase: 'Abschluss', luft: true, auto: autoAn, gen: ['mass'], title: 'Lichtbilder gefertigt?', lead: 'Bei einer Verkehrsunfallflucht Pflicht – Übersicht und Details mit Maßstab.',
      fields: [F('massnahmen.lichtbilder'), F('massnahmen.lichtbilderAnzahl', { w: null }), F('massnahmen.mappe', { w: null })]
    },
    {
      id: 'vo_akte', phase: 'Abschluss', luft: true, gen: ['mass'], title: 'Skizze und Aktenzeichen',
      fields: [F('massnahmen.skizze', { w: null }), F('massnahmen.az', { w: null })]
    },
    {
      id: 'vo_asservate', phase: 'Abschluss', luft: true, auto: autoAn, gen: ['mass'], title: 'Asservate zum Vorgang genommen?',
      lead: d => (asservatVorschlag(d) ? `Aus der Spurensicherung: ${asservatVorschlag(d)}.` : 'Folien, Lackproben, Fahrzeugteile.'),
      fields: [F('massnahmen.asservate', { l: 'Asservate?' }), F('massnahmen.asservateText')]
    },
    {
      id: 'vo_sonst', phase: 'Abschluss', luft: true, gen: ['mass'], title: 'Noch etwas veranlasst?', lead: 'Nichts davon? Einfach weiter.',
      fields: [F('massnahmen.sonstige'), F('massnahmen.weiteres')]
    },
    {
      id: 'vo_spurenbild', phase: 'Bewertung', luft: true, auto: autoAn, gen: ['deutung', 'hergang'], title: 'Wofür spricht das Spurenbild?', lead: 'Deine eigene Einschätzung – daraus entsteht der vermutliche Hergang.',
      fields: [F('bewertung.hergangArt', { l: 'Das Spurenbild spricht für' }), F('bewertung.uebereinstimmung')]
    },
    {
      id: 'vo_hergang', phase: 'Bewertung', luft: true, gen: ['hergang'], title: 'Vermutlicher Unfallhergang', lead: 'Leer lassen übernimmt den grauen Vorschlag.',
      fields: [F('bewertung.hergang', { l: 'Hergang (optional)' })]
    },
    {
      id: 'vo_wider', phase: 'Bewertung', luft: true, auto: autoAn, gen: ['wider', 'deutung'], title: 'Widersprüche oder Auffälligkeiten?', lead: 'Passt alles zusammen, zweimal „Nein“ – fertig.',
      fields: [F('bewertung.widersprueche'), F('bewertung.widerspruecheText'), F('bewertung.manipulation'), F('bewertung.manipulationText')]
    },
    {
      id: 'vo_namen', phase: 'Bewertung', luft: true, gen: ['ub'], title: 'Namen im Bericht?', lead: 'Zum Schluss: Rollen und Ordnungsnummern oder Klarnamen.',
      fields: [F('meta.klarnamen'), { t: 'preset', l: 'Alles noch einmal in der großen Maske sehen?', o: [['Zur ausführlichen Maske', { 'meta.modus': 'voll' }, 'Dieselben Angaben, alle Fragen auf wenigen Seiten', { toast: 'Ausführliche Maske – deine Angaben bleiben erhalten' }]] }]
    }
  ];

  /* ---------- Beide Masken in einer Liste: der Modus entscheidet, welche Folien zu sehen sind ---------- */
  // Die Folien nach der Aufnahme (Halteranschrift, Person am Steuer, Beschuldigte/r, Fahrzeug UB 01) gehören zu beiden Masken.
  const BEIDE = new Set(['halter', 'teile01', 'fahrer', 'besch', 'besch2']);
  STEPS.forEach(s => { const w = s.when; s.when = BEIDE.has(s.id) ? d => !!modus(d) && (!w || w(d)) : d => voll(d) && (!w || w(d)); });
  [...VO, ...VO_ENDE].forEach(s => { if (s.id === 'vo_wahl') return; const w = s.when; s.when = d => vo(d) && (!w || w(d)); });
  // Aus der ausführlichen Maske zurück in den Vor-Ort-Modus (nur, wo er passt: abgestelltes Fahrzeug, Aufnahme am Unfallort)
  STEPS[0].fields.push({ t: 'preset', l: 'Stehst du an der Unfallstelle?', when: d => geparkt(d) && !aufWache(d) && ['', 'vorort'].includes(kontakt(d)), o: [['Vor-Ort-Modus', { 'meta.modus': 'vorort' }, 'Eine Frage je Seite, in der Reihenfolge des Gesprächs', { call: 'voWechsel', toast: 'Vor-Ort-Modus – deine Angaben bleiben erhalten' }]] });
  STEPS.splice(0, STEPS.length, ...VO, ...STEPS, ...VO_ENDE);
  root.WVUF_VO = { modus, hm };

  root.WVUF_STEPS = STEPS;
})(typeof window !== 'undefined' ? window : globalThis);

/* ======================= Textgenerator ======================= */
/*
 * Gliederung exakt nach Anlage 6 des Erlasses (1.1 … 6.3). Leere Pflichtangaben erscheinen als [Platzhalter].
 * Personen werden über Rolle + Ordnungsnummer bezeichnet (UB 01 Verursacher, UB 02 geschädigte Person,
 * UB 03 … weitere Geschädigte, Z 01 … Zeugen); Klarnamen nur auf Wunsch (DA 1.2).
 */
(function (root) {
  'use strict';
  const C = root.WVUF_CORE;
  const { get, str, has, num, cap, arr, numWord, euro, joinList, fmtDate, fmtTime, when, period, PH, person, crewText, vehicle, vehicleG, partText, slot, sent } = C;
  const N2 = n => String(n).padStart(2, '0');
  const P = (...xs) => xs.filter(s => has(s)).join(' ');          // Sätze zu einem Absatz
  const B = (...xs) => xs.filter(s => has(s)).join('\n\n');       // Absätze zu einem Block
  const hasObj = o => o && typeof o === 'object' && Object.keys(o).some(k => { const v = o[k]; return Array.isArray(v) ? v.length : v && typeof v === 'object' ? hasObj(v) : has(v); });
  /** „Führer“ / „Führerin“ / „fahrzeugführende Person“ – passend zur Person */
  const fuehrer = p => (p.g === 'w' ? 'Führerin' : p.g === 'd' ? 'fahrzeugführende Person' : 'Führer');
  const halterW = p => (p.g === 'w' ? 'Halterin' : p.g === 'd' ? 'haltende Person' : 'Halter');
  const deNum = n => String(n).replace('.', ',');

  /* ---------- Kontext: Personen & Fahrzeuge mit passender Referenz ---------- */
  function ctx(d) {
    const kl = get(d, 'meta.klarnamen') === 'ja';
    const g = person('gesch', get(d, 'gesch'), { klarnamen: kl, nr: 'UB 02' });
    const b = person('besch', get(d, 'taeter.person'), { klarnamen: kl, nr: 'UB 01' });
    const pe = get(d, 'taeter.personen') || {};
    const f = person('fahrer', { geschlecht: pe.fahrer === 'w' ? 'w' : pe.fahrer === 'm' ? 'm' : 'd' });
    const istFz = get(d, 'ub02.typ') !== 'sache';
    const geparkt = istFz && get(d, 'ub02.zustand') !== 'fahrend';
    const zg = get(d, 'zg.vorhanden');
    const zeugen = (zg === 'nein' ? [] : arr(get(d, 'zeugen'))).filter(hasObj).map((z, i) => ({ z, i, nr: 'Z ' + N2(i + 1), p: person('zeuge', z.p, { klarnamen: kl, nr: 'Z ' + N2(i + 1) }) }));
    const weitere = get(d, 'ub02.weitere') === 'ja' ? arr(get(d, 'weitere')).filter(hasObj).map((w, i) => ({ w, nr: 'UB ' + N2(i + 3), h: person(w.typ === 'sache' ? 'eigent' : 'halter', w.halter, { klarnamen: kl, nr: 'UB ' + N2(i + 3) }) })) : [];
    const kontakt = get(d, 'gesch.kontakt') || ({ ja: 'vorort', nein: 'telefon' }[get(d, 'gesch.anwesend')] || '');
    const hinweise = get(d, 'taeter.hinweise') === 'ja';
    return {
      d, kl, g, b, f, istFz, geparkt, fahrend: istFz && !geparkt, zeugen, weitere, kontakt, erreicht: kontakt !== 'nein',
      fz02: get(d, 'ub02.fz') || {}, fz01: get(d, 'taeter.fz') || {},
      hinweise, ermittelt: hinweise && get(d, 'taeter.ermittlung.fahrerErmittelt') === 'ja', angetroffen: hinweise && get(d, 'taeter.ermittlung.fzAngetroffen') === 'ja',
      strasse: get(d, 'ort.art') === 'strasse'
    };
  }

  /* ---------- Zeit & Ort als Phrasen ---------- */
  function zeitPhrase(d) {
    const z = get(d, 'zeit') || {};
    if (z.art === 'zeitpunkt') return when(z.datum, z.zeit) || PH('Unfallzeit');
    if (z.art === 'zeitraum') return period(z.vonDatum, z.vonZeit, z.bisDatum, z.bisZeit) || PH('Unfallzeitraum');
    if (z.art === 'unbekannt') return 'zu einem nicht näher bekannten Zeitpunkt';
    return PH('Unfallzeit');
  }
  const STRASSENTYP = { gemeinde: 'Gemeindestraße', kreis: 'Kreisstraße', land: 'Landesstraße', bundes: 'Bundesstraße', bab: 'Bundesautobahn' };
  const reineNr = s => /^\d+\s*[a-z]?(\s*[-–/]\s*\d+\s*[a-z]?)?$/i.test(str(s));
  /** Ort: die ausführliche Maske schreibt ort.stadt, die Straßenauswahl (Vor-Ort-Modus) ort.ort – gelesen wird beides. */
  const stadt = o => str(o && o.stadt) || str(o && o.ort);
  /** Ortsteil; „-“ heißt in der Straßenauswahl „ohne Ortsteil“. */
  const ortsteil = o => (str(o && o.ortsteil) === '-' ? '' : str(o && o.ortsteil));
  const istVo = d => get(d, 'meta.modus') === 'vorort';
  function adresse(d, kurz = false) {
    const o = get(d, 'ort') || {};
    const s = [str(o.strasse) || PH('Straße'), str(o.hausnr)].filter(Boolean).join(' ');
    if (kurz) return s + (stadt(o) ? ' in ' + stadt(o) : '');
    return s + ', ' + [str(o.plz), stadt(o) || PH('Ort')].filter(Boolean).join(' ') + (ortsteil(o) ? ' (Ortsteil ' + ortsteil(o) + ')' : '');
  }
  /**
   * Straßenname hinter „auf der …“ / „am Fahrbahnrand der …“: Namen auf -straße, -allee, -gasse stehen für sich
   * („der Bahnhofstraße“), alle anderen mit Gattungswort („der Straße „Am Fichtenbusch““, „der Straße „Lindenweg““).
   */
  const strName = o => (!has(o.strasse) ? PH('Straße') : /(stra(ß|ss)e|str\.|allee|gasse|chaussee|promenade)$/i.test(str(o.strasse)) ? str(o.strasse) : `Straße „${str(o.strasse)}“`);
  /** „der Bahnhofstraße in Höhe der Hausnummer 12 in Steinfurt“ */
  function strassePhrase(d) {
    const o = get(d, 'ort') || {};
    const nr = has(o.hausnr) ? (reineNr(o.hausnr) ? ' in Höhe der Hausnummer ' + str(o.hausnr) : ' (' + str(o.hausnr) + ')') : '';
    return strName(o) + nr + (stadt(o) ? ' in ' + stadt(o) : '');
  }
  /**
   * Ortsangabe im Satz: „am rechten Fahrbahnrand der Bahnhofstraße …“ / „auf dem Parkplatz des REWE-Marktes,
   * Bahnhofstraße 12 in Steinfurt“. mitte = true schließt die Apposition mit Komma, wenn der Satz weitergeht.
   */
  function ortKurz(d, mitte = false) {
    const o = get(d, 'ort') || {};
    if (o.art === 'strasse' || !has(o.art)) {
      const seite = get(d, 'ub02.park.seite');
      return (seite === 'links' ? 'am linken Fahrbahnrand der ' : seite === 'rechts' ? 'am rechten Fahrbahnrand der ' : 'auf der ') + strassePhrase(d);
    }
    const zu = slot(o.zugehoerigkeit);
    const art = o.art === 'parkhaus' ? 'im Parkhaus' : o.art === 'parkplatz' ? 'auf dem Parkplatz' : 'auf der Fläche';
    return art + (zu ? ' ' + zu : '') + ', ' + adresse(d, true) + (mitte ? ',' : '');
  }
  /** „in Queraufstellung vorwärts eingeparkt“ / „in einer Parkbucht abgestellt“ */
  function parkArt(d) {
    const p = get(d, 'ub02.park') || {};
    const ri = { vorwaerts: 'vorwärts', rueckwaerts: 'rückwärts' }[p.richtung];
    const ord = { laengs: 'in Längsaufstellung', quer: 'in Queraufstellung', schraeg: 'in Schrägaufstellung', bucht: 'in einer Parkbucht', stellplatz: 'auf einem markierten Stellplatz', frei: '' }[p.ordnung] || '';
    return [ord, ri ? ri + ' eingeparkt' : 'abgestellt'].filter(Boolean).join(' ');
  }
  /** Fahrzeug ohne Artikel: „Pkw“ */
  const fzNoun = (fz, kasus = 'akk') => vehicle(fz, kasus, false).split(' ').slice(1).join(' ');
  /** Akkusativ-Artikel + Partizip: „den … abgestellten Pkw“ / „das … abgestellte Kraftrad“ */
  const akkPart = (fz, mid, part) => { const g = vehicleG(fz); return `${{ m: 'den', n: 'das', w: 'die' }[g]} ${mid} ${part}${g === 'm' ? 'en' : 'e'} ${fzNoun(fz)}`; };

  /* ======================= Sätze, die überall gleich gebaut sind ======================= */
  /** Stabiler Vergleich – der Tresor sortiert die Schlüssel, sonst gälte nach jedem Laden alles als geändert. */
  const stab = v => (Array.isArray(v) ? '[' + v.map(stab).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + stab(v[k])).join(',') + '}' : JSON.stringify(v ?? null));
  const gleich = (a, b) => stab(a) === stab(b);
  const form = (v, F, e = {}) => (typeof v === 'function' ? v(F, e) : v);
  const liste = v => (Array.isArray(v) ? v : [v]);
  const uniq = L => [...new Set(L.filter(Boolean))];
  /** Handlungen in der Reihenfolge, in der sie geschehen: erst abbremsen, dann anhalten – „ausgestiegen“ bringt das Anhalten mit. */
  const VORN = [C.BEM.bremst.n, C.BEM.bremst.kj, C.BEM.angehalten.n, C.BEM.angehalten.kj];
  const ordne = T => T.map((t, i) => [t, VORN.indexOf(t) < 0 ? 10 + i : VORN.indexOf(t) % 2 + Math.floor(VORN.indexOf(t) / 2) * 2]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
  /** „dieser“ / „diese“ – wenn die Person am Steuer schon genannt ist und ein Pronomen mehrdeutig wäre. */
  const dies = F => ({ m: 'dieser', w: 'diese' }[F.g] || 'diese Person');
  const crewListe = d => arr(get(d, 'einsatz.kraefte')).filter(c => c && has(c.name));
  /** Amtsbezeichnung auf -in: Beamtin. */
  const weiblich = grad => /in$/.test(str(grad));
  const beamte = d => { const L = crewListe(d); return L.length && L.every(c => weiblich(c.grad)) ? 'Beamtinnen' : 'Beamten'; };
  /**
   * Wem gegenüber die Angaben gemacht wurden – wie in den Schilderungen: allen eingesetzten Beamten (Vorgabe) oder nur der
   * belehrenden Person („diesem gegenüber“). Ist nur eine Person eingesetzt, steht ihr Name bzw. „diesem/dieser gegenüber“.
   */
  function gegenueber(d, p) {
    const L = crewListe(d), bel = str(p && p.belehrtVon), belW = weiblich(bel.split(/\s+/)[0]);
    if (bel && (p.gegen === 'bel' || L.length === 1)) return belW ? 'dieser gegenüber' : 'diesem gegenüber';
    if (L.length === 1) return 'gegenüber ' + [str(L[0].grad), str(L[0].name)].filter(Boolean).join(' ');
    return `gegenüber den eingesetzten ${beamte(d)}`;
  }
  /** „Nach erfolgter zeugenschaftlicher Belehrung durch POK Kies machte sie gegenüber den eingesetzten Beamten sinngemäß folgende Angaben:“ */
  function einleitung(d, p, wer) {
    p = p || {};
    const g = gegenueber(d, p), durch = has(p.belehrtVon) ? ' durch ' + str(p.belehrtVon) : '';
    if (p.belehrt === 'ja') return `Nach erfolgter zeugenschaftlicher Belehrung${durch} machte ${wer} ${g} sinngemäß folgende Angaben:`;
    if (p.belehrt === 'nein') return `Im Rahmen der informatorischen Befragung machte ${wer} ${g.replace(/^(diese[mr]) gegenüber$/, 'gegenüber den eingesetzten Beamten')} sinngemäß folgende Angaben:`;
    return `${PH('Belehrung')} ${cap(wer)} machte ${g.replace(/^(diese[mr]) gegenüber$/, 'gegenüber den eingesetzten Beamten')} sinngemäß folgende Angaben:`;
  }

  /* ======================= 1 Allgemeines ======================= */
  function allg1(d) {
    const e = get(d, 'einsatz') || {};
    const crew = arr(e.kraefte).filter(k => has(k && k.name));
    const wer = crew.length ? crewText(crew) : PH('eingesetzte Kräfte');
    const ruf = has(e.rufname) ? ` (${str(e.rufname)})` : '';
    const viele = crew.length > 1;
    const wann = cap(when(e.datum, e.zeit, 'um') || PH('Datum/Uhrzeit'));
    let s1;
    if (e.meldeweg === 'streife') s1 = `${wann} ${viele ? 'wurden' : 'wurde'} ${wer}${ruf} während des Streifendienstes an der Örtlichkeit ${adresse(d, true)} auf eine Verkehrsunfallflucht mit Sachschaden aufmerksam.`;
    else {
      const weg = { leitstelle: 'über die Leitstelle', telefon: 'nach telefonischer Mitteilung bei der Polizeiwache', wache: 'nach persönlicher Vorsprache auf der Polizeiwache', online: 'aufgrund einer Online-Anzeige' }[e.meldeweg] || '';
      s1 = `${wann} ${viele ? 'erhielten' : 'erhielt'} ${wer}${ruf} ${weg ? weg + ' ' : ''}den Einsatz „Verkehrsunfallflucht mit Sachschaden“ an der Örtlichkeit ${adresse(d, true)}.`;
    }
    let s3 = '';
    if (e.aufnahmeort === 'wache') {
      s3 = 'Die Unfallaufnahme erfolgte zunächst als Protokollaufnahme auf der Polizeiwache.';
      if (e.unfallstelleAufgesucht === 'ja') s3 += ' Im Anschluss wurde die Unfallstelle aufgesucht, um die Sachverhaltsdarstellung mit dem Spurenbild abzugleichen und weitere Ermittlungsansätze zu prüfen.';
      else if (e.unfallstelleAufgesucht === 'nein') s3 += ' Die Unfallstelle wurde nicht aufgesucht.';
    } else if (e.aufnahmeort === 'unfallort') s3 = 'Die Unfallaufnahme erfolgte am Unfallort.';
    const anf = has(e.anfahrt) ? `Während der Anfahrt ${slot(e.anfahrt)}.` : '';
    return B(P(s1, s3), anf);
  }
  /** Eintreffsituation – ohne Uhrzeit: Sie steht schon in der Einsatzübernahme, beim Eintreffen zählt, was vorgefunden wurde. */
  function eintreffText(d) {
    const e = get(d, 'einsatz') || {}, s = get(d, 'spuren.eintreff') || {};
    if (e.aufnahmeort === 'wache' && e.unfallstelleAufgesucht !== 'ja') return '';
    const x = ctx(d);
    let s1;
    if (has(s.text)) s1 = `Beim Eintreffen ${slot(s.text)}.`;
    else if (x.istFz && x.geparkt) s1 = `Beim Eintreffen stand ${vehicle(x.fz02, 'nom', true)} ${x.g.gen} ${ortKurz(d)}${x.kontakt === 'vorort' ? `; ${x.g.nom} erwartete die ${beamte(d)} dort` : ''}.`;
    else s1 = `Beim Eintreffen ${PH('Eintreffsituation: Standorte, Personen, Fahrzeuge')}.`;
    const v = s.veraendert === 'ja' ? (has(s.veraendertText) ? `Vor dem Eintreffen ${slot(s.veraendertText)}.` : 'Die Unfallstelle war vor dem Eintreffen verändert worden.') : s.veraendert === 'nein' ? 'Verändert worden war an der Unfallstelle bis dahin nichts.' : '';
    const f = s.fotos === 'ja' ? 'Die Situation wurde zunächst mit Übersichtsaufnahmen festgehalten.' : '';
    return P(s1, v, f);
  }

  /* ======================= 2 Objektiver Befund ======================= */
  /* ---------- Unfallort ---------- */
  function ort(d) {
    const o = get(d, 'ort') || {}, x = ctx(d);
    const out = [];
    if (o.art === 'strasse') {
      const lage = o.lage === 'innerorts' ? 'innerorts gelegene ' : o.lage === 'ausserorts' ? 'außerorts gelegene ' : '';
      const typ = STRASSENTYP[o.strassentyp] || 'Straße';
      const nr = has(o.hausnr) ? (reineNr(o.hausnr) ? ' in Höhe der Hausnummer ' + str(o.hausnr) : ' (' + str(o.hausnr) + ')') : '';
      out.push(`Bei der Unfallörtlichkeit handelt es sich um die ${lage}${typ} ${has(o.strasse) ? '„' + str(o.strasse) + '“' : PH('Straße')}${nr}, ${[str(o.plz), stadt(o) || PH('Ort')].filter(Boolean).join(' ')}${ortsteil(o) ? ' (Ortsteil ' + ortsteil(o) + ')' : ''}.`);
    } else {
      const was = o.art === 'parkhaus' ? 'das Parkhaus' : o.art === 'parkplatz' ? 'den Parkplatz' : 'die Verkehrsfläche';
      out.push(`Bei der Unfallörtlichkeit handelt es sich um ${was}${has(o.zugehoerigkeit) ? ' ' + slot(o.zugehoerigkeit) : ''}, ${adresse(d)}.`);
      if (o.oeffentlich === 'ja') out.push('Die Fläche ist für jedermann zugänglich und damit öffentlicher Verkehrsraum.');
      else if (o.oeffentlich === 'nein') out.push('Die Fläche ist nicht für jedermann zugänglich (Zugang nur für Berechtigte); nach den Feststellungen vor Ort handelt es sich nicht um öffentlichen Verkehrsraum.');
      else if (o.oeffentlich === 'unklar') out.push('Ob die Fläche öffentlicher Verkehrsraum ist, bedarf der Prüfung durch die Sachbearbeitung.');
    }
    if (has(o.position)) out.push(`Die Unfallstelle befindet sich ${slot(o.position)}.`);
    if (o.ortSicher === 'unsicher' && x.erreicht) out.push(`${x.g.Nom} konnte den Unfallort nicht mit Sicherheit angeben.`);
    const p1 = out.join(' ');

    const v = [];
    if (o.art === 'strasse') {
      const t = num(o.tempo);
      if (t != null) {
        const grund = { vz274: 'angeordnet durch Zeichen 274', zone: `angeordnet als Tempo-${t}-Zone, Zeichen 274.1`, ortschaft: 'innerhalb geschlossener Ortschaft', bereich: 'im verkehrsberuhigten Bereich' }[o.tempoGrund];
        v.push(`Die zulässige Höchstgeschwindigkeit beträgt dort ${t} km/h${grund ? ' (' + grund + ')' : ''}.`);
      }
      const fs = num(o.fahrstreifen);
      const tr = { keine: 'nicht durch eine Markierung getrennt', leitlinie: 'durch eine unterbrochene Leitlinie getrennt', mittellinie: 'durch eine durchgezogene Linie getrennt', doppel: 'durch eine doppelte durchgezogene Linie getrennt', mittelstreifen: 'baulich durch einen Mittelstreifen getrennt' }[o.trennung];
      const fsw = fs === 1 ? 'einen Fahrstreifen' : numWord(fs) + ' Fahrstreifen';
      if (fs != null && tr) v.push(`Die Fahrbahn verfügt über ${fsw} je Richtung; die Fahrtrichtungen sind ${tr}.`);
      else if (fs != null) v.push(`Die Fahrbahn verfügt über ${fsw} je Richtung.`);
      else if (tr) v.push(`Die Fahrtrichtungen sind ${tr}.`);
      const po = { laengs: 'Am Fahrbahnrand wird in Längsaufstellung geparkt.', quer: 'Am Fahrbahnrand wird in Queraufstellung geparkt.', schraeg: 'Am Fahrbahnrand wird in Schrägaufstellung geparkt.', bucht: 'Entlang der Fahrbahn sind Parkbuchten angelegt.', verbot: 'Im Bereich der Unfallstelle besteht ein Parkverbot.' }[o.parkordnung];
      if (po) v.push(po);
      const vl = { gerade: 'verläuft gerade', links: 'verläuft in einer Linkskurve', rechts: 'verläuft in einer Rechtskurve', kreuzung: 'liegt im Bereich einer Kreuzung bzw. Einmündung' }[o.verlauf];
      const st = { eben: 'ist eben', gefaelle: 'weist ein Gefälle auf', steigung: 'weist eine Steigung auf' }[o.steigung];
      const fr = has(o.fahrtrichtung) ? ` (bezogen auf die Fahrtrichtung ${slot(o.fahrtrichtung)})` : '';
      if (vl && st) v.push(`Der Streckenabschnitt ${vl} und ${st}${fr}.`);
      else if (vl || st) v.push(`Der Streckenabschnitt ${vl || st}${fr}.`);
      const BES = { engstelle: 'eine Engstelle', baustelle: 'eine Arbeitsstelle', kuppe: 'eine Kuppe', bushalt: 'eine Bushaltestelle', fgue: 'ein Fußgängerüberweg', radweg: 'eine Radverkehrsanlage', einbahn: 'eine Einbahnstraßenregelung', spielstr: 'ein verkehrsberuhigter Bereich' };
      const bes = arr(o.besonderheiten).map(k => BES[k]).filter(Boolean);
      if (bes.length) v.push(`Als Besonderheit ${bes.length > 1 ? 'sind' : 'ist'} ${joinList(bes)} vorhanden.`);
    }
    // Örtlichkeit · Straße und Verkehrsregelung · Verhältnisse vor Ort (ein zusammenhängender Absatz)
    return B(p1, v.join(' '), C.verhText(o, o.art));
  }

  /* ---------- Spuren auf der Fahrbahn (dazu Spuren an Pollern, Zäunen, Wänden – ein eigener Abschnitt entfällt) ---------- */
  function spurenFahrbahn(d) {
    const f = get(d, 'spuren.fahrbahn') || {}, so = get(d, 'spuren.sonst') || {};
    const wo = get(d, 'ort.art') === 'strasse' ? 'Auf der Fahrbahn' : 'Auf der Verkehrsfläche';
    const an = so.vorhanden === 'ja' ? (has(so.text) ? slot(so.text) : PH('Gegenstand')) : '';
    if (f.vorhanden === 'nein') return P(`${wo} und im näheren Umfeld der Unfallstelle wurden keine unfallbezogenen Spuren festgestellt.`, an ? `Spuren fanden sich jedoch an ${an}.` : '');
    if (f.vorhanden !== 'ja') return P(PH('Spuren auf der Fahrbahn: ja/nein'), an ? `Spuren fanden sich an ${an}.` : '');
    const ART = { splitter: 'Glas- bzw. Kunststoffsplitter', teile: 'Fahrzeugteile', lack: 'Lackpartikel', reifen: 'Reifen- bzw. Rangierspuren', fluessig: 'Flüssigkeitsspuren', schmutz: 'Schmutzabwurf', kratz: 'Kratzspuren am Boden' };
    const a = arr(f.arten).map(k => ART[k]).filter(Boolean);
    const out = [`${wo} ${a.length ? 'wurden ' + joinList(a) + ' festgestellt' : 'wurden unfallbezogene Spuren festgestellt'}.`];
    const lage = has(f.text) ? `befanden sich ${slot(f.text)}` : '', ges = f.gesichert === 'ja' ? 'wurden fotografisch dokumentiert und, soweit möglich, gesichert' : '';
    if (lage || ges) out.push(`Sie ${[lage, ges].filter(Boolean).join(' und ')}.`);
    if (f.gesichert === 'nein') out.push('Eine Sicherung war nicht möglich bzw. nicht erforderlich.');
    if (an) out.push(`Weitere Spuren fanden sich an ${an}.`);
    return out.join(' ');
  }

  /* ---------- Spuren in/an den Fahrzeugen bzw. an der beschädigten Sache ---------- */
  const fzTitel = x => (x.istFz || x.angetroffen || x.weitere.some(e => e.w.typ !== 'sache') ? 'Spuren in/an den Fahrzeugen' : 'Spuren an der beschädigten Sache');
  function fahrzeuge(d) {
    const x = ctx(d), T = [];
    if (x.angetroffen) T.push(['Fahrzeug UB 01', fzUB01(d, x)]);
    T.push(x.istFz ? ['Fahrzeug UB 02', fzUB02(d, x)] : ['Beschädigte Sache', sacheText(d, x)]);
    x.weitere.forEach(e => T.push(e.w.typ === 'sache' ? [`Sache ${e.nr}`, weitereSache(e)] : [`Fahrzeug ${e.nr}`, weiteresFz(e, x)]));
    // Überschriften der Fahrzeuge nur, wenn es mehr als eines gibt
    return T.length > 1 ? T.map(([h, t]) => `${h}\n${t}`).join('\n\n') : T[0][1];
  }
  /** Das Verursacherfahrzeug, wo es angetroffen wurde – Beschädigungen wie beim beschädigten Fahrzeug. */
  function fzUB01(d, x) {
    const t = get(d, 'taeter') || {}, e = t.ermittlung || {};
    const fz = cap(vehicle(x.fz01, 'nom', true));
    const anschr = e.anschrift === 'ja' && e.durch !== 'zuarbeit';
    let s1;
    if (has(e.fzOrt)) s1 = `${fz} ${anschr ? 'stand an der Halteranschrift' : 'befand sich'} ${slot(e.fzOrt)} und wurde dort in Augenschein genommen.`;
    else s1 = `${fz} wurde ${anschr ? 'an der Halteranschrift ' : ''}angetroffen und in Augenschein genommen.`;
    const warm = { ja: 'Die Motorhaube war zu diesem Zeitpunkt noch warm.', nein: 'Die Motorhaube war zu diesem Zeitpunkt kalt.' }[e.fzWarm] || '';
    const teile = arr(t.teile).filter(p => p && has(p.name));
    const sch = teile.length ? 'Am Fahrzeug wurden folgende Beschädigungen und Spuren festgestellt:\n' + teile.map(p => '– ' + partText(p)).join('\n') : `Beschädigungen am Fahrzeug: ${PH('keine Fahrzeugteile erfasst')}.`;
    const z = [t.spurfix === 'ja' ? 'eine Spurensicherungsfolie aufgebracht' : '', t.lackprobe === 'ja' ? 'eine Probe des Eigenlacks zu Vergleichszwecken gesichert' : ''].filter(Boolean);
    const s = P(z.length ? `Auch an diesem Fahrzeug wurde ${joinList(z)}.` : '', t.fotos === 'ja' ? 'Das Fahrzeug wurde fotografisch dokumentiert.' : '');
    return B(P(s1, warm), sch, s);
  }
  function fzUB02(d, x) {
    const u = get(d, 'ub02') || {};
    const intro = [];
    const fzFull = vehicle(x.fz02, 'nom', true);
    const poss = x.g.gen + (x.erreicht && ['fahrer', 'nutzer'].includes(get(d, 'gesch.rolle')) && has(get(d, 'gesch.firma')) ? ` (Halter: ${slot(get(d, 'gesch.firma'))})` : '');
    if (x.geparkt) {
      const p = u.park || {};
      intro.push(`${cap(fzFull)} ${poss} war ${zeitPhrase(d)} ${ortKurz(d, true)} ${parkArt(d)}.`);
      if (p.abgestelltVon === 'andere') {
        const f = person('fahrer', p.fahrer, { klarnamen: x.kl });
        intro.push(`Abgestellt hatte das Fahrzeug nicht ${x.g.nom} selbst, sondern ${x.kl && f.name ? f.name : 'eine andere Person'} (siehe Personalien).`);
      } else if (p.abgestelltVon === 'unbekannt') intro.push('Wer das Fahrzeug abgestellt hatte, ist nicht bekannt.');
      if (p.beladen === 'ja') intro.push(has(p.beladenText) ? `Das Fahrzeug war ${slot(p.beladenText)}.` : 'Das Fahrzeug war beladen bzw. besetzt.');
      else if (p.beladen === 'nein') intro.push('Es war weder beladen noch besetzt.');
    } else {
      const f = u.fahrt || {};
      const VG = { geradeaus: ['fuhr', 'geradeaus'], warten: ['stand', 'verkehrsbedingt wartend'], abbiegen: ['befand sich', 'im Abbiegevorgang'], ueberholen: ['befand sich', 'im Überhol- bzw. Vorbeifahrvorgang'], einparken: ['befand sich', 'im Einparkvorgang'], ausparken: ['befand sich', 'im Ausparkvorgang'], kreisverkehr: ['befuhr', 'den Kreisverkehr'] }[f.vorgang] || ['befand sich', PH('Fahrvorgang')];
      const tempo = num(f.tempo) && f.vorgang !== 'warten' ? ` mit ca. ${num(f.tempo)} km/h` : '';
      const ri = has(f.richtung) ? ` in Fahrtrichtung ${slot(f.richtung)}` : '';
      intro.push(`${cap(fzFull)} ${poss} ${VG[0]}${ri}${tempo} ${VG[1]}, als es ${zeitPhrase(d)} ${ortKurz(d)} zum Zusammenstoß kam.`);
      if (has(f.text)) intro.push(sent(f.text));
    }
    const teile = arr(u.teile).filter(t => t && has(t.name));
    const schaden = teile.length ? 'Am Fahrzeug wurden folgende unfallbedingte Beschädigungen und Spuren festgestellt:\n' + teile.map(t => '– ' + partText(t)).join('\n') : `Am Fahrzeug ${PH('Beschädigungen – noch keine Fahrzeugteile erfasst')}.`;
    const nach = [];
    if (u.verdeckt === 'ja') nach.push('Aufgrund der äußeren Beschädigungen können verdeckte Schäden, insbesondere an Trägerstrukturen, Befestigungspunkten und Verformungselementen, nicht ausgeschlossen werden.');
    if (u.altschaden === 'ja') nach.push(has(u.altschadenText) ? `Als Altschäden erkennbar waren ${slot(u.altschadenText)}; diese sind nicht dem Unfallgeschehen zuzuordnen.` : 'Das Fahrzeug wies abgrenzbare Altschäden auf, die nicht dem Unfallgeschehen zuzuordnen sind.');
    else if (u.altschaden === 'unklar') nach.push('Eine sichere Abgrenzung zu möglichen Altschäden war vor Ort nicht möglich.' + (has(u.altschadenText) ? ` In Betracht kommen ${slot(u.altschadenText)}.` : ''));
    else if (u.altschaden === 'nein') nach.push('Altschäden waren am Fahrzeug nicht erkennbar.');
    const w = num(u.wert);
    if (w != null) nach.push(`Den sichtbaren Sachschaden schätzen die ${beamte(d)} auf ca. ${euro(w)}.`);
    const fb = { ja: 'war fahrbereit und verkehrssicher', nein: 'war nicht mehr fahrbereit bzw. nicht verkehrssicher' }[u.fahrbereit];
    const vb = { vorort: 'verblieb am Unfallort', gefahren: `wurde von ${x.g.dat} weitergenutzt`, abgeschleppt: 'wurde abgeschleppt' }[u.verbleib];
    if (fb || vb) nach.push(`Das Fahrzeug ${[fb, vb].filter(Boolean).join(' und ')}.`);
    return B(intro.join(' '), schaden, nach.join(' '), spurenFz(d));
  }
  function spurenFz(d) {
    const s = get(d, 'spuren.fz') || {};
    const out = [];
    if (s.spurfix === 'ja') {
      const n = num(s.spurfixAnzahl), ein = n === 1;
      out.push(`Zur Sicherung von Mikrospuren ${ein ? 'wurde an der Anstoßstelle eine Spurensicherungsfolie (Spurfix) aufgebracht' : `wurden an den markanten Berührungspunkten ${n != null ? numWord(n, true) : PH('Anzahl')} Spurensicherungsfolien (Spurfix) aufgebracht`}${s.spurfixDoku === 'ja' ? (ein ? ' und nummeriert; die Klebestelle wurde beschrieben und fotografisch dokumentiert' : ' und fortlaufend nummeriert; die Klebestellen wurden beschrieben und fotografisch dokumentiert') : ''}. Die ${ein ? 'Folie liegt' : 'Folien liegen'} dem Vorgang bei.`);
    } else if (s.spurfix === 'nein') out.push('Auf das Aufbringen einer Spurensicherungsfolie wurde verzichtet.');
    if (s.lackprobe === 'ja') {
      const wie = s.lackprobeArt === 'schneiden' ? ' durch Schneiden bzw. Ausheben bis zum Träger' : s.lackprobeArt === 'abnehmen' ? ' als lose Partikel' : '';
      out.push(`${out.length ? 'Zusätzlich wurden' : 'Es wurden'} Fremdlackanriebe bzw. -splitter${wie} gesondert gesichert und dem Vorgang als Asservat beigefügt; sie eignen sich für eine Materialuntersuchung beim LKA.`);
      if (s.eigenlack === 'ja') out.push('Zu Vergleichszwecken wurde außerdem eine Probe des Eigenlacks gesichert.');
    }
    if (s.fremdteile === 'ja') out.push(P(has(s.fremdteileText) ? `Folgende Fremdteile wurden aufgefunden: ${slot(s.fremdteileText)}.` : 'Es wurden Fremdteile des Verursacherfahrzeugs aufgefunden.', s.fremdteileSicher === 'ja' ? 'Die Teile wurden sichergestellt und dem Vorgang beigefügt.' : s.fremdteileSicher === 'nein' ? 'Eine Sicherstellung erfolgte nicht.' : ''));
    else if (s.fremdteile === 'nein') out.push('Teile des Verursacherfahrzeugs fanden sich nicht.');
    if (s.fotosMassstab === 'ja') out.push(`${out.length ? 'Abschließend wurden die Beschädigungen' : 'Die Beschädigungen wurden'} mit Maßstab fotografiert, sodass die Anstoßhöhen nachvollziehbar sind.`);
    if (s.mikroskop === 'ja') out.push('Eine optische Vorauswertung der Anhaftungen (Handmikroskop) wurde im ersten Angriff durchgeführt.');
    return out.join(' ');
  }
  function weiteresFz(e, x) {
    const w = e.w, h = e.h;
    const halter = hasObj(w.halter) ? ' ' + h.firstGen : '';
    const out = [`${cap(vehicle(w.fz, 'nom', true))}${halter} wurde ebenfalls beschädigt.`];
    if (has(w.schaden)) out.push(sent(w.schaden));
    if (num(w.wert) != null) out.push(`Die Höhe des Sachschadens wird auf ca. ${euro(w.wert)} geschätzt.`);
    return out.join(' ');
  }
  /** Beschädigte Sache (statt eines Fahrzeugs) */
  function sacheText(d, x) {
    const u = get(d, 'ub02') || {};
    const a = [`Bei der beschädigten Sache handelt es sich um ${has(u.sache) ? slot(u.sache) : PH('Sache')}.`];
    if (has(u.sacheEigentuemer)) a.push(`Eigentümer bzw. zuständig ist ${slot(u.sacheEigentuemer)}.`);
    if (has(u.sacheSchaden)) a.push(`An der Sache ${slot(u.sacheSchaden)}.`);
    if (u.sacheFremdlack === 'ja') a.push(has(u.sacheFarbe) ? `An der Anstoßstelle fand sich ${slot(u.sacheFarbe)}.` : 'An der Anstoßstelle wurden Fremdlack- bzw. Fremdmaterialanhaftungen festgestellt.');
    else if (u.sacheFremdlack === 'nein') a.push('Fremdlack- oder Fremdmaterialanhaftungen waren an der Anstoßstelle nicht erkennbar.');
    const w = num(u.wert);
    if (w != null) a.push(`Die Höhe des Sachschadens wird auf ca. ${euro(w)} geschätzt.`);
    return a.join(' ');
  }
  function weitereSache(e) {
    const a = [`Zudem wurde ${has(e.w.sache) ? slot(e.w.sache) : PH('Sache')} beschädigt.`];
    if (has(e.w.schaden)) a.push(sent(e.w.schaden));
    if (num(e.w.wert) != null) a.push(`Die Höhe des Sachschadens wird auf ca. ${euro(e.w.wert)} geschätzt.`);
    return a.join(' ');
  }

  /* ======================= 3 Subjektiver Befund ======================= */
  /* ---------- Beteiligte: UB 01 nur, wenn die Person am Steuer ermittelt ist ---------- */
  function beteiligte(d) {
    const x = ctx(d), g = ub02Angaben(d, x);
    return x.ermittelt ? 'UB 01\n' + ub01Angaben(d, x) + '\n\nUB 02\n' + g : g;
  }
  function ub01Angaben(d, x) {
    const b = get(d, 'taeter.person') || {}, e = get(d, 'taeter.ermittlung') || {};
    const t = [];
    const weg = e.weg || (e.anschrift === 'ja' ? 'anschrift' : '');
    const halter = b.halter === 'ja' ? ` und ist zugleich ${x.b.fem ? 'dessen ' + halterW(x.b) : 'dessen Halter'}` : b.halter === 'nein' ? '; Halter des Fahrzeugs ist eine andere Person' : '';
    if (weg === 'selbst') {
      const wann = when(e.meldungDatum, e.meldungZeit, 'um');
      t.push(`${x.b.FirstNom} meldete sich ${wann ? wann + ' ' : ''}${has(e.meldungBei) ? slot(e.meldungBei) : 'bei der Polizei'} und gab an, das Verursacherfahrzeug geführt zu haben.`);
      if (halter) t.push(`${x.b.Er} ist ${b.halter === 'ja' ? 'zugleich ' + halterW(x.b) + ' des Fahrzeugs' : 'nicht ' + halterW(x.b) + ' des Fahrzeugs'}.`);
    } else {
      const wie = { anschrift: ' im Rahmen der Ermittlungen an der Halteranschrift', zeuge: ' aufgrund von Zeugenhinweisen', kamera: ' anhand von Videoaufzeichnungen' }[weg] || '';
      t.push(`${x.b.FirstNom} wurde${wie} als ${fuehrer(x.b)} des Verursacherfahrzeugs ermittelt${halter}.`);
    }
    if (b.dolmetscher === 'ja') t.push('Belehrung und Befragung erfolgten unter Hinzuziehung eines Dolmetschers.');
    const durch = has(b.belehrtVon) ? ' durch ' + str(b.belehrtVon) : '', gg = gegenueber(d, b);
    let ein = '';
    if (b.belehrt === 'ja') {
      ein = {
        angaben: `Nach erfolgter Beschuldigtenbelehrung${durch} machte ${x.b.er} ${gg} sinngemäß folgende Angaben:\n${has(b.text) ? sent(b.text) : PH('Einlassung')}`,
        keine: `Nach erfolgter Beschuldigtenbelehrung${durch} machte ${x.b.er} keine Angaben zur Sache.`,
        verweigert: `Nach erfolgter Beschuldigtenbelehrung${durch} verweigerte ${x.b.er} Angaben zur Sache und verwies auf ${x.b.poss('akk', 'm')} Rechtsbeistand.`
      }[b.einlassung] || `${x.b.Er} wurde als ${x.b.g === 'm' ? 'Beschuldigter' : x.b.g === 'w' ? 'Beschuldigte' : 'beschuldigte Person'} belehrt.`;
    } else if (b.belehrt === 'nein') ein = `Eine Beschuldigtenbelehrung erfolgte vor Ort nicht; ${x.b.er} wurde lediglich informatorisch befragt.`;
    else ein = PH('Belehrung und Einlassung');
    // Feststellungen zur Verkehrstüchtigkeit und zum Führerschein
    const v = [];
    if (b.alkohol === 'ja') {
      v.push(`Bei ${x.b.dat} ergaben sich Anzeichen für eine Beeinflussung durch Alkohol, Drogen oder Medikamente${has(b.alkoholText) ? `; festgestellt wurden ${slot(b.alkoholText)}` : ''}.`);
      if (b.aat === 'ja') { const w = num(b.aatWert); v.push(`Ein freiwilliger Atemalkoholtest${has(b.aatZeit) ? ' um ' + fmtTime(b.aatZeit) : ''} ergab einen Wert von ${w != null ? deNum(w) + ' ‰' : PH('Wert')}.`); }
      else if (b.aat === 'verweigert') v.push(`Einen Atemalkoholtest lehnte ${x.b.er} ab.`);
      else if (b.aat === 'nein') v.push('Ein Atemalkoholtest wurde nicht durchgeführt.');
    } else if (b.alkohol === 'nein') v.push(`Anhaltspunkte für eine Beeinflussung durch Alkohol, Drogen oder Medikamente ergaben sich bei ${x.b.dat} nicht.`);
    const fs = { ja: `${x.b.Er} legte einen Führerschein vor.`, nein: `Einen Führerschein führte ${x.b.er} nicht mit.`, keine: `${x.b.Er} ist nach eigenen Angaben bzw. den Ermittlungen nicht im Besitz einer Fahrerlaubnis.` }[b.fs];
    if (fs) v.push(fs);
    return B(P(...t, ein.includes('\n') ? '' : ein), ein.includes('\n') ? ein : '', v.join(' '));
  }
  /** Wie ist die Person auf den Schaden aufmerksam geworden? (indirekte Rede) */
  function aufmerksamSatz(x, g, rk, ohneZeit) {
    const Rk = rk ? cap(rk) : ohneZeit;
    const zg = x.zeugen.length === 1 ? x.zeugen[0].p.akk + ' (' + x.zeugen[0].nr + ')' : 'einen Zeugen';
    return {
      zeuge: `${Rk} sei ${x.g.er} durch ${zg} auf die Beschädigung aufmerksam gemacht worden.`,
      nachbar: `${Rk} sei ${x.g.er} durch Nachbarn bzw. Anwohner auf die Beschädigung aufmerksam gemacht worden.`,
      zettel: `${Rk} sei ${x.g.er} durch einen am Fahrzeug hinterlassenen Zettel auf die Beschädigung aufmerksam geworden.`,
      geraeusch: `${Rk} habe ${x.g.er} ein Anstoßgeräusch gehört, nachgesehen und die Beschädigung festgestellt.`,
      beobachtet: `${x.g.Er} habe den Unfall selbst beobachtet.`
    }[g.aufmerksam] || '';
  }
  /** Hat die geschädigte Person den Unfall selbst wahrgenommen (gesehen, gehört, im Fahrzeug erlebt)? */
  const geschSah = (d, x) => x.fahrend || ['beobachtet', 'geraeusch'].includes(get(d, 'gesch.aufmerksam'));
  function ub02Angaben(d, x) {
    const g = get(d, 'gesch') || {};
    if (!x.erreicht) {
      const wer = x.istFz ? `Halter des Fahrzeugs ist nach der Halterabfrage ${x.g.firstNom}.` : `Eigentümer der Sache ist ${x.g.firstNom}.`;
      return `${wer} ${x.g.Er} konnte bislang nicht erreicht werden; Angaben liegen daher nicht vor.`;
    }
    const anw = { vorort: 'war bei der Unfallaufnahme vor Ort', wache: 'erschien zur Protokollaufnahme auf der Polizeiwache', telefon: 'wurde telefonisch erreicht und befragt' }[x.kontakt] || '';
    const fem = x.g.fem && x.g.g === 'w';
    const H = fem ? 'Halterin' : 'Halter', Fw = fem ? 'Führerin' : 'Führer';
    const appos = {
      halterfahrer: `${H} und ${Fw} des Fahrzeugs`, halter: `${H} des Fahrzeugs`, fahrer: `${Fw}, nicht jedoch ${H} des Fahrzeugs`,
      nutzer: `${fem ? 'Nutzungsberechtigte' : 'Nutzungsberechtigter'} des Fahrzeugs`, eigentuemer: `${fem ? 'Eigentümerin' : 'Eigentümer'} der beschädigten Sache`, zustaendig: 'für die beschädigte Sache zuständig'
    }[g.rolle] || '';
    const firma = has(g.firma) && ['fahrer', 'nutzer'].includes(g.rolle) ? ` Halter des Fahrzeugs ist ${slot(g.firma)}.` : has(g.firma) && g.rolle === 'zustaendig' ? ` Eigentümer der Sache ist ${slot(g.firma)}.` : '';
    const kopf = (anw ? (appos ? `${x.g.FirstNom}, ${appos}, ${anw}.` : `${x.g.FirstNom} ${anw}.`) : appos ? `${x.g.FirstNom} ist ${appos}.` : '') + firma;
    const bel = einleitung(d, g, kopf ? x.g.er : x.g.firstNom);
    // Welche Vorlage? Frei, wenn gewählt oder Freitext vorhanden; „selbst beobachtet“ braucht eigene Worte.
    const raw = g.modus === 'beobachtet' ? 'frei' : g.modus;
    let modus = raw || (has(g.freitext) || g.aufmerksam === 'beobachtet' ? 'frei' : x.geparkt ? 'abgestellt' : 'kurz');
    if (modus === 'abgestellt' && !x.geparkt) modus = 'kurz';
    // „vorher unbeschädigt“ gilt nur, solange die Angabe zu Altschäden nicht dagegen spricht
    const vorher = (g.vorher === 'ja' && g.altschaden === 'ja') || (g.vorher === 'nein' && g.altschaden === 'nein') ? '' : g.vorher;
    const z = get(d, 'zeit') || {};
    const zr = z.art === 'zeitraum';
    const ab = zr ? (when(z.vonDatum, z.vonZeit) || PH('Abstellzeit')) : '';
    const gleicherTag = has(z.bisZeit) && z.bisDatum === z.vonDatum;
    const rk = zr ? (when(gleicherTag ? '' : z.bisDatum, z.bisZeit) || PH('Zeit der Feststellung')) : '';
    let ang = '';
    if (modus === 'frei') {
      ang = has(g.freitext) ? sent(g.freitext) : PH('Schilderung ' + x.g.gen);
      if (has(g.standort)) ang += ` Zum Unfallzeitpunkt habe ${x.g.er} sich ${slot(g.standort)} befunden.`;
    } else if (modus === 'abgestellt') {
      const fzRef = x.g.poss('akk', vehicleG(x.fz02)) + ' ' + fzNoun(x.fz02);
      ang = get(d, 'ub02.park.abgestelltVon') === 'andere'
        ? `${cap(x.g.poss('nom', vehicleG(x.fz02)))} ${fzNoun(x.fz02, 'nom')} sei${ab ? ' ' + ab : ''} von einer anderen Person ${ortKurz(d, true)} ${parkArt(d)} worden.`
        : `${x.g.Er} habe ${fzRef}${ab ? ' ' + ab : ''} ${ortKurz(d, true)} ${parkArt(d)}.`;
      ang += { ja: ' Zu diesem Zeitpunkt sei das Fahrzeug an den nunmehr beschädigten Stellen unbeschädigt gewesen.', unsicher: ` Ob das Fahrzeug zu diesem Zeitpunkt an den betroffenen Stellen bereits Beschädigungen aufgewiesen habe, könne ${x.g.er} nicht sicher sagen.`, nein: ' An den betroffenen Stellen hätten bereits zuvor Beschädigungen bestanden.' }[vorher] || '';
      const auf = aufmerksamSatz(x, g, rk, 'Später');
      ang += ' ' + (auf || `Bei ${x.g.poss('dat', 'w')} Rückkehr${rk ? ' ' + rk : ''} habe ${x.g.er} das Fahrzeug beschädigt vorgefunden.`);
      if (has(g.standort)) ang += ` Zum Unfallzeitpunkt habe ${x.g.er} sich ${slot(g.standort)} befunden${g.sichtkontakt === 'ja' ? ' und Sichtkontakt zum Fahrzeug gehabt' : g.sichtkontakt === 'nein' ? ' und keinen Sichtkontakt zum Fahrzeug gehabt' : ''}.`;
      if (g.zwischenzeit === 'ja') ang += ` In der Zwischenzeit habe ${x.g.er} Folgendes festgestellt: ${has(g.zwischenzeitText) ? sent(g.zwischenzeitText) : PH('Zwischenfeststellung')}`;
      else if (g.zwischenzeit === 'nein') ang += ` Zwischenzeitlich habe ${x.g.er} das Fahrzeug nicht gesehen.`;
      ang += ` ${x.g.Er} gehe davon aus, dass ${zr ? 'in diesem Zeitraum' : 'in der Zwischenzeit'} ein bislang unbekannter Verkehrsteilnehmer das Fahrzeug beschädigt und sich anschließend entfernt habe, ohne die erforderlichen Feststellungen zu ermöglichen.`;
      if (g.verdacht === 'nein') ang += ` Verdächtige Beobachtungen habe ${x.g.er} nicht gemacht; Hinweise auf den Verursacher könne ${x.g.er} nicht geben.`;
    } else if (x.istFz) {
      const fzRef = x.g.poss('akk', vehicleG(x.fz02)) + ' ' + fzNoun(x.fz02);
      ang = `${x.g.Er} habe ${fzRef} ${zeitPhrase(d)} ${ortKurz(d)} geführt, als es zu einem Zusammenstoß mit einem anderen Fahrzeug gekommen sei. Dessen ${x.f.g === 'w' ? 'Führerin' : 'Führer'} habe sich anschließend vom Unfallort entfernt.`;
    } else {
      ang = `${x.g.Er} habe die Beschädigung${rk ? ' ' + rk : ''} festgestellt.`;
      const auf = aufmerksamSatz(x, g, rk, 'Zuvor');
      if (auf && g.aufmerksam !== 'selbst') ang = auf;
      if (has(g.standort)) ang += ` Zum Unfallzeitpunkt habe ${x.g.er} sich ${slot(g.standort)} befunden.`;
    }
    if (has(g.ergaenzung) && modus !== 'frei') ang += ' ' + sent(g.ergaenzung);
    // Gezielte Fragen, ob der Unfall zu bemerken war – nur, wenn die Person ihn selbst wahrgenommen hat
    const frage = geschSah(d, x) ? nachfrage(x, g.bem, modus === 'frei' ? g.freitext : '', x.g.er) : '';
    const nach = [];
    const sch = num(g.schaden);
    if (sch != null) nach.push(`Den entstandenen Schaden bezifferte ${x.g.er} auf ca. ${euro(sch)}.`);
    const alt = { nein: `Altschäden an den betroffenen Stellen schloss ${x.g.er} aus.`, ja: `${x.g.Er} räumte ein, dass es sich teilweise um Altschäden handeln könne.`, unsicher: `Ob es sich teilweise um Altschäden handeln könnte, konnte ${x.g.er} nicht sicher sagen.` }[g.altschaden];
    // Steht der Stand beim Abstellen schon in der Schilderung, wird er hier nicht wiederholt
    const altGesagt = modus === 'abgestellt' && ((vorher === 'ja' && g.altschaden === 'nein') || (vorher === 'unsicher' && g.altschaden === 'unsicher'));
    if (alt && x.istFz && !altGesagt) nach.push(alt);
    const beschr = geschSah(d, x) ? beschrTexte(d, g, x.g.nom, { er: x.g.er }) : [];
    return B(kopf, bel + '\n' + ang.replace(/\s+/g, ' ').trim() + (frage ? '\n' + frage : ''), nach.join(' '), absatz(beschr));
  }

  /* ---------- Beschreibungen aus den Zusatzbausteinen (Personen, Fahrzeuge) bei der Person, die sie abgegeben hat ---------- */
  const BESCHR = [['pb', 'pbd', () => root.WPB && root.WPB.core], ['fz', 'fzd', () => root.WFZ && root.WFZ.core]];
  /** „Die Zeugin beschrieb den Fahrzeugführer wie folgt: …“ – h = Person mit h.pb / h.fz (Kennungen), wer = Satzgegenstand. */
  function beschrTexte(d, h, wer, pr) {
    const out = [];
    for (const [feld, stand, M] of BESCHR) {
      const core = M(), D = get(d, stand) || {}; if (!core) continue;
      const L = arr(h && h[feld]).map(id => D[id]).filter(Boolean), o = { wer, pr, art: 'verkehr' };
      const T = L.map(b => core.text(b, o)).filter(Boolean);
      const ein = T.length && typeof core.einleitung === 'function' ? core.einleitung(L, o) : '';
      if (T.length) out.push(ein ? `${ein}\n${T[0]}` : T[0], ...T.slice(1));
    }
    return out;
  }
  /** Beschreibungen, die bei keiner Person stehen – sie gehören zu den Hinweisen auf den Verursacher. */
  function freieBeschr(d, x) {
    const bei = new Set([...x.zeugen.flatMap(z => [...arr(z.z.pb), ...arr(z.z.fz)]), ...arr(get(d, 'gesch.pb')), ...arr(get(d, 'gesch.fz'))]);
    const h = { pb: Object.keys(get(d, 'pbd') || {}).filter(id => !bei.has(id)), fz: Object.keys(get(d, 'fzd') || {}).filter(id => !bei.has(id)) };
    return beschrTexte(d, h, '', null);
  }
  /** Mehrere Beschreibungen untereinander: Listen durch eine Leerzeile getrennt, Fließtexte direkt nacheinander. */
  const absatz = T => T.filter(Boolean).reduce((s, t, k, A) => (k ? s + (/\n/.test(A[k - 1]) || /\n/.test(t) ? '\n\n' : '\n') + t : t), '');

  /* ---------- Gezielte Nachfrage: Woran musste die Person am Steuer den Unfall bemerken? ---------- */
  /** Handlungen hintereinander – Nachbarn mit demselben Hilfsverb teilen es sich: „habe abgebremst und angehalten“, dann „sei ausgestiegen“. */
  const hvGruppen = T => T.reduce((G, t) => { const i = t.indexOf(' '), hv = t.slice(0, i), g = G[G.length - 1]; if (g && g.hv === hv) g.L.push(t.slice(i + 1)); else G.push({ hv, L: [t.slice(i + 1)] }); return G; }, []);
  /** Hat die letzte Gruppe mehrere Glieder, schließt ihr „und“ die Reihe; davor trennt nur das Komma. */
  const hvText = G => { const T = G.map(g => `${g.hv} ${joinList(g.L)}`); return G.length > 1 && G[G.length - 1].L.length > 1 ? T.join(', ') : joinList(T); };
  /**
   * Indirekte Rede in Hauptsätzen, nach dem Ablauf gegliedert – erst, was zu hören und zu sehen war, dann die Reaktion am
   * Steuer, dann das Wegfahren: „Auf gezielte Nachfrage gab sie an, der Anstoß habe einen lauten Knall verursacht. Der
   * Fahrzeugführer habe unmittelbar nach dem Anstoß abgebremst und angehalten, sei ausgestiegen und habe sich den Schaden
   * angesehen. Anschließend sei er auffällig zügig davongefahren.“ So endet nicht jeder Teilsatz auf „habe“ oder „sei“.
   * Die Reihenfolge folgt der Liste BEMERKEN, nicht dem Antippen. Was schon in der Aussage steht, wird nicht wiederholt.
   */
  function nachfrage(x, keys, text, er) {
    const schon = new Set(C.bemerkenAus(text)), wahl = new Set(arr(keys));
    const E = C.BEMERKEN.filter(b => b.c && wahl.has(b.k) && !schon.has(b.k));
    if (!E.length) return '';
    const F = x.f, wieder = F.er !== er ? F.er : dies(F); // zweite Nennung: „er“ – „dieser“, wenn „er“ auch die aussagende Person sein könnte
    const saetze = L => L.filter(b => b.s === 'satz').map(b => form(b.kj, F));
    const taten = L => ordne(uniq(L.filter(b => b.s === 'tat').flatMap(b => liste(form(b.kj, F)))));
    const pro = E.filter(b => b.g !== 'gegen'), con = E.filter(b => b.g === 'gegen'), S = [];
    if (pro.length) {
      const spaeter = b => b.g === 'reakt' || b.g === 'danach';
      const hoer = saetze(pro.filter(b => b.g === 'hoer')), sicht = saetze(pro.filter(b => b.g !== 'hoer' && !spaeter(b))), W = [...hoer, ...sicht];
      const R = taten(pro.filter(b => b.g !== 'danach')), D = taten(pro.filter(b => b.g === 'danach')), N = saetze(pro.filter(spaeter));
      const dann = D.map((t, i) => (i ? t : t.replace(' ', ' anschließend '))); // im selben Satz: „sei anschließend … davongefahren“
      let wer = F.nom;
      if (W.length === 1 && R.length + D.length === 1 && !N.length) S.push(`${W[0]} und ${wer} ${R[0] || dann[0]}`);
      else {
        if (W.length > 3 && hoer.length && sicht.length) S.push(joinList(hoer), joinList(sicht)); else if (W.length) S.push(joinList(W));
        if (R.length === 1 && D.length === 1 && !N.length) S.push(`${wer} ${hvText(hvGruppen([R[0], dann[0]]))}`);
        else {
          if (R.length) {
            // Ein einzelnes Glied nach einer Reihe bekäme „… und … und sei …“ – es steht dann als eigener Satz
            const G = hvGruppen(R), allein = G.length > 1 && G[G.length - 1].L.length === 1 && G[G.length - 2].L.length > 1;
            S.push(`${wer} ${hvText(allein ? G.slice(0, -1) : G)}`); wer = wieder;
            if (allein) { S.push(`${wer} ${hvText(G.slice(-1))}`); if (wer !== F.er) wer = F.nom; } // nicht zweimal „dieser“ hintereinander
          }
          if (N.length) { S.push(...N); wer = F.nom; }
          if (D.length) S.push(S.length ? `anschließend ${hvText(hvGruppen(D)).replace(' ', ` ${wer} `)}` : `${wer} ${hvText(hvGruppen(dann))}`);
        }
      }
    }
    const kT = taten(con), K = [...saetze(con), ...(kT.length ? [`${F.nom} ${hvText(hvGruppen(kT))}`] : [])];
    return P(S.length ? `Auf gezielte Nachfrage gab ${er} an, ${S.map((s, i) => (i ? cap(s) : s)).join('. ')}.` : '', K.length ? `${pro.length ? 'Einschränkend' : 'Auf gezielte Nachfrage'} gab ${er} an, ${joinList(K)}.` : '');
  }

  /* ---------- Zeugen (nur, wenn es welche gibt) ---------- */
  function zeugenText(d) {
    const x = ctx(d);
    if (!x.zeugen.length) return get(d, 'zg.vorhanden') === 'ja' ? PH('Zeugen erfassen') : '';
    const viele = x.zeugen.length > 1;
    return x.zeugen.map(zz => (viele ? `${zz.nr}\n` : '') + zeugeBlock(d, x, zz)).join('\n\n');
  }
  function zeugeBlock(d, x, { z, p }) {
    const rel = { m: 'der', w: 'die' }[p.g] || 'die';
    const wer = p.FirstNom + (z.mitteiler === 'ja' ? `, ${rel} die Polizei verständigt hatte,` : '');
    const wahr = { sicht: 'beobachtete den Unfall unmittelbar', knall: `wurde durch ein Anstoßgeräusch auf den Vorfall aufmerksam (${p.g === 'w' ? 'Knallzeugin' : 'Knallzeuge'})`, nachher: `traf nachträgliche Feststellungen; den Unfall selbst nahm ${p.er} nicht wahr` }[z.art] || '';
    let wo = '';
    if (z.art !== 'nachher') {
      const ent = num(z.entfernung);
      const stand = [has(z.standort) ? slot(z.standort) : '', ent != null ? `ca. ${ent} m entfernt` : ''].filter(Boolean).join(', ');
      const sicht = z.art === 'sicht' ? { frei: 'hatte freie Sicht auf die Unfallstelle', eingeschraenkt: 'hatte nur eingeschränkte Sicht auf die Unfallstelle' }[z.sicht] || '' : '';
      wo = [stand ? `befand sich ${stand}` : '', sicht].filter(Boolean).join(stand && sicht ? (stand.includes(',') ? ', und ' : ' und ') : '');
    }
    let kopf = '';
    if (wahr) kopf = `${wer} ${wahr}${wo ? `; ${p.er} ${wo}` : ''}.`;
    else if (wo) kopf = `${wer} ${wo}.`;
    else if (z.mitteiler === 'ja') kopf = `${p.FirstNom} verständigte die Polizei.`;
    const ein = einleitung(d, z, kopf ? p.er : p.firstNom);
    const frage = z.art !== 'nachher' ? nachfrage(x, z.bem, z.angaben, p.er) : '';
    const beschr = beschrTexte(d, z, p.nom, { er: p.er });
    const nach = [];
    if (z.art !== 'nachher' && !arr(z.pb).some(id => ((get(d, 'pbd') || {})[id] || {}).wlv)) {
      const we = { ja: `${p.Er} würde den Fahrzeugführer bzw. das Fahrzeug wiedererkennen.`, evtl: `${p.Er} hält ein Wiedererkennen für möglich.`, nein: `${p.Er} könnte den Fahrzeugführer bzw. das Fahrzeug nicht wiedererkennen.` }[z.wiedererkennen];
      if (we) nach.push(we);
    }
    if (z.medien === 'ja') nach.push(`${p.Er} fertigte Foto- bzw. Videoaufnahmen${z.medienGesichert === 'ja' ? ', die übernommen und gesichert wurden' : ''}.`);
    const er = { telefon: `${p.Er} war nur telefonisch erreichbar; eine nachträgliche Kontaktaufnahme ist erforderlich.`, spaeter: `${p.Er} ist nachträglich zu kontaktieren.` }[z.erreichbar];
    if (er) nach.push(er);
    return B(`${P(kopf, ein)}\n${has(z.angaben) ? sent(z.angaben) : PH('Angaben')}${frage ? '\n' + frage : ''}`, absatz(beschr), nach.join(' '));
  }

  /* ---------- Dritte (nur, wenn jemand etwas mitgeteilt hat) ---------- */
  function dritteText(d) {
    const dr = get(d, 'dritte') || {};
    return dr.vorhanden === 'ja' ? (has(dr.text) ? sent(dr.text) : PH('Angaben Dritter')) : '';
  }

  /* ======================= Ermittlungen an der Halteranschrift ======================= */
  /** Anschrift wie in „Allgemeines“: „Lindenweg 4, 33378 Rheda-Wiedenbrück“. */
  const adrText = a => { a = a || {}; const s = [str(a.strasse), str(a.hausnr)].filter(Boolean).join(' '), o = [str(a.plz), str(a.ort)].filter(Boolean).join(' '); return [s, o].filter(Boolean).join(', '); };
  function halterText(d, ref) {
    const x = ctx(d), e = get(d, 'taeter.ermittlung') || {};
    if (!x.hinweise || e.anschrift !== 'ja') return '';
    const adr = adrText(e.adr), fzGen = (has(x.fz01.art) || has(x.fz01.marke) || has(x.fz01.kz)) ? ' ' + vehicle(x.fz01, 'gen', true) : ' des Verursacherfahrzeugs';
    const wo = `die Halteranschrift${fzGen}${adr ? `, ${adr},` : ''}`;
    const durch = e.durch || 'selbst', zeit = has(e.zeitA) ? fmtTime(e.zeitA) : '';
    const wer = has(e.durchWer) ? slot(e.durchWer) : 'eine andere Streifenwagenbesatzung';
    const out = [];
    if (durch === 'selbst') out.push(`${zeit ? 'Gegen ' + zeit : 'Im Anschluss an die Unfallaufnahme'} wurde ${wo} aufgesucht.`);
    else {
      out.push(`Die Ermittlungen an ${wo.replace(/^die /, 'der ')} führte ${wer} durch${zeit ? ` (gegen ${zeit})` : ''}.`);
      if (durch === 'zuarbeit') { out.push('Das Ergebnis ist in deren Zuarbeit festgehalten, die dem Vorgang beiliegt.'); return out.join(' '); }
    }
    const nach = durch === 'andere' ? 'Nach deren Mitteilung ' : '';
    const r = [];
    if (e.fzAngetroffen === 'ja') {
      const warm = { ja: '; die Motorhaube war noch warm', nein: '; die Motorhaube war kalt' }[e.fzWarm] || '';
      r.push(`${nach ? nach + 'stand' : 'Das Verursacherfahrzeug stand'} ${nach ? 'das Verursacherfahrzeug ' : ''}${has(e.fzOrt) ? slot(e.fzOrt) : 'dort'}${warm}.`);
      r.push(`Die Beschädigungen am Fahrzeug sind unter ${ref('fz')} beschrieben.`);
    } else if (e.fzAngetroffen === 'nein') r.push(`${nach ? nach + 'wurde' : 'Das Verursacherfahrzeug wurde'} ${nach ? 'das Verursacherfahrzeug ' : ''}dort nicht angetroffen.`);
    const b = get(d, 'taeter.person') || {};
    const H = x.ermittelt && b.halter === 'ja' && x.b.g === 'w' ? 'Die Halterin' : 'Der Halter';
    const ht = has(e.halterText) ? sent(e.halterText) : '';
    if (e.halterAngetroffen === 'ja' && /^(Der|Die) Halter(in)?\b/.test(ht)) r.push(ht.replace(/^(Der|Die) (Halter(in)?)/, '$1 dort angetroffene $2'));
    else {
      if (e.halterAngetroffen === 'ja') r.push(`${H} wurde dort angetroffen.`);
      else if (e.halterAngetroffen === 'nein') r.push(`${H} wurde nicht angetroffen.`);
      if (ht) r.push(ht);
    }
    if (x.ermittelt && (e.weg || 'anschrift') === 'anschrift') r.push(`Als ${fuehrer(x.b)} des Fahrzeugs zum Unfallzeitpunkt wurde dabei ${x.b.nom} ermittelt (siehe ${ref('ub')}).`);
    else if (e.fahrerErmittelt === 'nein') r.push('Die Person, die das Fahrzeug zum Unfallzeitpunkt führte, konnte bislang nicht ermittelt werden.');
    return B(out.join(' '), r.join(' '));
  }

  /* ======================= 4 Zusammenfassung und eigene Schlussfolgerungen ======================= */
  /* ---------- Hinweise auf den Verursacher (Teil der Deutung) ---------- */
  function hinweiseText(d, x) {
    const t = get(d, 'taeter') || {};
    if (!x.hinweise) return has(t.hinweise) ? 'Hinweise auf den Unfallverursacher bzw. das Verursacherfahrzeug ergaben sich nicht.' : PH('Hinweise auf den Verursacher: ja/nein');
    const out = [];
    // Woher: was gewählt ist – sonst, was sich aus den Antworten ergibt (Zeugen, Zettel, eigene Beobachtung)
    let qs = arr(t.quelle);
    if (!qs.length) qs = [x.zeugen.some(z => z.z.art !== 'nachher') ? 'zeuge' : '', get(d, 'taeter.verhalten.zettel') === 'ja' ? 'zettel' : '', geschSah(d, x) ? 'gesch' : ''].filter(Boolean);
    const ang = [qs.includes('zeuge') ? (x.zeugen.length === 1 ? x.zeugen[0].p.gen + ' (' + x.zeugen[0].nr + ')' : 'der Zeugen') : '', qs.includes('gesch') ? x.g.gen : ''].filter(Boolean);
    const Q = { zettel: 'einem am Fahrzeug hinterlassenen Zettel', kamera: 'Videoaufzeichnungen', teile: 'aufgefundenen Fahrzeugteilen', spuren: 'dem Spurenbild', selbst: 'der Selbstmeldung des Verursachers' };
    const q = [ang.length ? 'den Angaben ' + joinList(ang) : '', ...qs.map(k => Q[k])].filter(Boolean);
    const s1 = q.length ? `Hinweise auf den Verursacher ergaben sich aus ${joinList(q)}` : 'Es ergaben sich Hinweise auf den Verursacher';
    const f = t.fz || {}, fr = has(f.fluchtrichtung) ? slot(f.fluchtrichtung) : '';
    if (has(f.art) || has(f.marke) || has(f.farbe) || has(f.kz)) {
      const rel = { m: 'der', n: 'das', w: 'die' }[vehicleG(f)];
      out.push(`${s1}: Danach handelt es sich bei dem flüchtigen Fahrzeug um ${vehicle(f, 'akk', true, true)}${fr ? `, ${rel} sich anschließend ${fr} entfernte` : ''}.`);
    } else out.push(`${s1}.${fr ? ` Das Fahrzeug entfernte sich ${fr}.` : ''}`);
    if (has(f.besonderheiten)) out.push(`Besonderheiten am Fahrzeug: ${slot(f.besonderheiten)}.`);
    if (erwartetWo(d)) out.push(`Am Verursacherfahrzeug sind Schäden ${erwartetWo(d)} zu erwarten.`);
    const pe = t.personen || {}, n = num(pe.anzahl);
    const fa = { m: 'ein Mann', w: 'eine Frau', u: 'eine Person, deren Geschlecht nicht sicher angegeben werden konnte' }[pe.fahrer];
    const bs = has(pe.beschreibung) ? `, beschrieben als ${slot(pe.beschreibung)}` : '';
    if (n === 1) out.push(fa ? `Am Steuer saß ${fa}${bs}; weitere Insassen wurden nicht bemerkt.` : `Im Fahrzeug befand sich nur eine Person${bs}.`);
    else if (n != null) out.push(`Im Fahrzeug befanden sich ${numWord(n, true)} Personen${fa ? `; am Steuer saß ${fa}${bs}` : ''}.`);
    else if (fa) out.push(`Am Steuer saß ${fa}${bs}.`);
    else if (bs) out.push(`${x.f.Nom} wurde beschrieben als ${slot(pe.beschreibung)}.`);
    const we = { ja: `${x.f.Nom} würde nach den Angaben wiedererkannt werden.`, evtl: `Ein Wiedererkennen ${x.f.gen} wird für möglich gehalten.`, nein: `Ein Wiedererkennen ${x.f.gen} ist nach den Angaben nicht möglich.` }[pe.wiedererkennen];
    if (we) out.push(we);
    const v = t.verhalten || {};
    if (num(v.tempo) != null) out.push(`Die Geschwindigkeit des Verursacherfahrzeugs wurde auf ca. ${num(v.tempo)} km/h geschätzt.`);
    if (v.alkohol === 'ja') out.push(`Geschildert wurden Anzeichen für eine Beeinflussung ${x.f.gen} durch Alkohol oder Drogen${has(v.alkoholText) ? `, die sich an ${slot(v.alkoholText)} zeigten` : ''}.`);
    return B(out.join(' '), absatz(freieBeschr(d, x)));
  }
  /* ---------- Deutung und Zuordnung ---------- */
  function deutung(d) {
    const x = ctx(d), b = get(d, 'bewertung') || {}, e = get(d, 'taeter.ermittlung') || {};
    const teile = arr(get(d, 'ub02.teile')).filter(t => t && has(t.name));
    const out = [];
    const hoehen = teile.map(t => [num(t.von), num(t.bis)]).filter(h => h[0] != null || h[1] != null);
    const hmin = hoehen.length ? Math.min(...hoehen.map(h => Math.min(...h.filter(v => v != null)))) : null;
    const hmax = hoehen.length ? Math.max(...hoehen.map(h => Math.max(...h.filter(v => v != null)))) : null;
    const hs = hmin != null ? (hmin === hmax ? `von ca. ${hmin} cm` : `von ${hmin} bis ${hmax} cm`) : '';
    const verl = [...new Set(teile.map(t => t.verlauf).filter(Boolean))];
    const vs = verl.length === 1 ? { punktuell: 'punktueller Charakter', horizontal: 'horizontaler Verlauf', vertikal: 'vertikaler Verlauf', diagonal: 'diagonaler Verlauf', flaechig: 'flächiger Charakter' }[verl[0]] : '';
    const wo = teile.length ? ' (' + joinList(teile.map(t => t.name)) + ')' : '';
    const art = { rangieren: 'einen Anstoß durch ein rangierendes bzw. ein- oder ausparkendes Fahrzeug', vorbeifahrt: 'einen Streifkontakt mit einem vorbeifahrenden Fahrzeug', tuer: 'das Anschlagen der Tür eines daneben abgestellten Fahrzeugs', wagen: 'einen Anstoß durch einen Einkaufs- oder Handwagen', auffahren: 'einen Anstoß durch ein auffahrendes bzw. anfahrendes Fahrzeug' }[b.hergangArt];
    if (art) {
      const bez = teile.length === 1 ? 'der Beschädigung' : 'der Beschädigungen';
      const subj = hs && vs ? `Die Anstoßhöhe ${bez}${wo} ${hs} und ihr ${vs}` : hs ? `Die Anstoßhöhe ${bez}${wo} ${hs}` : vs ? `Der ${vs.replace('r ', ' ')} ${bez}${wo}` : `Das Spurenbild${teile.length ? ' ' + bez + wo : ''}`;
      out.push(`${subj} ${hs && vs ? 'sprechen' : 'spricht'} für ${art}.`);
    } else if (b.hergangArt === 'unklar') out.push('Aus dem Spurenbild lässt sich der Entstehungsvorgang der Beschädigungen nicht eindeutig ableiten.');
    const farben = [...new Set(teile.filter(t => t.fremdlack === 'ja' && has(t.farbe)).map(t => cap(str(t.farbe))))];
    if (farben.length) out.push(`${out.length ? 'Zudem lassen die' : 'Die'} Fremdlackanhaftungen in der Farbe ${joinList(farben, 'bzw.')} ${out.length ? '' : 'lassen '}auf ein entsprechend lackiertes Verursacherfahrzeug schließen.`.replace('  ', ' '));
    if (x.angetroffen) {
      const korr = { ja: `Das Schadensbild am Fahrzeug UB 01 korrespondiert in Anstoßhöhe und Verlauf mit den Beschädigungen am Fahrzeug ${x.g.gen}.`, teils: `Das Schadensbild am Fahrzeug UB 01 korrespondiert nur teilweise mit den Beschädigungen am Fahrzeug ${x.g.gen}.`, nein: `Das Schadensbild am Fahrzeug UB 01 korrespondiert nicht mit den Beschädigungen am Fahrzeug ${x.g.gen}.`, offen: `Ob das Schadensbild am Fahrzeug UB 01 mit den Beschädigungen am Fahrzeug ${x.g.gen} korrespondiert, konnte nicht abschließend beurteilt werden.` }[e.schadenKorr];
      if (korr) out.push(korr);
    }
    const manip = has(b.manipulationText) ? ' (Anhaltspunkte: ' + slot(b.manipulationText) + ')' : '';
    const man = { nein: 'Anhaltspunkte für einen vorgetäuschten oder manipulierten Verkehrsunfall ergaben sich nicht.', vermutung: `Es besteht die Vermutung, dass der Unfall vorgetäuscht bzw. manipuliert worden sein könnte${manip}. Dies wird der Sachbearbeitung mit gesondertem Vermerk mitgeteilt.`, konkret: `Es bestehen konkrete Verdachtsmomente für einen vorgetäuschten bzw. manipulierten Unfall${manip}. Die betreffende Person wurde als Beschuldigte belehrt; der Sachverhalt wird gesondert angezeigt.` }[b.manipulation];
    return B(hinweiseText(d, x), P(...out), man || '');
  }

  /* ---------- Wahrnehmbarkeit des Unfalls: der Bogen von den Beobachtungen zur Kenntnis vom Unfall ---------- */
  /**
   * Alle Hinweise, woran die Person am Steuer den Unfall bemerken musste: [{ b: Eintrag aus BEMERKEN, q: [Quellen], e: Zusatz }].
   * Quellen: Zeuge (Eintrag aus ctx().zeugen), 'g' (geschädigte Person), 'a' (Angaben zum Verhalten ohne bestimmte Person).
   */
  function bemerkt(d, x) {
    const by = new Map();
    const add = (k, q, e) => { const b = C.BEM[k]; if (!b) return; let it = by.get(k); if (!it) { it = { b, q: [], e: e || {} }; by.set(k, it); } if (q && !it.q.includes(q)) it.q.push(q); };
    x.zeugen.forEach(z => { if (z.z.art !== 'nachher') arr(z.z.bem).forEach(k => add(k, z)); });
    if (geschSah(d, x)) arr(get(d, 'gesch.bem')).forEach(k => add(k, 'g'));
    const v = get(d, 'taeter.verhalten') || {};
    if (x.hinweise) {
      if (v.angehalten === 'ja') add(v.ausgestiegen === 'ja' ? 'ausgestiegen' : 'angehalten', 'a');
      else if (v.angehalten === 'nein') add('weiter', 'a');
      const wz = num(v.wartezeit); if (v.angehalten === 'ja' && wz != null) add('verweilt', 'a', { min: wz });
      if (v.aufgefordert === 'ja') { let von = slot(v.aufgefordertVon); if (/^(den|die) geschädigten?$|^die geschädigte person$/i.test(von)) von = x.g.akk; add('aufgefordert', 'a', { von }); }
      if (v.zettel === 'ja') add('zettel', 'a', { text: has(v.zettelText) ? slot(v.zettelText) : '' });
      if (v.geraeusch === 'ja') add('deutlich', 'a'); else if (v.geraeusch === 'nein') add('fraglich', 'a');
    }
    if (by.has('ausgestiegen')) by.delete('angehalten'); // „anhielt, ausstieg …“ steckt schon darin
    return C.BEMERKEN.filter(b => by.has(b.k)).map(b => by.get(b.k));
  }
  /** Spricht das Schadensbild für einen deutlichen Anstoß? Eindrückungen, Brüche, abgelöste Teile, Splitter am Boden. */
  const SCHWER = { delle: 'eine Delle', beule: 'eine Beule', deform: 'eine Deformierung', riss: 'ein Riss', bruch: 'ein Bruch', abriss: 'ein teilweise abgelöstes Fahrzeugteil', glas: 'ein Glasbruch', eindruck: 'eine Eindruckstelle' };
  function schadensbild(d) {
    const L = arr(get(d, 'ub02.teile')).filter(t => t && has(t.name) && t.alt !== 'ja').map(t => { const a = arr(t.arten).filter(k => SCHWER[k]); return a.length ? `${joinList(a.map(k => SCHWER[k]))} ${C.partWo(t).replace(/^[AV]/, c => c.toLowerCase())}` : ''; }).filter(Boolean);
    const teile = get(d, 'spuren.fz.fremdteile') === 'ja' || arr(get(d, 'spuren.fahrbahn.arten')).includes('teile');
    const splitter = !teile && arr(get(d, 'spuren.fahrbahn.arten')).includes('splitter');
    return { L, teile, splitter, da: L.length > 0 || teile || splitter };
  }
  function bemerkenText(d) {
    const x = ctx(d), F = x.ermittelt ? x.b : x.f, S = schadensbild(d);
    const E = bemerkt(d, x), pro = E.filter(e => e.b.g !== 'gegen'), con = E.filter(e => e.b.g === 'gegen');
    if (!pro.length && !con.length && !S.da) return '';
    const quelle = q => (q === 'g' ? x.g.firstNom : `${q.p.nom} (${q.nr})`);
    const gruppen = L => { const m = new Map(); L.forEach(e => { const key = e.q.map(q => (typeof q === 'string' ? q : q.nr)).sort().join('|'); if (!m.has(key)) m.set(key, { q: e.q, L: [] }); m.get(key).L.push(e); }); return [...m.values()]; };
    let fWort = F.nom; // erst „der Fahrzeugführer“, danach „dieser“
    const klausel = L => { const Sx = L.filter(e => e.b.s === 'satz').map(e => form(e.b.n, F, e.e)), T = ordne(uniq(L.filter(e => e.b.s === 'tat').flatMap(e => liste(form(e.b.n, F, e.e))))); if (T.length) { Sx.push(`${fWort} ${joinList(T)}`); fWort = dies(F); } return joinList(Sx); };
    // Satzanfänge wechseln: „schilderte“, dann „gab zudem an“, dann „ergänzte“
    let nter = 0;
    const befund = (gr, gegen) => {
      const wer = gr.q.filter(q => q !== 'a').map(quelle), k = klausel(gr.L), viele = wer.length > 1;
      if (!wer.length) return `${gegen ? 'Allerdings ergibt sich aus den vorliegenden Angaben' : nter++ ? 'Aus den übrigen Angaben ergibt sich zudem' : 'Aus den vorliegenden Angaben ergibt sich'}, dass ${k}.`;
      const verb = gegen ? (viele ? 'gaben allerdings an' : 'gab allerdings an') : [viele ? 'schilderten übereinstimmend' : 'schilderte', viele ? 'gaben zudem übereinstimmend an' : 'gab zudem an', viele ? 'ergänzten' : 'ergänzte'][Math.min(nter++, 2)];
      return `${cap(joinList(wer))} ${verb}, dass ${k}.`;
    };
    const out = gruppen(pro).map(gr => befund(gr));
    if (S.da) {
      const sch = S.L.length ? `${cap(joinList(S.L))} ${S.L.length > 1 ? 'setzen' : 'setzt'} eine deutliche Krafteinwirkung voraus` : '';
      const tl = S.teile ? `${sch ? 'zudem lösten sich' : 'Beim Anstoß lösten sich'} Teile, die an der Unfallstelle zurückblieben` : S.splitter ? `${sch ? 'zudem fanden sich' : 'An der Unfallstelle fanden sich'} Splitter, die beim Anstoß abgeplatzt waren` : '';
      out.push(`${out.length ? 'Auch das Schadensbild spricht dafür' : 'Das Schadensbild spricht für einen deutlich wahrnehmbaren Anstoß'}: ${[sch, tl].filter(Boolean).join('; ')}.`);
    }
    // Der Bogen: Was folgt daraus für die Kenntnis vom Unfall?
    const bogen = [];
    const hoerK = pro.some(e => e.b.g === 'hoer' && !['ruhig', 'deutlich'].includes(e.b.k)), sicht = pro.some(e => e.b.g === 'sicht') || S.da;
    const hoer = hoerK || pro.some(e => e.b.k === 'deutlich');
    const adj = [hoerK ? 'hörbarer' : '', sicht ? 'spürbarer' : ''].filter(Boolean);
    if (hoer || sicht) bogen.push(`Ein derart ${adj.length ? adj.join(' und ') : 'deutlich wahrnehmbarer'} Anstoß bleibt der Person am Steuer nach allgemeiner Lebenserfahrung nicht verborgen.`);
    const sp = pro.filter(e => e.b.sp).sort((a, b) => b.b.sp[0] - a.b.sp[0])[0];
    if (sp) bogen.push(`Spätestens ${sp.b.sp[1](F)}, musste ${F.ihm} bewusst sein, dass es zu einem Unfall gekommen war.`);
    else { const zg = pro.filter(e => e.b.np); if (zg.length) bogen.push(`${cap(joinList(zg.map(e => e.b.np)))} ${zg.length > 1 ? 'zeigen' : 'zeigt'}, dass ${dies(F)} den Anstoß wahrgenommen hat.`); }
    const stark = !!sp || hoer || sicht || pro.some(e => e.b.np);
    if (pro.some(e => e.b.k === 'zuegig') && stark) bogen.push('Das anschließende zügige Davonfahren fügt sich in dieses Bild ein.');
    if (con.length) {
      gruppen(con).forEach(gr => bogen.push(befund(gr, true)));
      bogen.push(stark ? 'Angesichts der übrigen Umstände tritt dies jedoch zurück.' : `Ob ${F.nom} den Anstoß bemerkt hat, lässt sich deshalb nicht sicher beurteilen.`);
    }
    if (stark) bogen.push(sp ? `Aus polizeilicher Sicht ist daher davon auszugehen, dass ${F.nom} den Unfall bemerkt und sich in Kenntnis des Unfalls vom Unfallort entfernt hat, ohne die erforderlichen Feststellungen zu ermöglichen.` : `Aus polizeilicher Sicht ist daher davon auszugehen, dass ${F.nom} den Anstoß wahrgenommen hat.`);
    else if (!con.length && pro.length) bogen.push(`Diese Umstände sprechen dafür, dass ${F.nom} den Anstoß bemerkt hat.`);
    return B(out.join(' '), bogen.join(' '));
  }

  /* ---------- Vermutlicher Unfallhergang ---------- */
  function hergang(d) {
    const x = ctx(d), b = get(d, 'bewertung') || {};
    const ue = {
      stimmig: 'Da die Aussagen der Beteiligten und Zeugen sowie das festgestellte Spurenbild übereinstimmen, kann davon ausgegangen werden, dass sich der Unfall wie folgt ereignet hat:',
      teils: 'Die Aussagen stimmen mit dem Spurenbild nur teilweise überein. Aufgrund der Unfallspuren und Beschädigungen dürfte sich der Unfall wie folgt ereignet haben:',
      widerspruch: 'Aufgrund der widersprüchlichen Aussagen kann der Unfallhergang aus Sicht der aufnehmenden Polizei nicht eindeutig geklärt werden. Nach dem Spurenbild ist folgender Hergang am wahrscheinlichsten:',
      keine: 'Aussagen zum Unfallhergang liegen nicht vor. Aufgrund der Unfallspuren und Beschädigungen dürfte sich der Unfall wie folgt ereignet haben:'
    }[b.uebereinstimmung] || 'Aus polizeilicher Sicht dürfte sich der Unfall wie folgt ereignet haben:';
    return ue + '\n' + (has(b.hergang) ? sent(b.hergang) : autoHergang(x, b));
  }
  function autoHergang(x, b) {
    const d = x.d;
    const kz = has(x.fz01.kz);
    const fzBekannt = has(x.fz01.art) || has(x.fz01.marke) || kz;
    let ver;
    if (b.hergangArt === 'wagen') ver = x.ermittelt ? x.b.firstNom : 'eine bislang unbekannte Person';
    else if (x.ermittelt) ver = `${x.b.firstNom} als ${fuehrer(x.b)} ${vehicle(x.fz01, 'gen', true)}`;
    else if (x.hinweise && fzBekannt) ver = `der bislang unbekannte Führer ${vehicle(x.fz01, 'gen', true, !kz)}`;
    else ver = 'ein bislang unbekannter Fahrzeugführer';
    const akt = { rangieren: 'beim Rangieren bzw. Ein- oder Ausparken', vorbeifahrt: 'bei der Vorbeifahrt', tuer: 'beim Öffnen einer Fahrzeugtür', wagen: 'mit einem Einkaufs- bzw. Handwagen', auffahren: 'durch Auffahren bzw. Anfahren' }[b.hergangArt] || 'auf nicht näher bekannte Weise';
    let obj, wo = '';
    if (!x.istFz) { obj = has(get(d, 'ub02.sache')) ? slot(get(d, 'ub02.sache')) : 'eine fremde Sache'; wo = ' ' + ortKurz(d, true); }
    else if (x.geparkt) obj = `${akkPart(x.fz02, ortKurz(d, true), 'abgestellt')} ${x.g.gen}`;
    else { obj = `${vehicle(x.fz02, 'akk', false)} ${x.g.gen}`; wo = ' ' + ortKurz(d, true); }
    const mehr = x.weitere.map(e => (e.w.typ === 'sache' ? (has(e.w.sache) ? slot(e.w.sache) : 'eine weitere Sache') : vehicle(e.w.fz, 'akk', false, true) + ' (' + e.nr + ')'));
    if (mehr.length) obj += ' sowie ' + joinList(mehr);
    return `${cap(zeitPhrase(d))}${wo} beschädigte ${ver} ${akt} ${obj} und entfernte sich anschließend vom Unfallort, ohne die nach § 142 StGB erforderlichen Feststellungen zu ermöglichen.`.replace(/\s+/g, ' ');
  }
  /* ---------- Widersprüche (nur, wenn es welche gibt) ---------- */
  function widersprueche(d) {
    const b = get(d, 'bewertung') || {};
    return b.widersprueche === 'ja' ? (has(b.widerspruecheText) ? sent(b.widerspruecheText) : PH('Widersprüche')) : '';
  }

  /* ======================= Maßnahmen/Sonstiges – ein Abschnitt, drei Absätze ======================= */
  function massnahmenText(d) {
    const x = ctx(d), m = get(d, 'massnahmen') || {}, e = get(d, 'taeter.ermittlung') || {}, b = get(d, 'taeter.person') || {};
    const so = arr(m.sonstige);
    const A = [], U = [], D = [];
    // Sofortmaßnahmen, Fahndung, Halter, Maßnahmen gegen die beschuldigte Person
    if (so.includes('verkehr')) A.push('Die Unfallstelle wurde abgesichert und der Verkehr vorübergehend geregelt.');
    if (so.includes('eigentum')) A.push('Zur Sicherung des Eigentums wurden die erforderlichen Maßnahmen getroffen.');
    if (x.hinweise) {
      if (e.fahndung === 'ja') {
        const N = { nah: 'eine Nahbereichsfahndung', funk: 'eine Funkfahndung über die Leitstelle', sach: 'eine Sachfahndung' };
        const a = arr(e.fahndungArt).map(k => N[k]).filter(Boolean);
        A.push(`Aufgrund der Hinweise ${a.length > 1 ? 'wurden' : 'wurde'} ${a.length ? joinList(a) : 'eine Fahndung'} eingeleitet.`);
      }
      if (e.halterabfrage === 'ja') A.push({ treffer: 'Die Halterabfrage zum Kennzeichen führte zum Halter des Fahrzeugs.', passt: 'Die Halterabfrage zum Kennzeichen führte zum Halter; das zugelassene Fahrzeug entspricht der Beschreibung.', passtnicht: 'Nach der Halterabfrage entspricht das zum Kennzeichen zugelassene Fahrzeug nicht der Beschreibung des Verursacherfahrzeugs.', kein: 'Eine Halterfeststellung war anhand des (unvollständigen) Kennzeichens nicht möglich.' }[e.halterErgebnis] || 'Zum Kennzeichen wurde eine Halterabfrage durchgeführt.');
      const an = { spaeter: 'Ermittlungen an der Halteranschrift wurden veranlasst; ihr Ergebnis wird nachgereicht.', nein: 'Ermittlungen an der Halteranschrift waren nicht möglich bzw. entbehrlich.' }[e.anschrift];
      if (an) A.push(an);
      if (e.fahrerErmittelt === 'nein' && e.anschrift !== 'ja') A.push('Die Person, die das Fahrzeug zum Unfallzeitpunkt führte, konnte bislang nicht ermittelt werden.');
      if (has(e.text)) A.push(sent(e.text));
    }
    if (x.ermittelt) {
      if (b.alkohol === 'ja' && b.blutprobe === 'ja') A.push(`Bei ${x.b.dat} wurde${has(b.blutprobeZeit) ? ' um ' + fmtTime(b.blutprobeZeit) : ''} eine Blutprobe entnommen (§ 81a StPO)${has(b.blutprobeVon) ? '; die Anordnung erfolgte durch ' + str(b.blutprobeVon) : ''}.`);
      if (b.fs === 'ja' && b.fsMassnahme === 'sichergestellt') A.push(`Der Führerschein ${x.b.gen} wurde nach freiwilliger Herausgabe sichergestellt${has(b.fsVon) ? ' (angeordnet durch ' + str(b.fsVon) + ')' : ''}. Er verbleibt beim Vorgang und wird mit diesem unverzüglich der Staatsanwaltschaft übersandt.`);
      else if (b.fs === 'ja' && b.fsMassnahme === 'beschlagnahmt') A.push(`Der Führerschein ${x.b.gen} wurde beschlagnahmt${has(b.fsVon) ? ' (angeordnet durch ' + str(b.fsVon) + ')' : ''}. Er verbleibt beim Vorgang und wird mit diesem unverzüglich der Staatsanwaltschaft zur richterlichen Bestätigung vorgelegt.`);
      if (b.alkohol === 'ja' && b.weiterfahrt === 'ja') A.push(`Die Weiterfahrt wurde ${x.b.dat} untersagt.`);
      if (b.ausland === 'ja' && b.sicherheit === 'erhoben') A.push(`Da ${x.b.nom} keinen festen Wohnsitz im Inland hat, wurde eine Sicherheitsleistung${num(b.sicherheitBetrag) != null ? ' in Höhe von ' + euro(b.sicherheitBetrag) : ''} erhoben (§ 132 StPO).`);
    }
    // Umfeld: Kameras und Zeugensuche
    if (m.kamera === 'ja') {
      const k = { keine: 'Eine Kameraüberwachung, die den Unfallort erfasst, ist nicht vorhanden.', vorhanden: 'Die Unfallörtlichkeit wird videoüberwacht; die Sicherung der Aufzeichnungen wurde veranlasst.', gesichert: 'Die Unfallörtlichkeit wird videoüberwacht; die Aufzeichnungen wurden gesichert und sind dem Vorgang beigefügt.', angefragt: 'Die Unfallörtlichkeit wird möglicherweise videoüberwacht; eine Anfrage beim Betreiber läuft.' }[m.kameraErgebnis] || 'Die Unfallörtlichkeit wurde auf eine Kameraüberwachung geprüft.';
      U.push(k + (m.kameraErgebnis !== 'keine' && has(m.kameraText) ? ` Kamera / Ansprechpartner: ${slot(m.kameraText)}.` : ''));
    }
    if (m.zeugensuche === 'ja') {
      const Z = { anwohner: 'Befragung der Anwohner', umfeld: 'Befragung im Umfeld', zettel: 'Hinterlassen eines Zeugenaufrufs', nachbarfz: 'Überprüfung benachbart abgestellter Fahrzeuge auf korrespondierende Schäden' };
      const z = arr(m.zeugensucheArt).map(k => Z[k]).filter(Boolean);
      U.push(`${U.length ? 'Zudem wurde' : 'Es wurde'} aktiv nach weiteren Zeugen gesucht${z.length ? ' (' + joinList(z) + ')' : ''}${m.zeugensucheErgebnis === 'keine' ? '; die Suche verlief ergebnislos.' : m.zeugensucheErgebnis === 'hinweise' ? '; hierbei ergaben sich weitere Hinweise.' : '.'}`);
    }
    // Dokumentation, Unfallmitteilung, Benachrichtigungen
    const um = { vorort: `${x.g.Dat} wurde vor Ort eine Durchschrift der Unfallmitteilung ausgehändigt.`, nachgesandt: `Die Unfallmitteilung wird ${x.g.dat} unverzüglich nachgesandt.`, digital: `${x.g.Dat} wurde die Unfallmitteilung in digitaler Form per E-Mail übersandt.`, keine: 'Eine Unfallmitteilung wurde bislang nicht ausgehändigt.' }[m.unfallmitteilung];
    D.push(um || PH('Unfallmitteilung'));
    const fb = get(d, 'gesch.fragebogen');
    if (fb === 'ausgefuellt' || fb === 'ja') D.push('Der ausgefüllte Fragebogen zur Verkehrsunfallflucht liegt dem Vorgang bei.');
    else if (fb === 'ausgehaendigt') D.push(`Den Fragebogen zur Verkehrsunfallflucht erhielt ${x.g.nom} zur Rücksendung.`);
    if (m.lichtbilder === 'ja') {
      const n = num(m.lichtbilderAnzahl);
      const mp = { ja: ' und in einer Lichtbildmappe zusammengefasst, die dem Vorgang beigefügt ist', offen: '; eine Lichtbildmappe wird gefertigt und nachgereicht', nein: '' }[m.mappe] || '';
      D.push(`Von der Unfallörtlichkeit und den Beschädigungen wurden ${n != null ? 'ca. ' + n + ' ' : ''}Lichtbilder gefertigt${mp}. Die Bilder sind unter dem Aktenzeichen auf dem Bilddatenserver gespeichert.`);
    }
    if (m.skizze === 'ja') D.push('Eine Skizze der Unfallörtlichkeit ist beigefügt.');
    if (m.asservate === 'ja') D.push(`Zum Vorgang genommen wurden ${has(m.asservateText) ? slot(m.asservateText) : PH('Asservate')}; die Erfassung erfolgt nach den Erfassungsrichtlinien des Asservatenmanagementsystems (AMS).`);
    x.zeugen.filter(z => z.z.medien === 'ja' && z.z.medienGesichert === 'ja').forEach(z => D.push(`Die Aufnahmen ${z.p.gen} (${z.nr}) sind dem Vorgang beigefügt.`));
    if (!x.erreicht) {
      const BN = { zettel: x.istFz ? `Am Fahrzeug wurde eine Nachricht für ${x.g.akk} hinterlassen.` : `Vor Ort wurde eine Nachricht für ${x.g.akk} hinterlassen.`, nachbar: `Nachbarn bzw. Anwohner wurden gebeten, ${x.g.akk} zu informieren.`, telefon: `Eine telefonische Benachrichtigung ${x.g.gen} wurde versucht.`, schriftlich: `${x.g.Dat} wird die Unfallmitteilung schriftlich übersandt.` };
      const bn = arr(get(d, 'gesch.benachrichtigung')).map(k => BN[k]).filter(Boolean);
      D.push(bn.length ? bn.join(' ') : `${x.g.FirstNom} konnte bislang nicht benachrichtigt werden.`);
    }
    x.weitere.forEach(({ w, h, nr }) => {
      const r = hasObj(w.halter) ? h.Nom + ' (' + nr + ')' : (w.typ === 'sache' ? 'Der Eigentümer' : 'Der Halter') + ' (' + nr + ')';
      const t = { vorort: `${r} wurde vor Ort informiert.`, nachricht: `Für ${r.replace(/^D/, 'd').replace(/^der /, 'den ')} wurde eine Nachricht hinterlassen.` }[w.info];
      if (t) D.push(t);
    });
    const info = [so.includes('vk') ? 'das Verkehrskommissariat' : '', so.includes('sta') ? 'die Staatsanwaltschaft' : '', so.includes('sbl') ? 'der Straßenbaulastträger' : '', so.includes('svb') ? 'die Straßenverkehrsbehörde' : ''].filter(Boolean);
    if (info.length) D.push(`Informiert ${info.length > 1 ? 'wurden' : 'wurde'} ${joinList(info)}.`);
    if (so.includes('anschluss')) D.push('Anschlussermittlungen wurden veranlasst.');
    if (get(d, 'bewertung.manipulation') === 'vermutung') D.push('Zum Verdacht eines vorgetäuschten bzw. manipulierten Unfalls wurde ein gesonderter Vermerk gefertigt.');
    if (has(m.weiteres)) D.push(sent(m.weiteres));
    return B(A.join(' '), U.join(' '), D.join(' '));
  }

  /* ======================= Gesamtbericht ======================= */
  /** Ältere Abschnittsnummern der Schritte (gen) → Kennung des Abschnitts – Nummern zählen jetzt je nach Inhalt. */
  const GEN = { '1.1': 'einsatz', '1.2': 'einsatz', '1.3': 'eintreff', '2.1': 'ort', '2.2': 'spurenFb', '2.3': 'fz', '2.4': 'ub', '2.5': 'fz', '3.1': 'ub', '3.2': 'zeugen', '3.3': 'dritte', '4.1': 'deutung', '4.2': 'hergang', '4.3': 'wider', '5.1': 'mass', '5.2': 'mass', '5.3': 'mass', '6.1': 'mass', '6.2': 'einsatz', '6.3': 'mass' };
  /**
   * Abschnitte: [Nummer, Überschrift, Text, Schritt zum Bearbeiten, Kennung] – Überschriften ohne Text sind Gliederungsebenen.
   * Was leer bleibt (keine Zeugen, keine Angaben Dritter, keine Widersprüche, UB 01 unbekannt), entfällt samt Überschrift;
   * die Nummern zählen fortlaufend weiter.
   */
  function text(d) {
    const x = ctx(d);
    // „Bearbeiten“ führt zur Folie der gerade genutzten Maske: [ausführlich, vor Ort]
    const v = istVo(d), f = (voll, vorOrt) => (v ? vorOrt : voll);
    const bemEdit = x.zeugen.some(z => z.z.art !== 'nachher') ? f('zeugen', 'vo_zeugen_bem') : geschSah(d, x) ? f('geschangaben', 'vo_gesch_bem') : x.hinweise ? f('taeterperson', 'vo_verhalten') : f('bewertung', 'vo_spurenbild');
    const S = [
      ['allg', 'Allgemeines', [
        ['einsatz', 'Einsatzübernahme', allg1(d), f('einsatz', 'vo_einsatz')],
        ['eintreff', 'Eintreffsituation', eintreffText(d), f('eintreff', 'vo_eintreff')]]],
      ['obj', 'Objektiver Befund', [
        ['ort', 'Ergänzende Angaben zum Unfallort', ort(d), f('ort', 'vo_adresse')],
        ['spurenFb', 'Spuren auf der Fahrbahn', spurenFahrbahn(d), f('spurenort', 'vo_bodenspuren')],
        ['fz', fzTitel(x), fahrzeuge(d), x.istFz ? f('teile02', 'vo_teile') : 'sache02']]],
      ['subj', 'Subjektiver Befund', [
        ['ub', 'Unfallschilderung der Beteiligten', beteiligte(d), x.erreicht ? f('geschangaben', 'vo_schilderung') : f('gesch', 'vo_person')],
        ['zeugen', 'Unfallschilderung der Zeugen', zeugenText(d), f('zeugen', 'vo_zeugen_aussage')],
        ['dritte', 'Sonstige Angaben Dritter', dritteText(d), f('umfeld', 'vo_dritte')]]],
      ['halter', 'Ermittlungen an der Halteranschrift', halterText(d, k => `§§${k}§§`), 'halter'],
      ['zus', 'Zusammenfassung und eigene Schlussfolgerungen', [
        ['deutung', 'Deutung und Zuordnung der Spuren/Aussagen', deutung(d), f('bewertung', 'vo_spurenbild')],
        ['bemerken', 'Wahrnehmbarkeit des Unfalls', bemerkenText(d), bemEdit],
        ['hergang', 'Vermutlicher Unfallhergang', hergang(d), f('bewertung', 'vo_hergang')],
        ['wider', 'Widersprüche', widersprueche(d), f('bewertung', 'vo_wider')]]],
      ['mass', 'Maßnahmen/Sonstiges', massnahmenText(d), f('massnahmen1', 'vo_mitteilung')]
    ];
    const out = []; let n = 0;
    for (const [key, t, body, edit] of S) {
      if (Array.isArray(body)) {
        const subs = body.filter(s => has(s[2]));
        if (!subs.length) continue;
        n++; out.push([String(n), t, null, '', key]);
        subs.forEach((s, i) => out.push([`${n}.${i + 1}`, s[1], s[2], s[3], s[0]]));
      } else if (has(body)) { n++; out.push([String(n), t, body, edit, key]); }
    }
    // Verweise auf andere Abschnitte („siehe 2.3“) erst jetzt, wo die Nummern feststehen
    const nr = k => { const s = out.find(o => o[4] === k); return s ? s[0] : ''; };
    return out.map(o => (o[2] ? [o[0], o[1], o[2].replace(/§§(\w+)§§/g, (m0, k) => nr(k) || PH('Abschnitt')).replace(/ \(siehe \[Abschnitt\]\)/g, ''), o[3], o[4]] : o));
  }
  /** Reiner Text (zum Kopieren) aus den Abschnitten. */
  function plain(d) {
    const head = `Verkehrsunfallbefundbericht – Verkehrsunfallflucht mit Sachschaden (§ 142 StGB)${has(get(d, 'massnahmen.az')) ? '\nAz.: ' + str(get(d, 'massnahmen.az')) : ''}`;
    return head + '\n\n' + text(d).map(([n, t, body]) => (body == null ? `${n} ${t}` : `${n} ${t}\n${body}`)).join('\n\n');
  }
  /** Vorschau je Schritt: die Abschnitte, die der Schritt füllt. */
  function preview(stepId, d) {
    const st = root.WVUF_STEPS.find(s => s.id === stepId);
    if (!st) return '';
    const g = typeof st.gen === 'function' ? st.gen(d) : st.gen;
    const keys = [...new Set((Array.isArray(g) ? g : [g]).map(k => GEN[k] || k))];
    if (keys.includes('kurz')) return kurz(d);
    return text(d).filter(s => s[2] != null && keys.includes(s[4])).map(s => `${s[0]} ${s[1]}\n${s[2]}`).join('\n\n');
  }

  /* ---------- Personalien (gesondert, nicht im Berichtstext) ---------- */
  function personalien(d) {
    const x = ctx(d);
    const rows = [];
    const fmtP = (label, p, extra = []) => {
      p = p || {};
      const g = { m: 'männlich', w: 'weiblich', d: 'divers' }[p.geschlecht] || '';
      const line = [[str(p.nachname).toUpperCase(), str(p.vorname)].filter(Boolean).join(', ') || PH('Name'), has(p.geb) ? 'geb. ' + fmtDate(p.geb) : '', g, str(p.anschrift), has(p.tel) ? 'Tel. ' + str(p.tel) : '', has(p.email) ? str(p.email) : '', ...extra].filter(Boolean).join(' · ');
      rows.push(`${label}: ${line}`);
    };
    const fzLine = (label, f, frag) => rows.push(`${label}: ${[C.FZ_ART[f.art] ? C.FZ_ART[f.art].n : '', str(f.marke), str(f.modell), str(f.farbe), has(f.kz) ? 'Kz. ' + str(f.kz).toUpperCase() + (frag && f.kzFragment ? ' (Fragment)' : '') : ''].filter(Boolean).join(' ') || PH('Fahrzeug')}`);
    const g = get(d, 'gesch') || {};
    fmtP(x.erreicht ? 'UB 02 (Geschädigte/r)' : (x.istFz ? 'UB 02 (Halter/in, nicht erreicht)' : 'UB 02 (Eigentümer/in, nicht erreicht)'), g, [x.erreicht && has(g.firma) ? (g.rolle === 'zustaendig' ? 'Eigentümer: ' : 'Halter: ') + str(g.firma) : '']);
    if (x.istFz) fzLine('Fahrzeug UB 02', x.fz02);
    if (get(d, 'ub02.park.abgestelltVon') === 'andere') fmtP('Abstellende Person', get(d, 'ub02.park.fahrer'));
    if (x.ermittelt) {
      const b = get(d, 'taeter.person') || {};
      fmtP('UB 01 (Beschuldigte/r)', b, [b.ausland === 'ja' ? 'Wohnsitz im Ausland' : '', b.dolmetscher === 'ja' ? 'Dolmetscher' : '']);
    }
    const tf = x.fz01;
    if (x.hinweise && (has(tf.kz) || has(tf.marke) || has(tf.art))) fzLine('Fahrzeug UB 01', tf, true);
    x.weitere.forEach(({ w, nr }) => {
      fmtP(`${nr} (${w.typ === 'sache' ? 'Eigentümer/in' : 'Halter/in'})`, w.halter);
      if (w.typ === 'sache') rows.push(`Sache ${nr}: ${has(w.sache) ? slot(w.sache) : PH('Sache')}`);
      else fzLine(`Fahrzeug ${nr}`, w.fz || {});
    });
    x.zeugen.forEach(({ z, nr }) => fmtP(nr, z.p, [z.mitteiler === 'ja' ? 'Mitteiler/in' : '', z.art === 'knall' ? 'Knallzeuge/-zeugin' : '']));
    return rows.join('\n');
  }

  /* ---------- Kurzsachverhalt ---------- */
  function kurz(d) {
    const x = ctx(d);
    const teile = arr(get(d, 'ub02.teile')).filter(t => t && has(t.name));
    const w = num(get(d, 'ub02.wert'));
    const s = [autoHergang(x, get(d, 'bewertung') || {})];
    if (teile.length) {
      const farben = [...new Set(teile.filter(t => t.fremdlack === 'ja' && has(t.farbe)).map(t => cap(str(t.farbe))))];
      s.push(`Beschädigt: ${joinList(teile.map(t => t.name))}${farben.length ? '; Fremdlack ' + joinList(farben, 'bzw.') : ''}.`);
    }
    if (w != null) s.push(`Sachschaden ca. ${euro(w)}.`);
    if (x.weitere.length) s.push(`Weitere Geschädigte: ${x.weitere.map(e => e.nr).join(', ')}.`);
    if (x.hinweise) {
      const f = x.fz01;
      s.push(`Hinweise auf den Verursacher: ${has(f.art) || has(f.marke) || has(f.kz) ? vehicle(f, 'nom', true, true) : 'vorhanden'}${x.ermittelt ? '; Fahrzeugführer ermittelt' : ''}.`);
    } else s.push('Hinweise auf den Verursacher: keine.');
    return s.join(' ');
  }

  /* ---------- Fahndungstext ---------- */
  function fahndung(d) {
    const x = ctx(d);
    if (!x.hinweise) return '';
    const f = x.fz01, pe = get(d, 'taeter.personen') || {}, v = get(d, 'taeter.verhalten') || {};
    const s = [`Verkehrsunfallflucht ${zeitPhrase(d)} ${ortKurz(d)}.`];
    s.push(`Gesucht wird ${has(f.art) || has(f.marke) || has(f.kz) ? vehicle(f, 'nom', true, true) : 'ein ' + PH('Fahrzeug')}${has(f.besonderheiten) ? ', Besonderheiten: ' + slot(f.besonderheiten) : ''}.`);
    const erw = erwartet(d); if (erw) s.push(erw);
    if (has(pe.beschreibung) || pe.fahrer) s.push(`Am Steuer: ${[{ m: 'männlich', w: 'weiblich', u: 'Geschlecht unklar' }[pe.fahrer], slot(pe.beschreibung)].filter(Boolean).join(', ')}${num(pe.anzahl) != null ? '; Personen im Fahrzeug: ' + num(pe.anzahl) : ''}.`);
    if (has(f.fluchtrichtung)) s.push(`Fluchtrichtung: ${slot(f.fluchtrichtung).replace(/^in /, '')}.`);
    if (v.alkohol === 'ja') s.push('Hinweis: mögliche Beeinflussung durch Alkohol oder Drogen.');
    return s.join(' ');
  }

  /** Die auf der Skizze markierten Teile des flüchtigen Fahrzeugs: ['Stoßfänger vorne rechts', …]. */
  const erwartetTeile = d => arr(get(d, 'taeter.fz.schadenTeile')).map(t => t && str(t.name)).filter(Boolean);
  /** Früher angetippte Bereiche (Altbestand) im Wortlaut: ['vorne rechts', 'am Heck']. */
  const erwartetAlt = d => C.ERWARTET.filter(z => arr(get(d, 'taeter.fz.schadenWo')).includes(z[0])).map(z => z[2]);
  /** Wo das flüchtige Fahrzeug beschädigt sein soll, im Satz: „am Stoßfänger vorne rechts und an der Vordertür rechts“. */
  const erwartetWo = d => joinList([...erwartetTeile(d).map(n => C.low(C.partAt(n))), ...erwartetAlt(d)]);
  /**
   * Was am Verursacherfahrzeug zu erwarten ist: wo (angetippt), in welcher Höhe und mit welchem Eigenlack (beides aus dem
   * Schadensbild am beschädigten Fahrzeug). '' = dazu ist nichts bekannt.
   */
  function erwartet(d) {
    const teile = arr(get(d, 'ub02.teile')).filter(t => t && has(t.name)), wo = erwartetWo(d);
    if (!teile.length && !wo) return '';
    const h = teile.map(t => [num(t.von), num(t.bis)]).filter(q => q[0] != null || q[1] != null);
    const hs = h.length ? (() => { const a = Math.min(...h.map(q => Math.min(...q.filter(n => n != null)))), b = Math.max(...h.map(q => Math.max(...q.filter(n => n != null)))); return a === b ? 'in ca. ' + a + ' cm Höhe' : 'in ' + a + ' bis ' + b + ' cm Höhe'; })() : '';
    const farben = [...new Set(teile.filter(t => t.fremdlack === 'ja' && has(t.farbe)).map(t => cap(str(t.farbe))))];
    return `Am Verursacherfahrzeug sind frische Schäden${wo ? ' ' + wo : ''}${hs ? ' ' + hs : ''} zu erwarten${farben.length ? '; Eigenlack vermutlich ' + joinList(farben, 'bzw.') : ''}.`;
  }

  /* ---------- Zum Weitergeben: Bausteine zum Ankreuzen, als Text zum Kopieren ---------- */
  /* Der Kasten dazu steht unter jeder Folie der Bearbeitung, auch in den anderen Abschnitten des Vorgangs (writer.js,
     weiterHtml): Er fragt weiterTeile(d), was zur Wahl steht, und weitergabe(d) nach dem Text. Für Leitstelle, Kollegen,
     andere Vordrucke – deshalb in Stichworten (eine Zeile je Angabe, keine ganzen Sätze) und ohne Namen. */
  /** [Schlüssel, Beschriftung] in der Reihenfolge des Textes. */
  const WEITER = [['lage', 'Unfallzeit und -ort'], ['fz01', 'Fluchtfahrzeug'], ['person', 'Personenbeschreibung'], ['fz02', 'Beschädigtes Fahrzeug']];
  /** Eine Stichwortzeile „Etikett: a, b, c“ – leer, wenn es nichts zu sagen gibt. */
  const zeile = (etikett, ...teile) => { const t = teile.filter(has).map(str).join(', '); return t ? `${etikett}: ${t}` : ''; };
  const zeilen = (...L) => L.filter(has).join('\n');
  const ohneArtikel = v => cap(str(v).replace(/^(ein(e[mnrs]?)?|de[mnrs]|die|das)\s+/i, ''));
  const hoehe = (a, b) => (a != null && b != null && a !== b ? `${Math.min(a, b)}–${Math.max(a, b)} cm` : a != null || b != null ? `ca. ${a != null ? a : b} cm` : '');
  const tagZeit = (datum, zeit) => [has(datum) ? fmtDate(datum) : '', has(zeit) ? fmtTime(zeit) : ''].filter(Boolean).join(', ');
  const fzBekannt = fz => !!fz && ['art', 'marke', 'modell', 'farbe', 'kz'].some(k => has(fz[k]));
  /** Fahrzeug in Stichworten: „Pkw VW Golf, dunkelblau metallic, GT-AB 1?? (Teilkennzeichen)“. */
  const fzStich = fz => [[(C.FZ_ART[fz.art] || {}).n, str(fz.marke), str(fz.modell)].filter(Boolean).join(' '), str(fz.farbe), has(fz.kz) ? str(fz.kz).toUpperCase() + (fz.kzFragment ? ' (Teilkennzeichen)' : '') + (fz.ausland === 'ja' ? ' (ausländisch)' : '') : ''].filter(Boolean).join(', ');
  /** Ein beschädigtes Teil in Stichworten: „Kotflügel vorne links (Kratzer / Lackabrieb, Delle; 45–60 cm; Fremdlack blau)“. */
  function teilStich(t) {
    const art = [...arr(t.arten).map(a => (C.SCHADEN[a] || {}).label).filter(Boolean), ohneArtikel(t.artFrei)].filter(Boolean).join(', ');
    const zu = [art, hoehe(num(t.von), num(t.bis)), t.fremdlack === 'ja' ? 'Fremdlack' + (has(t.farbe) ? ' ' + C.low(str(t.farbe)) : '') : '', t.alt === 'ja' ? 'Altschaden' : ''].filter(Boolean).join('; ');
    return C.partKurz(t) + (zu ? ` (${zu})` : '');
  }
  /**
   * Eckdaten des flüchtigen Fahrzeugs, wie eine ausführliche Fahrzeugbeschreibung sie hergibt: { art, marke, modell, farbe,
   * kz, kzFragment, besonderheiten, fluchtrichtung, anzahl } – nur, was dort steht.
   */
  function fzEck(b) {
    const K = FZK(), v = {}; if (!K || !b) return v;
    const art = { pkw: 'pkw', transporter: 'transporter', lkw: 'lkw', krad: 'krad', roller: 'roller', rad: 'rad' }[b.art];
    if (art) v.art = art;
    if (has(b.marke)) v.marke = str(b.marke);
    if (has(b.modell)) v.modell = str(b.modell);
    const farbe = [K.farbeText(b), str(b.farbeX)].filter(Boolean).join(' '); if (farbe) v.farbe = farbe;
    if (has(b.kz)) { v.kz = str(b.kz).toUpperCase(); if (b.kzTeil) v.kzFragment = true; }
    const bes = [arr(K.AUFBAU[b.art]).includes(b.aufbau) ? b.aufbau : '', str(b.artX), str(b.bes)].filter(Boolean).join(', '); if (bes) v.besonderheiten = bes;
    const ri = K.richtText(b.richt); if (ri) v.fluchtrichtung = ri;
    const z = K.besetzt(b); if (/^[1-4]$/.test(z)) v.anzahl = Number(z);
    return v;
  }
  const beschr = (d, feld) => Object.values(get(d, feld) || {}).filter(b => b && typeof b === 'object');
  /**
   * Schadenshöhe gegen die Wertgrenze des bedeutenden Schadens: [[wessen Schätzung, Betrag]] → Stichwort. Liegen die
   * Schätzungen auf verschiedenen Seiten der Grenze, steht das da – entscheiden muss die Sachbearbeitung.
   */
  function wertgrenzeStich(S) {
    S = S.filter(q => q[1] != null); if (!S.length) return '';
    const ueber = S.filter(q => q[1] >= C.WERTGRENZE);
    return `Wertgrenze ${euro(C.WERTGRENZE)} (§ 69 Abs. 2 Nr. 3 StGB, ${C.WERTGRENZE_QUELLE}): ${ueber.length === S.length ? 'erreicht' : !ueber.length ? 'nicht erreicht' : 'nur nach Schätzung ' + ueber[0][0] + ' erreicht'}`;
  }
  /** Die Bausteine als Texte: { lage, fz01, person, fz02 } – leer, wozu noch nichts erfasst ist. */
  function weiterBau(d) {
    const x = ctx(d), B = {};
    // Unfallzeit und -ort
    const z = get(d, 'zeit') || {}, o = get(d, 'ort') || {};
    const wann = z.art === 'zeitpunkt' ? tagZeit(z.datum, z.zeit) : z.art === 'zeitraum' ? [tagZeit(z.vonDatum, z.vonZeit), tagZeit(z.bisDatum, z.bisZeit)].filter(Boolean).join(' – ') : '';
    const flaeche = { parkplatz: 'Parkplatz', parkhaus: 'Parkhaus' }[o.art] || '';
    const wo = [stadt(o), [str(o.strasse), str(o.hausnr)].filter(Boolean).join(' '), [flaeche, flaeche ? str(o.zugehoerigkeit) : ''].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    if (wann || wo) B.lage = zeile('VU-Flucht', wann, wo);
    // Fluchtfahrzeug: Eckdaten – was dort fehlt, kommt aus der ersten ausführlichen Beschreibung, die es weiß; jede weitere
    // Beschreibung, die etwas anderes sagt, bekommt eine eigene Zeile. Dazu, wo und wie es beschädigt sein soll.
    const teile = arr(get(d, 'ub02.teile')).filter(t => t && has(t.name));
    const hs = teile.map(t => [num(t.von), num(t.bis)]).flat().filter(n => n != null);
    const lack = [...new Set(teile.filter(t => t.fremdlack === 'ja' && has(t.farbe)).map(t => C.low(str(t.farbe))))];
    const erw = [[...erwartetTeile(d), ...erwartetAlt(d)].join(', '), hs.length ? 'Höhe ' + hoehe(Math.min(...hs), Math.max(...hs)) : '', lack.length ? 'Eigenlack vermutlich ' + lack.join(' bzw. ') : ''].filter(Boolean).join('; ');
    if (x.hinweise) {
      const FB = beschr(d, 'fzd').map(fzEck), f = Object.assign({}, ...FB.slice().reverse(), ...Object.entries(x.fz01).filter(q => has(q[1]) || q[1] === true).map(([k, v]) => ({ [k]: v })));
      const anders = FB.filter(v => ['art', 'marke', 'modell', 'farbe', 'kz'].some(k => has(v[k]) && has(f[k]) && str(v[k]).toLowerCase() !== str(f[k]).toLowerCase()));
      B.fz01 = zeilen(fzBekannt(f) ? zeile('Fluchtfahrzeug', fzStich(f)) : '', zeile('Besonderheiten', f.besonderheiten), zeile('Fluchtrichtung', str(f.fluchtrichtung).replace(/^in (Richtung )?/, '')), ...anders.map(v => zeile('Abweichend beschrieben', fzStich(v))), zeile('Schäden erwartet', erw));
      // Person am Steuer: Eckdaten; gibt es ausführliche Personenbeschreibungen, stehen sie stattdessen da
      const pe = get(d, 'taeter.personen') || {}, n = num(pe.anzahl), PBK = root.WPB && root.WPB.core;
      const PB = PBK ? beschr(d, 'pbd').map(b => [cap(String((PBK.formen(b, 'verkehr') || {}).nom || 'Person').replace(/^(der|die|das) /, '')), PBK.kurz(b, 99).replace(/ · /g, ', ')]).filter(q => q[1]) : [];
      B.person = zeilen(...(PB.length ? PB.map(q => zeile(q[0], q[1])) : [zeile('Am Steuer', { m: 'männlich', w: 'weiblich', u: 'Geschlecht unklar' }[pe.fahrer], str(pe.beschreibung))]), n != null ? `Im Fahrzeug: ${n} ${n === 1 ? 'Person' : 'Personen'}` : '', get(d, 'taeter.verhalten.alkohol') === 'ja' ? 'Hinweis: Alkohol/Drogen möglich' : '');
    } else if (erw) B.fz01 = zeilen('Fluchtfahrzeug: unbekannt', zeile('Schäden erwartet', erw));
    // Beschädigtes Fahrzeug bzw. beschädigte Sache: Daten, Schäden, Schadenshöhe und ihr Verhältnis zur Wertgrenze
    const u = get(d, 'ub02') || {}, w = num(u.wert), g = num(get(d, 'gesch.schaden'));
    const mehr = x.weitere.map(e => zeile('Außerdem beschädigt', e.w.typ === 'sache' ? ohneArtikel(e.w.sache) : fzStich(e.w.fz || {}), num(e.w.wert) != null ? `ca. ${euro(e.w.wert)}` : ''));
    const wMehr = x.weitere.map(e => num(e.w.wert)).filter(n => n != null), summe = w != null && wMehr.length ? wMehr.reduce((a, b) => a + b, w) : null;
    const zahlen = zeilen(zeile('Schadenshöhe', w != null ? `ca. ${euro(w)} (Polizei)` : '', g != null ? `ca. ${euro(g)} (Geschädigtenseite)` : '', summe != null ? `gesamt ca. ${euro(summe)}` : '', u.verdeckt === 'ja' ? 'verdeckte Schäden möglich' : ''),
      wertgrenzeStich(summe != null ? [['der Polizei', summe]] : [['der Polizei', w], ['der Geschädigtenseite', g]]));
    if (x.istFz) {
      if (fzBekannt(x.fz02) || teile.length || w != null || g != null) B.fz02 = zeilen(zeile('Beschädigt', fzBekannt(x.fz02) ? fzStich(x.fz02) : 'Fahrzeug'), zeile('Schäden', ...teile.map(teilStich)), ...mehr, zahlen);
    } else if (has(u.sache) || has(u.sacheSchaden) || w != null || g != null) {
      B.fz02 = zeilen(zeile('Beschädigt', has(u.sache) ? ohneArtikel(u.sache) : 'Sache'), zeile('Schaden', str(u.sacheSchaden).replace(/^(war|waren|wurde|wurden|ist|sind)\s+/i, '')), u.sacheFremdlack === 'ja' ? zeile('Fremdlack', has(u.sacheFarbe) ? ohneArtikel(u.sacheFarbe) : 'vorhanden') : '', ...mehr, zahlen);
    }
    return B;
  }
  /** Was zur Auswahl steht: [[Schlüssel, Beschriftung]] – nur Bausteine, zu denen schon etwas erfasst ist. */
  function weiterTeile(d) {
    const B = weiterBau(d), sache = get(d, 'ub02.typ') === 'sache';
    return WEITER.filter(([k]) => has(B[k])).map(([k, l]) => [k, k === 'fz02' && sache ? 'Beschädigte Sache' : l]);
  }
  /** Der Text zum Kopieren: die angekreuzten Bausteine untereinander (meta.weiterOhne = was abgewählt ist). */
  function weitergabe(d) {
    const B = weiterBau(d), ohne = arr(get(d, 'meta.weiterOhne'));
    return WEITER.filter(([k]) => !ohne.includes(k) && has(B[k])).map(([k]) => B[k]).join('\n\n');
  }

  /* ---------- Flüchtiges Fahrzeug nur einmal eintippen: Eckdaten ↔ ausführliche Fahrzeugbeschreibung ---------- */
  const FZK = () => (root.WFZ && root.WFZ.core) || null;
  /**
   * Was eine neue Beschreibung im Zusatzbaustein gleich mitbekommt, wenn sie aus „Ausführlich beschreiben“ heraus angelegt
   * wird (writer.js zusatzAuf): bei der Fahrzeugbeschreibung die Eckdaten des flüchtigen Fahrzeugs, bei der
   * Personenbeschreibung das Geschlecht der Person am Steuer. null = nichts bekannt.
   */
  function zusatzVor(type, d) {
    const f = get(d, 'taeter.fz') || {}, pe = get(d, 'taeter.personen') || {};
    if (type === 'pb') return pe.fahrer === 'm' || pe.fahrer === 'w' ? { g: pe.fahrer } : null;
    const K = FZK(); if (type !== 'fz' || !K) return null;
    const b = {}, art = { pkw: 'pkw', transporter: 'transporter', lkw: 'lkw', krad: 'krad', roller: 'roller', rad: 'rad', pedelec: 'rad' }[f.art];
    if (art) b.art = art;
    if (f.art === 'pedelec') b.aufbau = 'E-Bike';
    const artX = { bus: 'Bus', anhaenger: 'Anhänger', wohnmobil: 'Wohnmobil' }[f.art]; if (artX) b.artX = artX;
    // Farbe: „dunkelblau metallic“ → Ton, Farbe und Zusatz, wie die Fahrzeugbeschreibung sie führt
    const fa = str(f.farbe).toLowerCase().replace(/\s+/g, ' ');
    if (fa) {
      const [w1, ...rest] = fa.split(' '), ton = K.TON.map(t => t[0]).find(t => w1.startsWith(t) && K.FARBE.includes(w1.slice(t.length)));
      if (K.FARBE.includes(w1)) b.farbe = w1; else if (ton) { b.ton = ton; b.farbe = w1.slice(ton.length); }
      if (b.farbe) { if (rest.length) b.farbeX = rest.join(' '); } else b.farbeX = str(f.farbe);
    }
    if (has(f.marke)) b.marke = str(f.marke);
    if (has(f.modell)) b.modell = str(f.modell);
    if (has(f.kz)) { b.kz = str(f.kz).toUpperCase(); if (f.kzFragment) b.kzTeil = true; }
    if (has(f.besonderheiten)) b.bes = str(f.besonderheiten);
    if (has(f.fluchtrichtung)) b.richt = str(f.fluchtrichtung);
    const n = num(pe.anzahl); if (n != null && n >= 1) b.zahl = n <= 4 ? String(Math.round(n)) : 'm';
    return Object.keys(b).length ? b : null;
  }
  /**
   * Der umgekehrte Weg: Ist das Fahrzeug schon ausführlich beschrieben, kommen die Eckdaten von dort mit einem Tipp in
   * „Das flüchtige Fahrzeug“ – als Schnellwahl [[Beschriftung, { Pfad: Wert }, Kurzfassung, …]]. Übernommen wird nur, was
   * dort steht; was hier schon eingetragen ist und dort fehlt, bleibt. Stimmt schon alles überein (etwa weil die
   * Beschreibung aus diesen Eckdaten entstanden ist), gibt es nichts anzubieten.
   */
  function fzVorschlag(d) {
    const K = FZK(); if (!K) return [];
    const PFAD = { art: 'taeter.fz.art', marke: 'taeter.fz.marke', modell: 'taeter.fz.modell', farbe: 'taeter.fz.farbe', kz: 'taeter.fz.kz', kzFragment: 'taeter.fz.kzFragment', besonderheiten: 'taeter.fz.besonderheiten', fluchtrichtung: 'taeter.fz.fluchtrichtung', anzahl: 'taeter.personen.anzahl' };
    return beschr(d, 'fzd').map(b => {
      const v = Object.fromEntries(Object.entries(fzEck(b)).map(([k, w]) => [PFAD[k], w]));
      const neu = Object.entries(v).some(([k, w]) => JSON.stringify(get(d, k) ?? null) !== JSON.stringify(w));
      return neu ? [has(b.von) ? `Von ${str(b.von)} übernehmen` : 'Aus der Fahrzeugbeschreibung übernehmen', v, K.kurz(b, 4), { toast: 'Übernommen – kurz prüfen' }] : null;
    }).filter(Boolean);
  }

  /* ---------- Offene Punkte (Checkliste aus den Antworten) ---------- */
  function offen(d) {
    const x = ctx(d), o = [];
    const m = get(d, 'massnahmen') || {}, e = get(d, 'einsatz') || {}, t = get(d, 'taeter') || {}, s = get(d, 'spuren.fz') || {}, er = t.ermittlung || {}, b = t.person || {};
    const w = num(get(d, 'ub02.wert'));
    // Sofort
    if (x.hinweise) {
      if (er.fahndung !== 'ja' && !x.ermittelt) o.push('Fahndung prüfen bzw. einleiten (Nahbereich, Funkfahndung, ggf. Sachfahndung) – bei neuen Erkenntnissen aktualisieren.');
      if (has(get(d, 'taeter.fz.kz')) && er.halterabfrage !== 'ja' && !x.ermittelt) o.push('Halterabfrage zum Kennzeichen durchführen.');
      if (er.halterErgebnis === 'passtnicht') o.push('Kennzeichen und Beschreibung abgleichen – das zugelassene Fahrzeug passt nicht (Ablesefehler? Kennzeichenmissbrauch?).');
      if (er.anschrift === 'spaeter' || (['treffer', 'passt'].includes(er.halterErgebnis) && !has(er.anschrift))) o.push('Unverzüglich Ermittlungen an der Halteranschrift: Fahrzeug in Augenschein nehmen, Schäden vergleichen, Fahrzeugführer ermitteln (DA 3.1).');
      if (er.anschrift === 'ja' && er.durch === 'zuarbeit') o.push('Zuarbeit der anderen Besatzung zu den Ermittlungen an der Halteranschrift zum Vorgang nehmen.');
      if (!x.ermittelt && fzBekannt(x.fz01) && !erwartetWo(d)) o.push('Auf der Skizze markieren, wo das flüchtige Fahrzeug beschädigt sein soll (Seite „Das flüchtige Fahrzeug“) – für Fahndung und Weitergabe.');
    }
    if (m.kameraErgebnis === 'vorhanden' || m.kameraErgebnis === 'angefragt') o.push('Videoaufzeichnungen sichern – Speicherfristen beachten.');
    if (m.kamera !== 'ja') o.push('Unfallörtlichkeit auf Kameraüberwachung prüfen (Firmen, Tankstellen, Haltestellen, Dashcams).');
    x.zeugen.forEach(({ z, p, nr }) => {
      if (z.erreichbar === 'telefon' || z.erreichbar === 'spaeter') o.push(`${p.g === 'w' ? 'Zeugin' : 'Zeuge'} ${nr} nachträglich kontaktieren und Aussage aufnehmen.`);
      if (x.hinweise && (z.art === 'sicht' || z.art === 'knall') && !arr(z.bem).length) o.push(`${p.g === 'w' ? 'Zeugin' : 'Zeuge'} ${nr} gezielt befragen, woran die Person am Steuer den Unfall bemerken musste (Geräusch, Erschütterung, Anhalten, Aussteigen, Umsehen).`);
      if (z.medien === 'ja' && z.medienGesichert !== 'ja') o.push(`Fotos bzw. Videos ${p.g === 'w' ? 'der Zeugin' : 'des Zeugen'} ${nr} übernehmen und unter dem Aktenzeichen sichern.`);
    });
    if (m.zeugensuche !== 'ja') o.push('Aktiv nach Zeugen suchen (Anwohner, Umfeld, Nachbarfahrzeuge mit korrespondierenden Schäden).');
    // Geschädigte
    if (!x.erreicht) o.push(x.istFz ? 'Halter/in benachrichtigen, Angaben (Abstellzeit, Altschäden, Fragebogen) nachholen und Unfallmitteilung übersenden.' : 'Eigentümer/in benachrichtigen, Schadenshöhe und Eigentumsverhältnisse klären und Unfallmitteilung übersenden.');
    x.weitere.forEach(({ w: ww, nr }) => { if (ww.info !== 'vorort' && ww.info !== 'nachricht') o.push(`Geschädigte/n ${nr} benachrichtigen und Unfallmitteilung übersenden.`); });
    if (get(d, 'gesch.fragebogen') === 'ausgehaendigt') o.push('Rücklauf des Fragebogens zur Verkehrsunfallflucht überwachen.');
    // Ort
    if (e.aufnahmeort === 'wache' && e.unfallstelleAufgesucht !== 'ja') o.push('Unfallstelle aufsuchen (lassen) – Spurenbild mit dem Sachverhalt abgleichen (DA 3.1).');
    if (get(d, 'ort.oeffentlich') === 'nein') o.push('Öffentlicher Verkehrsraum fraglich – Anwendbarkeit des § 142 StGB prüfen; ggf. zivilrechtliche Regulierung bzw. andere Straftatbestände prüfen.');
    else if (get(d, 'ort.oeffentlich') === 'unklar') o.push('Öffentlichen Verkehrsraum klären (tatsächliche Zugänglichkeit, Beschilderung, Schranken).');
    // Spuren
    if (s.spurfix !== 'ja' && x.istFz) o.push('Spurensicherungsfolie an den Berührungspunkten aufbringen (auch bei Regen sinnvoll), nummerieren und fotografieren.');
    if (s.lackprobe !== 'ja' && arr(get(d, 'ub02.teile')).some(p => p && p.fremdlack === 'ja')) o.push('Fremdlack gesondert sichern (Schneiden oder Ausheben, Pergamintüte) – nur so ist eine LKA-Materialuntersuchung möglich.');
    if (w != null && w >= C.WERTGRENZE) o.push(`Bedeutender Schaden (ab ca. ${euro(C.WERTGRENZE)}): Lacksplitter bzw. -anriebe für eine Materialuntersuchung beim LKA vorhalten.`);
    // Beschuldigte/r
    if (x.ermittelt) {
      if (er.weg === 'selbst') {
        if (x.fahrend) o.push('Selbstmeldung: Tätige Reue (§ 142 Abs. 4 StGB) scheidet aus – der Unfall geschah im fließenden Verkehr. Zeitpunkt der Meldung trotzdem festhalten.');
        else if (w != null && w >= C.WERTGRENZE) o.push(`Selbstmeldung: Tätige Reue (§ 142 Abs. 4 StGB) scheidet voraussichtlich aus – der Sachschaden gilt ab ca. ${euro(C.WERTGRENZE)} als bedeutend. Zeitpunkt der Meldung festhalten.`);
        else o.push('Tätige Reue prüfen lassen (§ 142 Abs. 4 StGB): Meldung binnen 24 Stunden, Unfall außerhalb des fließenden Verkehrs, nur nicht bedeutender Sachschaden – Zeitpunkt der Meldung im Vorgang festhalten.');
      }
      if (b.fs === 'keine') o.push('Fahren ohne Fahrerlaubnis (§ 21 StVG) gesondert anzeigen.');
      if (b.alkohol === 'ja' && b.blutprobe !== 'ja') o.push('Bei Anzeichen für Alkohol- oder Drogeneinfluss: Blutprobe (§ 81a StPO) und Tatbestände nach § 316 StGB bzw. § 24a StVG prüfen.');
      if (b.fs === 'ja' && ['sichergestellt', 'beschlagnahmt'].includes(b.fsMassnahme)) o.push(`Führerschein beim Vorgang belassen und mit diesem unverzüglich der StA übersenden${b.fsMassnahme === 'beschlagnahmt' ? '; Beschlagnahme binnen drei Tagen richterlich bestätigen lassen' : ''} (DA 2.2).`);
      else if (w != null && w >= C.WERTGRENZE && b.fs === 'ja') o.push('Bedeutender Schaden: Entziehung der Fahrerlaubnis (§ 69 Abs. 2 Nr. 3 StGB) kommt in Betracht – Sicherstellung des Führerscheins mit der StA abstimmen.');
      if (b.ausland === 'ja' && b.sicherheit !== 'erhoben') o.push('Sicherheitsleistung (§ 132 StPO) prüfen; Vordruck NW 2f inkl. schriftlicher Vernehmung.');
      if (b.belehrt !== 'ja') o.push('Beschuldigtenbelehrung nachholen bzw. dokumentieren.');
    }
    // Dokumentation
    if (!has(m.unfallmitteilung) || m.unfallmitteilung === 'keine') o.push('Unfallmitteilung aushändigen bzw. nachsenden (DA 1.1).');
    if (m.unfallmitteilung === 'nachgesandt') o.push('Unfallmitteilung nachsenden; vorher den Kurzsachverhalt aus der ViVA-Kurzbeschreibung löschen; Versand im VU-Text vermerken (DA 1.1).');
    if (m.lichtbilder !== 'ja') o.push('Lichtbilder fertigen (Übersicht, Detail mit Maßstab) – bei Verkehrsunfallflucht Pflicht (DA 1.4/1.5).');
    if (m.lichtbilder === 'ja' && m.mappe !== 'ja' && m.mappe !== 'nein') o.push('Lichtbildmappe fertigen: PDF unter ViVA-Az. im Ordner „Bildmappen“, Farbausdruck zwei Bilder je Seite zum Vorgang, unterschreiben (DA 1.5).');
    if (m.asservate === 'ja') o.push('Asservate im AMS erfassen; Verbleib dokumentieren.');
    if (get(d, 'bewertung.manipulation') === 'vermutung') o.push('Gesonderten Vermerk zum Manipulationsverdacht an die Sachbearbeitung fertigen (DA 3.6).');
    if (x.hinweise && !arr(m.sonstige).includes('anschluss') && !x.ermittelt) o.push('Anschlussermittlungen im VU-Text ausdrücklich vermerken.');
    return o;
  }

  /* ---------- Liste ---------- */
  function title(d) {
    const o = get(d, 'ort') || {};
    const ortS = [str(o.strasse), str(o.hausnr)].filter(Boolean).join(' ') || (has(o.zugehoerigkeit) ? ({ parkhaus: 'Parkhaus', parkplatz: 'Parkplatz' }[o.art] || 'Fläche') + ' ' + slot(o.zugehoerigkeit) : '');
    const z = get(d, 'zeit') || {};
    // Vor Ort steht der Zeitraum von Anfang an fest, die Daten kommen erst im Gespräch: bis dahin der Tag der Aufnahme
    const dat = z.art === 'zeitpunkt' ? fmtDate(z.datum) : z.art === 'zeitraum' ? fmtDate(z.bisDatum || z.vonDatum || (istVo(d) ? get(d, 'einsatz.datum') : '')) : fmtDate(get(d, 'einsatz.datum'));
    return ['VUF', ortS, stadt(o), dat].filter(Boolean).join(' · ') || 'Verkehrsunfallflucht';
  }
  function subtitle(d) {
    const f = get(d, 'ub02.fz') || {};
    const v = get(d, 'ub02.typ') === 'sache' ? (has(get(d, 'ub02.sache')) ? slot(get(d, 'ub02.sache')) : 'Sache') : [C.FZ_ART[f.art] ? C.FZ_ART[f.art].n : '', str(f.marke), str(f.modell), has(f.kz) ? str(f.kz).toUpperCase() : ''].filter(Boolean).join(' ');
    const h = get(d, 'taeter.hinweise') === 'ja' ? (get(d, 'taeter.ermittlung.fahrerErmittelt') === 'ja' ? 'Verursacher ermittelt' : 'mit Hinweisen') : get(d, 'taeter.hinweise') === 'nein' ? 'ohne Hinweise' : '';
    return [v, h].filter(Boolean).join(' · ');
  }

  /**
   * Ältere Vorgänge auf die aktuelle Struktur heben (läuft beim Öffnen; true = geändert).
   * Der Textgenerator liest die alten Felder zusätzlich mit, Tests mit Altdaten bleiben also gültig.
   */
  function migrate(d) {
    let ch = false;
    const o = get(d, 'ort');
    if (o) {
      const n = C.verhNorm(o);
      if (JSON.stringify(n) !== JSON.stringify(o)) { Object.keys(o).forEach(k => delete o[k]); Object.assign(o, n); ch = true; }
    }
    const g = get(d, 'gesch');
    if (g) {
      if (!has(g.kontakt) && has(g.anwesend)) { g.kontakt = g.anwesend === 'ja' ? 'vorort' : 'telefon'; ch = true; }
      if (has(g.anwesend)) { delete g.anwesend; ch = true; }
      if (g.fragebogen === 'ja') { g.fragebogen = 'ausgefuellt'; ch = true; }
      if (g.modus === 'beobachtet') { g.modus = 'frei'; ch = true; }
    }
    // Maske: Vorgänge aus der Zeit vor dem Vor-Ort-Modus bleiben in der ausführlichen Maske
    const mo = root.WVUF_VO.modus(d);
    if (mo && get(d, 'meta.modus') !== mo) { obj(d, 'meta').modus = mo; ch = true; }
    // Ort: Die Straßenauswahl (Vor-Ort-Modus) schreibt ort.ort, die ausführliche Maske ort.stadt – das Feld der
    // gerade genutzten Maske gilt, das andere wird nachgezogen. „-“ (ohne Ortsteil) kennt nur die Straßenauswahl.
    const oo = get(d, 'ort');
    if (oo && typeof oo === 'object') {
      const [von, nach] = mo === 'vorort' ? ['ort', 'stadt'] : ['stadt', 'ort'];
      if (str(oo[von]) !== str(oo[nach])) { if (has(oo[von])) oo[nach] = oo[von]; else delete oo[nach]; ch = true; }
      if (mo !== 'vorort' && str(oo.ortsteil) === '-') { delete oo.ortsteil; ch = true; }
    }
    return ch;
  }

  /* ---------- Vor-Ort-Modus: Start und Wechsel ---------- */
  const obj = (d, k) => (d[k] && typeof d[k] === 'object' && !Array.isArray(d[k]) ? d[k] : (d[k] = {}));
  /**
   * In den Vor-Ort-Modus wechseln: Er fragt nach dem abgestellten Fahrzeug bei einer Aufnahme am Unfallort,
   * die Person steht vor einem. Was die ausführliche Maske dazu schon weiß, bleibt stehen.
   */
  function voWechsel(d) {
    obj(d, 'meta').modus = 'vorort';
    obj(d, 'einsatz').aufnahmeort = 'unfallort';
    const g = obj(d, 'gesch'); if (!has(g.kontakt) || g.kontakt === 'wache') g.kontakt = 'vorort';
    const u = obj(d, 'ub02'); u.typ = 'fahrzeug'; u.zustand = 'geparkt';
    const fz = obj(u, 'fz'); if (!has(fz.art)) fz.art = 'pkw';
    const z = obj(d, 'zeit');
    if (z.art === 'zeitpunkt') { if (!has(z.bisDatum) && has(z.datum)) z.bisDatum = z.datum; if (!has(z.bisZeit) && has(z.zeit)) z.bisZeit = z.zeit; }
    z.art = 'zeitraum';
    const o = get(d, 'ort'); if (o && typeof o === 'object' && !has(o.ort) && has(o.stadt)) o.ort = o.stadt;
    return d;
  }
  /**
   * „Unfallaufnahme starten“: Der Tipp ist die Eintreffzeit (t = { now: 'HH:MM', today: 'JJJJ-MM-TT' }).
   * Die Uhrzeit vom Anlegen des Vorgangs gilt als Einsatzübernahme – außer sie fällt mit dem Eintreffen zusammen,
   * dann wurde der Vorgang erst an der Unfallstelle angelegt und die Einsatzzeit wird am Ende nachgetragen.
   */
  function voStart(d, t) {
    const e = obj(d, 'einsatz'), now = str(t && t.now), today = str(t && t.today);
    if (today) e.datum = today;
    if (now) e.eintreffZeit = now;
    const hm = root.WVUF_VO.hm, a = hm(e.zeit), b = hm(now);
    if (a != null && b != null && b - a >= 0 && b - a <= 2) delete e.zeit;
    if (!has(e.mitteiler)) e.mitteiler = 'gesch';
    return voWechsel(d);
  }

  /* ---------- Im Vorgang: Beschreibungen aus den Zusatzbausteinen übernehmen ---------- */
  /** Einleitung vor der Aussage einer Zeugin (Index in der Liste) – steht in der Maske grau vor dem Eingabefeld. */
  function zeugeIntro(d, i) {
    const x = ctx(d), raw = arr(get(d, 'zeugen'))[i], z = x.zeugen.find(e => e.z === raw);
    return z ? einleitung(d, z.z, z.p.er) : 'Die Person machte sinngemäß folgende Angaben:';
  }
  /**
   * Übernimmt aus dem Vorgang (liefert true, wenn sich etwas geändert hat): den Stand aller Personen- und
   * Fahrzeugbeschreibungen (data.pbd / data.fzd, flach – der Tresor speichert nur wenige Ebenen tief) und löst Verweise
   * bei Zeugen und Geschädigten auf Beschreibungen, die es nicht mehr gibt.
   */
  function nimmt(data, kx) {
    if (!data || typeof data !== 'object' || !kx || !kx.vorgang) return false;
    let ch = false;
    for (const [feld, stand, kind] of [['pb', 'pbd', 'beschreibungen'], ['fz', 'fzd', 'fahrzeuge']]) {
      const by = new Map(arr(kx[kind]).filter(b => b && has(b.id)).map(b => [b.id, b.d]));
      const neu = by.size ? JSON.parse(JSON.stringify(Object.fromEntries(by))) : undefined;
      if (!gleich(neu, data[stand])) { if (neu) data[stand] = neu; else delete data[stand]; ch = true; }
      for (const h of [...arr(data.zeugen), data.gesch]) {
        if (!h || typeof h !== 'object' || h[feld] == null) continue;
        const L = arr(h[feld]).filter(id => typeof id === 'string' && by.has(id));
        if (!gleich(L, h[feld])) { if (L.length) h[feld] = L; else delete h[feld]; ch = true; }
      }
    }
    return ch;
  }
  /** Was die Unfallflucht dem Vorgang gibt: Art (Verkehr), Personen (als Namensvorschlag), wer welche Beschreibung übernommen hat. */
  const vg = {
    art: () => 'verkehr',
    personen: d => {
      const g = get(d, 'gesch') || {};
      return [{ pid: 'g', rolle: 'gs', g: g.geschlecht, nachname: g.nachname, vorname: g.vorname }, ...arr(get(d, 'zeugen')).map((z, i) => ({ pid: 'z' + i, rolle: 'zeuge', g: z && z.p && z.p.geschlecht, nachname: z && z.p && z.p.nachname, vorname: z && z.p && z.p.vorname }))].filter(p => has(p.nachname));
    },
    nutzung: d => {
      const x = ctx(d), wer = new Map(), set = (id, w) => { if (typeof id === 'string' && !wer.has(id)) wer.set(id, w); };
      x.zeugen.forEach(({ z, p, nr }) => [...arr(z.pb), ...arr(z.fz)].forEach(id => set(id, `${cap(p.nom)} (${nr})`)));
      [...arr(get(d, 'gesch.pb')), ...arr(get(d, 'gesch.fz'))].forEach(id => set(id, cap(x.g.firstNom)));
      [...Object.keys(get(d, 'pbd') || {}), ...Object.keys(get(d, 'fzd') || {})].forEach(id => set(id, 'Unfallflucht · Hinweise auf den Verursacher'));
      return [...wer].map(([id, w]) => ({ id, wer: w }));
    }
  };

  root.WVUF = Object.freeze({
    id: 'vuf', name: 'Verkehrsunfallflucht ohne Personenschaden', short: 'VUF Sachschaden', strang: 'Unfallaufnahme', strangZu: 'zur Unfallaufnahme', kurz: 'VUF',
    intro: 'Vor Ort Frage für Frage oder ausführliche Maske, nur passende Fragen · Befundbericht nach Anlage 6, Kurzsachverhalt, Fahndungstext, offene Punkte',
    inherit: ['vo'], // Einstellungen des Vor-Ort-Modus (Blättern) gelten auch für den nächsten Vorgang
    steps: root.WVUF_STEPS, text, plain, preview, kurzText: kurz, fahndung, offen, personalien, title, subtitle, ctx, migrate,
    hergangVorschlag: d => autoHergang(ctx(d), get(d, 'bewertung') || {}),
    /** Schilderung der geschädigten Person (Teil von 3.1) – steht im Vor-Ort-Modus direkt auf der Folie. */
    schilderung: d => ub02Angaben(d, ctx(d)),
    voStart, voWechsel, modus: d => root.WVUF_VO.modus(d),
    zeugeIntro, bemerkenText, vg, kontext: { nimmt },
    weiterTeile, weitergabe, zusatzVor, fzVorschlag, erwartet,
    weiterLeer: 'Noch nichts zum Weitergeben erfasst. Der Text entsteht, sobald Unfallzeit und -ort, das flüchtige Fahrzeug, die Person am Steuer oder der Schaden eingetragen sind – dann stehen hier die Bausteine zum Ankreuzen.'
  });
})(typeof window !== 'undefined' ? window : globalThis);
