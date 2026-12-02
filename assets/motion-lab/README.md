# Motion Lab

Open [Motion Lab](../motion-lab.html) in a browser with the adjacent `motion-lab/` folder intact. The lab also runs on a static HTTP server and has no runtime dependencies.

## 2D asset register

[visual-assets.js](visual-assets.js) mounts a reusable SVG symbol library in the stage. Reuse an asset with `<use href="#symbol-id">` and set the position and size on the instance. Put a face and a body in the same SVG group to move them together.

| Symbol ID | Purpose and reuse |
| --- | --- |
| `adenosine`, `caffeine` | Lavender and warm gold clay bodies. Each of the nine adenosine and three caffeine characters shares its body symbol. |
| `face-calm`, `face-rest` | Adenosine expression layer. Change the reference when the character settles into its receptor or returns to the free pool. |
| `face-bright`, `face-focus` | Caffeine expression layer. Use the bright expression in transit and focus on docking. |
| `receptor` | Teal U-shaped socket. The instance exposes `data-occupant` for inspection and can pair with a contact halo. |
| `binding-halo`, `caffeine-halo` | Transient binding highlight and quiet occupied glow. Position at the socket and set intensity from the timeline. |
| `cell-membrane` | Layered clay membrane, including lipid heads and tails. Size it to the stage width. |
| `signal-arrow`, `signal-ripple` | Pulse and two expanding ripples beneath each receptor. Place in a group to fade them together. |
| `signal-pulse` | Optional traveling dot for a narrow signal lane. Reuse as a child of the fading signal group. |
| `motion-trail` | Short directional strokes. Orient toward a previous position and scale opacity with movement. |
| `knowledge-label` | Caption plate. Place text above it, limited to one line. |

## Timeline and controls

[scene-animation.js](scene-animation.js) renders an arbitrary normalized progress value and phase. Position, expression, docking glow, trail and signal strength are computed from that value. Two receptors become vacant through natural adenosine dissociation before caffeine reaches them. All released adenosine characters remain visible. The shapes are teaching metaphors and do not depict molecular structures.

The player retains play, pause, replay, speed, seek, chapter navigation and duration adjustment. JSON import/export continues to use `receptor_competition_v1`, four fixed step IDs and start times, bounded titles and descriptions, and a 12–40 second duration. The Zhihu answer is a candidate pending verification.

## Verification

Use Chrome to check the opening pose, all four phases, the vacant receptor interval and the final signal state. Verify backward seeking, replay and a JSON round trip. Desktop reference captures use 1440 × 900. Responsive checks cover 1024 px and 390 px widths.
