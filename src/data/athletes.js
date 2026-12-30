// Echte Athletinnen und Athleten, Stand Weltcup-Saison 2026/27. Einzige Datei mit echten Namen:
// Zum Austauschen genügt es, diese Liste zu leeren oder zu ersetzen, das Spiel füllt mit erfundenen Namen auf.
// Aufbau: Vorname | Nachname | Geburtsjahr (0 = nicht hinterlegt) | Laufen | Schießen
// Laufen und Schießen sind grobe Spielwerte und keine offiziellen Daten.
const MEN = {
  NOR: ['Johan-Olav|Botn|1999|95|88', 'Sturla Holm|Lægreid|1997|90|94', 'Martin|Uldal|2001|90|85', 'Johannes|Dale-Skjevdal|1997|93|82', 'Vetle Sjåstad|Christiansen|1992|91|84', 'Isak Leknes|Frey|2003|87|85', 'Endre|Strømsheim|1997|86|84', 'Sivert Silsand|Gerhardsen|0|83|83'],
  FRA: ['Éric|Perrot|2001|94|91', 'Quentin|Fillon Maillet|1992|90|87', 'Fabien|Claude|1994|87|86', 'Émilien|Claude|1999|86|83', 'Oscar|Lombardot|0|84|84', 'Valentin|Lejeune|0|83|83', 'Gaëtan|Paturel|0|82|84', 'Théo|Guiraud-Poillot|0|81|80'],
  GER: ['Philipp|Horn|1994|88|81', 'Philipp|Nawrath|1993|88|83', 'Justus|Strelow|1996|81|92', 'Danilo|Riethmüller|1999|85|80', 'David|Zobel|1996|82|86', 'Elias|Seidl|0|80|79', 'Fabian|Kaskel|0|80|79', 'Leonhard|Pfund|0|78|80'],
  SWE: ['Sebastian|Samuelsson|1997|90|84', 'Martin|Ponsiluoma|1995|92|80', 'Jesper|Nelin|1992|83|79', 'Viktor|Brandt|1999|82|81', 'Malte|Stefansson|0|81|83', 'Philip|Lindkvist-Fløtten|0|79|79', 'Melker|Nordgren|0|78|78', 'Oscar|Andersson|0|77|78'],
  ITA: ['Tommaso|Giacomel|2000|94|87', 'Lukas|Hofer|1989|85|85', 'Didier|Bionaz|2000|80|82', 'Patrick|Braunhofer|1998|80|82', 'Elia|Zeni|2001|80|79', 'Nicola|Romanin|1994|78|80'],
  SUI: ['Niklas|Hartweg|2000|84|88', 'Sebastian|Stalder|1998|82|84', 'Joscha|Burkhalter|1996|83|78', 'Jeremy|Finello|1992|79|79', 'James|Pacal|0|74|76', 'Gion|Stalder|0|74|74'],
  AUT: ['Fabian|Müllauer|0|79|77', 'Dominic|Unterweger|0|77|78', 'Patrick|Jakob|0|78|77', 'David|Komatz|1991|75|81', 'Magnus|Oberhauser|0|75|74', 'Lukas|Haslinger|0|74|74'],
  CZE: ['Vítězslav|Hornig|1999|85|79', 'Michal|Krčmář|1991|82|84', 'Jonáš|Mareček|2001|80|78', 'Tomáš|Mikyska|2000|77|81', 'Mikuláš|Karlík|1999|77|78', 'Jakub|Štvrtecký|1999|78|73'],
  FIN: ['Olli|Hiidensalo|1991|84|84', 'Tero|Seppälä|1996|84|80', 'Otto|Invenius|0|79|81', 'Tuomas|Harjula|1998|77|79', 'Heikki|Laitinen|0|75|74', 'Jimi|Klemettinen|0|73|75'],
  UKR: ['Dmytro|Pidrutschnyj|1991|83|84', 'Vitalij|Mandsyn|2003|82|83', 'Anton|Dudtschenko|1996|79|82', 'Bohdan|Borkowskyj|0|77|78', 'Artem|Tyschtschenko|0|76|75', 'Taras|Lesjuk|0|74|75'],
  SLO: ['Jakov|Fak|1987|84|87', 'Anton|Vidmar|0|76|77', 'Lovro|Planko|0|76|76', 'Miha|Dovžan|1994|74|77', 'Alex|Cisar|0|74|73'],
  USA: ['Campbell|Wright|2002|95|88', 'Maxime|Germain|2001|80|80', 'Sean|Doherty|1995|78|80', 'Vaclav|Cervenka|0|73|73', 'Bjorn|Westervelt|0|72|72'],
  KAZ: ['Vladislav|Kireyev|0|73|72', 'Asset|Dyussenov|0|70|71', 'Alexandr|Mukhin|0|68|70'],
  POL: ['Jan|Guńka|2002|77|78', 'Konrad|Badacz|0|75|75', 'Marcin|Zawół|0|74|74', 'Grzegorz|Galica|0|74|73', 'Andrzej|Nędza-Kubiniec|1991|71|74'],
  EST: ['Rene|Zahkna|1994|78|81', 'Kristo|Siimer|1999|78|77', 'Jakob|Kulbin|0|74|74', 'Mark-Markos|Kehva|0|73|73', 'Raido|Ränkel|1990|72|75'],
  LAT: ['Andrejs|Rastorgujevs|1988|84|82', 'Rihards|Lozbers|0|72|72', 'Edgars|Mise|0|71|70', 'Renārs|Birkentāls|0|70|72'],
  LTU: ['Vytautas|Strolia|1992|82|81', 'Maksim|Fomin|2000|75|74', 'Karol|Dombrovski|1992|72|76', 'Nikita|Čigak|0|71|70'],
  BUL: ['Vladimir|Iliev|1987|81|76', 'Blagoj|Todev|2001|76|78', 'Konstantin|Vasilev|0|74|73', 'Anton|Sinapov|0|73|74'],
  SVK: ['Jakub|Borguľa|0|73|72', 'Šimon|Adamov|0|71|71', 'Matej|Baloga|0|69|72'],
  CAN: ['Adam|Runnalls|1998|79|80', 'Logan|Pletz|0|74|74', 'Zachary|Connelly|0|73|73', 'Jasper|Fleming|0|72|73'],
  BEL: ['Florent|Claude|1991|81|82', 'Thierry|Langer|1991|77|79', 'César|Beauvais|0|73|72', 'Marek|Mackels|0|70|71'],
  ROU: ['Dmitrii|Shamaev|1995|77|76', 'George|Colțea|0|73|74', 'George|Buta|0|73|72', 'Raul|Flore|0|70|70'],
};
const WOMEN = {
  NOR: ['Maren|Kirkeeide|2003|93|87', 'Karoline Offigstad|Knotten|1995|86|92', 'Ingrid Landmark|Tandrevold|1996|89|81', 'Marthe Kråkstad|Johansen|0|84|85', 'Juni|Arnekleiv|1999|84|84', 'Siri Galtung|Skar|0|82|82', 'Karoline|Erdal|1997|83|81', 'Gro|Randby|0|80|81'],
  FRA: ['Lou|Jeanmonnot|1998|92|92', 'Océane|Michelon|2002|94|88', 'Julia|Simon|1996|91|87', 'Justine|Braisaz-Bouchet|1996|93|80', 'Camille|Bened|2000|84|87', 'Jeanne|Richard|2002|86|83', 'Paula|Botet|2000|84|83', 'Gilonne|Guigonnat|0|82|82'],
  GER: ['Vanessa|Voigt|1997|82|91', 'Julia|Tannheimer|2005|88|82', 'Janina|Hettich-Walz|1996|84|83', 'Selina|Grotian|2004|83|81', 'Julia|Kink|0|82|79', 'Marlene|Fichtner|0|80|81', 'Johanna|Puff|0|80|80', 'Anna|Weidel|1996|79|80'],
  SWE: ['Elvira|Öberg|1999|95|88', 'Hanna|Öberg|1995|91|89', 'Anna|Magnusson|1995|86|91', 'Ella|Halvarsson|1999|83|86', 'Linn|Gestblom|0|85|79', 'Johanna|Skottheim|1994|79|84', 'Sara|Andersson|0|80|78', 'Johanna|Nordqvist|0|77|78'],
  ITA: ['Lisa|Vittozzi|1995|92|93', 'Michela|Carrara|1997|82|78', 'Hannah|Auchentaller|2001|80|82', 'Rebecca|Passler|2001|79|80', 'Samuela|Comola|1998|78|83', 'Fabiana|Carpella|0|74|76'],
  SUI: ['Lena|Häcki-Groß|1995|86|81', 'Amy|Baserga|2000|83|82', 'Aita|Gasparin|1994|80|82', 'Lea|Meier|2001|79|81', 'Lydia|Hiernickel|0|79|74'],
  AUT: ['Anna|Andexer|0|82|79', 'Anna|Gandler|2001|82|78', 'Anna|Juppe|0|80|83', 'Tamara|Steiner|0|75|78', 'Lea|Rothschopf|0|74|75', 'Kristina|Oberthaler|0|73|74'],
  CZE: ['Markéta|Davidová|1997|86|85', 'Tereza|Voborníková|2000|83|83', 'Lucie|Charvátová|1993|82|77', 'Jessica|Jislová|1994|80|84', 'Kateřina|Pavlů|0|74|75', 'Lucie|Jandurová|0|73|74'],
  FIN: ['Suvi|Minkkinen|1994|86|92', 'Sonja|Leinamo|0|80|79', 'Inka|Hämäläinen|0|78|78', 'Venla|Lehtonen|1995|77|80', 'Noora Kaisa|Keränen|0|74|75'],
  UKR: ['Julija|Dschyma|1990|80|85', 'Anastasija|Merkuschyna|1995|80|82', 'Chrystyna|Dmytrenko|0|80|81', 'Oleksandra|Merkuschyna|0|78|78', 'Daryna|Blaschko|1996|75|80', 'Olena|Horodna|0|75|76'],
  SLO: ['Anamarija|Lampič|1995|92|69', 'Lena|Repinc|2003|79|81', 'Polona|Klemenčič|1997|79|75', 'Manca|Caserman|0|72|76'],
  USA: ['Deedra|Irwin|1992|80|79', 'Margie|Freed|0|78|75', 'Joanne|Reid|1992|77|74', 'Lucinda|Anderson|0|74|75'],
  KAZ: ['Milana|Geneva|0|70|71', 'Aisha|Rakisheva|0|69|70'],
  POL: ['Natalia|Sidorowicz|0|79|80', 'Joanna|Jakieła|1999|79|79', 'Kamila|Żuk|1997|80|76', 'Anna|Mąka|1992|76|79'],
  EST: ['Tuuli|Tomingas|1995|81|79', 'Regina|Ermits|1996|79|78', 'Susan|Külm|1996|78|79', 'Johanna|Talihärm|1993|76|79'],
  LAT: ['Baiba|Bendika|1991|83|83', 'Estere|Volfa|0|74|75', 'Sanita|Buliņa|0|73|73', 'Annija|Sabule|0|70|71'],
  LTU: ['Natalija|Kočergina|0|76|76', 'Lidija|Žurauskaitė|0|74|75', 'Judita|Traubaitė|0|74|74', 'Sara|Urumova|0|70|71'],
  BUL: ['Milena|Todorova|1998|82|81', 'Lora|Hristova|2003|79|82', 'Valentina|Dimitrova|0|75|76', 'Maria|Zdravkova|0|75|74'],
  SVK: ['Anastasiya|Kuzmina|1984|83|80', 'Ema|Kapustová|0|75|75', 'Mária|Remeňová|0|73|74', 'Zuzana|Remeňová|0|73|73'],
  CAN: ['Benita|Peiffer|0|78|78', 'Nadia|Moser|1997|79|77', 'Pascale|Paradis|0|77|77', 'Shilo|Rousseau|0|75|76'],
  BEL: ['Lotte|Lie|1994|83|87', 'Maya|Cloetens|2001|84|81', 'Eve|Bouvard|0|74|74', 'Rieke|De Maeyer|0|69|72'],
  ROU: ['Anastasia|Tolmacheva|1995|78|78'],
};

const read = (table, gender) => Object.entries(table).flatMap(([nation, list]) => list.map((row) => {
  const [first, last, born, ski, shoot] = row.split('|');
  return { nation, gender, first, last, born: Number(born), ski: Number(ski), shoot: Number(shoot) };
}));
export const ROSTER = [...read(MEN, 'm'), ...read(WOMEN, 'f')];
