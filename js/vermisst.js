/*
 * Workoholic · Schriftliche Arbeiten · Modul „Vermisste Person“
 * ---------------------------------------------------------------
 * Reine Daten + Textlogik, kein DOM. Wird von js/writer.js gerendert.
 *
 * Geordnet abgefragt, ohne Springen – je Kategorie eine oder mehrere Seiten, unter jeder Seite der Text dieser Seite zum
 * Kopieren:
 *   Person         Wer wird vermisst? (Geburtsdatum mit Rädern) · Von wo abgängig? (Anschrift, Wohnort und/oder Ort mit
 *                  besonderer Bedeutung wie Altenheim, Jugendeinrichtung …)
 *   Gefahr         Anlass zur Sorge (Lebensbereich verlassen, Aufenthalt unbekannt, typische Lagen) · Anhaltspunkte für eine
 *                  Gefahr (Baukasten: Hilflosigkeit, Eigengefährdung, mögliche Straftat, möglicher Unglücksfall, untypisches
 *                  Verhalten – frei kombinierbar; bei Minderjährigen ist die Gefahr grundsätzlich anzunehmen) · Einzelheiten
 *                  (nur, wenn ein Anhaltspunkt sie braucht: Medikamente, Suizid, Gefahrenstellen, Dritte, Sorgerecht)
 *   Sichtung       Wann und wo zuletzt gesehen (Abgängigkeitsort als Chip, wo genau, wie, von wem) · Wie entfernt
 *                  (Fortbewegung, Mittel, wie gut zu Fuß, allein?) · Handy, Ortung, Lichtbild (Teamwire)
 *   Beschreibung   Personenbeschreibung (Zusatzbaustein, fest für die vermisste Person) mit Kleidung witterungsgerecht,
 *                  Hilfsmitteln und Social Media · Wichtig für antreffende Kräfte (mit Fahndungstext)
 *   Hinweisgeber   Wer hat die meisten Angaben gemacht? (Name, Aufenthaltsort mit Adresseingabe, Telefon, Rolle mit
 *                  Vorschlägen passend zu Alter und Abgängigkeitsort)
 *   Suche          Geruchsträger und Absuche, Rückmeldung · Anlaufadressen (mit Adresseingabe) · Mitgeführt/zurückgelassen
 *   Aufnahme       Meldung, Rufname, Kräfte
 * Ausgaben: Übersicht (ohne Telefonnummern), Kurzsachverhalt (indirekte Rede), Fahndungstext (Gefahr zuerst, ohne
 * Diagnosen), offene Punkte, Personalien gesondert. Ausgewertet wird nur, was sichtbar beantwortet ist (prune).
 */
(function (root) {
  'use strict';

  /* ======================= Helfer ======================= */
  const get = (o, path) => path.split('.').reduce((a, k) => (a && typeof a === 'object' ? a[k] : undefined), o);
  const str = v => (v == null ? '' : String(v)).replace(/\s+/g, ' ').trim();
  const has = v => str(v) !== '';
  const arr = v => (Array.isArray(v) ? v : []);
  const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const pad = n => String(n).padStart(2, '0');
  const cap = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const endDot = s => { s = str(s); return !s ? '' : /[.!?:]$/.test(s) ? s : s + '.'; };
  const joinList = (a, w = 'und') => { a = a.filter(Boolean); return a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' ' + w + ' ' + a[a.length - 1]; };
  const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
  const fmtDate = iso => { const m = ISO.exec(str(iso)); return m ? `${m[3]}.${m[2]}.${m[1]}` : str(iso); };
  const fmtDM = iso => { const m = ISO.exec(str(iso)); return m ? `${m[3]}.${m[2]}.` : ''; };
  const isoOf = t => { const x = new Date(t); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
  const hmOf = t => { const x = new Date(t); return `${pad(x.getHours())}:${pad(x.getMinutes())}`; };
  const tsOf = (iso, hm) => { const m = ISO.exec(str(iso)), h = /^(\d{1,2}):(\d{2})/.exec(str(hm)); if (!m) return null; return new Date(+m[1], +m[2] - 1, +m[3], h ? +h[1] : 12, h ? +h[2] : 0).getTime(); };
  /** Freitext für Funk/Übersicht: Zeilenumbrüche → „; “, gekürzt. */
  const clip = (s, n = 160) => { s = String(s == null ? '' : s).replace(/\s*[\r\n]+\s*/g, '; ').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).replace(/[\s,;]+\S*$/, '') + ' …' : s; };
  const jnu = v => ({ ja: 'ja', nein: 'nein', unbekannt: 'nicht bekannt' }[v] || '');
  const nameOf = p => [str(p && p.vorname), str(p && p.nachname)].filter(Boolean).join(' ');
  const labelsOf = (opts, vals) => arr(vals).map(v => (opts.find(o => o[0] === v) || [])[1]).filter(Boolean);
  const jahre = n => `${n} ${n === 1 ? 'Jahr' : 'Jahre'}`;
  /** Vergleich unabhängig von der Reihenfolge der Schlüssel – der Tresor legt Objekte sortiert ab. */
  const stabil = v => (Array.isArray(v) ? '[' + v.map(stabil).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + stabil(v[k])).join(',') + '}' : JSON.stringify(v ?? null));
  /** Anschrift (Adresseingabe) als Zeile: „Musterstraße 12, 33378 Rheda-Wiedenbrück (Ortsteil Wiedenbrück)“; Text bleibt Text. */
  function adr(o) {
    if (typeof o === 'string') return str(o);
    o = obj(o);
    const strasse = [str(o.strasse), str(o.hausnr)].filter(Boolean).join(' '), ort = [str(o.plz), str(o.ort)].filter(Boolean).join(' ');
    const ot = str(o.ortsteil) && str(o.ortsteil) !== '-' && str(o.ortsteil) !== str(o.ort) ? ` (Ortsteil ${str(o.ortsteil)})` : '';
    return [strasse, ort].filter(Boolean).join(', ') + (ort ? ot : '');
  }
  const adrDa = o => has(adr(o));

  /* ======================= Auswahllisten ======================= */
  const JN = [['ja', 'Ja'], ['nein', 'Nein']];
  const JNU = [['ja', 'Ja'], ['nein', 'Nein'], ['unbekannt', 'Unbekannt']];
  const opts = a => a.map(x => [x, x]);
  /** Abgängigkeitsort: Wohnort und/oder Ort mit besonderer Bedeutung – beides zugleich ist möglich. */
  const ORTSART = [['wohnort', 'Wohnort'], ['besonders', 'Ort mit besonderer Bedeutung']];
  const ORTSTYP = [['altenheim', 'Altenheim'], ['pflegeheim', 'Pflegeheim'], ['betreut', 'Betreutes Wohnen'], ['demenzwg', 'Demenz-WG'], ['krankenhaus', 'Krankenhaus'], ['psychiatrie', 'Psychiatrische Klinik'], ['jugend', 'Jugendhilfeeinrichtung / Wohngruppe'], ['kinderheim', 'Kinderheim'], ['behinderung', 'Wohnheim für Menschen mit Behinderung'], ['schule', 'Schule'], ['kita', 'Kita'], ['unterkunft', 'Flüchtlingsunterkunft'], ['obdach', 'Obdachlosenunterkunft'], ['arbeit', 'Arbeitsstelle / Werkstatt'], ['anders', 'Anderer Ort']];
  const PFLEGE = ['altenheim', 'pflegeheim', 'betreut', 'demenzwg', 'behinderung'];
  const FORT = [['zu Fuß', 'zu Fuß'], ['mit dem Fahrrad', 'Fahrrad'], ['mit einem E-Scooter', 'E-Scooter'], ['mit dem Pkw', 'Pkw'], ['mit öffentlichen Verkehrsmitteln', 'Bus / Bahn'], ['mit einem Taxi oder Fahrdienst', 'Taxi / Fahrdienst'], ['unbekannt', 'unbekannt']];
  const GEH = [['gut', 'gut zu Fuß'], ['langsam', 'langsam, nur kurze Strecken'], ['gehhilfe', 'mit Rollator / Gehhilfe'], ['rollstuhl', 'im Rollstuhl'], ['unbekannt', 'unbekannt']];
  const BEGL = [['allein', 'allein'], ['begleitet', 'in Begleitung'], ['unbekannt', 'unbekannt']];
  const SICHTART = [['gesehen', 'persönlich gesehen'], ['telefon', 'Telefonat'], ['nachricht', 'Nachricht / online'], ['kamera', 'Kamera']];
  const ANRUF = [['klingelt', 'klingelt, nimmt nicht ab'], ['aus', 'aus / Mailbox'], ['nicht', 'noch nicht versucht']];
  const ORTUNG_WIE = ['„Wo ist?“-App', 'Google-Standortfreigabe', 'Smartwatch / GPS-Tracker', 'Hausnotruf / Notrufuhr', 'Fahrzeug-App'];
  const HILFE = [['rollator', 'Rollator'], ['rollstuhl', 'Rollstuhl'], ['stock', 'Gehstock'], ['brille', 'Brille'], ['hoergeraet', 'Hörgerät'], ['emobil', 'E-Mobil'], ['hund', 'Hund dabei'], ['tasche', 'Rucksack / Tasche']];
  const SOCIAL = ['Instagram', 'TikTok', 'Snapchat', 'WhatsApp', 'Facebook', 'Telegram', 'Discord'];
  const VERHALTEN = [['orientierungslos', 'orientierungslos'], ['aengstlich', 'ängstlich / flüchtet'], ['aggressiv', 'aggressiv'], ['abwehrend', 'wehrt Hilfe ab'], ['ruhig', 'ruhig / unauffällig']];
  const VORGEHEN = [['betreuen', 'festhalten und betreuen'], ['rtw', 'RTW hinzuziehen'], ['eigensicherung', 'Eigensicherung, nicht allein lassen'], ['melden', 'nicht ansprechen – nur melden'], ['feststellen', 'nur Aufenthalt und Wohlergehen feststellen']];
  const ABGESUCHT = [['raeume', 'alle zugänglichen Räume'], ['umfeld', 'Umfeld'], ['grundstueck', 'Grundstück des Gebäudes'], ['garage', 'Garage'], ['garten', 'Garten'], ['neben', 'Nebengebäude'], ['fz', 'Fahrzeuge'], ['nah', 'Nahbereich']];
  const MIT = [['ausweis', 'Ausweis'], ['geld', 'Geldbörse / Bargeld'], ['karte', 'EC-/Kreditkarte'], ['ticket', 'Fahrkarte / Deutschlandticket'], ['gepaeck', 'Gepäck / Rucksack'], ['medis', 'Medikamente'], ['schluessel', 'Schlüssel']];
  const ZURUECK = [['handy', 'Handy'], ['geld', 'Geldbörse'], ['brille', 'Brille'], ['medis', 'Medikamente'], ['schluessel', 'Schlüssel'], ['nachricht', 'Abschiedsnachricht / Brief']];
  const SORGE = [['beide', 'beide Eltern'], ['mutter', 'Mutter allein'], ['vater', 'Vater allein'], ['vormund', 'Vormund / Jugendamt'], ['unbekannt', 'unbekannt']];
  const MELDEWEG = [['vorort', 'vor Ort'], ['telefon', 'telefonisch'], ['wache', 'auf der Wache']];
  const GRADE = ['PK', 'PKin', 'POK', 'POKin', 'PHK', 'PHKin', 'KA', 'KAin', 'PR', 'PRin', 'EPHK', 'EPHKin'];

  /* ======================= Anlass zur Sorge: Baukasten ======================= */
  /*
   * Vermisst ist, wer den gewohnten oder zugewiesenen Lebensbereich verlassen hat, dessen Aufenthalt unbekannt ist und bei
   * dem eine Gefahr für Leib oder Leben anzunehmen ist – etwa als Opfer einer Straftat, bei einem Unglücksfall, bei
   * Hilflosigkeit oder bei Suizidabsicht. Bei Minderjährigen ist die Gefahr grundsätzlich anzunehmen (Alter), weitere
   * Anhaltspunkte kommen hinzu. Die Anhaltspunkte sind frei kombinierbar; daraus entsteht die Begründung.
   *   s = Aussage über die Person ohne Satzgegenstand („ist …“, „hat …“) · u = Satz ohne die Person · f = Stichwort für den Funk
   * Innerhalb einer Gruppe stehen gleiche Verben nebeneinander – so lassen sie sich zusammenziehen („ist A und B“).
   */
  const GRUPPEN = [['hilflos', 'Hilflosigkeit'], ['suizid', 'Eigengefährdung'], ['straftat', 'Mögliche Straftat'], ['unglueck', 'Möglicher Unglücksfall'], ['untypisch', 'Untypisches Verhalten']];
  const IND = [
    { k: 'demenz', g: 'hilflos', c: 'Demenz / orientierungslos', s: 'ist an Demenz erkrankt bzw. orientierungslos', f: 'orientierungslos' },
    { k: 'koerper', g: 'hilflos', c: 'körperlich eingeschränkt / gebrechlich', s: 'ist körperlich eingeschränkt bzw. gebrechlich', f: 'hilflos' },
    { k: 'geistig', g: 'hilflos', c: 'geistig beeinträchtigt', s: 'ist geistig beeinträchtigt', f: 'hilflos' },
    { k: 'witterung', g: 'hilflos', c: 'nicht witterungsgerecht gekleidet', s: 'ist nicht witterungsgerecht gekleidet', f: 'nicht witterungsgerecht gekleidet' },
    { k: 'medis', g: 'hilflos', c: 'auf lebenswichtige Medikamente angewiesen', s: 'ist auf lebenswichtige Medikamente angewiesen', f: 'medizinischer Notfall möglich' },
    { k: 'fremd', g: 'hilflos', c: 'ortsfremd / Sprachbarriere', s: 'ist ortsfremd oder der deutschen Sprache kaum mächtig', f: 'ortsfremd' },
    { k: 'psych', g: 'hilflos', c: 'akute psychische Krise', s: 'befindet sich in einer akuten psychischen Krise', f: 'psychische Ausnahmesituation' },
    { k: 'rausch', g: 'hilflos', c: 'unter Alkohol- / Drogeneinfluss', s: 'steht unter Alkohol- oder Drogeneinfluss', f: 'unter Alkohol- oder Drogeneinfluss' },
    { k: 'suizidAnk', g: 'suizid', c: 'Suizidabsicht geäußert', s: 'hat Suizidabsichten geäußert', f: 'Suizidgefahr' },
    { k: 'abschied', g: 'suizid', c: 'Abschiedsnachricht / -brief', s: 'hat eine Abschiedsnachricht hinterlassen', f: 'Suizidgefahr' },
    { k: 'versuch', g: 'suizid', c: 'frühere Suizidversuche', s: 'hat früher bereits Suizidversuche unternommen', f: 'Suizidgefahr' },
    { k: 'krise', g: 'suizid', c: 'akute Lebenskrise (Trennung, Todesfall, Schulden)', s: 'befindet sich in einer akuten Lebenskrise', f: '' },
    { k: 'dritte', g: 'straftat', c: 'Hinweise auf Mitnahme durch Dritte', u: 'Es gibt Hinweise auf eine Mitnahme durch Dritte.', f: 'Straftat nicht ausgeschlossen' },
    { k: 'bedroht', g: 'straftat', c: 'vorher bedroht / Streit', u: 'Zuvor kam es zu einer Bedrohung bzw. einem Streit.', f: 'Straftat nicht ausgeschlossen' },
    { k: 'fremdkontakt', g: 'straftat', c: 'Kontakt zu Unbekannten (z. B. Internet)', u: 'Es bestand Kontakt zu unbekannten Personen, etwa über das Internet.', f: 'Straftat nicht ausgeschlossen' },
    { k: 'sorgerecht', g: 'straftat', c: 'Sorgerechtsstreit (Kindesentziehung)', u: 'Es besteht ein Sorgerechtsstreit; eine Kindesentziehung ist nicht auszuschließen.', f: 'Kindesentziehung möglich' },
    { k: 'gewalt', g: 'straftat', c: 'Gewalt im persönlichen Umfeld', u: 'Im persönlichen Umfeld kam es zu Gewalt.', f: 'Straftat nicht ausgeschlossen' },
    { k: 'notfall', g: 'unglueck', c: 'Erkrankung mit Notfallrisiko (Herz, Diabetes, Epilepsie)', s: 'leidet an einer Erkrankung mit Notfallrisiko', f: 'medizinischer Notfall möglich' },
    { k: 'gefahrort', g: 'unglueck', c: 'Gewässer, Bahn oder Schnellstraße in der Nähe', u: 'In der Nähe befinden sich Gewässer, Bahnstrecken oder Schnellstraßen.', f: 'Gefahrenstellen in der Nähe' },
    { k: 'wetter', g: 'unglueck', c: 'Dunkelheit, Kälte, Glätte oder Unwetter', u: 'Es herrschen Dunkelheit, Kälte, Glätte oder Unwetter.', f: '' },
    { k: 'riskant', g: 'unglueck', c: 'riskante Unternehmung (Baden, Wandern)', u: 'Eine riskante Unternehmung, etwa Baden oder Wandern, ist möglich.', f: 'Unfall möglich' },
    { k: 'kontakt', g: 'untypisch', c: 'Kontakt abgebrochen, vorher alles in Ordnung', s: 'hat den Kontakt völlig abgebrochen, obwohl vorher nachweisbar alles in Ordnung war', f: '' },
    { k: 'termine', g: 'untypisch', c: 'Termine, Arbeit oder Schule versäumt', s: 'hat Termine bzw. Arbeit oder Schule versäumt', f: '' },
    { k: 'liegen', g: 'untypisch', c: 'Handy, Geldbörse oder Medikamente zurückgelassen', s: 'hat Handy, Geldbörse oder Medikamente zurückgelassen', f: '' },
    { k: 'versorgt', g: 'untypisch', c: 'Kinder oder Haustiere unversorgt', s: 'hat Kinder bzw. Haustiere unversorgt zurückgelassen', f: '' },
    { k: 'nieweg', g: 'untypisch', c: 'war noch nie ohne Nachricht weg', s: 'war noch nie ohne Nachricht weg', f: '' }
  ];
  const IND_K = new Set(IND.map(x => x.k));
  /** Typische Lagen: ein Tipp kreuzt die passenden Anhaltspunkte an (und lässt die übrigen stehen). */
  const LAGEN = [
    ['Dement aus der Einrichtung', ['demenz']],
    ['Kind kommt nicht nach Hause', ['nieweg']],
    ['Leicht bekleidet in der Kälte', ['witterung', 'wetter']],
    ['Lebenswichtige Medikamente', ['medis']],
    ['Kontakt untypisch abgebrochen', ['kontakt']],
    ['Suizid angekündigt', ['suizidAnk']]
  ];

  /* ======================= Ableitungen ======================= */
  const vm = d => get(d, 'vm') || {};
  const g = d => vm(d).geschlecht;
  const vmName = d => nameOf(vm(d));
  /** Stichtag ist die Meldung (sonst heute) – nicht die Sichtung. */
  const refIso = d => (ISO.test(str(get(d, 'einsatz.datum'))) ? str(get(d, 'einsatz.datum')) : isoOf(Date.now()));
  function age(geb, at) {
    const m = ISO.exec(str(geb)), r = ISO.exec(str(at)); if (!m || !r) return null;
    let a = +r[1] - +m[1];
    if (+r[2] < +m[2] || (+r[2] === +m[2] && +r[3] < +m[3])) a--;
    return a >= 0 && a < 120 ? a : null;
  }
  const vmAgeGeb = d => age(vm(d).geb, refIso(d));
  const vmAge = d => { const a = vmAgeGeb(d); if (a != null) return a; const n = Number(str(get(d, 'vm.alter')).replace(',', '.')); return has(get(d, 'vm.alter')) && Number.isFinite(n) && n >= 0 && n < 120 ? Math.round(n) : null; };
  const ageEst = d => vmAgeGeb(d) == null && vmAge(d) != null;
  const minor = d => { const a = vmAge(d); return a != null && a < 18; };
  const adult = d => { const a = vmAge(d); return a != null && a >= 18; };
  const ind = d => arr(get(d, 'gef.ind')).filter(k => IND_K.has(k));
  const hatInd = (d, ...ks) => ind(d).some(k => ks.includes(k));
  const indGruppe = (d, gk) => IND.filter(x => x.g === gk && ind(d).includes(x.k));
  const fort = d => get(d, 'sicht.fort');
  /** Fürwörter zur vermissten Person. */
  const P = d => (g(d) === 'm' ? { ER: 'Er', er: 'er', sein: 'sein', seinen: 'seinen' } : g(d) === 'w' ? { ER: 'Sie', er: 'sie', sein: 'ihr', seinen: 'ihren' } : { ER: 'Die vermisste Person', er: 'die vermisste Person', sein: 'ihr', seinen: 'ihren' });
  const ER = d => P(d).ER;
  const er = d => P(d).er;
  const meldeTs = d => tsOf(get(d, 'einsatz.datum'), get(d, 'einsatz.zeit'));
  const sichtTs = d => (has(get(d, 'sicht.datum')) && has(get(d, 'sicht.zeit')) ? tsOf(get(d, 'sicht.datum'), get(d, 'sicht.zeit')) : null);
  /* Abgängigkeitsort */
  const abArt = d => arr(get(d, 'ab.art'));
  const abWohn = d => abArt(d).includes('wohnort');
  const abBes = d => abArt(d).includes('besonders');
  const abTyp = d => (abBes(d) ? (get(d, 'ab.typ') === 'anders' ? str(get(d, 'ab.typX')) : labelsOf(ORTSTYP, [get(d, 'ab.typ')])[0] || '') : '');
  const abName = d => (abBes(d) ? str(get(d, 'ab.name')) : '');
  const abAdr = d => adr(get(d, 'ab.adr'));
  /** Kurzname für Chips: „Seniorenzentrum St. Anna“ · „Altenheim“ · „Wohnanschrift“. */
  const abKurz = d => abName(d) || abTyp(d) || (abWohn(d) ? 'Wohnanschrift' : abAdr(d) ? 'Abgängigkeitsanschrift' : '');
  /** In Klammern hinter „Abgängigkeitsort“: Bezeichnung, Art, Anschrift. */
  const abKlammer = d => [abName(d), abName(d) ? abTyp(d) : abTyp(d), abAdr(d)].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(', ');
  /** Wohnanschrift: eigene Angabe, sonst der Abgängigkeitsort, wenn er der Wohnort ist; alte Fälle: Freitext. */
  const wohnAdr = d => adr(get(d, 'vm.wohn')) || (abWohn(d) ? abAdr(d) : '') || str(get(d, 'vm.anschrift'));
  /* Sichtung */
  function sichtOrt(d, kurzForm) {
    const wo = get(d, 'sicht.wo'), genau = str(get(d, 'sicht.ort'));
    if (wo === 'ab') { const k = kurzForm ? abKurz(d) : abKlammer(d); return `am Abgängigkeitsort${k ? ` (${k})` : ''}${genau ? `, ${genau}` : ''}`; }
    return genau;
  }
  /** „heute“ / „gestern“ bezogen auf den Meldetag, sonst Datum. */
  function relDay(iso, d) {
    const r = tsOf(refIso(d), '12:00'), t = tsOf(iso, '12:00'); if (r == null || t == null) return fmtDate(iso);
    const diff = Math.round((r - t) / 864e5);
    return diff === 0 ? 'heute' : diff === 1 ? 'gestern' : 'am ' + fmtDM(iso);
  }
  /** Abgängig seit … (bis zur Meldung, sonst bis jetzt). */
  function seit(d) {
    const s = sichtTs(d); if (s == null) return '';
    const e = meldeTs(d) || Date.now(); const min = Math.round((e - s) / 60000);
    if (min < 0) return '';
    if (min < 60) return `seit ca. ${Math.max(5, Math.round(min / 5) * 5)} Min.`;
    if (min < 48 * 60) return `seit ca. ${Math.round(min / 60)} Std.`;
    return `seit ca. ${Math.round(min / 1440)} Tagen`;
  }
  /** Schnellwahl „vor … Std“ – rechnet von der Meldung zurück, auch über Mitternacht. */
  function relPresets(d) {
    const base = meldeTs(d) || Date.now();
    return [30, 60, 120, 180, 360, 720].map(min => {
      const t = base - min * 60000, x = new Date(t), rounded = new Date(x.getFullYear(), x.getMonth(), x.getDate(), x.getHours(), Math.floor(x.getMinutes() / 5) * 5);
      return [min < 60 ? `vor ${min} Min` : `vor ${min / 60} Std`, { 'sicht.datum': isoOf(rounded), 'sicht.zeit': hmOf(rounded) }, `${relDay(isoOf(rounded), d)} ${hmOf(rounded)}`];
    });
  }
  /* Hinweisgeber/in */
  const hg = d => get(d, 'hg') || {};
  const hgName = d => nameOf(hg(d));
  const hgAdr = d => adr(get(d, 'hg.adr')) || str(get(d, 'hg.anschrift'));
  /** Rolle zur vermissten Person – Vorschläge passend zu Abgängigkeitsort, Alter und Geschlecht der hinweisgebenden Person. */
  function rollen(d) {
    const w = get(d, 'hg.geschlecht') === 'w', m = get(d, 'hg.geschlecht') === 'm', a = vmAge(d), typ = abBes(d) ? get(d, 'ab.typ') : '', R = [];
    const x = (mm, ww, xx) => (w ? ww : m ? mm : xx);
    if (PFLEGE.includes(typ)) R.push(x('Pfleger', 'Pflegerin', 'Pflegekraft'), x('Einrichtungsleiter', 'Einrichtungsleiterin', 'Einrichtungsleitung'));
    if (typ === 'krankenhaus' || typ === 'psychiatrie') R.push(x('Krankenpfleger', 'Krankenpflegerin', 'Pflegekraft'), x('Stationsarzt', 'Stationsärztin', 'Stationsarzt/-ärztin'));
    if (typ === 'jugend' || typ === 'kinderheim') R.push(x('Betreuer der Wohngruppe', 'Betreuerin der Wohngruppe', 'Betreuer/in der Wohngruppe'), x('Erzieher', 'Erzieherin', 'Erzieher/in'));
    if (typ === 'schule' || typ === 'kita') R.push(x('Lehrer', 'Lehrerin', 'Lehrer/in'), x('Erzieher', 'Erzieherin', 'Erzieher/in'));
    if (typ === 'arbeit') R.push(x('Arbeitskollege', 'Arbeitskollegin', 'Arbeitskollege/-in'), x('Vorgesetzter', 'Vorgesetzte', 'Vorgesetzte/r'));
    if (typ === 'unterkunft' || typ === 'obdach') R.push(x('Mitarbeiter der Unterkunft', 'Mitarbeiterin der Unterkunft', 'Mitarbeiter/in der Unterkunft'));
    if (a != null && a < 18) R.push(x('Vater', 'Mutter', 'Elternteil'), x('Erziehungsberechtigter', 'Erziehungsberechtigte', 'Erziehungsberechtigte/r'), x('Großvater', 'Großmutter', 'Großelternteil'), x('Bruder', 'Schwester', 'Geschwister'));
    else if (a != null && a >= 65) R.push(x('Sohn', 'Tochter', 'Kind'), x('Ehemann', 'Ehefrau', 'Ehepartner/in'), x('Enkel', 'Enkelin', 'Enkel/in'), x('gesetzlicher Betreuer', 'gesetzliche Betreuerin', 'gesetzliche Betreuung'), x('Nachbar', 'Nachbarin', 'Nachbar/in'));
    else R.push(x('Ehemann', 'Ehefrau', 'Ehepartner/in'), x('Lebensgefährte', 'Lebensgefährtin', 'Lebensgefährte/-in'), x('Vater', 'Mutter', 'Elternteil'), x('Sohn', 'Tochter', 'Kind'), x('Bruder', 'Schwester', 'Geschwister'), x('Mitbewohner', 'Mitbewohnerin', 'Mitbewohner/in'), x('Freund', 'Freundin', 'Freund/in'));
    if (!PFLEGE.includes(typ) && a != null && a >= 65) R.push(x('Pfleger', 'Pflegerin', 'Pflegekraft'));
    return [...new Set(R)].slice(0, 9).map(r => [r, r]);
  }
  /* Personenbeschreibung (Zusatzbaustein im Vorgang; Stand in data.pbd) */
  const PBK = () => root.WPB && root.WPB.core;
  const pbIds = d => { const D = obj(get(d, 'pbd')), L = arr(get(d, 'beschr.pb')).filter(id => D[id]); return L.length ? L : Object.keys(D); };
  const pbListe = d => pbIds(d).map(id => obj(get(d, 'pbd'))[id]).filter(Boolean);
  function pbText(d) {
    const K = PBK(); if (!K || typeof K.text !== 'function') return '';
    return pbListe(d).map(b => { try { return K.text(b, { art: 'vermisst', wer: '' }) || ''; } catch (e) { return ''; } }).filter(Boolean).join('\n\n');
  }
  function pbKurz(d) {
    const K = PBK(); if (!K || typeof K.kurz !== 'function') return '';
    return pbListe(d).map(b => { try { return K.kurz(b, 99) || ''; } catch (e) { return ''; } }).filter(Boolean).join(' · ').replace(/ · /g, ', ');
  }
  /** Aussagen hintereinander, gleiche Verben zusammengezogen: „ist A und B, hat C“. */
  function praedikate(L) {
    const G = [];
    for (const t of L) { const i = t.indexOf(' '), v = t.slice(0, i), r = t.slice(i + 1), last = G[G.length - 1]; if (last && last.v === v) last.r.push(r); else G.push({ v, r: [r] }); }
    // Das Verb steht nur beim ersten Glied seiner Gruppe: „hat A, B und befindet sich C“
    return joinList(G.flatMap(x => x.r.map((r, i) => (i ? r : `${x.v} ${r}`))));
  }

  /* ======================= Fragenkatalog ======================= */
  const kindInfo = d => {
    const a = vmAge(d); if (a == null) return '';
    return `${ageEst(d) ? 'Geschätztes Alter' : 'Alter am Meldetag'}: ${jahre(a)}${a < 14 ? ' – Kind: Eine Gefahr für Leib oder Leben ist grundsätzlich anzunehmen.' : a < 18 ? ' – minderjährig: Eine Gefahr für Leib oder Leben ist grundsätzlich anzunehmen.' : '.'}`;
  };
  const sichtOpts = d => [...(abKurz(d) ? [['ab', `Abgängigkeitsort: ${abKurz(d)}`]] : []), ['anders', abKurz(d) ? 'woanders' : 'Ort eintragen']];
  const lagenOpts = d => LAGEN.map(([l, ks]) => [l, { 'gef.ind': [...new Set([...ind(d), ...ks])], 'gef.verlassen': 'ja', 'gef.unbekannt': 'ja' }, ks.map(k => IND.find(x => x.k === k).c).join(' · ')]);
  const detailsDa = d => minor(d) || hatInd(d, 'medis', 'notfall', 'demenz', 'suizidAnk', 'abschied', 'versuch', 'krise', 'gefahrort', 'dritte', 'sorgerecht', 'bedroht', 'fremdkontakt');
  const suizidDa = d => hatInd(d, 'suizidAnk', 'abschied', 'versuch', 'krise');
  const OUT = { t: 'out', l: 'So steht es im Bericht', h: 'Live aus dieser Seite – zum Kopieren.' };
  const STEPS = [
    /* ---------- Person ---------- */
    {
      id: 'person', phase: 'Person', title: 'Wer wird vermisst?', lead: 'Zuerst die Personalien. Das Geburtsdatum stellst du an den drei Rädern ein: Tag, Monat, Jahr.', gen: ['1'],
      fields: [
        { k: 'vm', t: 'person', l: 'Vermisste Person', fields: ['geschlecht', 'nachname', 'vorname'] },
        { k: 'vm.geb', t: 'gebrad', l: 'Geburtsdatum', h: d => kindInfo(d) || 'Oben steht „–“ – solange ein Rad dort steht, gilt das Datum als offen.' },
        { k: 'vm.alter', t: 'number', l: 'Alter (geschätzt)', h: 'Wenn das Geburtsdatum nicht sofort vorliegt.', q: [6, 10, 14, 16, 25, 40, 60, 75, 80, 85], step: 1, min: 0, max: 110, unit: 'Jahre', when: d => !has(vm(d).geb) },
        { t: 'info', when: d => !has(vm(d).geb) && vmAge(d) != null, text: kindInfo }
      ]
    },
    {
      id: 'abgaengig', phase: 'Person', title: 'Von wo abgängig?', lead: 'Anschrift wie in den anderen Abschnitten – Straße antippen, Vorschläge erscheinen. Dann: Ist es der Wohnort, ein Ort mit besonderer Bedeutung oder beides?', gen: ['2'],
      fields: [
        { k: 'ab.adr', t: 'adresse', l: 'Anschrift, von der die Person abgängig ist', req: true },
        { k: 'ab.art', t: 'multi', l: 'Was ist das für ein Ort? (auch beides)', o: ORTSART },
        { k: 'ab.typ', t: 'choice', l: 'Welcher Ort?', o: ORTSTYP, when: abBes },
        { k: 'ab.typX', t: 'text', l: 'Welche Art von Ort?', ph: 'z. B. Wohnungslosenhilfe, Tagesstätte', when: d => abBes(d) && get(d, 'ab.typ') === 'anders' },
        { k: 'ab.name', t: 'text', l: 'Bezeichnung (optional)', ph: 'z. B. Seniorenzentrum St. Anna, Wohngruppe Lindenhof', when: abBes },
        { k: 'vm.wohn', t: 'adresse', l: 'Wohnanschrift (falls abweichend, optional)', when: d => abArt(d).length > 0 && !abWohn(d) }
      ]
    },
    /* ---------- Gefahr ---------- */
    {
      id: 'sorge', phase: 'Gefahr', title: 'Anlass zur Sorge', lead: 'Vermisst ist, wer den gewohnten oder zugewiesenen Lebensbereich verlassen hat, dessen Aufenthalt unbekannt ist und bei dem eine Gefahr für Leib oder Leben anzunehmen ist.', gen: ['3'],
      fields: [
        { k: 'gef.verlassen', t: 'yn', l: 'Gewohnten oder zugewiesenen Lebensbereich verlassen?', o: JN, req: true },
        { k: 'gef.unbekannt', t: 'yn', l: 'Aufenthaltsort unbekannt?', o: JN, req: true },
        { t: 'info', when: minor, text: d => `Minderjährig (${jahre(vmAge(d))}): Eine Gefahr für Leib oder Leben ist grundsätzlich anzunehmen – allein wegen des Alters. Weitere Anhaltspunkte auf der nächsten Seite kommen hinzu.` },
        { t: 'info', when: d => adult(d) && get(d, 'gef.unbekannt') === 'nein', text: 'Aufenthaltsort bekannt: Dann ist die Person nicht vermisst. Volljährige dürfen ihren Aufenthaltsort frei wählen – einen festgestellten Aufenthaltsort nur mit ihrer Einwilligung weitergeben.' },
        { t: 'preset', l: 'Typische Lagen – ein Tipp kreuzt die passenden Anhaltspunkte an', o: lagenOpts }
      ]
    },
    {
      id: 'gefahr', phase: 'Gefahr', title: 'Was spricht für eine Gefahr?', lead: 'Alles antippen, was zutrifft – frei kombinierbar. Daraus entsteht die Begründung darunter.', gen: ['3'],
      fields: [
        { t: 'info', when: minor, text: d => `${vmAge(d) < 14 ? 'Kind' : 'Minderjährig'} (${jahre(vmAge(d))}): Die Gefahr ist schon wegen des Alters anzunehmen – weitere Anhaltspunkte ergänzen die Begründung.` },
        ...GRUPPEN.map(([gk, gl]) => ({ k: 'gef.ind', qid: gk, t: 'multi', l: gl, o: IND.filter(x => x.g === gk).map(x => [x.k, x.c]) })),
        { k: 'gef.text', t: 'area', rows: 2, l: 'Weitere Gründe (optional)', ph: 'z. B. wollte nur kurz zum Bäcker und ist seit drei Stunden nicht zurück' }
      ]
    },
    {
      id: 'details', phase: 'Gefahr', title: 'Einzelheiten zur Gefahr', lead: 'Nur das, was zu den angetippten Anhaltspunkten gehört.', gen: ['3'], when: detailsDa,
      fields: [
        { t: 'head', text: 'Erkrankung & Medikamente', when: d => hatInd(d, 'medis', 'notfall', 'demenz') },
        { k: 'ges.krankWelche', t: 'text', l: 'Erkrankung', pre: 'Bekannt:', ph: 'Demenz, Diabetes', sugg: opts(['Demenz', 'Diabetes', 'Epilepsie', 'Depression', 'Herzerkrankung', 'Psychose']), join: ', ', when: d => hatInd(d, 'medis', 'notfall', 'demenz') },
        { k: 'ges.medWelche', t: 'text', l: 'Welche Medikamente?', pre: 'Medikamente:', ph: 'Insulin', sugg: opts(['Insulin', 'Blutverdünner', 'Antiepileptika', 'Psychopharmaka', 'Herzmedikamente']), join: ', ', when: d => hatInd(d, 'medis', 'notfall') },
        { k: 'ges.medLetzt', t: 'text', l: 'Letzte Einnahme', pre: 'Zuletzt eingenommen:', ph: 'heute ca. 8 Uhr', sugg: [['heute früh', 'heute früh'], ['gestern Abend', 'gestern Abend'], ['heute noch nicht', 'heute noch nicht']], when: d => hatInd(d, 'medis', 'notfall') },
        { k: 'ges.medMit', t: 'yn', l: 'Medikamente dabei?', o: JNU, when: d => hatInd(d, 'medis', 'notfall') },
        { t: 'head', text: 'Suizidalität', when: suizidDa },
        { k: 'suizid.wann', t: 'text', l: 'Wann zuletzt geäußert?', ph: 'z. B. heute Morgen per WhatsApp', w: 'half', when: suizidDa },
        { k: 'suizid.art', t: 'text', l: 'Was wurde geäußert?', pre: 'Geäußert:', ph: 'will nicht mehr leben', when: suizidDa },
        { k: 'suizid.ort', t: 'text', l: 'Ort oder Mittel angekündigt?', ph: 'z. B. Brücke über die Ems, Tabletten', when: suizidDa },
        { k: 'gef.waffen', t: 'yn', l: 'Zugang zu Waffen?', o: JNU, when: suizidDa },
        { t: 'head', text: 'Gefahrenstellen', when: d => hatInd(d, 'gefahrort') },
        { k: 'gef.ortWo', t: 'text', l: 'Wo genau?', ph: 'z. B. Ems-Ufer hinter dem Park, Bahnübergang Lindenstraße', when: d => hatInd(d, 'gefahrort') },
        { t: 'head', text: 'Dritte', when: d => hatInd(d, 'dritte', 'sorgerecht', 'bedroht', 'fremdkontakt') },
        { k: 'gef.dritte', t: 'text', l: 'Wer könnte beteiligt sein?', ph: 'z. B. Kindsvater, Chatkontakt „Max“', when: d => hatInd(d, 'dritte', 'sorgerecht', 'bedroht', 'fremdkontakt') },
        { t: 'head', text: 'Sorgerecht', when: minor },
        { k: 'mj.sorge', t: 'choice', l: 'Sorgeberechtigt', o: SORGE, when: minor }
      ]
    },
    /* ---------- Sichtung ---------- */
    {
      id: 'zuletzt', phase: 'Sichtung', title: 'Wann und wo zuletzt gesehen?', lead: 'Ausgangspunkt für Suchradius, Nahbereichsfahndung und Mantrailer.', gen: ['4'],
      fields: [
        { t: 'preset', l: 'Zuletzt gesehen …', o: relPresets },
        { k: 'sicht.datum', t: 'date', l: 'Datum', w: 'half', q: 'heute', req: true },
        { k: 'sicht.zeit', t: 'time', l: 'Uhrzeit (ca.)', w: 'half', req: true },
        { k: 'sicht.wo', t: 'choice', l: 'Wo zuletzt gesehen?', o: sichtOpts, req: true },
        { k: 'sicht.ort', t: 'text', l: d => (get(d, 'sicht.wo') === 'ab' ? 'Wo genau? (optional)' : 'Wo?'), ph: d => (get(d, 'sicht.wo') === 'ab' ? 'z. B. im Garten, im Aufenthaltsraum' : 'z. B. Bushaltestelle Marktplatz'), sugg: d => (get(d, 'sicht.wo') === 'ab' ? opts(['im Zimmer', 'in der Wohnung', 'im Aufenthaltsraum', 'im Garten', 'vor dem Haus', 'am Eingang']) : []), when: d => has(get(d, 'sicht.wo')) },
        { k: 'sicht.art', t: 'choice', l: 'Wie gesehen?', o: SICHTART },
        { k: 'sicht.durch', t: 'text', l: 'Von wem? (falls bekannt)', ph: 'z. B. Pflegekraft Frau Meier' }
      ]
    },
    {
      id: 'weg', phase: 'Sichtung', title: 'Wie entfernt?', lead: 'Richtung, Fortbewegung und womit – zu Fuß auch, wie gut.', gen: ['5'],
      fields: [
        { k: 'sicht.richtung', t: 'text', l: 'Entfernte sich in Richtung', ph: 'z. B. Innenstadt / Bahnhof' },
        { k: 'sicht.fort', t: 'choice', l: 'Fortbewegung', o: FORT },
        { k: 'sicht.geh', t: 'choice', l: 'Wie gut zu Fuß?', o: GEH, when: d => fort(d) === 'zu Fuß' },
        { k: 'sicht.fortDetail', t: 'text', l: d => ({ 'mit dem Fahrrad': 'Fahrrad (Art, Farbe)', 'mit einem E-Scooter': 'E-Scooter (Anbieter, Farbe)', 'mit einem Taxi oder Fahrdienst': 'Taxi / Fahrdienst (Unternehmen)' }[fort(d)] || 'Linie / Haltestelle / Bahnhof'), when: d => ['mit dem Fahrrad', 'mit einem E-Scooter', 'mit öffentlichen Verkehrsmitteln', 'mit einem Taxi oder Fahrdienst'].includes(fort(d)) },
        { k: 'pkw.beschr', t: 'text', l: 'Pkw (Marke, Modell, Farbe)', ph: 'z. B. VW Golf, schwarz', w: 'half', when: d => fort(d) === 'mit dem Pkw' },
        { k: 'pkw.kz', t: 'text', l: 'Kennzeichen', ph: 'z. B. GT-AB 123', w: 'half', when: d => fort(d) === 'mit dem Pkw' },
        { k: 'sicht.begleitung', t: 'choice', l: 'Allein unterwegs?', o: BEGL },
        { k: 'sicht.begleitText', t: 'text', l: 'Mit wem?', when: d => get(d, 'sicht.begleitung') === 'begleitet' }
      ]
    },
    {
      id: 'handy', phase: 'Sichtung', title: 'Handy, Ortung, Lichtbild', lead: 'Für Ortung und Fahndung.', gen: ['6'],
      fields: [
        { k: 'umf.handy', t: 'yn', l: 'Handy dabei?', o: JNU },
        { k: 'umf.handyNr', t: 'text', l: 'Telefonnummer (steht nur in den Personalien)', ph: 'z. B. 0151 …', inputmode: 'tel', when: d => get(d, 'umf.handy') === 'ja' },
        { k: 'umf.anruf', t: 'choice', l: 'Anruf / Nachricht', o: ANRUF, when: d => get(d, 'umf.handy') === 'ja' },
        { k: 'umf.ortung', t: 'yn', l: 'Ortung möglich?', o: JNU },
        { k: 'umf.ortungWie', t: 'text', l: 'Womit und durch wen?', ph: 'z. B. „Wo ist?“-App, Tochter', sugg: opts(ORTUNG_WIE), join: ', ', when: d => get(d, 'umf.ortung') === 'ja' },
        { k: 'umf.fotos', t: 'yn', l: 'Aktuelles Lichtbild vorhanden?', o: JNU },
        { k: 'umf.fotosTw', t: 'yn', l: 'In Teamwire geteilt?', o: JN, when: d => get(d, 'umf.fotos') === 'ja' }
      ]
    },
    /* ---------- Beschreibung ---------- */
    {
      id: 'pb', phase: 'Beschreibung', title: 'Personenbeschreibung', lead: 'Wie im Abschnitt Personenbeschreibung – beschrieben wird hier immer die vermisste Person.', gen: ['7'],
      fields: [
        { t: 'aktion', qid: 'pb', l: 'Personenbeschreibung der vermissten Person', h: 'Öffnet die Personenbeschreibung (oben blau). „Zurück zur Vermisstensache“ bringt dich danach genau hierher.', o: d => [['pb', pbIds(d).length ? 'Personenbeschreibung ansehen und ergänzen' : 'Personenbeschreibung aufnehmen', pbIds(d).length ? (clip(pbKurz(d), 90) || 'erfasst') : 'Geschlecht, Alter, Größe, Haare, Bekleidung, Merkmale', { an: 'beschr.pb', da: pbIds(d).length > 0, vor: true, von: hgName(d) }]] },
        { k: 'aus.witterung', t: 'yn', l: 'Kleidung witterungsgerecht?', o: JNU },
        { k: 'aus.hilfsmittel', t: 'multi', l: 'Hilfsmittel / dabei', o: HILFE },
        { k: 'aus.hilfsText', t: 'text', l: 'Weitere Hilfsmittel (optional)', ph: 'z. B. Hörgerät links, Blindenstock' },
        { k: 'umf.social', t: 'text', l: 'Social-Media-Kanäle (optional)', ph: 'z. B. Instagram @lea.m', sugg: opts(SOCIAL).map(([a]) => [a, a + ' ']), join: ', ' }
      ]
    },
    {
      id: 'antreffen', phase: 'Beschreibung', title: 'Wichtig für antreffende Kräfte', lead: 'Was muss die Streife wissen, die die Person findet? Darunter steht der Fahndungstext zum Durchgeben.', gen: ['8'],
      fields: [
        { k: 'ges.hinweis', t: 'area', rows: 2, l: 'Wichtig für antreffende Kräfte', ph: 'z. B. Unterzuckerung möglich – wirkt dann betrunken', sugg: [['Unterzuckerung', 'Unterzuckerung möglich – wirkt dann betrunken'], ['Krampfanfälle', 'Krampfanfälle möglich'], ['Medikament fällig', 'braucht dringend Medikamente'], ['flüchtet', 'flüchtet bei Ansprache'], ['schwerhörig', 'schwerhörig – laut und deutlich ansprechen']], join: '; ' },
        { k: 'ansp.rufname', t: 'text', l: 'Reagiert auf (Ruf-/Spitzname, Geburtsname)', ph: 'z. B. „Lotti“', w: 'half' },
        { k: 'ansp.sprache', t: 'text', l: 'Sprache', pre: 'Spricht', ph: 'nur Polnisch', sugg: opts(['Deutsch', 'Englisch', 'Polnisch', 'Russisch', 'Ukrainisch', 'Türkisch', 'Arabisch', 'Rumänisch']), join: ', ' },
        { k: 'ansp.verhalten', t: 'multi', l: 'Verhalten', o: VERHALTEN },
        { k: 'ansp.vorgehen', t: 'multi', l: 'Vorgehen bei Antreffen', o: d => (adult(d) ? VORGEHEN : VORGEHEN.filter(x => x[0] !== 'feststellen')) },
        { t: 'out', fn: 'fahndung', l: 'Fahndungstext für die Leitstelle', h: 'Live aus deinen Antworten – kopieren und durchgeben. Fehlende Angaben stehen in [eckigen Klammern].' }
      ]
    },
    /* ---------- Hinweisgeber ---------- */
    {
      id: 'hinweis', phase: 'Hinweisgeber', title: 'Wer hat die meisten Angaben gemacht?', lead: 'Name, wo sich die Person aufhält, Telefon und ihre Rolle. Die Rollen passen sich an Alter und Abgängigkeitsort an.', gen: ['9'],
      fields: [
        { k: 'hg', t: 'person', l: 'Hinweisgeber/in', fields: ['geschlecht', 'nachname', 'vorname', 'tel'] },
        { k: 'hg.rolle', t: 'text', l: 'Rolle / Verhältnis zur vermissten Person', ph: 'z. B. Tochter', sugg: rollen },
        { t: 'preset', l: 'Wo hält sich die Person auf?', o: d => (adrDa(get(d, 'ab.adr')) ? [['Gleiche Anschrift wie der Abgängigkeitsort', { 'hg.adr': JSON.parse(JSON.stringify(get(d, 'ab.adr'))) }, abAdr(d)]] : []) },
        { k: 'hg.adr', t: 'adresse', l: 'Aufenthaltsort / Anschrift' }
      ]
    },
    /* ---------- Suche ---------- */
    {
      id: 'absuche', phase: 'Suche', title: 'Geruchsträger & Absuche', lead: 'Kinder werden oft im eigenen Haus gefunden, Demenzkranke in Garage oder Keller.', gen: ['10'],
      fields: [
        { k: 'umf.vergleich', t: 'yn', l: 'Geruchsträger vorhanden? (für den Mantrailer)', o: JNU },
        { t: 'info', when: d => get(d, 'umf.vergleich') === 'ja', text: 'Geruchsträger unberührt lassen und nur verpackt übergeben; den Startpunkt nicht betreten lassen.' },
        { k: 'mn.abgesucht', t: 'multi', l: 'Abgesucht', o: ABGESUCHT },
        { k: 'mn.absText', t: 'text', l: 'Weiteres abgesucht (optional)', ph: 'z. B. Dachboden, Nachbargarten' },
        { k: 'hg.rueck', t: 'yn', l: 'Rückmeldung bei Rückkehr vereinbart?', o: JN }
      ]
    },
    {
      id: 'anlauf', phase: 'Suche', title: 'Mögliche Anlaufadressen', lead: 'Freunde, Verwandte, frühere Wohnorte, Lieblingsorte – mit Anschrift wie in den anderen Abschnitten.', gen: ['11'],
      fields: [
        { k: 'anlauf', t: 'list', l: 'Anlaufadressen', item: 'Anlaufadresse', add: 'Anlaufadresse hinzufügen', max: 8, empty: 'Noch keine Anlaufadresse erfasst.', sub: [{ k: 'bez', t: 'text', l: 'Bezeichnung des Ortes', ph: 'z. B. Tochter Anna, früherer Wohnort, Grab des Ehemanns' }, { k: 'adr', t: 'adresse', l: 'Anschrift' }] },
        { k: 'umf.bereits', t: 'yn', l: 'Schon einmal vermisst?', o: JNU },
        { k: 'umf.bereitsWo', t: 'text', l: 'Wo damals angetroffen?', ph: 'z. B. bei Freunden in Gütersloh', when: d => get(d, 'umf.bereits') === 'ja' },
        { t: 'info', when: d => get(d, 'umf.bereits') === 'ja', text: 'Frühere Fälle senken die Gefahr nicht – jede Abgängigkeit neu bewerten.' }
      ]
    },
    {
      id: 'dabei', phase: 'Suche', title: 'Mitgeführt & zurückgelassen', lead: 'Was hat die Person dabei – und was liegt auffällig noch da?', gen: ['12'],
      fields: [
        { k: 'mit.gegenst', t: 'multi', l: 'Mitgeführt', o: MIT },
        { k: 'mit.text', t: 'text', l: 'Weiteres mitgeführt (optional)', ph: 'z. B. Hund „Bello“, roter Koffer' },
        { k: 'mit.zurueck', t: 'multi', l: 'Auffällig zurückgelassen', o: ZURUECK },
        { k: 'mit.zText', t: 'text', l: 'Weiteres zurückgelassen (optional)', ph: 'z. B. Ehering, Hausschlüssel' }
      ]
    },
    /* ---------- Aufnahme ---------- */
    {
      id: 'aufnahme', phase: 'Aufnahme', title: 'Meldung & Aufnahme', lead: 'Wann gemeldet, auf welchem Weg – und wer hat aufgenommen?', gen: ['13'],
      fields: [
        { k: 'einsatz.datum', t: 'date', l: 'Meldung am', w: 'half', q: 'heute' },
        { k: 'einsatz.zeit', t: 'time', l: 'um', w: 'half', q: 'jetzt' },
        { k: 'einsatz.meldeweg', t: 'choice', l: 'Meldeweg', o: MELDEWEG },
        { k: 'einsatz.rufname', t: 'text', l: 'Rufname / Einsatzmittel', ph: 'z. B. Stf 21/03', w: 'half', recent: true },
        { k: 'einsatz.kraefte', t: 'crew', l: 'Aufnehmende Beamtinnen und Beamte', grade: GRADE, max: 6 }
      ]
    }
  ];
  // Unter jeder Seite: ihr Text zum Kopieren
  for (const st of STEPS) st.fields.push({ ...OUT, fn: 'seite_' + st.id });

  /* ======================= Nur sichtbare Antworten auswerten ======================= */
  function del(o, path) { const ks = path.split('.'); let c = o; for (let i = 0; i < ks.length - 1; i++) { if (!c || typeof c !== 'object') return; c = c[ks[i]]; } if (c && typeof c === 'object') delete c[ks[ks.length - 1]]; }
  /** Kopie der Daten ohne Antworten auf ausgeblendete Fragen (zwei Durchgänge für verkettete Bedingungen). */
  function prune(src) {
    const d = JSON.parse(JSON.stringify(src || {}));
    for (let pass = 0; pass < 2; pass++) {
      const keep = new Set(), drop = new Set();
      for (const st of STEPS) {
        const on = !st.when || st.when(d);
        for (const f of st.fields) {
          if (!f.k || f.t === 'out') continue;
          if (f.t === 'person' || f.t === 'list') { if (on) keep.add(f.k); continue; }
          (on && (!f.when || f.when(d)) ? keep : drop).add(f.k);
        }
      }
      for (const k of drop) if (!keep.has(k)) del(d, k);
    }
    return d;
  }

  /* ======================= Gefahr (eine Quelle für alle Ausgaben) ======================= */
  /** Begründung als Fließtext: Voraussetzungen, Gefahr, je Gruppe die Anhaltspunkte, weitere Gründe. */
  function begruendung(raw, o = {}) {
    const d = prune(raw), p = P(d), a = vmAge(d), S = [];
    const wer = vmName(d) || 'Die vermisste Person', k = abKlammer(d);
    const verl = get(d, 'gef.verlassen'), unb = get(d, 'gef.unbekannt');
    if (o.ohneVoraus) { /* steht im Kurzsachverhalt schon im Satz davor */ } else if (verl === 'ja') S.push(`${wer} hat ${p.seinen} gewohnten bzw. zugewiesenen Lebensbereich verlassen${k ? ` (${k})` : ''}${unb === 'ja' ? `; ${p.sein} Aufenthaltsort ist unbekannt` : ''}.`);
    else if (unb === 'ja') S.push(`Der Aufenthaltsort ${vmName(d) ? 'von ' + vmName(d) : 'der vermissten Person'} ist unbekannt.`);
    const gr = GRUPPEN.map(([gk, gl]) => [gl, indGruppe(d, gk)]).filter(x => x[1].length);
    if (minor(d) || gr.length) S.push('Eine Gefahr für Leib oder Leben ist anzunehmen.');
    else if (has(get(d, 'gef.text'))) S.push('Eine Gefahr für Leib oder Leben ist anzunehmen.');
    else if (verl || unb || adult(d)) S.push('Eine Gefahr für Leib oder Leben ist [noch zu begründen].');
    if (minor(d)) S.push(`${p.ER} ist ${ageEst(d) ? 'etwa ' : ''}${jahre(a)} alt${a < 14 ? ' – bei Kindern' : ' und damit minderjährig – bei Minderjährigen'} ist eine Gefahr grundsätzlich anzunehmen.`);
    for (const [gl, L] of gr) {
      const T = [], pers = L.filter(x => x.s);
      if (pers.length) T.push(`${p.ER} ${praedikate(pers.map(x => x.s))}.`);
      for (const x of L.filter(y => y.u)) T.push(x.u);
      S.push(`${gl}: ${T.join(' ')}`);
    }
    if (has(get(d, 'gef.text'))) S.push(endDot(cap(str(get(d, 'gef.text')))));
    return S.join(' ');
  }
  /** Für den Funk: nur einsatzrelevante Stichworte, keine Diagnosen. */
  function eilt(d) {
    const o = [], a = vmAge(d), I = ind(d);
    if (I.some(k => ['suizidAnk', 'abschied', 'versuch'].includes(k))) o.push('Suizidgefahr');
    for (const x of IND) if (I.includes(x.k) && x.f && x.g !== 'suizid') o.push(x.k === 'medis' && get(d, 'ges.medMit') === 'nein' ? 'medizinischer Notfall möglich, Medikamente nicht dabei' : x.f);
    if (a != null && a < 14) o.unshift(`Kind, ${jahre(a)}`); else if (a != null && a < 18) o.unshift('minderjährig');
    if (get(d, 'aus.witterung') === 'nein' && !o.includes('nicht witterungsgerecht gekleidet')) o.push('nicht witterungsgerecht gekleidet');
    return [...new Set(o)];
  }
  const gefahrDa = d => minor(d) || ind(d).length > 0 || has(get(d, 'gef.text'));

  /* ======================= Übersicht (Format des VUF-Assistenten) ======================= */
  function groups(raw) {
    const d = prune(raw), out = [];
    const group = (n, title, sid, fn) => { const lines = []; let block = ''; fn((label, val) => { if (has(val)) lines.push([label, str(val)]); }, b => { block = b; }); out.push({ n, title, sid, lines, block }); };
    group('1', 'Vermisste Person', 'person', add => {
      const p = vm(d), a = vmAge(d);
      add('Name', nameOf(p) || '[Name]');
      add('Geschlecht', { m: 'männlich', w: 'weiblich', d: 'divers' }[p.geschlecht] || '');
      add('Geburtsdatum', p.geb ? fmtDate(p.geb) + (a != null ? ` (${jahre(a)})` : '') : a != null ? `unbekannt (Alter ca. ${jahre(a)})` : '');
      add('Wohnanschrift', wohnAdr(d));
    });
    group('2', 'Abgängig von', 'abgaengig', add => {
      add('Anschrift', abAdr(d) || '[Anschrift]');
      const art = [abWohn(d) ? 'Wohnort' : '', abBes(d) ? `Ort mit besonderer Bedeutung${abTyp(d) || abName(d) ? ': ' + [abTyp(d), abName(d)].filter(Boolean).join(' – ') : ''}` : ''].filter(Boolean);
      add('Art des Ortes', art.join('; '));
    });
    group('3', 'Anlass zur Sorge', 'sorge', add => {
      const v = get(d, 'gef.verlassen'), u = get(d, 'gef.unbekannt'), a = vmAge(d);
      if (v) add('Lebensbereich verlassen', v === 'ja' ? 'ja' : 'nein');
      if (u) add('Aufenthaltsort', u === 'ja' ? 'unbekannt' : 'bekannt');
      add('Gefahr für Leib oder Leben', gefahrDa(d) ? 'ja' : '[Begründung]');
      if (minor(d)) add('Minderjährig', `${a < 14 ? 'Kind' : 'Jugendliche/r'}, ${jahre(a)} – Gefahr grundsätzlich anzunehmen`);
      for (const [gk, gl] of GRUPPEN) add(gl, indGruppe(d, gk).map(x => x.c).join(', '));
      add('Weitere Gründe', clip(get(d, 'gef.text'), 300));
      add('Erkrankung', get(d, 'ges.krankWelche'));
      const md = [str(get(d, 'ges.medWelche')), has(get(d, 'ges.medLetzt')) ? 'zuletzt eingenommen: ' + str(get(d, 'ges.medLetzt')) : '', get(d, 'ges.medMit') ? 'dabei: ' + jnu(get(d, 'ges.medMit')) : ''].filter(Boolean);
      add('Medikamente', md.join('; '));
      const sz = [has(get(d, 'suizid.wann')) ? 'zuletzt: ' + str(get(d, 'suizid.wann')) : '', has(get(d, 'suizid.art')) ? 'Äußerung: ' + clip(get(d, 'suizid.art'), 120) : '', has(get(d, 'suizid.ort')) ? 'angekündigt: ' + str(get(d, 'suizid.ort')) : ''].filter(Boolean);
      add('Suizidale Äußerungen', sz.join('; '));
      if (get(d, 'gef.waffen')) add('Zugang zu Waffen', jnu(get(d, 'gef.waffen')));
      add('Gefahrenstellen', get(d, 'gef.ortWo'));
      add('Möglicherweise beteiligt', get(d, 'gef.dritte'));
      add('Sorgeberechtigt', labelsOf(SORGE, [get(d, 'mj.sorge')])[0] || '');
    });
    group('4', 'Letzte Sichtung', 'zuletzt', add => {
      const zg = [get(d, 'sicht.datum') ? fmtDate(get(d, 'sicht.datum')) : '', has(get(d, 'sicht.zeit')) ? 'ca. ' + get(d, 'sicht.zeit') + ' Uhr' : ''].filter(Boolean).join(', ');
      add('Zuletzt gesehen', zg || '[Zeitpunkt der letzten Sichtung]');
      add('Ort', sichtOrt(d, true) || '[Ort der letzten Sichtung]');
      add('Wie', labelsOf(SICHTART, [get(d, 'sicht.art')])[0] || '');
      add('Gesehen von', get(d, 'sicht.durch'));
      add('Abgängig', seit(d));
    });
    group('5', 'Entfernt', 'weg', add => {
      const ri = str(get(d, 'sicht.richtung')), f = fort(d), fd = str(get(d, 'sicht.fortDetail'));
      add('Richtung', ri);
      const pkw = f === 'mit dem Pkw' ? [str(get(d, 'pkw.beschr')), str(get(d, 'pkw.kz')).toUpperCase()].filter(Boolean).join(', ') : '';
      add('Fortbewegung', f ? (labelsOf(FORT, [f])[0] || f) + (fd ? ` (${fd})` : '') + (pkw ? ` (${pkw})` : '') : '');
      add('Zu Fuß', labelsOf(GEH, [get(d, 'sicht.geh')])[0] || '');
      const b = get(d, 'sicht.begleitung');
      add('Begleitung', b === 'begleitet' ? 'ja' + (has(get(d, 'sicht.begleitText')) ? ' – ' + str(get(d, 'sicht.begleitText')) : '') : b === 'allein' ? 'allein' : b === 'unbekannt' ? 'nicht bekannt' : '');
    });
    group('6', 'Handy / Ortung / Lichtbild', 'handy', add => {
      const h = get(d, 'umf.handy');
      if (h === 'ja') add('Handy', 'ja' + (has(get(d, 'umf.handyNr')) ? ' (Nummer siehe Personalien)' : '') + (get(d, 'umf.anruf') ? ' – ' + labelsOf(ANRUF, [get(d, 'umf.anruf')])[0] : '')); else if (h) add('Handy', jnu(h));
      const o = get(d, 'umf.ortung');
      if (o === 'ja') add('Ortung möglich', 'ja' + (has(get(d, 'umf.ortungWie')) ? ' – ' + str(get(d, 'umf.ortungWie')) : '')); else if (o) add('Ortung möglich', jnu(o));
      const f = get(d, 'umf.fotos');
      if (f === 'ja') add('Lichtbild', 'vorhanden – ' + (get(d, 'umf.fotosTw') === 'ja' ? 'in Teamwire geteilt' : get(d, 'umf.fotosTw') === 'nein' ? 'noch nicht in Teamwire' : 'Teamwire: [offen]')); else if (f) add('Lichtbild', jnu(f));
    });
    group('7', 'Personenbeschreibung', 'pb', (add, setBlock) => {
      const t = pbText(d);
      if (t) setBlock(t);
      else {
        // ältere Fälle: Beschreibung stand direkt in der Vermisstensache
        const alt = [['Statur', get(d, 'aus.statur')], ['Größe', has(get(d, 'aus.groesse')) ? `ca. ${str(get(d, 'aus.groesse'))} cm` : ''], ['Haare', [get(d, 'aus.haarlaenge'), get(d, 'aus.haarfarbe')].filter(has).join(', ')], ['Bekleidung', clip(get(d, 'aus.bekleidung'), 300)], ['Details', clip(get(d, 'aus.auffaellig'), 300)]];
        for (const [l, v] of alt) add(l, v);
      }
      if (get(d, 'aus.witterung')) add('Kleidung witterungsgerecht', jnu(get(d, 'aus.witterung')));
      add('Hilfsmittel / dabei', [labelsOf(HILFE, get(d, 'aus.hilfsmittel')).join(', '), str(get(d, 'aus.hilfsText'))].filter(Boolean).join(', '));
      add('Social Media', clip(get(d, 'umf.social'), 200));
    });
    group('8', 'Bei Antreffen', 'antreffen', add => {
      add('Wichtig', clip(get(d, 'ges.hinweis'), 240));
      add('Reagiert auf', get(d, 'ansp.rufname'));
      add('Spricht', get(d, 'ansp.sprache'));
      add('Verhalten', labelsOf(VERHALTEN, get(d, 'ansp.verhalten')).join(', '));
      add('Vorgehen', labelsOf(VORGEHEN, get(d, 'ansp.vorgehen')).join(', '));
    });
    group('9', 'Hinweisgeber/in', 'hinweis', add => {
      const n = hgName(d), r = str(get(d, 'hg.rolle'));
      add('Name', n ? n + (r ? ` (${r})` : '') : r ? `[Name] (${r})` : '');
      add('Aufenthaltsort', hgAdr(d));
    });
    group('10', 'Absuche', 'absuche', add => {
      if (get(d, 'umf.vergleich')) add('Geruchsträger (Mantrailer)', jnu(get(d, 'umf.vergleich')));
      add('Abgesucht', [labelsOf(ABGESUCHT, get(d, 'mn.abgesucht')).join(', '), str(get(d, 'mn.absText'))].filter(Boolean).join(', '));
      if (get(d, 'hg.rueck')) add('Rückmeldung bei Rückkehr vereinbart', jnu(get(d, 'hg.rueck')));
    });
    group('11', 'Anlaufadressen', 'anlauf', add => {
      arr(get(d, 'anlauf')).forEach((x, i) => { const b = str(x && x.bez), a = adr(x && x.adr); if (b || a) add(b || `Anlaufadresse ${i + 1}`, a || '[Anschrift]'); });
      const b = get(d, 'umf.bereits');
      if (b === 'ja') add('Schon einmal vermisst', 'ja' + (has(get(d, 'umf.bereitsWo')) ? '; damals angetroffen: ' + str(get(d, 'umf.bereitsWo')) : ''));
      else if (b) add('Schon einmal vermisst', jnu(b));
    });
    group('12', 'Mitgeführt / zurückgelassen', 'dabei', add => {
      add('Mitgeführt', [labelsOf(MIT, get(d, 'mit.gegenst')).join(', '), str(get(d, 'mit.text'))].filter(Boolean).join(', '));
      add('Zurückgelassen', [labelsOf(ZURUECK, get(d, 'mit.zurueck')).join(', '), str(get(d, 'mit.zText'))].filter(Boolean).join(', '));
    });
    group('13', 'Meldung / Aufnahme', 'aufnahme', add => {
      const md = get(d, 'einsatz.datum'), mz = get(d, 'einsatz.zeit'), weg = labelsOf(MELDEWEG, [get(d, 'einsatz.meldeweg')])[0];
      add('Meldung', [md ? fmtDate(md) : '', has(mz) ? mz + ' Uhr' : '', weg || ''].filter(Boolean).join(', '));
      const kr = arr(get(d, 'einsatz.kraefte')).filter(c => c && has(c.name)).map(c => [c.grad, c.name].filter(Boolean).join(' '));
      add('Aufgenommen durch', [str(get(d, 'einsatz.rufname')), kr.join(', ')].filter(Boolean).join(' · '));
    });
    return out;
  }
  const zeilen = x => [...x.lines.map(([l, v]) => `– ${l}: ${v}`), ...(x.block ? [x.block] : [])].join('\n');
  /** Abschnitte für die Ergebnisansicht: [Nr, Titel, Text, Schritt]. */
  function text(d) {
    return groups(d).map(x => [x.n, x.title, x.lines.length || x.block ? zeilen(x) : '– nichts erfasst –', x.sid]);
  }
  /** Zum Kopieren – im Format des VUF-Assistenten, ohne Telefonnummern. */
  function plain(raw) {
    const body = groups(raw).filter(x => x.lines.length || x.block).map(x => x.title.toUpperCase() + '\n' + [...x.lines.map(([l, v]) => '   -  ' + l + ': ' + v), ...(x.block ? [x.block.split('\n').map(z => '   ' + z).join('\n')] : [])].join('\n')).join('\n\n');
    return 'Vermisste Person' + (vmName(raw) ? ' – ' + vmName(raw) : '') + '\n\n' + body + stand(raw);
  }
  /** Prüfbarkeit: Stand und Aufnehmende am Ende jeder längeren Ausgabe. */
  function stand(d) {
    const kr = arr(get(d, 'einsatz.kraefte')).filter(c => c && has(c.name)).map(c => [c.grad, c.name].filter(Boolean).join(' '));
    const bits = [has(get(d, 'einsatz.datum')) ? fmtDate(get(d, 'einsatz.datum')) + (has(get(d, 'einsatz.zeit')) ? ' ' + get(d, 'einsatz.zeit') + ' Uhr' : '') : '', str(get(d, 'einsatz.rufname')), kr.join(', ')].filter(Boolean);
    return bits.length ? `\n\nStand: ${bits.join(' · ')}` : '';
  }
  function preview(stepId, d) {
    const st = STEPS.find(s => s.id === stepId); if (!st) return '';
    const ids = arr(st.gen);
    return text(d).filter(s => ids.includes(s[0])).map(s => `${s[0]} ${s[1]}\n${s[2]}`).join('\n\n');
  }
  /** Text unter einer Seite: die Begründung auf den Gefahrseiten, sonst der Abschnitt der Übersicht. */
  function seite(id, raw) {
    if (id === 'sorge' || id === 'gefahr') return begruendung(raw);
    if (id === 'details') { const g3 = groups(raw).find(x => x.n === '3'), skip = new Set(['Lebensbereich verlassen', 'Aufenthaltsort', 'Gefahr für Leib oder Leben', 'Minderjährig', 'Weitere Gründe', ...GRUPPEN.map(x => x[1])]); const L = g3.lines.filter(([l]) => !skip.has(l)); return [begruendung(raw), L.map(([l, v]) => `– ${l}: ${v}`).join('\n')].filter(Boolean).join('\n\n'); }
    const st = STEPS.find(s => s.id === id), x = st && groups(raw).find(y => arr(st.gen).includes(y.n));
    return x && (x.lines.length || x.block) ? zeilen(x) : '';
  }

  /* ======================= Kurzsachverhalt (indirekte Rede) ======================= */
  function kurz(raw) {
    const d = prune(raw), h = hg(d), p = vm(d), a = vmAge(d);
    const md = get(d, 'einsatz.datum'), mz = get(d, 'einsatz.zeit');
    const rolle = str(h.rolle), weg = { vorort: 'vor Ort', telefon: 'telefonisch', wache: 'auf der Wache' }[get(d, 'einsatz.meldeweg')] || '';
    const wer = (hgName(d) || '[Name]') + (rolle ? ` (${rolle})` : '');
    const appo = [p.geb ? `geb. ${fmtDate(p.geb)}${a != null ? ` (${jahre(a)})` : ''}` : a != null ? `ca. ${jahre(a)} alt` : '', wohnAdr(d) ? `wohnhaft ${wohnAdr(d)}` : ''].filter(Boolean);
    const s = [];
    s.push(`Am ${md ? fmtDate(md) : '[Datum]'}${has(mz) ? ` um ${mz} Uhr` : ''} meldete ${wer}${weg ? ' ' + weg : ''} ${nameOf(p) || '[vermisste Person]'}${appo.length ? ', ' + appo.join(', ') + ',' : ''} als vermisst.`);
    const nach = h.geschlecht === 'w' ? 'Nach ihren Angaben' : h.geschlecht === 'm' ? 'Nach seinen Angaben' : 'Nach Angaben der hinweisgebenden Person';
    const abSatz = abBes(d) && (abName(d) || abTyp(d)) ? `aus der Einrichtung ${abName(d) ? '„' + abName(d) + '“ ' : ''}(${[abTyp(d), abAdr(d)].filter(Boolean).join(', ')})` : abAdr(d) ? `von der ${abWohn(d) ? 'Wohnanschrift' : 'Anschrift'} ${abAdr(d)}` : '';
    const verl = get(d, 'gef.verlassen') === 'ja', unb = get(d, 'gef.unbekannt') === 'ja';
    if (abSatz) s.push(`${ER(d)} sei ${abSatz} abgängig${unb ? `, ${P(d).sein} Aufenthaltsort sei unbekannt` : ''}.`);
    const sd = get(d, 'sicht.datum'), sz = get(d, 'sicht.zeit'), wann = `am ${sd ? fmtDate(sd) : '[Datum]'}${has(sz) ? ` gegen ${sz} Uhr` : ''}`;
    const ort = sichtOrt(d, true), durch = str(get(d, 'sicht.durch')), art = get(d, 'sicht.art');
    const f = fort(d), ri = str(get(d, 'sicht.richtung')), fd = str(get(d, 'sicht.fortDetail'));
    const weg2 = [f && f !== 'unbekannt' ? f + (fd ? ` (${fd})` : '') : '', ri && !/^unbekannt$/i.test(ri) ? `in Richtung ${ri}` : ''].filter(Boolean).join(' ');
    let s2;
    if (art === 'telefon' || art === 'nachricht') s2 = `${nach} habe der letzte ${art === 'telefon' ? 'telefonische ' : ''}Kontakt ${wann}${art === 'nachricht' ? ' per Nachricht' : ''} bestanden${durch ? ` (mit: ${durch})` : ''}${ort ? `; ${er(d)} habe sich zu diesem Zeitpunkt ${ort} befunden` : ''}`;
    else s2 = `${nach} sei ${er(d)} zuletzt ${wann} ${ort || '[Ort]'} gesehen worden${durch ? ` (von: ${durch})` : ''}${weg2 ? ` und habe sich ${weg2} entfernt` : ''}`;
    s.push(s2 + '.');
    if (get(d, 'sicht.begleitung') === 'begleitet') s.push(`${ER(d)} sei in Begleitung${has(get(d, 'sicht.begleitText')) ? ` (${str(get(d, 'sicht.begleitText'))})` : ''} unterwegs gewesen.`);
    const b = begruendung(raw, { ohneVoraus: !!abSatz && (verl || unb) }); if (b) s.push(b);
    const ab = [...labelsOf(ABGESUCHT, get(d, 'mn.abgesucht')), str(get(d, 'mn.absText'))].filter(Boolean);
    if (ab.length) s.push(`Abgesucht wurden: ${ab.join(', ')}.`);
    if (get(d, 'hg.rueck') === 'ja') s.push('Eine Rückmeldung bei Rückkehr wurde vereinbart.');
    return s.join(' ');
  }

  /* ======================= Fahndung (Gefahr zuerst, funkfähig, ohne Diagnosen) ======================= */
  function fahndung(raw) {
    const d = prune(raw), p = vm(d), a = vmAge(d), L = [], ei = eilt(d);
    L.push('VERMISSTENFAHNDUNG' + (ei.length ? ' – EILT: ' + ei.slice(0, 4).join(', ') : '') + '.');
    if (fort(d) === 'mit dem Pkw') { const det = [has(get(d, 'pkw.kz')) ? str(get(d, 'pkw.kz')).toUpperCase() : '', str(get(d, 'pkw.beschr'))].filter(Boolean).join(', '); L.push(`Unterwegs mit: Pkw${det ? ' ' + det : ' [Beschreibung, Kennzeichen]'}.`); }
    const sig = [{ m: 'männlich', w: 'weiblich', d: 'divers' }[p.geschlecht] || '', a != null ? `${ageEst(d) ? 'ca. ' : ''}${a} J.` : '[Alter]'].filter(Boolean);
    L.push(endDot(`${nameOf(p) || '[Name]'}, ${sig.join(', ')}`));
    const pk = pbKurz(d);
    if (pk) L.push(endDot(`Beschreibung: ${clip(pk, 220).replace(/[.;,\s]+$/, '')}`)); else L.push('Beschreibung: [Personenbeschreibung].');
    const bes = [get(d, 'aus.witterung') === 'nein' && !ei.includes('nicht witterungsgerecht gekleidet') ? 'nicht witterungsgerecht gekleidet' : '', labelsOf(HILFE, get(d, 'aus.hilfsmittel')).join(', '), clip(get(d, 'aus.hilfsText'), 60)].filter(Boolean);
    if (bes.length) L.push(`Besonderheiten: ${bes.join('; ')}.`);
    const sd = get(d, 'sicht.datum'), sz = get(d, 'sicht.zeit'), f = fort(d), ri = str(get(d, 'sicht.richtung'));
    const zl = [sd ? relDay(sd, d) + (has(sz) ? ' ' + sz : '') : '[Zeit]', sichtOrt(d, true) || '[Ort]', ri && !/^unbekannt$/i.test(ri) ? 'Richtung ' + ri : '', f && f !== 'unbekannt' ? f.replace(/^mit dem /, 'mit ').replace('mit öffentlichen Verkehrsmitteln', 'mit Bus/Bahn') : '', get(d, 'sicht.geh') === 'langsam' || get(d, 'sicht.geh') === 'gehhilfe' ? labelsOf(GEH, [get(d, 'sicht.geh')])[0] : ''].filter(Boolean);
    L.push(endDot(`Zuletzt: ${zl.join(', ')}${seit(d) ? '; ' + seit(d) : ''}`));
    const ziele = [...arr(get(d, 'anlauf')).map(x => str(x && x.bez) || adr(x && x.adr)).filter(Boolean).slice(0, 3), has(get(d, 'suizid.ort')) ? str(get(d, 'suizid.ort')) + ' (angekündigt)' : '', has(get(d, 'umf.bereitsWo')) ? str(get(d, 'umf.bereitsWo')) + ' (früherer Antreffort)' : ''].filter(Boolean).map(x => clip(x, 60));
    const zg = [ziele.length ? 'Mögliche Ziele: ' + ziele.join('; ') : '', has(get(d, 'gef.ortWo')) ? 'Gefahrenstellen: ' + clip(get(d, 'gef.ortWo'), 60) : ''].filter(Boolean);
    if (zg.length) L.push(zg.join('. ') + '.');
    const an = [];
    if (has(get(d, 'ansp.rufname'))) an.push(`reagiert auf ${clip(get(d, 'ansp.rufname'), 40)}`);
    if (has(get(d, 'ansp.sprache'))) an.push(`spricht ${clip(get(d, 'ansp.sprache'), 40)}`);
    const vh = labelsOf(VERHALTEN, get(d, 'ansp.verhalten')).filter(x => !/unauffällig/.test(x) && !(x === 'orientierungslos' && ei.includes('orientierungslos'))); if (vh.length) an.push(vh.join(', '));
    if (has(get(d, 'ges.hinweis'))) an.push(clip(get(d, 'ges.hinweis'), 90));
    if (get(d, 'gef.waffen') === 'ja') an.push('Zugang zu Waffen – Eigensicherung');
    const vg = labelsOf(VORGEHEN, get(d, 'ansp.vorgehen')); if (vg.length) an.push(vg.join(', '));
    L.push(`Bei Antreffen: ${an.length ? an.join('; ') + '; ' : ''}Leitstelle verständigen.`);
    if (get(d, 'umf.fotos') === 'ja' && get(d, 'umf.fotosTw') === 'ja') L.push('Lichtbild in Teamwire.');
    return L.join('\n');
  }

  /* ======================= Offene Punkte: Gefahr → Maßnahmen → Lücken → Plausibilität ======================= */
  function offen(raw) {
    const d = prune(raw), o = [], p = vm(d), a = vmAge(d), ab = arr(get(d, 'mn.abgesucht')), I = ind(d);
    // 1. Gefahr und Dringlichkeit
    if (I.some(k => ['suizidAnk', 'abschied', 'versuch'].includes(k))) o.push('Suizidgefahr: Leitstelle sofort informieren, Eigensicherung beachten.');
    if (get(d, 'gef.waffen') === 'ja') o.push('Zugang zu Waffen: Eigensicherung; Verbleib der Waffen klären.');
    if (I.includes('medis')) o.push(`Lebenswichtige Medikamente: Dringlichkeit berücksichtigen${has(get(d, 'ges.medLetzt')) ? '' : '; letzte Einnahme klären'}.`);
    if (a != null && a < 18) o.push(`Minderjährig: Gefahr für Leib oder Leben anzunehmen – Leitstelle/DGL sofort informieren; Sorgeberechtigte feststellen${['jugend', 'kinderheim'].includes(get(d, 'ab.typ')) || get(d, 'mj.sorge') === 'vormund' ? '; Jugendamt informieren' : ''}.`);
    if (I.includes('sorgerecht') || I.includes('dritte')) o.push('Mögliche Straftat (z. B. Entziehung Minderjähriger, § 235 StGB): Kriminalwache/KK einbinden.');
    if (I.includes('gefahrort')) o.push('Gefahrenstellen in der Nähe: Absuche (Feuerwehr/DLRG, Bundespolizei/DB, Drohne) über die Leitstelle prüfen.');
    if (adult(d) && !gefahrDa(d)) o.push('Volljährig, keine Gefahr für Leib oder Leben begründet – Anhaltspunkte auf der Seite „Was spricht für eine Gefahr?“ antippen.');
    if (get(d, 'gef.verlassen') !== 'ja' || get(d, 'gef.unbekannt') !== 'ja') o.push('Voraussetzungen klären: Lebensbereich verlassen? Aufenthaltsort unbekannt?');
    // 2. Maßnahmen, die noch nicht dokumentiert sind
    if (!ab.includes('raeume')) o.push('Alle zugänglichen Räume absuchen, auch Keller und Dachboden.');
    else { const fehltAb = labelsOf(ABGESUCHT, ['grundstueck', 'garage', 'garten', 'neben'].filter(x => !ab.includes(x))); if (fehltAb.length) o.push(`Absuche ergänzen: ${joinList(fehltAb)}.`); }
    if (!ab.includes('nah')) o.push('Nahbereich absuchen.');
    if ((get(d, 'umf.handy') === 'ja' || get(d, 'umf.ortung') === 'ja')) o.push('Standortermittlung über Leitstelle/KK anregen; vorhandene Standortfreigaben der Angehörigen sofort nutzen.');
    if (get(d, 'umf.vergleich') === 'ja') o.push('Geruchsträger für den Mantrailer unberührt sichern; Startpunkt nicht betreten lassen.');
    if (get(d, 'umf.fotos') === 'ja' && get(d, 'umf.fotosTw') !== 'ja') o.push('Lichtbild in Teamwire teilen.');
    else if (get(d, 'umf.fotos') === 'nein') o.push('Lichtbild beschaffen (Angehörige, Social Media, Ausweis).');
    if (get(d, 'hg.rueck') !== 'ja') o.push('Rückmeldung bei Rückkehr mit der hinweisgebenden Person vereinbaren.');
    // 3. Lücken
    const fehlt = [];
    if (!has(p.geschlecht)) fehlt.push('Geschlecht');
    if (!has(p.nachname) && !has(p.vorname)) fehlt.push('Name');
    if (a == null) fehlt.push('Geburtsdatum bzw. Alter');
    if (!has(get(d, 'sicht.datum')) || !has(get(d, 'sicht.zeit'))) fehlt.push('Zeitpunkt der letzten Sichtung');
    if (!sichtOrt(d)) fehlt.push('Ort der letzten Sichtung');
    if (fehlt.length) o.push(`Für die Fahndung fehlt: ${joinList(fehlt)}.`);
    if (!abAdr(d)) o.push('Anschrift, von der die Person abgängig ist, eintragen.');
    if (!pbIds(d).length && !has(get(d, 'aus.bekleidung'))) o.push('Personenbeschreibung aufnehmen (Seite „Personenbeschreibung“).');
    if (!has(get(d, 'aus.witterung'))) o.push('Klären, ob die Kleidung witterungsgerecht ist.');
    if (!hgName(d)) o.push('Name der hinweisgebenden Person erheben.');
    if (!has(hg(d).tel)) o.push('Telefonnummer der hinweisgebenden Person erheben.');
    if (!has(get(d, 'umf.handy'))) o.push('Klären, ob ein Handy mitgeführt wird.');
    if (get(d, 'umf.handy') === 'ja' && !has(get(d, 'umf.handyNr'))) o.push('Telefonnummer des mitgeführten Handys erheben.');
    if (!has(get(d, 'umf.fotos'))) o.push('Klären, ob ein aktuelles Lichtbild vorliegt.');
    if (fort(d) === 'mit dem Pkw' && !has(get(d, 'pkw.kz'))) o.push('Kennzeichen des Pkw erheben.');
    if (get(d, 'umf.bereits') === 'ja' && !has(get(d, 'umf.bereitsWo'))) o.push('Früheren Antreffort erfragen.');
    const n = arr(get(d, 'anlauf')).filter(x => x && (has(x.bez) || adrDa(x.adr))).length;
    if (n) o.push(`Mögliche Anlaufadressen abklären (${n}).`);
    // 4. Plausibilität
    const ref = refIso(d);
    if (has(p.geb) && str(p.geb) > ref) o.push('Prüfen: Geburtsdatum liegt nach dem Meldetag.');
    const st = sichtTs(d), mt = meldeTs(d);
    if (st != null && mt != null && st > mt + 5 * 60000) o.push('Prüfen: letzte Sichtung liegt nach der Meldung.');
    if (fahndung(raw).length > 900) o.push('Fahndungstext ist lang – Freitexte kürzen, damit er funkfähig bleibt.');
    return o;
  }

  /* ======================= Personalien (gesondert) ======================= */
  function personalien(raw) {
    const d = prune(raw), h = hg(d), p = vm(d), rows = [];
    const line = (l, v) => { if (has(v)) rows.push(`${l}: ${str(v)}`); };
    rows.push('Vermisste Person');
    line('Name', nameOf(p)); line('Geburtsdatum', p.geb ? fmtDate(p.geb) : ''); line('Wohnanschrift', wohnAdr(d) && wohnAdr(d) === abAdr(d) && abName(d) ? `${abName(d)}, ${wohnAdr(d)}` : wohnAdr(d)); line('Abgängig von', abAdr(d) && abAdr(d) !== wohnAdr(d) ? [abName(d), abAdr(d)].filter(Boolean).join(', ') : '');
    if (get(d, 'umf.handy') === 'ja') line('Mobiltelefon', get(d, 'umf.handyNr'));
    rows.push('', 'Hinweisgeber/in');
    line('Name', hgName(d)); line('Rolle', h.rolle); line('Aufenthaltsort', hgAdr(d)); line('Telefon', h.tel);
    if (has(get(d, 'sicht.durch'))) { rows.push('', 'Weitere Beteiligte'); line('Zuletzt gesehen von', get(d, 'sicht.durch')); }
    return rows.join('\n');
  }

  /* ======================= Liste ======================= */
  function title(raw) {
    const d = prune(raw), dat = get(d, 'sicht.datum') || get(d, 'einsatz.datum');
    return ['Vermisst', vmName(d), dat ? fmtDate(dat) : ''].filter(Boolean).join(' · ');
  }
  /** Untertitel ohne Diagnosen – nur „Gefahrenhinweis“. */
  function subtitle(raw) {
    const d = prune(raw), sd = get(d, 'sicht.datum'), sz = get(d, 'sicht.zeit'), mz = get(d, 'einsatz.zeit');
    const z = sd || sz ? 'zuletzt gesehen ' + [sd ? fmtDate(sd).slice(0, 6) : '', sz || ''].filter(Boolean).join(' ') : '';
    return [z || (mz ? `gemeldet ${mz} Uhr` : ''), eilt(d).length ? 'Gefahrenhinweis' : ''].filter(Boolean).join(' · ');
  }
  const gefahren = raw => eilt(prune(raw));

  /* ======================= Vorgang: Personenbeschreibung als Zusatzbaustein ======================= */
  /** Übernimmt die Personenbeschreibungen des Vorgangs nach data.pbd und räumt Verweise auf, die es nicht mehr gibt. */
  function nimmt(data, kx) {
    if (!data || typeof data !== 'object' || !kx || !kx.vorgang) return false;
    let ch = false;
    const by = new Map(arr(kx.beschreibungen).filter(b => b && has(b.id)).map(b => [b.id, b.d]));
    const neu = by.size ? JSON.parse(JSON.stringify(Object.fromEntries(by))) : undefined;
    if (stabil(neu) !== stabil(data.pbd)) { if (neu) data.pbd = neu; else delete data.pbd; ch = true; }
    const alt = get(data, 'beschr.pb');
    if (alt != null) { const L = arr(alt).filter(id => typeof id === 'string' && by.has(id)); if (stabil(L) !== stabil(alt)) { if (L.length) data.beschr.pb = L; else delete data.beschr.pb; ch = true; } }
    return ch;
  }
  const vg = {
    art: () => 'vermisst',
    nutzung: d => arr(get(d, 'beschr.pb')).map(id => ({ id, wer: vmName(d) || 'die vermisste Person' }))
  };
  /** Neue Personenbeschreibung: Geschlecht der vermissten Person steht schon drin. */
  function zusatzVor(type, d) {
    if (type !== 'pb') return null;
    const x = vm(d).geschlecht; return x === 'm' || x === 'w' ? { g: x } : null;
  }

  /* ======================= Ältere Fälle übernehmen ======================= */
  const ALT_ANLASS = { orient: 'demenz', suizid: 'suizidAnk', med: 'medis', hilflos: 'koerper', witterung: 'witterung', straftat: 'dritte', unfall: 'riskant', untypisch: 'kontakt' };
  const ALT_ABGESUCHT = { wohnung: ['raeume'], keller: ['raeume'], garage: ['garage', 'garten', 'neben'], fz: ['fz'], nah: ['nah'] };
  const ALT_ORTUNG = { freigabe: 'Standortfreigabe der Familie', app: '„Wo ist?“ / Google', uhr: 'Smartwatch / GPS-Tracker', auto: 'Fahrzeug-App' };
  function upgrade(data) {
    if (!data || typeof data !== 'object' || data.vmv >= 2) return null;
    const d = JSON.parse(JSON.stringify(data));
    if (d.melder && typeof d.melder === 'object') {
      const m = d.melder, h = obj(d.hg);
      for (const k of ['geschlecht', 'nachname', 'vorname', 'tel', 'rolle', 'geb']) if (has(m[k]) && !has(h[k])) h[k] = m[k];
      if (has(m.anschrift) && !has(h.anschrift)) h.anschrift = str(m.anschrift);
      if (has(m.rueck) && !has(h.rueck)) h.rueck = m.rueck;
      d.hg = h; delete d.melder;
    }
    const an = arr(get(d, 'gef.anlass'));
    if (an.length) { const I = new Set(arr(get(d, 'gef.ind'))); for (const x of an) if (ALT_ANLASS[x]) I.add(ALT_ANLASS[x]); if (I.size) { d.gef = obj(d.gef); d.gef.ind = [...I]; } delete d.gef.anlass; }
    if (has(get(d, 'gef.warum')) && !has(get(d, 'gef.text'))) { d.gef.text = 'Untypisch, weil ' + str(get(d, 'gef.warum')); delete d.gef.warum; }
    if (arr(get(d, 'gef.orte')).length) { d.gef.ind = [...new Set([...arr(get(d, 'gef.ind')), 'gefahrort'])]; delete d.gef.orte; }
    if (has(get(d, 'sicht.ort')) && !has(get(d, 'sicht.wo'))) d.sicht.wo = 'anders';
    if (Array.isArray(get(d, 'umf.ortung'))) { const L = get(d, 'umf.ortung').map(x => ALT_ORTUNG[x]).filter(Boolean); d.umf.ortung = L.length ? 'ja' : undefined; if (L.length) d.umf.ortungWie = L.join(', '); if (!L.length) delete d.umf.ortung; }
    if (arr(get(d, 'mn.abgesucht')).some(x => ALT_ABGESUCHT[x])) d.mn.abgesucht = [...new Set(get(d, 'mn.abgesucht').flatMap(x => ALT_ABGESUCHT[x] || (ABGESUCHT.some(y => y[0] === x) ? [x] : [])))];
    const orte = [...arr(get(d, 'umf.orte')), ...arr(get(d, 'umf.freunde'))].map(x => str(x && typeof x === 'object' ? x.t : x)).filter(Boolean);
    if (orte.length && !arr(d.anlauf).length) d.anlauf = orte.slice(0, 8).map(t => ({ bez: t }));
    if (d.umf) { delete d.umf.orte; delete d.umf.freunde; }
    d.vmv = 2;
    return d;
  }

  const seiten = Object.fromEntries(STEPS.map(st => ['seite_' + st.id, raw => seite(st.id, raw)]));
  root.WVermisst = Object.freeze({
    id: 'vermisst', name: 'Vermisste Person', short: 'Vermisst', strang: 'Vermisstensache', strangZu: 'zur Vermisstensache', kurz: 'VM',
    desc: 'Geordnet nach Kategorien: Person, Gefahr, Sichtung, Beschreibung, Hinweisgeber, Suche – je Seite der Text zum Kopieren',
    intro: 'Seite für Seite: Person, Anlass zur Sorge, letzte Sichtung, Personenbeschreibung, Hinweisgeber, Absuche · Übersicht, Kurzsachverhalt, Fahndungstext',
    noPreview: true,
    labels: {
      bericht: 'Übersicht',
      kurzHint: 'Kurzsachverhalt für den Vorgang und die Übergabe – Angaben der hinweisgebenden Person in indirekter Rede.',
      fahndungHint: 'Für Leitstelle und Funk: Gefahr zuerst, ohne Diagnosen. Fehlende Angaben stehen in [eckigen Klammern].',
      offenEmpty: 'Alle Angaben aus dem Fragenkatalog sind erfasst.',
      persHint: 'Gesondert von der Übersicht – Telefonnummern und Geburtsdaten der Beteiligten stehen nur hier.',
      newBtn: 'Vermisste Person'
    },
    steps: STEPS, text, plain, preview, kurzText: kurz, fahndung, offen, personalien, title, subtitle, gefahren, age, prune, upgrade,
    begruendung, vg, kontext: { nimmt }, zusatzVor, ...seiten,
    core: { IND, GRUPPEN, LAGEN, ORTSTYP, ABGESUCHT, rollen, adr, eilt, groups, seite, sichtOrt, pbText, abKurz }
  });
})(typeof window !== 'undefined' ? window : globalThis);
