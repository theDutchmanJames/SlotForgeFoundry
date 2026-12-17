# STL Edit with the native engines: a review

What native Manifold (every core) and OpenVDB (distance fields) can do for each STL Edit tool: keeping what the
tool is for, and asking how the new engines can make it better. Nothing here is built yet; pick what you want.

**What is ready.** The desktop app computes on native Manifold. The add-on also carries OpenVDB with four tested
building blocks, each working on a whole solid at a chosen detail (voxel size):

- **offset**: grow or shrink a part all round;
- **round**: round its outside edges or fill its inside corners, to a radius;
- **smooth**: smooth it;
- **rebuild**: turn any broken mesh (holes, cracks, doubled parts) into one closed solid. This shares Anvil's
  winding number.

**Size:** S is a few hours, M a day or two, L several days.

## Tools that get better

| Tool | What it is for | How it works now | With the new engines | Size |
| --- | --- | --- | --- | --- |
| **Inspect and repair** | Open any STL from the internet and print it | Caps each open boundary with a flat patch, turns shells over, removes loose bits. It cannot fix self-intersecting or doubled parts, or a messy scan | **Rebuild** as a one-click choice beside the patches: any broken mesh becomes one clean solid, with a detail setting and a before/after view. Anvil's fuller version adds closing gaps, holding thin parts, and snapping corners back onto the original surface | M |
| **Hollow out** | Save filament and time; make shells and enclosures | Walls come from a Minkowski sum with a 24-sided ball: slow on big parts, and faceted on curved ones | The cavity from an **offset** of the distance field: an even wall on any shape, smooth on curves, fast on large parts. It could also add **drain holes** (for resin) and an optional **lattice or gyroid infill** inside the cavity | M |
| **Finish edge** | Round or chamfer edges and rims | Sweeps a profile along picked straight edges and round rims; curved or organic edges cannot be picked | A new **Round all edges** choice for a whole part, outside edges or inside corners, to one radius, on any shape. Picked edges keep the exact sweep. Later, rounding only inside a painted area | M |
| **Brush & lasso → Smooth** | Clean up scans and rough surfaces | Smooths the mesh of the painted region | Distance-field smoothing of the region: it cannot fold the surface over, and it keeps the part closed. **Protect sharp edges** stays | M |
| **Modify walls (offset)** | Move flat walls in or out | Flat walls only; stops where a wall would cross another surface | Unchanged for flat walls. A new **Grow / shrink the whole part** by a distance covers curved parts, for fit and tolerance | S |
| **Combine** (join, subtract, keep shared) | Put models together | Manifold booleans; both parts must be closed solids | Now on every core, so faster on big models. A part that is not a clean solid can be **rebuilt** first, in the same step, instead of being refused | S |
| **Simplify mesh** | Fewer triangles, same shape | Manifold's simplify | Faster natively. A **remesh** at an even triangle size, from the distance field, could join it for scans | S |
| **Text on a surface** | Labels raised or engraved on curved parts | Clips the letters to each facet of the picked patch | Faster natively. Letters could follow the surface through its distance field, smoother on scans | M |
| **Section view** | Look inside | Cuts the shown mesh | Faster natively on big parts; no change needed | none |
| **Push / pull, Trim, Add / Cut profile, Hole, countersink and counterbore, Remove feature, Stretch, Split & rebuild, Mirror & pattern, Align** | Exact CAD-style edits | Manifold | Same results, now on every core: faster on large or heavily edited parts | none |
| **Extrude, Revolve, Sweep, Loft** (New design) | Draw your own parts | Manifold | Same, faster | none |

## New tools the engines make possible

| Tool | What it does | Engine | Size |
| --- | --- | --- | --- |
| **Wall thickness check** | Colours the part by how thick it is and marks what is too thin to print, as Anvil measures it in its engine | OpenVDB, every core | M |
| **Thicken a surface** | Gives a surface with no inside (a single-sheet STL, a scanned shell) a wall of a chosen thickness | OpenVDB (offset of the unsigned field) | S |
| **Fit clearance** | Shrinks or grows a part by a few tenths of a millimetre so two printed parts fit (a peg in its hole, a lid on its box) | OpenVDB offset | S |
| **Close gaps** | Fills slots and cracks narrower than a width you set, as Anvil's Rebuild does | OpenVDB | S, with Rebuild |
| **Make a mould** | The negative of a part in a block, split in two halves, with keys | Manifold, OpenVDB for clearance | L |

## A suggested order

1. **Repair → Rebuild**, with **Close gaps**. This is what makes "any STL from the internet" printable, and the
   engine part is ready.
2. **Hollow out** on the distance field, with drain holes. The biggest quality and speed gain on an existing tool.
3. **Round all edges** in Finish edge, and **Fit clearance** / **Grow or shrink**: small, built on what is ready.
4. **Wall thickness check**.
5. **Brush smoothing** on the distance field, and **Thicken a surface**.
6. The rest as wanted.

## Details to settle while building

- **Detail size.** Each OpenVDB tool needs a voxel size. A sensible default is about 1/300 of the part's
  size, at most 0.1 mm, with a coarser and finer choice. The app warns when a detail would be too fine for the part.
- **Native only.** On WebAssembly (the fallback) these tools are not offered. Since the desktop app now runs
  native, that would only happen if the add-on failed to load.
- **Exactness.** A distance field is accurate to about half its voxel. The tools that change a whole part (rebuild,
  hollow, round all, offset) say so. The exact CAD edits stay on Manifold.
