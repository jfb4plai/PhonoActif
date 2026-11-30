# -*- coding: utf-8 -*-
"""Picto de PhonoActif (tablette, écran d'accueil, onglet) : bulle de parole blanche sur fond teal, « a » à une seule boucle (comme à l'écriture scolaire) en teal,
deux arcs orange = le son, placés AVANT le a (passage de l'oral à l'écrit, sens de lecture). Couleurs de la charte PLAI : teal #0f6e56, orange #f97316. Une seule géométrie, dessinée à 4096 px puis réduite.
Sortie : public/icon.svg, icon-192.png, icon-512.png, icon-maskable-512.png (plein cadre, contenu dans la zone sûre de 80 %), apple-touch-icon.png (180), favicon-32.png.
Usage : python -I tools/picto_phonoactif.py"""
import pathlib
from PIL import Image, ImageDraw

TEAL, ORANGE, BLANC = "#0f6e56", "#f97316", "#ffffff"
PUB = pathlib.Path(__file__).resolve().parent.parent / "public"
# Géométrie sur 1024 : (bulle x0,y0,x1,y1, rayon), queue, anneau du a (centre, rayon moyen, épaisseur), hampe, arcs (centre, rayons, épaisseur, angle)
BULLE = (172, 200, 852, 700, 150)
QUEUE = [(300, 680), (300, 830), (440, 690)]
A_C, A_R, A_E = (592, 450), 112, 72
HAMPE = (A_C[0] + A_R - A_E // 2, 300, A_C[0] + A_R + A_E // 2, 600)
ARCS_C, ARCS_R, ARCS_E = (238, 450), (84, 150), 32  # le son (oral) à gauche, le a (écrit) à droite : sens de lecture, de l'oral vers l'écrit (demande de JF)


def dessiner(n):
    k = n / 1024
    im = Image.new("RGB", (n, n), TEAL)
    d = ImageDraw.Draw(im)
    x0, y0, x1, y1, r = BULLE
    d.rounded_rectangle([x0 * k, y0 * k, x1 * k, y1 * k], radius=r * k, fill=BLANC)
    d.polygon([(x * k, y * k) for x, y in QUEUE], fill=BLANC)
    cx, cy = A_C
    d.ellipse([(cx - A_R - A_E / 2) * k, (cy - A_R - A_E / 2) * k, (cx + A_R + A_E / 2) * k, (cy + A_R + A_E / 2) * k], fill=TEAL)
    d.ellipse([(cx - A_R + A_E / 2) * k, (cy - A_R + A_E / 2) * k, (cx + A_R - A_E / 2) * k, (cy + A_R - A_E / 2) * k], fill=BLANC)
    hx0, hy0, hx1, hy1 = HAMPE
    d.rounded_rectangle([hx0 * k, hy0 * k, hx1 * k, hy1 * k], radius=A_E / 2 * k, fill=TEAL)
    ax, ay = ARCS_C
    for rr in ARCS_R:
        re = rr + ARCS_E / 2  # PIL dessine l'arc vers l'intérieur depuis le rayon extérieur
        d.arc([(ax - re) * k, (ay - re) * k, (ax + re) * k, (ay + re) * k], -42, 42, fill=ORANGE, width=round(ARCS_E * k))
        for ang in (-42, 42):  # bouts arrondis
            import math
            px, py = ax + rr * math.cos(math.radians(ang)), ay + rr * math.sin(math.radians(ang))
            d.ellipse([(px - ARCS_E / 2) * k, (py - ARCS_E / 2) * k, (px + ARCS_E / 2) * k, (py + ARCS_E / 2) * k], fill=ORANGE)
    return im


def svg():
    x0, y0, x1, y1, r = BULLE
    cx, cy = A_C
    import math
    ax, ay = ARCS_C
    arcs = ""
    for rr in ARCS_R:
        a, b = math.radians(-42), math.radians(42)
        p1 = (ax + rr * math.cos(a), ay + rr * math.sin(a)); p2 = (ax + rr * math.cos(b), ay + rr * math.sin(b))
        arcs += f'<path d="M{p1[0]:.1f} {p1[1]:.1f} A{rr} {rr} 0 0 1 {p2[0]:.1f} {p2[1]:.1f}" fill="none" stroke="{ORANGE}" stroke-width="{ARCS_E}" stroke-linecap="round"/>'
    hx0, hy0, hx1, hy1 = HAMPE
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" role="img" aria-label="PhonoActif"><rect width="1024" height="1024" fill="{TEAL}"/>'
            f'<rect x="{x0}" y="{y0}" width="{x1 - x0}" height="{y1 - y0}" rx="{r}" fill="{BLANC}"/><polygon points="{" ".join(f"{x},{y}" for x, y in QUEUE)}" fill="{BLANC}"/>'
            f'<circle cx="{cx}" cy="{cy}" r="{A_R}" fill="none" stroke="{TEAL}" stroke-width="{A_E}"/>'
            f'<rect x="{hx0}" y="{hy0}" width="{hx1 - hx0}" height="{hy1 - hy0}" rx="{A_E // 2}" fill="{TEAL}"/>{arcs}</svg>\n')


if __name__ == "__main__":
    grand = dessiner(4096)
    for nom, n in [("icon-512.png", 512), ("icon-192.png", 192), ("icon-maskable-512.png", 512), ("apple-touch-icon.png", 180), ("favicon-32.png", 32)]:
        grand.resize((n, n), Image.LANCZOS).save(PUB / nom, optimize=True)
        print("écrit", PUB / nom)
    (PUB / "icon.svg").write_text(svg(), encoding="utf-8")
    print("écrit", PUB / "icon.svg")
