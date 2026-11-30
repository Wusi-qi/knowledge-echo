# Motion Lab v0.1

Open `../motion-lab.html` in a browser. No dependency or server is required. Standalone prototype; existing product pages unchanged.

Uses SVG and requestAnimationFrame with a deterministic normalized timeline. Play, pause, replay, speed, seek, chapter navigation and total duration adjustment. JSON import/export supports only the fixed `receptor_competition_v1` component, four fixed step IDs/starts and editable bounded titles/text/duration (12–40 s). No arbitrary executable content. Geometry and movement are preset, not yet a generic animation engine. Existing v1 knowledge schema remains unchanged; a later adapter will map the verified knowledge case to this component.

Content is an original simplified teaching example; the Zhihu link is a candidate, not a verified source. No medical measurements or real AI integration.

Local Chromium automated test: play/pause, chapter seek, backward seek, duration, JSON round-trip, 390px horizontal overflow, no page errors. Desktop screenshot reviewed at 1440x900. Browser test via in-memory HTML; online deployment not tested.
