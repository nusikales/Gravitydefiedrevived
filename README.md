# Springride

Motociklų triukų fizikos žaidimas naršyklėje. Ratai ant spyruoklių, svirtis pirmyn ir atgal, salto ore, o tikslas – pasiekti finišą, kad raitelio galva nepaliestų žemės.

Originalus žaidimas: savas pavadinimas, grafika (piešiama kodu), garsai (sintezuojami WebAudio) ir 10 trasų.

## Kaip žaisti

| Veiksmas | Klaviatūra | Telefonas |
| --- | --- | --- |
| Dujos | `↑` / `W` | DUJOS (dešinėje) |
| Stabdys / atgal | `↓` / `S` | STOP |
| Svirtis atgal | `←` / `A` | ⟲ (kairėje) |
| Svirtis pirmyn | `→` / `D` | ⟳ |
| Iš naujo | `R` / `Enter` | ↻ arba bakstelėti po avarijos |
| Pauzė | `Esc` / `P` | ❚❚ |

Meniu galima rinktis vieną iš trijų motociklų: **Lapė 125** (ramiausias), **Vilkas 250** (subalansuotas) ir **Lokys 450** (galingiausias).

Veikia ir žaidimų pultelis (kairė lazdelė – svirtis, gaidukai – dujos ir stabdys).

## Paleidimas

Jokio surinkimo nereikia, tai statiniai failai.

```sh
npx serve .
# atidaryk http://localhost:3000
```

(Tiesiai iš `file://` neveiks, nes naudojami ES moduliai.)

### GitHub Pages

`.github/workflows/pages.yml` publikuoja žaidimą kiekvieną kartą, kai pakeitimai patenka į `main`. Vieną kartą reikia įjungti: **Settings → Pages → Source: GitHub Actions**.

## Struktūra

- `js/physics.js` – fizika: standus rėmas, du ratai ant spyruoklių ir slopintuvų, trintis, variklio ir stabdžių sukimo momentas, susidūrimai su trasa.
- `js/levels.js` – trasų konstruktorius (kalvos, laiptai, tramplinai, duobės, tarpai) ir 10 trasų.
- `js/render.js` – Canvas piešimas: dangus, paralaksiniai kalnai, trasa, motociklas ir raitelis.
- `js/input.js`, `js/audio.js`, `js/main.js` – valdymas, garsas, meniu ir žaidimo ciklas.
- `tools/sim.mjs` – automatinis pilotas, kuris be naršyklės nuvažiuoja visas trasas (`npm test`). Tai patikrina, kad kiekviena trasa įveikiama.

## Nauja trasa

```js
() =>
  T('Mano trasa', 0, 25) // pavadinimas, tema (0–4), laikas dviem žvaigždutėms
    .flat(12)
    .hill(14, 3)
    .kicker(8, 2)
    .gap(5, -1)
    .landing(10, 1.5)
    .finish()
    .build(),
```

Pridėk į `LEVELS` masyvą ir paleisk `npm test`.
