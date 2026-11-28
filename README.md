# Snow Globe: a living backdrop for Claude

A mod for the Claude desktop app that puts a living scene behind your conversation, one that changes as the conversation's context window fills.

The default scene is a supermassive black hole at the heart of a galaxy, fed by what your conversation actually loads. Every file Claude reads falls in as a planet, every image as a star, every web page as a gas cloud, other tool output as dust, and each message you type as a comet. The hole grows with what is in the context window, the galaxy thins as it is eaten, the accretion disk heats up, and past about 55% the hole lights quasar jets. From 90% it is gigantic and unstable: a slow shock ring leaves the disk, time to compact. Compact the conversation and the giant collapses in a flash, a wormhole carries the summary out of it, and a small new hole begins again. One glance tells you how full the chat is.

| 10% full | 50% full |
| --- | --- |
| ![The black hole at 10%: a tiny hole in a full spiral galaxy, two planets and a comet falling in](docs/black-hole-10.jpg) | ![The black hole at 50%: the hole is feeding on planets, a star, gas and comets, and the galaxy is thinning](docs/black-hole-50.jpg) |
| **85% full** | **95% full** |
| ![The black hole at 85%: a huge hole with quasar jets, tearing apart what falls in](docs/black-hole-85.jpg) | ![The black hole at 95%: the galaxy is gone, and a soft shock ring leaves the disk](docs/black-hole-95.jpg) |

Two other scenes come with it:

| Snow globe | Coral reef |
| --- | --- |
| ![A snow globe at night: a cabin, pine trees and a snowman](docs/snow-globe-80.jpg) | ![A coral reef with fish and a sea turtle](docs/reef-70.jpg) |

- **Snow globe:** snow piles up as the context fills, and a snowman builds himself (hat and scarf at 90%: time to compact).
- **Coral reef:** the reef grows and fills with fish, then a sea turtle, then a passing whale.

## What's new in 1.1.0

- **The black hole is fed by your real conversation.** Each item that enters the context window becomes one body that falls in:

  | what Claude loaded | what falls in |
  | --- | --- |
  | a file read, Grep or Glob | a planet |
  | an image or screenshot | a star |
  | a web page, web search, or a subagent sent to the web | a gas cloud |
  | Bash and every other tool | dust |
  | a message you typed | a comet (messages the app queues itself make none) |

  The golden glow at the center, there from the start, is the fixed instructions: the system prompt, tools, MCP tools, CLAUDE.md and memory files.
- **Sizes are honest.** A body's radius grows with the cube root of its tokens, so its volume is its share of the window, on one scale for every body and for the hole. The hole holds what is in the window, less the fixed instructions and what is still falling in. Tokens are estimated (about four characters to a token; an image counts 1,600), and nothing is drawn smaller than 2.5 pixels.
- **Items arrive, are torn, and are swallowed.** A new item appears at the edge, closes in and is torn apart on the next turn, and is inside the hole the turn after. Up to 60 are drawn at once.
- **The wormhole.** At a real compaction the hole flashes, and a wormhole carries the summary, plus any memory files written this session, out of it. It is the one invented part of the picture; everything else is the data.
- **A calmer, lighter 90%.** The near-full state used to pulse three blurred rings a second apart, which could look like flashing and made a busy computer stutter. Now one soft ring leaves the disk every few seconds and fades in and out, and from 90% nothing that moves is blurred, so the backdrop costs far less to draw.
- **It only watches.** It never changes, blocks or slows a tool call. It keeps each item's size and a short label in the session's own state, and sends nothing anywhere. If it ever cannot record something, the status line says so once.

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

To update from 1.0.0: `claude plugin update snow-globe`, then start a new session.

## Use

- `/snowglobe space` shows the black hole (also `galaxy` or `blackhole`)
- `/snowglobe snow` shows the snow globe
- `/snowglobe reef` shows the coral reef (also `ocean`)
- `/snowglobe off` puts the backdrop away

Your choice is saved, so it is the same in your next session. If the app can't draw the backdrop, the status line says why instead of failing silently, and the mod retries every 20 seconds.

## How it is drawn

Each scene is one SVG, built from the context-window percentage (rounded to 5%) by a pure function: the same fill, and the same items, always give the same picture. Motion is slow on purpose, so it is a backdrop to work in front of rather than a show.

The black hole is drawn to scale. The hole's shadow size stands for its mass. Infalling matter is torqued into the plane of the accretion disk, and light from the far side of the disk is bent over the top of the shadow, the way gravitational lensing does it. If the mod has nothing recorded for the session, a scripted story plays instead: a real red dwarf, Proxima Centauri (Kervella et al. 2017), and Jupiter, at their true 1.5 : 1 size ratio, torn apart as the hole feeds.

## Develop

```
claude plugin validate .
claude plugin test .
```

## License

MIT. Made by Keaton Simons with Claude Code.
