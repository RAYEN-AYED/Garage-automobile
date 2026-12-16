# Rouage — Le garage qui voit sous le capot.

Projet vitrine : l'application de gestion d'un garage automobile (véhicules, clients et chiffres fictifs). Diagnostic en vue rayons X, devis instantané, atelier piloté pont par pont, suivi client et tableau de bord, réunis sur une seule page.

## Ouvrir
Double-cliquez sur `index.html`. Aucun serveur, aucune connexion ni clé API n'est nécessaire : les polices (Unbounded et Inter, licence SIL OFL) sont intégrées dans `fonts.css` et toutes les illustrations sont dessinées en SVG.

## Fonctions
- **Diagnostic rayons X** : une voiture dessinée en SVG laisse voir ses 9 organes (moteur, distribution, batterie, climatisation, échappement, suspensions, pneus, freins, éclairage). Le scan fait passer un faisceau lumineux sur la voiture : chaque pièce prend la couleur de son état (bon, à surveiller, à remplacer) au moment où le faisceau la touche, les roues tournent, les jauges se remplissent et le journal OBD-II affiche les codes défaut (P0420, C1241…).
- **Vue éclatée** : les pièces se détachent de la carrosserie avec leurs étiquettes, puis se remettent en place.
- **Détail d'une pièce** : état en %, explication, prestation conseillée et prix TTC. Une pièce ou toutes les pièces à remplacer s'ajoutent au devis d'un geste.
- **Devis instantané** : 11 prestations, main-d'œuvre à 45 DT/h, remise fidélité, véhicule de prêt, TVA 19 %, total TTC et compteur d'immobilisation animé. Contrôle de l'immatriculation tunisienne (« 123 TU 4567 »). Le brouillon est conservé.
- **Ordre de réparation** : numéro unique, récapitulatif, et le véhicule rejoint l'atelier (ou son dossier est complété).
- **Atelier** : 5 étapes (Reçu, Diagnostic, En réparation, Contrôle, Prêt) au glisser-déposer — souris, appui long au doigt, flèches du clavier ou bouton « Étape suivante ». Chaque réparation monte sur l'un des 4 ponts élévateurs animés ; quand les quatre sont pris, le passage est refusé. Une voiture prête déclenche le SMS au client et entre dans le chiffre du jour.
- **Suivi client** : saisie de l'immatriculation, étape en cours, mécanicien, heure de restitution et barre d'avancement, mis à jour en direct.
- **Chiffres** : chiffre d'affaires sur 7 jours avec info-bulles (souris, toucher, clavier), répartition des prestations, occupation des ponts, note clients.
- **Confort** : thème sombre / clair mémorisé, menu mobile, lien d'évitement, focus piégé dans la modale, animations réduites si le système le demande. Atelier, diagnostics et devis sont enregistrés dans le navigateur (`localStorage`), avec un bouton pour réinitialiser la démo.

## Structure
```
index.html   structure de la page
style.css    design, thèmes et responsive
app.js       logique (diagnostic, devis, atelier, suivi, graphiques)
fonts.css    polices intégrées en base64
tests/       tests de bout en bout Playwright et résultats
```

## Tests
```
pip install playwright
python -m playwright install chromium
python tests/test_e2e.py
```
17 scénarios lancés en desktop (1440×900) et en mobile (390×844). Résultats : `tests/RESULTATS.md`.

---
Conçu et développé par **Rayen Ayed** — @rayen_ayed_ranos
