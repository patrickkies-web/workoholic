/*
 * Workoholic – Schreiben: Dokument auslesen
 *
 * Der Text eines Dokuments (Ausweis, Pass, Führerschein, Fahrzeugschein, beliebiger Zettel) wird am iPhone mit der
 * Texterkennung kopiert und hier eingefügt. Daraus entsteht eine Liste einzelner Angaben – jede zum Ändern und mit einem
 * Knopf zum Kopieren. Alles geschieht auf dem Gerät; gespeichert wird wie jeder Vorgang verschlüsselt im Tresor.
 *
 * Die Erkennung arbeitet in Schichten, von sicher nach unsicher – keine Zeile geht verloren:
 *   1. Maschinenlesbare Zone (ICAO 9303: Karte 3 × 30, 2 × 36, Pass 2 × 44, alter französischer Ausweis). Die Prüfziffern
 *      (Gewichte 7-3-1) zeigen, ob richtig gelesen wurde; verwechselte Zeichen (O/0, I/1, S/5, B/8) werden berichtigt,
 *      wenn genau eine Lesart aufgeht.
 *   2. Feldnummern des EU-Führerscheins (1. 2. 3. 4a. 4b. 4c. 5. 9.) – in jedem Land gleich.
 *   3. Feldcodes der EU-Zulassungsbescheinigung (A, B, C.1.1, D.1, E …) und die deutschen Felder 2.1/2.2.
 *   4. Beschriftungen in den Sprachen der Dokumente („Name/Surname/Nom“, „Data urodzenia“, „Domiciliu“ …): Wert in derselben
 *      Zeile oder darunter; zwei Beschriftungen nebeneinander teilen sich die Wertezeile nach ihrer Art (Datum, Geschlecht …).
 *   5. Alles Übrige nach seiner Form: Datum, Postleitzahl und Ort, Straße mit Hausnummer, Fahrgestellnummer, Kennzeichen,
 *      PESEL/CNP (mit Prüfziffer), IBAN, Telefon, E-Mail, Nummer, Text.
 * Wo Sichtzone und Maschinenzeile dasselbe sagen, steht „stimmt überein“; wo nicht, eine Warnung.
 */
(function (root) {
  'use strict';
  const str = v => (v == null ? '' : String(v)).trim();
  const arr = v => (Array.isArray(v) ? v : []);
  const MAX_TEXT = 20000, MAX_ZEILEN = 400;

  /* ======================= Text aufbereiten ======================= */
  function zeilen(text) {
    return String(text == null ? '' : text).slice(0, MAX_TEXT).normalize('NFC')
      .replace(/\r\n?/g, '\n').replace(/[\u2028\u2029\u000b\u000c]/g, '\n')
      .replace(/[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000\t]/g, ' ').replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, '')
      .replace(/[’‘`´]/g, "'").replace(/[“”„]/g, '"')
      .split('\n').map(l => l.replace(/ {2,}/g, ' ').trim()).filter(Boolean).slice(0, MAX_ZEILEN);
  }
  /** Zum Vergleichen: klein, ohne Akzente – Zeichen für Zeichen, damit die Stellen zum Original passen. */
  const SONDER = { 'ł': 'l', 'ø': 'o', 'đ': 'd', 'ı': 'i', 'ð': 'd', 'þ': 't' };
  const fold1 = ch => { const n = ch.normalize('NFD'); let c = (n.length > 1 && /[\u0300-\u036f]/.test(n[1]) ? n[0] : ch).toLowerCase(); if (c.length !== 1) c = c[0]; return SONDER[c] || c; };
  const fold = s => String(s).split('').map(fold1).join('');
  const WORT = /[\p{L}\p{N}]/u;
  const p2 = n => String(n).padStart(2, '0');
  const sauber = s => str(s).replace(/^[\s:;,.\-–|/]+/, '').replace(/[\s:;,|]+$/, '').trim();

  /* ======================= Datum ======================= */
  /** Zweistelliges Jahr: Geburt und Ausstellung liegen zurück, Gültigkeit liegt in diesem Jahrhundert. */
  function jahr4(yy, art) {
    const c = new Date().getFullYear() % 100;
    if (art === 'bis') return 2000 + yy;
    if (art === 'geb' || art === 'ausgestellt' || art === 'ez' || art === 'zul') return yy > c ? 1900 + yy : 2000 + yy;
    return yy > c + 15 ? 1900 + yy : 2000 + yy;
  }
  const MON = {};
  ['jan janv ian gen ene sty', 'feb fev fevr lut', 'mar mrz marz mars mrt maa', 'apr avr abr kwi', 'mai may mag mei maj', 'jun juin iun giu cze', 'jul juil iul lug lip', 'aug aou aout ago sie', 'sep sept set wrz', 'okt oct ott paz', 'nov noi lis', 'dez dec dic gru']
    .forEach((w, i) => w.split(' ').forEach(k => { MON[k] = i + 1; }));
  const monat = w => { const f = fold(w); return MON[f] || MON[f.slice(0, 4)] || MON[f.slice(0, 3)] || 0; };
  /** Alle Datumsangaben in einem Text: [{ a, e, t: 'TT.MM.JJJJ' }] – auch 12/08/1964, 1964-08-12, 12 08 1964, 12 AUG/AOUT 64. */
  function datumFinde(s, art) {
    const out = [];
    const add = (a, e, d, m, y) => {
      d = +d; m = +m; if (!(d >= 1 && d <= 31 && m >= 1 && m <= 12)) return;
      const y4 = String(y).length <= 2 ? jahr4(+y, art) : +y; if (y4 < 1850 || y4 > 2150) return;
      if (out.some(o => a < o.e && e > o.a)) return;
      out.push({ a, e, t: `${p2(d)}.${p2(m)}.${y4}` });
    };
    let x;
    const r1 = /(^|[^\d.,])(\d{1,2}) ?([./-]) ?(\d{1,2}) ?\3 ?(\d{4}|\d{2})(?!\d)/g;
    while ((x = r1.exec(s))) { add(x.index + x[1].length, x.index + x[0].length, x[2], x[4], x[5]); r1.lastIndex = x.index + x[0].length; }
    const r2 = /(^|[^\d])(\d{4})-(\d{2})-(\d{2})(?!\d)/g;
    while ((x = r2.exec(s))) add(x.index + x[1].length, x.index + x[0].length, x[4], x[3], x[2]);
    const r3 = /(^|[^\d])(\d{2}) (\d{2}) (\d{4})(?!\d)/g;
    while ((x = r3.exec(s))) add(x.index + x[1].length, x.index + x[0].length, x[2], x[3], x[4]);
    const r4 = /(^|[^\d])(\d{1,2})\.? ?(\p{L}{3,10})\.?(?: ?\/ ?(\p{L}{3,10})\.?)? ?(\d{4}|\d{2})(?!\d)/gu;
    while ((x = r4.exec(s))) { const m = monat(x[3]) || (x[4] ? monat(x[4]) : 0); if (m) add(x.index + x[1].length, x.index + x[0].length, x[2], m, x[5]); }
    return out.sort((a, b) => a.a - b.a);
  }
  const ohneDatum = (s, D) => sauber(D.slice().reverse().reduce((t, d) => t.slice(0, d.a) + ' ' + t.slice(d.e), s).replace(/ {2,}/g, ' '));

  /* ======================= Länder ======================= */
  const LAND = {
    D: ['Deutschland', 'deutsch'], DEU: ['Deutschland', 'deutsch'], AUT: ['Österreich', 'österreichisch'], CHE: ['Schweiz', 'schweizerisch'], LIE: ['Liechtenstein', 'liechtensteinisch'],
    POL: ['Polen', 'polnisch'], ROU: ['Rumänien', 'rumänisch'], BGR: ['Bulgarien', 'bulgarisch'], HUN: ['Ungarn', 'ungarisch'], CZE: ['Tschechien', 'tschechisch'], SVK: ['Slowakei', 'slowakisch'],
    SVN: ['Slowenien', 'slowenisch'], HRV: ['Kroatien', 'kroatisch'], SRB: ['Serbien', 'serbisch'], BIH: ['Bosnien und Herzegowina', 'bosnisch-herzegowinisch'], MNE: ['Montenegro', 'montenegrinisch'],
    MKD: ['Nordmazedonien', 'nordmazedonisch'], ALB: ['Albanien', 'albanisch'], RKS: ['Kosovo', 'kosovarisch'], XKX: ['Kosovo', 'kosovarisch'], GRC: ['Griechenland', 'griechisch'], CYP: ['Zypern', 'zyprisch'], MLT: ['Malta', 'maltesisch'],
    TUR: ['Türkei', 'türkisch'], ITA: ['Italien', 'italienisch'], FRA: ['Frankreich', 'französisch'], ESP: ['Spanien', 'spanisch'], PRT: ['Portugal', 'portugiesisch'], NLD: ['Niederlande', 'niederländisch'],
    BEL: ['Belgien', 'belgisch'], LUX: ['Luxemburg', 'luxemburgisch'], DNK: ['Dänemark', 'dänisch'], SWE: ['Schweden', 'schwedisch'], NOR: ['Norwegen', 'norwegisch'], FIN: ['Finnland', 'finnisch'], ISL: ['Island', 'isländisch'],
    IRL: ['Irland', 'irisch'], GBR: ['Vereinigtes Königreich', 'britisch'], EST: ['Estland', 'estnisch'], LVA: ['Lettland', 'lettisch'], LTU: ['Litauen', 'litauisch'], UKR: ['Ukraine', 'ukrainisch'], MDA: ['Moldau', 'moldauisch'],
    BLR: ['Belarus', 'belarussisch'], RUS: ['Russland', 'russisch'], GEO: ['Georgien', 'georgisch'], ARM: ['Armenien', 'armenisch'], AZE: ['Aserbaidschan', 'aserbaidschanisch'], KAZ: ['Kasachstan', 'kasachisch'],
    SYR: ['Syrien', 'syrisch'], IRQ: ['Irak', 'irakisch'], IRN: ['Iran', 'iranisch'], AFG: ['Afghanistan', 'afghanisch'], LBN: ['Libanon', 'libanesisch'], JOR: ['Jordanien', 'jordanisch'], ISR: ['Israel', 'israelisch'],
    MAR: ['Marokko', 'marokkanisch'], DZA: ['Algerien', 'algerisch'], TUN: ['Tunesien', 'tunesisch'], LBY: ['Libyen', 'libysch'], EGY: ['Ägypten', 'ägyptisch'], NGA: ['Nigeria', 'nigerianisch'], GHA: ['Ghana', 'ghanaisch'],
    GMB: ['Gambia', 'gambisch'], GIN: ['Guinea', 'guineisch'], ERI: ['Eritrea', 'eritreisch'], ETH: ['Äthiopien', 'äthiopisch'], SOM: ['Somalia', 'somalisch'], IND: ['Indien', 'indisch'], PAK: ['Pakistan', 'pakistanisch'],
    CHN: ['China', 'chinesisch'], VNM: ['Vietnam', 'vietnamesisch'], USA: ['USA', 'US-amerikanisch'], CAN: ['Kanada', 'kanadisch'], BRA: ['Brasilien', 'brasilianisch'], XXA: ['staatenlos', 'staatenlos'], XXB: ['Flüchtling', 'ungeklärt']
  };
  const landName = c => (LAND[c] ? LAND[c][0] : c || '');
  /** Stichwörter auf dem Dokument → Staat (gefaltet). */
  const LAND_WORT = [['D', /bundesrepublik deutschland|federal republic of germany|republique federale d'allemagne/], ['AUT', /republik osterreich/], ['CHE', /schweizerische eidgenossenschaft|confederation suisse/],
    ['ROU', /\bromania\b|roumanie/], ['POL', /rzeczpospolita polska|republic of poland/], ['BGR', /republika balgarija|република българия|republic of bulgaria/], ['HUN', /magyarorszag|hungary/],
    ['CZE', /ceska republika|czech republic/], ['SVK', /slovenska republika|slovak republic/], ['HRV', /republika hrvatska|republic of croatia/], ['SRB', /republika srbija|република србија/], ['SVN', /republika slovenija/],
    ['FRA', /republique francaise/], ['ITA', /repubblica italiana/], ['ESP', /reino de espana|\bespana\b/], ['PRT', /republica portuguesa/], ['NLD', /koninkrijk der nederlanden/], ['BEL', /belgie|belgique/],
    ['TUR', /turkiye cumhuriyeti/], ['UKR', /україна|ukraina|ukraine/], ['GRC', /ελληνικη δημοκρατια|hellenic republic/], ['LTU', /lietuvos respublika/], ['LVA', /latvijas republika/], ['EST', /eesti vabariik/],
    ['ALB', /republika e shqiperise/], ['RKS', /republika e kosoves|republic of kosovo/], ['MKD', /северна македонија|north macedonia/], ['BIH', /bosna i hercegovina/], ['MDA', /republica moldova/],
    ['DNK', /\bdanmark\b/], ['SWE', /\bsverige\b/], ['NOR', /\bnorge\b|\bnoreg\b/], ['FIN', /\bsuomi\b/], ['GBR', /united kingdom/], ['IRL', /\beire\b|\bireland\b/], ['LUX', /grand-duche de luxembourg/]];

  /* ======================= Maschinenlesbare Zone ======================= */
  const mrzRein = l => l.toUpperCase().replace(/[«《≪]/g, '<<').replace(/[‹〈＜くㄑ˂]/g, '<').replace(/\s+/g, '');
  const WERT = ch => (ch === '<' ? 0 : ch >= '0' && ch <= '9' ? ch.charCodeAt(0) - 48 : ch.charCodeAt(0) - 55);
  /** Prüfziffer nach ICAO 9303: Zeichenwerte mal 7, 3, 1 – Rest durch 10. */
  const pz = s => { let a = 0; for (let i = 0; i < s.length; i++) a += WERT(s[i]) * [7, 3, 1][i % 3]; return String(a % 10); };
  const ZIFF = { O: '0', Q: '0', D: '0', I: '1', L: '1', Z: '2', S: '5', B: '8', G: '6' };
  const alsZiffern = s => s.replace(/[OQDILZSBG]/g, ch => ZIFF[ch]);
  const Zs = '[0-9<]', Zw = '[0-9OQDILZSBG<]';
  const reNum = z => new RegExp(`^([A-Z0-9<]{9})(${z})([A-Z<]{3})(${z}{6})(${z})([MFX<])(${z}{6})(${z})(.*)$`);
  const reT1b = z => new RegExp(`^(${z}{6})(${z})([MFX<])(${z}{6})(${z})([A-Z<]{3})(.*)$`);
  const RE_NUM = reNum(Zs), RE_NUM_W = reNum(Zw), RE_T1B = reT1b(Zs), RE_T1B_W = reT1b(Zw);
  const RE_T1A = /^([ACI][A-Z<])([A-Z<]{3})([A-Z0-9<]{9})([0-9OQDILZSBG<])(.*)$/;
  const RE_KOPF = /^([PVACI][A-Z<])([A-Z<]{3})([A-Z<]{4,})$/;
  const RE_FRA2 = /^(\d{12})(\d)([A-Z<]{14})(\d{6})(\d)([MF])(\d)$/;
  function mrzKandidat(l) {
    const c = mrzRein(l);
    if (c.length < 22 || c.length > 96 || !/^[A-Z0-9<]+$/.test(c)) return '';
    if (c.includes('<')) return /<{2,}|^[PVACI]</.test(c) || RE_NUM.test(c) || RE_T1B.test(c) ? c : '';
    // „<“ als K gelesen: lange K-Folge am Zeilenende
    if (/K{5,}\d?$/.test(c) && [30, 36, 44].some(n => Math.abs(c.length - n) <= 1)) return c.replace(/K{2,}/g, m => '<'.repeat(m.length));
    return RE_NUM.test(c) || RE_T1B.test(c) || RE_FRA2.test(c) ? c : '';
  }
  /** Zusammengeklebte Zeilen (3 × 30, 2 × 36, 2 × 44) wieder trennen. */
  function mrzTeilen(k) {
    const c = k.c, n = c.length;
    if (n >= 86 && n <= 92 && /^[ACI]/.test(c) && !/^[ACI].{35}[A-Z0-9<]{9}\d[A-Z<]{3}\d{6}/.test(c)) return [0, 30, 60].map(a => ({ i: k.i, c: c.slice(a, a === 60 ? n : a + 30) }));
    if (n >= 86 && n <= 90 && /^[PV]/.test(c)) return [{ i: k.i, c: c.slice(0, 44) }, { i: k.i, c: c.slice(44) }];
    if (n >= 70 && n <= 74) return [{ i: k.i, c: c.slice(0, 36) }, { i: k.i, c: c.slice(36) }];
    return [k];
  }
  function mrzDatum(s, art) {
    const z = alsZiffern(s); if (!/^\d{6}$/.test(z)) return '';
    const m = +z.slice(2, 4), d = +z.slice(4, 6); if (m < 1 || m > 12 || d < 1 || d > 31) return '';
    return `${p2(d)}.${p2(m)}.${jahr4(+z.slice(0, 2), art)}`;
  }
  function mrzNamen(s) {
    const T = s.replace(/[^A-Z<]/g, '').split('<<').map(x => x.replace(/</g, ' ').trim());
    return { name: T[0] || '', vorname: T.slice(1).find(Boolean) || '' };
  }
  /**
   * Dokumentennummer mit Prüfziffer: stimmt sie nicht, werden verwechselbare Zeichen (O/0, I/1, S/5, B/8, Z/2, G/6)
   * durchprobiert – genau eine passende Lesart gilt als berichtigt. [Nummer, stimmt, berichtigt]
   */
  const PAAR = { O: '0', 0: 'O', I: '1', 1: 'I', S: '5', 5: 'S', B: '8', 8: 'B', Z: '2', 2: 'Z', G: '6', 6: 'G', Q: '0', D: '0' };
  function nummerPruefen(num, check, land) {
    let n = num;
    // Deutsche Nummern kennen nur C F G H J K L M N P R T V W X Y Z und Ziffern
    if (land === 'D') n = n.replace(/[OQD]/g, '0').replace(/I/g, '1').replace(/S/g, '5').replace(/B/g, '8');
    const zeig = x => x.replace(/<+$/, '').replace(/</g, '');
    if (check === '<' || check === '') return [zeig(n), null, n !== num];
    if (pz(n) === check) return [zeig(n), true, n !== num];
    const pos = []; for (let i = 0; i < n.length && pos.length < 8; i++) if (PAAR[n[i]] && !(land === 'D' && /\d/.test(n[i]))) pos.push(i);
    const gut = [];
    for (let b = 1; b < (1 << pos.length); b++) {
      const a = n.split(''); pos.forEach((p, j) => { if (b & (1 << j)) a[p] = PAAR[a[p]]; });
      const v = a.join(''); if (pz(v) === check) gut.push(v);
    }
    return gut.length === 1 ? [zeig(gut[0]), true, true] : [zeig(n), false, false];
  }
  const datumOk = (s, c) => (c === '<' ? null : pz(alsZiffern(s)) === alsZiffern(c));
  /** Maschinenzeile aus den Zeilen lesen; verbrauchte Zeilen werden markiert. */
  function mrzLesen(frei) {
    let K = [];
    frei.forEach(z => { const c = mrzKandidat(z.s); if (c) K.push({ i: z.i, c }); });
    if (!K.length) return null;
    K = K.flatMap(mrzTeilen);
    const weg = () => { const I = new Set(K.map(k => k.i)); frei.forEach(z => { if (I.has(z.i)) z.weg = true; }); };
    const r = { ok: {} };
    const person = (geb, gc, sex, bis, bc, staat) => {
      r.geb = mrzDatum(geb, 'geb'); r.ok.geb = r.geb ? datumOk(geb, gc) : false;
      r.bis = mrzDatum(bis, 'bis'); r.ok.bis = r.bis ? datumOk(bis, bc) : false;
      r.sex = sex === '<' ? '' : sex; r.staat = staat.replace(/</g, '');
    };
    // Karte: drei Zeilen – Geburtsdatum, Geschlecht, Gültigkeit, Staatsangehörigkeit stehen in der mittleren
    let j = K.findIndex(k => RE_T1B.test(k.c)); if (j < 0) j = K.findIndex(k => RE_T1B_W.test(k.c) && !/<<[A-Z]/.test(k.c.slice(0, 20)) && mrzDatum(k.c.slice(0, 6), 'geb'));
    if (j >= 0) {
      const b = K[j].c.match(RE_T1B_W); r.format = 'TD1';
      person(b[1], b[2], b[3], b[4], b[5], b[6]);
      const a = K.slice(0, j).reverse().find(k => RE_T1A.test(k.c)) || K.find((k, q) => q !== j && RE_T1A.test(k.c) && !/^[A-Z<]+$/.test(k.c));
      if (a) {
        const x = a.c.match(RE_T1A); r.typ = x[1]; r.land = x[2].replace(/</g, '');
        let num = x[3], chk = alsZiffern(x[4]);
        if (x[4] === '<') { const lang = x[5].match(/^([A-Z0-9]+?)([0-9])<|^([A-Z0-9]+?)([0-9])$/); if (lang) { num += lang[1] || lang[3]; chk = lang[2] || lang[4]; } }
        [r.nummer, r.ok.nummer, r.korr] = nummerPruefen(num, chk, r.land);
      }
      const c = K.slice(j + 1).find(k => /^[A-Z<]+$/.test(k.c) && /[A-Z]/.test(k.c)) || K.find((k, q) => q !== j && k !== a && /^[A-Z<]+$/.test(k.c) && /<</.test(k.c));
      if (c) Object.assign(r, mrzNamen(c.c));
      weg(); return r;
    }
    // Pass und zweizeilige Ausweise: Nummer, Staatsangehörigkeit, Geburtsdatum, Geschlecht, Gültigkeit in der zweiten Zeile
    j = K.findIndex(k => RE_NUM.test(k.c)); if (j < 0) j = K.findIndex(k => RE_NUM_W.test(k.c) && mrzDatum(k.c.slice(13, 19), 'geb') && mrzDatum(k.c.slice(21, 27), 'bis'));
    if (j >= 0) {
      const b = K[j].c.match(RE_NUM_W); r.format = K[j].c.length > 40 ? 'TD3' : 'TD2';
      person(b[4], b[5], b[6], b[7], b[8], b[3]);
      const a = K.slice(0, j).reverse().find(k => RE_KOPF.test(k.c)) || K.find((k, q) => q !== j && RE_KOPF.test(k.c));
      if (a) { r.typ = a.c.slice(0, 2); r.land = a.c.slice(2, 5).replace(/</g, ''); Object.assign(r, mrzNamen(a.c.slice(5))); }
      [r.nummer, r.ok.nummer, r.korr] = nummerPruefen(b[1], alsZiffern(b[2]), r.land || r.staat);
      weg(); return r;
    }
    // Französischer Ausweis bis 2021: eigene Aufteilung (Name oben, Vornamen und Geburtsdatum unten)
    j = K.findIndex(k => RE_FRA2.test(k.c));
    if (j >= 0) {
      const b = K[j].c.match(RE_FRA2), a = K.find(k => /^IDFRA/.test(k.c)); r.format = 'FRA'; r.typ = 'ID'; r.land = 'FRA'; r.staat = 'FRA';
      r.nummer = b[1]; r.ok.nummer = pz(b[1]) === b[2]; r.vorname = b[3].replace(/<+/g, ' ').trim();
      r.geb = mrzDatum(b[4], 'geb'); r.ok.geb = pz(b[4]) === b[5]; r.sex = b[6];
      if (a) r.name = a.c.slice(5, 30).replace(/<+/g, ' ').trim();
      weg(); return r;
    }
    // Nur die Namenszeile erwischt
    const a = K.find(k => RE_KOPF.test(k.c) && /<</.test(k.c));
    if (a) { r.format = 'Name'; r.typ = a.c.slice(0, 2); r.land = a.c.slice(2, 5).replace(/</g, ''); Object.assign(r, mrzNamen(a.c.slice(5))); weg(); return r; }
    return null;
  }

  /* ======================= Beschriftungen (mehrsprachig) ======================= */
  const ETIK = {
    gebname: 'geburtsname|name at birth|nom de naissance|nazwisko rodowe|family name at birth|birth name|geboortenaam|rodné příjmení|rodné priezvisko|nume la naștere|nume la nastere|geborene|geb. name',
    eltern: "imiona rodziców|parents' given names|parents given names|imię ojca|imię matki|father's name|mother's name|prenume părinți|prenumele părinților|име на баща",
    name: 'name|nachname|familienname|surname|last name|family name|nom|nume|nazwisko|apellidos|primer apellido|cognome|naam|achternaam|příjmení|priezvisko|фамилия|prezime|презиме|efternavn|etternavn|efternamn|sukunimi|családi név|vezetéknév|apelido|apelidos|uzvārds|pavardė|perekonnimi|priimek|soyadı|επώνυμο|mbiemri|прізвище',
    vorname: 'vornamen|vorname|given names|given name|first name|first names|forenames|other names|prénoms|prénom|prenoms|prenom|prenume|imiona|imię|nombre|nome|voornamen|voornaam|jméno|meno|име|имена|ime|име|fornavn|fornavne|förnamn|etunimet|utónév|utónevek|vārds|vārdi|vardas|eesnimed|eesnimi|adı|όνομα|emri|ім\'я',
    titel: 'doktorgrad|doctoral degree|doctorat',
    kuenstler: 'ordens- oder künstlername|ordens-oder künstlername|ordensname|künstlername|religious name or pseudonym|nom de religion ou pseudonyme|religious name|pseudonym|pseudonyme',
    titelart: 'art des titels|type of permit|type de titre|art des aufenthaltstitels',
    bemerkung: 'anmerkungen|remarks|observations|bemerkungen|nebenbestimmungen',
    geb: 'geb.datum|geb.-datum|geburtstag|geburtsdatum|date of birth|date de naissance|data nașterii|data nasterii|data urodzenia|fecha de nacimiento|data di nascita|geboortedatum|datum narození|dátum narodenia|дата на раждане|datum rođenja|datum rodjenja|датум рођења|fødselsdato|födelsedatum|syntymäaika|születési idő|születési dátum|dzimšanas datums|gimimo data|sünniaeg|datum rojstva|doğum tarihi|ημερομηνία γέννησης|datëlindja|data de nascimento|дата рождения|дата народження|geboren am|geb. am|né(e) le|né le|née le',
    gebort: 'geburtsort|place of birth|lieu de naissance|locul nașterii|locul nasterii|loc naștere|loc nastere|miejsce urodzenia|lugar de nacimiento|luogo di nascita|geboorteplaats|místo narození|miesto narodenia|място на раждане|mjesto rođenja|mjesto rodjenja|место рођења|fødested|födelseort|syntymäpaikka|születési hely|dzimšanas vieta|gimimo vieta|sünnikoht|kraj rojstva|doğum yeri|τόπος γέννησης|vendlindja|local de nascimento|naturalidade|місце народження|geboren in',
    staat: 'staatsangehörigkeit|staatsangehoerigkeit|nationality|nationalité|nationalite|cetățenie|cetatenie|obywatelstwo|nacionalidad|cittadinanza|nationaliteit|státní občanství|štátne občianstvo|státní příslušnost|гражданство|državljanstvo|држављанство|nationalitet|kansalaisuus|állampolgárság|pilsonība|pilietybė|kodakondsus|uyruğu|ιθαγένεια|shtetësia|nacionalidade|громадянство',
    sex: 'geschlecht|sex|sexe|płeć|plec|sexo|sesso|geslacht|pohlaví|pohlavie|пол|spol|pol|køn|kön|kjønn|sukupuoli|nem|dzimums|lytis|sugu|cinsiyet|φύλο|gjinia|стать',
    bis: "karte gültig bis|card expiry|gültig bis|gueltig bis|gültigkeit|ablaufdatum|date of expiry|expiry date|date d'expiration|date of expiration|valid until|valabilitate|validity|validité|validite|termin ważności|data ważności|válido hasta|validez|scadenza|data di scadenza|geldig tot|platnost do|platnosť do|валидност|vrijedi do|datum isteka|важи до|gyldig til|giltig till|voimassa|viimeinen voimassaolopäivä|érvényességi idő|derīgs līdz|galioja iki|kehtiv kuni|velja do|son geçerlilik tarihi|geçerlilik tarihi|ημερομηνία λήξης|data de validade|validade|дійсний до|действителен до",
    ausgestellt: 'ausstellungsdatum|ausgestellt am|date of issue|date de délivrance|date de delivrance|data wydania|data emiterii|data eliberării|data eliberarii|fecha de expedición|fecha de expedicion|data di rilascio|data di emissione|datum van afgifte|datum vydání|dátum vydania|дата на издаване|datum izdavanja|датум издавања|udstedelsesdato|utstedt dato|myönnetty|kiállítás kelte|kiállítás dátuma|izdošanas datums|išdavimo data|välja antud|datum izdaje|veriliş tarihi|ημερομηνία έκδοσης|data de emissão|дата видачі|дата выдачи|datum|date',
    behoerde: 'ausstellende behörde|ausstellungsbehörde|behörde|behoerde|issuing authority|authority|autorité|autorite|emisă de|emisa de|eliberat de|eliberată de|issued by|délivrée par|delivree par|délivré par|organ wydający|organ wydajacy|autoridad|rilasciato da|rilasciata da|autoriteit|instantie|vydal|издаден от|izdao|izdala|издао|udstedt af|utfärdat av|kiállító hatóság|izdevējiestāde|išdavė|väljaandja|izdal|veren makam|αρχή έκδοσης|entidade emissora|autoridade|орган що видав',
    adresse: 'anschrift|wohnanschrift|wohnort|address|adresse|domiciliu|adres zameldowania|adres|domicilio|residenza|indirizzo|woonplaats|trvalý pobyt|trvalé bydliště|постоянен адрес|prebivalište|пребивалиште|adresa|bopæl|bostadsadress|osoite|lakcím|lakóhely|adrese|adresas|elukoht|stalno prebivališče|ikametgah|διεύθυνση|vendbanimi|morada|residence|residencia|domicile',
    groesse: 'größe|grösse|groesse|height|taille|înălțime|inaltime|wzrost|estatura|statura|výška|ръст|visina|højde|längd|pituus|magasság|augums|ūgis|pikkus|ύψος|altura',
    augen: 'augenfarbe|colour of eyes|color of eyes|couleur des yeux|eye colour|eye color|culoarea ochilor|kolor oczu|color de ojos|colore degli occhi|kleur ogen|barva očí|farba očí|цвят на очите|boja očiju|øjenfarve|ögonfärg|silmien väri|szemszín',
    nummer: 'ausweisnummer|dokumentennummer|dokument-nr|dokumentnummer|seriennummer|pass-nr|passnummer|reisepass-nr|document no|document number|card number|card no|identity card number|passport no|passport number|numer dowodu osobistego|numer dokumentu|nr dokumentu|número de documento|numero de documento|num soporte|numéro de document|numero documento|documentnummer|číslo dokladu|číslo dokumentu|номер на документа|broj osobne iskaznice|broj dokumenta|okmányazonosító|dokumento numeris|dokumendi number|številka dokumenta|belge no|seri no|αριθμός δελτίου|passeport no|passeport n°|n° du document|nr dowodu',
    pnr: 'cnp|numer pesel|pesel|personal number|personal no|personal id|rodné číslo|rodne cislo|егн|oib|jmbg|personnummer|cpr-nr|burgerservicenummer|bsn|dni|nif|codice fiscale|isikukood|asmens kodas|personas kods|emšo|személyi azonosító|t.c. kimlik no|tc kimlik no|kimlik no|amka|personal identification number|identification number|henkilötunnus|fødselsnummer|personal code',
    kz: 'amtliches kennzeichen|kennzeichen|registration number|registration no|numer rejestracyjny|numărul de înmatriculare|numar de inmatriculare|nr. de înmatriculare|numéro d\'immatriculation|targa|matrícula|kenteken',
    fin: 'fahrzeug-identifizierungsnummer|fahrzeugidentifizierungsnummer|fahrgestellnummer|fahrgestell-nr|numer vin|numărul de identificare|vehicle identification number|fin|vin',
    marke: 'marke|fabrikat|make|marca|marka|marque|merk',
    handel: 'handelsbezeichnung|commercial description|modell|model|modèle|modello|modelo',
    ez: 'datum der erstzulassung|erstzulassung|date of first registration|data pierwszej rejestracji|data primei înmatriculări|date de première immatriculation',
    farbe: 'farbe|colour|color|culoare|kolor|couleur|colore|kleur'
  };
  const LAB = [];
  for (const [f, liste] of Object.entries(ETIK)) for (const t of liste.split('|')) LAB.push({ f, t: fold(t) });
  LAB.sort((a, b) => b.t.length - a.t.length);
  /** Beschriftungen in einer Zeile: [{ f, a, e }] (Stellen im gefalteten Text = Stellen im Original). */
  function treffer(zeile, z = fold(zeile)) {
    const H = []; let i = 0;
    while (i < z.length) {
      if ((i === 0 || !WORT.test(z[i - 1])) && WORT.test(z[i])) {
        const h = LAB.find(l => z.startsWith(l.t, i) && (i + l.t.length === z.length || !WORT.test(z[i + l.t.length])));
        if (h) { H.push({ f: h.f, a: i, e: i + h.t.length }); i += h.t.length; continue; }
      }
      i++;
    }
    return H;
  }
  const NUR_TRENNER = /^[\s/|·,;:()[\]\-–.°]*$/;
  /**
   * Zeile in Beschriftungen (L) und Text (T) zerlegen. Übersetzungen mit Schrägstrich („Name/Surname/Nom“) sind eine
   * Beschriftung; kurze Wörter mitten im Text („Sex“, „Date“) zählen nur am Zeilenanfang oder in so einer Gruppe.
   */
  function segmente(zeile) {
    const z = fold(zeile), H = treffer(zeile, z), G = [];
    for (const h of H) {
      const g = G[G.length - 1], luecke = g ? z.slice(g.e, h.a) : '';
      if (g && NUR_TRENNER.test(luecke) && (h.f === g.f || luecke.includes('/'))) { g.e = h.e; g.n++; g.len = Math.max(g.len, h.e - h.a); }
      else G.push({ f: h.f, a: h.a, e: h.e, n: 1, len: h.e - h.a });
    }
    const gilt = []; let vor = null;
    for (const g of G) {
      const anfang = NUR_TRENNER.test(z.slice(0, g.a)) || /^\d{1,2}[.)]?\s*$/.test(z.slice(0, g.a)); // auch „1. Name/Surname/Nom“
      const anschluss = vor && NUR_TRENNER.test(z.slice(vor.e, g.a));
      if (anfang || g.n >= 2 || g.len >= 8 || anschluss) { gilt.push(g); vor = g; }
    }
    if (!gilt.length) {
      // Unbekannte Beschriftung in drei Sprachen („Seria/Série/Series“): als Beschriftung wie gedruckt
      const T = zeile.split('/').map(str);
      if (T.length >= 3 && T.every(t => /^\p{L}[\p{L} .'-]{0,30}$/u.test(t)) && T.some(t => t.length > 3)) return [{ t: 'L', f: '?', l: T[0] }];
      return [{ t: 'T', s: zeile }];
    }
    const out = []; let pos = 0;
    // Marken wie „[a]“, „(b)“ oder die Feldnummer vor der Beschriftung („1.“) sind kein Wert
    const text = (a, e) => { const s = sauber(zeile.slice(a, e).replace(/^\((s|e|n|en|es)\)/i, '')); if (s && !/^(\[[a-z0-9]\]|\([a-z0-9]\)|\d{1,2}[.)]?)$/i.test(s)) out.push({ t: 'T', s }); };
    // Eine Übersetzung, die nicht im Verzeichnis steht („… / Passeport N°“), gehört zur Beschriftung und ist kein Wert
    const uebers = (a, e) => { const r = zeile.slice(a, e); return /^\s*\//.test(r) || /\/\s*$/.test(r); };
    for (const g of gilt) { if (!uebers(pos, g.a)) text(pos, g.a); out.push({ t: 'L', f: g.f }); pos = g.e; }
    if (!uebers(pos, zeile.length)) text(pos, zeile.length);
    return out;
  }
  /** Ist das nur die Erklärung eines Feldes (Rückseite des Führerscheins: „1. Name 2. Vornamen …“)? */
  const RE_LEGENDE = /^(nummer des fuhrerscheins|fuhrerscheinnummer|geburtsdatum und -?ort|gultig ab|beschrankungen.*|unterschrift.*|klassen|fahrerlaubnisklassen|licen[cs]e number|date and place of birth|categories.*|restrictions.*|signature.*|numer prawa jazdy|kategorie.*|numar permis|categorii.*)$/;
  function istLegende(v) {
    const z = fold(v); if (RE_LEGENDE.test(z)) return true;
    const H = treffer(v, z), n = H.reduce((a, h) => a + h.e - h.a, 0), b = z.replace(/[^\p{L}]/gu, '').length;
    return b > 0 && n / b >= 0.6 && (H.length >= 2 || H.some(h => h.e - h.a >= 4) || z === 'nom');
  }

  /* ======================= Anschrift, Nummern, Muster ======================= */
  const PLZ_ENG = /^(?:[A-Z]{1,3}[-–] ?)?(\d{5}|\d{2}-\d{3}|\d{4} ?[A-Z]{2})[ ,]+(\p{L}[\p{L}\d .'\-/()]*)$/u;
  const PLZ_WEIT = /^(?:[A-Z]{1,3}[-–] ?)?(\d{5}|\d{2}-\d{3}|\d{4} ?[A-Z]{2}|\d{3} \d{2}|\d{4}-\d{3}|\d{4}|\d{6})[ ,]+(\p{L}[\p{L}\d .'\-/()]*)$/u;
  const RE_STR = /^(\p{L}[\p{L}\d .'\-]{1,45}?)[ ,]+(\d{1,4} ?[a-zA-Z]?(?: ?[-/] ?\d{1,4} ?[a-zA-Z]?)?)$/u;
  const STR_ENDE = /(str\.?|straße|strasse|weg|allee|platz|gasse|ring|damm|ufer|chaussee|pfad|steig|stieg|markt|wall|graben|promenade|hof|berg|feld|kamp|busch|garten|park|tor|aue|höhe|hang|grund|siedlung|zeile|bogen|winkel|anger|heide|brink|redder|twiete|deich|laan|straat|plein|gade|vej|gatan|vägen|utca|ulica)$/i;
  const STR_ANFANG = /^(am|an der|an den|auf der|auf dem|im|in der|in den|zum|zur|unter den|hinter der|vor dem|ul\.|al\.|os\.|pl\.|str\.|strada|bd\.|bulevardul|calea|piața|piata|rue|avenue|boulevard|chemin|impasse|via|viale|piazza|corso|calle|avenida|plaza|carrer|ulica|aleja|osiedle) /i;
  function istStrasse(s, sicher) {
    const m = s.match(RE_STR); if (!m) return false; if (sicher) return true;
    const n = m[1].trim(); return STR_ENDE.test(n) || STR_ANFANG.test(n + ' ');
  }
  /** Anschrift in Straße, Postleitzahl und Ort teilen – Zeilen oder eine Zeile mit Kommas. */
  function adresseTeilen(L) {
    const r = { rest: [] };
    const T = arr(L).flatMap(l => { const e = str(l).match(/^(.+?\d ?[a-zA-Z]?)[ ,]+((?:[A-Z]{1,3}[-–] ?)?\d{5}[ ,]+\p{L}.*)$/u); return e ? [e[1], e[2]] : str(l).split(/\s*[,;]\s*/); }).map(str).filter(Boolean);
    for (const t of T) {
      const p = t.match(PLZ_WEIT);
      if (p && !r.plz) { r.plz = p[1]; r.ort = p[2].trim(); continue; }
      if (!r.strasse && RE_STR.test(t)) { r.strasse = t; continue; }
      r.rest.push(t);
    }
    if (r.plz && !r.strasse && r.rest.length === 1) r.strasse = r.rest.pop();
    if (!r.plz && r.strasse && r.rest.length === 1) r.ort = r.rest.pop();
    if (!r.plz && !r.strasse) { r.adresse = T.join(', '); r.rest = []; }
    return r;
  }
  /** Fahrzeug-Identifizierungsnummer: 17 Zeichen ohne I, O, Q – verlesene O/I/Q werden berichtigt. */
  function vin(s) {
    const c = str(s).toUpperCase().replace(/[\s\-.]/g, '');
    if (c.length !== 17 || !/^[A-Z0-9]{17}$/.test(c)) return '';
    const v = c.replace(/[OQ]/g, '0').replace(/I/g, '1');
    return /[A-Z]/.test(v) && (v.match(/\d/g) || []).length >= 3 && /\d{3}$/.test(v) ? v : '';
  }
  const RE_KZ_D = /^[A-ZÄÖÜ]{1,3}[- ][A-Z]{1,2} ?\d{1,4} ?[EH]?$/;
  function pesel(s) { if (!/^\d{11}$/.test(s)) return false; const g = [1, 3, 7, 9, 1, 3, 7, 9, 1, 3]; let a = 0; for (let i = 0; i < 10; i++) a += +s[i] * g[i]; return (10 - (a % 10)) % 10 === +s[10] && +s.slice(4, 6) >= 1 && +s.slice(4, 6) <= 31; }
  function cnp(s) { if (!/^[1-9]\d{12}$/.test(s)) return false; const g = '279146358279'; let a = 0; for (let i = 0; i < 12; i++) a += +s[i] * +g[i]; const r = a % 11; return (r === 10 ? 1 : r) === +s[12]; }
  function iban(s) {
    const c = str(s).toUpperCase().replace(/\s/g, ''); if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(c)) return '';
    const u = (c.slice(4) + c.slice(0, 4)).replace(/[A-Z]/g, ch => String(ch.charCodeAt(0) - 55)); let r = 0; for (const ch of u) r = (r * 10 + +ch) % 97;
    return r === 1 ? c.replace(/(.{4})/g, '$1 ').trim() : '';
  }
  const SEX = { M: 'männlich', F: 'weiblich', W: 'weiblich', K: 'weiblich', 'Ž': 'weiblich', X: 'divers', D: 'divers' };
  function geschlecht(s) {
    const t = str(s).toUpperCase(), e = t.match(/^([MFWKŽXD])(?:\s*\/\s*[MFWKŽXD])?$/);
    if (e) return SEX[e[1]];
    const z = fold(t);
    if (/^(mannlich|male|masculin|masculino|maschile|man|mezczyzna|barbat|muz|erkek)\b/.test(z)) return 'männlich';
    if (/^(weiblich|female|feminin|femenino|femminile|vrouw|kobieta|femeie|zena|kadin)\b/.test(z)) return 'weiblich';
    return '';
  }

  /* ======================= Art des Dokuments ======================= */
  const ARTEN = [
    ['fs', /fuhrerschein|fuehrerschein|fuhrerausweis|driving licen[cs]e|permis de conduire|prawo jazdy|permis de conducere|rijbewijs|patente di guida|permiso de conduccion|carta de conducao|korkort|korekort|forerkort|ajokortti|vodicsky preukaz|ridicsky prukaz|vezetoi engedely|vozacka dozvola|voznisko dovoljenje|vairuotojo pazymejimas|vaditaja aplieciba|juhiluba|surucu belgesi|свидетелство за управление|αδεια οδηγησης/],
    ['fz', /zulassungsbescheinigung|fahrzeugschein|certificat d'immatriculation|certificat de inmatriculare|dowod rejestracyjny|kentekenbewijs|carta di circolazione|permiso de circulacion|registration certificate|osvedceni o registraci|osvedcenie o evidencii|prometna dozvola|forgalmi engedely/],
    ['at', /aufenthaltstitel|residence permit|titre de sejour|aufenthaltserlaubnis|niederlassungserlaubnis|aufenthaltskarte|permesso di soggiorno|karta pobytu|permis de sedere|verblijfsvergunning|duldung|aufenthaltsgestattung|ankunftsnachweis/],
    ['pa', /personalausweis|identity card|carte d'identite|carte nationale d'identite|carte de identitate|dowod osobisty|carta d'identita|documento nacional de identidad|identiteitskaart|obcansky prukaz|obciansky preukaz|osobna iskaznica|licna karta|лична карта|szemelyazonosito|asmens tapatybes kortele|personas aplieciba|isikutunnistus|osebna izkaznica|kimlik karti|δελτιο ταυτοτητας|leternjoftim|cartao de cidadao|identitetskort/],
    ['rp', /reisepass|passport|passeport|pasaport|paszport|pasaporte|passaporto|paspoort|cestovni pas|putovnica|utlevel/]
  ];
  /** Kopfzeilen ohne Angabe – gehören zur Art des Dokuments, nicht in die Liste. */
  const RE_KOPFZEILE = /^(bundesrepublik deutschland|federal republic of germany|republique federale d'allemagne|europaische (union|gemeinschaft)|european (union|community)|union europeenne|uniunea europeana|unia europejska|unterschrift( der inhaberin| des inhabers)?.*|signature( of bearer| du titulaire)?|holder's signature|semnatura titularului|podpis posiadacza|\(?fahrzeugschein\)?|teil i|part i)$/;
  function artErkennen(Z, mrz) {
    const F = Z.map(fold); let k = '', land = '';
    for (const [key, re] of ARTEN) if (!k && F.some(z => re.test(z))) k = key;
    for (const [c, re] of LAND_WORT) if (!land && F.some(z => re.test(z))) land = c;
    if (mrz && mrz.typ) { const t = mrz.typ[0]; k = t === 'P' ? 'rp' : t === 'V' ? 'vi' : t === 'A' && (mrz.land === 'D' || k === 'at') ? 'at' : k === 'at' ? 'at' : 'pa'; }
    if (mrz && mrz.land) land = mrz.land;
    return { k, land };
  }
  const artName = a => ({ fs: 'Führerschein', fz: 'Fahrzeugschein', at: 'Aufenthaltstitel', pa: a.land === 'D' ? 'Personalausweis' : 'Ausweis', rp: 'Reisepass', vi: 'Visum' }[a.k] || '');
  const KOPF_RE = [...ARTEN, ...LAND_WORT].map(([, re]) => new RegExp(re.source, 'g'));
  /** Kopfzeile: besteht (fast) nur aus dem Namen des Staates und der Art des Dokuments, auch in mehreren Sprachen. */
  const istKopf = z => { const f = fold(z); if (RE_KOPFZEILE.test(f)) return true; const r = KOPF_RE.reduce((t, re) => t.replace(re, ''), f); return r !== f && r.replace(/[^\p{L}]/gu, '').length < 6; };

  /* ======================= Führerschein: Feldnummern ======================= */
  const FS_FELD = { 1: 'name', 2: 'vorname', 3: 'geb', '4a': 'ausgestellt', '4b': 'bis', '4c': 'behoerde', '4d': 'pnr', 5: 'fsnr', 8: 'adresse', 9: 'klassen' };
  const fsVor = s => s.replace(/4 ?[аА]/g, '4a').replace(/4 ?[сС]/g, '4c');
  function fsMarken(s) {
    const out = [], re = /(^|\s)(?:(4[a-dA-D][.,:]?|4 [a-dA-D][.,:])(?=\s|$|[\d\p{L}])|(1[0-4]|[1-9])[.,:](?=\s|$|\p{L}|\d{1,2}[./-]\d{1,2}[./-]\d{2,4})|(1[0-4]|[1-9])(?=\s|$))/gu; let x;
    while ((x = re.exec(s))) {
      const a = x.index + x[1].length, m = (x[2] || x[3] || x[4]).replace(/[\s.,:]/g, '').toLowerCase(), stark = !x[4];
      if (stark || a === 0) out.push({ m, a, e: x.index + x[0].length, stark });
      re.lastIndex = Math.max(x.index + x[0].length, re.lastIndex);
    }
    return out;
  }
  const RE_KLASSE = /^(AM|A1|A2|A|B1|B96|BE|B|C1E|C1|CE|C|D1E|D1|DE|D|L|T)[\s.:]+(.+)$/;
  function fsLesen(frei, art) {
    const L = frei.filter(z => !z.weg), M = L.map(z => fsMarken(fsVor(z.s)));
    const stark = new Set(); M.forEach(ms => ms.forEach(m => { if (m.stark) stark.add(m.m); }));
    const kern = ['1', '2', '3', '4a', '4b', '4c', '5'].filter(m => stark.has(m)).length, rueck = ['9', '10', '11', '12'].filter(m => stark.has(m)).length;
    if (!((kern >= 3 && ['4a', '4b', '4c'].some(m => stark.has(m))) || (art.k === 'fs' && kern + rueck >= 2))) return null;
    const W = {}, U = {}, extra = []; let offen = [], letzt = null;
    const passt = (m, s) => (['3', '4a', '4b'].includes(m) ? datumFinde(s).length > 0 || (m === '4b' && /^[-–—]+$/.test(s)) : ['5', '4d'].includes(m) ? /\d/.test(s) : ['1', '2'].includes(m) ? !/\d/.test(s) : true);
    L.forEach((z, k) => {
      // Nummer ohne Punkt („3 12.08.1964 Berlin“): nur am Zeilenanfang, nur wenn es das Feld nicht schon mit Punkt gibt und der Wert passt
      const s = fsVor(z.s), ms = M[k].filter(m => m.stark || (!stark.has(m.m) && ['1', '2', '3', '5', '9'].includes(m.m) && sauber(s.slice(m.e)) && passt(m.m, sauber(s.slice(m.e)))));
      if (!ms.length) {
        if (offen.length) { let j = offen.findIndex(o => passt(o.m, s)); const direkt = offen.length === 1 && offen[0].k === k - 1 && j === 0; if (j < 0) j = 0; const m = offen.splice(j, 1)[0].m; W[m] = s; if (!direkt) U[m] = true; letzt = { m, k }; z.weg = true; }
        else if (letzt && letzt.k === k - 1 && !istKopf(s) && ((letzt.m === '3' && !/\d/.test(s) && !ohneDatum(W['3'], datumFinde(W['3']))) || (['4c', '8'].includes(letzt.m) && !datumFinde(s).length && !/^[A-Z0-9]{6,}$/.test(s)))) { W[letzt.m] += (letzt.m === '8' ? ', ' : ' ') + s; letzt = { m: letzt.m, k: letzt.m === '8' ? k : -9 }; z.weg = true; }
        return;
      }
      z.weg = true;
      const tabelle = ms.filter(m => ['9', '10', '11', '12'].includes(m.m)).length >= 2; // Kopf der Klassentabelle auf der Rückseite
      ms.forEach((m, j) => {
        const v = sauber(s.slice(m.e, j + 1 < ms.length ? ms[j + 1].a : s.length));
        if (!FS_FELD[m.m] || W[m.m] != null) { if (v && !istLegende(v) && !tabelle) extra.push({ l: `Feld ${m.m}`, v }); return; }
        if (!v) { if (!tabelle && !offen.some(o => o.m === m.m)) offen.push({ m: m.m, k }); return; }
        if (istLegende(v)) return;
        W[m.m] = v; letzt = { m: m.m, k };
      });
    });
    // Rückseite: je Klasse erteilt am / gültig bis
    for (const z of frei) {
      if (z.weg) continue; const x = z.s.match(RE_KLASSE); if (!x) continue;
      const D = datumFinde(x[2]); if (!D.length) continue;
      extra.push({ l: `Klasse ${x[1]} – erteilt am`, v: D[0].t }); if (D[1]) extra.push({ l: `Klasse ${x[1]} – gültig bis`, v: D[1].t }); z.weg = true;
    }
    return { W, U, extra };
  }

  /* ======================= Fahrzeugschein: Feldcodes ======================= */
  const FZ_FELD = { A: 'kz', B: 'ez', I: 'zul', E: 'fin', J: 'fzklasse', R: 'farbe', 'C.1.1': 'name', 'C.1.2': 'vorname', 'C.1.3': 'adresse', 'D.1': 'marke', 'D.2': 'typ', 'D.3': 'handel', 'P.1': 'hubraum', 'P.2': 'leistung', 'P.3': 'kraftstoff', 'F.1': 'masse', 'S.1': 'sitze', '2.1': 'hsn', '2.2': 'tsn' };
  const istKz = v => /^[A-ZÄÖÜ0-9][A-ZÄÖÜ0-9 \-]{2,11}$/i.test(v) && /\d/.test(v) && /[A-Za-zÄÖÜ]/.test(v);
  const FZ_OK = {
    kz: istKz, ez: v => datumFinde(v).length > 0, zul: v => datumFinde(v).length > 0, fin: v => !!vin(v), fzklasse: v => /^[LMNOTRSC]\d?[a-zA-Z]?\d?$/.test(v), farbe: v => /^\p{L}[\p{L} \-/]*$/u.test(v),
    hsn: v => /^\d{4}$/.test(v), tsn: v => /^[A-Z0-9]{3}/i.test(v) && v.length <= 14, hubraum: v => /^\d{2,5}/.test(v), leistung: v => /^\d/.test(v), masse: v => /^\d{2,6}/.test(v), sitze: v => /^\d{1,2}$/.test(v)
  };
  function fzMarken(s) {
    const out = []; let x;
    const re = /(^|[\s([])(C ?\. ?[1-4] ?\. ?[1-3]|[CDFOPSUV] ?\. ?\d|2 ?\. ?[12])[)\]]?[.:]?(?=\s|$)/g;
    while ((x = re.exec(s))) { out.push({ m: x[2].replace(/\s/g, ''), a: x.index + x[1].length, e: x.index + x[0].length, stark: true }); re.lastIndex = x.index + x[0].length; }
    const re2 = /(^|\s)\(([ABEGHIJKLQRT])\)[.:]?(?=\s|$)/g;
    while ((x = re2.exec(s))) out.push({ m: x[2], a: x.index + x[1].length, e: x.index + x[0].length, stark: true });
    const e = s.match(/^([ABEIJR])[.:]?(?: |$)/); if (e && !out.some(o => o.a === 0)) out.push({ m: e[1], a: 0, e: e[0].length, stark: false });
    return out.sort((a, b) => a.a - b.a);
  }
  function fzLesen(frei, art) {
    const L = frei.filter(z => !z.weg), M = L.map(z => fzMarken(z.s));
    const stark = new Set(); M.forEach(ms => ms.forEach(m => { if (m.stark) stark.add(m.m); }));
    if (!(stark.size >= 3 || (art.k === 'fz' && stark.size >= 1))) return null;
    const W = {}, U = {}, extra = []; let offen = [], letzt = null;
    const nimm = (m, v, u) => { const f = FZ_FELD[m]; if (!f || W[f] != null) return false; if (FZ_OK[f] && !FZ_OK[f](v)) return false; W[f] = v; if (u) U[f] = true; return true; };
    L.forEach((z, k) => {
      const s = z.s, alle = M[k];
      // einzelner Buchstabe ohne Klammer: nur, wenn der Wert zur Art passt („B 12.03.2015“, „E WVW…“)
      const ms = alle.filter(m => m.stark || (FZ_FELD[m.m] && (sauber(s.slice(m.e)) === '' || (FZ_OK[FZ_FELD[m.m]] || (() => true))(sauber(s.slice(m.e, (alle.find(o => o.a > m.a) || { a: s.length }).a))))));
      if (!ms.length) {
        if (offen.length) { const j = offen.findIndex(o => { const f = FZ_FELD[o.m]; return !FZ_OK[f] || FZ_OK[f](s); }); if (j >= 0) { const direkt = offen.length === 1 && offen[0].k === k - 1, m = offen.splice(j, 1)[0].m; if (nimm(m, s, !direkt)) { z.weg = true; letzt = { f: FZ_FELD[m], k }; } } }
        else if (letzt && letzt.f === 'adresse' && letzt.k === k - 1 && (PLZ_WEIT.test(s) || RE_STR.test(s))) { W.adresse += ', ' + s; letzt.k = k; z.weg = true; }
        return;
      }
      let genutzt = false;
      ms.forEach((m, j) => {
        const v = sauber(s.slice(m.e, j + 1 < ms.length ? ms[j + 1].a : s.length));
        if (!FZ_FELD[m.m]) { if (m.stark) { genutzt = true; if (v && !istLegende(v)) extra.push({ l: `Feld ${m.m}`, v }); } return; }
        if (!v) { if (W[FZ_FELD[m.m]] == null && !offen.some(o => o.m === m.m)) offen.push({ m: m.m, k }); genutzt = true; return; }
        if (istLegende(v)) { genutzt = true; return; }
        if (nimm(m.m, v)) { genutzt = true; letzt = { f: FZ_FELD[m.m], k }; }
      });
      if (genutzt) z.weg = true;
    });
    return { W, U, extra };
  }

  /* ======================= Beschriftungen zuordnen ======================= */
  const TYP = { geb: 'datum', bis: 'datum', ausgestellt: 'datum', ez: 'datum', sex: 'sex', groesse: 'groesse' };
  const MEHR = { adresse: 3, behoerde: 2, bemerkung: 3 };
  const RE_GROESSE = /(\d{2,3}) ?cm\b|\b([12])[.,](\d{2}) ?m\b/i;
  const typPasst = (f, s) => (TYP[f] === 'datum' ? datumFinde(s).length > 0 : TYP[f] === 'sex' ? !!geschlecht(s) || /(^|\s)[MFWK]$/.test(s) : TYP[f] === 'groesse' ? RE_GROESSE.test(s) || /^\d{3}$/.test(s) : f === 'pnr' || f === 'nummer' || f === 'kz' || f === 'fin' ? /\d/.test(s) : ['name', 'vorname', 'gebname', 'staat', 'augen', 'farbe'].includes(f) ? !/\d{2}/.test(s) : true);
  function etikettenLesen(Z) {
    const F = {}, U = {}, extra = [], rest = [];
    let offen = [], folge = null;
    const setze = (o, v, unsicher) => {
      v = sauber(v); if (!v) return;
      if (o.f === '?') { extra.push({ l: o.l, v }); return; }
      if (o.f === 'adresse') { (F.adresse = F.adresse || []).push(v); } else if (F[o.f] == null) F[o.f] = v; else if (MEHR[o.f]) F[o.f] += ' ' + v; else { extra.push({ l: NAMEN[o.f] || o.f, v }); return; }
      if (unsicher) U[o.f] = true;
    };
    /** Eine Wertezeile unter zwei Beschriftungen: nach Art teilen (Datum, Geschlecht, Größe), der Rest geht an die übrige. */
    const teile = (O, s) => {
      let r = s; const frei2 = [];
      for (const o of O) {
        if (TYP[o.f] === 'datum') { const D = datumFinde(r, o.f); if (D.length) { setze(o, o.f === 'bis' && D.length > 1 ? r.slice(D[0].a, D[D.length - 1].e) : r.slice(D[0].a, D[0].e)); r = (r.slice(0, D[0].a) + ' ' + r.slice(o.f === 'bis' && D.length > 1 ? D[D.length - 1].e : D[0].e)).trim(); continue; } }
        else if (TYP[o.f] === 'sex') {
          const e = r.match(/(?:^|\s)([MFWKŽX])(?:\s*\/\s*[MFWKŽX])?$/), a = e ? null : r.match(/^([MFWKŽX])(?:\s*\/\s*[MFWKŽX])?\s+/);
          if (e) { setze(o, e[1]); r = r.slice(0, e.index).trim(); continue; }
          if (a) { setze(o, a[1]); r = r.slice(a[0].length).trim(); continue; }
        }
        else if (TYP[o.f] === 'groesse') { const e = r.match(RE_GROESSE); if (e) { setze(o, e[0]); r = (r.slice(0, e.index) + ' ' + r.slice(e.index + e[0].length)).trim(); continue; } }
        frei2.push(o);
      }
      r = sauber(r);
      if (frei2.length === 1 && r) { setze(frei2[0], r); return []; }
      if (frei2.length > 1 && r) { setze(frei2[0], r, true); return frei2.slice(1); }
      return frei2; // der Wert der übrigen steht in der nächsten Zeile
    };
    Z.forEach((z, k) => {
      // Kopfzeilen (Staat, Art des Dokuments) sind keine Angabe – außer es wartet gerade eine Beschriftung auf ihren Wert
      // („Art des Titels“ → „NIEDERLASSUNGSERLAUBNIS“)
      const kopf = istKopf(z.s); if (kopf && !offen.length) return;
      for (const sg of (kopf ? [{ t: 'T', s: z.s }] : segmente(z.s))) {
        if (sg.t === 'L') { offen.push({ f: sg.f, l: sg.l, k }); folge = null; continue; }
        const s = sg.s;
        if (offen.length === 1) { const o = offen[0]; setze(o, s, o.k < k - 1); offen = []; folge = MEHR[o.f] ? { o, n: 1, k } : null; continue; }
        if (offen.length > 1) {
          const letzte = offen[offen.length - 1], zeile = offen.filter(o => o.k === letzte.k);
          // zwei Beschriftungen nebeneinander, die Werte darunter (oder dahinter)
          if (zeile.length > 1 && k <= letzte.k + 1) { offen = teile(zeile, s); offen.forEach(o => { o.k = k; }); folge = null; continue; }
          // Ein oder zwei Zeilen Beschriftung, dann ein Wert: Er gehört zur Beschriftung direkt darüber – die davor blieb leer
          // (z. B. „Geburtsname“ ohne Eintrag)
          if (new Set(offen.map(o => o.k)).size <= 2 && letzte.k === k - 1) { setze(letzte, s, !typPasst(letzte.f, s)); offen = []; folge = MEHR[letzte.f] ? { o: letzte, n: 1, k } : null; continue; }
          // Beschriftungen stehen gesammelt vor den Werten: der Reihe nach, aber nur, was zur Art passt
          let j = offen.findIndex(o => typPasst(o.f, s)); if (j < 0) j = 0;
          const o = offen.splice(j, 1)[0]; setze(o, s, true); continue;
        }
        if (folge && k === folge.k + 1 && folge.n < MEHR[folge.o.f] && !istKopf(s) && (folge.o.f === 'adresse' ? !datumFinde(s).length : !/\d/.test(s))) { setze(folge.o, s); folge.n++; folge.k = k; continue; }
        folge = null; rest.push({ s, i: z.i });
      }
    });
    return { F, U, extra, rest };
  }

  /* ======================= Rest nach Form ======================= */
  const RE_MAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/;
  const RE_TEL = /^(?:\+|00)\d[\d /()-]{6,18}\d$|^0\d{2,5}[ /-]?\d[\d -]{3,12}\d$/;
  function klassifiziere(s, nachbarPlz) {
    const out = [], add = (l, v) => { v = str(v); if (v) out.push({ l, v }); };
    // „Beschriftung: Wert“ – die Beschriftung wie gedruckt
    const kv = s.match(/^(\p{L}[\p{L} .\-/]{1,28}?)\s*:\s*(\S.*)$/u);
    if (kv && !/^https?$/i.test(kv[1])) { const inn = klassifiziere(kv[2]); if (inn.length === 1 && ['Telefon', 'E-Mail', 'IBAN'].includes(inn[0].l)) add(inn[0].l, inn[0].v); else if (inn.length === 1 && inn[0].l === 'Datum') add(kv[1], inn[0].v); else add(kv[1], kv[2]); return out; }
    const mail = s.match(RE_MAIL); if (mail && mail[0].length > s.length - 8) { add('E-Mail', mail[0]); return out; }
    const ib = iban(s); if (ib) { add('IBAN', ib); return out; }
    const p = s.match(PLZ_ENG); if (p) { add('Postleitzahl', p[1]); add('Ort', p[2]); return out; }
    const fin = /^[A-Z0-9 \-]{17,21}$/i.test(s) ? vin(s) : ''; if (fin) { add('Fahrzeug-Identifizierungsnummer', fin); return out; }
    if (RE_KZ_D.test(s)) { add('Kennzeichen', s); return out; }
    if (istStrasse(s, nachbarPlz)) { add('Straße und Hausnummer', s); return out; }
    const z = s.replace(/\s/g, '');
    if (pesel(z)) { add('PESEL (Prüfziffer stimmt)', z); return out; }
    if (cnp(z)) { add('CNP (Prüfziffer stimmt)', z); return out; }
    if (RE_TEL.test(s)) { add('Telefon', s); return out; }
    const D = datumFinde(s);
    if (D.length) { D.forEach(d => add('Datum', d.t)); const r = ohneDatum(s, D); if (r.length > 1) klassifiziere(r).forEach(o => out.push(o)); return out; }
    const g = s.match(/^(\d{3}) ?cm$/i); if (g) { add('Größe', `${g[1]} cm`); return out; }
    if (/\d/.test(s) && (!/\s/.test(s) || /^[A-Z0-9][A-Z0-9 ./\-]{2,24}$/.test(s)) && s.length <= 30) { add('Nummer', s); return out; }
    add('Text', s); return out;
  }
  /** Nichts zum Übernehmen: einzelne Zeichen, Länderkürzel (D, PL, RO), Klammermarken, Kopfzeilen. */
  const istKram = s => s.length < 2 || /^[^\p{L}\p{N}]+$/u.test(s) || /^[[(]?[a-z]{1,3}[\])]?\.?$/i.test(s) || istKopf(s);

  /* ======================= Zusammenführen ======================= */
  const NAMEN = {
    name: 'Name', gebname: 'Geburtsname', vorname: 'Vornamen', titel: 'Doktorgrad', kuenstler: 'Ordens- oder Künstlername', geb: 'Geburtsdatum', gebort: 'Geburtsort', staat: 'Staatsangehörigkeit', sex: 'Geschlecht',
    strasse: 'Straße und Hausnummer', plz: 'Postleitzahl', ort: 'Ort', adresse: 'Anschrift', pnr: 'Persönliche Kennnummer', eltern: 'Vornamen der Eltern', groesse: 'Größe', augen: 'Augenfarbe',
    nummer: 'Dokumentennummer', fsnr: 'Führerscheinnummer', ausgestellt: 'Ausgestellt am', bis: 'Gültig bis', behoerde: 'Ausstellende Behörde', land: 'Ausstellerstaat', klassen: 'Klassen', can: 'Zugangsnummer (CAN)', titelart: 'Art des Titels', bemerkung: 'Anmerkungen',
    kz: 'Kennzeichen', fin: 'Fahrzeug-Identifizierungsnummer', marke: 'Marke', handel: 'Handelsbezeichnung', typ: 'Typ / Variante / Version', hsn: 'Herstellerschlüssel (Feld 2.1)', tsn: 'Typschlüssel (Feld 2.2)',
    ez: 'Erstzulassung', zul: 'Datum der Zulassung', farbe: 'Farbe', kraftstoff: 'Kraftstoff', hubraum: 'Hubraum (cm³)', leistung: 'Leistung (kW)', masse: 'Zulässige Gesamtmasse (kg)', sitze: 'Sitzplätze', fzklasse: 'Fahrzeugklasse'
  };
  const REIHE_P = ['name', 'gebname', 'vorname', 'titel', 'kuenstler', 'geb', 'gebort', 'staat', 'sex', 'strasse', 'plz', 'ort', 'adresse', 'pnr', 'eltern', 'groesse', 'augen', 'nummer', 'fsnr', 'titelart', 'ausgestellt', 'bis', 'behoerde', 'land', 'klassen', 'bemerkung', 'can', 'kz', 'fin', 'marke', 'handel', 'typ', 'hsn', 'tsn', 'ez', 'zul', 'farbe', 'kraftstoff', 'hubraum', 'leistung', 'masse', 'sitze', 'fzklasse'];
  const REIHE_FZ = ['kz', 'fin', 'marke', 'handel', 'typ', 'hsn', 'tsn', 'ez', 'zul', 'farbe', 'name', 'vorname', 'strasse', 'plz', 'ort', 'adresse', 'kraftstoff', 'hubraum', 'leistung', 'masse', 'sitze', 'fzklasse'];
  /** Felder, deren Großschreibung sich in normale Schreibweise wandeln lässt. */
  const SCHRIFT = new Set(['name', 'gebname', 'vorname', 'kuenstler', 'gebort', 'staat', 'strasse', 'ort', 'adresse', 'behoerde', 'augen', 'farbe', 'eltern']);
  /** Wie der Name in der Maschinenzeile stünde: ohne Akzente, Ä → AE (oder A), ß → SS. */
  const mrzForm = (s, kurz) => { let t = String(s).toUpperCase(); if (!kurz) t = t.replace(/Ä/g, 'AE').replace(/Ö/g, 'OE').replace(/Ü/g, 'UE'); return t.replace(/ß|ẞ/g, 'SS').replace(/Æ/g, 'AE').replace(/Ø/g, 'OE').replace(/Å/g, 'AA').replace(/Ł/g, 'L').replace(/Đ/g, 'D').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z]/g, ''); };
  const gleichName = (viz, m) => { const z = m.replace(/[^A-Z]/g, ''); return [mrzForm(viz), mrzForm(viz, true)].some(v => v === z || (z.length >= 12 && v.startsWith(z)) || (v.length >= 3 && z.startsWith(v))); };

  /**
   * Text eines Dokuments lesen: { art, felder: [{ k, l, v, h?, z? ('ok' | 'warn'), n? }], weitere: [{ l, v }] }
   *   h = Hinweis unter dem Feld · z = Zustand · n = Großschreibung lässt sich wandeln
   */
  function lese(text) {
    const Z = zeilen(text), frei = Z.map((s, i) => ({ s, i, weg: false }));
    const mrz = mrzLesen(frei), art = artErkennen(Z, mrz);
    const W = {}, H = {}, Zu = {}, weitere = [];
    const setz = (k, v, h, z) => { v = str(v); if (!v || W[k] != null) return; W[k] = v; if (h) H[k] = h; if (z) Zu[k] = z; };
    const unsicher = k => { if (!H[k]) { H[k] = 'Zuordnung unsicher – bitte mit dem Dokument vergleichen'; Zu[k] = 'warn'; } };
    const datum = (v, k) => { const D = datumFinde(v, k); return D.length ? D[0].t : v; };

    // Rumänischer Ausweis: „SERIA XX NR 123456“
    for (const z of frei) { const x = !z.weg && z.s.match(/^SERIA\s+([A-Z]{2})\s+NR\.?\s*(\d{6})\b(.*)$/i); if (x) { setz('nummer', `${x[1].toUpperCase()} ${x[2]}`); z.weg = !str(x[3]); if (!z.weg) z.s = str(x[3]); } }

    const fs = fsLesen(frei, art);
    if (fs) {
      art.k = art.k || 'fs'; if (art.k !== 'fs' && !mrz) art.k = 'fs';
      const w = fs.W, u = k => fs.U[k];
      setz('name', w['1']); if (u('1')) unsicher('name');
      setz('vorname', w['2']); if (u('2')) unsicher('vorname');
      if (w['3']) { const D = datumFinde(w['3'], 'geb'); if (D.length) { setz('geb', D[0].t); setz('gebort', ohneDatum(w['3'], D)); } else { setz('geb', w['3']); unsicher('geb'); } if (u('3')) unsicher('geb'); }
      if (w['4a']) { setz('ausgestellt', datum(w['4a'], 'ausgestellt')); if (u('4a')) unsicher('ausgestellt'); }
      if (w['4b']) { setz('bis', /^[-–—]+$/.test(w['4b']) ? 'unbefristet' : datum(w['4b'], 'bis')); if (u('4b')) unsicher('bis'); }
      setz('behoerde', w['4c']); if (u('4c')) unsicher('behoerde');
      setz('pnr', w['4d']); setz('fsnr', w['5']); if (u('5')) unsicher('fsnr');
      if (w['8']) W._adr = [w['8']];
      if (w['9']) setz('klassen', w['9'].replace(/\s*\/\s*/g, ', '));
      fs.extra.forEach(e => weitere.push(e));
    }
    const fz = !fs && fzLesen(frei, art);
    if (fz) {
      art.k = 'fz';
      for (const [k, v] of Object.entries(fz.W)) {
        if (k === 'adresse') W._adr = [v];
        else if (k === 'ez' || k === 'zul') setz(k, datum(v, k));
        else if (k === 'fin') setz(k, vin(v) || v);
        else if (k === 'kz') setz(k, v.toUpperCase());
        else setz(k, v);
        if (fz.U[k]) unsicher(k);
      }
      fz.extra.forEach(e => weitere.push(e));
    }
    if (art.k === 'fz') {
      // Fahrgestellnummer und Kennzeichen auch ohne Feldcode an ihrer Form erkennen
      for (const z of frei) { if (z.weg) continue; const v = /^[A-Z0-9 \-]{17,21}$/i.test(z.s) ? vin(z.s) : ''; if (v && W.fin == null) { setz('fin', v, 'an der Form erkannt (17 Zeichen)'); z.weg = true; } else if (RE_KZ_D.test(z.s) && W.kz == null) { setz('kz', z.s, 'an der Form erkannt'); z.weg = true; } }
    }

    const et = etikettenLesen(frei.filter(z => !z.weg));
    const F = et.F;
    for (const k of Object.keys(F)) {
      if (k === 'adresse') { if (!W._adr) W._adr = F.adresse; continue; }
      let v = F[k];
      if (k === 'bis') { const D = datumFinde(v, 'bis'); if (D.length > 1) { setz('ausgestellt', datumFinde(v.slice(0, D[1].a), 'ausgestellt')[0].t); v = D[D.length - 1].t; } else if (D.length) v = D[0].t; }
      else if (TYP[k] === 'datum') v = datum(v, k);
      else if (k === 'sex') v = geschlecht(v) || v;
      else if (k === 'groesse') { const g = v.match(RE_GROESSE); v = g ? (g[1] ? `${g[1]} cm` : `${g[2]}${g[3]} cm`) : /^\d{3}$/.test(v) ? `${v} cm` : v; }
      else if (k === 'fin') v = vin(v) || v;
      if (k === 'geb' && F.gebort == null && /\p{L}{3}/u.test(ohneDatum(F.geb, datumFinde(F.geb, 'geb')))) setz('gebort', ohneDatum(F.geb, datumFinde(F.geb, 'geb')).replace(/^in\s+/i, ''));
      if (k === 'gebort') v = v.replace(/^in\s+/i, '');
      const neu = W[k] == null; setz(k, v); if (neu && et.U[k]) unsicher(k);
    }
    et.extra.forEach(e => weitere.push(e));
    let rest = et.rest.filter(r => !istKram(r.s));

    // Ausweis ohne lesbare Beschriftungen: Namen stehen über „Datum + Staatsangehörigkeit“, der Geburtsort darunter
    if ((art.k === 'pa' || art.k === 'rp') && W.name == null && W.geb == null && !(mrz && mrz.name)) {
      const j = rest.findIndex(r => { const D = datumFinde(r.s, 'geb'); return D.length === 1 && /^\p{L}{4,}$/u.test(ohneDatum(r.s, D)); });
      const oben = j > 0 ? rest.slice(0, j).filter(r => /^\p{L}[\p{L} '\-.]*$/u.test(r.s)) : [];
      if (j > 0 && oben.length >= 2 && oben.length <= 4) {
        const D = datumFinde(rest[j].s, 'geb'), weg = new Set([rest[j].i, ...oben.map(o => o.i)]);
        setz('name', oben[0].s); if (oben.length > 2) setz('gebname', oben[1].s); setz('vorname', oben[oben.length - 1].s); setz('geb', D[0].t); setz('staat', ohneDatum(rest[j].s, D));
        const n = rest[j + 1]; if (n && /^\p{L}[\p{L} '\-./()]*$/u.test(n.s)) { setz('gebort', n.s); weg.add(n.i); }
        const b = rest.slice(j + 1).find(r => !weg.has(r.i) && datumFinde(r.s, 'bis').length === 1 && !ohneDatum(r.s, datumFinde(r.s))); if (b) { setz('bis', datumFinde(b.s, 'bis')[0].t); weg.add(b.i); }
        ['name', 'gebname', 'vorname', 'geb', 'staat', 'gebort', 'bis'].forEach(k => { if (W[k] != null) { H[k] = 'ohne Beschriftung, nach der Lage auf dem Ausweis – bitte vergleichen'; Zu[k] = 'warn'; } });
        rest = rest.filter(r => !weg.has(r.i));
      }
    }
    // Deutscher Ausweis: Seriennummer (9 Zeichen) und Zugangsnummer (6 Ziffern) stehen ohne Beschriftung da
    if (art.k === 'pa' || art.k === 'rp' || art.k === 'at') {
      rest = rest.filter(r => {
        // … aber nur, wenn die Maschinenzeile nichts anderes sagt (sonst bleibt die Zeile als „Nummer“ stehen)
        if (W.nummer == null && /^[A-Z0-9]{9}$/.test(r.s) && /\d/.test(r.s) && /[A-Z]/.test(r.s) && (!(mrz && mrz.nummer) || mrz.nummer === r.s)) { setz('nummer', r.s, 'an der Form erkannt (9 Zeichen)'); return false; }
        if (art.k === 'pa' && W.can == null && /^\d{6}$/.test(r.s)) { setz('can', r.s); return false; }
        return true;
      });
    }

    // Anschrift teilen
    if (W._adr) {
      const a = adresseTeilen(W._adr); delete W._adr;
      setz('strasse', a.strasse); setz('plz', a.plz); setz('ort', a.ort); setz('adresse', a.adresse);
      a.rest.forEach(t => weitere.push({ l: 'Anschrift (weitere Zeile)', v: t }));
    }

    // Maschinenzeile: ergänzen und gegenprüfen
    if (mrz) {
      const pruef = ok => (ok === true ? ['Maschinenzeile – Prüfziffer stimmt', 'ok'] : ok === false ? ['Maschinenzeile – Prüfziffer stimmt nicht, bitte vergleichen', 'warn'] : ['aus der Maschinenzeile', '']);
      for (const k of ['name', 'vorname']) {
        const m = mrz[k]; if (!m) continue;
        if (W[k] == null) setz(k, m, 'aus der Maschinenzeile – dort ohne Umlaute und Akzente', '');
        else if (Zu[k] === 'warn' && !gleichName(W[k], m)) { W[k] = m; H[k] = 'aus der Maschinenzeile – dort ohne Umlaute und Akzente'; Zu[k] = ''; }
        else if (gleichName(W[k], m)) { H[k] = 'stimmt mit der Maschinenzeile überein'; Zu[k] = 'ok'; }
        else { H[k] = `Maschinenzeile: ${m} – bitte vergleichen`; Zu[k] = 'warn'; }
      }
      for (const k of ['geb', 'bis']) {
        const m = mrz[k]; if (!m) continue; const [h, z] = pruef(mrz.ok[k]);
        if (W[k] == null) setz(k, m, h, z);
        else if (W[k] === m || (W[k].slice(0, 6) === m.slice(0, 6) && W[k].slice(-2) === m.slice(-2))) { if (mrz.ok[k] !== false) { H[k] = 'stimmt mit der Maschinenzeile überein'; Zu[k] = 'ok'; } }
        else if (mrz.ok[k] === true) { H[k] = `Maschinenzeile (Prüfziffer stimmt): ${m} – gelesen wurde ${W[k]}`; Zu[k] = 'warn'; W[k] = m; }
        else { H[k] = `Maschinenzeile: ${m} – bitte vergleichen`; Zu[k] = 'warn'; }
      }
      if (mrz.nummer) {
        const [h, z] = pruef(mrz.ok.nummer), hh = mrz.korr && mrz.ok.nummer ? 'Maschinenzeile – Prüfziffer stimmt (verlesenes Zeichen berichtigt)' : h;
        const viz = W.nummer ? W.nummer.replace(/\s/g, '') : '';
        if (!viz) setz('nummer', mrz.nummer, hh, z);
        else if (viz === mrz.nummer) { H.nummer = mrz.ok.nummer === false ? h : 'stimmt mit der Maschinenzeile überein'; Zu.nummer = mrz.ok.nummer === false ? 'warn' : 'ok'; }
        else if (mrz.ok.nummer === true) { W.nummer = mrz.nummer; H.nummer = hh; Zu.nummer = 'ok'; }
        else { H.nummer = `Maschinenzeile: ${mrz.nummer} – bitte vergleichen`; Zu.nummer = 'warn'; }
      }
      if (mrz.sex) setz('sex', geschlecht(mrz.sex) || mrz.sex, 'aus der Maschinenzeile');
      if (mrz.staat) { const a = LAND[mrz.staat]; if (W.staat == null) setz('staat', a ? a[1] : mrz.staat, `aus der Maschinenzeile (${mrz.staat})`); }
      if (mrz.land) setz('land', landName(mrz.land), `aus der Maschinenzeile (${mrz.land})`);
    }
    if (W.sex && SEX[W.sex.toUpperCase()]) W.sex = SEX[W.sex.toUpperCase()];

    // Übriges nach seiner Form
    rest.forEach((r, j) => {
      const nachbar = [rest[j - 1], rest[j + 1]].some(n => n && Math.abs(n.i - r.i) === 1 && PLZ_ENG.test(n.s));
      klassifiziere(r.s, nachbar).forEach(o => weitere.push(o));
    });

    const reihe = art.k === 'fz' ? REIHE_FZ.concat(REIHE_P.filter(k => !REIHE_FZ.includes(k))) : REIHE_P;
    const lab = k => (art.k === 'fz' && ['name', 'vorname', 'strasse', 'plz', 'ort', 'adresse'].includes(k) ? 'Halter – ' + (k === 'name' ? 'Name oder Firma' : NAMEN[k])
      : k === 'nummer' ? ({ pa: 'Ausweisnummer', rp: 'Passnummer', at: 'Nummer des Aufenthaltstitels' }[art.k] || NAMEN[k]) : k === 'ausgestellt' && !art.k ? 'Datum' : NAMEN[k]);
    const felder = reihe.filter(k => W[k] != null).map(k => { const f = { k, l: lab(k), v: W[k].slice(0, 300) }; if (H[k]) f.h = H[k]; if (Zu[k]) f.z = Zu[k]; if (SCHRIFT.has(k)) f.n = 1; return f; });
    // Was oben schon als Angabe steht, wird unter „Weitere“ nicht wiederholt
    const schon = new Set(felder.map(f => fold(f.v).replace(/\s/g, '')));
    const rest2 = weitere.filter(w => str(w.v) && !(['Text', 'Nummer', 'Datum'].includes(w.l) && schon.has(fold(w.v).replace(/\s/g, ''))));
    const n = artName(art), land = art.land && LAND[art.land] ? LAND[art.land][0] : '';
    return { art: [n, n ? land : ''].filter(Boolean).join(' · '), mrz: !!mrz, felder, weitere: rest2.map(w => ({ l: w.l, v: str(w.v).slice(0, 300) })).slice(0, 150) };
  }

  /* ======================= Schreibweise ======================= */
  const KLEIN = new Set(['von', 'van', 'de', 'der', 'den', 'des', 'zu', 'zur', 'zum', 'und', 'am', 'an', 'auf', 'im', 'in', 'bei', 'la', 'le', 'du', 'da', 'dos', 'del', 'della', 'di', 'y', 'e', 'vom', 'ten', 'ter']);
  /** „MUSTERMANN“ → „Mustermann“, „VON DER HEIDE“ → „von der Heide“, „HEIDESTRASSE 17“ → „Heidestraße 17“ – nur bei reiner Großschreibung. */
  function normalschrift(v, k) {
    const s = String(v); if (!/\p{Lu}{2}/u.test(s) || s !== s.toUpperCase()) return s;
    let i = 0;
    const t = s.toLowerCase().replace(/[\p{L}]+/gu, w => { const erst = i++ === 0; return (!erst || k === 'name' || k === 'gebname') && KLEIN.has(w) ? w : w[0].toUpperCase() + w.slice(1); });
    return k === 'strasse' || k === 'adresse' ? t.replace(/strasse\b/g, 'straße') : k === 'staat' || k === 'augen' || k === 'farbe' ? t.toLowerCase() : t;
  }

  /* ======================= Aufbau ohne Daten ======================= */
  /** Derselbe Text, aber Buchstaben → X, Ziffern → 9; nur Beschriftungen, Feldnummern und Kopfzeilen bleiben lesbar. */
  function muster(text) {
    return zeilen(text).map(l => {
      if (istKopf(l)) return l;
      const halt = new Array(l.length).fill(false);
      treffer(l).forEach(h => { for (let i = h.a; i < h.e; i++) halt[i] = true; });
      [...fsMarken(fsVor(l)).filter(m => m.stark), ...fzMarken(l).filter(m => m.stark)].forEach(m => { for (let i = m.a; i < m.e; i++) halt[i] = true; });
      return l.split('').map((ch, i) => (halt[i] ? ch : /\d/.test(ch) ? '9' : /\p{Lu}/u.test(ch) ? 'X' : /\p{L}/u.test(ch) ? 'x' : ch)).join('');
    }).join('\n');
  }

  root.WDOK_CORE = { zeilen, fold, datumFinde, mrzLesen, pz, lese, normalschrift, muster, adresseTeilen, vin, treffer, segmente, klassifiziere, NAMEN, MAX_TEXT };
})(typeof window !== 'undefined' ? window : globalThis);

/* ======================= Oberfläche: einfügen · Liste · kopieren ======================= */
(function (root) {
  'use strict';
  const C = root.WDOK_CORE;
  const $ = (s, r = document) => r.querySelector(s);
  const str = v => (v == null ? '' : String(v)).trim();
  const arr = v => (Array.isArray(v) ? v : []);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ICON_KOPIE = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H15"/></svg>';
  const ICON_OK = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const ICON_EIN = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4.5" width="12" height="16" rx="2.5"/><path d="M9.5 4.5V3.6c0-.3.3-.6.6-.6h3.8c.3 0 .6.3.6.6v.9M12 9.5v6M9.5 13l2.5 2.5 2.5-2.5"/></svg>';

  /* Ansicht (nicht gespeichert): Originaltext offen? weitere Angaben offen? */
  const V = { id: null, roh: false, mehr: false };
  const felder = data => arr(data && data.f).filter(f => f && typeof f === 'object');
  function open(d) { V.id = d.id; V.roh = false; V.mehr = false; }
  const key = d => (d && felder(d.data).length ? 'liste' : 'leer');

  function title(data) {
    const F = felder(data), w = k => str((F.find(f => f.k === k) || {}).v);
    const n = [w('name'), w('vorname')].filter(Boolean).join(', ') || w('kz');
    return n ? `Dokument · ${n}` : 'Dokument auslesen';
  }
  const subtitle = data => str(data && data.art) || (felder(data).length ? 'Freier Text' : 'Noch leer');
  const pill = data => { const n = felder(data).length; return n === 1 ? 'Eine Angabe' : n ? `${n} Angaben` : 'leer'; };
  const plain = data => felder(data).filter(f => str(f.v)).map(f => `${f.l}: ${f.v}`).join('\n');

  /** Reiner Text in die Zwischenablage – ohne Formatierung, damit er in jedes Formularfeld passt. */
  async function kopiere(t) {
    try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(t); return true; } } catch (e) { /* weiter mit dem alten Weg */ }
    const ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
    document.body.append(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; } ta.remove(); return ok;
  }

  /* ---------- Auswerten ---------- */
  function auswerten(api) {
    const d = api.d, data = d.data, alt = felder(data);
    data.roh = String(data.roh || '').slice(0, C.MAX_TEXT);
    const r = C.lese(data.roh);
    const F = [...r.felder, ...r.weitere.map(w => ({ l: w.l, v: w.v, w: 1 }))];
    // Was schon kopiert war, bleibt abgehakt (z. B. wenn die Rückseite dazukommt)
    F.forEach(f => { if (alt.some(x => x.c && x.l === f.l && x.v === f.v)) f.c = 1; });
    data.f = F; if (r.art) data.art = r.art; else delete data.art; if (r.mrz) data.mrz = 1; else delete data.mrz; delete data.norm;
    V.mehr = false; V.roh = false;
    api.persist(true); api.render();
    const warn = F.filter(f => f.z === 'warn').length;
    api.toast(!F.length ? 'Darin war nichts zu erkennen – bitte den Text prüfen.' : warn ? `${F.length} Angaben – ${warn} bitte vergleichen` : `${F.length} Angaben erkannt`);
  }
  /** Text aus der Zwischenablage holen (dazu = an den vorhandenen Text anhängen, z. B. die Rückseite). */
  async function einfuegen(api, dazu) {
    const d = api.d; let t = null;
    try { if (navigator.clipboard && navigator.clipboard.readText) t = await navigator.clipboard.readText(); } catch (e) { t = null; }
    if (V.id !== d.id || !$('#wMain .dk')) return; // inzwischen woanders
    if (t == null) {
      api.toast('Der Knopf darf hier nicht einfügen – lange ins Feld tippen und „Einfügen“ wählen.');
      if (felder(d.data).length) { V.roh = true; api.render(); }
      const ta = $('#dkRoh'); if (ta) { ta.focus(); try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (e) { /* egal */ } }
      return;
    }
    if (!str(t)) { api.toast('Die Zwischenablage ist leer – erst den Text des Dokuments kopieren.'); return; }
    const vor = dazu ? String(d.data.roh || '').replace(/\s+$/, '') : '';
    d.data.roh = ((vor ? vor + '\n' : '') + t).slice(0, C.MAX_TEXT);
    auswerten(api);
  }
  /** Großschreibung des Dokuments ↔ normale Schreibweise (Namen, Orte, Straße, Behörde). */
  function schrift(api) {
    const data = api.d.data, an = !data.norm;
    felder(data).forEach(f => {
      if (!f.n) return;
      if (an) { const t = C.normalschrift(f.v, f.k); if (t !== f.v) { f.o = f.v; f.v = t; } }
      else if (f.o != null) { f.v = f.o; delete f.o; }
    });
    if (an) data.norm = 1; else delete data.norm;
    api.persist(false); api.render();
  }

  /* ---------- Darstellung ---------- */
  const rohFeld = (data, zeilen) => `<textarea class="input dk-roh" id="dkRoh" data-dk-roh rows="${zeilen}" placeholder="Hier einfügen …" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">${esc(data.roh || '')}</textarea>`;
  function leerHtml(d, api) {
    return `${api.kopf({ titel: 'Dokument auslesen', lead: 'Text von Ausweis, Führerschein, Fahrzeugschein oder einem Zettel kopieren und hier einfügen. Daraus wird eine Liste einzelner Angaben – jede mit einem Knopf zum Kopieren.' })}
      <div class="w-grid sd-grid dk">
        <div class="w-q" data-q="paste"><button type="button" class="btn btn-accent fo-wide dk-paste" data-dk="paste">${ICON_EIN}<span>Aus der Zwischenablage einfügen</span></button></div>
        <div class="w-q" data-q="roh"><label class="w-lbl" for="dkRoh">Oder hier hinein (lange tippen → „Einfügen“)</label>${rohFeld(d.data, 7)}</div>
        <div class="w-q"><div class="w-info dk-tip"><b>So geht es am schnellsten</b>
          <ol><li>Dokument fotografieren, im Foto unten rechts auf das Textsymbol tippen.</li><li>„Alles kopieren“ – oder Text markieren und „Kopieren“.</li><li>Hier oben auf „Aus der Zwischenablage einfügen“.</li></ol>
          <p><b>Ohne Foto:</b> lange ins Feld tippen → „Text scannen“. Die Kamera liest dann direkt ins Feld.</p>
          <p><b>Ausweis und Pass:</b> die Zeilen mit den vielen &lt;&lt;&lt; mitkopieren. Darin stecken Prüfziffern – so fällt jeder Lesefehler auf. Vorder- und Rückseite dürfen nacheinander in dasselbe Feld.</p>
          <p><b>Gespeichert</b> wird nur hier, verschlüsselt im Tresor – ausgewertet wird auf dem Gerät. „Neues Dokument“ leert die Seite wieder.</p></div></div>
      </div>
      ${api.fein()}
      ${api.fuss({ next: { label: 'Auswerten', attr: 'data-dk="lesen"' } })}`;
  }
  function zeileHtml(f, i) {
    return `<div class="dk-row${f.c ? ' kop' : ''}${f.z === 'warn' ? ' warn' : ''}" data-q="f${i}">
      <label class="dk-lbl" for="dkF${i}">${esc(f.l)}</label>
      <div class="dk-line"><input class="input dk-in" id="dkF${i}" data-dk-i="${i}" value="${esc(f.v)}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done"><button type="button" class="dk-cp" data-dk="kop" data-v="${i}" aria-label="${esc(f.l)} kopieren">${f.c ? ICON_OK : ICON_KOPIE}</button></div>
      ${f.h ? `<p class="dk-hint${f.z ? ' ' + f.z : ''}">${esc(f.h)}</p>` : ''}</div>`;
  }
  function listeHtml(d, api) {
    const data = d.data, F = arr(data.f), I = F.map((f, i) => i).filter(i => F[i] && typeof F[i] === 'object');
    const haupt = I.filter(i => !F[i].w), weitere = I.filter(i => F[i].w), alles = !haupt.length || V.mehr;
    const warn = I.filter(i => F[i].z === 'warn').length, wandelbar = I.some(i => F[i].n && (F[i].o != null || C.normalschrift(F[i].v, F[i].k) !== F[i].v));
    return `${api.kopf({ titel: str(data.art) || (haupt.length ? 'Erkannte Angaben' : 'Angaben aus dem Text'), lead: 'Feld antippen zum Ändern, rechts kopieren. Was kopiert ist, bleibt abgehakt.' })}
      <div class="dk">
        ${warn ? `<div class="w-warn dk-warn">${warn === 1 ? 'Eine Angabe' : warn + ' Angaben'} bitte mit dem Dokument vergleichen – ${warn === 1 ? 'sie ist' : 'sie sind'} rot markiert.</div>` : ''}
        ${!data.mrz && /ausweis|reisepass|aufenthaltstitel/i.test(str(data.art)) ? '<div class="w-info dk-hin">Ohne die Zeilen mit &lt;&lt;&lt; (Rückseite bzw. unterer Rand) gibt es keine Prüfziffern. Über „Weitere Seite einfügen“ lassen sie sich nachholen.</div>' : ''}
        <div class="dk-list">${haupt.map(i => zeileHtml(F[i], i)).join('')}</div>
        ${weitere.length && haupt.length ? `<button type="button" class="dk-mehr" data-dk="mehr" aria-expanded="${alles}"><span>${alles ? 'Weitere Angaben ausblenden' : `${weitere.length === 1 ? 'Eine weitere Angabe' : weitere.length + ' weitere Angaben'} anzeigen`}</span><small>Was im Text sonst noch stand – nach seiner Form sortiert</small></button>` : ''}
        ${weitere.length && alles ? `<div class="dk-list dk-weitere">${weitere.map(i => zeileHtml(F[i], i)).join('')}</div>` : ''}
        <div class="dk-tools">
          <button type="button" class="chip" data-dk="dazu">+ Weitere Seite einfügen</button>
          ${wandelbar ? `<button type="button" class="chip" data-dk="schrift" aria-pressed="${!!data.norm}">Normale Schreibweise</button>` : ''}
          <button type="button" class="chip" data-dk="roh" aria-pressed="${V.roh}">Originaltext</button>
        </div>
        ${V.roh ? `<div class="dk-orig" data-q="roh">${rohFeld(data, 8)}<div class="dk-tools"><button type="button" class="chip" data-dk="lesen">Neu auswerten</button><button type="button" class="chip" data-dk="muster">Aufbau ohne Daten kopieren</button></div>
          <p class="dk-hint">„Neu auswerten“ ersetzt die Liste – eigene Änderungen an den Feldern gehen dabei verloren. „Aufbau ohne Daten“ kopiert denselben Text, aber mit X statt Buchstaben und 9 statt Ziffern: So lässt sich zeigen, wo die Erkennung danebenlag, ohne Daten weiterzugeben.</p></div>` : ''}
      </div>
      ${api.fein()}
      ${api.fuss({ back: { label: 'Alles kopieren', plain: true, attr: 'data-dk="alle"' }, next: { label: 'Neues Dokument', attr: 'data-dk="neu"' } })}`;
  }
  function render(d, api) {
    if (V.id !== d.id) open(d);
    if (!d.data || typeof d.data !== 'object') d.data = {};
    return felder(d.data).length ? listeHtml(d, api) : leerHtml(d, api);
  }

  /* ---------- Ereignisse ---------- */
  function click(e, api) {
    const b = e.target.closest && e.target.closest('[data-dk]'); if (!b || !b.closest('#wMain')) return false;
    if (b.disabled) return true;
    const d = api.d, data = d.data, a = b.dataset.dk;
    switch (a) {
      case 'paste': einfuegen(api, false); return true;
      case 'dazu': einfuegen(api, true); return true;
      case 'lesen': {
        const ta = $('#dkRoh'); if (ta) data.roh = ta.value.slice(0, C.MAX_TEXT);
        if (!str(data.roh)) { api.toast('Noch kein Text – erst einfügen.'); if (ta) ta.focus(); return true; }
        auswerten(api); return true;
      }
      case 'kop': {
        const i = Number(b.dataset.v), f = arr(data.f)[i]; if (!f) return true;
        const feld = document.getElementById('dkF' + i), t = feld ? feld.value : f.v;
        if (!str(t)) { api.toast('Das Feld ist leer.'); return true; }
        kopiere(t).then(ok => {
          if (!ok) { api.toast('Kopieren nicht möglich – Feld antippen, Text markieren und kopieren.'); return; }
          f.c = 1; api.touch(d);
          if (b.isConnected) { b.innerHTML = ICON_OK; const row = b.closest('.dk-row'); if (row) row.classList.add('kop'); }
          api.toast(`${f.l} kopiert`);
        });
        return true;
      }
      case 'alle': { const t = plain(data); kopiere(t).then(ok => api.toast(ok ? 'Alle Angaben kopiert' : 'Kopieren nicht möglich.')); return true; }
      case 'neu': {
        const alt = JSON.stringify({ roh: data.roh, f: data.f, art: data.art, mrz: data.mrz, norm: data.norm });
        for (const k of ['roh', 'f', 'art', 'mrz', 'norm']) delete data[k];
        V.mehr = false; V.roh = false; api.persist(true); api.render();
        api.toast('Geleert – bereit für das nächste Dokument', { action: { label: 'Rückgängig', fn: () => { const x = JSON.parse(alt); for (const k of Object.keys(x)) if (x[k] != null) d.data[k] = x[k]; api.touch(d); api.render(); } } });
        return true;
      }
      case 'mehr': V.mehr = !V.mehr; api.render(); return true;
      case 'roh': V.roh = !V.roh; api.render(); return true;
      case 'schrift': schrift(api); return true;
      case 'muster': { const ta = $('#dkRoh'); kopiere(C.muster(ta ? ta.value : data.roh)).then(ok => api.toast(ok ? 'Aufbau ohne Daten kopiert' : 'Kopieren nicht möglich.')); return true; }
      default: return false;
    }
  }
  function input(e, api) {
    const el = e.target; if (!el.closest || !el.closest('#wMain .dk') || !el.dataset) return false;
    const data = api.d.data;
    if (el.dataset.dkI != null) {
      const f = arr(data.f)[Number(el.dataset.dkI)]; if (!f) return true;
      f.v = el.value.slice(0, 300); delete f.o;
      // geändert → noch nicht (so) kopiert
      if (f.c) { delete f.c; const row = el.closest('.dk-row'), b = row && row.querySelector('.dk-cp'); if (row) row.classList.remove('kop'); if (b) b.innerHTML = ICON_KOPIE; }
      api.persist(false); return true;
    }
    if (el.dataset.dkRoh != null) {
      data.roh = el.value.slice(0, C.MAX_TEXT); api.persist(false);
      // „Einfügen“ aus dem Menü des iPhones: gleich auswerten. Getipptes und „Text scannen“ warten auf den Knopf.
      if (e.inputType === 'insertFromPaste' && !felder(data).length && str(data.roh)) auswerten(api);
      return true;
    }
    return false;
  }
  function keydown(e) {
    const el = e.target;
    if (e.key !== 'Enter' || e.isComposing || !el.closest || !el.closest('#wMain .dk') || !el.classList.contains('dk-in')) return false;
    e.preventDefault(); el.blur(); return true;
  }
  /** ⌘/Strg + Enter: der eine nächste Schritt – wie der Knopf unten rechts. */
  function submit() { const b = $('#wMain .fo-nav .fo-next'); if (b) b.click(); }

  root.WDok = Object.freeze({
    id: 'dok', name: 'Dokument auslesen', short: 'Dokument', kurz: 'DA',
    desc: 'Kopierten Text eines Dokuments in einzelne Angaben zerlegen – jede zum Ändern und Kopieren',
    intro: 'Ausweis, Führerschein, Fahrzeugschein oder Zettel: Text einfügen · einzelne Angaben kopieren',
    labels: { newBtn: 'Dokument auslesen', bericht: 'Angaben' },
    steps: [],
    title, subtitle, pill, plain,
    text: data => [['', 'Dokument', plain(data), '']],
    preview: () => '', kurzText: () => '', fahndung: () => '', offen: () => [], personalien: () => '',
    screen: { open, render, click, input, keydown, submit, key }
  });
})(typeof window !== 'undefined' ? window : globalThis);
