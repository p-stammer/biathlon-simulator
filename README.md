# Biathlon-Karriere

Biathlon-Spiel als Web-App, gebaut für das iPhone im Hochformat. Kein Build-Schritt, keine Abhängigkeiten zur Laufzeit außer dem mitgelieferten Three.js.

- **Starten:** `npm start`, dann http://localhost:8080 öffnen
- **Testen:** `npm test` (Node 22)
- **Auf dem iPhone:** Seite in Safari öffnen, Teilen, „Zum Home-Bildschirm“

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
