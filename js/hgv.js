/*
 * Workoholic · Modul „Häusliche Gewalt“ (nach der Vorlage)
 * ---------------------------------------------------------------
 * Abschnitte wie in der Vorlage: 2 Eintreffsituation · 4 Maßnahmen gegenüber der geschädigten Person ·
 * 5 Maßnahmen gegenüber der beschuldigten Person · 6 Gefahrenprognose · 7 Maßnahmen/Sonstiges (Nummern änderbar).
 *
 * Ablauf der Folien (Erstabfragen vor Ort zuerst):
 *   'bet' Beteiligte mit Geschlecht, Vor- und Nachname → 'verl' Verletzungen der geschädigten Person (wie in den
 *   Schilderungen, mit Lichtbildern) → 'ort' Anschrift (wie in „Allgemeines“) und Gebäude Schritt für Schritt → 'anw' Wer
 *   war in der Wohnung (Kinder mit „Kind von“, weitere Personen) → 'tuer' Tür und Zutritt → 'wohn' Zustand der Wohnung →
 *   'verh' Verhalten der geschädigten Person → 'sa' Strafantrag und Aussagebereitschaft → 'gs' Hinweise → 'bs1'/'bs2'
 *   Maßnahmen nach § 34a PolG NRW → Gefahrenprognose in sechs Folien ('pgN' Nähe, 'pgV' Vorgeschichte,
 *   'pgT' Gewaltbereitschaft, 'pgR' Alkohol/Drogen/Geld, 'pgO' Lage der geschädigten Person, 'pgE' Übersicht und
 *   Begründung) → 'sonst' → Abschluss.
 *
 * Gefahrenprognose als Netz: Eingaben der Folien davor und der anderen Abschnitte (Schilderungen: Alkohol, Drogen)
 * erscheinen an der passenden Frage als Vorschlag mit Herkunft – nie von selbst gesetzt. Was nicht zusammenpasst, sagt
 * die Folie; die letzte zeigt, welche Eingabe welches Argument trägt, und baut daraus die Begründung nach § 34a.
 *
 * Im Vorgang: Beteiligte werden aus den anderen Abschnitten übernommen (und umgekehrt an Schilderungen, Gewahrsam usw.
 * weitergegeben); Anschrift aus „Allgemeines“, Gebäude aus der Eintreffsituation. Verletzungen und Strafantrag der
 * geschädigten Person werden nur dort gefragt und geschrieben, wo sie zuerst beantwortet wurden.
 * Eingabe über Chips, wenige Textfelder; der Text entsteht live. Textlogik ohne DOM, in Node testbar.
 * Fachlich: § 34a PolG NRW (Wohnungsverweisung und Rückkehrverbot – 14 Tage seit 13.12.2025).
 */
(function (root) {
  'use strict';

  /* ======================= Helfer ======================= */
  const has = v => v != null && String(v).trim() !== '';
  const arr = v => (Array.isArray(v) ? v : []);
  const str = v => (v == null ? '' : String(v)).trim();
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const getPath = (o, path) => path.split('.').reduce((a, k) => (a && typeof a === 'object' ? a[k] : undefined), o);
  function setPath(o, path, v) {
    const ks = path.split('.'); let cur = o;
    for (let i = 0; i < ks.length - 1; i++) { const k = ks[i]; if (!cur[k] || typeof cur[k] !== 'object') cur[k] = /^\d+$/.test(ks[i + 1]) ? [] : {}; cur = cur[k]; }
    const last = ks[ks.length - 1];
    if (v === undefined || v === null || v === '') delete cur[last]; else cur[last] = v;
  }
  const joinUnd = a => (a.length <= 1 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' und ' + a[a.length - 1]);
  const ohnePunkt = s => str(s).replace(/[.]+$/, '');
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const ZAHL = ['kein', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn'];
  const RANK_RE = /^(E?P[HO]?K|P[HO]?M|PKA|E?K[HO]?K|KKA|KA|P?OR|PR|PD|LPD|KR|KOR|KD|LKD)(in)?$/;
  const rankT = t => str(t && t.rank) || (arr(t && t.roles).map(str).find(r => RANK_RE.test(r)) || '');
  const nachname = n => { n = str(n); if (n.includes(',')) return n.split(',')[0].trim(); const t = n.split(/\s+/); return t.length < 2 ? n : t[t.length - 1]; };
  /** Namensschlüssel wie im Vorgang (Vorname|Nachname, klein) – so erkennen sich dieselben Personen über Abschnitte hinweg. */
  const nKey = q => `${str(q && q.vorname)}|${str(q && q.nachname)}`.toLocaleLowerCase('de').replace(/\s+/g, ' ');
  const uid = () => Math.random().toString(36).slice(2, 8);
  /** Satzbausteine der Schilderungen (Verletzungen, Strafantrag) – dieselben Folien und Sätze wie dort. */
  const SCH = () => (root.WSchild && root.WSchild.core) || null;

  /* ======================= Rollen und Formen ======================= */
  const GS = { w: { nom: 'die Geschädigte', dat: 'der Geschädigten', akk: 'die Geschädigte', gen: 'der Geschädigten' }, m: { nom: 'der Geschädigte', dat: 'dem Geschädigten', akk: 'den Geschädigten', gen: 'des Geschädigten' } };
  const BS = { m: { nom: 'der Beschuldigte', dat: 'dem Beschuldigten', akk: 'den Beschuldigten', gen: 'des Beschuldigten' }, w: { nom: 'die Beschuldigte', dat: 'der Beschuldigten', akk: 'die Beschuldigte', gen: 'der Beschuldigten' } };
  const PRO = { w: { er: 'sie', Er: 'Sie', ihm: 'ihr', ihn: 'sie', sein: 'ihr' }, m: { er: 'er', Er: 'Er', ihm: 'ihm', ihn: 'ihn', sein: 'sein' } };
  /**
   * Formen der geschädigten (gs) bzw. beschuldigten (bs) Person – Standard: Frau / Mann.
   * Mit Nachnamen: nomN „die Geschädigte Müller“ (erste Nennung), nom „die Geschädigte“ (danach).
   */
  function P(data, wer) {
    const o = (data && data[wer]) || {};
    const g = o.g === (wer === 'gs' ? 'm' : 'w') ? (wer === 'gs' ? 'm' : 'w') : (wer === 'gs' ? 'w' : 'm');
    const f = (wer === 'gs' ? GS : BS)[g], p = PRO[g], nn = str(o.nachname), N = x => (nn ? `${x} ${nn}` : x);
    return { ...f, Nom: cap(f.nom), Dat: cap(f.dat), ...p, g, nn, vn: str(o.vorname), nomN: N(f.nom), NomN: cap(N(f.nom)), datN: N(f.dat), DatN: cap(N(f.dat)), akkN: N(f.akk), genN: N(f.gen) };
  }
  const poss = (x, endung) => x.sein + endung; // „seine“ / „ihre“, „seinen“ / „ihren“ …
  const anrede = g => (g === 'w' ? 'Frau' : g === 'm' ? 'Herr' : '');

  /* ======================= Auswahllisten ======================= */
  const ERWARTET = [['tuer', 'An der Wohnungstür'], ['haus', 'Vor dem Haus'], ['nein', 'Nicht erwartet']];
  /** Gesamteindruck („wirkte …“) – steht als letzter Satz, nachdem beschrieben ist, woran man ihn erkennt. */
  const WIRKT = [['veraengstigt', 'verängstigt'], ['eingeschuechtert', 'eingeschüchtert'], ['aufgeloest', 'aufgelöst'], ['verstoert', 'verstört'], ['angespannt', 'angespannt'], ['nervoes', 'nervös'], ['erschoepft', 'erschöpft'], ['apathisch', 'apathisch'], ['abwesend', 'abwesend'], ['aufgebracht', 'aufgebracht'], ['gefasst', 'gefasst'], ['ruhig', 'ruhig']];
  /**
   * Verhalten der geschädigten Person – nur, was man mit bloßem Auge sieht oder hört. Je Gruppe entsteht ein Satz
   * („Sie sprach mit zittriger Stimme, sehr leise und stockend.“); Bausteine mit demselben Verb werden zusammengezogen.
   * [Schlüssel, Chip (Text oder (G, B) => Text), Satzbaustein (G, B) => „sprach …“]
   */
  const VERH = [
    ['Gefühle', [
      ['weint', 'weinte', () => 'weinte'],
      ['schluchz', 'schluchzte', () => 'schluchzte'],
      ['traenenA', 'Tränen in den Augen', () => 'hatte Tränen in den Augen'],
      ['fassung', 'rang um Fassung', () => 'rang um Fassung'],
      ['beruhigt', 'beruhigte sich erst nach Minuten', () => 'beruhigte sich erst nach einigen Minuten']
    ]],
    ['Stimme und Sprache', [
      ['zittrig', 'zittrige Stimme', () => 'sprach mit zittriger Stimme'],
      ['leise', 'sehr leise', () => 'sprach sehr leise'],
      ['stockend', 'stockend', () => 'sprach stockend'],
      ['schnell', 'überhastet', () => 'sprach überhastet'],
      ['laut', 'laut, erregt', () => 'sprach mit lauter, erregter Stimme'],
      ['pausen', 'lange Pausen', () => 'machte beim Sprechen lange Pausen'],
      ['wiederholt', 'wiederholte sich', () => 'wiederholte sich mehrfach'],
      ['faden', 'verlor den Faden', () => 'verlor beim Schildern mehrfach den Faden'],
      ['knapp', 'antwortete nur knapp', () => 'antwortete nur knapp'],
      ['geordnet', 'schilderte ruhig und geordnet', () => 'schilderte ruhig und geordnet']
    ]],
    ['Körper', [
      ['zitterK', 'zitterte am ganzen Körper', () => 'zitterte am ganzen Körper'],
      ['zitterH', 'zitterte an den Händen', () => 'zitterte an den Händen'],
      ['atem', 'atmete schnell und flach', () => 'atmete schnell und flach'],
      ['blass', 'blass im Gesicht', () => 'war blass im Gesicht'],
      ['rot', 'gerötetes Gesicht', () => 'hatte ein gerötetes Gesicht'],
      ['schweiss', 'verschwitzt', () => 'war verschwitzt'],
      ['haelt', 'hielt sich die schmerzende Stelle', () => 'hielt sich die schmerzende Stelle'],
      ['kauert', 'saß zusammengesunken', () => 'saß zusammengesunken'],
      ['arme', 'Arme schützend verschränkt', () => 'verschränkte die Arme schützend vor dem Körper'],
      ['unruhig', 'lief unruhig umher', () => 'lief unruhig umher'],
      ['haende', 'knetete die Hände', () => 'knetete die Hände']
    ]],
    ['Blick und Abstand', [
      ['blick', 'vermied Blickkontakt', () => 'vermied Blickkontakt'],
      ['zumBs', (G, B) => `blickte ängstlich ${B.g === 'w' ? 'zur' : 'zum'} Beschuldigten`, (G, B) => `blickte immer wieder ängstlich ${B.g === 'w' ? 'zur' : 'zum'} Beschuldigten`],
      ['zurTuer', 'sah immer wieder zur Tür', () => 'sah immer wieder zur Tür'],
      ['naehe', 'suchte die Nähe der Beamten', () => 'suchte die Nähe der Beamten'],
      ['abstand', (G, B) => `hielt Abstand ${B.g === 'w' ? 'zur' : 'zum'} Beschuldigten`, (G, B) => `hielt deutlich Abstand ${B.g === 'w' ? 'zur' : 'zum'} Beschuldigten`],
      ['schreck', 'schreckte bei Geräuschen zusammen', () => 'schreckte bei Geräuschen zusammen'],
      ['zuck', 'zuckte bei schnellen Bewegungen', () => 'zuckte bei schnellen Bewegungen zurück'],
      ['starr', 'starrer, abwesender Blick', () => 'hatte einen starren, abwesenden Blick']
    ]],
    ['Gegenüber der beschuldigten Person', [
      ['erstNach', (G, B) => `sprach erst ohne ${B.akk}`, (G, B) => `äußerte sich erst, nachdem ${B.nom} den Raum verlassen hatte`],
      ['nichtBeisein', (G, B) => `wollte nicht im Beisein ${B.gen} sprechen`, (G, B) => `bat darum, nicht im Beisein ${B.gen} sprechen zu müssen`],
      ['angst', 'äußerte Angst', (G, B) => `äußerte mehrfach Angst vor ${B.dat}`],
      ['rueck', (G, B) => `fragte, ob ${B.er} zurückkommt`, (G, B) => `fragte, ob ${B.nom} zurückkommen werde`],
      ['herunter', 'spielte das Geschehen herunter', () => 'spielte das Geschehen herunter'],
      ['schutz', (G, B) => `nahm ${B.ihn} in Schutz`, (G, B) => `nahm ${B.akk} in Schutz`],
      ['kinder', 'fragte nach den Kindern', () => 'fragte wiederholt nach den Kindern']
    ]],
    ['Äußeres', [
      ['traenenS', 'Tränenspuren im Gesicht', () => 'hatte Tränenspuren im Gesicht'],
      ['schminke', 'verlaufene Schminke', () => 'hatte verlaufene Schminke'],
      ['haare', 'zerzauste Haare', () => 'hatte zerzauste Haare'],
      ['riss', 'zerrissene Kleidung', () => 'trug zerrissene Kleidung'],
      ['unordnung', 'Kleidung in Unordnung', () => 'trug in Unordnung geratene Kleidung'],
      ['leicht', 'nur leicht bekleidet', () => 'war nur leicht bekleidet'],
      ['barfuss', 'barfuß', () => 'war barfuß'],
      ['blutK', 'Blut an der Kleidung', () => 'hatte Blut an der Kleidung'],
      ['blutH', 'Blut an den Händen', () => 'hatte Blut an den Händen']
    ]]
  ];
  const VERH_ALL = VERH.flatMap(([, items]) => items);
  /**
   * Satzbau je Gruppe, damit nicht jeder Satz mit „Sie“ beginnt: Einleitung vorn, Pronomen hinter das Verb
   * („Dabei sprach sie …“, „Während des Gesprächs blickte sie …“). Gruppen ohne Einleitung bekommen ein
   * wechselndes Verbindungswort („Zudem“, „Außerdem“ …); der erste Satz des Absatzes beginnt mit der Person.
   */
  const VERH_LEAD = { 'Stimme und Sprache': 'Dabei', 'Blick und Abstand': 'Während des Gesprächs', 'Gegenüber der beschuldigten Person': 'Gegenüber den Beamten' };
  /** Äußeres als Nomen: „Äußerlich fielen Tränenspuren im Gesicht und zerzauste Haare auf.“ – [Nominalgruppe, Plural] */
  const VERH_NOM = { traenenS: ['Tränenspuren im Gesicht', 1], schminke: ['verlaufene Schminke', 0], haare: ['zerzauste Haare', 1], riss: ['zerrissene Kleidung', 0], unordnung: ['in Unordnung geratene Kleidung', 0], blutK: ['Blut an der Kleidung', 0], blutH: ['Blut an den Händen', 0] };
  /** Verbindungswörter, die sich abwechseln, wenn mehrere Sätze dieselbe Person beschreiben. */
  const VERBINDER = ['Zudem', 'Außerdem', 'Darüber hinaus'];
  /** Selbst geschriebener Satz – der Satzfluss ändert ihn nicht. */
  const frei = x => Object.assign(new String(x), { frei: true });
  const letzterSatz = s => { const a = str(s).split(/(?<=[.!?])\s+(?=[A-ZÄÖÜ„])/); return a[a.length - 1] || ''; };
  /**
   * Satzfluss: Beginnen zwei aufeinanderfolgende Sätze mit demselben Pronomen („Sie … Sie …“), wird der zweite umgestellt –
   * Verbindungswort vorn, Pronomen hinter das Verb: „Zudem wurde sie …“. Nur für erzeugte Sätze (Prädikat nach dem Pronomen).
   */
  function fluss(list) {
    const out = []; let k = 0;
    for (const s of list.filter(Boolean)) {
      if (s.frei) { out.push(String(s)); continue; } // selbst geschrieben: bleibt, wie es ist
      const pv = letzterSatz(out[out.length - 1]).split(' ');
      // „Die Geschädigte ist … Die Geschädigte ist …“ → zweites Mal als Pronomen („Sie ist …“)
      const n2 = /^(Der|Die|Das) ([A-ZÄÖÜ][a-zäöüß]+) ([a-zäöüß][\s\S]*)$/.exec(s);
      if (n2 && pv[0] === n2[1] && pv[1] === n2[2] && pv[2] !== 'und') { out.push(`${{ Der: 'Er', Die: 'Sie', Das: 'Es' }[n2[1]]} ${n2[3]}`); continue; }
      const m = /^(Sie|Er) ([a-zäöüß]\S*) ([\s\S]+)$/.exec(s), vor = pv[0];
      if (m && vor === m[1]) {
        let c = '';
        for (let j = 0; j < VERBINDER.length && !c; j++) { const x = VERBINDER[(k + j) % VERBINDER.length]; if (!s.toLowerCase().includes(x.toLowerCase())) { c = x; k = (k + j + 1) % VERBINDER.length; } }
        if (c) { out.push(`${c} ${m[2]} ${m[1].toLowerCase()} ${m[3]}`); continue; }
      }
      out.push(s);
    }
    return out;
  }
  /** Ordnung und Sauberkeit als Skala: [Wert, Chip, „Die Wohnung wirkte …“] */
  const SKALA = [['1', 'sehr ordentlich', 'sehr ordentlich und sauber'], ['2', 'aufgeräumt', 'aufgeräumt'], ['3', 'unaufgeräumt', 'unaufgeräumt'], ['4', 'verschmutzt', 'stark verschmutzt'], ['5', 'verwahrlost', 'verwahrlost']];
  const SKALA_ALT = { aufgeraeumt: '2', unaufgeraeumt: '3', verschmutzt: '4', verwahrlost: '5' };
  /** Was in der Wohnung auffiel: [Schlüssel, Chip, Satzteil] → „In der Wohnung waren … festzustellen.“ */
  const AUFF = [['flaschen', 'leere Alkoholflaschen', 'leere Alkoholflaschen', 1], ['alkgeruch', 'Alkoholgeruch', 'ein deutlicher Alkoholgeruch'], ['rauch', 'Zigarettenrauch', 'starker Zigarettenrauch'], ['muell', 'Müll, Essensreste', 'Müll und Essensreste auf dem Boden', 1], ['tierkot', 'Tierkot', 'Tierkot auf dem Boden'], ['btm', 'Konsumutensilien (Drogen)', 'Utensilien zum Konsum von Betäubungsmitteln', 1]];
  const SPUREN = [['moebel', 'umgestoßene Möbel', 'umgestoßene Möbel'], ['scherben', 'Scherben auf dem Boden', 'Scherben auf dem Boden'], ['gegenst', 'beschädigte Gegenstände', 'beschädigte Gegenstände'], ['tuer', 'beschädigte Tür', 'eine beschädigte Tür'], ['wand', 'Loch in der Wand', 'ein Loch in der Wand'], ['handy', 'beschädigtes Handy', 'ein beschädigtes Mobiltelefon'], ['blut', 'Blutspuren', 'Blutspuren']];
  /** Hinweise an die geschädigte Person (Vorlage Abschnitt 4). */
  const OPFER = [['erl', 'Vorgehen der Polizei erläutert'], ['schutz', 'Schutzanordnung (Amtsgericht) eröffnet'], ['verl', 'Verlängerung bei Antrag erklärt'], ['hilfe', 'Hilfsangebote (Hilfetelefon …)'], ['rueck', 'Handlungsempfehlungen bei Rückkehr'], ['daten', 'Einwilligung: Daten an Beratungsstelle']];
  const OPFER_STD = ['erl', 'schutz', 'hilfe', 'rueck'];
  /** Inhalt der mündlichen Anordnung (Vorlage Abschnitt 5). */
  const INHALT = [['ort', 'Örtlichkeit beschrieben'], ['zeit', 'Zeitrahmen genannt', 'dem Zeitrahmen'], ['recht', 'Rechtsgrundlage genannt', 'der Rechtsgrundlage'], ['gew', 'Ingewahrsamnahme angekündigt', 'dem Hinweis auf die Möglichkeit einer Durchsetzung durch Ingewahrsamnahme']];
  const WACHE_STD = 'der PW Rheda-WD';
  /*
   * Gefahrenprognose – ein Netz über alle Folien und Abschnitte: Was vorher erfasst ist (Kinder, Schlüssel, Aufenthalt,
   * Spuren, Verhalten, Verletzungen, Alkohol aus den Schilderungen …), erscheint an der passenden Frage als Vorschlag mit
   * Herkunft. Gesetzt wird nichts von selbst; passt eine Antwort nicht zu dem, was schon erfasst ist, sagt die Folie das.
   * Am Ende: welche Eingabe welches Argument trägt – und daraus die Begründung nach § 34a PolG NRW.
   *
   * prog: { f: [Umstände], vor: 'ja'|'nein', vq: [Quellen], vh: 'einmal'|'mehrfach', vText,
   *         rz: ['alk','drog'] zur Tatzeit, rp: ['alk','btm','keine'] Hinweise auf ein Problem, rq: [Quellen],
   *         st: ['gras','synth'], sy: [Gründe], syText, geld: 'ja'|'nein', gw: [woran], gText,
   *         gew: Gewaltbereitschaft in eigenen Worten, ug: [woran unterlegen], eh: [im Hinblick auf], ehText,
   *         text, schluss: false = ohne Schlusssatz, sub: false = ohne Begründung, legitimAus: ohne Rückschluss,
   *         kl: [angekreuzte Umstände der Kurzfassung], kz: eigene Zeilen, km: 'wvrv'|'rv', kd: 'strich'|'x'|'alle' }
   */
  /** Warum sie sich wieder begegnen werden (Labels: Text oder (G, B) => Text). */
  const PG_NAEHE = [
    ['ehe', 'Verheiratet'], ['paar', 'In einer Beziehung'], ['haushalt', 'Gemeinsamer Hausstand'], ['kinder', 'Kinder'],
    ['trennung', (G) => `${G.Nom} will sich trennen`], ['eigentum', (G, B) => `Sachen ${B.gen} noch in der Wohnung`],
    ['unterkunft', 'Keine andere Unterkunft'], ['schluessel', 'Schlüssel nicht sichergestellt'],
    ['umfeld', 'Gemeinsames Umfeld (Familie, Arbeit, Nachbarschaft)'], ['rueckkehr', 'Hat angekündigt zurückzukommen']
  ];
  const PG_NAEHE_K = PG_NAEHE.map(x => x[0]);
  const PG_VOR = [['zunahme', 'Zuletzt häufiger und heftiger'], ['frueherWv', 'Früher schon ein Rückkehrverbot'], ['verstoss', 'Früher gegen Rückkehrverbot oder Schutzanordnung verstoßen'], ['schutzanordnung', 'Gerichtliche Schutzanordnung besteht']];
  const PG_TAT = [['intensitaet', 'Hohe Intensität, erhebliche Verletzungen'], ['hals', 'Angriff gegen den Hals (Würgen)'], ['waffe', 'Gefährlichen Gegenstand eingesetzt'], ['drohung', 'Weitere Gewalt angedroht'], ['tod', 'Mit dem Tod gedroht'], ['kinderAnw', 'Kinder waren bei der Tat anwesend'], ['wohnung', 'Sachschäden in der Wohnung']];
  const PG_PERS = [['uneinsichtig', 'Uneinsichtig'], ['bezug', 'Fehlender Bezug, kein Einsichtsvermögen'], ['aggressiv', 'Aggressiv gegenüber den Beamten'], ['herunter', 'Spielt die Tat herunter'], ['schuld', (G) => `Gibt ${G.dat} die Schuld`], ['kontrolle', 'Eifersucht, Kontrollverhalten']];
  const PG_OPF = [['unterlegen', 'Körperlich unterlegen'], ['einschraenk', 'Fühlt sich maßgeblich eingeschränkt'], ['psych', 'Psychisch belastet (eigene Angaben)'], ['angstGs', 'Hat erkennbar Angst'], ['abhaengig', 'Wirtschaftlich abhängig']];
  /** Woran die körperliche Unterlegenheit liegt: [Schlüssel, Chip, Satzbaustein „ist …“ (G, B)] – 'kampf' wird ein eigener Satz. */
  const PG_UG = [['groesse', 'Deutlich kleiner und leichter', (G, B) => `ist deutlich kleiner und leichter als ${B.nom}`], ['schwanger', 'Schwanger', () => 'ist schwanger'], ['alter', 'Altersbedingt eingeschränkt', () => 'ist altersbedingt körperlich eingeschränkt'], ['krank', 'Erkrankung oder Behinderung', () => 'ist durch eine Erkrankung oder Behinderung körperlich eingeschränkt'], ['kampf', (G, B) => `${cap(B.nom)} betreibt Kampfsport`, null]];
  /** „… schränken die Geschädigte nach eigenen Angaben im Hinblick auf … maßgeblich ein“ */
  const PG_EH = [['leben', 'Lebensgestaltung', G => `${poss(G, 'e')} Lebensgestaltung`], ['bewegung', 'Bewegungsfreiheit', G => `${poss(G, 'e')} Bewegungsfreiheit`], ['kontakte', 'Soziale Kontakte', G => `${poss(G, 'e')} sozialen Kontakte`], ['alltag', 'Alltag', G => `${poss(G, 'en')} Alltag`], ['kinder', 'Betreuung der Kinder', () => 'die Betreuung der Kinder'], ['beruf', 'Beruf', G => `${poss(G, 'e')} berufliche Tätigkeit`], ['geld', 'Finanzen', G => `${poss(G, 'e')} finanzielle Selbstständigkeit`]];
  const PG_RZ = [['alk', 'Alkoholisiert'], ['drog', 'Unter Drogeneinfluss']];
  const PG_RP = [['alk', 'Alkohol'], ['btm', 'Andere Betäubungsmittel'], ['keine', 'Keine Hinweise']];
  const PG_RQ = [['angaben', (G) => `Angaben ${G.gen}`], ['eigene', (G, B) => `Eigene Angaben ${B.gen}`], ['wohnung', 'Feststellungen in der Wohnung'], ['poliz', 'Polizeiliche Erkenntnisse']];
  const PG_ST = [['gras', 'Cannabis (Gras)'], ['synth', 'Synthetische Drogen']];
  /** Warum synthetische Drogen die Gefahr verschärfen: [Schlüssel, Chip, „Synthetische Drogen …“] */
  const PG_SY = [['aggr', 'Mehr Aggression, Reizbarkeit', 'steigern die Reizbarkeit und die Aggressionsbereitschaft erheblich'], ['impuls', 'Impulsiv, unberechenbar', 'führen zu impulsivem, unberechenbarem Verhalten'], ['wahn', 'Misstrauen, Wahnvorstellungen', 'können Misstrauen bis hin zu wahnhaftem Erleben auslösen'], ['hemm', 'Hemmschwelle sinkt', 'setzen die Hemmschwelle und das Schmerzempfinden herab'], ['schlaf', 'Tagelang ohne Schlaf', 'gehen häufig mit tagelangem Schlafentzug einher, der die Reizbarkeit zusätzlich steigert'], ['entzug', 'Entzug, Beschaffungsdruck', 'lösen nach dem Abklingen Gereiztheit, Erschöpfung und Beschaffungsdruck aus']];
  const PG_GW = [['angaben', (G) => `Angaben ${G.gen}`], ['arbeit', 'Arbeitslosigkeit'], ['schulden', 'Schulden'], ['miete', 'Miet- oder Energierückstände']];
  /** Drogenvortest der Schilderungen: Stoffe, die für „synthetische Drogen“ sprechen, und ihre Namen im Text. */
  const SYNTH = ['amp', 'met', 'mdma', 'ket'];
  const STOFF_N = { thc: 'THC', coc: 'Kokain', amp: 'Amphetamin', met: 'Methamphetamin', mdma: 'MDMA', opi: 'Opiate', bzo: 'Benzodiazepine', mtd: 'Methadon', bup: 'Buprenorphin', ket: 'Ketamin' };
  /** Verhalten bei Eintreffen, das Angst vor der beschuldigten Person zeigt (Folie „Verhalten“). */
  const ANGST_VERH = ['angst', 'zumBs', 'abstand', 'rueck', 'nichtBeisein', 'erstNach', 'zurTuer', 'schreck', 'zuck'];
  /** Alte Vorgänge: Umstände der früheren Liste, die jetzt eigene Fragen haben. */
  const PG_ALT = ['wiederholt', 'vorerk', 'naehe', 'rausch', 'legitim'];
  const PG_FOLIEN = ['pgN', 'pgV', 'pgT', 'pgR', 'pgO', 'pgE'];
  /**
   * Kurzfassung fürs Formular: Umstände zum Ankreuzen, untereinander. Jede Zeile steht für sich und nennt die Personen
   * in den Begriffen des § 34a PolG NRW („gefährdete Person“, „betroffene Person“) – ohne Namen, ohne Geschlecht,
   * damit sie zu jedem Fall passt. [Gruppe, [[Schlüssel, Zeile], …]]
   */
  const PG_KURZ = [
    ['Die Tat', [
      ['koerper', 'Körperliche Gewalt gegen die gefährdete Person'], ['verletzt', 'Die gefährdete Person wurde verletzt'],
      ['hals', 'Angriff gegen den Hals (Würgen, Drosseln)'], ['waffe', 'Waffe oder gefährlicher Gegenstand eingesetzt'],
      ['drohung', 'Weitere Gewalt angedroht'], ['tod', 'Drohung mit dem Tod'],
      ['freiheit', 'Gefährdete Person eingesperrt, festgehalten oder am Verlassen der Wohnung gehindert'],
      ['sach', 'Sachen in der Wohnung beschädigt oder zerstört'], ['kinderAnw', 'Kinder haben die Tat miterlebt']]],
    ['Vorgeschichte', [
      ['vor', 'Gleichgelagerte Vorfälle sind bereits bekannt'], ['zunahme', 'Die Übergriffe werden häufiger und heftiger'],
      ['frueherWv', 'Früher bereits Wohnungsverweisung oder Rückkehrverbot'], ['verstoss', 'Früherer Verstoß gegen Rückkehrverbot oder Schutzanordnung'],
      ['schutz', 'Gerichtliche Schutzanordnung besteht bereits']]],
    ['Betroffene Person', [
      ['alk', 'Betroffene Person stand unter Alkoholeinfluss'], ['drog', 'Betroffene Person stand unter Drogeneinfluss'],
      ['sucht', 'Hinweise auf ein Alkohol- oder Drogenproblem der betroffenen Person'],
      ['uneinsichtig', 'Betroffene Person ist uneinsichtig oder spielt die Tat herunter'],
      ['aggressiv', 'Betroffene Person war auch gegenüber der Polizei aggressiv'], ['kontrolle', 'Ausgeprägte Eifersucht, Kontrollverhalten'],
      ['rueckkehr', 'Betroffene Person hat angekündigt zurückzukehren'], ['suizid', 'Betroffene Person hat mit Suizid gedroht']]],
    ['Gefährdete Person', [
      ['angst', 'Gefährdete Person hat erkennbar Angst vor weiteren Übergriffen'], ['unterlegen', 'Gefährdete Person ist körperlich deutlich unterlegen'],
      ['schwanger', 'Gefährdete Person ist schwanger'], ['eingeschr', 'Gefährdete Person ist durch Alter, Krankheit oder Behinderung eingeschränkt'],
      ['abhaengig', 'Gefährdete Person ist wirtschaftlich abhängig']]],
    ['Lebensumstände', [
      ['wohnung', 'Gemeinsame Wohnung – weitere Begegnungen sind unvermeidbar'], ['kinder', 'Kinder leben im Haushalt'],
      ['trennung', 'Trennung steht bevor oder ist ausgesprochen'], ['geld', 'Finanzielle Engpässe belasten den Haushalt']]]
  ];
  /** Was aus der ausführlichen Prognose (Pfad|Wert) zu welcher Zeile der Kurzfassung passt – nur als Vorschlag. */
  const KURZ_VON = {
    'prog.f|intensitaet': 'verletzt', 'prog.f|hals': 'hals', 'prog.f|waffe': 'waffe', 'prog.f|drohung': 'drohung', 'prog.f|tod': 'tod', 'prog.f|wohnung': 'sach', 'prog.f|kinderAnw': 'kinderAnw',
    'prog.f|zunahme': 'zunahme', 'prog.f|frueherWv': 'frueherWv', 'prog.f|verstoss': 'verstoss', 'prog.f|schutzanordnung': 'schutz',
    'prog.rz|alk': 'alk', 'prog.rz|drog': 'drog', 'prog.rp|alk': 'sucht', 'prog.rp|btm': 'sucht',
    'prog.f|uneinsichtig': 'uneinsichtig', 'prog.f|bezug': 'uneinsichtig', 'prog.f|herunter': 'uneinsichtig', 'prog.f|schuld': 'uneinsichtig',
    'prog.f|aggressiv': 'aggressiv', 'prog.f|kontrolle': 'kontrolle', 'prog.f|rueckkehr': 'rueckkehr',
    'prog.f|angstGs': 'angst', 'prog.f|unterlegen': 'unterlegen', 'prog.ug|schwanger': 'schwanger', 'prog.ug|alter': 'eingeschr', 'prog.ug|krank': 'eingeschr', 'prog.f|abhaengig': 'abhaengig',
    'prog.f|haushalt': 'wohnung', 'prog.f|trennung': 'trennung'
  };
  const SONST_KIND = [['ueberfordert', 'sichtlich überfordert mit der Situation'], ['eingeschuechtert', 'eingeschüchtert'], ['veraengstigt', 'verängstigt'], ['nervoes', 'nervös'], ['ruhig', 'ruhig']];
  const ABSCHNITTE = [['ein', 'Eintreffsituation', '2'], ['gs', 'Maßnahmen gegenüber der geschädigten Person', '4'], ['bs', 'Maßnahmen gegenüber der beschuldigten Person', '5'], ['prog', 'Gefahrenprognose', '6'], ['sonst', 'Maßnahmen/Sonstiges', '7']];

  /* ======================= Gebäude (wie der Ort-Assistent der Eintreffsituation) ======================= */
  /** [Schlüssel, Chip, mehrere Parteien, bestimmt („das Mehrfamilienhaus“), Dativ unbestimmt („einem …“), Nominativ unbestimmt („ein …“)] */
  const GEB = [
    ['efh', 'Einfamilienhaus', false, 'das Einfamilienhaus', 'einem Einfamilienhaus', 'ein Einfamilienhaus'],
    ['dhh', 'Doppelhaushälfte', false, 'die Doppelhaushälfte', 'einer Doppelhaushälfte', 'eine Doppelhaushälfte'],
    ['rh', 'Reihenhaus', false, 'das Reihenhaus', 'einem Reihenhaus', 'ein Reihenhaus'],
    ['mfh', 'Mehrfamilienhaus', true, 'das Mehrfamilienhaus', 'einem Mehrfamilienhaus', 'ein Mehrfamilienhaus'],
    ['hh', 'Hochhaus', true, 'das Hochhaus', 'einem Hochhaus', 'ein Hochhaus'],
    ['wgh', 'Wohn- und Geschäftshaus', true, 'das Wohn- und Geschäftshaus', 'einem Wohn- und Geschäftshaus', 'ein Wohn- und Geschäftshaus'],
    ['gu', 'Gemeinschaftsunterkunft', true, 'die Gemeinschaftsunterkunft', 'einer Gemeinschaftsunterkunft', 'eine Gemeinschaftsunterkunft']
  ];
  const TEIL = {
    dhh: ['Welche Haushälfte?', [['links', 'Linke Haushälfte', 'die linke Doppelhaushälfte', 'einer linken Doppelhaushälfte', 'eine linke Doppelhaushälfte'], ['rechts', 'Rechte Haushälfte', 'die rechte Doppelhaushälfte', 'einer rechten Doppelhaushälfte', 'eine rechte Doppelhaushälfte']]],
    rh: ['Wo in der Reihe?', [['end', 'Reihenendhaus', 'das Reihenendhaus', 'einem Reihenendhaus', 'ein Reihenendhaus'], ['mitte', 'Reihenmittelhaus', 'das Reihenmittelhaus', 'einem Reihenmittelhaus', 'ein Reihenmittelhaus']]]
  };
  const ETAGE = [['eg', 'EG'], ['hp', 'Hochparterre'], ['1', '1. OG'], ['2', '2. OG'], ['3', '3. OG'], ['4', '4. OG'], ['5', '5. OG'], ['dg', 'DG'], ['ug', 'Souterrain']];
  const ETAGE_H = [['eg', 'EG'], ...Array.from({ length: 15 }, (x, i) => [String(i + 1), `${i + 1}. OG`])];
  const ETAGE_T = { eg: 'im Erdgeschoss', hp: 'im Hochparterre', dg: 'im Dachgeschoss', ug: 'im Souterrain' };
  const LAGE = [['links', 'Links', 'links'], ['mitte', 'Mitte', 'in der Mitte'], ['rechts', 'Rechts', 'rechts']];
  const SKIP = '-';
  const W_KEYS = ['geb', 'teil', 'etage', 'lage'];
  const gebOf = w => GEB.find(x => x[0] === (w && w.geb)) || null;
  const teilOf = w => (TEIL[w && w.geb] ? TEIL[w.geb][1].find(x => x[0] === w.teil) : null) || null;
  /** Die Fragen nach den bisherigen Antworten: [{ k, q, o, opt }] */
  function wSteps(w) {
    w = w || {};
    const s = [{ k: 'geb', q: 'Was für ein Gebäude?', o: GEB.map(x => [x[0], x[1]]) }], g = gebOf(w); if (!g) return s;
    if (TEIL[g[0]]) s.push({ k: 'teil', q: TEIL[g[0]][0], o: TEIL[g[0]][1].map(x => [x[0], x[1]]), opt: true });
    if (g[2]) {
      s.push({ k: 'etage', q: 'In welchem Geschoss liegt die Wohnung?', o: g[0] === 'hh' ? ETAGE_H : ETAGE, opt: true });
      if (g[0] !== 'gu') s.push({ k: 'lage', q: 'Auf welcher Seite?', o: LAGE.map(x => [x[0], x[1]]), opt: true });
    }
    return s;
  }
  /** Antwort setzen: alles, was im Baum danach kommt, wird verworfen. v = undefined stellt die Frage erneut. */
  function wSet(w, k, v) {
    const o = {};
    for (const key of W_KEYS) { if (key === k) { if (v != null) o[k] = v; break; } if ((w || {})[key] != null) o[key] = w[key]; }
    return o;
  }
  const wLabel = (w, k) => { const v = w[k]; if (v === SKIP) return '–'; const st = wSteps(w).find(s => s.k === k), o = st && st.o.find(x => x[0] === v); return o ? o[1] : String(v); };
  /** „ im 2. Obergeschoss links“ ('' ohne Angabe) */
  function lageText(w) {
    w = w || {};
    const et = has(w.etage) && w.etage !== SKIP ? ' ' + (ETAGE_T[w.etage] || `im ${w.etage}. Obergeschoss`) : '';
    const lg = LAGE.find(x => x[0] === w.lage);
    return `${et}${lg ? ' ' + lg[2] : ''}`;
  }

  /* ======================= Lesen – auch alte Vorgänge (vor dem Umbau) ======================= */
  /** Anschrift des Tatorts { strasse, hausnr, plz, ort, ortsteil } – alte Vorgänge: „Am Bach 36“ / „33829 Borgholzhausen“. */
  function adrOf(d) {
    const o = (d && d.ort) || {};
    if (o.adr && typeof o.adr === 'object') return o.adr;
    return adrAlt(o.str, o.plz);
  }
  function adrAlt(s, p) {
    const a = {}, m1 = /^(.*?)\s+(\d+\s*[a-zA-Z]?(?:\s*[-/]\s*\d+\s*[a-zA-Z]?)?)$/.exec(str(s)), m2 = /^(\d{5})\s+(.+)$/.exec(str(p));
    if (m1) { a.strasse = m1[1]; a.hausnr = m1[2]; } else if (has(s)) a.strasse = str(s);
    if (m2) { a.plz = m2[1]; a.ort = m2[2]; } else if (has(p)) a.ort = str(p);
    return a;
  }
  /** „Am Bach 36, in 33829 Borgholzhausen (Ortsteil: Holtfeld)“ – wie in „Allgemeines“ */
  function adrText(a, mitOt = true) {
    a = a || {};
    const s = [str(a.strasse), str(a.hausnr)].filter(Boolean).join(' ') || '[Straße Hausnummer]';
    const o = [str(a.plz), str(a.ort)].filter(Boolean).join(' ') || '[PLZ Ort]';
    const ot = mitOt && has(a.ortsteil) && a.ortsteil !== SKIP ? ` (Ortsteil: ${str(a.ortsteil)})` : '';
    return `${s}, in ${o}${ot}`;
  }
  const adrKurz = a => `${[str(a.strasse), str(a.hausnr)].filter(Boolean).join(' ') || '[Straße Hausnummer]'} in ${[str(a.plz), str(a.ort)].filter(Boolean).join(' ') || '[PLZ Ort]'}`;
  /** Gebäude-Antworten; alte Vorgänge: ort.art / ort.etage / ort.lage */
  function wOf(d) {
    const o = (d && d.ort) || {};
    if (o.w && typeof o.w === 'object') return o.w;
    const w = {}; if (o.art) w.geb = o.art; if (o.etage) w.etage = o.etage; if (o.lage) w.lage = o.lage; return w;
  }
  /** Kinder [{ id, g, vorname, nachname, alter, von: ['gs','bs'] }]; alte Vorgänge: Anzahl, Art, Alter („3 und 5“). */
  function kinderOf(d) {
    const k = (d && d.kinder) || {};
    if (Array.isArray(k.l)) return k.l.filter(x => x && typeof x === 'object');
    const n = Number(k.n); if (!Number.isFinite(n) || n <= 0) return [];
    const von = k.art === 'gs' ? ['gs'] : k.art === 'bs' ? ['bs'] : ['gs', 'bs'];
    const alter = str(k.alter).split(/\s*(?:,|und|\/)\s*/).filter(Boolean);
    return Array.from({ length: Math.min(n, 10) }, (x, i) => ({ id: 'alt' + i, von, ...(alter[i] ? { alter: alter[i] } : {}) }));
  }
  const weitereOf = d => arr(d && d.weitere).filter(x => x && typeof x === 'object');
  const kinderN = d => kinderOf(d).length;
  const keineKinder = d => !!(d && d.kinder && (d.kinder.keine || d.kinder.n === 0 || d.kinder.n === '0'));
  const skalaOf = d => { const o = (d && d.ort) || {}; return str(o.skala) || SKALA_ALT[o.zustand] || ''; };
  /** Wer den Zutritt gewährte ('gefahr' = Betreten zur Gefahrenabwehr); alte Vorgänge: „… und bat uns hinein“. */
  const zutrittOf = d => { const e = (d && d.ein) || {}; return e.zutritt || (e.hinein && e.oeff && e.oeff !== 'offen' ? e.oeff : ''); };
  const verhOf = d => { const e = (d && d.ein) || {}; const s = new Set(arr(e.verh)); if (e.weint) s.add('weint'); return s; };
  /** Familienname für „die Wohnung der Familie …“: eingetragen oder – bei gleichem Nachnamen – von selbst. */
  function famOf(d) {
    if (has(d && d.fam)) return str(d.fam);
    const a = str(getPath(d, 'gs.nachname')), b = str(getPath(d, 'bs.nachname'));
    return a && b && a.toLocaleLowerCase('de') === b.toLocaleLowerCase('de') ? a : '';
  }
  /** Die Verletzungen bzw. der Strafantrag stehen in einem anderen Abschnitt des Vorgangs ('' = hier). */
  const verlWo = d => str(getPath(d, 'ext.verl'));
  const saWo = d => str(getPath(d, 'ext.sa'));
  const wvArt = d => getPath(d, 'bsm.wv') || '';
  const dauer = d => (getPath(d, 'bsm.dauer') === 'kuerzer' ? 'kuerzer' : '14');
  /** Die geschädigte Person im Format der Schilderungen (für deren Sätze zu Verletzungen und Strafantrag). */
  const alsSch = d => ({ art: 'straf', einsatz: d.einsatz, personen: [{ ...(d.gs || {}), ref: undefined, rolle: 'gs', g: P(d, 'gs').g }] });

  /* ======================= Personen in der Wohnung ======================= */
  const alterText = a => { a = str(a); if (!a) return ''; const n = Number(a.replace(',', '.')); return Number.isFinite(n) && /^\d+([.,]\d+)?$/.test(a) ? (n === 1 ? '1 Jahr' : `${a} Jahre`) : a; };
  const kindName = k => [str(k.vorname), str(k.nachname)].filter(Boolean).join(' ');
  const kindVoll = k => { const n = kindName(k), a = alterText(k.alter); return n ? (a ? `${n} (${a})` : n) : (a ? `ein Kind (${a})` : 'ein Kind'); };
  const vonKey = k => { const v = arr(k.von); return v.includes('gs') && v.includes('bs') ? 'beide' : v.includes('gs') ? 'gs' : v.includes('bs') ? 'bs' : 'keiner'; };
  /** Bezeichnung einer Gruppe von Kindern: „die gemeinsame Tochter“, „die Söhne der Geschädigten“ … – gen: mit Genitiv (braucht Kommas). */
  function kindNomen(d, key, L) {
    const G = P(d, 'gs'), B = P(d, 'bs'), pl = L.length > 1, gs = L.map(k => k.g);
    const art = gs.every(g => g === 'w') ? (pl ? 'Töchter' : 'Tochter') : gs.every(g => g === 'm') ? (pl ? 'Söhne' : 'Sohn') : (pl ? 'Kinder' : 'Kind');
    const artikel = pl ? 'die' : art === 'Sohn' ? 'der' : art === 'Tochter' ? 'die' : 'das';
    if (key === 'beide') return { t: `${artikel} ${pl ? 'gemeinsamen' : 'gemeinsame'} ${art}`, gen: false };
    if (key === 'gs') return { t: `${artikel} ${art} ${G.gen}`, gen: true };
    if (key === 'bs') return { t: `${artikel} ${art} ${B.gen}`, gen: true };
    return { t: '', gen: false };
  }
  /**
   * Kinder in der Wohnung – je Gruppe (gemeinsame, der Geschädigten, des Beschuldigten, ohne Angabe) ein Satz, jeder Satz
   * anders gebaut, damit es sich nicht wie eine Liste liest.
   */
  function kinderText(d) {
    const L = kinderOf(d);
    if (!L.length) return keineKinder(d) ? 'Kinder befanden sich nicht in der Wohnung.' : '';
    const gruppen = ['beide', 'gs', 'bs', 'keiner'].map(key => [key, L.filter(k => vonKey(k) === key)]).filter(([, g]) => g.length);
    const FORMEN = [
      (subj, pl) => `In der Wohnung ${pl ? 'hielten' : 'hielt'} sich zudem ${subj(true)} auf.`,
      (subj, pl) => `Ebenfalls anwesend ${pl ? 'waren' : 'war'} ${subj(false)}.`,
      (subj, pl) => `Darüber hinaus ${pl ? 'befanden' : 'befand'} sich ${subj(true)} in der Wohnung.`,
      (subj, pl) => `Außerdem ${pl ? 'waren' : 'war'} ${subj(true)} vor Ort.`
    ];
    return gruppen.map(([key, g], i) => {
      const nom = kindNomen(d, key, g), pl = g.length > 1;
      const benannt = g.some(k => kindName(k)), alter = g.map(k => alterText(k.alter)).filter(Boolean);
      let namen;
      if (benannt) namen = joinUnd(g.map(kindVoll));
      else if (alter.length === g.length && alter.every(a => /Jahre?$/.test(a))) namen = `im Alter von ${joinUnd(alter.map(a => a.replace(/ Jahre?$/, '')))} ${pl || alter[0] !== '1 Jahr' ? 'Jahren' : 'Jahr'}`;
      else namen = '';
      const subj = folgt => {
        if (!nom.t) return namen || (pl ? `${ZAHL[g.length] || g.length} Kinder` : 'ein Kind');
        if (!namen) return nom.t;
        if (!benannt) return `${nom.t} ${namen}`;
        return nom.gen ? `${nom.t}, ${namen}${folgt ? ',' : ''}` : `${nom.t} ${namen}`;
      };
      return FORMEN[i % FORMEN.length](subj, pl);
    }).join(' ');
  }
  /** Weitere Personen: „Ferner befand sich Frau Erika Schulz, die Mutter der Geschädigten, in der Wohnung.“ */
  function weitereText(d) {
    const L = weitereOf(d).filter(p => has(p.nachname) || has(p.vorname));
    if (!L.length) return '';
    const name = p => [anrede(p.g), str(p.vorname), str(p.nachname)].filter(Boolean).join(' ');
    if (L.length === 1) { const p = L[0]; return `Ferner befand sich ${name(p)}${has(p.bez) ? `, ${ohnePunkt(p.bez)},` : ''} in der Wohnung.`; }
    return `Ferner befanden sich ${joinUnd(L.map(p => `${name(p)}${has(p.bez) ? ` (${ohnePunkt(p.bez)})` : ''}`))} in der Wohnung.`;
  }

  /**
   * Personen, auf die sich Tür, Zutritt und Erwartung beziehen: 'gs', 'bs', 'k:<id>' (Kind), 'p:<id>' (weitere Person).
   * Erste Nennung mit Namen, danach kurz („die Geschädigte Müller“ → „die Geschädigte“).
   */
  function namen(d) {
    const G = P(d, 'gs'), B = P(d, 'bs'), seen = new Set();
    const finde = id => (id.startsWith('k:') ? kinderOf(d).find(k => k.id === id.slice(2)) : id.startsWith('p:') ? weitereOf(d).find(p => p.id === id.slice(2)) : null);
    const nom = id => {
      const erst = !seen.has(id); seen.add(id);
      if (id === 'gs') return erst ? G.nomN : G.nom;
      if (id === 'bs') return erst ? B.nomN : B.nom;
      const x = finde(id); if (!x) return 'eine Person';
      if (id.startsWith('k:')) return erst ? kindVoll(x) : (str(x.vorname) || kindVoll(x));
      return erst ? [anrede(x.g), str(x.vorname), str(x.nachname)].filter(Boolean).join(' ') : [anrede(x.g), str(x.nachname)].filter(Boolean).join(' ');
    };
    return { nom, Nom: id => cap(nom(id)), genannt: id => seen.has(id), merke: id => seen.add(id) };
  }

  /* ======================= Text ======================= */
  /** Prädikate zusammenziehen: „sprach mit zittriger Stimme“ + „sprach sehr leise“ → „sprach mit zittriger Stimme und sehr leise“. */
  function gruppen(preds) {
    const g = [];
    // „äußerte sich erst, nachdem …“ und „äußerte mehrfach Angst …“ bleiben getrennt: Nebensatz oder „sich“ lassen sich nicht anhängen
    const fest = r => /,|^sich\b/.test(r);
    for (const p of preds) { const i = p.indexOf(' '), v = i < 0 ? p : p.slice(0, i), r = i < 0 ? '' : p.slice(i + 1); const x = r && !fest(r) && g.find(y => y.v === v && y.r.length && !y.r.some(fest)); if (x) x.r.push(r); else g.push({ v, r: r ? [r] : [] }); }
    return g;
  }
  const praed = x => (x.r.length ? `${x.v} ${joinUnd(x.r)}` : x.v);
  const zusammen = preds => joinUnd(gruppen(preds).map(praed));
  /**
   * Ein Satz aus den Bausteinen einer Gruppe – [Prädikat, Nachsatz]. Zwei Verben, von denen das erste schon aufzählt
   * („hatte A und B“), ergeben sonst „… und B und trug C“; dann wird das zweite ein eigener Satz: „Zudem trug sie C.“
   */
  function satzteile(preds) {
    const g = gruppen(preds);
    if (g.length === 2 && g[0].r.length > 1) return [praed(g[0]), g[1]];
    return [joinUnd(g.map(praed)), null];
  }
  /** Verhalten der geschädigten Person als Sätze (ohne Subjekt) – je Gruppe einer, der Gesamteindruck zuletzt. */
  function verhSaetze(d) {
    const G = P(d, 'gs'), B = P(d, 'bs'), sel = verhOf(d), e = d.ein || {}, out = [];
    for (const [gr, items] of VERH) {
      const an = items.filter(([k]) => sel.has(k)), nom = an.filter(([k]) => VERH_NOM[k]).map(([k]) => VERH_NOM[k]);
      const pr = an.filter(([k]) => !VERH_NOM[k]).map(x => x[2](G, B));
      if (nom.length) out.push({ nom: nom.map(x => x[0]), pl: nom.length > 1 || nom.some(x => x[1]) });
      if (pr.length) out.push({ lead: VERH_LEAD[gr] || '', teile: satzteile(pr) });
    }
    const frei = ohnePunkt(e.wirkText);
    const wirk = WIRKT.filter(([k]) => arr(e.wirk).includes(k)).map(x => x[1]);
    return { saetze: out, frei, wirk };
  }
  /** 2 Eintreffsituation: Ankunft und Zutritt · Verhalten und Verletzungen der geschädigten Person · Tatort, Personen, Zustand */
  function eintreffen(d) {
    const G = P(d, 'gs'), B = P(d, 'bs'), e = d.ein || {}, N = namen(d), t1 = [], t2 = [], t3 = [];
    let zuletzt = '';
    // Ankunft und Zutritt
    if (!d.mitEs && (e.erw === 'tuer' || e.erw === 'haus')) { const w = e.erwVon || 'gs'; t1.push(`Bei unserem Eintreffen erwartete uns ${N.nom(w)} ${e.erw === 'tuer' ? 'an der Wohnungstür' : 'vor dem Wohnhaus'}.`); zuletzt = w; }
    const oe = e.oeff, zu = zutrittOf(d);
    if (oe === 'offen') t1.push('Die Wohnungstür stand offen.');
    else if (oe === 'kind') t1.push(`Ein Kind öffnete die Wohnungstür${zu === 'kind' ? ' und ließ die Beamten in die Wohnung' : ''}.`); // alte Vorgänge
    else if (oe && zu === oe) { t1.push(`${N.Nom(oe)} öffnete die Wohnungstür und gewährte den Beamten Zutritt zur Wohnung.`); zuletzt = oe; }
    else {
      if (oe) { t1.push(`${N.Nom(oe)} öffnete die Wohnungstür.`); zuletzt = oe; }
      if (zu && zu !== 'gefahr' && zu !== 'kind') { t1.push(`${N.Nom(zu)} gewährte den Beamten Zutritt zur Wohnung.`); zuletzt = zu; }
    }
    if (zu === 'gefahr') { t1.push('Die Beamten betraten die Wohnung zur Gefahrenabwehr, da anzunehmen war, dass sich darin eine verletzte Person aufhielt.'); zuletzt = ''; }
    // Verhalten der geschädigten Person – erst, woran man es sieht, dann der Eindruck (neuer Absatz: mit Rolle, nicht „Sie“)
    zuletzt = '';
    const V = verhSaetze(d), subj = () => { const s = zuletzt === 'gs' ? G.Er : N.Nom('gs'); zuletzt = 'gs'; return s; };
    // Der erste Satz beginnt mit der Person, die weiteren mit der Einleitung ihrer Gruppe oder einem wechselnden Verbindungswort
    let nV = 0, ci = 0;
    const verb = () => VERBINDER[ci++ % VERBINDER.length];
    const satzV = (lead, p) => {
      if (!nV++) return `${subj()} ${p}.`;
      const i = p.indexOf(' '); zuletzt = 'gs';
      return `${lead || verb()} ${i < 0 ? p : p.slice(0, i)} ${G.er}${i < 0 ? '' : ' ' + p.slice(i + 1)}.`;
    };
    for (const x of V.saetze) {
      if (x.nom) { t2.push(nV++ ? `Äußerlich ${x.pl ? 'fielen' : 'fiel'} ${joinUnd(x.nom)} auf.` : `Bei ${N.genannt('gs') ? G.dat : G.datN} ${x.pl ? 'fielen' : 'fiel'} äußerlich ${joinUnd(x.nom)} auf.`); N.merke('gs'); zuletzt = 'gs'; continue; }
      const [p, z] = x.teile; t2.push(satzV(x.lead, p));
      if (z) t2.push(`${verb()} ${z.v} ${G.er}${z.r.length ? ' ' + joinUnd(z.r) : ''}.`);
    }
    if (V.frei) t2.push(/^[A-ZÄÖÜ]/.test(V.frei) ? `${V.frei}.` : satzV('', V.frei));
    if (V.wirk.length) t2.push(nV ? `Insgesamt wirkte ${G.er} ${joinUnd(V.wirk)}.` : `${subj()} wirkte ${joinUnd(V.wirk)}.`);
    if (has(e.sicht)) t2.push(`Bereits beim Eintreffen war bei ${zuletzt === 'gs' ? G.ihm : G.dat} erkennbar: ${ohnePunkt(e.sicht)}.`); // alte Vorgänge
    // Verletzungen – nur, wenn sie nicht schon in einem anderen Abschnitt stehen
    const C = SCH();
    if (C && !verlWo(d) && ['nein', 'schmerz', 'ja'].includes(getPath(d, 'gs.verl'))) { const v = C.verletzungText(alsSch(d), 0, zuletzt === 'gs'); if (v) { t2.push(v); N.merke('gs'); zuletzt = 'gs'; } }
    // Tatort, wer sonst da war, Zustand der Wohnung
    const ort = tatort(d, N);
    if (ort) t3.push(ort);
    if (e.bsDa === 'weg') t3.push(`${N.Nom('bs')} war zum Zeitpunkt der Sachverhaltsaufnahme nicht mehr vor Ort. Auf Nachfrage gab ${N.nom('gs')} an, dass ${B.nom} die Wohnung vor dem Eintreffen der Beamten verlassen habe.`);
    else if (e.bsDa === 'da') t3.push(`${N.Nom('bs')} war zum Zeitpunkt der Sachverhaltsaufnahme ebenfalls in der Wohnung und wurde dort getrennt von ${G.dat} zum Sachverhalt befragt.`);
    const kt = kinderText(d), wt = weitereText(d);
    if (kt) t3.push(kt);
    if (wt) t3.push(wt);
    t3.push(...zustandSaetze(d));
    return [t1.join(' '), t2.join(' '), t3.join(' ')].filter(Boolean).join('\n');
  }
  /** „Bei dem Tatort handelt es sich um die Wohnung der Familie Müller im 2. Obergeschoss links. Sie befindet sich in …“ */
  function tatort(d, N) {
    const a = adrOf(d), w = wOf(d), g = gebOf(w), t = teilOf(w), fam = famOf(d), G = P(d, 'gs');
    if (!has(a.strasse) && !has(a.ort) && !g && !fam) return '';
    const wem = fam ? `der Familie ${fam}` : G.nn ? G.genN : 'der Familie [Name]';
    if (g && g[2]) { // Wohnung in einem Haus mit mehreren Parteien
      const wo = g[0] === 'gu' ? 'die Wohnräume' : 'die Wohnung';
      return `Bei dem Tatort handelt es sich um ${wo} ${wem}${lageText(w)}. ${g[0] === 'gu' ? 'Diese befinden' : 'Diese befindet'} sich in ${g[4]} an der Anschrift ${adrText(a)}.`;
    }
    if (g) return `Bei dem Tatort handelt es sich um das Wohnhaus ${wem}, ${t ? t[4] : g[5]} an der Anschrift ${adrText(a)}.`;
    return `Bei dem Tatort handelt es sich um die Wohnung ${wem} an der Anschrift ${adrText(a)}.`;
  }
  /**
   * Örtlichkeit der Wohnungsverweisung: die Wohnung, das Gebäude, das Grundstück und die unmittelbare Umgebung –
   * „die Wohnung im 2. Obergeschoss links sowie das Mehrfamilienhaus Am Bach 36 in 33829 Borgholzhausen einschließlich …“
   */
  function oertlichkeit(d) {
    const a = adrOf(d), w = wOf(d), g = gebOf(w), t = teilOf(w), rest = 'einschließlich des Grundstücks und der unmittelbaren Umgebung';
    if (g && g[2]) return `${g[0] === 'gu' ? 'die Wohnräume' : 'die Wohnung'}${lageText(w)} sowie ${g[3]} ${adrKurz(a)} ${rest}`;
    if (g) return `${t ? t[2] : g[3]} ${adrKurz(a)} ${rest}`;
    return `die Wohnung und das Gebäude ${adrKurz(a)} ${rest}`;
  }
  function zustandSaetze(d) {
    const o = d.ort || {}, t = [], sk = SKALA.find(x => x[0] === skalaOf(d));
    if (sk) t.push(`Die Wohnung wirkte ${sk[2]}.`);
    const au = AUFF.filter(([k]) => arr(o.auff).includes(k));
    if (au.length) t.push(`Auffällig ${au.length === 1 && !au[0][3] ? 'war' : 'waren'} ${joinUnd(au.map(x => x[2]))}.`);
    const sp = SPUREN.filter(([k]) => arr(o.spuren).includes(k)).map(x => x[2]);
    if (sp.length) t.push(`Es waren Spuren einer Auseinandersetzung erkennbar: ${joinUnd(sp)}.`);
    else if (o.keineSpuren) t.push('Spuren einer Auseinandersetzung waren nicht erkennbar.');
    if (has(o.text)) t.push(frei(ohnePunkt(o.text) + '.'));
    return t;
  }

  /** 4 Maßnahmen gegenüber der geschädigten Person – Hinweise, dann Strafantrag und Aussagebereitschaft */
  function opferText(d) {
    const G = P(d, 'gs'), B = P(d, 'bs'), h = arr(getPath(d, 'gsm.h')), t = [], wv = ['wvrv', 'rv'].includes(wvArt(d));
    const erst = () => (t.length ? G.ihm : G.datN), Erst = () => (t.length ? G.Er : G.NomN);
    if (h.includes('erl')) t.push(`${cap(erst())} wurde das Vorgehen der Polizei bei der Annahme einer häuslichen Gewalt erläutert.`);
    if (h.includes('schutz')) t.push(`Die Möglichkeit der Beantragung einer Schutzanordnung nach dem Gewaltschutzgesetz bei dem zuständigen Amtsgericht wurde ${erst()} eröffnet.`);
    if (h.includes('verl') && wv) t.push(`${G.Er} wurde darauf hingewiesen, dass ein solcher Antrag während der Dauer des Rückkehrverbots dieses bis zur gerichtlichen Entscheidung verlängern kann.`);
    const hilfe = h.includes('hilfe'), rueck = h.includes('rueck') && wv;
    const zudem = t.length ? `Zudem wurden ${G.ihm}` : `${G.DatN} wurden`;
    if (hilfe && rueck) t.push(`${zudem} Hilfsangebote von Opferschutzstellen wie z. B. dem Hilfetelefon aufgezeigt sowie Handlungsempfehlungen gegeben, sollte ${B.nom} trotz Rückkehrverbot die gemeinsame Wohnung aufsuchen.`);
    else if (hilfe) t.push(`${zudem} Hilfsangebote von Opferschutzstellen wie z. B. dem Hilfetelefon aufgezeigt.`);
    else if (rueck) t.push(`${Erst()} erhielt Handlungsempfehlungen für den Fall, dass ${B.nom} trotz Rückkehrverbot die gemeinsame Wohnung aufsucht.`);
    if (h.includes('daten')) t.push(`${Erst()} willigte ein, dass ${poss(G, 'e')} Kontaktdaten an eine Beratungsstelle weitergegeben werden.`);
    if (has(getPath(d, 'gsm.text'))) t.push(frei(ohnePunkt(getPath(d, 'gsm.text')) + '.'));
    // Strafantrag (nur, wenn er nicht schon in der Schilderung steht) und Aussagebereitschaft
    const C = SCH();
    if (C && !saWo(d) && getPath(d, 'gs.sa')) { const s = C.strafantragText(alsSch(d), 0, t.length > 0); if (s) t.push(s); }
    const au = getPath(d, 'gs.aussage'), wer = t.length ? G.er : G.nomN;
    if (au === 'ja') t.push(`Auf Nachfrage bekundete ${wer} ${poss(G, 'e')} Aussagebereitschaft und erklärte, auch vor Gericht gegen ${B.akk} aussagen zu wollen.`);
    else if (au === 'nein') t.push(`Auf Nachfrage erklärte ${wer}, vor Gericht nicht gegen ${B.akk} aussagen zu wollen; eine Aussagebereitschaft besteht derzeit nicht.`);
    else if (au === 'offen') t.push(`Ob ${wer} vor Gericht gegen ${B.akk} aussagen wird, ließ ${G.er} auf Nachfrage offen.`);
    return fluss(t).join(' ');
  }

  /** 5 Maßnahmen gegenüber der beschuldigten Person (nach der Vorlage) */
  function taeterText(d) {
    const G = P(d, 'gs'), B = P(d, 'bs'), m = d.bsm || {}, t = [], art = wvArt(d);
    const dauerTxt = dauer(d) === 'kuerzer' ? `ein Rückkehrverbot bis einschließlich ${has(m.ende) ? fmtDatum(m.ende) : '[Datum]'}` : 'ein 14-tägiges Rückkehrverbot';
    if (m.erkl) t.push(`Das polizeiliche Handeln bei der Annahme einer häuslichen Gewalt wurde ${B.datN} zuvor erklärt.`);
    let genannt = !!m.erkl;
    const Wer = () => { const s = genannt ? B.Er : B.NomN; genannt = true; return s; };
    if (art === 'wvrv') {
      const reakt = m.reakt === 'halten' ? ' und gab an, die Maßnahmen verstanden zu haben und sich an das Rückkehrverbot halten zu wollen' : m.reakt === 'verstanden' ? ' und gab an, die Maßnahmen verstanden zu haben' : m.reakt === 'widerspruch' ? ' und widersprach den Maßnahmen' : '';
      t.push(`${Wer()} erhielt eine Wohnungsverweisung und ${dauerTxt} (§ 34a PolG NRW)${reakt}.`);
    } else if (art === 'rv') {
      t.push(`Gegen ${genannt ? B.ihn : B.akkN} wurde ${dauerTxt} angeordnet (§ 34a PolG NRW).`); genannt = true;
      if (m.bekannt === 'tel') t.push(`Das Rückkehrverbot wurde ${B.ihm} telefonisch bekanntgegeben.`);
      else if (m.bekannt === 'pers') t.push(`Das Rückkehrverbot wurde ${B.ihm} persönlich bekanntgegeben.`);
      else if (m.bekannt === 'nein') t.push(`Das Rückkehrverbot konnte ${B.ihm} noch nicht bekanntgegeben werden.`);
    } else if (art === 'keine') {
      t.push(`Von einer Wohnungsverweisung mit Rückkehrverbot wurde abgesehen${has(m.keinGrund) ? ', weil ' + ohnePunkt(m.keinGrund) : ''}.`);
    }
    if (art === 'wvrv' || art === 'rv') {
      if (has(m.reaktText)) t.push(`${B.Er} äußerte, ${ohnePunkt(m.reaktText)}.`);
      const inh = INHALT.filter(([k]) => arr(m.inh).includes(k)).map(x => (x[0] === 'ort' ? `der Beschreibung der Örtlichkeit (${oertlichkeit(d)})` : x[2]));
      if (inh.length) {
        const wie = art === 'rv' && m.bekannt === 'tel' ? 'telefonisch' : 'mündlich';
        const liste = inh.length === 1 ? inh[0] : inh.slice(0, -1).join(', ') + ' sowie mit ' + inh[inh.length - 1];
        t.push(`Die benannten Anordnungen erfolgten ${wie}, mit ${liste}.`);
      }
      if (has(m.zg)) t.push(`Die Androhung eines Zwangsgeldes i. H. v. ${fmtEuro(m.zg)} ist erfolgt.`);
      if (m.gegenst) t.push(`${B.Dat} wurde die Gelegenheit gegeben, dringend benötigte Gegenstände des persönlichen Bedarfs mitzunehmen${m.gegenstNutz === 'ja' ? `, wovon ${B.er} Gebrauch machte` : m.gegenstNutz === 'nein' ? `; davon machte ${B.er} keinen Gebrauch` : ''}.`);
      // Schlüssel
      if (m.schl) {
        t.push(`Zudem wurde ${B.nom} dazu aufgefordert, den eigenen Wohnungsschlüssel auszuhändigen.`);
        if (m.schl === 'mit') t.push(`${B.Er} führte einen Schlüssel für die gemeinsame Wohnung mit sich. Der Schlüssel wurde an ${G.akk} übergeben.`);
        else if (m.schl === 'ohne') {
          if (m.durchs) t.push(`${B.Er} gab an, keinen mitzuführen. Daraufhin wurde ${B.er} ${has(m.durchsVon) ? 'von ' + str(m.durchsVon) + ' ' : ''}mit ${poss(B, 'er')} Zustimmung nach dem Schlüssel durchsucht${m.gefunden === 'ja' ? '. Dabei wurde ein Schlüssel aufgefunden und an ' + G.akk + ' übergeben' : '. Ein Schlüssel wurde dabei nicht aufgefunden'}.`);
          else t.push(`${B.Er} gab an, keinen Schlüssel mit sich zu führen.`);
        }
      }
      // Aufenthalt / Zustellung
      if (m.auf === 'anschrift') t.push(`${B.Er} gab gegenüber den Beamten an, sich für den Zeitraum des Rückkehrverbots an folgender Anschrift aufzuhalten: ${adrText(m.aufAdr && typeof m.aufAdr === 'object' ? m.aufAdr : adrAlt(m.aufStr, m.aufPlz), false)}.`);
      else if (m.auf === 'zbv') t.push(`${B.Er} benannte als zustellungsbevollmächtigte Person ${str(m.zbv) || '[Name, Anschrift]'}.`);
      else if (m.auf === 'keine') t.push(`${B.Er} gab gegenüber den Beamten nicht an, wo ${B.er} sich für die Zeit der Wohnungsverweisung aufhalten werde. Eine zustellungsbevollmächtigte Person wurde nicht benannt, sodass ${B.dat} mitgeteilt wurde, dass ein ausgefertigtes Exemplar der schriftlichen Bestätigung der mündlichen Polizeiverfügung ${has(m.wache) ? 'in ' + str(m.wache) : 'in [Dienststelle]'} hinterlegt wird.`);
    }
    if (has(m.text)) t.push(frei(ohnePunkt(m.text) + '.'));
    return fluss(t).join(' ');
  }

  /* ======================= 6 Gefahrenprognose ======================= */
  const pgOf = d => (d && d.prog && typeof d.prog === 'object' ? d.prog : {});
  const pf = d => new Set(arr(pgOf(d).f));
  const pa = (d, k) => new Set(arr(pgOf(d)[k]));
  const zuDat = X => (X.dat.startsWith('der ') ? 'zur ' : 'zum ') + X.dat.slice(4); // „zur Geschädigten“, „zum Geschädigten“
  const aatText = v => { const s = str(v), n = Number(s.replace(',', '.')); return s && Number.isFinite(n) ? n.toFixed(2).replace('.', ',') : s; };
  /** Was die Schilderungen zur beschuldigten Person wissen (Alkohol, Drogen, Werte) – über den Vorgang übernommen. */
  const exEin = d => { const x = getPath(d, 'ext.ein'); return x && typeof x === 'object' ? { alk: !!x.alk, drog: !!x.drog, aat: str(x.aat), stoffe: arr(x.stoffe), aus: str(x.aus) || 'Schilderungen' } : null; };
  /** Kinder, über die die beschuldigte Person die Nähe suchen wird: gemeinsame und eigene. */
  const kinderNaehe = d => { const K = kinderOf(d); return { gem: K.filter(k => vonKey(k) === 'beide'), bs: K.filter(k => vonKey(k) === 'bs') }; };
  const kindArt = L => { const g = L.map(k => k.g), pl = L.length > 1; return g.every(x => x === 'w') ? (pl ? 'Töchter' : 'Tochter') : g.every(x => x === 'm') ? (pl ? 'Söhne' : 'Sohn') : (pl ? 'Kinder' : 'Kind'); };
  const kindAkkGem = L => { const a = kindArt(L); return L.length > 1 ? `die gemeinsamen ${a}` : a === 'Sohn' ? 'den gemeinsamen Sohn' : a === 'Tochter' ? 'die gemeinsame Tochter' : 'das gemeinsame Kind'; };
  const kindDatPoss = (X, L) => { const a = kindArt(L); if (L.length > 1) return `${poss(X, 'en')} ${{ Kinder: 'Kindern', Söhne: 'Söhnen', Töchter: 'Töchtern' }[a]}`; return a === 'Tochter' ? `${poss(X, 'er')} Tochter` : `${poss(X, 'em')} ${a}`; };
  /** Mit Artikel: „den Kindern“, „der Tochter“ (Dativ) bzw. „die Kinder“, „den Sohn“ (Akkusativ). */
  const kindDat = L => { const a = kindArt(L); return L.length > 1 ? `den ${{ Kinder: 'Kindern', Söhne: 'Söhnen', Töchter: 'Töchtern' }[a]}` : a === 'Tochter' ? 'der Tochter' : `dem ${a}`; };
  const kindAkk = L => { const a = kindArt(L); return L.length > 1 ? `die ${a}` : a === 'Tochter' ? 'die Tochter' : a === 'Sohn' ? 'den Sohn' : 'das Kind'; };
  /** „Lena (7 Jahre) und Tim (4 Jahre)“ – ohne Vornamen „im Alter von 7 und 4 Jahren“. */
  function kinderKurz(L) {
    if (L.every(k => has(k.vorname))) return joinUnd(L.map(k => { const a = alterText(k.alter); return a ? `${str(k.vorname)} (${a})` : str(k.vorname); }));
    const al = L.map(k => alterText(k.alter));
    if (al.every(a => /Jahre?$/.test(a))) return `im Alter von ${joinUnd(al.map(a => a.replace(/ Jahre?$/, '')))} ${L.length > 1 || al[0] !== '1 Jahr' ? 'Jahren' : 'Jahr'}`;
    return '';
  }
  /** Räumliche Nähe: warum die beschuldigte Person die Nähe zur geschädigten Person suchen wird. */
  function naeheText(d) {
    const G = P(d, 'gs'), B = P(d, 'bs'), f = pf(d), t = [], { gem, bs } = kinderNaehe(d), beide = `${G.Nom} und ${B.nom}`;
    const bz = [f.has('ehe') ? 'sind miteinander verheiratet' : f.has('paar') ? 'führen eine Beziehung' : '', f.has('haushalt') ? 'leben in einem gemeinsamen Hausstand' : ''].filter(Boolean);
    if (bz.length) t.push(`${beide} ${joinUnd(bz)}.`);
    const kin = f.has('kinder') && (gem.length > 0 || bs.length > 0);
    if (kin && gem.length) {
      const k = kinderKurz(gem), a = kindArt(gem);
      t.push(`${bz.length ? 'Sie haben' : beide + ' haben'} ${kindAkkGem(gem)}${k ? ' ' + k : ''}. Schon wegen ${gem.length > 1 ? 'der Kinder' : a === 'Tochter' ? 'der Tochter' : a === 'Sohn' ? 'des Sohnes' : 'des Kindes'} sind weitere Begegnungen unvermeidlich.`);
    }
    if (kin && bs.length) { const k = kinderKurz(bs); t.push(`${t.length ? 'Zudem wird' : 'Es ist zu erwarten, dass'} ${B.nom} den Kontakt zu ${kindDatPoss(B, bs)}${k ? ' ' + k : ''} ${t.length ? 'suchen.' : 'suchen wird.'}`); }
    // gleich nach „Die Geschädigte und der Beschuldigte …“ nicht noch einmal mit „Die Geschädigte“ beginnen
    if (f.has('trennung')) t.push(`${t.length && t[t.length - 1].startsWith(G.Nom + ' ') ? `Allerdings beabsichtigt ${G.nom}` : `${G.Nom} beabsichtigt`}, sich von ${B.dat} zu trennen. In Trennungssituationen steigt erfahrungsgemäß das Risiko weiterer Gewalt.`);
    if (f.has('eigentum')) t.push(`Persönliche Gegenstände ${B.gen} befinden sich weiterhin in der Wohnung.`);
    if (f.has('unterkunft')) t.push(`Eine andere Unterkunft konnte ${B.nom} nicht benennen.`);
    if (f.has('schluessel')) t.push(`Ein Wohnungsschlüssel ${B.gen} konnte nicht sichergestellt werden.`);
    if (f.has('umfeld')) t.push(`${bz.length || kin ? 'Beide bewegen' : beide + ' bewegen'} sich zudem im selben familiären und sozialen Umfeld.`);
    if (f.has('rueckkehr')) t.push(`${B.Nom} kündigte an, in die Wohnung zurückzukehren.`);
    if (!t.length) return '';
    t.push(`Es ist daher davon auszugehen, dass ${B.nom} die räumliche Nähe ${zuDat(G)}${kin ? ' und ' + kindDat([...gem, ...bs]) : ''} suchen wird.`);
    return fluss(t).join(' ');
  }
  /** Gleichgelagerte Sachverhalte zu Lasten der geschädigten Person (Auskunftssysteme, Angaben) und frühere Schutzmaßnahmen. */
  function vorText(d) {
    const G = P(d, 'gs'), B = P(d, 'bs'), p = pgOf(d), f = pf(d), q = pa(d, 'vq'), t = [];
    if (p.vor === 'ja') {
      const quelle = q.has('poliz') && q.has('angaben') ? `Ausweislich der polizeilichen Auskunftssysteme und nach Angaben ${G.gen}` : q.has('poliz') ? 'Ausweislich der polizeilichen Auskunftssysteme' : q.has('angaben') ? `Nach Angaben ${G.gen}` : '';
      const wie = p.vh === 'einmal' ? 'einmal zu einem gleichgelagerten Sachverhalt' : p.vh === 'mehrfach' ? 'wiederholt zu gleichgelagerten Sachverhalten' : 'zu gleichgelagerten Sachverhalten';
      const lasten = q.has('angaben') ? `zu ${poss(G, 'en')} Lasten` : `zu Lasten ${G.gen}`;
      t.push(`${quelle ? quelle + ' kam es bereits' : 'Bereits in der Vergangenheit kam es'} ${wie} ${lasten}, ausgehend von ${B.dat}.`);
      if (f.has('zunahme')) t.push(`Die Übergriffe haben ${q.has('angaben') ? '' : `nach Angaben ${G.gen} `}zuletzt an Häufigkeit und Intensität zugenommen.`);
    } else if (p.vor === 'nein') {
      if (q.has('poliz') && !q.has('angaben')) t.push(`Den polizeilichen Auskunftssystemen sind bislang keine gleichgelagerten Sachverhalte zu Lasten ${G.gen} zu entnehmen.`);
      else if (q.has('angaben') && !q.has('poliz')) t.push(`Nach Angaben ${G.gen} kam es bislang nicht zu gleichgelagerten Sachverhalten.`);
      else t.push(`Gleichgelagerte Sachverhalte zu Lasten ${G.gen} sind bislang weder aus den polizeilichen Auskunftssystemen noch aus ${poss(G, 'en')} eigenen Angaben bekannt.`);
    }
    if (f.has('frueherWv')) t.push(`Gegen ${B.akk} wurde bereits früher ein Rückkehrverbot ausgesprochen.`);
    if (f.has('verstoss')) t.push(f.has('frueherWv') ? `Zudem hat ${B.er} schon gegen ein Rückkehrverbot oder eine gerichtliche Schutzanordnung verstoßen.` : `${B.Nom} hat bereits früher gegen ein Rückkehrverbot oder eine gerichtliche Schutzanordnung verstoßen.`);
    if (f.has('schutzanordnung')) t.push(`Zugunsten ${G.gen} besteht bereits eine gerichtliche Schutzanordnung nach dem Gewaltschutzgesetz, die ${B.akk} nicht von der erneuten Tat abhielt.`);
    if (has(p.vText)) t.push(frei(ohnePunkt(p.vText) + '.'));
    return fluss(t).join(' ');
  }
  /** Der Rückschluss „Gewalt als legitimes Mittel“ folgt aus Uneinsichtigkeit bzw. fehlendem Bezug (abwählbar). */
  const legitim = d => { const f = pf(d); return (f.has('uneinsichtig') || f.has('bezug') || f.has('legitim')) && !pgOf(d).legitimAus; };
  /** Gewaltbereitschaft: eigene Worte für diesen Einsatz, Merkmale der Tat und das Verhalten danach. */
  function gewaltText(d) {
    const G = P(d, 'gs'), B = P(d, 'bs'), p = pgOf(d), f = pf(d), t = [];
    const frei = ohnePunkt(p.gew);
    if (frei) t.push(`Die Gewaltbereitschaft ${B.gen} zeigte sich im vorliegenden Fall deutlich: ${cap(frei)}.`);
    if (f.has('intensitaet')) t.push(`Auf eine erhebliche Gewaltbereitschaft lassen ${frei ? 'auch ' : ''}die Intensität des Angriffs und das Verletzungsbild schließen.`);
    if (f.has('hals')) t.push(`Der Angriff richtete sich gegen den Hals ${G.gen}. Ein solcher Angriff kann lebensbedrohlich sein und kennzeichnet eine besondere Gefährlichkeit.`);
    if (f.has('waffe')) t.push(`Bei der Tat setzte ${B.nom} einen gefährlichen Gegenstand ein.`);
    // Sachschäden und Kinder vor der Drohung – danach geht es mit „Er“ weiter, statt zweimal „Der Beschuldigte“
    if (f.has('kinderAnw') && kinderN(d)) t.push(`Selbst die Anwesenheit der Kinder hielt ${B.akk} nicht von der Tat ab, was ${poss(B, 'e')} Skrupellosigkeit unterstreicht.`);
    if (f.has('wohnung')) { const sp = SPUREN.filter(([k]) => arr(getPath(d, 'ort.spuren')).includes(k)).map(x => x[2]); t.push(`Von einer erheblichen Aggression zeugen zudem die Sachschäden in der Wohnung${sp.length ? ` (${joinUnd(sp)})` : ''}.`); }
    if (f.has('drohung') && f.has('tod')) t.push(`${B.Nom} kündigte ${G.dat} weitere Gewalt an und drohte sogar mit dem Tod.`);
    else if (f.has('drohung')) t.push(`${B.Nom} drohte ${G.dat} weitere Gewalt an.`);
    else if (f.has('tod')) t.push(`${B.Nom} drohte ${G.dat} mit dem Tod.`);
    // Verhalten nach der Tat – stand die beschuldigte Person schon im Satz davor vorn, geht es mit dem Pronomen weiter
    let er = t.length > 0 && t[t.length - 1].startsWith(B.Nom + ' '); const Wer = () => { const s = er ? B.Er : B.Nom; er = true; return s; };
    const zeigte = [f.has('uneinsichtig') ? 'uneinsichtig' : '', f.has('aggressiv') ? 'aggressiv' : ''].filter(Boolean);
    if (zeigte.length) t.push(`${Wer()} zeigte sich gegenüber den eingesetzten Beamten ${joinUnd(zeigte)}.`);
    const tat = [f.has('herunter') ? 'spielte das Geschehen herunter' : '', f.has('schuld') ? `sah die Schuld bei ${G.dat}` : ''].filter(Boolean);
    if (tat.length) t.push(`${Wer()} ${joinUnd(tat)}.`);
    if (f.has('bezug')) { t.push(`${B.Dat} fehlen erkennbar der Bezug zum eigenen Fehlverhalten und das Einsichtsvermögen in das Unrecht ${poss(B, 'es')} Handelns.`); er = true; }
    if (f.has('kontrolle')) t.push(`Nach Angaben ${G.gen} zeigt ${er ? B.er + ' zudem' : B.nom} ein ausgeprägtes Eifersuchts- und Kontrollverhalten.`);
    if (legitim(d)) t.push(`Vor diesem Hintergrund muss davon ausgegangen werden, dass der Einsatz von Gewalt für ${B.akk} ein legitimes Mittel darstellt, ${f.has('kontrolle') ? `um ${G.dat} aufzuzeigen, wie ${G.er} zu leben hat` : `um ${poss(B, 'e')} Interessen gegenüber ${G.dat} durchzusetzen`}.`);
    return fluss(t).join(' ');
  }
  /** Alkohol, Drogen und Geld: Einfluss zur Tatzeit, Hinweise auf ein Problem, Wirkung (Enthemmung, synthetische Drogen), Engpässe. */
  function rauschText(d) {
    const G = P(d, 'gs'), B = P(d, 'bs'), p = pgOf(d), rz = pa(d, 'rz'), rp = pa(d, 'rp'), st = pa(d, 'st'), sy = pa(d, 'sy'), ex = exEin(d), t = [];
    const drogen = rz.has('drog') || rp.has('btm');
    if (rz.size) {
      const dw = st.has('synth') && !st.has('gras') ? 'synthetischen Drogen' : st.has('gras') && !st.has('synth') ? 'Cannabis' : 'Betäubungsmitteln';
      const was = [rz.has('alk') ? `Alkohol${ex && ex.alk && ex.aat ? ` (Atemalkoholwert ${aatText(ex.aat)} mg/l)` : ''}` : '', rz.has('drog') ? dw : ''].filter(Boolean);
      t.push(`${B.Nom} stand zur Tatzeit unter dem Einfluss von ${joinUnd(was)}.`);
      if (rz.has('drog') && ex && ex.drog && ex.stoffe.length) t.push(`Ein Drogenvortest verlief positiv auf ${joinUnd(ex.stoffe.map(s => STOFF_N[s] || s))}.`);
    }
    const items = [];
    if (rp.has('alk')) items.push('einen problematischen Alkoholkonsum');
    if (rp.has('btm')) { if (st.has('gras')) items.push('einen regelmäßigen Cannabiskonsum'); if (st.has('synth')) items.push('den Konsum synthetischer Drogen'); if (!st.has('gras') && !st.has('synth')) items.push('den Konsum von Betäubungsmitteln'); }
    if (items.length) {
      const rq = pa(d, 'rq'), Q = [rq.has('angaben') ? `den Angaben ${G.gen}` : '', rq.has('eigene') ? `${poss(B, 'en')} eigenen Angaben` : '', rq.has('wohnung') ? 'den Feststellungen in der Wohnung' : '', rq.has('poliz') ? 'polizeilichen Erkenntnissen' : ''].filter(Boolean);
      const nach = Q.length === 1 && rq.has('angaben') ? `Nach Angaben ${G.gen}` : Q.length === 1 && rq.has('eigene') ? `Nach eigenen Angaben ${B.gen}` : `Nach ${joinUnd(Q)}`;
      t.push(`${Q.length ? `${nach} bestehen bei ${Q.length === 1 && rq.has('eigene') ? B.ihm : B.dat}` : `Bei ${rz.size ? B.ihm : B.dat} bestehen${rz.size ? ' zudem' : ''}`} Hinweise auf ${joinUnd(items)}.`);
    }
    if (rz.has('alk') || rp.has('alk')) {
      t.push('Alkohol wirkt enthemmend, senkt die Hemmschwelle zur Gewaltanwendung und mindert die Fähigkeit, das eigene Verhalten zu steuern.');
      t.push(rp.has('alk') ? `Angesichts der Hinweise auf einen problematischen Alkoholkonsum ist damit zu rechnen, dass ${B.nom} auch künftig alkoholisiert und damit enthemmt auf ${G.akk} trifft.` : 'Unter Alkoholeinfluss ist daher mit einer erneuten Eskalation zu rechnen.');
    }
    if (drogen && st.has('gras')) t.push('Bei regelmäßigem Cannabiskonsum gehen Konsumpausen erfahrungsgemäß mit Gereiztheit und innerer Unruhe einher.');
    if (drogen && st.has('synth')) {
      const g = PG_SY.filter(([k]) => sy.has(k)).map(x => x[2]);
      if (g.length) t.push(`Synthetische Drogen ${joinUnd(g)}. Der Konsum wirkt sich daher gefährdungsverschärfend aus.`);
      else t.push('Der Konsum synthetischer Drogen wirkt sich zusätzlich gefährdungsverschärfend aus.');
      if (has(p.syText)) t.push(frei(ohnePunkt(p.syText) + '.'));
    }
    if (p.geld === 'ja') {
      const gw = pa(d, 'gw'), n = [gw.has('arbeit') ? 'Arbeitslosigkeit' : '', gw.has('schulden') ? 'Schulden' : '', gw.has('miete') ? 'Miet- oder Energierückstände' : ''].filter(Boolean);
      t.push(`${gw.has('angaben') ? `Nach Angaben ${G.gen} bestehen im Haushalt` : 'Im Haushalt bestehen erkennbar'} finanzielle Engpässe${n.length ? ` (${n.join(', ')})` : ''}.`);
      if (has(p.gText)) t.push(frei(ohnePunkt(p.gText) + '.'));
      const sucht = [rp.has('alk') ? 'Alkohol' : '', rp.has('btm') ? 'Betäubungsmitteln' : ''].filter(Boolean);
      t.push(sucht.length ? `Der Konsum von ${joinUnd(sucht)} belastet die knappen Mittel zusätzlich. Dies führt erfahrungsgemäß zu Verunsicherung und Reibereien zwischen den Beteiligten, die weitere Auseinandersetzungen begünstigen.` : 'Finanzielle Engpässe führen erfahrungsgemäß zu Verunsicherung und Reibereien zwischen den Beteiligten, die weitere Auseinandersetzungen begünstigen.');
    }
    return fluss(t).join(' ');
  }
  /** Lage der geschädigten Person: Unterlegenheit, Einschränkung, Belastung, Angst, Abhängigkeit. */
  function gsLageText(d) {
    const G = P(d, 'gs'), B = P(d, 'bs'), p = pgOf(d), f = pf(d), t = [];
    if (f.has('unterlegen')) {
      const ug = pa(d, 'ug'), pr = PG_UG.filter(([k, , fn]) => fn && ug.has(k)).map(x => x[2](G, B));
      const wod = 'wodurch eine besondere Empfindlichkeit gegenüber Angriffssituationen und eine eingeschränkte Fähigkeit, sich gegen Angriffe zu verteidigen, angenommen wird';
      t.push(pr.length ? `${G.Nom} ${zusammen(pr)}. ${G.Er} ist ${B.dat} damit körperlich deutlich unterlegen, ${wod}.` : `${G.Nom} ist ${B.dat} körperlich deutlich unterlegen, ${wod}.`);
      if (ug.has('kampf')) t.push(`Hinzu kommt, dass ${B.nom} Kampfsport betreibt.`);
    }
    const eh = PG_EH.filter(([k]) => pa(d, 'eh').has(k)).map(x => x[2](G)); if (has(p.ehText)) eh.push(ohnePunkt(p.ehText));
    const hin = eh.length ? joinUnd(eh) : `${poss(G, 'e')} Lebensgestaltung`;
    if (f.has('einschraenk')) t.push(`Die Handlungen ${B.gen} schränken ${G.akk} nach eigenen Angaben im Hinblick auf ${hin} maßgeblich ein${f.has('psych') ? ' und führen zu einer psychischen Belastungssituation' : ''}.`);
    else if (f.has('psych')) t.push(`Die Handlungen ${B.gen} führen nach eigenen Angaben ${G.gen} zu einer psychischen Belastungssituation.`);
    if (f.has('angstGs')) {
      const gesehen = ANGST_VERH.some(k => verhOf(d).has(k)) || arr(getPath(d, 'ein.wirk')).some(k => k === 'veraengstigt' || k === 'eingeschuechtert');
      t.push(gesehen ? `Wie bei Eintreffen der Beamten beschrieben, hat ${G.nom} erkennbar Angst vor ${B.dat} und befürchtet weitere Übergriffe.` : `${G.Nom} zeigte gegenüber den Beamten deutliche Anzeichen von Angst vor ${B.dat}. Dies spricht dafür, dass ${G.er} weitere Übergriffe befürchtet.`);
    }
    if (f.has('abhaengig')) t.push(`Wirtschaftlich ist ${G.nom} von ${B.dat} abhängig, was es ${G.ihm} erschwert, sich aus der Situation zu lösen.`);
    return fluss(t).join(' ');
  }
  /**
   * Was die Prognose trägt – in der Reihenfolge ihres Gewichts. Je Umstand: Kurzname, Nominativ für die Begründung,
   * Folie und die Eingaben, aus denen er stammt (für die Übersicht „Woraus die Begründung entsteht“).
   */
  function faktoren(d) {
    const G = P(d, 'gs'), B = P(d, 'bs'), p = pgOf(d), f = pf(d), rz = pa(d, 'rz'), rp = pa(d, 'rp'), st = pa(d, 'st'), out = [];
    const L = (list, keys) => list.filter(([k]) => keys.has(k)).map(([, l]) => (typeof l === 'function' ? l(G, B) : l));
    // keys: die Antworten (Pfad|Wert), die den Umstand tragen – daran hängen in der Übersicht die Herkünfte aus den Folien davor
    const add = (k, l, nom, fo, wo, tat, keys = []) => out.push({ k, l, nom, f: fo, wo: wo.filter(Boolean), tat: !!tat, keys: keys.filter(Boolean) });
    if (f.has('hals')) add('hals', 'Angriff gegen den Hals', 'der potenziell lebensgefährliche Angriff gegen den Hals', 'pgT', ['Angriff gegen den Hals'], true, ['prog.f|hals']);
    if (p.vor === 'ja') add('vor', 'Gleichgelagerte Sachverhalte', 'die bereits bekannten gleichgelagerten Sachverhalte', 'pgV', [...L([['poliz', 'Auskunftssysteme'], ['angaben', `Angaben ${G.gen}`]], pa(d, 'vq')), p.vh === 'mehrfach' ? 'mehrfach' : p.vh === 'einmal' ? 'einmal' : '', f.has('zunahme') ? 'zunehmend' : '']);
    const tat = PG_TAT.filter(([k]) => k !== 'hals' && f.has(k) && (k !== 'kinderAnw' || kinderN(d)));
    if (tat.length || has(p.gew)) add('tat', 'Gewaltbereitschaft', 'die im vorliegenden Fall gezeigte Gewaltbereitschaft', 'pgT', [has(p.gew) ? 'eigene Worte' : '', ...tat.map(x => x[1])], true, tat.map(x => 'prog.f|' + x[0]));
    if (f.has('verstoss') || f.has('schutzanordnung')) add('schutz', 'Frühere Schutzmaßnahmen missachtet', 'die Missachtung früherer Schutzmaßnahmen', 'pgV', L(PG_VOR, new Set(['verstoss', 'schutzanordnung'].filter(k => f.has(k)))));
    if (legitim(d)) add('einsicht', 'Fehlende Einsicht', `die fehlende Einsicht ${B.gen}`, 'pgT', L(PG_PERS, new Set(['uneinsichtig', 'bezug'].filter(k => f.has(k)))), false, ['uneinsichtig', 'bezug'].filter(k => f.has(k)).map(k => 'prog.f|' + k));
    if (f.has('kontrolle')) add('kontrolle', 'Kontrollverhalten', 'das ausgeprägte Kontrollverhalten', 'pgT', ['Eifersucht, Kontrollverhalten']);
    if (rz.has('alk') || rp.has('alk')) add('alk', 'Alkohol', 'die enthemmende Wirkung des Alkohols', 'pgR', [rz.has('alk') ? 'zur Tatzeit' : '', rp.has('alk') ? 'Hinweise auf ein Problem' : ''], false, [rz.has('alk') && 'prog.rz|alk', rp.has('alk') && 'prog.rp|alk']);
    if (rz.has('drog') || rp.has('btm')) add('btm', 'Drogen', st.has('synth') ? 'der Konsum synthetischer Drogen' : 'der Konsum von Betäubungsmitteln', 'pgR', [rz.has('drog') ? 'zur Tatzeit' : '', rp.has('btm') ? 'Hinweise auf ein Problem' : '', ...L(PG_ST, st)], false, [rz.has('drog') && 'prog.rz|drog', rp.has('btm') && 'prog.rp|btm', ...[...st].map(k => 'prog.st|' + k)]);
    if (p.geld === 'ja') add('geld', 'Finanzielle Engpässe', 'die angespannte finanzielle Lage', 'pgR', L(PG_GW, pa(d, 'gw')));
    if (f.has('unterlegen')) add('unterlegen', 'Körperliche Unterlegenheit', `die körperliche Unterlegenheit ${G.gen}`, 'pgO', L(PG_UG, pa(d, 'ug')));
    if (f.has('angstGs')) add('angst', `Angst ${G.gen}`, `die erkennbare Angst ${G.gen}`, 'pgO', ['erkennbar'], false, ['prog.f|angstGs']);
    if (f.has('einschraenk') || f.has('psych')) add('belast', 'Belastungssituation', `die Belastungssituation ${G.gen}`, 'pgO', L(PG_OPF, new Set(['einschraenk', 'psych'].filter(k => f.has(k)))));
    const n = PG_NAEHE_K.filter(k => k !== 'trennung' && f.has(k));
    if (naeheText(d) && n.length) add('naehe', 'Räumliche Nähe', 'die zu erwartende räumliche Nähe der Beteiligten', 'pgN', L(PG_NAEHE, new Set(n)), false, n.map(k => 'prog.f|' + k));
    if (f.has('trennung')) add('trennung', 'Trennungssituation', 'die Trennungssituation', 'pgN', ['Trennung beabsichtigt']);
    return out;
  }
  /** Die Begründung (Subsumtion): warum Wohnungsverweisung und Rückkehrverbot unerlässlich sind – aus allem, was erfasst ist. */
  function begruendung(d) {
    const art = wvArt(d), p = pgOf(d);
    if ((art !== 'wvrv' && art !== 'rv') || p.sub === false) return '';
    const G = P(d, 'gs'), B = P(d, 'bs'), F = faktoren(d), t = [];
    const M = art === 'wvrv' ? { nom: 'Die Wohnungsverweisung und das Rückkehrverbot', akk: 'die Wohnungsverweisung und das Rückkehrverbot', kurz: 'Die Maßnahmen verschaffen', sind: 'sind', sie: 'sie sind' } : { nom: 'Das Rückkehrverbot', akk: 'das Rückkehrverbot', kurz: 'Das Rückkehrverbot verschafft', sind: 'ist', sie: 'es ist' };
    if (p.vor === 'nein' && F.some(x => x.tat)) t.push('Zwar sind bislang keine gleichgelagerten Sachverhalte bekannt, doch lässt bereits das aktuelle Geschehen weitere Übergriffe erwarten.');
    t.push(`In der Gesamtschau ist von einer gegenwärtigen Gefahr für Leib, Leben oder Freiheit ${G.gen} auszugehen, die von ${B.dat} ausgeht.`);
    // Mehrere Umstände auf Seiten der geschädigten Person: ein Glied statt dreimal „… der Geschädigten“
    const OPF = { unterlegen: 'körperliche Unterlegenheit', angst: 'erkennbare Angst', belast: 'Belastungssituation' }, op = F.filter(x => OPF[x.k]);
    const noms = [];
    for (const x of F) { if (!OPF[x.k] || op.length < 2) noms.push(x.nom); else if (x === op[0]) noms.push(`die besondere Verletzlichkeit ${G.gen} (${op.map(y => OPF[y.k]).join(', ')})`); }
    if (noms.length) t.push(`Hierfür ${noms.length > 1 ? 'sprechen' : 'spricht'} insbesondere ${joinUnd(noms)}.`);
    if (p.schluss === false) t.push('Ohne polizeiliches Einschreiten ist in naher Zukunft mit weiteren Übergriffen zu rechnen.');
    t.push(`Mildere, gleich geeignete Mittel stehen nicht zur Verfügung: Ein Platzverweis wirkt nur kurzfristig und eine Gefährderansprache allein lässt ${legitim(d) ? `angesichts der fehlenden Einsicht ${B.gen} ` : ''}keine nachhaltige Verhaltensänderung erwarten.`);
    t.push(`Nur die räumliche Trennung durch ${M.akk} schützt ${G.akk}${kinderN(d) ? ' und ' + kindAkk(kinderOf(d)) : ''} wirksam vor weiteren Übergriffen.`);
    t.push(`Das Interesse ${B.gen}, die Wohnung weiter zu nutzen, tritt hinter den Schutz von Leib, Leben und Freiheit ${G.gen} zurück${getPath(d, 'bsm.auf') === 'anschrift' ? `, zumal ${B.er} für die Dauer des Rückkehrverbots anderweitig unterkommen kann` : ''}.`);
    t.push(`${M.kurz} ${G.dat} zudem die Zeit, in Ruhe über ${poss(G, 'e')} weitere Lebensgestaltung zu entscheiden und gegebenenfalls Schutz nach dem Gewaltschutzgesetz zu beantragen.`);
    t.push(`${M.nom} gemäß § 34a PolG NRW ${M.sind} daher zur Abwehr dieser Gefahr unerlässlich; ${M.sie} geeignet, erforderlich und angemessen.`);
    return t.join(' ');
  }
  /** 6 Gefahrenprognose: je Gesichtspunkt ein Absatz, der Schlusssatz der Vorlage, dann die Begründung. */
  function prognoseText(d) {
    const G = P(d, 'gs'), B = P(d, 'bs'), p = pgOf(d);
    const teile = [naeheText(d), vorText(d), gewaltText(d), rauschText(d), gsLageText(d)].filter(Boolean);
    if (has(p.text)) teile.push(ohnePunkt(p.text) + '.');
    if (!teile.length) return '';
    if (p.schluss !== false) teile[teile.length - 1] += ` Es ist davon auszugehen, dass es zu weiteren gleichgelagerten Delikten, ausgehend von ${B.dat}, kommen wird, sollten keine gerichtlichen Verfügungen von ${G.dat} erwirkt werden.`;
    const b = begruendung(d); if (b) teile.push(b);
    return teile.join('\n');
  }
  const progLeer = d => { const p = pgOf(d); return !arr(p.f).length && !p.vor && !arr(p.rz).length && !arr(p.rp).length && !p.geld && !has(p.text) && !has(p.gew); };

  /* ---------- Kurzfassung fürs Formular: Ankreuzliste und allgemeiner Teil ---------- */
  /** Eigene Zeilen: je Zeile ein Umstand – ohne Aufzählungszeichen, ohne Schlusspunkt, Anfang groß. */
  const kurzEigene = d => str(pgOf(d).kz).split(/\r?\n/).map(z => z.replace(/^\s*(?:[-–—•*]|\[[ xX]?\])\s*/, '').replace(/\s+/g, ' ').trim().replace(/[.;,]+$/, '')).filter(Boolean).map(cap).slice(0, 12);
  /** Welche Maßnahme der Schlusssatz nennt: eigene Wahl auf der Folie, sonst die der Maßnahmen, sonst beides. */
  const kurzMass = d => { const k = pgOf(d).km, a = wvArt(d); return k === 'rv' || k === 'wvrv' ? k : a === 'rv' ? 'rv' : 'wvrv'; };
  const kurzAn = d => { const kl = new Set(arr(pgOf(d).kl)); return [...PG_KURZ.flatMap(g => g[1]).filter(([k]) => kl.has(k)).map(x => x[1]), ...kurzEigene(d)]; };
  /** Die Liste, wie sie ins Formular kommt: Striche, [x] vor dem Zutreffenden oder alle Zeilen mit [x] / [ ]. */
  function kurzListe(d) {
    const p = pgOf(d), kl = new Set(arr(p.kl)), eig = kurzEigene(d), an = kurzAn(d);
    if (!an.length) return '';
    const kopf = 'Der Gefahrenprognose liegen folgende Umstände zugrunde:';
    if (p.kd === 'alle') {
      const t = [kopf.replace(':', ' ([x] = trifft zu):')];
      for (const [g, L] of PG_KURZ) { t.push(g + ':'); for (const [k, l] of L) t.push(`${kl.has(k) ? '[x]' : '[ ]'} ${l}`); }
      if (eig.length) { t.push('Weitere Umstände:'); for (const l of eig) t.push('[x] ' + l); }
      return t.join('\n');
    }
    return [kopf, ...an.map(l => (p.kd === 'x' ? '[x] ' : '– ') + l)].join('\n');
  }
  /**
   * Der allgemeine Teil: Gewaltspirale, gegenwärtige Gefahr, mildere Mittel, Abwägung, Unerlässlichkeit.
   * Bewusst ohne Namen und Einzelheiten – er passt zu jedem Fall, ersetzt aber die Umstände darüber nicht.
   */
  function kurzAllgemein(d) {
    const M = kurzMass(d) === 'rv' ? { nom: 'Das Rückkehrverbot', sind: 'ist', sie: 'es ist' } : { nom: 'Die Wohnungsverweisung und das Rückkehrverbot', sind: 'sind', sie: 'sie sind' };
    return [
      'Häusliche Gewalt ist erfahrungsgemäß kein einmaliges Ereignis. Sie verläuft typischerweise in einem Kreislauf aus Spannungsaufbau, Gewaltausbruch und anschließender Reue oder Beschwichtigung, der sich in immer kürzeren Abständen und mit zunehmender Heftigkeit wiederholt (Gewaltspirale). Aus eigener Kraft kann die gefährdete Person diesen Kreislauf häufig nicht durchbrechen, solange sie der betroffenen Person in der Wohnung nicht ausweichen kann.',
      `${kurzAn(d).length ? 'Aufgrund der genannten Umstände' : 'Aufgrund des festgestellten Sachverhalts'} ist davon auszugehen, dass es ohne polizeiliches Einschreiten in allernächster Zeit zu weiteren Übergriffen kommt. Es besteht eine gegenwärtige Gefahr für Leib, Leben oder Freiheit der gefährdeten Person, die von der betroffenen Person ausgeht.`,
      'Mildere, gleich geeignete Mittel stehen nicht zur Verfügung: Ein Platzverweis wirkt nur kurzfristig und eine Gefährderansprache allein lässt keine nachhaltige Verhaltensänderung erwarten. Nur die räumliche Trennung unterbricht die Gewaltspirale und schützt die gefährdete Person wirksam vor weiteren Übergriffen. Sie verschafft ihr zudem die Zeit, in Ruhe über ihre weitere Lebensgestaltung zu entscheiden und gegebenenfalls Schutz nach dem Gewaltschutzgesetz zu beantragen. Das Interesse der betroffenen Person, die Wohnung weiter zu nutzen, tritt für die Dauer der Maßnahme hinter den Schutz der gefährdeten Person zurück.',
      `${M.nom} gemäß § 34a PolG NRW ${M.sind} daher unerlässlich; ${M.sie} geeignet, erforderlich und angemessen.`
    ].join('\n\n');
  }
  /** Kurzfassung fürs Formular: oben die angekreuzten Umstände, darunter der allgemeine Teil. */
  const kurzPrognose = d => [kurzListe(d), kurzAllgemein(d)].filter(Boolean).join('\n\n');
  const kurzBenutzt = d => kurzAn(d).length > 0;
  /**
   * Vorschläge für die Ankreuzliste [{ v: Zeile, aus: Herkunft }]: was in der ausführlichen Prognose schon angetippt ist
   * und was die Folien davor hergeben – nichts davon ist von selbst angekreuzt.
   */
  function kurzVorschlaege(d) {
    const p = pgOf(d), out = [], add = (v, aus) => { if (v && !out.some(x => x.v === v)) out.push({ v, aus }); };
    for (const [pv, v] of Object.entries(KURZ_VON)) { const [path, val] = pv.split('|'); if (arr(getPath(d, path)).includes(val)) add(v, 'Gefahrenprognose'); }
    if (p.vor === 'ja') add('vor', 'Gefahrenprognose');
    if (p.geld === 'ja') add('geld', 'Gefahrenprognose');
    if (getPath(d, 'gs.verl') === 'ja') add('verletzt', 'Verletzungen');
    if (kinderN(d)) add('kinder', 'Wer war da: Kinder in der Wohnung');
    for (const x of vorschlaege(d)) add(KURZ_VON[x.p + '|' + x.v], x.aus);
    return out;
  }

  /* ---------- Verknüpfungen: was schon erfasst ist und zu einer Frage der Prognose passt ---------- */
  const kurzZ = (s, n = 38) => { s = str(s).replace(/\s+/g, ' '); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
  /** Vorschläge [{ p: Pfad, v: Wert, f: Folie, aus: Herkunft }] – nur aus Eingaben, nie aus Vermutungen. */
  function vorschlaege(d) {
    const G = P(d, 'gs'), B = P(d, 'bs'), m = d.bsm || {}, o = d.ort || {}, gs = d.gs || {}, ex = exEin(d), out = [], seen = new Set();
    const add = (p, v, f, aus) => { const k = p + '|' + v; if (seen.has(k)) return; seen.add(k); out.push({ p, v, f, aus }); };
    const { gem, bs } = kinderNaehe(d);
    if (gem.length) add('prog.f', 'kinder', 'pgN', `Wer war da: ${gem.length > 1 ? 'gemeinsame Kinder' : 'gemeinsames Kind'}`);
    else if (bs.length) add('prog.f', 'kinder', 'pgN', `Wer war da: Kind ${B.gen}`);
    if (m.schl === 'mit') add('prog.f', 'haushalt', 'pgN', 'Maßnahmen: Schlüssel für die gemeinsame Wohnung');
    if (m.gegenst && m.gegenstNutz === 'ja') add('prog.f', 'eigentum', 'pgN', 'Maßnahmen: nur das Nötigste mitgenommen');
    if (m.auf === 'keine') add('prog.f', 'unterkunft', 'pgN', 'Maßnahmen: keinen Aufenthalt genannt');
    if (m.schl === 'ohne' && m.gefunden !== 'ja') add('prog.f', 'schluessel', 'pgN', 'Maßnahmen: Schlüssel nicht mitgeführt');
    const vt = [str(gs.verlText), str(gs.schmerzText)].filter(Boolean).join(', ');
    if (/würg|drossel|strangul|\bhals/i.test(vt)) add('prog.f', 'hals', 'pgT', `Verletzungen: „${kurzZ(vt)}“`);
    if (gs.rtw === 'ja') add('prog.f', 'intensitaet', 'pgT', gs.rtwWie === 'kh' ? 'Verletzungen: ins Krankenhaus gebracht' : 'Verletzungen: Rettungswagen');
    if (kinderN(d)) add('prog.f', 'kinderAnw', 'pgT', 'Wer war da: Kinder in der Wohnung');
    const sp = SPUREN.filter(([k]) => arr(o.spuren).includes(k)).map(x => x[1]);
    if (sp.length) add('prog.f', 'wohnung', 'pgT', `Wohnung: ${kurzZ(sp.join(', '))}`);
    if (m.reakt === 'widerspruch') add('prog.f', 'uneinsichtig', 'pgT', 'Maßnahmen: hat widersprochen');
    const vh = verhOf(d), ang = VERH_ALL.filter(([k]) => ANGST_VERH.includes(k) && vh.has(k)).map(([, l]) => (typeof l === 'function' ? l(G, B) : l));
    const wk = WIRKT.filter(([k]) => (k === 'veraengstigt' || k === 'eingeschuechtert') && arr(getPath(d, 'ein.wirk')).includes(k)).map(x => 'wirkte ' + x[1]);
    if (ang.length || wk.length) add('prog.f', 'angstGs', 'pgO', `Verhalten: ${kurzZ([...ang, ...wk].join(', '))}`);
    if (ex && ex.alk) add('prog.rz', 'alk', 'pgR', `${ex.aus}: alkoholisiert${ex.aat ? `, AAT ${aatText(ex.aat)} mg/l` : ''}`);
    if (ex && ex.drog) add('prog.rz', 'drog', 'pgR', `${ex.aus}: Drogeneinfluss${ex.stoffe.length ? ` (${ex.stoffe.map(s => STOFF_N[s] || s).join(', ')})` : ''}`);
    const au = new Set(arr(o.auff)), alkW = AUFF.filter(([k]) => (k === 'flaschen' || k === 'alkgeruch') && au.has(k)).map(x => x[1]);
    if (alkW.length) { add('prog.rp', 'alk', 'pgR', `Wohnung: ${alkW.join(', ')}`); add('prog.rq', 'wohnung', 'pgR', 'Wohnung: s. o.'); }
    if (au.has('btm')) { add('prog.rp', 'btm', 'pgR', 'Wohnung: Konsumutensilien'); add('prog.rq', 'wohnung', 'pgR', 'Wohnung: s. o.'); }
    if (ex && ex.stoffe.includes('thc')) add('prog.st', 'gras', 'pgR', `${ex.aus}: Vortest THC`);
    const sy = ex ? ex.stoffe.filter(s => SYNTH.includes(s)) : [];
    if (sy.length) add('prog.st', 'synth', 'pgR', `${ex.aus}: Vortest ${sy.map(s => STOFF_N[s]).join(', ')}`);
    return out;
  }
  /** Was nicht zusammenpasst: [Folie, Hinweis] – die Antwort bleibt, wie sie ist; die Folie sagt es nur. */
  function widersprueche(d) {
    const B = P(d, 'bs'), p = pgOf(d), f = pf(d), m = d.bsm || {}, rp = pa(d, 'rp'), au = new Set(arr(getPath(d, 'ort.auff'))), out = [];
    const w = AUFF.filter(([k]) => ['flaschen', 'alkgeruch', 'btm'].includes(k) && au.has(k)).map(x => x[1]);
    if (rp.has('keine') && w.length) out.push(['pgR', `„Keine Hinweise“ – in der Wohnung fiel aber auf: ${w.join(', ')}.`]);
    if (f.has('unterkunft') && m.auf === 'anschrift') out.push(['pgN', '„Keine andere Unterkunft“ – bei den Maßnahmen ist aber eine Anschrift für die Zeit des Rückkehrverbots genannt.']);
    if (f.has('schluessel') && (m.schl === 'mit' || m.gefunden === 'ja')) out.push(['pgN', '„Schlüssel nicht sichergestellt“ – bei den Maßnahmen wurde ein Schlüssel übergeben.']);
    if (p.vor === 'nein' && ['frueherWv', 'verstoss', 'schutzanordnung'].some(k => f.has(k))) out.push(['pgV', '„Nichts bekannt“ – angetippt sind aber frühere Schutzmaßnahmen.']);
    if (f.has('uneinsichtig') && m.reakt === 'halten') out.push(['pgT', `„Uneinsichtig“ – bei den Maßnahmen gab ${B.er} aber an, sich an das Rückkehrverbot halten zu wollen.`]);
    const ruhig = arr(getPath(d, 'ein.wirk')).filter(k => k === 'gefasst' || k === 'ruhig');
    if (f.has('angstGs') && ruhig.length && !ANGST_VERH.some(k => verhOf(d).has(k))) out.push(['pgO', `„Hat erkennbar Angst“ – im Verhalten steht „wirkte ${ruhig.map(k => WIRKT.find(x => x[0] === k)[1]).join(' und ')}“. Woran war die Angst zu erkennen?`]);
    return out;
  }
  /** Was für die Begründung noch nicht beantwortet ist: [Folie, Kurzname]. */
  function lueckenPg(d) {
    const p = pgOf(d), f = pf(d), out = [];
    if (!PG_NAEHE_K.some(k => f.has(k))) out.push(['pgN', 'Räumliche Nähe']);
    if (!p.vor) out.push(['pgV', 'Gleichgelagerte Sachverhalte']);
    if (!has(p.gew) && ![...PG_TAT, ...PG_PERS].some(([k]) => f.has(k))) out.push(['pgT', 'Gewaltbereitschaft']);
    if (!arr(p.rz).length && !arr(p.rp).length) out.push(['pgR', 'Alkohol, Drogen']);
    if (!p.geld) out.push(['pgR', 'Finanzielle Engpässe']);
    if (!PG_OPF.some(([k]) => f.has(k))) out.push(['pgO', 'Lage der geschädigten Person']);
    return out;
  }

  /** 7 Maßnahmen/Sonstiges */
  function sonstText(d) {
    const G = P(d, 'gs'), B = P(d, 'bs'), s = d.sonst || {}, t = [], K = kinderOf(d);
    if (K.length) {
      const z = SONST_KIND.filter(([k]) => arr(s.kind).includes(k)).map(x => x[1]);
      const einKind = K.length === 1, vn = K.map(k => str(k.vorname));
      const wer = vn.every(Boolean) ? joinUnd(vn) : K.every(k => vonKey(k) === 'beide') ? (einKind ? 'Das gemeinsame Kind' : 'Die gemeinsamen Kinder') : (einKind ? 'Das Kind' : 'Die Kinder');
      if (z.length) {
        const ueber = z.filter(x => x.startsWith('sichtlich')), rest = z.filter(x => !x.startsWith('sichtlich'));
        if (ueber.length && rest.length) t.push(`${wer} ${einKind ? 'wirkte' : 'wirkten'} sichtlich überfordert mit der Situation, ${einKind ? (K[0].g === 'w' ? 'sie war' : K[0].g === 'm' ? 'er war' : 'es war') : 'sie waren'} ${joinUnd(rest)}.`);
        else t.push(`${wer} ${einKind ? 'wirkte' : 'wirkten'} ${joinUnd(z)}.`);
      }
      const wer2 = z.length ? (einKind ? (K[0].g === 'w' ? 'Sie' : K[0].g === 'm' ? 'Er' : 'Es') : 'Sie') : wer;
      if (s.schlafen) t.push(`${wer2} ${einKind ? 'schlief' : 'schliefen'} während des Einsatzes.`);
      if (s.weiter === 'anregen') t.push(`Der Sachverhalt sollte an die entsprechenden Stellen weitergeleitet werden, um ihn mit ${G.dat} und besonders mit ${einKind ? 'dem Kind' : 'den Kindern'} aufzuarbeiten.`);
      else if (s.weiter === 'ja') t.push(`Das Jugendamt wurde ${has(s.weiterWie) ? ohnePunkt(s.weiterWie) : 'über den Sachverhalt informiert'}.`);
    }
    if (s.doku) t.push(`Das Dokument „Häusliche Gewalt – Dokumentation über den Polizeieinsatz bei häuslicher Gewalt“ wurde ${s.dokuAn === 'gs' ? G.dat : B.dat} ${s.dokuAn === 'gs' ? 'ausgehändigt' : 'zugestellt'}.`);
    if (s.best === 'zugestellt') t.push(`Die schriftliche Bestätigung der mündlichen Polizeiverfügung wurde ${B.dat} zugestellt.`);
    else if (s.best === 'nieder') t.push(`Der Vordruck „Benachrichtigung über die Niederlegung eines Schriftstückes“ ist für ${B.akk} gut sichtbar an der Wohnungstür hinterlassen worden.`);
    if (s.ga === 'durch') t.push(`Eine Gefährderansprache wurde bei ${B.dat} durchgeführt. Hierzu wurde das Formular „Gefährderansprache“ gefertigt, welches dem Vorgang beiliegt.`);
    else if (s.ga === 'veranl') t.push(`Die Durchführung einer Gefährderansprache bei ${B.dat} wurde veranlasst.`);
    if (has(s.text)) t.push(frei(ohnePunkt(s.text) + '.'));
    return fluss(t).join(' ');
  }

  const fmtDatum = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(iso)); return m ? `${m[3]}.${m[2]}.${m[1]}` : str(iso); };
  const fmtEuro = v => { const n = Number(String(v).replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) ? n.toLocaleString('de-DE') + ' €' : str(v); };
  const TEXTE = { ein: eintreffen, gs: opferText, bs: taeterText, prog: prognoseText, sonst: sonstText };
  const LIVE = { ...TEXTE, kind: d => [kinderText(d), weitereText(d)].filter(Boolean).join(' '), ort: d => tatort(d, namen(d)), pgN: naeheText, pgV: vorText, pgT: gewaltText, pgR: rauschText, pgO: gsLageText, pgF: kurzPrognose };
  const nrOf = (d, k) => { const v = getPath(d, 'nr.' + k); return v === undefined ? ABSCHNITTE.find(a => a[0] === k)[2] : str(v).replace(/[^\d.]/g, '').replace(/\.+$/, ''); };
  /** Überschrift mit Rolle in der passenden Form: „Maßnahmen gegenüber der Geschädigten“. */
  function titel(d, k) {
    if (k === 'gs') return `Maßnahmen gegenüber ${P(d, 'gs').dat}`;
    if (k === 'bs') return `Maßnahmen gegenüber ${P(d, 'bs').dat}`;
    return ABSCHNITTE.find(a => a[0] === k)[1];
  }
  function abschnitt(d, k) {
    const nr = nrOf(d, k), body = TEXTE[k](d);
    return `${nr ? nr + ' ' : ''}${titel(d, k)}\n${body || '[noch nichts erfasst]'}`;
  }
  const paket = d => ABSCHNITTE.map(([k]) => abschnitt(d, k)).join('\n\n');
  /** Im Vorgang: fortlaufende Nummern übernehmen (map = { ein: '2', gs: '4', … }); true, wenn sich etwas geändert hat. */
  function setNr(d, map) {
    let ch = false;
    for (const [k] of ABSCHNITTE) { if (map[k] == null || nrOf(d, k) === String(map[k])) continue; if (!d.nr || typeof d.nr !== 'object') d.nr = {}; d.nr[k] = String(map[k]); ch = true; }
    return ch;
  }

  /* ======================= Im Vorgang ======================= */
  /**
   * Alte Vorgänge auf die neue Form bringen (Anschrift in Teilen, Gebäude-Baum, Kinder als Liste, Skala, Zutritt).
   * Die Texte lesen auch die alte Form – das hier ist nur für die Eingabe. true, wenn sich etwas geändert hat.
   */
  function migrate(d) {
    if (!d || typeof d !== 'object') return false;
    let ch = false;
    const o = d.ort && typeof d.ort === 'object' ? d.ort : null;
    if (o && !o.adr && (has(o.str) || has(o.plz))) { o.adr = adrAlt(o.str, o.plz); delete o.str; delete o.plz; ch = true; }
    if (o && !o.w && (o.art || o.etage || o.lage)) { o.w = wOf(d); delete o.art; delete o.etage; delete o.lage; ch = true; }
    if (o && o.zustand) { if (!o.skala && SKALA_ALT[o.zustand]) o.skala = SKALA_ALT[o.zustand]; delete o.zustand; ch = true; }
    const k = d.kinder && typeof d.kinder === 'object' ? d.kinder : null;
    if (k && !Array.isArray(k.l) && (k.n != null || k.art || k.alter)) { const L = kinderOf(d).map(x => ({ ...x, id: uid() })), keine = keineKinder(d); d.kinder = L.length ? { l: L } : keine ? { keine: true } : {}; ch = true; }
    const e = d.ein && typeof d.ein === 'object' ? d.ein : null;
    if (e && e.hinein) { if (!e.zutritt && e.oeff && e.oeff !== 'offen') e.zutritt = e.oeff; delete e.hinein; ch = true; }
    if (e && e.weint) { e.verh = [...new Set(['weint', ...arr(e.verh)])]; delete e.weint; ch = true; }
    const m = d.bsm && typeof d.bsm === 'object' ? d.bsm : null;
    if (m && !m.aufAdr && (has(m.aufStr) || has(m.aufPlz))) { m.aufAdr = adrAlt(m.aufStr, m.aufPlz); delete m.aufStr; delete m.aufPlz; ch = true; }
    // Gefahrenprognose der früheren Liste: Vorgeschichte, Nähe und Rausch haben jetzt eigene Fragen
    const pr = d.prog && typeof d.prog === 'object' ? d.prog : null;
    if (pr && arr(pr.f).some(k => PG_ALT.includes(k))) {
      const f = new Set(arr(pr.f)), uniq = (a, v) => [...new Set([...arr(a), v])];
      if (f.delete('wiederholt')) { pr.vor = 'ja'; pr.vq = uniq(pr.vq, 'angaben'); if (!pr.vh) pr.vh = 'mehrfach'; }
      if (f.delete('vorerk')) { pr.vor = 'ja'; pr.vq = uniq(pr.vq, 'poliz'); }
      if (f.delete('naehe')) { f.add('haushalt'); const kn = kinderNaehe(d); if (kn.gem.length || kn.bs.length) f.add('kinder'); }
      if (f.delete('rausch')) pr.rz = uniq(pr.rz, 'alk');
      if (f.delete('legitim')) f.add('bezug');
      pr.f = [...f]; if (!pr.f.length) delete pr.f; ch = true;
    }
    if (d.art !== 'straf') { d.art = 'straf'; ch = true; } // für die Schilderungen: Strafanzeige
    return ch;
  }
  /**
   * Übernimmt aus dem Vorgang:
   *  – ob es dort den Abschnitt „Eintreffsituation“ gibt (die Eintreffsituation von hier wird dort angehängt),
   *  – die Anschrift aus „Allgemeines“ und Gebäude, Geschoss, Seite aus dem Ort-Assistenten der Eintreffsituation,
   *  – die Beteiligten (verknüpft: Namen und Geschlecht folgen der Quelle; genau eine geschädigte bzw. beschuldigte
   *    Person im Vorgang wird von selbst übernommen),
   *  – wo Verletzungen und Strafantrag der geschädigten Person schon stehen (dann hier nicht noch einmal),
   *  – Alkohol- und Drogeneinfluss der beschuldigten Person aus den Schilderungen (Vorschlag in der Gefahrenprognose).
   * Vorbelegt wird nur, solange das Feld leer ist oder den zuletzt übernommenen Wert trägt (d.vgv); Eigenes bleibt.
   */
  function nimmt(d, ctx) {
    if (!d || typeof d !== 'object') return false;
    let ch = migrate(d);
    const mit = !!(ctx && ctx.angehaengt && ctx.angehaengt.ein);
    if (!!d.mitEs !== mit) { if (mit) d.mitEs = true; else delete d.mitEs; ch = true; }
    const v = d.vgv && typeof d.vgv === 'object' ? d.vgv : {};
    const folge = (path, key, wert) => {
      wert = str(wert); if (!wert) return;
      const cur = str(getPath(d, path)), alt = str(v[key]);
      if (cur && cur !== alt && cur !== wert) return; // selbst anders eingetragen
      if (cur === wert && alt === wert) return;       // steht schon
      if (!cur && alt === wert) return;               // danach bewusst geleert: bleibt leer
      if (cur !== wert) setPath(d, path, wert);       // gleich eingetragen wie im Vorgang: gilt ab jetzt als übernommen
      v[key] = wert; d.vgv = v; ch = true;
    };
    // Anschrift = Einsatzörtlichkeit aus „Allgemeines“
    if (ctx && ctx.ort && ctx.ort.adr) for (const k of ['strasse', 'hausnr', 'plz', 'ort', 'ortsteil']) folge(`ort.adr.${k}`, `a_${k}`, ctx.ort.adr[k]);
    // Gebäude, Geschoss und Seite: was der Ort-Assistent der Eintreffsituation schon weiß
    if (ctx && ctx.plaetze && GEB.some(x => x[0] === ctx.plaetze.geb)) {
      const pl = ctx.plaetze; folge('ort.w.geb', 'geb', pl.geb);
      const g = gebOf(wOf(d));
      if (g && g[2] && getPath(d, 'ort.w.geb') === pl.geb) {
        if ([...ETAGE, ...ETAGE_H].some(x => x[0] === pl.etage)) folge('ort.w.etage', 'etage', pl.etage);
        if (g[0] !== 'gu' && LAGE.some(x => x[0] === pl.lage)) folge('ort.w.lage', 'lage', pl.lage);
      }
    }
    // Beteiligte aus den anderen Abschnitten
    const L = arr(ctx && ctx.leute);
    for (const r of ['gs', 'bs']) {
      const o = d[r] && typeof d[r] === 'object' ? d[r] : null;
      if (o && o.ref) {
        const q = L.find(x => x.key === o.ref);
        if (!q) { delete o.ref; ch = true; continue; }
        for (const [k, val] of [['g', q.g], ['vorname', q.vorname], ['nachname', q.nachname]]) { if (!has(val) || str(o[k]) === str(val)) continue; o[k] = val; ch = true; }
        continue;
      }
      if (o && (has(o.nachname) || has(o.vorname))) continue;
      if (v[r + 'frei']) continue; // von Hand gelöst: nicht wieder von selbst verknüpfen
      const andere = getPath(d, (r === 'gs' ? 'bs' : 'gs') + '.ref');
      const K = L.filter(x => x.rolle === r && x.key !== andere);
      if (K.length === 1) { personSetzen(d, r, K[0]); ch = true; }
    }
    // Wo stehen Verletzungen und Strafantrag der geschädigten Person schon?
    const A = arr(ctx && ctx.antworten), gk = nKey(d.gs), ext = {};
    if (has(getPath(d, 'gs.nachname'))) for (const a of A) { if (!a || a.k !== gk) continue; if (a.verl && !ext.verl) ext.verl = a.aus; if (a.sa && !ext.sa) ext.sa = a.aus; }
    // Alkohol und Drogen der beschuldigten Person aus den Schilderungen – für die Gefahrenprognose (nur als Vorschlag)
    const bk = nKey(d.bs), ein = has(getPath(d, 'bs.nachname')) ? arr(ctx && ctx.einfluss).find(x => x && x.k === bk) : null;
    if (ein) ext.ein = { alk: !!ein.alk, drog: !!ein.drog, ...(has(ein.aat) ? { aat: str(ein.aat) } : {}), ...(arr(ein.stoffe).length ? { stoffe: arr(ein.stoffe) } : {}), aus: str(ein.aus) || 'Schilderungen' };
    if (JSON.stringify(d.ext || {}) !== JSON.stringify(ext)) { if (Object.keys(ext).length) d.ext = ext; else delete d.ext; ch = true; }
    return ch;
  }
  /** Person q aus dem Vorgang als geschädigte (r = 'gs') bzw. beschuldigte (r = 'bs') Person übernehmen und verknüpfen. */
  function personSetzen(d, r, q) {
    const o = d[r] && typeof d[r] === 'object' ? d[r] : (d[r] = {});
    o.ref = q.key; if (q.g === 'm' || q.g === 'w') o.g = q.g;
    if (has(q.vorname)) o.vorname = q.vorname; else delete o.vorname;
    if (has(q.nachname)) o.nachname = q.nachname;
    if (d.vgv && d.vgv[r + 'frei']) delete d.vgv[r + 'frei'];
  }
  /** Für den Vorgang: die Beteiligten, wie sie die anderen Abschnitte übernehmen (Schilderungen, Gewahrsam …). */
  function vgPersonen(d) {
    const out = [], P2 = (pid, rolle, o) => { if (o && has(o.nachname)) out.push({ pid, rolle, g: o.g, vorname: str(o.vorname), nachname: str(o.nachname), ...(o.verl ? { verl: o.verl } : {}), ...(o.ref ? { ref: o.ref } : {}) }); };
    P2('hg-gs', 'gs', { ...(d.gs || {}), g: P(d, 'gs').g });
    P2('hg-bs', 'bs', { ...(d.bs || {}), g: P(d, 'bs').g });
    for (const k of kinderOf(d)) if (has(k.id) && !String(k.id).startsWith('alt')) P2('hg-k' + k.id, 'zeuge', k);
    for (const p of weitereOf(d)) if (has(p.id)) P2('hg-p' + p.id, 'zeuge', p);
    return out;
  }
  /** Für den Vorgang: was hier zur geschädigten Person beantwortet ist (und nicht schon woanders steht). */
  function vgAntworten(d) {
    const gs = d.gs || {}; if (!has(gs.nachname)) return [];
    const verl = ['nein', 'schmerz', 'ja'].includes(gs.verl) && !verlWo(d), sa = !!gs.sa && !saWo(d);
    return verl || sa ? [{ k: nKey(gs), verl, sa }] : [];
  }

  /* ======================= Pflichtangaben ======================= */
  function offen(d) {
    const m = [], b = d.bsm || {}, art = wvArt(d), gs = d.gs || {}, a = adrOf(d);
    if (!has(gs.nachname)) m.push('Nachname der geschädigten Person');
    if (!has(getPath(d, 'bs.nachname'))) m.push('Nachname der beschuldigten Person');
    if (!verlWo(d)) {
      if (!['nein', 'schmerz', 'ja'].includes(gs.verl)) m.push('Verletzungen der geschädigten Person');
      else { const C = SCH(); if (C) m.push(...C.verlFehlt(gs)); }
    }
    if (!d.mitEs && !getPath(d, 'ein.bsDa')) m.push('Beschuldigte Person vor Ort?'); // mitEs: steht schon in der „Eintreffsituation“ des Vorgangs
    if (!has(a.strasse)) m.push('Anschrift des Tatorts');
    if (!gebOf(wOf(d))) m.push('Gebäude');
    kinderOf(d).forEach((k, i) => { const n = kindName(k) || `Kind ${i + 1}`; if (!has(k.vorname)) m.push(`Kind ${i + 1}: Vorname`); if (!has(k.alter)) m.push(`${n}: Alter`); if (!arr(k.von).length) m.push(`${n}: Kind von wem?`); });
    if (!saWo(d) && !gs.sa) m.push('Strafantrag');
    if (!gs.aussage) m.push('Aussagebereitschaft');
    if (!art) m.push('Wohnungsverweisung / Rückkehrverbot');
    if (art === 'wvrv' || art === 'rv') {
      if (!has(b.zg)) m.push('Zwangsgeld angedroht?');
      if (!b.auf) m.push('Aufenthalt / Zustellung');
      if (b.auf === 'anschrift' && !has(getPath(d, 'bsm.aufAdr.strasse')) && !has(b.aufStr)) m.push('Anschrift für die Zeit des Rückkehrverbots');
      if (b.auf === 'keine' && !has(b.wache)) m.push('Dienststelle für die Hinterlegung');
      if (progLeer(d)) m.push('Gefahrenprognose');
      else {
        const pg = pgOf(d);
        if (!pg.vor) m.push('Gefahrenprognose: gleichgelagerte Sachverhalte bekannt?');
        if (!arr(pg.rp).length && !arr(pg.rz).includes('alk')) m.push('Gefahrenprognose: Hinweise auf Alkohol oder Drogen?');
        if (!pg.geld) m.push('Gefahrenprognose: finanzielle Engpässe?');
      }
    }
    if (kinderN(d) && !arr(getPath(d, 'sonst.kind')).length && !getPath(d, 'sonst.schlafen')) m.push('Zustand der Kinder');
    return m;
  }

  function title(d) { const f = famOf(d) || str(getPath(d, 'gs.nachname')); return f ? `Häusliche Gewalt – Familie ${f}` : 'Häusliche Gewalt'; }
  function subtitle(d) { const a = adrOf(d), s = [str(a.strasse), str(a.hausnr)].filter(Boolean).join(' '); const w = wvArt(d); return [s || 'Tatort offen', w === 'wvrv' ? 'Wohnungsverweisung' : w === 'rv' ? 'Rückkehrverbot' : w === 'keine' ? 'ohne § 34a' : '§ 34a offen'].join(' · '); }
  function pill(d) { const n = offen(d).length; return n ? `${n} offen` : 'bereit'; }

  /* ======================= Maske ======================= */
  const V = { id: null, s: 'mask', f: 'bet', focus: '', auf: new Set() }; // auf: Übernahmen, die zum Ändern aufgeklappt sind
  /** Antworten, die sich ausschließen: wer die eine antippt, wählt die andere ab. */
  const EXKL = { 'prog.f': { ehe: ['paar'], paar: ['ehe'] }, 'prog.rp': { keine: ['alk', 'btm'], alk: ['keine'], btm: ['keine'] } };
  const folien = d => { const a = wvArt(d); return ['bet', ...(verlWo(d) ? [] : ['verl']), 'ort', 'anw', 'tuer', 'wohn', 'verh', 'sa', 'gs', 'bs1', ...(a === 'wvrv' || a === 'rv' ? ['bs2'] : []), ...PG_FOLIEN, 'pgF', 'sonst']; };
  const $ = s => document.querySelector(s);
  /** ab: zweites Tippen hebt die Auswahl wieder auf */
  const seg = (path, cur, opts, cls = 'w-seg', ab = false) => `<div class="${cls}" role="group">${opts.map(([v, l]) => `<button type="button" class="${cls === 'w-seg' ? 'w-opt' : 'chip'}" data-sd="set" data-p="${esc(path)}" data-v="${esc(v)}"${ab ? ' data-ab="1"' : ''} aria-pressed="${String(cur === v)}">${esc(l)}</button>`).join('')}</div>`;
  const flips = (path, cur, opts) => `<div class="w-chips">${opts.map(([v, l]) => `<button type="button" class="chip" data-sd="flip" data-p="${esc(path)}" data-v="${esc(v)}" aria-pressed="${String(arr(cur).includes(v))}">${esc(l)}</button>`).join('')}</div>`;
  const tog = (path, on, label) => `<button type="button" class="chip" data-sd="tog" data-p="${esc(path)}" aria-pressed="${String(!!on)}">${esc(label)}</button>`;
  const textIn = (id, path, val, ph, max = 240, mode = '') => `<input class="input" id="${id}" data-sk="${esc(path)}" value="${esc(val || '')}" placeholder="${esc(ph)}" autocomplete="off" spellcheck="${max > 120 ? 'true' : 'false'}" maxlength="${max}"${mode ? ` inputmode="${mode}"` : ''}>`;
  const satz = (pre, inner) => `<div class="sd-inl"><span class="w-hint">${pre}</span>${inner}</div>`;
  const out = (k, txt, lbl = 'So steht es da') => `<div class="w-q"><div class="w-out"><div class="w-out-h"><span class="w-lbl">${esc(lbl)}</span>${TEXTE[k] ? `<button type="button" class="btn btn-light btn-sm" data-sd="copy" data-k="${k}">Kopieren</button>` : ''}</div><pre class="w-out-t" data-live="${k}">${esc(txt || '– noch nichts erfasst –')}</pre></div></div>`;
  /** Zuletzt benutzte Werte eines Feldes aus anderen Vorgängen dieses Moduls. */
  const zuletzt = (api, path, extra = []) => [...new Set([...api.docs().filter(x => x && x.type === 'hgv' && x.id !== api.d.id).sort((a, b) => (b.u || 0) - (a.u || 0)).map(x => str(getPath(x.data, path))).filter(Boolean), ...extra])].slice(0, 4);
  const vorschlag = (path, vals, cur) => (vals.length ? `<div class="w-chips sd-sugg">${vals.map(v => `<button type="button" class="chip sm" data-sd="set" data-p="${esc(path)}" data-v="${esc(v)}" aria-pressed="${String(str(cur) === v)}">${esc(v)}</button>`).join('')}</div>` : '');
  function crew(api, data) {
    const ranks = new Map(api.team().map(t => [str(t.name).toLowerCase(), rankT(t)]));
    return arr(getPath(data, 'einsatz.kraefte')).filter(c => c && has(c.name)).map(c => `${str(c.grad) || ranks.get(str(c.name).toLowerCase()) || ''} ${nachname(c.name)}`.trim());
  }
  const ROLLE_L = { zeuge: ['Zeuge', 'Zeugin'], gs: ['Geschädigter', 'Geschädigte'], bs: ['Beschuldigter', 'Beschuldigte'], bt: ['Betroffener', 'Betroffene'], ub: ['Unfallbeteiligter', 'Unfallbeteiligte'] };
  const voll = q => [anrede(q.g), str(q.vorname), str(q.nachname)].filter(Boolean).join(' ');
  /** Anschrift: das Feld aus „Allgemeines“ (Straßenvorschläge, Ortsteil); ohne Schreibbereich einfache Felder. */
  function adrFeld(api, k, l, a) {
    if (typeof api.feld === 'function') return api.feld({ k, t: 'adresse', l });
    return `<div class="w-q" data-q="${esc(k)}"><span class="w-lbl">${esc(l)}</span>${textIn('hgA1', k + '.strasse', a.strasse, 'Straße', 80)}${textIn('hgA2', k + '.hausnr', a.hausnr, 'Hausnummer', 12)}${textIn('hgA3', k + '.plz', a.plz, 'PLZ', 5, 'numeric')}${textIn('hgA4', k + '.ort', a.ort, 'Ort', 60)}</div>`;
  }
  /** Personen, die in der Wohnung waren – zur Wahl bei Erwartung, Tür und Zutritt. */
  function anwesende(data) {
    const G = P(data, 'gs'), B = P(data, 'bs');
    const L = [['gs', G.nn ? `${cap(G.nom)} ${G.nn}` : cap(G.nom)]];
    if (getPath(data, 'ein.bsDa') !== 'weg') L.push(['bs', B.nn ? `${cap(B.nom)} ${B.nn}` : cap(B.nom)]);
    kinderOf(data).forEach((k, i) => { if (!String(k.id).startsWith('alt')) L.push(['k:' + k.id, str(k.vorname) || `Kind ${i + 1}`]); });
    weitereOf(data).forEach((p, i) => L.push(['p:' + p.id, voll(p) || `Weitere Person ${i + 1}`]));
    return L;
  }

  function maskHtml(d, api) {
    const data = d.data, G = P(data, 'gs'), B = P(data, 'bs'), e = data.ein || {}, o = data.ort || {}, m = data.bsm || {}, pr = data.prog || {}, s = data.sonst || {};
    const art = wvArt(data), wv = art === 'wvrv' || art === 'rv';
    /* Im Vorgang: Was aus „Allgemeines“ und der Eintreffsituation übernommen ist (data.vgv), steht als Zeile mit „Ändern“ da,
       statt noch einmal abgefragt zu werden. Wer etwas ändert, bekommt die gewohnte Eingabe. */
    const vg = typeof api.ctx === 'function' ? api.ctx() : null, vgv = (vg && data.vgv) || {};
    const folgt = (path, key) => { const cur = str(getPath(data, path)); return !!vg && !!cur && cur === str(vgv[key]); };
    const zu = grp => !!vg && !V.auf.has(grp);
    const zeile = (q, lbl, wert, aus, attr) => `<div class="w-q vg-von ans" data-q="${q}"><span class="w-lbl">${esc(lbl)}</span><div class="vg-von-z"><span class="vg-von-w"><b>${esc(wert)}</b><i>${aus ? `aus „${esc(aus)}“` : 'übernommen'}</i></span><button type="button" class="link" ${attr}>Ändern</button></div></div>`;

    /* --- Beteiligte --- */
    const L = arr(vg && vg.leute);
    const rolle = r => {
      const X = r === 'gs' ? G : B, x = data[r] || {}, titelR = r === 'gs' ? 'Geschädigte Person' : 'Beschuldigte Person';
      const q = x.ref ? L.find(y => y.key === x.ref) : null;
      if (q && !V.auf.has(r)) return zeile(r, titelR, voll({ ...x, g: X.g }), q.aus, `data-sd="los" data-k="${r}"`);
      const andere = getPath(data, (r === 'gs' ? 'bs' : 'gs') + '.ref');
      const wahl = L.filter(y => y.key !== andere && y.key !== x.ref);
      const take = wahl.length ? `<div class="sd-inl"><span class="w-hint">Aus dem Vorgang übernehmen</span><div class="w-chips">${wahl.map(y => `<button type="button" class="chip vg-pchip" data-sd="take" data-r="${r}" data-v="${esc(y.key)}">${esc(voll(y))}<small>${esc([(ROLLE_L[y.rolle] || [])[y.g === 'm' ? 0 : 1] || '', y.aus].filter(Boolean).join(' · '))}</small></button>`).join('')}</div></div>` : '';
      return `<div class="w-sub hg-karte" data-q="${r}"><div class="w-sub-h">${titelR} <i class="w-req" title="Pflicht">•</i></div>${take}
        <div class="w-q">${seg(`${r}.g`, X.g, r === 'gs' ? [['w', 'Frau'], ['m', 'Mann']] : [['m', 'Mann'], ['w', 'Frau']])}</div>
        <div class="sd-two"><div><label class="w-hint" for="hg_${r}_vn">Vorname</label>${textIn(`hg_${r}_vn`, `${r}.vorname`, x.vorname, r === 'gs' ? 'Anna' : 'Max', 60)}</div><div><label class="w-hint" for="hg_${r}_nn">Nachname</label>${textIn(`hg_${r}_nn`, `${r}.nachname`, x.nachname, 'Müller', 60)}</div></div></div>`;
    };
    const woanders = [verlWo(data) ? `Verletzungen stehen in „${verlWo(data)}“` : '', saWo(data) ? `Strafantrag steht in „${saWo(data)}“` : ''].filter(Boolean);
    const bet = `${rolle('gs')}${rolle('bs')}${woanders.length ? `<div class="w-q"><p class="w-hint">${esc(woanders.join(' · '))} – hier nicht noch einmal gefragt.</p></div>` : ''}`;

    /* --- Verletzungen (Folien der Schilderungen) --- */
    const C = SCH();
    const verl = C ? C.verletzungHtml(api, { ...(data.gs || {}), g: G.g }, 'gs', '', true) : '<p class="w-hint">Die Schilderungen sind nicht geladen.</p>';

    /* --- Anschrift und Gebäude --- */
    const a = adrOf(data), w = wOf(data);
    const adrZu = zu('adr') && ['strasse', 'hausnr', 'plz', 'ort'].every(k => !has(a[k]) || folgt(`ort.adr.${k}`, `a_${k}`)) && has(a.strasse);
    const gebZu = zu('geb') && folgt('ort.w.geb', 'geb');
    const steps = wSteps(w), frage = steps.find(x => w[x.k] == null);
    const weg = steps.filter(x => w[x.k] != null).map(x => `<i aria-hidden="true">›</i><button type="button" class="chip sm" data-sd="wback" data-k="${x.k}" aria-pressed="true" title="Ab hier neu wählen">${esc(wLabel(w, x.k))}</button>`).join('');
    const baum = gebZu
      ? zeile('geb', 'Gebäude und Wohnung', [gebOf(w)[1], ...steps.filter(x => x.k !== 'geb' && w[x.k] != null && w[x.k] !== SKIP).map(x => wLabel(w, x.k))].join(' · '), vg.plaetzeAus, 'data-sd="auf" data-k="geb"')
      : `<div class="w-q" data-q="geb"><span class="w-lbl">Gebäude <i class="w-req" title="Pflicht">•</i></span><div class="es-wahl on">${weg ? `<div class="es-weg">${weg.replace(/^<i aria-hidden="true">›<\/i>/, '')}</div>` : ''}${frage
          ? `<div class="es-frage"><span class="w-lbl">${esc(frage.q)}</span><div class="w-chips">${frage.o.map(([v, l]) => `<button type="button" class="chip" data-sd="wset" data-k="${frage.k}" data-v="${esc(v)}">${esc(l)}</button>`).join('')}${frage.opt ? `<button type="button" class="chip" data-sd="wset" data-k="${frage.k}" data-v="${SKIP}">Überspringen</button>` : ''}</div></div>`
          : '<p class="w-hint es-fertig">Fertig – eine Antwort antippen wählt ab dort neu.</p>'}</div></div>`;
    const famF = famOf(data) && !has(data.fam) ? '' : `<div class="w-q" data-q="fam"><label class="w-lbl" for="hgFam">Familienname (optional)</label>${textIn('hgFam', 'fam', data.fam, 'z. B. Müller', 80)}${vorschlag('fam', [...new Set([G.nn, B.nn].filter(Boolean))], data.fam)}<p class="w-hint sd-hint">Für „… die Wohnung der Familie Müller“. Leer: „… die Wohnung ${esc(G.nn ? G.genN : 'der Familie [Name]')}“.</p></div>`;
    const ort = `${adrZu ? zeile('adr', 'Anschrift', adrText(a), vg.ortAus, 'data-sd="auf" data-k="adr"') : adrFeld(api, 'ort.adr', 'Anschrift des Tatorts', a)}
      ${baum}${famF}${out('ort', tatort(data, namen(data)), 'Im Text')}`;

    /* --- Wer war in der Wohnung? --- */
    const K = kinderOf(data), W = weitereOf(data);
    const nnVorschlag = [...new Set([G.nn, B.nn].filter(Boolean))];
    const kinder = K.map((k, i) => `<div class="w-sub hg-karte" data-q="kind${i}"><div class="w-sub-h">Kind ${i + 1}<span class="grow"></span><button type="button" class="link danger" data-sd="kdel" data-i="${i}">Entfernen</button></div>
        <div class="w-q">${seg(`kinder.l.${i}.g`, k.g, [['w', 'Mädchen'], ['m', 'Junge']])}</div>
        <div class="sd-two"><div><label class="w-hint" for="hgKv${i}">Vorname</label>${textIn(`hgKv${i}`, `kinder.l.${i}.vorname`, k.vorname, 'Lena', 60)}</div><div><label class="w-hint" for="hgKn${i}">Nachname</label>${textIn(`hgKn${i}`, `kinder.l.${i}.nachname`, k.nachname, 'Müller', 60)}${vorschlag(`kinder.l.${i}.nachname`, nnVorschlag, k.nachname)}</div></div>
        <div class="sd-inl"><label class="w-hint" for="hgKa${i}">Alter – Zahl in Jahren oder z. B. „8 Monate“</label>${textIn(`hgKa${i}`, `kinder.l.${i}.alter`, k.alter, '7', 20)}</div>
        <div class="sd-inl"><span class="w-lbl">Kind von <i class="w-req" title="Pflicht">•</i></span>${flips(`kinder.l.${i}.von`, k.von, [['gs', `${cap(G.nom)}${G.nn ? ' ' + G.nn : ''}`], ['bs', `${cap(B.nom)}${B.nn ? ' ' + B.nn : ''}`]])}<p class="w-hint sd-hint">Eine oder beide Personen antippen – beide: „das gemeinsame Kind“.</p></div></div>`).join('');
    const weitere = W.map((p, i) => `<div class="w-sub hg-karte" data-q="pers${i}"><div class="w-sub-h">Weitere Person ${i + 1}<span class="grow"></span><button type="button" class="link danger" data-sd="pdel" data-i="${i}">Entfernen</button></div>
        <div class="w-q">${seg(`weitere.${i}.g`, p.g, [['w', 'Frau'], ['m', 'Herr']])}</div>
        <div class="sd-two"><div><label class="w-hint" for="hgPv${i}">Vorname</label>${textIn(`hgPv${i}`, `weitere.${i}.vorname`, p.vorname, 'Erika', 60)}</div><div><label class="w-hint" for="hgPn${i}">Nachname</label>${textIn(`hgPn${i}`, `weitere.${i}.nachname`, p.nachname, 'Schulz', 60)}</div></div>
        <div class="sd-inl"><label class="w-hint" for="hgPb${i}">Wer ist das? (optional)</label>${textIn(`hgPb${i}`, `weitere.${i}.bez`, p.bez, `die Mutter ${G.gen}`, 80)}</div></div>`).join('');
    const anw = `<div class="w-q" data-q="bsda"><span class="w-lbl">${esc(B.NomN)} in der Wohnung?${data.mitEs ? '' : ' <i class="w-req" title="Pflicht">•</i>'}</span>${seg('ein.bsDa', e.bsDa, [['da', 'Ja, getrennt befragt'], ['weg', 'Nein, vorher gegangen']])}</div>
      <div class="w-q full w-head"><span class="w-head-t">Kinder in der Wohnung</span><span class="w-head-h">Je Kind: Vorname, Nachname, Alter und von wem es ist – „Kind von“ trägt später die Gefahrenprognose.</span></div>
      ${kinder}
      <div class="w-q" data-q="kadd"><div class="w-chips"><button type="button" class="chip" data-sd="kadd">+ ${K.length ? 'Weiteres Kind' : 'Kind'}</button>${K.length ? '' : tog('kinder.keine', keineKinder(data), 'Keine Kinder in der Wohnung')}</div></div>
      <div class="w-q full w-head"><span class="w-head-t">Weitere Personen</span><span class="w-head-h">Optional – z. B. Angehörige, Nachbarn.</span></div>
      ${weitere}
      <div class="w-q" data-q="padd"><div class="w-chips"><button type="button" class="chip" data-sd="padd">+ Weitere Person</button></div></div>
      ${K.length || W.length || keineKinder(data) ? out('kind', LIVE.kind(data), 'Im Text') : ''}`;

    /* --- Tür und Zutritt --- */
    const A = anwesende(data), zut = zutrittOf(data);
    const tuer = `${data.mitEs ? '' : `<div class="w-q" data-q="erw"><span class="w-lbl">Wurdet ihr erwartet?</span>${seg('ein.erw', e.erw, ERWARTET, 'w-chips', true)}${e.erw === 'tuer' || e.erw === 'haus' ? `<div class="sd-inl"><span class="w-hint">Von wem?</span>${seg('ein.erwVon', e.erwVon || 'gs', A, 'w-chips')}</div>` : ''}</div>`}
      <div class="w-q" data-q="oeff"><span class="w-lbl">Wer öffnete die Wohnungstür?</span>${seg('ein.oeff', e.oeff, [...A, ['offen', 'Tür stand offen']], 'w-chips', true)}</div>
      <div class="w-q" data-q="zutritt"><span class="w-lbl">Wie kamt ihr in die Wohnung?</span><p class="w-hint">Wer hat euch den Zutritt gewährt – oder seid ihr zur Gefahrenabwehr hinein?</p>${seg('ein.zutritt', zut, [...A.map(([v, l]) => [v, `${l} gewährte Zutritt`]), ['gefahr', 'Zur Gefahrenabwehr betreten']], 'w-chips', true)}${zut === 'gefahr' ? '<p class="w-hint sd-hint">Im Text: „Die Beamten betraten die Wohnung zur Gefahrenabwehr, da anzunehmen war, dass sich darin eine verletzte Person aufhielt.“ – ohne Bezug darauf, ob jemand euch hereingebeten hat.</p>' : ''}</div>`;

    /* --- Zustand der Wohnung --- */
    const wohn = `<div class="w-q" data-q="skala"><span class="w-lbl">Ordnung und Sauberkeit</span><div class="w-seg hg-skala" role="group">${SKALA.map(([v, l]) => `<button type="button" class="w-opt" data-sd="set" data-p="ort.skala" data-v="${v}" data-ab="1" aria-pressed="${String(skalaOf(data) === v)}"><b>${v}</b><small>${esc(l)}</small></button>`).join('')}</div></div>
      <div class="w-q" data-q="auff"><span class="w-lbl">Was fiel in der Wohnung auf?</span>${flips('ort.auff', o.auff, AUFF.map(x => [x[0], x[1]]))}</div>
      <div class="w-q" data-q="spuren"><span class="w-lbl">Spuren einer Auseinandersetzung</span>${flips('ort.spuren', o.spuren, SPUREN.map(x => [x[0], x[1]]))}${arr(o.spuren).length ? '' : `<div class="w-chips sd-gap">${tog('ort.keineSpuren', o.keineSpuren, 'Keine Spuren erkennbar (im Text erwähnen)')}</div>`}</div>
      <div class="w-q" data-q="ortT">${satz('Weitere Feststellung (ganzer Satz, optional)', textIn('hgOrtT', 'ort.text', o.text, 'Im Flur lag eine zerbrochene Vase', 300))}</div>`;

    /* --- Verhalten der geschädigten Person --- */
    const sel = verhOf(data), nurEindruck = arr(e.wirk).length && !sel.size && !has(e.wirkText);
    const lab = l => (typeof l === 'function' ? l(G, B) : l);
    const verh = `${VERH.map(([gr, items]) => `<div class="w-q" data-q="vh_${esc(gr)}"><span class="w-lbl">${esc(gr)}</span><div class="w-chips">${items.map(([k, l]) => `<button type="button" class="chip" data-sd="flip" data-p="ein.verh" data-v="${k}" aria-pressed="${String(sel.has(k))}">${esc(lab(l))}</button>`).join('')}</div></div>`).join('')}
      <div class="w-q" data-q="wirkT">${satz(`Weiteres in eigenen Worten – „${G.Er} …“ (optional)`, textIn('hgWirk', 'ein.wirkText', e.wirkText, 'presste sich ein Kühlpad an die Wange', 300))}</div>
      <div class="w-q" data-q="wirk"><span class="w-lbl">Gesamteindruck (zuletzt): „${G.Er} wirkte …“</span>${flips('ein.wirk', e.wirk, WIRKT)}${nurEindruck ? '<p class="w-hint sd-hint hg-warn">Ein Eindruck allein bleibt für den Leser vage – tipp oben an, woran du ihn festmachst.</p>' : ''}</div>
      ${out('ein', eintreffen(data))}`;

    /* --- Strafantrag und Aussagebereitschaft --- */
    const sa = `${saWo(data) ? `<div class="w-q"><div class="w-info">Der Strafantrag ${esc(G.genN)} steht schon in „${esc(saWo(data))}“ – hier nicht noch einmal.</div></div>` : (C ? C.strafantragHtml({ ...(data.gs || {}), rolle: 'gs', g: G.g }, 'gs', true) : '')}
      <div class="w-q" data-q="aussage"><span class="w-lbl">Aussagebereitschaft: Würde ${G.er} auch vor Gericht gegen ${esc(B.akk)} aussagen? <i class="w-req" title="Pflicht">•</i></span>${seg('gs.aussage', getPath(data, 'gs.aussage'), [['ja', 'Ja, auch vor Gericht'], ['nein', 'Nein'], ['offen', 'Lässt es offen']], 'w-chips')}</div>`;

    /* --- 4 Maßnahmen gegenüber der geschädigten Person --- */
    const opfer = `<div class="w-q" data-q="opfer"><div class="w-chips"><button type="button" class="chip" data-sd="opferstd">Wie Vorlage: alle Standardhinweise</button></div><div class="sd-gap">${flips('gsm.h', getPath(data, 'gsm.h'), OPFER.filter(([v]) => wv || !['verl', 'rueck'].includes(v)))}</div>${satz('Weiterer Hinweis (ganzer Satz, optional)', textIn('hgGsT', 'gsm.text', getPath(data, 'gsm.text'), 'Ein Platz in einer Schutzeinrichtung wurde vermittelt', 300))}</div>
      ${out('gs', opferText(data))}`;

    /* --- 5 Maßnahmen gegenüber der beschuldigten Person (Checkliste nach der Vorlage) --- */
    const kr = crew(api, data);
    let bsm = `<div class="w-q" data-q="vorlage"><div class="w-chips"><button type="button" class="chip" data-sd="bsvorlage">Wie Vorlage: Verweisung, 14 Tage, alles erklärt, 500 €</button></div><p class="w-hint sd-hint">Füllt nur, was noch leer ist – danach einzeln abwählen, was nicht passt.</p></div>
      <div class="w-q" data-q="erkl"><div class="w-chips">${tog('bsm.erkl', m.erkl, 'Polizeiliches Handeln bei HG zuvor erklärt')}</div></div>
      <div class="w-q" data-q="wv"><span class="w-lbl">§ 34a PolG NRW <i class="w-req" title="Pflicht">•</i></span>${seg('bsm.wv', art, [['wvrv', 'Wohnungsverweisung + Rückkehrverbot'], ['rv', 'Nur Rückkehrverbot (nicht vor Ort)'], ['keine', 'Keine Maßnahme']], 'w-chips')}
        ${wv ? `<div class="sd-gap">${seg('bsm.dauer', dauer(data), [['14', '14 Tage (Regel)'], ['kuerzer', 'Kürzer']], 'w-chips')}</div>${dauer(data) === 'kuerzer' ? `<div class="sd-inl"><label class="w-hint" for="hgEnde">Bis einschließlich</label><input class="input mono" type="date" id="hgEnde" data-sk="bsm.ende" value="${esc(m.ende || '')}"></div>` : ''}<p class="w-hint sd-hint">Seit 13.12.2025 gilt in NRW eine Regeldauer von 14 Tagen (vorher 10).</p>` : ''}
        ${art === 'keine' ? satz('„Von einer Wohnungsverweisung mit Rückkehrverbot wurde abgesehen, weil …“', textIn('hgKein', 'bsm.keinGrund', m.keinGrund, 'es bei einem verbalen Streit geblieben ist', 300)) : ''}</div>`;
    if (art === 'wvrv') bsm += `<div class="w-q" data-q="reakt"><span class="w-lbl">Reaktion</span>${seg('bsm.reakt', m.reakt, [['halten', 'Verstanden, will sich daran halten'], ['verstanden', 'Verstanden'], ['widerspruch', 'Widersprochen']], 'w-chips', true)}${satz(`„${B.Er} äußerte, …“ (optional)`, textIn('hgReakt', 'bsm.reaktText', m.reaktText, 'das sei seine Wohnung', 300))}</div>`;
    if (art === 'rv') bsm += `<div class="w-q" data-q="bekannt"><span class="w-lbl">Bekanntgabe</span>${seg('bsm.bekannt', m.bekannt, [['tel', 'Telefonisch'], ['pers', 'Persönlich'], ['nein', 'Noch nicht']], 'w-chips')}</div>`;
    let bsm2 = '';
    if (wv) {
      bsm += `<div class="w-q" data-q="inh"><span class="w-lbl">Die Anordnung erfolgte mündlich mit …</span>${flips('bsm.inh', m.inh, INHALT.map(x => [x[0], x[1]]))}${arr(m.inh).includes('ort') ? `<p class="w-hint sd-hint">Örtlichkeit im Text: „${esc(oertlichkeit(data))}“ – aus Anschrift und Gebäude.</p>` : ''}</div>
        <div class="w-q" data-q="zg"><span class="w-lbl">Zwangsgeld angedroht <i class="w-req" title="Pflicht">•</i></span>${seg('bsm.zg', str(m.zg), [['300', '300 €'], ['500', '500 €'], ['1000', '1.000 €']], 'w-chips')}${satz('Anderer Betrag in €', textIn('hgZg', 'bsm.zg', ['300', '500', '1000'].includes(str(m.zg)) ? '' : m.zg, 'z. B. 750', 6, 'numeric'))}</div>`;
      const aufA = m.aufAdr && typeof m.aufAdr === 'object' ? m.aufAdr : {};
      bsm2 = `<div class="w-q" data-q="gegenst"><span class="w-lbl">Persönliche Gegenstände</span><div class="w-chips">${tog('bsm.gegenst', m.gegenst, 'Gelegenheit gegeben, sie mitzunehmen')}</div>${m.gegenst ? `<div class="sd-gap">${seg('bsm.gegenstNutz', m.gegenstNutz, [['ja', 'Hat Gegenstände mitgenommen'], ['nein', 'Hat davon keinen Gebrauch gemacht']], 'w-chips', true)}</div>` : ''}</div>
        <div class="w-q" data-q="schl"><span class="w-lbl">Wohnungsschlüssel (zur Herausgabe aufgefordert)</span>${seg('bsm.schl', m.schl, [['mit', 'Mitgeführt, an geschädigte Person übergeben'], ['ohne', 'Keinen mitgeführt']], 'w-chips', true)}
          ${m.schl === 'ohne' ? `<div class="w-chips sd-gap">${tog('bsm.durchs', m.durchs, 'Mit Zustimmung nach dem Schlüssel durchsucht')}</div>${m.durchs ? `<div class="sd-inl"><span class="w-hint">Durchsucht von</span>${vorschlag('bsm.durchsVon', kr, m.durchsVon)}${textIn('hgDurchs', 'bsm.durchsVon', m.durchsVon, 'PK Wagner', 60)}</div><div class="sd-gap">${seg('bsm.gefunden', m.gefunden || 'nein', [['nein', 'Nichts gefunden'], ['ja', 'Schlüssel gefunden']], 'w-chips')}</div>` : ''}` : ''}</div>
        <div class="w-q" data-q="auf"><span class="w-lbl">Aufenthalt / Zustellung <i class="w-req" title="Pflicht">•</i></span>${seg('bsm.auf', m.auf, [['anschrift', 'Anschrift genannt'], ['zbv', 'Zustellungsbevollmächtigte Person'], ['keine', 'Nichts genannt – Hinterlegung']], 'w-chips')}</div>
          ${m.auf === 'anschrift' ? adrFeld(api, 'bsm.aufAdr', `Wo hält ${B.er} sich auf?`, aufA) : ''}
          ${m.auf === 'zbv' ? `<div class="w-q">${satz('Name und Anschrift', textIn('hgZbv', 'bsm.zbv', m.zbv, 'Herr Peter Müller, Lindenweg 3, 33378 Rheda-Wiedenbrück', 200))}</div>` : ''}
          ${m.auf === 'keine' ? `<div class="w-q">${satz('„… wird in … hinterlegt“ – Dienststelle mit Artikel', textIn('hgWache', 'bsm.wache', m.wache, WACHE_STD, 80))}${vorschlag('bsm.wache', zuletzt(api, 'bsm.wache', [WACHE_STD]), m.wache)}<p class="w-hint sd-hint">Die Bestätigung bleibt dort für die Dauer des Rückkehrverbots hinterlegt.</p></div>` : ''}`;
    }
    const bsEnde = `<div class="w-q" data-q="bsT">${satz('Weitere Maßnahme (ganzer Satz, optional)', textIn('hgBsT', 'bsm.text', m.text, 'Er begab sich anschließend zu seinem Bruder', 300))}</div>${out('bs', taeterText(data))}`;
    /* --- 6 Gefahrenprognose: sechs Folien. Vorschläge (gestrichelt) kommen aus den Eingaben davor – mit Herkunft. --- */
    const VS = vorschlaege(data), vmap = new Map(VS.map(x => [x.p + '|' + x.v, x.aus])), pf0 = pf(data);
    const vflips = (path, cur, opts) => `<div class="w-chips">${opts.map(([v, l]) => { const on = arr(cur).includes(v), r = !on && vmap.get(path + '|' + v); return `<button type="button" class="chip${r ? ' hg-vor' : ''}" data-sd="flip" data-p="${esc(path)}" data-v="${esc(v)}" aria-pressed="${String(on)}">${esc(lab(l))}${r ? `<small>${esc(r)}</small>` : ''}</button>`; }).join('')}</div>`;
    const offenV = fo => VS.filter(x => x.f === fo && !arr(getPath(data, x.p)).includes(x.v));
    const vorKnopf = fo => { const n = offenV(fo).length; return n ? `<div class="w-q" data-q="vor_${fo}"><div class="w-info hg-vk"><span>${n === 1 ? 'Ein Vorschlag' : `${n} Vorschläge`} aus deinen Eingaben – gestrichelt, mit Herkunft. Antippen übernimmt.</span><button type="button" class="btn btn-light btn-sm" data-sd="vorsch" data-f="${fo}">Alle übernehmen</button></div></div>` : ''; };
    const wid = fo => widersprueche(data).filter(x => x[0] === fo).map(x => `<p class="w-hint sd-hint hg-warn">${esc(x[1])}</p>`).join('');
    const kn = kinderNaehe(data), kNam = L => L.map(k => str(k.vorname)).filter(Boolean).join(', ');
    const kidsL = kn.gem.length ? `${kn.gem.length > 1 ? 'Gemeinsame Kinder' : 'Gemeinsames Kind'}${kNam(kn.gem) ? ': ' + kNam(kn.gem) : ''}` : kn.bs.length ? `Kind ${B.gen}${kNam(kn.bs) ? ': ' + kNam(kn.bs) : ''}` : '';
    const famHint = famOf(data) && !pf0.has('ehe') && !pf0.has('paar') ? `<p class="w-hint sd-hint">Zum Abgleich: gleicher Nachname (${esc(famOf(data))}) – verheiratet, Partner oder verwandt?</p>` : '';
    const pgN = `${vorKnopf('pgN')}<div class="w-q" data-q="naehe"><span class="w-lbl">Was spricht dafür, dass ${esc(B.nom)} die Nähe ${esc(zuDat(G))} sucht?</span>${vflips('prog.f', pr.f, PG_NAEHE.filter(([k]) => k !== 'kinder' || kidsL).map(([k, l]) => [k, k === 'kinder' ? kidsL : l]))}${famHint}${wid('pgN')}</div>
      ${out('pgN', naeheText(data), 'Im Text')}
      <div class="w-q" data-q="zuKurz"><div class="w-chips"><button type="button" class="chip sm" data-sd="geh" data-f="pgF">Nur ankreuzen: Kurzfassung fürs Formular ›</button></div></div>`;
    const pgV = `<div class="w-q" data-q="vor"><span class="w-lbl">Sind gleichgelagerte Sachverhalte zu Lasten ${esc(G.gen)} bekannt?${wv ? ' <i class="w-req" title="Pflicht">•</i>' : ''}</span>${seg('prog.vor', pr.vor, [['ja', 'Ja'], ['nein', 'Nein, nichts bekannt']], 'w-chips', true)}
        ${pr.vor ? `<div class="sd-inl"><span class="w-hint">${pr.vor === 'ja' ? 'Woher bekannt?' : 'Geprüft:'}</span>${flips('prog.vq', pr.vq, [['poliz', 'Polizeiliche Auskunftssysteme'], ['angaben', `Angaben ${G.gen}`]])}</div>` : ''}
        ${pr.vor === 'ja' ? `<div class="sd-inl"><span class="w-hint">Wie oft?</span>${seg('prog.vh', pr.vh, [['einmal', 'Einmal'], ['mehrfach', 'Mehrfach']], 'w-chips', true)}</div>` : ''}</div>
      <div class="w-q" data-q="vorf"><span class="w-lbl">Außerdem</span>${flips('prog.f', pr.f, PG_VOR.filter(([k]) => k !== 'zunahme' || pr.vor === 'ja'))}${wid('pgV')}</div>
      <div class="w-q" data-q="vorT">${satz('Was ist bekannt? (ganze Sätze, optional)', textIn('hgVorT', 'prog.vText', pr.vText, `Im Juli 2026 schlug ${B.er} ${G.ihm} bereits ins Gesicht`, 400))}</div>
      ${out('pgV', vorText(data), 'Im Text')}`;
    const pgT = `${vorKnopf('pgT')}<div class="w-q" data-q="gew"><label class="w-lbl" for="hgGew">Gewaltbereitschaft in diesem Einsatz – in eigenen Worten</label><textarea class="input" id="hgGew" data-sk="prog.gew" rows="3" placeholder="${esc(`${B.Er} schlug weiter zu, als ${G.er} bereits am Boden lag`)}" autocomplete="off" autocapitalize="sentences" spellcheck="true" maxlength="800">${esc(pr.gew || '')}</textarea><p class="w-hint sd-hint">Im Text: „Die Gewaltbereitschaft ${esc(B.gen)} zeigte sich im vorliegenden Fall deutlich: …“</p></div>
      <div class="w-q" data-q="tat"><span class="w-lbl">Die Tat</span>${vflips('prog.f', pr.f, PG_TAT.filter(([k]) => k !== 'kinderAnw' || kinderN(data)))}</div>
      <div class="w-q" data-q="pers"><span class="w-lbl">${esc(B.Nom)} danach</span>${vflips('prog.f', pr.f, PG_PERS)}${wid('pgT')}
        ${pf0.has('uneinsichtig') || pf0.has('bezug') || pf0.has('legitim') ? `<div class="w-info sd-gap">Daraus folgt im Text: „… muss davon ausgegangen werden, dass der Einsatz von Gewalt für ${esc(B.akk)} ein legitimes Mittel darstellt …“</div><div class="w-chips sd-gap">${tog('prog.legitimAus', pr.legitimAus, 'Ohne diesen Rückschluss')}</div>` : '<p class="w-hint sd-hint">Uneinsichtig oder fehlender Bezug: daraus folgt der Rückschluss, dass Gewalt für die Person ein legitimes Mittel ist.</p>'}</div>
      ${out('pgT', gewaltText(data), 'Im Text')}`;
    const rz = arr(pr.rz), rp = arr(pr.rp), st = arr(pr.st), drogen = rz.includes('drog') || rp.includes('btm');
    const pgR = `${vorKnopf('pgR')}<div class="w-q" data-q="rz"><span class="w-lbl">Zur Tatzeit</span>${vflips('prog.rz', rz, PG_RZ)}</div>
      <div class="w-q" data-q="rp"><span class="w-lbl">${rz.includes('alk') ? 'Darüber hinaus: ' : ''}Gibt es Hinweise auf ein Problem mit Alkohol oder anderen Betäubungsmitteln?${wv && !rz.includes('alk') ? ' <i class="w-req" title="Pflicht">•</i>' : ''}</span>${vflips('prog.rp', rp, PG_RP)}
        ${rp.includes('alk') || rp.includes('btm') ? `<div class="sd-inl"><span class="w-hint">Woher?</span>${vflips('prog.rq', pr.rq, PG_RQ)}</div>` : ''}</div>
      ${drogen ? `<div class="w-q" data-q="st"><span class="w-lbl">Welche Drogen?</span>${vflips('prog.st', st, PG_ST)}</div>` : ''}
      ${drogen && st.includes('synth') ? `<div class="w-q" data-q="sy"><span class="w-lbl">Warum wirkt das gefährdungsverschärfend?</span>${flips('prog.sy', pr.sy, PG_SY.map(x => [x[0], x[1]]))}${satz('Eigene Begründung (ganzer Satz, optional)', textIn('hgSy', 'prog.syText', pr.syText, `${B.Er} war nach eigenen Angaben seit zwei Tagen wach`, 300))}</div>` : ''}
      <div class="w-q" data-q="geld"><span class="w-lbl">Sind finanzielle Engpässe im Haushalt erkennbar?${wv ? ' <i class="w-req" title="Pflicht">•</i>' : ''}</span>${seg('prog.geld', pr.geld, [['ja', 'Ja'], ['nein', 'Nein, nicht erkennbar']], 'w-chips', true)}
        ${pr.geld === 'ja' ? `<div class="sd-inl"><span class="w-hint">Woran?</span>${flips('prog.gw', pr.gw, PG_GW.map(([k, l]) => [k, lab(l)]))}</div>${satz('Weiteres (ganzer Satz, optional)', textIn('hgGeld', 'prog.gText', pr.gText, 'Die Miete ist seit zwei Monaten nicht gezahlt', 300))}${drogen || rp.includes('alk') ? '<p class="w-hint sd-hint">Im Text verknüpft: Der Konsum belastet die knappen Mittel – Verunsicherung und Reibereien.</p>' : ''}` : ''}</div>
      ${wid('pgR')}${out('pgR', rauschText(data), 'Im Text')}`;
    const abgl = WIRKT.filter(([k]) => ['verstoert', 'apathisch', 'abwesend', 'aufgeloest', 'erschoepft'].includes(k) && arr(e.wirk).includes(k)).map(x => x[1]);
    const pgO = `${vorKnopf('pgO')}<div class="w-q" data-q="opf"><span class="w-lbl">Was trifft auf ${esc(G.akk)} zu?</span>${vflips('prog.f', pr.f, PG_OPF)}${pf0.has('psych') && abgl.length ? `<p class="w-hint sd-hint">Zum Abgleich aus dem Verhalten: wirkte ${esc(joinUnd(abgl))}.</p>` : ''}${wid('pgO')}</div>
      ${pf0.has('unterlegen') ? `<div class="w-q" data-q="ug"><span class="w-lbl">Woran liegt die Unterlegenheit? (optional)</span>${flips('prog.ug', pr.ug, PG_UG.map(x => [x[0], lab(x[1])]))}<p class="w-hint sd-hint">Im Text: „… wodurch eine besondere Empfindlichkeit gegenüber Angriffssituationen und eine eingeschränkte Fähigkeit, sich gegen Angriffe zu verteidigen, angenommen wird.“</p></div>` : ''}
      ${pf0.has('einschraenk') ? `<div class="w-q" data-q="eh"><span class="w-lbl">„… schränken ${esc(G.akk)} nach eigenen Angaben im Hinblick auf … maßgeblich ein“</span>${flips('prog.eh', pr.eh, PG_EH.map(x => [x[0], x[1]]))}${satz('Oder in eigenen Worten', textIn('hgEh', 'prog.ehText', pr.ehText, `${poss(G, 'e')} Arbeit als Pflegekraft`, 120))}</div>` : ''}
      ${out('pgO', gsLageText(data), 'Im Text')}`;
    const FK = faktoren(data), LU = lueckenPg(data), WI = widersprueche(data), nV = VS.filter(x => !arr(getPath(data, x.p)).includes(x.v)).length;
    const netz = `<div class="w-q" data-q="netz"><span class="w-lbl">Woraus die Begründung entsteht</span><p class="w-hint sd-hint">Jeder Umstand mit den Eingaben, die ihn tragen – „↳“ verknüpft mit Folien davor. Antippen öffnet die Folie.</p>
        ${FK.length ? `<ul class="hg-netz">${FK.map(x => { const her = [...new Set(x.keys.map(k => vmap.get(k)).filter(Boolean))]; return `<li><button type="button" data-sd="geh" data-f="${x.f}"><b>${esc(x.l)}</b>${x.wo.length ? `<span>${esc(x.wo.join(' · '))}</span>` : ''}${her.map(h => `<i class="hg-aus">↳ ${esc(h)}</i>`).join('')}</button></li>`; }).join('')}</ul>` : '<p class="w-hint">Noch kein Umstand erfasst.</p>'}
        ${LU.length ? `<span class="w-hint sd-gap">Noch nicht beantwortet</span><div class="w-chips">${LU.map(([fo, l]) => `<button type="button" class="chip sm" data-sd="geh" data-f="${fo}">${esc(l)} ›</button>`).join('')}</div>` : ''}
        ${nV ? `<p class="w-hint sd-hint">${nV === 1 ? 'Ein Vorschlag' : `${nV} Vorschläge`} aus deinen Eingaben noch nicht übernommen – sie stehen gestrichelt auf den Folien davor.</p>` : ''}
        ${WI.map(x => `<p class="w-hint sd-hint hg-warn">${esc(x[1])} <button type="button" class="link" data-sd="geh" data-f="${x[0]}">Ansehen</button></p>`).join('')}</div>`;
    const pgE = `${netz}
      <div class="w-q" data-q="progT">${satz('Eigene Ergänzung (ganze Sätze, optional)', textIn('hgProgT', 'prog.text', pr.text, `${B.Er} kündigte an, „das nächste Mal richtig zuzuschlagen“`, 600))}</div>
      <div class="w-q" data-q="schluss"><div class="w-chips">${tog('prog.schlussAus', pr.schluss === false, 'Ohne Schlusssatz „weitere gleichgelagerte Delikte …“').replace('data-sd="tog" data-p="prog.schlussAus"', 'data-sd="aus" data-p="prog.schluss"')}${wv ? tog('prog.subAus', pr.sub === false, 'Ohne Begründung zu § 34a').replace('data-sd="tog" data-p="prog.subAus"', 'data-sd="aus" data-p="prog.sub"') : ''}</div>${wv ? '' : '<p class="w-hint sd-hint">Die Begründung, warum Wohnungsverweisung und Rückkehrverbot unerlässlich sind, entsteht, sobald bei den Maßnahmen § 34a gewählt ist.</p>'}</div>
      ${out('prog', prognoseText(data))}`;
    /* --- Kurzfassung fürs Formular: Umstände untereinander zum Ankreuzen, darunter der allgemeine Teil --- */
    const KV = kurzVorschlaege(data), kl = new Set(arr(pr.kl)), kaus = new Map(KV.map(x => [x.v, x.aus])), kOffen = KV.filter(x => !kl.has(x.v)).length;
    const kzeile = ([k, l]) => { const on = kl.has(k), r = !on && kaus.get(k); return `<li><button type="button" class="hg-kz${r ? ' hg-kv' : ''}" data-sd="flip" data-p="prog.kl" data-v="${k}" aria-pressed="${String(on)}"><i aria-hidden="true"></i><span>${esc(l)}${r ? `<small>${esc(r)}</small>` : ''}</span></button></li>`; };
    const pgF = `${kOffen ? `<div class="w-q" data-q="kvor"><div class="w-info hg-vk"><span>${kOffen === 1 ? 'Ein Vorschlag' : `${kOffen} Vorschläge`} aus deinen Eingaben – gestrichelt, mit Herkunft. Antippen übernimmt.</span><button type="button" class="btn btn-light btn-sm" data-sd="kvorsch">Alle ankreuzen</button></div></div>` : ''}
      <div class="w-q" data-q="kl"><span class="w-lbl">Was trifft zu?</span>
        ${PG_KURZ.map(([g, L]) => `<span class="hg-kg">${esc(g)}</span><ul class="hg-kl">${L.map(kzeile).join('')}</ul>`).join('')}</div>
      <div class="w-q" data-q="kz"><label class="w-lbl" for="hgKz">Weitere Umstände (je Zeile einer, optional)</label><textarea class="input" id="hgKz" data-sk="prog.kz" rows="2" placeholder="Betroffene Person besitzt einen Zweitschlüssel" autocomplete="off" autocapitalize="sentences" spellcheck="true" maxlength="600">${esc(pr.kz || '')}</textarea></div>
      <div class="w-q" data-q="km"><span class="w-lbl">Maßnahme im Schlusssatz</span>${seg('prog.km', kurzMass(data), [['wvrv', 'Wohnungsverweisung + Rückkehrverbot'], ['rv', 'Nur Rückkehrverbot']], 'w-chips')}</div>
      <div class="w-q" data-q="kd"><span class="w-lbl">So steht die Liste im Formular</span>${seg('prog.kd', pr.kd === 'x' || pr.kd === 'alle' ? pr.kd : 'strich', [['strich', '– Striche'], ['x', '[x] nur Zutreffendes'], ['alle', '[x] / [ ] alle Zeilen']], 'w-chips')}</div>
      ${kurzBenutzt(data) ? '' : '<div class="w-q" data-q="kleer"><p class="w-hint sd-hint hg-warn">Noch nichts angekreuzt. Der allgemeine Teil allein trägt die Maßnahme nicht – die Prognose braucht Tatsachen aus diesem Einsatz.</p></div>'}
      <div class="w-q" data-q="kout"><div class="w-out"><div class="w-out-h"><span class="w-lbl">So steht es im Formular</span><button type="button" class="btn btn-light btn-sm" data-sd="copyk">Kopieren</button></div><pre class="w-out-t" data-live="pgF">${esc(kurzPrognose(data))}</pre></div></div>`;
    /* --- 7 Maßnahmen/Sonstiges --- */
    const sonst = `${kinderN(data) ? `<div class="w-q" data-q="skind"><span class="w-lbl">Wie wirkten die Kinder?</span>${flips('sonst.kind', s.kind, SONST_KIND)}<div class="w-chips sd-gap">${tog('sonst.schlafen', s.schlafen, 'Schliefen während des Einsatzes')}</div><span class="w-lbl sd-gap">Weiterleitung</span>${seg('sonst.weiter', s.weiter, [['anregen', 'An entsprechende Stellen weiterleiten (anregen)'], ['ja', 'Jugendamt informiert']], 'w-chips', true)}</div>` : ''}
      <div class="w-q" data-q="doku"><div class="w-chips">${tog('sonst.doku', s.doku, 'Dokument „Dokumentation über den Polizeieinsatz bei häuslicher Gewalt“')}</div>${s.doku ? `<div class="sd-gap">${seg('sonst.dokuAn', s.dokuAn || 'bs', [['bs', `an ${B.akk} zugestellt`], ['gs', `an ${G.akk} ausgehändigt`]], 'w-chips')}</div>` : ''}</div>
      ${wv ? `<div class="w-q" data-q="best"><span class="w-lbl">Schriftliche Bestätigung der mündlichen Polizeiverfügung</span>${seg('sonst.best', s.best, [['zugestellt', 'Zugestellt'], ['nieder', 'Nicht zugestellt – Benachrichtigung an der Tür'], ['hinterlegt', 'Hinterlegt (siehe Aufenthalt)']], 'w-chips', true)}</div>` : ''}
      <div class="w-q" data-q="ga"><span class="w-lbl">Gefährderansprache</span>${seg('sonst.ga', s.ga, [['durch', 'Durchgeführt (Formular liegt bei)'], ['veranl', 'Veranlasst'], ['keine', 'Keine']], 'w-chips', true)}</div>
      <div class="w-q" data-q="sT">${satz('Weiteres (ganzer Satz, optional)', textIn('hgSoT', 'sonst.text', s.text, 'Die Wohnung wird in der Nacht bestreift', 300))}</div>
      ${out('sonst', sonstText(data))}`;
    if (V.f === 'prog') V.f = 'pgN'; // frühere einzelne Folie
    const F = folien(data); if (!F.includes(V.f)) V.f = F[0];
    const i = F.indexOf(V.f), last = i === F.length - 1;
    const SEITE = {
      bet: ['Wer ist beteiligt?', 'Namen und Geschlecht bestimmen die Form im ganzen Text – auch bei den Kindern. Was der Vorgang schon kennt, steht zur Auswahl.', bet],
      verl: [`War ${G.nomN} verletzt?`, 'Gleich zu Beginn, wie in den Schilderungen. Bei Verletzungen auch: fotografisch gesichert oder nicht?', verl],
      ort: ['Wo ist die Wohnung?', 'Anschrift wie in „Allgemeines“, dann das Gebäude Schritt für Schritt – daraus entstehen der Tatort und die Örtlichkeit der Wohnungsverweisung.', ort],
      anw: ['Wer war in der Wohnung?', data.mitEs ? 'Wird an die Eintreffsituation des Vorgangs angehängt.' : `Gehört zu Abschnitt ${nrOf(data, 'ein')} Eintreffsituation.`, anw],
      tuer: ['Wie seid ihr in die Wohnung gekommen?', data.mitEs ? 'Wer euch erwartete, steht schon in der Eintreffsituation – hier nur Tür und Zutritt.' : 'Erwartung, Tür und Zutritt – alles optional.', tuer],
      wohn: ['Wie sah es in der Wohnung aus?', 'Skala antippen, dann was auffiel. Nur, was du gesehen hast – Spuren und Auffälligkeiten tauchen in der Gefahrenprognose als Vorschlag auf.', wohn],
      verh: [`Wie verhielt sich ${G.nom}?`, 'Tipp an, was du gesehen und gehört hast – „aufgeregt“ allein sagt dem Leser wenig. Daraus entstehen ganze Sätze; wichtig auch für die Gefahrenprognose.', verh],
      sa: ['Strafantrag und Aussagebereitschaft', 'Steht im Text bei den Maßnahmen gegenüber der geschädigten Person.', sa],
      gs: [`Hinweise an ${G.akk}`, `Abschnitt ${nrOf(data, 'gs')} ${titel(data, 'gs')}.`, opfer],
      bs1: ['Wohnungsverweisung und Rückkehrverbot', `Abschnitt ${nrOf(data, 'bs')} ${titel(data, 'bs')}.`, bsm + (wv ? '' : bsEnde)],
      bs2: ['Gegenstände, Schlüssel und Aufenthalt', 'Was nach der Anordnung geschah – Schlüssel und Aufenthalt tauchen in der Gefahrenprognose als Vorschlag auf.', bsm2 + bsEnde],
      pgN: ['Warum treffen sie wieder aufeinander?', `Gefahrenprognose 1/6 · Räumliche Nähe. Gestrichelt: Vorschläge aus deinen Eingaben – mit Herkunft, nichts ist von selbst gesetzt.`, pgN],
      pgV: ['Gab es das schon einmal?', 'Gefahrenprognose 2/6 · Aus den polizeilichen Auskunftssystemen oder nach Angaben der Beteiligten.', pgV],
      pgT: [`Wie gewaltbereit ist ${B.nom}?`, 'Gefahrenprognose 3/6 · Erst in eigenen Worten für diesen Einsatz, dann antippen, was passt.', pgT],
      pgR: ['Alkohol, Drogen und Geld', 'Gefahrenprognose 4/6 · Was die Schilderungen und die Wohnung schon zeigen, steht als Vorschlag da.', pgR],
      pgO: [`Wie verletzlich ist ${G.nom}?`, 'Gefahrenprognose 5/6 · Nur, was du siehst oder was sie selbst angibt.', pgO],
      pgE: ['Prognose und Begründung', 'Gefahrenprognose 6/6 · Was erfasst ist, wird zur Begründung, warum Wohnungsverweisung und Rückkehrverbot unerlässlich sind.', pgE],
      pgF: ['Kurzfassung zum Ankreuzen', 'Fürs Formular · Umstände untereinander ankreuzen, darunter steht der allgemeine Teil. Ohne Namen – passt zu jedem Fall.', pgF],
      sonst: ['Maßnahmen/Sonstiges', '', sonst]
    }[V.f];
    return `${api.kopf({ pos: [i + 1, F.length], jump: false, titel: SEITE[0], lead: SEITE[1] })}
      <div class="w-grid sd-grid">${SEITE[2]}</div>
      ${api.fuss({ back: i ? { attr: 'data-sd="pf" data-v="-1"' } : null, next: last ? { label: 'Fertig', attr: 'data-sd="text"', ok: true } : { attr: 'data-sd="pf" data-v="1"' } })}`;
  }

  /** Abschluss: alle Abschnitte mit ihren Nummern, einzeln oder zusammen zu kopieren. */
  function textHtml(d, api) {
    const data = d.data, miss = offen(data);
    const nums = ABSCHNITTE.map(([k, l]) => `<div class="hg-nr"><label class="w-hint" for="hgNr_${k}">${esc(l.replace(' gegenüber der geschädigten Person', ' (geschädigt)').replace(' gegenüber der beschuldigten Person', ' (beschuldigt)'))}</label><input class="input mono" id="hgNr_${k}" data-sk="nr.${k}" value="${esc(nrOf(data, k))}" inputmode="decimal" maxlength="6"></div>`).join('');
    const vg = typeof api.ctx === 'function' ? api.ctx() : null;
    const blocks = ABSCHNITTE.map(([k]) => `<div class="w-q"><div class="w-out"><div class="w-out-h"><span class="w-lbl">${esc(`${nrOf(data, k)} ${titel(data, k)}`.trim())}${k === 'ein' && data.mitEs ? ' <i class="w-hint-i">wird im Vorgang dort angehängt</i>' : ''}</span><button type="button" class="btn btn-light btn-sm" data-sd="copy" data-k="${k}">Kopieren</button></div><pre class="w-out-t" data-live="${k}">${esc(TEXTE[k](data) || '– noch nichts erfasst –')}</pre></div></div>`).join('');
    return `${api.kopf({ fertig: miss.length ? `Fertig · ${miss.length} offen` : 'Fertig', offen: miss.length > 0, titel: 'So steht es im Text' })}
      <div class="w-grid sd-grid">
        ${miss.length ? `<div class="w-q"><div class="w-warn fo-warn"><span>Noch offen: ${esc(miss.join(', '))}.</span><button type="button" class="btn btn-ghost btn-sm" data-sd="mask">Nachtragen</button></div></div>` : ''}
        ${blocks}
        ${kurzBenutzt(data) ? `<div class="w-q" data-q="kout"><div class="w-out"><div class="w-out-h"><span class="w-lbl">Gefahrenprognose – Kurzfassung fürs Formular <i class="w-hint-i">gehört nicht in den Bericht</i></span><button type="button" class="btn btn-light btn-sm" data-sd="copyk">Kopieren</button></div><pre class="w-out-t" data-live="pgF">${esc(kurzPrognose(data))}</pre></div></div>` : ''}
        ${vg && vg.nrAuto ? '' : `<div class="w-q" data-q="nrs"><span class="w-lbl">Nummern der Abschnitte (wie in der Vorlage: 1 Einsatzanlass und 3 Schilderungen kommen aus den eigenen Abschnitten)</span><div class="hg-nrs">${nums}</div></div>`}
      </div>
      <button type="button" class="btn btn-light fo-wide" data-sd="copyall">Alles kopieren</button>
      ${api.fein()}
      ${api.fuss({ back: { label: 'Bearbeiten', attr: 'data-sd="mask"' }, next: api.danach() })}`;
  }

  function open(d) { V.id = d.id; V.s = d.status === 'fertig' ? 'text' : 'mask'; V.f = 'bet'; V.focus = ''; V.auf = new Set(); }
  /** Kennung der Folie – wechselt sie, beginnt die neue Seite oben; sonst bleibt alles stehen. */
  const key = () => `${V.s}:${V.s === 'mask' ? V.f : ''}`;
  function render(d, api) {
    if (V.id !== d.id) open(d);
    if (!d.data || typeof d.data !== 'object') d.data = {};
    let ch = typeof api.ctx === 'function' && api.ctx() ? nimmt(d.data, api.ctx()) : migrate(d.data);
    if (ch) api.persist(false);
    return V.s === 'text' ? textHtml(d, api) : maskHtml(d, api);
  }
  function mounted() { /* nichts nachzuführen: die Seite bleibt nach einer Auswahl stehen */ }
  function live(api) {
    const data = api.d.data, host = $('#wMain'); if (!host) return;
    for (const k of Object.keys(LIVE)) host.querySelectorAll(`[data-live="${k}"]`).forEach(n => { n.textContent = LIVE[k](data) || '– noch nichts erfasst –'; });
  }
  /** Neue Karte (Kind, weitere Person) in den Blick holen – nach dem Neuzeichnen, damit man gleich eintragen kann. */
  const zeige = q => setTimeout(() => { const el = typeof document !== 'undefined' && document.querySelector(`#wMain [data-q="${q}"]`); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center' }); }, 0);
  function click(e, api) {
    const b = e.target.closest && e.target.closest('[data-sd]'); if (!b || !b.closest('#wMain')) return false;
    const data = api.d.data, a = b.dataset.sd;
    const save = () => { if (api.d.status === 'fertig' && V.s === 'mask') api.d.status = 'entwurf'; api.persist(false); api.render(); };
    switch (a) {
      case 'auf': V.auf.add(b.dataset.k); api.render(); return true;
      case 'set': {
        const path = b.dataset.p, v = b.dataset.v;
        if (b.dataset.ab && str(getPath(data, path)) === v) setPath(data, path, undefined); // zweites Tippen: wieder abwählen
        else setPath(data, path, v);
        if (path === 'ein.oeff' && !getPath(data, 'ein.zutritt') && v !== 'offen' && getPath(data, 'ein.oeff') === v) setPath(data, 'ein.zutritt', v); // wer öffnet, lässt meist auch hinein – änderbar
        save(); return true;
      }
      case 'flip': {
        const path = b.dataset.p, v = b.dataset.v; let a2 = arr(getPath(data, path)).slice(); const k = a2.indexOf(v);
        if (k >= 0) a2.splice(k, 1); else { a2.push(v); const ex = (EXKL[path] || {})[v]; if (ex) a2 = a2.filter(x => !ex.includes(x)); }
        setPath(data, path, a2.length ? a2 : undefined); save(); return true;
      }
      /* Gefahrenprognose: alle Vorschläge einer Folie übernehmen, zu einer Folie springen, Standardsatz ab- und anwählen */
      case 'vorsch': {
        for (const x of vorschlaege(data).filter(y => y.f === b.dataset.f)) { let a2 = arr(getPath(data, x.p)).slice(); if (a2.includes(x.v)) continue; a2.push(x.v); const ex = (EXKL[x.p] || {})[x.v]; if (ex) a2 = a2.filter(y => !ex.includes(y)); setPath(data, x.p, a2); }
        save(); return true;
      }
      case 'kvorsch': { const a2 = arr(getPath(data, 'prog.kl')).slice(); for (const x of kurzVorschlaege(data)) if (!a2.includes(x.v)) a2.push(x.v); setPath(data, 'prog.kl', a2.length ? a2 : undefined); save(); return true; }
      case 'copyk': api.copy(kurzPrognose(data), b); return true;
      case 'geh': if (folien(data).includes(b.dataset.f)) { V.f = b.dataset.f; api.render(); } return true;
      case 'aus': setPath(data, b.dataset.p, getPath(data, b.dataset.p) === false ? undefined : false); save(); return true;
      case 'tog': setPath(data, b.dataset.p, getPath(data, b.dataset.p) ? undefined : true); save(); return true;
      case 'frist': setPath(data, 'gs.saFrist', getPath(data, 'gs.saFrist') === false ? undefined : false); save(); return true;
      case 'schluss': setPath(data, 'prog.schluss', getPath(data, 'prog.schluss') === false ? undefined : false); save(); return true;
      case 'opferstd': { const cur = arr(getPath(data, 'gsm.h')); setPath(data, 'gsm.h', [...new Set([...cur, ...OPFER_STD])]); save(); return true; }
      case 'bsvorlage': {
        const m = data.bsm && typeof data.bsm === 'object' ? data.bsm : (data.bsm = {});
        m.erkl = true; if (!m.wv) m.wv = 'wvrv'; if (m.wv === 'wvrv' && !m.reakt) m.reakt = 'halten';
        m.inh = [...new Set([...arr(m.inh), ...INHALT.map(x => x[0])])]; if (!has(m.zg)) m.zg = '500'; if (m.gegenst == null) m.gegenst = true;
        save(); return true;
      }
      /* Beteiligte: aus dem Vorgang übernehmen oder lösen */
      case 'take': { const r = b.dataset.r, vg = typeof api.ctx === 'function' ? api.ctx() : null, q = arr(vg && vg.leute).find(x => x.key === b.dataset.v); if (!q) return true; personSetzen(data, r, q); V.auf.delete(r); save(); return true; }
      case 'los': { const r = b.dataset.k, o = data[r]; if (o) delete o.ref; data.vgv = { ...(data.vgv || {}), [r + 'frei']: 1 }; V.auf.add(r); save(); return true; }
      /* Gebäude-Baum */
      case 'wset': { const w = wSet(wOf(data), b.dataset.k, b.dataset.v); setPath(data, 'ort.w', w); delete (data.ort || {}).art; save(); return true; }
      case 'wback': { const w = wSet(wOf(data), b.dataset.k); setPath(data, 'ort.w', Object.keys(w).length ? w : undefined); V.auf.add('geb'); save(); return true; }
      /* Kinder und weitere Personen */
      case 'kadd': { const L = kinderOf(data).slice(); L.push({ id: uid() }); data.kinder = { l: L }; save(); zeige(`kind${L.length - 1}`); return true; }
      case 'kdel': { const L = kinderOf(data).slice(); const k = L.splice(Number(b.dataset.i), 1)[0]; data.kinder = L.length ? { l: L } : {}; if (k) for (const p of ['ein.oeff', 'ein.zutritt', 'ein.erwVon']) if (getPath(data, p) === 'k:' + k.id) setPath(data, p, undefined); save(); return true; }
      case 'padd': { const L = weitereOf(data).slice(); L.push({ id: uid() }); data.weitere = L; save(); zeige(`pers${L.length - 1}`); return true; }
      case 'pdel': { const L = weitereOf(data).slice(); const p = L.splice(Number(b.dataset.i), 1)[0]; if (L.length) data.weitere = L; else delete data.weitere; if (p) for (const x of ['ein.oeff', 'ein.zutritt', 'ein.erwVon']) if (getPath(data, x) === 'p:' + p.id) setPath(data, x, undefined); save(); return true; }
      case 'copy': api.copy(abschnitt(data, b.dataset.k), b); return true;
      case 'copyall': api.copy(paket(data), b); return true;
      /* Folie wechseln */
      case 'pf': { const F = folien(data), k = Math.max(0, Math.min(F.length - 1, F.indexOf(V.f) + Number(b.dataset.v))); V.f = F[k]; api.render(); return true; }
      case 'text': {
        const miss = offen(data);
        api.d.status = 'fertig'; V.s = 'text'; api.persist(true); api.render();
        if (miss.length) api.toast(`Fertig – noch offen: ${miss.length} ${miss.length === 1 ? 'Punkt' : 'Punkte'}.`);
        return true;
      }
      case 'mask': V.s = 'mask'; api.render(); return true;
      default: return false;
    }
  }
  function input(e, api) {
    const el = e.target; if (!el.closest || !el.closest('#wMain') || !el.dataset) return false;
    if (el.dataset.k) { setTimeout(() => live(api), 0); return false; } // Anschrift: läuft über den Schreibbereich, der Text zieht nach
    if (!el.dataset.sk) return false;
    setPath(api.d.data, el.dataset.sk, el.value);
    // Nachname der Beteiligten von Hand geändert: die Verknüpfung mit dem Vorgang ist dann gelöst
    const r = /^(gs|bs)\.(vor|nach)name$/.exec(el.dataset.sk); if (r && getPath(api.d.data, r[1] + '.ref')) { delete api.d.data[r[1]].ref; api.d.data.vgv = { ...(api.d.data.vgv || {}), [r[1] + 'frei']: 1 }; }
    api.persist(false); live(api);
    return true;
  }
  function change(e, api) {
    const el = e.target; if (!el.closest || !el.closest('#wMain') || !el.dataset || !el.dataset.sk) return false;
    if (el.type === 'date') { setPath(api.d.data, el.dataset.sk, el.value); api.persist(false); live(api); }
    // Namen und „Kind von“ ändern die Beschriftungen auf der Folie – nach dem Verlassen des Feldes neu zeichnen
    if (/^(gs|bs)\.(vor|nach)name$|^kinder\.l\.\d+\.(vorname|alter)$|^weitere\.\d+\.(vorname|nachname)$/.test(el.dataset.sk)) api.render();
    return true;
  }
  function keydown(e) {
    const el = e.target;
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing || !el.closest || !el.closest('#wMain') || !el.dataset || !el.dataset.sk) return false;
    e.preventDefault(); el.blur(); return true;
  }
  /** ⌘/Strg + Enter: der eine nächste Schritt der Folie – wie der Knopf unten rechts. */
  function submit() { const b = $('#wMain .fo-nav .fo-next'); if (b) b.click(); }

  root.WHGV = Object.freeze({
    id: 'hgv', name: 'Häusliche Gewalt', short: 'Häusliche Gewalt', kurz: 'HG',
    desc: 'Nach der Vorlage: Beteiligte und Kinder, Verletzungen, Tatort, Verhalten, Strafantrag, Maßnahmen gegenüber beiden Seiten (§ 34a PolG NRW), Gefahrenprognose, Sonstiges',
    intro: 'Nach deiner Vorlage: erst Beteiligte und Verletzungen, dann Tatort, Kinder, Zutritt, Verhalten, Strafantrag und die Maßnahmen – Einsatzanlass und Schilderungen als eigene Abschnitte',
    labels: { newBtn: 'Häusliche Gewalt' },
    steps: [],
    title, subtitle, pill,
    plain: paket,
    text: d => ABSCHNITTE.map(([k]) => [nrOf(d, k), titel(d, k), TEXTE[k](d), k]),
    preview: () => '', kurzText: () => '', fahndung: () => '', offen, personalien: () => '',
    screen: { open, render, mounted, click, input, change, keydown, submit, key },
    kontext: { nimmt },
    /* Im Vorgang: die Beteiligten (für Schilderungen, Gewahrsam …) und was zur geschädigten Person schon beantwortet ist */
    vg: { personen: vgPersonen, antworten: vgAntworten },
    /* Eigene Gliederung für den Vorgang: Teile, Überschrift, Text mit und ohne Überschrift; slot = Teil gehört an die Stelle dieses Abschnitts */
    gliederung: { keys: ABSCHNITTE.map(a => a[0]), slot: { ein: 'eintreffen' }, titel, abschnitt, rumpf: (d, k) => TEXTE[k](d) || '', setNr },
    core: { eintreffen, opferText, taeterText, prognoseText, sonstText, abschnitt, paket, offen, P, VERH, kinderText, weitereText, tatort, oertlichkeit, migrate, nimmt, adrOf, wOf, kinderOf, famOf, zusammen, vgPersonen, vgAntworten,
      PG: { NAEHE: PG_NAEHE, VOR: PG_VOR, TAT: PG_TAT, PERS: PG_PERS, OPF: PG_OPF, UG: PG_UG, EH: PG_EH, SY: PG_SY, FOLIEN: PG_FOLIEN, KURZ: PG_KURZ }, kurzPrognose, kurzListe, kurzAllgemein, kurzVorschlaege, naeheText, vorText, gewaltText, rauschText, gsLageText, begruendung, faktoren, vorschlaege, widersprueche, lueckenPg }
  });
})(typeof window !== 'undefined' ? window : globalThis);
