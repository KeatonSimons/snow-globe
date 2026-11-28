# Snow Globe: a living backdrop for Claude

A mod for the Claude desktop app that puts a living scene behind your conversation, one that changes as the conversation's context window fills.

The default scene is a supermassive black hole at the heart of a galaxy. When a chat is fresh, the hole is small and the galaxy is full. As the context fills, the hole feeds: stars and gas spiral in, a red dwarf and a gas giant are torn apart, the accretion disk brightens, and past about 80% it lights quasar jets. Near 100% the galaxy is gone. Compact the conversation and the giant collapses in a flash, and a small new hole begins again. One glance tells you how full the chat is.

| 10% full | 50% full |
| --- | --- |
| ![The black hole at 10%: a small hole in a full spiral galaxy](docs/black-hole-10.jpg) | ![The black hole at 50%: the hole is feeding and the galaxy is thinning](docs/black-hole-50.jpg) |
| **85% full** | **95% full** |
| ![The black hole at 85%: a huge hole with quasar jets, eating a planet](docs/black-hole-85.jpg) | ![The black hole at 95%: the galaxy is gone](docs/black-hole-95.jpg) |

Two other scenes come with it:

| Snow globe | Coral reef |
| --- | --- |
| ![A snow globe at night: a cabin, pine trees and a snowman](docs/snow-globe-80.jpg) | ![A coral reef with fish and a sea turtle](docs/reef-70.jpg) |

- **Snow globe:** snow piles up as the context fills, and a snowman builds himself (hat and scarf at 90%: time to compact).
- **Coral reef:** the reef grows and fills with fish, then a sea turtle, then a passing whale.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install snow-globe --marketplace KeatonSimons/snow-globe
```

Or from a shell:

```
claude plugin install snow-globe --marketplace KeatonSimons/snow-globe
```

In the desktop app, where `/plugin` does not run: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `KeatonSimons/snow-globe`, then **Add plugin**.

Start a new desktop session afterwards; the backdrop is set at session start. The backdrop draws in the desktop and mobile apps; a terminal session has no backdrop to draw.

## Use

- `/snowglobe space` shows the black hole (also `galaxy` or `blackhole`)
- `/snowglobe snow` shows the snow globe
- `/snowglobe reef` shows the coral reef (also `ocean`)
- `/snowglobe off` puts the backdrop away

Your choice is saved, so it is the same in your next session. If the app can't draw the backdrop, the status line says why instead of failing silently, and the mod retries every 20 seconds.

## How it is drawn

Each scene is one SVG, built from the context-window percentage (rounded to 5%) by a pure function: the same fill always gives the same picture. Motion is slow on purpose, so it is a backdrop to work in front of rather than a show.

The black hole is drawn to scale. The star is a real red dwarf, Proxima Centauri (Kervella et al. 2017), and the planet is Jupiter, at their true 1.5 : 1 size ratio. The hole's shadow size stands for its mass. Infalling matter is torqued into the plane of the accretion disk, and light from the far side of the disk is bent over the top of the shadow, the way gravitational lensing does it.

## Develop

```
claude plugin validate .
claude plugin test .
```

## License

MIT. Made by Keaton Simons with Claude Code.
