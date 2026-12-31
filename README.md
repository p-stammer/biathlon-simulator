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
- Bestehende Karrieren behalten Kader, Punkte und Rennfolge. Die neuen Saisonstatistiken werden ab dem Update erfasst.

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
