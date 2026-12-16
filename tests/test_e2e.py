"""Tests de bout en bout de Rouage (Playwright, Chromium).

Lancement :  python tests/test_e2e.py
Chaque scénario est joué en desktop (1440x900) et en mobile (390x844, tactile).
À la fin de chaque scénario : aucune erreur console et aucun débordement horizontal.
"""
import re
import sys
import time
from datetime import datetime
from pathlib import Path

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parent.parent
URL = (ROOT / "index.html").as_uri()
FORMATS = {
    "desktop": dict(viewport={"width": 1440, "height": 900}),
    "mobile": dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=2),
}
SCENARIOS = []


def scenario(title):
    def deco(fn):
        SCENARIOS.append((title, fn))
        return fn
    return deco


def is_mobile(page):
    return page.viewport_size["width"] < 800


def tap(page, locator):
    locator.scroll_into_view_if_needed()
    if is_mobile(page):
        locator.tap()
    else:
        locator.click()


def num(text):
    return float(re.sub(r"[^\d,]", "", text).replace(",", "."))


def goto_section(page, sel, offset=80):
    page.evaluate(f"""() => {{ const el = document.querySelector('{sel}');
        window.scrollTo({{ top: el.getBoundingClientRect().top + window.scrollY - {offset}, behavior: 'instant' }}); }}""")
    page.wait_for_timeout(250)


def scan(page):
    goto_section(page, "#diagnostic")
    tap(page, page.locator("#scanBtn"))
    expect(page.locator("#scanBtn")).to_be_disabled()
    expect(page.locator("#scanBtn")).to_be_enabled(timeout=6000)


def col_count(page, step):
    return page.locator(f'.col[data-step="{step}"] .job').count()


def drag_to(page, card, step):
    """Glisse une carte vers une colonne ; la frise est défilée pendant le geste si besoin (mobile)."""
    card.scroll_into_view_if_needed()
    b = card.bounding_box()
    page.mouse.move(b["x"] + 30, b["y"] + 20)
    page.mouse.down()
    page.mouse.move(b["x"] + 45, b["y"] + 26, steps=3)
    page.evaluate(f"""() => document.querySelector('.col[data-step="{step}"]').scrollIntoView({{block: 'nearest', inline: 'nearest'}})""")
    page.wait_for_timeout(100)
    t = page.locator(f'.col[data-step="{step}"]').bounding_box()
    page.mouse.move(t["x"] + t["width"] / 2, t["y"] + 60, steps=14)
    page.mouse.up()
    page.wait_for_timeout(200)


# ---------------------------------------------------------------- Scénarios
@scenario("Chargement : titre, indicateurs, voiture rayons X, devis, atelier, graphiques")
def t_load(page):
    expect(page).to_have_title(re.compile("Rouage"))
    expect(page.locator("h1")).to_contain_text("sous le capot")
    page.wait_for_timeout(1000)
    expect(page.locator("#kpiCars")).to_have_text("8")
    expect(page.locator("#kpiLifts")).to_have_text("3")
    expect(page.locator("#kpiReady")).to_have_text("1")
    assert num(page.locator("#kpiCa").inner_text()) > 1500
    expect(page.locator("#carChips .chip")).to_have_count(8)
    expect(page.locator("#carChips .chip").first).to_have_attribute("aria-checked", "true")
    expect(page.locator("#carSvg .part")).to_have_count(9)
    expect(page.locator("#partsList button[data-part]")).to_have_count(9)
    expect(page.locator("#addAll")).to_be_disabled()
    expect(page.locator("#svcGrid .svc")).to_have_count(11)
    expect(page.locator("#dvTotal")).to_have_text(re.compile(r"^0,000"))
    expect(page.locator("#lifts .lift")).to_have_count(4)
    expect(page.locator("#lifts .lift.busy")).to_have_count(3)
    expect(page.locator("#board .col")).to_have_count(5)
    expect(page.locator("#board .job")).to_have_count(8)
    expect(page.locator("#caChart .bar")).to_have_count(7)
    expect(page.locator("#donutLegend li")).to_have_count(5)
    expect(page.locator("#liftBars li")).to_have_count(4)
    expect(page.locator("#hudCar")).to_contain_text("184 TU 2045")


@scenario("Aucun débordement horizontal sur toute la page")
def t_overflow(page):
    for sel in ["#diagnostic", "#devis", "#atelier", "#suivi", "#chiffres"]:
        goto_section(page, sel)
        assert page.evaluate("document.documentElement.scrollWidth") <= page.viewport_size["width"]


@scenario("Thème clair / sombre mémorisé après rechargement")
def t_theme(page):
    btn = page.locator("#themeBtn")
    expect(btn).to_have_attribute("aria-label", "Passer au thème clair")
    tap(page, btn)
    expect(page.locator("html")).to_have_attribute("data-theme", "light")
    page.wait_for_timeout(600)
    bg = page.evaluate("getComputedStyle(document.body).backgroundColor")
    page.reload()
    expect(page.locator("html")).to_have_attribute("data-theme", "light")
    expect(btn).to_have_attribute("aria-label", "Passer au thème sombre")
    page.wait_for_timeout(600)
    assert page.evaluate("getComputedStyle(document.body).backgroundColor") == bg == "rgb(244, 242, 238)", bg
    tap(page, btn)
    expect(page.locator("html")).to_have_attribute("data-theme", "dark")


@scenario("Navigation : liens d'ancre et menu mobile")
def t_nav(page):
    if is_mobile(page):
        burger = page.locator("#burger")
        expect(page.locator("#nav a").first).not_to_be_visible()
        tap(page, burger)
        expect(burger).to_have_attribute("aria-expanded", "true")
        expect(page.locator("#nav a").first).to_be_visible()
        page.locator("#nav a[href='#atelier']").tap()
        expect(burger).to_have_attribute("aria-expanded", "false")
    else:
        page.locator("#nav a[href='#atelier']").click()
    page.wait_for_timeout(900)
    top = page.evaluate("document.getElementById('atelier').getBoundingClientRect().top")
    assert -20 < top < 200, top


@scenario("Diagnostic : scan au faisceau, états des pièces, codes OBD et santé")
def t_scan(page):
    expect(page.locator("#hudScore")).to_have_text("Santé —")
    scan(page)
    expect(page.locator('.part[data-part="freins"]')).to_have_attribute("data-state", "bad")
    expect(page.locator('.part[data-part="pneus"]')).to_have_attribute("data-state", "warn")
    expect(page.locator('.part[data-part="moteur"]')).to_have_attribute("data-state", "ok")
    expect(page.locator(".part[data-state]")).to_have_count(9)
    expect(page.locator("#obdLog")).to_contain_text("C1241")
    expect(page.locator("#obdLog")).to_contain_text("Scan terminé : 1 pièce(s) à remplacer, 2 à surveiller")
    expect(page.locator("#hudScore")).to_have_text("Santé 70 %")
    # la pièce la plus usée est ouverte
    expect(page.locator("#partDetail h4")).to_have_text("Freins")
    expect(page.locator("#partDetail .badge")).to_contain_text("À remplacer · 18 %")
    expect(page.locator('#partsList button[data-part="freins"] .pval')).to_have_text("18%")
    expect(page.locator("#addAll")).to_be_enabled()


@scenario("Diagnostic : choix d'une pièce (voiture, liste, clavier), vue éclatée, autre véhicule")
def t_parts(page):
    scan(page)
    page.locator('.part[data-part="batterie"]').dispatch_event("click")
    expect(page.locator("#partDetail h4")).to_have_text("Batterie")
    expect(page.locator("#partDetail")).to_contain_text("12,3 V")
    tap(page, page.locator('#partsList button[data-part="phares"]'))
    expect(page.locator("#partDetail h4")).to_have_text("Éclairage")
    expect(page.locator('.part[data-part="phares"]')).to_have_class(re.compile("sel"))
    page.locator('.part[data-part="moteur"]').focus()
    page.keyboard.press("Enter")
    expect(page.locator("#partDetail h4")).to_have_text("Moteur")
    tap(page, page.locator("#explodeBtn"))
    expect(page.locator("#carStage")).to_have_class(re.compile("exploded"))
    expect(page.locator("#explodeBtn")).to_have_attribute("aria-pressed", "true")
    page.wait_for_timeout(1000)
    tr = page.evaluate("getComputedStyle(document.querySelector('[data-part=\"echappement\"] .xp')).transform")
    assert tr != "none", tr
    tap(page, page.locator("#explodeBtn"))
    expect(page.locator("#explodeBtn")).to_have_text("Vue éclatée")
    # autre véhicule : pas encore scanné
    tap(page, page.locator('.chip[data-id="j2"]'))
    expect(page.locator('.chip[data-id="j2"]')).to_have_attribute("aria-checked", "true")
    expect(page.locator(".part[data-state]")).to_have_count(0)
    expect(page.locator("#hudCar")).to_contain_text("Kia Picanto")
    scan(page)
    expect(page.locator('.part[data-part="batterie"]')).to_have_attribute("data-state", "bad")
    # clavier dans la barre des véhicules
    page.locator('.chip[data-id="j2"]').focus()
    page.keyboard.press("ArrowRight")
    expect(page.locator('.chip[data-id="j3"]')).to_have_attribute("aria-checked", "true")
    expect(page.locator('.chip[data-id="j3"]')).to_be_focused()


@scenario("Diagnostic vers devis : pièce seule puis toutes les pièces à remplacer")
def t_diag_devis(page):
    scan(page)
    tap(page, page.locator("#addPart"))
    expect(page.locator("#addPart")).to_have_text("Ajouté au devis ✓")
    expect(page.locator("#dvPlate")).to_have_value("184 TU 2045")
    expect(page.locator("#dvClient")).to_have_value("Sami Ben Ali")
    expect(page.locator("#dvLines li")).to_have_count(1)
    expect(page.locator('.svc[data-id="plaquettes"]')).to_have_class(re.compile("diag"))
    tap(page, page.locator("#addAll"))
    expect(page.locator("#dvLines li")).to_have_count(3)
    for sid in ["plaquettes", "pneus", "batterie"]:
        expect(page.locator(f'.svc[data-id="{sid}"] input')).to_be_checked()
    expect(page.locator(".toast").last).to_contain_text("3 prestations")
    # 260+640+290 = 1190 de pièces, 3 h de main-d'œuvre
    expect(page.locator("#dvParts")).to_have_text(re.compile(r"1\s?190,000 DT"))
    expect(page.locator("#dvLabor")).to_have_text("135,000 DT")
    expect(page.locator("#dvTotal")).to_have_text(re.compile(r"1\s?576,750 DT"))


@scenario("Devis : calcul en direct, remise fidélité, véhicule de prêt et jauge")
def t_devis(page):
    goto_section(page, "#devis")
    tap(page, page.locator('.svc[data-id="vidange"]'))
    tap(page, page.locator('.svc[data-id="distribution"]'))
    # pièces 615, MO 5,3 h = 238,5 -> HT 853,5 -> TTC 1015,665
    expect(page.locator("#dvLines li")).to_have_count(2)
    expect(page.locator("#dvParts")).to_have_text("615,000 DT")
    expect(page.locator("#dvLabor")).to_have_text("238,500 DT")
    expect(page.locator("#dvTva")).to_have_text("162,165 DT")
    expect(page.locator("#dvTotal")).to_have_text(re.compile(r"1\s?015,665 DT"))
    expect(page.locator("#dvHours")).to_have_text("5,3 h")
    expect(page.locator("#dvDays")).to_have_text("1 jour")
    expect(page.locator("#dvDiscRow")).to_be_hidden()
    tap(page, page.locator("label.switch:has(#dvFidel)"))
    expect(page.locator("#dvDiscRow")).to_be_visible()
    expect(page.locator("#dvDisc")).to_have_text("−23,850 DT")
    tap(page, page.locator("label.switch:has(#dvPret)"))
    expect(page.locator("#dvPretV")).to_have_text("25,000 DT")
    # HT = 615 + 238,5 - 23,85 + 25 = 854,65 -> TTC 1017,0335
    expect(page.locator("#dvTotal")).to_have_text(re.compile(r"1\s?017,03[34] DT"))
    tap(page, page.locator('.svc[data-id="revision"]'))
    expect(page.locator("#dvHours")).to_have_text("7,3 h")
    expect(page.locator("#dvDays")).to_have_text("2 jours")
    expect(page.locator("#dvPretV")).to_have_text("50,000 DT")
    off = page.evaluate("parseFloat(document.getElementById('gaugeArc').style.strokeDashoffset)")
    assert 100 < off < 267, off
    # brouillon conservé
    page.reload()
    expect(page.locator('.svc[data-id="revision"] input')).to_be_checked()
    expect(page.locator("#dvFidel")).to_be_checked()


@scenario("Devis : champs manquants et immatriculation invalide refusés")
def t_devis_err(page):
    goto_section(page, "#devis")
    tap(page, page.locator("#dvSubmit"))
    expect(page.locator("#dvErr")).to_contain_text("immatriculation")
    expect(page.locator("#dvErr")).to_contain_text("au moins une prestation")
    expect(page.locator("#dvPlate")).to_have_class(re.compile("invalid"))
    page.locator("#dvPlate").fill("ABC")
    page.locator("#dvModel").fill("Fiat Tipo")
    page.locator("#dvClient").fill("Omar Saidi")
    tap(page, page.locator('.svc[data-id="clim"]'))
    tap(page, page.locator("#dvSubmit"))
    expect(page.locator("#dvErr")).to_contain_text("123 TU 4567")
    expect(page.locator("#modal")).to_be_hidden()


@scenario("Devis validé : ordre de réparation, nouveau véhicule à l'atelier, modale accessible")
def t_or(page):
    goto_section(page, "#devis")
    expect(page.locator("#donutTotal")).to_have_text("107")
    before = 107
    page.locator("#dvPlate").fill("231tu 1450")
    page.locator("#dvModel").fill("Fiat Tipo")
    page.locator("#dvClient").fill("Omar Saidi")
    tap(page, page.locator('.svc[data-id="clim"]'))
    tap(page, page.locator('.svc[data-id="vidange"]'))
    tap(page, page.locator("#dvSubmit"))
    modal = page.locator("#modal")
    expect(modal).to_be_visible()
    expect(page.locator("#orNum")).to_have_text("OR-2026-0142")
    expect(modal).to_contain_text("231 TU 1450")
    expect(modal).to_contain_text("Omar Saidi")
    expect(page.locator("#modalClose")).to_be_focused()
    page.keyboard.press("Tab")
    expect(page.locator("#modalGo")).to_be_focused()
    page.keyboard.press("Tab")
    expect(page.locator("#modalClose")).to_be_focused()
    page.keyboard.press("Escape")
    expect(modal).to_be_hidden()
    expect(page.locator("#dvSubmit")).to_be_focused()
    expect(page.locator("#dvNum")).to_have_text("D-0002")
    expect(page.locator("#dvPlate")).to_have_value("")
    expect(page.locator('.col[data-step="recu"] .job')).to_have_count(3)
    expect(page.locator('.col[data-step="recu"]')).to_contain_text("Fiat Tipo")
    expect(page.locator("#kpiCars")).to_have_text("9")
    expect(page.locator("#carChips .chip")).to_have_count(9)
    expect(page.locator("#donutTotal")).to_have_text(str(before + 2))
    # même véhicule : prestations ajoutées au dossier
    page.locator("#dvPlate").fill("231 TU 1450")
    page.locator("#dvModel").fill("Fiat Tipo")
    page.locator("#dvClient").fill("Omar Saidi")
    tap(page, page.locator('.svc[data-id="pneus"]'))
    tap(page, page.locator("#dvSubmit"))
    expect(modal).to_contain_text("ajoutées au dossier")
    tap(page, page.locator("#modalClose"))
    expect(page.locator("#board .job")).to_have_count(9)
    expect(page.locator('.job:has-text("Fiat Tipo") p')).to_contain_text("4 pneus")


@scenario("Atelier : glisser-déposer, pont attribué puis refus quand les 4 ponts sont pris")
def t_drag(page):
    goto_section(page, "#atelier")
    card = page.locator('.job[data-id="j2"]')
    drag_to(page, card, "repa")
    expect(page.locator('.col[data-step="repa"] .job[data-id="j2"]')).to_have_count(1)
    expect(page.locator("#lifts .lift.busy")).to_have_count(4)
    expect(page.locator('.lift[data-lift="4"]')).to_contain_text("211 TU 5530")
    expect(page.locator("#kpiLifts")).to_have_text("4")
    # 5e voiture refusée
    drag_to(page, page.locator('.job[data-id="j4"]'), "repa")
    expect(page.locator('.col[data-step="recu"] .job[data-id="j4"]')).to_have_count(1)
    expect(page.locator(".toast.bad").last).to_contain_text("4 ponts sont occupés")
    expect(page.locator(".job.drag")).to_have_count(0)
    # libérer un pont puis réessayer
    drag_to(page, page.locator('.job[data-id="j1"]'), "ctrl")
    expect(page.locator('.col[data-step="ctrl"] .job[data-id="j1"]')).to_have_count(1)
    expect(page.locator('.lift[data-lift="1"]')).not_to_have_class(re.compile("busy"))
    drag_to(page, page.locator('.job[data-id="j4"]'), "repa")
    expect(page.locator('.lift[data-lift="1"]')).to_contain_text("225 TU 8841")
    page.reload()
    expect(page.locator('.col[data-step="repa"] .job[data-id="j4"]')).to_have_count(1)


@scenario("Atelier : étape suivante, voiture prête (SMS, chiffre du jour) et restitution")
def t_next(page):
    page.wait_for_timeout(900)
    ca0 = num(page.locator("#kpiCa").inner_text())
    goto_section(page, "#atelier")
    tap(page, page.locator('.job[data-id="j5"] .next'))
    expect(page.locator('.col[data-step="pret"] .job[data-id="j5"]')).to_have_count(1)
    expect(page.locator(".toast.ok").last).to_contain_text("SMS envoyé à Anis Mabrouk")
    expect(page.locator("#kpiReady")).to_have_text("2")
    page.wait_for_timeout(900)
    ca1 = num(page.locator("#kpiCa").inner_text())
    assert ca1 - ca0 > 1000, (ca0, ca1)   # pneus + amortisseurs
    tap(page, page.locator('.job[data-id="j5"] .next'))
    expect(page.locator('.job[data-id="j5"]')).to_have_count(0)
    expect(page.locator(".toast.ok").last).to_contain_text("rendue à Anis Mabrouk")
    expect(page.locator("#kpiCars")).to_have_text("7")
    # le chiffre reste acquis
    page.wait_for_timeout(900)
    assert num(page.locator("#kpiCa").inner_text()) == ca1


@scenario("Atelier : déplacement au clavier (flèches gauche / droite)")
def t_keys(page):
    goto_section(page, "#atelier")
    c = page.locator('.job[data-id="j6"]')
    c.focus()
    page.keyboard.press("ArrowRight")
    expect(page.locator('.col[data-step="diag"] .job[data-id="j6"]')).to_have_count(1)
    expect(page.locator('.job[data-id="j6"]')).to_be_focused()
    page.keyboard.press("ArrowLeft")
    expect(page.locator('.col[data-step="recu"] .job[data-id="j6"]')).to_have_count(1)
    page.keyboard.press("ArrowLeft")
    expect(page.locator('.col[data-step="recu"] .job[data-id="j6"]')).to_have_count(1)


@scenario("Suivi client : véhicule trouvé, introuvable, mise à jour en direct")
def t_track(page):
    goto_section(page, "#suivi")
    page.locator("#trackInput").fill("184tu2045")
    tap(page, page.locator("#trackForm button[type=submit]"))
    res = page.locator("#trackRes")
    expect(res).to_be_visible()
    expect(res).to_contain_text("Peugeot 208")
    expect(res).to_contain_text("Karim")
    expect(res.locator(".steps li.done")).to_have_count(2)
    expect(res.locator(".steps li.now")).to_contain_text("Réparation sur pont")
    goto_section(page, "#atelier")
    tap(page, page.locator('.job[data-id="j1"] .next'))
    expect(res.locator(".steps li.now")).to_contain_text("Contrôle qualité")
    goto_section(page, "#suivi")
    page.locator("#trackInput").fill("999 TU 1")
    page.locator("#trackInput").press("Enter")
    expect(res).to_contain_text("Véhicule introuvable")
    page.locator("#trackInput").fill("xyz")
    page.locator("#trackInput").press("Enter")
    expect(res).to_contain_text("123 TU 4567")
    tap(page, page.locator("#trackHint button").nth(1))
    expect(res).to_contain_text("Kia Picanto")


@scenario("Chiffres : info-bulles (survol, toucher, clavier) et barre du jour")
def t_charts(page):
    goto_section(page, "#chiffres")
    bar = page.locator("#caChart .bar").nth(3)
    if is_mobile(page):
        bar.tap()
    else:
        bar.hover()
    expect(page.locator("#caTip")).to_be_visible()
    expect(page.locator("#caTip")).to_contain_text("3 320,000 DT".replace(" ", " "))
    today = page.locator("#caChart .bar").last
    today.focus()
    expect(page.locator("#caTip")).to_contain_text("Aujourd'hui")
    h = page.evaluate("document.querySelector('#caChart .bar:last-child .bv').getBoundingClientRect().height")
    assert h > 20, h
    expect(page.locator("#liftBars li").first).to_contain_text("184 TU 2045")


@scenario("Persistance et réinitialisation de la démo")
def t_persist(page):
    scan(page)
    goto_section(page, "#atelier")
    tap(page, page.locator('.job[data-id="j4"] .next'))
    page.reload()
    expect(page.locator('.col[data-step="diag"] .job[data-id="j4"]')).to_have_count(1)
    expect(page.locator(".part[data-state]")).to_have_count(9)
    expect(page.locator("#obdLog")).to_contain_text("Rapport chargé")
    tap(page, page.locator("#resetBtn"))
    expect(page.locator('.col[data-step="recu"] .job[data-id="j4"]')).to_have_count(1)
    expect(page.locator(".part[data-state]")).to_have_count(0)
    expect(page.locator(".toast").last).to_contain_text("réinitialisée")


@scenario("Accessibilité : lien d'évitement, libellés, boutons nommés, langue")
def t_a11y(page):
    expect(page.locator("html")).to_have_attribute("lang", "fr")
    page.keyboard.press("Tab")
    expect(page.locator(".skip")).to_be_focused()
    unnamed = page.evaluate("""() => [...document.querySelectorAll('button, a[href], [role=button]')]
        .filter(b => !(b.getAttribute('aria-label') || b.textContent.trim())).length""")
    assert unnamed == 0, unnamed
    unlabeled = page.evaluate("""() => [...document.querySelectorAll('input')]
        .filter(i => !i.closest('label') && !i.getAttribute('aria-label')).length""")
    assert unlabeled == 0, unlabeled
    assert page.locator("h1").count() == 1
    expect(page.locator(".part").first).to_have_attribute("role", "button")


# ---------------------------------------------------------------- Lancement
def run():
    results, t0 = [], time.time()
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for fmt, kw in FORMATS.items():
            for title, fn in SCENARIOS:
                ctx = browser.new_context(**kw, locale="fr-FR")
                page = ctx.new_page()
                errors = []
                page.on("console", lambda m: m.type == "error" and errors.append(m.text))
                page.on("pageerror", lambda e: errors.append(str(e)))
                ok, msg = True, ""
                try:
                    page.goto(URL)
                    page.wait_for_load_state("load")
                    fn(page)
                    assert not errors, f"erreurs console : {errors}"
                    sw = page.evaluate("document.documentElement.scrollWidth")
                    assert sw <= page.viewport_size["width"], f"débordement horizontal : {sw}px"
                except Exception as e:  # noqa: BLE001
                    ok, msg = False, ((str(e).splitlines() or [repr(e)])[0])[:300]
                results.append((fmt, title, ok, msg))
                print(("OK   " if ok else "ÉCHEC"), fmt, "-", title, ("" if ok else " -> " + msg))
                ctx.close()
        browser.close()
    dur = time.time() - t0
    passed = sum(r[2] for r in results)
    lines = [
        "# Résultats des tests — Rouage", "",
        f"- Date : {datetime.now():%Y-%m-%d %H:%M}",
        "- Outil : Playwright (Chromium), fichier ouvert en local (`file://`)",
        "- Formats : desktop 1440×900 et mobile 390×844 (tactile activé)",
        "- Contrôles ajoutés à chaque test : aucune erreur console, aucun débordement horizontal",
        f"- **Résultat : {passed}/{len(results)} réussis** ({dur:.0f} s)", "",
        "| Format | Scénario | Résultat |", "|---|---|---|",
    ] + [f"| {f} | {t} | {'✅' if ok else '❌ ' + m} |" for f, t, ok, m in results]
    (ROOT / "tests" / "RESULTATS.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"\n{passed}/{len(results)} réussis en {dur:.0f} s")
    return passed == len(results)


if __name__ == "__main__":
    sys.exit(0 if run() else 1)
