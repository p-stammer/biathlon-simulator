# Biathlon-Karriere

Biathlon-Spiel als Web-App, gebaut für das iPhone im Hochformat. Kein Build-Schritt, keine Abhängigkeiten zur Laufzeit außer dem mitgelieferten Three.js.

- **Starten:** `npm start`, dann http://localhost:8080 öffnen
- **Testen:** `npm test` (Node 22)
- **Auf dem iPhone:** Seite in Safari öffnen, Teilen, „Zum Home-Bildschirm“

## Freier Schießstand

Über das Hauptmenü kannst du ohne Karriere fünf Schüsse mit einem Routinier üben. Mit Spielstand nutzt du deine eigenen Fähigkeiten. Wähle Anschlag, konstanten Puls und Seitenwind. Zum Zielen ziehen und gedrückt halten, dann mit dem zweiten Finger oder der Leertaste auslösen. Die Übung ändert die Karriere nicht.

Das Trefferbild zeigt die Lage der Schüsse und den Zeitpunkt im Atemzyklus. Der weiße Ring begrenzt die Trefferzone. Pfeile zeigen die Richtung weiter Fehlschüsse. Im Rennen findest du die Trefferbilder der selbst abgegebenen Schüsse in der Analyse.

## Karriere spielen

- Talente beginnen mit einem Sprint im IBU-Cup. Dort gibt es drei Aufstiegspunkte für die Top 5, zwei für die Plätze 6 bis 15 und einen für alle weiteren Plätze. Drei Punkte garantieren die nächste Nominierung.
- Routinier, Weltstar und Comeback starten mit zwei garantierten Weltcup-Wochenenden. Eine Top-40-Platzierung im Weltcup oder bei der WM sichert das nächste Wochenende. Die Spielregeln sind vereinfacht.
- In der Vorbereitung lässt sich ein Formhöhepunkt festlegen. Vor jeder Wettkampfwoche stehen ein Trainergespräch und die Wahl des Trainings an. Die Werte im Kopfbereich lassen sich aufklappen.
- Vor dem Training siehst du die zu erwartenden Punkte je Bereich und die Müdigkeit vor und nach dem Training. Die Zahl am Reiter „Athlet“ zeigt die verfügbaren ganzen Punkte.
- „Athlet“ bietet eigene Ansichten für Fähigkeiten, Schießen, Rennanalyse und Bilanz. Die Saisonquote erfasst ab diesem Update alle eigenen Rennen einschließlich Simulationen und Nachladern.
- Nach einer Serie mit mindestens zwei Fehlern kann der Trainer ein Schießziel anbieten. Mindestens vier Treffer in der ersten Serie des vereinbarten Anschlags beim nächsten Start außerhalb einer Staffel bringen bis zu sechs Punkte Selbstvertrauen. Bei weniger Treffern sinkt es um bis zu zwei Punkte.
- „Kurz“ hat je nach Austragungsort einen bis drei Anstiege. Das Höhenprofil im Kalender gilt pro Runde. Der Gesamtanstieg in der Rennvorschau summiert die Höhenmeter aller Runden des eigenen Abschnitts. Alte Kurzstreckenrekorde bleiben getrennt im Archiv.
- Vor dem Rennen die Prognose prüfen und Wachs sowie Ski wählen. Universalwachs ist temperaturunabhängig. Mehr Kurvenhalt kostet etwas Gleitgeschwindigkeit. Die Auswahl bleibt bis zur nächsten Änderung bestehen.
- Unter „Kalender“ stehen die Wettbewerbe und deine Platzierungen. „Athlet“ zeigt die letzte Rennanalyse, persönliche Bestzeiten und die Bilanz vergangener Saisons.
- Im Zeitvergleich nach dem Rennen kannst du eine andere Person aus dem Feld auswählen. Die Laufzeit umfasst auch die Schießstandgasse. Die Zeit auf der Matte und die Strafrunden oder Strafsekunden werden separat ausgewiesen. In der Verfolgung siehst du den Startabstand, in der Staffel nur deinen Abschnitt.
- Nach mehreren Niederlagen gegen dieselbe Person kann der Trainer eine Revanche anbieten. Nur der nächste gemeinsame Einzelstart im Weltcup oder bei der WM zählt dafür.
- Vor dem Start kannst du den Rennplan wechseln. „Balance“ verteilt die Kraft gleichmäßig. „Abwarten“ schont Reserven und senkt vor dem Schießen früher das Tempo. „Angreifen“ eröffnet den Schlusssprint früher. Die Simulation übernimmt die Auswahl. Beim Selbstlaufen empfiehlt der gelbe Pfeil eine Einstellung am Temporegler. Du steuerst weiterhin selbst.
- Eine Formkrise droht nach drei Einzelstarts in Folge mit jeweils unter 75 % Treffern und Platzierungen außerhalb der Top 25, im IBU-Cup außerhalb der Top 10. Der Abzug von fünf Formpunkten endet spätestens nach drei weiteren Einzelstarts oder zum Saisonwechsel. Ein Podest oder mindestens 85 % Treffer beenden ihn vorzeitig. Im Trainergespräch kannst du auch die Belastung reduzieren und dabei sechs Fitnesspunkte abgeben und zwölf Müdigkeitspunkte abbauen.
- Unter „Weltcup“ lässt sich nach der ersten gemeinsamen Saison die gesamte Duellbilanz aufklappen. Nach einer verlorenen Saison kann der Trainer zum Auftakt eine Revanche vorschlagen.
- „Athlet“ → „Bilanz“ zeigt den Verlauf der letzten fünf Saisons, Disziplinrekorde, fehlerfreie Rennen, die längste Podestserie und das Saisonarchiv. Weltcup- und WM-Staffeln zählen in der Gesamtbilanz. Für die Disziplinrekorde und Podestserie zählen nur Einzelstarts in Weltcup und WM.
- Bestehende Karrieren behalten Kader, Punkte und Rennfolge. Das Archiv nutzt die bereits gespeicherten Ergebnisse. Fehlende frühere Rennen oder Duellbilanzen lassen sich nicht nachträglich ermitteln.

## Auf der Strecke

An den elf Austragungsorten wechseln Brücken, Ortsfarben und Streckendetails. In der Verfolgerperspektive siehst du die Skispuren der nächsten Läufer, die Gewichtsverlagerung in Kurven und den langsameren Schritt bei nachlassender Kraft. In der letzten Runde zeigt das Spiel die Entfernung zum Ziel oder Wechsel an. Die Gegner können im Windschatten abwarten oder auf einen direkten Angriff reagieren. Bei aktivierter Systemeinstellung für reduzierte Bewegung bleibt das Siegerpodest statisch.

## Aufbau

| Ordner | Inhalt |
|---|---|
| `src/core` | Spiellogik ohne Oberfläche: Physik, Energie, Windschatten, KI, Rennen, Saison |
| `src/data/athletes.js` | Einzige Datei mit echten Namen. Leeren genügt, dann füllt das Spiel mit erfundenen Namen auf |
| `src/data/venues.js` | Streckenprofile, frei erfunden |
| `src/render` | Low-Poly-3D, liest nur den Rennzustand |
| `src/shooting` | Interaktiver Schießstand |
| `src/ui` | Menüs, Rennanzeige, Speicherstand |

Laufen- und Schießen-Werte der Athleten sind grobe Spielwerte und keine offiziellen Daten.
