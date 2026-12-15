# Bundled typefaces

The ten WOFF files provide static outlines for morphing. Instrument Sans supplies the interface in a variable WOFF2 file. Each font ships under the **SIL Open Font License 1.1**. The adjacent text files contain the original copyright notices and licenses.

The family links point to the source directories in Google Fonts. Versions come from the original TrueType files. Axis tags are case-sensitive.

| Source family | Version | Local file | Axis settings | License |
| --- | --- | --- | --- | --- |
| [Bagel Fat One](https://github.com/google/fonts/tree/main/ofl/bagelfatone) | 1.000 | `bagelfatone.woff` | Regular, static source | [OFL](bagelfatone.txt) |
| [Big Shoulders](https://github.com/google/fonts/tree/main/ofl/bigshoulders) | 2.002 | `bigshoulders.woff` | `wght=900`, `opsz=60` | [OFL](bigshoulders.txt) |
| [Bodoni Moda](https://github.com/google/fonts/tree/main/ofl/bodonimoda) | 2.005 | `bodonimoda.woff` | `wght=750`, `opsz=25` | [OFL](bodonimoda.txt) |
| [Climate Crisis](https://github.com/google/fonts/tree/main/ofl/climatecrisis) | 1.007 | `climatecrisis.woff` | `YEAR=1979` | [OFL](climatecrisis.txt) |
| [Fraunces Italic](https://github.com/google/fonts/tree/main/ofl/fraunces) | 1.000 | `fraunces-i.woff` | `wght=900`, `opsz=100`, `SOFT=75`, `WONK=1` | [OFL](fraunces-i.txt) |
| [Grenze Gotisch](https://github.com/google/fonts/tree/main/ofl/grenzegotisch) | 1.002 | `grenzegotisch.woff` | `wght=800` | [OFL](grenzegotisch.txt) |
| [Instrument Sans](https://github.com/google/fonts/tree/main/ofl/instrumentsans) | 1.000 | `instrumentsans.woff2` | `wdth=100`, variable `wght=400–700` | [OFL](instrumentsans.txt) |
| [Kalnia](https://github.com/google/fonts/tree/main/ofl/kalnia) | 1.105 | `kalnia.woff` | `wght=700`, `wdth=108` | [OFL](kalnia.txt) |
| [Playfair Italic](https://github.com/google/fonts/tree/main/ofl/playfair) | 2.203 | `playfair-i.woff` | `wght=900`, `opsz=52`, `wdth=110` | [OFL](playfair-i.txt) |
| [Syne](https://github.com/google/fonts/tree/main/ofl/syne) | 2.200 | `syne.woff` | `wght=800` | [OFL](syne.txt) |
| [Unbounded](https://github.com/google/fonts/tree/main/ofl/unbounded) | 1.701 | `unbounded.woff` | `wght=850` | [OFL](unbounded.txt) |

## Preparation

Each subset uses the characters available in its source from U+0020–017F and U+2000–206F, plus ẞ (U+1E9E), € (U+20AC) and ™ (U+2122). Coverage varies by family.

For the **specimens**, FontTools first selected the requested characters, keeping the `.notdef` outline and the available `kern`, `liga` and `clig` features. It removed hinting and the `STAT` table, fixed the axes at the values above, removed overlapping contours and wrote WOFF files.

For the **interface**, FontTools fixed the width before subsetting Instrument Sans, included the minus sign (U+2212) and kept the weight axis when writing WOFF2.
