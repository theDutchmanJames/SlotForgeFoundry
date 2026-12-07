# Foundry UI redesign: critique, elevation and the preview

This preview lives on the branch `ui-redesign-preview`. `main` is untouched by it. Run it with `npm run dev` (or `npm start`) on that branch; switch back with `git switch main`.

Two reviews of the running app (Home, Track Set, Track Planner, Buildings, STL Edit, Library, Settings, in Dark), on 2026-12-07:

- **Design critique**: Nielsen's heuristics (H1–H10), the Laws of UX, interaction design (posture, excise), information architecture and the interface text.
- **Design elevation**: the perceptual layer: the type, spacing, radius and surface scales, and how deliberate the whole looks.

Severity: 4 blocks a task, 3 major, 2 minor, 1 cosmetic.

## What the app is, for the critique

Foundry is a **sovereign** tool. One person spends long sessions in it, designing track packs, layouts, buildings and parts for printing. Most users are perpetual intermediates: they know the flow, not every setting. That calls for a dense, calm layout with a strong hierarchy, the 3D view as the hero, quiet chrome around it, and every tool one click from where the work is.

## Findings

| # | Where | Finding | Principle | Sev. | In the preview |
|---|---|---|---|---|---|
| 1 | Buildings → Library | Going straight from Buildings to Library left the Buildings page showing above the Library. | H1 Visibility of status, H4 Consistency | 4 | Fixed on `main` (not only here) |
| 2 | Top bar | The workspace names wrap onto two lines ("Track / Set") as soon as Open, Save and Export are in the bar. The bar changes shape from page to page, and its labels jump. | H4 Consistency, Law of Prägnanz | 3 | Labels never wrap; the bar keeps one shape |
| 3 | Everywhere | 30 different font sizes, half-pixel ones among them (11.5, 12.5, 13.5 px); most text is 11–12 px. There is no scale, so hierarchy comes from many near-equal sizes, and small text tires a long session. | Visual hierarchy, Aesthetic-minimalist (H8) | 3 | One type scale of six steps, 13 px body |
| 4 | Everywhere | 13 different corner radii and 19 gap values. Panels, cards and buttons are rounded and spaced in slightly different ways, which reads as assembled rather than designed. | Law of Similarity | 2 | A 4 px spacing scale; three radii |
| 5 | Home | The three "Start a new …" groups use dashed boxes, which signal empty drop zones, not choices. Everything has equal weight, and the packs you return to sit below two rows of "start new". | Jakob's Law (affordance), Serial position, Visual hierarchy | 3 | Your packs first; start-new cards solid and quieter; one clear primary |
| 6 | Library cards | The card actions are bare icons (sliders, pencil, layers), with a lone × on a row of its own. You can't tell what they do without hovering, and Delete sits apart, under the others. | H6 Recognition over recall, mystery-meat navigation, Fitts | 3 | Actions grouped in one row, with the destructive one last and set apart in red |
| 7 | Track Set, right panel | The panel's one-line description ("The path of the piece and its lanes.") sits outside the panel's padding, out of line with everything under it. | Law of Common Region, alignment | 2 | Aligned in the panel |
| 8 | Buildings, right column | 15 folders in heavy italic capitals (COLOURS, SIZE, STOREYS …) shout with equal weight. It is hard to scan, and nothing is grouped. The cause: a global heading rule (`#app h3`) overrides the folders' own plain style. | Miller's Law, Von Restorff (nothing stands out when all shout) | 2 | Sentence case, normal weight, quiet chevrons; the open one stands out |
| 9 | Panels | Panels, cards and the page share near-identical greys. Depth comes from 1 px lines only, so the eye gets no layering: what is page, what is panel, what is raised. | Common Region, figure–ground | 2 | Three surface levels (page, panel, raised) |
| 10 | Buttons | Primary, secondary and quiet buttons differ from page to page. Red outlined, red filled, grey filled and plain text all appear for actions of the same weight. | H4 Consistency, Von Restorff | 2 | One button family: primary (red, filled), secondary (raised), quiet (text) |
| 11 | Focus | Keyboard focus is often only the browser's own outline, or none. | WCAG 2.4.7 Focus visible | 2 | One focus ring (SlotForge focus blue) on every control |
| 12 | Buildings, header | The building's name is cut off ("GARA") beside the plate chip. | H1 Visibility of status | 2 | The name field fits its text |

What works well, and is kept:

- The **3D view as the hero**, in the middle with the tools left and the settings right. This matches the sovereign posture and Jakob's Law for CAD tools.
- The **live preview** and Restore / Apply pattern (H1, H3).
- **Plain-language labels** ("Apply to this piece", "Parts of the kit"), the SlotForge voice.
- The **SlotForge look**: graphite, red for hardware and primary actions, Barlow titles.

## Elevation: the perceptual system

The brand stays: SlotForge Graphite, SlotForge red as the one accent, Barlow Condensed for titles, the six theme presets. What changes is that every size comes from a scale (the Tailwind scales, translated to CSS variables; the app has no Tailwind build):

- **Type:** xs 11 · sm 12 · base 13 · md 15 · lg 18 · xl 24 · 2xl 30 px. Body text is 13 px; captions and metadata are 12; 11 is the floor. Titles are tight (−0.01em); numbers are tabular.
- **Spacing:** 4 · 8 · 12 · 16 · 20 · 24 · 32 px. Every gap and padding is one of these.
- **Radius:** 4 px for small controls, 6 px for buttons and fields, 10 px for cards and panels; pills stay round.
- **Surfaces:** page, panel, raised. The raised level is the panel with 4 % of the ink mixed in, so it follows every theme.
- **Shadows:** a soft one for raised cards, a deep one only for windows and menus.
- **Motion:** 150 ms colour transitions on controls; nothing else moves.
- **One accent:** red for primary actions, hardware and the active tab; the focus blue for focus and selection only.

## How the preview is built

- `src/theme.css` holds the scales as tokens (`--fs-*`, `--sp-*`, `--r-*`, `--surface-*`, `--shadow-*`), next to the theme colours.
- Every stylesheet's font sizes, gaps and radii are mapped to the nearest step of those scales, so the whole app shares one system.
- `src/redesign.css`, loaded last, holds the new look and the fixes from the table: the top bar, buttons, focus, surfaces, Home, Library cards, the Buildings folders and name, and the panel note.
- `src/home.ts` puts your packs above the "Start a new …" groups. That is the only markup change.
- No element, class or `data-` attribute the code or the tests rely on is renamed, so everything works as on `main`.

## Your call

- **Home order.** The remake put "Start a new …" above your packs on purpose, and a browser check held it there. The preview reverses that, since you come back to your packs more often than you start new ones (serial position). The check now follows the preview's order. If you prefer the old order, it is one block in `src/home.ts`.

## Not in this preview

- A regroup of the 15 Buildings folders into fewer groups (Miller). It needs your view on which belong together.
- Light-theme fine tuning beyond what the tokens give.
- The Track Planner's own canvas styling.
