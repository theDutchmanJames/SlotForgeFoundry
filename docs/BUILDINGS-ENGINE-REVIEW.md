# Buildings and the native engine: a review

What the native engine (Manifold on every core, OpenVDB, fast ray casting, and room
for more C++ code) could make better in the Buildings tab: stronger, more
versatile, more options, more accurate. Measured on 2026-12-22.

## What I measured first

- **Speed is not the problem.** All 146 presets build in 22.7 s on WebAssembly
  and 18.4 s native. The slowest, Townhouse, takes 1.7 s against 1.1 s. Buildings
  are many small, simple solids, where several cores help little.
- **Detail is not the problem either.** A 200 × 80 mm wall with 742 raised,
  bevelled bricks takes 0.2 s on WebAssembly and 0.1 s native.
- **The same Manifold runs on both engines.** Everything Buildings does with it
  (cuts, joints, arches, Minkowski sums) works the same way in both.

So, for buildings, native mostly brings **new kinds of shape and new checks**,
not speed. Below, each idea says what it needs.

## 1. Pitched roofs on any outline

**Now:** a shaped building with an inside corner (an L, U or T, or a drawn
outline with one) and any building round a courtyard can only have a flat roof.
A hip roof or a dome needs an outline without inside corners. That's the most
visible limit in Buildings.

**Better:** roofs from the outline's **straight skeleton**, the way real roofs
are framed:
- hip roofs with valleys on L, U, T and drawn outlines;
- roofs round a courtyard;
- two-sided roofs with gable ends on any outline;
- later: one roof over connected sections instead of separate roofs meeting.

**Needs:** a new algorithm, not an engine. It can be written in TypeScript or in
the add-on's C++. The well-known library for it (CGAL) is GPL, which doesn't fit
Foundry's licence, so it would be our own code, tested hard. **Size: large.**

## 2. Raised textures with real depth

**Now:** bricks, blocks, stones, tiles and planks are joints cut into a flat
face. Every brick's face is flat and level with the others. The dry-stone wall's
"uneven stones" are uneven only in outline.

**Better:** each brick, stone or tile a shape of its own:
- bevelled edges;
- slightly different depths;
- for stone: rounded, irregular faces;
- new textures: rusticated stone, cobbles, rubble, slate with ragged edges,
  thatch, rendered (rough) walls.

**Needs:** bevels and depths work on both engines (measured above). Rounded,
weathered stone, thatch and rough render need OpenVDB, so those would be
**native only**. Every texture still has to print crisply face up. **Size: medium.**

## 3. Rock and organic scenery for rally stages

**Now:** the rally kinds are built from flat-faced shapes. The Rock gallery's
rock face is a flat 5 mm slab with a jagged top edge.

**Better:**
- a rock face with real relief, for the Rock gallery and the Tunnel portal;
- new scenery: cuttings along a stage, boulders, earth banks, hay-bale and
  sandbag walls;
- sizes and a "roughness" you set, the same every time from a seed.

**Needs:** OpenVDB, for shapes built from noise. **Native only. Size: medium.**

## 4. Kit checks before you print

**Now:** thicknesses have no fixed minimums (by your choice, from 0.5 mm up).
The wall thickness view shows thin walls on screen when you turn it on.

**Better:** the kit's part list and notes say on their own, per part:
- where a part is thinner than the nozzle can print (window bars at 1:64, thin
  frames);
- where it prints over air without support;
- where the play between parts that slot together (walls into the groove, tabs,
  door inserts) comes out tighter than set.

**Needs:** the ray casting from the wall thickness view, and Manifold's gap
measurement, which is quick natively. Checks are **native only**; without the
native engine the notes say they weren't run. **Size: small to medium.**

## 5. Less filament in big parts

**Now:** base plates and floor slabs are solid. A large base can use a lot of
filament.

**Better:** a "Save filament" choice: thick parts get an even inner wall and a
lattice inside, with the groove and tabs kept solid. It reuses Hollow out from
STL Edit.

**Needs:** OpenVDB. **Native only. Size: small.**

## 6. Softer edges where you want them

**Now:** every edge is sharp.

**Better:**
- a per-part choice to round outside edges slightly, for the chunky toy look,
  keeping joints, grooves and tabs crisp;
- a small fillet where a chimney meets a roof or a wall meets a base, which also
  makes them stronger.

**Needs:** OpenVDB rounding, limited to chosen areas as the brush does it now.
**Native only. Size: medium.**

## Suggested order

1. **Kit checks (4)** and **Save filament (5)**: small, built on tools we already
   have, and they make every kit more reliable.
2. **Pitched roofs on any outline (1)**: the biggest new freedom, but the most
   work.
3. **Raised textures (2)**, then **rock scenery (3)** and **softer edges (6)**.

Ideas 1 and 2 (except its rounded stone) would also work without the native
engine.
