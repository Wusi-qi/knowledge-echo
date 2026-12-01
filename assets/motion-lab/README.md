# Motion Lab

Open [Motion Lab](../motion-lab.html) in a browser with its adjacent `motion-lab/` folder intact. It also runs on a static HTTP server. The lab has no runtime dependencies.

## Artwork

[visual-assets.js](visual-assets.js) mounts a reusable SVG symbol library once in the stage. Reuse an asset with an SVG `<use href="#symbol-id">` and set its position and size on the instance.

| Symbol ID | Artwork | Scene instances |
| --- | --- | --- |
| `adenosine` | Lavender particle with a rounded silhouette and highlight | Nine individually positioned particles |
| `caffeine` | Warm gold particle with a rounded, faceted silhouette | Three individually positioned particles |
| `receptor` | Glazed receptor with a recessed socket | Three individually placed receptors |
| `cell-membrane` | Layered membrane with two rows of lipid heads and tails | One independent membrane |
| `signal-arrow`, `signal-pulse` | Gradient arrow and traveling highlight | Three paired signals with independently animated opacity |

The motion timeline retains its normalized timing, docking coordinates and signal strengths. It moves the artwork instances using SVG transforms. Play, pause, replay, speed, seek, chapter navigation and total duration remain available. JSON import/export supports the fixed `receptor_competition_v1` component, four fixed step IDs and start times, bounded titles and descriptions, and a 12–40 second duration.

## Verification

Local Chrome checks covered forward and reverse seeking, docking and release, caffeine entry and binding, signal fade, playback controls, JSON round-trip, 390 px overflow, and loading directly from disk and over HTTP. Desktop comparison captures used 1440 × 900 at 9 s and 17 s.

The teaching example is simplified. The candidate Zhihu answer has yet to be verified.
