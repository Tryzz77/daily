{
// Fakten zu Rauchen, Alkohol und Schlaf: [Text, Quelle]. Nachgelesen am 2. Januar 2027.
const SRC = {
  who: ['WHO', 'https://www.who.int/docs/default-source/campaigns-and-initiatives/world-no-tobacco-day-2020/wntd-tobacco-fact-sheet.pdf'],
  atlas: ['Tabakatlas 2025, aponet.de', 'https://www.aponet.de/artikel/tabakatlas-2025-rauchen-verursacht-131000-todesfaelle-in-deutschland-32165'],
  bioeg: ['BIÖG', 'https://www.uni-wuerzburg.de/fileadmin/99122100/2025/ja__ich_werde_rauchfrei_bioeg.pdf'],
  bund: ['gesund.bund.de', 'https://gesund.bund.de/rauchen'],
  krebs: ['US-Gesundheitsbehörde CDC', 'https://www.cdc.gov/tobacco/about/cigarettes-and-cancer.html'],
  herz: ['US-Gesundheitsbehörde CDC', 'https://www.cdc.gov/tobacco/about/cigarettes-and-cardiovascular-disease.html'],
  stopp: ['US-Gesundheitsbehörde CDC', 'https://www.cdc.gov/tobacco/about/benefits-of-quitting.html'],
  whostopp: ['WHO', 'https://www.who.int/news-room/questions-and-answers/item/tobacco-health-benefits-of-smoking-cessation'],
  tk: ['Techniker Krankenkasse', 'https://www.tk.de/techniker/gesundheit-und-medizin/behandlungen-und-medizin/sucht/rauchenentwoehnung-nach-der-letzten-zigarette-2015692?tkcm=aaus'],
  aok: ['AOK', 'https://www.aok.de/pk/magazin/koerper-psyche/sucht/rauchen-aufhoeren-tipps-und-vorteile-des-rauchstopps/'],
  alk: ['WHO', 'https://www.who.int/news-room/fact-sheets/detail/alcohol'],
  alkkrebs: ['WHO Europa', 'https://www.who.int/europe/news-room/fact-sheets/item/alcohol-and-cancer'],
  bmg: ['Bundesgesundheitsministerium', 'https://www.bundesgesundheitsministerium.de/service/begriffe-von-a-z/a/alkohol.html'],
  dkfz: ['Deutsches Krebsforschungszentrum', 'https://www.dkfz.de/fileadmin/user_upload/Krebspraevention/Download/pdf/FzA/FzA_2026_Ohne-Alkohol_Sp%C3%BCrbare-Vorteile-f%C3%BCr-die-Gesundheit.pdf'],
  dak: ['DAK', 'https://www.dak.de/dak/meine-gesundheit/alkoholfrei-leben-2530334.html'],
  aokalk: ['AOK', 'https://www.aok.de/pk/magazin/ernaehrung/gesunde-ernaehrung/alkoholverzicht-das-bringt-alkoholfasten-wirklich/?ref=nooze.fit'],
  nsw: ['NSW Health, Australien', 'https://yourroom.health.nsw.gov.au/whats-new/Pages/health-benefits-when-you-stop-drinking.aspx'],
  schlaf: ['gesund.bund.de', 'https://gesund.bund.de/gut-schlafen'],
  cdcschlaf: ['US-Gesundheitsbehörde CDC', 'https://www.cdc.gov/sleep/about/index.html'],
  nih: ['US-Gesundheitsinstitut NIH', 'https://www.nhlbi.nih.gov/files/docs/public/sleep/healthy_sleep.pdf']
};
const TOPIC = {};
// harm: warum es gefährlich ist, gain: was das Aufhören bringt
TOPIC.rauchen = { title: 'Darum hörst du auf', harm: [
  ['Wer raucht, verliert im Schnitt zehn Jahre seines Lebens.', 'bioeg'],
  ['Rauchen macht Herzkrankheiten und Schlaganfälle zwei- bis viermal so wahrscheinlich.', 'herz'],
  ['Tabakrauch enthält mehr als 7.000 Chemikalien. Mindestens 69 davon können Krebs auslösen.', 'krebs'],
  ['In Deutschland starben 2023 rund 131.000 Menschen an den Folgen des Rauchens. Das war jeder siebte Todesfall.', 'atlas'],
  ['Selbst bei weniger als fünf Zigaretten am Tag kann eine Herz-Kreislauf-Erkrankung beginnen.', 'herz'],
  ['Wer raucht, hat ein etwa 25‑mal so hohes Risiko für Lungenkrebs wie jemand, der nicht raucht.', 'krebs'],
  ['Tabak tötet bis zur Hälfte der Menschen, die ihn konsumieren.', 'who'],
  ['Wunden heilen langsamer, wenn du rauchst. Auch Zahnfleischentzündungen werden wahrscheinlicher.', 'bund'],
  ['Fast 20 Prozent aller neuen Krebserkrankungen gehen auf das Rauchen zurück.', 'atlas'],
  ['Dein Rauch trifft auch andere: Passivrauchen verursacht Herzkrankheiten und Schlaganfälle.', 'herz'],
  ['Rauchen macht dich anfälliger für Grippe und Lungenentzündungen.', 'bund']
], gain: [
  ['Schon Minuten nach der letzten Zigarette sinkt dein Puls.', 'stopp'],
  ['Mit dem Rauchen aufzuhören kann dir bis zu zehn Lebensjahre zurückgeben.', 'stopp'],
  ['In den ersten zwei Tagen ist der Entzug am stärksten. Nach sieben bis zehn Tagen wird er oft deutlich schwächer.', 'bioeg'],
  ['Im ersten Jahr ohne Zigaretten lassen Husten und Kurzatmigkeit nach.', 'stopp'],
  ['Nach ein bis zwei Jahren ohne Zigaretten ist dein Risiko für einen Herzinfarkt stark gesunken.', 'stopp'],
  ['Zehn bis fünfzehn Jahre nach dem Aufhören ist dein zusätzliches Risiko für Lungenkrebs halbiert.', 'stopp']
] };
TOPIC.alkohol = { title: 'Darum hörst du auf', harm: [
  ['Alkohol verursacht mindestens sieben Arten von Krebs, darunter Brustkrebs, Leberkrebs und Darmkrebs.', 'alkkrebs'],
  ['Alkohol ist ein wesentlicher Risikofaktor für mehr als 200 Erkrankungen.', 'bmg'],
  ['Weltweit starben 2019 rund 2,6 Millionen Menschen durch Alkohol.', 'alk'],
  ['Beim Krebsrisiko gibt es keine sichere Menge Alkohol.', 'alkkrebs'],
  ['In Deutschland starben 2021 rund 47.500 Menschen durch hohen Alkoholkonsum.', 'bmg'],
  ['Viele Schäden durch Alkohol sind Verletzungen, zum Beispiel durch Verkehrsunfälle.', 'alk'],
  ['Schon kleine Mengen erhöhen das Risiko für die meisten Krebsarten, die mit Alkohol zusammenhängen.', 'alkkrebs'],
  ['In Deutschland waren 2024 etwa 2,2 Millionen Menschen alkoholabhängig.', 'bmg'],
  ['401.000 Krebstodesfälle weltweit gingen 2019 auf Alkohol zurück.', 'alk'],
  ['Fast ein Drittel der Brustkrebsfälle durch Alkohol in Europa entstand 2020 bei höchstens ein bis zwei Getränken am Tag.', 'alkkrebs']
], gain: [
  ['Schon nach wenigen Wochen ohne Alkohol kann sich dein Schlaf deutlich verbessern.', 'dkfz'],
  ['Eine Fettleber kann sich zurückbilden, wenn du keinen Alkohol trinkst.', 'dkfz'],
  ['Schon nach einem Monat ohne Alkohol können sich Körper und Psyche spürbar erholen.', 'dkfz'],
  ['Wer abhängig ist, sollte nicht allein von heute auf morgen aufhören. Ein Entzug gehört immer in ärztliche Begleitung.', 'dkfz'],
  ['Ohne Alkohol kann sich dein Blutdruck wieder normalisieren.', 'dkfz'],
  ['Je weniger und seltener du Alkohol trinkst, desto geringer ist dein Krebsrisiko.', 'dkfz'],
  ['Weniger oder kein Alkohol gibt dir die Chance, Gewicht zu verlieren.', 'dkfz']
] };
TOPIC.schlaf = { title: 'Darum ist guter Schlaf wichtig', gain: [
  ['Im Schlaf sortiert und festigt dein Gehirn, was du am Tag gesehen und gelernt hast.', 'schlaf'],
  ['Genug Schlaf kann dein Risiko für Diabetes Typ 2, Herzkrankheiten, Bluthochdruck und Schlaganfall senken.', 'cdcschlaf'],
  ['Während du schläfst, wird dein Immunsystem gestärkt.', 'schlaf'],
  ['Unfälle durch Übermüdung am Steuer sind genauso tödlich wie Unfälle durch Alkohol am Steuer.', 'nih'],
  ['Erwachsene bis 60 Jahre sollten mindestens sieben Stunden pro Nacht schlafen.', 'cdcschlaf'],
  ['Im Schlaf schüttet dein Körper Wachstumshormone aus. So erholen sich Muskeln, Knochen und Organe.', 'schlaf'],
  ['Genug Schlaf kann Stress abbauen und deine Laune verbessern.', 'cdcschlaf'],
  ['Schlaf gibt deinem Herzen und deinen Gefäßen eine dringend nötige Pause.', 'nih'],
  ['Wer genug schläft, kann seltener krank werden.', 'cdcschlaf'],
  ['Nach einer Grippeimpfung bildeten Menschen mit Schlafmangel in einer Studie weniger als halb so viele Antikörper wie ausgeschlafene.', 'nih'],
  ['Schlaf steuert deinen Appetit mit und hilft dir, dein Gewicht zu halten.', 'nih'],
  ['Genug Schlaf kann Aufmerksamkeit und Gedächtnis verbessern.', 'cdcschlaf']
] };
// Was sich im Körper erholt: [ab so vielen freien Tagen, Zeitraum, Text, Quelle]. Statistische Werte, aufsteigend sortiert.
const HEAL = { rauchen: [
  [1, '20 Minuten', 'Dein Puls und dein Blutdruck sinken.', 'whostopp'],
  [1, '12 Stunden', 'Das giftige Kohlenmonoxid in deinem Blut ist auf einen normalen Wert gesunken.', 'whostopp'],
  [2, '24 Stunden', 'In deinem Blut ist kein Nikotin mehr.', 'stopp'],
  [2, '2 Tage', 'Du riechst und schmeckst spürbar besser.', 'tk'],
  [7, '1 Woche', 'Der Entzug wird jetzt oft deutlich schwächer.', 'bioeg'],
  [14, '2 Wochen', 'Deine Durchblutung und deine Lungenfunktion beginnen, sich zu verbessern.', 'whostopp'],
  [30, '1 Monat', 'Husten und Kurzatmigkeit lassen nach.', 'whostopp'],
  [90, '3 Monate', 'Deine Lunge arbeitet deutlich besser und dein Kreislauf ist stabiler.', 'aok'],
  [270, '9 Monate', 'Lunge und Atemwege haben sich erholt. Du hast seltener Infekte und Wunden heilen besser.', 'tk'],
  [365, '1 Jahr', 'Dein Risiko für eine koronare Herzkrankheit ist nur noch etwa halb so hoch wie beim Weiterrauchen.', 'whostopp'],
  [730, '2 Jahre', 'Dein Risiko für einen Herzinfarkt ist stark gesunken.', 'stopp'],
  [1825, '5 Jahre', 'Dein Risiko für Krebs in Mund, Rachen, Speiseröhre und Harnblase ist auf die Hälfte gesunken.', 'tk'],
  [3650, '10 Jahre', 'Dein Risiko für Lungenkrebs ist etwa halb so hoch wie beim Weiterrauchen.', 'whostopp'],
  [5475, '15 Jahre', 'Dein Risiko für eine koronare Herzkrankheit ist wieder so niedrig wie bei Menschen, die nie geraucht haben.', 'whostopp']
], alkohol: [
  [2, '24 Stunden', 'Dein Körper hat den Alkohol abgebaut und dein Blutzucker beginnt, sich zu normalisieren.', 'nsw'],
  [7, '1 Woche', 'Du schläfst oft besser und hast morgens mehr Energie.', 'nsw'],
  [14, '2 Wochen', 'Dein Immunsystem ist gestärkt und Heißhunger lässt nach.', 'dak'],
  [28, '4 Wochen', 'Dein Blutdruck sinkt und deine Leber beginnt, sich zu erholen.', 'dak'],
  [30, '1 Monat', 'Blähungen und Sodbrennen lassen meist nach. Auch deine Haut kann besser aussehen.', 'nsw'],
  [42, '6 Wochen', 'Deine Blutwerte können sich stark verbessert haben.', 'aokalk'],
  [90, '3 Monate', 'Die Botenstoffe in deinem Gehirn sind wieder im Gleichgewicht und dein Selbstwertgefühl steigt.', 'dak'],
  [180, '6 Monate', 'Wenn du mäßig getrunken hast, kann sich ein Leberschaden ganz zurückgebildet haben.', 'nsw'],
  [365, '1 Jahr', 'Dein Krebsrisiko ist geringer, und deiner Leber und deiner Psyche geht es besser.', 'aokalk'],
  [1095, '3 Jahre', 'Dein Krebsrisiko sinkt weiter. In einer großen Studie gab es nach drei bis sieben Jahren 4 Prozent weniger Krebs durch Alkohol.', 'nsw']
] };
// Hinweis unter den Etappen; warn steht nur in der ersten Woche da
const NOTE = {
  rauchen: { text: 'Das sind Durchschnittswerte. Bei dir kann es schneller oder langsamer gehen.' },
  alkohol: { text: 'Das sind Durchschnittswerte. Wie schnell es bei dir geht, hängt auch davon ab, wie viel du vorher getrunken hast.', warn: 'Zitterst oder schwitzt du, seit du nichts mehr trinkst? Dann hol dir ärztliche Hilfe. Bei einer Abhängigkeit kann plötzliches Aufhören gefährlich sein.' }
};
// Was guter Schlaf bewirkt
const SLEEP = { groups: [
  ['Während du schläfst', ['Dein Immunsystem wird gestärkt.', 'Dein Gehirn festigt, was du am Tag gelernt hast.', 'Muskeln, Knochen und Organe erholen sich.', 'Herz und Gefäße bekommen eine Pause.']],
  ['Am nächsten Tag', ['Du bist aufmerksamer und merkst dir mehr.', 'Du hast weniger Stress und bessere Laune.', 'Du bist sicherer im Straßenverkehr unterwegs.']],
  ['Auf Dauer', ['Du wirst seltener krank.', 'Du hältst dein Gewicht leichter.', 'Dein Risiko für Bluthochdruck, Herzkrankheiten, Schlaganfall und Diabetes Typ 2 sinkt.']]
], sources: ['schlaf', 'cdcschlaf', 'nih'].map((k, i) => [['gesund.bund.de', 'CDC', 'NIH'][i], SRC[k][1]]) };
// Erreichte Etappen (neueste zuerst), nächste Etappe und Fortschritt dorthin
function healing(topic, days) {
  const all = (HEAL[topic] || []).map(([from, time, text, src]) => ({ from, time, text, source: SRC[src][0], link: SRC[src][1] }));
  if (!all.length) return null;
  const done = all.filter(x => x.from <= days).reverse(), next = all.find(x => x.from > days) || null, base = done[0]?.from || 0;
  return { note: NOTE[topic], done, next, left: next ? next.from - days : 0, part: next ? (days - base) / (next.from - base) : 1, fresh: done[0] && days - done[0].from < (days < 7 ? 1 : 3) ? done[0] : null };
}
// Abwechselnd zwei Gefahren und ein Gewinn. Jede Liste läuft ganz durch, bevor sich etwas wiederholt.
const turns = {};
function nextFact(topic, harmOnly) {
  const t = TOPIC[topic], where = 'tracker-fakt-' + topic;
  let turn = turns[topic];
  if (!turn) {
    const any = () => Math.floor(Math.random() * 99);
    turn = turns[topic] = { n: any(), harm: any(), gain: any() };
    try { Object.assign(turn, JSON.parse(localStorage.getItem(where))); } catch { /* ohne Speicher beginnt es zufällig */ }
  }
  const which = !t.harm || (!harmOnly && ++turn.n % 3 === 0) ? 'gain' : 'harm', list = t[which];
  turn[which] = ((turn[which] | 0) + 1) % list.length;
  try { localStorage.setItem(where, JSON.stringify(turn)); } catch { /* siehe oben */ }
  const [text, src] = list[turn[which]];
  return { title: t.title, text, source: SRC[src][0], link: SRC[src][1] };
}
// Erkennt das Thema am Namen, aber nicht „Verbrauch“ oder „Schwein“. Dampfen hat andere Risiken und bleibt außen vor.
function topicOf(h) {
  if (h.kind !== 'not') return /schlaf(?!zimmer|anzug)/i.test(h.name) ? 'schlaf' : null;
  if (/(^|[^b])rauch|zigar|tabak|kippe/i.test(h.name)) return 'rauchen';
  return /alkohol|(^|[^a-zäöüß])(bier|wein)|(rot|weiß)wein|schnaps/i.test(h.name) && !/weinen/i.test(h.name) ? 'alkohol' : null;
}
Object.assign(globalThis, { nextFact, topicOf, healing, SLEEP });
if (typeof module !== 'undefined') module.exports = { nextFact, topicOf, healing, TOPIC, HEAL, SRC };
}
