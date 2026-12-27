/* Inhalte fürs Erleben. area = Lebensbereich, lvl 1 bis 5 = wie viel Überwindung.
   DAILY dauert 5 bis 30 Minuten, WEEKLY ein paar Stunden und bekommt einen Termin. Am Ende optional die Monate, in denen es passt. */
(function (root) {
  const M = 'menschen', D = 'draussen', K = 'koerper', N = 'koennen';
  const DAILY = [
    ['gruessen', M, 1, 5, 'Grüß drei Leute, die du nicht kennst', 'Blickkontakt, ein Hallo, weitergehen. Mehr nicht.'],
    ['danke', M, 1, 5, 'Sag jemandem, wofür du dankbar bist', 'Je genauer, desto schöner. Am besten persönlich.'],
    ['anruf', M, 1, 10, 'Ruf jemanden an, statt zu schreiben', 'Es braucht keinen Grund. „Ich wollte deine Stimme hören“ reicht.'],
    ['kompliment', M, 2, 5, 'Mach jemandem ein ehrliches Kompliment', 'Nimm etwas, das die Person selbst entschieden hat.'],
    ['altfreund', M, 2, 15, 'Melde dich bei jemandem, den du aus den Augen verloren hast', 'Fang mit einer gemeinsamen Erinnerung an.'],
    ['smalltalk', M, 3, 5, 'Fang mit einer fremden Person ein kurzes Gespräch an', 'An der Kasse, im Treppenhaus, an der Haltestelle.'],
    ['ort', M, 3, 10, 'Frag eine fremde Person nach ihrem Lieblingsort', '„Ich suche neue Ecken hier, was mögen Sie?“'],
    ['cafe', M, 3, 30, 'Trink allein etwas im Café, ganz ohne Handy', 'Lass es in der Tasche und schau zu, was passiert.'],
    ['frage', M, 4, 10, 'Stell eine Frage, die du dich sonst nicht traust', 'Bei der Arbeit, in der Familie oder unter Freunden.'],
    ['nein', M, 4, 5, 'Sag heute einmal freundlich Nein', 'Zu etwas, das du sonst nur aus Gewohnheit zusagst.'],
    ['kaffee', M, 5, 10, 'Lad jemanden auf einen Kaffee ein, den du kaum kennst', 'Schlag gleich einen Tag vor, das macht das Ja leichter.'],
    ['ansprechen', M, 5, 15, 'Klär etwas, das zwischen dir und jemandem steht', 'Beginn mit dem, was dir an der Person wichtig ist.'],

    ['himmel', D, 1, 10, 'Schau zehn Minuten nur in den Himmel', 'Tagsüber Wolken, abends Sterne.'],
    ['fenster', D, 1, 10, 'Trink dein nächstes Getränk draußen', 'Balkon, Bank oder Bordstein. Das Wetter ist egal.'],
    ['neuerweg', D, 1, 20, 'Geh einen Weg, den du noch nie gegangen bist', 'Bieg einmal anders ab als sonst.'],
    ['spazieren', D, 2, 20, 'Geh 20 Minuten spazieren, ohne Kopfhörer', 'Merk dir drei Geräusche und erzähl jemandem davon.'],
    ['baum', D, 2, 15, 'Finde heraus, welcher Baum vor deiner Tür steht', 'Frag jemanden, bevor du suchst.'],
    ['station', D, 2, 25, 'Steig eine Station früher aus und lauf den Rest', 'Mit dem Auto: Park weiter weg als nötig.'],
    ['muell', D, 3, 15, 'Sammle draußen zehn Stück Müll auf', 'Nimm eine Tüte und Handschuhe mit.'],
    ['regen', D, 3, 20, 'Geh raus, auch wenn das Wetter schlecht ist', 'Gute Jacke, 20 Minuten. Bei Gewitter und Sturm bleibst du drin.'],
    ['ohnekarte', D, 3, 30, 'Lauf 30 Minuten ohne Ziel und ohne Karte', 'An jeder Ecke entscheidet dein Bauch.'],
    ['dunkel', D, 4, 25, 'Geh heute Abend eine Runde im Dunkeln', 'Auf Wegen, die du kennst, gern zu zweit.'],
    ['sonne', D, 4, 30, 'Schau dir den nächsten Sonnenaufgang draußen an', 'Stell dir heute den Wecker und leg warme Sachen bereit.'],
    ['essen', D, 5, 30, 'Iss eine ganze Mahlzeit draußen, egal bei welchem Wetter', 'Thermoskanne, warme Jacke, schöner Platz.'],

    ['treppe', K, 1, 5, 'Nimm heute jede Treppe', 'Kein Aufzug, keine Rolltreppe, den ganzen Tag.'],
    ['strecken', K, 1, 10, 'Streck dich zehn Minuten lang auf dem Boden', 'Langsam, bis der Atem ruhig wird.'],
    ['barfuss', K, 1, 10, 'Geh zehn Minuten barfuß', 'Draußen auf Gras, bei Kälte in der Wohnung.'],
    ['kniebeugen', K, 2, 15, 'Schaff heute 50 Kniebeugen, über den Tag verteilt', 'Zum Beispiel fünf Runden mit je zehn.'],
    ['tanzen', K, 2, 5, 'Tanz ein ganzes Lied lang durch', 'Allein im Zimmer zählt.'],
    ['plank', K, 3, 5, 'Halte den Unterarmstütz, so lange du kannst', 'Merk dir die Zeit. Beim nächsten Mal willst du sie schlagen.'],
    ['kalt', K, 3, 5, 'Dusch am Ende 30 Sekunden kalt', 'Fang bei den Füßen an. Bei Herzproblemen lässt du es aus.'],
    ['laufen', K, 3, 20, 'Lauf 15 Minuten, so langsam du willst', 'Du solltest dabei noch reden können.'],
    ['mitmachen', K, 4, 30, 'Such dir einen Sportkurs und melde dich zum Probetraining an', 'Heute zählt die Anmeldung.'],
    ['zusammen', K, 4, 30, 'Beweg dich heute mit jemandem zusammen', 'Spaziergang, Tischtennis, Dehnen. Hauptsache zu zweit.'],
    ['hundert', K, 5, 30, 'Mach heute 100 Liegestütze, über den Tag verteilt', 'An der Wand oder auf den Knien zählt genauso.'],

    ['linkehand', N, 1, 5, 'Putz dir die Zähne mit der anderen Hand', 'Klingt leicht. Ist es nicht.'],
    ['schublade', N, 1, 15, 'Räum eine einzige Schublade komplett auf', 'Alles raus, und nur zurück, was du wirklich brauchst.'],
    ['blind', N, 1, 10, 'Zeichne dein Zimmer, ohne auf das Blatt zu schauen', 'Es soll gar nicht schön werden.'],
    ['still', N, 2, 10, 'Sitz zehn Minuten still, ohne etwas zu tun', 'Kein Handy, keine Musik. Langeweile ist das Ziel.'],
    ['gedicht', N, 2, 15, 'Lern vier Zeilen auswendig und sag sie jemandem auf', 'Ein Gedicht, ein Liedtext oder ein Zitat.'],
    ['kochen', N, 2, 30, 'Koch etwas nur aus dem, was schon da ist', 'Einkaufen ist heute verboten.'],
    ['brief', N, 3, 20, 'Schreib jemandem einen Brief mit der Hand', 'Eine halbe Seite genügt. Abschicken gehört dazu.'],
    ['aufschieben', N, 3, 30, 'Erledige eine Sache, die du seit Wochen aufschiebst', 'Nimm die kleinste, die dir gerade einfällt.'],
    ['verschenken', N, 3, 15, 'Verschenk etwas, das du nicht mehr brauchst', 'An jemanden, der sich darüber freut.'],
    ['reparieren', N, 4, 30, 'Reparier etwas, das schon länger kaputt ist', 'Ein Knopf, eine Schraube, ein Reifen. Strom lässt du aus.'],
    ['zeigen', N, 4, 20, 'Lass dir von jemandem etwas zeigen, das du nicht kannst', 'Ein Griff, ein Rezept, ein Trick. Frag einfach.'],
    ['vorzeigen', N, 5, 15, 'Zeig jemandem etwas, das du selbst gemacht hast', 'Auch wenn es noch nicht fertig ist.']
  ].map(([id, area, lvl, min, t, tip]) => ({ id, area, lvl, min, t, tip }));

  const WEEKLY = [
    ['einladen', M, 3, 'Lad Leute zum Essen ein und koch selbst', 'Nudeln reichen. Es geht um den Abend.'],
    ['helfen', M, 2, 'Hilf jemandem einen halben Tag lang', 'Frag konkret: „Womit kann ich dir am Samstag helfen?“'],
    ['spieleabend', M, 3, 'Richte einen Spieleabend aus', 'Drei Leute, ein Spiel, etwas zu knabbern.'],
    ['neueleute', M, 2, 'Geh zu einem Treffen, bei dem du niemanden kennst', 'Verein, Lauftreff, Lesekreis. Bleib mindestens eine Stunde.'],
    ['familie', M, 2, 'Besuch jemanden aus deiner Familie und frag nach früher', 'Eine gute erste Frage: „Wie war dein erster Job?“'],
    ['ehrenamt', M, 3, 'Pack einmal bei etwas Ehrenamtlichem mit an', 'Tafel, Tierheim, Sportverein. Ein Anruf vorher genügt.'],
    ['ausflug', D, 3, 'Fahr an einen Ort in der Nähe, an dem du noch nie warst', 'Höchstens eine Stunde entfernt, Hauptsache neu.'],
    ['gipfel', D, 2, 'Sonnenaufgang auf dem höchsten Punkt deiner Gegend', 'Schau am Vorabend, wann die Sonne aufgeht, und nimm Tee mit.'],
    ['offline', D, 4, 'Verbring einen halben Tag draußen, ganz ohne Handy', 'Sag vorher den wichtigsten Leuten Bescheid.'],
    ['wasser', D, 3, 'Verbring einen Nachmittag am Wasser', 'See, Fluss oder Kanal. Einmal ganz herumlaufen, wenn es geht.'],
    ['feuer', D, 3, 'Mach mit anderen ein Feuer an einer erlaubten Stelle', 'Öffentlicher Grillplatz oder Feuerschale. Nicht bei Waldbrandgefahr.'],
    ['endstation', D, 3, 'Fahr mit Bus oder Bahn bis zur Endstation und schau dich um', 'Bleib mindestens eine Stunde dort.'],
    ['wandern', K, 3, 'Lauf zehn Kilometer am Stück', 'Gehen zählt. Mit einer guten Pause in der Mitte.'],
    ['neuersport', K, 2, 'Probier eine Sportart aus, die du noch nie gemacht hast', 'Bouldern, Badminton, Eislaufen. Ausrüstung kann man oft leihen.'],
    ['schwimmen', K, 2, 'Geh schwimmen und bleib eine ganze Stunde', 'Im Schwimmbad, danach in Ruhe aufwärmen.'],
    ['rad', K, 3, 'Mach eine Radtour mit einem Ziel, auf das du dich freust', 'Eisdiele, Aussicht oder ein Freund.', [4, 5, 6, 7, 8, 9, 10]],
    ['tanzkurs', K, 2, 'Geh tanzen oder in einen Schnupperkurs', 'Alle dort haben einmal angefangen.'],
    ['spielplatz', K, 2, 'Verabrede dich zu einem Spiel mit Ball', 'Tischtennis im Park zählt.', [4, 5, 6, 7, 8, 9, 10]],
    ['bauen', N, 3, 'Bau, back oder bastel etwas, das am Abend fertig ist', 'Etwas zum Anfassen, das vorher nicht da war.'],
    ['museum', N, 2, 'Geh in ein Museum und such dir ein einziges Lieblingsstück', 'Bleib zehn Minuten davor stehen.'],
    ['konzert', N, 3, 'Geh zu etwas Live: Konzert, Lesung, Theater', 'Klein und unbekannt ist oft am besten.'],
    ['markt', N, 2, 'Kauf auf dem Markt etwas, das du noch nie zubereitet hast', 'Frag am Stand, wie man es am besten macht.'],
    ['werkstatt', N, 3, 'Lern einen Nachmittag lang etwas von jemandem, der es kann', 'Repair-Café, Töpferkurs oder die Nachbarin.'],
    ['fotowalk', N, 2, 'Halte deine Gegend in genau zwölf Fotos fest', 'Danach steckst du das Handy weg und schaust sie erst abends an.']
  ].map(([id, area, h, t, tip, months]) => ({ id, area, h, t, tip, ...(months ? { months } : {}) }));
  const AREAS = { [M]: 'Menschen', [D]: 'Draußen', [K]: 'Körper', [N]: 'Können' };
  const api = { DAILY, WEEKLY, AREAS };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.CONTENT = api;
})(typeof self !== 'undefined' ? self : this);
