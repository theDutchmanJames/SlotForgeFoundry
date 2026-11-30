# Slot car test block

A stand to run a 1:32 slot car in place: its guide in a slot between two braids that carry the power, its rear wheels on two rollers. Not part of the Foundry app; the slot and braids are the same size as on Foundry track.

## Print

| File | How many | On the plate |
| --- | --- | --- |
| `dyno-block.stl` | 1 | Deck down: the slot and braid recesses on the plate, the hollows open on top. 206 × 110 × 20 mm. |
| `dyno-roller.stl` | 2 | Standing on end. 16 mm across, 84 mm long. |
| `dyno-stopper.stl` | 1 | Upright on its arm, the fin flaring out at 45°. Use a brim: it stands on a 2.9 mm wide arm. |

None needs supports.

## Buy

- 2 × M4 × 120 bolts, with 2 M4 nuts (acorn nuts cover the 7 mm of thread past the nut)
- 2 × M3 screws, about 20 mm, with nuts: the terminals
- Track braid, 5 mm wide, about 2 × 145 mm
- Optional: 4 × 604ZZ bearings (4 × 12 × 4), one pressed into each end of each roller, for a smoother run

## Put it together

1. Lay the braid in its two recesses beside the slot, from the front edge to the end of the slot.
2. Push an M3 screw down through each braid's end at the front, its nut in the pocket underneath, and clamp a wire under each nut; the wires run out along the grooves to the front edge. Connect them to your controller's power, as for a lane.
3. Press the bearings into the rollers' ends, if you use them. Set the front roller in the bay and push an M4 bolt through the round holes in the block's sides and through the roller; put the nut on.
4. Set the rear roller in the same way, its bolt through the slots in the sides. Slide it to the spacing for your car's rear wheels and tighten the nut. The marks below the slots are every 2 mm (longer at 20 and 30 mm from the front roller's bolt); use the same mark on both sides.
5. Push the stopper's arm into the slot from the front, the fin ahead.

## Use it

Set the car with its guide in the slot and its rear wheels between the rollers, then slide the stopper back by its fin until its arm touches the guide.

The rear roller sets how the car sits. At about 18 mm between the bolts, 20 mm wheels sit level with the deck; at 20 mm, 26 mm wheels; at 21 mm, 29 mm wheels. Closer lifts the rear; further apart lets the wheels sit deeper (up to 3–5.5 mm at 30 mm) and holds the car more firmly.

The roller's hole is 4.3 mm, for the 4 mm bolt. If a roller turns stiffly, run a 4.5 mm drill through it by hand.

## Change it

The sizes are at the top of `build.mjs`. Run `node gadgets/dyno/build.mjs` from the Foundry folder to write the STLs again; it checks every part is one piece and that the parts fit together. `node gadgets/dyno/shots.mjs` saves the pictures.
