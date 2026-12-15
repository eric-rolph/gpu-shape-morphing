# Bundled typefaces

The 20 WOFF files provide static outlines for morphing. Instrument Sans supplies the interface in a variable WOFF2 file. Each font ships under the **SIL Open Font License 1.1**. The adjacent text files contain the original copyright notices and licenses.

## Suggested comparisons

- **Width** · Compare `R` in the two Anybody cuts. Weight stays at 650 while the bowl and leg change proportions.
- **Optical size** · Compare `a` in Bodoni Moda Text and Display. Look at the hairline and the size of the counter.
- **Softness** · Try `&` or `n` in the two upright Fraunces cuts. These vary both the rounding and the alternate forms selected by `WONK`.
- **Ligatures** · Compare `ffi` or `Th` in Literata and Space Mono. Literata joins the letters into one glyph. Space Mono keeps a fixed advance for each character.
- **Contrast** · Follow the thick strokes of `O` from Bodoni Moda Display to [Ojuju](https://github.com/google/fonts/blob/main/ofl/ojuju/article/ARTICLE.en_us.html), a reverse-contrast design.

## Sources

The family links point to the source directories in Google Fonts. Versions come from the original TrueType files. Axis tags are case-sensitive.

| Source family | Version | Local file | Axis settings | License |
| --- | --- | --- | --- | --- |
| [Anybody](https://github.com/google/fonts/tree/main/ofl/anybody) | 1.114 | `anybody-condensed.woff` | `wght=650`, `wdth=60` | [OFL](anybody-condensed.txt) |
| [Anybody](https://github.com/google/fonts/tree/main/ofl/anybody) | 1.114 | `anybody-wide.woff` | `wght=650`, `wdth=140` | [OFL](anybody-wide.txt) |
| [Bagel Fat One](https://github.com/google/fonts/tree/main/ofl/bagelfatone) | 1.000 | `bagelfatone.woff` | Regular, static source | [OFL](bagelfatone.txt) |
| [Big Shoulders](https://github.com/google/fonts/tree/main/ofl/bigshoulders) | 2.002 | `bigshoulders.woff` | `wght=900`, `opsz=60` | [OFL](bigshoulders.txt) |
| [BioRhyme](https://github.com/google/fonts/tree/main/ofl/biorhyme) | 1.600 | `biorhyme.woff` | `wght=800`, `wdth=100` | [OFL](biorhyme.txt) |
| [Bodoni Moda](https://github.com/google/fonts/tree/main/ofl/bodonimoda) | 2.005 | `bodoni-text.woff` | `wght=750`, `opsz=6` | [OFL](bodoni-text.txt) |
| [Bodoni Moda](https://github.com/google/fonts/tree/main/ofl/bodonimoda) | 2.005 | `bodonimoda.woff` | `wght=750`, `opsz=25` | [OFL](bodonimoda.txt) |
| [Bodoni Moda](https://github.com/google/fonts/tree/main/ofl/bodonimoda) | 2.005 | `bodoni-display.woff` | `wght=750`, `opsz=96` | [OFL](bodoni-display.txt) |
| [Climate Crisis](https://github.com/google/fonts/tree/main/ofl/climatecrisis) | 1.007 | `climatecrisis.woff` | `YEAR=1979` | [OFL](climatecrisis.txt) |
| [Fraunces](https://github.com/google/fonts/tree/main/ofl/fraunces) | 1.000 | `fraunces-sharp.woff` | `wght=650`, `opsz=72`, `SOFT=0`, `WONK=0` | [OFL](fraunces-sharp.txt) |
| [Fraunces](https://github.com/google/fonts/tree/main/ofl/fraunces) | 1.000 | `fraunces-soft.woff` | `wght=650`, `opsz=72`, `SOFT=100`, `WONK=1` | [OFL](fraunces-soft.txt) |
| [Fraunces Italic](https://github.com/google/fonts/tree/main/ofl/fraunces) | 1.000 | `fraunces-i.woff` | `wght=900`, `opsz=100`, `SOFT=75`, `WONK=1` | [OFL](fraunces-i.txt) |
| [Grenze Gotisch](https://github.com/google/fonts/tree/main/ofl/grenzegotisch) | 1.002 | `grenzegotisch.woff` | `wght=800` | [OFL](grenzegotisch.txt) |
| [Instrument Sans](https://github.com/google/fonts/tree/main/ofl/instrumentsans) | 1.000 | `instrumentsans.woff2` | `wdth=100`, variable `wght=400–700` | [OFL](instrumentsans.txt) |
| [Kalnia](https://github.com/google/fonts/tree/main/ofl/kalnia) | 1.105 | `kalnia.woff` | `wght=700`, `wdth=108` | [OFL](kalnia.txt) |
| [Literata](https://github.com/google/fonts/tree/main/ofl/literata) | 3.103 | `literata.woff` | `wght=500`, `opsz=14` | [OFL](literata.txt) |
| [Ojuju](https://github.com/google/fonts/tree/main/ofl/ojuju) | 1.000 | `ojuju.woff` | `wght=800` | [OFL](ojuju.txt) |
| [Playfair Italic](https://github.com/google/fonts/tree/main/ofl/playfair) | 2.203 | `playfair-i.woff` | `wght=900`, `opsz=52`, `wdth=110` | [OFL](playfair-i.txt) |
| [Space Mono](https://github.com/google/fonts/tree/main/ofl/spacemono) | 1.003 | `spacemono.woff` | Bold, static source | [OFL](spacemono.txt) |
| [Syne](https://github.com/google/fonts/tree/main/ofl/syne) | 2.200 | `syne.woff` | `wght=800` | [OFL](syne.txt) |
| [Unbounded](https://github.com/google/fonts/tree/main/ofl/unbounded) | 1.701 | `unbounded.woff` | `wght=850` | [OFL](unbounded.txt) |

## Preparation

Each subset uses the characters available in its source from U+0020–017F and U+2000–206F, plus ẞ (U+1E9E), € (U+20AC) and ™ (U+2122). Coverage varies by family.

For the **specimens**, FontTools fixed the variable axes at the values above and selected the requested characters, keeping the `.notdef` outline and the available `kern`, `liga` and `clig` features. It removed hinting, the `STAT` table and overlapping contours before writing the WOFF files.

The Anybody, BioRhyme, Bodoni Moda Text and Display, upright Fraunces, Literata, Ojuju and Space Mono subsets also keep any available `dlig`, `lnum`, `onum`, `pnum`, `tnum` and `zero` features. The static character maps include the required variable substitutions for Fraunces Sharp and BioRhyme.

For the **interface**, FontTools fixed the width before subsetting Instrument Sans, included the minus sign (U+2212) and kept the weight axis when writing WOFF2.
